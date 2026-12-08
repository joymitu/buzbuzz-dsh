/**
 * 插件状态机：未绑定（显示二维码）→ 连接中 → 已连接；被顶掉 / 封禁 / 删除 / 凭据失效时停下不再重连。
 *
 * 连接本身（QQ 格式的 SDK + 收发）由调用方注入的 startGateway 负责，跑在一个可以单独
 * dispose 的子插件里，所以换机器人、断开都不需要 DSH 重载插件。
 */
import type { BotProfile, PluginAction, PluginState, ReplyIssue, StopReason, ActionResponse } from '../shared/buzbuzz-protocol.ts';
import type { Logger } from '../types.ts';
import { runBinding, type BindClient, type BindTask } from './bind-client.ts';
import type { PluginStore, StoredCredentials } from './store.ts';

/** 网关回调：bootstrap 把 SDK 事件翻译成这几样 */
export interface GatewayHooks {
  onReady(profile: BotProfile | null): void;
  onDisconnected(code: number, reason: string, willReconnect: boolean): void;
  /** 断线后 SDK 用 RESUME 续上了（不会再有 READY）：也算连上 */
  onResumed?(): void;
  onProfileUpdate(profile: BotProfile): void;
  /** SDK 第一次连就失败（换通行证被拒等） */
  onStartFailed?(message: string): void;
  /** 每一轮回话结束：出错（比如没配模型密钥）就在插件页提醒，成功就清掉 */
  onReplyResult?(result: { ok: true } | { ok: false; code: string; message: string }): void;
  /** BuzBuzz 推 C2C_HISTORY_IMPORTED：私聊里导入了聊天记录 */
  onHistoryImported?(): void;
}

/** 启动一次连接，返回停止函数 */
export type StartGateway = (creds: StoredCredentials, hooks: GatewayHooks) => () => Promise<void> | void;

/** 手动填写时先换一次通行证，确认编号密钥对得上 */
export type VerifyCredentials = (appId: string, appSecret: string) => Promise<{ ok: true } | { ok: false; message: string }>;

export interface ControllerOptions {
  store: PluginStore;
  bindClient: BindClient;
  startGateway: StartGateway;
  verifyCredentials: VerifyCredentials;
  logger: Logger;
  renderQr?: (url: string) => Promise<string | undefined>;
  /** 终端里也打一份二维码（CLI 场景） */
  onQrForTerminal?: (url: string) => void;
  now?: () => number;
  /**
   * 断线后多久还没连回来就整个重启连接（默认 15 秒）。SDK 自己重连时会一直用缓存的旧通行证，
   * 服务端那边通行证失效了（比如被清掉）就永远连不回来；重启连接会重新换通行证。
   */
  restartAfterMs?: number;
  /** 连上了、或者 BuzBuzz 说导入了聊天记录：重新拉导入的记录（机器人要记得） */
  onHistoryChanged?: () => void;
  /** BuzBuzz 下发了机器人资料（含人设）：fromReady = 刚连上（persona-sync.ts） */
  onBotProfile?: (profile: BotProfile, fromReady: boolean) => void;
  /** 解绑 / 更换：连接停掉之后告诉 BuzBuzz 这个机器人下线了（不等 60 秒），见 verify.ts createOfflineNotifier */
  notifyOffline?: (appId: string, appSecret: string) => Promise<void>;
}

// 原来 60 秒：SDK 自己的重连退避会拉到 30、60 秒，服务器恢复后界面要转很久才好（2026-12-08）
const DEFAULT_RESTART_AFTER_MS = 15_000;

/** BuzBuzz 关闭连接时带的原因文字（契约 §5.4，统一用 4915） */
const REASON_MAP: Record<string, { reason: StopReason; message: string }> = {
  BUZBUZZ_REPLACED: { reason: 'replaced', message: '这个机器人已在其他设备连接' },
  BUZBUZZ_BANNED: { reason: 'banned', message: '机器人已被封禁，详情见 BuzBuzz 里的机器人资料卡' },
  BUZBUZZ_DELETED: { reason: 'deleted', message: '这个机器人已在 BuzBuzz 删除' },
  // 创建者在 BuzBuzz 网页点了「断开连接」（就是重置密钥），本机的密钥已经作废
  BUZBUZZ_SECRET_RESET: { reason: 'auth', message: '已在 BuzBuzz 断开连接，要重新扫码连接' },
};

