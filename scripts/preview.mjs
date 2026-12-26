/**
 * 本地视觉预览生成器。
 *
 * 按模板结构生成静态镜像，使用真实构建产物核对视觉；不替代 PHP 模板或数据库验收。
 * 资源从预览服务器根目录解析，避免模拟 PJAX 嵌套路由改变相对资源地址。
 *
 * 用法：npm run build && node scripts/preview.mjs
 * 产物：dist/preview-index.html、dist/preview-post.html（dist 为临时目录，release 时一并清理）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const manifestPath = path.join(dist, '.vite/manifest.json');

if (!fs.existsSync(manifestPath)) {
  console.error('未找到 dist/.vite/manifest.json，请先执行 npm run build');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const entry = manifest['src/scripts/main.ts'];
const css = (entry?.css ?? []).map((f) => `/${f}`);
const js = entry?.file ? `/${entry.file}` : '';

const IMG = {
  bg: '/img/bg-1.svg',
  bg2: '/img/bg-1.svg',
  avatar: '/img/avatar.svg',
  cover: '/img/cover-default.svg',
};
/* 与 lib/gallery.php sg_lazy_src() 同款 1px 透明 GIF 占位 */
const LAZY_GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const runtime = {
  themeUrl: '/',
  bgImages: [IMG.bg, IMG.bg],
  themeColors: ['#a18cd1', '#fbc2eb', '#a1c4fd', '#c2e9fb'],
  danmaku: ['空璃', '今日也要好好写代码', '毛玻璃调好了吗'],
  effects: true,
  clickEffect: true,
  season: 'sakura',
  placeholder: '/img/ph-2.svg',
  playlist: [
    { title: '夜色与静电', artist: '空璃音乐盒', lyric: '风穿过玻璃的声音', url: '', cover: IMG.cover },
  ],
  nav: [],
};

const icons = {
  arrowLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  arrowUpRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg>',
  arrowUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h6l8 8-6 6-8-8z"/><circle cx="8" cy="9" r="1.2"/></svg>',
  music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="7" cy="17" r="3"/><circle cx="18" cy="15" r="3"/><path d="M10 17V6l11-2v11"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 14a8 8 0 1 1-10-10 7 7 0 0 0 10 10z"/></svg>',
  palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4.4-4.6 4.4h-1.9a1.7 1.7 0 0 0-1.3 2.8c.3.4.5.8.5 1.3 0 .9-.8 1.5-2.7 1.5z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor" stroke="none"/><circle cx="10.5" cy="7" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="7.5" r="1.2" fill="currentColor" stroke="none"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5l12 7-12 7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h2v14H7zM19 5l-10 7 10 7z"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15 5h2v14h-2zM5 5l10 7-10 7z"/></svg>',
  chevronDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  chevronLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
  chevronRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7h6l2 2h10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  github: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-2c-2.8.6-3.4-1.2-3.4-1.2-.4-1.1-1-1.4-1-1.4-.9-.6 0-.6 0-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.7.4-1.1.7-1.4-2.2-.2-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.7 1a9.3 9.3 0 0 1 5 0c1.9-1.3 2.7-1 2.7-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.4 4.8-4.6 5 .4.3.7 1 .7 2v3c0 .3.2.6.7.5A10 10 0 0 0 12 2z"/></svg>',
  /* 社交品牌图标：多色填充（2026-11-19，与 lib/icons.php sg_social_svg() 同源自绘） */
  wechat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.6 3.3c-3.7 0-6.7 2.9-6.7 6.5 0 2 .9 3.8 2.4 5L4.6 17.9l3.3-1.6c.5.1 1.1.2 1.7.2 3.7 0 6.7-2.9 6.7-6.7s-3-6.5-6.7-6.5z" fill="#2DC100"/><circle cx="7.4" cy="8.7" r="1.05" fill="#fff"/><circle cx="11.8" cy="8.7" r="1.05" fill="#fff"/><path d="M14 19.6l-.8 2.3 2.6-1.3c.3 0 .7.1 1.1.1 2.6 0 4.8-1.8 4.8-4.1s-2.2-4.1-4.8-4.1-4.8 1.8-4.8 4.1c0 1.2.6 2.3 1.5 3z" fill="#9BE45C" stroke="#fff" stroke-width="1.1" stroke-linejoin="round"/><circle cx="15.8" cy="14.9" r=".8" fill="#fff"/><circle cx="19.2" cy="14.9" r=".8" fill="#fff"/></svg>',
  qq: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4a6.4 6.4 0 0 0-6.4 6.4c0 1.2.2 2.3.6 3.3-1 1.8-2.1 4.5-2.1 6.4 0 1.7 1 2.4 1.9 2.4 1.4 0 2.4-1.2 3-2.8h6c.6 1.6 1.6 2.8 3 2.8.9 0 1.9-.7 1.9-2.4 0-1.9-1.1-4.6-2.1-6.4.4-1 .6-2.1.6-3.3A6.4 6.4 0 0 0 12 2.4z" fill="#12B7F5"/><ellipse cx="9.8" cy="8.1" rx="2.3" ry="2.7" fill="#fff"/><ellipse cx="14.2" cy="8.1" rx="2.3" ry="2.7" fill="#fff"/><circle cx="9.8" cy="7.9" r="1.15" fill="#182B44"/><circle cx="14.2" cy="7.9" r="1.15" fill="#182B44"/><path d="M10.4 10.6h3.2L12 12.6z" fill="#F5A623"/><ellipse cx="12" cy="16.4" rx="3.3" ry="2.8" fill="#fff"/></svg>',
  leetcode: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="sg-si-lc-c" d="M12.4 4.9a7.1 7.1 0 1 0 0 14.2" fill="none" stroke="#1E2A38" stroke-width="3.4" stroke-linecap="round"/><path d="m13.2 4.6 4.3-2.7" fill="none" stroke="#FFA116" stroke-width="3.2" stroke-linecap="round"/><path d="M13 19.1h5.4" fill="none" stroke="#FFA116" stroke-width="3.2" stroke-linecap="round"/></svg>',
  bilibili: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.4 3.2 9.2 5.9M16.6 3.2 14.8 5.9" fill="none" stroke="#23ADE5" stroke-width="1.8" stroke-linecap="round"/><rect x="2.4" y="5.9" width="19.2" height="13.8" rx="4.2" fill="#23ADE5"/><rect x="7.6" y="10" width="2.1" height="5.6" rx="1.05" fill="#fff"/><rect x="14.3" y="10" width="2.1" height="5.6" rx="1.05" fill="#fff"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/></svg>',
  code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 20.6S3.5 15.4 3.5 9.7A4.5 4.5 0 0 1 12 7.4a4.5 4.5 0 0 1 8.5 2.3c0 5.7-8.5 10.9-8.5 10.9z"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
  bookOpen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/></svg>',
  mapPin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
  arrowDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>',
  activity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12h4l3 8 4-16 3 8h4"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/></svg>',
  history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
  type: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7V5h16v2"/><path d="M12 5v14"/><path d="M9 19h6"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
  image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/></svg>',
  message: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.4" y="4.9" width="19.2" height="14.2" rx="3.2" fill="#3D7BE0"/><path d="M5.6 4.9h12.8a3.2 3.2 0 0 1 3.2 3.2v.7L12 14.4 2.4 8.8v-.7a3.2 3.2 0 0 1 3.2-3.2z" fill="#6BA6FF"/><path d="m2.4 8.8 9.6 5.6 9.6-5.6" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  rss: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.3" cy="18.7" r="2.4" fill="#F7841D"/><path d="M3.4 12.4a8.2 8.2 0 0 1 8.2 8.2" fill="none" stroke="#F7841D" stroke-width="3" stroke-linecap="round"/><path d="M3.4 4.6A16.2 16.2 0 0 1 19.6 20.8" fill="none" stroke="#FBB03B" stroke-width="3" stroke-linecap="round"/></svg>',
};

/* 桌面和移动共用同一序列，对应 nav.php 的标准模板映射。 */
const NAV = [
  { name: '文章', icon: icons.bookOpen, items: [['归档', 'archives'], ['知识档案', 'timeline'], ['时光机', 'time'], ['碎语', 'notes']] },
  { name: '画廊', icon: icons.image, items: [['光影画廊', 'photowall']] },
  { name: '关于', icon: icons.user, items: [['自述', 'about'], ['友链', 'friends']] },
];
/* 与 lib/config.php sg_palettes() 同序同键 */
const PALETTES = [['paper', '纸墨'], ['celadon', '青瓷'], ['sky', '晴空'], ['sakura', '樱粉']];

