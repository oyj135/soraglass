import { toast } from './feedback';
import { pageInterval, pageOn, pageSignal } from './lifecycle';

type Model = {
  id: string;
  name: string;
  context: number;
  input: string[];
  output: string[];
  tools: boolean;
};

const media: Record<string, string> = { text: '文本', image: '图片', audio: '音频', video: '视频', file: '文件' };
const savedKey = 'sg-free-ai-saved';
const pad = (value: number) => String(value).padStart(2, '0');

function initRadar(root: HTMLElement): void {
  const timers = root.querySelectorAll<HTMLElement>('[data-reset]');
  const current = root.querySelector<HTMLElement>('[data-events="current"]')!;
  const history = root.querySelector<HTMLElement>('[data-events="history"]')!;
  const indicator = root.querySelector<HTMLElement>('[data-event-count]')!;
  const events = [...root.querySelectorAll<HTMLElement>('[data-start]')]
    .sort((left, right) => right.dataset.start!.localeCompare(left.dataset.start!));
  let previousDay = '';
  function tick(): void {
    const now = new Date();
    const today = new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
    timers.forEach(timer => {
      const monthly = timer.dataset.reset === 'monthly';
      const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + (monthly ? 1 : 0), monthly ? 1 : now.getUTCDate() + 1);
      const seconds = Math.ceil((next - now.getTime()) / 1000);
      const days = Math.floor(seconds / 86400);
      const time = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
      timer.textContent = (days ? `${days}天 ` : '') + time.map(pad).join(':');
    });
    if (previousDay === today) return;
    previousDay = today;
    for (const event of events) {
      const start = event.dataset.start!;
      const past = (event.dataset.end || start) < today;
      event.querySelector('b')!.textContent = past ? '已归档' : start > today ? '即将开始' : '进行中';
      (past ? history : current).append(event);
    }
    for (const section of [history, current]) {
      section.querySelector<HTMLElement>('[data-no-events]')!.hidden = !!section.querySelector('[data-start]');
    }
    const count = current.querySelectorAll('[data-start]').length;
    indicator.hidden = !count;
    indicator.textContent = String(count);
    indicator.setAttribute('aria-label', `${count} 条近期动态`);
  }
  tick();
  if (timers.length || events.length) pageInterval(tick, timers.length ? 1000 : 60000);
}

function initResources(root: HTMLElement): void {
  const find = root.querySelector<HTMLInputElement>('[data-find]');
  if (!find) return;
  const groups = root.querySelectorAll<HTMLButtonElement>('[data-group]');
  const tags = [...root.querySelectorAll<HTMLInputElement>('[data-tag]')];
  const favorites = root.querySelector<HTMLInputElement>('[data-saved]')!;
  const count = root.querySelector<HTMLElement>('[data-count]')!;
  const empty = root.querySelector<HTMLElement>('[data-empty]')!;
  const compare = root.querySelector<HTMLButtonElement>('[data-compare]')!;
  const grid = root.querySelector<HTMLElement>('#supply-offers')!;
  const more = root.querySelector<HTMLButtonElement>('[data-more-filters]')!;
  const saved = new Set<string>();
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(savedKey) || '[]');
    if (Array.isArray(ids)) for (const id of ids) if (typeof id === 'string') saved.add(id);
  } catch { saved.clear(); }
  const cards = [...root.querySelectorAll<HTMLElement>('[data-offer]')].map(card => ({
    card, id: card.dataset.offer!, groups: card.dataset.groups!.split(' '), tags: card.dataset.tags!.split(' '),
    text: card.textContent!.toLowerCase(), save: card.querySelector<HTMLButtonElement>('[data-save]')!,
  }));
  let group = 'all';
  function filter(): void {
    const query = find!.value.trim().toLowerCase();
    const applied = tags.filter(input => input.checked).map(input => input.value);
    const active = applied.length + Number(favorites.checked) + Number(!!query);
    more.querySelector('span')!.textContent = active ? `筛选 (${active})` : '搜索筛选';
    groups.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.group === group)));
    let visible = 0;
    for (const item of cards) {
      const selected = saved.has(item.id);
      item.save.setAttribute('aria-pressed', String(selected));
      item.card.hidden = (group !== 'all' && !item.groups.includes(group)) || (favorites.checked && !selected)
        || !applied.every(tag => item.tags.includes(tag)) || !item.text.includes(query);
      if (!item.card.hidden) visible++;
    }
    count.textContent = `${visible} 项资源`;
    empty.hidden = visible !== 0;
  }
  groups.forEach(button => pageOn(button, 'click', () => { group = button.dataset.group!; filter(); }));
  pageOn(more, 'click', () => {
    more.setAttribute('aria-expanded', String(more.getAttribute('aria-expanded') !== 'true'));
  });
  pageOn(compare, 'click', () => {
    compare.setAttribute('aria-pressed', String(grid.classList.toggle('is-compare')));
  });
  for (const input of [...tags, favorites, find]) pageOn(input, 'input', filter);
  for (const item of cards) {
    pageOn(item.save, 'click', () => {
      if (saved.has(item.id)) saved.delete(item.id);
      else saved.add(item.id);
      try { localStorage.setItem(savedKey, JSON.stringify([...saved])); }
      catch { toast('当前浏览器无法保存收藏，仅在本页生效'); }
      filter();
      if (item.card.hidden) (favorites.getClientRects().length ? favorites : more).focus();
    });
  }
  pageOn(root.querySelector('[data-clear]')!, 'click', () => {
    group = 'all';
    find.value = '';
    for (const input of [...tags, favorites]) input.checked = false;
    filter();
    if (find.getClientRects().length) find.focus();
    else more.focus();
  });
  filter();
}

