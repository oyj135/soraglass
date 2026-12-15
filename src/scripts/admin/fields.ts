import { groups, type Group, type Section } from './catalog';

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export interface Field {
  key: string;
  label: string;
  original: string;
  group: Group;
  section: Section;
  block: HTMLElement;
  caption: HTMLLabelElement;
  controls: Control[];
  initial: string;
}

export function selected(controls: Control[]) {
  return controls.find(control => !(control instanceof HTMLInputElement) || control.type !== 'radio' || control.checked);
}

// 在移动任何节点之前匹配原生表单。字段增删或宿主切换了结构时保留完整的原始页面。
export function collectFields(form: HTMLFormElement) {
  const fields = new Map<string, Field>();
  const blocks = new Set<HTMLElement>();
  for (const group of groups) {
    for (const section of group.sections) {
      for (const item of section.fields) {
        const controls = Array.from(form.querySelectorAll<Control>(`[name="${item.key}"]`));
        const block = controls[0]?.closest<HTMLElement>('.typecho-option');
        const caption = block?.querySelector<HTMLLabelElement>('label.typecho-label');
        if (!block || !caption || blocks.has(block) || fields.has(item.key)) return;
        if (controls.some(control => !block.contains(control))) return;
        blocks.add(block);
        fields.set(item.key, {
          ...item, original: caption.textContent || '', group, section, block, caption, controls,
          initial: selected(controls)?.value ?? ''
        });
      }
    }
  }
  if (form.querySelectorAll('.typecho-option:not(.typecho-option-submit)').length !== fields.size) return;
  return fields;
}

export function revert(field: Field) {
  for (const control of field.controls) {
    if (control instanceof HTMLInputElement && control.type === 'radio') {
      control.checked = control.value === field.initial;
    } else {
      control.value = field.initial;
    }
  }
  const target = selected(field.controls) ?? field.controls[0];
  target.dispatchEvent(new Event('input', { bubbles: true }));
}
