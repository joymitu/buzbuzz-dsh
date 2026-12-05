import { sendMarkdownChunked, PLUGIN_VERSION } from "../shared/index.js";
/** /bot-help — 分组查看所有指令 */
export function helpCommand({ config }, allCommands) {
    return {
        name: 'bot-help',
        category: 'buzbuzz',
        scope: 'all',
        description: '查看所有指令',
        handler: async (cmdCtx) => {
            const agentCmds = [];
            const qqbotCmds = [];
            for (const cmd of allCommands()) {
                if (cmd.hidden)
                    continue;
                (cmd.category === 'agent' ? agentCmds : qqbotCmds).push(cmd);
            }
            const render = (cmds) => {
                const out = [];
                for (const cmd of cmds) {
                    const name = Array.isArray(cmd.name) ? cmd.name[0] : cmd.name;
                    const scopeTag = cmd.scope === 'c2c' ? ' 💬私信' : cmd.scope === 'group' ? ' 👥群聊' : '';
                    // 用户 2026-12-04：BuzBuzz 网页不认 <buzbuzz-cmd-input/> 这种可点按钮标签，会原样显示成乱码，改成纯文字
                    out.push(`/${name}${scopeTag}　${cmd.description ?? ''}`);
                }
                return out;
            };
            const lines = ['### 🤖 BuzBuzz 机器人指令', ''];
            if (agentCmds.length > 0) {
                lines.push('**通用能力**', '', ...render(agentCmds), '');
            }
            if (qqbotCmds.length > 0) {
                lines.push('**插件内置指令**', '', ...render(qqbotCmds), '');
            }
            lines.push('', `> dsh-buzbuzz v${PLUGIN_VERSION}`);
            await sendMarkdownChunked(cmdCtx, lines.join('\n'), config.textChunkLimit);
            return { kind: 'noop' };
        },
    };
}
//# sourceMappingURL=help.js.map