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
export const CHAT_PATH = `${ROUTE_BASE}/chat`;
export interface ChatEntry { url: string; qr?: string }
export const STATE_PATH = `${ROUTE_BASE}/state`;
export const ACTION_PATH = `${ROUTE_BASE}/action`;
export const SETTINGS_PATH = `${ROUTE_BASE}/settings`;

/** 导入聊天记录：POST 一批（设置页解析好、分好批），宿主转交 BuzBuzz */
export const IMPORT_PATH = `${ROUTE_BASE}/import`;
/** 插件更新：GET 看有没有新版，POST 点「更新」 */
export const UPDATE_PATH = `${ROUTE_BASE}/update`;

/** 插件更新状态：idle 没新版 / available 有新版 / updating 正在装 / done 装好了等重启 / error 没装上 */
export interface UpdateInfo {
  current: string;
  latest: string | null;
  status: 'idle' | 'available' | 'updating' | 'done' | 'error';
  error?: string;
}

/** 机器人资料（BuzBuzz 下发，插件里不能改） */
export interface BotProfile {
  name: string;
  avatarUrl: string | null;
  bio?: string | null;
  /** 人设（BuzBuzz 后端 V69）：undefined = 老后端没给这个字段 */
  persona?: string;
  /**
   * 能不能导入聊天记录（BuzBuzz 后端 V70，只在 READY 里有）：创建时选了「导入聊天记录」才是 true，
   * 选「作为新机器人创建」的不能导（不然记忆会错乱）。undefined = 老后端没给，照旧显示导入。
   */
  importAllowed?: boolean;
  /** 创建者在 BuzBuzz 的名字（「已连接到 BuzBuzz · 创建者：xx」） */
  ownerName?: string | null;
}

/** 断开后不再自动重连的原因 */
export type StopReason = 'replaced' | 'banned' | 'deleted' | 'auth' | 'failed';

/** 插件状态（设置页每秒拉一次） */
/** 机器人回话出错（比如没配模型密钥）：群里不发报错，改在插件页提醒创建者；下一次回话成功就消失 */
export interface ReplyIssue { code: string; text: string; at: number }

export type PluginState =
  /** 未绑定：直接显示二维码；qr 为 null 表示正在取码 */
  /** newBot：「新建机器人」进来的码，网页那边默认选「创建新机器人」（用户 2026-12-04） */
  | { phase: 'binding'; qr: { url: string; svg?: string; expiresAt: number } | null; error?: string; notice?: string; newBot?: boolean }
  /** 拿到凭据、正在连（含断线重连中） */
  | { phase: 'connecting'; appId: string; bot: BotProfile | null; since: number; reconnecting: boolean }
  | { phase: 'connected'; appId: string; bot: BotProfile | null; replyIssue?: ReplyIssue | null }
  /** 被顶掉 / 封禁 / 删除 / 凭据失效 / 连不上：不再自动重连 */
  | { phase: 'stopped'; appId: string; bot: BotProfile | null; reason: StopReason; message: string };

export type GroupMode = 'mention' | 'proactive';

/** 设置页能改的：私聊人设、群聊人设（用户 2026-11-30：两个要分开）、在群聊里 */
export interface PluginSettings {
  /** 私聊人设：只在私聊里用 */
  dmPersona: string;
  /** 群聊人设：只在群聊里用 */
  groupPersona: string;
  /** 在群聊里：只回复 @ 它 / 也可以主动说话 */
  groupMode: GroupMode;
  /** 流式输出：边写边发（照官方 QQ 插件的「基础设置」，用户 2026-12-01） */
  streaming: boolean;
}

export const DEFAULT_SETTINGS: PluginSettings = { dmPersona: '', groupPersona: '', groupMode: 'mention', streaming: true };

export const PERSONA_MAX = 2000;

/** 设置页能发的动作 */
export type PluginAction =
  | { action: 'refresh' }
  | { action: 'manual'; appId: string; appSecret: string }
  | { action: 'disconnect' }
  | { action: 'change' }
  /** 新建机器人：连着就先断开（同 disconnect），再出「新建」的码；在扫码页就直接换成「新建」的码 */
  | { action: 'new' }
  | { action: 'retry' };

export interface ActionResponse {
  ok: boolean;
  error?: string;
}

/** 导入聊天记录：一批（格式见 chat-import.ts） */
export interface ImportBatchRequest {
  messages: Array<{ from: 'user' | 'bot'; content: string; timestamp: number }>;
}

export interface ImportBatchResult {
  ok: boolean;
  error?: string;
  imported?: number;
  skipped?: number;
}
