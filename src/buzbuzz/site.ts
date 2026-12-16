/**
 * BuzBuzz 站点地址。
 *
 * 默认连正式站；本地开发 / 测试服务器用 BUZBUZZ_SITE_URL 覆盖（例如 http://localhost:8080）。
 * 机器人接口照 QQ 机器人接口格式，挂在站点的 /bot-api 下（见 BuzBuzz 仓库 docs/机器人-后端契约.md §5）。
 */
// 默认连国内入口 buzbuzz.cn（阿里云 ESA 直达国内服务器）；buzbuzz.com 是海外入口，要绕 Cloudflare → 海外转发机（用户 2026-11-30 定）
export const DEFAULT_SITE_URL = 'https://buzbuzz.cn';

export function siteUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.BUZBUZZ_SITE_URL?.trim();
  if (!raw) return DEFAULT_SITE_URL;
  const url = new URL(raw);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    && ['http:', 'https:'].includes(url.protocol);
  const service = [DEFAULT_SITE_URL, 'https://staging.buzbuzz.cn', 'https://www.buzbuzz.cn'].includes(url.origin);
  if ((!local && !service) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('BUZBUZZ_SITE_URL 仅支持 BuzBuzz 正式站、预发站或本机开发服务');
  }
  return url.origin;
}

/** SDK 的 baseUrl / tokenBaseUrl（两者相同） */
export function botApiBase(env: NodeJS.ProcessEnv = process.env): string {
  return `${siteUrl(env)}/bot-api`;
}

/** 绑定任务接口前缀 */
export function bindApiBase(env: NodeJS.ProcessEnv = process.env): string {
  return `${siteUrl(env)}/api/bot-bind/tasks`;
}
