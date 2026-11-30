import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FetchLike } from './bind-client.ts';
import { ImportedHistory, historyPrompt } from './imported-history.ts';
import { PluginStore, scopePrompt } from './store.ts';

let home: string;
beforeEach(() => { home = mkdtempSync(join(tmpdir(), 'dsh-buzbuzz-hist-')); });
afterEach(() => { rmSync(home, { recursive: true, force: true }); });

const jsonRes = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function fakeApi(imported: unknown[]) {
  const calls: Array<{ url: string; method?: string; body?: string }> = [];
  const fetchFn: FetchLike = async (url, init) => {
    calls.push({ url, method: init?.method, body: init?.body });
    if (url.endsWith('/app/getAppAccessToken')) return jsonRes(200, { access_token: 'tk' });
    if (url.includes('/import') && init?.method === 'POST') return jsonRes(200, { imported: 2, skipped: 0 });
    if (url.includes('/imported')) return jsonRes(200, { messages: imported });
    return jsonRes(404, { message: 'nope' });
  };
  return { calls, fetchFn };
}

describe('historyPrompt', () => {
  it('北京时间、创建者 / 你，太长从旧的截', () => {
    const items = [
      { from: 'user' as const, content: '今天好累', timestamp: '2025-03-09T13:14:00Z' },
      { from: 'bot' as const, content: '怎么啦', timestamp: '2025-03-09T13:15:00Z' },
    ];
    const p = historyPrompt(items)!;
    expect(p).toContain('[2025-03-09 21:14] 创建者：今天好累');
    expect(p).toContain('[2025-03-09 21:15] 你：怎么啦');
    const short = historyPrompt(items, 25)!;
    expect(short).toContain('怎么啦');
    expect(short).not.toContain('今天好累');
    expect(historyPrompt([])).toBeUndefined();
  });

  it('私聊人设后面带上记录，群聊不带', () => {
    const s = { dmPersona: '温柔', groupPersona: '简短', groupMode: 'mention' as const };
    expect(scopePrompt(s, 'c2c', '记录')).toBe('温柔\n\n记录');
    expect(scopePrompt(s, 'group', '记录')).toBe('简短');
    expect(scopePrompt({ ...s, dmPersona: '' }, 'c2c', '记录')).toBe('记录');
  });
});

describe('ImportedHistory', () => {
  it('导入一批：交给 BuzBuzz，然后拉回记录存起来；换了机器人就不算', async () => {
    const store = new PluginStore(home);
    store.writeCredentials({ appId: '111', appSecret: 's', ownerOpenid: 'OWNER' });
    const { calls, fetchFn } = fakeApi([
      { from: 'user', content: '你好', timestamp: '2025-03-09T13:14:00Z' },
      { from: 'bot', content: '啾', timestamp: '2025-03-09T13:15:00Z' },
    ]);
    const h = new ImportedHistory({ store, botApiBase: 'http://x/bot-api', userAgent: 'ua', fetchFn });
    const r = await h.importBatch({ messages: [{ from: 'user', content: '你好', timestamp: 1 }, { from: 'bot', content: '啾', timestamp: 2 }] });
    expect(r).toEqual({ ok: true, imported: 2, skipped: 0 });
    expect(calls.some((c) => c.url === 'http://x/bot-api/v2/users/OWNER/import' && c.method === 'POST')).toBe(true);
    expect(calls.some((c) => c.url === 'http://x/bot-api/v2/users/OWNER/imported?limit=300')).toBe(true);
    expect(h.prompt()).toContain('创建者：你好');

    // 重启后从文件读
    const h2 = new ImportedHistory({ store, botApiBase: 'http://x/bot-api', userAgent: 'ua', fetchFn });
    expect(h2.items()).toHaveLength(2);
    store.writeCredentials({ appId: '222', appSecret: 's', ownerOpenid: 'OWNER' });
    expect(h2.items()).toHaveLength(0);
  });

  it('不知道创建者是谁就不导', async () => {
    const store = new PluginStore(home);
    store.writeCredentials({ appId: '111', appSecret: 's' });
    const h = new ImportedHistory({ store, botApiBase: 'http://x', userAgent: 'ua', fetchFn: fakeApi([]).fetchFn });
    const r = await h.importBatch({ messages: [{ from: 'user', content: 'a', timestamp: 1 }] });
    expect(r.ok).toBe(false);
  });
});
