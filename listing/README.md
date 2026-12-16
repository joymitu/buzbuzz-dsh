# BuzBuzz 插件分发

## 发布前

核对 GitHub、npm 和插件版本。工作区的市场索引只能指向 npm 实际发布过的包。使用 Node 24 运行 README 中的检查，先执行 `npm pack --dry-run` 和 `npm pack`，用独立宿主验证安装包，记录 SHA-256。检查 `screenshots.json` 的图片无敏感信息。第三张图使用本机模拟服务，前两张为网页演示对话。

## 正式发布

在获得相应授权后操作。先推送已验收的源码和构建产物。核对 npm 登录账号、发布权限和双重验证。直接发布已验收的包，不能重复使用版本号。校验 npm 返回的版本和完整性后运行 `npm run market:index` 再提交更新索引。复核索引文件、默认安装和精确版本安装，再为对应版本创建 GitHub Release 并附同一份 tgz。用户需要重启 DSH 后才会载入新插件。

自建索引预定地址为 https://raw.githubusercontent.com/joymitu/buzbuzz-dsh/main/market/index.json 。推送前无法使用。在 DSH 启用自定义插件索引后，从「插件 → 发现」添加。核对中英文名称、图标、版本、安装目标和更新识别。

## 公共目录

- [Awesome DSH](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md) 和 [DSH Market](https://github.com/dsh-market/dsh-market) 共用目录。只向前者提交 `data/plugins/joymitu__buzbuzz-dsh.yml`，文件取自本目录。说明见 [PR.md](PR.md)。
- [DSH Open Market](https://dshopen.org/zh/) 单独审核。用 [申请草稿](DSH-Open-Market.md) 填写 [Issue 表单](https://github.com/polang233/dsh-plugin-index/issues/new?template=plugin-add.yml)。
- 提交前确认链接已公开有效、版本正确、无重复申请。合并或审核通过后重新检索市场并从干净配置安装。
