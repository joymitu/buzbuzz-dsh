import { ACTION_PATH, QQ_PATH, SETTINGS_PATH, STATE_PATH } from "../shared/buzbuzz-protocol.js";
import { qqMigrationView, runQqMigration } from "./qq-migrate-run.js";
const MAX_BODY_BYTES = 32 * 1024;
export function registerRoutes(webServer, controller, store, migrate) {
    const disposers = [
        ...(migrate ? [webServer.register({ kind: 'exact', path: QQ_PATH, handler: (req, res) => handleQq(req, res, migrate) })] : []),
        webServer.register({ kind: 'exact', path: STATE_PATH, handler: (req, res) => handleState(req, res, controller) }),
        webServer.register({ kind: 'exact', path: ACTION_PATH, handler: (req, res) => handleAction(req, res, controller) }),
        webServer.register({ kind: 'exact', path: SETTINGS_PATH, handler: (req, res) => handleSettings(req, res, store) }),
    ];
    return () => { for (const d of disposers)
        d(); };
}
/** 同源检查：浏览器跨站请求带的 Origin 和 Host 对不上就拒绝 */
export function trusted(req) {
    const origin = req.headers.origin;
    if (origin === undefined)
        return true;
    try {
        return new URL(origin).host === req.headers.host;
    }
    catch {
        return false;
    }
}
function sendJson(res, status, body) {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
}
async function readJsonBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        const buffer = chunk;
        size += buffer.length;
        if (size > MAX_BODY_BYTES)
            throw new Error('内容太长');
        chunks.push(buffer);
    }
    if (size === 0)
        throw new Error('请求为空');
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function handleState(req, res, controller) {
    if (!trusted(req)) {
        sendJson(res, 403, { error: 'forbidden' });
        return;
    }
    if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'method not allowed' });
        return;
    }
    req.resume();
    sendJson(res, 200, controller.getState());
}
async function handleAction(req, res, controller) {
    if (!trusted(req)) {
        sendJson(res, 403, { ok: false, error: 'forbidden' });
        return;
    }
    if (req.method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'method not allowed' });
        return;
    }
    let body;
    try {
        body = await readJsonBody(req);
    }
    catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
        return;
    }
    const action = parseAction(body);
    if (action === null) {
        sendJson(res, 400, { ok: false, error: '不支持的操作' });
        return;
    }
    const result = await controller.handle(action);
    sendJson(res, result.ok ? 200 : 400, result);
}
async function handleSettings(req, res, store) {
    if (!trusted(req)) {
        sendJson(res, 403, { ok: false, error: 'forbidden' });
        return;
    }
    if (req.method === 'GET') {
        req.resume();
        sendJson(res, 200, { settings: store.readSettings() });
        return;
    }
    if (req.method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'method not allowed' });
        return;
    }
    let body;
    try {
        body = await readJsonBody(req);
    }
    catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
        return;
    }
    try {
        const saved = store.writeSettings(body);
        sendJson(res, 200, { ok: true, settings: saved });
    }
    catch (err) {
        sendJson(res, 500, { ok: false, error: `保存失败：${err instanceof Error ? err.message : String(err)}` });
    }
}
let qqRunning = false;
async function handleQq(req, res, deps) {
    if (!trusted(req)) {
        sendJson(res, 403, { ok: false, error: 'forbidden' });
        return;
    }
    if (req.method === 'GET') {
        req.resume();
        try {
            sendJson(res, 200, qqMigrationView(deps));
        }
        catch (err) {
            sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
        }
        return;
    }
    if (req.method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'method not allowed' });
        return;
    }
    let body;
    try {
        body = await readJsonBody(req);
    }
    catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
        return;
    }
    const b = (body ?? {});
    if (typeof b.sessionId !== 'string') {
        sendJson(res, 400, { ok: false, error: '缺少会话' });
        return;
    }
    if (qqRunning) {
        sendJson(res, 409, { ok: false, error: '正在搬，稍等' });
        return;
    }
    qqRunning = true;
    try {
        const r = await runQqMigration(deps, { sessionId: b.sessionId, inherit: b.inherit === true, importHistory: b.importHistory === true });
        sendJson(res, r.ok ? 200 : 400, r);
    }
    catch (err) {
        sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    finally {
        qqRunning = false;
    }
}
export function parseAction(body) {
    if (body === null || typeof body !== 'object')
        return null;
    const b = body;
    switch (b.action) {
        case 'refresh':
        case 'disconnect':
        case 'change':
        case 'retry':
            return { action: b.action };
        case 'manual':
            if (typeof b.appId !== 'string' || typeof b.appSecret !== 'string')
                return null;
            return { action: 'manual', appId: b.appId, appSecret: b.appSecret };
        default:
            return null;
    }
}
//# sourceMappingURL=routes.js.map