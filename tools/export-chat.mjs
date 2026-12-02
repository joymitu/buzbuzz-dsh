// 导出「主人和机器人以前的私聊」，给 BuzBuzz 的「导入聊天记录」用（格式 buzbuzz-chat-v1）。
// 由用户让自己电脑上的 DeepSeek Harness 运行；BuzBuzz 和插件本身不读这些文件。
// 只读不写（除了最后那一个输出文件），不打印任何密钥。
//
// 用法（用 DSH 自带的 Node 24，能解 zstd）：
//   node export-chat.mjs [输出文件] [--include-unsure]
//   不写输出文件就存到桌面的 buzbuzz-chat.json。
//   --include-unsure  把「认不出是谁」的旧私聊也算主人的（先不加跑一遍，让主人看列出来的开头几句再决定）
//
// 数据从哪来（原来那个聊天平台插件的数据目录 ~/.dsh-qqbot，DSH 会话目录 ~/.dsh）：
//   ~/.dsh-qqbot/model-prefs.json          插件记的「哪段聊天 → 哪个 DSH 会话」（只记当前那个，键里 :c2c: 是私聊）
//   ~/.dsh/profiles/*/cordis.patch.yml      扫码绑定时把主人的 openid 写进私聊白名单（access.c2cAllow）；这里只取 openid
//   ~/.dsh/sessions/<工作目录>/<会话id>/session.v4.jsonl.zstd   DSH 的会话记录（插件的工作目录是 ~/.dsh-qqbot/workspace）
//
// 来源：续忆那边查清楚的存法和他们写的导出脚本（2026-11-30，用假数据测过 5 种情况），
// BuzBuzz 这边加了：找真正的桌面（OneDrive 接管桌面时路径不一样）、超过 4000 字的消息拆开、什么都没找到时不写空文件。
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import * as zlib from 'node:zlib';
// 机器人以前的回复里常有 **加粗**、## 标题：BuzBuzz 不显示 Markdown，导进去会原样露出记号。用插件发消息时同一套去记号规则（用户 2026-12-02 测导入时发现）
import { toPlainText } from '../lib/shared/plain-text.js';

if (typeof zlib.zstdDecompressSync !== 'function') {
  console.error('这个 Node 太旧，解不开会话记录。请用 DeepSeek Harness 自带的 Node 运行（安装目录 resources/runtime/primary-runtime/dependencies/node/bin 下）。');
  process.exit(3);
}

const args = process.argv.slice(2);
const includeUnsure = args.includes('--include-unsure');
// BUZBUZZ_EXPORT_HOME：测试时指向假的用户目录
const home = process.env.BUZBUZZ_EXPORT_HOME || homedir();
const TEXT_MAX = 4000;   // BuzBuzz 一条消息最多 4000 字，超了拆开

/** 真正的桌面：OneDrive 接管时是 OneDrive/Desktop 或 OneDrive/桌面；都没有就放用户目录 */
function desktop() {
  const cands = [join(home, 'Desktop'), join(home, 'OneDrive', 'Desktop'), join(home, 'OneDrive', '桌面'), join(home, '桌面')];
  if (process.env.OneDrive) cands.unshift(join(process.env.OneDrive, 'Desktop'), join(process.env.OneDrive, '桌面'));
  return cands.find(d => existsSync(d)) ?? home;
}
const out = args.find(a => !a.startsWith('--')) || join(desktop(), 'buzbuzz-chat.json');
const C2C = /^qqbot:([^:]+):c2c:([^:]+)$/;
const GROUP_LINE = /^\[[^\]\n]+ \([0-9A-Fa-f]{16,}\)\]/m;   // 群消息每句前面都有 [昵称 (成员openid)]

// 读不出来的跳过、不中断导出，但要数着，最后告诉主人跳过了多少（同事评审 2026-12-01：真实数据可能有意外格式）。
const skipped = { blocks: 0, lines: 0 };

