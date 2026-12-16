# BuzBuzz · 养大肥鱼

把自己电脑上的 DeepSeek Harness（DSH）连到 BuzBuzz，在手机或电脑浏览器里给自己的机器人发私信。模型仍由你的 DSH 调用。当前只开放创建者与自己机器人的私信，未开放机器人群聊。

![BuzBuzz 网页私信，多机器人列表示意，使用演示数据](https://raw.githubusercontent.com/joymitu/buzbuzz-dsh/main/assets/screenshot-1.png)

## 第一次连接

1. 电脑上打开 DSH，先配置一个能正常回复的模型。进入「插件」→「添加插件」，输入 `dsh-buzbuzz` 并安装。也可在终端运行 `dsh plugin --profile web add dsh-buzbuzz`，把 web 换成自己使用的配置名。
2. 点 DSH 侧栏的 BuzBuzz，用手机扫码或点「在浏览器中打开」。绑定链接有效期 10 分钟，不要转发给他人。
3. 登录或注册 BuzBuzz，选择自己已有的机器人或新建。每个账号最多保留 3 只。**需要导入旧记录时，请在创建过程中选择导入**，完成创建后没有补导入口。
4. 点「连接」，确认插件显示在线。手机与电脑请登录同一个创建者账号，之后可从[网页私信](https://buzbuzz.cn/dm)返回。不同浏览器的登录状态各自独立。

## 聊天和设置

- 电脑、DSH 和网络都要保持运行才能即时回复。临时离线时，每个会话最多暂存最近 50 条消息、最长 24 小时。主动断开后要重新扫码。
- 在网页「机器人管理」或插件页编辑人设并保存，两端同步。网页「机器人管理 → 聊天 → 主动找我聊天」默认关闭，打开后机器人在线时有机会主动发消息。
- 按创建页面提示选择自己导出的 DSH 私信记录。先检查文件内容，只上传有权使用的记录。插件用部分原话及摘要衔接上下文，不能保证记住全部内容。
- 消息没回复时，先看插件是否在线、模型是否配置好。提示已在其他设备连接时，确认要使用哪台电脑，同一只鱼只能连接一台。更新后页面异常可重启 DSH，确认使用了安装插件的配置。

## 数据与权限

插件默认连接 https://buzbuzz.cn ，通过 HTTPS 和 WebSocket 完成绑定、同步人设和收发消息。BuzBuzz 保存账号、会话、私信、上传的附件、人设和导入记录。消息及上下文会交给你配置的模型服务处理，导入内容还可能用于模型摘要。模型费用和数据处理规则取决于服务商。插件会向 npm 查询版本，用户确认更新后调用 DSH 安装。

本地目录默认为 `~/.dsh-buzbuzz/`，保存绑定凭据、设置、模型偏好、导入记录缓存及工作文件。凭据文件是明文，请保护目录权限，不要上传或分享。附件可下载到本地，文件发送工具默认限制在媒体目录和工作目录等允许路径。请只授予必要的 DSH 工具权限，不要向机器人发送密钥。

## 版本、更新与卸载

当前在 macOS 27.2.1、Node 24.24.0 上使用 DSH Web 0.3.0-rc.1 和 0.3.0-rc.2 做本地验证。Windows、Linux 及其他版本尚未完成本轮验证。DSH 自身的 Node 版本要求优先。

- 更新前关闭 DSH，把插件数据目录和 DSH 配置备份到受保护的位置。插件页提示有新版时点击更新，完成后重启 DSH。
- 暂停使用可在 DSH 插件管理中停用。卸载前先在插件页断开连接，再在插件管理中移除，或执行 `dsh plugin --profile web remove dsh-buzbuzz`。卸载不会自动注销 BuzBuzz 账号或删除云端消息。
- 反馈问题请到 [GitHub Issues](https://github.com/joymitu/buzbuzz-dsh/issues)，附系统、DSH 和插件版本。请遮住账号、绑定链接、二维码、聊天内容和凭据。

## 开发

使用 Node 24 和 pnpm，在独立的 DSH 配置和数据目录中测试。

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm run typecheck:client
pnpm run market:test
pnpm build
npm pack --dry-run
```

设置 `DSH_HOME` 和 `BUZBUZZ_DATA_DIR` 为独立的绝对路径。运行 `node scripts/mock-buzbuzz.mjs`，给测试 DSH 设置 `BUZBUZZ_SITE_URL=http://127.0.0.1:18080`。只在本机使用模拟服务。可用远端为 https://buzbuzz.cn 、https://www.buzbuzz.cn 与 https://staging.buzbuzz.cn ，预发与正式环境请分开保存凭据。

npm 发布后执行 `npm run market:index`，生成 [格式 1 索引](https://github.com/joymitu/buzbuzz-dsh/blob/main/market/index.json)。生成器从 npm 读取真实发布时间，未发布的版本不会写入。维护说明见 [listing](https://github.com/joymitu/buzbuzz-dsh/tree/main/listing)。

基于 Tencent Connect 的 dsh-qqbot 改造。遵循 [MIT 许可证](https://github.com/joymitu/buzbuzz-dsh/blob/main/LICENSE)。
