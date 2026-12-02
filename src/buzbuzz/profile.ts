/**
 * 解析 BuzBuzz 下发的机器人资料：READY 事件的 d.bot_profile、BOT_PROFILE_UPDATE 事件的 d。
 * 字段照契约 §5.4 / §5.5：{ name, avatar_url, bio, owner_name? }。
 */
import type { BotProfile } from '../shared/buzbuzz-protocol.ts';

export function parseBotProfile(raw: unknown): BotProfile | null {
  if (raw === null || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.name !== 'string' || r.name.trim() === '') return null;
  const avatar = r.avatar_url ?? r.avatarUrl;
  const owner = r.owner_name ?? r.ownerName;
  return {
    name: r.name,
    avatarUrl: typeof avatar === 'string' && avatar !== '' ? avatar : null,
    bio: typeof r.bio === 'string' ? r.bio : null,
    ...(typeof r.persona === 'string' ? { persona: r.persona } : {}),
    ...(typeof r.import_allowed === 'boolean' ? { importAllowed: r.import_allowed } : {}),
    ownerName: typeof owner === 'string' && owner !== '' ? owner : null,
  };
}
