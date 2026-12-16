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
        redirect: 'error', headers: { 'content-type': 'application/json', 'user-agent': userAgent },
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

/**
 * 插件页点了「解绑」/「更换」：连接停掉之后告诉 BuzBuzz「这个机器人下线了」（POST {botApiBase}/v2/bot/offline），
 * 网页上马上显示离线。SDK 断开是直接掐掉连接，BuzBuzz 分不出解绑和网断了，不说一声要等 60 秒才显示离线。
 * 失败（没网、老版本后端没这个接口）就算了，最多 60 秒后照样变离线，不报错。
 */
export function createOfflineNotifier(base: string, userAgent: string, fetchFn?: FetchLike): (appId: string, appSecret: string) => Promise<void> {
  const doFetch = fetchFn ?? (globalThis.fetch as unknown as FetchLike);
  return async (appId, appSecret) => {
    try {
      const tokenRes = await doFetch(`${base}/app/getAppAccessToken`, {
        method: 'POST',
        redirect: 'error', headers: { 'content-type': 'application/json', 'user-agent': userAgent },
        body: JSON.stringify({ appId, clientSecret: appSecret }),
      });
      const body = (await tokenRes.json().catch(() => null)) as { access_token?: unknown } | null;
      if (!tokenRes.ok || typeof body?.access_token !== 'string') return;
      await doFetch(`${base}/v2/bot/offline`, {
        method: 'POST',
        redirect: 'error', headers: { 'user-agent': userAgent, authorization: `QQBot ${body.access_token}` },
      });
    } catch {
      /* 忽略：60 秒后服务器自己会算离线 */
    }
  };
}
