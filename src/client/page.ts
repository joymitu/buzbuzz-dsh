/**
 * BuzBuzz 插件页（设置页栏目、左边栏页面共用同一个组件）。
 * 照 BuzBuzz 仓库交接包《养大肥鱼一期-界面设计稿》§11：未连接只显示二维码；绑定后下面才有人设、基础设置、导入聊天记录。
 */
import { createElement as h, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ACTION_PATH,
  DEFAULT_SETTINGS,
  PERSONA_MAX,
  IMPORT_PATH,
  SETTINGS_PATH,
  GROUPS_ENABLED,
  STATE_PATH,
  UPDATE_PATH,
  type ActionResponse,
  type BotProfile,
  type PluginAction,
  type PluginSettings,
  type PluginState,
  type ImportBatchResult,
  type UpdateInfo,
  type ReplyIssue,
} from '../shared/buzbuzz-protocol.ts';
import { IMPORT_FILE_MAX, importBatches, importPrompt, parseChatExport, type ParseResult } from '../shared/chat-import.ts';

type Loaded =
  | { kind: 'loading' }
  /** 接口暂时不存在：插件没启用或正在重新加载 */
  | { kind: 'gone' }
  | { kind: 'ok'; state: PluginState };

function usePluginState(): { loaded: Loaded; refresh: () => void } {
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const tickRef = useRef(0);
  const load = useCallback(async () => {
    const tick = ++tickRef.current;
    try {
      const res = await fetch(STATE_PATH, { cache: 'no-store' });
      if (tick !== tickRef.current) return;
      if (!res.ok) { setLoaded({ kind: 'gone' }); return; }
      setLoaded({ kind: 'ok', state: (await res.json()) as PluginState });
    } catch {
      if (tick === tickRef.current) setLoaded({ kind: 'gone' });
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => { void load(); }, 1500);
    return () => clearInterval(timer);
  }, [load]);
  return { loaded, refresh: () => { void load(); } };
}

