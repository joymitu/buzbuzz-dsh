export class StreamingWriter {
    fullText = '';
    session = null;
    updated = false;
    failed = false;
    finished = false;
    aborted = false;
    throttleTimer = null;
    chain = Promise.resolve();
    deps;
    constructor(deps) {
        this.deps = deps;
    }
    /** 只有最终预览被接受，才允许提交 DONE。 */
    get shouldFallback() {
        return !this.updated;
    }
    /** 累积全文（降级静态发送时使用） */
    get text() {
        return this.fullText;
    }
    /** 重试时复用预览，最终内容必须重新写入。 */
    reset() {
        if (this.finished)
            return;
        this.fullText = '';
    }
    /** 追加增量文本，节流（throttle）后 update 全量 */
    append(delta) {
        if (this.finished)
            return;
        this.fullText += delta;
        // throttle：仅在无 pending timer 时启动，固定间隔 flush。
        // 不用 debounce（否则 chunk 持续到达时永远憋着，流式退化成一次性全量发送）
        if (this.throttleTimer === null) {
            this.throttleTimer = setTimeout(() => {
                this.throttleTimer = null;
                this.enqueue();
            }, this.deps.throttleMs);
        }
    }
    /** 结束：flush 最终文本 + complete 收尾 */
    async finish() {
        if (this.finished)
            return;
        this.finished = true;
        if (this.throttleTimer) {
            clearTimeout(this.throttleTimer);
            this.throttleTimer = null;
        }
        // 立即把最终累积文本入队（覆盖节流未触发的场景）
        if (!this.fullText.trim()) {
            this.session?.cancel?.();
            return;
        }
        this.enqueue();
        await this.chain;
        if (!this.session)
            return;
        if (!this.updated) {
            this.session.cancel?.();
            return;
        }
        // DONE 可能已经落库。响应丢失时不可盲目静态重发。
        await this.session.complete();
    }
    /** SDK 的 complete 会落库，丢弃草稿只能取消。 */
    abort() {
        if (this.finished)
            return;
        this.finished = true;
        this.aborted = true;
        if (this.throttleTimer)
            clearTimeout(this.throttleTimer);
        this.session?.cancel?.();
        this.fullText = '';
    }
    /** 入队一次 update（串行，保证顺序） */
    enqueue() {
        this.chain = this.chain.then(() => this.pushUpdate());
    }
    /** 推送当前累积文本（首次 openStream + update 全量） */
    async pushUpdate() {
        if (this.aborted || this.failed || !this.fullText)
            return;
        if (!this.session) {
            try {
                this.session = this.deps.bot.openStream(this.deps.target);
                this.deps.logger.debug(`im-buzbuzz: stream opened (chars=${this.fullText.length})`);
            }
            catch (err) {
                // openStream 失败：标记 failed 避免重复尝试，后续走降级静态
                this.failed = true;
                this.deps.logger.warn(`im-buzbuzz: openStream failed, fallback to static: ${err instanceof Error ? err.message : String(err)}`);
                return;
            }
        }
        try {
            await this.session.update(this.fullText);
            this.updated = true;
        }
        catch (err) {
            this.updated = false;
            this.deps.logger.warn(`im-buzbuzz: stream update failed: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
}
//# sourceMappingURL=streaming-writer.js.map