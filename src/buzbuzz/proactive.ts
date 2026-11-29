/**
 * 「在群聊里：也可以主动说话」的规则（挂在 SDK mentionGate 的 isImplicitMention 上）。
 *
 * 不能每条群消息都问一次模型（每次 followup 都会把整个会话发给模型），先用便宜的规则筛：
 * 1. 设置是「只回复 @ 它的消息」→ 不插话（@ 它、回复它的消息照常回，那是 SDK 自己判断的）。
 * 2. 有人叫了机器人的名字 → 接话。
 * 3. 否则：这个频道离它上次插话超过冷却时间，再按概率决定。
 * BuzBuzz 服务端还有每频道每小时 5 句的上限兜底（契约 §5.6），超了插件这边只记日志。
 */
import type { MiddlewareContext } from '@tencent-connect/qqbot-nodejs';
import type { GroupMode } from '../shared/buzbuzz-protocol.ts';

export interface ProactiveOptions {
  groupMode: () => GroupMode;
  botName: () => string | null;
  /** 同一个频道两次「没被叫到也插话」之间至少隔多久，默认 10 分钟 */
  cooldownMs?: number;
  /** 冷却过了以后插话的概率，默认 0.15 */
  chance?: number;
  random?: () => number;
  now?: () => number;
}

export function createImplicitMention(opts: ProactiveOptions): (ctx: MiddlewareContext) => boolean {
  const cooldown = opts.cooldownMs ?? 10 * 60_000;
  const chance = opts.chance ?? 0.15;
  const random = opts.random ?? Math.random;
  const now = opts.now ?? Date.now;
  const lastSpoke = new Map<string, number>();

  return (ctx) => {
    const msg = ctx.message as { kind?: string; groupOpenid?: string; content?: string; senderIsBot?: boolean };
    if (msg.kind !== 'group' || !msg.groupOpenid) return false;
    if (opts.groupMode() !== 'proactive') return false;
    // 别的机器人说话不主动接，免得两个机器人互相聊个没完
    if (msg.senderIsBot) return false;

    const name = opts.botName()?.trim();
    const content = msg.content ?? '';
    if (name && content.toLowerCase().includes(name.toLowerCase())) {
      lastSpoke.set(msg.groupOpenid, now());
      return true;
    }

    const last = lastSpoke.get(msg.groupOpenid) ?? 0;
    if (now() - last < cooldown) return false;
    if (random() >= chance) return false;
    lastSpoke.set(msg.groupOpenid, now());
    return true;
  };
}
