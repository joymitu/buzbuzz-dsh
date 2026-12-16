/**
 * 设置页接口，注册在 DSH 的 webServer 上（Desktop 经 IPC 桥自动带宿主认证）：
 *   GET  /buzbuzz/im-buzbuzz/state     插件状态（不含密钥）
 *   POST /buzbuzz/im-buzbuzz/action    刷新二维码 / 手动填写 / 断开 / 更换机器人 / 重试
 *   GET|POST /buzbuzz/im-buzbuzz/settings  人设、群聊方式
 *   POST /buzbuzz/im-buzbuzz/import        导入聊天记录（设置页解析好的一批，转交 BuzBuzz）
 *   GET|POST /buzbuzz/im-buzbuzz/update    插件有没有新版 / 点「更新」
 */
import { admissionError } from './admission.ts';
import { siteUrl } from './site.ts';
import { renderQrSvgDataUrl } from '../setup/qr-svg.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { CHAT_PATH, ACTION_PATH, IMPORT_PATH, SETTINGS_PATH, STATE_PATH, UPDATE_PATH, type PluginAction } from '../shared/buzbuzz-protocol.ts';
import type { PluginUpdater } from './updater.ts';
import type { ImportedHistory } from './imported-history.ts';
import type { PluginController } from './controller.ts';
import type { PluginStore } from './store.ts';
import type { PersonaSync } from './persona-sync.ts';

export interface WebRoute {
  kind: 'exact' | 'prefix';
  path: string;
  handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
}

export interface WebServerLike {
  register(route: WebRoute & { auth: 'required' }): () => void;
}

const MAX_BODY_BYTES = 32 * 1024;
/** 导入一批：设置页按约 400KB 分批，留点余量 */
const MAX_IMPORT_BYTES = 1024 * 1024;

export function registerRoutes(host: WebServerLike, getConnection: () => unknown, controller: PluginController, store: PluginStore, history?: ImportedHistory, updater?: PluginUpdater, personaSync?: PersonaSync): () => void {
  const webServer = {
    register(route: WebRoute) {
      return host.register({
        ...route, auth: 'required',
        handler(req, res, peer?: unknown) {
          const status = admissionError(req, getConnection, peer);
          if (status) return sendJson(res, status, { error: 'access denied' });
          return route.handler(req, res);
        },
      });
    },
  };
  const chatUrl = `${siteUrl()}/dm`;
  let chatQr: Promise<string | undefined> | undefined;
  const disposers = [
    webServer.register({ kind: 'exact', path: CHAT_PATH, handler: async (req, res) => {
      if (!trusted(req)) { sendJson(res, 403, { error: 'forbidden' }); return; }
      if (req.method !== 'GET') { sendJson(res, 405, { error: 'method not allowed' }); return; }
      req.resume();
      chatQr ??= renderQrSvgDataUrl(chatUrl).catch(() => {
        chatQr = undefined;
        return undefined;
      });
      sendJson(res, 200, { url: chatUrl, qr: await chatQr });
    } }),
    ...(updater ? [webServer.register({ kind: 'exact', path: UPDATE_PATH, handler: (req, res) => handleUpdate(req, res, updater) })] : []),
    ...(history ? [webServer.register({ kind: 'exact', path: IMPORT_PATH, handler: (req, res) => handleImport(req, res, history) })] : []),
    webServer.register({ kind: 'exact', path: STATE_PATH, handler: (req, res) => handleState(req, res, controller) }),
    webServer.register({ kind: 'exact', path: ACTION_PATH, handler: (req, res) => handleAction(req, res, controller) }),
    webServer.register({ kind: 'exact', path: SETTINGS_PATH, handler: (req, res) => handleSettings(req, res, store, personaSync, controller) }),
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

async function readJsonBody(req: IncomingMessage, max = MAX_BODY_BYTES): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > max) throw new Error('内容太长');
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

async function handleSettings(req: IncomingMessage, res: ServerResponse, store: PluginStore, personaSync?: PersonaSync, controller?: PluginController): Promise<void> {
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
    const prev = store.readSettings();
    const before = prev.dmPersona;
    const saved = store.writeSettings(body);
    // 流式输出是连接时定的：改了重新连接一下（几秒），照官方 QQ 插件「保存后重载」
    const needReconnect = prev.streaming !== saved.streaming;
    if (needReconnect && controller && store.readCredentials() !== null) void controller.handle({ action: 'retry' });
    // 人设改了：同步到 BuzBuzz（网页「机器人管理 → 人设」跟着变）；传不上时本机照样存，告诉插件页
    let personaError: string | undefined;
    if (personaSync && saved.dmPersona !== before) {
      const r = await personaSync.onLocalEdit(saved.dmPersona);
      if (!r.ok) personaError = r.error;
    }
    sendJson(res, 200, { ok: true, settings: saved, ...(personaError ? { personaError } : {}) });
  } catch (err) {
    sendJson(res, 500, { ok: false, error: `保存失败：${err instanceof Error ? err.message : String(err)}` });
  }
}

async function handleUpdate(req: IncomingMessage, res: ServerResponse, updater: PluginUpdater): Promise<void> {
  if (!trusted(req)) { sendJson(res, 403, { error: 'forbidden' }); return; }
  req.resume();
  // 页面来问的时候顺手补一次检查：发了新版最多 5 分钟就能提示（用户 2026-12-08）
  if (req.method === 'GET') { sendJson(res, 200, await updater.refreshIfStale()); return; }
  if (req.method !== 'POST') { sendJson(res, 405, { error: 'method not allowed' }); return; }
  sendJson(res, 200, await updater.update());
}

let importing = false;

async function handleImport(req: IncomingMessage, res: ServerResponse, history: ImportedHistory): Promise<void> {
  if (!trusted(req)) { sendJson(res, 403, { ok: false, error: 'forbidden' }); return; }
  if (req.method !== 'POST') { sendJson(res, 405, { ok: false, error: 'method not allowed' }); return; }
  let body: unknown;
  try { body = await readJsonBody(req, MAX_IMPORT_BYTES); } catch (err) {
    sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
    return;
  }
  const messages = (body as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(messages)) { sendJson(res, 400, { ok: false, error: '没有要导入的聊天记录' }); return; }
  if (importing) { sendJson(res, 409, { ok: false, error: '正在导入，稍等' }); return; }
  importing = true;
  try {
    const r = await history.importBatch({ messages });
    sendJson(res, r.ok ? 200 : 400, r);
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
  } finally {
    importing = false;
  }
}

export function parseAction(body: unknown): PluginAction | null {
  if (body === null || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  switch (b.action) {
    case 'refresh':
    case 'disconnect':
    case 'change':
    case 'new':
    case 'retry':
      return { action: b.action };
    case 'manual':
      if (typeof b.appId !== 'string' || typeof b.appSecret !== 'string') return null;
      return { action: 'manual', appId: b.appId, appSecret: b.appSecret };
    default:
      return null;
  }
}
