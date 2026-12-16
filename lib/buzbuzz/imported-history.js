/** 从 BuzBuzz 拉回来、拿去总结的条数（接口最多 500） */
export const REMEMBER = 500;
/** 没有总结时放进提示词的原话最多多少字，超了从旧的那头截 */
export const PROMPT_CHARS_MAX = 30_000;
/** 有总结时，另外带最近多少条原话、最多多少字 */
export const RECENT_WITH_SUMMARY = 50;
export const RECENT_CHARS_MAX = 6_000;
/** 交给模型总结的记录最多多少字（太长从旧的那头截） */
export const SUMMARY_INPUT_CHARS_MAX = 60_000;
export class ImportedHistory {
    deps;
    cache;
    refreshing = null;
    summarizing = null;
    constructor(deps) {
        this.deps = deps;
    }
    get fetchFn() {
        return this.deps.fetchFn ?? globalThis.fetch;
    }
    /** 当前机器人的导入记录（换了机器人就不算） */
    items() {
        return this.current()?.items ?? [];
    }
    current() {
        if (this.cache === undefined)
            this.cache = this.deps.store.readImportedHistory();
        const creds = this.deps.store.readCredentials();
        if (!this.cache || !creds || this.cache.appId !== creds.appId)
            return null;
        return this.cache;
    }
    /** 私聊提示词里放的那段；没有导入过返回 undefined。总结好了就是「要点 + 最近原话」 */
    prompt() {
        const h = this.current();
        if (!h)
            return undefined;
        const summary = h.summary && h.summaryOf === fingerprint(h.items) ? h.summary : undefined;
        return historyPrompt(h.items, summary ? RECENT_CHARS_MAX : PROMPT_CHARS_MAX, summary);
    }
    /** 记录变了（或还没总结过）就让模型总结一次；同时只跑一个 */
    summarizeIfNeeded() {
        if (this.summarizing)
            return this.summarizing;
        this.summarizing = this.doSummarize().finally(() => { this.summarizing = null; });
        return this.summarizing;
    }
    async doSummarize() {
        const h = this.current();
        if (!h || h.items.length === 0 || !this.deps.summarize)
            return;
        const fp = fingerprint(h.items);
        if (h.summary && h.summaryOf === fp)
            return;
        try {
            const text = (await this.deps.summarize(summaryPrompt(h.items))).trim();
            if (!text) {
                this.deps.logger?.warn('im-buzbuzz: 总结导入的聊天记录失败：模型没有返回内容');
                return;
            }
            const latest = this.current();
            if (!latest || fingerprint(latest.items) !== fp)
                return; // 总结期间记录又变了：等下一次
            this.cache = { ...latest, summary: text, summaryOf: fp };
            this.deps.store.writeImportedHistory(this.cache);
            this.deps.logger?.info?.(`im-buzbuzz: 导入的聊天记录已总结（${h.items.length} 条 → ${text.length} 字）`);
        }
        catch (err) {
            this.deps.logger?.warn(`im-buzbuzz: 总结导入的聊天记录失败（先照旧带原话）：${err instanceof Error ? err.message : String(err)}`);
        }
    }
    /** 从 BuzBuzz 拉一次导入的记录（同时只拉一次） */
    refresh() {
        if (this.refreshing)
            return this.refreshing;
        this.refreshing = this.doRefresh().finally(() => { this.refreshing = null; });
        return this.refreshing;
    }
    async doRefresh() {
        const creds = this.deps.store.readCredentials();
        if (!creds?.ownerOpenid)
            return;
        try {
            const token = await getToken(this.fetchFn, this.deps.botApiBase, this.deps.userAgent, creds);
            if (!token.ok) {
                this.deps.logger?.warn(`im-buzbuzz: 拉导入的聊天记录失败：${token.error}`);
                return;
            }
            const res = await this.fetchFn(`${this.deps.botApiBase}/v2/users/${encodeURIComponent(creds.ownerOpenid)}/imported?limit=${REMEMBER}`, {
                method: 'GET',
                redirect: 'error', headers: { 'user-agent': this.deps.userAgent, authorization: `QQBot ${token.token}` },
            });
            const body = (await res.json().catch(() => null));
            if (!res.ok || !body || !Array.isArray(body.messages)) {
                this.deps.logger?.warn(`im-buzbuzz: 拉导入的聊天记录失败（HTTP ${res.status}）`);
                return;
            }
            const items = parseItems(body.messages);
            const old = this.cache;
            // 同一个机器人、记录没变：留着原来的总结
            this.cache = old && old.appId === creds.appId && old.summaryOf === fingerprint(items)
                ? { ...old, items }
                : { appId: creds.appId, items };
            this.deps.store.writeImportedHistory(this.cache);
            void this.summarizeIfNeeded(); // 不等：总结要调一次模型，期间照旧带原话
        }
        catch (err) {
            this.deps.logger?.warn(`im-buzbuzz: 拉导入的聊天记录失败：${err instanceof Error ? err.message : String(err)}`);
        }
    }
    /** 插件页导入一批：交给 BuzBuzz，成功后重新拉记录 */
    async importBatch(req) {
        const creds = this.deps.store.readCredentials();
        if (!creds)
            return { ok: false, error: '还没连接 BuzBuzz，先扫码连接' };
        if (!creds.ownerOpenid)
            return { ok: false, error: '不知道你在 BuzBuzz 上是谁：请点「断开连接」后重新扫码连接一次' };
        if (!Array.isArray(req.messages) || req.messages.length === 0)
            return { ok: false, error: '没有要导入的聊天记录' };
        try {
            const token = await getToken(this.fetchFn, this.deps.botApiBase, this.deps.userAgent, creds);
            if (!token.ok)
                return { ok: false, error: token.error };
            const res = await this.fetchFn(`${this.deps.botApiBase}/v2/users/${encodeURIComponent(creds.ownerOpenid)}/import`, {
                method: 'POST',
                redirect: 'error', headers: { 'content-type': 'application/json', 'user-agent': this.deps.userAgent, authorization: `QQBot ${token.token}` },
                body: JSON.stringify({ messages: req.messages }),
            });
            const body = (await res.json().catch(() => null));
            if (!res.ok || !body)
                return { ok: false, error: body?.message ?? `导入失败（HTTP ${res.status}）` };
            await this.refresh();
            return { ok: true, imported: body.imported ?? 0, skipped: body.skipped ?? 0 };
        }
        catch (err) {
            return { ok: false, error: `连不上 BuzBuzz：${err instanceof Error ? err.message : String(err)}` };
        }
    }
}
export function parseItems(raw) {
    const out = [];
    for (const x of raw) {
        const r = x !== null && typeof x === 'object' ? x : null;
        if (!r || (r.from !== 'user' && r.from !== 'bot') || typeof r.content !== 'string' || typeof r.timestamp !== 'string')
            continue;
        out.push({ from: r.from, content: r.content, timestamp: r.timestamp });
    }
    return out;
}
/** 北京时间 YYYY-MM-DD HH:mm */
function fmtTime(iso) {
    const t = Date.parse(iso);
    if (Number.isNaN(t))
        return iso;
    const d = new Date(t + 8 * 3600_000);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
/** 一条记录 → 「[时间] 创建者：……」 */
function line(it) {
    return `[${fmtTime(it.timestamp)}] ${it.from === 'user' ? '创建者' : '你'}：${it.content}`;
}
/** 从最新的往前取，取到 maxChars 字或 maxCount 条为止，按时间从早到晚返回 */
function recentLines(items, maxChars, maxCount = Infinity) {
    const lines = [];
    let size = 0;
    for (let i = items.length - 1; i >= 0 && lines.length < maxCount; i--) {
        const l = line(items[i]);
        if (lines.length > 0 && size + l.length > maxChars)
            break;
        lines.push(l);
        size += l.length + 1;
    }
    return lines.reverse();
}
/**
 * 导入的记录 → 私聊提示词里的一段。
 * 有 summary：要点 + 最近 RECENT_WITH_SUMMARY 条原话（最多 maxChars 字）；没有：最近的原话，太长从旧的那头截掉。
 */
export function historyPrompt(items, maxChars = PROMPT_CHARS_MAX, summary) {
    if (items.length === 0)
        return undefined;
    const tail = '这些对话真实发生过，你要记得；聊天时像记得这些事一样自然地接着聊，不用特意说这是导入的记录。';
    if (summary) {
        const lines = recentLines(items, maxChars, RECENT_WITH_SUMMARY);
        return [
            `下面是你和创建者以前的聊天记录（导入的，共 ${items.length} 条）：先是整理好的要点，再是最近的 ${lines.length} 条原话。${tail}`,
            '',
            '【要点】',
            summary,
            '',
            '【最近的原话】（按时间从早到晚）',
            ...lines,
        ].join('\n');
    }
    const lines = recentLines(items, maxChars);
    return [
        `下面是你和创建者以前的聊天记录（导入的，按时间从早到晚，共 ${lines.length} 条）。${tail}`,
        '',
        ...lines,
    ].join('\n');
}
/** 这份记录的指纹：条数 + 首尾时间 + 内容长度，记录变了就不一样 */
export function fingerprint(items) {
    if (items.length === 0)
        return '0';
    let len = 0;
    for (const it of items)
        len += it.content.length;
    return `${items.length}:${items[0].timestamp}:${items[items.length - 1].timestamp}:${len}`;
}
/** 让模型总结的提示词：只写记录里有的事实，几百字 */
export function summaryPrompt(items) {
    const lines = recentLines(items, SUMMARY_INPUT_CHARS_MAX);
    return [
        '下面是一个聊天机器人（「你」）和它的主人（「创建者」）以前的聊天记录，按时间从早到晚。',
        '请把它整理成一份 500 字以内的要点笔记，给这个机器人以后聊天时记得用。只写记录里真实出现过的事，不要编造、不要评价。',
        '优先记：创建者的身份和生活（工作、住在哪、家人朋友、宠物，带上名字）、喜好和习惯、发生过的事和提到的计划（带上大概时间）、',
        '你们之间的称呼和说话风格、约定过的事。寒暄、「嗯」「哈哈」这类没有信息的话不用记。',
        '用「创建者」指主人、「你」指机器人，分条写，直接输出笔记，不要开场白和结尾。',
        '',
        ...lines,
    ].join('\n');
}
async function getToken(fetchFn, base, userAgent, creds) {
    try {
        const res = await fetchFn(`${base}/app/getAppAccessToken`, {
            method: 'POST',
            redirect: 'error', headers: { 'content-type': 'application/json', 'user-agent': userAgent },
            body: JSON.stringify({ appId: creds.appId, clientSecret: creds.appSecret }),
        });
        const body = (await res.json().catch(() => null));
        if (res.ok && body && typeof body.access_token === 'string')
            return { ok: true, token: body.access_token };
        return { ok: false, error: typeof body?.message === 'string' ? body.message : `连不上 BuzBuzz（HTTP ${res.status}）` };
    }
    catch (err) {
        return { ok: false, error: `连不上 BuzBuzz：${err instanceof Error ? err.message : String(err)}` };
    }
}
//# sourceMappingURL=imported-history.js.map