export function classifyStop(code: number, reason: string): { reason: StopReason; message: string } {
  const mapped = REASON_MAP[reason.trim()];
  if (mapped) return mapped;
  if (code === 4004) return { reason: 'auth', message: '凭据已失效（密钥可能被重置），请重新连接' };
  return { reason: 'failed', message: `连接已断开（${code}${reason ? ` ${reason}` : ''}），请重试` };
}

/** 第一次连接就失败：SDK 把换通行证的 HTTP 状态写在错误文字里（"Token fetch failed: HTTP 401 — {...}"） */
export function classifyStartFailure(message: string): { reason: StopReason; message: string } {
  const serverMsg = /"message"\s*:\s*"([^"]+)"/.exec(message)?.[1];
  // 机器人已在 BuzBuzz 删除（服务器回 100018：DSH 没开时被删，下次启动才发现）
  if (/HTTP 401\b/.test(message) && /\b100018\b/.test(message)) return { ...REASON_MAP.BUZBUZZ_DELETED! };
  if (/HTTP 401\b/.test(message)) return { reason: 'auth', message: '编号或密钥不对（可能在 BuzBuzz 重置过密钥或删除了机器人），请重新连接' };
  if (/HTTP 403\b/.test(message)) return { reason: 'banned', message: serverMsg ?? '机器人已被封禁' };
  return { reason: 'failed', message: `连不上 BuzBuzz：${serverMsg ?? message}` };
}

export class PluginController {
  private state: PluginState = { phase: 'binding', qr: null };
  private bindAbort: AbortController | null = null;
  private stopGateway: (() => Promise<void> | void) | null = null;
  private generation = 0;
  /** 扫码页顶上的说明（机器人被删后回到扫码页时用）：换新二维码时保留，重新开始扫码时清掉 */
  private bindNotice: string | undefined;
  /** 当前的码是不是「新建机器人」的（网页那边默认选「创建新机器人」） */
  private bindNewBot = false;
  /** 当前这张码对应的绑定任务（在扫码页点「新建机器人」时直接换链接，不用重新取码） */
  private lastTask: BindTask | null = null;
  private disposed = false;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  /** 最近一次回话出错（重连期间状态不是 connected，先存这里） */
  private lastReplyIssue: ReplyIssue | null = null;
  private readonly now: () => number;

  constructor(private readonly opts: ControllerOptions) {
    this.now = opts.now ?? Date.now;
  }

  getState(): PluginState {
    return this.state;
  }

  /** 插件 apply 时调用：有凭据就连，没有就开始绑定 */
  start(): void {
    const creds = this.opts.store.readCredentials();
    if (creds?.replaced) {
      // 上次被别的设备顶掉了：不自动连（免得把那边顶下来），等用户点「重新扫码绑定」
      const stop = REASON_MAP.BUZBUZZ_REPLACED!;
      this.state = { phase: 'stopped', appId: creds.appId, bot: creds.bot ?? null, reason: stop.reason, message: stop.message };
      return;
    }
    // 开机时 DSH 常比网络先起来：连不上服务器就隔一会儿再试，不停在「连不上」
    if (creds) this.connect(creds, false, true);
    else this.startBinding();
  }

