import { pageOn } from './lifecycle';

export function initEffectsLab(root: HTMLElement): void {
  const group = root.querySelector<HTMLElement>('[data-effects-filters]');
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-effect-filter]')];
  const cards = [...root.querySelectorAll<HTMLElement>('[data-effect-card]')];
  const count = root.querySelector<HTMLElement>('[data-effect-count]');
  if (!group || !cards.length || !count) return;
  const effectCount = count;

  function filterEffects(filter: string): void {
    let visibleCount = 0;
    for (const card of cards) {
      const tags = (card.dataset.effectTags || '').split(/\s+/);
      const visible = filter === 'all' || tags.includes(filter);
      card.hidden = !visible;
      if (visible) visibleCount += 1;
    }
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.effectFilter === filter));
    effectCount.textContent = '显示 ' + visibleCount + ' 个效果';
  }

  pageOn(group, 'click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('[data-effect-filter]');
    if (button && group.contains(button)) filterEffects(button.dataset.effectFilter || 'all');
  });
  group.hidden = false;
  filterEffects('all');
}
