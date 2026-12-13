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

function fitMeteorToTitle(root: HTMLElement): void {
  const title = document.querySelector('.sg-front-title');
  if (!title) return;
  const text = document.createRange();
  text.selectNodeContents(title);
  const bounds = text.getBoundingClientRect();
  const dropAtTitle = .9 - bounds.left / window.innerWidth;
  if (bounds.top > 24 && dropAtTitle > 0) {
    root.style.setProperty('--sg-flight-limit', `${(bounds.top - 24) / dropAtTitle}px`);
  }
}

function createThemeMeteor(): HTMLDivElement {
  const flight = document.createElement('div');
  flight.className = 'sg-theme-flight';
  flight.setAttribute('aria-hidden', 'true');
  flight.innerHTML = `
    <svg class="sg-theme-trail" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
      <defs><path id="sg-meteor-path" d="M100 -10 0 90" vector-effect="non-scaling-stroke"/></defs>
      <g fill="none" stroke="var(--sg-flight-glow)">
        <use href="#sg-meteor-path" stroke-width="14" opacity=".05"/>
        <use href="#sg-meteor-path" stroke-width="4" opacity=".16"/>
        <use href="#sg-meteor-path" stroke-width="1" opacity=".62"/>
      </g>
    </svg>
    <div class="sg-theme-meteor">
      <svg class="sg-theme-meteor-tail" viewBox="0 -22 360 44" preserveAspectRatio="none" focusable="false">
        <defs><linearGradient id="sg-meteor-tail">
          <stop stop-color="#fff"/>
          <stop offset=".2" stop-color="var(--sg-flight-glow)"/>
          <stop offset=".6" stop-color="var(--sg-flight-halo)" stop-opacity=".64"/>
          <stop offset="1" stop-color="var(--sg-flight-halo)" stop-opacity="0"/>
        </linearGradient></defs>
        <g fill="url(#sg-meteor-tail)">
          <path d="M0 0Q32 -17 360 0Q32 17 0 0Z" opacity=".28"/>
          <path d="M0 -3L360 0 0 3Z"/>
          <path d="M0 -1.6L236 0 0 1.6Z"/>
        </g>
        <path d="M13 5h2m9 -10h4m7 12h2m8 -10h1m8 12h3m7 -16h1m6 11h4m12 -14h2m8 15h1m6 -1h4m7 -12h1m10 18h3m11 -23h2m17 5h4m12 20h2m9 -8h1m14 -18h2m18 7h1m11 20h2m16 -6h1m7 -27h2m17 23h2" fill="none" stroke="var(--sg-flight-glow)" stroke-width="1.6" stroke-linecap="round" opacity=".84"/>
      </svg>
      <span class="sg-theme-meteor-core" aria-hidden="true"></span>
    </div>
    <div class="sg-theme-meteor sg-theme-meteor--companion sg-theme-meteor--companion-one">
      <span class="sg-theme-meteor-core" aria-hidden="true"></span>
    </div>
    <div class="sg-theme-meteor sg-theme-meteor--companion sg-theme-meteor--companion-two">
      <span class="sg-theme-meteor-core" aria-hidden="true"></span>
    </div>`;
  return flight;
}

/** 切换昼夜主题，流星留下的光迹揭开新主题快照。 */
export async function toggleTheme(): Promise<void> {
  const root = document.documentElement;
  if (root.classList.contains('sg-theme-transition')) return;

  const dark = !isDark();
  const target = dark ? 'dark' : 'light';
  const apply = (): void => {
    root.classList.toggle('dark', dark);
    // header.php 的首屏脚本读取裸字符串。
    try { localStorage.setItem(THEME_KEY, target); } catch { /* 隐私模式 */ }
    syncThemeCopy();
  };

  if (typeof document.startViewTransition !== 'function' || reducedMotion() || root.classList.contains('sg-vt')
    || typeof CSS.registerProperty !== 'function' || !CSS.supports('mask-image', 'radial-gradient(black, transparent)')) {
    apply();
  } else {
    const flight = createThemeMeteor();
    const directionClass = `sg-theme-transition--to-${target}`;
    let skipped = false;
    try {
      fitMeteorToTitle(root);
      root.classList.add('sg-theme-transition', directionClass);
      const transition = document.startViewTransition(() => {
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
      root.style.removeProperty('--sg-flight-limit');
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
