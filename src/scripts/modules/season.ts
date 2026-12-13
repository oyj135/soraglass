import { onPageDispose, pageOn } from './lifecycle';
import { cancelNavigation, navigate } from './navigation';

const stepAngle = Math.PI / 12;
type Gesture = { pointer: number; left: number; top: number; onArc: boolean; link: HTMLAnchorElement | null; from?: number; resume?: string };

export function initSeasonWheel(): void {
  const stage = document.querySelector<HTMLElement>('[data-sg-stage]');
  const plot = stage?.querySelector<HTMLElement>('[data-sg-wheel-plot]');
  const arc = plot?.querySelector<SVGPathElement>('.sg-orbit-arc');
  const ticks = plot?.querySelector<SVGPathElement>('.sg-orbit-ticks');
  if (!stage || !plot || !arc || !ticks) return;

  const points = new Map<number, HTMLAnchorElement>();
  plot.querySelectorAll<HTMLAnchorElement>('[data-sg-term-i]').forEach(link => points.set(Number(link.dataset.sgTermI), link));
  let chosen = Number(stage.dataset.phase);
  if (!points.has(chosen)) return;
  const first = Math.min(...points.keys()), last = Math.max(...points.keys());
  const cycleStart = (): number => Math.floor(chosen / 24) * 24;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const almanac = document.querySelector<HTMLDetailsElement>('.sg-season-almanac');
  const draw = document.querySelector<HTMLButtonElement>('[data-sg-draw]');
  const today = document.querySelector<HTMLAnchorElement>('.sg-season-today[data-go]');
  const heading = stage.querySelector<HTMLElement>('.sg-season-heading')!;
  const clouds = stage.querySelector<HTMLElement>('.sg-season-clouds')!;
  let position = chosen, frame = 0;
  let track: { width: number; span: number; radiusX: number; radiusY: number; pitch: number };
  let finish: (() => void) | undefined;
  let gesture: Gesture | undefined;
  let handled = false;
  let destination: string | undefined;

  const paint = (value: number): void => {
    position = value;
    if (!track) return;
    const { width, span, radiusX, radiusY } = track;
    for (const [index, link] of points) {
      const distance = index - position;
      const offset = Math.abs(distance);
      if (offset > span) {
        if (!link.hidden) link.hidden = true;
        continue;
      }
      const angle = distance * stepAngle;
      const left = width / 2 + radiusX * Math.sin(angle);
      const top = radiusY * (1 - Math.cos(angle));
      const opacity = Math.min(1, Math.max(0, (span - offset) * 2.5 - .25));
      if (link.hidden) link.hidden = false;
      link.inert = opacity < .6;
      link.style.transform = `translate3d(${left}px,${top}px,0)`;
      link.style.opacity = String(opacity);
      link.style.setProperty('--sg-emphasis', String(1 + .21 * Math.max(0, 1 - offset)));
    }
    let strokes = '';
    for (let tick = Math.ceil((position - span) * 4); tick <= (position + span) * 4; tick++) {
      if (tick % 4 === 0) continue;
      const angle = (tick / 4 - position) * stepAngle;
      const slope = radiusY * Math.tan(angle) / radiusX;
      const length = (tick % 2 === 0 ? 6 : 3) / Math.hypot(1, slope);
      strokes += `M${width / 2 + radiusX * Math.sin(angle)} ${radiusY * (1 - Math.cos(angle))}l${slope * length} ${-length}`;
    }
    ticks.setAttribute('d', strokes);
  };
  const resize = (): void => {
    const width = plot.getBoundingClientRect().width;
    if (!width) return;
    const span = stage.clientWidth <= 565 ? 2.5 : 3.5;
    const depth = span === 2.5 ? 42 : 45;
    const edge = span * stepAngle;
    const radiusX = width / (2 * Math.sin(edge));
    const radiusY = depth / (1 - Math.cos(edge));
    track = { width, span, radiusX, radiusY, pitch: radiusX * Math.sin(stepAngle) };
    const endSpace = width - 2 * radiusX * Math.sin(edge - stepAngle / 2);
    plot.style.setProperty('--sg-target', `${Math.min(88, endSpace - 2)}px`);
    arc.setAttribute('d', `M0 ${depth} A${radiusX} ${radiusY} 0 0 1 ${width} ${depth}`);
    plot.classList.add('is-ready');
    paint(position);
  };

  const stop = (): void => {
    cancelAnimationFrame(frame);
    finish?.();
    finish = undefined;
  };
  const turn = (): Promise<void> => {
    stop();
    if (reduce.matches || document.hidden || position === chosen) {
      paint(chosen);
      return Promise.resolve();
    }
    const from = position, distance = chosen - from;
    const scale = Math.sqrt(Math.abs(distance));
    const duration = 540 * Math.min(2.25, scale, .7 + .3 * scale);
    const start = performance.now();
    const glide = (now: number): void => {
      const progress = Math.max(0, (now - start) / duration);
      if (progress >= 1) {
        paint(chosen);
        stop();
        return;
      }
      const travel = Math.abs(distance) > 3 ? progress * progress * (3 - 2 * progress) : progress * (1 + progress * (1 - progress));
      paint(from + distance * travel);
      frame = requestAnimationFrame(glide);
    };
    frame = requestAnimationFrame(glide);
    return new Promise(resolve => { finish = resolve; });
  };

  const select = async (index: number, keyboard = false, href?: string): Promise<void> => {
    const point = points.get(index);
    if (!point) return;
    const change = index - chosen;
    points.get(chosen)?.removeAttribute('aria-current');
    chosen = index;
    point.setAttribute('aria-current', 'true');
    const phase = index - cycleStart(), slot = phase % 6, quarter = Math.floor(phase / 6);
    stage.dataset.quarter = String(quarter);
    clouds.style.setProperty('--sg-cloud-position', `${[32, 73, 59, 46][quarter] + (slot - 3) * 5}%`);
    stage.querySelector('[data-sg-orbit-year]')!.textContent = point.dataset.year!;
    heading.querySelector('[data-sg-orbit-title]')!.textContent = point.querySelector('span')!.textContent;
    heading.querySelector('small')!.textContent = '孟仲季'[Math.floor(slot / 2)] + '春夏秋冬'[quarter];
    heading.querySelector('.sg-season-dates')!.textContent = `${point.querySelector('small')!.textContent} – ${point.dataset.end}`;
    heading.querySelector('p')!.textContent = point.dataset.gloss!;
    stage.querySelectorAll<HTMLAnchorElement>('[data-quarter-link]').forEach(link => {
      const part = Number(link.dataset.quarterLink);
      const key = cycleStart() + part * 6 + slot;
      const target = points.get(key);
      if (part === quarter) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
      link.hidden = !target;
      if (target) {
        link.dataset.go = String(key);
        link.href = target.href;
      }
    });
    stage.querySelectorAll<HTMLAnchorElement>('[data-step]').forEach(link => {
      const neighbor = points.get(chosen + Number(link.dataset.step));
      link.hidden = !neighbor;
      if (neighbor) link.href = neighbor.href;
    });
    if (change && !reduce.matches && !document.hidden) {
      heading.getAnimations?.().forEach(animation => animation.cancel());
      heading.animate?.([{ transform: `translateX(${Math.sign(change) * 14}px)`, opacity: .25 }, { transform: 'none', opacity: 1 }],
        { duration: 380, easing: 'cubic-bezier(.2,.72,.2,1)' });
    }
    const ready = turn();
    const target = href ?? point.href;
    destination = target;
    await navigate(target, true, window.scrollY, ready);
    if (destination !== target || chosen !== index) return;
    destination = undefined;
    if (stage.isConnected && location.href !== target) return;
    const next = document.querySelector<HTMLDetailsElement>('.sg-season-almanac');
    if (almanac?.open && next) next.open = true;
    if (keyboard) document.querySelector<HTMLElement>('.sg-orbit-term[aria-current]')?.focus({ preventScroll: true });
  };

  const activate = (link: HTMLAnchorElement, keyboard: boolean): void => {
    const index = link.dataset.step ? chosen + Number(link.dataset.step) : Number(link.dataset.go ?? link.dataset.sgTermI);
    void select(index, keyboard);
  };
  pageOn(stage, 'click', event => {
    if (handled && event.detail) {
      event.preventDefault();
      return;
    }
    if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a') : null;
    if (!link) return;
    event.preventDefault();
    activate(link, !event.detail);
  });
  pageOn(stage, 'keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const keys: Record<string, number> = { ArrowLeft: chosen - 1, ArrowRight: chosen + 1, Home: Math.max(first, cycleStart()), End: Math.min(cycleStart() + 23, last) };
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
      void select(options[Math.floor(Math.random() * options.length)], !event.detail);
    });
  }

  pageOn(stage, 'pointerdown', event => {
    handled = false;
    if (!event.isPrimary || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a') : null;
    gesture = { pointer: event.pointerId, left: event.clientX, top: event.clientY, onArc: plot.contains(event.target as Node), link };
  });
  pageOn(stage, 'touchmove', event => {
    if (!gesture || event.touches.length !== 1 || !event.cancelable) return;
    const touch = event.touches[0];
    const delta = Math.abs(touch.clientX - gesture.left);
    if (delta >= 9 && delta > Math.abs(touch.clientY - gesture.top) * 1.45) event.preventDefault();
  }, { passive: false });
  pageOn(stage, 'pointermove', event => {
    if (gesture?.pointer !== event.pointerId || !event.buttons || !gesture.onArc || !track || reduce.matches) return;
    const delta = event.clientX - gesture.left;
    if (gesture.from === undefined) {
      if (Math.abs(delta) < 9 || Math.abs(delta) < Math.abs(event.clientY - gesture.top) * 1.45) return;
      plot.setPointerCapture(event.pointerId);
      plot.classList.add('is-drag');
      handled = true;
      gesture.from = position;
      if (destination) {
        gesture.resume = destination;
        destination = undefined;
        cancelNavigation();
      }
      stop();
    }
    paint(Math.max(first, Math.min(last, gesture.from - delta / track.pitch)));
  });
  pageOn(window, 'pointerup', event => {
    if (gesture?.pointer !== event.pointerId) return;
    const { from, left, top, link, resume } = gesture;
    gesture = undefined;
    plot.classList.remove('is-drag');
    const delta = event.clientX - left;
    const drift = event.clientY - top;
    if (from !== undefined) {
      const next = Math.round(position);
      if (next === chosen && !resume) void turn();
      else void select(next);
    } else if (stage.contains(event.target as Node) && Math.abs(delta) >= 40 && Math.abs(delta) >= Math.abs(drift) * 1.45) {
      handled = true;
      void select(chosen + (delta < 0 ? 1 : -1));
    } else if (event.pointerType === 'touch' && link && Math.hypot(delta, drift) < 12) {
      handled = true;
      activate(link, false);
    }
  });
  pageOn(window, 'pointercancel', event => {
    if (gesture?.pointer !== event.pointerId) return;
    const { from, resume } = gesture;
    gesture = undefined;
    plot.classList.remove('is-drag');
    if (resume) void select(chosen, false, resume);
    else if (from !== undefined) void turn();
  });
  const settle = (): void => {
    if (!reduce.matches && !document.hidden) return;
    heading.getAnimations?.().forEach(animation => animation.cancel());
    paint(chosen);
    stop();
  };
  pageOn(reduce, 'change', settle);
  pageOn(document, 'visibilitychange', settle);
  resize();
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  if (observer) observer.observe(plot);
  else pageOn(window, 'resize', resize);
  onPageDispose(() => {
    observer?.disconnect();
    stop();
  });
}
