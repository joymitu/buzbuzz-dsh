/**
 * 导入原来的聊天记录（用户 2026-11-30）：用户自己用 AI 按提示词整理成规定格式，在插件页或 BuzBuzz 网页导入。
 * 我们不帮用户导出、不读用户电脑上的聊天记录。
 *
 * - importBatch：插件页解析好的一批，交给 BuzBuzz（POST /v2/users/{创建者}/import）
 * - 机器人要记得这些对话：连上时、收到 C2C_HISTORY_IMPORTED 时，拉一次导入的记录（GET /v2/users/{创建者}/imported），
 *   存到 imported-history.json，私聊组装提示词时放进去（historyPrompt）。只带最近 REMEMBER 条，太长再从旧的那头截掉。
 */
import type { FetchLike } from './bind-client.ts';
import type { PluginStore, StoredCredentials } from './store.ts';
import type { ImportBatchRequest, ImportBatchResult } from '../shared/buzbuzz-protocol.ts';
import type { Logger } from '../types.ts';

/** 机器人记得最近多少条（网页导入弹窗里写的数，两边一致） */
export const REMEMBER = 300;
/** 放进提示词的记录最多多少字，超了从旧的那头截 */
export const PROMPT_CHARS_MAX = 30_000;

export interface HistoryItem { from: 'user' | 'bot'; content: string; timestamp: string }

export interface ImportedHistoryDeps {
  store: PluginStore;
  botApiBase: string;
  userAgent: string;
  fetchFn?: FetchLike;
  logger?: Logger;
}

export class ImportedHistory {
  private cache: { appId: string; items: HistoryItem[] } | null | undefined;
  private refreshing: Promise<void> | null = null;

  constructor(private readonly deps: ImportedHistoryDeps) {}

  private get fetchFn(): FetchLike {
    return this.deps.fetchFn ?? (globalThis.fetch as unknown as FetchLike);
  }

  /** 当前机器人的导入记录（换了机器人就不算） */
  items(): HistoryItem[] {
    if (this.cache === undefined) this.cache = this.deps.store.readImportedHistory();
    const creds = this.deps.store.readCredentials();
    if (!this.cache || !creds || this.cache.appId !== creds.appId) return [];
    return this.cache.items;
  }

  /** 私聊提示词里放的那段；没有导入过返回 undefined */
  prompt(): string | undefined {
    return historyPrompt(this.items());
  }

  /** 从 BuzBuzz 拉一次导入的记录（同时只拉一次） */
  refresh(): Promise<void> {
    if (this.refreshing) return this.refreshing;
    this.refreshing = this.doRefresh().finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  private async doRefresh(): Promise<void> {
    const creds = this.deps.store.readCredentials();
    if (!creds?.ownerOpenid) return;
    try {
      const token = await getToken(this.fetchFn, this.deps.botApiBase, this.deps.userAgent, creds);
      if (!token.ok) { this.deps.logger?.warn(`im-buzbuzz: 拉导入的聊天记录失败：${token.error}`); return; }
      const res = await this.fetchFn(`${this.deps.botApiBase}/v2/users/${encodeURIComponent(creds.ownerOpenid)}/imported?limit=${REMEMBER}`, {
        method: 'GET',
        headers: { 'user-agent': this.deps.userAgent, authorization: `QQBot ${token.token}` },
      });
      const body = (await res.json().catch(() => null)) as { messages?: unknown } | null;
      if (!res.ok || !body || !Array.isArray(body.messages)) {
        this.deps.logger?.warn(`im-buzbuzz: 拉导入的聊天记录失败（HTTP ${res.status}）`);
        return;
      }
      const items = parseItems(body.messages);
      this.cache = { appId: creds.appId, items };
      this.deps.store.writeImportedHistory(this.cache);
    } catch (err) {
      this.deps.logger?.warn(`im-buzbuzz: 拉导入的聊天记录失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** 插件页导入一批：交给 BuzBuzz，成功后重新拉记录 */
  async importBatch(req: ImportBatchRequest): Promise<ImportBatchResult> {
    const creds = this.deps.store.readCredentials();
    if (!creds) return { ok: false, error: '还没连接 BuzBuzz，先扫码连接' };
    if (!creds.ownerOpenid) return { ok: false, error: '不知道你在 BuzBuzz 上是谁：请点「更换机器人」重新扫码连接一次' };
    if (!Array.isArray(req.messages) || req.messages.length === 0) return { ok: false, error: '没有要导入的聊天记录' };
    try {
      const token = await getToken(this.fetchFn, this.deps.botApiBase, this.deps.userAgent, creds);
      if (!token.ok) return { ok: false, error: token.error };
      const res = await this.fetchFn(`${this.deps.botApiBase}/v2/users/${encodeURIComponent(creds.ownerOpenid)}/import`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': this.deps.userAgent, authorization: `QQBot ${token.token}` },
        body: JSON.stringify({ messages: req.messages }),
      });
      const body = (await res.json().catch(() => null)) as { imported?: number; skipped?: number; message?: string } | null;
      if (!res.ok || !body) return { ok: false, error: body?.message ?? `导入失败（HTTP ${res.status}）` };
      await this.refresh();
      return { ok: true, imported: body.imported ?? 0, skipped: body.skipped ?? 0 };
    } catch (err) {
      return { ok: false, error: `连不上 BuzBuzz：${err instanceof Error ? err.message : String(err)}` };
    }
  }
}

export function parseItems(raw: unknown[]): HistoryItem[] {
  const out: HistoryItem[] = [];
  for (const x of raw) {
    const r = x !== null && typeof x === 'object' ? x as Record<string, unknown> : null;
    if (!r || (r.from !== 'user' && r.from !== 'bot') || typeof r.content !== 'string' || typeof r.timestamp !== 'string') continue;
    out.push({ from: r.from, content: r.content, timestamp: r.timestamp });
  }
  return out;
}

/** 北京时间 YYYY-MM-DD HH:mm */
function fmtTime(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  const d = new Date(t + 8 * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** 导入的记录 → 私聊提示词里的一段；太长从旧的那头截掉 */
export function historyPrompt(items: HistoryItem[], maxChars = PROMPT_CHARS_MAX): string | undefined {
  if (items.length === 0) return undefined;
  const lines: string[] = [];
  let size = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]!;
    const line = `[${fmtTime(it.timestamp)}] ${it.from === 'user' ? '创建者' : '你'}：${it.content}`;
    if (lines.length > 0 && size + line.length > maxChars) break;
    lines.push(line);
    size += line.length + 1;
  }
  lines.reverse();
  return [
    `下面是你和创建者以前的私聊记录（导入的，按时间从早到晚，共 ${lines.length} 条）。这些对话真实发生过，你要记得；`
      + '聊天时像记得这些事一样自然地接着聊，不用特意说这是导入的记录。',
    '',
    ...lines,
  ].join('\n');
}

async function getToken(fetchFn: FetchLike, base: string, userAgent: string, creds: StoredCredentials)
  : Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  try {
    const res = await fetchFn(`${base}/app/getAppAccessToken`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': userAgent },
      body: JSON.stringify({ appId: creds.appId, clientSecret: creds.appSecret }),
    });
    const body = (await res.json().catch(() => null)) as { access_token?: unknown; message?: unknown } | null;
    if (res.ok && body && typeof body.access_token === 'string') return { ok: true, token: body.access_token };
    return { ok: false, error: typeof body?.message === 'string' ? body.message : `连不上 BuzBuzz（HTTP ${res.status}）` };
  } catch (err) {
    return { ok: false, error: `连不上 BuzBuzz：${err instanceof Error ? err.message : String(err)}` };
  }
}
