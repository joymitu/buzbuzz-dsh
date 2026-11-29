#!/usr/bin/env node
/**
 * 假 BuzBuzz 服务器：照 BuzBuzz 机器人契约（docs/机器人-后端契约.md §4.2、§5）实现插件要用到的部分，
 * 在真的 DSH 里装插件看界面用。后端写好之前，插件开发就连它。
 *
 *   node scripts/mock-buzbuzz.mjs            # 默认端口 18080
 *   MOCK_PORT=18081 node scripts/mock-buzbuzz.mjs
 *
 * 然后让 DSH 带上环境变量 BUZBUZZ_SITE_URL=http://127.0.0.1:18080 启动。
 * 浏览器打开 http://127.0.0.1:18080/ 是控制台：确认扫码、发私聊 / 群消息、顶掉 / 封禁 / 删除、改资料。
 *
 * 只有假数据，不连真的 BuzBuzz。
 */
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.MOCK_PORT ?? 18080);
const BIND_TTL_MS = Number(process.env.MOCK_BIND_TTL_MS ?? 300_000);
const BASE = `http://127.0.0.1:${PORT}`;

const hex32 = () => randomBytes(16).toString('hex').toUpperCase();
/** 通行证由编号 + 密钥算出来：假服务器重启后照样能用（契约 §5.2），重置密钥后全部失效 */
const tokenFor = (appId, secret) => createHash('sha256').update(`${appId}:${secret}`).digest('hex').slice(0, 32);
const tokenValid = (t) => !!t && t === tokenFor(state.appId, state.secret) && !state.deleted;

// ── 假数据 ──
const state = {
  appId: '102030405',
  secret: 'mock-secret-1',
  ownerOpenid: 'A1B2C3D4E5F60718293A4B5C6D7E8F90',
  ownerName: '测试创建者',
  groupOpenid: 'B1B2C3D4E5F60718293A4B5C6D7E8F91',
  groupName: '测试社区 · #闲聊',
  memberOpenid: 'C1B2C3D4E5F60718293A4B5C6D7E8F92',
  profile: { name: '测试机器人', avatar_url: `${BASE}/mock/avatar.svg`, bio: '这是假服务器里的机器人' },
  banned: false,
  deleted: false,
  /** taskId → { pollKey, status, expiresAt } */
  tasks: new Map(),
  socket: null,
  seq: 0,
  sessionId: null,
  log: [],
  streams: new Map(),
};

function addLog(kind, text) {
  state.log.push({ at: new Date().toISOString(), kind, text });
  if (state.log.length > 200) state.log.shift();
  console.log(`[${kind}] ${text}`);
}

// ── HTTP 工具 ──
function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify(body));
}
function html(res, body) {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(body);
}
async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return {}; }
}

function dispatch(t, d) {
  if (!state.socket) { addLog('warn', `机器人没连着，${t} 没发出去（假服务器不做离线暂存）`); return false; }
  state.socket.send(JSON.stringify({ op: 0, s: ++state.seq, t, id: `E${state.seq}`, d }));
  return true;
}

function kick(reason) {
  if (!state.socket) return;
  state.socket.close(4915, reason);
  state.socket = null;
}

function taskView(id, t) {
  const expired = Date.now() > t.expiresAt;
  return { id, status: expired && t.status === 'pending' ? 'expired' : t.status, expiresAt: new Date(t.expiresAt).toISOString() };
}

