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
/** 导入原来的聊天记录：POST 一批（设置页解析好、分好批），宿主转交 BuzBuzz */
export const IMPORT_PATH = `${ROUTE_BASE}/import`;
/** 插件更新：GET 看有没有新版，POST 点「更新」 */
export const UPDATE_PATH = `${ROUTE_BASE}/update`;
export const DEFAULT_SETTINGS = { dmPersona: '', groupPersona: '', groupMode: 'mention' };
export const PERSONA_MAX = 4000;
//# sourceMappingURL=buzbuzz-protocol.js.map