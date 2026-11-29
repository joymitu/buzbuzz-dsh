/**
 * 端到端：起一个照 BuzBuzz 契约（docs/机器人-后端契约.md §4.2、§5）写的假服务器，
 * 用真的 @tencent-connect/qqbot-nodejs SDK + 本插件的绑定和状态机去连，确认两边格式对得上。
 * 后端实现机器人接口时，这里的假服务器就是最小对照。
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';
import { QQBot } from '@tencent-connect/qqbot-nodejs';
import { BindClient } from './bind-client.ts';
import { PluginController, type StartGateway } from './controller.ts';
import { parseBotProfile } from './profile.ts';
import { PluginStore } from './store.ts';
import { createVerifier } from './verify.ts';

const APP_ID = '102030405';
const SECRET = 'sec-123';
const OWNER = 'A1B2C3D4E5F60718293A4B5C6D7E8F90';
const silent = { info() {}, warn() {}, error() {}, debug() {} };

interface Mock {
  base: string;
  sent: Array<{ path: string; body: Record<string, unknown> }>;
  identifies: number;
  pushC2C(content: string): string;
  kick(reason: string): void;
  /** 模拟服务端重启后通行证全失效：换一批通行证，并掐断连接 */
  forgetTokens(): void;
  confirmBind(): void;
  close(): Promise<void>;
}

async function startMock(): Promise<Mock> {
  const sent: Mock['sent'] = [];
  let seq = 0;
  let socket: WebSocket | null = null;
  let bindConfirmed = false;
  let identifies = 0;
  let tokenVer = 0;
  const token = (): string => `TOKEN${tokenVer}`;
  let port = 0;

  const json = (res: ServerResponse, status: number, body: unknown): void => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const readBody = async (req: IncomingMessage): Promise<Record<string, unknown>> => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
  };

  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const path = url.pathname;
    // §4.2 绑定任务
    if (path === '/api/bot-bind/tasks' && req.method === 'POST') {
      json(res, 200, { taskId: 'T1', pollKey: 'PK', connectUrl: `http://127.0.0.1:${port}/bot-connect?task=T1`, expiresAt: new Date(Date.now() + 300_000).toISOString() });
      return;
    }
    if (path === '/api/bot-bind/tasks/T1' && req.method === 'GET') {
      if (req.headers['x-poll-key'] !== 'PK') { json(res, 404, { code: 'NOT_FOUND' }); return; }
      json(res, 200, bindConfirmed
        ? { status: 'confirmed', expiresAt: new Date().toISOString(), result: { appId: APP_ID, secret: SECRET, ownerOpenid: OWNER, bot: { name: '肥啾', avatarUrl: null } } }
        : { status: 'pending', expiresAt: new Date().toISOString() });
      return;
    }
    // §5.2 换通行证
    if (path === '/bot-api/app/getAppAccessToken' && req.method === 'POST') {
      const body = await readBody(req);
      if (body.appId === APP_ID && body.clientSecret === SECRET) json(res, 200, { access_token: token(), expires_in: 7200 });
      else json(res, 401, { code: 100016, message: '编号或密钥不对' });
      return;
    }
    if (req.headers.authorization !== `QQBot ${token()}`) { json(res, 401, { code: 11244, message: '通行证无效' }); return; }
    // §5.3
    if (path === '/bot-api/gateway' || path === '/bot-api/gateway/bot') {
      json(res, 200, { url: `ws://127.0.0.1:${port}/bot-api/websocket`, shards: 1 });
      return;
    }
    // §5.6 发消息
    const m = /^\/bot-api\/v2\/(users|groups)\/([^/]+)\/messages$/.exec(path);
    if (m && req.method === 'POST') {
      const body = await readBody(req);
      sent.push({ path, body });
      json(res, 200, { id: `M${sent.length}`, timestamp: new Date().toISOString() });
      return;
    }
    json(res, 404, { code: 404, message: 'not found' });
  });

  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, sock, head) => {
    if (req.url !== '/bot-api/websocket') { sock.destroy(); return; }
    wss.handleUpgrade(req, sock, head, (ws) => {
      socket = ws;
      ws.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 41250 } }));
      ws.on('message', (raw) => {
        const p = JSON.parse(raw.toString()) as { op: number; d: Record<string, unknown> | null };
        if (p.op === 2) {
          identifies += 1;
          if (p.d?.token !== `QQBot ${token()}`) { ws.close(4004, 'invalid token'); return; }
          ws.send(JSON.stringify({ op: 0, s: ++seq, t: 'READY', d: {
            version: 1, session_id: 'S1', user: { id: APP_ID, username: '肥啾', bot: true }, shard: [0, 1],
            bot_profile: { name: '肥啾', avatar_url: 'https://cdn.example/a.png', bio: '爱吃小鱼干', owner_openid: OWNER, owner_name: '小明' },
          } }));
        } else if (p.op === 1) {
          ws.send(JSON.stringify({ op: 11 }));
        }
      });
    });
  });

  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;

  return {
    base: `http://127.0.0.1:${port}`,
    sent,
    get identifies() { return identifies; },
    pushC2C(content) {
      const id = `IN${seq + 1}`;
      socket?.send(JSON.stringify({ op: 0, s: ++seq, t: 'C2C_MESSAGE_CREATE', id: `E${seq}`, d: {
        id, author: { user_openid: OWNER }, content, timestamp: new Date().toISOString(), attachments: [],
      } }));
      return id;
    },
    kick(reason) { socket?.close(4915, reason); },
    forgetTokens() { tokenVer += 1; socket?.terminate(); },
    confirmBind() { bindConfirmed = true; },
    async close() {
      for (const c of wss.clients) c.terminate();
      wss.close();
      await new Promise<void>((r) => server.close(() => r()));
    },
  } as Mock;
}

