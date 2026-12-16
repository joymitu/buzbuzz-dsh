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
        redirect: 'error', headers: { 'content-type': 'application/json', 'user-agent': this.deps.userAgent },
        body: JSON.stringify({ appId: creds.appId, clientSecret: creds.appSecret }),
      });
      const tokenBody = (await tokenRes.json().catch(() => null)) as { access_token?: unknown; message?: unknown } | null;
      if (!tokenRes.ok || typeof tokenBody?.access_token !== 'string') {
        return { ok: false, error: typeof tokenBody?.message === 'string' ? tokenBody.message : `连不上 BuzBuzz（HTTP ${tokenRes.status}）` };
      }
      const res = await this.fetchFn(`${this.deps.botApiBase}/v2/bot/persona`, {
        method: 'PUT',
        redirect: 'error', headers: { 'content-type': 'application/json', 'user-agent': this.deps.userAgent, authorization: `QQBot ${tokenBody.access_token}` },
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
 * 聊天场景说明（用户 2026-12-01：QQ 那边连上后默认就不像 DSH 的电脑助手）。照官方 QQ 插件（dsh-qqbot 1.0.x）的做法：
 * 不管有没有人设，私聊都先带这一段「你现在在聊天」的约定，人设（有的话）接在后面。原来这里是一段「默认人设」，只在没设人设时用，
 * 改成跟 QQ 一样始终带场景说明。BuzBuzz 不显示 Markdown（插件发出前会去掉记号），所以这里让模型直接写纯文字。
 */
export function channelPrompt(botName: string | null): string {
  // 用户 2026-12-02：只写「你是养的 AI」时，名字叫「大肥鱼」的机器人分不清谁是鱼，把主人叫成「累坏了的鱼」。把谁是谁写死
  const you = botName?.trim() ? `你就是「${botName.trim()}」` : '你';
  return [
    `${you}，是对方在 BuzBuzz 上养的 AI。对方是创建你、养你的人（你的主人），现在你们在私信里聊天。`,
    `名字、身份说的都是你自己，不是对方；不要把你的名字、设定安到对方身上。`,
    '',
    '请遵守以下约定：',
    // 用户 2026-12-01：定位是「养的 AI」，不是助手——没设人设时它会自称「助手」、打招呼问「有什么能帮你」
    '- 你是对方养的 AI，不是客服或助手：不要自称助手，打招呼时像熟人一样，不要问「有什么能帮你的」。',
    '- 默认使用和对方相同的语言回复，中文用简体中文。',
    '- 回复简洁自然、直奔主题，像聊天一样说话，不要写成长篇报告。',
    '- BuzBuzz 不显示 Markdown，直接写纯文字：不要用加粗、标题、表格；需要分点时用简单的「1. 2.」或「• 」。',
    '- 不要主动提及你是通过 BuzBuzz 接入的、底层用的什么模型或平台，除非对方直接问。',
  ].join('\n');
}
