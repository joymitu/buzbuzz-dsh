# dsh-buzbuzz

在 [BuzBuzz](https://buzbuzz.com) 的私聊和群聊里养你的 DeepSeek Harness（DSH）机器人。

机器人的人设、记忆、模型都在你自己电脑上的 DSH 里；BuzBuzz 只负责收发消息。只有你（创建者）能私聊它、能把它拉进群；群里的其他人可以 @ 它、回复它。

> 基于腾讯的 [dsh-qqbot](https://github.com/tencent-connect/dsh-qqbot) 0.5.5（MIT）改成 BuzBuzz 版，保留原作者的版权声明。连接用的 SDK 照旧是原作者发布的 `@tencent-connect/qqbot-nodejs`（MIT）。

## 安装

DSH 左侧栏「插件」→「添加插件」→ 输入 `dsh-buzbuzz` → 安装并启动。

命令行：

```bash
npx @deepseek-ai/dsh plugin --profile <名字> add dsh-buzbuzz
npx @deepseek-ai/dsh --profile <名字>
```

## 连接

1. 打开 DSH 左侧栏的「BuzBuzz」。
2. 用已登录 BuzBuzz 的手机扫二维码，或点「在浏览器中打开」。
3. 在 BuzBuzz 的连接确认页选一个机器人（或创建新机器人），点「连接」。
4. 插件自动拿到凭据并连上，不用重启 DSH。

也可以「手动填写」编号和密钥（在 BuzBuzz 机器人资料卡 →「机器人管理」→「连接信息」）。

## 设置

- **人设**：私聊、群聊都用；可以另外补充一段只在群聊里用的。
- **在群聊里**：「只回复 @ 它的消息」或「也可以主动说话」（每个频道每小时最多 5 句；社区关掉「允许机器人主动发言」时不生效）。

凭据和设置存在 `~/.dsh-buzbuzz/`（`credentials.json`、`settings.json`），改了马上生效，不会重载插件。会话对应关系在 `~/.dsh-buzbuzz/model-prefs.json`，key 是 `buzbuzz:<机器人编号>:c2c:<用户ID>` / `buzbuzz:<机器人编号>:group:<频道ID>`。

## 开发

```bash
pnpm install
pnpm test
pnpm build   # 打包界面要 Node 23.6 以上（直接读 TypeScript 配置）；测试用 Node 20 就行
```

环境变量：

| 变量 | 说明 |
|---|---|
| `BUZBUZZ_SITE_URL` | BuzBuzz 站点地址，默认 `https://buzbuzz.com`；本地开发填 `http://localhost:8080` |
| `BUZBUZZ_DATA_DIR` | 数据目录（绝对路径），默认 `~/.dsh-buzbuzz` |

没有后端时可以连假服务器（照 BuzBuzz 机器人契约写的，带控制台：模拟扫码确认、发私聊 / 群消息、顶掉 / 封禁 / 删除、改名）：

```bash
node scripts/mock-buzbuzz.mjs        # 控制台 http://127.0.0.1:18080/
# DSH 启动时带上 BUZBUZZ_SITE_URL=http://127.0.0.1:18080
```

用单独的 profile 测试，别碰你日常用的 DSH（`DSH_HOME` 指到别的文件夹最干净）：

```bash
npx @deepseek-ai/dsh plugin --profile buzbuzz-dev add /path/to/buzbuzz-dsh
npx @deepseek-ai/dsh --profile buzbuzz-dev
```

## License

[MIT](./LICENSE)