const navLink = (kind, slug, current) => `class="sg-${kind}-link${slug === current ? ' is-active' : ''}"${slug === current ? ' aria-current="page"' : ''} href="/preview-${slug}.html"`;
const head = (title, current = 'index') => `<!DOCTYPE html>
<html lang="zh-CN" class="dark sg-ready" data-sg-palette="paper">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
${css.map((href) => `<link rel="stylesheet" data-sg-style href="${href}">`).join('\n')}
<script type="application/json" data-sg-config>${JSON.stringify(runtime)}</script>
<script>window.SG=${JSON.stringify(runtime)};</script>
${js ? `<script type="module" src="${js}"></script>` : ''}
</head>
<body class="sg-body">
<div class="sg-splash" aria-hidden="true"><span class="sg-splash-mark">空 璃</span></div>
<div class="sg-bg" aria-hidden="true">
  <div class="sg-bg-images" data-sg-bg data-interval="9000">
    <!-- 2026-11-28 P2-8：与 header.php 对齐的日夜双层结构（曾因镜像缺这层漏掉壁纸回归） -->
    <div class="sg-bg-mode" data-bg-mode="light">
      <div class="sg-bg-frame is-active"><img src="${IMG.bg}" alt=""></div>
    </div>
    <div class="sg-bg-mode" data-bg-mode="dark">
      <div class="sg-bg-frame is-active"><img src="${IMG.bg}" alt=""></div>
    </div>
  </div>
  <div class="sg-gradient" data-sg-gradient></div>
  <div class="sg-glow sg-glow-a"></div>
  <div class="sg-glow sg-glow-b"></div>
</div>
<canvas class="sg-effects" data-sg-effects aria-hidden="true"></canvas>
<div class="sg-danmaku" data-sg-danmaku aria-hidden="true"></div>
<header class="sg-nav" data-sg-nav>
  <div class="sg-nav-inner">
    <a class="sg-brand" href="/preview-index.html" aria-label="Xinghuisamaの空璃"><span class="sg-brand-full">Xinghuisama<span class="sg-brand-accent">の</span></span><span class="sg-brand-short">空璃</span></a>
    <a class="sg-nav-page" data-sg-nav-page href="#" data-tip="回到顶部" hidden></a>
    <nav class="sg-nav-links" aria-label="主导航">
      <a ${navLink('nav', 'index', current)}>首页</a>
      ${NAV.map(group => `<div class="sg-nav-group" data-sg-nav-group>
        <button class="sg-nav-link sg-nav-group-btn" type="button" aria-expanded="false"><span class="sg-nav-ico">${group.icon}</span>${group.name}${icons.chevronDown}</button>
        <div class="sg-nav-group-menu">${group.items.map(([name, slug]) => `<a class="sg-nav-group-item" href="/preview-${slug}.html">${name}</a>`).join('')}</div>
      </div>`).join('')}
      <a ${navLink('nav', 'nav', current)}><span class="sg-nav-ico">${icons.link}</span>书签盒</a>
    </nav>
    <div class="sg-nav-actions">
      <button class="sg-nav-search" type="button" data-sg-search-open aria-label="搜索" aria-haspopup="dialog" aria-controls="sg-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg><kbd aria-hidden="true">Ctrl K</kbd></button>
      <button class="sg-disc" type="button" data-sg-sheet-open aria-label="打开导航" aria-expanded="false" aria-haspopup="dialog" aria-controls="sg-sheet"><span class="sg-disc-label" aria-hidden="true">菜单</span><span class="sg-disc-dots" aria-hidden="true"><i></i><i></i><i></i></span></button>
    </div>
  </div>
</header>
<dialog class="sg-sheet" id="sg-sheet" data-sg-sheet aria-labelledby="sg-sheet-title" inert>
  <div class="sg-sheet-panel">
    <div class="sg-sheet-head">
      <h2 id="sg-sheet-title">站点导航</h2>
      <button class="sg-sheet-close" type="button" data-sg-sheet-close aria-label="关闭导航" autofocus>关闭</button>
    </div>
    <a ${navLink('sheet', 'index', current)}>首页</a>
    ${NAV.map(group => `<p class="sg-sheet-group-name">${group.name}</p>${group.items.map(([name, slug]) => `<a class="sg-sheet-link sg-sheet-sub" href="/preview-${slug}.html">${name}</a>`).join('')}`).join('')}
    <a ${navLink('sheet', 'nav', current)}>书签盒</a>
    <hr class="sg-divider">
    <button class="sg-sheet-link" type="button" data-sg-search-open aria-haspopup="dialog" aria-controls="sg-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg> 搜索</button>
    <button class="sg-sheet-link" type="button" data-sg-theme-toggle>${icons.sun.replace('<svg', '<svg class="sg-i-sun"')}${icons.moon.replace('<svg', '<svg class="sg-i-moon"')} 切换昼夜</button>
  </div>
</dialog>
<!-- 与 partials/search.php 对齐：真 dialog、常驻 PJAX 替换范围之外（2026-11-29） -->
<dialog class="sg-search" id="sg-search" data-sg-search aria-label="站内搜索" data-sg-search-url="/search/__SGKW__">
  <div class="sg-search-panel">
    <form class="sg-search-form" data-sg-search-form method="get" action="/" role="search">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
      <label class="sg-search-label" for="sg-search-input">搜索文章与独立页</label>
      <input id="sg-search-input" class="sg-search-input" data-sg-search-input type="search" name="s" maxlength="40" placeholder="搜索文章与独立页…" autocomplete="off" spellcheck="false" enterkeyhint="search" role="combobox" aria-expanded="false" aria-controls="sg-search-list" aria-autocomplete="list" autofocus>
      <button class="sg-search-close" type="button" data-sg-search-close aria-label="关闭搜索">Esc</button>
    </form>
    <ul class="sg-search-list" id="sg-search-list" data-sg-search-list role="listbox" aria-label="搜索结果" hidden></ul>
    <p class="sg-search-status" data-sg-search-status role="status" aria-live="polite">输入关键词开始搜索</p>
    <div class="sg-search-foot">
      <span class="sg-search-keys" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd>选择<kbd>Enter</kbd>打开<kbd>Esc</kbd>关闭</span>
      <a class="sg-search-all" data-sg-search-all href="#" hidden>查看全部结果<svg class="sg-ci" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.5 6 16 12 10.5 18 9.1 16.6 13.2 12 9.1 7.4Z" fill="currentColor" stroke="none"/></svg></a>
    </div>
  </div>
</dialog>
`;

const foot = (readmode = false) => `
<div class="sg-footer-zone">
<footer class="sg-footer-wrap">
  <div class="sg-footer">
    <div class="sg-footer-status">
      <span class="sg-footer-run">
        <i class="sg-footer-dot" aria-hidden="true"></i>
        <span class="sg-footer-label">系统已稳定运行：</span>
        <b class="sg-footer-uptime">211 天 20 小时</b>
      </span>
      <span class="sg-footer-icp">京ICP备00000000号</span>
    </div>
    <hr class="sg-footer-rule">
    <p class="sg-footer-copy">&copy; 2026 Xinghuisama</p>
    <p class="sg-footer-powered">Powered by Typecho · Theme Soraglass 空璃</p>
  </div>
</footer>
</div>
<div class="sg-pace" data-sg-pace aria-hidden="true"><span class="sg-pace-progress"></span></div>
<div class="sg-rightside" data-sg-rightside>
  <button class="sg-rightside-btn sg-rightside-ai" type="button" data-sg-assistant-open aria-label="AI 助手" aria-haspopup="dialog" aria-controls="sg-assistant">AI</button>
  <div class="sg-rightside-hidden" id="sg-rightside-hidden" data-sg-rightside-hidden>
    <a class="sg-rightside-btn" data-sg-music-entry href="#" aria-label="音乐馆">${icons.music}</a>
    <button class="sg-rightside-btn" type="button" data-sg-theme-toggle aria-label="切换昼夜模式">${icons.sun.replace('<svg', '<svg class="sg-i-sun"')}${icons.moon.replace('<svg', '<svg class="sg-i-moon"')}</button>
    <div class="sg-palette" data-sg-palette-picker>
      <button class="sg-rightside-btn" type="button" data-sg-palette-toggle aria-label="选择配色" title="配色" aria-expanded="false" aria-controls="sg-palette-panel">${icons.palette}</button>
      <div class="sg-palette-panel" id="sg-palette-panel" data-sg-palette-panel role="group" aria-label="主题配色" hidden>
        <p class="sg-palette-title" aria-hidden="true">配色</p>
        <div class="sg-palette-grid">
          ${PALETTES.map(([key, name]) => `<button class="sg-palette-option" type="button" data-sg-palette-option="${key}" aria-pressed="false"><span class="sg-palette-swatch" aria-hidden="true"><i></i><i></i><i></i></span><span class="sg-palette-name">${name}</span></button>`).join('')}
        </div>
      </div>
    </div>
    ${readmode ? `<button class="sg-rightside-btn" type="button" data-sg-readmode-toggle aria-label="切换阅读模式" aria-pressed="false">${icons.bookOpen}</button>` : ''}
    <button class="sg-rightside-btn sg-rightside-down" type="button" data-sg-go-down aria-label="直达底部">${icons.arrowDown}</button>
  </div>
  <button class="sg-rightside-btn" type="button" data-sg-rightside-config aria-label="展开设置" aria-expanded="false" aria-controls="sg-rightside-hidden">${icons.settings}</button>
  <button class="sg-rightside-btn sg-go-up" type="button" data-sg-go-up aria-label="回到顶部">${icons.arrowUp}<span class="sg-go-up-percent" data-sg-go-up-percent>0<span>%</span></span></button>
  <button class="sg-rightside-btn sg-rightside-down" type="button" data-sg-go-down aria-label="直达底部">${icons.arrowDown}</button>
</div>
<div class="sg-neko-rope" data-sg-neko-rope aria-hidden="true"></div>
<div class="sg-neko" data-sg-neko aria-hidden="true">
  <img src="/img/neko.png" alt="" width="64" height="64">
  <span class="sg-neko-msg" data-sg-neko-msg></span>
</div>
<audio data-sg-audio preload="none"></audio>
<div class="sg-toast" data-sg-toast role="status" aria-live="polite"></div>
<script async src="https://events.vercount.one/js"></script>
</body>
</html>
`;

const player = `
<div class="sg-player" data-sg-player data-href="#">
  <div class="sg-player-top"><i class="sg-player-state-dot" aria-hidden="true"></i><span data-sg-playback-status>等待播放</span></div>
  <div class="sg-album-art" data-sg-album-art aria-hidden="true">
    <div class="sg-album-cd"><div class="sg-album-rotor"><span class="sg-album-hub"></span></div></div>
    <div class="sg-album-sleeve"><img src="${IMG.bg}" alt="" data-sg-track-cover></div>
  </div>
  <div class="sg-player-info">
    <a class="sg-player-title" href="#" data-sg-track-title>放心去飞</a>
    <div class="sg-player-artist" data-sg-track-artist>欧豪 / 杨洋 / 胡夏</div>
  </div>
  <div class="sg-player-lyric" data-sg-lyric data-sg-typewriter>[ti:放心去飞]</div>
  <canvas class="sg-player-wave" data-sg-wave aria-hidden="true"></canvas>
  <div class="sg-player-progress">
    <span data-sg-time-current>00:02</span>
    <input class="sg-progress" type="range" min="0" max="1000" value="0" data-sg-progress aria-label="播放进度">
    <span data-sg-time-total>04:07</span>
  </div>
  <div class="sg-player-controls">
    <button class="sg-player-mode" type="button" data-sg-mode data-mode="loop" aria-label="播放模式：列表循环">${icons.music}<span data-sg-mode-label>列表循环</span></button>
    <span class="sg-player-transport">
      <button type="button" data-sg-prev aria-label="上一首">${icons.prev}</button>
      <button type="button" class="sg-player-play" data-sg-play aria-label="播放/暂停" aria-pressed="false"><span class="sg-i-play">${icons.play}</span><span class="sg-i-pause">${icons.pause}</span></button>
      <button type="button" data-sg-next aria-label="下一首">${icons.next}</button>
    </span>
    <button type="button" class="sg-player-mute" data-sg-mute aria-label="静音">${icons.music}</button>
  </div>
</div>
`;

const profile = `
<div class="sg-profile-banner" aria-hidden="true"></div>
<div class="sg-profile-top">
  <div class="sg-avatar-wrap">
    <a class="sg-avatar-ring" href="#"><img src="${IMG.avatar}" alt="Xinghuisama"></a>
    <span class="sg-status-bubble" title="正在打磨毛玻璃">${icons.message}<span class="sg-status-text">正在打磨毛玻璃</span></span>
  </div>
  <p class="sg-profile-name">Xinghuisama</p>
  <p class="sg-profile-bio">在空璃里写代码、拍照片、记碎碎念。</p>
</div>
<div class="sg-stats">
  <a class="sg-stat" href="#"><span class="sg-stat-label">文章</span><span class="sg-stat-num">42</span></a>
  <a class="sg-stat" href="#"><span class="sg-stat-label">标签</span><span class="sg-stat-num">18</span></a>
  <a class="sg-stat" href="#"><span class="sg-stat-label">分类</span><span class="sg-stat-num">6</span></a>
</div>
<a class="sg-author-btn" href="#">${icons.user}关于我</a>
<div class="sg-profile-social">
  <a class="sg-social" href="#" title="微信" aria-label="微信">${icons.wechat}</a>
  <a class="sg-social" href="#" title="QQ" aria-label="QQ">${icons.qq}</a>
  <a class="sg-social" href="#" title="哔哩哔哩" aria-label="哔哩哔哩">${icons.bilibili}</a>
  <a class="sg-social" href="#" title="邮箱" aria-label="邮箱">${icons.mail}</a>
  <a class="sg-social" href="#" title="力扣" aria-label="力扣">${icons.leetcode}</a>
</div>
`;

const folderColor = '<svg class="sg-ci" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="var(--sg-icon-cate)"/><path d="M3 10h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="color-mix(in srgb, var(--sg-icon-cate) 55%, #fff)"/></svg>';