async function postAction(action: PluginAction): Promise<ActionResponse> {
  try {
    const res = await fetch(ACTION_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(action) });
    const body = (await res.json().catch(() => null)) as ActionResponse | null;
    return body ?? { ok: res.ok, error: res.ok ? undefined : `请求失败（${res.status}）` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function BuzBuzzPanel(): ReactNode {
  const { loaded, refresh } = usePluginState();
  const [manual, setManual] = useState(false);

  const run = useCallback(async (action: PluginAction): Promise<ActionResponse> => {
    const r = await postAction(action);
    refresh();
    return r;
  }, [refresh]);

  if (loaded.kind === 'loading') {
    return h('div', { className: 'bbz-wrap' }, h('div', { className: 'bbz-card bbz-center' }, h('div', { className: 'bbz-spinner' })));
  }
  if (loaded.kind === 'gone') {
    return h('div', { className: 'bbz-wrap' }, h('div', { className: 'bbz-card bbz-center' },
      h('p', { className: 'bbz-hint' }, '插件没有启用，或者正在重新加载，稍等一下。'),
      h('p', { className: 'bbz-small' }, '一直这样的话，在「插件」里确认 BuzBuzz 插件已启用。'),
    ));
  }

  const state = loaded.state;
  const showManual = manual && (state.phase === 'binding' || state.phase === 'stopped');
  return h('div', { className: 'bbz-wrap' },
    h(UpdateBanner),
    showManual
      ? h(ManualForm, {
        onDone: () => setManual(false),
        // 从「已停下」那张卡进来的：点「改用扫码连接」就真的去扫码，而不是回到停下的卡
        onQr: () => { setManual(false); if (state.phase === 'stopped') void run({ action: 'change' }); },
        run,
      })
      : h(StatusCard, { state, run, onManual: () => setManual(true), onRefresh: refresh }),
    // 人设、基础设置只在绑定过机器人后显示（用户 2026-12-02：还没绑定就不要人设框和基础设置；推翻 12-01「一直显示」）。
    // 扫码中、手动填写中都不显示；连接中 / 已停下（本机有凭据）照旧显示
    state.phase === 'binding' || showManual ? null : h(SettingsCard),
    // 导入聊天记录只给创建时选了导入的机器人（BuzBuzz V70）；老后端不给这个字段时照旧显示
    state.phase === 'connected' && state.bot?.importAllowed !== false ? h(ImportCard, { botName: state.bot?.name ?? '机器人' }) : null,
  );
}

// ── 插件有新版本：提示，点一下用 DSH 自己的命令更新，装完重启 DSH 生效 ──

function UpdateBanner(): ReactNode {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => fetch(UPDATE_PATH, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((v) => { if (alive && v) setInfo(v as UpdateInfo); }).catch(() => {});
    void load();
    const t = setInterval(load, 10 * 60_000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  if (!info || info.status === 'idle' || !info.latest) return null;
  const update = async (): Promise<void> => {
    setInfo({ ...info, status: 'updating' });
    try {
      const r = await fetch(UPDATE_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      setInfo((await r.json()) as UpdateInfo);
    } catch (err) {
      setInfo({ ...info, status: 'error', error: err instanceof Error ? err.message : String(err) });
    }
  };
  return h('div', { className: 'bbz-card bbz-update' },
    info.status === 'done'
      ? h('p', { className: 'bbz-hint' }, `已更新到 ${info.latest}，重启 DeepSeek Harness 后生效。`)
      : h('div', { className: 'bbz-row' },
        h('span', { className: 'bbz-hint', style: { flex: 1 } }, `BuzBuzz 插件有新版本 ${info.latest}（现在是 ${info.current}）`),
        h('button', { className: 'bbz-btn bbz-primary', disabled: info.status === 'updating', onClick: () => void update() },
          info.status === 'updating' ? '更新中…' : '更新')),
    info.status === 'error' && info.error ? h('p', { className: 'bbz-error' }, info.error) : null,
  );
}

// ── 导入聊天记录（用户 2026-11-30：给提示词让用户发给自己的 DSH，DSH 从自己的会话记录里打包成文件；我们只解析；BuzBuzz 网页「机器人管理」里有一样的入口） ──


function fmtDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

function ImportCard({ botName }: { botName: string }): ReactNode {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [done, setDone] = useState<{ imported: number; skipped: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = async (f: File | undefined): Promise<void> => {
    if (!f) return;
    setDone(null); setError(null); setParsed(null); setFileName(f.name);
    if (f.size > IMPORT_FILE_MAX) { setParsed({ ok: false, errors: ['文件太大了（最多 10MB），请分成几份分别导入'] }); return; }
    setParsed(parseChatExport(await f.text()));
  };

  const run = async (): Promise<void> => {
    if (!parsed?.ok || progress) return;
    const batches = importBatches(parsed.messages);
    let imported = 0, skipped = 0;
    setError(null);
    try {
      for (let i = 0; i < batches.length; i++) {
        setProgress(batches.length > 1 ? `导入中 ${i + 1}/${batches.length}…` : '导入中…');
        const res = await fetch(IMPORT_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: batches[i] }) });
        const r = (await res.json().catch(() => null)) as ImportBatchResult | null;
        if (!r || !r.ok) throw new Error(r?.error ?? `导入失败（${res.status}）`);
        imported += r.imported ?? 0; skipped += r.skipped ?? 0;
      }
      setDone({ imported, skipped });
      setParsed(null); setFileName(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`${msg}${imported > 0 ? `（已经导入 ${imported} 条，再导一次不会重复）` : ''}`);
    } finally { setProgress(null); }
  };

  return h('div', { className: 'bbz-card' },
    h('p', { className: 'bbz-section-title' }, '导入聊天记录'),
    h('p', { className: 'bbz-hint' }, `把你以前和「${botName}」的私聊记录搬过来：聊天记录会出现在 BuzBuzz 的私聊里，机器人也会记得这些对话。`),
    h('div', { className: 'bbz-field' },
      h('span', { className: 'bbz-label' }, '1. 复制提示词，在你电脑上的 DeepSeek Harness 里新建一个对话发给它，它会用 BuzBuzz 插件自带的脚本，把你们以前的私聊导出到桌面的 buzbuzz-chat.json。中途它会问你是否允许，点「允许一次」就行'),
      h('textarea', { className: 'bbz-textarea bbz-textarea-sm', readOnly: true, value: importPrompt() }),
      h('div', { className: 'bbz-row', style: { justifyContent: 'flex-start' } },
        h('button', { className: 'bbz-btn', onClick: () => void copyText(importPrompt()).then((ok) => setCopied(ok ? '已复制' : '复制失败，请手动选中复制')) }, '复制提示词'),
        copied ? h('span', { className: 'bbz-small' }, copied) : null),
    ),
    h('div', { className: 'bbz-field' },
      h('span', { className: 'bbz-label' }, '2. 选中桌面上的 buzbuzz-chat.json（里面是你们完整的私聊，导入前可以先打开看看）'),
      h('div', { className: 'bbz-row', style: { justifyContent: 'flex-start' } },
        h('button', { className: 'bbz-btn', disabled: !!progress, onClick: () => fileRef.current?.click() }, fileName ? '重新选择' : '选择文件'),
        fileName ? h('span', { className: 'bbz-small' }, fileName) : null),
      h('input', { ref: fileRef, type: 'file', accept: '.json,.txt,application/json,text/plain', hidden: true,
        onChange: (e: { target: HTMLInputElement }) => { void choose(e.target.files?.[0]); e.target.value = ''; } }),
    ),
    parsed && !parsed.ok
      ? h('div', { className: 'bbz-error' }, h('div', null, '这份文件导不了：'), ...parsed.errors.map((x, i) => h('div', { key: i }, `· ${x}`)))
      : null,
    parsed?.ok
      ? h('p', { className: 'bbz-hint' }, `共 ${parsed.messages.length} 条：你说的 ${parsed.mine} 条，机器人说的 ${parsed.bot} 条；`
        + (fmtDay(parsed.first) === fmtDay(parsed.last) ? fmtDay(parsed.first) : `${fmtDay(parsed.first)} 到 ${fmtDay(parsed.last)}`))
      : null,
    error ? h('p', { className: 'bbz-error' }, error) : null,
    done && done.imported === 0
      ? h('p', { className: 'bbz-hint' }, '这些记录都已经导入过了（或没通过审核），没有新导入的。')
      : done
      ? h('p', { className: 'bbz-hint' }, `导入好了：${done.imported} 条${done.skipped > 0 ? `，跳过 ${done.skipped} 条（已经导入过的，或没通过审核的）` : ''}。`
        + `去 BuzBuzz 和「${botName}」的私聊里就能看到，机器人也会记得这些对话（会先整理成要点）。`)
      : null,
    h('div', { className: 'bbz-actions' },
      h('span', { className: 'bbz-small', style: { flex: 1 } }, '只导你和这个机器人的私聊。同一份记录导两次不会重复。'),
      h('button', { className: 'bbz-btn bbz-primary', disabled: !parsed?.ok || !!progress, onClick: () => void run() }, progress ?? '导入'),
    ),
  );
}

// ── 连接状态 ──

function StatusCard({ state, run, onManual, onRefresh }: {
  state: PluginState;
  run: (a: PluginAction) => Promise<ActionResponse>;
  onManual: () => void;
  onRefresh: () => void;
}): ReactNode {
  switch (state.phase) {
    case 'binding':
      return h(BindingCard, { state, run, onManual });
    case 'connecting':
      return h(ConnectingCard, { state, run });
    case 'connected':
      return h(ConnectedCard, { bot: state.bot, appId: state.appId, issue: state.replyIssue ?? null, run, onRefresh });
    case 'stopped':
      return h('div', { className: 'bbz-card' },
        h(BotHeader, { bot: state.bot, appId: state.appId, online: false }),
        h('p', { className: 'bbz-error', style: { marginTop: 12 } }, state.message),
        h('div', { className: 'bbz-row', style: { justifyContent: 'flex-start', marginTop: 12 } },
          state.reason === 'failed' ? h('button', { className: 'bbz-btn bbz-primary', onClick: () => void run({ action: 'retry' }) }, '重试') : null,
          h('button', { className: `bbz-btn${state.reason === 'failed' ? '' : ' bbz-primary'}`, onClick: () => void run({ action: 'change' }) }, '重新扫码绑定'),
          h('button', { className: 'bbz-btn', onClick: onManual }, '手动填写'),
        ),
      );
  }
}

function BindingCard({ state, run, onManual }: {
  state: Extract<PluginState, { phase: 'binding' }>;
  run: (a: PluginAction) => Promise<ActionResponse>;
  onManual: () => void;
}): ReactNode {
  const qr = state.qr;
  return h('div', { className: 'bbz-card bbz-center' },
    qr?.svg
      ? h('img', { className: 'bbz-qr', src: qr.svg, alt: '连接 BuzBuzz 的二维码', width: 180, height: 180 })
      : h('div', { className: 'bbz-qr-empty' }, qr ? '二维码暂时显示不了' : h('div', { className: 'bbz-spinner' })),
    // 文案照官方 QQ 插件的绑定页（用户 2026-12-01）
    state.notice ? h('p', { className: 'bbz-error', style: { marginTop: 0, marginBottom: 12 } }, state.notice) : null,
    h('p', { className: 'bbz-title' }, '扫码绑定 BuzBuzz 机器人'),
    h('p', { className: 'bbz-hint' }, '使用手机扫描二维码（已登录 BuzBuzz），选好或新建一个机器人完成绑定'),
    qr ? h('a', { className: 'bbz-link', href: qr.url, target: '_blank', rel: 'noreferrer' }, '二维码显示异常？在浏览器中打开') : null,
    state.error ? h('p', { className: 'bbz-error' }, `${state.error}，正在重试…`) : null,
    h('div', { className: 'bbz-row', style: { marginTop: 8 } },
      h('button', { className: 'bbz-btn', onClick: () => void run({ action: 'refresh' }) }, '刷新二维码'),
      h('button', { className: 'bbz-btn', onClick: onManual }, '手动填写'),
    ),
    h('p', { className: 'bbz-small' }, '二维码过期会自动换新'),
  );
}

function ConnectingCard({ state, run }: {
  state: Extract<PluginState, { phase: 'connecting' }>;
  run: (a: PluginAction) => Promise<ActionResponse>;
}): ReactNode {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const slow = now - state.since > 30_000;
  return h('div', { className: 'bbz-card' },
    state.bot ? h(BotHeader, { bot: state.bot, appId: state.appId, online: false }) : null,
    h('div', { className: 'bbz-center', style: { marginTop: state.bot ? 16 : 0 } },
      h('div', { className: 'bbz-spinner' }),
      h('p', { className: 'bbz-hint' }, state.reconnecting ? '连接断开了，正在重连…' : '已确认 · 正在连接机器人，稍候…'),
      slow ? h('p', { className: 'bbz-small' }, '一直没好？检查一下网络，或者点「重试」。') : null,
      slow ? h('button', { className: 'bbz-btn', onClick: () => void run({ action: 'retry' }) }, '重试') : null,
    ),
  );
}

function ConnectedCard({ bot, appId, issue, run, onRefresh }: {
  bot: BotProfile | null; appId: string; issue: ReplyIssue | null; run: (a: PluginAction) => Promise<ActionResponse>; onRefresh: () => void;
}): ReactNode {
  const [confirm, setConfirm] = useState<null | 'change' | 'disconnect'>(null);
  const name = bot?.name ?? '机器人';
  return h('div', { className: 'bbz-card' },
    h(BotHeader, { bot, appId, online: true }),
    issue ? h('p', { className: 'bbz-error', style: { marginTop: 12 } }, issue.text) : null,
    h('p', { className: 'bbz-small', style: { marginTop: 12 } },
      GROUPS_ENABLED
        ? `去 BuzBuzz 的私聊里和「${name}」说话；想让它进群，在私聊页右上角点「添加到群聊」。`
        : `去 BuzBuzz 的私聊里和「${name}」说话。`),
    h('div', { className: 'bbz-row', style: { justifyContent: 'flex-start', marginTop: 12 } },
      // 按钮照官方 QQ 插件：刷新状态 / 更换 / 解绑
      h('button', { className: 'bbz-btn', onClick: onRefresh }, '刷新状态'),
      h('button', { className: 'bbz-btn', onClick: () => setConfirm('change') }, '更换机器人'),
      h('button', { className: 'bbz-btn bbz-danger', onClick: () => setConfirm('disconnect') }, '解绑'),
    ),
    // 用户 2026-12-02：点了解绑没看到提示（原来是卡片底下一小块，不显眼）。改成居中弹窗，照官方 QQ 插件的「确定解绑吗？」
    confirm === null ? null : h('div', { className: 'bbz-mask', onClick: () => setConfirm(null) },
      h('div', { className: 'bbz-dialog', role: 'alertdialog', 'aria-modal': true, onClick: (e: { stopPropagation: () => void }) => e.stopPropagation() },
        h('p', { className: 'bbz-dialog-title' }, confirm === 'change' ? '换成另一个机器人？' : '确定解绑吗？'),
        h('p', { className: 'bbz-hint' }, confirm === 'change'
          ? `「${name}」会立即下线，插件回到扫码绑定，可以选别的机器人。之后还可以再连回来。`
          : `解绑后「${name}」立即下线，插件回到扫码绑定。它还在 BuzBuzz 上，之后可以再绑回来。`),
        h('div', { className: 'bbz-actions', style: { marginTop: 16 } },
          h('button', { className: 'bbz-btn', onClick: () => setConfirm(null) }, '取消'),
          h('button', {
            className: `bbz-btn ${confirm === 'disconnect' ? 'bbz-danger-fill' : 'bbz-primary'}`,
            onClick: () => { setConfirm(null); void run({ action: confirm }); },
          }, confirm === 'change' ? '更换' : '解绑'),
        ),
      ),
    ),
  );
}

function BotHeader({ bot, appId, online }: { bot: BotProfile | null; appId: string; online: boolean }): ReactNode {
  const name = bot?.name ?? `机器人 ${appId}`;
  return h('div', { className: 'bbz-bot' },
    bot?.avatarUrl
      ? h('img', { className: 'bbz-avatar', src: bot.avatarUrl, alt: '' })
      : h('div', { className: 'bbz-avatar', 'aria-hidden': true }, name.slice(0, 1)),
    h('div', { className: 'bbz-bot-main' },
      h('div', { className: 'bbz-bot-name' },
        h('span', null, name),
        h('span', { className: `bbz-badge${online ? ' bbz-badge-on' : ''}` }, online ? '在线' : '离线'),
      ),
      h('p', { className: 'bbz-small', style: { marginTop: 2 } },
        [online ? '已连接到 BuzBuzz' : 'BuzBuzz 机器人', `编号 ${appId}`, bot?.ownerName ? `创建者：${bot.ownerName}` : null].filter(Boolean).join(' · ')),
    ),
  );
}

// ── 手动填写 ──

function ManualForm({ onDone, onQr, run }: { onDone: () => void; onQr: () => void; run: (a: PluginAction) => Promise<ActionResponse> }): ReactNode {
  const [appId, setAppId] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const r = await run({ action: 'manual', appId, appSecret: secret });
    setBusy(false);
    if (r.ok) { setSecret(''); onDone(); } else setError(r.error ?? '保存失败');
  };
  return h('div', { className: 'bbz-card' },
    h('p', { className: 'bbz-section-title' }, '手动填写'),
    h('p', { className: 'bbz-small', style: { marginBottom: 12 } }, '编号和密钥在 BuzBuzz：机器人资料卡 →「机器人管理」→「连接信息」。'),
    h('label', { className: 'bbz-field' },
      h('span', { className: 'bbz-label' }, '编号（AppID）'),
      h('input', { className: 'bbz-input', value: appId, inputMode: 'numeric', autoComplete: 'off', onChange: (e: { target: { value: string } }) => setAppId(e.target.value) }),
    ),
    h('label', { className: 'bbz-field' },
      h('span', { className: 'bbz-label' }, '密钥（AppSecret）'),
      h('input', { className: 'bbz-input', type: 'password', value: secret, autoComplete: 'off', onChange: (e: { target: { value: string } }) => setSecret(e.target.value) }),
    ),
    error ? h('p', { className: 'bbz-error' }, error) : null,
    h('div', { className: 'bbz-actions', style: { marginTop: 8 } },
      h('button', { className: 'bbz-link', onClick: onQr }, '改用扫码绑定'),
      h('button', { className: 'bbz-btn bbz-primary', disabled: busy || appId.trim() === '' || secret.trim() === '', onClick: () => void submit() }, busy ? '正在验证…' : '保存'),
    ),
  );
}

// ── 人设、在群聊里 ──

function SettingsCard(): ReactNode {
  const [settings, setSettings] = useState<PluginSettings | null>(null);
  const [saved, setSaved] = useState<PluginSettings | null>(null);
  const [status, setStatus] = useState<{ kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; warn?: string; reconnect?: boolean } | { kind: 'error'; text: string }>({ kind: 'idle' });
  // 人设跟 BuzBuzz 网页「机器人管理 → 人设」互相同步：网页那边改了，回到这页（或每 5 秒）重新读一次；正在改、没保存时不打断
  const dirtyRef = useRef(false);
  useEffect(() => {
    let alive = true;
    const load = async (first: boolean): Promise<void> => {
      if (!first && dirtyRef.current) return;
      try {
        const res = await fetch(SETTINGS_PATH, { cache: 'no-store' });
        const body = (await res.json()) as { settings?: PluginSettings };
        const s = body.settings ?? DEFAULT_SETTINGS;
        if (alive && (first || !dirtyRef.current)) { setSettings(s); setSaved(s); }
      } catch {
        if (alive && first) { setSettings(DEFAULT_SETTINGS); setSaved(DEFAULT_SETTINGS); }
      }
    };
    void load(true);
    const timer = setInterval(() => { void load(false); }, 5000);
    const onFocus = (): void => { void load(false); };
    window.addEventListener('focus', onFocus);
    return () => { alive = false; clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, []);

  if (settings === null) return null;
  const dirty = JSON.stringify(settings) !== JSON.stringify(saved);
  dirtyRef.current = dirty;
  const patch = (p: Partial<PluginSettings>): void => { setSettings({ ...settings, ...p }); setStatus({ kind: 'idle' }); };

  const save = async (): Promise<void> => {
    setStatus({ kind: 'saving' });
    try {
      const res = await fetch(SETTINGS_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(settings) });
      const body = (await res.json()) as { ok?: boolean; settings?: PluginSettings; error?: string; personaError?: string };
      if (!res.ok || !body.ok || !body.settings) { setStatus({ kind: 'error', text: body.error ?? '保存失败' }); return; }
      setSettings(body.settings);
      setSaved(body.settings);
      const reconnect = saved !== null && saved.streaming !== body.settings.streaming;
      setStatus({ kind: 'saved', warn: body.personaError ? `已保存在这台电脑上，但没同步到 BuzBuzz：${body.personaError}。下次连上会自动同步` : undefined, reconnect });
    } catch (err) {
      setStatus({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    }
  };

  return h('div', { className: 'bbz-card' },
    // 群聊、私聊两份人设分开（用户 2026-11-30），先私聊后群聊
    h('p', { className: 'bbz-section-title' }, '人设'),
    h('div', { className: 'bbz-field' },
      // 群聊没开放时只有私聊，标题就叫「人设」下面一个框
      GROUPS_ENABLED ? h('span', { className: 'bbz-label' }, '私聊人设') : null,
      h('textarea', {
        className: 'bbz-textarea', value: settings.dmPersona, maxLength: PERSONA_MAX,
        placeholder: GROUPS_ENABLED ? '和你私聊时它是谁、怎么说话……只在私聊里用' : '它是谁、怎么跟你说话……',
        onChange: (e: { target: { value: string } }) => patch({ dmPersona: e.target.value }),
      }),
      h('span', { className: 'bbz-count' }, `${settings.dmPersona.length} / ${PERSONA_MAX}`),
      // 用户 2026-12-01：两边都能改、互相同步
      h('span', { className: 'bbz-small' }, '跟 BuzBuzz 网页「机器人管理 → 人设」同步，在哪边改都行'),
    ),
    !GROUPS_ENABLED ? null : h('div', { className: 'bbz-field' },
      h('span', { className: 'bbz-label' }, '群聊人设'),
      h('textarea', {
        className: 'bbz-textarea', value: settings.groupPersona, maxLength: PERSONA_MAX,
        placeholder: '在群聊里它是谁、怎么说话……只在群聊里用',
        onChange: (e: { target: { value: string } }) => patch({ groupPersona: e.target.value }),
      }),
      h('span', { className: 'bbz-count' }, `${settings.groupPersona.length} / ${PERSONA_MAX}`),
    ),

    // 一期群聊先不做（GROUPS_ENABLED）
    !GROUPS_ENABLED ? null : h('p', { className: 'bbz-section-title', style: { marginTop: 8 } }, '在群聊里'),
    !GROUPS_ENABLED ? null : h(Choice, {
      checked: settings.groupMode === 'mention', onSelect: () => patch({ groupMode: 'mention' }),
      title: '只回复 @ 它的消息', note: '有人 @ 它或回复它的消息时才说话',
    }),
    !GROUPS_ENABLED ? null : h(Choice, {
      checked: settings.groupMode === 'proactive', onSelect: () => patch({ groupMode: 'proactive' }),
      title: '也可以主动说话', note: '有人叫它的名字时也会接话，偶尔自己插一句。每个频道每小时最多 5 句；社区关掉「允许机器人主动发言」时不生效',
    }),

    // 基础设置（照官方 QQ 插件的设置页；用户 2026-12-01：不要选模型、显示工具调用结果、工作目录；群聊、服务范围一期不放）
    h('p', { className: 'bbz-section-title', style: { marginTop: 8 } }, '基础设置'),
    h('div', null,
      h(SwitchRow, { title: '流式输出', note: '边写边发，回复一段一段出现', on: settings.streaming, onChange: v => patch({ streaming: v }) }),
    ),
    h('div', { className: 'bbz-actions', style: { marginTop: 12 } },
      status.kind === 'saved' && !dirty ? h('span', { className: status.warn ? 'bbz-error' : 'bbz-small' },
        status.warn ?? (status.reconnect ? '已保存，正在重新连接一下，几秒后生效' : '已保存，下一条消息就生效')) : null,
      status.kind === 'error' ? h('span', { className: 'bbz-error' }, status.text) : null,
      h('button', { className: 'bbz-btn bbz-primary', disabled: !dirty || status.kind === 'saving', onClick: () => void save() },
        status.kind === 'saving' ? '正在保存…' : '保存'),
    ),
  );
}

function SwitchRow({ title, note, on, onChange }: { title: string; note: string; on: boolean; onChange: (v: boolean) => void }): ReactNode {
  return h('div', { className: 'bbz-setrow' },
    h('div', { className: 'bbz-setrow-main' }, h('span', null, title), h('span', { className: 'bbz-small' }, note)),
    h('button', { type: 'button', className: `bbz-switch${on ? ' on' : ''}`, role: 'switch', 'aria-checked': on, 'aria-label': title, onClick: () => onChange(!on) }),
  );
}

function Choice({ checked, onSelect, title, note }: { checked: boolean; onSelect: () => void; title: string; note: string }): ReactNode {
  return h('label', { className: 'bbz-choice' },
    h('input', { type: 'radio', name: 'bbz-group-mode', checked, onChange: onSelect }),
    h('span', null,
      h('span', null, title),
      h('br'),
      h('span', { className: 'bbz-small' }, note),
    ),
  );
}
