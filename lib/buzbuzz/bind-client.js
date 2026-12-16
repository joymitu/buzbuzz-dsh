export class BindHttpError extends Error {
    status;
    constructor(message, status) {
        super(message);
        this.status = status;
    }
}
export class BindClient {
    opts;
    fetchFn;
    constructor(opts) {
        this.opts = opts;
        this.fetchFn = opts.fetch ?? globalThis.fetch;
    }
    async createTask(signal) {
        const res = await this.fetchFn(this.opts.base, {
            method: 'POST',
            redirect: 'error', headers: { 'content-type': 'application/json', 'user-agent': this.opts.userAgent },
            body: JSON.stringify({ clientName: this.opts.clientName ?? 'DeepSeek Harness' }),
            signal,
        });
        const body = await safeJson(res);
        if (!res.ok)
            throw new BindHttpError(errorMessage(body, `获取二维码失败（HTTP ${res.status}）`), res.status);
        const b = body;
        const taskId = str(b.taskId);
        const pollKey = str(b.pollKey);
        const connectUrl = str(b.connectUrl);
        const expiresAt = Date.parse(str(b.expiresAt));
        if (!taskId || !pollKey || !connectUrl || Number.isNaN(expiresAt))
            throw new BindHttpError('获取二维码失败：返回内容不完整', res.status);
        return { taskId, pollKey, connectUrl, expiresAt };
    }
    async poll(task, signal) {
        const res = await this.fetchFn(`${this.opts.base}/${encodeURIComponent(task.taskId)}`, {
            method: 'GET',
            redirect: 'error', headers: { 'x-poll-key': task.pollKey, 'user-agent': this.opts.userAgent },
            signal,
        });
        const body = await safeJson(res);
        // 任务不存在 / 钥匙不对：当作过期，换新码
        if (res.status === 404 || res.status === 410)
            return { status: 'expired' };
        if (!res.ok)
            throw new BindHttpError(errorMessage(body, `查询连接状态失败（HTTP ${res.status}）`), res.status);
        const b = body;
        switch (b.status) {
            case 'pending':
                return { status: 'pending' };
            case 'cancelled':
                return { status: 'cancelled' };
            case 'confirmed': {
                const result = parseResult(b.result);
                if (result === null)
                    throw new BindHttpError('连接结果不完整', res.status);
                return { status: 'confirmed', result };
            }
            default:
                return { status: 'expired' };
        }
    }
}
/**
 * 拿二维码 / 查连接状态出错时给用户看的话（用户 2026-12-05 定）。不再把后端原话露出来：
 * 正式站没上机器人时后端回的是「请先登录」，用户以为要去登录什么。页面会在后面接「，正在重试…」。
 * - 429：后端原话「操作太频繁，请稍后再试」本身看得懂，还告诉用户别再点了
 * - 根本没收到回应（断网、代理 / 防火墙拦了、域名解析不了、服务器没开）：让用户检查网络
 * - 收到了回应但不对（服务器出错、网站还没有这个功能、返回内容不全）：用户自己处理不了，只说拿不到
 */
export function bindErrorText(err) {
    if (err instanceof BindHttpError)
        return err.status === 429 ? '操作太频繁，请稍后再试' : '暂时拿不到二维码';
    return '网络连不上 BuzBuzz，请检查网络';
}
/**
 * 一直跑到拿到凭据或被 abort（abort 时 resolve null）。
 * refresh = 调用方 abort 掉这一轮、再调一次。
 */
export async function runBinding(client, signal, callbacks, options = {}) {
    const interval = options.pollIntervalMs ?? 2000;
    const retryDelays = options.retryDelaysMs ?? [2000, 5000, 10000, 30000];
    const sleep = options.sleep ?? abortableSleep;
    const now = options.now ?? Date.now;
    let failures = 0;
    let task = null;
    while (!signal.aborted) {
        try {
            if (task === null || now() >= task.expiresAt) {
                task = await client.createTask(signal);
                failures = 0;
                callbacks.onTask(task);
            }
            await sleep(interval, signal);
            if (signal.aborted)
                break;
            const st = await client.poll(task, signal);
            failures = 0;
            if (st.status === 'confirmed')
                return st.result;
            if (st.status === 'expired' || st.status === 'cancelled')
                task = null;
        }
        catch (err) {
            if (signal.aborted)
                break;
            callbacks.onError(bindErrorText(err), err instanceof Error ? err.message : String(err));
            const delay = retryDelays[Math.min(failures, retryDelays.length - 1)] ?? 30000;
            failures += 1;
            await sleep(delay, signal).catch(() => undefined);
        }
    }
    return null;
}
function abortableSleep(ms, signal) {
    return new Promise((resolveSleep) => {
        if (signal.aborted) {
            resolveSleep();
            return;
        }
        const timer = setTimeout(done, ms);
        function done() {
            clearTimeout(timer);
            signal.removeEventListener('abort', done);
            resolveSleep();
        }
        signal.addEventListener('abort', done, { once: true });
    });
}
function parseResult(raw) {
    if (raw === null || typeof raw !== 'object')
        return null;
    const r = raw;
    const appId = str(r.appId);
    const appSecret = str(r.secret ?? r.appSecret);
    if (!appId || !appSecret)
        return null;
    const out = { appId, appSecret };
    const owner = str(r.ownerOpenid);
    if (owner)
        out.ownerOpenid = owner;
    const bot = r.bot;
    if (bot && typeof bot.name === 'string') {
        out.bot = {
            name: bot.name,
            avatarUrl: typeof bot.avatarUrl === 'string' ? bot.avatarUrl : null,
            ownerName: typeof r.ownerName === 'string' ? r.ownerName : null,
        };
    }
    return out;
}
async function safeJson(res) {
    try {
        return await res.json();
    }
    catch {
        return null;
    }
}
function errorMessage(body, fallback) {
    if (body !== null && typeof body === 'object' && typeof body.message === 'string') {
        return body.message;
    }
    return fallback;
}
function str(v) {
    return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
//# sourceMappingURL=bind-client.js.map