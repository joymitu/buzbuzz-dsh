/**
 * 把模型常写的 markdown 记号去掉，变成聊天里直接能看的纯文字。
 *
 * BuzBuzz 的消息不渲染 markdown（契约 §5.6：markdown.content 当普通文字存），模型回复里的
 * `**阿黄**`、`## 标题` 会原样露出来。所以插件发出前统一过一遍（普通回复和流式的每一帧都过）。
 *
 * 规则偏保守，只处理明显是排版记号的几种，宁可漏掉也不误伤正文：
 *   - `**加粗**` 的星号（成对不成对都去掉：流式发到一半时可能只有半边）
 *   - 行首 `#` 标题、`> ` 引用、单独一行的分隔线（--- / *** / ___）
 *   - 代码块的 ``` 围栏行（里面的代码保留）、行内代码两边的反引号
 *   - `[文字](链接)` → `文字（链接）`；链接文字和地址一样时只留地址
 *   - 行首 `* ` / `+ ` 列表 → `• `（`- ` 和 `1. ` 本来就能看，不动）
 * 单个 `*`（如 2*3）、`__`（如 __init__）不动。
 */
export function toPlainText(text) {
    if (!text)
        return text;
    const lines = text.split('\n');
    const out = [];
    let inFence = false;
    for (const raw of lines) {
        // 代码块围栏：去掉这一行，里面的内容原样保留（不再做别的替换）
        if (/^\s*(```|~~~)/.test(raw)) {
            inFence = !inFence;
            continue;
        }
        if (inFence) {
            out.push(raw);
            continue;
        }
        let line = raw;
        // 单独一行的分隔线
        if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line))
            continue;
        line = line
            .replace(/^(\s*)#{1,6}\s+/, '$1') // 标题
            .replace(/^(\s*)>\s?/, '$1') // 引用
            .replace(/^(\s*)[*+]\s+/, '$1• ') // * / + 列表
            .replace(/\*\*/g, '') // 加粗
            .replace(/`([^`\n]+)`/g, '$1') // 行内代码
            .replace(/\[([^\]\n]+)\]\((\S+?)\)/g, (_m, label, url) => (label === url ? url : `${label}（${url}）`));
        out.push(line);
    }
    return out.join('\n');
}
//# sourceMappingURL=plain-text.js.map