import { BlockAssembler, createUserMessage } from '@deepseek-ai/dsh-llm';
import { ModelResolver } from "../model/model-resolver.js";
/** 总结最多写多少 token（500 字以内的要点，留足余量） */
const SUMMARY_MAX_TOKENS = 1500;
const SUMMARY_TIMEOUT_MS = 120_000;
export function createSummarizer(ctx, config, logger) {
    const resolver = new ModelResolver(ctx, config, logger);
    return async (prompt) => {
        const llm = ctx.get?.('llm');
        if (!llm || typeof llm.stream !== 'function')
            throw new Error('DSH 的模型服务还没准备好');
        const route = resolver.resolveDefault();
        const source = { kind: 'plugin:dsh-buzbuzz' };
        const message = createUserMessage({ content: [{ type: 'text', text: prompt }], source });
        const signal = AbortSignal.timeout(SUMMARY_TIMEOUT_MS);
        const assembler = new BlockAssembler();
        for await (const chunk of llm.stream({ provider: route.provider, model: route.model, messages: [message], maxTokens: SUMMARY_MAX_TOKENS, signal })) {
            assembler.push(chunk);
        }
        const finish = assembler.finish;
        if (finish.kind === 'error' || finish.kind === 'aborted')
            throw new Error(finish.failure.message);
        return assembler.blocks()
            .filter((b) => b.type === 'text')
            .map((b) => b.text)
            .join('')
            .trim();
    };
}
//# sourceMappingURL=summarizer.js.map