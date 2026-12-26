import { pageOn, pageSignal } from './lifecycle';

export function initEffectsLab(root: HTMLElement): void {
  const group = root.querySelector<HTMLElement>('[data-effects-filters]');
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-effect-filter]')];
  const cards = [...root.querySelectorAll<HTMLElement>('[data-effect-card]')];
  const count = root.querySelector<HTMLElement>('[data-effect-count]');
  if (!group || !cards.length || !count) return;
  const effectCount = count;
  const categories = root.querySelector<HTMLElement>('[data-effect-categories]');
  const categoryButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-effect-category-filter]')];
  const search = root.querySelector<HTMLInputElement>('[data-effect-search]');
  const searchWrap = root.querySelector<HTMLElement>('[data-effect-search-wrap]');
  const empty = root.querySelector<HTMLElement>('[data-effect-empty]');
  const signal = pageSignal();
  const entries = cards.map(card => ({
    card,
    tags: (card.dataset.effectTags || '').split(/\s+/),
    text: [
      card.querySelector('h3')?.textContent,
      card.querySelector('[data-effect-description]')?.textContent,
      card.querySelector('[data-effect-category-title]')?.textContent,
      card.querySelector('.sg-effects-lab__card-head > span')?.textContent,
      card.dataset.effectTags,
    ].join(' ').normalize('NFKC').toLowerCase(),
  }));
  let selectedTag = 'all';
  let selectedCategory = 'all';

  function filterEffects(): void {
    const keywords = (search?.value || '').normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean);
    let visibleCount = 0;
    for (const { card, tags, text } of entries) {
      const visible = (selectedTag === 'all' || tags.includes(selectedTag))
        && (selectedCategory === 'all' || card.dataset.effectCategory === selectedCategory)
        && keywords.every(keyword => text.includes(keyword));
      card.hidden = !visible;
      if (visible) visibleCount += 1;
    }
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.effectFilter === selectedTag));
    for (const button of categoryButtons) button.setAttribute('aria-pressed', String(button.dataset.effectCategoryFilter === selectedCategory));
    effectCount.textContent = '显示 ' + visibleCount + ' 个效果';
    if (empty) empty.hidden = visibleCount > 0;
  }

  async function copyEffect(button: HTMLButtonElement): Promise<void> {
    const card = button.closest<HTMLElement>('[data-effect-card]');
    const code = card?.querySelector<HTMLElement>('[data-effect-source]');
    const status = card?.querySelector<HTMLElement>('[data-effect-copy-status]');
    if (!code || !status) return;
    const source = code.textContent || '';
    button.disabled = true;
    status.textContent = '';
    let copied = false;
    try {
      await navigator.clipboard.writeText(source);
      copied = true;
    } catch {
      if (signal.aborted) return;
      // Keep the existing article-copy fallback for HTTP and denied permissions.
      const focus = document.activeElement;
      const area = document.createElement('textarea');
      area.value = source;
      area.readOnly = true;
      area.style.cssText = 'position:fixed;opacity:0;inset:0;pointer-events:none';
      document.body.appendChild(area);
      area.select();
      try { copied = document.execCommand('copy'); } catch { copied = false; }
      area.remove();
      if (focus instanceof HTMLElement) focus.focus({ preventScroll: true });
    }
    if (signal.aborted) return;
    button.disabled = false;
    if (!copied) {
      const details = card?.querySelector<HTMLDetailsElement>('details');
      if (details) details.open = true;
      code.closest<HTMLElement>('pre')?.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    status.textContent = copied ? '已复制' : '复制未完成，源码已选中，可手动复制。';
  }

  pageOn(group, 'click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('[data-effect-filter]');
    if (!button || !group.contains(button)) return;
    selectedTag = button.dataset.effectFilter || 'all';
    filterEffects();
  });
  if (categories) pageOn(categories, 'click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('[data-effect-category-filter]');
    if (!button || !categories.contains(button)) return;
    selectedCategory = button.dataset.effectCategoryFilter || 'all';
    filterEffects();
  });
  if (search) pageOn(search, 'input', filterEffects);
  pageOn(root, 'click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('[data-effect-copy]');
    if (button && root.contains(button) && !button.disabled) void copyEffect(button);
  });
  group.hidden = false;
  if (categories) categories.hidden = false;
  if (searchWrap) searchWrap.hidden = false;
  root.querySelectorAll<HTMLButtonElement>('[data-effect-copy]').forEach(button => { button.hidden = false; });
  filterEffects();
}
