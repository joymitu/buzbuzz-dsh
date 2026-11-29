/**
 * 从 QQ 搬过来（用户 2026-11-30：要让在 QQ 上养大肥鱼的人无痛切过来）。
 *
 * 同一台电脑上的 DSH 以前装过 DSH 官方的 QQ 机器人插件（tencent-connect/dsh-qqbot）的话：
 * - ~/.dsh-qqbot/model-prefs.json 里记着 `qqbot:<机器人编号>:c2c:<QQ 用户>` / `…:group:<QQ 群>` → DSH 会话 id
 *   （这个文件没有密钥；QQ 插件的密钥在 cordis.patch.yml，这里不碰）
 * - 会话本身在 DSH_HOME/sessions/<工作目录>/<会话 id>/session.v4.jsonl.zstd
 *
 * 能做的两件事：
 * 1. 接着聊：把 BuzBuzz 私聊的会话 key 指到 QQ 私聊那段会话上，机器人记得在 QQ 上聊过的内容（DSH resume 只认会话 id）
 * 2. 导入聊天记录：从那段会话里读出「谁、什么时候、说了什么」，交给 BuzBuzz 存进私聊（机器人接口 /v2/users/{openid}/import）
 * 群聊只做「接着聊」不导记录：QQ 群里是别人说的话，搬到 BuzBuzz 涉及别人的隐私。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import * as zlib from 'node:zlib';

export interface QqSession {
  /** QQ 插件里的会话 key，例如 qqbot:1906341278:c2c:ABCD… */
  key: string;
  kind: 'c2c' | 'group';
  /** QQ 那边对方的 openid（私聊是 QQ 用户，群聊是 QQ 群） */
  peer: string;
  sessionId: string;
  /** 会话文件找到了没有（找不到就只能「接着聊」也接不上） */
  found: boolean;
  /** 最后活跃（会话文件修改时间，毫秒） */
  lastActive: number | null;
  /** 读得出聊天记录时：用户说了几句、机器人回了几句、最后一句用户消息（给人认是哪段对话） */
  userCount?: number;
  botCount?: number;
  firstAt?: number;
  lastUserText?: string;
}

export interface TranscriptItem {
  from: 'user' | 'bot';
  text: string;
  /** 毫秒时间戳 */
  time: number;
}

/** QQ 插件的数据目录：默认 ~/.dsh-qqbot，测试用 QQBOT_DATA_DIR（绝对路径）改 */
export function qqDataDir(env: NodeJS.ProcessEnv = process.env): string {
  const v = env.QQBOT_DATA_DIR?.trim();
  return v && isAbsolute(v) ? resolve(v) : resolve(homedir(), '.dsh-qqbot');
}

/** DSH 的数据目录：DSH_HOME，缺省 ~/.dsh */
export function dshHome(env: NodeJS.ProcessEnv = process.env): string {
  const v = env.DSH_HOME?.trim();
  return v && isAbsolute(v) ? resolve(v) : resolve(homedir(), '.dsh');
}

const KEY_RE = /^qqbot:([^:]+):(c2c|group):(.+)$/;

/** 读 QQ 插件的会话对应表；没装过 QQ 插件返回空 */
export function readQqSessionIds(qqDir: string): Array<{ key: string; kind: 'c2c' | 'group'; peer: string; sessionId: string }> {
  const file = join(qqDir, 'model-prefs.json');
  if (!existsSync(file)) return [];
  let raw: unknown;
  try { raw = JSON.parse(readFileSync(file, 'utf8')); } catch { return []; }
  const ids = raw !== null && typeof raw === 'object' ? (raw as { sessionIds?: unknown }).sessionIds : undefined;
  if (ids === null || typeof ids !== 'object') return [];
  const out: Array<{ key: string; kind: 'c2c' | 'group'; peer: string; sessionId: string }> = [];
  for (const [key, sid] of Object.entries(ids as Record<string, unknown>)) {
    const m = KEY_RE.exec(key);
    if (!m || typeof sid !== 'string' || sid === '') continue;
    out.push({ key, kind: m[2] as 'c2c' | 'group', peer: m[3]!, sessionId: sid });
  }
  return out;
}

/** 在 DSH_HOME/sessions/<任意工作目录>/ 下找这个会话的文件 */
export function findSessionFile(home: string, sessionId: string): string | null {
  const root = join(home, 'sessions');
  if (!existsSync(root) || !/^[A-Za-z0-9-]+$/.test(sessionId)) return null;
  let projects: string[];
  try { projects = readdirSync(root); } catch { return null; }
  for (const p of projects) {
    const f = join(root, p, sessionId, 'session.v4.jsonl.zstd');
    if (existsSync(f)) return f;
  }
  return null;
}

/** 当前 Node 能不能解 zstd（Node 22.15+ / 23.8+ 才有） */
export function canReadTranscripts(): boolean {
  return typeof (zlib as unknown as { zstdDecompressSync?: unknown }).zstdDecompressSync === 'function';
}

const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);