  async handle(action: PluginAction): Promise<ActionResponse> {
    if (this.disposed) return { ok: false, error: '插件已停止' };
    switch (action.action) {
      case 'refresh':
        if (this.state.phase !== 'binding') return { ok: false, error: '当前不在扫码连接' };
        // 「新建」的码刷新后还是「新建」的
        this.startBinding(undefined, this.bindNewBot);
        return { ok: true };
      case 'manual':
        return this.manual(action.appId, action.appSecret);
      case 'new':
        // 已经在扫码页：同一张码换成「新建」的链接就行
        if (this.state.phase === 'binding') {
          this.bindNewBot = true;
          const gen = this.generation;
          this.state = { ...this.state, newBot: true };
          if (this.lastTask) void this.showQr(gen, this.lastTask);
          return { ok: true };
        }
        // 连着别的机器人：和断开连接一样先断开，再出「新建」的码
      // falls through
      case 'disconnect':
      case 'change':
        // 断开连接、更换机器人都是：停掉连接、删掉本机凭据、回到扫码
        // （BuzBuzz 上的机器人还在，显示离线，以后可以再连）
        {
          const newBot = action.action === 'new';
          const old = this.opts.store.readCredentials();
          await this.stopCurrentGateway();
          // 不等它：回扫码页不能卡住；告诉不到也只是网页上晚 60 秒显示离线
          // 已经被别的设备顶掉了就不说（在线的是那边）
          if (old && !old.replaced) void this.opts.notifyOffline?.(old.appId, old.appSecret).catch(() => undefined);
          this.opts.store.clearCredentials();
          this.forgetLocalPersona();
          this.startBinding(undefined, newBot);
          return { ok: true };
        }
      case 'retry': {
        const creds = this.opts.store.readCredentials();
        if (!creds) { this.startBinding(); return { ok: true }; }
        this.connect(creds);
        return { ok: true };
      }
      default:
        return { ok: false, error: '不支持的操作' };
    }
  }

  /**
   * 停掉连接 → 做 fn → 再连上。改会话对应关系（从 QQ 接着聊）时用：
   * 正在跑的会话会把旧的对应关系写回 model-prefs.json，所以先停、改完再起，新会话管理器会读到新的。
   */
  async withGatewayPaused<T>(fn: () => Promise<T> | T): Promise<T> {
    const creds = this.opts.store.readCredentials();
    this.clearRestartTimer();
    ++this.generation;
    await this.stopCurrentGateway();
    try {
      return await fn();
    } finally {
      if (creds && !this.disposed) this.connect(creds, false, true);
    }
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    this.clearRestartTimer();
    this.bindAbort?.abort();
    this.bindAbort = null;
    await this.stopCurrentGateway();
  }

  // ── 绑定 ──

  private startBinding(notice?: string, newBot = false): void {
    this.bindNotice = notice;
    this.bindNewBot = newBot;
    this.lastTask = null;
    this.bindAbort?.abort();
    const ctl = new AbortController();
    this.bindAbort = ctl;
    const gen = ++this.generation;
    this.state = { phase: 'binding', qr: null, ...this.bindingExtras() };

    void runBinding(this.opts.bindClient, ctl.signal, {
      onTask: (task) => { void this.showQr(gen, task); },
      onError: (message, detail) => {
        if (gen !== this.generation) return;
        this.opts.logger.warn(`im-buzbuzz: 拿二维码 / 查连接状态失败，会自动重试：${detail}`);
        const qr = this.state.phase === 'binding' ? this.state.qr : null;
        this.state = { phase: 'binding', qr, error: message, ...this.bindingExtras() };
      },
    }).then((result) => {
      if (result === null || gen !== this.generation || this.disposed) return;
      const creds: StoredCredentials = { appId: result.appId, appSecret: result.appSecret };
      if (result.ownerOpenid) creds.ownerOpenid = result.ownerOpenid;
      if (result.bot) creds.bot = result.bot;
      this.forgetLocalPersona();
      try {
        this.opts.store.writeCredentials(creds);
      } catch (err) {
        this.opts.logger.warn(`im-buzbuzz: 凭据保存失败，本次先直接连接（下次启动要重新连接）: ${errText(err)}`);
      }
      this.bindAbort = null;
      this.connect(creds);
    }).catch((err: unknown) => {
      this.opts.logger.error(`im-buzbuzz: 绑定流程异常: ${errText(err)}`);
    });
  }

