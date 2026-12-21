import { pageFrame, pageOn } from './lifecycle';
import { reducedMotion } from './runtime';

/** 年份胶囊只定位完整时间轴，当前年份随阅读同步，横向居中限于胶囊栏自身。 */
export function initTimeMachine(): void {
  const pills = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-sg-time-pill]'));
  const sections = new Map(Array.from(document.querySelectorAll<HTMLElement>('[data-sg-time-year]'))
    .map(section => [section.dataset.sgTimeYear ?? '', section]));
  const entries = pills.flatMap(pill => {
    const section = sections.get(pill.dataset.sgTimePill ?? '');
    return section ? [{ pill, section }] : [];
  });
  if (!entries.length) return;

  const bar = pills[0].closest<HTMLElement>('[data-sg-time-pills], .sg-time-yearpills');
  const nav = document.querySelector<HTMLElement>('.sg-nav');
  const navOffset = (): number => (nav?.offsetHeight ?? 72) + 16;
  let current = entries[0];
  let selected: HTMLButtonElement | null = null;
  let frame = 0;
  let lockUntil = 0;
  let targetTop = 0;

  const centerPill = (smooth: boolean): void => {
    if (!bar || bar.scrollWidth <= bar.clientWidth + 1) return;
    const pillRect = current.pill.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    const left = bar.scrollLeft + pillRect.left - barRect.left - (bar.clientWidth - pillRect.width) / 2;
    bar.scrollTo({ left, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
  };

  const select = (entry: typeof current): void => {
    current = entry;
    if (selected === entry.pill) return;
    selected = entry.pill;
    for (const pill of pills) pill.setAttribute('aria-pressed', String(pill === selected));
    centerPill(true);
  };

  const update = (): void => {
    frame = 0;
    if (performance.now() < lockUntil && Math.abs(window.scrollY - targetTop) > 2) return;
    lockUntil = 0;
    const line = navOffset() + 8;
    let active = entries[0];
    for (const entry of entries) {
      if (entry.section.getBoundingClientRect().top <= line) active = entry;
    }
    if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
      active = entries[entries.length - 1];
    }
    select(active);
  };
  const schedule = (): void => {
    if (!frame) frame = pageFrame(update);
  };

  for (const entry of entries) {
    pageOn(entry.pill, 'click', () => {
      select(entry);
      const top = entry.section.getBoundingClientRect().top + window.scrollY - navOffset();
      targetTop = Math.max(0, Math.min(top, document.documentElement.scrollHeight - window.innerHeight));
      lockUntil = performance.now() + 1000;
      window.scrollTo({ top: targetTop, behavior: reducedMotion() ? 'auto' : 'smooth' });
    });
  }

  const releaseScrollLock = (): void => { lockUntil = 0; };
  pageOn(window, 'wheel', releaseScrollLock, { passive: true });
  pageOn(window, 'touchstart', releaseScrollLock, { passive: true });
  pageOn(window, 'keydown', releaseScrollLock);
  pageOn(window, 'scroll', schedule, { passive: true });
  pageOn(window, 'resize', () => { centerPill(false); schedule(); }, { passive: true });
  update();
}
