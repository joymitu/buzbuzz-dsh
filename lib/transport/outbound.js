import { chunkMarkdownText } from "./chunker.js";
import { OutboundBuffer } from "./outbound-buffer.js";
import { formatToolResult } from "./tool-presenter.js";
import { parseEvent, extractTurnError, } from "./events.js";
export { parseStreamFrame } from "./events.js";
/** 不展示给用户的轮次错误码（底层传输/网络错误，对用户无意义，且常被重试兜住） */
const SILENT_TURN_ERROR_CODES = new Set(['STREAM_CLOSED']);
/**
 * 出站路由器：持有会话级状态，按事件类型分发到处理器
 */
class OutboundRouter {
    buffers = new Map();
    toolCalls = new Map();
    /** 每会话当前流式 attemptId：LLM 重试会发布新 attempt，用于 reset 与迟到帧过滤 */
    lastSequence = new Map();
    streamAttempts = new Map();
    /** 每会话本轮已声明的交付文件（deliverables/presented，轮末清空） */
    presentedFiles = new Map();
    /** 每会话已见过的 present callId（轮内去重，防事件重放导致重复投递） */
    presentedCalls = new Map();
    /**
     * 每会话最后一笔在途文本发送（assistant/message 的 flush 是 fire-and-forget，
     * turn/end 时需等待其完成再投递交付文件，保证回复文本先于文件到达用户）。
     */
    pendingText = new Map();
    manager;
    bot;
    config;
    logger;
    toolsRegistry;
    deliverer;
    onTurnResult;
    constructor(manager, bot, config, logger, toolsRegistry, deliverer, onTurnResult) {
        this.onTurnResult = onTurnResult;
        this.manager = manager;
        this.bot = bot;
        this.config = config;
        this.logger = logger;
        this.toolsRegistry = toolsRegistry;
        this.deliverer = deliverer;
    }
    /** 事件分发入口 */
    route(session, raw) {
        if (raw.type === 'assistant/attempt' || (raw.type === 'assistant/message' && raw.data.interrupted === true)) {
            this.discardDraft(session.header.id);
            return;
        }
        const event = parseEvent(raw);
        if (event === undefined)
            return;
        const record = this.manager.findBySessionId(session.header.id);
        if (record === undefined)
            return;
        switch (event.type) {
            case 'assistant/chunk':
                this.onChunk(session.header.id, record, event);
                break;
            case 'assistant/message':
                this.onMessage(session.header.id, record, event);
                break;
            case 'tool/call':
                this.onToolCall(event);
                break;
            case 'tool/result':
                this.onToolResult(record, event);
                break;
            case 'deliverables/presented':
                this.onPresented(session.header.id, event);
                break;
            case 'turn/end':
                this.onTurnEnd(session.header.id, record, event);
                break;
        }
    }
    /** durable assistant/chunk 事件的流式增量（历史格式兼容保留，当前宿主不再生产该事件） */
    onChunk(sessionId, record, event) {
        if (!this.streamAttempts.has(sessionId))
            this.appendChunk(sessionId, record, event.text);
    }
    /**
     * 实时流式帧入口（瞬态 agent/assistant-stream 事件）。
     *
     * attempt 语义：start 帧即新内容起点，无条件重置 buffer——清空旧 attempt 的
     * 累积文本但保留流式会话（QQ 流式 update 是全量替换，用户看到同一条消息被
     * 新内容重写）。不用 attemptId 对比判断"新 attempt"：agent replacement 后
     * attempt 计数重启、attemptId 可能与旧 agent 重叠（官方按 frame revision 的
     * gap 检测处理同一问题）。迟到帧（attemptId 不匹配）仍直接丢弃，防止旧
     * attempt 的尾巴混进新内容。
     */
    routeStreamFrame(agentId, delta) {
        const record = this.manager.findBySessionId(agentId);
        if (!record)
            return;
        if (delta.kind === 'attempt-start') {
            this.lastSequence.delete(agentId);
            this.streamAttempts.set(agentId, delta.attemptId);
            this.buffers.get(agentId)?.reset();
            return;
        }
        // text-delta：首帧未见 start 时自愈记录，迟到帧丢弃
        const current = this.streamAttempts.get(agentId);
        if (current === undefined) {
            this.buffers.get(agentId)?.reset();
            this.streamAttempts.set(agentId, delta.attemptId);
        }
        else if (current !== delta.attemptId) {
            return;
        }
        if (delta.sequence !== undefined) {
            if (delta.sequence <= (this.lastSequence.get(agentId) ?? -1))
                return;
            this.lastSequence.set(agentId, delta.sequence);
        }
        this.appendChunk(agentId, record, delta.text);
    }
    /** 获取或创建会话 buffer 并追加增量 */
    appendChunk(sessionId, record, text) {
        let buffer = this.buffers.get(sessionId);
        if (buffer === undefined) {
            buffer = new OutboundBuffer(record, this.bot, this.config.textChunkLimit, this.logger, this.shouldStream(record));
            this.buffers.set(sessionId, buffer);
        }
        buffer.append(text);
    }
    /** 是否启用流式：配置开启 + c2c + 有 msgId（群聊不支持流式） */
    shouldStream(record) {
        return this.config.streaming
            && record.replyTarget.scope === 'c2c'
            && !!record.replyTarget.msgId;
    }
    discardDraft(sessionId) {
        this.buffers.get(sessionId)?.cancel();
        this.buffers.delete(sessionId);
    }
    /** 只提交宿主确认的文字。增量帧可能缺失、迟到或重复。 */
    onMessage(sessionId, record, event) {
        const text = event.content.filter(b => b.type === 'text' && b.text).map(b => b.text).join('\n');
        if (!text.trim()) {
            this.discardDraft(sessionId);
            return;
        }
        const buffer = this.buffers.get(sessionId);
        this.buffers.delete(sessionId);
        this.trackText(sessionId, buffer ? buffer.flush(text) : this.send(record, text, 'sendMarkdown'));
    }
    /** 记录每会话最后一笔在途文本任务（自身吞错：错误已由 send/flush 内部记录） */
    trackText(sessionId, task) {
        this.pendingText.set(sessionId, task.catch(() => { }));
    }
    /** 工具调用：仅记录，不发送（避免刷屏，等待结果） */
    onToolCall(event) {
        this.toolCalls.set(event.callId, { name: event.name, args: event.arguments });
    }
    /** 工具结果：错误始终发送，成功结果按开关 */
    onToolResult(record, event) {
        const call = this.toolCalls.get(event.callId);
        this.toolCalls.delete(event.callId);
        if (call === undefined)
            return;
        if (event.error === undefined && !this.config.showToolResults)
            return;
        // 群里不发工具报错（群友看不懂、也会露出机器人内部情况），只记日志给创建者在 DSH 里看
        if (event.error !== undefined && record.replyTarget.scope === 'group') {
            this.logger.warn(`im-buzbuzz: 群聊里工具 ${call.name} 出错，没发到群里`);
            return;
        }
        const text = formatToolResult(call.name, call.args, event.raw, this.toolsRegistry, record.agent);
        if (!text)
            return;
        void this.send(record, text, 'sendToolResult');
    }
    /** 收集本轮声明的交付文件：事件总是先于 turn/end 到达，轮末统一投递 */
    onPresented(sessionId, event) {
        if (this.config.sendFile?.sendPresentedFiles === false)
            return;
        let calls = this.presentedCalls.get(sessionId);
        if (calls === undefined) {
            calls = new Set();
            this.presentedCalls.set(sessionId, calls);
        }
        if (calls.has(event.callId))
            return;
        calls.add(event.callId);
        const files = this.presentedFiles.get(sessionId) ?? [];
        files.push(...event.files);
        this.presentedFiles.set(sessionId, files);
    }
    /**
     * 轮次结束：文本先送达、再投递交付文件、最后清理状态，异常结束时告知用户。
     * 外层轮次失败不撤销已完成的声明（宿主契约），故失败轮的文件仍投递。
     */
    onTurnEnd(sessionId, record, event) {
        // turn/end 可能来自失败、取消或空重试。禁止把剩余预览变成正式私信。
        this.discardDraft(sessionId);
        this.lastSequence.delete(sessionId);
        this.streamAttempts.delete(sessionId);
        const files = this.presentedFiles.get(sessionId) ?? [];
        this.presentedFiles.delete(sessionId);
        this.presentedCalls.delete(sessionId);
        // assistant/message 已在轮内先行发送的文本可能仍在途：与 turn/end 自身的 flush 一起等待
        const pending = this.pendingText.get(sessionId) ?? Promise.resolve();
        this.pendingText.delete(sessionId);
        const failure = extractTurnError(event.reason);
        const silent = failure !== undefined && SILENT_TURN_ERROR_CODES.has(failure.code);
        if (!silent) {
            try {
                this.onTurnResult?.(failure === undefined ? { ok: true } : { ok: false, code: failure.code, message: failure.message });
            }
            catch (err) {
                this.logger.warn(`im-buzbuzz: 上报回话结果出错: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
        void (async () => {
            await pending;
            if (failure !== undefined && !SILENT_TURN_ERROR_CODES.has(failure.code)) {
                if (record.replyTarget.scope === 'group') {
                    // 群里不发出错提示（比如没配模型密钥）：机器人就当没接话，原因只记日志，创建者在 DSH 里看
                    this.logger.warn(`im-buzbuzz: 群聊这一轮出错，没发到群里：${failure.code}: ${failure.message}`);
                }
                else {
                    await this.send(record, dmTurnErrorText(failure.code, failure.message), 'sendTurnEndError');
                }
            }
            if (files.length > 0 && this.deliverer !== undefined) {
                await this.deliverer.deliver(record, files);
            }
            this.logger.debug(`im-buzbuzz: turn/end sessionId=${sessionId}`);
        })();
    }
    /** 统一发送：切分 + 逐 chunk 发送 + 错误记录 */
    async send(record, text, tag) {
        const chunks = chunkMarkdownText(text, this.config.textChunkLimit);
        for (const chunk of chunks) {
            try {
                await this.bot.sendMarkdown(record.replyTarget, chunk);
            }
            catch (err) {
                this.logger.error(`im-buzbuzz: ${tag} failed: ${err instanceof Error ? err.message : String(err)}`);
            }
        }
    }
}
/**
 * 创建出站事件处理器
 *
 * 返回 durable 事件与实时流式帧两个入口，分别注册到
 * ctx.on('session/event') 与 ctx.on('agent/assistant-stream', ..., { global: true })。
 * toolsRegistry 用于工具结果的结构化展示；deliverer 用于轮末投递 present 声明的交付文件。
 */
export function createOutboundHandler(manager, bot, config, logger, toolsRegistry, deliverer, onTurnResult) {
    const router = new OutboundRouter(manager, bot, config, logger, toolsRegistry, deliverer, onTurnResult);
    return {
        routeSessionEvent: (session, event) => router.route(session, event),
        routeStreamFrame: (agentId, delta) => router.routeStreamFrame(agentId, delta),
    };
}
/** 私聊里告诉创建者这一轮为什么没回上：常见的说人话，别的照原样带上错误码方便排查 */
export function dmTurnErrorText(code, message) {
    if (code === 'MISSING_CREDENTIAL') {
        return '⚠️ 还没配模型，我收到消息也回不了话。在 DSH 里登录 DeepSeek 账号或添加 API Key 后就好。';
    }
    return `⚠️ 这次没能回复\n\`${code}\`: ${message}`;
}
//# sourceMappingURL=outbound.js.map