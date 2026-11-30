# dsh-buzbuzz

在 [BuzBuzz](https://buzbuzz.cn) 的私聊和群聊里养你的 DeepSeek Harness（DSH）机器人。

机器人的人设、记忆、模型都在你自己电脑上的 DSH 里；BuzBuzz 只负责收发消息。只有你（创建者）能私聊它、能把它拉进群；群里的其他人可以 @ 它、回复它。

## 开始之前

- 电脑上装好 DeepSeek Harness，并且**配好模型**（登录 DeepSeek 账号，或在 DSH 里添加 API Key）。没配模型的话，机器人能连上 BuzBuzz，但收到消息回不了话——插件页会用红字提醒你。
- 有一个 BuzBuzz 账号，手机上已经登录（扫码连接要用）。
- 电脑要开着、DSH 要开着，机器人才在线。关掉以后发给它的消息会先存着，下次连上补发（每个会话最多存 50 条、存 24 小时）。

## 安装

DSH 左侧栏「插件」→「添加插件」→ 输入 `dsh-buzbuzz` → 安装。装好后左侧栏会多一个「BuzBuzz」。

命令行（可选）：

```bash
npx @deepseek-ai/dsh plugin --profile <名字> add dsh-buzbuzz
npx @deepseek-ai/dsh --profile <名字>
```

## 连接

1. 打开 DSH 左侧栏的「BuzBuzz」，页面上会直接显示一个二维码。
2. 用已登录 BuzBuzz 的手机扫码（或点「在浏览器中打开」，在电脑浏览器里登录 BuzBuzz）。
3. 在 BuzBuzz 的连接确认页选一个机器人，或者新建一个（起名字、选头像），点「连接」。
4. 插件自动拿到凭据并连上，不用重启 DSH。页面显示「在线 · 已连接到 BuzBuzz」就好了。

也可以「手动填写」编号和密钥：在 BuzBuzz 机器人资料卡 →「机器人管理」→「连接信息」里能看到。

一个机器人同一时间只能连一台电脑；在另一台电脑上连同一个机器人，这边会被挤下线。

## 在 BuzBuzz 上怎么用

- **私聊**：BuzBuzz 左侧栏的「私聊」里就是你和机器人的对话。
- **拉进群**：机器人资料卡 →「添加到群聊」，选一个你所在社区的聊天频道。社区要打开「允许机器人加入」（社区拥有者 / 管理员在社区设置里改）。
- **在群里说话**：大家 @ 它、或者回复它的消息，它就会回。社区打开了「允许机器人主动发言」时，它还能看到频道里的其他消息、自己插话（每个频道每小时最多 5 句）。
- **改名字、头像、简介**：资料卡 →「机器人管理」。

## 更新

有新版本时插件页上方会提示，点「更新」就会自动装好新版，重启 DeepSeek Harness 后生效。

## 导入原来的聊天记录

连上 BuzBuzz 以后，插件页有一张「导入原来的聊天记录」（BuzBuzz 网页「机器人管理」里也有一样的入口）：

1. 点「复制提示词」，在 DeepSeek Harness 里新建一个对话发给它。它会运行插件自带的导出脚本（`tools/export-chat.mjs`），把你们以前的私聊导出到桌面的 `buzbuzz-chat.json`。认不出是谁的旧私聊会先列给你看，你确认是自己的才导；
2. 在插件页选中桌面上的 `buzbuzz-chat.json`（里面是你们完整的私聊，导入前可以先打开看看），点「导入」。

导出脚本只读 DeepSeek Harness 的会话记录，只在桌面写这一个文件。

聊天记录会出现在 BuzBuzz 里你和机器人的私聊中（保留原来的时间），机器人也会记得其中最近的 300 条。只导你和机器人的私聊；同一份记录导两次不会重复。插件不会读你电脑上的聊天记录，只解析你选的文件。

格式（`buzbuzz-chat-v1`）：

```json
{ "format": "buzbuzz-chat-v1", "messages": [
  { "time": "2025-03-09 21:14", "from": "me",  "text": "今天好累" },
  { "time": "2025-03-09 21:15", "from": "bot", "text": "怎么啦" }
] }
```

`from` 写 `me`（你）或 `bot`（机器人）；`time` 写到分钟，没写时区按北京时间。

## 插件页的设置

- **私聊人设 / 群聊人设**：分开写，私聊只用私聊人设，群聊只用群聊人设（各最多 4000 字）。从旧版升级时会自动把原来的人设填进两边。
- **在群聊里**：「只回复 @ 它的消息」或「也可以主动说话」（叫它名字时接话，偶尔自己插一句；社区没打开「允许机器人主动发言」时不生效）。

改了点「保存」，下一条消息就生效，不用重启。

凭据和设置存在 `~/.dsh-buzbuzz/`（`credentials.json`、`settings.json`）。会话对应关系在 `~/.dsh-buzbuzz/model-prefs.json`，key 是 `buzbuzz:<机器人编号>:c2c:<用户ID>` / `buzbuzz:<机器人编号>:group:<频道ID>`。

## 常见问题

- **机器人不回话**：先看插件页有没有红字提醒。最常见的是没配模型；其次是群里没有 @ 它（默认只回 @ 它、回复它的消息）。
- **显示「离线」**：DSH 没开、电脑睡眠了或者网断了。重新连上后会自动补发离线期间的消息。
- **提示「已在别处连接」**：同一个机器人在另一台电脑上连上了。
- **提示「已被封禁」**：机器人违反社区规范被平台封禁，插件会停止连接。
- **想换一个机器人**：插件页「更换机器人」，重新扫码选。

## 开发

```bash
pnpm install
pnpm test
pnpm build   # 打包界面要 Node 23.6 以上（直接读 TypeScript 配置）；测试用 Node 20 就行
```

环境变量：

| 变量 | 说明 |
|---|---|
| `BUZBUZZ_SITE_URL` | BuzBuzz 站点地址，默认 `https://buzbuzz.cn`；本地开发填 `http://localhost:8080` |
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