let mock: Mock;
let home: string;
beforeEach(async () => {
  mock = await startMock();
  home = mkdtempSync(join(tmpdir(), 'dsh-buzbuzz-e2e-'));
});
afterEach(async () => {
  await mock.close();
  rmSync(home, { recursive: true, force: true });
});

/** 跟 gateway/bootstrap.ts 同样的 SDK 用法，去掉 DSH 宿主部分 */
function sdkGateway(base: string, onC2C?: (bot: QQBot, msg: { senderId: string; content: string; messageId: string }) => void): StartGateway {
  return (creds, hooks) => {
    const bot = new QQBot({ appId: creds.appId, appSecret: creds.appSecret, transport: 'websocket', baseUrl: `${base}/bot-api`, tokenBaseUrl: `${base}/bot-api`, logger: silent } as ConstructorParameters<typeof QQBot>[0]);
    bot.on('ready', (data: unknown) => hooks.onReady(parseBotProfile((data as { bot_profile?: unknown })?.bot_profile)));
    bot.on('disconnected', (e) => hooks.onDisconnected(e.code, e.reason ?? '', e.willReconnect));
    bot.on('message', (ctx) => {
      const msg = ctx.message as unknown as { senderId: string; content: string; messageId: string };
      onC2C?.(bot, msg);
    });
    bot.start().catch((err: unknown) => hooks.onStartFailed?.(err instanceof Error ? err.message : String(err)));
    return () => { bot.stop(); };
  };
}

