import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const php = process.argv[2] || process.env.PHP_BINARY || (existsSync('D:/php82/php.exe') ? 'D:/php82/php.exe' : 'php');
const evidence = await fs.mkdtemp(path.join(os.tmpdir(), 'sg-season-qa-'));
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'sg-season-chrome-'));
const results = [], screenshots = [], consoleProblems = [], resourceProblems = [], blockedExternal = [], requests = [], noJsNavigation = [], noJsClicks = [], skipped = [];
const pending = new Map(), sockets = new Set(), renderers = new Set(), fixtures = new Map(), blockedRequests = new Set(), noJsSessions = new Set();
const sleep = duration => new Promise(resolve => setTimeout(resolve, duration));
const terms = ['lichun', 'yushui', 'jingzhe', 'chunfen', 'qingming', 'guyu', 'lixia', 'xiaoman', 'mangzhong', 'xiazhi', 'xiaoshu', 'dashu', 'liqiu', 'chushu', 'bailu', 'qiufen', 'hanlu', 'shuangjiang', 'lidong', 'xiaoxue', 'daxue', 'dongzhi', 'xiaohan', 'dahan'];
let server, browser, browserStopped, ws, sequence = 0, base = '', shell = '', postShell = '', cleaned = false, browserLogs = '';
console.log(`EVIDENCE ${evidence}`);
const noJsOnly = process.env.SG_SEASON_ONLY_NOJS === '1';

