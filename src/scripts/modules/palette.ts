import { pageOn } from './lifecycle';

/**
 * 前台配色小组件（2026-12-22，参考 Fomalhaut 预设配色，不做自定义取色）。
 * DOM 契约（partials/rightside.php）：
 *   [data-sg-palette-picker]  按钮与浮层外壳
 *   [data-sg-palette-toggle]  开合按钮
 *   [data-sg-palette-panel]   浮层
 *   [data-sg-palette-option]  选项，值即 <html data-sg-palette> 的键（lib/config.php sg_palettes()）
 * 首帧由 header.php 内联脚本按 localStorage 的 sg-palette 写好 <html> 属性，这里只负责切换与存储。
 * 按钮组随 PJAX 整体替换，每次 mount 都从 <html> 重新同步选中态。
 */
const PALETTE_KEY = 'sg-palette';

export function initPalette(): void {
  const picker = document.querySelector<HTMLElement>('[data-sg-palette-picker]');
  const toggle = picker?.querySelector<HTMLButtonElement>('[data-sg-palette-toggle]');
  const panel = picker?.querySelector<HTMLElement>('[data-sg-palette-panel]');
  if (!picker || !toggle || !panel) return;

  const root = document.documentElement;
  const options = [...panel.querySelectorAll<HTMLButtonElement>('[data-sg-palette-option]')];
  const keys = options.map(option => option.dataset.sgPaletteOption ?? '');

  const sync = (): void => {
    const current = root.dataset.sgPalette ?? '';
    const active = keys.includes(current) ? current : keys[0];
    options.forEach(option => option.setAttribute('aria-pressed', String(option.dataset.sgPaletteOption === active)));
  };

  const setOpen = (open: boolean, restoreFocus = false): void => {
    if (open === !panel.hidden) return;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.classList.toggle('is-active', open);
    if (open) {
      (options.find(option => option.getAttribute('aria-pressed') === 'true') ?? options[0])?.focus({ preventScroll: true });
    } else if (restoreFocus) {
      toggle.focus({ preventScroll: true });
    }
  };

  const apply = (name: string): void => {
    root.dataset.sgPalette = name;
    // header.php 的首帧脚本读取裸字符串；存储不可用时本次浏览仍生效。
    try { localStorage.setItem(PALETTE_KEY, name); } catch { /* 隐私模式 */ }
    sync();
  };

  sync();
  pageOn(toggle, 'click', () => setOpen(panel.hidden));
  options.forEach(option => pageOn(option, 'click', () => apply(option.dataset.sgPaletteOption ?? keys[0])));

  // 浮层内的 Esc 只收起浮层，不连带收起整组按钮；焦点回到配色按钮。
  pageOn(picker, 'keydown', (event) => {
    if (event.key !== 'Escape' || panel.hidden) return;
    event.stopPropagation();
    setOpen(false, true);
  });
  pageOn(picker, 'focusout', (event) => {
    const next = event.relatedTarget;
    if (next instanceof Node && !picker.contains(next)) setOpen(false);
  });
  pageOn(document, 'keydown', (event) => {
    if (event.key === 'Escape') setOpen(false);
  });
  pageOn(document, 'click', (event) => {
    if (!(event.target instanceof Node) || !picker.contains(event.target)) setOpen(false);
  });
  // 齿轮按钮自己 stopPropagation，document 收不到它的点击，单独挂一次。
  const config = document.querySelector<HTMLButtonElement>('[data-sg-rightside-config]');
  if (config) pageOn(config, 'click', () => setOpen(false));
}