// 会话文件是很多段 zstd 压缩块首尾相接，按块头切开逐段解压。
function readLog(file) {
  const buf = readFileSync(file);
  const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
  const starts = [];
  for (let i = buf.indexOf(magic); i !== -1; i = buf.indexOf(magic, i + 1)) starts.push(i);
  let text = '';
  for (let k = 0; k < starts.length; k++) {
    try { text += zlib.zstdDecompressSync(buf.subarray(starts[k], starts[k + 1] ?? buf.length)).toString('utf8'); } catch { skipped.blocks++; /* 切错的块跳过 */ }
  }
  const rows = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    try { rows.push(JSON.parse(lines[i])); } catch { if (i < lines.length - 1) skipped.lines++; /* 最后一行是正在写的尾巴，不算 */ }
  }
  return rows;
}

// 和 DSH 一样把工作目录变成文件夹名。
function projectKey(cwd) {
  let readable = ''; let sep = false;
  for (const ch of cwd) {
    if (ch === '/' || ch === '\\' || ch === ':') { if (!sep) readable += '-'; sep = true; }
    else if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) { readable += ch; sep = false; }
    else { for (const unit of ch.split('')) readable += '~' + unit.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'); sep = false; }
  }
  return `--${(readable.replace(/^-+/, '') || 'root').slice(0, 251)}--`;
}

// 有的编辑器会在文件开头加一个看不见的 BOM，JSON 解析会因此失败。
const readText = file => readFileSync(file, 'utf8').replace(/^﻿/, '');
const text = message => (message?.content ?? []).filter(b => b?.type === 'text' && typeof b.text === 'string').map(b => b.text).join('\n');

// 用户那句话的原文：去掉插件加的附件路径行和引用块，只留「当前消息」。
function cleanUser(raw) {
  let s = raw;
  const cur = s.lastIndexOf('[Current message]\n');
  if (cur !== -1) s = s.slice(cur + '[Current message]\n'.length);
  s = s.split('\n').filter(line => !/^\s*- (Image|Video|File|ASR|Voice): /.test(line) && !/^\[Reference attachments\]$/.test(line)
    && !/^\s{2}- /.test(line)).join('\n');
  return s.trim();
}

function sessionMessages(file) {
  const rows = readLog(file);
  const header = rows.find(r => r.type === 'session') ?? {};
  const msgs = [];
  for (const r of rows) {
    if (r.surfaceOp !== 'append') continue;
    if (r.type === 'user/message' && r.data?.role === 'user' && r.data?.source?.kind === 'user') {
      msgs.push({ id: r.data.id, time: r.time, from: 'me', raw: text(r.data), text: cleanUser(text(r.data)) });
    } else if (r.type === 'assistant/message' && r.data?.message?.role === 'assistant') {
      const t = toPlainText(text(r.data.message)).trim();
      if (t) msgs.push({ id: r.data.message.id, time: r.time, from: 'bot', text: t });
    }
  }
  return { header, msgs };
}

// 1. 主人是谁：扫码绑定时写进私聊白名单的那个 openid（只取 openid，不碰这个文件里的别的东西）。
const owners = new Set();
for (const dir of existsSync(join(home, '.dsh', 'profiles')) ? readdirSync(join(home, '.dsh', 'profiles')) : []) {
  const patch = join(home, '.dsh', 'profiles', dir, 'cordis.patch.yml');
  if (!existsSync(patch)) continue;
  const yml = readText(patch);
  const block = /c2cAllow:\s*\n((?:\s+-\s*.+\n?)+)/.exec(yml) ?? /c2cAllow:\s*\[([^\]]*)\]/.exec(yml);
  if (block) for (const m of block[1].matchAll(/[0-9A-Fa-f]{16,}/g)) owners.add(m[0].toUpperCase());
}

// 2. 当前每个私聊对应的会话。
const prefsFile = join(home, '.dsh-qqbot', 'model-prefs.json');
if (!existsSync(prefsFile)) {
  console.error('没找到可以导入的聊天记录：这台电脑上的 DeepSeek Harness 没有用聊天插件和人私聊过。');
  process.exit(1);
}
const ids = JSON.parse(readText(prefsFile)).sessionIds ?? {};
const c2c = Object.entries(ids).map(([key, id]) => ({ key, id, m: C2C.exec(key) })).filter(x => x.m)
  .map(x => ({ id: x.id, bot: x.m[1], peer: x.m[2].toUpperCase() }));
