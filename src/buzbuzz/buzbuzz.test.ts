import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BindClient, runBinding, type FetchLike } from './bind-client.ts';
import { PluginController, classifyStartFailure, classifyStop, withNewBotMark, type GatewayHooks } from './controller.ts';
import { createImplicitMention } from './proactive.ts';
import { parseBotProfile } from './profile.ts';
import { parseAction } from './routes.ts';
import { PluginStore, normalizeSettings, scopePrompt } from './store.ts';
import { botApiBase, bindApiBase } from './site.ts';

const silent = { info() {}, warn() {}, error() {}, debug() {} };

function jsonRes(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

let home: string;
beforeEach(() => { home = mkdtempSync(join(tmpdir(), 'dsh-buzbuzz-test-')); });
afterEach(() => { rmSync(home, { recursive: true, force: true }); });

describe('site', () => {
  it('拒绝凭据发往无关站点、非 HTTPS 远端或带用户信息的地址', () => {
    for (const dest of ['https://other.invalid', 'http://buzbuzz.cn', 'https://user@buzbuzz.cn', 'https://buzbuzz.cn/path']) {
      expect(() => botApiBase({ BUZBUZZ_SITE_URL: dest })).toThrow();
    }
    expect(botApiBase({ BUZBUZZ_SITE_URL: 'https://staging.buzbuzz.cn' })).toBe('https://staging.buzbuzz.cn/bot-api');
  });
  it('默认连正式站，可用 BUZBUZZ_SITE_URL 覆盖', () => {
    expect(botApiBase({})).toBe('https://buzbuzz.cn/bot-api');
    expect(bindApiBase({ BUZBUZZ_SITE_URL: 'http://localhost:8080/' })).toBe('http://localhost:8080/api/bot-bind/tasks');
  });
});

describe('PluginStore', () => {
  it('凭据读写、清除', () => {
    const store = new PluginStore(home);
    expect(store.readCredentials()).toBeNull();
    store.writeCredentials({ appId: '123456789', appSecret: 's3', ownerOpenid: 'AB' });
    expect(store.readCredentials()).toEqual({ appId: '123456789', appSecret: 's3', ownerOpenid: 'AB' });
    store.updateBotProfile({ name: '肥啾', avatarUrl: null });
    expect(store.readCredentials()?.bot?.name).toBe('肥啾');
    store.clearCredentials();
    expect(store.readCredentials()).toBeNull();
    store.clearCredentials(); // 不存在也不报错
  });

  it('设置有默认值，非法值回到默认，改了马上读到', () => {
    const store = new PluginStore(home);
    expect(store.readSettings()).toEqual({ dmPersona: '', groupPersona: '', groupMode: 'mention' , streaming: true });
    store.writeSettings({ dmPersona: '你是肥啾', groupMode: 'proactive', extra: 1 });
    expect(store.readSettings()).toEqual({ dmPersona: '你是肥啾', groupPersona: '', groupMode: 'proactive' , streaming: true });
    expect(JSON.parse(readFileSync(store.settingsPath, 'utf8')).extra).toBeUndefined();
    expect(normalizeSettings({ groupMode: 'x', dmPersona: 3 })).toEqual({ dmPersona: '', groupPersona: '', groupMode: 'mention' , streaming: true });
    // 基础设置 · 流式输出（照官方 QQ 插件）：非法的回到默认
    expect(normalizeSettings({ streaming: false })).toMatchObject({ streaming: false });
    expect(normalizeSettings({ streaming: 'x' })).toMatchObject({ streaming: true });
  });

  it('老设置（共用人设 + 群聊补充）自动换成私聊、群聊两份，说话跟原来一样', () => {
    expect(normalizeSettings({ persona: '你是肥啾', groupExtra: '群里少说话', groupMode: 'proactive' }))
      .toEqual({ dmPersona: '你是肥啾', groupPersona: '你是肥啾\n\n群里少说话', groupMode: 'proactive' , streaming: true });
    expect(normalizeSettings({ persona: '你是肥啾', groupExtra: '' }).groupPersona).toBe('你是肥啾');
    // 已经有新字段的，不再拿老字段覆盖
    expect(normalizeSettings({ persona: '老的', dmPersona: '新私聊', groupPersona: '' }))
      .toEqual({ dmPersona: '新私聊', groupPersona: '', groupMode: 'mention' , streaming: true });
  });

  it('人设：私聊只用私聊人设，群聊只用群聊人设', () => {
    const s = { dmPersona: '私聊里温柔一点', groupPersona: '群里说话简短', groupMode: 'mention' as const };
    expect(scopePrompt(s, 'c2c')).toBe('私聊里温柔一点');
    expect(scopePrompt(s, 'group')).toBe('群里说话简短');
    expect(scopePrompt({ dmPersona: '有', groupPersona: ' ', groupMode: 'mention' }, 'group')).toBeUndefined();
  });
});

describe('runBinding', () => {
  function fakeServer(script: Array<{ status: number; body: unknown }>) {
    const calls: string[] = [];
    let created = 0;
    const fetch: FetchLike = async (url, init) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (init?.method === 'POST') {
        created += 1;
        return jsonRes(200, { taskId: `t${created}`, pollKey: 'k', connectUrl: `https://x/bot-connect?task=t${created}`, expiresAt: new Date(Date.now() + 300_000).toISOString() });
      }
      const next = script.shift() ?? { status: 200, body: { status: 'pending' } };
      return jsonRes(next.status, next.body);
    };
    return { fetch, calls };
  }
  const noSleep = async () => {};

  it('等待 → 确认，拿到凭据和机器人资料', async () => {
    const { fetch } = fakeServer([
      { status: 200, body: { status: 'pending' } },
      { status: 200, body: { status: 'confirmed', result: { appId: '102030405', secret: 'sec', ownerOpenid: 'OWNER', bot: { name: '肥啾', avatarUrl: 'https://a' } } } },
    ]);
    const tasks: string[] = [];
    const result = await runBinding(new BindClient({ base: 'https://x/api/bot-bind/tasks', userAgent: 't', fetch }), new AbortController().signal, {
      onTask: (t) => tasks.push(t.taskId),
      onError: () => {},
    }, { sleep: noSleep });
    expect(tasks).toEqual(['t1']);
    expect(result).toEqual({ appId: '102030405', appSecret: 'sec', ownerOpenid: 'OWNER', bot: { name: '肥啾', avatarUrl: 'https://a', ownerName: null } });
  });

  it('过期、取消都自动换新码', async () => {
    const { fetch } = fakeServer([
      { status: 200, body: { status: 'expired' } },
      { status: 200, body: { status: 'cancelled' } },
      { status: 404, body: null },
      { status: 200, body: { status: 'confirmed', result: { appId: '1', secret: 's' } } },
    ]);
    const tasks: string[] = [];
    await runBinding(new BindClient({ base: 'b', userAgent: 't', fetch }), new AbortController().signal, {
      onTask: (t) => tasks.push(t.taskId), onError: () => {},
    }, { sleep: noSleep });
    expect(tasks).toEqual(['t1', 't2', 't3', 't4']);
  });

  it('网络出错报给页面并重试', async () => {
    let n = 0;
    const fetch: FetchLike = async (_url, init) => {
      n += 1;
      if (n === 1) throw new Error('ECONNREFUSED');
      if (init?.method === 'POST') return jsonRes(200, { taskId: 't', pollKey: 'k', connectUrl: 'u', expiresAt: new Date(Date.now() + 60_000).toISOString() });
      return jsonRes(200, { status: 'confirmed', result: { appId: '1', secret: 's' } });
    };
    const errors: string[] = [];
    const result = await runBinding(new BindClient({ base: 'b', userAgent: 't', fetch }), new AbortController().signal, {
      onTask: () => {}, onError: (m) => errors.push(m),
    }, { sleep: noSleep });
    expect(errors).toEqual(['网络连不上 BuzBuzz，请检查网络']);
    expect(result?.appId).toBe('1');
  });

  it('给用户看的报错：太频繁照说，其他回应一律「暂时拿不到二维码」，原话只进日志', async () => {
    const replies = [
      jsonRes(401, { message: '请先登录', code: 'UNAUTHORIZED' }),
      jsonRes(429, { message: '操作太频繁，请稍后再试' }),
      jsonRes(502, null),
      jsonRes(200, { taskId: 't' }),
    ];
    let n = 0;
    const fetch: FetchLike = async (_url, init) => {
      if (n < replies.length) return replies[n++]!;
      if (init?.method === 'POST') return jsonRes(200, { taskId: 't', pollKey: 'k', connectUrl: 'u', expiresAt: new Date(Date.now() + 60_000).toISOString() });
      return jsonRes(200, { status: 'confirmed', result: { appId: '1', secret: 's' } });
    };
    const errors: string[] = [];
    const details: string[] = [];
    const result = await runBinding(new BindClient({ base: 'b', userAgent: 't', fetch }), new AbortController().signal, {
      onTask: () => {}, onError: (m, d) => { errors.push(m); details.push(d); },
    }, { sleep: noSleep });
    expect(errors).toEqual(['暂时拿不到二维码', '操作太频繁，请稍后再试', '暂时拿不到二维码', '暂时拿不到二维码']);
    expect(details[0]).toBe('请先登录');
    expect(result?.appId).toBe('1');
  });

  it('abort 时返回 null', async () => {
    const ctl = new AbortController();
    const { fetch } = fakeServer([]);
    const p = runBinding(new BindClient({ base: 'b', userAgent: 't', fetch }), ctl.signal, { onTask: () => ctl.abort(), onError: () => {} }, { sleep: noSleep });
    await expect(p).resolves.toBeNull();
  });
});

