/**
 * 可复现的浏览器交互验证（P1b，2026-11-19）。
 *
 * 不依赖 puppeteer/playwright（线上不跑 npm、避免新增重依赖），用 Node 22 内置
 * WebSocket 直连 headless Chrome 的 DevTools Protocol（CDP）。测试对象为
 * `preview.mjs` 生成的静态页（加载真实构建产物 CSS/JS，DOM 挂点与模板一致）。
 *
 * 覆盖 CUA/截图路径无法稳定验证的动态行为：
 *   1. 顶栏方向切换：顶部显示菜单 → 向下滚显示页名、菜单撤出 → 向上滚恢复菜单；
 *   2. 二者互斥，任何时刻不同框；页名存在时菜单 visibility:hidden 不进焦点树。
 *   3. 搜索面板（2026-11-29）：入口/防抖渲染/键盘选择/Enter 软导航/Esc/遮罩关闭/
 *      空结果态/移动端抽屉入口，昼夜与移动端截图留档。
 *
 * 用法：npm run build && node scripts/preview.mjs && node scripts/verify-browser.mjs
 * 退出码：全部断言通过 0，任一失败 1。可纳入 release/check 的独立步骤。
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const preview = path.join(root, 'dist/preview-index.html');

// ---- 定位 Chrome/Edge 可执行文件 ----
const CANDIDATES = [
  process.env.CHROME_BIN,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);
const chrome = CANDIDATES.find(p => { try { return fs.existsSync(p); } catch { return false; } });
if (!chrome || !fs.existsSync(preview)) {
  console.error('SKIP 浏览器验证：未找到 Chrome/Edge 或缺少 dist/preview-index.html（先跑 build + preview:static）');
  process.exit(0); // 环境缺依赖时跳过而非阻断，保证 check/release 在任意机器可用
}

// ---- 内置静态服务器：file:// 下 type=module 会被 CORS 拦截，必须走 http ----
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const parsed = new URL(req.url, 'http://x');
  /* 搜索端点 mock（2026-11-29）：与 lib/search.php 的 JSON 契约同形，
     让面板防抖/渲染/键盘导航在静态预览上可复现验证 */
  if (parsed.searchParams.has('sg-search')) {
    const kw = parsed.searchParams.get('sg-search') || '';
    const pool = [
      { title: '把毛玻璃调成呼吸的频率', url: '/archives/901/', type: 'post', date: '2026.11.20', excerpt: '……毛玻璃的采样根锁死后，玻璃质感只剩一层半透明底在硬撑……' },
      { title: '玻璃质感的昼夜两档', url: '/archives/902/', type: 'post', date: '2026.11.17', excerpt: '……夜间抽屉的玻璃配方：墨底 .78 + blur 18……' },
      { title: '关于本站', url: '/about.html', type: 'page', date: '2026.10.02', excerpt: '……空璃是一块会呼吸的玻璃，记录技术与生活……' },
    ];
    const items = kw.includes('玻璃') ? pool : [];
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, items, more: items.length > 0 }));
    return;
  }
  const urlPath = decodeURIComponent(parsed.pathname);
  const rel = urlPath === '/' ? '/preview-index.html' : urlPath;
  const file = path.join(root, 'dist', path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(path.join(root, 'dist'))) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) {
      /* 无扩展名的路由（/archives/901/、/search/…）回落首页镜像：
         PJAX 换页校验需要同源、同 [data-sg-style]、带 #sg-main 的合法 HTML */
      if (!path.extname(urlPath)) {
        fs.readFile(path.join(root, 'dist/preview-index.html'), (e2, home) => {
          if (e2) { res.writeHead(404).end(); return; }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(home);
        });
        return;
      }
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  });
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const httpPort = server.address().port;

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-verify-chrome-'));
const portFile = path.join(userDataDir, 'DevToolsActivePort');
const child = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  `--remote-debugging-port=0`, `--user-data-dir=${userDataDir}`,
  '--window-size=1280,900', 'about:blank',
], { stdio: 'ignore' });

