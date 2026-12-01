/**
 * dsh-buzbuzz — 在 BuzBuzz 私聊和群聊里养你的 DeepSeek Harness 机器人
 *
 * 基于 tencent-connect/dsh-qqbot 0.5.5（MIT）改：BuzBuzz 的机器人接口照 QQ 机器人接口格式做，
 * 所以连接、收发、会话管理沿用原插件；绑定、凭据存放、设置页是 BuzBuzz 自己的（src/buzbuzz/）。
 *
 * - 凭据、设置存在 ~/.dsh-buzbuzz/（不写 cordis.patch.yml，拿到凭据、改设置都不重载插件）
 * - 每次连接跑在一个子插件里，换机器人 / 断开时单独关掉它
 */
import type { Context } from '@deepseek-ai/cordis';
import { ConfigSchema, type ImQQBotConfig } from './config.ts';
import { bootstrapGateway } from './gateway/index.ts';
import type { DshAgentRegistry } from './session/index.ts';
import { PLUGIN_HOME, buildUserAgent, resolveEnv } from './shared/index.ts';
import { BindClient } from './buzbuzz/bind-client.ts';
import { PluginController, type StartGateway } from './buzbuzz/controller.ts';
import { createImplicitMention } from './buzbuzz/proactive.ts';
import { registerRoutes, type WebServerLike } from './buzbuzz/routes.ts';
import { bindApiBase, botApiBase } from './buzbuzz/site.ts';
import { PluginStore, scopePrompt } from './buzbuzz/store.ts';
import { resolveAgentCwd } from './shared/dirs.ts';
import type { PageInfo } from './shared/buzbuzz-protocol.ts';
import { ImportedHistory } from './buzbuzz/imported-history.ts';
import { PersonaSync, channelPrompt } from './buzbuzz/persona-sync.ts';
import { createSummarizer } from './buzbuzz/summarizer.ts';
import { PluginUpdater } from './buzbuzz/updater.ts';
import { createVerifier } from './buzbuzz/verify.ts';
import { clickableLink, isDesktopHost } from './setup/presenters.ts';
import { renderQrSvgDataUrl } from './setup/qr-svg.ts';
import type { Logger } from './types.ts';

// ── Cordis 插件元数据 ──
export const name = 'im-buzbuzz';
export const inject = ['agents'];
export const Config = ConfigSchema;

export type { ImQQBotConfig } from './config.ts';

type ScopedCtx = Context & {
  effect(fn: () => (() => unknown) | void, name?: string): void;
  inject(deps: readonly string[], callback: (scoped: Context) => void): unknown;
  plugin(plugin: { name: string; inject?: string[]; apply: (ctx: Context) => unknown }): { dispose(): unknown };
};

