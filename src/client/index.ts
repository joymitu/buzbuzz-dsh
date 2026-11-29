/**
 * im-buzbuzz 浏览器半边：把 BuzBuzz 插件页放进 DSH 的三个位置
 *
 * 1. 设置页栏目（settings.section）
 * 2. 左边栏入口 + 主面板（sidebar.panellist + main）
 * 3. 插件详情页的「设置」按钮（plugins.detail.actions），点了打开主面板
 *
 * 运行时只依赖 react（宿主提供）。宿主的位置名（settings.section、sidebar.panellist、main）是 DSH 升级时
 * 最可能变的部分，所以每个位置都先看服务在不在，不在就跳过，不让整个插件报错。
 */
import type { Context } from '@deepseek-ai/cordis';
import { createElement as h, type ReactNode } from 'react';
import { BuzBuzzLogo } from './logo.ts';
import { BuzBuzzPanel } from './page.ts';
import { installStyles } from './styles.ts';

export const name = 'im-buzbuzz-client';
export const inject = ['slots'];

/** 本插件包名（插件详情页按它匹配，只在自己的详情页显示按钮） */
const PACKAGE_NAME = 'dsh-buzbuzz';
/** 主面板 id（左边栏入口和 main 席位共用） */
const MAIN_PANEL_ID = 'im-buzbuzz';

interface SlotsLike {
  inject(slotName: string, register: () => (() => void)): () => void;
  register(spec: Record<string, unknown>, component: unknown): () => void;
}

function SettingsSection(): ReactNode {
  return h(BuzBuzzPanel);
}

function MainPage(): ReactNode {
  return h('div', { className: 'bbz-page' }, h(BuzBuzzPanel));
}

function OpenAction({ subject, packageName, onOpen }: {
  subject?: { kind?: string; pkg?: { name?: string }; row?: { moduleName?: string } };
  packageName: string;
  onOpen: () => void;
}): ReactNode {
  if (subject?.kind !== 'bundle' && subject?.kind !== 'row') return null;
  if (subject.pkg?.name !== packageName) return null;
  if (subject.kind === 'row' && subject.row?.moduleName !== packageName) return null;
  return h('button', { type: 'button', className: 'bbz-plugin-open', onClick: onOpen }, '设置');
}

export function apply(ctx: Context): void {
  installStyles();
  const slots = (ctx as unknown as { slots?: SlotsLike }).slots;
  const disposers: Array<() => void> = [];

  // 1. 设置页栏目
  if (slots !== undefined) {
    disposers.push(slots.inject('settings.section', () => slots.register(
      { name: 'settings.section', id: 'buzbuzz', order: 7, label: 'BuzBuzz' },
      SettingsSection,
    )));
  }

  // 2、3. 左边栏入口、主面板、插件详情按钮（都要 layout 服务）
  const ctxInject = (ctx as unknown as {
    inject?: (deps: readonly string[], callback: (pageCtx: Context) => (() => void) | undefined) => unknown;
  }).inject;
  if (typeof ctxInject === 'function') {
    void ctxInject.call(ctx, ['layout'], (pageCtx: Context) => {
      const pageSlots = (pageCtx as unknown as { slots?: SlotsLike }).slots;
      const layout = (pageCtx as unknown as { layout?: { selectPanel(panelId: string | null): void } }).layout;
      if (pageSlots === undefined || layout === undefined) return undefined;
      const stopMain = pageSlots.inject('main', () => pageSlots.register(
        { name: 'main', key: MAIN_PANEL_ID },
        MainPage,
      ));
      const stopActions = pageSlots.inject('plugins.detail.actions', () => pageSlots.register(
        {
          name: 'plugins.detail.actions', id: 'im-buzbuzz-open', order: 20,
          inject: () => ({ packageName: PACKAGE_NAME, onOpen: () => layout.selectPanel(MAIN_PANEL_ID) }),
        },
        OpenAction,
      ));
      const stopSidebar = pageSlots.inject('sidebar.panellist', () => pageSlots.register(
        { name: 'sidebar.panellist', id: MAIN_PANEL_ID, order: 10, label: 'BuzBuzz' },
        BuzBuzzLogo,
      ));
      return () => { stopActions(); stopSidebar(); stopMain(); };
    });
  }

  (ctx as unknown as { effect(fn: () => () => void, name?: string): void }).effect(() => () => {
    for (const dispose of disposers.reverse()) dispose();
  }, 'im-buzbuzz-client.slots');
}
