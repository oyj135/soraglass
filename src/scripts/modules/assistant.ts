import { closeNavigationUI } from './navigation-ui';

/* AI 助手面板（2026-11-29 第一百二十三轮）。
   形态照抄 modules/search.ts：dialog 节点在 #sg-main 之外（footer.php），
   PJAX 换页不替换它，所以本模块是 document 级监听、只在 boot 绑定一次。
   入口按钮用事件委托 —— 右侧竖排按钮组若将来重绘，也不必重新绑。 */

interface Turn { role: 'user' | 'assistant'; content: string }
interface Ref { title: string; url: string; source?: 'web' }

const STORE_KEY = 'sg-ai-chat';
const MAX_TURNS = 20;

let bound = false;

/** 只保留最近 24 小时、最多 MAX_TURNS 条，避免 localStorage 变成垃圾场。 */
function loadTurns(): Turn[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw) as { at?: number; turns?: Turn[] };
    if (!data || typeof data.at !== 'number' || Date.now() - data.at > 86400000) return [];
    if (!Array.isArray(data.turns)) return [];
    return data.turns
      .filter((t): t is Turn => !!t && (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string')
      .slice(-MAX_TURNS);
  } catch {
    return [];
  }
}

function saveTurns(turns: Turn[]): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ at: Date.now(), turns: turns.slice(-MAX_TURNS) }));
  } catch {
    /* 隐私模式或配额满：不保存也不影响本次对话 */
  }
}

/** 行内标记：**加粗**、`代码`。一律走 DOM 节点，不拼 innerHTML（模型输出不可信）。 */
function inline(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const at = match.index ?? 0;
    if (at > last) fragment.append(text.slice(last, at));
    const token = match[0];
    const node = document.createElement(token.startsWith('**') ? 'strong' : 'code');
    node.textContent = token.startsWith('**') ? token.slice(2, -2) : token.slice(1, -1);
    fragment.append(node);
    last = at + token.length;
  }
  if (last < text.length) fragment.append(text.slice(last));
  return fragment;
}

/**
 * 轻量 Markdown：代码块、有序/无序列表、三级标题、段落。
 * 不做表格与嵌套 —— 模型在短答里几乎不用，做了也只是增加解析出错的面。
 */
function renderRich(source: string): DocumentFragment {
  const root = document.createDocumentFragment();
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  let paragraph: string[] = [];
  let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
  let code: string[] | null = null;

  const flushParagraph = (): void => {
    if (!paragraph.length) return;
    const p = document.createElement('p');
    p.append(inline(paragraph.join(' ')));
    root.append(p);
    paragraph = [];
  };
  const flushList = (): void => {
    if (!list) return;
    const node = document.createElement(list.tag);
    for (const item of list.items) {
      const li = document.createElement('li');
      li.append(inline(item));
      node.append(li);
    }
    root.append(node);
    list = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (code) {
      if (trimmed.startsWith('```')) {
        const pre = document.createElement('pre');
        const codeNode = document.createElement('code');
        codeNode.textContent = code.join('\n');
        pre.append(codeNode);
        root.append(pre);
        code = null;
      } else {
        code.push(line);
      }
      continue;
    }
    if (trimmed.startsWith('```')) {
      flushParagraph();
      flushList();
      code = [];
      continue;
    }

    if (trimmed === '') {
      flushParagraph();
      flushList();
      continue;
    }

    const bullet = trimmed.match(/^[-*]\s+(.*)$/);
    const ordered = trimmed.match(/^\d+[.、]\s+(.*)$/);
    if (bullet || ordered) {
      flushParagraph();
      const tag = bullet ? 'ul' : 'ol';
      if (!list || list.tag !== tag) {
        flushList();
        list = { tag, items: [] };
      }
      list.items.push((bullet ? bullet[1] : ordered?.[1]) ?? '');
      continue;
    }

    const heading = trimmed.match(/^#{1,4}\s+(.*)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const h = document.createElement('h4');
      h.append(inline(heading[1]));
      root.append(h);
      continue;
    }

    if (list) {
      /* 列表项内部的续行并入上一条，避免被拆成独立段落 */
      list.items[list.items.length - 1] += ' ' + trimmed;
      continue;
    }
    paragraph.push(trimmed);
  }

  if (code && code.length) {
    const pre = document.createElement('pre');
    const codeNode = document.createElement('code');
    codeNode.textContent = code.join('\n');
    pre.append(codeNode);
    root.append(pre);
  }
  flushParagraph();
  flushList();
  return root;
}

