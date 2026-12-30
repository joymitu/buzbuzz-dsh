import { chunkMarkdownText, MESSAGE_LIMIT } from "./chunker.js";
import { StreamingWriter } from "./streaming-writer.js";
/** 流式输出节流间隔(ms)：连续 chunk 累积后停顿该间隔才推送 */
const STREAM_THROTTLE_MS = 200;
export class OutboundBuffer {
    buffer = '';
    flushing = false;
    writer;
    record;
    bot;
    limit;
    logger;
    constructor(record, bot, limit, logger, streamingEnabled) {
        this.record = record;
        this.bot = bot;
        this.limit = limit;
        this.logger = logger;
        this.writer = streamingEnabled
            ? new StreamingWriter({ bot, target: record.replyTarget, logger, throttleMs: STREAM_THROTTLE_MS })
            : null;
    }
    /** 追加文本增量 */
    append(text) {
        this.buffer += text;
        // 预览只用于展示。超出单条上限后停止上传越来越长的全文，等待最终分段。
        if (this.writer && (this.buffer.length <= MESSAGE_LIMIT || (this.buffer.length <= MESSAGE_LIMIT * 2 && Array.from(this.buffer).length <= MESSAGE_LIMIT))) {
            this.writer.append(text);
        }
    }
    /** 获取当前累积文本 */
    get text() {
        return this.buffer;
    }
    /** 重置累积文本（LLM 重试的新 attempt），流式会话保留由全量 update 重写 */
    reset() {
        this.buffer = '';
        this.writer?.reset();
    }
    /** 发送所有累积文本：流式优先，降级静态 */
    async flush(finalText = this.buffer) {
        if (this.flushing)
            return;
        if (!finalText.trim()) {
            this.cancel();
            return;
        }
        this.flushing = true;
        try {
            const chunks = chunkMarkdownText(finalText, this.limit);
            if (this.writer && chunks.length === 1 && chunks[0] === finalText) {
                this.writer.reset();
                this.writer.append(finalText);
                await this.writer.finish();
                // 流式成功（未降级）→ 直接返回
                if (!this.writer.shouldFallback)
                    return;
            }
            // 降级：静态发送（writer 不存在 or 流式失败）
            this.writer?.abort();
            for (const chunk of chunks) {
                await this.bot.sendMarkdown(this.record.replyTarget, chunk);
            }
        }
        catch (err) {
            this.logger.error(`im-buzbuzz: flush failed: ${err instanceof Error ? err.message : String(err)}`);
        }
        finally {
            this.buffer = '';
            this.flushing = false;
        }
    }
    /** 取消（异常/丢弃），中止流式并清空缓冲 */
    cancel() {
        this.writer?.abort();
        this.buffer = '';
    }
}
//# sourceMappingURL=outbound-buffer.js.map