/**
 * 可复现的浏览器交互验证（P1b，2026-11-19）。
 *
 * 不依赖 puppeteer/playwright（线上不跑 npm、避免新增重依赖），用 Node 22 内置
 * WebSocket 直连 headless Chrome 的 DevTools Protocol（CDP）。测试对象为
 * `preview.mjs` 生成的静态页（加载真实构建产物 CSS/JS，DOM 挂点与模板一致）。
 *
 * 覆盖 CUA/截图路径无法稳定验证的动态行为：
 *   1. 主导航常驻：普通滚动不隐藏链接，仅切换 is-scrolled 纸面字色，回到 16px 内复位；
 *      页名兼容挂点保持隐藏，不再作为滚动菜单替身（FR-002）。
 *   2. 固定移动顶栏替代竖条，菜单按钮在窄屏出现（FR-005）。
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
  '--no-first-run', '--no-default-browser-check',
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

  const key = async value => {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: value, code: value, windowsVirtualKeyCode: value === 'Tab' ? 9 : 27 }, sessionId);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: value, code: value, windowsVirtualKeyCode: value === 'Tab' ? 9 : 27 }, sessionId);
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
    const controls = [...(links?.querySelectorAll(':scope > a, :scope > [data-sg-nav-group] > button') || [])];
    const linksClickable = controls.length > 0 && controls.every(el => {
      const rect = el.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && hit && el.contains(hit);
    });
    return {
      disclosure: [...(links?.querySelectorAll('[data-sg-nav-group]') || [])].map(group => ({
        expanded: group.querySelector('.sg-nav-group-btn')?.getAttribute('aria-expanded'),
        visible: group.querySelector('.sg-nav-group-menu')?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) ?? false,
      })),
      y: window.scrollY,
      docH: document.documentElement.scrollHeight,
      navClass: nav ? nav.className : '',
      pageHidden: page ? page.hasAttribute('hidden') : null,
      page: cs(page),
      links: cs(links),
      linksClickable,
    };
  })()`);

  const results = [];
  const check = (name, cond, detail) => {
    results.push({ name, ok: !!cond, detail });
  };

  // 1) 顶部初始态：主导航常驻可见，页名节点仅作兼容挂点保持隐藏（FR-002）
  const top = await snapshot();
  check('分组菜单初始折叠且ARIA同步', top.disclosure.every(item => item.expanded === 'false' && !item.visible), JSON.stringify(top.disclosure));
  const groupRect = await evalJs(`(() => { const r=document.querySelector('[data-sg-nav-group]').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...groupRect }, sessionId);
  let disclosure = await evalJs(`(async () => {
    const group = document.querySelector('[data-sg-nav-group]');
    const button = group.querySelector('.sg-nav-group-btn'), menu = group.querySelector('.sg-nav-group-menu');
    await Promise.allSettled(menu.getAnimations().map(animation => animation.finished));
    return { expanded: button.getAttribute('aria-expanded'), visible: menu.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) };
  })()`);
  check('分组菜单悬停展开时ARIA为true', disclosure.expanded === 'true' && disclosure.visible, JSON.stringify(disclosure));
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1200, y: 700 }, sessionId);
  await sleep(100);
  disclosure = await evalJs(`(() => { const g=document.querySelector('[data-sg-nav-group]'),b=g.querySelector('.sg-nav-group-btn'),m=g.querySelector('.sg-nav-group-menu'); return {expanded:b.getAttribute('aria-expanded'), visible:m.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})}; })()`);
  check('分组菜单移出后收起', disclosure.expanded === 'false' && !disclosure.visible, JSON.stringify(disclosure));
  await evalJs(`document.querySelector('[data-sg-nav-group] .sg-nav-group-btn').focus()`);
  await sleep(350);
  disclosure = await evalJs(`(() => { const g=document.querySelector('[data-sg-nav-group]'),b=g.querySelector('.sg-nav-group-btn'),m=g.querySelector('.sg-nav-group-menu'); return {expanded:b.getAttribute('aria-expanded'), visible:m.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})}; })()`);
  check('分组按钮键盘聚焦展开且ARIA为true', disclosure.expanded === 'true' && disclosure.visible, JSON.stringify(disclosure));
  await key('Escape');
  disclosure = await evalJs(`(() => { const g=document.querySelector('[data-sg-nav-group]'),b=g.querySelector('.sg-nav-group-btn'),m=g.querySelector('.sg-nav-group-menu'); return {expanded:b.getAttribute('aria-expanded'), visible:m.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}), focused:document.activeElement===b}; })()`);
  check('分组Escape收起并保留触发器焦点', disclosure.expanded === 'false' && !disclosure.visible && disclosure.focused, JSON.stringify(disclosure));
  await evalJs(`document.activeElement.blur(); document.querySelector('[data-sg-nav-group] .sg-nav-group-btn').focus()`);
  await sleep(350);
  await key('Tab');
  disclosure = await evalJs(`(() => { const g=document.querySelector('[data-sg-nav-group]'),b=g.querySelector('.sg-nav-group-btn'),m=g.querySelector('.sg-nav-group-menu'); return {expanded:b.getAttribute('aria-expanded'), visible:m.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}), focused:document.activeElement===m.querySelector('a')}; })()`);
  check('分组Tab进入首条子链接', disclosure.expanded === 'true' && disclosure.visible && disclosure.focused, JSON.stringify(disclosure));
  await key('Escape');
  await sleep(350);
  disclosure = await evalJs(`(() => { const g=document.querySelector('[data-sg-nav-group]'),b=g.querySelector('.sg-nav-group-btn'),m=g.querySelector('.sg-nav-group-menu'); return {expanded:b.getAttribute('aria-expanded'), visible:m.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}), focused:document.activeElement===b}; })()`);
  check('子链接Escape回焦后菜单保持关闭', disclosure.expanded === 'false' && !disclosure.visible && disclosure.focused, JSON.stringify(disclosure));
  await evalJs(`document.activeElement.blur()`);
  check('页面可滚动（内容足够长）', top.docH > 1200, `docH=${top.docH}`);
  check('页名兼容挂点保持隐藏', top.pageHidden === true, `pageHidden=${top.pageHidden}`);
  check('顶部：菜单可见', top.links?.visibility === 'visible' && Number(top.links?.opacity) > 0.9, JSON.stringify(top.links));
  check('顶部：页名不显示', top.page?.display === 'none' || top.page?.visibility === 'hidden', JSON.stringify(top.page));

  // 2) 向下滚：导航不隐藏，仅切换 is-scrolled 纸面字色（FR-002/FR-003）
  await evalJs('window.scrollTo(0, 600)');
  await sleep(250);
  await evalJs('window.scrollTo(0, 900)');
  await sleep(250);
  const down = await snapshot();
  check('下滑：导航不隐藏', !/is-hidden/.test(down.navClass), `class=${down.navClass}`);
  check('下滑：进入 is-scrolled 纸面字色', /is-scrolled/.test(down.navClass), `class=${down.navClass}`);
  check('下滑：菜单仍可点击可见', down.links?.display !== 'none' && down.links?.visibility === 'visible' && down.linksClickable, JSON.stringify(down));
  check('下滑：页名仍不显示', down.page?.display === 'none' || down.page?.visibility === 'hidden', JSON.stringify(down.page));

  // 3) 向上滚：保持可见，中部维持 is-scrolled
  await evalJs('window.scrollTo(0, 400)');
  await sleep(250);
  const up = await snapshot();
  check('上滑：导航保持可见', !/is-hidden/.test(up.navClass) && up.links?.visibility === 'visible', `class=${up.navClass}`);

  // 4) 回到 16px 以内：边界位置而非只有 y=0 才复位（FR-002）
  await evalJs('window.scrollTo(0, 16)');
  await sleep(250);
  const reset = await snapshot();
  check('顶部复位：退出 is-scrolled', !/is-scrolled/.test(reset.navClass), `class=${reset.navClass}`);
  check('顶部复位：页名仍不显示', reset.page?.display === 'none' || reset.page?.visibility === 'hidden', JSON.stringify(reset.page));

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

  const setTheme = async dark => {
    await evalJs(`(async () => {
      localStorage.setItem('sg-theme', ${JSON.stringify(dark ? 'dark' : 'light')});
      document.documentElement.classList.toggle('dark', ${dark});
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    })()`);
    assert.equal(await evalJs(`getComputedStyle(document.documentElement).colorScheme`), dark ? 'dark' : 'light', 'Screenshot theme must match its label');
  };
  const sideToggle = '.sg-rightside [data-sg-theme-toggle]';
  const themeState = () => evalJs(`(() => {
    const root = document.documentElement;
    return {
      mode: getComputedStyle(root).colorScheme,
      saved: localStorage.getItem('sg-theme'),
      wallpapers: [...document.querySelectorAll('[data-bg-mode]')]
        .filter(el => getComputedStyle(el).visibility === 'visible' && getComputedStyle(el).opacity === '1')
        .map(el => el.dataset.bgMode),
      clean: !root.classList.contains('sg-theme-transition') && !document.querySelector('.sg-theme-flight')
        && !root.style.getPropertyValue('--sg-flight-limit')
        && ![...root.classList].some(c => c.startsWith('sg-theme-transition--')),
    };
  })()`);
  const checkTheme = async (name, mode) => {
    const state = await themeState();
    check(name, state.mode === mode && state.saved === mode && state.wallpapers.join() === mode && state.clean, JSON.stringify(state));
  };
  const meteorLayout = `(() => {
    const bounds = document.querySelector('.sg-front-title').getBoundingClientRect();
    return [bounds.x, bounds.y, bounds.width, bounds.height, scrollX, scrollY];
  })()`;
  const checkMeteor = async (to, selector, whileErasing = false) => {
    const before = await evalJs(meteorLayout);
    const direction = await evalJs(`(async () => {
      const root = document.documentElement;
      const button = document.querySelector(${JSON.stringify(selector)});
      if (${whileErasing}) {
        const deadline = performance.now() + 10000;
        while (!document.querySelector('.sg-front-char.is-leaving') && performance.now() < deadline) {
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
      }
      const pendingErasure = !!document.querySelector('.sg-front-char.is-leaving');
      const caption = document.querySelector('.sg-front-type-text').textContent;
      const start = document.startViewTransition;
      let transition, calls = 0;
      document.startViewTransition = function (update) {
        calls++;
        return transition = start.call(this, update);
      };
      try {
        button.click();
        button.click();
        await transition.ready;
        const names = ['sg-meteor-progress', 'sg-meteor-flight', 'sg-meteor-trail', 'sg-meteor-reveal',
          'sg-meteor-exposure', 'sg-meteor-bloom', 'sg-meteor-companion'];
        const animations = document.getAnimations().filter(a => names.includes(a.animationName));
        const mainAnimations = animations.filter(a => a.animationName !== 'sg-meteor-companion');
        const companionAnimations = animations.filter(a => a.animationName === 'sg-meteor-companion');
        const companions = [...document.querySelectorAll('.sg-theme-meteor--companion')];
        const companionNames = companions.map(element => getComputedStyle(element).viewTransitionName);
        // View Transition 快照就绪后，动画仍可能在等待合成提交。
        await Promise.all(animations.map(a => a.ready));
        const durations = mainAnimations.map(a => a.effect.getTiming().duration);
        const delays = mainAnimations.map(a => a.effect.getTiming().delay);
        const startTimes = mainAnimations.map(a => a.startTime);
        const companionTimings = companionAnimations.map(a => ({
          duration: a.effect.getTiming().duration,
          delay: a.effect.getTiming().delay,
        })).sort((a, b) => a.delay - b.delay);
        window.sgMeteorTest = { transition, animations };
        const source = document.querySelector('.sg-theme-meteor');
        const core = source?.querySelector('.sg-theme-meteor-core');
        if (!core || companions.length !== companionAnimations.length || new Set(companionNames).size !== companions.length) {
          return { available: false, calls, count: animations.length, companionCount: companions.length };
        }
        for (const a of animations) a.pause();
        await Promise.all(animations.map(animation => animation.ready));
        const sourceRect = source.getBoundingClientRect();
        const coreRect = core.getBoundingClientRect();
        const trail = getComputedStyle(root, '::view-transition-new(sg-theme-trail)');
        const trailWidth = parseFloat(trail.width);
        const path = document.querySelector('#sg-meteor-path');
        const pathStart = path.getPointAtLength(0).matrixTransform(path.getScreenCTM());
        const pathEnd = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM());
        const titleText = document.createRange();
        titleText.selectNodeContents(document.querySelector('.sg-front-title'));
        const title = titleText.getBoundingClientRect();
        const titleClearance = title.top - (pathEnd.y + (pathStart.y - pathEnd.y) * (title.left - pathEnd.x) / (pathStart.x - pathEnd.x));
        const seek = progress => {
          for (const animation of animations) animation.currentTime = durations[0] * progress;
        };
        const sample = progress => {
          seek(progress);
          const meteor = getComputedStyle(root, '::view-transition-new(sg-theme-meteor)');
          const transform = new DOMMatrixReadOnly(meteor.transform === 'none' ? undefined : meteor.transform);
          const layoutX = parseFloat(meteor.left), layoutY = parseFloat(meteor.top);
          const [originX, originY] = meteor.transformOrigin.split(' ').map(Number.parseFloat);
          // 长条快照的前端是星核，以源星核的真实中心换算捕获后的锚点。
          const anchorX = (coreRect.left - sourceRect.left + coreRect.width / 2) * parseFloat(meteor.width) / sourceRect.width;
          const anchorY = (coreRect.top - sourceRect.top + coreRect.height / 2) * parseFloat(meteor.height) / sourceRect.height;
          const fraction = parseFloat(trail.maskImage.match(/^linear-gradient[(][^%]*?([0-9.]+)%/)?.[1]) / 100;
          return {
            centerX: layoutX + originX + transform.m11 * (anchorX - originX) + transform.m21 * (anchorY - originY) + transform.m41,
            centerY: layoutY + originY + transform.m12 * (anchorX - originX) + transform.m22 * (anchorY - originY) + transform.m42,
            angle: Math.atan2(transform.m12, transform.m11),
            opacity: Number(meteor.opacity),
            wakeX: pathEnd.x + (pathStart.x - pathEnd.x) * fraction,
            wakeY: pathEnd.y + (pathStart.y - pathEnd.y) * fraction,
            scale: Math.hypot(transform.m11, transform.m12) };
        };
        const companionsAt = progress => {
          seek(progress);
          return companionNames.map(name => {
            const style = getComputedStyle(root, '::view-transition-new(' + name + ')');
            return { left: parseFloat(style.left), top: parseFloat(style.top), opacity: Number(style.opacity) };
          });
        };
        const from = sample(.15), early = sample(.30), approach = sample(.40), middle = sample(.55);
        const meteor = getComputedStyle(root, '::view-transition-new(sg-theme-meteor)');
        const captureRatio = parseFloat(meteor.width) / parseFloat(meteor.height);
        const sourceRatio = sourceRect.width / sourceRect.height;
        const tail = source.querySelector('.sg-theme-meteor-tail path');
        const tailLength = tail.getBoundingClientRect().width;
        const routes = [.15, .25, .35, .45, .50, .55, .65, .72, .78].map(progress => {
          const point = sample(progress);
          return Math.hypot(point.centerX - point.wakeX, point.centerY - point.wakeY);
        });
        const oldPage = getComputedStyle(root, '::view-transition-old(root)');
        const reveal = progress => {
          sample(progress);
          const snapshot = getComputedStyle(root, '::view-transition-new(root)');
          const mask = snapshot.maskImage;
          const geometry = mask.split(',')[0].match(/-?[0-9.]+(?:%|px)/g) ?? [];
          const [radiusX, radiusY, centerX = 50, centerY = 50] = geometry.map((value, index) => value.endsWith('%')
            ? parseFloat(value) : parseFloat(value) / (index % 2 ? innerHeight : innerWidth) * 100);
          const covers = Math.hypot(Math.max(centerX, 100 - centerX) / radiusX,
            Math.max(centerY, 100 - centerY) / radiusY) <= .4;
          return { radiusX, radiusY, centerX, centerY, covers, opacity: Number(snapshot.opacity),
            stationary: snapshot.transform === 'none' && oldPage.transform === 'none',
            exposure: oldPage.filter,
            soft: mask.startsWith('radial-gradient(') && mask.includes(' 40%') && mask.includes(' 68%')
              && mask.includes(' 0) 100%') && snapshot.clipPath === 'none',
            trail: Number(getComputedStyle(root, '::view-transition-new(sg-theme-trail)').opacity),
            meteor: Number(getComputedStyle(root, '::view-transition-new(sg-theme-meteor)').opacity) };
        };
        const revealRoutes = [.2, .35, .5, .7].map(progress => {
          const point = sample(progress);
          const sky = reveal(progress);
          return Math.hypot(point.centerX - sky.centerX / 100 * innerWidth,
            point.centerY - sky.centerY / 100 * innerHeight);
        });
        const bloomAt = progress => {
          if (!document.querySelector('.sg-theme-glow')) return null;
          const point = sample(progress);
          const style = getComputedStyle(root, '::view-transition-new(sg-theme-glow)');
          const matrix = new DOMMatrixReadOnly(style.transform);
          const [originX, originY] = style.transformOrigin.split(' ').map(Number.parseFloat);
          const width = parseFloat(style.width), height = parseFloat(style.height);
          const centerX = parseFloat(style.left) + originX + matrix.m11 * (width / 2 - originX)
            + matrix.m21 * (height / 2 - originY) + matrix.m41;
          const centerY = parseFloat(style.top) + originY + matrix.m12 * (width / 2 - originX)
            + matrix.m22 * (height / 2 - originY) + matrix.m42;
          return { opacity: Number(style.opacity),
            scaleX: Math.hypot(matrix.m11, matrix.m12), scaleY: Math.hypot(matrix.m21, matrix.m22),
            centerDistance: Math.hypot(centerX - point.centerX, centerY - point.centerY) };
        };
        const firstLight = reveal(.1);
        const crossingBloom = bloomAt(.55), lateBloom = bloomAt(.7);
        const lateCore = sample(.7).opacity;
        const earlyCompanions = companionsAt(.15), crossingCompanions = companionsAt(.5), lateCompanions = companionsAt(.875);
        const initial = reveal(0), startSky = reveal(.35), crossing = reveal(.50), opening = reveal(.70);
        const opened = reveal(.85), ended = reveal(1);
        const endingCompanions = companionsAt(1);
        sample(.5);
        button.click();
        const overlay = document.querySelector('.sg-theme-flight');
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return { available: true, calls, count: animations.length, companionCount: companions.length, caption, pendingErasure,
          titleClearance,
          dx: middle.centerX - from.centerX, dy: middle.centerY - from.centerY,
          earlyDistance: Math.hypot(early.centerX - from.centerX, early.centerY - from.centerY),
          lateDistance: Math.hypot(middle.centerX - approach.centerX, middle.centerY - approach.centerY),
          scaleGain: middle.scale / from.scale, routes, revealRoutes, crossingBloom, lateBloom, lateCore,
          opacity: middle.opacity, angle: middle.angle, sourceRatio, captureRatio, coreSize: coreRect.width,
          companionSizes: companions.map(el => ({ width: el.getBoundingClientRect().width,
            core: el.querySelector('.sg-theme-meteor-core').getBoundingClientRect().width })),
          tailSize: tailLength,
          glow: getComputedStyle(root).getPropertyValue('--sg-flight-glow').trim(),
          durations, delays, startTimes, companionTimings,
          earlyCompanions, crossingCompanions, lateCompanions, endingCompanions, initial, firstLight, startSky, crossing, opening, opened, ended,
          ariaHidden: overlay.getAttribute('aria-hidden'), pointerEvents: getComputedStyle(overlay).pointerEvents,
          transitionPointerEvents: getComputedStyle(root, '::view-transition').pointerEvents,
          viewport: { width: innerWidth, height: innerHeight, clientWidth: root.clientWidth,
            clientHeight: root.clientHeight, scrollHeight: root.scrollHeight,
            overlayWidth: overlay.getBoundingClientRect().width, trailWidth } };
      } finally { delete document.startViewTransition; }
    })()`);
    const during = await evalJs(meteorLayout);
    if (whileErasing) check('逐字退场中的副标题确实进入昼夜转场', direction.available && direction.pendingErasure, JSON.stringify(direction.caption));
    check('主流星加速向左下贴近镜头，忽略连点', direction.available && direction.calls === 1 && direction.count === 10
      && direction.companionCount === 4
      && direction.dx < 0 && direction.dy > 0 && direction.lateDistance > direction.earlyDistance * 1.25
      && direction.scaleGain > 1.5 && direction.crossing.trail > .5 && direction.opacity > .6, JSON.stringify(direction));
    check('主星整条航线与首页站名保留间距', direction.available && direction.titleClearance >= 8,
      JSON.stringify({ clearance: direction.titleClearance }));
    check('四颗伴星依次入画，主星淡出后仍有一颗伴星收尾', direction.available
      && direction.companionTimings.map(timing => timing.delay).join() === '60,280,520,780'
      && direction.companionTimings.map(timing => timing.duration).join() === '1280,1160,1080,1120'
      && direction.companionTimings.every(timing => timing.delay + timing.duration < 2000)
      && direction.earlyCompanions.filter(star => star.opacity > .2).length === 1
      && direction.lateCompanions.filter(star => star.opacity > .2).length === 1
      && direction.endingCompanions.every(star => star.opacity === 0), JSON.stringify(direction.companionTimings));
    check('半程时四颗伴星在画面中分开，亮度与尺寸低于主星', direction.available
      && direction.crossingCompanions.length === 4
      && direction.crossingCompanions.every((star, index, stars) => star.opacity > .25 && star.opacity < direction.opacity
        && star.left > 0 && star.left < direction.viewport.width && star.top > 0 && star.top < direction.viewport.height
        && stars.slice(0, index).every(other => Math.hypot(star.left - other.left, star.top - other.top) > 24))
      && direction.companionSizes.every(size => size.width < direction.tailSize && size.core >= 4 && size.core <= 5),
      JSON.stringify(direction.crossingCompanions));
    check('远景伴星的尾迹小于相邻中景伴星', direction.available
      && direction.companionSizes[0].width < direction.companionSizes[1].width
      && direction.companionSizes[2].width < direction.companionSizes[3].width, JSON.stringify(direction.companionSizes));
    check('星核与渐细长尾使用完整快照，桌面与手机尺寸合适', direction.available
      && Math.abs(direction.captureRatio - direction.sourceRatio) < .02 && direction.coreSize >= 6 && direction.coreSize <= 10
      && (direction.viewport.width <= 640 ? direction.tailSize >= 128 && direction.tailSize <= 180
        : direction.tailSize >= 260 && direction.tailSize <= 410), JSON.stringify(direction));
    check('流星尾迹朝右上，入夜冰青、天明浅金', direction.available
      && Math.cos(direction.angle) > 0 && Math.sin(direction.angle) < 0
      && direction.glow === (to === 'dark' ? '#b8e4f5' : '#f2d394'), JSON.stringify(direction));
    check('星核与渐隐余光沿同一航线同步加速', direction.available
      && direction.routes.every(distance => Number.isFinite(distance) && distance <= 1), JSON.stringify(direction.routes));
    check('新景展开位置始终跟随主星经过的位置', direction.available
      && direction.revealRoutes.every(distance => Number.isFinite(distance) && distance <= 1), JSON.stringify(direction.revealRoutes));
    check(to === 'dark' ? '入夜保留集中的星核与细窄冷光' : '天明星核提前融入扩散的暖光', direction.available
      && direction.crossingBloom && direction.lateBloom
      && direction.crossingBloom.centerDistance <= 1 && direction.lateBloom.centerDistance <= 1
      && (to === 'dark'
        ? direction.opacity === 1 && direction.lateCore > .3 && direction.crossingBloom.scaleY < .5 && direction.lateBloom.opacity < .1
        : direction.opacity < .8 && direction.lateCore === 0 && direction.crossingBloom.scaleY > .5 && direction.lateBloom.opacity > .1),
      JSON.stringify({ core: direction.opacity, lateCore: direction.lateCore, bloom: direction.crossingBloom, late: direction.lateBloom }));
    check('自然滚动页面的光迹与流星使用同一视口坐标', direction.available
      && Math.abs(direction.viewport.overlayWidth - direction.viewport.trailWidth) < 1
      && Math.abs(direction.viewport.overlayWidth - direction.viewport.width) < 1
      && direction.viewport.scrollHeight > direction.viewport.clientHeight, JSON.stringify(direction));
    check('航线、主星、光迹、柔光、曝光与揭幕共用2秒且同时起播', direction.available
      && direction.durations.length === 6 && direction.durations.every(duration => duration === 2000) && direction.delays.every(delay => delay === 0)
      && direction.startTimes.every(Number.isFinite) && Math.max(...direction.startTimes) - Math.min(...direction.startTimes) < 1,
      JSON.stringify(direction));
    check('新天色在120ms开始显露，沿主星航线平滑扩展', direction.available && direction.initial.opacity === 0
      && direction.firstLight.opacity >= .7
      && direction.startSky.centerX > 60 && direction.startSky.centerY < 25
      && [direction.startSky, direction.crossing, direction.opening, direction.opened].every((sky, index, skies) =>
        sky.soft && (!index || (sky.radiusX > skies[index - 1].radiusX && sky.radiusY > skies[index - 1].radiusY
          && sky.centerX < skies[index - 1].centerX && sky.centerY > skies[index - 1].centerY)))
      && (to === 'dark' ? !direction.opening.covers : direction.opening.radiusY > direction.opening.radiusX)
      && direction.opened.covers && direction.opened.opacity === 1,
      JSON.stringify(direction));
    check('旧景曝光随昼夜变化，换景后余辉消散', direction.available
      && direction.initial.exposure === 'brightness(1)' && direction.startSky.exposure === (to === 'dark' ? 'brightness(0.82)' : 'brightness(1.12)')
      && direction.opened.exposure === direction.initial.exposure
      && direction.opened.meteor === 0 && direction.opened.trail > .2 && direction.ended.covers
      && direction.ended.trail === 0 && direction.ended.meteor === 0
      && direction.endingCompanions.every(star => star.opacity === 0), JSON.stringify(direction));
    check('流星为可穿透点击的装饰层', direction.available && direction.ariaHidden === 'true'
      && direction.pointerEvents === 'none' && direction.transitionPointerEvents === 'none', JSON.stringify(direction));
    const viewport = await evalJs('window.innerWidth');
    await shot(`theme-meteor-${viewport}-to-${to}`);
    const endCaption = await evalJs(`(async () => {
      const { transition, animations } = window.sgMeteorTest;
      animations.forEach(a => a.play());
      await transition.finished;
      delete window.sgMeteorTest;
      return document.querySelector('.sg-front-type-text').textContent;
    })()`);
    check('昼夜切换期间打字机保持同一段文字', direction.available && direction.caption === endCaption,
      JSON.stringify({ start: direction.caption, end: endCaption }));
    await checkTheme(`流星转场结束后，${to}主题、存储和壁纸一致且无残留`, to);
    const after = await evalJs(meteorLayout);
    check('昼夜切换保持标题位置、页面比例和滚动位置', direction.available
      && [direction.startSky, direction.crossing, direction.opening, direction.opened].every(sky => sky.stationary)
      && [during, after].every(layout => layout.every((value, index) => Math.abs(before[index] - value) < 1)),
      JSON.stringify({ before, during, after }));
    return endCaption;
  };
  const checkCenteredControl = async mode => {
    const control = await evalJs(`(() => {
      const button = document.querySelector(${JSON.stringify(sideToggle)});
      const icon = button.querySelector('.sg-i-${mode === 'dark' ? 'moon' : 'sun'}');
      const a = button.getBoundingClientRect(), b = icon.getBoundingClientRect();
      const ai = document.querySelector('.sg-rightside-ai');
      return {
        ai: ai?.textContent.trim(), label: ai?.getAttribute('aria-label'), hasIcon: !!ai?.querySelector('svg'),
        visible: a.width > 0 && b.width > 0 && getComputedStyle(icon).visibility === 'visible',
        dx: a.left + a.width / 2 - b.left - b.width / 2, dy: a.top + a.height / 2 - b.top - b.height / 2,
      };
    })()`);
    check(`${mode}：右侧 AI 文字与昼夜图标居中`, control.ai === 'AI' && control.label === 'AI 助手'
      && !control.hasIcon && control.visible && Math.abs(control.dx) < 1 && Math.abs(control.dy) < 1, JSON.stringify(control));
  };

  await setTheme(false);
  await evalJs(`document.querySelector('[data-sg-rightside-config]').click()`);
  await sleep(550);
  await checkCenteredControl('light');
  const typing = await evalJs(`(async () => {
    const caption = document.querySelector('.sg-front-type-text');
    const deadline = performance.now() + 6000;
    while (performance.now() < deadline) {
      if (caption.textContent.length >= 2 && caption.textContent.length <= 6) return caption.textContent;
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
  })()`);
  const paused = await checkMeteor('dark', sideToggle);
  await sleep(300);
  const resumed = await evalJs(`document.querySelector('.sg-front-type-text').textContent`);
  check('首页打字机在转场结束后继续', typing && paused !== resumed, JSON.stringify({ typing, paused, resumed }));
  await checkCenteredControl('dark');
  await checkMeteor('light', sideToggle, true);
  await setTheme(true);
  await evalJs(`document.querySelector('[data-sg-rightside-config]').click()`);

  for (const [mode, setup, target, calls, transitionClass] of [
    ['无 API', 'undefined', 'light', 0],
    ['启动失败', '() => { calls++; throw new Error("fixture"); }', 'dark', 1],
    ['完成失败', '() => { calls++; return { ready: Promise.reject(), finished: Promise.reject() }; }', 'light', 1],
    ['取消', 'update => { calls++; transition = native.call(document, update); transition.skipTransition(); return transition; }', 'dark', 1],
    ['减少动态效果', '() => { calls++; throw new Error("should not start"); }', 'light', 0],
    ['已有 PJAX 转场', '() => { calls++; throw new Error("should not start"); }', 'dark', 0, 'sg-vt'],
    ['无渐变遮罩', '() => { calls++; throw new Error("should not start"); }', 'light', 0],
    ['无属性插值', '() => { calls++; throw new Error("should not start"); }', 'dark', 0],
  ]) {
    const motionPreference = mode === '减少动态效果' ? 'reduce' : 'no-preference';
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: motionPreference }],
    }, sessionId);
    if (transitionClass) await evalJs(`document.documentElement.classList.add(${JSON.stringify(transitionClass)})`);
    const result = await evalJs(`(async () => {
      const native = document.startViewTransition;
      const supports = CSS.supports, register = CSS.registerProperty;
      if (${mode === '无渐变遮罩'}) CSS.supports = (property, value) => property !== 'mask-image' && supports.call(CSS, property, value);
      if (${mode === '无属性插值'}) CSS.registerProperty = undefined;
      let calls = 0, transition;
      document.startViewTransition = ${setup};
      try {
        document.querySelector(${JSON.stringify(sideToggle)}).click();
        await transition?.finished;
        return calls;
      } finally {
        delete document.startViewTransition;
        CSS.supports = supports;
        CSS.registerProperty = register;
      }
    })()`);
    if (transitionClass) await evalJs(`document.documentElement.classList.remove(${JSON.stringify(transitionClass)})`);
    check(`转场${mode}：View Transition 调用次数`, result === calls, String(result));
    await checkTheme(`转场${mode}：正确切换且无残留`, target);
  }
  await send('Emulation.setEmulatedMedia', { features: [] }, sessionId);

  await setTheme(true);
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
  await setTheme(false);
  await evalJs(`document.querySelector('.sg-nav-search').click()`);
  await typeKw('玻璃');
  await shot('desktop-light-results');
  await evalJs(`document.querySelector('[data-sg-search-close]').click()`);
  await setTheme(true);

  // 首页首屏至少占满动态视口，内容增加时仍可自然撑高。
  const frontState = await evalJs(`(() => {
    const front = document.querySelector('.sg-front');
    const inner = front?.querySelector('.sg-front-inner');
    return { viewport: window.innerHeight, minBlockSize: front ? getComputedStyle(front).minBlockSize : '',
      height: front?.getBoundingClientRect().height ?? 0, inner };
  })()`);
  check('首页全屏首屏最小高度匹配动态视口', frontState.minBlockSize === `${frontState.viewport}px` && frontState.height >= frontState.viewport, JSON.stringify({ ...frontState, inner: !!frontState.inner }));
  const expands = await evalJs(`(() => {
    const front = document.querySelector('.sg-front');
    const inner = front?.querySelector('.sg-front-inner');
    if (!front || !inner) return false;
    inner.style.minHeight = 'calc(100dvh + 200px)';
    const height = front.getBoundingClientRect().height;
    inner.style.removeProperty('min-height');
    return height > window.innerHeight;
  })()`);
  check('首页首屏内容增高时可自然撑开', expands, `expands=${expands}`);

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

  // 用真实天气内容与访客欢迎语复现日历撑开跨行网格的场景。
  await evalJs(`(() => {
    const calendar = document.querySelector('.sg-hcal');
    const weather = document.createElement('div');
    weather.className = 'sg-hweather';
    weather.dataset.sgWeather = '';
    weather.innerHTML = '<div class="sg-hweather-main"><span class="sg-hweather-temp">9°</span><span class="sg-hweather-place"><b class="sg-hweather-city">2nd arrondissement of Paris</b><span class="sg-hweather-cond">小雨</span></span></div><div class="sg-hweather-meta">体感 6.6° · 湿度 91% · 西北偏西风 2级 · 更新 06:45</div><div class="sg-hweather-source">和风天气　数据声明</div>';
    calendar.append(weather);
    const welcome = document.querySelector('[data-sg-welcome]');
    welcome.classList.add('sg-hwelcome--visitor');
    welcome.querySelector('[data-sg-welcome-location]').textContent = '来自法国的访客，下午好，现在是 13:51，你目前距站长约 9276 公里，IP 地址：104.28.162.159';
  })()`);

  for (const width of [360, 390, 430, 640, 768, 1023, 1024, 1100, 1440]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: width <= 430 ? 2 : 1, mobile: width <= 430 }, sessionId);
    await sleep(120);
    const responsive = await evalJs(`(() => {
      const grid = document.querySelector('.sg-home-support');
      const calendar = grid.querySelector('.sg-hcal');
      const countdown = grid.querySelector('.sg-hcd');
      const welcome = grid.querySelector('[data-sg-welcome]');
      const info = grid.querySelector('.sg-hinfo');
      const countColumns = () => new Set([...grid.querySelectorAll(':scope > .sg-hcard')].map(el => el.getBoundingClientRect().left)).size;
      const cardBox = el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return { x, y, width, height };
      };
      const homeBodyBox = cardBox(document.querySelector('.sg-home-body'));
      const homeSupportBox = cardBox(document.querySelector('.sg-home-support'));
      const sectionGap = homeSupportBox.y - homeBodyBox.y - homeBodyBox.height;
      const calendarBox = cardBox(calendar), countdownBox = cardBox(countdown), welcomeBox = cardBox(welcome);
      const infoBox = cardBox(info), asideBox = cardBox(document.querySelector('.sg-home-aside'));
      const topGap = getComputedStyle(document.querySelector('.sg-home-body')).columnGap;
      const welcomeGap = welcomeBox.y - countdownBox.y - countdownBox.height;
      const cardGaps = [countdownBox.x - calendarBox.x - calendarBox.width,
        infoBox.x - countdownBox.x - countdownBox.width, welcomeGap];
      const infoRadius = getComputedStyle(info).borderTopLeftRadius;
      const asideRadius = getComputedStyle(document.querySelector('.sg-home-aside .sg-glass')).borderTopLeftRadius;
      const cardRadiusMatches = infoRadius === asideRadius;
      const columns = countColumns(), next = welcome.nextSibling;
      welcome.remove();
      const withoutWelcome = countColumns();
      const calendarWithoutWelcomeBox = cardBox(calendar);
      const countdownWithoutWelcomeBox = cardBox(countdown);
      const infoWithoutWelcomeBox = cardBox(info);
      const withoutWelcomeGaps = [
        countdownWithoutWelcomeBox.x - calendarWithoutWelcomeBox.x - calendarWithoutWelcomeBox.width,
        infoWithoutWelcomeBox.x - countdownWithoutWelcomeBox.x - countdownWithoutWelcomeBox.width,
      ];
      grid.insertBefore(welcome, next);
      const textBounds = el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect();
      };
      const barGaps = [...grid.querySelectorAll('.sg-hcd-bar')].map(bar =>
        textBounds(bar.querySelector('b')).left - textBounds(bar.querySelector('em')).right);
      const calendarEl = grid.querySelector('.sg-hcal');
      const calendarRect = calendarEl.getBoundingClientRect();
      const dates = [...calendarEl.querySelectorAll('.sg-hcal-cell > span')];
      const outside = dates.filter(date => {
        const icon = date.getBoundingClientRect(), glyph = textBounds(date);
        const cell = date.parentElement.getBoundingClientRect();
        return icon.left < calendarRect.left - 1 || icon.right > calendarRect.right + 1
          || Math.min(icon.left, glyph.left) < cell.left - 1 || Math.max(icon.right, glyph.right) > cell.right + 1;
      }).map(date => date.textContent);
      return {
        width: innerWidth, documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth,
        columns, withoutWelcome, cards: grid.querySelectorAll(':scope > .sg-hcard').length,
        calendarBox, countdownBox, welcomeBox, infoBox, asideBox, topGap, welcomeGap, cardGaps, sectionGap,
        calendarWithoutWelcomeBox, countdownWithoutWelcomeBox, infoWithoutWelcomeBox, withoutWelcomeGaps,
        directRoot: document.querySelector('[data-sg-sidebar-data]') === grid,
        infoAligned: Math.abs(infoBox.x - asideBox.x) <= 1 && Math.abs(infoBox.width - asideBox.width) <= 1,
        cardRadiusMatches, cardRadii: { info: infoRadius, aside: asideRadius },
        siteInfo: grid.querySelector(':scope > .sg-hinfo') === info, barGaps, dates: dates.length, outside,
      };
    })()`);
    const desktop = width >= 1024;
    const columns = desktop ? 3 : 1;
    const layoutMatches = desktop
      ? responsive.calendarBox.x < responsive.countdownBox.x && responsive.countdownBox.x < responsive.infoBox.x
        && Math.abs(responsive.countdownBox.x - responsive.welcomeBox.x) <= 1
        && responsive.countdownBox.y < responsive.welcomeBox.y
        && responsive.calendarBox.width > responsive.countdownBox.width
        && responsive.calendarBox.height >= responsive.countdownBox.height + responsive.welcomeBox.height
      : responsive.calendarBox.y < responsive.countdownBox.y && responsive.countdownBox.y < responsive.welcomeBox.y
        && Math.abs(responsive.calendarBox.x - responsive.countdownBox.x) <= 1
        && Math.abs(responsive.countdownBox.x - responsive.welcomeBox.x) <= 1;
    check(`首页 ${width}px 视口无横向溢出`, responsive.width === width && Math.max(responsive.documentWidth, responsive.bodyWidth) <= width + 1, JSON.stringify(responsive));
    check(`首页 ${width}px 卡片符合${desktop ? '日历主卡 + 右侧纵向双卡' : '纵向排列'}布局`, responsive.columns === columns && layoutMatches, JSON.stringify(responsive));
    if (desktop) {
      check(`首页 ${width}px 四张下方卡片实际间距一致`, responsive.cardGaps.every(gap => Math.abs(gap - Number.parseFloat(responsive.topGap)) <= 1), JSON.stringify(responsive));
      check(`首页 ${width}px 上下卡片分区间距与上方列距一致`, Math.abs(responsive.sectionGap - Number.parseFloat(responsive.topGap)) <= 1, JSON.stringify(responsive));
      check(`首页 ${width}px 倒计时卡与日历顶边对齐`, Math.abs(responsive.calendarBox.y - responsive.countdownBox.y) <= 1, JSON.stringify(responsive));
      check(`首页 ${width}px 关闭欢迎卡后卡片仍顶边对齐且间距一致`,
        Math.abs(responsive.calendarWithoutWelcomeBox.y - responsive.countdownWithoutWelcomeBox.y) <= 1
          && Math.abs(responsive.calendarWithoutWelcomeBox.y - responsive.infoWithoutWelcomeBox.y) <= 1
          && responsive.withoutWelcomeGaps.every(gap => Math.abs(gap - Number.parseFloat(responsive.topGap)) <= 1), JSON.stringify(responsive));
      check(`首页 ${width}px 资讯卡与右侧卡同宽对齐`, responsive.infoAligned, JSON.stringify(responsive));
      check(`首页 ${width}px 资讯卡沿用右侧小卡圆角`, responsive.cardRadiusMatches, JSON.stringify(responsive));
    }
    check(`首页 ${width}px 日历等卡片直接归属统一网格`, responsive.directRoot && responsive.cards === 4 && responsive.siteInfo, JSON.stringify(responsive));
    check(`首页 ${width}px 欢迎卡关闭时网格无空列`, responsive.withoutWelcome === (desktop ? 3 : 1)
      && responsive.cards === 4 && responsive.siteInfo, JSON.stringify(responsive));
    check(`首页 ${width}px 倒计时的百分比与剩余天数不重叠`, responsive.barGaps.length === 3 && responsive.barGaps.every(gap => gap > 0), JSON.stringify(responsive.barGaps));
    check(`首页 ${width}px 日期未超出日历卡片或格子`, responsive.dates >= 28 && responsive.outside.length === 0, JSON.stringify(responsive.outside));
  }
  await send('Emulation.clearDeviceMetricsOverride', {}, sessionId);

  // 移动端：固定顶栏保留，菜单按钮出现（FR-005）
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
  await sleep(300);
  const mobileNav = await evalJs(`(() => {
    const nav = document.querySelector('.sg-nav');
    const links = document.querySelector('.sg-nav-links');
    const disc = document.querySelector('[data-sg-sheet-open]');
    const search = nav?.querySelector('[data-sg-search-open]');
    const visible = el => !!el?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    const touchTarget = el => {
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      return rect.width >= 44 && rect.height >= 44;
    };
    return {
      navVisible: visible(nav),
      fixed: !!nav && getComputedStyle(nav).position === 'fixed',
      linksHidden: !!links && getComputedStyle(links).display === 'none',
      buttonsVisible: visible(disc) && visible(search),
      buttonsInsideHeader: !!nav && nav.contains(disc) && nav.contains(search),
      targets44: touchTarget(disc) && touchTarget(search),
    };
  })()`);
  check('移动端固定顶栏可见且按钮至少44px', Object.values(mobileNav).every(value => value === true), JSON.stringify(mobileNav));
  const sheetState = () => evalJs(`(() => {
    const sheet = document.querySelector('[data-sg-sheet]');
    const opener = document.querySelector('[data-sg-sheet-open]');
    return { open: sheet.open, inert: sheet.inert, locked: document.documentElement.classList.contains('sg-lock'),
      expanded: opener.getAttribute('aria-expanded'), focusInside: sheet.contains(document.activeElement),
      focusReturned: document.activeElement === opener };
  })()`);
  const openSheet = () => evalJs(`(() => { const b = document.querySelector('[data-sg-sheet-open]'); b.focus(); b.click(); })()`);
  await evalJs(`document.querySelector('[data-sg-sheet-close]').focus()`);
  let sheet = await sheetState();
  check('抽屉初始关闭且 inert，不接收焦点', !sheet.open && sheet.inert && !sheet.focusInside, JSON.stringify(sheet));
  await openSheet();
  sheet = await sheetState();
  check('抽屉打开移除 inert，原生 modal 接收焦点', sheet.open && !sheet.inert && sheet.focusInside && sheet.expanded === 'true', JSON.stringify(sheet));
  // 从最后一个控件 Tab，确认浏览器原生 modal 的焦点圈定，不靠手写 trap。
  await evalJs(`document.querySelector('.sg-sheet [data-sg-theme-toggle]').focus()`);
  await key('Tab');
  sheet = await sheetState();
  // Chromium 可先把焦点交给浏览器 chrome（activeElement 为 body），下一 Tab 必须回到 modal。
  if (!sheet.focusInside && await evalJs(`document.activeElement === document.body`)) {
    await key('Tab');
    sheet = await sheetState();
  }
  check('抽屉原生 Tab 焦点不进入背景', sheet.focusInside, JSON.stringify(sheet));
  await key('Escape');
  await sleep(100);
  sheet = await sheetState();
  check('抽屉 Escape 关闭恢复 inert、入口焦点及滚动', !sheet.open && sheet.inert && !sheet.locked && sheet.focusReturned && sheet.expanded === 'false', JSON.stringify(sheet));
  await openSheet();
  await evalJs(`document.querySelector('[data-sg-sheet-close]').click(); document.querySelector('[data-sg-sheet-open]').click()`);
  await sleep(100);
  sheet = await sheetState();
  check('抽屉同步关闭后重开不被迟到 close 事件关闭', sheet.open && !sheet.inert && sheet.expanded === 'true', JSON.stringify(sheet));
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 8, y: 8, button: 'left', clickCount: 1 }, sessionId);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 8, y: 8, button: 'left', clickCount: 1 }, sessionId);
  await sleep(100);
  sheet = await sheetState();
  check('抽屉遮罩关闭恢复 inert', !sheet.open && sheet.inert && !sheet.locked, JSON.stringify(sheet));
  await openSheet();
  await send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 844, deviceScaleFactor: 1, mobile: false }, sessionId);
  await sleep(100);
  sheet = await sheetState();
  check('跨桌面断点清理抽屉状态', !sheet.open && sheet.inert && !sheet.locked && sheet.expanded === 'false', JSON.stringify(sheet));
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sessionId);
  await sleep(100);
  await openSheet();
  await sleep(250);
  await evalJs(`document.querySelector('.sg-sheet [data-sg-search-open]').click()`);
  await sleep(200);
  s = await searchState();
  check('搜索：移动端抽屉入口打开面板', s.open && s.focused, JSON.stringify(s));
  await typeKw('玻璃');
  await shot('mobile-dark-results');
  await evalJs(`document.querySelector('[data-sg-search-close]').click()`);

  const toolsState = () => evalJs(`(() => {
    const tools = document.querySelector('[data-sg-rightside]');
    const style = getComputedStyle(tools);
    return { hidden: tools.classList.contains('is-scroll-hidden'), visibility: style.visibility, pointerEvents: style.pointerEvents };
  })()`);
  await evalJs(`document.querySelector('[data-sg-sheet-open]').focus(); window.scrollTo(0, 0)`);
  await sleep(100);
  await evalJs('window.scrollTo(0, 600)');
  await sleep(250);
  let tools = await toolsState();
  check('移动 FAB 下滚隐藏且不保留透明点击层', tools.hidden && tools.visibility === 'hidden' && tools.pointerEvents === 'none', JSON.stringify(tools));
  await evalJs('window.scrollTo(0, 400)');
  await sleep(250);
  tools = await toolsState();
  check('移动 FAB 上滚恢复', !tools.hidden && tools.visibility === 'visible', JSON.stringify(tools));
  await evalJs(`document.querySelector('[data-sg-rightside-config]').focus(); window.scrollTo(0, 700)`);
  await sleep(100);
  check('移动 FAB 焦点存在时不隐藏', !(await toolsState()).hidden, 'focus-within');
  await evalJs(`document.querySelector('[data-sg-rightside-config]').click(); document.querySelector('[data-sg-sheet-open]').focus(); window.scrollTo(0, 900)`);
  await sleep(100);
  check('移动 FAB 设置展开时不隐藏', !(await toolsState()).hidden, 'expanded');
  await evalJs(`document.querySelector('[data-sg-rightside-config]').click(); document.querySelector('[data-sg-sheet-open]').focus(); window.scrollTo(0, 16)`);
  await sleep(100);
  check('移动 FAB 顶部复位', !(await toolsState()).hidden, 'y <= 16');

  await openSheet();
  await evalJs(`(async () => {
    const drawer = document.querySelector('[data-sg-sheet]');
    await Promise.allSettled(drawer.getAnimations({ subtree: true }).map(animation => animation.finished));
  })()`);
  await checkMeteor('light', '.sg-sheet [data-sg-theme-toggle]');
  await checkMeteor('dark', '.sg-sheet [data-sg-theme-toggle]');
  sheet = await sheetState();
  check('移动抽屉切换昼夜后保持可操作且焦点未离开', sheet.open && !sheet.inert && sheet.focusInside, JSON.stringify(sheet));
  await key('Escape');
  await sleep(100);
  await openSheet();
  await evalJs(`(() => { const link = document.querySelector('.sg-sheet a'); link.href = '/preview-post.html'; link.click(); })()`);
  await sleep(1200);
  sheet = await sheetState();
  check('抽屉 PJAX 换页清理关闭态与滚动锁', !sheet.open && sheet.inert && !sheet.locked && await evalJs(`document.querySelector('#sg-main')?.dataset.sgPage === 'post'`), JSON.stringify(sheet));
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
