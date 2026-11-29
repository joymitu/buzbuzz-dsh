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
/** 从 QQ 搬过来：GET 列出这台电脑上 QQ 插件留下的会话，POST 执行（接着聊 / 导入私聊记录） */
export const QQ_PATH = `${ROUTE_BASE}/qq`;
export const DEFAULT_SETTINGS = { dmPersona: '', groupPersona: '', groupMode: 'mention' };
export const PERSONA_MAX = 4000;
//# sourceMappingURL=buzbuzz-protocol.js.map