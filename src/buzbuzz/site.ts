/**
 * BuzBuzz 站点地址。
 *
 * 默认连正式站；本地开发 / 测试服务器用 BUZBUZZ_SITE_URL 覆盖（例如 http://localhost:8080）。
 * 机器人接口照 QQ 机器人接口格式，挂在站点的 /bot-api 下（见 BuzBuzz 仓库 docs/机器人-后端契约.md §5）。
 */
export const DEFAULT_SITE_URL = 'https://buzbuzz.com';

export function siteUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.BUZBUZZ_SITE_URL?.trim();
  return (raw && raw.length > 0 ? raw : DEFAULT_SITE_URL).replace(/\/+$/, '');
}

/** SDK 的 baseUrl / tokenBaseUrl（两者相同） */
export function botApiBase(env: NodeJS.ProcessEnv = process.env): string {
  return `${siteUrl(env)}/bot-api`;
}

/** 绑定任务接口前缀 */
export function bindApiBase(env: NodeJS.ProcessEnv = process.env): string {
  return `${siteUrl(env)}/api/bot-bind/tasks`;
}
