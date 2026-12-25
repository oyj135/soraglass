import '../styles/main.css';
import { initCore } from './modules/core';
import { initEffects } from './modules/effects';
import { initCarousels } from './modules/carousel';
import { initPlayer } from './modules/player';
import { initBriefing } from './modules/briefing';
import { initBriefingBg } from './modules/briefing-bg';
import { initArchive } from './modules/archive';
import { initGallery } from './modules/gallery';
import { initArticle } from './modules/article';
import { initNotes } from './modules/notes';
import { initNavBox } from './modules/nav-box';
import { initNavigation } from './modules/navigation';
import { initHome } from './modules/home';
import { initRightside } from './modules/rightside';
import { initPalette } from './modules/palette';
import { initNeko } from './modules/neko';
import { initScrollbar } from './modules/scrollbar';
import { initLazyload } from './modules/lazyload';
import { initImages } from './modules/images';
import { initIcons } from './modules/icons';
import { initReveal } from './modules/reveal';
import { initStatsCache } from './modules/stats-cache';
import { initSidebarData } from './modules/sidebar-data';
import { initTimeMachine } from './modules/time-machine';
import { pageSignal } from './modules/lifecycle';
import { initSearch } from './modules/search';
import { initAssistant } from './modules/assistant';
import { initAnalytics } from './modules/analytics';

/**
 * 单独兜住每个模块的异常。
 *
 * 之前是顺序裸调：任何一个模块在某个页面拿到意料之外的 DOM 抛出 TypeError，
 * 后面所有模块都不会执行 —— 表现出来就是「首页卡片点了没反应、播放器不初始化」，
 * 而且控制台只有一条报错，很难定位到是哪个模块。现在一个坏掉不影响其它。
 */
function safe(name: string, run: () => void): void {
  try {
    run();
  } catch (error) {
    if (window.console) window.console.warn(`[soraglass] ${name} 初始化失败：`, error);
  }
}

/**
 * ECharts 柱状图按需加载：只有时光机页存在挂点时才拉取图表 chunk，
 * 让 ~510KB 的 echarts 不进主包、不拖慢全站首屏（其余页面无需它）。
 * 关键点：import() 是异步的，PJAX 可能在 chunk 到达前就换页——
 *   用 pageSignal 记录本次页面生命周期，signal 已 abort 就放弃初始化旧 DOM；
 *   新页面若也是时光机，mountPage 会再调一次（chunk 已缓存，Promise 复用）。
 */
function loadTimeModelChart(): void {
  if (!document.querySelector('[data-sg-model-chart]')) return;
  const signal = pageSignal();
  void import('./modules/time-model-chart')
    .then(({ initTimeModelChart }) => {
      if (signal.aborted) return;
      safe('time-model-chart', initTimeModelChart);
    })
    .catch((error) => {
      if (!signal.aborted && window.console) {
        window.console.warn('[soraglass] time-model-chart 加载失败：', error);
      }
    });
}

function loadOverviewCharts(): void {
  if (!document.querySelector('[data-sg-page="overview"]')) return;
  const signal = pageSignal();
  void import('./modules/overview-charts')
    .then(({ initOverviewCharts }) => { if (!signal.aborted) safe('overview-charts', initOverviewCharts); })
    .catch((error) => { if (!signal.aborted && window.console) window.console.warn('[soraglass] overview-charts 加载失败：', error); });
}

function loadFreeAi(): void {
  const root = document.querySelector<HTMLElement>('[data-sg-page="free-ai"]');
  if (!root) return;
  const signal = pageSignal();
  void import('./modules/free-ai')
    .then(({ initFreeAi }) => { if (!signal.aborted) safe('free-ai', () => initFreeAi(root)); })
    .catch(error => { if (!signal.aborted) console.warn('[soraglass] free-ai 加载失败：', error); });
}

function loadEffectsLab(): void {
  const root = document.querySelector<HTMLElement>('[data-sg-page="effects-lab"]');
  if (!root) return;
  const signal = pageSignal();
  void import('./modules/effects-lab')
    .then(({ initEffectsLab }) => { if (!signal.aborted) safe('effects-lab', () => initEffectsLab(root)); })
    .catch(error => { if (!signal.aborted) console.warn('[soraglass] effects-lab 加载失败：', error); });
}

function loadProjects(): void {
  const root = document.querySelector<HTMLElement>('[data-sg-page="projects"]');
  if (!root) return;
  const signal = pageSignal();
  void import('./modules/projects')
    .then(({ initProjects }) => { if (!signal.aborted) safe('projects', () => initProjects(root)); })
    .catch(error => { if (!signal.aborted) console.warn('[soraglass] projects 加载失败：', error); });
}

function loadAbout(): void {
  const root = document.querySelector<HTMLElement>('main[data-sg-page="about"][data-sg-about-room]');
  if (!root) return;
  const signal = pageSignal();
  void import('./modules/about')
    .then(({ initAbout }) => { if (!signal.aborted) safe('about', () => initAbout(root)); })
    .catch(error => { if (!signal.aborted) console.warn('[soraglass] about 加载失败：', error); });
}

function mountPage(): void {
  // 全局骨架先跑，保证首屏与交互不依赖下面任何可选模块
  safe('core', initCore);
  safe('analytics', initAnalytics);

  // 各模块自己判断 DOM 是否存在，缺失就空跑，不需要按页面分发
  safe('carousel', initCarousels);
  safe('player', initPlayer);
  /* 背景轮播要先监听，briefing 初始化时就会派发第一次「当前期」事件 */
  safe('briefing-bg', initBriefingBg);
  safe('briefing', initBriefing);
  safe('archive', initArchive);
  safe('gallery', initGallery);
  safe('article', initArticle);
  safe('notes', initNotes);
  safe('nav-box', initNavBox);
  safe('home', initHome);
  safe('sidebar-data', initSidebarData);
  safe('rightside', initRightside);
  safe('palette', initPalette);
  safe('neko', initNeko);
  safe('scrollbar', initScrollbar);
  safe('lazyload', initLazyload);
  safe('reveal', initReveal);
  safe('stats-cache', initStatsCache);
  safe('time-machine', initTimeMachine);
  loadTimeModelChart();
  loadOverviewCharts();
  loadFreeAi();
  loadEffectsLab();
  loadProjects();
  loadAbout();
}
function boot(): void {
  /* 图片显影/图标占位是 document 级监听：只注册一次，PJAX 换页天然生效 */
  safe('images', initImages);
  safe('icons', initIcons);
  /* 搜索面板节点在 PJAX 替换范围之外，监听同为 document 级、只绑一次 */
  safe('search', initSearch);
  /* 助手面板同样常驻（footer.php），入口按钮用事件委托，换页不需要重绑 */
  safe('assistant', initAssistant);
  mountPage(); safe('effects', initEffects); initNavigation(mountPage);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