// ── 控制台操作 ──
const actions = {
  confirm(arg) {
    const t = state.tasks.get(arg);
    if (!t || t.status !== 'pending' || Date.now() > t.expiresAt) return '这个二维码已失效';
    t.status = 'confirmed';
    state.banned = false;
    state.deleted = false;
    addLog('bind', `确认连接 ${arg}`);
    return null;
  },
  cancel(arg) {
    const t = state.tasks.get(arg);
    if (t && t.status === 'pending') t.status = 'cancelled';
    addLog('bind', `取消 ${arg}`);
    return null;
  },
  c2c(text) {
    const id = `M${Date.now()}`;
    dispatch('C2C_MESSAGE_CREATE', { id, author: { user_openid: state.ownerOpenid }, content: text || '你好', timestamp: new Date().toISOString(), attachments: [] });
    addLog('in', `私聊 → 机器人：${text || '你好'}`);
    return null;
  },
  groupAt(text) {
    const id = `M${Date.now()}`;
    dispatch('GROUP_AT_MESSAGE_CREATE', {
      id, group_openid: state.groupOpenid,
      author: { member_openid: state.memberOpenid, username: '路人甲', bot: false },
      content: text || '你在吗', timestamp: new Date().toISOString(),
      mentions: [{ member_openid: state.appId, username: state.profile.name, bot: true, is_you: true }], attachments: [],
    });
    addLog('in', `群里 @ 机器人：${text || '你在吗'}`);
    return null;
  },
  group(text) {
    const id = `M${Date.now()}`;
    dispatch('GROUP_MESSAGE_CREATE', {
      id, group_openid: state.groupOpenid,
      author: { member_openid: state.memberOpenid, username: '路人甲', bot: false },
      content: text || '今天好热', timestamp: new Date().toISOString(), mentions: [], attachments: [],
    });
    addLog('in', `群里普通消息：${text || '今天好热'}`);
    return null;
  },
  addGroup() {
    dispatch('GROUP_ADD_ROBOT', { group_openid: state.groupOpenid, op_member_openid: state.ownerOpenid, timestamp: new Date().toISOString(), group_name: state.groupName });
    addLog('event', `拉进频道 ${state.groupName}`);
    return null;
  },
  rename(name) {
    state.profile.name = name || `${state.profile.name}2`;
    dispatch('BOT_PROFILE_UPDATE', { ...state.profile, owner_name: state.ownerName });
    addLog('event', `改名为 ${state.profile.name}`);
    return null;
  },
  replaced() { addLog('event', '另一台电脑连上，顶掉（4915 BUZBUZZ_REPLACED）'); kick('BUZBUZZ_REPLACED'); return null; },
  banned() { state.banned = true; addLog('event', '封禁（4915 BUZBUZZ_BANNED）'); kick('BUZBUZZ_BANNED'); return null; },
  unban() { state.banned = false; addLog('event', '解封'); return null; },
  deleted() { state.deleted = true; addLog('event', '删除（4915 BUZBUZZ_DELETED）'); kick('BUZBUZZ_DELETED'); return null; },
  resetSecret() {
    state.secret = `mock-secret-${randomBytes(3).toString('hex')}`;
    addLog('event', `重置密钥，新密钥 ${state.secret}`);
    if (state.socket) { state.socket.close(4004, 'invalid token'); state.socket = null; }
    return null;
  },
};

