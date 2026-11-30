/**
 * BuzBuzz 插件页（设置页栏目、左边栏页面共用同一个组件）。
 * 照 BuzBuzz 仓库交接包《养鱼一期-界面设计稿》§11：未连接直接显示二维码；已连接只留「人设」和「在群聊里」。
 */
import { createElement as h, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ACTION_PATH,
  DEFAULT_SETTINGS,
  PERSONA_MAX,
  QQ_PATH,
  SETTINGS_PATH,
  STATE_PATH,
  type ActionResponse,
  type BotProfile,
  type PluginAction,
  type PluginSettings,
  type PluginState,
  type QqMigrationResult,
  type QqMigrationView,
  type QqSessionView,
  type ReplyIssue,
} from '../shared/buzbuzz-protocol.ts';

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
    showManual
      ? h(ManualForm, {
        onDone: () => setManual(false),
        // 从「已停下」那张卡进来的：点「改用扫码连接」就真的去扫码，而不是回到停下的卡
        onQr: () => { setManual(false); if (state.phase === 'stopped') void run({ action: 'change' }); },
        run,
      })
      : h(StatusCard, { state, run, onManual: () => setManual(true) }),
    state.phase === 'binding' ? null : h(SettingsCard),
    state.phase === 'connected' ? h(QqMigrationCard) : null,
  );
}

// ── 从 QQ 搬过来（只有这台电脑上用过 DSH 的 QQ 机器人插件才显示） ──

