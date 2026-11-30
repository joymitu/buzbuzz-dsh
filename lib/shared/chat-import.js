/**
 * 导入原来的聊天记录（docs/机器人-后端契约.md §5.6.1）：用户自己用 AI 按提示词把聊天记录整理成规定格式的 JSON，
 * 这里解析、校验，再分批交给后端。我们不帮用户导出、不读用户电脑上的东西（用户 2026-11-30）。
 *
 * 格式 buzbuzz-chat-v1：
 *   { "format": "buzbuzz-chat-v1", "messages": [ { "time": "2025-03-09 21:14", "from": "me" | "bot", "text": "…" } ] }
 * - time：「YYYY-MM-DD HH:mm」（秒可有可无，没写时区按北京时间），也收带时区的 ISO 时间、毫秒时间戳
 * - from：me = 自己（机器人的创建者），bot = 机器人
 *
 * ⚠️ BuzBuzz 网页那边（frontend/src/utils/chatImport.ts）有一份一样的，改格式两边一起改。
 * 纯函数、零 node 依赖：设置页（浏览器）解析，宿主只转发。
 */
export const CHAT_FORMAT = 'buzbuzz-chat-v1';
export const IMPORT_TEXT_MAX = 4000;
export const IMPORT_FILE_MAX = 10 * 1024 * 1024;
/**
 * 给用户复制去让 AI 整理聊天记录的提示词（用户 2026-11-30：要说清楚是跟哪个机器人的记录、谁是谁，不能提原来是哪个聊天软件）。
 * botName：这个机器人在 BuzBuzz 上的名字；它在原来记录里的名字可能不一样，所以留空让用户自己填。
 */
