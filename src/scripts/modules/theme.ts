import { pageOn } from './lifecycle';
import { toast } from './feedback';
import { reducedMotion } from './runtime';

const THEME_KEY = 'sg-theme';

export const isDark = (): boolean => document.documentElement.classList.contains('dark');

/** 首页昼夜卡的文案随主题切换（圆盘与配色由 CSS 的 html.dark 驱动） */
function syncThemeCopy(): void {
  const dark = isDark();
  document.querySelectorAll<HTMLElement>('[data-sg-theme-title]').forEach((el) => {
    el.textContent = dark ? '日间模式' : '夜间模式';
  });
  document.querySelectorAll<HTMLElement>('[data-sg-theme-sub]').forEach((el) => {
    el.textContent = dark ? '樱花漫舞的白昼' : '流萤飞舞的深空';
  });
}

let themeTransitionActive = false;

function createThemeFlight(): HTMLDivElement {
  const flight = document.createElement('div');
  flight.className = 'sg-theme-flight';
  flight.setAttribute('aria-hidden', 'true');
  flight.innerHTML = `
    <svg class="sg-theme-trail" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
      <defs><path id="sg-flight-seam" d="M0 100 100 0" vector-effect="non-scaling-stroke"/></defs>
      <g fill="none" stroke-linejoin="round">
        <use href="#sg-flight-seam" stroke="var(--sg-flight-glow)" stroke-width="14" opacity=".17"/>
        <use href="#sg-flight-seam" stroke="var(--sg-flight-glow)" stroke-width="5" opacity=".72"/>
        <use href="#sg-flight-seam" stroke="#fff" stroke-width="1.5"/>
      </g>
    </svg>
    <svg class="sg-theme-plane" viewBox="0 0 260 169" focusable="false">
      <path d="m252 8-92 146-28-50L14 30l108 24Z" fill="#fffcf2" stroke="#748ba1" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M252 8 122 54 14 30 132 104Z" fill="#dce9f4" stroke="#8299af" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M252 8 132 104l28 50Z" fill="#fffaf0" stroke="#8a9eae" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="m122 54 10 50 21-16-9-9Z" fill="#aec4da"/>
      <path d="m132 104-28-17 7 30 49 37Z" fill="#829db8" stroke="#71889e" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M252 8 132 104m-10-50L132 104 14 30m118 74 28 50" fill="none" stroke="#71889e" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  return flight;
}

/** 切换昼夜主题，纸飞机划出的裂口揭开新主题快照。 */
export async function toggleTheme(): Promise<void> {
  if (themeTransitionActive) return;

  const dark = !isDark();
  const target = dark ? 'dark' : 'light';
  const root = document.documentElement;
  const apply = (): void => {
    root.classList.toggle('dark', dark);
    // header.php 的首屏脚本读取裸字符串。
    try { localStorage.setItem(THEME_KEY, target); } catch { /* 隐私模式 */ }
    syncThemeCopy();
  };

  if (typeof document.startViewTransition !== 'function' || reducedMotion() || root.classList.contains('sg-vt')) {
    apply();
  } else {
    const flight = createThemeFlight();
    const directionClass = `sg-theme-transition--to-${target}`;
    themeTransitionActive = true;
    let skipped = false;
    try {
      const transition = document.startViewTransition(() => {
        root.classList.add('sg-theme-transition', directionClass);
        apply();
        if (!skipped) document.body.append(flight);
      });
      // 跳过转场时 ready 会拒绝，但主题更新仍应执行。
      void transition.ready.catch(() => {
        skipped = true;
        flight.remove();
      });
      await transition.finished;
    } catch {
      apply();
    } finally {
      flight.remove();
      root.classList.remove('sg-theme-transition', directionClass);
      themeTransitionActive = false;
    }
  }
  toast(dark ? '已切换到夜间模式' : '已切换到日间模式');
}

export function initTheme(): void {
  syncThemeCopy();
  document.querySelectorAll<HTMLElement>('[data-sg-theme-toggle]').forEach((btn) => {
    pageOn(btn, 'click', toggleTheme);
  });
}
