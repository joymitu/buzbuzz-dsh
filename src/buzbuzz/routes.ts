/**
 * 设置页用的三个接口，注册在 DSH 的 webServer 上（Desktop 经 IPC 桥自动带宿主认证）：
 *   GET  /buzbuzz/im-buzbuzz/state     插件状态（不含密钥）
 *   POST /buzbuzz/im-buzbuzz/action    刷新二维码 / 手动填写 / 断开 / 更换机器人 / 重试
 *   GET|POST /buzbuzz/im-buzbuzz/settings  人设、群聊方式
 *   GET|POST /buzbuzz/im-buzbuzz/qq        从 QQ 搬过来（列出 QQ 插件留下的会话 / 接着聊、导入私聊记录）
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ACTION_PATH, QQ_PATH, SETTINGS_PATH, STATE_PATH, type PluginAction, type QqMigrationRequest } from '../shared/buzbuzz-protocol.ts';
import { qqMigrationView, runQqMigration, type QqMigrateDeps } from './qq-migrate-run.ts';
import type { PluginController } from './controller.ts';
import type { PluginStore } from './store.ts';

export interface WebRoute {
  kind: 'exact' | 'prefix';
  path: string;
  handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
}

export interface WebServerLike {
  register(route: WebRoute): () => void;
}

const MAX_BODY_BYTES = 32 * 1024;

export function registerRoutes(webServer: WebServerLike, controller: PluginController, store: PluginStore, migrate?: QqMigrateDeps): () => void {
  const disposers = [
    ...(migrate ? [webServer.register({ kind: 'exact', path: QQ_PATH, handler: (req, res) => handleQq(req, res, migrate) })] : []),
    webServer.register({ kind: 'exact', path: STATE_PATH, handler: (req, res) => handleState(req, res, controller) }),
    webServer.register({ kind: 'exact', path: ACTION_PATH, handler: (req, res) => handleAction(req, res, controller) }),
    webServer.register({ kind: 'exact', path: SETTINGS_PATH, handler: (req, res) => handleSettings(req, res, store) }),
  ];
  return () => { for (const d of disposers) d(); };
}

/** 同源检查：浏览器跨站请求带的 Origin 和 Host 对不上就拒绝 */
export function trusted(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (origin === undefined) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new Error('内容太长');
    chunks.push(buffer);
  }
  if (size === 0) throw new Error('请求为空');
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function handleState(req: IncomingMessage, res: ServerResponse, controller: PluginController): void {
  if (!trusted(req)) { sendJson(res, 403, { error: 'forbidden' }); return; }
  if (req.method !== 'GET') { sendJson(res, 405, { error: 'method not allowed' }); return; }
  req.resume();
  sendJson(res, 200, controller.getState());
}

async function handleAction(req: IncomingMessage, res: ServerResponse, controller: PluginController): Promise<void> {
  if (!trusted(req)) { sendJson(res, 403, { ok: false, error: 'forbidden' }); return; }
  if (req.method !== 'POST') { sendJson(res, 405, { ok: false, error: 'method not allowed' }); return; }
  let body: unknown;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
    return;
  }
  const action = parseAction(body);
  if (action === null) { sendJson(res, 400, { ok: false, error: '不支持的操作' }); return; }
  const result = await controller.handle(action);
  sendJson(res, result.ok ? 200 : 400, result);
}

async function handleSettings(req: IncomingMessage, res: ServerResponse, store: PluginStore): Promise<void> {
  if (!trusted(req)) { sendJson(res, 403, { ok: false, error: 'forbidden' }); return; }
  if (req.method === 'GET') {
    req.resume();
    sendJson(res, 200, { settings: store.readSettings() });
    return;
  }
  if (req.method !== 'POST') { sendJson(res, 405, { ok: false, error: 'method not allowed' }); return; }
  let body: unknown;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
    return;
  }
  try {
    const saved = store.writeSettings(body);
    sendJson(res, 200, { ok: true, settings: saved });
  } catch (err) {
    sendJson(res, 500, { ok: false, error: `保存失败：${err instanceof Error ? err.message : String(err)}` });
  }
}

let qqRunning = false;

async function handleQq(req: IncomingMessage, res: ServerResponse, deps: QqMigrateDeps): Promise<void> {
  if (!trusted(req)) { sendJson(res, 403, { ok: false, error: 'forbidden' }); return; }
  if (req.method === 'GET') {
    req.resume();
    try { sendJson(res, 200, qqMigrationView(deps)); } catch (err) { sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) }); }
    return;
  }
  if (req.method !== 'POST') { sendJson(res, 405, { ok: false, error: 'method not allowed' }); return; }
  let body: unknown;
  try { body = await readJsonBody(req); } catch (err) {
    sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
    return;
  }
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.sessionId !== 'string') { sendJson(res, 400, { ok: false, error: '缺少会话' }); return; }
  if (qqRunning) { sendJson(res, 409, { ok: false, error: '正在搬，稍等' }); return; }
  qqRunning = true;
  try {
    const r = await runQqMigration(deps, { sessionId: b.sessionId, inherit: b.inherit === true, importHistory: b.importHistory === true } satisfies QqMigrationRequest);
    sendJson(res, r.ok ? 200 : 400, r);
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
  } finally {
    qqRunning = false;
  }
}

export function parseAction(body: unknown): PluginAction | null {
  if (body === null || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  switch (b.action) {
    case 'refresh':
    case 'disconnect':
    case 'change':
    case 'retry':
      return { action: b.action };
    case 'manual':
      if (typeof b.appId !== 'string' || typeof b.appSecret !== 'string') return null;
      return { action: 'manual', appId: b.appId, appSecret: b.appSecret };
    default:
      return null;
  }
}