describe('对照契约的端到端', () => {
  it('扫码确认 → 保存凭据 → SDK 连上 → READY 带资料 → 收私聊、回复带 msg_id → 被顶掉不再重连', async () => {
    const store = new PluginStore(home);
    const replies: string[] = [];
    const controller = new PluginController({
      store,
      bindClient: new BindClient({ base: `${mock.base}/api/bot-bind/tasks`, userAgent: 'e2e' }),
      verifyCredentials: createVerifier(`${mock.base}/bot-api`, 'e2e'),
      startGateway: sdkGateway(mock.base, (bot, msg) => {
        void bot.sendText({ scope: 'c2c', targetId: msg.senderId, msgId: msg.messageId }, `收到：${msg.content}`)
          .then(() => replies.push(msg.content));
      }),
      logger: silent,
    });

    controller.start();
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'binding', qr: { url: expect.stringContaining('/bot-connect?task=T1') } }), { timeout: 5000 });

    mock.confirmBind();
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({
      phase: 'connected', appId: APP_ID, bot: { name: '肥啾', avatarUrl: 'https://cdn.example/a.png', ownerName: '小明' },
    }), { timeout: 10000 });
    expect(store.readCredentials()).toMatchObject({ appId: APP_ID, appSecret: SECRET, ownerOpenid: OWNER, bot: { name: '肥啾' } });

    const inId = mock.pushC2C('你好');
    await vi.waitFor(() => expect(replies).toEqual(['你好']), { timeout: 5000 });
    expect(mock.sent[0]).toMatchObject({ path: `/bot-api/v2/users/${OWNER}/messages`, body: { content: '收到：你好', msg_type: 0, msg_id: inId } });

    const identifiesBefore = mock.identifies;
    mock.kick('BUZBUZZ_REPLACED');
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'stopped', reason: 'replaced' }), { timeout: 5000 });
    await new Promise((r) => setTimeout(r, 1500));
    expect(mock.identifies).toBe(identifiesBefore); // 没有自动重连
    // SDK 之后还会让 start() 失败，不能把「已在其他设备连接」盖掉
    expect(controller.getState()).toMatchObject({ phase: 'stopped', reason: 'replaced', message: '这个机器人已在其他设备连接' });
    await controller.dispose();
  }, 30000);

  it('手动填写：密钥不对当场提示，对了就连上', async () => {
    const store = new PluginStore(home);
    const controller = new PluginController({
      store,
      bindClient: new BindClient({ base: `${mock.base}/api/bot-bind/tasks`, userAgent: 'e2e' }),
      verifyCredentials: createVerifier(`${mock.base}/bot-api`, 'e2e'),
      startGateway: sdkGateway(mock.base),
      logger: silent,
    });
    controller.start();
    expect(await controller.handle({ action: 'manual', appId: APP_ID, appSecret: 'wrong' })).toEqual({ ok: false, error: '编号或密钥不对' });
    expect(await controller.handle({ action: 'manual', appId: APP_ID, appSecret: SECRET })).toEqual({ ok: true });
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'connected', bot: { name: '肥啾' } }), { timeout: 10000 });
    await controller.dispose();
  }, 20000);

  it('服务端重启后旧通行证失效：插件自己重启连接、换新通行证连回来', async () => {
    const store = new PluginStore(home);
    store.writeCredentials({ appId: APP_ID, appSecret: SECRET });
    const controller = new PluginController({
      store,
      bindClient: new BindClient({ base: `${mock.base}/api/bot-bind/tasks`, userAgent: 'e2e' }),
      verifyCredentials: createVerifier(`${mock.base}/bot-api`, 'e2e'),
      startGateway: sdkGateway(mock.base),
      logger: silent,
      restartAfterMs: 1500,
    });
    controller.start();
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'connected' }), { timeout: 10000 });
    const before = mock.identifies;
    mock.forgetTokens();
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'connecting', reconnecting: true }), { timeout: 5000 });
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'connected', bot: { name: '肥啾' } }), { timeout: 15000 });
    expect(mock.identifies).toBeGreaterThan(before);
    await controller.dispose();
  }, 30000);

  it('密钥被重置：第一次连接就被拒，提示重新连接', async () => {
    const store = new PluginStore(home);
    store.writeCredentials({ appId: APP_ID, appSecret: 'old-secret' });
    const controller = new PluginController({
      store,
      bindClient: new BindClient({ base: `${mock.base}/api/bot-bind/tasks`, userAgent: 'e2e' }),
      verifyCredentials: createVerifier(`${mock.base}/bot-api`, 'e2e'),
      startGateway: sdkGateway(mock.base),
      logger: silent,
    });
    controller.start();
    await vi.waitFor(() => expect(controller.getState()).toMatchObject({ phase: 'stopped', reason: 'auth' }), { timeout: 10000 });
    await controller.dispose();
  }, 20000);
});
