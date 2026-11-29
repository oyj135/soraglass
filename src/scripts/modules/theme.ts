import { pageOn } from './lifecycle';
import { toast } from './feedback';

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

/** View Transitions 的最小类型（与 navigation.ts 的写法保持一致） */
const VT_API = document as unknown as {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
};

/** 揭幕圆心：取被点按钮的中心；取不到（键盘触发 / 无 currentTarget）时退回视口中心 */
function dawnOrigin(ev?: MouseEvent): { x: number; y: number } {
  const el = (ev?.currentTarget ?? null) as HTMLElement | null;
  const box = el?.getBoundingClientRect();
  if (box && box.width > 0 && box.height > 0) {
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

/** 防连点：旧转场的 finished 迟到时不能摘掉新转场加的 class */
let dawnSeq = 0;

/**
 * 揭幕边缘光（2026-11-28；119 轮抬升）：一个真实的 DOM 元素，挂 view-transition-name
 * 后由命名分组浮在揭幕快照之上。以同一圆心铺一圈 radial-gradient：
 *   日→夜：暖橙余晖（夕阳最后一线）；夜→日：青白晨光。
 * 淡入淡出由 effects.css 的分组动画驱动（真实元素保持满透明度，快照才拍得到渐变）；
 * 揭幕结束后 done() 补 .is-dawn-out 跑尾段淡出，animationend 自删。
 * 内部带一行衬线小字（「暮色四合」/「天光初亮」），随真实元素在尾段浮现。
 * reduced-motion / 不支持 VT 时不创建。
 */
const DAWN_COPY: Record<'dark' | 'light', string> = { dark: '暮色四合', light: '天光初亮' };
const HALO_MS = 1300;

function spawnDawnHalo(to: 'dark' | 'light', x: number, y: number): void {
  const halo = document.createElement('div');
  halo.className = `sg-dawn-halo sg-dawn-halo--${to}`;
  halo.setAttribute('aria-hidden', 'true');
  halo.style.setProperty('--sg-dawn-x', `${x}px`);
  halo.style.setProperty('--sg-dawn-y', `${y}px`);
  const copy = document.createElement('span');
  copy.className = 'sg-dawn-halo-copy';
  copy.textContent = DAWN_COPY[to];
  halo.append(copy);
  document.body.append(halo);
  /* animationend 比定时器准：中途被 prefers-reduced-motion 切换也能收干净 */
  halo.addEventListener('animationend', () => halo.remove(), { once: true });
  /* 兑底：极增环境下 animationend 不派发时也要删，不能在 body 里堆尸体 */
  window.setTimeout(() => halo.remove(), HALO_MS + 400);
}

/**
 * 天体升落（第一百一十九轮）：太阳/月亮各挂一个独立 view-transition-name，
 * 揭幕期间浮在 root 快照之上，沿绝对视口坐标的弧线升落（入夜日沉月升，破晓反之）。
 * 元素的 left/top 只决定快照捕获位置；弧线轨迹由 effects.css 按方向类注入分组伪元素。
 * 与光晕一样在 VT 开始前铺好、结束后摘除；reduced-motion / 不支持 VT 时不创建。
 */
function spawnDawnOrbs(): HTMLElement[] {
  return ['sg-orb sg-orb--sun', 'sg-orb sg-orb--moon'].map((cls) => {
    const orb = document.createElement('div');
    orb.className = cls;
    orb.setAttribute('aria-hidden', 'true');
    document.body.append(orb);
    return orb;
  });
}

/**
 * 切换昼夜主题：html.dark 翻转 + localStorage 持久化。
 * （第二十四轮曾移除「日落转场」triggerSky；第九十一轮按新方案重新引入——
 *   载体换成 View Transitions，形态是「从按钮位置扩圆的揭幕」，
 *   不支持该 API 或用户要求减少动效时，仍回到纯配色渐变。）
 */
export function toggleTheme(ev?: MouseEvent): void {
  const dark = !isDark();
  const root = document.documentElement;
  const apply = (): void => {
    root.classList.toggle('dark', dark);
    // header.php 的内联脚本按裸字符串读取，这里必须写裸值，不能 JSON 序列化
    try {
      window.localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      /* 隐私模式忽略 */
    }
    syncThemeCopy();
  };
  const start = VT_API.startViewTransition;
  const say = (): void => toast(dark ? '已切换到夜间模式' : '已切换到日间模式');

  if (typeof start !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    apply();
    say();
    return;
  }

  const { x, y } = dawnOrigin(ev);
  const dawnBtn = (ev?.currentTarget ?? null) as HTMLElement | null;
  root.style.setProperty('--sg-dawn-x', `${x}px`);
  root.style.setProperty('--sg-dawn-y', `${y}px`);
  // sg-dawn 同时负责「关掉全站颜色过渡」：否则新帧快照会拍到过渡起始色，
  // 露出「底色还是白天、文字已是夜间」的错位。方向类驱动天体升落的弧线坐标。
  const dirClass = dark ? 'sg-dawn--to-dark' : 'sg-dawn--to-light';
  root.classList.add('sg-dawn', dirClass);
  /* 壁纸交叉淡化（方向二）：VT 新帧快照是静态图，动画如果在快照前就开始，
     拍进去的是起始帧（透明），揭完会「跳」一下。所以这里什么都不挂，
     入场动画留到 done() 里再启动（与图标交替同一时机）。 */
  /* 边缘光 + 文案（方向一、五）：与扩圆同圆心，在 VT 开始前就铺好 */
  spawnDawnHalo(dark ? 'dark' : 'light', x, y);
  /* 天体升落（第一百一十九轮）：日/月独立分组，浮在揭幕快照之上 */
  const orbs = spawnDawnOrbs();
  const seq = ++dawnSeq;
  const done = (): void => {
    if (seq !== dawnSeq) return;
    root.classList.remove('sg-dawn', dirClass);
    orbs.forEach((orb) => orb.remove());
    /* 光晕尾段：分组动画随 VT 结束撤下，真实元素补一段淡出再自删 */
    document.querySelectorAll<HTMLElement>('.sg-dawn-halo').forEach((halo) => {
      halo.classList.add('is-dawn-out');
    });
    /* 壁纸对焦入场（方向二）：揭幕结束后启动，从 blur(6px)+scale(1.04) 对焦到正常 */
    const targetMode = dark ? 'dark' : 'light';
    document.querySelectorAll<HTMLElement>('.sg-bg-mode').forEach((mode) => {
      mode.classList.remove('is-dawn-in');
      if (mode.dataset.bgMode === targetMode) {
        void mode.offsetWidth;
        mode.classList.add('is-dawn-in');
      }
    });
    /* 图标交替（方向三）：VT 期间 transition 被关，揭幕结束后给按钮补播一次 animation */
    if (dawnBtn) {
      dawnBtn.classList.remove('is-dawn-spin');
      void dawnBtn.offsetWidth;
      dawnBtn.classList.add('is-dawn-spin');
      window.setTimeout(() => dawnBtn.classList.remove('is-dawn-spin'), 600);
    }
    say();
  };
  let vt: { finished: Promise<void> } | undefined;
  try {
    vt = start.call(document, apply);
  } catch {
    /* 极端环境下 API 存在但不可用：摘掉 sg-dawn，退回纯配色切换 */
    root.classList.remove('sg-dawn', dirClass);
    orbs.forEach((orb) => orb.remove());
    document.querySelectorAll<HTMLElement>('.sg-dawn-halo').forEach((n) => n.remove());
    apply();
    say();
    return;
  }
  // 转场被跳过时 finished 会 reject，吞掉它再收尾，避免未处理异常
  void vt.finished.catch(() => undefined).then(done);
}

export function initTheme(): void {
  syncThemeCopy();
  document.querySelectorAll<HTMLElement>('[data-sg-theme-toggle]').forEach((btn) => {
    pageOn(btn, 'click', toggleTheme);
  });
}