function fmtDate(ms: number | null | undefined): string {
  if (!ms) return '未知';
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function QqMigrationCard(): ReactNode {
  const [view, setView] = useState<QqMigrationView | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [inherit, setInherit] = useState(true);
  const [importHistory, setImportHistory] = useState(true);
  const [status, setStatus] = useState<{ kind: 'idle' } | { kind: 'running' } | { kind: 'done'; text: string } | { kind: 'error'; text: string }>({ kind: 'idle' });

  const load = useCallback(async () => {
    try {
      const res = await fetch(QQ_PATH, { cache: 'no-store' });
      if (!res.ok) return;
      const v = (await res.json()) as QqMigrationView;
      setView(v);
      const dms = v.sessions.filter((s) => s.kind === 'c2c' && s.found);
      setPick((cur) => cur ?? dms[0]?.sessionId ?? null);
    } catch { /* 插件没这个接口：不显示 */ }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (!view || !view.available) return null;
  const dms = view.sessions.filter((s) => s.kind === 'c2c' && s.found);
  const groups = view.sessions.filter((s) => s.kind === 'group');
  const imported = new Set(view.record.imported.map((x) => x.sessionId));
  const picked = dms.find((s) => s.sessionId === pick) ?? null;
  const alreadyImported = picked ? imported.has(picked.sessionId) : false;
  const wantImport = importHistory && !alreadyImported && view.canRead;

  const start = async (): Promise<void> => {
    if (!picked) return;
    setStatus({ kind: 'running' });
    try {
      const res = await fetch(QQ_PATH, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: picked.sessionId, inherit, importHistory: wantImport }) });
      const r = (await res.json().catch(() => null)) as QqMigrationResult | null;
      if (!r || !r.ok) { setStatus({ kind: 'error', text: r?.error ?? `失败了（${res.status}）` }); void load(); return; }
      const parts: string[] = [];
      if (r.imported !== undefined) parts.push(`导入了 ${r.imported} 条聊天记录${r.skipped ? `（${r.skipped} 条空的或太长，跳过了）` : ''}，去 BuzBuzz 私聊里看看`);
      if (r.inherited) parts.push('机器人在 BuzBuzz 私聊里会接着 QQ 上的对话聊，记得以前聊过的内容');
      setStatus({ kind: 'done', text: parts.join('；') });
      void load();
    } catch (err) {
      setStatus({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    }
  };

  const describe = (s: QqSessionView): string => {
    const bits = [`QQ 用户 …${s.peerTail}`, `最后聊天 ${fmtDate(s.lastActive)}`];
    if (s.userCount !== undefined) bits.push(`你说了 ${s.userCount} 句、机器人回了 ${s.botCount ?? 0} 句`);
    return bits.join(' · ');
  };

  return h('div', { className: 'bbz-card' },
    h('p', { className: 'bbz-section-title' }, '从 QQ 搬过来'),
    h('p', { className: 'bbz-small', style: { marginTop: 0 } },
      '这台电脑上的 DeepSeek Harness 以前在 QQ 上养过机器人。可以让它在 BuzBuzz 私聊里接着 QQ 上的对话聊，还能把 QQ 私聊记录导进 BuzBuzz。'),
    dms.length === 0
      ? h('p', { className: 'bbz-hint' }, '没找到 QQ 私聊的记录文件。')
      : h('div', null,
        h('span', { className: 'bbz-label', style: { display: 'block', marginTop: 12 } }, '选你和机器人在 QQ 上的那段私聊'),
        ...dms.map((s) => h('label', { key: s.sessionId, className: 'bbz-choice' },
          h('input', { type: 'radio', name: 'bbz-qq-session', checked: pick === s.sessionId, onChange: () => setPick(s.sessionId) }),
          h('span', null,
            h('span', null, s.lastUserText ? `「${s.lastUserText}」` : '（没读出内容）'),
            imported.has(s.sessionId) ? h('span', { className: 'bbz-badge', style: { marginLeft: 6 } }, '已导入') : null,
            view.record.inheritedDm?.sessionId === s.sessionId ? h('span', { className: 'bbz-badge bbz-badge-on', style: { marginLeft: 6 } }, '正在接着聊') : null,
            h('br'),
            h('span', { className: 'bbz-small' }, describe(s)),
          ),
        )),
        h('div', { style: { marginTop: 8 } },
          h('label', { className: 'bbz-choice' },
            h('input', { type: 'checkbox', checked: inherit, onChange: (e: { target: { checked: boolean } }) => setInherit(e.target.checked) }),
            h('span', null, h('span', null, '接着这段对话聊'), h('br'),
              h('span', { className: 'bbz-small' }, '机器人记得在 QQ 上聊过的内容；BuzBuzz 私聊里之前的对话它就不记得了'))),
          h('label', { className: 'bbz-choice' },
            h('input', { type: 'checkbox', checked: wantImport, disabled: alreadyImported || !view.canRead,
              onChange: (e: { target: { checked: boolean } }) => setImportHistory(e.target.checked) }),
            h('span', null, h('span', null, '把聊天记录导进 BuzBuzz 私聊'), h('br'),
              h('span', { className: 'bbz-small' },
                alreadyImported ? '这段已经导入过了'
                  : !view.canRead ? '当前 DeepSeek Harness 版本读不出聊天记录，升级后再试'
                    : '只导文字，保留原来的时间；图片、文件不导'))),
        ),
        !view.ready ? h('p', { className: 'bbz-error' }, '不知道你在 BuzBuzz 上是谁：点上面的「更换机器人」重新扫码连接一次再来。') : null,
        status.kind === 'done' ? h('p', { className: 'bbz-hint' }, status.text) : null,
        status.kind === 'error' ? h('p', { className: 'bbz-error' }, status.text) : null,
        h('div', { className: 'bbz-actions' },
          h('button', { className: 'bbz-btn bbz-primary', disabled: !picked || !view.ready || status.kind === 'running' || (!inherit && !wantImport),
            onClick: () => void start() }, status.kind === 'running' ? '正在搬…' : '开始'),
        ),
      ),
    groups.length > 0
      ? h('p', { className: 'bbz-small', style: { marginTop: 12 } },
        `还找到 ${groups.length} 个 QQ 群的对话。群聊记录里是别人说的话，不导进 BuzBuzz；机器人进了 BuzBuzz 的群以后会从头认识大家。`)
      : null,
  );
}

// ── 连接状态 ──

function StatusCard({ state, run, onManual }: {
  state: PluginState;
  run: (a: PluginAction) => Promise<ActionResponse>;
  onManual: () => void;
}): ReactNode {
  switch (state.phase) {
    case 'binding':
      return h(BindingCard, { state, run, onManual });
    case 'connecting':
      return h(ConnectingCard, { state, run });
    case 'connected':
      return h(ConnectedCard, { bot: state.bot, appId: state.appId, issue: state.replyIssue ?? null, run });
    case 'stopped':
      return h('div', { className: 'bbz-card' },
        h(BotHeader, { bot: state.bot, appId: state.appId, online: false }),
        h('p', { className: 'bbz-error', style: { marginTop: 12 } }, state.message),
        h('div', { className: 'bbz-row', style: { justifyContent: 'flex-start', marginTop: 12 } },
          state.reason === 'failed' ? h('button', { className: 'bbz-btn bbz-primary', onClick: () => void run({ action: 'retry' }) }, '重试') : null,
          h('button', { className: `bbz-btn${state.reason === 'failed' ? '' : ' bbz-primary'}`, onClick: () => void run({ action: 'change' }) }, '重新扫码连接'),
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
    h('p', { className: 'bbz-title' }, '扫码连接 BuzBuzz'),
    h('p', { className: 'bbz-hint' }, '用已登录 BuzBuzz 的手机扫码，或在浏览器里打开，选好机器人后自动连接'),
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

function ConnectedCard({ bot, appId, issue, run }: {
  bot: BotProfile | null; appId: string; issue: ReplyIssue | null; run: (a: PluginAction) => Promise<ActionResponse>;
}): ReactNode {
  const [confirm, setConfirm] = useState<null | 'change' | 'disconnect'>(null);
  const name = bot?.name ?? '机器人';
  return h('div', { className: 'bbz-card' },
    h(BotHeader, { bot, appId, online: true }),
    issue ? h('p', { className: 'bbz-error', style: { marginTop: 12 } }, issue.text) : null,
    h('div', { className: 'bbz-row', style: { justifyContent: 'flex-start', marginTop: 12 } },
      h('button', { className: 'bbz-btn', onClick: () => setConfirm('change') }, '更换机器人'),
      h('button', { className: 'bbz-btn bbz-danger', onClick: () => setConfirm('disconnect') }, '断开连接'),
    ),
    confirm === null ? null : h('div', { className: 'bbz-confirm' },
      h('p', { className: 'bbz-hint' }, confirm === 'change'
        ? `换成另一个机器人？「${name}」会在 BuzBuzz 上显示离线，之后还可以再连回来。`
        : `断开和「${name}」的连接？它会在 BuzBuzz 上显示离线，发给它的消息先暂存（最多 24 小时）。`),
      h('div', { className: 'bbz-actions' },
        h('button', { className: 'bbz-btn', onClick: () => setConfirm(null) }, '取消'),
        h('button', {
          className: `bbz-btn ${confirm === 'disconnect' ? 'bbz-danger' : 'bbz-primary'}`,
          onClick: () => { setConfirm(null); void run({ action: confirm }); },
        }, confirm === 'change' ? '更换' : '断开'),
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
        [online ? '已连接到 BuzBuzz' : 'BuzBuzz 机器人', bot?.ownerName ? `创建者：${bot.ownerName}` : `编号 ${appId}`].join(' · ')),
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
      h('button', { className: 'bbz-link', onClick: onQr }, '改用扫码连接'),
      h('button', { className: 'bbz-btn bbz-primary', disabled: busy || appId.trim() === '' || secret.trim() === '', onClick: () => void submit() }, busy ? '正在验证…' : '保存'),
    ),
  );
}

// ── 人设、在群聊里 ──

function SettingsCard(): ReactNode {
  const [settings, setSettings] = useState<PluginSettings | null>(null);
  const [saved, setSaved] = useState<PluginSettings | null>(null);
  const [status, setStatus] = useState<{ kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'error'; text: string }>({ kind: 'idle' });

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const res = await fetch(SETTINGS_PATH, { cache: 'no-store' });
        const body = (await res.json()) as { settings?: PluginSettings };
        const s = body.settings ?? DEFAULT_SETTINGS;
        if (alive) { setSettings(s); setSaved(s); }
      } catch {
        if (alive) { setSettings(DEFAULT_SETTINGS); setSaved(DEFAULT_SETTINGS); }
      }
    })();
    return () => { alive = false; };
  }, []);

  if (settings === null) return null;
  const dirty = JSON.stringify(settings) !== JSON.stringify(saved);
  const patch = (p: Partial<PluginSettings>): void => { setSettings({ ...settings, ...p }); setStatus({ kind: 'idle' }); };

  const save = async (): Promise<void> => {
    setStatus({ kind: 'saving' });
    try {
      const res = await fetch(SETTINGS_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(settings) });
      const body = (await res.json()) as { ok?: boolean; settings?: PluginSettings; error?: string };
      if (!res.ok || !body.ok || !body.settings) { setStatus({ kind: 'error', text: body.error ?? '保存失败' }); return; }
      setSettings(body.settings);
      setSaved(body.settings);
      setStatus({ kind: 'saved' });
    } catch (err) {
      setStatus({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    }
  };

  return h('div', { className: 'bbz-card' },
    // 照 DSH 官方 QQ 插件的「个性化提示词」：群聊、私聊两份分开（用户 2026-11-30），先群聊后私聊
    h('p', { className: 'bbz-section-title' }, '人设'),
    h('div', { className: 'bbz-field' },
      h('span', { className: 'bbz-label' }, '群聊人设'),
      h('textarea', {
        className: 'bbz-textarea', value: settings.groupPersona, maxLength: PERSONA_MAX,
        placeholder: '在群聊里它是谁、怎么说话……只在群聊里用',
        onChange: (e: { target: { value: string } }) => patch({ groupPersona: e.target.value }),
      }),
      h('span', { className: 'bbz-count' }, `${settings.groupPersona.length} / ${PERSONA_MAX}`),
    ),
    h('div', { className: 'bbz-field' },
      h('span', { className: 'bbz-label' }, '私聊人设'),
      h('textarea', {
        className: 'bbz-textarea', value: settings.dmPersona, maxLength: PERSONA_MAX,
        placeholder: '和你私聊时它是谁、怎么说话……只在私聊里用',
        onChange: (e: { target: { value: string } }) => patch({ dmPersona: e.target.value }),
      }),
      h('span', { className: 'bbz-count' }, `${settings.dmPersona.length} / ${PERSONA_MAX}`),
    ),

    h('p', { className: 'bbz-section-title', style: { marginTop: 8 } }, '在群聊里'),
    h(Choice, {
      checked: settings.groupMode === 'mention', onSelect: () => patch({ groupMode: 'mention' }),
      title: '只回复 @ 它的消息', note: '有人 @ 它或回复它的消息时才说话',
    }),
    h(Choice, {
      checked: settings.groupMode === 'proactive', onSelect: () => patch({ groupMode: 'proactive' }),
      title: '也可以主动说话', note: '有人叫它的名字时也会接话，偶尔自己插一句。每个频道每小时最多 5 句；社区关掉「允许机器人主动发言」时不生效',
    }),

    h('div', { className: 'bbz-actions', style: { marginTop: 12 } },
      status.kind === 'saved' && !dirty ? h('span', { className: 'bbz-small' }, '已保存，下一条消息就生效') : null,
      status.kind === 'error' ? h('span', { className: 'bbz-error' }, status.text) : null,
      h('button', { className: 'bbz-btn bbz-primary', disabled: !dirty || status.kind === 'saving', onClick: () => void save() },
        status.kind === 'saving' ? '正在保存…' : '保存'),
    ),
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