// ── 页面 ──
const CONSOLE_HTML = `<!doctype html><meta charset="utf-8"><title>假 BuzBuzz 控制台</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{font:14px/1.6 system-ui,sans-serif;background:#111;color:#ddd;margin:0;padding:16px;max-width:900px}
h1{font-size:18px;margin:0 0 4px} h2{font-size:15px;margin:20px 0 8px;color:#fff}
.muted{color:#888;font-size:12px} button{background:#1865FF;color:#fff;border:0;border-radius:6px;padding:6px 12px;margin:2px 4px 2px 0;cursor:pointer}
button.gray{background:#333} button.red{background:#c33} input{background:#222;border:1px solid #444;color:#ddd;border-radius:6px;padding:6px;width:260px}
.row{margin:6px 0} pre{background:#1a1a1a;padding:10px;border-radius:8px;max-height:360px;overflow:auto;white-space:pre-wrap;font-size:12px}
.tag{display:inline-block;padding:0 8px;border-radius:10px;background:#333} .on{background:#1a5c2e} .off{background:#5c1a1a}
</style>
<h1>假 BuzBuzz 控制台</h1>
<div class="muted">只给开发看界面用，数据都是假的。机器人编号 <b id="appId"></b> · 密钥 <b id="secret"></b></div>
<h2>状态 <span id="conn" class="tag"></span></h2>
<div id="tasks"></div>
<h2>发消息给机器人</h2>
<div class="row"><input id="text" placeholder="内容（留空用默认）"></div>
<div class="row">
<button onclick="act('c2c')">私聊发给它</button>
<button onclick="act('groupAt')">群里 @ 它</button>
<button onclick="act('group')">群里普通消息（不 @）</button>
<button class="gray" onclick="act('addGroup')">拉进频道</button>
<button class="gray" onclick="act('rename')">改名（用上面的内容）</button>
</div>
<h2>平台操作</h2>
<div class="row">
<button class="red" onclick="act('replaced')">另一台电脑连上（顶掉）</button>
<button class="red" onclick="act('banned')">封禁</button>
<button class="gray" onclick="act('unban')">解封</button>
<button class="red" onclick="act('deleted')">删除机器人</button>
<button class="red" onclick="act('resetSecret')">重置密钥</button>
</div>
<h2>记录</h2>
<pre id="log"></pre>
<script>
async function act(name, arg){
  const v = arg ?? document.getElementById('text').value;
  const r = await fetch('/mock/action', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({name, arg: v})});
  const b = await r.json(); if (b.error) alert(b.error); refresh();
}
async function refresh(){
  const s = await (await fetch('/mock/state')).json();
  appId.textContent = s.appId; secret.textContent = s.secret;
  conn.textContent = s.connected ? '机器人在线' : '机器人没连着'; conn.className = 'tag ' + (s.connected ? 'on' : 'off');
  tasks.innerHTML = s.tasks.filter(t => t.status === 'pending').map(t =>
    '<div class="row">二维码 '+t.id+' 等扫码 <button onclick="act(\\'confirm\\',\\''+t.id+'\\')">模拟手机扫码并确认</button><button class="gray" onclick="act(\\'cancel\\',\\''+t.id+'\\')">取消</button></div>').join('') || '<div class="muted">没有等扫码的二维码</div>';
  log.textContent = s.log.slice().reverse().map(l => l.at.slice(11,19)+'  ['+l.kind+'] '+l.text).join('\\n');
}
refresh(); setInterval(refresh, 1500);
</script>`;

function connectPage(taskId) {
  return `<!doctype html><meta charset="utf-8"><title>连接机器人（假）</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font:15px/1.6 system-ui,sans-serif;background:#111;color:#ddd;display:flex;justify-content:center;padding:40px 16px}
.card{background:#1c1c1c;border-radius:12px;padding:24px;max-width:360px;width:100%}button{background:#1865FF;color:#fff;border:0;border-radius:8px;padding:10px;width:100%;margin-top:8px;font-size:15px}
.gray{background:#333}</style>
<div class="card"><div style="color:#888;font-size:12px">假 BuzBuzz · 连接确认页</div>
<h2 style="margin:8px 0">把 DSH 连接到机器人</h2>
<p>机器人：<b>${state.profile.name}</b></p>
<button onclick="go('confirm')">连接</button><button class="gray" onclick="go('cancel')">取消</button>
<p id="msg"></p></div>
<script>async function go(n){const r=await fetch('/mock/action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:n,arg:${JSON.stringify(taskId)}})});const b=await r.json();msg.textContent=b.error||(n==='confirm'?'已连接，可以回 DSH 看了':'已取消');}</script>`;
}

const AVATAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#FFB020"/><circle cx="34" cy="40" r="6" fill="#222"/><circle cx="62" cy="40" r="6" fill="#222"/><path d="M30 62q18 14 36 0" stroke="#222" stroke-width="5" fill="none" stroke-linecap="round"/></svg>`;

