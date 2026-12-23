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
const languageKey = (value: string): string => value.trim().toLocaleLowerCase();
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

function projectColor(value: unknown): string {
  const color = text(value);
  return /^(?:#[0-9a-f]{6}|var\(--sg-[a-z0-9-]+\))$/i.test(color) ? color : '#b9a8f5';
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
  const heading = root.querySelector<HTMLElement>('.sg-projects-heading');
  if (!data || !atlas || !sky || !layer || !lines || !workspace || !directory || !detail || !toggle || !search || !list || !result || !noMatch || !heading) return;
  const raw: unknown = JSON.parse(data.textContent || '[]');
  if (!Array.isArray(raw)) return;
  const projects: Project[] = raw.filter((item): item is ProjectData => !!item && typeof item === 'object' && typeof item.name === 'string' && !!item.name.trim()).map((item, id) => ({
    ...item, id, name: item.name.trim(), language: text(item.language).trim() || '其他作品',
    color: projectColor(item.color),
    stars: count(item.stars), tags: Array.isArray(item.tags) ? item.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    recent: !item.archived && recentUpdate(item.updated),
  }));
  const featured = projects.filter(project => project.featured);
  const grouped = new Map<string, Project[]>();
  projects.forEach(project => {
    const key = project.language.toLocaleLowerCase();
    const group = grouped.get(key) || [];
    group.push(project); grouped.set(key, group);
  });
  const groups = Array.from(grouped.values()).map(items => ({ language: items[0].language, color: items[0].color, items: items.slice().sort((a, b) => b.stars - a.stars) }));
  const clusters: Constellation[] = [];
  // 每个星团有独立的文字占位；同语言项目较多时分段，避免无限拉长单列。
  groups.forEach(group => { for (let i = 0; i < group.items.length; i += 4) clusters.push({ ...group, items: group.items.slice(i, i + 4) }); });

  const languageNav = node('nav', 'sg-projects-language-nav');
  languageNav.setAttribute('aria-label', '按语言聚焦星座');
  const languageButtons = new Map<string, HTMLButtonElement>();
  const makeLanguageButton = (key: string, label: string, total: number): HTMLButtonElement => {
    const button = node('button', '', label + ' ' + total);
    button.type = 'button'; button.dataset.sgProjectsLanguage = key;
    button.setAttribute('aria-pressed', String(key === 'all'));
    languageButtons.set(key, button); languageNav.append(button); return button;
  };
  makeLanguageButton('all', '全部星座', projects.length);
  groups.forEach(group => makeLanguageButton(languageKey(group.language), group.language, group.items.length));
  heading.append(languageNav);
  const intro = node('div', 'sg-projects-intro');
  heading.replaceWith(intro); intro.append(heading);
  const observation = node('aside', 'sg-projects-observation');
  const observationKicker = node('p', 'sg-projects-observation-kicker', '当前主星');
  const observationName = node('h2', 'sg-projects-observation-name'); observationName.dataset.sgProjectsObservationName = '';
  const observationDescription = node('p', 'sg-projects-observation-description'); observationDescription.dataset.sgProjectsObservationDescription = '';
  const totalStars = projects.reduce((sum, project) => sum + project.stars, 0);
  const observationMeta = node('p', 'sg-projects-observation-meta', projects.length + ' 个项目 · ' + groups.length + ' 种语言 · ' + totalStars + ' 星标');
  const observationOpen = node('button', 'sg-projects-observation-open', '查看项目详情');
  observationOpen.type = 'button'; observationOpen.dataset.sgProjectsObservationOpen = '';
  observation.append(observationKicker, observationName, observationDescription, observationMeta, observationOpen);
  intro.append(observation);
  const stars = new Map<number, HTMLButtonElement>();
  const rows = new Map<number, HTMLButtonElement>();
  const fields: HTMLElement[] = [];
  const positions = new Map<number, [number, number]>();
  const compact = window.matchMedia('(max-width: 900px)');
  let compactState = compact.matches;
  let selected: number | null = null;
  let opener: HTMLElement | null = null;
  let previewId: number | null = featured[0]?.id ?? projects[0]?.id ?? null;
  let pointerLanguage = '';
  let focusLanguage = '';
  let lockedLanguage = '';
  let filter = 'all';
  let roving = projects[0]?.id ?? 0;
  let framePending = false;
  let resizing = false;

  function setRoving(id: number): void {
    roving = id;
    stars.forEach((star, key) => { star.tabIndex = key === id ? 0 : -1; });
  }
  function updatePreview(id: number): void {
    const project = projects[id];
    if (!project) return;
    previewId = id;
    observationName.textContent = project.name;
    observationDescription.textContent = text(project.description) || '这个项目暂时没有简介，点开后可以查看完整资料。';
    observationMeta.textContent = project.language + ' · ★ ' + project.stars + (project.recent ? ' · 近期更新' : '');
    observation.style.setProperty('--sg-lang', project.color);
    observationOpen.setAttribute('aria-label', '查看 ' + project.name + ' 详情');
  }
  function restoreFocusedPreview(): void {
    const active = document.activeElement;
    if (!(active instanceof HTMLButtonElement) || !active.matches('.sg-projects-star')) return;
    const id = Number(active.dataset.sgProjectId);
    if (Number.isInteger(id)) updatePreview(id);
  }
  function focusedLanguage(): string {
    if (lockedLanguage) return lockedLanguage;
    if (pointerLanguage) return pointerLanguage;
    if (focusLanguage) return focusLanguage;
    return selected === null ? '' : languageKey(projects[selected].language);
  }
  function syncFocusState(): void {
    const activeLanguage = focusedLanguage();
    // The root data attribute and aria-pressed describe only the persistent lock;
    // pointer and keyboard focus are transient visual emphasis.
    root.dataset.sgProjectsLanguage = lockedLanguage || 'all';
    stars.forEach((star, id) => {
      const outside = !!activeLanguage && languageKey(projects[id].language) !== activeLanguage;
      star.classList.toggle('is-outside-language', outside);
    });
    root.querySelectorAll<HTMLElement>('.sg-projects-cluster').forEach(cluster => {
      cluster.classList.toggle('is-outside-language', !!activeLanguage && cluster.dataset.sgProjectsLanguage !== activeLanguage);
    });
    lines!.querySelectorAll<SVGLineElement>('line').forEach(line => {
      const same = !!activeLanguage && line.dataset.language === activeLanguage;
      line.classList.toggle('is-active', same);
      line.classList.toggle('is-outside-language', !!activeLanguage && !same);
    });
    languageButtons.forEach((button, key) => button.setAttribute('aria-pressed', String(lockedLanguage ? key === lockedLanguage : key === 'all')));
  }
  function markSelected(): void {
    stars.forEach((star, id) => star.setAttribute('aria-pressed', String(id === selected)));
    rows.forEach((row, id) => row.setAttribute('aria-pressed', String(id === selected)));
    syncFocusState();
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
    const starRect = button.querySelector<HTMLElement>('.sg-projects-star-core')!.getBoundingClientRect();
    const workRect = workspace!.getBoundingClientRect();
    const x = starRect.left - workRect.left + starRect.width / 2, y = starRect.top - workRect.top + starRect.height / 2;
    const width = detail!.offsetWidth, height = detail!.offsetHeight;
    const left = x + 28 + width <= sky!.clientWidth - 14 ? x + 28 : x - 28 - width;
    detail!.style.left = clamp(left, 14, sky!.clientWidth - width - 14) + 'px';
    detail!.style.top = clamp(y - height / 2, 14, sky!.clientHeight - height - 14) + 'px';
  }

  function layout(): void {
    const width = sky!.clientWidth;
    if (!width) return;
    const narrow = width < 600;
    // 按星图实际可用宽度分栏，目录展开时也会重新分区。
    layer!.style.gridTemplateColumns = 'repeat(' + Math.max(1, Math.min(3, Math.floor((width - 24 + 56) / 356))) + ', minmax(0, 1fr))';
    clusters.forEach((cluster, index) => {
      const field = fields[index], fieldWidth = field.clientWidth;
      const buttonWidth = Math.min(320, fieldWidth * (fieldWidth < 360 ? .92 : .84));
      const spare = Math.max(0, fieldWidth - buttonWidth);
      const gap = narrow ? 28 : 34;
      let y = 16;
      cluster.items.forEach((project, i) => {
        const star = stars.get(project.id)!;
        const left = i % 2 === 1;
        const inset = hash(project.name) * Math.min(18, spare * .3);
        star.classList.toggle('label-left', left);
        star.style.width = buttonWidth + 'px';
        star.style.left = (left ? spare - inset : inset) + 'px';
        star.style.top = y + 'px';
        // 名称与星点是同一个按钮。长标题换行后的实际高度参与排布。
        y += star.offsetHeight + gap;
      });
      field.style.height = Math.max(124, y - gap + 20) + 'px';
    });
    // 所有星团高度进入正常文档流后，再测量星点和绘制语言连线。
    const skyRect = sky!.getBoundingClientRect(), height = sky!.clientHeight;
    const fragment = document.createDocumentFragment();
    positions.clear();
    stars.forEach((star, id) => {
      const core = star.querySelector<HTMLElement>('.sg-projects-star-core')!.getBoundingClientRect();
      positions.set(id, [core.left + core.width / 2 - skyRect.left, core.top + core.height / 2 - skyRect.top]);
    });
    clusters.forEach(cluster => {
      cluster.items.slice(1).forEach((project, i) => {
        const a = positions.get(cluster.items[i].id)!, b = positions.get(project.id)!;
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', String(a[0] / width * 100)); line.setAttribute('y1', String(a[1] / height * 100));
        line.setAttribute('x2', String(b[0] / width * 100)); line.setAttribute('y2', String(b[1] / height * 100));
        line.style.setProperty('--sg-lang', cluster.color); line.dataset.language = languageKey(cluster.language); fragment.append(line);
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
    selected = id; opener = source; setRoving(id); updatePreview(id); fillDetail(project); markSelected();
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
    const section = node('section', 'sg-projects-cluster');
    const label = node('h2', 'sg-projects-constellation', cluster.language);
    label.id = 'sg-projects-constellation-' + index;
    label.append(node('small', '', String(cluster.items.length)));
    section.setAttribute('aria-labelledby', label.id); section.dataset.sgProjectsLanguage = languageKey(cluster.language); section.style.setProperty('--sg-lang', cluster.color);
    const field = node('div', 'sg-projects-cluster-field');
    fields.push(field); section.append(label, field); layer.append(section);
    cluster.items.forEach(project => {
      const button = node('button', 'sg-projects-star'); button.type = 'button'; button.dataset.sgProjectId = String(project.id);
      button.dataset.sgProjectsLanguage = languageKey(project.language);
      button.setAttribute('aria-label', project.name + '，' + project.language + '，' + project.stars + ' 星标' + (project.featured ? '，精选作品' : '') + (project.archived ? '，已归档' : ''));
      button.setAttribute('aria-pressed', 'false'); button.setAttribute('aria-haspopup', 'dialog');
      button.classList.toggle('is-featured', !!project.featured); button.classList.toggle('is-recent', project.recent);
      button.classList.toggle('is-fork', !!project.fork); button.classList.toggle('is-archived', !!project.archived);
      button.style.setProperty('--sg-lang', project.color); button.style.setProperty('--sg-star-size', Math.min(16, 5 + Math.sqrt(project.stars) * 1.15) + 'px');
      button.style.setProperty('--sg-star-delay', (index * .53).toFixed(2) + 's');
      const core = node('span', 'sg-projects-star-core'); core.setAttribute('aria-hidden', 'true');
      const label = node('span', 'sg-projects-star-label'); label.setAttribute('aria-hidden', 'true');
      label.append(node('span', 'sg-projects-star-name', project.name));
      const note = [project.featured ? '精选作品' : '', project.archived ? '已归档' : project.fork ? 'Fork' : '', project.stars ? '★ ' + project.stars : ''].filter(Boolean).join(' · ');
      if (note) label.append(node('span', 'sg-projects-star-note', note));
      button.append(core, label); stars.set(project.id, button); field.append(button);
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
  pageOn(observationOpen, 'click', () => { if (previewId !== null) openDetail(previewId, observationOpen); });
  pageOn(languageNav, 'click', event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-sg-projects-language]') : null;
    if (!button) return;
    const key = button.dataset.sgProjectsLanguage || 'all';
    lockedLanguage = key === 'all' || lockedLanguage === key ? '' : key;
    pointerLanguage = '';
    syncFocusState();
  });
  pageOn(languageNav, 'pointerover', event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-sg-projects-language]') : null;
    if (!button) return;
    pointerLanguage = button.dataset.sgProjectsLanguage === 'all' ? '' : button.dataset.sgProjectsLanguage || '';
    syncFocusState();
  });
  pageOn(languageNav, 'pointerout', event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-sg-projects-language]') : null;
    const related = event.relatedTarget;
    if (!button || (related instanceof Node && button.contains(related))) return;
    pointerLanguage = '';
    syncFocusState();
  });
  pageOn(languageNav, 'focusin', event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-sg-projects-language]') : null;
    if (!button) return;
    focusLanguage = button.dataset.sgProjectsLanguage === 'all' ? '' : button.dataset.sgProjectsLanguage || '';
    syncFocusState();
  });
  pageOn(languageNav, 'focusout', event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-sg-projects-language]') : null;
    const related = event.relatedTarget;
    if (!button || (related instanceof Node && languageNav.contains(related))) return;
    focusLanguage = '';
    syncFocusState();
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
  pageOn(layer, 'pointerover', event => {
    const star = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('.sg-projects-star') : null;
    if (!star) return;
    pointerLanguage = star.dataset.sgProjectsLanguage || '';
    updatePreview(Number(star.dataset.sgProjectId)); syncFocusState();
  });
  pageOn(layer, 'pointerout', event => {
    const star = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('.sg-projects-star') : null;
    const related = event.relatedTarget;
    if (!star || (related instanceof Node && star.contains(related))) return;
    pointerLanguage = ''; restoreFocusedPreview(); syncFocusState();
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
    if (event.key === 'Escape' && lockedLanguage) {
      event.preventDefault(); lockedLanguage = ''; pointerLanguage = ''; focusLanguage = ''; syncFocusState(); return;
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
    setRoving(next);
    const nextStar = stars.get(next);
    if (nextStar) { nextStar.focus({ preventScroll: true }); nextStar.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  });
  pageOn(layer, 'focusin', event => {
    const star = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('.sg-projects-star') : null;
    if (star) { setRoving(Number(star.dataset.sgProjectId)); focusLanguage = star.dataset.sgProjectsLanguage || ''; updatePreview(Number(star.dataset.sgProjectId)); syncFocusState(); }
  });
  pageOn(layer, 'focusout', event => {
    const star = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('.sg-projects-star') : null;
    const related = event.relatedTarget;
    if (star && !(related instanceof Node && star.contains(related))) { focusLanguage = ''; syncFocusState(); }
  });
  pageOn(sky, 'click', event => {
    if (detail!.open && event.target instanceof Element && !event.target.closest('.sg-projects-star, .sg-projects-observation, .sg-projects-language-nav')) closeDetail(false);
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
  const guide = query<HTMLElement>('guide'); if (guide) guide.textContent = '循着连线探索，点选项目名查看详情。';
  setRoving(roving); updateDirectory();
  if (previewId !== null) updatePreview(previewId);
  syncFocusState();
  atlas.hidden = false;
  root.classList.add('is-ready');
  root.querySelectorAll<HTMLElement>('[data-sg-projects-fallback]').forEach(element => { element.hidden = true; });
  layout();
  void document.fonts.ready.then(() => { if (root.isConnected) scheduleLayout(); });
}
