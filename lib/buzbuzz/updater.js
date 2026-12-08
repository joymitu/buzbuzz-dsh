/**
 * 插件自己检查更新（用户 2026-11-30：用户一直装着旧版不行，有新版时提示，点一下自动更新）。
 *
 * - 开机后、之后每 6 小时查一次 npm 上 dsh-buzbuzz 的最新版本，比现在装的新就在插件页上方提示。
 * - 另外插件页每次来问（每 10 分钟一次）时，如果上一次检查已经超过 5 分钟，就顺手再查一次：
 *   不然发了新版，用户要等最长 6 小时才看得到「有新版」（用户 2026-12-08 实测：0.3.14 发了，
 *   插件页一直没提示，因为 DSH 是发版前启动的）。
 * - 点「更新」：调用 DeepSeek Harness 自己的装插件命令 `dsh plugin --profile <配置名> add dsh-buzbuzz@<新版本>`，
 *   跟用户在 DSH「插件」里装是同一条路。装完要重启 DSH 才生效（插件代码已经加载进内存，做不到不重启就换）。
 * - 只装 dsh-buzbuzz 自己、只装 npm 上查到的那个确切版本。
 * - 找不到 DSH 的命令（比如开发时直接从源码跑），就提示用户去 DSH「插件」里更新。
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { PLUGIN_ROOT, PLUGIN_VERSION } from "../shared/utils.js";
const PACKAGE = 'dsh-buzbuzz';
const REGISTRY = 'https://registry.npmjs.org';
const CHECK_EVERY_MS = 6 * 3600_000;
/** 插件页来问的时候，距上次检查超过这么久就再查一次（页面每 10 分钟问一次） */
const STALE_MS = 5 * 60_000;
/** a > b ？（只比 x.y.z，预发布版本不算新） */
export function newerVersion(a, b) {
    const parse = (v) => (/^(\d+)\.(\d+)\.(\d+)$/.exec(v.trim()) ?? []).slice(1).map(Number);
    const x = parse(a), y = parse(b);
    if (x.length !== 3 || y.length !== 3)
        return false;
    for (let i = 0; i < 3; i++)
        if (x[i] !== y[i])
            return x[i] > y[i];
    return false;
}
/**
 * 装在哪个 DSH 配置里：插件目录是 <DSH_HOME>/profiles/<配置名>/node_modules/dsh-buzbuzz。
 * 不是这个结构（从源码跑、npm link）返回 null。
 */
export function profileOf(pluginRoot) {
    const nm = dirname(pluginRoot);
    if (basename(nm) !== 'node_modules')
        return null;
    const profileDir = dirname(nm);
    const profilesDir = dirname(profileDir);
    if (basename(profilesDir) !== 'profiles')
        return null;
    return { home: dirname(profilesDir), profile: basename(profileDir) };
}
/**
 * DSH 的命令行，从跑插件的程序往回找：
 * - 桌面版：插件跑在「DeepSeek Harness.exe」里 → 同目录的 resources/runtime/cli/bin/dsh(.cmd)；Mac 是 …app/Contents/Resources/runtime/cli/bin/dsh
 * - 命令行版：跑在自带的 Node 里（resources/runtime/primary-runtime/dependencies/node/bin/node）→ 往上四层的 runtime/cli/bin
 */
