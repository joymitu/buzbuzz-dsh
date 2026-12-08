/**
 * 凭据和设置存在插件自己的数据目录（默认 ~/.dsh-buzbuzz），不写 cordis.patch.yml。
 *
 * 好处：拿到凭据、改设置都不会让 DSH 重载插件（QQ 插件「卡在正在连接」的坑就出在重载上）。
 * 代价：DSH 设置里「打开配置文件」看不到凭据。密钥是明文，文件权限设成只有自己能读（Windows 上靠用户目录本身的权限）。
 *
 * - credentials.json：{ appId, appSecret, ownerOpenid?, bot? }
 * - settings.json：{ dmPersona, groupPersona, groupMode }（老版本是 { persona, groupExtra }，读的时候自动换过来）
 * - imported-history.json：{ appId, items }，导入的聊天记录（机器人要记得）
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import {
  DEFAULT_SETTINGS,
  PERSONA_MAX,
  type BotProfile,
  type GroupMode,
  type PluginSettings,
} from '../shared/buzbuzz-protocol.ts';
import { parseItems, type StoredHistory } from './imported-history.ts';

export interface StoredCredentials {
  appId: string;
  appSecret: string;
  /** 创建者对这个机器人的 openid（绑定时 BuzBuzz 给的） */
  ownerOpenid?: string;
  /** 最近一次知道的机器人资料（连上之前设置页先显示它） */
  bot?: BotProfile;
  /**
   * 被另一台电脑 / 另一个 DSH 顶掉了（BUZBUZZ_REPLACED）。开机不再自动连，插件页显示「已在其他设备连接」，
   * 不然两边谁重启谁就把机器人抢回来、来回互顶（用户 2026-12-02 问解绑流程闭环）。重新扫码 / 手动填写会写新的凭据，这个标记跟着没了。
   */
  replaced?: boolean;
}

export class PluginStore {
  readonly credentialsPath: string;
  readonly settingsPath: string;
  readonly historyPath: string;
  private settingsCache: { mtimeKey: string; value: PluginSettings } | null = null;

  constructor(private readonly home: string) {
    this.credentialsPath = resolve(home, 'credentials.json');
    this.settingsPath = resolve(home, 'settings.json');
    this.historyPath = resolve(home, 'imported-history.json');
  }

