import { navigate } from './navigation';
import { closeNavigationUI } from './navigation-ui';

/* 站内搜索面板（2026-11-29）。
   dialog 节点在 [data-sg-nav]/[data-sg-sheet] 之外、PJAX 换页不替换它，
   所以本模块是 document 级监听、只在 boot 绑定一次（同 images/icons），
   不走 pageOn —— 否则首次换页就会把监听全部 abort 掉。
   焦点圈定 / Esc / 关闭后焦点归还全部交给原生 showModal()，不手写 focus-trap。 */

interface SearchItem { title: string; url: string; type: string; date: string; excerpt: string }
interface SearchPayload { ok?: boolean; items?: SearchItem[]; more?: boolean }

let bound = false;

export function initSearch(): void {
  const dialog = document.querySelector<HTMLDialogElement>('[data-sg-search]');
  if (!dialog || bound) return;
  const input = dialog.querySelector<HTMLInputElement>('[data-sg-search-input]');
  const form = dialog.querySelector<HTMLFormElement>('[data-sg-search-form]');
  const list = dialog.querySelector<HTMLUListElement>('[data-sg-search-list]');
  const status = dialog.querySelector<HTMLElement>('[data-sg-search-status]');
  const all = dialog.querySelector<HTMLAnchorElement>('[data-sg-search-all]');
  if (!input || !form || !list || !status || !all) return;
  const historyPanel = dialog.querySelector<HTMLElement>('[data-sg-search-history]');
  const historyList = dialog.querySelector<HTMLUListElement>('[data-sg-search-history-list]');
  bound = true;

  let controller: AbortController | null = null;
  let debounce = 0;
  let items: SearchItem[] = [];
  let active = -1;
  let opener: HTMLElement | null = null;
  let resultKeyword = '';
  let history: string[] = [];
  let historyStorageFailed = false;
  const historyKey = 'sg-search-history';
  const cleanKeyword = (value: string): string => Array.from(
    value.replace(/[\uD800-\uDFFF]/gu, '').trim().replace(/\s+/g, ' '),
  ).slice(0, 40).join('');

  const readHistory = (): string[] => {
    if (historyStorageFailed) return history;
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(historyKey) || '[]');
      if (!Array.isArray(stored)) return [];
      const keywords = stored.filter((value): value is string => typeof value === 'string').map(cleanKeyword).filter(Boolean);
      return [...new Set(keywords)].slice(0, 8);
    } catch {
      return history;
    }
  };

  const saveHistory = (keywords: string[]): void => {
    history = keywords;
    try { localStorage.setItem(historyKey, JSON.stringify(history)); }
    catch { historyStorageFailed = true; }
  };

  const remember = (keyword: string): void => {
    keyword = cleanKeyword(keyword);
    if (keyword) saveHistory([keyword, ...readHistory().filter(value => value !== keyword)].slice(0, 8));
  };

  const renderHistory = (): void => {
    if (!historyPanel || !historyList) return;
    history = readHistory();
    historyList.replaceChildren();
    historyPanel.hidden = Boolean(input.value.trim()) || history.length === 0;
    if (!input.value.trim()) status.hidden = !historyPanel.hidden;
    history.forEach((keyword, index) => {
      const item = document.createElement('li');
      const term = document.createElement('button');
      term.type = 'button';
      term.className = 'sg-search-history-term';
      term.dataset.sgSearchHistoryTerm = keyword;
      term.textContent = keyword;
      term.addEventListener('click', () => {
        input.value = keyword;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'sg-search-history-remove';
      remove.dataset.sgSearchHistoryRemove = keyword;
      remove.textContent = '×';
      remove.setAttribute('aria-label', `删除搜索记录「${keyword}」`);
      remove.addEventListener('click', () => {
        saveHistory(readHistory().filter(value => value !== keyword));
        renderHistory();
        const remaining = historyList.querySelectorAll<HTMLButtonElement>('[data-sg-search-history-term]');
        (remaining[Math.min(index, remaining.length - 1)] || input).focus();
      });
      item.append(term, remove);
      historyList.append(item);
    });
  };

  const pageUrl = (kw: string): string => {
    const template = dialog.dataset.sgSearchUrl || '';
    if (template.includes('__SGKW__')) return template.replace('__SGKW__', encodeURIComponent(kw));
    const url = new URL(form.action, location.href);
    url.searchParams.set('s', kw);
    return url.href;
  };

  const setActive = (index: number): void => {
    active = index;
    const options = list.querySelectorAll<HTMLLIElement>('[role="option"]');
    options.forEach((option, i) => {
      const on = i === index;
      option.classList.toggle('is-active', on);
      option.setAttribute('aria-selected', String(on));
      if (on) {
        input.setAttribute('aria-activedescendant', option.id);
        option.scrollIntoView({ block: 'nearest' });
      }
    });
    if (index < 0) input.removeAttribute('aria-activedescendant');
  };

  const clearResults = (message: string): void => {
    items = [];
    resultKeyword = '';
    list.replaceChildren();
    list.hidden = true;
    all.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
    status.textContent = message;
    status.hidden = false;
    renderHistory();
  };

  /* 只将单个实体交给离屏 textarea 解码，绝不解析整段数据库文本。
     两轮兼容历史双重转义；解码后的 <img>/<script> 仍只作为文本节点输出。 */
  const entityDecoder = document.createElement('textarea');
  const decodeText = (text: string): string => {
    for (let pass = 0; pass < 2; pass++) {
      const decoded = text.replace(/&(?:#x[\da-f]+|#\d+|[a-z][\da-z]+);/gi, entity => {
        entityDecoder.innerHTML = entity;
        return entityDecoder.value;
      });
      if (decoded === text) break;
      text = decoded;
    }
    return text;
  };

  /* 关键词高亮：实体解码后分段创建纯文本 + <mark>，不拼接结果 HTML。 */
  const highlight = (text: string, kw: string): DocumentFragment => {
    text = decodeText(text);
    const fragment = document.createDocumentFragment();
    const tokens = kw.split(/\s+/).filter(Boolean).map(token => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!tokens.length) { fragment.append(text); return fragment; }
    const pattern = new RegExp(`(${tokens.join('|')})`, 'gi');
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      const at = match.index ?? 0;
      if (at > last) fragment.append(text.slice(last, at));
      const mark = document.createElement('mark');
      mark.textContent = match[0];
      fragment.append(mark);
      last = at + match[0].length;
    }
    if (last < text.length) fragment.append(text.slice(last));
    return fragment;
  };

  const render = (payload: SearchPayload, kw: string): void => {
    items = Array.isArray(payload.items) ? payload.items : [];
    list.replaceChildren();
    active = -1;
    input.removeAttribute('aria-activedescendant');
    if (!items.length) {
      clearResults(`没有匹配「${kw}」的内容，回车可到结果页再试`);
      resultKeyword = kw;
      all.hidden = false;
      all.href = pageUrl(kw);
      return;
    }
    resultKeyword = kw;
    items.forEach((item, index) => {
      const option = document.createElement('li');
      option.id = `sg-search-opt-${index}`;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      const link = document.createElement('a');
      link.href = item.url;
      link.className = 'sg-search-item';
      link.tabIndex = -1;

      const head = document.createElement('span');
      head.className = 'sg-search-item-head';
      const title = document.createElement('span');
      title.className = 'sg-search-item-title';
      title.append(highlight(item.title || item.url, kw));
      const chip = document.createElement('span');
      chip.className = 'sg-search-item-type';
      chip.textContent = item.type === 'page' ? '页面' : '文章';
      head.append(title, chip);

      const sub = document.createElement('span');
      sub.className = 'sg-search-item-sub';
      const excerpt = document.createElement('span');
      excerpt.className = 'sg-search-item-excerpt';
      excerpt.append(highlight(item.excerpt || '', kw));
      const date = document.createElement('span');
      date.className = 'sg-search-item-date';
      date.textContent = item.date || '';
      sub.append(excerpt, date);

      link.append(head, sub);
      option.append(link);
      list.append(option);
    });
    list.hidden = false;
    status.hidden = true;
    input.setAttribute('aria-expanded', 'true');
    all.hidden = false;
    all.href = pageUrl(kw);
    all.firstChild!.textContent = payload.more ? '查看全部结果' : '打开结果页';
  };

  const search = async (kw: string): Promise<void> => {
    controller?.abort();
    const current = new AbortController();
    controller = current;
    status.textContent = '搜索中…';
    status.hidden = false;
    try {
      const url = new URL(form.action, location.href);
      url.searchParams.set('sg-search', kw);
      const response = await fetch(url, { signal: current.signal, credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (current.signal.aborted) return;
      if (!response.ok) throw new Error('Search unavailable');
      const payload = await response.json() as SearchPayload;
      if (current.signal.aborted) return;
      if (!payload.ok) throw new Error('Search rejected');
      render(payload, kw);
    } catch {
      if (current.signal.aborted) return;
      clearResults('搜索暂时不可用，回车可到结果页再试');
      resultKeyword = kw;
      all.hidden = false;
      all.href = pageUrl(kw);
    }
  };

  const open = (): void => {
    if (dialog.open) return;
    closeNavigationUI();
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    renderHistory();
    dialog.classList.add('is-open');
    dialog.showModal();
    input.focus();
    input.select();
  };

  const close = (): void => {
    if (!dialog.open) return;
    dialog.classList.remove('is-open');
    dialog.close();
  };

  /* 原生 close（Esc / closedby / 脚本）统一善后；焦点归还由 showModal 平台行为完成，
     触发入口在 PJAX 后可能被换掉，isConnected 不成立时不再强焦点。
     close 事件异步派发：关闭后同帧重开时旧事件才到达，dialog.open 为 true 说明
     已经重新打开，不能把新会话的 is-open / 请求清掉 */
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    dialog.classList.remove('is-open');
    controller?.abort();
    window.clearTimeout(debounce);
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });

  /* 轻 dismiss：dialog 本体是全屏 scrim（同 .sg-sheet），点击落在元素边界「内」，
     closedby="any" 只认元素外点击、在这里永不触发 —— 沿用抽屉的 target===dialog 判定。
     面板内点击（target 是子节点）不关。 */
  dialog.addEventListener('click', event => {
    if (event.target === dialog) { close(); return; }
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (link && !event.defaultPrevented) {
      if (link.matches('.sg-search-item, [data-sg-search-all]')) remember(resultKeyword);
      close();
    }
  });

  input.addEventListener('input', () => {
    window.clearTimeout(debounce);
    controller?.abort();
    const kw = cleanKeyword(input.value);
    if (!kw) { clearResults('输入关键词开始搜索'); return; }
    clearResults('搜索中…');
    /* 输入变化先清理过期结果，再防抖发起搜索。 */
    debounce = window.setTimeout(() => { void search(kw); }, 250);
  });

  input.addEventListener('keydown', event => {
    /* Chrome 的 type=search 会把首个 Esc 吞掉去清空输入值，dialog 的 cancel 收不到 ——
       这里显式接管，保证「Esc 关闭」的承诺一次生效 */
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!items.length) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((active + step + items.length) % items.length);
    } else if (event.key === 'Enter' && active >= 0 && items[active]) {
      event.preventDefault();
      const target = items[active].url;
      remember(resultKeyword);
      close();
      void navigate(target);
    }
  });

  /* 无选中项时回车 = 去完整结果页（原生 GET 表单在无 JS 时同样可达） */
  form.addEventListener('submit', event => {
    event.preventDefault();
    const kw = cleanKeyword(input.value);
    if (!kw) return;
    remember(kw);
    close();
    void navigate(pageUrl(kw));
  });

  dialog.querySelector('[data-sg-search-close]')?.addEventListener('click', close);
  dialog.querySelector('[data-sg-search-history-clear]')?.addEventListener('click', () => {
    saveHistory([]);
    renderHistory();
    input.focus();
  });

  /* 入口按钮在 nav/sheet 里、随 PJAX 更换 —— document 级委托，不逐个绑定 */
  document.addEventListener('click', event => {
    const trigger = event.target instanceof Element ? event.target.closest('[data-sg-search-open]') : null;
    if (trigger) { event.preventDefault(); open(); }
  });
  document.addEventListener('keydown', event => {
    if (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey) {
      event.preventDefault();
      if (dialog.open) close(); else open();
    }
  });
}