export function importPrompt(botName) {
    return `我以前一直在和一个 AI 聊天机器人私聊，现在要把我们的聊天记录搬到 BuzBuzz 上，它在 BuzBuzz 上叫「${botName}」。请帮我把下面的聊天记录整理成固定格式。

聊天记录里：
- 机器人显示的名字是：（填它在记录里的名字）
- 我显示的名字是：（填你在记录里的名字）

请整理成下面这种 JSON，只输出 JSON，不要加任何解释：
{"format":"${CHAT_FORMAT}","messages":[{"time":"2025-03-09 21:14","from":"me","text":"今天好累"},{"time":"2025-03-09 21:15","from":"bot","text":"怎么啦"}]}

要求：
1. 我说的话 from 写 me，机器人说的话 from 写 bot；记录里如果有别人说的话，不要放进来；
2. 按时间从早到晚排，time 写成「年-月-日 时:分」；记录里只有时间没写日期的，按上下文推算日期；
3. text 照原文抄，一个字都不要改，换行写成 \\n；图片、表情包写成 [图片]；
4. 记录太长、一次写不完的话，写到某条消息结束为止，告诉我写到了哪一条，我再让你接着写。

聊天记录：
（把聊天记录粘贴在这里，或者作为文件发给 AI）`;
}
const LOCAL_RE = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/;
/** 时间 → 毫秒；看不懂返回 null */
export function parseImportTime(v) {
    if (typeof v === 'number' && Number.isFinite(v))
        return v >= 1e12 ? Math.round(v) : Math.round(v * 1000);
    if (typeof v !== 'string')
        return null;
    const s = v.trim();
    const m = LOCAL_RE.exec(s);
    if (m) {
        const [y, mo, d, h, mi, se] = m.slice(1).map((x) => (x === undefined ? 0 : Number(x)));
        if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59)
            return null;
        // 没写时区按北京时间（UTC+8）
        return Date.UTC(y, mo - 1, d, h - 8, mi, se);
    }
    if (/^\d{4}-\d{2}-\d{2}T.+([+-]\d{2}:?\d{2}|Z)$/.test(s)) {
        const t = Date.parse(s);
        return Number.isNaN(t) ? null : t;
    }
    return null;
}
/** AI 常把 JSON 包在 ```json … ``` 里，去掉 */
function stripFence(text) {
    const t = text.trim().replace(/^﻿/, '');
    const m = /^```[a-zA-Z]*\s*\n([\s\S]*?)\n?```\s*$/.exec(t);
    return m ? m[1] : t;
}
/** 解析整理好的聊天记录文件；有问题的列前 5 条出来，整份不导（免得导一半） */
export function parseChatExport(text, now = Date.now()) {
    let data;
    try {
        data = JSON.parse(stripFence(text));
    }
    catch {
        return { ok: false, errors: ['文件不是规定的格式（不是 JSON）。请用上面的提示词让 AI 重新整理，只保存它输出的 JSON。'] };
    }
    const list = Array.isArray(data) ? data
        : data !== null && typeof data === 'object' && Array.isArray(data.messages)
            ? data.messages : null;
    if (list === null)
        return { ok: false, errors: ['文件里没有 messages 聊天记录列表。请用上面的提示词让 AI 重新整理。'] };
    if (list.length === 0)
        return { ok: false, errors: ['文件里一条聊天记录都没有。'] };
    const errors = [];
    const messages = [];
    const floor = Date.UTC(2010, 0, 1);
    list.forEach((raw, i) => {
        const n = i + 1;
        const r = raw !== null && typeof raw === 'object' ? raw : null;
        if (r === null) {
            errors.push(`第 ${n} 条：格式不对`);
            return;
        }
        const from = typeof r.from === 'string' ? r.from.trim().toLowerCase() : '';
        if (from !== 'me' && from !== 'bot') {
            errors.push(`第 ${n} 条：from 只能是 me 或 bot`);
            return;
        }
        const content = typeof r.text === 'string' ? r.text.trim() : '';
        if (content === '') {
            errors.push(`第 ${n} 条：没有消息内容（text）`);
            return;
        }
        if ([...content].length > IMPORT_TEXT_MAX) {
            errors.push(`第 ${n} 条：太长了，一条最多 ${IMPORT_TEXT_MAX} 字`);
            return;
        }
        if (r.time === undefined || r.time === null || r.time === '') {
            errors.push(`第 ${n} 条：没有时间（time）`);
            return;
        }
        const t = parseImportTime(r.time);
        if (t === null) {
            errors.push(`第 ${n} 条：时间看不懂（${String(r.time).slice(0, 30)}），要写成 2025-03-09 21:14 这样`);
            return;
        }
        if (t < floor || t > now) {
            errors.push(`第 ${n} 条：时间不对（${String(r.time).slice(0, 30)}）`);
            return;
        }
        messages.push({ from: from === 'me' ? 'user' : 'bot', content, timestamp: t });
    });
    if (errors.length > 0) {
        const more = errors.length > 5 ? [`……一共 ${errors.length} 条有问题`] : [];
        return { ok: false, errors: [...errors.slice(0, 5), ...more] };
    }
    messages.sort((a, b) => a.timestamp - b.timestamp);
    // 时间写到分钟，同一分钟常有好几条：按文件里的先后各错开 1 毫秒，存进去顺序才不会乱（同一份文件每次算出来一样，重复导入照样能认出来）
    for (let i = 1; i < messages.length; i++) {
        if (messages[i].timestamp <= messages[i - 1].timestamp)
            messages[i].timestamp = messages[i - 1].timestamp + 1;
    }
    return {
        ok: true,
        messages,
        mine: messages.filter((m) => m.from === 'user').length,
        bot: messages.filter((m) => m.from === 'bot').length,
        first: messages[0].timestamp,
        last: messages[messages.length - 1].timestamp,
    };
}
/** 分批：每批最多 500 条、请求体不超过约 400KB（服务器限制请求大小） */
export function importBatches(messages, maxCount = 500, maxBytes = 400 * 1024) {
    const out = [];
    let cur = [];
    let bytes = 0;
    for (const m of messages) {
        const size = new TextEncoder().encode(m.content).length + 80;
        if (cur.length > 0 && (cur.length >= maxCount || bytes + size > maxBytes)) {
            out.push(cur);
            cur = [];
            bytes = 0;
        }
        cur.push(m);
        bytes += size;
    }
    if (cur.length > 0)
        out.push(cur);
    return out;
}
//# sourceMappingURL=chat-import.js.map