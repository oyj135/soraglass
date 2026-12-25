/** Small dependency-free CDP fixture host. Bundles in memory; never writes dist/. */
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const run = promisify(execFile);
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function browserFixture({ fixture, entry = '', styles, json, ignoreCss = false }) {
  const scratch = process.env.TMPDIR || os.tmpdir();
  const evidence = await fs.mkdtemp(path.join(scratch, 'sg-accessibility-'));
  const profile = path.join(evidence, 'profile');
  await fs.mkdir(profile);
  const php = process.env.PHP_BINARY || (existsSync('D:/php82/php.exe') ? 'D:/php82/php.exe' : 'php');
  const chrome = [process.env.CHROME_BIN, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome'].filter(Boolean).find(existsSync);
  assert.ok(chrome, 'Chrome/Edge required; no successful skip');
  const bundle = entry ? (await build({
    stdin: { contents: entry, resolveDir: root, loader: 'ts' },
    bundle: true,
    write: false,
    format: 'esm',
    target: 'es2020',
    ...(ignoreCss ? { plugins: [{
      name: 'fixture-ignore-css',
      setup(buildContext) {
        buildContext.onResolve({ filter: /\.css$/ }, args => ({ path: args.path, namespace: 'fixture-css' }));
        buildContext.onLoad({ filter: /.*/, namespace: 'fixture-css' }, () => ({ contents: '', loader: 'js' }));
      },
    }] } : {}),
  })).outputFiles[0].text : '';
  // Compile the real stylesheet cascade in memory, without Vite/dist races.
  const css = styles === 'theme'
    ? (await (await import('@tailwindcss/node')).compile(await fs.readFile(path.join(root, 'src/styles/main.css'), 'utf8'), { base: path.join(root, 'src/styles'), onDependency() {} })).build([])
    : (await Promise.all(styles.map(file => fs.readFile(path.join(root, file), 'utf8')))).join('\n');
  let base, ws, child, stopped, sequence = 0;
  const pending = new Map(), sockets = new Set(), problems = [];
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, base);
      if (url.pathname === '/favicon.ico') return void res.writeHead(204).end();
      if (url.pathname === '/entry.js') return void res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(bundle);
      if (url.pathname === '/theme.css') return void res.writeHead(200, { 'Content-Type': 'text/css' }).end(css);
      if (/^\/files\/lxgwwenkai-[\w-]+\.woff2$/.test(url.pathname)) {
        const file = path.join(root, 'node_modules/lxgw-wenkai-webfont', url.pathname);
        return void res.writeHead(200, { 'Content-Type': 'font/woff2' }).end(await fs.readFile(file));
      }
      if (url.pathname === '/cover.svg') return void res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="white"/></svg>');
      if (url.pathname === '/home-cover.svg') return void res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#8ca6ac"/><stop offset=".55" stop-color="#d2b994"/><stop offset="1" stop-color="#6b8790"/></linearGradient><linearGradient id="water" x2="0" y2="1"><stop stop-color="#627c7e"/><stop offset="1" stop-color="#263f48"/></linearGradient></defs><rect width="960" height="540" fill="url(#sky)"/><circle cx="735" cy="150" r="82" fill="#f1d6a2" opacity=".9"/><path d="M0 285 150 205l116 80 180-146 176 146 140-112 198 112v255H0Z" fill="#748478"/><path d="m0 329 179-93 143 83 170-116 172 122 126-83 170 93v211H0Z" fill="#526c68"/><path d="M0 350c166-33 298-20 452 1s325 24 508-10v199H0Z" fill="url(#water)"/><path d="M90 385h260m90 32h390M145 468h218m330-22h190" stroke="#d0b88b" stroke-opacity=".42" stroke-width="5"/></svg>');
      if (json && url.searchParams.has('sg-search')) {
        const payload = await json(url.searchParams.get('sg-search'));
        return void res.writeHead(payload.status || 200, { 'Content-Type': 'application/json' }).end(JSON.stringify(payload.body));
      }
      const { stdout, stderr } = await run(php, [path.join(root, fixture), base, req.url], { cwd: root, timeout: 10000 });
      if (stderr) throw new Error(stderr);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(stdout);
    } catch (error) { problems.push(String(error)); res.writeHead(500).end(String(error)); }
  });
  server.on('connection', socket => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('CDP timeout ' + method)); }, 10000);
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  async function close() {
    if (ws?.readyState === WebSocket.OPEN) await send('Browser.close').catch(() => {});
    ws?.close();
    if (child && child.exitCode === null) {
      await Promise.race([stopped, sleep(2000)]);
      if (child.exitCode === null) {
        if (process.platform === 'win32') {
          await run('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { timeout: 3000 }).catch(() => {});
          if (child.exitCode === null) child.kill();
        } else {
          child.kill('SIGKILL');
        }
        await Promise.race([stopped, sleep(2000)]);
      }
    }
    if (stopped) await Promise.race([stopped, sleep(2000)]);
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => server.close(resolve));
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
  try {
    child = spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
    let launchError;
    child.on('error', error => { launchError = error; });
    stopped = new Promise(resolve => child.once('close', resolve));
    let endpoint;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (launchError) throw launchError;
      const lines = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').then(text => text.trim().split(/\r?\n/), () => []);
      if (Number(lines[0])) { endpoint = `ws://127.0.0.1:${lines[0]}${lines[1]}`; break; }
      await sleep(100);
    }
    assert.ok(endpoint, `Chromium did not create DevToolsActivePort in ${profile}`);
    ws = new WebSocket(endpoint);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for Chromium DevTools websocket')), 10000);
      ws.onopen = () => { clearTimeout(timer); resolve(); };
      ws.onerror = () => { clearTimeout(timer); reject(new Error('Chromium DevTools websocket failed to open')); };
    });
    ws.onmessage = event => {
      const message = JSON.parse(event.data), request = pending.get(message.id);
      if (request) { clearTimeout(request.timer); pending.delete(message.id); message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result); }
      if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails);
    };
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const command = (method, params = {}, targetSessionId = sessionId) => send(method, params, targetSessionId);
    await command('Page.enable'); await command('Runtime.enable');
    const evaluate = async expression => {
      const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    };
    const wait = async expression => {
      for (let attempt = 0; attempt < 100; attempt++) { if (await evaluate(expression)) return; await sleep(50); }
      throw new Error('Timed out: ' + expression + '; state=' + JSON.stringify(await evaluate(`({url:location.href, text:document.body.innerText.slice(0,600), ready:document.readyState})`)) + '; server=' + JSON.stringify(problems));
    };
    const navigate = async (route = '/') => {
      await command('Page.navigate', { url: base + route });
      await wait(`location.href === ${JSON.stringify(base + route)} && document.readyState === 'complete' && !!document.querySelector('#sg-main')`);
    };
    const key = async (key, code = key, modifiers = 0) => {
      const keyCode = { Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38, Tab: 9, k: 75 }[key];
      await command('Input.dispatchKeyEvent', { type: 'keyDown', key, code, modifiers, windowsVirtualKeyCode: keyCode, ...(key === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}) });
      await command('Input.dispatchKeyEvent', { type: 'keyUp', key, code, modifiers, windowsVirtualKeyCode: keyCode });
    };
    const screenshot = async name => {
      const { data } = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      const file = path.join(evidence, name + '.png'); await fs.writeFile(file, Buffer.from(data, 'base64')); console.log('SHOT ' + file);
      return file;
    };
    return { base, evidence, problems, command, evaluate, wait, navigate, key, screenshot, close };
  } catch (error) { await close(); throw error; }
}