  readCredentials(): StoredCredentials | null {
    const raw = this.readJson(this.credentialsPath);
    if (raw === null || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const appId = typeof r.appId === 'string' ? r.appId.trim() : '';
    const appSecret = typeof r.appSecret === 'string' ? r.appSecret.trim() : '';
    if (appId === '' || appSecret === '') return null;
    const out: StoredCredentials = { appId, appSecret };
    if (typeof r.ownerOpenid === 'string' && r.ownerOpenid !== '') out.ownerOpenid = r.ownerOpenid;
    const bot = parseBot(r.bot);
    if (bot !== null) out.bot = bot;
    if (r.replaced === true) out.replaced = true;
    return out;
  }

  writeCredentials(creds: StoredCredentials): void {
    this.writeJson(this.credentialsPath, creds, true);
  }

  /** 只更新机器人资料（READY / BOT_PROFILE_UPDATE 时），凭据不变 */
  updateBotProfile(bot: BotProfile): void {
    const current = this.readCredentials();
    if (current === null) return;
    this.writeCredentials({ ...current, bot });
  }

  clearCredentials(): void {
    try {
      unlinkSync(this.credentialsPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }

  /** 每条消息都会读，按文件修改时间缓存 */
  readSettings(): PluginSettings {
    let key = 'missing';
    try {
      const stat = existsSync(this.settingsPath) ? readFileSync(this.settingsPath) : null;
      key = stat === null ? 'missing' : `${stat.length}:${stat.toString('utf8')}`;
    } catch {
      key = 'error';
    }
    if (this.settingsCache !== null && this.settingsCache.mtimeKey === key) return this.settingsCache.value;
    const value = normalizeSettings(this.readJson(this.settingsPath));
    this.settingsCache = { mtimeKey: key, value };
    return value;
  }

  writeSettings(input: unknown): PluginSettings {
    const value = normalizeSettings(input);
    this.writeJson(this.settingsPath, value, false);
    this.settingsCache = null;
    return value;
  }

  private readJson(path: string): unknown {
    if (!existsSync(path)) return null;
    try {
      return JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      return null;
    }
  }

  /** 导入的聊天记录（从 BuzBuzz 拉回来的，机器人要记得；见 imported-history.ts） */
  readImportedHistory(): StoredHistory | null {
    const raw = this.readJson(this.historyPath);
    if (raw === null || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.appId !== 'string' || !Array.isArray(r.items)) return null;
    const out: StoredHistory = { appId: r.appId, items: parseItems(r.items) };
    // 模型总结的要点（imported-history.ts summarizeIfNeeded）
    if (typeof r.summary === 'string' && typeof r.summaryOf === 'string') { out.summary = r.summary; out.summaryOf = r.summaryOf; }
    return out;
  }

  writeImportedHistory(value: StoredHistory): void {
    this.writeJson(this.historyPath, value, false);
  }

  private writeJson(path: string, value: unknown, secret: boolean): void {
    mkdirSync(this.home, { recursive: true });
    const tmp = `${path}.${randomBytes(4).toString('hex')}.tmp`;
    try {
      writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: secret ? 0o600 : 0o644 });
      if (secret) {
        try { chmodSync(tmp, 0o600); } catch { /* Windows 上忽略 */ }
      }
      renameSync(tmp, path);
    } finally {
      try { unlinkSync(tmp); } catch { /* 已 rename */ }
    }
  }
}

function parseBot(raw: unknown): BotProfile | null {
  if (raw === null || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.name !== 'string' || r.name === '') return null;
  return {
    name: r.name,
    avatarUrl: typeof r.avatarUrl === 'string' ? r.avatarUrl : null,
    bio: typeof r.bio === 'string' ? r.bio : null,
    ownerName: typeof r.ownerName === 'string' ? r.ownerName : null,
  };
}

/**
 * 设置值清洗：缺的用默认值，超长截断，非法的 groupMode 回到默认。
 * 老版本存的是 { persona（私聊群聊共用）, groupExtra（群聊补充）}：没有新字段时换过来——
 * 私聊人设 = 老人设，群聊人设 = 老人设 + 群聊补充，升级后机器人说话跟原来一样。
 */
export function normalizeSettings(raw: unknown): PluginSettings {
  const r = raw !== null && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
  const oldPersona = str(r.persona)?.trim() ?? '';
  const oldExtra = str(r.groupExtra)?.trim() ?? '';
  const dmPersona = str(r.dmPersona) ?? oldPersona;
  const groupPersona = str(r.groupPersona) ?? [oldPersona, oldExtra].filter((p) => p !== '').join('\n\n');
  const groupMode: GroupMode = r.groupMode === 'proactive' || r.groupMode === 'mention' ? r.groupMode : DEFAULT_SETTINGS.groupMode;
  const streaming = typeof r.streaming === 'boolean' ? r.streaming : DEFAULT_SETTINGS.streaming;
  return { dmPersona: [...dmPersona].slice(0, PERSONA_MAX).join(''), groupPersona: [...groupPersona].slice(0, PERSONA_MAX).join(''), groupMode, streaming };
}

/** 按会话类型取人设：私聊用私聊人设（再加导入的聊天记录），群聊用群聊人设，各管各的 */
export function scopePrompt(settings: PluginSettings, scope: 'c2c' | 'group', history?: string): string | undefined {
  const text = (scope === 'group' ? settings.groupPersona : settings.dmPersona).trim();
  // 私聊还要带上导入的聊天记录（只有创建者能私聊，记录是创建者和机器人的）
  const parts = [text, scope === 'c2c' ? history?.trim() ?? '' : ''].filter((p) => p !== '');
  return parts.length === 0 ? undefined : parts.join('\n\n');
}