const homeCates = `
<section class="sg-glass sg-home-cates" aria-label="分类入口">
  <div class="sg-home-cates-grid">
    ${[['设计札记', 12], ['Typecho', 8], ['配色', 5], ['前端工程', 9], ['生活碎片', 6], ['音乐盒', 2]].map(([name, count]) => `
    <a class="sg-home-cate" href="#">${folderColor}<span class="sg-home-cate-name">${name}</span><span class="sg-home-cate-count">(${count})</span>${icons.chevronRight}</a>`).join('')}
  </div>
  <a class="sg-home-cates-more" href="#">查看更多…</a>
</section>
`;

const slide = (i, title, desc, date, cat) => `
<article class="sg-post-slide${i === 0 ? ' is-active' : ''}" data-sg-slide>
  <a class="sg-slide-media" href="#" tabindex="-1" aria-hidden="true"><img class="sg-slide-cover" src="${IMG.bg}" alt=""></a>
  <a class="sg-slide-body" href="#">
    <span class="sg-slide-chips"><span class="sg-chip--tag">${cat}</span><span class="sg-chip--mono">${date}</span></span>
    <h2 class="sg-slide-title">${title}</h2>
    <span class="sg-slide-desc">${desc}</span>
  </a>
</article>`;

const chatter = (i, title, desc, date) => `
<article class="sg-chatter-slide${i === 0 ? ' is-active' : ''}" data-sg-slide>
  <img src="${IMG.bg}" alt="">
  <span class="sg-veil"></span>
  <a class="sg-chatter-body" href="#">
    <span class="sg-chatter-meta"><span class="sg-chip--tag">杂谈</span><time>${date}</time></span>
    <h3>${title}</h3>
    <p>${desc}</p>
  </a>
</article>`;

const briefing = `
<section class="sg-glass sg-briefing is-open" data-sg-briefing>
  <div class="sg-briefing-head">
    <div class="sg-briefing-title"><h2>每日选刊</h2><span>共 3 期</span></div>
    <div class="sg-briefing-actions">
      <button type="button" data-sg-briefing-toggle><span data-sg-briefing-toggle-text>收起</span>${icons.chevronDown}</button>
    </div>
  </div>
  <div class="sg-briefing-body">
    ${[
      ['把毛玻璃调成呼吸的频率', '背景渐变每 15 秒循环一次，卡片模糊固定在 12px。', '设计札记', '6 min read', 1],
      ['Typecho 主题里那些会踩的坑', '自定义模板必须写 @package custom。', 'Typecho', '8 min read', 0],
    ]
      .map(
        ([t, d, m1, m2, active]) => `
    <div class="sg-briefing-slide${active ? ' is-active' : ''}" data-sg-briefing-slide>
      <img src="${IMG.bg}" alt="" loading="lazy">
      <span class="sg-veil"></span>
      <div class="sg-briefing-body-inner">
        <div>
          <div class="sg-briefing-date"><span>DAILY SIGNAL</span><span>2026.01.12</span></div>
          <span class="sg-briefing-label">每日拾光</span>
          <span class="sg-briefing-title-main">${t}</span>
          <span class="sg-briefing-desc">${d}</span>
        </div>
        <div class="sg-briefing-foot">
          <div><span>${m1}</span><span>${m2}</span></div>
          <div class="sg-briefing-pager">
            <button type="button" data-sg-briefing-prev aria-label="上一期">${icons.chevronLeft}</button>
            <span data-sg-briefing-index>1/2</span>
            <button type="button" data-sg-briefing-next aria-label="下一期">${icons.chevronRight}</button>
          </div>
        </div>
      </div>
    </div>`,
      )
      .join('')}
  </div>
</section>`;

/* 首屏：静态预览统一用 bg-1（2026-11-25 删 bg-2.svg 后），对齐 home-front.php */
const front = `
<section class="sg-front" data-sg-front aria-label="站点首屏">
  <div class="sg-front-inner">
    <h1 class="sg-front-title">Xinghuisama<span class="sg-front-title-mark">· 空璃</span></h1>
    <p class="sg-front-sub" data-sg-typewriter="在空璃里写代码、拍照片、记碎碎念。&#10;把每一个夜晚调成深空色。">在空璃里写代码、拍照片、记碎碎念。</p>
    <div class="sg-front-social">
      <a class="sg-front-social-link" href="#" title="微信" aria-label="微信">${icons.wechat}</a>
      <a class="sg-front-social-link" href="#" title="QQ" aria-label="QQ">${icons.qq}</a>
      <a class="sg-front-social-link" href="#" title="哔哩哔哩" aria-label="哔哩哔哩">${icons.bilibili}</a>
    </div>
    <a class="sg-front-read" href="#sg-home-content" data-sg-front-read>浏览精选文章</a>
  </div>
  <button class="sg-front-next" type="button" data-sg-front-next aria-label="向下滚动查看正文">
    <span class="sg-front-next-label">向下探索</span>${icons.chevronDown}
  </button>
</section>`;

const featureCard = (title, desc, date, cat, tags, cover = IMG.bg, views = null, archive = false, homeFeatured = false) => {
  const [year, month, day] = date.split('.');
  const rail = `<time class="sg-feature-date" datetime="${year}-${month}-${day}" aria-label="发表于 ${year}年${Number(month)}月${Number(day)}日"><strong>${day}</strong><span>${Number(month)}月</span><span class="sg-feature-year">${year}</span></time>`;
  const terms = tags.split(' · ').filter(Boolean).map(tag => `<a class="sg-meta-link" href="/preview-timeline.html">${tag}</a>`).join('');
  const copy = `${homeFeatured && cover ? '' : `<h3 class="sg-feature-title"><a href="/preview-post.html">${title}</a></h3>`}
    ${desc ? `<p class="sg-feature-quote">${desc}</p>` : ''}`;
  const coverTitle = homeFeatured && cover
    ? `<h3 class="sg-feature-title sg-feature-cover-title"><a href="/preview-post.html"><span>${title}</span></a></h3>`
    : '';
  const published = homeFeatured && cover
    ? `<time class="sg-feature-published" datetime="${year}-${month}-${day}">${icons.calendar}<span>发表于 ${year}年${month}月${day}日</span></time>`
    : '';
  return `<article class="sg-feature-card ${cover ? 'has-cover' : 'is-text-only'}"${homeFeatured ? ' data-sg-home-feature-card' : ''}${archive ? ' data-sg-archive-card' : ''}>
    ${cover ? `<div class="sg-feature-top">
      <a class="sg-feature-media" href="/preview-post.html" aria-label="${title}"><img src="${cover}" alt="《${title}》封面" loading="lazy"></a>
    </div>${coverTitle}` : rail}
    <div class="sg-feature-body">
      ${cover ? `<div class="sg-feature-copy">${published}${copy}</div>` : copy}
      ${cat || terms || views !== null ? `<div class="sg-feature-meta">
        ${cat ? `<span class="sg-feature-taxonomy is-cate"><a class="sg-meta-link" href="/preview-archive.html">${icons.folder}${cat}</a></span>` : ''}
        ${terms ? `<span class="sg-feature-taxonomy is-tags">${terms}</span>` : ''}
        ${views !== null ? `<span class="is-views">${icons.eye}阅读量 ${views}</span>` : ''}
      </div>` : ''}
    </div>
  </article>`;
};

const sampleCards = (fallbackCover = '', homeFeatured = false) => [
  featureCard('把毛玻璃调成呼吸的频率', '背景渐变 15 秒一轮，卡片模糊固定在 12px——再多就糊，再少就透。', '2026.12.10', '设计札记', 'CSS · 设计', IMG.bg, 128, false, homeFeatured),
  featureCard('Typecho 主题里那些会踩的坑', '自定义模板必须写 @package custom；themeUrl 属性可能是空串。', '2026.12.08', 'Typecho', 'Typecho · PHP', fallbackCover, 0, false, homeFeatured),
  featureCard('夜里把深空调成 #020617', '夜间模式不是简单反色，卡片透明度与光晕都要重新配。', '2026.12.06', '配色', 'CSS · 配色', IMG.cover, null, false, homeFeatured),
  featureCard('用 unicode-range 把中文字体切薄', '自托管思源宋体，按需加载，首屏只下拉几片。', '2026.11.29', 'CSS', '字体 · 性能', fallbackCover, null, false, homeFeatured),
  featureCard('给博客加一条会呼吸的歌词栏', '五根声波随播放状态起伏，歌词逐字打出，暂停时全部静止。', '2026.11.22', '设计札记', '交互 · 动效', IMG.cover, null, false, homeFeatured),
  featureCard('春节倒计时卡的轻量实现', '内置未来八年春节公历表，前端只做天数差，不引农历算法。', '2026.11.13', 'Typecho', 'Typecho · 日历', IMG.bg, null, false, homeFeatured),
].join('');

/* 侧栏日历：与 side-calendar.php 同构（左栏 44% 文本 + 右栏表格月历 + 底部虚线附加行） */
const calNow = new Date();
const calY = calNow.getFullYear();
const calM = calNow.getMonth() + 1;
const calD = calNow.getDate();
const calDays = new Date(calY, calM, 0).getDate();
const calFirst = new Date(calY, calM - 1, 1).getDay();
const calWd = ['日', '一', '二', '三', '四', '五', '六'];
const calWeek = (() => {
  const t = new Date(calY, calM - 1, calD);
  t.setDate(t.getDate() - ((t.getDay() + 6) % 7) + 3);
  const isoYear = t.getFullYear();
  const jan4 = new Date(isoYear, 0, 4);
  const week1 = new Date(isoYear, 0, 4 - ((jan4.getDay() + 6) % 7) + 3);
  return 1 + Math.round((t - week1) / 604800000);
})();
const calDoy = Math.round((new Date(calY, calM - 1, calD) - new Date(calY, 0, 1)) / 86400000) + 1;
const calRows = Array.from({ length: Math.ceil((calFirst + calDays) / 7) }, (_, row) => `<tr>${Array.from({ length: 7 }, (_, col) => {
  const day = row * 7 + col - calFirst + 1;
  if (day < 1 || day > calDays) return '<td class="sg-hcal-cell is-empty"></td>';
  const today = day === calD;
  return `<td class="sg-hcal-cell${today ? ' is-today' : ''}"${today ? ' aria-current="date"' : ''}><span>${day}</span></td>`;
}).join('')}</tr>`).join('');
const calendar = `
<section class="sg-hcard sg-hcal" aria-label="本月日历" data-sg-calendar title="${calY}年${calM}月${calD}日 星期${calWd[calNow.getDay()]}">
  <div class="sg-hcard-head">
    <span class="sg-hcard-title">${icons.calendar}日历</span>
  </div>
  <div class="sg-hcal-main">
    <div class="sg-hcal-left">
      <span class="sg-hcal-week">第${calWeek}周 周${calWd[calNow.getDay()]}</span>
      <span class="sg-hcal-day">${String(calD).padStart(2, '0')}</span>
      <span class="sg-hcal-solar"><span>${calY}年${calM}月</span> <span>第${calDoy}天</span></span>
      <span class="sg-hcal-lunar">丙午马年 十月十二</span>
    </div>
    <table class="sg-hcal-grid" aria-label="${calY}年${calM}月">
      <thead><tr>${calWd.map((w) => `<th class="sg-hcal-wd" scope="col">${w}</th>`).join('')}</tr></thead>
      <tbody>${calRows}</tbody>
    </table>
  </div>
  <div class="sg-hcal-extra">
    <span class="sg-hcal-sun"><span>☀️ 06:44</span><span>🌙 17:41</span></span>
  </div>
</section>`;

