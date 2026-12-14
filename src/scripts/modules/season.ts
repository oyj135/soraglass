import { pageOn } from './lifecycle';
import { cancelNavigation, navigate } from './navigation';
import { seasonRiver } from './season-sky';

type Gesture = { pointer: number; left: number; top: number; from?: number; resume?: string };

export function initSeasonWheel(): void {
  const stage = document.querySelector<HTMLElement>('[data-sg-stage]');
  if (!stage) return;
  const points = new Map<number, HTMLAnchorElement>();
  stage.querySelectorAll<HTMLAnchorElement>('[data-sg-term-i]').forEach(link => points.set(Number(link.dataset.sgTermI), link));
  let chosen = Number(stage.dataset.phase);
  if (!points.has(chosen)) return;

  const river = seasonRiver(stage);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const quarters = [...stage.querySelectorAll<HTMLAnchorElement>('[data-quarter-link]')];
  const steps = [...stage.querySelectorAll<HTMLAnchorElement>('[data-step]')];
  const tide = stage.querySelector<HTMLAnchorElement>('.sg-river-tide');
  const today = document.querySelector<HTMLAnchorElement>('.sg-season-today[data-go]');
  const almanac = document.querySelector<HTMLDetailsElement>('.sg-season-almanac');
  const draw = document.querySelector<HTMLButtonElement>('[data-sg-draw]');
  const heading = stage.querySelector<HTMLElement>('.sg-river-inscription');
  let gesture: Gesture | undefined;
  let handled = false;
  let destination: string | undefined;

  const cycleStart = (): number => Math.floor(chosen / 24) * 24;
  const phaseOf = (index: number): number => (index % 24 + 24) % 24;
  const update = (index: number, point: HTMLAnchorElement): void => {
    const phase = phaseOf(index), quarter = Math.floor(phase / 6), slot = phase % 6;
    const start = Math.floor(index / 24) * 24;
    points.get(chosen)?.removeAttribute('aria-current');
    chosen = index;
    point.setAttribute('aria-current', 'true');
    stage.dataset.phase = String(phase);
    stage.dataset.year = point.dataset.year!;
    stage.dataset.quarter = String(quarter);
    stage.dataset.mode = 'term';

    if (heading) {
      heading.querySelector<HTMLElement>('[data-sg-orbit-title]')!.textContent = point.querySelector('span')!.textContent;
      heading.querySelector<HTMLElement>('[data-sg-orbit-season]')!.textContent = '孟仲季'[Math.floor(slot / 2)] + '春夏秋冬'[quarter];
      heading.querySelector<HTMLElement>('[data-sg-orbit-dates]')!.textContent = `${point.querySelector('small')!.textContent} – ${point.dataset.end}`;
      heading.querySelector<HTMLElement>('[data-sg-orbit-gloss]')!.textContent = point.dataset.gloss!;
    }
    stage.querySelector<HTMLElement>('[data-sg-orbit-year]')!.textContent = point.dataset.year!;

    for (const [key, link] of points) {
      const position = phaseOf(key);
      link.hidden = Math.floor(key / 24) !== Math.floor(index / 24) || Math.floor(position / 6) !== quarter;
      if (key !== index) link.removeAttribute('aria-current');
    }
    for (const link of quarters) {
      const part = Number(link.dataset.quarterLink);
      const target = points.get(start + part * 6 + slot);
      link.hidden = !target;
      if (part === quarter) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
      if (target) {
        link.dataset.go = String(start + part * 6 + slot);
        link.href = target.href;
      }
    }
    for (const link of steps) {
      const target = points.get(index + Number(link.dataset.step));
      link.hidden = !target;
      if (target) link.href = target.href;
    }

    if (tide) {
      const year = Number(point.dataset.year);
      const currentYear = Number(stage.dataset.currentYear);
      let compareYear = year === currentYear - 1 ? currentYear : year - 1;
      if (compareYear < 1900) compareYear = year + 1;
      if (compareYear > 2100) compareYear = year - 1;
      const counterpart = [...points.values()].find(candidate => Number(candidate.dataset.year) === compareYear && candidate.dataset.slug === point.dataset.slug);
      tide.hidden = !counterpart;
      if (counterpart) {
        tide.href = counterpart.href;
        tide.dataset.go = String(counterpart.dataset.sgTermI);
        tide.removeAttribute('aria-disabled');
        tide.setAttribute('aria-label', `在水面查看${compareYear}年的${point.querySelector('span')!.textContent}`);
        tide.querySelector<HTMLElement>('[data-sg-water-year]')!.textContent = `${compareYear} 年`;
      } else {
        tide.removeAttribute('data-go');
        tide.setAttribute('aria-disabled', 'true');
      }
    }
  };

  const select = async (index: number, keyboard = false, href?: string): Promise<void> => {
    const point = points.get(index);
    if (!point) return;
    const change = index - chosen;
    const phase = phaseOf(index), year = Number(point.dataset.year);
    update(index, point);
    if (change && !reduce.matches && !document.hidden) {
      heading?.getAnimations().forEach(animation => animation.cancel());
      heading?.animate?.([{ transform: `translateY(8px)`, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.72,.2,1)' });
    }
    const ready = river?.transition(phase, year, change ? 760 : 0) ?? Promise.resolve();
    const target = href ?? point.href;
    destination = target;
    await navigate(target, true, window.scrollY, ready);
    if (destination !== target || chosen !== index) return;
    destination = undefined;
    if (stage.isConnected && location.href !== target) return;
    const next = document.querySelector<HTMLDetailsElement>('.sg-season-almanac');
    if (almanac?.open && next) next.open = true;
    if (keyboard) document.querySelector<HTMLElement>('.sg-river-term[aria-current]')?.focus({ preventScroll: true });
  };

  const activate = (link: HTMLAnchorElement, keyboard: boolean): void => {
    const index = link.dataset.step ? chosen + Number(link.dataset.step) : Number(link.dataset.go ?? link.dataset.sgTermI);
    void select(index, keyboard, link.href);
  };

  pageOn(stage, 'click', event => {
    if (handled && event.detail) {
      event.preventDefault();
      return;
    }
    if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a') : null;
    if (!link || !link.dataset.sgTermI && !link.dataset.go && !link.dataset.step) return;
    event.preventDefault();
    activate(link, !event.detail);
  });

  pageOn(stage, 'keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const start = cycleStart();
    const indexes = [...points.keys()].filter(index => index >= start && index < start + 24);
    const keys: Record<string, number> = {
      ArrowLeft: chosen - 1,
      ArrowRight: chosen + 1,
      Home: Math.min(...indexes),
      End: Math.max(...indexes),
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    void select(keys[event.key], true);
  });

  if (today) pageOn(today, 'click', event => {
    if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    void select(Number(today.dataset.go), !event.detail, today.href);
  });

  if (draw) {
    draw.hidden = false;
    pageOn(draw, 'click', event => {
      const options = [...points.keys()].filter(index => index >= cycleStart() && index < cycleStart() + 24 && index !== chosen);
      if (options.length) void select(options[Math.floor(Math.random() * options.length)], !event.detail);
    });
  }

  pageOn(stage, 'pointerdown', event => {
    handled = false;
    if (!event.isPrimary || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a') : null;
    if (link) return;
    gesture = { pointer: event.pointerId, left: event.clientX, top: event.clientY };
  });

  pageOn(stage, 'touchmove', event => {
    if (!gesture || event.touches.length !== 1 || !event.cancelable) return;
    const touch = event.touches[0];
    const delta = Math.abs(touch.clientX - gesture.left);
    if (delta >= 9 && delta > Math.abs(touch.clientY - gesture.top) * 1.45) event.preventDefault();
  }, { passive: false });

  pageOn(stage, 'pointermove', event => {
    if (gesture?.pointer !== event.pointerId || !event.buttons) return;
    const delta = event.clientX - gesture.left;
    if (gesture.from !== undefined || Math.abs(delta) < 9 || Math.abs(delta) < Math.abs(event.clientY - gesture.top) * 1.45) return;
    stage.setPointerCapture(event.pointerId);
    gesture.from = chosen;
    handled = true;
    if (destination) {
      gesture.resume = destination;
      destination = undefined;
      cancelNavigation();
    }
    river?.cancel();
  });

  pageOn(window, 'pointerup', event => {
    if (gesture?.pointer !== event.pointerId) return;
    const { from, left, resume } = gesture;
    gesture = undefined;
    if (from !== undefined) {
      const delta = event.clientX - left;
      const stride = Math.max(48, stage.clientWidth * .12);
      const count = Math.max(1, Math.round(Math.abs(delta) / stride));
      const target = from + (delta < 0 ? count : -count);
      if (Math.abs(delta) >= Math.min(42, stride * .5) && points.has(target)) {
        void select(target, false);
      } else if (resume) {
        void select(chosen, false, resume);
      } else {
        const point = points.get(chosen);
        if (point) river?.paint(phaseOf(chosen), Number(point.dataset.year));
      }
    }
  });

  pageOn(window, 'pointercancel', event => {
    if (gesture?.pointer !== event.pointerId) return;
    const { from, resume } = gesture;
    gesture = undefined;
    if (resume) void select(chosen, false, resume);
    else if (from !== undefined) {
      const point = points.get(chosen);
      if (point) river?.paint(phaseOf(chosen), Number(point.dataset.year));
    }
  });

  const settle = (): void => {
    if (!reduce.matches && !document.hidden) return;
    heading?.getAnimations().forEach(animation => animation.cancel());
    const point = points.get(chosen);
    if (point) river?.paint(phaseOf(chosen), Number(point.dataset.year));
  };
  pageOn(reduce, 'change', settle);
  pageOn(document, 'visibilitychange', settle);
}
