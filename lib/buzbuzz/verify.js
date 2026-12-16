export function createVerifier(base, userAgent, fetchFn) {
    const doFetch = fetchFn ?? globalThis.fetch;
    return async (appId, appSecret) => {
        let res;
        try {
            res = await doFetch(`${base}/app/getAppAccessToken`, {
                method: 'POST',
                redirect: 'error', headers: { 'content-type': 'application/json', 'user-agent': userAgent },
                body: JSON.stringify({ appId, clientSecret: appSecret }),
            });
        }
        catch (err) {
            return { ok: false, message: `连不上 BuzBuzz：${err instanceof Error ? err.message : String(err)}` };
        }
        let body = null;
        try {
            body = await res.json();
        }
        catch { /* 忽略 */ }
        if (res.ok && body !== null && typeof body === 'object' && typeof body.access_token === 'string') {
            return { ok: true };
        }
        const msg = body !== null && typeof body === 'object' && typeof body.message === 'string'
            ? body.message
            : `编号或密钥不对（HTTP ${res.status}）`;
        return { ok: false, message: msg };
    };
}
/**
 * 插件页点了「解绑」/「更换」：连接停掉之后告诉 BuzBuzz「这个机器人下线了」（POST {botApiBase}/v2/bot/offline），
 * 网页上马上显示离线。SDK 断开是直接掐掉连接，BuzBuzz 分不出解绑和网断了，不说一声要等 60 秒才显示离线。
 * 失败（没网、老版本后端没这个接口）就算了，最多 60 秒后照样变离线，不报错。
 */
export function createOfflineNotifier(base, userAgent, fetchFn) {
    const doFetch = fetchFn ?? globalThis.fetch;
    return async (appId, appSecret) => {
        try {
            const tokenRes = await doFetch(`${base}/app/getAppAccessToken`, {
                method: 'POST',
                redirect: 'error', headers: { 'content-type': 'application/json', 'user-agent': userAgent },
                body: JSON.stringify({ appId, clientSecret: appSecret }),
            });
            const body = (await tokenRes.json().catch(() => null));
            if (!tokenRes.ok || typeof body?.access_token !== 'string')
                return;
            await doFetch(`${base}/v2/bot/offline`, {
                method: 'POST',
                redirect: 'error', headers: { 'user-agent': userAgent, authorization: `QQBot ${body.access_token}` },
            });
        }
        catch {
            /* 忽略：60 秒后服务器自己会算离线 */
        }
    };
}
//# sourceMappingURL=verify.js.map