  /**
   * 解绑、换机器人、新绑上一个机器人时清掉本机的人设（私聊、群聊两份）。人设跟着机器人走、存在 BuzBuzz 上，连上后由 BuzBuzz 下发。
   * 用户 2026-12-02：扫码前在插件页随手填的「311」被带到了新建的机器人上——本机留着旧值，连上时碰到「BuzBuzz 上是空的」
   * 就按老用户规则传了上去。老用户（升级前在插件页设过、一直连着）不经过这里，照旧传上去。
   */
  /**
   * 机器人在 BuzBuzz 删掉了（用户 2026-12-03）：它的人设、聊天记录都没了，本机凭据和人设留着也没用，
   * 直接清掉、回扫码页，页面顶上说「「xx」已被删除。扫码连接你的其他机器人，或新建一个。」（用户 2026-12-04：删了的绑不回来，不说「重新绑定」）。
   */
  private onBotDeleted(creds: StoredCredentials, bot: BotProfile | null): void {
    const name = bot?.name ?? creds.bot?.name;
    void this.stopCurrentGateway();
    try {
      const cur = this.opts.store.readCredentials();
      if (cur && cur.appId === creds.appId) this.opts.store.clearCredentials();
    } catch (err) {
      this.opts.logger.warn(`im-buzbuzz: 清本机凭据失败: ${errText(err)}`);
    }
    this.forgetLocalPersona();
    this.startBinding(`${name ? `「${name}」` : '机器人'}已被删除。扫码连接你的其他机器人，或新建一个。`);
  }

  private forgetLocalPersona(): void {
    try {
      const s = this.opts.store.readSettings();
      if (s.dmPersona !== '' || s.groupPersona !== '') this.opts.store.writeSettings({ ...s, dmPersona: '', groupPersona: '' });
    } catch (err) {
      this.opts.logger.warn(`im-buzbuzz: 清本机人设失败：${errText(err)}`);
    }
  }

  private bindingExtras(): { notice?: string; newBot?: boolean } {
    return { ...(this.bindNotice ? { notice: this.bindNotice } : {}), ...(this.bindNewBot ? { newBot: true } : {}) };
  }

  private async showQr(gen: number, task: BindTask): Promise<void> {
    this.lastTask = task;
    const url = this.bindNewBot ? withNewBotMark(task.connectUrl) : task.connectUrl;
    this.opts.onQrForTerminal?.(url);
    let svg: string | undefined;
    try {
      svg = await this.opts.renderQr?.(url);
    } catch (err) {
      this.opts.logger.warn(`im-buzbuzz: 二维码渲染失败（页面改显示链接）: ${errText(err)}`);
    }
    if (gen !== this.generation || this.state.phase !== 'binding') return;
    this.state = { phase: 'binding', qr: { url, svg, expiresAt: task.expiresAt }, ...this.bindingExtras() };
  }

  private async manual(appIdRaw: string, appSecretRaw: string): Promise<ActionResponse> {
    const appId = (appIdRaw ?? '').trim();
    const appSecret = (appSecretRaw ?? '').trim();
    if (!/^\d{5,20}$/.test(appId)) return { ok: false, error: '编号应该是一串数字' };
    if (appSecret === '') return { ok: false, error: '请填写密钥' };
    const verified = await this.opts.verifyCredentials(appId, appSecret);
    if (!verified.ok) return { ok: false, error: verified.message };
    this.bindAbort?.abort();
    this.bindAbort = null;
    await this.stopCurrentGateway();
    const creds: StoredCredentials = { appId, appSecret };
    this.forgetLocalPersona();
    try {
      this.opts.store.writeCredentials(creds);
    } catch (err) {
      return { ok: false, error: `保存失败：${errText(err)}` };
    }
    this.connect(creds);
    return { ok: true };
  }

  // ── 连接 ──

