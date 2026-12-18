/**
 * Real overview partial + built assets, dependency-free browser QA.
 * Usage: npm run build && node scripts/test-overview-browser.mjs [php-binary]
 * PHP_BINARY / CHROME_BIN may also select the executables. Requires Node 22+.
 * Missing PHP, built assets, or Chrome/Edge is a failure, never a successful skip.
 * Screenshots and report.json remain in os.tmpdir()/sg-overview-qa-* after cleanup.
 * Only fixture aggregates are synthetic; no production PHP, JS, or CSS is replaced.
 */
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const php = process.argv[2] || process.env.PHP_BINARY || 'php';
const evidence = await fs.mkdtemp(path.join(os.tmpdir(), 'sg-overview-qa-'));
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'sg-overview-chrome-'));
const results = [], screenshots = [], consoleProblems = [], resourceProblems = [], requests = [];
const pending = new Map(), sockets = new Set(), renderers = new Set();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let server, browser, browserStopped, ws, sequence = 0, base = '', overviewEntry = '';
let browserLogs = '', cleaned = false;
console.log(`EVIDENCE ${evidence}`);
const check = async (name, action) => {
  try { const detail = await action(); results.push({ name, ok: true, ...(detail === undefined ? {} : { detail }) }); console.log(`PASS ${name}`); }
  catch (error) { results.push({ name, ok: false, error: error.stack || String(error) }); console.error(`FAIL ${name}: ${error.message}`); }
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++sequence;
  const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
  pending.set(id, { resolve, reject, timer });
  try { ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); }
  catch (error) { clearTimeout(timer); pending.delete(id); reject(error); }
});
async function cleanup() {
  if (cleaned) return;
  cleaned = true;
  if (ws?.readyState === WebSocket.OPEN) await send('Browser.close').catch(() => {});
  try { ws?.close(); } catch {}
  if (browser && browser.exitCode === null && browser.signalCode === null) {
    await Promise.race([browserStopped, sleep(3000)]);
    if (browser.exitCode === null && browser.signalCode === null) {
      if (process.platform === 'win32') await run('taskkill.exe', ['/PID', String(browser.pid), '/T', '/F']).catch(() => {});
      else browser.kill('SIGKILL');
    }
  }
  if (browserStopped) await Promise.race([browserStopped, sleep(3000)]);
  for (const child of renderers) child.kill('SIGKILL');
  for (const socket of sockets) socket.destroy();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  for (const entry of pending.values()) { clearTimeout(entry.timer); entry.reject(new Error('Browser QA ended')); }
  pending.clear();
  assert.ok(path.resolve(profile).startsWith(path.resolve(os.tmpdir()) + path.sep + 'sg-overview-chrome-'));
  await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void cleanup().finally(() => process.exit(signal === 'SIGINT' ? 130 : 143)); });

