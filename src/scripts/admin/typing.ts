const timings = [
  ['speed', '打字', 30, 400, 90],
  ['hold', '停顿', 400, 20000, 2200],
  ['erase', '删除', 10, 300, 40]
] as const;

type Typing = { lines: string[]; loop?: boolean; speed?: number; hold?: number; erase?: number };

// 单行控件无法无损表示的内容交给原生 JSON 编辑器。
function readTyping(raw: string): Typing | null {
  if (!raw.trim()) return { lines: [] };
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object') return null;
  const data = (Array.isArray(value) ? { lines: value } : value) as Typing;
  if (!Array.isArray(data.lines) || data.lines.length > 6) return null;
  if (data.lines.some(line => typeof line !== 'string' || /[\r\n]/.test(line) || [...line].length > 120)) return null;
  if (data.loop !== undefined && typeof data.loop !== 'boolean') return null;
  for (const [key, , min, max] of timings) {
    const ms = data[key];
    if (ms !== undefined && (!Number.isInteger(ms) || ms < min || ms > max)) return null;
  }
  return data;
}

export function initTyping(input: HTMLTextAreaElement, signal: AbortSignal) {
  const field = input.parentElement!;
  const label = field.querySelector<HTMLLabelElement>('label.typecho-label')!;
  const format = field.querySelector<HTMLElement>('textarea + div[data-sg-format]');
  const note = field.querySelector<HTMLElement>('p.description');
  const title = document.createElement('div');
  title.className = 'row spread field-title';
  title.innerHTML = `<div class="segment">
    <button type="button">逐句编辑</button><button type="button">JSON</button>
  </div>`;
  const [edit, json] = title.querySelectorAll('button');
  const warning = document.createElement('p');
  warning.className = 'warn';
  warning.textContent = '当前内容请用 JSON 编辑。逐句模式支持最多 6 句、每句 120 字的字符串数组，或带 lines 的对象。';
  const editor = document.createElement('div');
  editor.innerHTML = `
    <div class="lines"></div>
    <div class="row spread line-tools">
      <button type="button" class="row add">＋ 添加一句</button><span class="quiet"></span>
    </div>
    <details class="reveal">
      <summary class="row">打字与停顿<span class="quiet"></span>⌄</summary>
      <div class="timings"></div>
      <label class="toggle">循环播放<input type="checkbox" role="switch"></label>
    </details>
    <p class="note">最多 6 句，每句 120 字以内。留空时显示站点副标题。</p>`;
  const originalFor = label.htmlFor;
  signal.addEventListener('abort', () => {
    if (title.contains(label)) title.before(label);
    label.htmlFor = originalFor;
    title.remove();
    editor.remove();
    warning.remove();
    input.hidden = false;
    if (format) format.hidden = false;
    if (note) note.hidden = false;
  });
  label.before(title);
  title.prepend(label);
  title.after(editor, warning);
  const list = editor.querySelector<HTMLElement>('.lines')!;
  const add = editor.querySelector('button')!;
  const count = editor.querySelector<HTMLElement>('.line-tools .quiet')!;
  const summary = editor.querySelector<HTMLElement>('summary .quiet')!;
  const controls = editor.querySelector<HTMLElement>('.timings')!;
  const loop = editor.querySelector<HTMLInputElement>('[role=switch]')!;
  let writing = false;

  function bind(data: Typing) {
    const raw = input.value;
    const array = raw.trimStart().startsWith('[');
    const empty = !data.lines.length;
    const original = JSON.stringify(data);
    function describe() {
      summary.textContent = `${data.speed ?? 90} ms · ${data.loop === false ? '单次' : '循环'}`;
    }
    function sync() {
      const simple = array && Object.keys(data).length === 1;
      if (empty && data.lines.length === 1 && !data.lines[0]) data.lines = [];
      input.value = JSON.stringify(data) === original ? raw : JSON.stringify(simple ? data.lines : data);
      describe();
      writing = true;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      writing = false;
    }
    function draw(index?: number) {
      list.replaceChildren();
      const rows = data.lines.length ? data.lines : [''];
      rows.forEach((line, i) => {
        const row = document.createElement('div');
        row.className = 'sentence';
        row.innerHTML = `<input type="text" aria-label="第 ${i + 1} 句打字文案" placeholder="输入一句话">
          <button type="button" class="square" aria-label="删除第 ${i + 1} 句">×</button>`;
        const text = row.querySelector('input')!;
        if (!i) text.id = label.htmlFor;
        text.value = line;
        text.oninput = () => {
          if ([...text.value].length > 120) text.value = [...text.value].slice(0, 120).join('');
          rows[i] = text.value;
          data.lines = rows;
          sync();
        };
        row.querySelector('button')!.onclick = () => {
          rows.splice(i, 1);
          data.lines = rows;
          draw(Math.min(i, Math.max(0, rows.length - 1)));
          sync();
        };
        list.append(row);
      });
      add.hidden = rows.length >= 6;
      count.textContent = `${rows.length} / 6 句`;
      add.onclick = () => {
        rows.push('');
        data.lines = rows;
        draw(rows.length - 1);
        sync();
      };
      if (index !== undefined) list.children[index].querySelector('input')!.focus();
    }
    controls.replaceChildren();
    for (const [key, text, min, max, fallback] of timings) {
      const caption = document.createElement('label');
      caption.textContent = `${text} (ms)`;
      const control = document.createElement('input');
      control.type = 'number';
      control.step = 'any';
      control.value = String(data[key] ?? fallback);
      control.oninput = () => {
        data[key] = control.value ? Math.min(max, Math.max(min, Math.round(control.valueAsNumber))) : fallback;
        sync();
      };
      control.onblur = () => { control.value = String(data[key] ?? fallback); };
      caption.append(control);
      controls.append(caption);
    }
    loop.checked = data.loop ?? true;
    loop.oninput = () => { data.loop = loop.checked; sync(); };
    describe();
    draw();
  }

  function show(useJSON: boolean) {
    const data = readTyping(input.value);
    const plain = !useJSON && data !== null;
    warning.hidden = data !== null;
    edit.setAttribute('aria-pressed', String(plain));
    json.setAttribute('aria-pressed', String(!plain));
    label.htmlFor = plain ? `${input.id}-line` : input.id;
    editor.hidden = !plain;
    input.hidden = plain;
    if (format) format.hidden = plain;
    if (note) note.hidden = plain;
    if (plain) bind(data);
    controls.querySelectorAll('input').forEach(control => { control.disabled = !plain; });
  }
  const focus = () => (editor.hidden ? input : list.querySelector('input')!).focus();
  edit.onclick = () => { show(false); focus(); };
  json.onclick = () => { show(true); focus(); };
  editor.addEventListener('keydown', event => {
    if (event.target instanceof HTMLInputElement && event.key === 'Enter' && !event.isComposing) event.preventDefault();
  });
  editor.addEventListener('input', event => event.stopPropagation());
  input.addEventListener('input', () => { if (!writing) show(editor.hidden); }, { signal });
  input.form?.addEventListener('reset', () => queueMicrotask(() => show(editor.hidden)), { signal });
  show(false);
  function preview() {
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && list.contains(active) && active.value.trim()) return active.value.trim();
    return readTyping(input.value)?.lines.find(line => line.trim())?.trim() ?? '';
  }
  return { focus, preview };
}