  /**
   * auto = 断线太久自动重启的那次（界面显示「正在重连」）。
   * keepTrying = 连不上服务器时不停下，接着等下一轮（自动重启、插件启动时都这样；用户点「重试」那次失败就停下给他看原因）
   */
  private connect(creds: StoredCredentials, auto = false, keepTrying = auto): void {
    this.bindAbort?.abort();
    this.bindAbort = null;
    this.clearRestartTimer();
    const gen = ++this.generation;
    const previous = this.stopGateway;
    this.stopGateway = null;
    const prevBot = currentBot(this.state);
    this.state = auto
      ? { phase: 'connecting', appId: creds.appId, bot: prevBot ?? creds.bot ?? null, since: this.state.phase === 'connecting' ? this.state.since : this.now(), reconnecting: true }
      : { phase: 'connecting', appId: creds.appId, bot: creds.bot ?? null, since: this.now(), reconnecting: false };

    const hooks: GatewayHooks = {
      onReady: (profile) => {
        if (gen !== this.generation) return;
        const bot = profile ?? currentBot(this.state);
        if (profile) { this.saveProfile(profile); this.opts.onBotProfile?.(profile, true); }
        this.clearRestartTimer();
        // 回话出错的提醒跨重连保留：没配密钥的话重连了也还是回不了
        const replyIssue = this.state.phase === 'connected' ? this.state.replyIssue ?? null : this.lastReplyIssue;
        this.state = { phase: 'connected', appId: creds.appId, bot, replyIssue };
        this.opts.onHistoryChanged?.();
      },
      onResumed: () => {
        if (gen !== this.generation) return;
        // 原来只认 READY：续上了界面还停在「正在重连」，等到兜底重启才好（2026-12-08）
        if (this.state.phase !== 'connecting') return;
        this.clearRestartTimer();
        this.state = { phase: 'connected', appId: creds.appId, bot: currentBot(this.state), replyIssue: this.lastReplyIssue };
      },
      onHistoryImported: () => {
        if (gen !== this.generation) return;
        this.opts.onHistoryChanged?.();
      },
      onReplyResult: (result) => {
        if (gen !== this.generation) return;
        const issue = result.ok ? null : describeReplyIssue(result.code, result.message, this.now());
        if (!result.ok) this.opts.logger.warn(`im-buzbuzz: 机器人回话出错 ${result.code}: ${result.message}`);
        this.lastReplyIssue = issue;
        if (this.state.phase === 'connected') this.state = { ...this.state, replyIssue: issue };
      },
      onProfileUpdate: (incoming) => {
        if (gen !== this.generation) return;
        // BOT_PROFILE_UPDATE 不带「能不能导入」（创建时定了就不变），沿用 READY 给的
        const prevImport = currentBot(this.state)?.importAllowed;
        const profile: BotProfile = incoming.importAllowed === undefined && prevImport !== undefined ? { ...incoming, importAllowed: prevImport } : incoming;
        this.saveProfile(profile);
        this.opts.onBotProfile?.(profile, false);
        if (this.state.phase === 'connected' || this.state.phase === 'connecting' || this.state.phase === 'stopped') {
          this.state = { ...this.state, bot: profile };
        }
      },
      onDisconnected: (code, reason, willReconnect) => {
        if (gen !== this.generation) return;
        const bot = currentBot(this.state);
        if (willReconnect) {
          const since = this.state.phase === 'connecting' ? this.state.since : this.now();
          this.state = { phase: 'connecting', appId: creds.appId, bot, since, reconnecting: true };
          this.scheduleRestart(gen, creds);
          return;
        }
        const stop = classifyStop(code, reason);
        if (stop.reason === 'deleted') { this.onBotDeleted(creds, bot); return; }
        this.state = { phase: 'stopped', appId: creds.appId, bot, reason: stop.reason, message: stop.message };
        if (stop.reason === 'replaced') {
          try {
            const cur = this.opts.store.readCredentials();
            if (cur && cur.appId === creds.appId) this.opts.store.writeCredentials({ ...cur, replaced: true });
          } catch (err) {
            this.opts.logger.warn(`im-buzbuzz: 记「已被顶掉」失败: ${errText(err)}`);
          }
        }
        // SDK 已经放弃重连；把子插件也停掉，免得残留
        void this.stopCurrentGateway();
      },
      onStartFailed: (message) => {
        if (gen !== this.generation) return;
        // SDK 遇到不重连的关闭码（4915 等）会先报断开、再让 start() 失败；断开那边已经给了准确原因，别覆盖
        if (this.state.phase === 'stopped') return;
        const bot = currentBot(this.state);
        const stop = classifyStartFailure(message);
        if (stop.reason === 'deleted') { this.onBotDeleted(creds, bot); return; }
        if (keepTrying && stop.reason === 'failed') {
          // 自动重启时服务器还没好：保持「正在重连」，过一会儿再试
          this.opts.logger.warn(`im-buzbuzz: 重新连接失败，稍后再试: ${message}`);
          void this.stopCurrentGateway();
          this.scheduleRestart(gen, creds);
          return;
        }
        this.state = { phase: 'stopped', appId: creds.appId, bot, reason: stop.reason, message: stop.message };
        void this.stopCurrentGateway();
      },
    };

    void Promise.resolve(previous?.()).catch(() => undefined).then(() => {
      if (gen !== this.generation || this.disposed) return;
      try {
        this.stopGateway = this.opts.startGateway(creds, hooks);
      } catch (err) {
        this.state = { phase: 'stopped', appId: creds.appId, bot: creds.bot ?? null, reason: 'failed', message: `启动连接失败：${errText(err)}` };
      }
    });
  }