export function apply(ctx: Context, config: ImQQBotConfig): void {
  const c = ctx as ScopedCtx;
  const agents = (ctx as unknown as Record<string, unknown>).agents as DshAgentRegistry;
  const logger: Logger = ((ctx as unknown as Record<string, unknown>).logger as Logger) ?? console;
  const userAgent = buildUserAgent();
  const store = new PluginStore(PLUGIN_HOME);

  // 兼容：环境变量 / profile 配置里写了编号密钥（开发、手动接入），先存进自己的文件
  const envAppId = resolveEnv(config.appId, 'BUZBUZZ_APPID');
  const envSecret = resolveEnv(config.appSecret, 'BUZBUZZ_SECRET');
  if (envAppId && envSecret && store.readCredentials()?.appId !== envAppId) {
    store.writeCredentials({ appId: envAppId, appSecret: envSecret });
  }

  let controller: PluginController | null = null;
  const botName = (): string | null => {
    const st = controller?.getState();
    return st && st.phase !== 'binding' ? st.bot?.name ?? null : null;
  };

  // 导入的聊天记录：私聊提示词里带上，机器人记得以前聊过什么（先让模型总结成要点，每轮只带要点 + 最近 50 条原话）
  const history = new ImportedHistory({ store, botApiBase: botApiBase(), userAgent, logger, summarize: createSummarizer(ctx, config, logger) });
  // 有新版时插件页提示，点一下用 DSH 自己的命令更新
  const updater = new PluginUpdater(logger);
  // 人设跟 BuzBuzz 网页「机器人管理 → 人设」互相同步（以 BuzBuzz 上的为准）
  const personaSync = new PersonaSync({ store, home: PLUGIN_HOME, botApiBase: botApiBase(), userAgent, logger });
  // 设置页的工作目录（只读）：照官方 QQ 插件的设置页
  const pageInfo = async (): Promise<PageInfo> => ({ workdir: resolveAgentCwd(config.cwd) });

  const runtime: NonNullable<ImQQBotConfig['runtime']> = {
    scopePrompt: (scope) => {
      const rest = scopePrompt(store.readSettings(), scope, scope === 'c2c' ? history.prompt() : undefined);
      if (scope !== 'c2c') return rest;
      // 私聊始终先带聊天场景说明（照官方 QQ 插件），人设、导入的记录接在后面（persona-sync.ts channelPrompt）
      return [channelPrompt(botName()), rest].filter((p): p is string => !!p).join('\n\n');
    },
    isImplicitMention: createImplicitMention({
      groupMode: () => store.readSettings().groupMode,
      botName,
    }),
  };

  const startGateway: StartGateway = (creds, hooks) => {
    // 插件页「基础设置 → 流式输出」（照官方 QQ 插件）：连接时读，改了重新连接一下生效
    const s = store.readSettings();
    const gatewayConfig: ImQQBotConfig = {
      ...config,
      appId: creds.appId,
      appSecret: creds.appSecret,
      // BuzBuzz 服务端只让创建者私聊、只让创建者拉进群，插件这边不再设白名单
      access: { c2cMode: 'open', c2cAllow: [], groupMode: 'open', groupAllow: [] },
      requireMention: true,
      streaming: s.streaming,
      showToolResults: false,
      runtime,
    };
    const fiber = c.plugin({
      name: 'im-buzbuzz-gateway',
      inject: ['agents'],
      apply: async (sub: Context) => {
        try {
          await bootstrapGateway(sub, agents, gatewayConfig, logger, hooks);
        } catch (err) {
          hooks.onStartFailed?.(err instanceof Error ? err.message : String(err));
        }
      },
    });
    return () => fiber.dispose() as Promise<void> | void;
  };

  controller = new PluginController({
    store,
    bindClient: new BindClient({ base: bindApiBase(), userAgent }),
    startGateway,
    verifyCredentials: createVerifier(botApiBase(), userAgent),
    logger,
    renderQr: renderQrSvgDataUrl,
    onHistoryChanged: () => { void history.refresh(); },
    onBotProfile: (profile, fromReady) => { void personaSync.onServer(profile.persona, fromReady); },
    onQrForTerminal: isDesktopHost()
      ? undefined
      : (url) => {
        console.log('[BuzBuzz] 在浏览器里打开下面的链接（或用已登录 BuzBuzz 的手机扫 DSH 里的二维码），选好机器人就会自动连接：');
        console.log(`  ${clickableLink(url)}\n`);
      },
  });
  const ctl = controller;

  // 设置页接口：webServer 可选注入（纯 CLI 没有就跳过）
  c.inject(['webServer'], (scoped) => {
    const webServer = (scoped as unknown as { webServer?: unknown }).webServer as WebServerLike | undefined;
    if (webServer === undefined || typeof webServer.register !== 'function') return;
    const dispose = registerRoutes(webServer, ctl, store, history, updater, personaSync, pageInfo);
    (scoped as ScopedCtx).effect(() => dispose, 'im-buzbuzz.routes');
  });

  // 生命周期：插件卸载时停掉绑定轮询和连接
  c.effect(() => {
    ctl.start();
    updater.start();
    return () => { updater.stop(); return ctl.dispose(); };
  }, 'im-buzbuzz.controller');
}