export function dshCli(execPath = process.execPath, platform = process.platform) {
    const name = platform === 'win32' ? 'dsh.cmd' : 'dsh';
    const dir = dirname(execPath);
    const cands = [
        join(dir, 'resources', 'runtime', 'cli', 'bin', name),
        join(dir, '..', 'Resources', 'runtime', 'cli', 'bin', name),
        join(resolve(dir, '..', '..', '..', '..'), 'cli', 'bin', name),
    ];
    return cands.find((c) => existsSync(c)) ?? null;
}
export class PluginUpdater {
    logger;
    fetchFn;
    info = { current: PLUGIN_VERSION, latest: null, status: 'idle' };
    timer = null;
    lastCheck = 0;
    checking = null;
    constructor(logger, fetchFn = fetch) {
        this.logger = logger;
        this.fetchFn = fetchFn;
    }
    start() {
        void this.check();
        this.timer = setInterval(() => void this.check(), CHECK_EVERY_MS);
        this.timer.unref?.();
    }
    stop() {
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
    }
    get() {
        return this.info;
    }
    /**
     * 插件页来问的时候调用：超过 STALE_MS 没查过就查一次，并把这次查的结果一起返回。
     * 正在查就等同一个请求，不叠加；失败也不抛（拿旧结果照样能用）。
     */
    async refreshIfStale() {
        if (this.info.status === 'updating' || this.info.status === 'done')
            return this.info;
        if (Date.now() - this.lastCheck < STALE_MS)
            return this.info;
        this.checking ??= this.check().finally(() => { this.checking = null; });
        await this.checking;
        return this.info;
    }
    async check() {
        if (this.info.status === 'updating' || this.info.status === 'done')
            return;
        this.lastCheck = Date.now();
        try {
            const res = await this.fetchFn(`${REGISTRY}/${PACKAGE}/latest`, { headers: { accept: 'application/json' } });
            if (!res.ok)
                return;
            const body = (await res.json());
            if (typeof body.version !== 'string')
                return;
            const latest = body.version;
            this.info = { ...this.info, latest, status: newerVersion(latest, PLUGIN_VERSION) ? 'available' : 'idle', error: undefined };
        }
        catch (err) {
            this.logger.debug?.(`im-buzbuzz: 检查更新失败：${err instanceof Error ? err.message : String(err)}`);
        }
    }
    /** 点「更新」：用 DSH 自己的命令装新版；装完提示重启 */
    async update() {
        const latest = this.info.latest;
        if (this.info.status !== 'available' && this.info.status !== 'error')
            return this.info;
        if (!latest || !newerVersion(latest, PLUGIN_VERSION))
            return this.info;
        const where = profileOf(PLUGIN_ROOT);
        const cli = dshCli();
        // Windows 上经 shell 跑，配置名、版本号只放行简单字符
        if (!where || !cli || !/^[A-Za-z0-9._-]+$/.test(where.profile) || !/^\d+\.\d+\.\d+$/.test(latest)) {
            this.info = { ...this.info, status: 'error', error: '这里没法自动更新，请在 DeepSeek Harness 的「插件」里更新 BuzBuzz 插件' };
            return this.info;
        }
        this.info = { ...this.info, status: 'updating', error: undefined };
        const result = await run(cli, ['plugin', '--profile', where.profile, 'add', `${PACKAGE}@${latest}`], { ...process.env, DSH_HOME: where.home });
        if (result.ok) {
            this.logger.info(`im-buzbuzz: 已更新到 ${latest}，重启 DeepSeek Harness 后生效`);
            this.info = { ...this.info, status: 'done' };
        }
        else {
            this.logger.warn(`im-buzbuzz: 自动更新失败：${result.output.slice(-500)}`);
            this.info = { ...this.info, status: 'error', error: '更新没成功，请在 DeepSeek Harness 的「插件」里更新 BuzBuzz 插件' };
        }
        return this.info;
    }
}
function run(cmd, args, env) {
    return new Promise((resolveRun) => {
        let output = '';
        let child;
        try {
            // Windows 上 .cmd 要经 shell 跑；参数都是自己拼的（配置名、包名、版本号），不含用户输入
            // 路径里有空格（DeepSeek Harness），经 shell 跑时要加引号，不然会被拆开
            const win = process.platform === 'win32';
            child = spawn(win ? `"${cmd}"` : cmd, args, { env, shell: win, windowsHide: true });
        }
        catch (err) {
            resolveRun({ ok: false, output: err instanceof Error ? err.message : String(err) });
            return;
        }
        const timer = setTimeout(() => { child.kill(); }, 5 * 60_000);
        child.stdout?.on('data', (d) => { output += d.toString(); });
        child.stderr?.on('data', (d) => { output += d.toString(); });
        child.on('error', (err) => { clearTimeout(timer); resolveRun({ ok: false, output: output + err.message }); });
        child.on('close', (code) => { clearTimeout(timer); resolveRun({ ok: code === 0, output }); });
    });
}
//# sourceMappingURL=updater.js.map