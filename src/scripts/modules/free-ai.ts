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
const hour = 3600000;
const beijing = (timestamp: number) => new Date(timestamp + 8 * hour).toISOString();
const pacificHour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23' });

function nextReset(rule: string, now: Date): number {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const day = now.getUTCDate();
  if (rule === 'monthly') return Date.UTC(year, month + 1, 1);
  if (rule === 'pacific') {
    const midnight = (date: number) => {
      const summer = Date.UTC(year, month, date, 7);
      return Number(pacificHour.format(summer)) === 0 ? summer : summer + hour;
    };
    const today = midnight(day);
    return today > now.getTime() ? today : midnight(day + 1);
  }
  return Date.UTC(year, month, day + 1);
}

function remaining(milliseconds: number): string {
  const seconds = Math.ceil(milliseconds / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  const parts = [days && `${days} 天`, hours && `${hours} 小时`, minutes && `${minutes} 分`, seconds % 60 && `${seconds % 60} 秒`];
  return `还剩 ${parts.filter(Boolean).join(' ')}`;
}

function initSchedule(root: HTMLElement): (now: Date, today: string, dayChanged: boolean) => void {
  const schedule = root.querySelector<HTMLElement>('[data-schedule]');
  if (!schedule) return () => {};
  const timers = [...schedule.querySelectorAll<HTMLElement>('[data-reset]')].map(timer => {
    const row = timer.closest<HTMLElement>('article')!;
    const names = [...row.querySelectorAll('[data-platform]')].map(link => link.textContent!.trim());
    return { row, timer, names, time: row.querySelector('time')!, target: 0 };
  });
  const platforms = root.querySelector<HTMLElement>('[data-next-platforms]')!;
  const nextTime = root.querySelector<HTMLTimeElement>('[data-next-time]')!;
  const nextLeft = root.querySelector<HTMLElement>('[data-next-left]')!;
  let previous = 0;
  function tick(now: Date, today: string, dayChanged: boolean): void {
    const timestamp = now.getTime();
    if (dayChanged || timestamp >= timers[0].target || timestamp < previous) {
      for (const item of timers) {
        item.target = nextReset(item.timer.dataset.reset!, now);
        const date = beijing(item.target);
        const year = date.slice(0, 4) === today.slice(0, 4) ? '' : `${date.slice(0, 4)} 年 `;
        item.time.dateTime = new Date(item.target).toISOString();
        item.time.textContent = `${year}${Number(date.slice(5, 7))} 月 ${Number(date.slice(8, 10))} 日 ${date.slice(11, 16)}`;
      }
      timers.sort((left, right) => left.target - right.target);
      const first = timers[0];
      const names = timers.filter(item => item.target === first.target).flatMap(item => item.names);
      platforms.textContent = names.length > 3 ? `${names.slice(0, 2).join('、')} 等 ${names.length} 项` : names.join('、');
      nextTime.dateTime = first.time.dateTime;
      nextTime.textContent = first.time.textContent;
      timers.forEach((item, index) => {
        if (schedule!.children[index] !== item.row) schedule!.insertBefore(item.row, schedule!.children[index]);
      });
    }
    previous = timestamp;
    for (const item of timers) item.timer.textContent = remaining(item.target - timestamp);
    nextLeft.textContent = timers[0].timer.textContent;
  }
  return tick;
}

function initRadar(root: HTMLElement, filterDay: (day: string) => void): void {
  const updateSchedule = initSchedule(root);
  const groups = [...root.querySelectorAll<HTMLElement>('[data-events]')];
  const current = root.querySelector<HTMLElement>('[data-events="current"]')!;
  const indicator = root.querySelector<HTMLElement>('[data-event-count]')!;
  const events = [...root.querySelectorAll<HTMLElement>('[data-start]')]
    .sort((left, right) => (right.dataset.start || right.dataset.end!).localeCompare(left.dataset.start || left.dataset.end!));
  let previousDay = '';
  function tick(): void {
    const now = new Date();
    const today = beijing(now.getTime()).slice(0, 10);
    updateSchedule(now, today, previousDay !== today);
    if (previousDay === today) return;
    previousDay = today;
    filterDay(today);
    root.querySelectorAll<HTMLElement>('[data-claim]').forEach(claim => {
      claim.hidden = claim.dataset.claim! < today;
      (claim.nextElementSibling as HTMLElement).hidden = !claim.hidden;
    });
    for (const event of events) {
      const start = event.dataset.start!;
      const past = (event.dataset.end || start) < today;
      event.querySelector('b')!.textContent = past ? '已归档' : start > today ? '即将开始' : '进行中';
      const group = past ? 'history' : event.dataset.eventGroup;
      groups.find(section => section.dataset.events === group)!.append(event);
    }
    for (const section of groups) {
      const hasEvents = !!section.querySelector('[data-start]');
      const placeholder = section.querySelector<HTMLElement>('[data-no-events]');
      if (placeholder) placeholder.hidden = hasEvents;
      else section.hidden = !hasEvents;
    }
    const count = current.querySelectorAll('[data-start]').length;
    indicator.hidden = !count;
    indicator.textContent = String(count);
    indicator.setAttribute('aria-label', `${count} 条免费活动与预告`);
  }
  tick();
  if (root.querySelector('[data-schedule]') || events.length) pageInterval(tick, 1000);
}

function initResources(root: HTMLElement): (day: string) => void {
  const find = root.querySelector<HTMLInputElement>('[data-find]');
  if (!find) return () => {};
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
  let today = '';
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
      item.card.hidden = (item.card.dataset.until || today) < today || (group !== 'all' && !item.groups.includes(group)) || (favorites.checked && !selected)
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
  return day => { today = day; filter(); };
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

async function readFeed(view: 'models' | 'radar', signal: AbortSignal) {
  const url = new URL(location.href);
  url.searchParams.set('sg-free-ai', view);
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal.addEventListener('abort', stop, { once: true });
  const timeout = window.setTimeout(stop, 9000);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store', headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Feed unavailable');
    const data = await response.json();
    if (!Number.isFinite(data?.updated)) throw new Error('Invalid feed timestamp');
    const updated = new Date(data.updated * 1000);
    const summary = `${data.stale ? '暂时无法更新，显示缓存' : '更新于'} ${updated.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })}（北京时间）`;
    return { data, summary, updated };
  } finally {
    signal.removeEventListener('abort', stop);
    window.clearTimeout(timeout);
  }
}

