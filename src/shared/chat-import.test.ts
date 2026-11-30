import { describe, expect, it } from 'vitest';
import { importBatches, parseChatExport, parseImportTime } from './chat-import.ts';

const NOW = Date.UTC(2026, 10, 30);

describe('parseImportTime', () => {
  it('没写时区按北京时间', () => {
    expect(parseImportTime('2025-03-09 21:14')).toBe(Date.parse('2025-03-09T21:14:00+08:00'));
    expect(parseImportTime('2025/3/9 08:05:30')).toBe(Date.parse('2025-03-09T08:05:30+08:00'));
  });
  it('带时区的 ISO、毫秒、秒', () => {
    expect(parseImportTime('2025-03-09T13:14:00Z')).toBe(Date.parse('2025-03-09T13:14:00Z'));
    expect(parseImportTime(1741526040000)).toBe(1741526040000);
    expect(parseImportTime(1741526040)).toBe(1741526040000);
  });
  it('看不懂的', () => {
    expect(parseImportTime('昨天')).toBeNull();
    expect(parseImportTime('2025-13-01 10:00')).toBeNull();
  });
});

describe('parseChatExport', () => {
  it('正常的，包在 ```json 里也行，按时间排', () => {
    const text = '```json\n' + JSON.stringify({
      format: 'buzbuzz-chat-v1',
      messages: [
        { time: '2025-03-09 21:15', from: 'bot', text: '怎么啦' },
        { time: '2025-03-09 21:14', from: 'me', text: '今天好累' },
      ],
    }) + '\n```';
    const r = parseChatExport(text, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.messages.map((m) => m.from)).toEqual(['user', 'bot']);
    expect(r.mine).toBe(1);
    expect(r.bot).toBe(1);
  });
  it('同一分钟的几条按文件里的先后排', () => {
    const r = parseChatExport(JSON.stringify({ messages: [
      { time: '2025-03-09 21:16', from: 'me', text: '想吃螺蛳粉' },
      { time: '2025-03-09 21:16', from: 'bot', text: '好呀' },
      { time: '2025-03-09 21:16', from: 'me', text: '加炸蛋' },
    ] }), NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.messages.map((m) => m.content)).toEqual(['想吃螺蛳粉', '好呀', '加炸蛋']);
    const t = r.messages.map((m) => m.timestamp);
    expect(t[1]! - t[0]!).toBe(1);
    expect(t[2]! - t[1]!).toBe(1);
  });
  it('有问题的列出来，整份不导', () => {
    const r = parseChatExport(JSON.stringify({ messages: [
      { time: '2025-03-09 21:14', from: 'me', text: '好' },
      { time: '2025-03-09 21:14', from: '朋友', text: '嗨' },
      { from: 'bot', text: '嗯' },
      { time: '2099-01-01 00:00', from: 'bot', text: '未来' },
    ] }), NOW);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors[0]).toContain('第 2 条');
    expect(r.errors[1]).toContain('第 3 条');
    expect(r.errors[2]).toContain('第 4 条');
  });
  it('不是 JSON', () => {
    const r = parseChatExport('我：你好\n机器人：你好', NOW);
    expect(r.ok).toBe(false);
  });
});

describe('importBatches', () => {
  it('按条数和大小分批', () => {
    const msgs = Array.from({ length: 1200 }, (_, i) => ({ from: 'user' as const, content: 'x', timestamp: i }));
    expect(importBatches(msgs).map((b) => b.length)).toEqual([500, 500, 200]);
    const big = Array.from({ length: 40 }, (_, i) => ({ from: 'bot' as const, content: '字'.repeat(4000), timestamp: i }));
    expect(importBatches(big).length).toBeGreaterThan(1);
  });
});
