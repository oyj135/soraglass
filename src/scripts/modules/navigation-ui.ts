import { pageOn,pageFrame,onPageDispose } from './lifecycle';

/* 原生模态负责隔离全部背景控件，关闭后回到触发入口。 */
let sheetOpener: HTMLElement | null = null;

function setSheet(open: boolean): void {
  const sheet = document.querySelector<HTMLDialogElement>('[data-sg-sheet]');
  if (!sheet) return;
  if (open) {
    if (sheet.open) return;
    sheetOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    sheet.inert = false;
    sheet.classList.add('is-open');
    sheet.showModal();
  } else {
    const wasOpen = sheet.open;
    sheet.classList.remove('is-open');
    if (wasOpen) sheet.close();
    sheet.inert = true;
    if (sheetOpener?.isConnected) sheetOpener.focus({ preventScroll: true });
    sheetOpener = null;
  }
  document.documentElement.classList.toggle('sg-lock', open);
  document.querySelectorAll('[data-sg-sheet-open]').forEach(button => {
    button.setAttribute('aria-expanded', String(open));
  });
}

function closeGroups(except?: HTMLElement): void {
  document.querySelectorAll<HTMLElement>('[data-sg-nav-group]').forEach(group => {
    if (group === except) return;
    group.classList.remove('is-open');
    group.querySelector('button')?.setAttribute('aria-expanded', 'false');
  });
}

function openGroup(group: HTMLElement): void {
  closeGroups(group);
  group.classList.add('is-open');
  group.querySelector('button')?.setAttribute('aria-expanded', 'true');
}

function closeGroupIfInactive(group: HTMLElement): void {
  if (group.matches(':hover') || group.contains(document.activeElement)) return;
  group.classList.remove('is-open');
  group.querySelector('button')?.setAttribute('aria-expanded', 'false');
}

export function closeNavigationUI(): void {
  setSheet(false);
  closeGroups();
}

export function initNav(): void {
  const nav = document.querySelector<HTMLElement>('[data-sg-nav]');
  const sheet = document.querySelector<HTMLDialogElement>('[data-sg-sheet]');
  /* 保留兼容挂点，但页名不再替换主导航。初始化也清理历史/PJAX 状态。 */
  const pageName = document.querySelector<HTMLElement>('[data-sg-nav-page]');
  if (pageName) pageName.hidden = true;
  setSheet(false);
  document.querySelectorAll<HTMLElement>('.sg-sheet-panel > :not(.sg-divider)').forEach((item, index) => {
    item.style.setProperty('--sg-sheet-order', String(Math.min(index, 6)));
  });
  document.querySelectorAll<HTMLElement>('[data-sg-sheet-group]').forEach(group => {
    const button = group.querySelector<HTMLButtonElement>('.sg-sheet-group-toggle');
    const body = group.querySelector<HTMLElement>('.sg-sheet-group-body');
    if (!button || !body) return;
    const setOpen = (open: boolean): void => {
      if (!open && body.contains(document.activeElement)) button.focus({ preventScroll: true });
      group.classList.toggle('is-open', open);
      button.setAttribute('aria-expanded', String(open));
      body.inert = !open;
      body.setAttribute('aria-hidden', String(!open));
    };
    setOpen(button.getAttribute('aria-expanded') === 'true');
    pageOn(button, 'click', () => setOpen(button.getAttribute('aria-expanded') !== 'true'));
  });
  document.querySelectorAll<HTMLElement>('[data-sg-sheet-open]').forEach(button => {
    pageOn(button, 'click', () => setSheet(!sheet?.open));
  });
  document.querySelectorAll<HTMLElement>('[data-sg-sheet-close]').forEach(button => {
    pageOn(button, 'click', () => setSheet(false));
  });
  sheet && pageOn(sheet, 'click', event => {
    if (event.target === sheet) setSheet(false);
  });
  sheet && pageOn(sheet, 'cancel', event => {
    event.preventDefault();
    setSheet(false);
  });
  sheet && pageOn(sheet, 'close', () => {
    if (!sheet.open) setSheet(false);
  });
  const desktop = window.matchMedia('(min-width: 1024px)');
  pageOn(desktop, 'change', () => { if (desktop.matches) setSheet(false); });
  onPageDispose(() => setSheet(false));
  pageOn(document, 'keydown', event => {
    if (event.key !== 'Escape') return;
    const activeGroup = document.activeElement instanceof Element
      ? document.activeElement.closest<HTMLElement>('[data-sg-nav-group]')
      : null;
    const restoreGroupFocus = !!activeGroup && activeGroup.classList.contains('is-open');
    closeNavigationUI();
    if (restoreGroupFocus) {
      const button = activeGroup?.querySelector('button');
      button?.focus({ preventScroll: true });
      closeGroups();
    }
  });
  if (!nav) return;
  let ticking = false;
  const sync = (): void => {
    nav.classList.remove('is-hidden');
    nav.classList.toggle('is-scrolled', window.scrollY > 16);
    ticking = false;
  };
  pageOn(window, 'scroll', () => {
    if (ticking) return;
    ticking = true;
    pageFrame(sync);
  }, { passive: true });
  sync();
}

export function initNavMore(): void {
  const groups = document.querySelectorAll<HTMLElement>('[data-sg-nav-group]');
  if (!groups.length) return;
  groups.forEach(group => {
    const button = group.querySelector<HTMLButtonElement>('.sg-nav-group-btn');
    if (!button) return;
    let pointerActivation = false;
    pageOn(group, 'pointerenter', event => {
      if (event.pointerType !== 'touch' && window.matchMedia('(hover: hover)').matches) openGroup(group);
    });
    pageOn(group, 'pointerleave', () => closeGroupIfInactive(group));
    pageOn(button, 'pointerdown', () => { pointerActivation = true; });
    pageOn(button, 'pointercancel', () => { pointerActivation = false; });
    pageOn(group, 'focusin', () => { if (!pointerActivation) openGroup(group); });
    pageOn(group, 'focusout', event => {
      const next = event.relatedTarget;
      if (!(next instanceof Node) || !group.contains(next)) closeGroupIfInactive(group);
    });
    pageOn(button, 'click', event => {
      event.stopPropagation();
      const open = !group.classList.contains('is-open');
      pointerActivation = false;
      if (open) openGroup(group);
      else if (!group.matches(':hover')) {
        group.classList.remove('is-open');
        button.setAttribute('aria-expanded', 'false');
      }
    });
  });
  pageOn(document, 'click', event => {
    if (!(event.target instanceof Element) || !event.target.closest('[data-sg-nav-group]')) closeGroups();
  });
}
