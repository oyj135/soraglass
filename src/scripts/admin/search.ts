interface SearchField {
  key: string;
  label: string;
  original: string;
  aliases: string;
  group: string;
  section: string;
  icon: string;
  note?: string;
}

const commonKeys = ['sgFrontTitle', 'sgBgLight', 'sgAvatarUrl', 'sgWeather', 'sgAiKey', 'sgPlaylist'];
const tips: [RegExp, string][] = [
  [/友链|友情链接/, '在「管理 → 独立页面」中编辑友链页，将友链 JSON 填入页面正文。'],
  [/书签盒|导航书签/, '在「管理 → 独立页面」中编辑书签盒页，将分组 JSON 填入页面正文。'],
  [/导航分组|菜单分组|二级导航/, '在 Typecho 独立页面中设置父级页面，导航会按父子关系分组。']
];

function normalize(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[\s·()、,\/]+/g, '').replace(/侧边栏/g, '侧栏');
}

// 索引只取静态标签、说明和别名，避免把表单内容带进搜索结果。
function indexField(field: SearchField) {
  return {
    field,
    key: normalize(field.key),
    label: normalize(field.label),
    original: normalize(field.original),
    aliases: field.aliases.toLowerCase().split(/\s+/),
    group: normalize(field.group),
    section: normalize(field.section),
    note: normalize(field.note || '')
  };
}

function score(item: ReturnType<typeof indexField>, word: string): number {
  if (item.label === word || item.key === word || item.original === word) return 12;
  if (item.section === word) return 10;
  if (item.label.includes(word)) return 9;
  if (item.aliases.includes(word)) return 8;
  if (item.original.includes(word)) return 7;
  if (item.aliases.some(alias => alias.includes(word))) return 6;
  if (item.section.includes(word) || item.key.includes(word)) return 4;
  if (item.group === word) return 2;
  return item.note.includes(word) ? 1 : 0;
}

export function initSearch(root: HTMLElement, fields: SearchField[], jump: (key: string) => void, signal: AbortSignal): void {
  const box = root.querySelector<HTMLElement>('.search')!;
  const input = root.querySelector<HTMLInputElement>('#sg-search')!;
  const clear = root.querySelector<HTMLButtonElement>('#sg-clearSearch')!;
  const shortcut = root.querySelector<HTMLElement>('#sg-shortcut')!;
  const popup = root.querySelector<HTMLElement>('#sg-searchPop')!;
  const caption = root.querySelector<HTMLElement>('#sg-searchCaption')!;
  const list = root.querySelector<HTMLElement>('#sg-matches')!;
  const options = { signal };
  clear.type = 'button';
  if (/Mac|iPhone|iPad/.test(navigator.platform)) shortcut.textContent = '⌘ K';

  const index = fields.map(indexField);
  const common = commonKeys.map(key => fields.find(f => f.key === key)).filter((f): f is SearchField => !!f);
  let hits: SearchField[] = [];
  let active = 0;
  let composing = false;

  function find(query: string): SearchField[] {
    if (!query) return common;
    const tokens = query.split(/\s+/).map(normalize).filter(Boolean);
    if (!tokens.length) return [];
    const phrase = normalize(query);
    const ranked = [];
    for (const item of index) {
      const scores = tokens.map(token => score(item, token));
      const combined = score(item, phrase);
      if (!combined && scores.includes(0)) continue;
      const average = scores.reduce((sum, value) => sum + value, 0) / scores.length;
      ranked.push({ field: item.field, rank: combined * 3 + average });
    }
    return ranked.sort((a, b) => b.rank - a.rank).map(hit => hit.field);
  }

  function highlight(next: number): void {
    if (!hits.length) return;
    list.children[active]?.setAttribute('aria-selected', 'false');
    active = (next + hits.length) % hits.length;
    const row = list.children[active];
    row.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', row.id);
    row.scrollIntoView({ block: 'nearest' });
  }

  function renderOption(field: SearchField, position: number): HTMLElement {
    const row = document.createElement('div');
    row.className = 'result';
    row.id = `sg-hit-${position}`;
    row.dataset.index = String(position);
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', 'false');
    row.insertAdjacentHTML('afterbegin', field.icon); // 仅主题内置 SVG。
    const text = document.createElement('div');
    const label = document.createElement('strong');
    label.textContent = field.label;
    const path = document.createElement('span');
    path.className = 'quiet';
    path.textContent = `${field.group} / ${field.section}`;
    text.append(label, path);
    row.append(text);
    return row;
  }

  function show(): void {
    const query = input.value.trim();
    hits = find(query);
    popup.hidden = false;
    clear.hidden = !input.value;
    shortcut.hidden = !clear.hidden;
    input.setAttribute('aria-expanded', 'true');
    input.removeAttribute('aria-activedescendant');
    const tip = tips.find(([pattern]) => pattern.test(normalize(query)));
    if (tip) caption.textContent = tip[1];
    else if (!query) caption.textContent = '常用设置';
    else caption.textContent = hits.length ? `找到 ${hits.length} 项设置` : '没有找到设置。试试“头像”“壁纸”或“歌单”。';
    list.replaceChildren(...hits.map(renderOption));
    list.scrollTop = 0;
    highlight(0);
  }

  function close(): void {
    popup.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function dismiss(): void {
    close();
    input.value = '';
    clear.hidden = true;
    shortcut.hidden = false;
    input.blur();
  }

  function choose(position: number): void {
    const field = hits[position];
    if (!field) return;
    dismiss();
    jump(field.key);
  }

  input.addEventListener('focus', show, options);
  input.addEventListener('click', () => { if (popup.hidden) show(); }, options);
  input.addEventListener('compositionstart', () => { composing = true; }, options);
  input.addEventListener('compositionend', () => {
    composing = false;
    if (document.activeElement === input) show();
  }, options);
  input.addEventListener('input', event => {
    if (!composing && !(event as InputEvent).isComposing) show();
  }, options);
  clear.addEventListener('click', () => {
    input.value = '';
    if (document.activeElement === input) show();
    else input.focus();
  }, options);
  list.addEventListener('mousedown', event => event.preventDefault(), options);
  list.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const row = event.target.closest<HTMLElement>('.result');
    if (row) choose(Number(row.dataset.index));
  }, options);
  box.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.target === input && event.key === 'Enter') {
      // 即使弹层关闭或结果为空，也不能隐式提交 Typecho 设置表单。
      event.preventDefault();
      if (!popup.hidden && !composing) choose(active);
    } else if (!popup.hidden && !composing && event.key === 'Escape') {
      event.preventDefault();
      dismiss();
    } else if (!popup.hidden && !composing && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      highlight(active + (event.key === 'ArrowUp' ? -1 : 1));
    }
  }, options);

  function visible(): boolean {
    return box.getClientRects().length > 0 && getComputedStyle(box).visibility === 'visible';
  }
  function closeOutside(event: Event): void {
    if (!popup.hidden && event.target instanceof Node && !box.contains(event.target) && visible()) close();
  }
  document.addEventListener('pointerdown', closeOutside, options);
  document.addEventListener('focusin', closeOutside, options);
  document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
    if (event.isComposing || event.keyCode === 229 || composing || !visible() || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    input.focus();
    input.select();
    if (popup.hidden) show();
  }, options);
}
