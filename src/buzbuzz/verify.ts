/**
 * 手动填写编号和密钥时，先换一次通行证确认对得上，再保存。
 * 接口照 QQ：POST {botApiBase}/app/getAppAccessToken { appId, clientSecret }。
 */
import type { FetchLike } from './bind-client.ts';
import type { VerifyCredentials } from './controller.ts';

export function createVerifier(base: string, userAgent: string, fetchFn?: FetchLike): VerifyCredentials {
  const doFetch = fetchFn ?? (globalThis.fetch as unknown as FetchLike);
  return async (appId, appSecret) => {
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await doFetch(`${base}/app/getAppAccessToken`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': userAgent },
        body: JSON.stringify({ appId, clientSecret: appSecret }),
      });
    } catch (err) {
      return { ok: false, message: `连不上 BuzBuzz：${err instanceof Error ? err.message : String(err)}` };
    }
    let body: unknown = null;
    try { body = await res.json(); } catch { /* 忽略 */ }
    if (res.ok && body !== null && typeof body === 'object' && typeof (body as { access_token?: unknown }).access_token === 'string') {
      return { ok: true };
    }
    const msg = body !== null && typeof body === 'object' && typeof (body as { message?: unknown }).message === 'string'
      ? (body as { message: string }).message
      : `编号或密钥不对（HTTP ${res.status}）`;
    return { ok: false, message: msg };
  };
}
