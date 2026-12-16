# DSH Open Market 收录申请草稿

[打开申请表](https://github.com/polang233/dsh-plugin-index/issues/new?template=plugin-add.yml)

## 插件地址

https://www.npmjs.com/package/dsh-buzbuzz

## 简短说明

扫码或从浏览器把本机 DeepSeek Harness 连接到 BuzBuzz，创建者可在手机和电脑上与自己的机器人私信、修改人设，并在创建时选择导入历史私信。

## 插件实际效果

![DSH 插件连接状态与人设设置，使用本地测试服务和虚构账号](https://raw.githubusercontent.com/joymitu/buzbuzz-dsh/main/assets/screenshot-3.png)

![电脑网页私信和机器人列表，使用演示数据](https://raw.githubusercontent.com/joymitu/buzbuzz-dsh/main/assets/screenshot-1.png)

![手机网页私信，使用演示数据](https://raw.githubusercontent.com/joymitu/buzbuzz-dsh/main/assets/screenshot-2.png)

## 补充信息

- [公开源码](https://github.com/joymitu/buzbuzz-dsh) 位于仓库根目录，MIT 许可证，基于 Tencent Connect 的 dsh-qqbot 改造。[插件图标](https://raw.githubusercontent.com/joymitu/buzbuzz-dsh/main/assets/icon.png)
- 通过 BuzBuzz 的网关接收私信，无需 QQ 账号。DSH 在用户电脑上运行，断网后恢复连接可补收暂存消息。当前只开放创建者私信。
- 本地验证环境为 macOS 27.2.1、Node 24.24.0、DSH Web 0.3.0-rc.1 与 0.3.0-rc.2。使用模拟 BuzBuzz 服务测试连接，未使用真实模型或线上账号。
- 私信、附件和人设经 BuzBuzz 服务传输和存储。对话上下文及导入摘要会交给 DSH 配置的模型处理。凭据、偏好和历史缓存保存在本机，默认目录为 ~/.dsh-buzbuzz。插件查询 npm 更新，升级需用户确认。