function initPlans(root: HTMLElement): void {
  const all = root.querySelector<HTMLButtonElement>('[data-all-plans]');
  if (!all) return;
  const picks = root.querySelectorAll<HTMLButtonElement>('[data-pick]');
  const rows = root.querySelectorAll<HTMLElement>('[data-plan]');
  const selection = new Set<string>();
  function render(): void {
    all!.setAttribute('aria-pressed', String(!selection.size));
    picks.forEach(button => button.setAttribute('aria-pressed', String(selection.has(button.dataset.pick!))));
    rows.forEach(row => { row.hidden = selection.size > 0 && !selection.has(row.dataset.plan!); });
  }
  pageOn(all, 'click', () => { selection.clear(); render(); });
  picks.forEach(button => pageOn(button, 'click', () => {
    const id = button.dataset.pick!;
    if (!selection.delete(id)) selection.add(id);
    render();
  }));
}

function initModels(root: HTMLElement): () => void {
  const signal = pageSignal();
  const status = root.querySelector<HTMLElement>('[data-model-status]')!;
  const list = root.querySelector<HTMLElement>('[data-models]')!;
  const template = root.querySelector<HTMLTemplateElement>('[data-model-template]')!;
  const filters = root.querySelector<HTMLElement>('[data-model-filters]')!;
  const find = root.querySelector<HTMLInputElement>('[data-model-find]')!;
  const tools = root.querySelector<HTMLInputElement>('[data-tools]')!;
  const vision = root.querySelector<HTMLInputElement>('[data-vision]')!;
  const retry = root.querySelector<HTMLButtonElement>('[data-retry]')!;
  const formats = (keys: string[]) => keys.map(key => media[key]).filter(Boolean).join('、') || '未标明';
  let models: Model[] = [];
  let summary = '';
  let loading = false;
  let expires = 0;
  function render(): void {
    const query = find.value.trim().toLowerCase();
    const rows = document.createDocumentFragment();
    for (const model of models) {
      if (tools.checked && !model.tools || vision.checked && !model.input.includes('image')) continue;
      if (!`${model.id} ${model.name}`.toLowerCase().includes(query)) continue;
      const item = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
      item.querySelector('h3')!.textContent = model.name;
      item.querySelector('code')!.textContent = model.id;
      item.querySelector('[data-context]')!.textContent = `上下文 ${model.context ? model.context.toLocaleString('zh-CN') : '未知'}`;
      item.querySelector('[data-capabilities]')!.textContent = `${formats(model.input)} → ${formats(model.output)}${model.tools ? ' · 工具调用' : ''}`;
      item.querySelector('button')!.setAttribute('aria-label', `复制 ${model.name} 的模型 ID`);
      rows.append(item);
    }
    const count = rows.childElementCount;
    status.textContent = `${summary} · ${count ? `${count} 个模型` : models.length ? '无匹配模型，请调整筛选' : '当前没有符合免费条件的模型'}`;
    list.replaceChildren(rows);
  }
  async function load(): Promise<void> {
    if (loading || Date.now() < expires) return;
    loading = true;
    filters.hidden = retry.hidden = true;
    status.textContent = '正在读取 OpenRouter 模型清单…';
    list.replaceChildren();
    const url = new URL(location.href);
    url.searchParams.set('sg-free-ai', 'models');
    const controller = new AbortController();
    const stop = () => controller.abort();
    signal.addEventListener('abort', stop, { once: true });
    const timeout = window.setTimeout(stop, 9000);
    try {
      const response = await fetch(url, { signal: controller.signal, cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Model list unavailable');
      const data = await response.json();
      if (signal.aborted) return;
      if (!Array.isArray(data?.models) || !Number.isFinite(data.updated)) throw new Error('Invalid model list');
      models = data.models;
      const updated = new Date(data.updated * 1000);
      summary = `${data.stale ? '暂时无法更新，显示缓存' : '更新于'} ${updated.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })}（北京时间）`;
      render();
      filters.hidden = !models.length;
      expires = data.stale ? Date.now() + 60000 : updated.getTime() + 21600000;
    } catch {
      if (signal.aborted) return;
      status.textContent = '暂时无法获取模型清单，可先访问官方模型库。';
      retry.hidden = false;
    } finally {
      signal.removeEventListener('abort', stop);
      window.clearTimeout(timeout);
      loading = false;
    }
  }
  pageOn(retry, 'click', load);
  pageOn(filters, 'input', render);
  return load;
}

async function copyValue(button: HTMLElement): Promise<void> {
  const code = button.closest('.sg-supply-copy, .sg-supply-model')?.querySelector('code');
  if (!code?.textContent) return;
  try {
    await navigator.clipboard.writeText(code.textContent);
    if (button.isConnected) toast('已复制');
  } catch {
    if (!button.isConnected) return;
    const range = document.createRange();
    range.selectNodeContents(code);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    toast('已选中文字，请手动复制');
  }
}

export function initFreeAi(root: HTMLElement): void {
  initResources(root);
  initRadar(root);
  initPlans(root);
  const loadModels = initModels(root);
  const views = root.querySelectorAll<HTMLButtonElement>('[data-view]');
  function show(view: string): void {
    views.forEach(button => {
      const current = button.dataset.view === view;
      button.setAttribute('aria-pressed', String(current));
      root.querySelector<HTMLElement>(`#supply-${button.dataset.view}`)!.hidden = !current;
    });
    if (view === 'models') loadModels();
  }
  views.forEach(button => pageOn(button, 'click', () => show(button.dataset.view!)));
  pageOn(root, 'click', event => {
    const copy = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-copy]') : null;
    if (copy) void copyValue(copy);
  });
  show('resources');
  root.querySelectorAll<HTMLElement>('[data-enhance]').forEach(element => { element.hidden = false; });
  root.classList.add('is-ready');
}
