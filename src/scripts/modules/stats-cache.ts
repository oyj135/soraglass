/**
 * 访客数缓存回显 + vercount 的 PJAX 重跑。
 *
 * ① 访客数缓存（第十七轮修复「访客数 / 总访问量时显时不显」）：
 *   数字来自外部 vercount（busuanzi 镜像）异步脚本，网络抖动 / 被墙时占位「—」会一直挂着。
 *   方案：vercount 成功回写后把两个数字缓存进 localStorage；下次打开页面立即回显缓存值
 *   （带 title 说明时间），脚本随后到达时按原 id 覆盖成新值、缓存同步更新。
 *
 * ② 文章阅读量：2026-11-19 第九轮曾用 vercount 回写 #busuanzi_value_page_pv（PJAX 下重注入脚本）；
 *   第一百零七轮改为服务端自计数（sg_views_bump，页面加载时就有数字），页面不再有该节点，
 *   vercount 只负责侧栏访客数/总访问量。重注入从「仅文章页」改为每次 PJAX 换页都跑，
 *   侧栏两个数字换页后保持新鲜（vercount 是 IIFE，只扫一次 DOM）。
 */
import { onPageDispose } from './lifecycle';

const KEY = 'sg:visitor-cache';
const IDS = ['busuanzi_value_site_uv', 'busuanzi_value_site_pv'] as const;
const COUNTER_SRC = 'https://events.vercount.one/js';

/** PJAX 换页后重跑 vercount：阅读量已无回写点，这里只为侧栏访客数/总访问量保持新鲜 */
function reloadCounter(): void {
  document.querySelectorAll('script[data-sg-counter]').forEach((el) => el.remove());
  const script = document.createElement('script');
  script.async = true;
  script.src = `${COUNTER_SRC}?t=${Date.now()}`;
  script.dataset.sgCounter = '';
  document.body.appendChild(script);
}

export function initStatsCache(): void {
  /* 自定义事件不在 pageOn 的 DOM 事件联合里，手动绑 + 随页面 dispose 解绑 */
  document.addEventListener('sg:navigated', reloadCounter);
  onPageDispose(() => document.removeEventListener('sg:navigated', reloadCounter));

  const nodes = IDS
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLElement => !!el);
  if (!nodes.length) return;

  type Cache = { uv: string; pv: string; t: number };
  let cached: Cache | null = null;
  try { cached = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* 损坏即忽略 */ }
  if (cached) {
    const values = [cached.uv, cached.pv];
    nodes.forEach((el, i) => {
      const v = values[i];
      if (v && el.textContent?.trim() === '—') {
        el.textContent = v;
        el.title = `上次记录于 ${new Date(cached.t).toLocaleString()}`;
      }
    });
  }

  let tries = 0;
  const timer = window.setInterval(() => {
    tries += 1;
    const uv = document.getElementById(IDS[0])?.textContent?.trim() ?? '';
    const pv = document.getElementById(IDS[1])?.textContent?.trim() ?? '';
    if (uv !== '' && pv !== '' && uv !== '—' && pv !== '—') {
      try { localStorage.setItem(KEY, JSON.stringify({ uv, pv, t: Date.now() })); } catch { /* 隐私模式忽略 */ }
      nodes.forEach((el) => el.removeAttribute('title'));
      window.clearInterval(timer);
    } else if (tries > 36) {
      /* 18 秒没等到就放弃：保持缓存回显或「—」占位 */
      window.clearInterval(timer);
    }
  }, 500);
  onPageDispose(() => window.clearInterval(timer));
}
