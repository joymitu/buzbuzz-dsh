/**
 * 扫码绑定（自己写；官方 QQ 插件用的 @tencent-connect/qqbot-connector 是 UNLICENSED，不能用）
 *
 * 流程见 BuzBuzz 仓库 docs/机器人-后端契约.md §4.2、§6：
 *   POST /api/bot-bind/tasks                → { taskId, pollKey, connectUrl, expiresAt }
 *   GET  /api/bot-bind/tasks/{taskId}       （带 X-Poll-Key）→ { status, expiresAt, result? }
 * 过期、取消都自动建新任务换码（插件页没有单独的「已过期」画面）。
 */
import type { BotProfile } from '../shared/buzbuzz-protocol.ts';

export interface BindTask {
  taskId: string;
  pollKey: string;
  connectUrl: string;
  /** 毫秒时间戳 */
  expiresAt: number;
}

export interface BindResult {
  appId: string;
  appSecret: string;
  ownerOpenid?: string;
  bot?: BotProfile;
}

export type PollStatus =
  | { status: 'pending' }
  | { status: 'confirmed'; result: BindResult }
  | { status: 'cancelled' }
  | { status: 'expired' };

export type FetchLike = (url: string, init?: { redirect?: 'error'; method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export interface BindClientOptions {
  base: string;
  userAgent: string;
  clientName?: string;
  fetch?: FetchLike;
}

export class BindHttpError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export class BindClient {
  private readonly fetchFn: FetchLike;

  constructor(private readonly opts: BindClientOptions) {
    this.fetchFn = opts.fetch ?? (globalThis.fetch as unknown as FetchLike);
  }

  async createTask(signal?: AbortSignal): Promise<BindTask> {
    const res = await this.fetchFn(this.opts.base, {
      method: 'POST',
      redirect: 'error', headers: { 'content-type': 'application/json', 'user-agent': this.opts.userAgent },
      body: JSON.stringify({ clientName: this.opts.clientName ?? 'DeepSeek Harness' }),
      signal,
    });
    const body = await safeJson(res);
    if (!res.ok) throw new BindHttpError(errorMessage(body, `获取二维码失败（HTTP ${res.status}）`), res.status);
    const b = body as Record<string, unknown>;
    const taskId = str(b.taskId);
    const pollKey = str(b.pollKey);
    const connectUrl = str(b.connectUrl);
    const expiresAt = Date.parse(str(b.expiresAt));
    if (!taskId || !pollKey || !connectUrl || Number.isNaN(expiresAt)) throw new BindHttpError('获取二维码失败：返回内容不完整', res.status);
    return { taskId, pollKey, connectUrl, expiresAt };
  }

  async poll(task: BindTask, signal?: AbortSignal): Promise<PollStatus> {
    const res = await this.fetchFn(`${this.opts.base}/${encodeURIComponent(task.taskId)}`, {
      method: 'GET',
      redirect: 'error', headers: { 'x-poll-key': task.pollKey, 'user-agent': this.opts.userAgent },
      signal,
    });
    const body = await safeJson(res);
    // 任务不存在 / 钥匙不对：当作过期，换新码
    if (res.status === 404 || res.status === 410) return { status: 'expired' };
    if (!res.ok) throw new BindHttpError(errorMessage(body, `查询连接状态失败（HTTP ${res.status}）`), res.status);
    const b = body as Record<string, unknown>;
    switch (b.status) {
      case 'pending':
        return { status: 'pending' };
      case 'cancelled':
        return { status: 'cancelled' };
      case 'confirmed': {
        const result = parseResult(b.result);
        if (result === null) throw new BindHttpError('连接结果不完整', res.status);
        return { status: 'confirmed', result };
      }
      default:
        return { status: 'expired' };
    }
  }
}

export interface RunBindingCallbacks {
  /** 新二维码（含自动换码） */
  onTask(task: BindTask): void;
  /** 出错但还会重试（网络断了、服务端 5xx）。message 是给用户看的（bindErrorText），detail 是原始报错，记日志用 */
  onError(message: string, detail: string): void;
}

/**
 * 拿二维码 / 查连接状态出错时给用户看的话（用户 2026-12-05 定）。不再把后端原话露出来：
 * 正式站没上机器人时后端回的是「请先登录」，用户以为要去登录什么。页面会在后面接「，正在重试…」。
 * - 429：后端原话「操作太频繁，请稍后再试」本身看得懂，还告诉用户别再点了
 * - 根本没收到回应（断网、代理 / 防火墙拦了、域名解析不了、服务器没开）：让用户检查网络
 * - 收到了回应但不对（服务器出错、网站还没有这个功能、返回内容不全）：用户自己处理不了，只说拿不到
 */
export function bindErrorText(err: unknown): string {
  if (err instanceof BindHttpError) return err.status === 429 ? '操作太频繁，请稍后再试' : '暂时拿不到二维码';
  return '网络连不上 BuzBuzz，请检查网络';
}

export interface RunBindingOptions {
  pollIntervalMs?: number;
  /** 出错后多久重试 */
  retryDelaysMs?: number[];
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
  now?: () => number;
}

/**
 * 一直跑到拿到凭据或被 abort（abort 时 resolve null）。
 * refresh = 调用方 abort 掉这一轮、再调一次。
 */
export async function runBinding(
  client: BindClient,
  signal: AbortSignal,
  callbacks: RunBindingCallbacks,
  options: RunBindingOptions = {},
): Promise<BindResult | null> {
  const interval = options.pollIntervalMs ?? 2000;
  const retryDelays = options.retryDelaysMs ?? [2000, 5000, 10000, 30000];
  const sleep = options.sleep ?? abortableSleep;
  const now = options.now ?? Date.now;
  let failures = 0;
  let task: BindTask | null = null;

  while (!signal.aborted) {
    try {
      if (task === null || now() >= task.expiresAt) {
        task = await client.createTask(signal);
        failures = 0;
        callbacks.onTask(task);
      }
      await sleep(interval, signal);
      if (signal.aborted) break;
      const st = await client.poll(task, signal);
      failures = 0;
      if (st.status === 'confirmed') return st.result;
      if (st.status === 'expired' || st.status === 'cancelled') task = null;
    } catch (err) {
      if (signal.aborted) break;
      callbacks.onError(bindErrorText(err), err instanceof Error ? err.message : String(err));
      const delay = retryDelays[Math.min(failures, retryDelays.length - 1)] ?? 30000;
      failures += 1;
      await sleep(delay, signal).catch(() => undefined);
    }
  }
  return null;
}

function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolveSleep) => {
    if (signal.aborted) { resolveSleep(); return; }
    const timer = setTimeout(done, ms);
    function done(): void {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolveSleep();
    }
    signal.addEventListener('abort', done, { once: true });
  });
}

function parseResult(raw: unknown): BindResult | null {
  if (raw === null || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const appId = str(r.appId);
  const appSecret = str(r.secret ?? r.appSecret);
  if (!appId || !appSecret) return null;
  const out: BindResult = { appId, appSecret };
  const owner = str(r.ownerOpenid);
  if (owner) out.ownerOpenid = owner;
  const bot = r.bot as Record<string, unknown> | undefined;
  if (bot && typeof bot.name === 'string') {
    out.bot = {
      name: bot.name,
      avatarUrl: typeof bot.avatarUrl === 'string' ? bot.avatarUrl : null,
      ownerName: typeof r.ownerName === 'string' ? r.ownerName : null,
    };
  }
  return out;
}

async function safeJson(res: { json(): Promise<unknown> }): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function errorMessage(body: unknown, fallback: string): string {
  if (body !== null && typeof body === 'object' && typeof (body as { message?: unknown }).message === 'string') {
    return (body as { message: string }).message;
  }
  return fallback;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
