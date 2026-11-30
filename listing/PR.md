标题：Add joymitu/buzbuzz-dsh (identity)

正文：

Adds joymitu/buzbuzz-dsh, a DeepSeek Harness plugin that connects your agent to BuzBuzz (buzbuzz.cn), a Chinese community chat app, as a bot.

- Connect by scanning a QR code on the plugin page (or by entering the bot ID and secret).
- The bot's owner can chat with it privately; it can be added to community channels, where members @ it or reply to it.
- Separate group and private personas; replies in a group never post error text.
- Messages sent while DSH is offline are replayed when it reconnects.
- Import earlier chat history: if the same DSH previously ran the upstream bot plugin, the owner can import that private-chat text history into BuzBuzz and let the bot continue the conversation. Group history is not imported.

Based on tencent-connect/dsh-qqbot 0.5.5 (MIT, original copyright kept); it uses the original author's @tencent-connect/qqbot-nodejs SDK from npm. Published on npm as `dsh-buzbuzz`. No tarball needed.