  private scheduleRestart(gen: number, creds: StoredCredentials): void {
    if (this.restartTimer !== null) return;
    const timer = setTimeout(() => {
      this.restartTimer = null;
      if (gen !== this.generation || this.disposed || this.state.phase !== 'connecting') return;
      this.opts.logger.info('im-buzbuzz: 断线太久，重新换通行证再连');
      this.connect(creds, true);
    }, this.opts.restartAfterMs ?? DEFAULT_RESTART_AFTER_MS);
    (timer as { unref?: () => void }).unref?.();
    this.restartTimer = timer;
  }

  private clearRestartTimer(): void {
    if (this.restartTimer !== null) clearTimeout(this.restartTimer);
    this.restartTimer = null;
  }

  private async stopCurrentGateway(): Promise<void> {
    const stop = this.stopGateway;
    this.stopGateway = null;
    if (stop) {
      try {
        await stop();
      } catch (err) {
        this.opts.logger.warn(`im-buzbuzz: 停止连接出错: ${errText(err)}`);
      }
    }
  }

  private saveProfile(profile: BotProfile): void {
    try {
      this.opts.store.updateBotProfile(profile);
    } catch (err) {
      this.opts.logger.warn(`im-buzbuzz: 机器人资料保存失败: ${errText(err)}`);
    }
  }
}

/** 回话出错 → 插件页上给创建者看的话（群里不发报错，只在这里提醒） */
export function describeReplyIssue(code: string, message: string, at: number): ReplyIssue {
  const text = code === 'MISSING_CREDENTIAL'
    ? '还没配模型，机器人收到消息也回不了话。在 DSH 里登录 DeepSeek 账号或添加 API Key 后就好。'
    : `机器人上一次回话出错了（${code}：${message}）。群里不会显示这条报错。`;
  return { code, text, at };
}

function currentBot(state: PluginState): BotProfile | null {
  return state.phase === 'binding' ? null : state.bot;
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** 「新建机器人」的码：连接页带 new=1 就默认选「创建新机器人」（只是默认选中，网页上照样能改选已有的） */
export function withNewBotMark(connectUrl: string): string {
  try {
    const u = new URL(connectUrl);
    u.searchParams.set('new', '1');
    return u.toString();
  } catch {
    return connectUrl + (connectUrl.includes('?') ? '&' : '?') + 'new=1';
  }
}
