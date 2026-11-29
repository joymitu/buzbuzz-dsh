/**
 * 设置页 ↔ 宿主的共享协议（纯类型 + 纯常量，零 node 依赖）
 *
 * 宿主（src/buzbuzz/routes.ts）与浏览器（src/client/）各自 import，
 * 客户端 tsdown 构建会把本文件内联进 bundle。
 */
export const ROUTE_BASE = '/buzbuzz/im-buzbuzz';
export const STATE_PATH = `${ROUTE_BASE}/state`;
export const ACTION_PATH = `${ROUTE_BASE}/action`;
export const SETTINGS_PATH = `${ROUTE_BASE}/settings`;
export const DEFAULT_SETTINGS = { persona: '', groupExtra: '', groupMode: 'mention' };
export const PERSONA_MAX = 4000;
export const GROUP_EXTRA_MAX = 2000;
//# sourceMappingURL=buzbuzz-protocol.js.map