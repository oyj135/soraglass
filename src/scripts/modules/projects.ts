import { onPageDispose, pageFrame, pageOn } from './lifecycle';

interface ProjectData {
  name: string;
  description?: string;
  language?: string;
  color?: string;
  stars?: number;
  forks?: number;
  updated?: string;
  tags?: unknown[];
  badges?: unknown[];
  homepage?: string;
  githubUrl?: string;
  cover?: string;
  featured?: boolean;
  archived?: boolean;
  fork?: boolean;
}
interface Project extends ProjectData {
  id: number;
  language: string;
  color: string;
  stars: number;
  tags: string[];
  recent: boolean;
}
interface Constellation { language: string; items: Project[]; color: string; }
const clamp = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n));
const hash = (value: string): number => Array.from(value).reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % 1000 / 1000;
const count = (value: unknown): number => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
const text = (value: unknown): string => typeof value === 'string' ? value : '';
function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', value = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  if (value) element.textContent = value;
  return element;
}
function safeUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  try { const url = new URL(value, location.href); return /^https?:$/.test(url.protocol) ? url.href : ''; }
  catch { return ''; }
}
function recentUpdate(value: unknown): boolean {
  // GitHub 数据为 Y.m.d；只解析明确的日期，不把任意手填说明猜成日期。
  const match = text(value).match(/^([0-9]{4})[.\/-]([0-9]{1,2})[.\/-]([0-9]{1,2})(?:T.*)?$/);
  if (!match) return false;
  const date = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const parsed = new Date(date);
  if (parsed.getUTCMonth() !== Number(match[2]) - 1 || parsed.getUTCDate() !== Number(match[3])) return false;
  const age = Date.now() - date;
  return age >= 0 && age <= 30 * 86400000;
}