function initNews(root: HTMLElement): () => void {
  const signal = pageSignal();
  const status = root.querySelector<HTMLElement>('[data-news-status]')!;
  const list = root.querySelector<HTMLElement>('[data-news]')!;
  const retry = root.querySelector<HTMLButtonElement>('[data-retry-news]')!;
  let loading = false;
  let expires = 0;
  async function load(): Promise<void> {
    if (loading || Date.now() < expires) return;
    loading = true;
    retry.hidden = true;
    status.textContent = '正在查询官方公告…';
    try {
      const { data, summary, updated } = await readFeed('radar', signal);
      if (signal.aborted) return;
      if (!Array.isArray(data.items) || !Array.isArray(data.unavailable)) throw new Error('Invalid radar response');
      const rows = document.createDocumentFragment();
      for (const item of data.items) {
        const url = new URL(item.url);
        if (url.protocol !== 'https:') continue;
        const row = document.createElement('div');
        const label = document.createElement('small');
        label.textContent = `${item.date} · ${item.source}`;
        const link = document.createElement('a');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = item.title;
        row.append(label, link);
        rows.append(row);
      }
      const result = rows.childElementCount ? `匹配 ${rows.childElementCount} 条` : '暂无匹配公告';
      const failed = data.unavailable.length ? ` · 未能更新 ${data.unavailable.join('、')}` : '';
      status.textContent = `${summary} · ${result}${failed}`;
      list.replaceChildren(rows);
      expires = data.stale || failed ? Date.now() + 60000 : updated.getTime() + 2 * hour;
    } catch {
      if (signal.aborted) return;
      list.replaceChildren();
      status.textContent = '暂时无法获取公告，可直接查看上方官方更新。';
      retry.hidden = false;
    } finally {
      loading = false;
    }
  }
  pageOn(retry, 'click', load);
  return load;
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
    try {
      const feed = await readFeed('models', signal);
      const { data, updated } = feed;
      if (signal.aborted) return;
      if (!Array.isArray(data.models)) throw new Error('Invalid model list');
      models = data.models;
      summary = feed.summary;
      render();
      filters.hidden = !models.length;
      expires = data.stale ? Date.now() + 60000 : updated.getTime() + 21600000;
    } catch {
      if (signal.aborted) return;
      status.textContent = '暂时无法获取模型清单，可先访问官方模型库。';
      retry.hidden = false;
    } finally {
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
  const filterDay = initResources(root);
  initRadar(root, filterDay);
  initPlans(root);
  const loadNews = initNews(root);
  const loadModels = initModels(root);
  const views = root.querySelectorAll<HTMLButtonElement>('[data-view]');
  function show(view: string): void {
    views.forEach(button => {
      const current = button.dataset.view === view;
      button.setAttribute('aria-pressed', String(current));
      root.querySelector<HTMLElement>(`#supply-${button.dataset.view}`)!.hidden = !current;
    });
    if (view === 'models') loadModels();
    if (view === 'radar') loadNews();
  }
  views.forEach(button => pageOn(button, 'click', () => show(button.dataset.view!)));
  pageOn(root.querySelector('[data-open-radar]')!, 'click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show('radar');
    root.querySelector<HTMLElement>('#supply-radar-title')!.focus({ preventScroll: true });
    root.querySelector<HTMLElement>('.sg-supply-body')!.scrollIntoView({ block: 'start' });
  });
  pageOn(root, 'click', event => {
    const copy = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-copy]') : null;
    if (copy) void copyValue(copy);
  });
  show(location.hash === '#supply-radar' ? 'radar' : 'resources');
  root.querySelectorAll<HTMLElement>('[data-enhance]').forEach(element => { element.hidden = false; });
  root.classList.add('is-ready');
}