async function check(name, action) {
  if (noJsOnly && !name.startsWith('no JS:') && !name.startsWith('runtime:')) { skipped.push(name); return; }
  try {
    const detail = await action();
    results.push({ name, ok: true, ...(detail === undefined ? {} : { detail }) });
    console.log(`PASS ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error: error.stack || String(error) });
    console.error(`FAIL ${name}: ${error.message}`);
  }
}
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
  for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error('Season QA ended')); }
  pending.clear();
  const realProfile = await fs.realpath(profile), realTemp = await fs.realpath(os.tmpdir());
  assert.ok(path.resolve(realProfile).startsWith(path.resolve(realTemp) + path.sep) && path.basename(realProfile).startsWith('sg-season-chrome-'), `Unsafe temporary profile path: ${realProfile}`);
  await fs.rm(realProfile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void cleanup().finally(() => process.exit(signal === 'SIGINT' ? 130 : 143)); });

async function fixture(query = '', photo = false) {
  const key = `${query}:${photo}`;
  if (fixtures.has(key)) return fixtures.get(key);
  const value = await new Promise((resolve, reject) => {
    const child = execFile(php, [path.join(root, 'scripts/test-season.php'), query, ...(photo ? ['photo'] : [])], { cwd: root, timeout: 15000, maxBuffer: 3 * 1024 * 1024 }, (error, stdout, stderr) => {
      renderers.delete(child);
      if (error || stderr) { reject(error || new Error(`PHP fixture warning: ${stderr}`)); return; }
      try { resolve(JSON.parse(stdout)); } catch (error) { reject(error); }
    });
    renderers.add(child);
  });
  assert.ok(value.main.includes('id="sg-main"') && value.title && value.canonical, 'Real PHP fixture must return main, title, and canonical.');
  fixtures.set(key, value);
  return value;
}
const escapeHTML = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const mainPattern = /<main\b[^>]*\bid="sg-main"[\s\S]*?<\/main>/;
async function seasonHTML(url) {
  const data = await fixture(url.search.slice(1), url.searchParams.get('photo') === '1');
  assert.ok(mainPattern.test(shell), 'Built preview shell is missing #sg-main.');
  return shell.replace(mainPattern, data.main).replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHTML(data.title)}</title>`)
    .replace(/<link\b[^>]*\brel="canonical"[^>]*>/g, '').replace('</head>', `<link rel="canonical" href="${escapeHTML(data.canonical)}"></head>`);
}
const MIME = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
async function startServer() {
  server = http.createServer(async (req, res) => {
    requests.push({ time: Date.now(), method: req.method, url: req.url, navigation: req.headers['x-soraglass-navigation'] === '1' });
    try {
      const url = new URL(req.url, 'http://fixture.invalid');
      if (req.method !== 'GET') { res.writeHead(405).end(); return; }
      if (url.pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
      if (url.pathname === '/season/' || url.pathname === '/preview-season.html') {
        res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' }).end(await seasonHTML(url)); return;
      }
      if (/^\/archives\/\d+\/$/.test(url.pathname)) { res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' }).end(postShell); return; }
      const file = path.resolve(dist, '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(dist + path.sep)) { res.writeHead(403).end(); return; }
      const content = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(content);
    } catch (error) {
      res.writeHead(error.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(error.stack || String(error));
    }
  });
  server.on('connection', socket => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
}
async function startBrowser() {
  const executable = [process.env.CHROME_BIN, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find(existsSync);
  assert.ok(executable, 'Chrome/Edge is required. Set CHROME_BIN; missing browser cannot pass as a skip.');
  browser = spawn(executable, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--disable-background-networking', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1024,1000', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let launchError;
  browser.once('error', error => { launchError = error; });
  browserStopped = new Promise(resolve => browser.once('close', resolve));
  for (const stream of [browser.stdout, browser.stderr]) stream.on('data', chunk => { browserLogs = (browserLogs + chunk).slice(-12000); });
  let port, browserPath;
  for (let attempt = 0; attempt < 150; attempt++) {
    if (launchError) throw launchError;
    assert.equal(browser.exitCode, null, `Browser exited before CDP was ready: ${browserLogs}`);
    const lines = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').then(text => text.trim().split(/\r?\n/), () => []);
    if (Number(lines[0]) && lines[1]) { port = Number(lines[0]); browserPath = lines[1]; break; }
    await sleep(100);
  }
  assert.ok(port, `DevToolsActivePort did not appear: ${browserLogs}`);
  ws = new WebSocket(`ws://127.0.0.1:${port}${browserPath}`);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = error => reject(new Error(`CDP WebSocket failed: ${error.message || error}`)); });
  ws.onmessage = event => {
    const message = JSON.parse(event.data), item = pending.get(message.id);
    if (item) { clearTimeout(item.timer); pending.delete(message.id); if (message.error) item.reject(new Error(message.error.message)); else item.resolve(message.result); }
    if (noJsSessions.has(message.sessionId) && ['Page.frameRequestedNavigation', 'Page.frameStartedNavigating', 'Page.frameNavigated', 'Page.frameStoppedLoading'].includes(message.method)) noJsNavigation.push({ sessionId: message.sessionId, time: Date.now(), event: message.method, detail: message.params });
    if (message.method === 'Fetch.requestPaused') {
      const url = message.params.request.url;
      const external = /^https?:/.test(url) && new URL(url).origin !== base;
      if (external) {
        blockedExternal.push(url);
        if (message.params.networkId) blockedRequests.add(`${message.sessionId}:${message.params.networkId}`);
      }
      void send(external ? 'Fetch.failRequest' : 'Fetch.continueRequest', { requestId: message.params.requestId, ...(external ? { errorReason: 'BlockedByClient' } : {}) }, message.sessionId).catch(error => consoleProblems.push(String(error)));
    }
    if (message.method === 'Runtime.exceptionThrown') consoleProblems.push(message.params.exceptionDetails);
    if (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(message.params.type)) consoleProblems.push({ type: message.params.type, args: message.params.args.map(item => item.value || item.description) });
    if (message.method === 'Network.loadingFailed' && !message.params.canceled && !blockedRequests.has(`${message.sessionId}:${message.params.requestId}`)) resourceProblems.push({ type: message.params.type, error: message.params.errorText });
    if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) resourceProblems.push({ url: message.params.response.url, status: message.params.response.status });
  };
  ws.onclose = () => { for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error('CDP connection closed')); } pending.clear(); };
}

async function page({ noJs = false } = {}) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const command = (method, params = {}) => send(method, params, sessionId);
  for (const domain of ['Page', 'Runtime', 'Network']) await command(`${domain}.enable`);
  await command('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] });
  await command('Page.bringToFront');
  if (noJs) { noJsSessions.add(sessionId); await command('Emulation.setScriptExecutionDisabled', { value: true }); }
  else await command('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__qaDocumentToken = Math.random(); window.__qaNavigated = 0; document.addEventListener("sg:navigated", () => window.__qaNavigated++);' });
  const evaluate = async expression => {
    const response = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
    return response.result.value;
  };
  const wait = async (expression, label = expression, timeout = 10000) => {
    const deadline = Date.now() + timeout;
    let last;
    while (Date.now() < deadline) {
      try { last = await evaluate(expression); if (last) return last; } catch (error) { last = error.message; }
      await sleep(50);
    }
    const state = await evaluate(`({ href: location.href, ready: document.readyState, phase: document.querySelector('[data-sg-stage]')?.dataset.phase, year: document.querySelector('[data-sg-stage]')?.dataset.year, quarter: document.querySelector('[data-sg-stage]')?.dataset.quarter })`).catch(() => null);
    throw new Error(`Timed out waiting for ${label}; last=${JSON.stringify(last)}; state=${JSON.stringify(state)}`);
  };
  const waitForNavigation = async (href, start = noJsNavigation.length, timeout = 10000) => {
    const deadline = Date.now() + timeout;
    let navigation;
    while (Date.now() < deadline) {
      const events = noJsNavigation.slice(start).filter(event => event.sessionId === sessionId);
      const requested = events.findIndex(event => event.event === 'Page.frameRequestedNavigation' && event.detail.reason === 'anchorClick' && event.detail.url === href);
      const begun = events.findIndex((event, index) => index > requested && event.event === 'Page.frameStartedNavigating' && event.detail.url === href && event.detail.navigationType === 'differentDocument');
      if (requested >= 0 && begun >= 0) {
        const frameId = events[begun].detail.frameId;
        const loaderId = events[begun].detail.loaderId;
        const committed = events.findIndex((event, index) => index > begun && event.event === 'Page.frameNavigated' && event.detail.frame.id === frameId && event.detail.frame.loaderId === loaderId && event.detail.frame.url === href);
        const stopped = events.findIndex((event, index) => index > committed && event.event === 'Page.frameStoppedLoading' && event.detail.frameId === frameId);
        navigation = { href, loaderId, frameId, requested: requested >= 0, committed: committed >= 0, stopped: stopped >= 0 };
        if (committed >= 0 && stopped >= 0) return navigation;
      }
      await sleep(25);
    }
    const state = await evaluate(`({ href: location.href, ready: document.readyState, phase: document.querySelector('[data-sg-stage]')?.dataset.phase, year: document.querySelector('[data-sg-stage]')?.dataset.year, quarter: document.querySelector('[data-sg-stage]')?.dataset.quarter })`).catch(error => ({ error: error.message }));
    throw new Error(`Timed out waiting for anchor-click loader ${href}; navigation=${JSON.stringify(navigation)}; state=${JSON.stringify(state)}; events=${JSON.stringify(noJsNavigation.slice(start).filter(event => event.sessionId === sessionId))}`);
  };
  const media = async (reduce = true, dark = false) => {
    await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }, { name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });
    await evaluate(`document.documentElement.classList.toggle('dark', ${dark})`);
    await sleep(100);
  };
  const viewport = async (width, height = 1000, touch = false) => {
    await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch });
    await command('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 1 });
    await sleep(120);
  };
  const navigate = async route => {
    const href = base + route;
    await command('Page.navigate', { url: href });
    await wait(`location.href === ${JSON.stringify(href)} && document.readyState === 'complete' && !!document.querySelector('#sg-main')`, `loaded ${route}`);
    if (!noJs && route.startsWith('/season/')) await wait(`!document.querySelector('[data-sg-draw]')?.hidden && document.querySelector('.sg-season-painting')?.width > 1`, 'real season initialization');
    await sleep(180);
  };
  const center = async selector => {
  await evaluate(`(() => { const link = document.querySelector(${JSON.stringify(selector)}); if (!link || link.hidden) throw new Error('Missing visible target ' + ${JSON.stringify(selector)}); link.scrollIntoView({ block: 'center', behavior: 'instant' }); return true; })()`);
  const inspect = () => evaluate(`(() => {
    const link = document.querySelector(${JSON.stringify(selector)});
    const bounds = link.getBoundingClientRect();
    const across = bounds.left + bounds.width / 2, down = bounds.top + bounds.height / 2;
    const hit = document.elementFromPoint(across, down);
    return { x: across, y: down, hit: hit === link || link.contains(hit), label: hit?.className, width: bounds.width, height: bounds.height, href: link.href, document: location.href, ready: document.readyState, fonts: document.fonts?.status, scrollY, top: bounds.top, left: bounds.left, clock: performance.now(), viewport: { width: innerWidth, height: innerHeight, offsetTop: visualViewport?.offsetTop, pageTop: visualViewport?.pageTop } };
  })()`);
  const deadline = Date.now() + 5000;
  let point, previous, reflows = 0;
  while (Date.now() < deadline) {
    point = await inspect();
    const stable = point.hit && point.fonts !== 'loading' && previous?.fonts !== 'loading' && previous && point.x === previous.x && point.y === previous.y && point.width === previous.width && point.height === previous.height;
    if (stable) { point.reflows = reflows; break; }
    if (previous && (point.x !== previous.x || point.y !== previous.y || point.width !== previous.width || point.height !== previous.height)) reflows++;
    previous = point;
    await sleep(25);
  }
    assert.ok(point.hit && point.width > 0 && point.height > 0, `Target center is obscured or moving: ${selector} ${JSON.stringify(point)}`);
    assert.ok(point.fonts !== 'loading' && previous && point.x === previous.x && point.y === previous.y, `Target geometry did not settle before click: ${selector} ${JSON.stringify({ point, previous })}`);
    return point;
  };
  const click = async (selector, touch = false) => {
    const point = await center(selector);
    const navigationStart = noJsNavigation.length;
    const requestStart = requests.length;
    if (touch) {
      await command('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: point.x, y: point.y, id: 1 }] });
      await command('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await command('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
      await command('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
    }
    if (noJs) noJsClicks.push({ selector, time: Date.now(), point, navigationStart, requestStart });
    return { ...point, navigationStart };
  };
  const settled = async (slug, year, mode = 'term') => {
    await wait(`(() => { const scene = document.querySelector('[data-sg-stage]'); const query = new URLSearchParams(location.search); return scene && query.get('t') === ${JSON.stringify(slug)} && query.get('y') === ${JSON.stringify(String(year))} && scene.dataset.year === ${JSON.stringify(String(year))} && scene.dataset.mode === ${JSON.stringify(mode)} && !document.documentElement.classList.contains('sg-navigating') && !document.querySelector('#sg-main').hasAttribute('aria-busy'); })()`, `settled ${slug}/${year}/${mode}`);
    return evaluate(`({ title: document.title, heading: document.querySelector('[data-sg-orbit-title]').textContent.trim(), phase: Number(document.querySelector('[data-sg-stage]').dataset.phase), year: Number(document.querySelector('[data-sg-stage]').dataset.year), canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') })`);
  };
  const screenshot = async name => {
    const { data } = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const file = path.join(evidence, name + '.png');
    await fs.writeFile(file, Buffer.from(data, 'base64')); screenshots.push(file); return file;
  };
  const drag = async (waypoints, cancel = false) => {
    const [first, ...rest] = waypoints;
    await command('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: first[0], y: first[1], id: 1 }] });
    let previous = first;
    for (const point of rest) {
      for (let step = 1; step <= 7; step++) {
        await command('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: previous[0] + (point[0] - previous[0]) * step / 7, y: previous[1] + (point[1] - previous[1]) * step / 7, id: 1 }] });
        await sleep(10);
      }
      previous = point;
    }
    await command('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
  };
  const gesture = async () => evaluate(`(() => { window.scrollTo({ top: 0, behavior: 'instant' }); const stage = document.querySelector('[data-sg-stage]'); const bounds = stage.getBoundingClientRect(); const across = bounds.left + bounds.width * .72, down = bounds.top + bounds.height * .56; if (document.elementFromPoint(across, down)?.closest('a')) throw new Error('Gesture start overlaps an action'); return { x: across, y: down, stride: Math.max(48, stage.clientWidth * .12) * 1.08 }; })()`);
  return { targetId, command, evaluate, wait, waitForNavigation, media, viewport, navigate, center, click, settled, screenshot, drag, gesture };
}

const clockExpression = `(() => {
  const nativeFrame = window.requestAnimationFrame, nativeCancel = window.cancelAnimationFrame;
  const priorNow = Object.getOwnPropertyDescriptor(performance, 'now');
  const start = performance.now(), callbacks = new Map(); let now = start, identifier = 1000000000;
  const canvas = document.querySelector('.sg-season-painting'), context = canvas.getContext('2d');
  const pixels = () => context.getImageData(0, 0, canvas.width, canvas.height).data;
  window.requestAnimationFrame = callback => { callbacks.set(++identifier, callback); return identifier; };
  window.cancelAnimationFrame = handle => { if (!callbacks.delete(handle)) nativeCancel(handle); };
  Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
  window.__qaClock = { before: pixels(), frames: [], canvas,
    step: elapsed => { now = start + elapsed; const batch = [...callbacks.values()]; callbacks.clear(); for (const callback of batch) callback(now); },
    capture: () => pixels(),
    restore: () => { window.requestAnimationFrame = nativeFrame; window.cancelAnimationFrame = nativeCancel; if (priorNow) Object.defineProperty(performance, 'now', priorNow); else delete performance.now; for (const callback of callbacks.values()) nativeFrame(callback); callbacks.clear(); }
  };
  return { width: canvas.width, height: canvas.height };
})()`;
const scoreFramesExpression = `(() => {
  const { before, after, frames, canvas } = window.__qaClock;
  const score = (data, amount) => { let channels = 0, failures = 0, transparent = 0, maxError = 0; const bands = Array.from({ length: 8 }, () => ({ channels: 0, failures: 0 }));
    for (let offset = 0; offset < data.length; offset += 4) {
      if (data[offset + 3] !== 255) transparent++;
      const band = bands[Math.min(7, Math.floor((offset / 4 % canvas.width) / canvas.width * 8))];
      for (let channel = 0; channel < 3; channel++) { const expected = before[offset + channel] + (after[offset + channel] - before[offset + channel]) * amount; const error = Math.abs(data[offset + channel] - Math.round(expected)); channels++; band.channels++; maxError = Math.max(maxError, error); if (error > 2) { failures++; band.failures++; } }
    }
    return { channels, failures, transparent, maxError, bands };
  };
  const measured = frames.map(({ time, pixels }) => ({ time, alpha: 1 - Math.pow(1 - time / 760, 2.5), ...score(pixels, 1 - Math.pow(1 - time / 760, 2.5)) }));
  const hardSeam = new Uint8ClampedArray(before.length);
  for (let offset = 0; offset < before.length; offset += 4) hardSeam.set((offset / 4 % canvas.width < canvas.width / 2 ? before : after).subarray(offset, offset + 4), offset);
  return { width: canvas.width, height: canvas.height, frames: measured, knownBadHardSeam: score(hardSeam, .5) };
})()`;

try {
  assert.ok(Number(process.versions.node.split('.')[0]) >= 22 && typeof WebSocket === 'function', 'Node 22+ with native WebSocket is required.');
  await run(php, ['--version'], { timeout: 5000 });
  const manifest = JSON.parse(await fs.readFile(path.join(dist, '.vite/manifest.json'), 'utf8'));
  const entry = manifest['src/scripts/main.ts'];
  assert.ok(entry?.file && entry.css?.length, 'Build real dist main CSS/JS before running browser QA.');
  for (const file of [entry.file, ...entry.css]) await fs.access(path.join(dist, file));
  shell = await fs.readFile(path.join(dist, 'preview-season.html'), 'utf8');
  postShell = await fs.readFile(path.join(dist, 'preview-post.html'), 'utf8');
  assert.ok(shell.includes(`src="/${entry.file}"`) && shell.includes(`href="/${entry.css[0]}"`), 'Regenerate the preview shell after the latest build.');
  await startServer(); await startBrowser();
  const testPage = await page(); await testPage.viewport(1024); await testPage.media(true, false);

  await check('24-term navigation: real native links, URL, heading, canonical, and rendered range stay aligned', async () => {
    await testPage.navigate('/season/?t=lichun&y=2026'); await testPage.media(true, false);
    const visited = [];
    for (let phase = 0; phase < 24; phase++) {
      const slug = terms[phase], year = phase >= 22 ? 2027 : 2026;
      if (phase % 6 === 0 && phase) await testPage.click(`[data-quarter-link="${Math.floor(phase / 6)}"]`);
      await testPage.wait(`!document.querySelector('.sg-river-term[data-year="${year}"][data-slug="${slug}"]').hidden`, `visible ${slug}`);
      await testPage.click(`.sg-river-term[data-year="${year}"][data-slug="${slug}"]`);
      const state = await testPage.settled(slug, year);
      assert.equal(state.phase, phase); assert.ok(state.title.includes(state.heading));
      const canonical = new URL(state.canonical, base);
      assert.equal(canonical.searchParams.get('t'), slug); assert.equal(canonical.searchParams.get('y'), String(year));
      assert.equal(await testPage.evaluate(`document.querySelector('.sg-range-title').textContent.trim()`), state.heading);
      visited.push({ slug, year, phase });
    }
    return visited;
  });
  await check('water: an actual center click compares the same term and current-season link returns to real today', async () => {
    await testPage.navigate('/season/?t=liqiu&y=2025'); await testPage.media(true, false);
    const counterpart = await testPage.evaluate(`new URL(document.querySelector('.sg-river-tide').href).searchParams.get('y')`);
    await testPage.click('.sg-river-tide'); await testPage.settled('liqiu', Number(counterpart));
    assert.equal(await testPage.evaluate(`document.querySelector('[data-sg-orbit-title]').textContent.trim()`), '立秋');
    await testPage.click('.sg-season-today');
    await testPage.wait(`location.pathname === '/season/' && !location.search && !document.documentElement.classList.contains('sg-navigating')`, 'real today route');
    const today = await fixture('');
    assert.equal(await testPage.evaluate('document.title'), today.title);
    assert.equal(await testPage.evaluate(`document.querySelector('link[rel="canonical"]').getAttribute('href')`), today.canonical);
    return { comparisonYear: Number(counterpart), todayCanonical: today.canonical };
  });
  await check('deep links: three hou and gong URLs preserve dates, selected content, canonical, and winter year', async () => {
    await testPage.navigate('/season/?t=dongzhi&y=2026'); await testPage.media(true, false);
    await testPage.click('.sg-season-almanac summary');
    const houLinks = await testPage.evaluate(`[...document.querySelectorAll('.sg-range-hou-btn')].map(link => ({ href: link.pathname + link.search, name: link.querySelector('.sg-range-hou-name').textContent }))`);
    assert.equal(houLinks.length, 3);
    for (let index = 0; index < houLinks.length; index++) {
      await testPage.navigate(houLinks[index].href);
      assert.equal(await testPage.evaluate(`document.querySelector('[data-sg-stage]').dataset.mode`), 'day');
      assert.ok(await testPage.evaluate(`document.querySelector('.sg-range-sub').textContent.includes(${JSON.stringify(houLinks[index].name)})`));
      assert.equal(await testPage.evaluate(`document.querySelector('link[rel="canonical"]').getAttribute('href')`), '/season/?t=dongzhi&y=2026');
    }
    await testPage.navigate('/season/?t=xiaohan&y=2025'); await testPage.media(true, false); await testPage.click('.sg-season-almanac summary');
    await testPage.click('.sg-season-meta a');
    await testPage.wait(`location.search === '?g=capricorn&y=2024' && document.querySelector('[data-sg-stage]')?.dataset.mode === 'gong' && !document.documentElement.classList.contains('sg-navigating')`, 'cross-year Capricorn');
    assert.ok(await testPage.evaluate(`document.querySelector('#sg-main').textContent.includes('小寒 <窗花>')`));
    return houLinks;
  });
  await check('calendar bounds and keyboard: 1900 Xiaohan and 2100 winter solstice never expose out-of-range navigation', async () => {
    for (const [slug, year, missingStep, comparison] of [['xiaohan', 1900, -1, 1901], ['dongzhi', 2100, 1, 2099]]) {
      await testPage.navigate(`/season/?t=${slug}&y=${year}`); await testPage.media(true, false);
      assert.equal(await testPage.evaluate(`document.querySelector('[data-step="${missingStep}"]')`), null);
      const years = await testPage.evaluate(`[...document.querySelectorAll('#sg-main a[href*="y="]')].map(link => Number(new URL(link.href).searchParams.get('y')))`);
      assert.ok(years.every(value => value >= 1900 && value <= 2100));
      const target = await testPage.evaluate(`new URL(document.querySelector('.sg-river-tide').href).searchParams.get('y')`); assert.equal(Number(target), comparison);
      const bounds = await testPage.evaluate(`(() => {
        const stage = document.querySelector('[data-sg-stage]');
        const terms = document.querySelector('.sg-river-terms');
        const visible = [...terms.querySelectorAll('.sg-river-term')].filter(term => !term.hidden);
        const rectangle = element => { const box = element.getBoundingClientRect(); return { left: box.left, top: box.top, width: box.width, height: box.height }; };
        return { stage: rectangle(stage), terms: rectangle(terms), visible: visible.map(term => { const box = rectangle(term); const across = box.left + box.width / 2, down = box.top + box.height / 2; const hit = document.elementFromPoint(across, down); return { slug: term.dataset.slug, ...box, hit: hit === term || term.contains(hit) }; }) };
      })()`);
      assert.ok(bounds.terms.width >= bounds.stage.width * .6, `Term strip too narrow at ${slug}/${year}: ${JSON.stringify(bounds)}`);
      const expectedVisible = slug === 'xiaohan' && year === 1900
        ? 2
        : slug === 'dongzhi' && year === 2100
          ? 4
          : 6;
      assert.equal(bounds.visible.length, expectedVisible, `Expected ${expectedVisible} visible terms at ${slug}/${year}: ${JSON.stringify(bounds)}`);
      assert.ok(bounds.visible.every(term => term.hit && term.width > 0 && term.height > 0), `Term center is not hittable at ${slug}/${year}: ${JSON.stringify(bounds)}`);
    }
    await testPage.navigate('/season/?t=dongzhi&y=2026'); await testPage.media(true, false);
    await testPage.evaluate(`document.querySelector('.sg-river-term[aria-current]').focus()`);
    await testPage.command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    await testPage.command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    await testPage.settled('xiaohan', 2027);
  });
  await check('history and PJAX: browser back/forward remounts one scene without replacing the document', async () => {
    await testPage.navigate('/season/?t=lichun&y=2026'); await testPage.media(true, false);
    const token = await testPage.evaluate('window.__qaDocumentToken');
    await testPage.click('.sg-river-step[data-step="1"]'); await testPage.settled('yushui', 2026);
    await testPage.evaluate('history.back()'); await testPage.settled('lichun', 2026);
    await testPage.evaluate('history.forward()'); await testPage.settled('yushui', 2026);
    assert.equal(await testPage.evaluate('window.__qaDocumentToken'), token);
    assert.equal(await testPage.evaluate(`document.querySelectorAll('.sg-season-painting').length`), 1);
    assert.equal(await testPage.evaluate(`(getEventListeners(document.querySelector('[data-sg-stage]')).pointerdown || []).length`), 1);
  });
  await check('rapid selection: interrupted transitions finish at the final real URL without a stranded busy state', async () => {
    await testPage.navigate('/season/?t=lichun&y=2026'); await testPage.media(false, false);
    const token = await testPage.evaluate('window.__qaDocumentToken');
    for (const slug of ['yushui', 'jingzhe', 'chunfen', 'qingming']) { await testPage.click(`.sg-river-term[data-year="2026"][data-slug="${slug}"]`); await sleep(35); }
    await testPage.settled('qingming', 2026); assert.equal(await testPage.evaluate('window.__qaDocumentToken'), token);
  });
  for (const reduce of [false, true]) await check(`touch: swipe, first following tap, return-to-origin cancellation, vertical scroll, and pointer cancellation (${reduce ? 'reduced' : 'normal'} motion)`, async () => {
    await testPage.viewport(390, 900, true); await testPage.navigate('/season/?t=lichun&y=2026'); await testPage.media(reduce, false);
    let point = await testPage.gesture();
    await testPage.drag([[point.x, point.y], [point.x - point.stride, point.y + 2]]); await testPage.settled('yushui', 2026);
    await testPage.click('.sg-river-term[data-year="2026"][data-slug="jingzhe"]', true); await testPage.settled('jingzhe', 2026);
    point = await testPage.gesture();
    const before = await testPage.evaluate('location.href'), start = requests.length;
    await testPage.drag([[point.x, point.y], [point.x - point.stride, point.y], [point.x, point.y]]); await sleep(400);
    assert.equal(await testPage.evaluate('location.href'), before);
    assert.equal(requests.slice(start).filter(item => item.navigation).length, 0, 'return-to-origin drag must not request another term');
    point = await testPage.gesture();
    await testPage.drag([[point.x, point.y], [point.x + 2, point.y - 115]]); await sleep(200);
    assert.equal(await testPage.evaluate('location.href'), before, 'vertical document scrolling must not choose a term');
    point = await testPage.gesture();
    await testPage.drag([[point.x, point.y], [point.x - point.stride, point.y]], true); await sleep(200);
    assert.equal(await testPage.evaluate('location.href'), before, 'touch cancellation must preserve selection');
    await testPage.click('.sg-river-term[data-year="2026"][data-slug="chunfen"]', true); await testPage.settled('chunfen', 2026);
  });
  await check('pending transition: a drag back to origin cancels the old request and resumes the intended selection', async () => {
    await testPage.viewport(390, 900, true); await testPage.navigate('/season/?t=lichun&y=2026'); await testPage.media(false, false);
    await testPage.click('.sg-river-term[data-year="2026"][data-slug="yushui"]', true);
    const point = await testPage.gesture(); await testPage.drag([[point.x, point.y], [point.x - point.stride, point.y], [point.x, point.y]]);
    await testPage.settled('yushui', 2026);
  });
  for (const width of [320, 390, 736, 1024]) for (const dark of [false, true]) await check(`layout: ${width}px ${dark ? 'dark' : 'light'} uses real photo fixture with disjoint, hittable actions`, async () => {
    await testPage.viewport(width, 1000, width <= 390); await testPage.navigate('/season/?t=liqiu&y=2025&photo=1'); await testPage.media(true, dark);
    await testPage.evaluate(`window.scrollTo({ top: 0, behavior: 'instant' })`); await sleep(120);
    const layout = await testPage.evaluate(`(() => {
      const stage = document.querySelector('[data-sg-stage]'), canvas = stage.querySelector('.sg-season-painting');
      const rect = element => { const bounds = element.getBoundingClientRect(); return { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom, width: bounds.width, height: bounds.height }; };
      const actions = [...stage.querySelectorAll('.sg-river-photo, .sg-river-boat, .sg-river-tide')].filter(link => !link.hidden).map(link => { const bounds = rect(link), hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2); return { name: link.className, ...bounds, hit: link === hit || link.contains(hit), href: link.getAttribute('href') }; });
      return { width: innerWidth, html: document.documentElement.scrollWidth, body: document.body.scrollWidth, dark: document.documentElement.classList.contains('dark'), stage: rect(stage), canvas: { ...rect(canvas), widthPixels: canvas.width, heightPixels: canvas.height }, actions, overflow: [...stage.querySelectorAll('.sg-river-mast, .sg-river-inscription, .sg-river-strip')].filter(element => { const bounds = rect(element); return bounds.left < -1 || bounds.right > innerWidth + 1; }).map(element => element.className) };
    })()`);
    await testPage.screenshot(`season-${width}-${dark ? 'dark' : 'light'}-photo`);
    assert.equal(layout.dark, dark); assert.ok(layout.html <= width + 1 && layout.body <= width + 1 && !layout.overflow.length, JSON.stringify(layout));
    assert.ok(layout.canvas.widthPixels > 1 && layout.canvas.heightPixels > 1); assert.equal(layout.actions.length, 3);
    for (const action of layout.actions) assert.ok(action.hit && action.left >= layout.stage.left - 1 && action.right <= layout.stage.right + 1, JSON.stringify(action));
    for (let first = 0; first < layout.actions.length; first++) for (let next = first + 1; next < layout.actions.length; next++) {
      const before = layout.actions[first], after = layout.actions[next];
      assert.ok(Math.min(before.right, after.right) - Math.max(before.left, after.left) <= 0 || Math.min(before.bottom, after.bottom) - Math.max(before.top, after.top) <= 0, `Action bounds overlap: ${JSON.stringify([before, after])}`);
    }
    return layout;
  });
  await check('real article and photograph: center clicks reach native destinations and return through history', async () => {
    await testPage.viewport(390, 1000, true); await testPage.navigate('/season/?t=liqiu&y=2025&photo=1'); await testPage.media(true, false);
    assert.equal(await testPage.evaluate(`document.querySelector('.sg-river-boat').getAttribute('href')`), '/archives/6/');
    assert.equal(await testPage.evaluate(`document.querySelector('.sg-river-photo').getAttribute('href')`), '/img/bg-1.svg');
    await testPage.click('.sg-river-photo');
    let photoTarget;
    for (let attempt = 0; attempt < 50; attempt++) {
      photoTarget = (await send('Target.getTargets')).targetInfos.find(target => target.url === base + '/img/bg-1.svg');
      if (photoTarget) break; await sleep(50);
    }
    assert.ok(photoTarget, 'Native photo link must open the original fixture image.');
    await send('Target.closeTarget', { targetId: photoTarget.targetId }); await testPage.command('Page.bringToFront');
    await testPage.click('.sg-river-boat'); await testPage.wait(`location.pathname === '/archives/6/' && !document.documentElement.classList.contains('sg-navigating') && !document.querySelector('[data-sg-stage]')`, 'real article destination');
    await testPage.evaluate('history.back()'); await testPage.wait(`location.search === '?t=liqiu&y=2025&photo=1' && !!document.querySelector('.sg-season-painting') && !document.documentElement.classList.contains('sg-navigating')`, 'river remount after article');
  });
  await testPage.viewport(736, 1000); await testPage.media(false, false);
  for (const [name, selector, slug] of [['adjacent', '.sg-river-term[data-year="2026"][data-slug="yushui"]', 'yushui'], ['cross-season', '[data-quarter-link="1"]', 'lixia']]) await check(`full-frame blending: ${name} 25/50/75% frames are uniform same-position alpha, with no hard edge or transparent hole`, async () => {
    await testPage.navigate('/season/?t=lichun&y=2026'); await testPage.media(false, false); await sleep(200);
    await testPage.center(selector);
    await testPage.evaluate(clockExpression);
    try {
      await testPage.click(selector);
      for (const time of [190, 380, 570]) {
        const image = await testPage.evaluate(`(() => { const clock = window.__qaClock; clock.step(${time}); clock.frames.push({ time: ${time}, pixels: clock.capture() }); return clock.canvas.toDataURL('image/png').split(',')[1]; })()`);
        const file = path.join(evidence, `season-${name}-${Math.round(time / 7.6)}pct.png`);
        await fs.writeFile(file, Buffer.from(image, 'base64')); screenshots.push(file);
      }
      await testPage.evaluate(`window.__qaClock.step(760); window.__qaClock.after = window.__qaClock.capture()`);
      const scores = await testPage.evaluate(scoreFramesExpression);
      assert.ok(scores.knownBadHardSeam.failures > scores.knownBadHardSeam.channels * .01, 'Known hard-seam counterexample must fail this pixel assertion.');
      for (const frame of scores.frames) assert.ok(frame.failures === 0 && frame.transparent === 0, JSON.stringify(frame));
      return scores;
    } finally { await testPage.evaluate('window.__qaClock.restore()').catch(() => {}); await testPage.settled(slug, 2026); }
  });
  await check('no JS: original term, season, water, and article anchors remain usable without enhancement', async () => {
    const noJsPage = await page({ noJs: true }); await noJsPage.viewport(390, 1000); await noJsPage.media(true, false);
    const repeats = Number(process.env.SG_SEASON_NOJS_REPEATS || 1);
    assert.ok(Number.isInteger(repeats) && repeats > 0 && repeats <= 50);
    let waterNavigation, quarterNavigation;
    for (let cycle = 0; cycle < repeats; cycle++) {
      await noJsPage.navigate('/season/?t=liqiu&y=2025');
      assert.equal(await noJsPage.evaluate(`document.querySelector('.sg-river-boat').getAttribute('href')`), '/archives/6/');
      const target = await noJsPage.evaluate(`document.querySelector('.sg-river-tide').pathname + document.querySelector('.sg-river-tide').search`);
      const targetHref = new URL(target, base).href;
      const targetYear = new URL(targetHref).searchParams.get('y');
      const waterClick = await noJsPage.click('.sg-river-tide');
      waterNavigation = await noJsPage.waitForNavigation(targetHref, waterClick.navigationStart);
      const waterState = await noJsPage.evaluate(`({ href: location.href, ready: document.readyState, year: document.querySelector('[data-sg-stage]')?.dataset.year })`);
      assert.equal(waterState.href, targetHref, 'Water anchor must navigate to its actual destination.');
      assert.equal(waterState.ready, 'complete', 'Water destination loader must finish before state inspection.');
      assert.equal(waterState.year, targetYear, 'Water destination must retain the linked year.');
      const quarterTarget = await noJsPage.evaluate(`(() => { const link = document.querySelector('[data-quarter-link="0"]'); if (!link) throw new Error('Missing no-JS season link'); return link.href; })()`);
      const quarterClick = await noJsPage.click('[data-quarter-link="0"]');
      quarterNavigation = await noJsPage.waitForNavigation(quarterTarget, quarterClick.navigationStart);
      const quarterState = await noJsPage.evaluate(`({ href: location.href, ready: document.readyState, quarter: document.querySelector('[data-sg-stage]')?.dataset.quarter, year: document.querySelector('[data-sg-stage]')?.dataset.year })`);
      assert.equal(quarterState.href, quarterTarget, 'Quarter anchor must navigate to its actual destination.');
      assert.equal(quarterState.ready, 'complete', 'Quarter destination loader must finish before state inspection.');
      assert.equal(quarterState.quarter, '0');
      assert.equal(quarterState.year, targetYear);
    }
    await noJsPage.screenshot('season-390-no-js');
    return { repeats, clicks: noJsClicks.length, centers: noJsClicks.map(({ selector, point }) => ({ selector, hit: point.hit, fonts: point.fonts, reflows: point.reflows })), waterNavigation, quarterNavigation };
  });
  await check('runtime: real built assets produce no JS exception or unexplained resource failure; off-origin HTTP is blocked', async () => {
    assert.deepEqual(consoleProblems, []); assert.deepEqual(resourceProblems, []);
    return { requests: requests.length, blockedExternal: [...new Set(blockedExternal)] };
  });
} catch (error) {
  results.push({ name: 'browser QA setup or unhandled failure', ok: false, error: error.stack || String(error) }); console.error(error.stack || error);
} finally {
  try { await cleanup(); } catch (error) { results.push({ name: 'temporary browser/server cleanup', ok: false, error: error.stack || String(error) }); console.error(error); }
  const failed = results.filter(result => !result.ok);
  const report = { passed: results.length - failed.length, total: results.length, skipped, evidence, php, screenshots, results, consoleProblems, resourceProblems, blockedExternal: [...new Set(blockedExternal)], noJsClicks, noJsNavigation, noJsRequests: requests.filter((request, index) => index >= (noJsClicks[0]?.requestStart ?? requests.length)), limitations: ['The actual PHP page/partials, built production JavaScript and CSS are exercised; database rows and the explicit photo option come only from the test-season.php fixture.', 'Article destinations use the built preview-post shell, not a live Typecho installation.', 'Pixel checks freeze the browser frame clock after initialization, without replacing production drawing/navigation functions; perceptual aesthetics still require visual review.', 'External preview-shell telemetry is blocked before network dispatch; no off-origin HTTP is allowed.'] };
  await fs.writeFile(path.join(evidence, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`\nSeason browser QA: ${report.passed}/${report.total} passed. Report: ${path.join(evidence, 'report.json')}`);
  if (failed.length) process.exitCode = 1;
}