/**
 * 会话文件是一段段追加写的（每次一个 zstd 帧）。DSH 自带的 Node 24 的 zstdDecompressSync 只解第一帧（实测 8.5 万字节只解出 261 字节），
 * 所以按帧头标记切开逐帧解再拼起来；标记碰巧出现在压缩数据里时解不开，就并到下一段再试。
 */
export function decompressFrames(buf: Buffer, decompress: (b: Buffer) => Buffer): Buffer {
  const pos: number[] = [];
  let i = buf.indexOf(ZSTD_MAGIC);
  while (i !== -1) { pos.push(i); i = buf.indexOf(ZSTD_MAGIC, i + 1); }
  if (pos.length <= 1) return decompress(buf);
  pos.push(buf.length);
  const out: Buffer[] = [];
  let start = pos[0]!;
  for (let k = 1; k < pos.length; k++) {
    try {
      out.push(decompress(buf.subarray(start, pos[k])));
      start = pos[k]!;
    } catch { /* 并到下一段 */ }
  }
  return Buffer.concat(out);
}

/** 读会话文件里的事件（每行一个 JSON）；解不开返回 null */
export function readSessionEvents(file: string): unknown[] | null {
  const decompress = (zlib as unknown as { zstdDecompressSync?: (b: Buffer) => Buffer }).zstdDecompressSync;
  if (typeof decompress !== 'function') return null;
  try {
    const text = decompressFrames(readFileSync(file), decompress).toString('utf8');
    const out: unknown[] = [];
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue;
      try { out.push(JSON.parse(line)); } catch { /* 坏行跳过 */ }
    }
    return out;
  } catch {
    return null;
  }
}

interface EventLike {
  type?: string;
  time?: number;
  data?: {
    turn?: number;
    content?: unknown;
    source?: { kind?: string };
    message?: { role?: string; content?: unknown };
  };
}

function textOf(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((b): b is { type: string; text: string } => b !== null && typeof b === 'object' && (b as { type?: unknown }).type === 'text' && typeof (b as { text?: unknown }).text === 'string')
    .map((b) => b.text)
    .join('');
}

/**
 * 会话事件 → 聊天记录：用户说的（user/message 且来源是 user，不含 <system-reminder> 这类注入）、
 * 机器人说的（同一轮里 assistant/message 的文字合成一条）。按时间排好。
 */
export function parseTranscript(events: unknown[]): TranscriptItem[] {
  const out: TranscriptItem[] = [];
  let botTurn: number | null = null;
  for (const raw of events) {
    const e = raw as EventLike;
    if (e === null || typeof e !== 'object' || typeof e.time !== 'number') continue;
    if (e.type === 'user/message' && e.data?.source?.kind === 'user') {
      const text = textOf(e.data.content).trim();
      if (text === '' || text.startsWith('<system-reminder>')) continue;
      out.push({ from: 'user', text, time: e.time });
      botTurn = null;
    } else if (e.type === 'assistant/message' && e.data?.message?.role === 'assistant') {
      const text = textOf(e.data.message.content).trim();
      if (text === '') continue;
      const turn = typeof e.data.turn === 'number' ? e.data.turn : null;
      const last = out[out.length - 1];
      if (last && last.from === 'bot' && turn !== null && botTurn === turn) {
        last.text = `${last.text}\n\n${text}`;
      } else {
        out.push({ from: 'bot', text, time: e.time });
        botTurn = turn;
      }
    }
  }
  return out.sort((a, b) => a.time - b.time);
}

/** 列出 QQ 插件留下的会话，带上认对话用的信息 */
export function listQqSessions(opts: { qqDir: string; dshHome: string }): QqSession[] {
  const readable = canReadTranscripts();
  const out: QqSession[] = [];
  for (const s of readQqSessionIds(opts.qqDir)) {
    const file = findSessionFile(opts.dshHome, s.sessionId);
    const item: QqSession = { ...s, found: file !== null, lastActive: null };
    if (file) {
      try { item.lastActive = statSync(file).mtimeMs; } catch { /* 忽略 */ }
      if (readable && s.kind === 'c2c') {
        const events = readSessionEvents(file);
        if (events) {
          const t = parseTranscript(events);
          item.userCount = t.filter((x) => x.from === 'user').length;
          item.botCount = t.filter((x) => x.from === 'bot').length;
          if (t.length > 0) item.firstAt = t[0]!.time;
          const lastUser = [...t].reverse().find((x) => x.from === 'user');
          if (lastUser) item.lastUserText = lastUser.text.slice(0, 60);
        }
      }
    }
    out.push(item);
  }
  return out.sort((a, b) => (b.lastActive ?? 0) - (a.lastActive ?? 0));
}

/** 读一段 QQ 私聊的聊天记录（导入用）；读不出返回 null */
export function readQqTranscript(dshHomeDir: string, sessionId: string): TranscriptItem[] | null {
  const file = findSessionFile(dshHomeDir, sessionId);
  if (!file) return null;
  const events = readSessionEvents(file);
  return events ? parseTranscript(events) : null;
}
