export function parseBotProfile(raw) {
    if (raw === null || typeof raw !== 'object')
        return null;
    const r = raw;
    if (typeof r.name !== 'string' || r.name.trim() === '')
        return null;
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
//# sourceMappingURL=profile.js.map