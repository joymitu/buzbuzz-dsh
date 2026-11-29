import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as zlib from 'node:zlib';
import { decompressFrames, findSessionFile, listQqSessions, parseTranscript, readQqSessionIds, readQqTranscript, canReadTranscripts } from './qq-migrate.ts';

const ev = (type: string, time: number, data: unknown) => ({ type, time, data });
const sample = [
  ev('user/message', 1000, { content: [{ type: 'text', text: '你好肥啾' }], source: { kind: 'user' }, role: 'user' }),
  ev('user/message', 1001, { content: [{ type: 'text', text: '<system-reminder>\n工作目录…' }], source: { kind: 'user' }, role: 'user' }),
  ev('user/message', 1002, { content: [{ type: 'text', text: 'Time sampled…' }], source: { kind: 'time-context' }, role: 'user' }),
  ev('assistant/message', 2000, { turn: 1, message: { role: 'assistant', content: [{ type: 'thinking', thinking: '想一下' }, { type: 'text', text: '啾！' }] } }),
  ev('assistant/message', 2100, { turn: 1, message: { role: 'assistant', content: [{ type: 'text', text: '今天吃什么啾' }] } }),
  ev('user/message', 3000, { content: [{ type: 'text', text: '吃小鱼干' }], source: { kind: 'user' }, role: 'user' }),
  ev('assistant/message', 4000, { turn: 2, message: { role: 'assistant', content: [{ type: 'text', text: '好耶啾' }] } }),
];

type Zstd = { zstdCompressSync?: (b: Buffer) => Buffer; zstdDecompressSync?: (b: Buffer) => Buffer };
const z = zlib as unknown as Zstd;

describe('parseTranscript', () => {
  it('只留用户说的和机器人说的，同一轮机器人的话合成一条，按时间排', () => {
    expect(parseTranscript(sample)).toEqual([
      { from: 'user', text: '你好肥啾', time: 1000 },
      { from: 'bot', text: '啾！\n\n今天吃什么啾', time: 2000 },
      { from: 'user', text: '吃小鱼干', time: 3000 },
      { from: 'bot', text: '好耶啾', time: 4000 },
    ]);
  });

  it('坏数据不炸', () => {
    expect(parseTranscript([null, 1, 'x', { type: 'user/message' }, ev('assistant/message', 5, { message: { role: 'assistant', content: [] } })])).toEqual([]);
  });
});

describe('decompressFrames', () => {
  it('一段段追加的 zstd 帧逐帧解开拼起来（DSH 自带的 Node 24 一次只解第一帧）', () => {
    if (!z.zstdCompressSync || !z.zstdDecompressSync) return;
    const enc = (t: string) => z.zstdCompressSync!(Buffer.from(t));
    const buf = Buffer.concat([enc('第一段\n'), enc('第二段\n'), enc('第三段\n')]);
    // 模拟 Node 24：只认第一帧
    const onlyFirst = (b: Buffer): Buffer => {
      const next = b.indexOf(Buffer.from([0x28, 0xb5, 0x2f, 0xfd]), 1);
      return z.zstdDecompressSync!(next === -1 ? b : b.subarray(0, next));
    };
    expect(onlyFirst(buf).toString()).toBe('第一段\n');
    expect(decompressFrames(buf, onlyFirst).toString()).toBe('第一段\n第二段\n第三段\n');
  });
});

describe('QQ 插件留下的会话', () => {
  let root: string;
  beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'qqmig-')); });
  afterEach(() => { rmSync(root, { recursive: true, force: true }); });

  it('读对应表：只认 qqbot 的私聊 / 群聊 key', () => {
    const qq = join(root, 'qq');
    mkdirSync(qq);
    writeFileSync(join(qq, 'model-prefs.json'), JSON.stringify({
      overrides: {}, presets: {},
      sessionIds: { 'qqbot:123:c2c:AAA': 'session-1', 'qqbot:123:group:GGG': 'session-2', 'other:x': 'session-3', 'qqbot:1:c2c:B': '' },
    }));
    expect(readQqSessionIds(qq)).toEqual([
      { key: 'qqbot:123:c2c:AAA', kind: 'c2c', peer: 'AAA', sessionId: 'session-1' },
      { key: 'qqbot:123:group:GGG', kind: 'group', peer: 'GGG', sessionId: 'session-2' },
    ]);
    expect(readQqSessionIds(join(root, 'none'))).toEqual([]);
  });

  it('在任意工作目录下找会话文件、读出聊天记录（多帧）', () => {
    if (!z.zstdCompressSync || !canReadTranscripts()) return; // 这个 Node 没有 zstd：跳过
    const home = join(root, 'dsh');
    const dir = join(home, 'sessions', '--C-Users-x-.dsh-qqbot-workspace--', 'session-1');
    mkdirSync(dir, { recursive: true });
    const lines = sample.map((e) => `${JSON.stringify(e)}\n`);
    // 照 DSH 的写法：一行一帧追加
    writeFileSync(join(dir, 'session.v4.jsonl.zstd'), Buffer.concat(lines.map((l) => z.zstdCompressSync!(Buffer.from(l)))));
    expect(findSessionFile(home, 'session-1')).toBe(join(dir, 'session.v4.jsonl.zstd'));
    expect(findSessionFile(home, '../x')).toBeNull();
    expect(readQqTranscript(home, 'session-1')?.length).toBe(4);

    const qq = join(root, 'qq');
    mkdirSync(qq);
    writeFileSync(join(qq, 'model-prefs.json'), JSON.stringify({ sessionIds: { 'qqbot:123:c2c:AAA': 'session-1', 'qqbot:123:c2c:BBB': 'session-9' } }));
    const list = listQqSessions({ qqDir: qq, dshHome: home });
    expect(list[0]).toMatchObject({ sessionId: 'session-1', found: true, userCount: 2, botCount: 2, lastUserText: '吃小鱼干', firstAt: 1000 });
    expect(list[1]).toMatchObject({ sessionId: 'session-9', found: false });
  });
});