const knownGroup = new Set(Object.entries(ids).filter(([key]) => !C2C.test(key)).map(([, id]) => id));
const peers = [...new Set(c2c.map(x => x.peer))];
const owner = [...owners].find(o => peers.includes(o)) ?? [...owners][0] ?? (peers.length === 1 ? peers[0] : null);
if (!owner) { console.error(`认不出主人：私聊白名单里没有，私聊过的人有 ${peers.length} 个。`); process.exit(2); }

// 3. 插件工作目录下的所有会话：当前的 + /new 之前的旧会话（旧的不在 model-prefs 里）。
const root = join(home, '.dsh', 'sessions', projectKey(join(home, '.dsh-qqbot', 'workspace')));
const report = { owner: owner.slice(0, 6) + '…', current: 0, older: 0, group: 0, otherPeople: 0, unsure: 0 };
const all = [];
const unsureList = [];
const olderList = [];
const onlyOwnerChats = peers.every(p => p === owner);
for (const dir of existsSync(root) ? readdirSync(root) : []) {
  const file = join(root, dir, 'session.v4.jsonl.zstd');
  if (!existsSync(file)) continue;
  const { header, msgs } = sessionMessages(file);
  const id = header.id ?? dir;
  const mine = c2c.find(x => x.id === id);
  if (knownGroup.has(id) || msgs.some(m => m.from === 'me' && GROUP_LINE.test(m.raw))) { report.group++; continue; }
  if (mine) { if (mine.peer === owner) { report.current++; all.push(...msgs); } else report.otherPeople++; continue; }
  // 旧私聊会话没有记是谁的。只有主人一个人私聊过时才算主人的，否则不收，免得混进别人的话。
  const first = msgs.find(m => m.from === 'me');
  if (onlyOwnerChats || includeUnsure) {
    report.older++; all.push(...msgs);
    olderList.push({ date: new Date(header.createdAt ?? first?.time ?? 0).toLocaleString(), firstLine: (first?.text ?? '').slice(0, 30), messages: msgs.length });
    continue;
  }
  report.unsure++;
  unsureList.push({ date: new Date(header.createdAt ?? first?.time ?? 0).toLocaleString(), firstLine: (first?.text ?? '').slice(0, 30), messages: msgs.length });
}

// 4. 去重（压缩后的新会话会带上旧会话的内容）、按时间排好；超过 4000 字的按顺序拆成几条（时间各加 1 毫秒），原文不改。
const seen = new Set();
const messages = [];
for (const m of all.filter(m => m.text && !seen.has(m.id) && seen.add(m.id)).sort((a, b) => a.time - b.time)) {
  const chars = [...m.text];
  for (let i = 0, k = 0; i < chars.length; i += TEXT_MAX, k++) messages.push({ time: m.time + k, from: m.from, text: chars.slice(i, i + TEXT_MAX).join('') });
}

if (messages.length === 0) {
  console.log(JSON.stringify(report, null, 1));
  console.error('没找到主人和机器人的私聊记录，没有生成文件。');
} else {
  writeFileSync(out, JSON.stringify({ format: 'buzbuzz-chat-v1', messages }, null, 2));
  console.log(JSON.stringify({ ...report, messages: messages.length, out, skipped }, null, 1));
}
if (skipped.blocks || skipped.lines) {
  console.log(`有 ${skipped.blocks} 段记录解不开、${skipped.lines} 行格式不认识，已经跳过，其他的照常导出了。`
    + '如果主人觉得少了一些聊天，请把这一行告诉 BuzBuzz。');
}
if (olderList.length) {
  console.log('这些旧私聊按主人的算进去了（发过 /new 之后不再记录对方），请主人看一眼开头，不是自己的就告诉我：');
  for (const s of olderList) console.log(`  ${s.date}  共 ${s.messages} 句  开头：${s.firstLine}`);
}
if (unsureList.length) {
  console.log('下面这些旧私聊认不出是谁的（发过 /new 之后不再记录对方），没有导出。请主人看开头几句，确认都是自己的话，就加 --include-unsure 再跑一次：');
  for (const s of unsureList) console.log(`  ${s.date}  共 ${s.messages} 句  开头：${s.firstLine}`);
}