describe('断开原因', () => {
  it('4915 + 原因文字', () => {
    expect(classifyStop(4915, 'BUZBUZZ_REPLACED').reason).toBe('replaced');
    expect(classifyStop(4915, 'BUZBUZZ_BANNED').reason).toBe('banned');
    expect(classifyStop(4915, 'BUZBUZZ_DELETED').reason).toBe('deleted');
    expect(classifyStop(4915, 'BUZBUZZ_SECRET_RESET')).toEqual({ reason: 'auth', message: '已在 BuzBuzz 断开连接，要重新扫码连接' });
    expect(classifyStop(4004, '').reason).toBe('auth');
    expect(classifyStop(4915, '').reason).toBe('failed');
  });
  it('第一次连接就失败', () => {
    expect(classifyStartFailure('Token fetch failed: HTTP 401 — {"code":100016}').reason).toBe('auth');
    const banned = classifyStartFailure('Token fetch failed: HTTP 403 — {"code":100017,"message":"机器人已被封禁：刷屏"}');
    expect(banned).toEqual({ reason: 'banned', message: '机器人已被封禁：刷屏' });
    expect(classifyStartFailure('fetch failed').reason).toBe('failed');
    // 机器人已在 BuzBuzz 删除：服务器回 100018（用户 2026-12-03）
    expect(classifyStartFailure('Token fetch failed: HTTP 401 — {"code":100018,"message":"机器人已删除"}').reason).toBe('deleted');
  });
});

