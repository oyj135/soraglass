import { onPageDispose, pageFrame, pageOn, pageTimeout } from './lifecycle';

type Point = { x: number; y: number };
type InkDot = Point & { element: HTMLSpanElement };

const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

function initFilters(root: HTMLElement): void {
  const group = root.querySelector<HTMLElement>('[data-effects-filters]');
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-effect-filter]')];
  const cards = [...root.querySelectorAll<HTMLElement>('[data-effect-card]')];
  const count = root.querySelector<HTMLElement>('[data-effect-count]');
  if (!group || !cards.length || !count) return;
  const effectCount = count;

  function filterEffects(filter: string): void {
    let visibleCount = 0;
    for (const card of cards) {
      const tags = (card.dataset.effectTags || '').split(/\s+/);
      const visible = filter === 'all' || tags.includes(filter);
      card.hidden = !visible;
      if (visible) visibleCount += 1;
    }
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.effectFilter === filter));
    effectCount.textContent = '显示 ' + visibleCount + ' 个效果';
  }

  pageOn(group, 'click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('[data-effect-filter]');
    if (button && group.contains(button)) filterEffects(button.dataset.effectFilter || 'all');
  });
  group.hidden = false;
  filterEffects('all');
}

function initRipples(root: HTMLElement): void {
  pageOn(root, 'click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('[data-ripple-button]');
    if (!button || motionPreference.matches) return;

    const bounds = button.getBoundingClientRect();
    const x = event.detail === 0 ? bounds.width / 2 : event.clientX - bounds.left;
    const y = event.detail === 0 ? bounds.height / 2 : event.clientY - bounds.top;
    const size = Math.hypot(Math.max(x, bounds.width - x), Math.max(y, bounds.height - y)) * 2;
    const ripple = document.createElement('span');
    ripple.className = 'sg-effects-lab__ripple';
    ripple.setAttribute('aria-hidden', 'true');
    ripple.style.left = x + 'px';
    ripple.style.top = y + 'px';
    ripple.style.setProperty('--sg-ripple-size', size + 'px');
    button.append(ripple);
    pageTimeout(() => ripple.remove(), 800);
  });
}

function initGlassCards(root: HTMLElement): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-glass-toggle]')) {
    pageOn(button, 'click', () => {
      const locked = button.getAttribute('aria-pressed') === 'true';
      button.setAttribute('aria-pressed', String(!locked));
      button.setAttribute('aria-label', locked ? '锁定玻璃卡片的展开状态' : '取消锁定玻璃卡片');
    });
  }
}

function initInkTrail(root: HTMLElement): void {
  const stage = root.querySelector<HTMLElement>('[data-ink-zone]');
  const instruction = root.querySelector<HTMLElement>('[data-ink-status]');
  const visualInstruction = root.querySelector<HTMLElement>('[data-ink-instruction]');
  const hint = root.querySelector<HTMLElement>('[data-ink-hint]');
  if (!stage || !instruction || !visualInstruction || !hint) return;
  const inkStage = stage;
  const statusText = instruction;
  const visibleInstruction = visualInstruction;
  const visibleHint = hint;

  const dotCount = 26;
  const dots: InkDot[] = [];
  for (let index = 0; index < dotCount; index += 1) {
    const element = document.createElement('span');
    element.className = 'sg-effects-lab__ink-dot';
    element.setAttribute('aria-hidden', 'true');
    inkStage.append(element);
    dots.push({ element, x: 0, y: 0 });
  }

  let target: Point | null = null;
  let frameScheduled = false;
  let demoStartedAt = 0;
  let demoFrom: Point = { x: 0, y: 0 };
  let demoTo: Point = { x: 0, y: 0 };
  let playingDemo = false;
  let hideWhenSettled = false;

  function hideDots(): void {
    for (const dot of dots) dot.element.style.opacity = '0';
  }

  function animate(time: number): void {
    frameScheduled = false;
    if (!target || motionPreference.matches) return;

    if (playingDemo) {
      const progress = Math.min((time - demoStartedAt) / 1000, 1);
      const eased = progress * progress * (3 - 2 * progress);
      target = {
        x: demoFrom.x + (demoTo.x - demoFrom.x) * eased,
        y: demoFrom.y + (demoTo.y - demoFrom.y) * eased,
      };
      if (progress >= 1) playingDemo = false;
    }

    let hasMotion = false;
    for (let index = 0; index < dots.length; index += 1) {
      const dot = dots[index];
      const next = index === 0 ? target : dots[index - 1];
      if (Math.abs(next.x - dot.x) + Math.abs(next.y - dot.y) > .35) hasMotion = true;
      dot.x += (next.x - dot.x) * .34;
      dot.y += (next.y - dot.y) * .34;
      dot.element.style.transform = 'translate(' + dot.x + 'px, ' + dot.y + 'px) translate(-50%, -50%) scale(' + (1 - index / dotCount) + ')';
      dot.element.style.opacity = String(1 - index / dotCount);
    }

    if (playingDemo || hasMotion) {
      scheduleFrame();
    } else if (hideWhenSettled) {
      hideDots();
      target = null;
    }
  }

  function scheduleFrame(): void {
    if (frameScheduled || motionPreference.matches) return;
    frameScheduled = true;
    pageFrame(animate);
  }

  function playDemo(): void {
    if (motionPreference.matches) return;
    const bounds = inkStage.getBoundingClientRect();
    demoFrom = { x: bounds.width * .2, y: bounds.height * .7 };
    demoTo = { x: bounds.width * .8, y: bounds.height * .3 };
    target = demoFrom;
    playingDemo = true;
    hideWhenSettled = true;
    demoStartedAt = performance.now();
    dots.forEach((dot, index) => {
      dot.x = Math.max(0, demoFrom.x - index * 5);
      dot.y = demoFrom.y + Math.sin(index * .28) * 3;
      dot.element.style.transform = 'translate(' + dot.x + 'px, ' + dot.y + 'px) translate(-50%, -50%) scale(' + (1 - index / dotCount) + ')';
      dot.element.style.opacity = String(1 - index / dotCount);
    });
    scheduleFrame();
  }

  function syncMotionPreference(): void {
    if (motionPreference.matches) {
      playingDemo = false;
      target = null;
      hideDots();
      statusText.textContent = '系统已减少动态效果，轨迹保持静止。';
      visibleInstruction.textContent = '系统已减少\n动态效果';
      visibleHint.textContent = '轨迹保持静止';
      return;
    }
    statusText.textContent = '移动鼠标或拖动手指，也可以聚焦演示区后按 Enter 播放轨迹。';
    visibleInstruction.textContent = '移动指针\n留下轨迹';
    visibleHint.textContent = '聚焦后按 Enter 播放示例';
  }

  pageOn(inkStage, 'pointermove', (event) => {
    if (motionPreference.matches || playingDemo) return;
    const bounds = inkStage.getBoundingClientRect();
    target = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    hideWhenSettled = false;
    scheduleFrame();
  });
  pageOn(inkStage, 'pointerleave', () => {
    playingDemo = false;
    target = null;
    hideDots();
  });
  pageOn(inkStage, 'keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    playDemo();
  });

  motionPreference.addEventListener('change', syncMotionPreference);
  onPageDispose(() => motionPreference.removeEventListener('change', syncMotionPreference));
  syncMotionPreference();
}

export function initEffectsLab(root: HTMLElement): void {
  initFilters(root);
  initRipples(root);
  initGlassCards(root);
  initInkTrail(root);
}