// ── HTTP ──
const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', BASE);
  const path = url.pathname;
  try {
    // 控制台
    if (path === '/' && req.method === 'GET') return html(res, CONSOLE_HTML);
    if (path === '/mock/avatar.svg') { res.writeHead(200, { 'content-type': 'image/svg+xml' }); return res.end(AVATAR_SVG); }
    if (path === '/mock/state') {
      return json(res, 200, {
        appId: state.appId, secret: state.secret, connected: state.socket !== null,
        tasks: [...state.tasks].map(([id, t]) => taskView(id, t)), log: state.log,
      });
    }
    if (path === '/mock/action' && req.method === 'POST') {
      const { name, arg } = await readBody(req);
      const fn = actions[name];
      if (!fn) return json(res, 400, { error: '没有这个操作' });
      const error = fn(arg);
      return json(res, 200, error ? { error } : { ok: true });
    }
    if (path === '/bot-connect') return html(res, connectPage(url.searchParams.get('task') ?? ''));

    // §4.2 绑定任务
    if (path === '/api/bot-bind/tasks' && req.method === 'POST') {
      const id = `T${randomBytes(4).toString('hex')}`;
      const pollKey = randomBytes(12).toString('hex');
      state.tasks.set(id, { pollKey, status: 'pending', expiresAt: Date.now() + BIND_TTL_MS });
      addLog('bind', `插件建了二维码 ${id}`);
      return json(res, 200, { taskId: id, pollKey, connectUrl: `${BASE}/bot-connect?task=${id}`, expiresAt: new Date(Date.now() + BIND_TTL_MS).toISOString() });
    }
    const tm = /^\/api\/bot-bind\/tasks\/([^/]+)$/.exec(path);
    if (tm && req.method === 'GET') {
      const t = state.tasks.get(tm[1]);
      if (!t || req.headers['x-poll-key'] !== t.pollKey) return json(res, 404, { code: 'BIND_TASK_NOT_FOUND', message: '找不到' });
      const v = taskView(tm[1], t);
      if (v.status === 'confirmed') {
        t.status = 'claimed';
        return json(res, 200, { status: 'confirmed', expiresAt: v.expiresAt, result: {
          appId: state.appId, secret: state.secret, ownerOpenid: state.ownerOpenid, ownerName: state.ownerName,
          bot: { name: state.profile.name, avatarUrl: state.profile.avatar_url },
        } });
      }
      if (v.status === 'claimed') return json(res, 404, { code: 'BIND_TASK_NOT_FOUND', message: '找不到' });
      return json(res, 200, { status: v.status, expiresAt: v.expiresAt });
    }

    // §5.2 换通行证
    if (path === '/bot-api/app/getAppAccessToken' && req.method === 'POST') {
      const b = await readBody(req);
      if (String(b.appId) !== state.appId || b.clientSecret !== state.secret || state.deleted) return json(res, 401, { code: 100016, message: '编号或密钥不对' });
      if (state.banned) return json(res, 403, { code: 100017, message: '机器人已被封禁：测试封禁' });
      const token = tokenFor(state.appId, state.secret);
      return json(res, 200, { access_token: token, expires_in: 7200 });
    }

    if (path.startsWith('/bot-api/')) {
      const token = /^QQBot (.+)$/.exec(req.headers.authorization ?? '')?.[1];
      if (!tokenValid(token)) return json(res, 401, { code: 11244, message: '通行证无效' });

      // §5.3
      if (path === '/bot-api/gateway' || path === '/bot-api/gateway/bot') {
        return json(res, 200, { url: `ws://127.0.0.1:${PORT}/bot-api/websocket`, shards: 1,
          session_start_limit: { total: 1000, remaining: 1000, reset_after: 86400000, max_concurrency: 1 } });
      }
      // §5.6 发消息
      const mm = /^\/bot-api\/v2\/(users|groups)\/([^/]+)\/(messages|stream_messages|files)$/.exec(path);
      if (mm && req.method === 'POST') {
        const [, kind, target, op] = mm;
        const b = await readBody(req);
        const where = kind === 'users' ? '私聊' : '群里';
        const now = new Date().toISOString();
        if (op === 'files') {
          addLog('out', `${where}上传图片 ${b.url ?? '(base64)'}`);
          return json(res, 200, { file_uuid: hex32(), file_info: `FI${Date.now()}`, ttl: 3600 });
        }
        if (op === 'stream_messages') {
          const sid = b.stream_msg_id ?? `S${Date.now()}`;
          state.streams.set(sid, b.content_raw ?? '');
          if (b.input_state === 10) {
            state.streams.delete(sid);
            addLog('out', `${where}（流式写完）机器人说：${b.content_raw ?? ''}`);
          }
          return json(res, 200, { id: sid, timestamp: now });
        }
        if (b.msg_type === 6) {
          addLog('out', `${where}：正在输入…（${b.input_notify?.input_second ?? '?'} 秒）`);
          return json(res, 200, {});
        }
        if (![0, 2, 7].includes(b.msg_type)) return json(res, 400, { code: 400, message: `不支持 msg_type ${b.msg_type}` });
        const text = b.msg_type === 2 ? b.markdown?.content : b.msg_type === 7 ? '[图片]' : b.content;
        const passive = b.msg_id ? `回复 ${b.msg_id}` : '主动';
        addLog('out', `${where}（${passive}）机器人说：${text ?? ''}`);
        void target;
        return json(res, 200, { id: `B${Date.now()}`, timestamp: now });
      }
      const dm = /^\/bot-api\/v2\/(users|groups)\/[^/]+\/messages\/([^/]+)$/.exec(path);
      if (dm && req.method === 'DELETE') { addLog('out', `撤回 ${dm[2]}`); res.writeHead(204); return res.end(); }
      return json(res, 404, { code: 404, message: `假服务器没实现 ${req.method} ${path}` });
    }
    json(res, 404, { code: 404, message: 'not found' });
  } catch (err) {
    console.error(err);
    json(res, 500, { code: 500, message: String(err) });
  }
});