describe('PluginController', () => {
  function setup(opts: { creds?: boolean; bindResult?: boolean; restartAfterMs?: number } = {}) {
    const store = new PluginStore(home);
    if (opts.creds) store.writeCredentials({ appId: '111', appSecret: 's', bot: { name: '旧名字', avatarUrl: null } });
    let hooks: GatewayHooks | null = null;
    const stops = vi.fn();
    const offline = vi.fn(async (_appId: string, _secret: string) => {});
    const starts: string[] = [];
    const fetch: FetchLike = async (_url, init) => {
      if (init?.method === 'POST') return jsonRes(200, { taskId: 't', pollKey: 'k', connectUrl: 'https://x/c?task=t', expiresAt: new Date(Date.now() + 60_000).toISOString() });
      return jsonRes(200, opts.bindResult ? { status: 'confirmed', result: { appId: '222', secret: 'new', bot: { name: '肥啾', avatarUrl: null } } } : { status: 'pending' });
    };
    const controller = new PluginController({
      store,
      bindClient: new BindClient({ base: 'b', userAgent: 't', fetch }),
      startGateway: (creds, h) => { starts.push(creds.appId); hooks = h; return stops; },
      verifyCredentials: async (appId) => appId === '999999' ? { ok: true } : { ok: false, message: '编号或密钥不对' },
      logger: silent,
      renderQr: async () => 'data:svg',
      notifyOffline: offline,
      ...(opts.restartAfterMs !== undefined ? { restartAfterMs: opts.restartAfterMs } : {}),
    });
    return { store, controller, starts, stops, offline, hooks: () => hooks! };
  }
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it('有凭据：直接连接，READY 后变已连接并保存资料', async () => {
    const { controller, starts, hooks, store } = setup({ creds: true });
    controller.start();
    await tick();
    expect(starts).toEqual(['111']);
    expect(controller.getState()).toMatchObject({ phase: 'connecting', bot: { name: '旧名字' } });
    hooks().onReady({ name: '肥啾', avatarUrl: 'https://a', ownerName: '小明' });
    expect(controller.getState()).toMatchObject({ phase: 'connected', bot: { name: '肥啾', ownerName: '小明' } });
    expect(store.readCredentials()?.bot?.name).toBe('肥啾');
    hooks().onProfileUpdate({ name: '肥啾2', avatarUrl: null });
    expect(controller.getState()).toMatchObject({ phase: 'connected', bot: { name: '肥啾2' } });
  });

  it('能不能导入聊天记录：READY 带 import_allowed，之后资料更新不带也沿用（BuzBuzz V70，用户 2026-12-02）', async () => {
    const { controller, hooks } = setup({ creds: true });
    controller.start();
    await tick();
    hooks().onReady(parseBotProfile({ name: '肥啾', avatar_url: null, import_allowed: false }));
    expect(controller.getState()).toMatchObject({ phase: 'connected', bot: { importAllowed: false } });
    hooks().onProfileUpdate(parseBotProfile({ name: '肥啾2', avatar_url: null })!);
    expect(controller.getState()).toMatchObject({ phase: 'connected', bot: { name: '肥啾2', importAllowed: false } });
    // 老后端不给这个字段：undefined，插件页照旧显示导入
    expect(parseBotProfile({ name: 'x' })?.importAllowed).toBeUndefined();
    await controller.dispose();
  });

  it('回话出错（没配模型密钥）：插件页提醒，重连后还在，回话成功就消失', async () => {
    const { controller, hooks } = setup({ creds: true });
    controller.start();
    await tick();
    hooks().onReady({ name: '肥啾', avatarUrl: null });
    hooks().onReplyResult?.({ ok: false, code: 'MISSING_CREDENTIAL', message: 'no API key' });
    const s1 = controller.getState();
    expect(s1.phase === 'connected' && s1.replyIssue?.text).toContain('还没配模型');
    hooks().onDisconnected(4009, '', true);
    hooks().onReady(null);
    const s2 = controller.getState();
    expect(s2.phase === 'connected' && s2.replyIssue?.code).toBe('MISSING_CREDENTIAL');
    hooks().onReplyResult?.({ ok: true });
    const s3 = controller.getState();
    expect(s3.phase === 'connected' && s3.replyIssue).toBeNull();
  });

  it('开机时网络还没好：不停在「连不上」，过一会儿自己再连；密钥不对才停下；用户点重试失败就停下', async () => {
    const { controller, starts, hooks } = setup({ creds: true, restartAfterMs: 20 });
    controller.start();
    await tick();
    hooks().onStartFailed?.('Network error getting access_token: fetch failed');
    expect(controller.getState()).toMatchObject({ phase: 'connecting' });
    await new Promise((r) => setTimeout(r, 60));
    expect(starts).toEqual(['111', '111']);
    hooks().onStartFailed?.('Token fetch failed: HTTP 401 — {}');
    expect(controller.getState()).toMatchObject({ phase: 'stopped', reason: 'auth' });
    await controller.handle({ action: 'retry' });
    await tick();
    hooks().onStartFailed?.('fetch failed');
    expect(controller.getState()).toMatchObject({ phase: 'stopped', reason: 'failed' });
    await controller.dispose();
  });

  it('被别的设备顶掉后重启 DSH：不自动连回去（免得互相顶），显示已在其他设备连接；重新扫码后正常（用户 2026-12-02）', async () => {
    const first = setup({ creds: true });
    first.controller.start();
    await tick();
    first.hooks().onReady({ name: '肥啾', avatarUrl: null });
    first.hooks().onDisconnected(4915, 'BUZBUZZ_REPLACED', false);
    expect(first.store.readCredentials()?.replaced).toBe(true);
    await first.controller.dispose();

    // 「重启」：同一个目录再起一个控制器（setup 会重写凭据，这里直接用 store 里的）
    const store = first.store;
    const starts: string[] = [];
    const offline = vi.fn(async () => {});
    const ctl = new PluginController({
      store,
      bindClient: new BindClient({ base: 'b', userAgent: 't', fetch: async () => jsonRes(200, { status: 'pending' }) }),
      startGateway: (c) => { starts.push(c.appId); return () => {}; },
      verifyCredentials: async () => ({ ok: true }),
      logger: silent,
      notifyOffline: offline,
    });
    ctl.start();
    await tick();
    expect(starts).toEqual([]);
    expect(ctl.getState()).toMatchObject({ phase: 'stopped', reason: 'replaced', bot: { name: '肥啾' } });
    await ctl.handle({ action: 'change' });
    expect(offline).not.toHaveBeenCalled();
    expect(store.readCredentials()).toBeNull();
    expect(ctl.getState().phase).toBe('binding');
    await ctl.dispose();
  });

  it('连着时点「新建机器人」：先断开并告诉 BuzBuzz 下线，再出带 new=1 的码（用户 2026-12-04）', async () => {
    const { controller, hooks, stops, offline, store } = setup({ creds: true });
    controller.start();
    await tick();
    hooks().onReady({ name: '玉石', avatarUrl: null });
    await controller.handle({ action: 'new' });
    expect(stops).toHaveBeenCalled();
    expect(offline).toHaveBeenCalledWith('111', 's');
    expect(store.readCredentials()).toBeNull();
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'binding', newBot: true, qr: { url: 'https://x/c?task=t&new=1' } }));
    await controller.dispose();
  });

  it('扫码页点「新建机器人」：同一张码换成 new=1 的链接；刷新后还是新建的码', async () => {
    const { controller } = setup();
    controller.start();
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'binding', qr: { url: 'https://x/c?task=t' } }));
    expect((controller.getState() as { newBot?: boolean }).newBot).toBeUndefined();
    await controller.handle({ action: 'new' });
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'binding', newBot: true, qr: { url: 'https://x/c?task=t&new=1' } }));
    await controller.handle({ action: 'refresh' });
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'binding', newBot: true, qr: { url: 'https://x/c?task=t&new=1' } }));
    await controller.dispose();
  });

  it('withNewBotMark：加上 new=1，已有参数保留', () => {
    expect(withNewBotMark('https://staging.buzbuzz.cn/bot-connect?task=abc')).toBe('https://staging.buzbuzz.cn/bot-connect?task=abc&new=1');
    expect(parseAction({ action: 'new' })).toEqual({ action: 'new' });
  });

  it('机器人在 BuzBuzz 被删：清掉凭据和本机人设，回到扫码页并提示（用户 2026-12-03）', async () => {
    const { controller, hooks, stops, store } = setup({ creds: true });
    store.writeSettings({ ...store.readSettings(), dmPersona: '玉石的人设' });
    controller.start();
    await tick();
    hooks().onReady({ name: '玉石', avatarUrl: null });
    hooks().onDisconnected(4915, 'BUZBUZZ_DELETED', false);
    expect(store.readCredentials()).toBeNull();
    expect(store.readSettings().dmPersona).toBe('');
    expect(controller.getState()).toMatchObject({ phase: 'binding', notice: '「玉石」已被删除。扫码连接你的其他机器人，或新建一个。' });
    // 换出二维码后提示还在
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'binding', qr: { url: 'https://x/c?task=t' }, notice: '「玉石」已被删除。扫码连接你的其他机器人，或新建一个。' }));
    await tick();
    expect(stops).toHaveBeenCalled();
    await controller.dispose();
  });

  it('DSH 没开时机器人被删：下次启动发现（100018），同样回扫码页并提示', async () => {
    const { controller, hooks, store } = setup({ creds: true, restartAfterMs: 20 });
    controller.start();
    await tick();
    hooks().onStartFailed?.('Token fetch failed: HTTP 401 — {"code":100018,"message":"机器人已删除"}');
    expect(store.readCredentials()).toBeNull();
    expect(controller.getState()).toMatchObject({ phase: 'binding', notice: '「旧名字」已被删除。扫码连接你的其他机器人，或新建一个。' });
    await controller.dispose();
  });

  it('断线后 RESUME 续上：马上显示已连接，不再等兜底重启（2026-12-08）', async () => {
    const { controller, starts, hooks } = setup({ creds: true, restartAfterMs: 30 });
    controller.start();
    await tick();
    hooks().onReady({ name: '肥啾', avatarUrl: null });
    hooks().onDisconnected(1006, '', true);
    expect(controller.getState()).toMatchObject({ phase: 'connecting', reconnecting: true });
    hooks().onResumed?.();
    expect(controller.getState()).toMatchObject({ phase: 'connected', bot: { name: '肥啾' } });
    await new Promise((r) => setTimeout(r, 60));
    expect(starts).toEqual(['111']);
    await controller.dispose();
  });

  it('断线重连中 / 被顶掉', async () => {
    const { controller, hooks, stops } = setup({ creds: true });
    controller.start();
    await tick();
    hooks().onDisconnected(4009, '', true);
    expect(controller.getState()).toMatchObject({ phase: 'connecting', reconnecting: true });
    hooks().onDisconnected(4915, 'BUZBUZZ_REPLACED', false);
    expect(controller.getState()).toMatchObject({ phase: 'stopped', reason: 'replaced', message: '这个机器人已在其他设备连接' });
    await tick();
    expect(stops).toHaveBeenCalled();
  });

  it('没有凭据：显示二维码，确认后保存并连接，不重载', async () => {
    const { controller, starts, store } = setup({ bindResult: true });
    controller.start();
    await vi.waitFor(() => expect(starts).toEqual(['222']), { timeout: 5000, interval: 20 });
    expect(store.readCredentials()).toMatchObject({ appId: '222', appSecret: 'new', bot: { name: '肥啾' } });
  });

  it('扫码前本机留着的人设不带到新绑的机器人上（用户 2026-12-02）', async () => {
    const { controller, starts, store } = setup({ bindResult: true });
    store.writeSettings({ ...store.readSettings(), dmPersona: '311', groupPersona: '群里的' });
    controller.start();
    await vi.waitFor(() => expect(starts).toEqual(['222']), { timeout: 5000, interval: 20 });
    expect(store.readSettings()).toMatchObject({ dmPersona: '', groupPersona: '' });
  });

  it('解绑后清掉本机人设，别的设置不动', async () => {
    const { controller, store } = setup({ creds: true });
    store.writeSettings({ ...store.readSettings(), dmPersona: '旧机器人的人设', streaming: false });
    controller.start();
    await tick();
    await controller.handle({ action: 'disconnect' });
    expect(store.readSettings()).toMatchObject({ dmPersona: '', groupPersona: '', streaming: false });
    await controller.dispose();
  });

  it('未确认时一直是二维码', async () => {
    const { controller } = setup();
    controller.start();
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'binding', qr: { url: 'https://x/c?task=t', svg: 'data:svg' } }));
    await controller.dispose();
  });

  it('断开连接：停掉、删凭据、回到二维码', async () => {
    const { controller, stops, store } = setup({ creds: true });
    controller.start();
    await tick();
    await controller.handle({ action: 'disconnect' });
    expect(stops).toHaveBeenCalled();
    expect(store.readCredentials()).toBeNull();
    expect(controller.getState().phase).toBe('binding');
    await controller.dispose();
  });

  it('解绑 / 更换：先停掉连接，再用旧凭据告诉 BuzBuzz 下线（网页上不再挂 60 秒「在线」，用户 2026-12-02）', async () => {
    const { controller, stops, offline } = setup({ creds: true });
    controller.start();
    await tick();
    await controller.handle({ action: 'change' });
    expect(offline).toHaveBeenCalledWith('111', 's');
    expect(stops.mock.invocationCallOrder[0]).toBeLessThan(offline.mock.invocationCallOrder[0]);
    // 没有凭据时（已经在扫码）不发
    await controller.handle({ action: 'disconnect' });
    expect(offline).toHaveBeenCalledTimes(1);
    await controller.dispose();
  });

  it('手动填写：先验证再保存连接', async () => {
    const { controller, starts, store } = setup();
    controller.start();
    expect(await controller.handle({ action: 'manual', appId: 'abc', appSecret: 's' })).toEqual({ ok: false, error: '编号应该是一串数字' });
    expect(await controller.handle({ action: 'manual', appId: '123456', appSecret: 's' })).toEqual({ ok: false, error: '编号或密钥不对' });
    expect(await controller.handle({ action: 'manual', appId: '999999', appSecret: ' s ' })).toEqual({ ok: true });
    await tick();
    expect(starts).toEqual(['999999']);
    expect(store.readCredentials()).toMatchObject({ appId: '999999', appSecret: 's' });
    await controller.dispose();
  });
});

