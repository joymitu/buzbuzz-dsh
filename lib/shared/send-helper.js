import { chunkMarkdownText } from "../transport/chunker.js";
import { toPlainText } from "./plain-text.js";
/**
 * 分块发送 markdown（长内容自动切分）
 */
export async function sendMarkdownChunked(cmdCtx, content, chunkLimit) {
    const bot = cmdCtx.bot;
    const replyTarget = cmdCtx.replyTarget;
    const chunks = chunkMarkdownText(content, chunkLimit);
    // 斜杠命令的回复（/help 等）也是直接发到 BuzBuzz，同样去掉 markdown 记号
    for (const chunk of chunks) {
        await bot.sendMarkdown(replyTarget, toPlainText(chunk));
    }
}
//# sourceMappingURL=send-helper.js.map