/**
 * 设置页 ↔ 宿主的共享协议（纯类型 + 纯常量，零 node 依赖）
 *
 * 宿主（src/buzbuzz/routes.ts）与浏览器（src/client/）各自 import，
 * 客户端 tsdown 构建会把本文件内联进 bundle。
 */
export const ROUTE_BASE = '/buzbuzz/im-buzbuzz';
/**
 * 群聊开没开放（用户 2026-11-30：一期内测先不做群聊）。关着时插件页不显示群聊人设、「在群聊里」和进群的提示；
 * 群聊的收发代码都留着。BuzBuzz 那边打开群聊时（后端 vibedc.bots.groups-enabled、网页 BOT_GROUPS_ENABLED）这里一起改成 true 发新版。
 */
export const GROUPS_ENABLED = false;
export const STATE_PATH = `${ROUTE_BASE}/state`;
export const ACTION_PATH = `${ROUTE_BASE}/action`;
export const SETTINGS_PATH = `${ROUTE_BASE}/settings`;
/** 设置页的只读信息：工作目录 */
export const INFO_PATH = `${ROUTE_BASE}/info`;
/** 导入原来的聊天记录：POST 一批（设置页解析好、分好批），宿主转交 BuzBuzz */
export const IMPORT_PATH = `${ROUTE_BASE}/import`;
/** 插件更新：GET 看有没有新版，POST 点「更新」 */
export const UPDATE_PATH = `${ROUTE_BASE}/update`;
export const DEFAULT_SETTINGS = { dmPersona: '', groupPersona: '', groupMode: 'mention', streaming: true };
export const PERSONA_MAX = 4000;
//# sourceMappingURL=buzbuzz-protocol.js.map