const cdTarget = '2027-02-06';
const cdDays = Math.max(0, Math.ceil((new Date(cdTarget) - new Date(calY, calM - 1, calD)) / 86400000));
const cdSub = cdDays === 0 ? '就是今天' : cdTarget;
const pct2 = (n) => Math.min(100, Math.max(0, n)).toFixed(2);
const cdYearPct = pct2(((calDoy - 1) / 365) * 100);
const cdMonthPct = pct2(((calD - 1) / calDays) * 100);
const cdWeekPct = pct2((((calNow.getDay() + 6) % 7) / 7) * 100);
const cdRows = [['本年', cdYearPct, 365 - calDoy], ['本月', cdMonthPct, calDays - calD], ['本周', cdWeekPct, 6 - ((calNow.getDay() + 6) % 7)]]
  .map(([label, pct, remain]) => `<div class="sg-hcd-row"><span class="sg-hcd-rlabel">${label}</span><span class="sg-hcd-bar"><i style="width:${pct}%"></i><em>${pct}%</em><b>还剩 ${remain} 天</b></span></div>`).join('');
const countdown = `
<section class="sg-hcard sg-hcd" aria-label="春节倒计时" data-sg-countdown data-sg-cd-target="${cdTarget}">
  <div class="sg-hcard-head">
    <span class="sg-hcard-title">${icons.star}春节倒计时</span>
  </div>
  <div class="sg-hcd-main">
    <div class="sg-hcd-left">
      <span class="sg-hcd-label">距离春节</span>
      <span class="sg-hcd-num" data-sg-cd-days>${cdDays}</span>
      <span class="sg-hcd-date" data-sg-cd-date>${cdSub}</span>
    </div>
    <div class="sg-hcd-rows">${cdRows}</div>
  </div>
</section>`;

const welcome = `
<section class="sg-hcard sg-hwelcome" data-sg-welcome aria-label="欢迎来访">
  <div class="sg-hcard-head"><span class="sg-hcard-title">${icons.star}欢迎来访</span></div>
  <p class="sg-hwelcome-location" data-sg-welcome-location>来自远方的朋友，欢迎来访</p>
  <p class="sg-hwelcome-meta" data-sg-welcome-meta>愿你在这里找到喜欢的文字</p>
</section>`;

/* 小站资讯：与 side-webinfo.php 同构（KPI + 时间条 + 年度产出柱状 + 访客统计）。
   今年还没发文也要露出 0（2026-11-16 第三轮）；访客数由 busuanzi 镜像异步回写。 */
const wiBars = [[2022, 4], [2023, 9], [2024, 12], [2025, 10], [2026, 0]];
const wiMax = Math.max(...wiBars.map(([, c]) => c));
const webinfo = `
<section class="sg-hcard sg-hinfo" aria-label="小站资讯">
  <div class="sg-hcard-head">
    <span class="sg-hcard-title">${icons.activity}小站资讯</span>
  </div>
  <div class="sg-hinfo-kpi">
    <div class="sg-hinfo-kpi-item"><span class="sg-hinfo-num">5.2 万</span><span class="sg-hinfo-label">总字数</span></div>
    <div class="sg-hinfo-kpi-item"><span class="sg-hinfo-num">1.2k</span><span class="sg-hinfo-label">篇均字</span></div>
    <a class="sg-hinfo-kpi-item" href="#"><span class="sg-hinfo-num">3</span><span class="sg-hinfo-label">友链</span></a>
  </div>
  <div class="sg-hinfo-time">
    <span class="sg-hinfo-time-item"><span class="sg-hinfo-time-k">已运行</span><b>211 天</b></span>
    <span class="sg-hinfo-time-sep" aria-hidden="true">·</span>
    <span class="sg-hinfo-time-item"><span class="sg-hinfo-time-k">距上次发文</span><b>2 天</b></span>
    <span class="sg-hinfo-time-sep" aria-hidden="true">·</span>
    <span class="sg-hinfo-time-item"><span class="sg-hinfo-time-k">更新</span><b>11-14</b></span>
  </div>
  <div class="sg-hinfo-chart">
    <div class="sg-hinfo-chart-head">
      <span>年度产出</span>
      <span class="sg-hinfo-chart-sub">共 38 个写作日</span>
    </div>
    <div class="sg-hinfo-bars">
      ${wiBars.map(([y, c]) => `<div class="sg-hinfo-bar">
        <span class="sg-hinfo-bar-n">${c}</span>
        <span class="sg-hinfo-bar-track"><i style="height:${c > 0 ? Math.max(12, Math.round(c / wiMax * 68)) : 4}%${c > 0 ? '' : ';opacity:.25'}"></i></span>
        <span class="sg-hinfo-bar-y">${y}</span>
      </div>`).join('')}
    </div>
  </div>
  <div class="sg-hinfo-visit">
    <div class="sg-hinfo-visit-item"><span class="sg-hinfo-visit-num" id="busuanzi_value_site_uv">—</span><span class="sg-hinfo-visit-label">本站访客数</span></div>
    <div class="sg-hinfo-visit-item"><span class="sg-hinfo-visit-num" id="busuanzi_value_site_pv">—</span><span class="sg-hinfo-visit-label">本站总访问量</span></div>
  </div>
</section>`;

const indexPage = `${head('Soraglass · 空璃')}
<main id="sg-main" class="sg-main sg-main--home" data-sg-page="index">
  ${front}
  <div class="sg-home-body">
    <div class="sg-home-main">
      <div class="sg-stack">
        <div class="sg-hero">
          <section class="sg-glass sg-post-carousel sg-hero-cover" data-sg-carousel data-sg-interval="5000" data-sg-hover>
            ${slide(0, '把毛玻璃调成呼吸的频率', '背景渐变 15 秒一轮，卡片模糊固定在 12px——再多就糊，再少就透。', '2026.01.12', '设计札记')}
            ${slide(1, 'Typecho 主题里那些会踩的坑', 'themeUrl 属性在模板 include 里可能是空串，必须留三级回退。', '2026.01.10', 'Typecho')}
            ${slide(2, '夜里把深空调成 #020617', '夜间模式不是简单反色，卡片透明度与光晕都要重新配。', '2026.01.08', '配色')}
            <div class="sg-dots" data-sg-dots></div>
          </section>
        </div>
        <section class="sg-home-latest" id="sg-home-content" tabindex="-1" aria-labelledby="sg-home-featured-title">
          <div class="sg-home-section-head">
            <h2 class="sg-home-section-title" id="sg-home-featured-title">${icons.bookOpen}精选文章</h2>
          </div>
          <div class="sg-home-grid">${sampleCards(IMG.cover, true)}</div>
        </section>
        <div class="sg-lyric-bar" data-sg-lyric-bar>
          <span class="sg-lyric-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
          <p class="sg-lyric-text" data-sg-lyric-text>点击播放，开始今天的 BGM</p>
          <span class="sg-lyric-icon" aria-hidden="true">${icons.music}</span>
        </div>
        ${homeCates}
        <div class="sg-home-stories">
          <a class="sg-poster-wide" href="#" data-sg-hover>
            <img src="${IMG.bg}" alt="" loading="lazy">
            <span class="sg-veil"></span>
            <div class="sg-poster-body">
              <span class="sg-poster-kicker">${icons.image}光影画廊</span>
              <h3>樱色纪行</h3>
              <p>三月的风把整条街吹成粉色。</p>
            </div>
          </a>
          <div class="sg-glass sg-chatter" data-sg-carousel data-sg-hover>
            ${chatter(0, '今天把字体换成了自托管的思源宋体', '按 unicode-range 分片，页面只下载用得上的那几片。', '2026.01.12 21:40')}
            ${chatter(1, '给毛玻璃加了一层很淡的光晕', '两层 blur(100px) 的圆斑，叠加在渐变之上。', '2026.01.11 23:02')}
            <span class="sg-dots" data-sg-dots></span>
          </div>
        </div>
        ${briefing}
      </div>
    </div>
    <aside class="sg-home-aside" aria-label="站点侧栏">
      <section class="sg-glass sg-card-pad sg-profile" data-sg-hover>${profile}</section>
      <section class="sg-glass sg-player-card" data-sg-hover>${player}</section>
    </aside>
  </div>
  <aside class="sg-home-support" data-sg-sidebar-data aria-label="站点资讯与时令">
    ${calendar}${countdown}${welcome}${webinfo}
  </aside>
</main>
${foot()}`;

const readingWave = `<section class="sg-post-waves" aria-hidden="true">
  <svg viewBox="0 24 150 28" preserveAspectRatio="none">
    <defs>
      <path id="sg-gentle-wave" d="M -160 44 c 30 0 58 -18 88 -18 s 58 18 88 18 s 58 -18 88 -18 s 58 18 88 18 v 44 h -352 Z"/>
      <linearGradient id="sg-rainbow" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="150" y2="0">
        <stop offset="0" stop-color="#eae5d6"/><stop offset=".33" stop-color="#a8aeb2"/><stop offset=".66" stop-color="#919795"/><stop offset="1" stop-color="#eae5d6"/>
      </linearGradient>
    </defs>
    <g class="parallax"><use href="#sg-gentle-wave" x="48" y="0" fill="url(#sg-rainbow)" fill-opacity=".5"/><use href="#sg-gentle-wave" x="48" y="3" fill="url(#sg-rainbow)" fill-opacity=".4"/><use href="#sg-gentle-wave" x="48" y="5" fill="url(#sg-rainbow)" fill-opacity=".5"/><use href="#sg-gentle-wave" x="48" y="7" fill="url(#sg-rainbow)" fill-opacity=".65"/></g>
  </svg>
</section>`;