describe('主动插话规则', () => {
  function msg(content: string, extra: Record<string, unknown> = {}) {
    return { message: { kind: 'group', groupOpenid: 'G1', content, ...extra } } as never;
  }

  it('只回复 @ 时从不插话', () => {
    const gate = createImplicitMention({ groupMode: () => 'mention', botName: () => '肥啾', random: () => 0 });
    expect(gate(msg('肥啾在吗'))).toBe(false);
  });

  it('叫名字就接话；否则冷却 + 概率', () => {
    let now = 1_000_000;
    let rnd = 0.9;
    const gate = createImplicitMention({ groupMode: () => 'proactive', botName: () => '肥啾', random: () => rnd, now: () => now });
    expect(gate(msg('今天吃啥'))).toBe(false); // 概率没中
    expect(gate(msg('问问肥啾'))).toBe(true); // 叫名字
    rnd = 0;
    expect(gate(msg('今天吃啥'))).toBe(false); // 冷却中
    now += 10 * 60_000;
    expect(gate(msg('今天吃啥'))).toBe(true);
    expect(gate(msg('私聊', { kind: 'c2c' }))).toBe(false);
    now += 20 * 60_000;
    expect(gate(msg('别的机器人说话', { senderIsBot: true }))).toBe(false);
  });
});

