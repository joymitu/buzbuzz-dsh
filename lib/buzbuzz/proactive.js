export function createImplicitMention(opts) {
    const cooldown = opts.cooldownMs ?? 10 * 60_000;
    const chance = opts.chance ?? 0.15;
    const random = opts.random ?? Math.random;
    const now = opts.now ?? Date.now;
    const lastSpoke = new Map();
    return (ctx) => {
        const msg = ctx.message;
        if (msg.kind !== 'group' || !msg.groupOpenid)
            return false;
        if (opts.groupMode() !== 'proactive')
            return false;
        // 别的机器人说话不主动接，免得两个机器人互相聊个没完
        if (msg.senderIsBot)
            return false;
        const name = opts.botName()?.trim();
        const content = msg.content ?? '';
        if (name && content.toLowerCase().includes(name.toLowerCase())) {
            lastSpoke.set(msg.groupOpenid, now());
            return true;
        }
        const last = lastSpoke.get(msg.groupOpenid) ?? 0;
        if (now() - last < cooldown)
            return false;
        if (random() >= chance)
            return false;
        lastSpoke.set(msg.groupOpenid, now());
        return true;
    };
}
//# sourceMappingURL=proactive.js.map