import { ConfigSchema } from "./config.js";
import { bootstrapGateway } from "./gateway/index.js";
import { PLUGIN_HOME, buildUserAgent, resolveEnv } from "./shared/index.js";
import { BindClient } from "./buzbuzz/bind-client.js";
import { PluginController } from "./buzbuzz/controller.js";
import { createImplicitMention } from "./buzbuzz/proactive.js";
import { registerRoutes } from "./buzbuzz/routes.js";
import { bindApiBase, botApiBase } from "./buzbuzz/site.js";
import { PluginStore, scopePrompt } from "./buzbuzz/store.js";
import { resolveAgentCwd } from "./shared/dirs.js";
import { ImportedHistory } from "./buzbuzz/imported-history.js";
import { PersonaSync, channelPrompt } from "./buzbuzz/persona-sync.js";
import { createSummarizer } from "./buzbuzz/summarizer.js";
import { PluginUpdater } from "./buzbuzz/updater.js";
import { createVerifier } from "./buzbuzz/verify.js";
import { clickableLink, isDesktopHost } from "./setup/presenters.js";
import { renderQrSvgDataUrl } from "./setup/qr-svg.js";
// ── Cordis 插件元数据 ──
export const name = 'im-buzbuzz';
export const inject = ['agents'];
export const Config = ConfigSchema;
export function apply(ctx, config) {
    const c = ctx;
    const agents = ctx.agents;
    const logger = ctx.logger ?? console;
    const userAgent = buildUserAgent();
    const store = new PluginStore(PLUGIN_HOME);
    // 兼容：环境变量 / profile 配置里写了编号密钥（开发、手动接入），先存进自己的文件
    const envAppId = resolveEnv(config.appId, 'BUZBUZZ_APPID');
    const envSecret = resolveEnv(config.appSecret, 'BUZBUZZ_SECRET');
    if (envAppId && envSecret && store.readCredentials()?.appId !== envAppId) {
        store.writeCredentials({ appId: envAppId, appSecret: envSecret });
    }
    let controller = null;
    const botName = () => {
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
    const pageInfo = async () => ({ workdir: resolveAgentCwd(config.cwd) });
    const runtime = {
        scopePrompt: (scope) => {
            const rest = scopePrompt(store.readSettings(), scope, scope === 'c2c' ? history.prompt() : undefined);
            if (scope !== 'c2c')
                return rest;
            // 私聊始终先带聊天场景说明（照官方 QQ 插件），人设、导入的记录接在后面（persona-sync.ts channelPrompt）
            return [channelPrompt(botName()), rest].filter((p) => !!p).join('\n\n');
        },
        isImplicitMention: createImplicitMention({
            groupMode: () => store.readSettings().groupMode,
            botName,
        }),
    };
    const startGateway = (creds, hooks) => {
        // 插件页「基础设置 → 流式输出」（照官方 QQ 插件）：连接时读，改了重新连接一下生效
        const s = store.readSettings();
        const gatewayConfig = {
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
            apply: async (sub) => {
                try {
                    await bootstrapGateway(sub, agents, gatewayConfig, logger, hooks);
                }
                catch (err) {
                    hooks.onStartFailed?.(err instanceof Error ? err.message : String(err));
                }
            },
        });
        return () => fiber.dispose();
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
        const webServer = scoped.webServer;
        if (webServer === undefined || typeof webServer.register !== 'function')
            return;
        const dispose = registerRoutes(webServer, ctl, store, history, updater, personaSync, pageInfo);
        scoped.effect(() => dispose, 'im-buzbuzz.routes');
    });
    // 生命周期：插件卸载时停掉绑定轮询和连接
    c.effect(() => {
        ctl.start();
        updater.start();
        return () => { updater.stop(); return ctl.dispose(); };
    }, 'im-buzbuzz.controller');
}
//# sourceMappingURL=index.js.map