async function render(requestPath) {
  return new Promise((resolve, reject) => {
    const child = execFile(php, [path.join(root, 'scripts/test-overview-fixture.php'), base, requestPath], { cwd: root, timeout: 15000, maxBuffer: 2 * 1024 * 1024 }, (error, stdout, stderr) => {
      renderers.delete(child);
      if (error || stderr) reject(error || new Error(`PHP fixture warning: ${stderr}`));
      else resolve(stdout);
    });
    renderers.add(child);
  });
}
const MIME = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff': 'font/woff', '.woff2': 'font/woff2' };
async function startServer() {
  server = http.createServer(async (req, res) => {
    requests.push({ method: req.method, url: req.url, navigation: req.headers['x-soraglass-navigation'] === '1' });
    try {
      const url = new URL(req.url, 'http://fixture.invalid');
      if (url.pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
      if (url.pathname.startsWith('/dist/')) {
        const dist = path.resolve(root, 'dist');
        const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
        if (!file.startsWith(dist + path.sep)) { res.writeHead(403).end(); return; }
        const content = await fs.readFile(file);
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(content);
        return;
      }
      if (req.method !== 'GET' || !/^\/(?:overview\/(?:sample|empty|disabled|unavailable)\/|away\/|archives\/\d+\/)?$/.test(url.pathname)) { res.writeHead(404).end(); return; }
      const html = await render(req.url);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(html);
    } catch (error) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(error.stack || String(error)); }
  });
  server.on('connection', socket => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
}
async function startBrowser() {
  const candidates = [process.env.CHROME_BIN,
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
  const executable = candidates.find(candidate => existsSync(candidate));
  assert.ok(executable, 'No Chrome/Edge found. Set CHROME_BIN; browser QA cannot pass without a browser.');
  browser = spawn(executable, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1440,1000', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let launchError;
  browser.once('error', error => { launchError = error; });
  browserStopped = new Promise(resolve => browser.once('close', resolve));
  for (const stream of [browser.stdout, browser.stderr]) stream.on('data', chunk => { browserLogs = (browserLogs + chunk).slice(-12000); });
  let port, browserPath;
  for (let attempt = 0; attempt < 150; ++attempt) {
    if (launchError) throw launchError;
    if (browser.exitCode !== null) throw new Error(`Browser exited before CDP was ready: ${browserLogs}`);
    const lines = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').then(text => text.trim().split(/\r?\n/), () => []);
    if (Number(lines[0]) && lines[1]) { port = Number(lines[0]); browserPath = lines[1]; break; }
    await sleep(100);
  }
  assert.ok(port, `DevToolsActivePort did not appear: ${browserLogs}`);
  ws = new WebSocket(`ws://127.0.0.1:${port}${browserPath}`);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = error => reject(new Error(`CDP WebSocket failed: ${error.message || error}`)); });
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    const request = pending.get(message.id);
    if (request) {
      clearTimeout(request.timer); pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message)); else request.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') consoleProblems.push(message.params.exceptionDetails);
    if (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(message.params.type)) consoleProblems.push({ type: message.params.type, args: message.params.args.map(item => item.value || item.description) });
    if (message.method === 'Network.loadingFailed' && !message.params.canceled) resourceProblems.push({ type: message.params.type, error: message.params.errorText });
    if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) resourceProblems.push({ url: message.params.response.url, status: message.params.response.status });
  };
  ws.onclose = () => { for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error('CDP connection closed')); } pending.clear(); };
}
async function page({ noJs = false } = {}) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const command = (method, params) => send(method, params, sessionId);
  for (const domain of ['Page', 'Runtime', 'Network']) await command(`${domain}.enable`, {});
  await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-color-scheme', value: 'light' }] });
  if (noJs) await command('Emulation.setScriptExecutionDisabled', { value: true });
  else await command('Page.addScriptToEvaluateOnNewDocument', { source: `window.__qaDocumentToken = Math.random(); window.__qaNavigated = 0; document.addEventListener('sg:navigated', () => { window.__qaNavigated++; });` });
  const evaluate = async expression => {
    const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true });
    if (result.exceptionDetails) throw new Error(`Page evaluation failed: ${result.exceptionDetails.exception?.description || result.exceptionDetails.text}`);
    return result.result.value;
  };
  const wait = async (expression, label = expression, timeout = 10000) => {
    const deadline = Date.now() + timeout;
    let last;
    while (Date.now() < deadline) {
      try { last = await evaluate(expression); if (last) return last; } catch (error) { last = error.message; }
      await sleep(80);
    }
    throw new Error(`Timed out waiting for ${label}; last=${JSON.stringify(last)}`);
  };
  const navigate = async route => {
    const url = base + route;
    await command('Page.navigate', { url });
    await wait(`location.href === ${JSON.stringify(url)} && document.readyState === 'complete' && !!document.querySelector('#sg-main')`, `loaded ${route}`);
    if (!noJs && route.startsWith('/overview/')) await wait(`document.querySelector('[data-sg-page="overview"]')?.dataset.sgCharted === 'true'`, 'overview enhancement');
  };
  const viewport = async (width, height = 1000) => { await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(160); };
  const screenshot = async (name, full = true) => {
    const metrics = await command('Page.getLayoutMetrics', {});
    const size = metrics.cssContentSize || metrics.contentSize;
    const { data } = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, ...(full ? { clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 } } : {}) });
    const file = path.join(evidence, name + '.png');
    await fs.writeFile(file, Buffer.from(data, 'base64')); screenshots.push(file); console.log(`SHOT ${file}`); return file;
  };
  const scrollCharts = async () => {
    await evaluate(`(async () => { for (const host of document.querySelectorAll('.sg-overview-chart, [data-sg-overview-spark]')) { host.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(resolve => setTimeout(resolve, 55)); } window.scrollTo({ top: 0, behavior: 'instant' }); })()`);
    await sleep(160);
  };
  return { targetId, command, evaluate, wait, navigate, viewport, screenshot, scrollCharts };
}
const chartSnapshot = `(() => {
  const inspect = host => {
    const canvas = [...host.querySelectorAll('canvas')];
    const svg = [...host.querySelectorAll('svg')];
    const pixels = canvas.map(item => {
      if (!item.width || !item.height) return 0;
      const values = item.getContext('2d').getImageData(0, 0, item.width, item.height).data;
      let drawn = 0; for (let index = 3; index < values.length; index += 4) if (values[index]) drawn++;
      return drawn;
    });
    return { name: host.closest('[data-sg-overview-chart]')?.dataset.sgOverviewChart || host.dataset.sgOverviewSpark, width: host.clientWidth, height: host.clientHeight, renderers: canvas.length + svg.length, surfaces: [...host.children].filter(child => child.matches('canvas, svg') || child.querySelector('canvas, svg')).length, drawn: pixels.reduce((sum, value) => sum + value, 0) + svg.reduce((sum, item) => sum + item.querySelectorAll('path,rect,circle,line,polyline,polygon,text').length, 0) };
  };
  return { charts: [...document.querySelectorAll('.sg-overview-chart')].map(inspect), sparks: [...document.querySelectorAll('[data-sg-overview-spark]')].map(inspect) };
})()`;
const payloadExpression = `JSON.parse(document.querySelector('[data-sg-overview-data]').textContent)`;
const listenerCount = selector => `((getEventListeners(document.querySelector(${JSON.stringify(selector)})) || {}).${selector.includes('period]') ? 'change' : 'click'} || []).length`;
const overflowExpression = `(() => ({ viewport: innerWidth, html: document.documentElement.scrollWidth, body: document.body.scrollWidth, offenders: [...document.querySelectorAll('main, .sg-overview-card, .sg-overview-kpi, .sg-overview-head, .sg-overview-category-list')].filter(el => { const r = el.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).map(el => el.className) }))()`;