const postPage = `${head('把毛玻璃调成呼吸的频率 - Soraglass')}
<main id="sg-main" tabindex="-1" class="sg-main sg-article-layout" data-sg-page="post">
    <header class="sg-post-banner">
        <h1 class="sg-post-banner-title">把毛玻璃调成呼吸的频率</h1>
        <div class="sg-post-banner-meta">
          <div class="sg-post-meta-line">
            <time class="sg-post-meta-item" datetime="2026-01-12T21:40:00+08:00" title="2026-01-12 21:40">${icons.calendar}发表于 28 天前</time>
            <span class="sg-post-meta-sep" aria-hidden="true">|</span>
            <span class="sg-post-meta-item" title="更新于 2026-01-12">${icons.history}更新于 28 天前</span>
            <span class="sg-post-meta-sep" aria-hidden="true">|</span>
            <a class="sg-post-meta-item sg-post-meta-cate" href="#">${icons.tag}设计札记</a>
          </div>
          <div class="sg-post-meta-line">
            <span class="sg-post-meta-item">${icons.type}字数总计: 1284</span>
            <span class="sg-post-meta-sep" aria-hidden="true">|</span>
            <span class="sg-post-meta-item">${icons.clock}阅读时长: 4分钟</span>
            <span class="sg-post-meta-sep" aria-hidden="true">|</span>
            <span class="sg-post-meta-item">${icons.eye}阅读量: 13</span>
          </div>
        </div>
    </header>
    ${readingWave}
    <article class="sg-glass sg-article sg-reading-surface">
    <div class="sg-article-body">
      <a class="sg-back" href="#">${icons.arrowLeft}返回知识档案</a>
      <p class="sg-lead">毛玻璃的观感并不取决于模糊半径，而是取决于「透明层 + 边框高光 + 阴影」三者的配比。</p>
      <div class="sg-prose" data-sg-article>
        <h2>一、先定容器</h2>
        <p>容器宽度 95% / 90%，最大 72rem，上边距 6rem 起——这组数字决定了整页的呼吸感。</p>
        <h2>二、再定玻璃</h2>
        <p>卡片用 40% 白，导航用 60% 白；模糊 12px 与 24px 分成两档，避免所有层都糊成一片。</p>
        <h3>2.1 边框高光</h3>
        <p>1px 的 rgba(255,255,255,.4) 边框，是玻璃「有厚度」的关键。</p>
        <pre><code class="language-css">.sg-glass {
  background: rgba(255, 255, 255, .40);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, .40);
}</code></pre>
        <h2>三、表格与代码阅读</h2>
        <table><caption id="preview-table-caption">发布检查清单</caption><thead><tr><th scope="col">任务与长首列说明</th><th scope="col">命令</th><th scope="col">完成条件</th><th scope="col">备注</th></tr></thead><tbody>
          <tr><th scope="row">验证导航与移动端抽屉在反复打开和关闭后仍然保持完整焦点行为</th><td><code>node scripts/test-navigation.mjs</code></td><td>全部断言通过</td><td>保留原 URL</td></tr>
          <tr><th scope="row">验证首次播放前没有音频资源请求</th><td><code>node scripts/test-player-loading.mjs</code></td><td>初始无 src</td><td>仅用户播放后加载</td></tr>
        </tbody></table>
        <pre><code class="lang-json">{ "theme": "Soraglass", "preload": false }</code></pre>
        <pre class="lang-bash"><code>npm run typecheck</code></pre>
        <pre><code class="language-php">&lt;?php echo sg_e($title);</code></pre>
        <ul><li>一级列表标记<ul><li>嵌套列表标记</li></ul></li></ul>
        <h2>四、最后才是动效</h2>
        <p>渐变每 15 秒一轮，壁纸 2 秒交叉淡入，其余一律不做——动效越多，越像廉价模板。</p>
        <p><img src="${IMG.bg}" alt="毛玻璃层级示意：卡片、导航与光晕的三层配比"></p>
      </div>
      <div class="sg-meta sg-article-tags" aria-label="文章标签">
        <a class="sg-meta-chip is-pink" href="#">${icons.tag}CSS</a>
        <a class="sg-meta-chip is-pink" href="#">${icons.tag}设计</a>
      </div>
      <div class="sg-share" role="group" aria-label="分享这篇文章">
        <button class="sg-btn sg-btn--ghost sg-share-btn" type="button" data-sg-share>${icons.share}分享</button>
        <button class="sg-btn sg-btn--ghost" type="button" data-sg-copy-link>${icons.link}复制链接</button>
      </div>
      <nav class="sg-post-nav" aria-label="上下篇">
        <a class="sg-post-nav-item is-prev" href="#">
          <img src="${IMG.bg}" alt="" loading="lazy">
          <span class="sg-post-nav-info"><em>上一篇</em><b>Typecho 主题里那些会踩的坑</b></span>
        </a>
        <a class="sg-post-nav-item is-next" href="#">
          <img src="${IMG.cover}" alt="" loading="lazy">
          <span class="sg-post-nav-info"><em>下一篇</em><b>夜里把深空调成 #020617</b></span>
        </a>
      </nav>
    </div>
  </article>
  <aside class="sg-aside">
    <div class="sg-aside-pin" data-sg-aside-pin>
      <section class="sg-glass sg-card-pad sg-profile sg-author-card">${profile}</section>
      <section class="sg-glass sg-side-card sg-side-notice">
        <h3 class="sg-side-title">公告</h3>
        <p>欢迎来到空璃。本站正在持续更新主题手感，若有建议欢迎留言。<br>夜间模式已全面压暗，祝你阅读愉快。</p>
      </section>
      <section class="sg-glass sg-toc" data-sg-toc hidden>
        <header class="sg-toc-head">
          <h3 class="sg-side-title">目录</h3>
          <span class="sg-toc-percent" data-sg-toc-percent>0%</span>
        </header>
        <span class="sg-toc-rail" aria-hidden="true"></span>
        <div data-sg-toc-list></div>
      </section>
    </div>
  </aside>
</main>
${foot(true)}`;

const pageHead = (title, sub, opts = {}) => `
<div class="sg-page-head">
  <div class="sg-page-head-row${opts.center ? ' is-centered' : ''}">
    <div>
      <h1 class="sg-page-title">${title}</h1>
      <p class="sg-page-sub">${sub}</p>
    </div>
  </div>
</div>`;

const noteCard = (title, desc, date) => `
<article class="sg-glass sg-note" data-sg-filter-item data-keywords="${title}">
  <time>${date}</time>
  <h3><a href="#">${title}</a></h3>
  <p>${desc}</p>
  <a class="sg-note-more" href="#">阅读全文 →</a>
</article>`;

const archivePage = `${head('归档 - Soraglass')}
<main class="sg-main sg-main--pad" data-sg-page="archive">
  <div class="sg-page-head">
    <div class="sg-page-head-row is-centered">
      <div>
        <h1 class="sg-page-title">分类 设计札记</h1>
        <p class="sg-page-sub">本页 6 篇记录</p>
      </div>
    </div>
  </div>
  <div class="sg-filter">
    <a class="sg-filter-btn" href="#">全部</a>
    <a class="sg-filter-btn is-active" href="#">CSS<span class="sg-filter-count">8</span></a>
    <a class="sg-filter-btn" href="#">Typecho<span class="sg-filter-count">6</span></a>
    <a class="sg-filter-btn" href="#">配色<span class="sg-filter-count">4</span></a>
  </div>
  <section class="sg-reading-list" aria-label="文章列表">${sampleCards()}</section>
</main>
${foot()}`;

/* 搜索结果页镜像（2026-11-29，对齐 search.php）：页头 + 再搜表单 + 阅读列表卡片 */
const searchPage = `${head('搜索：玻璃 - Soraglass')}
<main id="sg-main" tabindex="-1" class="sg-main sg-main--pad" data-sg-page="search">
  <div class="sg-page-head">
    <div class="sg-page-head-row is-centered">
      <div>
        <h1 class="sg-page-title">搜索：玻璃</h1>
        <p class="sg-page-sub">找到 3 条结果（文章与独立页）</p>
      </div>
    </div>
  </div>
  <form class="sg-search-page-form" method="get" action="/" role="search">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
    <input type="search" name="s" maxlength="40" placeholder="输入关键词，回车搜索" value="玻璃" aria-label="搜索关键词" autocomplete="off">
    <button class="sg-btn" type="submit">搜索</button>
  </form>
  <section class="sg-reading-list" aria-label="搜索结果">
    ${featureCard('把毛玻璃调成呼吸的频率', '毛玻璃的采样根锁死后，质感只剩一层半透明底在硬撑。', '2026.12.10', '设计札记', 'CSS · 设计', IMG.bg, 128)}
    ${featureCard('玻璃质感的昼夜两档', '夜间抽屉的玻璃配方：墨底 .78 + blur 18。', '2026.12.06', '设计札记', 'CSS · 配色')}
    ${featureCard('关于本站', '空璃是一块会呼吸的玻璃，记录技术与生活。', '2026.11.13', '', '')}
  </section>
</main>
${foot()}`;

const friendsPage = `${head('友链 - Soraglass')}
<main class="sg-main sg-main--pad" data-sg-page="friends">
  ${pageHead('友链', '同行的人 · 共 20 位', { center: true })}
  <div class="sg-flink-list">
    ${['星野', '海月', '木漏', '空璃', '霜见', '潮鸣', '灯里', '雪乃', '岚山', '萤火', '月读', '花信', '风铃', '夜航', '云居', '汐音', '竹取', '雾岛', '晴耕', '雨读']
      .map(
        (n, i) => `
    <a class="sg-flink-item" href="#" target="_blank" rel="noopener noreferrer" title="${n}" aria-label="访问 ${n}（新窗口）">
      <span class="sg-flink-shot"><img src="${LAZY_GIF}" data-lazy-src="${[IMG.bg, IMG.cover, IMG.bg2][i % 3]}" alt="" decoding="async" referrerpolicy="no-referrer"></span>
      <span class="sg-flink-info">
        <span class="sg-flink-icon"><img src="${LAZY_GIF}" data-lazy-src="${IMG.avatar}" alt="${n}" decoding="async" referrerpolicy="no-referrer"></span>
        <span class="sg-flink-name">${n}</span>
        <span class="sg-flink-host">${n}.example.com</span>
        <span class="sg-flink-desc" title="写代码、拍照片、把夜晚调成深空色。">写代码、拍照片、把夜晚调成深空色。</span>
      </span>
    </a>`,
      )
      .join('')}
  </div>
</main>
${foot()}`;

const photowallPage = `${head('光影画廊 - Soraglass')}
<main class="sg-main sg-main--wide sg-main--pad" data-sg-page="photowall" data-sg-gallery data-sg-grid>
  ${pageHead('光影画廊', '定格时间，封存每一次心跳 · 共 9 张照片')}
  <div class="sg-gallery" data-sg-gallery-list>
    ${[
      ['sakura', '樱色纪行', '三月的风把整条街吹成粉色', '2026.03', 6],
      ['night', '深夜观测站', '城市熄灯之后，天空才肯把真正的颜色露出来', '2026.01', 5],
      ['room', '房间与光', '把日常拍成静物，是因为它们每天都在悄悄改变', '2025.11', 4],
    ]
      .map(
        ([id, title, desc, date, count]) => `
    <article class="sg-album-card" data-sg-album="${id}" data-keywords="${title} ${desc}">
      <button class="sg-album-open" type="button" data-sg-album-open="${id}" aria-label="打开专辑：${title}">
        <span class="sg-polaroid-stack">
          <img class="sg-polaroid" src="${IMG.cover}" alt="" loading="lazy">
          <img class="sg-polaroid" src="${IMG.bg}" alt="" loading="lazy">
          <img class="sg-polaroid" src="${IMG.bg}" alt="${title}" loading="lazy">
        </span>
      </button>
      <div class="sg-album-meta">
        <h2>${title}</h2>
        <span>${date} · ${count} 张照片</span>
        <p>${desc}</p>
      </div>
    </article>`,
      )
      .join('')}
  </div>
  ${[
    ['sakura', '樱色纪行', '2026.03', 6],
    ['night', '深夜观测站', '2026.01', 5],
    ['room', '房间与光', '2025.11', 4],
  ]
    .map(
      ([id, title, date, count]) => `
  <section class="sg-gallery-detail" data-sg-gallery-detail="${id}" hidden>
    <div class="sg-gallery-detail-head">
      <button class="sg-back" type="button" data-sg-gallery-back>${icons.arrowLeft}返回画廊</button>
      <h2>${title}</h2>
      <span>${date} · 共 ${count} 个瞬间</span>
    </div>
    <div class="sg-gallery-masonry" data-sg-photo-group>
      ${Array.from({ length: count }, (_, i) => `
      <a class="sg-photo" href="${IMG.bg}" data-sg-photo>
        <img src="${i % 2 ? IMG.bg : IMG.bg}" alt="图 ${i + 1}" loading="lazy">
        <span class="sg-photo-cap">图注 ${i + 1}</span>
      </a>`).join('')}
    </div>
  </section>`,
    )
    .join('')}
</main>
${foot()}`;

const aboutContactIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';
const aboutPage = `${head('关于 - Soraglass', 'about')}
<main id="sg-main" tabindex="-1" class="sg-main sg-about-room" data-sg-page="about" data-sg-about-room>
  <section id="sg-about-panel-about" data-sg-about-panel="about" aria-labelledby="sg-about-heading-about">
    <div class="sg-about-room-scene sg-about-room-portrait">
      <figure class="sg-about-room-visual">
        <img src="/img/about-intro.jpg" alt="Xinghuisama的个人封面" width="1600" height="1066" decoding="async" fetchpriority="high">
      </figure>
      <div class="sg-about-room-width sg-about-room-profile">
        <div class="sg-about-room-bio">
          <header class="sg-about-room-heading">
            <div class="sg-about-room-identity">
              <a class="sg-about-room-author" href="/preview-index.html">
                <img src="${IMG.avatar}" alt="" width="52" height="52">
                <span>你好，我是 Xinghuisama</span>
              </a>
              <span class="sg-about-room-place">${icons.mapPin}杭州</span>
            </div>
            <h1 id="sg-about-heading-about">一个爱折腾界面的<br>普通人。</h1>
          </header>
          <div class="sg-prose sg-about-room-prose" data-sg-article id="about-profile">
            <p>住在杭州，写代码，也写一点生活。喜欢把一个模糊的念头慢慢做成看得见、摸得着的界面，给自己的数字角落添上一点温度。</p>
          </div>
          <ul class="sg-about-room-status" aria-label="当前状态">
            <li>边做边学</li>
            <li>保持好奇</li>
            <li>持续更新</li>
          </ul>
          <div class="sg-about-room-actions">
            <button class="sg-about-room-contact" type="button" data-sg-about-contact-open hidden>${aboutContactIcon}来打个招呼</button>
            <dl class="sg-about-room-facts">
              <div><dt>近一年文章</dt><dd>42</dd></div>
              <div><dt>精选项目</dt><dd>3</dd></div>
              <div><dt>公开链接</dt><dd>2</dd></div>
            </dl>
          </div>
        </div>
        <blockquote class="sg-about-room-motto">记录生活，折腾技术，慢慢成为自己。</blockquote>
      </div>
    </div>
  </section>

  <section id="sg-about-panel-work" data-sg-about-panel="work" aria-labelledby="sg-about-heading-work">
    <div class="sg-about-room-scene sg-about-room-desk">
      <figure class="sg-about-room-visual">
        <img src="/img/about-work.jpg" alt="创作中的一角" width="1200" height="800" decoding="async" loading="lazy">
      </figure>
      <header class="sg-about-room-width sg-about-room-heading">
        <h2 id="sg-about-heading-work">创作中</h2>
        <p class="sg-about-room-intro">最近的时间，大多交给了独立博客。用 Typecho、PHP、TypeScript 和 Vite，把阅读、收藏与表达整理成自己喜欢的样子。</p>
        <p class="sg-about-room-tools">${icons.code}<span>常用工具</span><span>PHP / TypeScript / Vite / CSS</span></p>
      </header>
    </div>
    <div class="sg-about-room-width sg-about-room-journal">
        <section class="sg-about-room-projects" id="about-projects" aria-labelledby="sg-about-project-title">
          <div class="sg-about-room-sectionhead">
            <h3 id="sg-about-project-title">精选项目</h3>
            <a href="https://github.com/oyj135?tab=repositories">全部项目 ${icons.arrowUpRight}</a>
          </div>
          <details class="sg-about-room-project" open>
            <summary>Soraglass</summary>
            <p>从文章阅读到独立页面，把交互的小细节、昼夜的变化和个人表达放进同一座博客里。每次更新，都源于真实使用中冒出的一个念头。</p>
            <a href="https://github.com/oyj135" target="_blank" rel="noopener noreferrer">查看项目 ${icons.arrowUpRight}</a>
          </details>
          <details class="sg-about-room-project">
            <summary>SoraglassGallery</summary>
            <p>配合主题使用的画廊插件。整理照片、相册和存储，让生活里值得留下的片刻，在博客里也能被认真看见。</p>
            <a href="https://github.com/oyj135" target="_blank" rel="noopener noreferrer">查看项目 ${icons.arrowUpRight}</a>
          </details>
          <details class="sg-about-room-project">
            <summary>前端实验</summary>
            <p>把看到的光影、纸张的层次、好玩的排版变成小页面。留一点时间给尝试，看看屏幕还可以呈现多少种可能。</p>
            <a href="https://github.com/oyj135" target="_blank" rel="noopener noreferrer">查看项目 ${icons.arrowUpRight}</a>
          </details>
        </section>

        <section class="sg-about-room-activity" id="about-activity" aria-labelledby="sg-about-activity-title">
          <div class="sg-about-room-sectionhead">
            <h3 id="sg-about-activity-title">创作轨迹</h3>
            <a href="/preview-archive.html">查看归档 ${icons.arrowUpRight}</a>
          </div>
          <section class="sg-heat" aria-label="近一年文章热力图">
            <h4 class="sg-heat-title"><span class="sg-heat-count">42</span> 篇文章 <span>近一年</span></h4>
            <div class="sg-heat-scroll" data-sg-heat>
              <div class="sg-heat-inner">
                <div class="sg-heat-months" aria-hidden="true">
                  ${Array.from({ length: 53 }, (_, weekIndex) => {
                    const date = new Date(Date.UTC(2025, 11, 21 + weekIndex * 7));
                    return `<span>${date.getUTCDate() <= 7 ? `${date.getUTCMonth() + 1}月` : ''}</span>`;
                  }).join('')}
                </div>
                <div class="sg-heat-body">
                  <div class="sg-heat-weekdays" aria-hidden="true"><span></span><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span></div>
                  <div class="sg-heat-grid" role="img" aria-label="按日统计的年度文章热力图">
                    ${Array.from({ length: 371 }, (_, dayIndex) => {
                      if (dayIndex === 370) return '<i class="sg-heat-cell is-blank" aria-hidden="true"></i>';
                      const date = new Date(Date.UTC(2025, 11, 21 + dayIndex)).toISOString().slice(0, 10);
                      const count = dayIndex < 357 && dayIndex % 17 === 0 ? 2 : 0;
                      const label = `${date}：${count} 篇`;
                      return `<i class="sg-heat-cell" data-level="${count}" role="img" aria-label="${label}" title="${label}"></i>`;
                    }).join('')}
                  </div>
                </div>
              </div>
            </div>
            <div class="sg-heat-legend" aria-hidden="true"><span>少</span><i class="sg-heat-cell" data-level="0"></i><i class="sg-heat-cell" data-level="1"></i><i class="sg-heat-cell" data-level="2"></i><i class="sg-heat-cell" data-level="3"></i><i class="sg-heat-cell" data-level="4"></i><span>多</span></div>
          </section>
          <ol class="sg-about-room-feed" aria-label="最近更新">
            <li><a href="/preview-post.html"><time datetime="2026-12-24">2026-12-24</time><span><small>更新了 文章</small>把心里的画面，写进一行行代码</span></a></li>
            <li><a href="/preview-notes.html"><time datetime="2026-12-23">2026-12-23</time><span><small>记录了 碎语</small>给生活留一点空白</span></a></li>
          </ol>
        </section>
    </div>
  </section>

  <section id="sg-about-panel-life" data-sg-about-panel="life" aria-labelledby="sg-about-heading-life">
    <div class="sg-about-room-scene sg-about-room-landscape">
      <figure class="sg-about-room-visual">
        <img src="/img/about-life.jpg" alt="生活里的风景" width="1800" height="1200" decoding="async" loading="lazy">
      </figure>
      <div class="sg-about-room-width sg-about-room-life" id="about-facts">
        <header class="sg-about-room-heading">
          <span class="sg-about-room-place">${icons.mapPin}杭州</span>
          <h2 id="sg-about-heading-life">生活里</h2>
          <p class="sg-about-room-intro">喜欢夜色降临后的城市，也喜欢下雨时待在窗边。摄影、阅读和散步，让忙碌的一天重新变得具体。</p>
        </header>
        <dl class="sg-about-room-notes">
          <div><dt>${icons.bookOpen}正在读</dt><dd>《设计中的设计》<br>慢慢翻，也慢慢观察，日常里还有多少习以为常的设计。</dd></div>
          <div><dt>${icons.music}在听</dt><dd>窗外的雨声<br>一个很普通的夜晚，一杯水，一盏灯，就能让人安静下来。</dd></div>
        </dl>
        <button class="sg-about-room-contact" type="button" data-sg-about-contact-open hidden>${aboutContactIcon}保持联系</button>
      </div>
    </div>
  </section>

  <div class="sg-about-room-width">
    <section class="sg-about-room-contact-content" data-sg-about-contact-content aria-labelledby="sg-about-contact-title">
      <h2 id="sg-about-contact-title">保持联系</h2>
      <p>项目和代码，放在 GitHub。也可以通过 RSS 订阅这里的更新。</p>
      <div class="sg-about-room-social">
        <a href="https://github.com/oyj135" target="_blank" rel="noopener noreferrer">${icons.github}<span>GitHub</span></a>
        <a href="/feed/" target="_blank" rel="noopener noreferrer">${icons.rss}<span>RSS</span></a>
      </div>
      <button class="sg-about-room-close" type="button" data-sg-about-contact-close hidden>关闭</button>
    </section>
    <dialog class="sg-about-room-dialog" id="sg-about-contact" data-sg-about-contact aria-labelledby="sg-about-contact-title"></dialog>
    <footer class="sg-about-room-foot"><a href="https://unsplash.com/" target="_blank" rel="noopener noreferrer">内置照片来自 Unsplash</a></footer>
  </div>
  <nav class="sg-about-room-nav" data-sg-about-tabs aria-label="关于页章节" hidden>
    <div class="sg-about-room-tabs">
      <button type="button" id="sg-about-tab-about" data-sg-about-tab="about" aria-controls="sg-about-panel-about"><img src="/img/about-intro.jpg" alt="" width="52" height="36"><span>认识我</span></button>
      <button type="button" id="sg-about-tab-work" data-sg-about-tab="work" aria-controls="sg-about-panel-work"><img src="/img/about-work.jpg" alt="" width="52" height="36" fetchpriority="low"><span>创作中</span></button>
      <button type="button" id="sg-about-tab-life" data-sg-about-tab="life" aria-controls="sg-about-panel-life"><img src="/img/about-life.jpg" alt="" width="52" height="36" fetchpriority="low"><span>生活里</span></button>
    </div>
  </nav>
</main>
${foot()}`;
const timelinePage = `${head('知识档案 - Soraglass')}
<main id="sg-main" tabindex="-1" class="sg-main sg-main--wide sg-main--pad sg-archive" data-sg-page="timeline" data-sg-archive data-sg-grid>
  ${pageHead('知识档案', '总计 4 篇研究记录')}
  <div class="sg-archive-toolbar">
    <nav class="sg-filter sg-archive-tags" aria-label="按标签筛选">
      <a class="sg-filter-btn is-active" href="?" aria-current="page">全部档案</a>
      <a class="sg-filter-btn" href="?tag=css">CSS<span class="sg-filter-count">2</span></a>
      <a class="sg-filter-btn" href="?tag=typecho">Typecho<span class="sg-filter-count">2</span></a>
      <a class="sg-filter-btn" href="?tag=color">配色<span class="sg-filter-count">1</span></a>
    </nav>
  </div>
  <div class="sg-archive-list">
    ${[
      ['把毛玻璃调成呼吸的频率', '背景渐变 15 秒一轮，卡片模糊固定在 12px——再多就糊，再少就透。', '2026.01.12', 'css|color'],
      ['Typecho 主题里那些会踩的坑', '自定义模板必须写 @package custom；themeUrl 属性可能是空串。', '2026.01.10', 'typecho'],
      ['夜里把深空调成 #020617', '夜间模式不是简单反色，卡片透明度与光晕都要重新配。', '2026.01.08', 'css|color'],
      ['用 unicode-range 把中文字体切薄', '自托管思源宋体，按需加载，首屏只下拉几片。', '2026.01.05', 'css|typecho'],
    ]
      .map(
        ([title, desc, date, tags], index) => featureCard(title, desc, date, '', tags.replaceAll('|', ' · '), index % 2 ? '' : IMG.bg, index === 1 ? 0 : null, true),
      )
      .join('')}
  </div>
  <p class="sg-filter-empty" data-sg-archive-empty hidden>这个频段没有接收到任何信号，换个关键词或标签试试。</p>
</main>
${foot()}`;