describe('其他', () => {
  it('parseBotProfile', () => {
    expect(parseBotProfile({ name: '肥啾', avatar_url: 'https://a', bio: '吃', owner_name: '小明' })).toEqual({ name: '肥啾', avatarUrl: 'https://a', bio: '吃', ownerName: '小明' });
    expect(parseBotProfile({ name: '' })).toBeNull();
    expect(parseBotProfile(null)).toBeNull();
  });
  it('parseAction', () => {
    expect(parseAction({ action: 'refresh' })).toEqual({ action: 'refresh' });
    expect(parseAction({ action: 'manual', appId: '1', appSecret: 's' })).toEqual({ action: 'manual', appId: '1', appSecret: 's' });
    expect(parseAction({ action: 'manual', appId: 1 })).toBeNull();
    expect(parseAction({ action: 'rm -rf' })).toBeNull();
  });
});

describe('数据目录', () => {
  it('BUZBUZZ_DATA_DIR 是绝对路径才用，否则 ~/.dsh-buzbuzz', async () => {
    const { dataHome } = await import('../shared/dirs.ts');
    const { homedir } = await import('node:os');
    const { resolve } = await import('node:path');
    const abs = resolve(homedir(), 'x-test');
    expect(dataHome(abs)).toBe(abs);
    expect(dataHome('relative/dir')).toBe(resolve(homedir(), '.dsh-buzbuzz'));
    expect(dataHome(undefined)).toBe(resolve(homedir(), '.dsh-buzbuzz'));
  });
});
