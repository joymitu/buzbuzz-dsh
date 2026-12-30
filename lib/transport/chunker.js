/** 正式服按 Unicode 码点计数。旧配置可能仍为 4500，单行和代码块同样受限。 */
export const MESSAGE_LIMIT = 4000;
export function chunkMarkdownText(text, limit) {
    const size = Number.isFinite(limit) && limit >= 1 ? Math.min(Math.floor(limit), MESSAGE_LIMIT) : MESSAGE_LIMIT;
    if (text.length <= size)
        return [text];
    const chars = Array.from(text);
    const parts = [];
    let start = 0;
    while (start < chars.length) {
        let end = Math.min(start + size, chars.length);
        if (end < chars.length) {
            // 优先在后半段的换行处断开，超长单行直接切分。
            for (let i = end - 1; i >= start + size / 2; i--) {
                if (chars[i] === '\n') {
                    end = i + 1;
                    break;
                }
            }
        }
        const part = chars.slice(start, end).join('');
        if (part.trim())
            parts.push(part);
        start = end;
    }
    return parts;
}
//# sourceMappingURL=chunker.js.map