const notfoundPage = `${head('404 - Soraglass')}
<main class="sg-main sg-main--pad" data-sg-page="404">
  <section class="sg-glass sg-notfound">
    <span class="sg-notfound-code">404</span>
    <h1>这片天空下好像什么都没有</h1>
    <p>链接可能已经失效，或者页面被移到了别处。不如回到首页重新出发。</p>
    <div class="sg-notfound-actions">
      <a class="sg-btn" href="#">${icons.arrowLeft}回到首页</a>
      <a class="sg-btn sg-btn--ghost" href="#">${icons.folder}浏览全部归档</a>
    </div>
  </section>
</main>
${foot()}`;

const sgTimeDays = [
  { date: '2026-12-09', entries: [['首页首屏恢复全屏高度约束', '首页首屏随浏览器可视高度调整。']] },
  { date: '2026-11-16', entries: [
    ['修复与调整（用户反馈）', ['调整首页布局。', '增加知识档案分页。']],
    ['再调整（用户反馈）', '更新导航下拉菜单。'],
  ] },
  { date: '2025-12-18', entries: [['博客迁移到 Typecho', '从 WordPress 迁移到 Typecho。']] },
];
const sgTimeYears = [...new Set(sgTimeDays.map(day => day.date.slice(0, 4)))].map(year => {
  const days = sgTimeDays.filter(day => day.date.startsWith(year));
  return { year, days, first: days.at(-1), count: days.reduce((sum, day) => sum + day.entries.length, 0) };
});
const sgTimeMax = Math.max(...sgTimeYears.map(year => year.count));
const sgTimeRound = ([lead, body], index, milestone) => `<li class="sg-time-round">
  <span class="sg-time-round-num" aria-hidden="true">${index + 1}</span>
  <div class="sg-time-round-body">
    <p class="sg-time-round-title">${lead}${milestone ? ' <span class="sg-time-ms-tag">里程碑</span>' : ''}</p>
    ${Array.isArray(body) ? `<ol class="sg-time-subs">${body.map((text, subIndex) => `<li><span class="sg-time-sub-num" aria-hidden="true">${subIndex + 1}</span><div class="sg-time-sub-text">${text}</div></li>`).join('')}</ol>` : `<p class="sg-time-round-text">${body}</p>`}
  </div>
</li>`;
const timePage = `${head('时光机 - Soraglass')}
<main class="sg-main sg-main--pad" data-sg-page="time">
  <div class="sg-time-sheet">
  <header class="sg-time-hero">
    <span class="sg-time-badge">SITE CHANGELOG</span>
    <h1 class="sg-time-title">时光机</h1>
    <p class="sg-time-stats">
      <span>从 <b>${sgTimeDays.at(-1).date}</b> 记到 <b>${sgTimeDays[0].date}</b></span><i>·</i>
      <span>历时 <b>${(Date.parse(sgTimeDays[0].date) - Date.parse(sgTimeDays.at(-1).date)) / 86400000}</b> 天</span><i>·</i>
      <span>共 <b>${sgTimeYears.reduce((sum, year) => sum + year.count, 0)}</b> 条记录</span><i>·</i>
      <span>横跨 <b>${sgTimeYears.length}</b> 个年份</span>
    </p>
    <div class="sg-time-yearpills" role="group" aria-label="按年份跳转" data-sg-time-pills>
      ${sgTimeYears.map(({ year, count }) => `<button class="sg-time-yearpill" type="button" data-sg-time-pill="${year}" aria-pressed="false">
        <span class="sg-time-yearpill-year">${year}</span><span class="sg-time-yearpill-count">${count} 条</span>
        <span class="sg-time-yearpill-bar" aria-hidden="true"><span style="width:${Math.round(count / sgTimeMax * 100)}%"></span></span>
      </button>`).join('')}
    </div>
  </header>
  <section class="sg-time-milestones" aria-label="站史里程碑">
    <h2 class="sg-time-section-title">站史 · 里程碑</h2>
    <ol class="sg-time-ms-list">
      ${sgTimeYears.map(({ first }) => `<li class="sg-time-ms"><time class="sg-time-ms-date">${first.date}</time><div class="sg-time-ms-body"><h3>${first.entries[0][0]}</h3><p>当天共 ${first.entries.length} 条记录</p></div></li>`).join('')}
    </ol>
  </section>
  <section class="sg-time-models" aria-label="使用过的模型与占比" data-sg-model-chart>
    <h2 class="sg-time-section-title">使用过的模型</h2>
    <ul class="sg-time-model-list">
      <li class="sg-time-model"><span class="sg-time-model-name">Claude Sonnet</span><span class="sg-time-model-bar" aria-hidden="true"><span style="width:60%"></span></span><span class="sg-time-model-ratio">60%</span></li>
      <li class="sg-time-model"><span class="sg-time-model-name">GLM</span><span class="sg-time-model-bar" aria-hidden="true"><span style="width:40%"></span></span><span class="sg-time-model-ratio">40%</span></li>
    </ul>
  </section>
  ${sgTimeYears.map(({ year, days, first, count }) => `<section class="sg-time-year" data-sg-time-year="${year}">
    <div class="sg-time-year-head">
      <h2 class="sg-time-year-num">${year}</h2>
      <span class="sg-time-year-meta">${count} 条记录 · ${days.length} 天</span>
    </div>
    <ol class="sg-time">
      ${days.map(day => `<li class="sg-time-item"${day === sgTimeDays[0] ? ' data-sg-time-latest' : ''}>
        <h3 class="sg-time-when"><span class="sg-time-when-year">${year}</span><span class="sg-time-when-day">${day.date.slice(5)}</span></h3>
        ${day === sgTimeDays[0] ? '<span class="sg-time-latest">最新记录</span>' : ''}
        <div class="sg-time-card">
          <ol class="sg-time-rounds">
            ${day.entries.map((entry, index) => sgTimeRound(entry, index, day === first && index === 0)).join('')}
          </ol>
        </div>
      </li>`).join('')}
    </ol>
  </section>`).join('')}
  </div>
</main>
${foot()}`;

fs.writeFileSync(path.join(dist, 'preview-index.html'), indexPage, 'utf8');
fs.writeFileSync(path.join(dist, 'preview-post.html'), postPage, 'utf8');
const pagePage = `${head('关于本站 - Soraglass')}
<main class="sg-main sg-article-layout" data-sg-page="page">
  <header class="sg-post-banner"><h1 class="sg-post-banner-title">关于本站</h1><div class="sg-post-banner-meta"><div class="sg-post-meta-line"><span class="sg-post-meta-item is-updated">更新于 2026-12-04</span></div></div></header>
  ${readingWave}
  <article class="sg-glass sg-article sg-reading-surface"><div class="sg-article-body"><div class="sg-prose" data-sg-article><p>默认独立页正文预览。</p></div></div></article>
  <aside class="sg-aside"><div class="sg-aside-pin" data-sg-aside-pin><section class="sg-glass sg-author-card">${profile}</section><section class="sg-glass sg-toc" data-sg-toc hidden></section></div></aside>
</main>
${foot(true)}`;
fs.writeFileSync(path.join(dist, 'preview-page.html'), pagePage, 'utf8');
fs.writeFileSync(path.join(dist, 'preview-archive.html'), archivePage, 'utf8');
fs.writeFileSync(path.join(dist, 'preview-search.html'), searchPage, 'utf8');
fs.writeFileSync(path.join(dist, 'preview-friends.html'), friendsPage, 'utf8');
fs.writeFileSync(path.join(dist, 'preview-photowall.html'), photowallPage, 'utf8');
fs.writeFileSync(path.join(dist, 'preview-about.html'), aboutPage, 'utf8');
fs.writeFileSync(path.join(dist, 'preview-timeline.html'), timelinePage, 'utf8');
fs.writeFileSync(path.join(dist, 'preview-time.html'), timePage, 'utf8');
/* 碎语页（notes-stream.php）：sg_page_head 页头 + 行优先响应式卡片网格 */
const momentHead = (date, ago) => {
  const [year, month, day] = date.split('-');
  const label = `${year}年${Number(month)}月${Number(day)}日`;
  return `<div class="sg-moment-head">
        <img class="sg-moment-avatar" src="${IMG.avatar}" alt="">
        <div class="sg-moment-who"><b>Xinghuisama</b><time class="sg-moment-ago" datetime="10:00">10:00</time></div>
        <time class="sg-moment-day" datetime="${date}" aria-label="${label}" title="${label} · ${ago}"><span class="sg-moment-day-ym">${year}.${month}</span><b>${day}</b></time>
      </div>`;
};
const notesPage = `${head('碎语 - Soraglass')}
<main class="sg-main sg-main--pad" data-sg-page="notes" data-sg-notes>
  <div class="sg-page-head">
    <div class="sg-page-head-row is-centered">
      <div>
        <h1 class="sg-page-title">碎语</h1>
        <p class="sg-page-sub">短句与随想 · 想到什么写什么</p>
      </div>
    </div>
  </div>
  <div class="sg-notes-bar">
    <div class="sg-notes-tags" role="group" aria-label="按标签筛选">
      <button class="sg-notes-tag is-active" type="button" data-sg-notes-tag="">全部<span>6</span></button>
      <button class="sg-notes-tag" type="button" data-sg-notes-tag="瞎语">瞎语<span>2</span></button>
      <button class="sg-notes-tag" type="button" data-sg-notes-tag="日常">日常<span>2</span></button>
      <button class="sg-notes-tag" type="button" data-sg-notes-tag="随想">随想<span>2</span></button>
    </div>
    <div class="sg-notes-sort" role="group" aria-label="排序">
      <button class="is-active" type="button" data-sg-notes-sort="desc" aria-pressed="true">最新</button>
      <button type="button" data-sg-notes-sort="asc" aria-pressed="false">最早</button>
    </div>
  </div>

  <section class="sg-moments-section" data-sg-tl-month="all">
    <div class="sg-moments-grid" data-sg-tl-items>
    <article class="sg-moment" data-sg-tl-item data-ts="${Date.parse('2026-11-22T10:00:00+08:00') / 1000}" data-tag="瞎语">
      ${momentHead('2026-11-22', '3 天前')}
      <div class="sg-moment-bubble">把喜欢的文字留在夜里，把不确定的事交给明天。毛玻璃的呼吸频率刚刚好，再多一分就糊了。</div>
      <div class="sg-moment-media is-many" data-sg-photo-group>
        <a class="sg-photo" href="${IMG.cover}" data-sg-photo><img src="${IMG.cover}" alt=""></a>
        <a class="sg-photo" href="${IMG.cover}" data-sg-photo><img src="${IMG.cover}" alt=""></a>
        <a class="sg-photo" href="${IMG.cover}" data-sg-photo><img src="${IMG.cover}" alt=""></a>
      </div>
      <footer class="sg-moment-foot"><span class="sg-tl-tag">#瞎语</span><span class="sg-moment-loc">📍 杭州</span></footer>
    </article>
    <article class="sg-moment" data-sg-tl-item data-ts="${Date.parse('2026-11-18T10:00:00+08:00') / 1000}" data-tag="日常">
      ${momentHead('2026-11-18', '7 天前')}
      <div class="sg-moment-bubble">背景渐变标题一样流畅，毛玻璃调好了吗？</div>
      <footer class="sg-moment-foot"><span class="sg-tl-tag">#日常</span><span class="sg-moment-loc">📍 杭州</span></footer>
    </article>
    <article class="sg-moment" data-sg-tl-item data-ts="${Date.parse('2026-11-09T10:00:00+08:00') / 1000}" data-tag="随想">
      ${momentHead('2026-11-09', '16 天前')}
      <div class="sg-moment-bubble">夜里把深空色调成了 #020617，字像掉进银河。</div>
      <div class="sg-moment-media is-one" data-sg-photo-group>
        <a class="sg-photo" href="${IMG.cover}" data-sg-photo><img src="${IMG.cover}" alt=""></a>
      </div>
      <footer class="sg-moment-foot"><span class="sg-tl-tag">#随想</span><span class="sg-moment-mood">安静</span></footer>
    </article>
    <article class="sg-moment" data-sg-tl-item data-ts="${Date.parse('2026-10-27T10:00:00+08:00') / 1000}" data-tag="日常">
      ${momentHead('2026-10-27', '1 个月前')}
      <div class="sg-moment-bubble">把今天的碎语留在这里：改了行优先网格之后，卡片终于按写下的时间从左到右、从上到下出现，不再先沿着第一列往下跑。正文也重新回到舒服的阅读字号，短句不再挤成一小团。标签筛选和最早、最新切换仍然只移动真实卡片，键盘顺序与眼睛看到的顺序保持一致。至于那些还没有想好的事，就交给明天，交给下一次打开这个页面时，窗外刚好吹过的一阵风。也想把绕过的弯路和偶然捡到的好天气记下来：清晨六点的云、雨停后路边的一小块积水、夜里亮着的一扇窗。等以后再回头看，大概会发现，真正留下来的从来不是结论，而是当时认真生活过的心情。</div>
      <footer class="sg-moment-foot"><span class="sg-tl-tag">#日常</span><span class="sg-moment-loc">📍 杭州</span></footer>
    </article>
    <article class="sg-moment" data-sg-tl-item data-ts="${Date.parse('2026-10-12T10:00:00+08:00') / 1000}" data-tag="瞎语">
      ${momentHead('2026-10-12', '上个月')}
      <div class="sg-moment-bubble">云很轻，风很慢，适合把没说完的话再写一行。</div>
      <div class="sg-moment-media is-two" data-sg-photo-group>
        <a class="sg-photo" href="${IMG.cover}" data-sg-photo><img src="${IMG.cover}" alt=""></a>
        <a class="sg-photo" href="${IMG.cover}" data-sg-photo><img src="${IMG.cover}" alt=""></a>
      </div>
      <footer class="sg-moment-foot"><span class="sg-tl-tag">#瞎语</span><span class="sg-moment-mood">松弛</span></footer>
    </article>
    <article class="sg-moment" data-sg-tl-item data-ts="${Date.parse('2026-09-02T10:00:00+08:00') / 1000}" data-tag="随想">
      ${momentHead('2026-09-02', '2 个月前')}
      <div class="sg-moment-bubble">秋天适合整理桌面，也适合整理那些迟迟没有答案的念头。</div>
      <footer class="sg-moment-foot"><span class="sg-tl-tag">#随想</span><span class="sg-moment-loc">📍 杭州</span></footer>
    </article>
    </div>
  </section>
  <p class="sg-filter-empty" data-sg-notes-empty hidden>没有匹配的碎语，换个词试试。</p>
</main>
`;