try {
  assert.ok(Number(process.versions.node.split('.')[0]) >= 22 && typeof WebSocket === 'function', 'Node 22+ with native WebSocket is required.');
  await run(php, ['--version'], { timeout: 5000 });
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'dist/.vite/manifest.json'), 'utf8'));
  const entry = manifest['src/scripts/main.ts'];
  assert.ok(entry?.file && entry.css?.length, 'Build real dist main CSS/JS before running browser QA.');
  for (const file of [entry.file, ...entry.css]) await fs.access(path.join(root, 'dist', file));
  const overview = Object.entries(manifest).find(([key, item]) => key.endsWith('/overview-charts.ts') || item.src?.endsWith('/overview-charts.ts'))?.[1];
  assert.ok(overview?.file, 'The built manifest must expose the overview dynamic entry.');
  overviewEntry = '/dist/' + overview.file;
  await startServer(); await startBrowser();
  const p = await page();
  await p.viewport(1440);
  await p.navigate('/overview/sample/?period=30');
  await p.scrollCharts();
  await check('sample: real partial renders four painted charts, four painted sparks, clear share rows, and shared 365-day heatmap', async () => {
    const snapshot = await p.evaluate(chartSnapshot);
    assert.equal(snapshot.charts.length, 4, JSON.stringify(snapshot)); assert.equal(snapshot.sparks.length, 4, JSON.stringify(snapshot));
    const shares = await p.evaluate(`({ sources: [...document.querySelectorAll('[data-sg-overview-chart="sources"] .sg-overview-share-heading b')].map(item => item.textContent), devices: [...document.querySelectorAll('[data-sg-overview-chart="devices"] .sg-overview-share-heading b')].map(item => item.textContent) })`);
    assert.deepEqual(shares.sources, ['50.0%', '25.0%', '16.7%', '8.3%']);
    assert.deepEqual(shares.devices, ['66.7%', '29.2%', '4.2%']);
    const heatmap = await p.evaluate(`(() => { const card = document.querySelector('[data-sg-overview-chart="calendar"]'); const grid = card?.querySelector('.sg-heat-grid'); return { cells: grid?.querySelectorAll('.sg-heat-cell:not(.is-blank)').length || 0, months: card?.querySelectorAll('.sg-heat-months span').length || 0, width: grid?.getBoundingClientRect().width || 0, title: card?.querySelector('.sg-heat-title')?.textContent || '' }; })()`);
    assert.equal(heatmap.cells, 365, JSON.stringify(heatmap)); assert.ok(heatmap.months >= 52 && heatmap.width > 600, JSON.stringify(heatmap));
    assert.ok(heatmap.title.includes('最近一年'));

    for (const host of [...snapshot.charts, ...snapshot.sparks]) assert.ok(host.renderers >= 1 && host.drawn > 10 && host.width > 20 && host.height > 15, JSON.stringify(host));
    return snapshot;
  });
  await check('sample: null history, genuine zero, KPI totals and weighted stay remain exact', async () => {
    const data = await p.evaluate(payloadExpression);
    assert.equal(data.pv.length, 30); assert.ok(data.pv.slice(0, -4).every(value => value === null));
    assert.deepEqual(data.pv.slice(-4), [120, 0, 240, 360]); assert.deepEqual(data.uv.slice(-4), [80, 0, 160, 240]); assert.deepEqual(data.stay.slice(-4), [60, null, 120, 200]);
    const kpis = await p.evaluate(`[...document.querySelectorAll('.sg-overview-kpi strong')].map(el => el.textContent.trim())`);
    assert.deepEqual(kpis, ['720', '480', '47', '2 分 30 秒']);
    assert.equal(await p.evaluate(`document.querySelector('.sg-overview-chart--traffic')?.getAttribute('aria-label')`), '每日 PV 与 UV 分轨柱状图，分别使用独立刻度');
    assert.equal(await p.evaluate(`document.querySelector('[data-sg-overview-chart="traffic"] .sg-overview-chart') !== null`), true);
    const first = await p.evaluate(`(${payloadExpression}).traffic[0]`);
    assert.deepEqual(first, { pv: null, uv: null, seconds: null, sessions: null });
    return { kpis, firstUncollectedDay: first };
  });
  await check('sample: successful charts collapse their readable native details', async () => {
    assert.equal(await p.evaluate(`document.querySelectorAll('.sg-overview-details[open]').length`), 0);
    assert.equal(await p.evaluate(`document.querySelector('.sg-overview-daily-data')`), null, 'daily details card and table are removed');
    assert.equal(await p.evaluate(`document.querySelector('.sg-overview-notice--analytics')`), null, 'successful collection must not show the long analytics disclaimer');
    const visibleText = await p.evaluate(`document.querySelector('main').textContent`);
    for (const removed of ['访问来源仅记录归类结果', '不保存原始来源地址', '数据起始：', '不跨日去重', '页面浏览与文章数据分别来源于']) assert.ok(!visibleText.includes(removed), `removed notice text remains: ${removed}`);
    assert.ok(await p.evaluate(`document.querySelector('.sg-overview-kpi:nth-child(4)').textContent.includes('平均可见时长')`));
    await p.evaluate(`document.querySelector('[data-sg-overview-chart="categories"] summary').click()`);
    assert.equal(await p.evaluate(`document.querySelector('[data-sg-overview-chart="categories"] details').open`), true);
    const full = await p.evaluate(`document.querySelector('[data-sg-overview-chart="categories"] .sg-overview-category-list').textContent`);
    assert.ok(full.includes('LongCategory'.repeat(7)));
    await p.evaluate(`document.querySelector('[data-sg-overview-chart="categories"] details').open = false`);
  });
  await check('ranking: both modes update readable titles, relative bars, and pressed state', async () => {
    const data = await p.evaluate(payloadExpression);
    assert.deepEqual(data.topPosts.period.map(item => item.views), [305, 207, 101]); assert.deepEqual(data.topPosts.cumulative.map(item => item.views), [1905, 1707, 1401]);
    const original = await p.evaluate(`({ titles: [...document.querySelectorAll('[data-sg-overview-ranking] .sg-overview-rank-title')].map(item => item.textContent), bars: [...document.querySelectorAll('[data-sg-overview-ranking] .sg-overview-rank-track i')].map(item => item.style.getPropertyValue('--sg-overview-rank-share')) })`);
    assert.ok(original.titles[0].includes('UnbrokenTitle'.repeat(9)));
    await p.evaluate(`document.querySelector('[data-sg-top-mode="cumulative"]').click()`);
    await p.wait(`document.querySelector('[data-sg-overview-chart="top-posts"]').dataset.topMode === 'cumulative'`);
    await sleep(180);
    assert.equal(await p.evaluate(`document.querySelector('[data-sg-top-mode="cumulative"]').getAttribute('aria-pressed')`), 'true');
    assert.equal(await p.evaluate(`document.querySelector('[data-sg-top-mode="period"]').getAttribute('aria-pressed')`), 'false');
    const changed = await p.evaluate(`({ titles: [...document.querySelectorAll('[data-sg-overview-ranking] .sg-overview-rank-title')].map(item => item.textContent), bars: [...document.querySelectorAll('[data-sg-overview-ranking] .sg-overview-rank-track i')].map(item => item.style.getPropertyValue('--sg-overview-rank-share')) })`);
    assert.notDeepEqual(changed, original);
    assert.ok(await p.evaluate(`document.querySelector('[data-sg-overview-chart="top-posts"]').textContent.includes('UnbrokenTitle'.repeat(9))`));
    assert.equal(await p.evaluate(`document.querySelector('[data-sg-overview-ranking] li a').href`), `${base}/archives/101/`);
    await p.screenshot('overview-1440-light-cumulative');
    await p.evaluate(`document.querySelector('[data-sg-top-mode="period"]').click()`);
    return { period: original, cumulative: changed };
  });
  await check('enhancement: repeated initialization creates no extra chart or listener', async () => {
    const before = await p.evaluate(chartSnapshot);
    const listeners = await p.evaluate(listenerCount('[data-sg-overview-period]'));
    assert.equal(listeners, 1);
    await p.evaluate(`(async () => { const module = await import(${JSON.stringify(overviewEntry)}); const init = module.initOverviewCharts || Object.values(module).find(value => typeof value === 'function'); if (!init) throw new Error('Overview init export missing'); init(); init(); })()`);
    assert.deepEqual(await p.evaluate(chartSnapshot), before);
    assert.equal(await p.evaluate(listenerCount('[data-sg-overview-period]')), 1);
    assert.equal(await p.evaluate(listenerCount('[data-sg-top-mode="period"]')), 1);
  });
  for (const width of [1440, 768, 390]) for (const dark of [false, true]) {
    await check(`responsive: ${width}px ${dark ? 'dark' : 'light'} has no page overflow`, async () => {
      await p.viewport(width);
      await p.evaluate(`document.documentElement.classList.toggle('dark', ${dark})`);
      assert.equal(await p.evaluate(`getComputedStyle(document.querySelector('.sg-overview-period button')).color`), 'rgb(255, 255, 255)');
      await p.scrollCharts();
      const bounds = await p.evaluate(overflowExpression);
      await p.screenshot(`overview-${width}-${dark ? 'dark' : 'light'}`);
      assert.ok(bounds.html <= width + 1 && bounds.body <= width + 1 && !bounds.offenders.length, JSON.stringify(bounds));
      const snapshot = await p.evaluate(chartSnapshot);
      assert.ok([...snapshot.charts, ...snapshot.sparks].every(host => host.drawn > 10), JSON.stringify(snapshot));
      return bounds;
    });
  }
  await check('period: JS select submits one real native GET for 7 and 90 days', async () => {
    for (const days of [7, 90]) {
      const start = requests.length;
      await p.evaluate(`(() => { const select = document.querySelector('[data-sg-overview-period]'); select.value = '${days}'; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await p.wait(`location.search === '?period=${days}' && document.querySelector('[data-sg-page="overview"]')?.dataset.sgCharted === 'true' && ${payloadExpression}.days === ${days}`, `${days}-day native GET`);
      assert.equal((await p.evaluate(payloadExpression)).pv.length, days);
      assert.equal(requests.slice(start).filter(item => item.url === `/overview/sample/?period=${days}` && item.method === 'GET').length, 1);
    }
    await p.navigate('/overview/sample/?period=999'); assert.equal((await p.evaluate(payloadExpression)).days, 30);
  });
  await check('PJAX: real navigation disposes old canvases/listeners and remounts once', async () => {
    await p.navigate('/overview/sample/?period=30'); await p.scrollCharts();
    const token = await p.evaluate('window.__qaDocumentToken');
    for (let round = 0; round < 3; ++round) {
      await p.evaluate(`window.__qaOldMain = document.querySelector('#sg-main'); document.querySelector('.sg-overview-back').click()`);
      await p.wait(`document.querySelector('[data-sg-page="fixture-away"]') && !document.documentElement.classList.contains('sg-navigating')`, 'PJAX away');
      assert.equal(await p.evaluate('window.__qaDocumentToken'), token, 'navigation must preserve document');
      assert.equal(await p.evaluate(`window.__qaOldMain.querySelectorAll('canvas, svg').length`), 0, 'disposed old charts must remove renderers');
      assert.equal(await p.evaluate(`window.__qaOldMain.dataset.sgCharted`), undefined);
      assert.equal(await p.evaluate(`(getEventListeners(window.__qaOldMain.querySelector('[data-sg-overview-period]')).change || []).length`), 0, 'old select listener must be aborted');
      await p.evaluate(`document.querySelector('[data-qa-return]').click()`);
      await p.wait(`document.querySelector('[data-sg-page="overview"]')?.dataset.sgCharted === 'true' && !document.documentElement.classList.contains('sg-navigating')`, 'PJAX remount');
      await p.scrollCharts();
      const snapshot = await p.evaluate(chartSnapshot); assert.equal(snapshot.charts.length, 4); assert.equal(snapshot.sparks.length, 4);
      assert.equal(await p.evaluate(`document.querySelectorAll('[data-sg-overview-chart="calendar"] .sg-heat-grid .sg-heat-cell:not(.is-blank)').length`), 365);
      assert.ok([...snapshot.charts, ...snapshot.sparks].every(host => host.renderers >= 1 && host.surfaces === 1 && host.drawn > 10), JSON.stringify(snapshot));
      assert.equal(await p.evaluate(listenerCount('[data-sg-overview-period]')), 1); assert.equal(await p.evaluate(listenerCount('[data-sg-top-mode="period"]')), 1);
    }
    assert.equal(await p.evaluate('window.__qaNavigated'), 6); return { navigationEvents: 6, documentPreserved: true };
  });
  for (const state of ['empty', 'disabled', 'unavailable']) {
    await check(`state: ${state} exposes honest status without synthetic traffic`, async () => {
      await p.navigate(`/overview/${state}/?period=30`); await p.scrollCharts();
      const data = await p.evaluate(payloadExpression);
      assert.ok(data.pv.every(value => value === null)); assert.ok(data.uv.every(value => value === null));
      const kpis = await p.evaluate(`[...document.querySelectorAll('.sg-overview-kpi strong')].map(el => el.textContent.trim())`);
      assert.deepEqual(kpis, state === 'empty' ? ['—', '—', '0', '—'] : state === 'disabled' ? ['—', '—', '47', '—'] : ['—', '—', '—', '—']);
      const message = await p.evaluate(`document.querySelector('[data-sg-overview-chart="traffic"] .sg-overview-chart-empty').textContent`);
      assert.ok(message.includes(state === 'empty' ? '尚无' : state === 'disabled' ? '未启用' : '暂时无法'));
      assert.equal(await p.evaluate(`document.querySelector('[data-sg-overview-chart="traffic"] canvas') !== null`), false);
      assert.equal(await p.evaluate(`document.querySelector('[data-sg-overview-chart="traffic"] details')`), null, 'daily traffic details are no longer wrapped in a disclosure');
      assert.equal(await p.evaluate(`document.querySelector('.sg-overview-daily-data')`), null, 'daily details card remains removed in unavailable states');
      await p.screenshot(`overview-state-${state}`); return { kpis, message };
    });
  }
  await check('no JS: source/device duplicates stay collapsed, other details and titles remain readable; native form GET works', async () => {
    const n = await page({ noJs: true }); await n.viewport(390); await n.navigate('/overview/sample/?period=30');
    assert.equal(await n.evaluate(`document.querySelectorAll('.sg-overview-details[open]').length`), 3);
    assert.equal(await n.evaluate(`document.querySelector('[data-sg-overview-chart="sources"] details').open`), false);
    assert.equal(await n.evaluate(`document.querySelector('[data-sg-overview-chart="devices"] details').open`), false);
    assert.equal(await n.evaluate(`document.querySelector('[data-sg-overview-chart="categories"] details').open`), true);
    assert.equal(await n.evaluate(`document.querySelector('.sg-overview-daily-data')`), null);
    assert.equal(await n.evaluate(`document.querySelectorAll('main canvas, main svg').length`), 0);
    assert.deepEqual(await n.evaluate(`[...document.querySelectorAll('.sg-overview-donut-wrap')].map(item => getComputedStyle(item).display)`), ['none', 'none']);
    const emptyHosts = await n.evaluate(`[...document.querySelectorAll('.sg-overview-chart, [data-sg-overview-spark]')].map(item => ({ hidden: item.hidden, height: item.getBoundingClientRect().height }))`);
    assert.ok(emptyHosts.every(item => item.hidden && item.height === 0), JSON.stringify(emptyHosts));
    assert.ok(await n.evaluate(`document.querySelector('[data-sg-overview-chart="traffic"]').textContent.includes('启用 JavaScript 后可查看每日访问趋势')`));

    assert.ok(await n.evaluate(`document.querySelector('main').textContent.includes('UnbrokenTitle'.repeat(9))`));
    const bounds = await n.evaluate(overflowExpression); await n.screenshot('overview-390-no-js');
    assert.ok(bounds.html <= 391 && bounds.body <= 391 && !bounds.offenders.length, JSON.stringify(bounds));
    await n.evaluate(`document.querySelector('[data-sg-overview-period]').value = '7'; document.querySelector('[data-sg-overview-form] button[type="submit"]').click()`);
    await n.wait(`location.search === '?period=7' && document.readyState === 'complete' && ${payloadExpression}.days === 7`, 'no-JS native form GET');

    return { details: 3, nativeGetDays: 7, bounds };
  });
  await check('runtime: no JavaScript warning/error or failed built resource', async () => {
    assert.deepEqual(consoleProblems, []); assert.deepEqual(resourceProblems, []); return { requests: requests.length };
  });
} catch (error) {
  results.push({ name: 'browser QA setup or unhandled failure', ok: false, error: error.stack || String(error) }); console.error(error.stack || error);
} finally {
  try { await cleanup(); } catch (error) { results.push({ name: 'temporary browser/server cleanup', ok: false, error: error.stack || String(error) }); console.error(error); }
  const failed = results.filter(result => !result.ok);
  const report = { passed: results.length - failed.length, total: results.length, evidence, php, screenshots, results, consoleProblems, resourceProblems, limitations: ['Fixture aggregates are internal QA values, not a live Typecho database; collector correctness has a separate integration suite.', 'Null preservation is checked in production JSON and HTML details; no private ECharts instance or production test hook is used.', 'Canvas charts and shared CSS heatmap cells, actual nontransparent pixels and ranking repaint are checked; automated assertions do not grade typography or tooltip aesthetics.'] };
  await fs.writeFile(path.join(evidence, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`\nOverview browser QA: ${report.passed}/${report.total} passed. Report: ${path.join(evidence, 'report.json')}`);
  if (failed.length) process.exitCode = 1;
}
