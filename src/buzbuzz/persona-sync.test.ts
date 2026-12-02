import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PluginStore } from './store.ts';
import { PersonaSync, channelPrompt } from './persona-sync.ts';

/** 假的 BuzBuzz：记下 PUT 上来的人设；down = 连不上 */
function fakeServer() {
  const calls: string[] = [];
  let down = false;
  const fetchFn = (async (url: string, init?: { method?: string; body?: string }) => {
    if (down) throw new Error('ECONNREFUSED');
    if (url.endsWith('/app/getAppAccessToken')) return new Response(JSON.stringify({ access_token: 't', expires_in: 7200 }), { status: 200 });
    if (url.endsWith('/v2/bot/persona') && init?.method === 'PUT') {
      calls.push((JSON.parse(init.body ?? '{}') as { persona: string }).persona);
      return new Response('{}', { status: 200 });
    }
    return new Response('{}', { status: 404 });
  }) as never;
  return { calls, fetchFn, setDown: (v: boolean) => { down = v; } };
}

describe('PersonaSync（人设两边同步）', () => {
  let home: string;
  let store: PluginStore;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'bbz-persona-'));
    store = new PluginStore(home);
    store.writeCredentials({ appId: '100', appSecret: 's', ownerOpenid: 'o' });
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));
  const make = (fetchFn: never) => new PersonaSync({ store, home, botApiBase: 'http://x/bot-api', userAgent: 'ua', fetchFn });

  it('BuzBuzz 下发的人设写进本机', async () => {
    const srv = fakeServer();
    await make(srv.fetchFn).onServer('你是小琳', true);
    expect(store.readSettings().dmPersona).toBe('你是小琳');
    expect(srv.calls).toEqual([]);
  });

  it('老用户：本机有、BuzBuzz 空、没同步过 → 传上去，不被空的盖掉', async () => {
    store.writeSettings({ dmPersona: '老人设' });
    const srv = fakeServer();
    await make(srv.fetchFn).onServer('', true);
    expect(srv.calls).toEqual(['老人设']);
    expect(store.readSettings().dmPersona).toBe('老人设');
  });

  it('同步过以后网页清空了人设 → 本机也清空', async () => {
    const srv = fakeServer();
    const sync = make(srv.fetchFn);
    await sync.onServer('有人设', true);
    await sync.onServer('', false);
    expect(store.readSettings().dmPersona).toBe('');
    await sync.onServer('', true);   // 再连上也不会把旧的传回去
    expect(srv.calls).toEqual([]);
  });

  it('插件页改了传给 BuzBuzz；传不上记成待上传，下次连上先传', async () => {
    const srv = fakeServer();
    const sync = make(srv.fetchFn);
    await sync.onServer('旧', true);
    store.writeSettings({ dmPersona: '新' });
    srv.setDown(true);
    expect((await sync.onLocalEdit('新')).ok).toBe(false);
    srv.setDown(false);
    await sync.onServer('旧', true);   // 连上时 BuzBuzz 还是旧的
    expect(srv.calls).toEqual(['新']);
    expect(store.readSettings().dmPersona).toBe('新');
  });

  it('老后端不带 persona 字段：什么都不做', async () => {
    store.writeSettings({ dmPersona: '本机' });
    const srv = fakeServer();
    await make(srv.fetchFn).onServer(undefined, true);
    expect(store.readSettings().dmPersona).toBe('本机');
    expect(srv.calls).toEqual([]);
  });

  it('聊天场景说明：带机器人名字、要求简洁、纯文字、不提接入方式', () => {
    expect(channelPrompt('小琳')).toContain('你就是「小琳」');
    expect(channelPrompt(null)).toContain('不显示 Markdown');
    expect(channelPrompt(null)).toContain('不要主动提及');
    expect(channelPrompt(null)).toContain('养的 AI');
  });
});