let ws;
const cleanup = () => {
  try { ws?.close(); } catch { /* noop */ }
  try { child.kill('SIGKILL'); } catch { /* noop */ }
  try { server.close(); } catch { /* noop */ }
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* noop */ }
};
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitForPort() {
  for (let i = 0; i < 100; i++) {
    if (fs.existsSync(portFile)) {
      const lines = fs.readFileSync(portFile, 'utf8').split('\n');
      const port = Number(lines[0]);
      const pathPart = lines[1] || '/devtools/browser';
      if (port) return { wsUrl: `ws://127.0.0.1:${port}${pathPart}` };
    }
    if (child.exitCode !== null) throw new Error('Chrome 启动失败');
    await sleep(100);
  }
  throw new Error('等待 DevToolsActivePort 超时');
}

// ---- 极简 CDP 客户端 ----
let msgId = 0;
const pending = new Map();
function send(method, params = {}, sessionId) {
  const id = ++msgId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}

async function main() {
  const { wsUrl } = await waitForPort();
  ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = err => reject(new Error(`WebSocket 连接失败: ${err.message || err}`));
  });
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message}`)); else resolve(msg.result);
    }
  };

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  const pageUrl = `http://127.0.0.1:${httpPort}/preview-index.html`;
  await send('Page.navigate', { url: pageUrl }, sessionId);
  // 等页面脚本执行完（load + 一点缓冲）
  await sleep(900);

  const evalJs = async expression => {
    const r = await send('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true,
    }, sessionId);
    if (r.exceptionDetails) throw new Error(`页面脚本异常: ${r.exceptionDetails.text}`);
    return r.result.value;
  };

  const snapshot = () => evalJs(`(() => {
    const nav = document.querySelector('.sg-nav');
    const page = document.querySelector('.sg-nav-page');
    const links = document.querySelector('.sg-nav-links');
    const cs = el => {
      if (!el) return null;
      const s = getComputedStyle(el);
      return { opacity: s.opacity, visibility: s.visibility, display: s.display };
    };
    return {
      y: window.scrollY,
      docH: document.documentElement.scrollHeight,
      navClass: nav ? nav.className : '',
      pageHidden: page ? page.hasAttribute('hidden') : null,
      page: cs(page),
      links: cs(links),
    };
  })()`);

  const results = [];
  const check = (name, cond, detail) => {
    results.push({ name, ok: !!cond, detail });
  };

  // 1) 顶部初始态：菜单可见，页名隐藏（hidden 尚未移除或 visibility:hidden）
  const top = await snapshot();
  check('页面可滚动（内容足够长）', top.docH > 1200, `docH=${top.docH}`);
  check('页名已由 JS 填充（hidden 移除）', top.pageHidden === false, `pageHidden=${top.pageHidden}`);
  check('顶部：菜单可见', top.links?.visibility === 'visible' && Number(top.links?.opacity) > 0.9, JSON.stringify(top.links));
  check('顶部：页名隐藏', top.page?.visibility === 'hidden' || Number(top.page?.opacity) < 0.1, JSON.stringify(top.page));

  // 2) 向下滚：触发 is-hidden，页名出现、菜单撤出
  await evalJs('window.scrollTo(0, 600)');
  await sleep(250);
  await evalJs('window.scrollTo(0, 900)');
  await sleep(250);
  const down = await snapshot();
  check('下滑：nav 进入 is-hidden', /is-hidden/.test(down.navClass), `class=${down.navClass}`);
  check('下滑：页名可见', down.page?.visibility === 'visible' && Number(down.page?.opacity) > 0.9, JSON.stringify(down.page));
  check('下滑：菜单撤出（visibility:hidden 不进焦点树）', down.links?.visibility === 'hidden', JSON.stringify(down.links));
  check('下滑：页名与菜单互斥不同框', !(
    down.page?.visibility === 'visible' && down.links?.visibility === 'visible'
  ), `page=${down.page?.visibility} links=${down.links?.visibility}`);

  // 3) 向上滚：移除 is-hidden，菜单恢复、页名隐藏
  await evalJs('window.scrollTo(0, 400)');
  await sleep(250);
  const up = await snapshot();
  check('上滑：nav 退出 is-hidden', !/is-hidden/.test(up.navClass), `class=${up.navClass}`);
  check('上滑：菜单恢复可见', up.links?.visibility === 'visible', JSON.stringify(up.links));
  check('上滑：页名重新隐藏', up.page?.visibility === 'hidden', JSON.stringify(up.page));

  // ---------- 搜索面板（2026-11-29）----------
  const shotDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-search-shots-'));
  const shot = async name => {
    const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
    const file = path.join(shotDir, `${name}.png`);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`SHOT  ${file}`);
  };
  const searchState = () => evalJs(`(() => {
    const d = document.querySelector('[data-sg-search]');
    const input = document.querySelector('[data-sg-search-input]');
    const list = document.querySelector('[data-sg-search-list]');
    const status = document.querySelector('[data-sg-search-status]');
    return {
      open: d?.open ?? false,
      focused: document.activeElement === input,
      options: list ? list.querySelectorAll('[role="option"]').length : 0,
      marks: list ? list.querySelectorAll('mark').length : 0,
      listHidden: list?.hidden ?? null,
      expanded: input?.getAttribute('aria-expanded'),
      activeDesc: input?.getAttribute('aria-activedescendant'),
      activeOption: list?.querySelector('.is-active')?.id ?? null,
      status: status?.textContent ?? '',
      allHref: document.querySelector('[data-sg-search-all]')?.getAttribute('href'),
      path: location.pathname,
    };
  })()`);
  const typeKw = async kw => {
    await evalJs(`(() => { const i = document.querySelector('[data-sg-search-input]'); i.value = ${JSON.stringify(kw)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(450);
  };

  await evalJs('window.scrollTo(0, 0)');
  await sleep(250);
  await evalJs(`document.querySelector('.sg-nav-search').click()`);
  await sleep(150);
  let s = await searchState();
  check('搜索：顶栏入口打开 dialog 且焦点在输入框', s.open && s.focused, JSON.stringify(s));

  await typeKw('玻璃');
  s = await searchState();
  check('搜索：防抖后渲染 3 条命中', s.options === 3, JSON.stringify(s));
  check('搜索：命中词 <mark> 高亮', s.marks >= 3, `marks=${s.marks}`);
  check('搜索：combobox 展开态同步', s.expanded === 'true' && s.listHidden === false, JSON.stringify(s));
  check('搜索：查看全部链接指向结果页', s.allHref === '/search/' + encodeURIComponent('玻璃'), `href=${s.allHref}`);
  await shot('desktop-dark-results');

  await evalJs(`document.querySelector('[data-sg-search-input]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`);
  s = await searchState();
  check('搜索：ArrowDown 选中首项（aria-activedescendant）', s.activeDesc === 'sg-search-opt-0' && s.activeOption === 'sg-search-opt-0', JSON.stringify(s));

  // Enter 打开选中项：面板关闭 + PJAX 软换页，dialog 节点常驻
  await evalJs(`document.querySelector('[data-sg-search-input]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
  await sleep(1200);
  s = await searchState();
  check('搜索：Enter 关闭面板并软导航到目标页', !s.open && s.path === '/archives/901/', JSON.stringify(s));
  check('搜索：PJAX 换页后 dialog 仍常驻', await evalJs(`!!document.querySelector('[data-sg-search]')`), '');

  // Ctrl+K 再开（document 级监听，换页后仍有效）
  await evalJs(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))`);
  await sleep(150);
  s = await searchState();
  check('搜索：换页后 Ctrl+K 仍可打开', s.open && s.focused, JSON.stringify(s));

  // Esc：可信按键事件走原生 cancel/close
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }, sessionId);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }, sessionId);
  await sleep(200);
  s = await searchState();
  check('搜索：Esc 原生关闭', !s.open, JSON.stringify(s));

  // 空结果态
  await evalJs(`document.querySelector('.sg-nav-search').click()`);
  await typeKw('zzz无匹配');
  s = await searchState();
  check('搜索：空结果出状态文案并隐藏列表', s.options === 0 && s.listHidden === true && s.status.includes('没有匹配'), JSON.stringify(s));

  // 点击遮罩关闭（全屏 scrim 的 target===dialog 判定，可信鼠标事件）
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 8, y: 8, button: 'left', clickCount: 1 }, sessionId);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 8, y: 8, button: 'left', clickCount: 1 }, sessionId);
  await sleep(250);
  s = await searchState();
  check('搜索：点击遮罩轻 dismiss 关闭', !s.open, JSON.stringify(s));

  // 日间档截图
  await evalJs(`document.documentElement.classList.remove('dark')`);
  await evalJs(`document.querySelector('.sg-nav-search').click()`);
  await typeKw('玻璃');
  await shot('desktop-light-results');
  await evalJs(`document.querySelector('[data-sg-search-close]').click()`);
  await evalJs(`document.documentElement.classList.add('dark')`);

  // 首页阅读入口与方案定义的窄视口回归（静态 DOM 与首页模板同构）。
  const sectionState = await evalJs(`(() => {
    const cta = document.querySelector('[data-sg-front-read]');
    const featured = document.querySelector('#sg-home-content');
    const lyric = document.querySelector('[data-sg-lyric-bar]');
    const categories = document.querySelector('.sg-home-cates');
    return {
      ctaText: cta?.textContent.trim() ?? '',
      ctaTarget: cta?.getAttribute('href') ?? '',
      labelledBy: featured?.getAttribute('aria-labelledby') ?? '',
      titleId: featured?.querySelector('h2')?.id ?? '',
      featuredBeforeLyric: !!featured && !!lyric && !!(featured.compareDocumentPosition(lyric) & Node.DOCUMENT_POSITION_FOLLOWING),
      lyricBeforeCategories: !!lyric && !!categories && !!(lyric.compareDocumentPosition(categories) & Node.DOCUMENT_POSITION_FOLLOWING),
    };
  })()`);
  check('首页 CTA 文案与锚点指向精选文章', sectionState.ctaText === '浏览精选文章' && sectionState.ctaTarget === '#sg-home-content', JSON.stringify(sectionState));
  check('精选文章区由可见标题命名', sectionState.labelledBy !== '' && sectionState.labelledBy === sectionState.titleId, JSON.stringify(sectionState));
  check('精选文章 → 歌词 → 分类的阅读顺序', sectionState.featuredBeforeLyric && sectionState.lyricBeforeCategories, JSON.stringify(sectionState));

  for (const width of [360, 390, 430, 768, 1024]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: width <= 430 ? 2 : 1, mobile: width <= 430 }, sessionId);
    await sleep(120);
    const responsive = await evalJs(`(() => ({ width: window.innerWidth, documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth }))()`);
    check(`首页 ${width}px 视口无横向溢出`, responsive.width === width && Math.max(responsive.documentWidth, responsive.bodyWidth) <= width + 1, JSON.stringify(responsive));
  }
  await send('Emulation.clearDeviceMetricsOverride', {}, sessionId);

  // 移动端：顶栏隐藏，抽屉入口打开面板
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
  await sleep(300);
  check('搜索：移动端顶栏隐藏', await evalJs(`getComputedStyle(document.querySelector('.sg-nav')).display === 'none'`), '');
  await evalJs(`document.querySelector('[data-sg-sheet-open]').click()`);
  await sleep(250);
  await evalJs(`document.querySelector('.sg-sheet [data-sg-search-open]').click()`);
  await sleep(200);
  s = await searchState();
  check('搜索：移动端抽屉入口打开面板', s.open && s.focused, JSON.stringify(s));
  await typeKw('玻璃');
  await shot('mobile-dark-results');
  await send('Emulation.clearDeviceMetricsOverride', {}, sessionId);

  // 输出
  let failed = 0;
  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : '  -> ' + r.detail}`);
    if (!r.ok) failed++;
  }
  console.log(`\n浏览器交互验证：${results.length - failed}/${results.length} 通过`);
  if (failed) process.exitCode = 1;
}

main().catch(err => {
  console.error('浏览器验证异常:', err.message);
  process.exitCode = 1;
}).finally(() => {
  // 给 CDP 关闭留一帧，然后清理
  setTimeout(() => { cleanup(); }, 100);
});
