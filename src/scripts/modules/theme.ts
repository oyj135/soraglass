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

function createThemeMeteor(): HTMLDivElement {
  const flight = document.createElement('div');
  flight.className = 'sg-theme-flight';
  flight.setAttribute('aria-hidden', 'true');
  flight.innerHTML = `
    <svg class="sg-theme-trail" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
      <defs><path id="sg-meteor-path" d="M100 0 0 100" vector-effect="non-scaling-stroke"/></defs>
      <g fill="none" stroke-linejoin="round">
        <use href="#sg-meteor-path" stroke="var(--sg-flight-glow)" stroke-width="14" opacity=".16"/>
        <use href="#sg-meteor-path" stroke="var(--sg-flight-glow)" stroke-width="5" opacity=".68"/>
        <use href="#sg-meteor-path" stroke="#fff" stroke-width="1.5"/>
      </g>
    </svg>
    <div class="sg-theme-meteor">
      <svg class="sg-theme-meteor-tail" viewBox="0 0 220 20" preserveAspectRatio="none" focusable="false">
        <defs><linearGradient id="sg-meteor-tail" x1="100%" y1="50%" x2="0%" y2="50%">
          <stop offset="0%" stop-color="var(--sg-flight-glow)" stop-opacity="0"/>
          <stop offset="55%" stop-color="var(--sg-flight-glow)" stop-opacity=".42"/>
          <stop offset="100%" stop-color="#fff" stop-opacity=".9"/>
        </linearGradient></defs>
        <path d="M10 2C73 5 159 8 220 10 159 12 73 15 10 18Z" fill="url(#sg-meteor-tail)" opacity=".68"/>
        <path d="m10 7 210 3-210 3z" fill="url(#sg-meteor-tail)"/>
      </svg>
      <span class="sg-theme-meteor-core" aria-hidden="true"></span>
    </div>`;
  return flight;
}

/** 切换昼夜主题，流星留下的光迹揭开新主题快照。 */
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
    const flight = createThemeMeteor();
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