export function initAssistant(): void {
  const dialog = document.querySelector<HTMLDialogElement>('[data-sg-assistant]');
  if (!dialog || bound) return;
  const log = dialog.querySelector<HTMLElement>('[data-sg-ai-log]');
  const form = dialog.querySelector<HTMLFormElement>('[data-sg-ai-form]');
  const input = dialog.querySelector<HTMLTextAreaElement>('[data-sg-ai-input]');
  const status = dialog.querySelector<HTMLElement>('[data-sg-ai-status]');
  const left = dialog.querySelector<HTMLElement>('[data-sg-ai-left]');
  const sendBtn = dialog.querySelector<HTMLButtonElement>('[data-sg-ai-send]');
  const stopBtn = dialog.querySelector<HTMLButtonElement>('[data-sg-ai-stop]');
  const clearBtn = dialog.querySelector<HTMLButtonElement>('[data-sg-ai-clear]');
  const closeBtn = dialog.querySelector<HTMLButtonElement>('[data-sg-ai-close]');
  if (!log || !form || !input || !status || !left || !sendBtn || !stopBtn || !clearBtn || !closeBtn) return;
  bound = true;

  const url = dialog.dataset.sgAiUrl || '';
  /* cid 每次实时读：面板常驻，PJAX 换到文章页后 #sg-main 的 data-sg-cid 已经变了，
     用初始化时的快照会一直停在「首页无 cid」状态。 */
  const currentCid = (): number => {
    const main = document.querySelector('[data-sg-cid]');
    const live = Number(main?.getAttribute('data-sg-cid') || 0);
    return live > 0 ? live : Number(dialog.dataset.sgAiCid || 0);
  };
  let turns: Turn[] = loadTurns();
  let controller: AbortController | null = null;
  let busy = false;
  let quota = Number(dialog.dataset.sgAiQuota || 0);

  const setLeft = (n: number): void => {
    quota = Math.max(0, n);
    left.textContent = quota > 0 ? `今日剩余 ${quota} 次` : '今日额度已用完';
    left.classList.toggle('is-empty', quota <= 0);
    sendBtn.disabled = quota <= 0 || busy;
  };

  const setStatus = (text: string, kind: 'info' | 'error' | '' = ''): void => {
    status.textContent = text;
    status.classList.toggle('is-error', kind === 'error');
    status.hidden = text === '';
  };

  const scrollToEnd = (): void => {
    log.scrollTop = log.scrollHeight;
  };

  /* 只有本来就在底部才跟着流式滚：用户在往上翻旧对话时不该被拽回来 */
  const nearBottom = (): boolean => log.scrollHeight - log.scrollTop - log.clientHeight < 80;

  const autosize = (): void => {
    input.style.height = 'auto';
    input.style.height = Math.min(132, Math.max(38, input.scrollHeight)) + 'px';
  };

  const bubble = (role: 'user' | 'assistant', text: string): HTMLElement => {
    const row = document.createElement('div');
    row.className = `sg-ai-msg is-${role === 'user' ? 'user' : 'bot'}`;
    const body = document.createElement('div');
    body.className = 'sg-ai-bubble';
    const content = document.createElement('div');
    content.className = 'sg-ai-text';
    if (role === 'user') {
      content.textContent = text;
    } else {
      content.append(renderRich(text));
    }
    body.append(content);
    row.append(body);
    log.append(row);
    scrollToEnd();
    return body;
  };

  const welcome = (): void => {
    const body = document.createElement('div');
    body.className = 'sg-ai-msg is-bot is-welcome';
    const inner = document.createElement('div');
    inner.className = 'sg-ai-bubble';
    const head = document.createElement('p');
    head.className = 'sg-ai-welcome-head';
    head.textContent = '我是空璃的站内助手。';
    const tip = document.createElement('p');
    tip.textContent = currentCid() > 0
      ? '可以问我这篇写了什么、有哪些相关文章；回答只依据站内内容。'
      : '可以问我站里写过什么、项目怎么做的、有哪些页面；回答只依据站内内容。';
    inner.append(head, tip);
    body.append(inner);
    log.append(body);
  };

  const restore = (): void => {
    log.replaceChildren();
    for (const turn of turns) bubble(turn.role, turn.content);
    if (!turns.length) welcome();
    scrollToEnd();
  };

  const renderRefs = (body: HTMLElement, refs: Ref[]): void => {
    if (!refs.length) return;
    const wrap = document.createElement('div');
    wrap.className = 'sg-ai-refs';
    for (const ref of refs) {
      if (!ref || typeof ref.title !== 'string' || typeof ref.url !== 'string') continue;
      let parsed: URL;
      try {
        parsed = new URL(ref.url, ref.source === 'web' ? undefined : window.location.href);
      } catch {
        continue;
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      const link = document.createElement('a');
      link.className = 'sg-ai-ref';
      link.href = parsed.href;
      if (ref.source === 'web') {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      link.textContent = ref.source === 'web' ? `联网 · ${ref.title}` : ref.title;
      wrap.append(link);
    }
    if (!wrap.childElementCount) return;
    body.append(wrap);
    scrollToEnd();
  };

  const finish = (text: string, refs: Ref[] = [], partial = false): void => {
    const value = partial ? `${text}\n\n（已停止）` : text;
    turns.push({ role: 'assistant', content: value.trim() });
    saveTurns(turns);
  };

  /** 读 SSE：按空行切事件块，逐条取 data 的 JSON。 */
  const consume = async (response: Response, body: HTMLElement): Promise<void> => {
    const textNode = body.querySelector<HTMLElement>('.sg-ai-text');
    if (!textNode) return;
    const reader = response.body?.getReader();
    if (!reader) throw new Error('当前浏览器不支持流式读取。');
    const decoder = new TextDecoder('utf-8');
    let raw = '';
    let buffer = '';
    let refs: Ref[] = [];
    let failure = '';

    const handle = (block: string): void => {
      let event = 'message';
      const dataLines: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) return;
      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
      } catch {
        return;
      }
      if (event === 'meta') {
        setLeft(Number(payload.left ?? quota));
        return;
      }
      if (event === 'delta') {
        raw += String(payload.t ?? '');
        const stick = nearBottom();
        textNode.textContent = raw;
        if (stick) scrollToEnd();
        return;
      }
      if (event === 'error') {
        failure = String(payload.message ?? '回答失败。');
        return;
      }
      if (event === 'done') {
        setLeft(Number(payload.left ?? quota));
        refs = Array.isArray(payload.refs) ? (payload.refs as Ref[]) : [];
      }
    };

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let at = buffer.indexOf('\n\n');
      while (at >= 0) {
        handle(buffer.slice(0, at).replace(/\r/g, ''));
        buffer = buffer.slice(at + 2);
        at = buffer.indexOf('\n\n');
      }
    }
    if (buffer.trim()) handle(buffer.trim());

    if (failure) throw new Error(failure);
    if (!raw.trim()) throw new Error('模型没有返回内容，请稍后再试。');

    textNode.replaceChildren(renderRich(raw));
    renderRefs(body, refs);
    finish(raw);
    scrollToEnd();
  };

  const send = async (text: string): Promise<void> => {
    if (busy || !text.trim()) return;
    if (quota <= 0) {
      setStatus('今天的额度用完了，明天再来。', 'error');
      return;
    }

    const question = text.trim();
    turns.push({ role: 'user', content: question });
    saveTurns(turns);
    bubble('user', question);
    input.value = '';
    autosize();

    const body = bubble('assistant', '');
    const textNode = body.querySelector<HTMLElement>('.sg-ai-text');
    if (textNode) textNode.classList.add('is-streaming');

    busy = true;
    sendBtn.disabled = true;
    stopBtn.hidden = false;
    setStatus('正在回答…');
    controller = new AbortController();
    dialog.setAttribute('aria-busy', 'true');

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          q: question,
          cid: currentCid(),
          hist: turns.slice(0, -1).slice(-8).map(t => ({ role: t.role, content: t.content })),
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const detail = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(detail?.message || `请求失败（HTTP ${response.status}）`);
      }
      await consume(response, body);
      setStatus('');
    } catch (error) {
      const aborted = (error as Error)?.name === 'AbortError';
      const message = aborted ? '' : ((error as Error)?.message || '回答失败，请稍后再试。');
      const current = textNode?.textContent || '';
      if (current.trim()) {
        textNode?.replaceChildren(renderRich(current));
        finish(current, [], true);
      } else {
        body.classList.add('is-failed');
        const note = document.createElement('p');
        note.className = 'sg-ai-fail';
        note.textContent = aborted ? '已停止。' : message;
        body.append(note);
      }
      if (!aborted) setStatus(message, 'error');
      else setStatus('');
    } finally {
      textNode?.classList.remove('is-streaming');
      busy = false;
      controller = null;
      stopBtn.hidden = true;
      dialog.removeAttribute('aria-busy');
      setLeft(quota);
    }
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void send(input.value);
  });
  input.addEventListener('input', autosize);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void send(input.value);
    }
  });
  stopBtn.addEventListener('click', () => controller?.abort());
  clearBtn.addEventListener('click', () => {
    controller?.abort();
    turns = [];
    saveTurns(turns);
    log.replaceChildren();
    welcome();
    setStatus('');
    input.focus();
  });
  closeBtn.addEventListener('click', () => dialog.close());

  /* 面板本体是全屏 scrim（同搜索），点遮罩关闭只能靠 target===dialog 判定 */
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  document.addEventListener('click', (event) => {
    const trigger = (event.target as Element | null)?.closest('[data-sg-assistant-open]');
    if (!trigger) return;
    event.preventDefault();
    closeNavigationUI();
    /* 空对话时的欢迎语带「是否当前文章」的判断，换页后重算一次 */
    if (!turns.length) {
      log.replaceChildren();
      welcome();
    }
    if (!dialog.open) dialog.showModal();
    setLeft(quota);
    setStatus(quota > 0 ? '' : '今天的额度用完了，明天再来。', quota > 0 ? '' : 'error');
    window.setTimeout(() => input.focus(), 60);
  });

  restore();
  setLeft(quota);
  autosize();
}