/* 网址导航（page-nav.php）：分组书签盒 + 通讯录锚点栏 */
const navData = [
  { name: '算法之家', sites: [
    { name: '代码随想录', url: 'https://programmercarl.com', desc: '一套完整的刷题计划' },
    { name: '小林 coding', url: 'https://xiaolincoding.com', desc: '图解系列作者' },
    { name: 'LeetCode', url: 'https://leetcode.cn', desc: '全球经典算法题库' },
    { name: 'CodeTop', url: 'https://codetop.cc', desc: '大厂面试高频考题汇总' },
    { name: 'Can I use', url: 'https://caniuse.com', desc: '浏览器兼容性速查表' },
    { name: 'MDN', url: 'https://developer.mozilla.org', desc: 'Web 技术文档' },
    { name: 'TypeScript 手册', url: 'https://www.tslang.cn', desc: '官方中文手册' },
    { name: '正则在线测试', url: 'https://regex101.com', desc: '正则表达式调试' },
  ] },
  { name: '实用工具', sites: [
    { name: 'TinyPNG', url: 'https://tinypng.com', desc: '图片无损压缩' },
    { name: 'iLovePDF', url: 'https://www.ilovepdf.com', desc: '在线 PDF 工具箱' },
    { name: 'CloudConvert', url: 'https://cloudconvert.com', desc: '在线格式转换' },
    { name: 'iconfont', url: 'https://www.iconfont.cn', desc: '矢量图标管理平台' },
    { name: 'Excalidraw', url: 'https://excalidraw.com', desc: '手绘风白板画图' },
    { name: 'Speedtest', url: 'https://www.speedtest.cn', desc: '网速测试' },
  ] },
  { name: '观星日常', sites: [
    { name: 'Windy', url: 'https://www.windy.com', desc: '全球可视化天气预报' },
    { name: 'earth', url: 'https://earth.nullschool.net', desc: '全球风场可视化' },
    { name: 'Stellarium', url: 'https://stellarium-web.org', desc: '在线星图' },
    { name: '光污染地图', url: 'https://www.lightpollutionmap.info', desc: '观星必备' },
  ] },
];
const navCardHtml = (s) => `<a class="sg-navbox-card" data-keywords="${s.name} ${s.desc} ${s.url}" href="${s.url}" target="_blank" rel="noopener noreferrer">
      <span class="sg-navbox-icowrap"><span class="sg-navbox-fallback" aria-hidden="true">${s.name.slice(0, 1)}</span><img class="sg-navbox-ico" src="https://favicon.im/${new URL(s.url).host}?larger=true" alt="" loading="lazy" onerror="this.classList.add('is-broken')"></span>
      <span class="sg-navbox-text"><b>${s.name}</b><span>${s.desc}</span></span>
    </a>`;
const navPage = `${head('网址导航 - Soraglass', 'nav')}
<main id="sg-main" class="sg-main sg-main--pad" data-sg-page="nav">
  ${pageHead('网址导航', '收藏的网站与工具，一页打尽。', { center: true })}
  <div class="sg-navbox-wrap">
    <aside class="sg-navbox-side" data-sg-nav-side aria-label="分组锚点">
      ${navData.map((g, i) => `<a class="sg-navbox-side-link${i === 0 ? ' is-active' : ''}" href="#sg-nav-g${i}" data-sg-nav-anchor="sg-nav-g${i}"><span>${g.name}</span><i>${g.sites.length}</i></a>`).join('\n      ')}
    </aside>
    <div class="sg-navbox-main" data-sg-nav-filter>
      ${navData.map((g, i) => `<section class="sg-navbox-group" id="sg-nav-g${i}" data-sg-nav-group>
        <h2 class="sg-navbox-group-title"><i>${String(i + 1).padStart(2, '0')}</i>${g.name}<span>${g.sites.length} 站</span></h2>
        <div class="sg-navbox-grid">${g.sites.map(navCardHtml).join('')}</div>
      </section>`).join('\n      ')}
    </div>
  </div>
</main>
`;

fs.writeFileSync(path.join(dist, 'preview-notes.html'), notesPage, 'utf8');
fs.writeFileSync(path.join(dist, 'preview-nav.html'), navPage, 'utf8');
fs.writeFileSync(path.join(dist, 'preview-404.html'), notfoundPage, 'utf8');

/* ---------- P2-8 结构一致性断言（2026-11-28）----------
   预览是手写 DOM 镜像，已两次与 PHP 模板漂移（碎语日期块、壁纸双层）。
   生成后逐页断言关键选择器仍在，缺失即抛错退出：让漂移在生成阶段就失败，
   而不是等线上截图才发现。断言对象都是「曾经漂移过或改版时易丢」的结构，
   不是全量 DOM 同步。 */
const sgExpect = {
  // 断言的是 HTML 源码字面量（class 名 / 属性串），不是 CSS 选择器写法
  'preview-index.html': [
    'sg-bg-mode',
    'data-bg-mode="light"',
    'data-bg-mode="dark"',
    'sg-progress',
    'sg-front-title',
    'sg-profile-name',
    'sg-home-grid',
    'data-sg-home-feature-card',
    'sg-feature-cover-title',
    'sg-feature-published',
    'data-sg-search',
    'sg-search-panel',
    'data-sg-search-open',
  ],
  'preview-notes.html': [
    'sg-moment-head',
    'sg-moment-day-ym',
    'sg-moment-bubble',
  ],
  'preview-timeline.html': ['sg-archive-tag'],
  'preview-time.html': ['sg-time-ms-tag'],
  'preview-post.html': ['sg-prose'],
  'preview-search.html': ['sg-search-page-form', 'data-sg-page="search"', 'sg-reading-list'],
  'preview-about.html': [
    'data-sg-about-room',
    'data-sg-about-panel="about"',
    'data-sg-about-panel="work"',
    'data-sg-about-panel="life"',
    'data-sg-about-tabs',
    'data-sg-about-tab="about"',
    'data-sg-about-tab="work"',
    'data-sg-about-tab="life"',
    'data-sg-about-contact-content',
    'data-sg-about-contact-open',
    'data-sg-about-contact-close',
    'data-sg-about-contact',
    'sg-about-room-facts',
    'sg-about-room-profile',
    'sg-about-room-journal',
    'sg-about-room-notes',
    'sg-about-room-project',
    'sg-about-room-feed',
    'about-intro.jpg',
    'about-work.jpg',
    'about-life.jpg',
    'data-sg-heat',
    '创作轨迹',
  ],
  'preview-friends.html': ['sg-flink-list', 'sg-flink-shot', 'sg-flink-icon', 'data-lazy-src'],
};
for (const [sgFile, sgSelectors] of Object.entries(sgExpect)) {
  const sgHtml = fs.readFileSync(path.join(dist, sgFile), 'utf8');
  for (const sgSel of sgSelectors) {
    if (!sgHtml.includes(sgSel)) {
      throw new Error(`P2-8 预览镜像漂移：${sgFile} 缺少 ${sgSel}（与 PHP 模板对齐后再生成）`);
    }
  }
}
console.log(`✓ P2-8 结构断言通过（${Object.keys(sgExpect).length} 页关键选择器齐全）`);

console.log('✓ 已生成 dist/preview-{index,post,archive,friends,photowall,about,timeline,time,notes,nav,404}.html');
console.log('  这些文件仅供本地核对视觉，release 时会随 dist 一并清理。');
