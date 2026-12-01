/**
 * 人设两边同步（用户 2026-12-01：BuzBuzz 网页「机器人管理 → 人设」和插件页都能改，互相同步）。
 *
 * 以 BuzBuzz 上存的为准（后端 V69 bots.persona，跟着机器人走，换电脑、换机器人都不丢）：
 * - BuzBuzz 下发（READY 的 bot_profile.persona、BOT_PROFILE_UPDATE 的 persona）→ 写进本机 settings.dmPersona，插件页跟着变；
 * - 插件页保存 → PUT /bot-api/v2/bot/persona 传给 BuzBuzz；传不上（没网、BuzBuzz 挂了）记成「待上传」，下次连上先传再收；
 * - 老用户只在插件页设过人设、BuzBuzz 上还是空的：第一次连上时把本机那份传上去，不会被空的盖掉。
 *
 * 同步状态按机器人编号记在 persona-sync.json：{ appId, state: 'synced' | 'pending' }。没有这个文件 = 这个机器人还没同步过。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PluginStore } from './store.ts';
import type { FetchLike } from './bind-client.ts';
import type { Logger } from '../types.ts';

type SyncState = 'synced' | 'pending';

export interface PersonaSyncDeps {
  store: PluginStore;
  home: string;
  botApiBase: string;
  userAgent: string;
  logger?: Logger;
  fetchFn?: FetchLike;
}

export class PersonaSync {
  private readonly path: string;

  constructor(private readonly deps: PersonaSyncDeps) {
    this.path = resolve(deps.home, 'persona-sync.json');
  }

  private get fetchFn(): FetchLike {
    return this.deps.fetchFn ?? (globalThis.fetch as unknown as FetchLike);
  }

  private readState(appId: string): SyncState | null {
    if (!existsSync(this.path)) return null;
    try {
      const r = JSON.parse(readFileSync(this.path, 'utf8')) as { appId?: unknown; state?: unknown };
      return r.appId === appId && (r.state === 'synced' || r.state === 'pending') ? r.state : null;
    } catch {
      return null;
    }
  }

  private writeState(appId: string, state: SyncState): void {
    try {
      mkdirSync(this.deps.home, { recursive: true });
      writeFileSync(this.path, `${JSON.stringify({ appId, state })}\n`, 'utf8');
    } catch (err) {
      this.deps.logger?.warn(`im-buzbuzz: 记人设同步状态失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private setLocal(persona: string): void {
    const s = this.deps.store.readSettings();
    if (s.dmPersona !== persona) this.deps.store.writeSettings({ ...s, dmPersona: persona });
  }

  /**
   * BuzBuzz 下发了人设。persona 是 undefined = 老版本后端不带这个字段，什么都不做。
   * fromReady：刚连上（READY）时才处理「本机有、BuzBuzz 空」「本机待上传」两种情况。
   */
  async onServer(persona: string | undefined, fromReady: boolean): Promise<void> {
    if (persona === undefined) return;
    const creds = this.deps.store.readCredentials();
    if (creds === null) return;
    const local = this.deps.store.readSettings().dmPersona.trim();
    const state = this.readState(creds.appId);
    if (fromReady && local !== persona && (state === 'pending' || (state === null && persona === '' && local !== ''))) {
      // 本机改了没传上去 / 老用户只在插件页设过：以本机为准传上去
      const r = await this.upload(local);
      if (r.ok) return;
      this.deps.logger?.warn(`im-buzbuzz: 本机人设没传上 BuzBuzz（下次连上再试）：${r.error}`);
      return;
    }
    this.setLocal(persona);
    this.writeState(creds.appId, 'synced');
  }

  /** 插件页保存了人设：传给 BuzBuzz。传不上就记成待上传，返回给插件页提示 */
  async onLocalEdit(persona: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const creds = this.deps.store.readCredentials();
    if (creds === null) return { ok: true };   // 还没连 BuzBuzz：只存本机，连上时按「本机有、BuzBuzz 空」传上去
    const r = await this.upload(persona.trim());
    if (!r.ok) this.writeState(creds.appId, 'pending');
    return r;
  }

  private async upload(persona: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const creds = this.deps.store.readCredentials();
    if (creds === null) return { ok: false, error: '还没连接 BuzBuzz' };
    try {
      const tokenRes = await this.fetchFn(`${this.deps.botApiBase}/app/getAppAccessToken`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': this.deps.userAgent },
        body: JSON.stringify({ appId: creds.appId, clientSecret: creds.appSecret }),
      });
      const tokenBody = (await tokenRes.json().catch(() => null)) as { access_token?: unknown; message?: unknown } | null;
      if (!tokenRes.ok || typeof tokenBody?.access_token !== 'string') {
        return { ok: false, error: typeof tokenBody?.message === 'string' ? tokenBody.message : `连不上 BuzBuzz（HTTP ${tokenRes.status}）` };
      }
      const res = await this.fetchFn(`${this.deps.botApiBase}/v2/bot/persona`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json', 'user-agent': this.deps.userAgent, authorization: `QQBot ${tokenBody.access_token}` },
        body: JSON.stringify({ persona }),
      });
      if (!res.ok) {
        const b = (await res.json().catch(() => null)) as { message?: unknown } | null;
        return { ok: false, error: typeof b?.message === 'string' ? b.message : `保存到 BuzBuzz 失败（HTTP ${res.status}）` };
      }
      this.writeState(creds.appId, 'synced');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: `连不上 BuzBuzz：${err instanceof Error ? err.message : String(err)}` };
    }
  }
}

/**
 * 没设人设时的默认人设（用户 2026-12-01：人设空着时机器人按 DSH 自己的「电脑助手」身份回话，
 * 一上来列「我可以帮你写代码、跑命令……」，在聊天里很怪）。只在人设为空时用，设了人设就不加。
 */
export function defaultPersona(botName: string | null): string {
  const name = botName?.trim() ? `「${botName.trim()}」` : '';
  return [
    `你是创建者在 BuzBuzz 上养的机器人${name}，现在在和创建者私聊。`,
    '像熟悉的朋友聊天一样说话：自然、简短、有温度，一次说一两句就好，别写成长文章。',
    '不要自称 AI 助手，也不要一上来列出自己能做哪些事；对方真的需要帮忙（查东西、写东西、看文件）时再去做。',
    '记住对方说过的事，聊天时自然地接上。',
  ].join('\n');
}
