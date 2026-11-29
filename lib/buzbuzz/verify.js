export function createVerifier(base, userAgent, fetchFn) {
    const doFetch = fetchFn ?? globalThis.fetch;
    return async (appId, appSecret) => {
        let res;
        try {
            res = await doFetch(`${base}/app/getAppAccessToken`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'user-agent': userAgent },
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
//# sourceMappingURL=verify.js.map