export function initProjects(root: HTMLElement): void {
  if (root.classList.contains('is-ready') || typeof HTMLDialogElement === 'undefined') return;
  const query = <T extends HTMLElement>(name: string): T | null => root.querySelector<T>('[data-sg-projects-' + name + ']');
  const data = query<HTMLScriptElement>('data');
  const atlas = query<HTMLElement>('atlas');
  const sky = query<HTMLElement>('sky');
  const layer = query<HTMLElement>('stars');
  const lines = root.querySelector<SVGSVGElement>('[data-sg-projects-lines]');
  const workspace = query<HTMLElement>('workspace');
  const directory = root.querySelector<HTMLDialogElement>('#sg-projects-directory');
  const detail = query<HTMLDialogElement>('detail');
  const toggle = query<HTMLButtonElement>('toggle');
  const search = query<HTMLInputElement>('search');
  const list = query<HTMLElement>('list');
  const result = query<HTMLElement>('result');
  const noMatch = query<HTMLElement>('no-match');
  if (!data || !atlas || !sky || !layer || !lines || !workspace || !directory || !detail || !toggle || !search || !list || !result || !noMatch) return;
  const raw: unknown = JSON.parse(data.textContent || '[]');
  if (!Array.isArray(raw)) return;
  const projects: Project[] = raw.filter((item): item is ProjectData => !!item && typeof item === 'object' && typeof item.name === 'string' && !!item.name.trim()).map((item, id) => ({
    ...item, id, name: item.name.trim(), language: text(item.language).trim() || '其他作品',
    color: /^(?:#[0-9a-f]{6}|var\(--sg-[a-z0-9-]+\))$/i.test(text(item.color)) ? text(item.color) : '#b9a8f5',
    stars: count(item.stars), tags: Array.isArray(item.tags) ? item.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    recent: !item.archived && recentUpdate(item.updated),
  }));
  const featured = projects.filter(project => project.featured);
  const labeled = new Set(featured.slice(0, 4).map(project => project.id));
  const grouped = new Map<string, Project[]>();
  projects.forEach(project => {
    const key = project.language.toLocaleLowerCase();
    const group = grouped.get(key) || [];
    group.push(project); grouped.set(key, group);
  });
  const groups = Array.from(grouped.values()).map(items => ({ language: items[0].language, color: items[0].color, items: items.slice().sort((a, b) => b.stars - a.stars) }));
  const clusters: Constellation[] = [];
  // 大量同语言项目分成小星团，避免一个圆周堆叠几十个点击区域。
  groups.forEach(group => { for (let i = 0; i < group.items.length; i += 4) clusters.push({ ...group, items: group.items.slice(i, i + 4) }); });
  const stars = new Map<number, HTMLButtonElement>();
  const rows = new Map<number, HTMLButtonElement>();
  const labels: HTMLElement[] = [];
  const positions = new Map<number, [number, number]>();
  const compact = window.matchMedia('(max-width: 900px)');
  let compactState = compact.matches;
  let selected: number | null = null;
  let opener: HTMLElement | null = null;
  let filter = 'all';
  let roving = projects[0]?.id ?? 0;
  let framePending = false;
  let resizing = false;

  function setRoving(id: number): void {
    roving = id;
    stars.forEach((star, key) => { star.tabIndex = key === id ? 0 : -1; });
  }
  function markSelected(): void {
    stars.forEach((star, id) => star.setAttribute('aria-pressed', String(id === selected)));
    rows.forEach((row, id) => row.setAttribute('aria-pressed', String(id === selected)));
    lines!.querySelectorAll<SVGLineElement>('line').forEach(line => line.classList.toggle('is-active', selected !== null && line.dataset.language === projects[selected].language));
  }
  function updateLock(): void {
    root.classList.toggle('has-modal', compact.matches && (directory!.open || detail!.open));
    toggle!.setAttribute('aria-expanded', String(directory!.open));
    workspace!.classList.toggle('has-directory', directory!.open && !compact.matches);
  }
  function closeDetail(restore = true): void {
    if (!detail!.open) return;
    const focus = opener;
    detail!.close(); selected = null; opener = null;
    markSelected(); updateLock();
    if (restore && focus?.isConnected && !focus.closest('[hidden]')) focus.focus({ preventScroll: true });
  }
  function closeDirectory(restore = true): void {
    if (!directory!.open) return;
    if (directory!.contains(opener)) closeDetail(false);
    directory!.close(); updateLock(); scheduleLayout();
    if (restore) toggle!.focus({ preventScroll: true });
  }
  function positionDetail(): void {
    if (!detail!.open || compact.matches || selected === null) return;
    const button = stars.get(selected);
    if (!button) return;
    const starRect = button.getBoundingClientRect(), workRect = workspace!.getBoundingClientRect();
    const x = starRect.left - workRect.left + 22, y = starRect.top - workRect.top + 22;
    const width = detail!.offsetWidth, height = detail!.offsetHeight;
    const left = x + 28 + width <= sky!.clientWidth - 14 ? x + 28 : x - 28 - width;
    detail!.style.left = clamp(left, 14, sky!.clientWidth - width - 14) + 'px';
    detail!.style.top = clamp(y - height / 2, 14, sky!.clientHeight - height - 14) + 'px';
  }

  function layout(): void {
    const width = sky!.clientWidth;
    if (!width) return;
    const wide = width >= 1000, narrow = width < 600;
    const cols = wide ? 4 : width >= 680 ? 3 : 2;
    const totalRows = Math.max(3, Math.ceil(clusters.length / cols));
    const maxItems = Math.max(1, ...clusters.map(group => group.items.length));
    const minCell = narrow ? Math.max(150, maxItems * 62 + 20) : 180;
    const headingHeight = narrow ? 220 : 230;
    const minHeight = Math.max(narrow ? 780 : 720, headingHeight + totalRows * minCell + 72);
    sky!.style.minHeight = minHeight + 'px';
    const height = sky!.clientHeight;
    const padX = Math.max(28, width * .055), top = headingHeight, bottom = 85;
    const cellW = (width - 2 * padX) / cols, cellH = (height - top - bottom) / totalRows;
    const preferred = wide ? [5, 2, 9, 7, 0, 10, 4, 3, 11, 1, 6, 8] : [4, 0, 8, 2, 6, 1, 7, 3, 5];
    const cells = preferred.filter(cell => cell < cols * totalRows);
    for (let i = 0; i < cols * totalRows; i++) if (!cells.includes(i)) cells.push(i);
    const fragment = document.createDocumentFragment();
    positions.clear();
    clusters.forEach((cluster, index) => {
      const slot = cells[index], col = slot % cols, row = Math.floor(slot / cols);
      const cx = padX + (col + .5) * cellW + (hash(cluster.language) - .5) * cellW * .12;
      const cy = top + (row + .5) * cellH;
      const shapes: [number, number][][] = [[], [[0, 0]], [[.55, -.42], [-.55, .42]], [[0, -.62], [-.78, .36], [.78, .25]], [[-.14, -.68], [-.82, .34], [.52, -.05], [.86, .72]]];
      const shape = shapes[cluster.items.length];
      let lowest = 0;
      cluster.items.forEach((project, i) => {
        const x = clamp(cx + (narrow ? (i % 2 ? -.16 : .16) : shape[i][0] * .36) * cellW, 26, width - 26);
        const y = narrow ? cy + (i - (cluster.items.length - 1) / 2) * 62 : cy + shape[i][1] * cellH * .34;
        positions.set(project.id, [x, y]); lowest = Math.max(lowest, y);
        const star = stars.get(project.id)!;
        star.style.left = x + 'px'; star.style.top = y + 'px';
        // 标签朝向剩余空间较多的一侧，所有标题均限制行数，全文在详情中可读。
        const left = x > width * .62;
        star.classList.toggle('label-left', left);
        star.style.setProperty('--sg-project-label-width', Math.max(90, Math.min(narrow ? 136 : 205, (left ? x : width - x) - 36)) + 'px');
      });
      labels[index].style.left = cx + 'px'; labels[index].style.top = lowest + 28 + 'px';
      cluster.items.slice(1).forEach((project, i) => {
        const a = positions.get(cluster.items[i].id)!, b = positions.get(project.id)!;
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', String(a[0] / width * 100)); line.setAttribute('y1', String(a[1] / height * 100));
        line.setAttribute('x2', String(b[0] / width * 100)); line.setAttribute('y2', String(b[1] / height * 100));
        line.style.setProperty('--sg-lang', cluster.color); line.dataset.language = cluster.language; fragment.append(line);
      });
    });
    lines!.replaceChildren(fragment); markSelected(); positionDetail();
  }
  function scheduleLayout(): void {
    if (framePending) return;
    framePending = true;
    pageFrame(() => { framePending = false; layout(); });
  }

  function fillDetail(project: Project): void {
    const close = node('button', 'sg-projects-close sg-projects-detail-close', '×');
    close.type = 'button'; close.dataset.sgProjectsDetailClose = ''; close.setAttribute('aria-label', '关闭项目详情');
    const grip = node('span', 'sg-projects-grip'); grip.setAttribute('aria-hidden', 'true');
    const meta = node('p', 'sg-projects-detail-meta', project.language);
    const title = node('h2', '', project.name); title.id = 'sg-projects-detail-title';
    const description = node('p', 'sg-projects-detail-description', text(project.description) || '这个项目暂时没有简介，可以通过下方链接继续了解。');
    description.id = 'sg-projects-detail-description';
    const tags = node('div', 'sg-projects-detail-tags');
    project.tags.forEach(tag => tags.append(node('span', '', '#' + tag)));
    const facts = node('dl', 'sg-projects-detail-facts');
    [['星标', String(project.stars)], ['Fork', String(count(project.forks))], ['更新', text(project.updated) || '未提供']].forEach(([label, value]) => {
      const item = node('div'); item.append(node('dt', '', label), node('dd', '', value)); facts.append(item);
    });
    const flags = node('div', 'sg-projects-flags');
    const badges = new Set((Array.isArray(project.badges) ? project.badges : []).filter((badge): badge is string => typeof badge === 'string' && !!badge.trim()));
    if (project.featured) badges.add('精选');
    if (project.recent) badges.add('30 天内更新');
    if (project.fork) badges.add('Fork');
    if (project.archived) badges.add('已归档');
    badges.forEach(badge => flags.append(node('span', '', badge)));
    const links = node('div', 'sg-projects-detail-links');
    [[project.homepage, '访问网站'], [project.githubUrl, '查看源码']].forEach(([value, label]) => {
      const url = safeUrl(value);
      if (!url) return;
      const link = node('a', '', label); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; links.append(link);
    });
    const content: HTMLElement[] = [grip, close, meta, title];
    const coverUrl = safeUrl(project.cover);
    if (coverUrl) {
      const cover = node('img', 'sg-projects-detail-cover'); cover.alt = ''; cover.src = coverUrl; cover.referrerPolicy = 'no-referrer';
      pageOn(cover, 'error', () => cover.remove(), { once: true });
      pageOn(cover, 'load', positionDetail, { once: true }); content.push(cover);
    }
    detail!.style.setProperty('--sg-lang', project.color);
    detail!.replaceChildren(...content, description, tags, facts, flags, links);
  }
  function openDetail(id: number, source: HTMLElement): void {
    const project = projects[id];
    if (!project) return;
    if (compact.matches && directory!.open) { closeDirectory(false); source = stars.get(id)!; }
    selected = id; opener = source; setRoving(id); fillDetail(project); markSelected();
    if (!detail!.open) { if (compact.matches) detail!.showModal(); else detail!.show(); }
    updateLock(); positionDetail();
    detail!.querySelector<HTMLButtonElement>('[data-sg-projects-detail-close]')!.focus({ preventScroll: true });
    const status = query<HTMLElement>('status'); if (status) status.textContent = '已选择 ' + project.name;
  }
  function updateDirectory(): void {
    const term = search!.value.trim().toLocaleLowerCase();
    let visible = 0;
    groups.forEach((group, index) => {
      let groupVisible = 0;
      group.items.forEach(project => {
        const matches = (filter !== 'featured' || project.featured) && (!term || [project.name, project.language, text(project.description), ...project.tags].join(' ').toLocaleLowerCase().includes(term));
        rows.get(project.id)!.hidden = !matches;
        stars.get(project.id)!.classList.toggle('is-muted', !matches);
        if (matches) { visible++; groupVisible++; }
      });
      (list!.children[index] as HTMLElement).hidden = groupVisible === 0;
    });
    noMatch!.hidden = visible > 0;
    result!.textContent = visible ? visible + ' 个项目 · 选一个，在星图中找到它。' : '没有匹配的项目';
  }

  clusters.forEach((cluster, index) => {
    const label = node('span', 'sg-projects-constellation', cluster.language + ' · ' + cluster.items.length);
    label.style.setProperty('--sg-lang', cluster.color); labels.push(label); layer.append(label);
    cluster.items.forEach(project => {
      const button = node('button', 'sg-projects-star'); button.type = 'button'; button.dataset.sgProjectId = String(project.id);
      button.setAttribute('aria-label', project.name + '，' + project.language + '，' + project.stars + ' 星标' + (project.featured ? '，精选作品' : '') + (project.archived ? '，已归档' : ''));
      button.setAttribute('aria-pressed', 'false'); button.setAttribute('aria-haspopup', 'dialog');
      button.classList.toggle('is-featured', labeled.has(project.id)); button.classList.toggle('is-recent', project.recent);
      button.classList.toggle('is-fork', !!project.fork); button.classList.toggle('is-archived', !!project.archived);
      button.style.setProperty('--sg-lang', project.color); button.style.setProperty('--sg-star-size', Math.min(16, 5 + Math.sqrt(project.stars) * 1.15) + 'px');
      button.style.setProperty('--sg-star-delay', (index * .53).toFixed(2) + 's');
      const core = node('span', 'sg-projects-star-core'); core.setAttribute('aria-hidden', 'true');
      const label = node('span', 'sg-projects-star-label'); label.setAttribute('aria-hidden', 'true');
      if (labeled.has(project.id)) label.append(node('span', 'sg-projects-star-category', project.tags[0] || project.language));
      label.append(node('span', 'sg-projects-star-name', project.name));
      if (labeled.has(project.id) && project.description) label.append(node('span', 'sg-projects-star-summary', text(project.description)));
      button.append(core, label); stars.set(project.id, button); layer.append(button);
    });
  });
  groups.forEach(group => {
    const section = node('section', 'sg-projects-list-group'); section.append(node('h3', '', group.language + ' · ' + group.items.length));
    section.style.setProperty('--sg-lang', group.color);
    group.items.forEach(project => {
      const row = node('button', 'sg-projects-list-row'); row.type = 'button'; row.dataset.sgProjectId = String(project.id);
      row.setAttribute('aria-pressed', 'false'); row.setAttribute('aria-haspopup', 'dialog');
      row.append(node('span', '', project.name), node('small', '', '★ ' + project.stars)); rows.set(project.id, row); section.append(row);
    });
    list.append(section);
  });
  function showDirectory(): void {
    if (directory!.open) { closeDirectory(); return; }
    if (compact.matches) closeDetail(false);
    if (compact.matches) directory!.showModal(); else directory!.show();
    updateLock(); scheduleLayout(); search!.focus({ preventScroll: true });
  }
  pageOn(toggle, 'click', showDirectory);
  const directoryClose = query<HTMLButtonElement>('directory-close');
  if (directoryClose) pageOn(directoryClose, 'click', () => closeDirectory());
  pageOn(search, 'input', updateDirectory);
  root.querySelectorAll<HTMLButtonElement>('[data-sg-projects-filter]').forEach(button => {
    pageOn(button, 'click', () => {
      filter = button.dataset.sgProjectsFilter || 'all';
      root.querySelectorAll<HTMLButtonElement>('[data-sg-projects-filter]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      updateDirectory();
    });
  });
  pageOn(layer, 'click', event => {
    const star = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('.sg-projects-star') : null;
    if (star) openDetail(Number(star.dataset.sgProjectId), star);
  });
  pageOn(list, 'click', event => {
    const row = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('.sg-projects-list-row') : null;
    if (row) openDetail(Number(row.dataset.sgProjectId), row);
  });
  pageOn(detail, 'click', event => {
    if (event.target instanceof Element && event.target.closest('[data-sg-projects-detail-close]')) closeDetail();
    else if (event.target === detail) {
      const rect = detail.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeDetail();
    }
  });
  pageOn(directory, 'click', event => {
    if (event.target !== directory) return;
    const rect = directory.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeDirectory();
  });
  pageOn(detail, 'cancel', event => { event.preventDefault(); closeDetail(); });
  pageOn(directory, 'cancel', event => { event.preventDefault(); if (detail!.open) closeDetail(); else closeDirectory(); });
  pageOn(root, 'keydown', event => {
    if (event.key === 'Escape' && (detail!.open || directory!.open)) {
      event.preventDefault(); event.stopPropagation();
      if (detail!.open) closeDetail(); else closeDirectory();
      return;
    }
    if (!(event.target instanceof HTMLButtonElement) || !event.target.matches('.sg-projects-star') || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    let next = roving;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = projects.length - 1;
    else {
      const [x, y] = positions.get(roving) || [0, 0];
      const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
      const sign = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
      let best = Infinity;
      positions.forEach(([px, py], id) => {
        const primary = (horizontal ? px - x : py - y) * sign, secondary = horizontal ? py - y : px - x;
        const score = Math.hypot(primary, secondary) + Math.abs(secondary) * .8;
        if (id !== roving && primary > 1 && score < best) { best = score; next = id; }
      });
    }
    setRoving(next); stars.get(next)?.focus({ preventScroll: true });
  });
  pageOn(layer, 'focusin', event => {
    const star = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('.sg-projects-star') : null;
    if (star) setRoving(Number(star.dataset.sgProjectId));
  });
  pageOn(sky, 'click', event => {
    if (detail!.open && event.target instanceof Element && !event.target.closest('.sg-projects-star')) closeDetail(false);
  });
  pageOn(compact, 'change', () => {
    if (resizing || compactState === compact.matches) return;
    resizing = true;
    const hadDetail = detail!.open, hadDirectory = directory!.open;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (hadDetail) detail!.close();
    if (hadDirectory) directory!.close();
    compactState = compact.matches;
    // 切换到手机时详情优先，避免两个模态抽屉叠加。
    if (hadDirectory && !(hadDetail && compact.matches)) { if (compact.matches) directory!.showModal(); else directory!.show(); }
    if (hadDetail) { if (compact.matches) detail!.showModal(); else detail!.show(); }
    if (active?.isConnected && !active.closest('dialog:not([open])')) active.focus({ preventScroll: true });
    updateLock(); scheduleLayout(); resizing = false;
  });
  const observer = new ResizeObserver(scheduleLayout);
  observer.observe(sky);
  onPageDispose(() => {
    observer.disconnect();
    if (detail.open) detail.close();
    if (directory.open) directory.close();
    root.classList.remove('has-modal');
  });
  const total = query<HTMLElement>('count'); if (total) total.textContent = projects.length + ' 个项目 · ' + featured.length + ' 个精选';
  const allCount = query<HTMLElement>('all-count'); if (allCount) allCount.textContent = String(projects.length);
  const featuredCount = query<HTMLElement>('featured-count'); if (featuredCount) featuredCount.textContent = String(featured.length);
  const empty = query<HTMLElement>('empty'); if (empty) empty.hidden = projects.length > 0;
  const guide = query<HTMLElement>('guide'); if (guide && labeled.size) guide.textContent = '从 ' + labeled.size + ' 颗主星开始，逛逛我做过的东西。';
  setRoving(roving); updateDirectory();
  atlas.hidden = false;
  root.classList.add('is-ready');
  root.querySelectorAll<HTMLElement>('[data-sg-projects-fallback]').forEach(element => { element.hidden = true; });
  layout();
}
