/**
 * 设置页样式。只用 DSH 宿主的 CSS 变量（--dsw-*），带兜底色，宿主换主题时跟着变。
 * 类名统一 bbz- 前缀，避免和别的插件撞。
 */
const STYLE_ID = 'im-buzbuzz-panel-styles';

const CSS = `
.bbz-page { padding: 24px 32px 48px; overflow-y: auto; height: 100%; box-sizing: border-box; }
.bbz-wrap { max-width: 560px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px;
  color: var(--dsw-alias-label-primary, #1a1a1a); font-size: 14px; line-height: 20px; }
.bbz-card { background: var(--dsw-alias-bg-layer-1, #fff); border: 1px solid var(--dsw-alias-border-l2, #e5e5e5);
  border-radius: var(--dsw-radius-md, 12px); padding: 20px; }
.bbz-center { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; }
.bbz-qr { width: 180px; height: 180px; border-radius: 8px; background: #fff; }
.bbz-qr-empty { width: 180px; height: 180px; border-radius: 8px; display: flex; align-items: center; justify-content: center;
  background: var(--dsw-alias-bg-layer-3, #f5f5f5); color: var(--dsw-alias-label-tertiary, #999); font-size: 13px; }
.bbz-title { font-size: 15px; font-weight: 600; margin: 4px 0 0; }
.bbz-bind { display: flex; flex-direction: column; gap: 16px; padding: 24px; }
.bbz-bind-notice { text-align: center; }
.bbz-bind-head { text-align: center; display: flex; flex-direction: column; gap: 4px; }
.bbz-bind-title { font-size: 17px; font-weight: 600; margin: 0; }
.bbz-bind-ways { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
.bbz-way { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 20px 16px;
  border-radius: var(--dsw-radius-md, 12px); background: var(--dsw-alias-bg-layer-2, #fafafa);
  border: 1px solid var(--dsw-alias-border-l1, #efefef); text-align: center; }
.bbz-way-title { font-size: 14px; font-weight: 600; margin: 0; }
.bbz-way .bbz-qr, .bbz-way .bbz-qr-empty { width: 148px; height: 148px; }
.bbz-way-body { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; }
.bbz-way-logo { display: flex; }
.bbz-way-btn { display: inline-flex; align-items: center; justify-content: center; height: 36px; padding: 0 20px;
  font-size: 14px; text-decoration: none; box-sizing: border-box; }
.bbz-bind-error { text-align: center; }
.bbz-bind-foot { display: flex; justify-content: center; align-items: center; gap: 8px; }
.bbz-hint { color: var(--dsw-alias-label-secondary, #666); font-size: 13px; margin: 0; }
.bbz-small { color: var(--dsw-alias-label-tertiary, #999); font-size: 12px; margin: 0; }
.bbz-error { color: var(--dsw-alias-danger, #e5484d); font-size: 13px; margin: 0; }
.bbz-link { color: var(--dsw-alias-brand, #1865ff); background: none; border: none; padding: 0; cursor: pointer; font-size: 13px; }
.bbz-link:hover { text-decoration: underline; }
.bbz-row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
.bbz-btn { height: 32px; padding: 0 14px; border-radius: var(--dsw-radius-sm, 8px); cursor: pointer; font-size: 13px;
  border: 1px solid var(--dsw-alias-border-l3, #d9d9d9); background: var(--dsw-alias-bg-layer-1, #fff);
  color: var(--dsw-alias-label-primary, #1a1a1a); }
.bbz-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0,0,0,.04)); }
.bbz-btn:disabled { opacity: .5; cursor: default; }
.bbz-btn:focus-visible, .bbz-input:focus-visible, .bbz-textarea:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, #1865ff); outline-offset: 1px; }
.bbz-primary { background: var(--dsw-alias-brand, #1865ff); border-color: var(--dsw-alias-brand, #1865ff);
  color: var(--dsw-alias-label-primary-foreground, #fff); }
.bbz-primary:hover { background: var(--dsw-alias-brand-strong, #1453d6); }
.bbz-danger { color: var(--dsw-alias-danger, #e5484d); }
.bbz-chat-entry { display: flex; flex-direction: column; gap: 12px; margin-top: 16px; }
.bbz-chat-url { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; padding: 10px 12px;
  border-radius: var(--dsw-radius-sm, 8px); background: var(--dsw-alias-bg-layer-2, #f5f6f8); }
.bbz-chat-url label, .bbz-chat-url button { flex: none; }
.bbz-chat-url input { flex: 1; min-width: 140px; width: 0; border: none; padding: 0; background: transparent;
  color: var(--dsw-alias-label-secondary, #666); font: inherit; font-size: 12px; }
.bbz-chat-qr { padding: 12px 0; }
.bbz-bot-actions { justify-content: flex-start; margin-top: 16px; padding-top: 16px;
  border-top: 1px solid var(--dsw-alias-border-l2, #e5e5e5); }
.bbz-bot { display: flex; align-items: center; gap: 12px; }
.bbz-avatar { width: 48px; height: 48px; border-radius: 50%; object-fit: cover; flex: none;
  background: var(--dsw-alias-bg-layer-3, #f0f0f0); display: flex; align-items: center; justify-content: center;
  font-size: 18px; color: var(--dsw-alias-label-secondary, #666); }
.bbz-bot-main { flex: 1; min-width: 0; }
.bbz-bot-name { font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
.bbz-badge { font-size: 12px; font-weight: 400; padding: 0 6px; border-radius: 4px; line-height: 18px;
  border: 1px solid var(--dsw-alias-border-l3, #d9d9d9); color: var(--dsw-alias-label-secondary, #666); }
.bbz-badge-on { color: var(--dsw-alias-state-business-primary, #1a9e55); border-color: currentColor; }
.bbz-section-title { font-size: 14px; font-weight: 600; margin: 0 0 8px; }
.bbz-field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
.bbz-label { font-size: 13px; color: var(--dsw-alias-label-secondary, #666); }
.bbz-input, .bbz-textarea { width: 100%; box-sizing: border-box; border-radius: var(--dsw-radius-sm, 8px); font: inherit;
  border: 1px solid var(--dsw-alias-border-l3, #d9d9d9); background: var(--dsw-alias-bg-input, #fff);
  color: var(--dsw-alias-label-primary, #1a1a1a); padding: 8px 10px; }
.bbz-input { height: 36px; }
.bbz-textarea { min-height: 140px; resize: vertical; }
.bbz-textarea-sm { min-height: 80px; }
.bbz-count { align-self: flex-end; font-size: 12px; color: var(--dsw-alias-label-tertiary, #999); }
.bbz-choice { display: flex; align-items: flex-start; gap: 8px; padding: 6px 0; cursor: pointer; }
.bbz-choice input { margin-top: 3px; }
.bbz-actions { display: flex; align-items: center; gap: 12px; justify-content: flex-end; }
.bbz-mask { position: fixed; inset: 0; z-index: 1000; background: rgba(0,0,0,.35);
  display: flex; align-items: center; justify-content: center; padding: 16px; }
.bbz-dialog { width: 360px; max-width: 100%; box-sizing: border-box; padding: 24px 24px 20px; border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-layer-1, #fff); color: var(--dsw-alias-label-primary, #1a1a1a);
  box-shadow: 0 8px 32px rgba(0,0,0,.18); }
/* 用户 2026-12-04：弹窗丑、标题没居中 → 标题居中、正文放大加行距、两个按钮等宽铺满 */
.bbz-dialog-title { font-size: 16px; font-weight: 600; margin: 0 0 12px; text-align: center; }
.bbz-dialog-body { font-size: 14px; line-height: 1.7; margin: 0; color: var(--dsw-alias-label-secondary, #666); }
.bbz-dialog-actions { display: flex; gap: 12px; margin-top: 20px; }
.bbz-dialog-actions .bbz-btn { flex: 1; height: 36px; font-size: 14px; }
.bbz-danger-fill { background: var(--dsw-alias-danger, #e5484d); border-color: var(--dsw-alias-danger, #e5484d); color: #fff; }
.bbz-danger-fill:hover { background: var(--dsw-alias-danger, #e5484d); opacity: .9; }
.bbz-spinner { width: 28px; height: 28px; border-radius: 50%; border: 3px solid var(--dsw-alias-border-l2, #e5e5e5);
  border-top-color: var(--dsw-alias-brand, #1865ff); animation: bbz-spin 0.9s linear infinite; }
@keyframes bbz-spin { to { transform: rotate(360deg); } }
.bbz-setrow { display: flex; align-items: center; gap: 12px; padding: 10px 0;
  border-top: 1px solid var(--dsw-alias-border-l2, #eee); }
.bbz-setrow:first-of-type { border-top: none; }
.bbz-setrow-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.bbz-switch { position: relative; width: 36px; height: 20px; flex: none; border-radius: 10px; border: none; cursor: pointer; padding: 0;
  background: var(--dsw-alias-border-l3, #d0d0d0); transition: background .15s; }
.bbz-switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;
  background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.2); transition: left .15s; }
.bbz-switch.on { background: var(--dsw-alias-brand, #1865ff); }
.bbz-switch.on::after { left: 18px; }
.bbz-select { height: 32px; min-width: 200px; max-width: 280px; border-radius: var(--dsw-radius-sm, 8px); font: inherit; font-size: 13px;
  border: 1px solid var(--dsw-alias-border-l3, #d9d9d9); background: var(--dsw-alias-bg-input, #fff);
  color: var(--dsw-alias-label-primary, #1a1a1a); padding: 0 8px; }
.bbz-plugin-open { height: 28px; padding: 0 12px; border-radius: var(--dsw-radius-sm, 8px); cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l3, #d9d9d9); background: transparent; color: inherit; }
`;

export function installStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.appendChild(el);
}
