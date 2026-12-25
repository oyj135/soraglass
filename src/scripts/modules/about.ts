import { onPageDispose, pageFrame, pageOn, pageSignal } from './lifecycle';

const mounted = new WeakSet<HTMLElement>();
const chapterKeys = ['about', 'work', 'life'] as const;
type ChapterKey = typeof chapterKeys[number];
interface Chapter { key: ChapterKey; button: HTMLButtonElement; panel: HTMLElement; }

function saveAttributes(element: HTMLElement, names: string[]): () => void {
  const saved = names.map(name => [name, element.getAttribute(name)] as const);
  return () => {
    saved.forEach(([name, value]) => {
      if (value === null) element.removeAttribute(name);
      else element.setAttribute(name, value);
    });
  };
}

export function initAbout(root: HTMLElement): void {
  if (mounted.has(root)) return;
  const tablist = root.querySelector<HTMLElement>('[data-sg-about-tabs]');
  if (!tablist) return;
  const chapters: Chapter[] = [];
  for (const key of chapterKeys) {
    const button = tablist.querySelector<HTMLButtonElement>(`[data-sg-about-tab="${key}"]`);
    const panel = root.querySelector<HTMLElement>(`[data-sg-about-panel="${key}"]`);
    if (!button || !panel) return;
    chapters.push({ key, button, panel });
  }

  const signal = pageSignal();
  const body = document.body;
  const hadPageClass = body.classList.contains('sg-about-room-active');
  const hadContactClass = body.classList.contains('sg-about-contact-open');
  const restore = [
    saveAttributes(root, ['data-sg-about-enhanced', 'data-sg-about-chapter']),
    saveAttributes(tablist, ['hidden', 'role', 'aria-orientation']),
  ];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = root.querySelector<HTMLDialogElement>('[data-sg-about-contact]');
  const contactContent = root.querySelector<HTMLElement>('[data-sg-about-contact-content]');
  let contactAnchor: Comment | null = null;
  let opener: HTMLElement | null = null;
  let selectedIndex = 0;
  mounted.add(root);

  onPageDispose(() => {
    opener = null;
    if (dialog?.open) dialog.close();
    if (contactAnchor && contactContent) contactAnchor.replaceWith(contactContent);
    restore.reverse().forEach(reset => reset());
    body.classList.toggle('sg-about-room-active', hadPageClass);
    body.classList.toggle('sg-about-contact-open', hadContactClass);
    mounted.delete(root);
  });

  function locationChapter(): ChapterKey {
    const url = new URL(window.location.href);
    let hash = url.hash.slice(1);
    try { hash = decodeURIComponent(hash); } catch { /* Keep malformed hashes readable. */ }
    const aliases: Record<string, ChapterKey> = {
      about: 'about', work: 'work', life: 'life',
      'sg-about-panel-about': 'about', 'sg-about-panel-work': 'work', 'sg-about-panel-life': 'life',
      'about-profile': 'about', 'about-activity': 'work', 'about-projects': 'work',
      'about-facts': 'life', 'about-now': 'life',
    };
    if (Object.prototype.hasOwnProperty.call(aliases, hash)) return aliases[hash];
    const target = document.getElementById(hash);
    const containingChapter = chapters.find(chapter => target && chapter.panel.contains(target));
    if (containingChapter) return containingChapter.key;
    const query = url.searchParams.get('tab') || '';
    if (query === 'research' || query === 'activity') return 'work';
    return chapterKeys.find(key => key === query) || 'about';
  }

  function activate(index: number, focus: boolean, updateUrl: boolean, scroll: boolean): void {
    const nextIndex = (index + chapters.length) % chapters.length;
    const changed = selectedIndex !== nextIndex;
    selectedIndex = nextIndex;
    chapters.forEach((chapter, chapterIndex) => {
      const selected = chapterIndex === selectedIndex;
      chapter.button.setAttribute('aria-selected', String(selected));
      chapter.button.tabIndex = selected ? 0 : -1;
      chapter.panel.hidden = !selected;
    });
    const chapter = chapters[selectedIndex];
    root.dataset.sgAboutChapter = chapter.key;
    if (focus) chapter.button.focus({ preventScroll: true });
    if (updateUrl) {
      const url = new URL(window.location.href);
      url.hash = chapter.key;
      try { window.history.replaceState(window.history.state, '', url); } catch { /* History quotas must not block chapter selection. */ }
    }
    pageFrame(() => {
      if (changed && scroll) {
        const top = Math.max(0, window.scrollY + root.getBoundingClientRect().top);
        window.scrollTo({ top, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      }
      window.dispatchEvent(new Event('resize'));
    });
  }

  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-orientation', 'horizontal');
  chapters.forEach((chapter, index) => {
    restore.push(saveAttributes(chapter.button, ['role', 'aria-controls', 'aria-selected', 'tabindex']));
    restore.push(saveAttributes(chapter.panel, ['role', 'aria-labelledby', 'tabindex', 'hidden']));
    chapter.button.setAttribute('role', 'tab');
    chapter.button.setAttribute('aria-controls', chapter.panel.id);
    chapter.panel.setAttribute('role', 'tabpanel');
    chapter.panel.setAttribute('aria-labelledby', chapter.button.id);
    chapter.panel.tabIndex = 0;
    pageOn(chapter.button, 'click', () => activate(index, true, true, true));
  });
  pageOn(tablist, 'keydown', event => {
    const index = chapters.findIndex(chapter => chapter.button === document.activeElement);
    if (index < 0) return;
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowRight': case 'ArrowDown': nextIndex = index + 1; break;
      case 'ArrowLeft': case 'ArrowUp': nextIndex = index - 1; break;
      case 'Home': nextIndex = 0; break;
      case 'End': nextIndex = chapters.length - 1; break;
      default: return;
    }
    event.preventDefault();
    activate(nextIndex, true, true, true);
  });
  pageOn(window, 'hashchange', () => {
    const index = chapters.findIndex(chapter => chapter.key === locationChapter());
    const active = document.activeElement;
    const focus = active instanceof HTMLElement && chapters[selectedIndex].panel.contains(active);
    activate(index, focus, false, false);
  });
  activate(chapters.findIndex(chapter => chapter.key === locationChapter()), false, false, false);
  root.dataset.sgAboutEnhanced = 'true';
  body.classList.add('sg-about-room-active');
  tablist.hidden = false;

  const contactButtons = root.querySelectorAll<HTMLButtonElement>('[data-sg-about-contact-open]');
  if (!dialog || typeof dialog.showModal !== 'function' || !contactContent || !contactButtons.length) return;
  contactAnchor = document.createComment('About contact content');
  contactContent.before(contactAnchor);
  dialog.append(contactContent);
  const inline = root.querySelector<HTMLElement>('[data-sg-about-contact-inline]');
  if (inline && inline !== contactContent && !dialog.contains(inline)) {
    restore.push(saveAttributes(inline, ['hidden']));
    inline.hidden = true;
  }
  contactButtons.forEach(button => {
    restore.push(saveAttributes(button, ['hidden', 'aria-controls', 'aria-haspopup']));
    button.hidden = false;
    button.setAttribute('aria-controls', dialog.id);
    button.setAttribute('aria-haspopup', 'dialog');
    pageOn(button, 'click', () => {
      if (signal.aborted || !dialog.isConnected || dialog.open) return;
      opener = button;
      dialog.showModal();
      body.classList.add('sg-about-contact-open');
    });
  });
  root.querySelectorAll<HTMLElement>('[data-sg-about-contact-close]').forEach(button => {
    restore.push(saveAttributes(button, ['hidden']));
    button.hidden = false;
    pageOn(button, 'click', () => { if (dialog.open) dialog.close(); });
  });
  pageOn(dialog, 'close', () => {
    if (dialog.open) return;
    body.classList.toggle('sg-about-contact-open', hadContactClass);
    if (!signal.aborted && opener?.isConnected && !opener.closest('[hidden]')) opener.focus({ preventScroll: true });
    opener = null;
  });
  pageOn(dialog, 'click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}
