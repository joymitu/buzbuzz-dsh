/**
 * 从 QQ 搬过来：插件页点「开始」以后做的事（见 qq-migrate.ts 顶上的说明）。
 *
 * - 接着聊：停掉连接，把 `buzbuzz:<机器人编号>:c2c:<创建者>` 指到 QQ 私聊那段 DSH 会话，再连上
 * - 导入聊天记录：读出 QQ 私聊的「谁、什么时候、说了什么」，每 500 条一批交给 BuzBuzz（/v2/users/{openid}/import）
 */
import type { FetchLike } from './bind-client.ts';
import type { PluginController } from './controller.ts';
import type { PluginStore } from './store.ts';
import { PrefsStore } from '../model/prefs-store.ts';
import { dshHome, listQqSessions, qqDataDir, readQqTranscript } from './qq-migrate.ts';
import type { QqMigrationRequest, QqMigrationResult, QqMigrationView } from '../shared/buzbuzz-protocol.ts';
import { canReadTranscripts } from './qq-migrate.ts';

export interface QqMigrateDeps {
  store: PluginStore;
  controller: Pick<PluginController, 'withGatewayPaused' | 'getState'>;
  botApiBase: string;
  userAgent: string;
  fetchFn?: FetchLike;
  qqDir?: string;
  dshHome?: string;
  /** 测试用：会话对应表写到哪 */
  prefsPath?: string;
  now?: () => number;
}

const BATCH = 500;

export function qqMigrationView(deps: QqMigrateDeps): QqMigrationView {
  const sessions = listQqSessions({ qqDir: deps.qqDir ?? qqDataDir(), dshHome: deps.dshHome ?? dshHome() });
  const creds = deps.store.readCredentials();
  return {
    available: sessions.length > 0,
    canRead: canReadTranscripts(),
    ready: !!creds?.ownerOpenid,
    sessions: sessions.map((s) => ({
      sessionId: s.sessionId,
      kind: s.kind,
      peerTail: s.peer.slice(-6),
      found: s.found,
      lastActive: s.lastActive,
      ...(s.userCount !== undefined ? { userCount: s.userCount } : {}),
      ...(s.botCount !== undefined ? { botCount: s.botCount } : {}),
      ...(s.firstAt !== undefined ? { firstAt: s.firstAt } : {}),
      ...(s.lastUserText !== undefined ? { lastUserText: s.lastUserText } : {}),
    })),
    record: deps.store.readMigration(),
  };
}

export async function runQqMigration(deps: QqMigrateDeps, req: QqMigrationRequest): Promise<QqMigrationResult> {
  const now = deps.now ?? Date.now;
  const creds = deps.store.readCredentials();
  if (!creds) return { ok: false, error: '还没连接 BuzBuzz，先扫码连接' };
  if (!creds.ownerOpenid) return { ok: false, error: '不知道你在 BuzBuzz 上是谁：请点「更换机器人」重新扫码连接一次' };
  const home = deps.dshHome ?? dshHome();
  const session = listQqSessions({ qqDir: deps.qqDir ?? qqDataDir(), dshHome: home }).find((s) => s.sessionId === req.sessionId);
  if (!session) return { ok: false, error: '找不到这段 QQ 会话' };
  if (session.kind !== 'c2c') return { ok: false, error: '目前只能搬私聊' };
  if (!session.found) return { ok: false, error: '这段 QQ 会话的记录文件找不到了（可能被 DSH 清理掉了）' };
  if (!req.inherit && !req.importHistory) return { ok: false, error: '至少选一项' };

  const result: QqMigrationResult = { ok: true };
  const record = deps.store.readMigration();

  // 1. 导入聊天记录（先导，导完再改会话对应关系；导失败不影响接着聊）
  if (req.importHistory) {
    if (record.imported.some((x) => x.sessionId === req.sessionId)) {
      return { ok: false, error: '这段 QQ 私聊的记录已经导入过了' };
    }
    const items = readQqTranscript(home, req.sessionId);
    if (items === null) return { ok: false, error: '读不出这段 QQ 会话的聊天记录（DeepSeek Harness 版本太旧）' };
    if (items.length === 0) return { ok: false, error: '这段 QQ 私聊里没有聊天记录' };
    const fetchFn = deps.fetchFn ?? (globalThis.fetch as unknown as FetchLike);
    const token = await getToken(fetchFn, deps.botApiBase, deps.userAgent, creds.appId, creds.appSecret);
    if (!token.ok) return { ok: false, error: token.error };
    let imported = 0, skipped = 0;
    for (let i = 0; i < items.length; i += BATCH) {
      const batch = items.slice(i, i + BATCH).map((x) => ({ from: x.from, content: x.text, timestamp: x.time }));
      const r = await postJson(fetchFn, `${deps.botApiBase}/v2/users/${encodeURIComponent(creds.ownerOpenid)}/import`, deps.userAgent, token.token,
        { source: 'qq', messages: batch });
      if (!r.ok) {
        // 导了一半：记下已导的，免得下次重复
        if (imported > 0) { record.imported.push({ sessionId: req.sessionId, count: imported, at: now() }); deps.store.writeMigration(record); }
        return { ok: false, error: `导入失败：${r.error}${imported > 0 ? `（已经导入 ${imported} 条）` : ''}` };
      }
      imported += r.body.imported ?? 0;
      skipped += r.body.skipped ?? 0;
    }
    record.imported.push({ sessionId: req.sessionId, count: imported, at: now() });
    deps.store.writeMigration(record);
    result.imported = imported;
    result.skipped = skipped;
  }

  // 2. 接着聊：停连接 → 改对应关系 → 再连上
  if (req.inherit) {
    const key = `buzbuzz:${creds.appId}:c2c:${creds.ownerOpenid}`;
    await deps.controller.withGatewayPaused(() => {
      const prefs = new PrefsStore(undefined, deps.prefsPath ? { path: deps.prefsPath } : undefined);
      prefs.setSessionId(key, req.sessionId);
    });
    record.inheritedDm = { sessionId: req.sessionId, at: now() };
    deps.store.writeMigration(record);
    result.inherited = true;
  }
  return result;
}

async function getToken(fetchFn: FetchLike, base: string, userAgent: string, appId: string, appSecret: string): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  try {
    const res = await fetchFn(`${base}/app/getAppAccessToken`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': userAgent },
      body: JSON.stringify({ appId, clientSecret: appSecret }),
    });
    const body = (await res.json().catch(() => null)) as { access_token?: unknown; message?: unknown } | null;
    if (res.ok && body && typeof body.access_token === 'string') return { ok: true, token: body.access_token };
    return { ok: false, error: typeof body?.message === 'string' ? body.message : `连不上 BuzBuzz（HTTP ${res.status}）` };
  } catch (err) {
    return { ok: false, error: `连不上 BuzBuzz：${err instanceof Error ? err.message : String(err)}` };
  }
}

async function postJson(fetchFn: FetchLike, url: string, userAgent: string, token: string, payload: unknown)
  : Promise<{ ok: true; body: { imported?: number; skipped?: number } } | { ok: false; error: string }> {
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': userAgent, authorization: `QQBot ${token}` },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => null)) as { imported?: number; skipped?: number; message?: string } | null;
    if (res.ok && body) return { ok: true, body };
    return { ok: false, error: body?.message ?? `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