// ── WebSocket §5.4 ──
const wss = new WebSocketServer({ noServer: true });
server.on('upgrade', (req, sock, head) => {
  if (!req.url?.startsWith('/bot-api/websocket')) { sock.destroy(); return; }
  wss.handleUpgrade(req, sock, head, (ws) => {
    ws.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 41250 } }));
    ws.on('message', (raw) => {
      let p;
      try { p = JSON.parse(raw.toString()); } catch { return; }
      if (p.op === 2 || p.op === 6) {
        const token = /^QQBot (.+)$/.exec(p.d?.token ?? '')?.[1];
        if (!tokenValid(token)) { ws.close(4004, 'invalid token'); return; }
        if (state.socket && state.socket !== ws) {
          addLog('event', '新连接上来，旧连接被顶掉');
          state.socket.close(4915, 'BUZBUZZ_REPLACED');
        }
        state.socket = ws;
        if (p.op === 6 && p.d?.session_id === state.sessionId) {
          ws.send(JSON.stringify({ op: 0, s: ++state.seq, t: 'RESUMED', d: {} }));
          addLog('conn', '续上连接（RESUMED）');
          return;
        }
        state.sessionId = randomBytes(8).toString('hex');
        ws.send(JSON.stringify({ op: 0, s: ++state.seq, t: 'READY', d: {
          version: 1, session_id: state.sessionId,
          user: { id: state.appId, username: state.profile.name, bot: true, avatar: state.profile.avatar_url }, shard: [0, 1],
          bot_profile: { ...state.profile, owner_openid: state.ownerOpenid, owner_name: state.ownerName },
        } }));
        addLog('conn', '机器人连上了（READY）');
      } else if (p.op === 1) {
        ws.send(JSON.stringify({ op: 11 }));
      }
    });
    ws.on('close', (code, reason) => {
      if (state.socket === ws) { state.socket = null; addLog('conn', `连接断开 ${code} ${reason}`); }
    });
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`假 BuzBuzz 已启动：控制台 ${BASE}/`);
  console.log(`DSH 启动时带上 BUZBUZZ_SITE_URL=${BASE}`);
});
