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

/** 机器人资料（BuzBuzz 下发，插件里不能改） */
export interface BotProfile {
  name: string;
  avatarUrl: string | null;
  bio?: string | null;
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
  | { phase: 'binding'; qr: { url: string; svg?: string; expiresAt: number } | null; error?: string }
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
}

export const DEFAULT_SETTINGS: PluginSettings = { dmPersona: '', groupPersona: '', groupMode: 'mention' };

export const PERSONA_MAX = 4000;

/** 设置页能发的动作 */
export type PluginAction =
  | { action: 'refresh' }
  | { action: 'manual'; appId: string; appSecret: string }
  | { action: 'disconnect' }
  | { action: 'change' }
  | { action: 'retry' };

export interface ActionResponse {
  ok: boolean;
  error?: string;
}

/** 从 QQ 搬过来：插件页看到的一段 QQ 会话 */
export interface QqSessionView {
  sessionId: string;
  kind: 'c2c' | 'group';
  /** QQ 对方 openid 末 6 位（给人区分用） */
  peerTail: string;
  found: boolean;
  lastActive: number | null;
  userCount?: number;
  botCount?: number;
  firstAt?: number;
  lastUserText?: string;
}

export interface QqMigrationRecord {
  /** 私聊接着哪段 QQ 会话聊 */
  inheritedDm?: { sessionId: string; at: number };
  /** 已经导入过聊天记录的 QQ 会话 */
  imported: Array<{ sessionId: string; count: number; at: number }>;
}

export interface QqMigrationView {
  /** 这台电脑上有没有 QQ 插件留下的会话 */
  available: boolean;
  /** 读得出聊天记录（DSH 的 Node 支持 zstd） */
  canRead: boolean;
  /** 连上了 BuzBuzz、知道创建者是谁（才能指到「和你的私聊」） */
  ready: boolean;
  sessions: QqSessionView[];
  record: QqMigrationRecord;
}

export interface QqMigrationRequest {
  sessionId: string;
  inherit: boolean;
  importHistory: boolean;
}

export interface QqMigrationResult {
  ok: boolean;
  error?: string;
  inherited?: boolean;
  imported?: number;
  skipped?: number;
}
