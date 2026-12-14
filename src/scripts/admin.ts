import '../styles/admin.css';
import { groups, type Group, type Section } from './admin/catalog';
import { collectFields, revert, selected, type Field } from './admin/fields';
import { initMap } from './admin/map';
import { initSearch } from './admin/search';
import { initTyping } from './admin/typing';

function initSettings(root: HTMLElement, form: HTMLFormElement, signal: AbortSignal) {
  const fields = collectFields(form);
  const typingInput = fields?.get('sgFrontTyping')?.controls[0];
  const submitRow = form.querySelector<HTMLElement>('.typecho-option-submit');
  const submit = submitRow?.querySelector<HTMLButtonElement>('button[type=submit]');
  if (!fields || !(typingInput instanceof HTMLTextAreaElement) || !submitRow || !submit) return;
  function get<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`主题设置模板缺少 ${selector}`);
    return element;
  }
  const icon = (name: string) => get<HTMLTemplateElement>(`template[data-icon="${name}"]`).innerHTML;
  const shell = get('.shell');
  const workspace = get('.workspace');
  const title = get('.title-line');
  const rail = get('.rail');
  const map = get('.map');
  const directory = get('.directory');
  const tabs = get('.tabs');
  const heading = get('#sg-heading');
  const sectionFields = get('#sg-fields');
  const links = get('.links');
  const save = get('.save');
  const changes = get<HTMLButtonElement>('#sg-changes');
  const review = get<HTMLDialogElement>('#sg-review');
  const list = get('#sg-listChanges');
  const sheet = get<HTMLDialogElement>('#sg-sheet');
  if (!sheet.showModal || !review.showModal) return;
  const hint = document.createElement('p');
  hint.className = 'help';
  sectionFields.append(hint);
  const pending = new Set<Field>();
  const groupButtons = new Map<Group, HTMLButtonElement>();
  const sectionButtons = new Map<Section, HTMLButtonElement>();
  const items = Array.from(fields.values());
  const fieldFor = (key: string) => fields.get(key)!;
  const read = (field: Field) => selected(field.controls)?.value ?? '';
  for (const group of groups) {
    if (group.sections.some(section => section.related?.some(key => !fields.has(key)))) return;
  }
  for (const button of map.querySelectorAll<HTMLButtonElement>('button[data-jump]')) {
    if (!fields.has(button.dataset.jump!)) return;
  }
  const home = initMap(root, fieldFor);
  const column = form.closest('[role=form]');
  const container = form.closest('.container');
  const status = form.querySelector<HTMLElement>('.sg-settings-status[data-ready]');
  let currentGroup: Group;

  function closeDialogs() {
    if (sheet.open) {
      sheet.close();
      if (sheet.contains(rail)) shell.prepend(rail);
      if (sheet.contains(map)) workspace.append(map);
    }
    if (review.open) review.close();
  }

  function openSheet(content: HTMLElement) {
    sheet.setAttribute('aria-label', content === rail ? '设置分类' : '在首页找');
    sheet.append(content);
    sheet.showModal();
    sheet.scrollTop = 0;
  }
  get('#sg-menu').onclick = () => openSheet(rail);
  get('.map-trigger').onclick = () => openSheet(map);
  sheet.oncancel = event => {
    event.preventDefault();
    closeDialogs();
  };
  for (const breakpoint of ['(max-width: 810px)', '(max-width: 1089px)']) {
    matchMedia(breakpoint).addEventListener('change', () => { if (sheet.open) closeDialogs(); }, { signal });
  }

  function markChanges() {
    changes.hidden = pending.size === 0;
    changes.textContent = `${pending.size} 项待保存`;
    save.classList.toggle('pending', pending.size > 0);
    const dirty = (section: Section) => section.fields.some(item => pending.has(fieldFor(item.key)));
    for (const [group, button] of groupButtons) {
      button.querySelector('strong')!.classList.toggle('dirty', group.sections.some(dirty));
    }
    for (const [section, button] of sectionButtons) button.classList.toggle('dirty', dirty(section));
  }

  function showSection(group: Group, section: Section) {
    closeDialogs();
    if (group !== currentGroup) {
      currentGroup = group;
      heading.textContent = group.title;
      for (const [item, button] of groupButtons) button.setAttribute('aria-current', String(group === item));
      sectionButtons.clear();
      for (const item of group.sections) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = item.title;
        button.onclick = () => showSection(group, item);
        sectionButtons.set(item, button);
      }
      tabs.replaceChildren(...sectionButtons.values());
    }
    for (const [item, button] of sectionButtons) button.setAttribute('aria-current', String(section === item));
    for (const field of items) field.block.hidden = field.section !== section;
    hint.hidden = !section.hint;
    hint.textContent = section.hint ?? '';
    links.hidden = !section.related?.length;
    links.innerHTML = '<span>相关设置</span>' + (section.related ?? []).map(key =>
      `<button type="button" class="row" data-jump="${key}">${fieldFor(key).label}${icon('arrow-up-right')}</button>`
    ).join('');
    markChanges();
    home.focus('');
    if (!root.hidden) title.scrollIntoView({ block: 'nearest' });
  }

  function jump(key: string) {
    const field = fieldFor(key);
    showSection(field.group, field.section);
    if (key === 'sgFrontTyping') typing.focus();
    else (selected(field.controls) ?? field.controls[0]).focus({ preventScroll: true });
    field.block.scrollIntoView({ block: 'nearest' });
    field.block.classList.add('target');
    window.setTimeout(() => field.block.classList.remove('target'), 1500);
  }

  for (const group of groups) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'group';
    button.innerHTML = `${icon(group.icon)}<span><strong>${group.title}</strong><small>${group.summary}</small></span>`;
    button.onclick = () => showSection(group, group.sections[0]);
    directory.append(button);
    groupButtons.set(group, button);
  }

  // 搜索、关联入口和修改清单仅展示目录元数据。
  get<HTMLInputElement>('#sg-search').placeholder = `搜索 ${items.length} 项设置，试试「首屏背景」`;
  initSearch(root, items.map(({ key, label, original, aliases, group, section, note }) => ({
    key, label, original, aliases, note, group: group.title, section: section.title, icon: icon(group.icon)
  })), jump, signal);

  function showChanges() {
    list.innerHTML = Array.from(pending, ({ key, label, group, section }) => `
      <div class="row change-row">
        <button type="button" class="result" data-jump="${key}">
          ${icon(group.icon)}<span><strong>${label}</strong><span class="quiet">${group.title} / ${section.title}</span></span>
        </button>
        <button type="button" class="quiet" data-revert="${key}" aria-label="撤销${label}">撤销</button>
      </div>`).join('');
    if (!review.open) review.showModal();
  }
  changes.onclick = showChanges;
  get('#sg-saveAll').onclick = () => {
    closeDialogs();
    submit.click();
  };
  root.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    if (event.target === sheet || event.target === review || event.target.closest('[data-close]')) closeDialogs();
    const button = event.target.closest('button');
    if (button?.dataset.jump) jump(button.dataset.jump);
    if (button?.dataset.revert) revert(fieldFor(button.dataset.revert));
  });

  // 记录宿主表单的原始顺序和标签，挂载中断时恢复同一批控件和事件。
  const originalRows = form.querySelectorAll<HTMLElement>('.typecho-option');
  signal.addEventListener('abort', () => {
    for (const { block, caption, original } of items) {
      block.hidden = false;
      delete block.dataset.field;
      caption.textContent = original;
    }
    form.append(...originalRows);
    column?.classList.remove('sg-settings-column');
    container?.classList.remove('sg-settings-container');
    if (status) status.hidden = false;
  });
  save.append(submitRow);
  for (const { block, key, caption, label } of items) {
    block.dataset.field = key;
    caption.textContent = label;
    sectionFields.append(block);
  }
  showSection(groups[0], groups[0].sections[0]);
  const typing = initTyping(typingInput, signal);
  home.render(typing.preview());
  sectionFields.addEventListener('focusin', event => {
    if (!(event.target instanceof Element)) return;
    const key = event.target.closest<HTMLElement>('[data-field]')?.dataset.field;
    if (key) home.focus(key);
    if (key === 'sgFrontTyping') home.render(typing.preview());
  });
  sectionFields.addEventListener('input', event => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement)) return;
    if (!fields.has(target.name)) return;
    const field = fieldFor(target.name);
    if (field.initial === read(field)) pending.delete(field);
    else pending.add(field);
    field.caption.classList.toggle('dirty', pending.has(field));
    markChanges();
    if (review.open) {
      if (pending.size) showChanges();
      else review.close();
    }
    if (field.key === 'sgBgLight' || field.key === 'sgBgDark') home.refreshWallpaper();
    else home.render(typing.preview());
  });

  // 只核对本次改写的 JSON 语法，原有的旧格式及空值继续沿用 Typecho 的保存行为。
  form.addEventListener('submit', event => {
    for (const field of pending) {
      const control = field.controls[0];
      if (!control.hasAttribute('data-sg-json-ready') || !control.value.trim()) continue;
      try {
        JSON.parse(control.value);
      } catch {
        event.preventDefault();
        event.stopImmediatePropagation();
        jump(field.key);
        field.block.querySelector<HTMLButtonElement>('[data-sg-format] button')?.click();
        return;
      }
    }
  }, { capture: true, signal });

  column?.classList.add('sg-settings-column');
  container?.classList.add('sg-settings-container');
  if (status) status.hidden = true;
  root.hidden = false;
  const error = items.find(field => field.block.querySelector('.error'));
  if (error) jump(error.key);
}

function start() {
  const root = document.querySelector<HTMLElement>('#sg-settings');
  const form = root?.closest('form');
  if (!root || !form || getComputedStyle(root).getPropertyValue('--sg-admin-ready').trim() !== '1') return;
  const controller = new AbortController();
  try {
    initSettings(root, form, controller.signal);
  } catch (error) {
    // 模板和资源版本不一致时也要保留原生输入项和提交按钮。
    root.hidden = true;
    controller.abort();
    console.warn('[Soraglass] 已回退到 Typecho 主题设置表单', error);
  }
}

if (document.readyState === 'complete') start();
else document.addEventListener('DOMContentLoaded', start, { once: true });
