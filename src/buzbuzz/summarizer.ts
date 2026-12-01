/**
 * 用 DSH 的模型把导入的聊天记录总结成要点（imported-history.ts summarizeIfNeeded 调用）。
 * 跟看图工具（media/vision-tool.ts）一样直接调 ctx 上的 llm 服务；模型用创建者在 DSH 里设的默认模型（ModelResolver）。
 * 每份导入记录只总结一次，结果存在本机。
 */
import type { Context } from '@deepseek-ai/cordis';
import { BlockAssembler, createUserMessage } from '@deepseek-ai/dsh-llm';
import type { ContentBlock, GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm';
import type { ImQQBotConfig } from '../config.ts';
import { ModelResolver } from '../model/model-resolver.ts';
import type { Logger } from '../types.ts';
import type { Summarize } from './imported-history.ts';

interface LlmRuntimeLike { stream(options: GenerateOptions): AsyncIterable<StreamChunk> }

/** 总结最多写多少 token（500 字以内的要点，留足余量） */
const SUMMARY_MAX_TOKENS = 1500;
const SUMMARY_TIMEOUT_MS = 120_000;

export function createSummarizer(ctx: Context, config: ImQQBotConfig, logger: Logger): Summarize {
  const resolver = new ModelResolver(ctx, config, logger);
  return async (prompt: string) => {
    const llm = (ctx as unknown as { get?: (k: string) => unknown }).get?.('llm') as LlmRuntimeLike | undefined;
    if (!llm || typeof llm.stream !== 'function') throw new Error('DSH 的模型服务还没准备好');
    const route = resolver.resolveDefault();
    const source = { kind: 'plugin:dsh-buzbuzz' } as unknown as { kind: 'plugin'; plugin: string };
    const message = createUserMessage({ content: [{ type: 'text', text: prompt }], source });
    const signal = AbortSignal.timeout(SUMMARY_TIMEOUT_MS);
    const assembler = new BlockAssembler();
    for await (const chunk of llm.stream({ provider: route.provider, model: route.model, messages: [message], maxTokens: SUMMARY_MAX_TOKENS, signal })) {
      assembler.push(chunk);
    }
    const finish = assembler.finish;
    if (finish.kind === 'error' || finish.kind === 'aborted') throw new Error(finish.failure.message);
    return assembler.blocks()
      .filter((b): b is Extract<ContentBlock, { type: 'text' }> => b.type === 'text')
      .map((b) => b.text)
      .join('')
      .trim();
  };
}
