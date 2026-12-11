#!/usr/bin/env node
/** Real production player + Chromium/CDP, bundled in memory (never writes dist).
 * Synthetic local WAV fixtures make network/playback assertions deterministic;
 * only explicitly named race/error cases replace the browser's play() boundary.
 * Run: node scripts/test-player-loading.mjs (Node 22+, Chrome/Edge or CHROME_BIN).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const { outputFiles } = await build({
  stdin: { contents: "export { initPlayer } from './src/scripts/modules/player'; export { disposePage } from './src/scripts/modules/lifecycle';", resolveDir: root, loader: 'ts' },
  bundle: true, write: false, format: 'iife', globalName: 'playerModule', platform: 'browser',
});
const chrome = [process.env.CHROME_BIN,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/google-chrome',
].filter(Boolean).find(existsSync);
assert.ok(chrome, 'Chrome/Edge is required; set CHROME_BIN (never silently skip)');

const controls = kind => `<section data-sg-${kind}>
  <span data-sg-track-title></span><span data-sg-track-artist></span>
  <span data-sg-playback-status></span><span data-sg-time-current></span><span data-sg-time-total></span>
  <button data-sg-play>Play</button><button data-sg-prev>Prev</button><button data-sg-next>Next</button>
  <button data-sg-mode>Mode</button><button data-sg-mute>Mute</button>
  <input data-sg-progress type="range" min="0" max="1000" value="0">
  <canvas data-sg-wave width="200" height="40"></canvas></section>`;
const markup = `${controls('player')}${controls('music')}
  <button class="sg-song" data-sg-track="0">Track A</button>
  <button class="sg-song" data-sg-track="1">Track B</button>
  <button class="sg-song" data-sg-track="2">Track C</button>`;
const scenarios = new Map(), requests = [];
let scenarioId = 0;
// 120 seconds of silent, mono PCM: a real decodable, seekable audio response.
const wav = Buffer.alloc(44 + 120 * 8000 * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/player.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(outputFiles[0].text); return;
  }
  if (url.pathname.startsWith('/media/')) {
    const id = Number(url.pathname.split('/')[2]);
    requests.push({ id, method: req.method, path: url.pathname });
    if (scenarios.get(id)?.slow) return; // Deliberately hung upstream, released on cleanup.
    if (scenarios.get(id)?.broken) { res.writeHead(404).end(); return; }
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    const start = range ? Number(range[1]) : 0;
    const end = range?.[2] ? Math.min(Number(range[2]), wav.length - 1) : wav.length - 1;
    res.writeHead(range ? 206 : 200, { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1, 'Cache-Control': 'no-store',
      ...(range ? { 'Content-Range': `bytes ${start}-${end}/${wav.length}` } : {}),
    });
    res.end(req.method === 'HEAD' ? undefined : wav.subarray(start, end + 1)); return;
  }
  if (url.pathname !== '/') { res.writeHead(204).end(); return; }
  const id = Number(url.searchParams.get('case'));
  const options = scenarios.get(id) || {};
  const playlist = options.empty ? [] : ['A', 'B', 'C'].map((title, index) => ({
    title: `Track ${title}`, artist: `Artist ${title}`, url: `/media/${id}/${index}.wav`,
    lrc: '[00:00.00]Fixture lyric\n[00:30.00]Later lyric',
  }));
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(`<!doctype html>
    <html><body><div id="page">${markup}</div><button id="unrelated">Unrelated click</button>
    <div data-sg-toast></div><audio data-sg-audio preload="metadata"></audio>
    <script>
      if (!${Boolean(options.preserveStore)}) {
        localStorage.clear();
        const saved = ${JSON.stringify(options.saved ?? null)};
        if (saved) localStorage.setItem('sg-player', JSON.stringify(saved));
      }
      window.SG = { playlist: ${JSON.stringify(playlist)} };
      window.audio = document.querySelector('[data-sg-audio]');
      window.calls = { load: 0, play: 0, src: [] };
      const nativeSrc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
      Object.defineProperty(audio, 'src', { get() { return nativeSrc.get.call(this); },
        set(value) { calls.src.push(value); nativeSrc.set.call(this, value); } });
      const nativeLoad = audio.load.bind(audio), nativePlay = audio.play.bind(audio);
      audio.load = () => { calls.load++; return nativeLoad(); };
      audio.play = () => { calls.play++; return nativePlay(); };
      window.loaded = false; window.addEventListener('load', () => { window.loaded = true; });
      window.pageMarkup = ${JSON.stringify(markup)};
    </script><script src="/player.js"></script><script>
      playerModule.initPlayer(); window.initialized = true;
      window.remount = () => { playerModule.disposePage(); document.querySelector('#page').innerHTML = pageMarkup; playerModule.initPlayer(); };
    </script></body></html>`);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const scratch = process.env.SG_TEST_SCRATCH || (process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'hermes/cache/scratch') : os.tmpdir());
await fs.mkdir(scratch, { recursive: true });
const profile = await fs.mkdtemp(path.join(scratch, 'sg-player-test-'));
const child = spawn(chrome, ['--headless=new', '--no-sandbox', '--no-first-run', '--no-default-browser-check',
  '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let ws, sessionId, messageId = 0;
const pending = new Map();
const failures = [], browserErrors = [];
function send(method, params = {}, session = sessionId) {
  const id = ++messageId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 10000);
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params, ...(session ? { sessionId: session } : {}) }));
  });
}
async function evaluate(expression, userGesture = false) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture });
  assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description || result.exceptionDetails?.text);
  return result.result.value;
}
async function until(expression, message, timeout = 4000) {
  const end = Date.now() + timeout;
  do { if (await evaluate(expression)) return; await sleep(30); } while (Date.now() < end);
  assert.fail(message);
}
async function open(options = {}) {
  const id = ++scenarioId; scenarios.set(id, options);
  await send('Page.navigate', { url: `${origin}/?case=${id}` });
  await until(`location.search === '?case=${id}' && window.initialized`, 'player did not initialize');
  return id;
}
const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`, true);
const snapshot = () => evaluate(`({ src: audio.getAttribute('src'), preload: audio.preload, paused: audio.paused,
  time: audio.currentTime, volume: audio.volume, calls, loaded, title: document.querySelector('[data-sg-track-title]').textContent,
  status: document.querySelector('[data-sg-playback-status]').textContent,
  saved: JSON.parse(localStorage.getItem('sg-player')), toast: document.querySelector('[data-sg-toast]').textContent })`);
const tests = [];
const test = (name, run) => tests.push([name, run]);

test('cold start paints metadata without binding/loading/requesting any audio stream', async () => {
  const id = await open({ slow: true });
  await sleep(200);
  const state = await snapshot();
  assert.equal(state.title, 'Track A');
  assert.equal(state.volume, .8, 'missing saved volume must use the default level');
  assert.equal(state.src, null, 'initial render must not assign audio.src');
  assert.equal(state.preload, 'none');
  assert.equal(state.calls.load, 0, 'initial render must not call audio.load()');
  assert.equal(state.calls.play, 0);
  assert.deepEqual(requests.filter(item => item.id === id), [], 'even a hung upstream must not receive a request');
  assert.equal(state.loaded, true, 'page load must finish independently of a hung audio endpoint');
});

test('restoring a previously playing session waits for a player action, not unrelated pointer input', async () => {
  const id = await open({ slow: true, saved: { index: 1, time: 37, playing: true, volume: .35, mode: 'single' } });
  await evaluate("document.querySelector('#unrelated').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))", true);
  await sleep(200);
  const state = await snapshot();
  assert.equal(state.title, 'Track B');
  assert.equal(state.volume, .35);
  assert.equal(state.calls.play, 0, 'saved.playing must not attempt autoplay');
  assert.equal(state.src, null);
  assert.equal(state.loaded, true);
  assert.deepEqual(requests.filter(item => item.id === id), []);
});

test('explicit play binds the selected stream; pause/resume and PJAX keep its source and position', async () => {
  const id = await open();
  await click('[data-sg-play]');
  await until('!audio.paused && audio.readyState >= 2', 'explicit play must start real browser playback');
  let state = await snapshot();
  assert.equal(state.src, `/media/${id}/0.wav`);
  assert.equal(state.calls.load, 1);
  assert.equal(state.calls.play, 1);
  assert.ok(requests.some(item => item.id === id), 'server must see a stream request only after play');
  await evaluate('audio.currentTime = 12');
  await click('[data-sg-play]');
  assert.equal((await snapshot()).paused, true);
  await evaluate('window.oldAudio = audio; remount()');
  assert.equal(await evaluate('audio === oldAudio'), true);
  await click('[data-sg-music] [data-sg-play]');
  await until('!audio.paused', 'remounted control must resume the persistent audio');
  state = await snapshot();
  assert.ok(state.time >= 12);
  assert.equal(state.calls.load, 1, 'resume/PJAX must not reload a stream');
  assert.equal(state.calls.play, 2, 'remount must not duplicate control listeners');
  await evaluate('remount()');
  assert.equal((await snapshot()).paused, false, 'playing audio survives page disposal/remount');
});

test('saved volume restores and persists unchanged with mute/mode before first play', async () => {
  await open({ saved: { index: 1, time: 37, playing: true, volume: .35, mode: 'single' } });
  assert.equal(await evaluate('audio.volume'), .35, 'stored volume must restore without a volume control');
  assert.equal(await evaluate("document.querySelector('[data-sg-volume], [data-sg-volume-value], #sg-music-volume, input[type=range][aria-label=\"音量\"]') === null"), true,
    'music fixture must not contain a volume input or percentage label');
  await click('[data-sg-mute]');
  assert.equal(await evaluate('audio.muted'), true);
  await click('[data-sg-mute]');
  assert.equal(await evaluate('audio.muted'), false, 'mute button must unmute without slider input');
  await click('[data-sg-mode]');
  await evaluate("window.dispatchEvent(new Event('pagehide'))");
  let state = await snapshot();
  assert.equal(state.saved.time, 37, 'unloaded currentTime=0 must not erase the saved position');
  assert.equal(state.saved.index, 1);
  assert.equal(state.saved.volume, .35, 'mode/mute changes must preserve the restored volume');
  assert.equal(state.saved.mode, 'random');
  assert.equal(state.saved.playing, false);
  await click('[data-sg-play]');
  await until('audio.currentTime >= 37 && audio.readyState >= 2', 'first explicit play must restore deferred progress');
  state = await snapshot();
  assert.equal(state.title, 'Track B');
  await evaluate("audio.currentTime = 50; audio.dispatchEvent(new Event('loadedmetadata'))");
  assert.ok((await snapshot()).time >= 50, 'duplicate metadata must not seek back again');
});

test('legacy zero volume stays silent and persists zero until explicitly unmuted', async () => {
  const id = await open({ saved: { index: 1, time: 37, playing: false, volume: 0, mode: 'single' } });
  assert.equal(await evaluate('audio.volume'), 0, 'restoring zero must not raise the volume without user intent');
  assert.equal(await evaluate('audio.muted'), true, 'legacy zero volume must expose a usable unmute action');
  assert.equal(await evaluate(`[...document.querySelectorAll('[data-sg-mute]')].every(button => button.getAttribute('aria-label') === '取消静音' && button.classList.contains('is-active'))`), true);
  await evaluate("window.dispatchEvent(new Event('pagehide')); remount()");
  const state = await snapshot();
  assert.equal(state.volume, 0);
  assert.equal(state.saved.volume, 0, 'pagehide must preserve zero until the user chooses unmute');
  assert.equal(await evaluate('audio.muted'), true, 'PJAX must preserve the initial silent state');
  assert.equal(state.src, null);
  assert.equal(state.calls.load, 0);
  assert.equal(state.calls.play, 0);
  assert.deepEqual(requests.filter(item => item.id === id), []);
});

test('one unmute recovers legacy zero volume and survives PJAX and a full reload', async () => {
  const id = await open({ saved: { index: 1, time: 37, playing: false, volume: 0, mode: 'single' } });
  await click('[data-sg-music] [data-sg-mute]');
  assert.equal(await evaluate('audio.muted'), false, 'one explicit unmute must make the player audible');
  let state = await snapshot();
  assert.equal(state.volume, .8, 'unmuting the old zero level must restore the default audible volume');
  assert.equal(state.saved.volume, .8, 'the recovered volume must be saved immediately');
  assert.equal(state.saved.index, 1);
  assert.equal(state.saved.time, 37);
  assert.equal(state.saved.mode, 'single');
  await evaluate('remount()');
  assert.equal(await evaluate('audio.volume === .8 && !audio.muted'), true, 'PJAX must keep the recovered audible state');
  assert.equal(await evaluate(`[...document.querySelectorAll('[data-sg-mute]')].every(button => button.getAttribute('aria-label') === '静音' && !button.classList.contains('is-active'))`), true);
  scenarios.set(id, { preserveStore: true });
  await evaluate('window.initialized = false');
  await send('Page.reload');
  await until('window.initialized && document.readyState === "complete"', 'reloaded player did not initialize');
  state = await snapshot();
  assert.equal(state.volume, .8, 'a full reload must restore the recovered volume from actual storage');
  assert.equal(await evaluate('audio.muted'), false);
  assert.equal(state.saved.volume, .8);
  assert.equal(state.title, 'Track B');
  assert.equal(state.src, null);
  assert.equal(state.calls.load, 0);
  assert.equal(state.calls.play, 0);
  assert.deepEqual(requests.filter(item => item.id === id), [], 'unmute/remount/reload must not load an audio stream');
});

test('next/previous and playlist selection play explicitly without inheriting another track restore offset', async () => {
  const id = await open({ saved: { index: 1, time: 37, playing: true, volume: .35, mode: 'loop' } });
  await click('[data-sg-next]');
  await until('!audio.paused && audio.readyState >= 2', 'next must play selected track');
  let state = await snapshot();
  assert.equal(state.title, 'Track C');
  assert.equal(state.src, `/media/${id}/2.wav`);
  assert.ok(state.time < 3, `next track must start from zero, not restored ${state.time}`);
  await click('[data-sg-prev]');
  await until(`audio.getAttribute('src') === '/media/${id}/1.wav' && audio.readyState >= 2`, 'previous must select B');
  await click('.sg-song[data-sg-track="0"]');
  await until(`audio.getAttribute('src') === '/media/${id}/0.wav' && audio.readyState >= 2`, 'playlist selection must play A');
  state = await snapshot();
  assert.equal(state.calls.load, 3);
  assert.equal(state.calls.play, 3);
});

test('blocked playback retries only from player controls, never a later unrelated pointerdown', async () => {
  await open();
  await evaluate(`window.allowPlay = audio.play.bind(audio); audio.play = () => {
    calls.play++; return Promise.reject(new DOMException('Fixture policy denial', 'NotAllowedError')); };`);
  await click('[data-sg-play]');
  await until("document.querySelector('[data-sg-player]').classList.contains('is-blocked')", 'blocked state must be visible');
  await evaluate("document.querySelector('#unrelated').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))", true);
  await sleep(80);
  assert.equal((await snapshot()).calls.play, 1, 'an unrelated click must not retry playback');
  await evaluate('audio.play = allowPlay; remount()');
  assert.equal(await evaluate("document.querySelector('[data-sg-player]').classList.contains('is-blocked')"), true, 'PJAX must preserve the actionable blocked state');
  await click('[data-sg-play]');
  await until('!audio.paused && audio.readyState >= 2', 'explicit retry must work');
  assert.equal(await evaluate("document.querySelector('[data-sg-player]').classList.contains('is-blocked')"), false);
});

test('a rejected old play promise cannot skip the new track selected while it was pending', async () => {
  const id = await open();
  await evaluate(`window.normalPlay = audio.play.bind(audio); audio.play = () => {
    calls.play++; return new Promise((resolve, reject) => { window.rejectOldPlay = reject; }); };`);
  await click('[data-sg-play]');
  await evaluate('audio.play = normalPlay');
  await click('[data-sg-next]');
  await until('!audio.paused && audio.readyState >= 2', 'new selected track must play');
  await evaluate("rejectOldPlay(new DOMException('Late failure', 'NotSupportedError'))");
  await sleep(100);
  const state = await snapshot();
  assert.equal(state.src, `/media/${id}/1.wav`, 'stale rejection must not advance the new track');
  assert.equal(state.title, 'Track B');
  assert.equal(state.calls.play, 2);
});

test('pause cancels a pending play intent so a late rejection cannot start another track', async () => {
  const id = await open({ slow: true });
  await evaluate(`window.normalPlay = audio.play.bind(audio); audio.play = () => {
    void normalPlay().catch(() => {});
    return new Promise((resolve, reject) => { window.rejectPausedPlay = reject; }); };`);
  await click('[data-sg-play]');
  assert.equal((await snapshot()).paused, false, 'native pending play enters a cancellable state');
  await click('[data-sg-play]');
  await evaluate("audio.play = normalPlay; rejectPausedPlay(new DOMException('Late failure', 'NotSupportedError'))");
  await sleep(100);
  const state = await snapshot();
  assert.equal(state.paused, true, 'late failure must not restart playback after pause');
  assert.equal(state.src, `/media/${id}/0.wav`);
  assert.equal(state.calls.play, 1);
});

test('all unavailable streams stop after one playlist pass and an explicit later retry can recover', async () => {
  const id = await open({ broken: true });
  await click('[data-sg-play]');
  await until("document.querySelector('[data-sg-toast]').textContent.includes('歌单里的音频')", 'all-failed playlist must terminate', 2500);
  const state = await snapshot();
  assert.equal(state.calls.play, 3, 'each of three failed tracks is attempted once, not an endless loop');
  assert.equal(state.paused, true);
  assert.equal(await evaluate("document.querySelector('[data-sg-play]').getAttribute('aria-pressed')"), 'false', 'failed audio must not leave the play button active');
  await evaluate('remount()');
  assert.equal(await evaluate("document.querySelector('[data-sg-player]').classList.contains('is-error')"), true, 'error state must survive PJAX');
  assert.equal((await snapshot()).status, '音频暂不可用');
  const count = requests.filter(item => item.id === id).length;
  await sleep(200);
  assert.equal(requests.filter(item => item.id === id).length, count, 'failure must stop new stream requests');
  scenarios.set(id, { broken: false });
  await click('[data-sg-play]');
  await until('!audio.paused && audio.readyState >= 2', 'explicit retry should reload a previously failed source');
});

test('idle PJAX, mute and mode changes remain metadata-only and preserve saved volume', async () => {
  const id = await open({ saved: { index: 2, time: 22, playing: false, volume: .6, mode: 'single' } });
  assert.equal(await evaluate('audio.volume'), .6, 'stored volume must restore');
  assert.equal(await evaluate("document.querySelector('[data-sg-volume], [data-sg-volume-value], #sg-music-volume, input[type=range][aria-label=\"音量\"]') === null"), true,
    'music fixture must not contain a volume input or percentage label');
  await evaluate('remount(); remount()');
  await click('[data-sg-mute]');
  assert.equal(await evaluate('audio.muted'), true);
  await click('[data-sg-mute]');
  assert.equal(await evaluate('audio.muted'), false, 'mute button must unmute without slider input');
  assert.equal(await evaluate('audio.volume'), .6, 'mute toggles must not change volume');
  await click('[data-sg-mode]');
  await sleep(80);
  const state = await snapshot();
  assert.equal(state.src, null);
  assert.equal(state.calls.load, 0);
  assert.equal(state.calls.play, 0);
  assert.equal(state.title, 'Track C');
  assert.equal(state.saved.time, 22);
  assert.equal(state.saved.volume, .6, 'mute/mode changes must persist the restored volume unchanged');
  assert.equal(state.saved.mode, 'random');
  assert.deepEqual(requests.filter(item => item.id === id), []);
});

test('keyboard play works, single repeat retains the source, and loop ended advances', async () => {
  await open();
  await evaluate("document.querySelector('[data-sg-play]').focus()");
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await until('!audio.paused && audio.readyState >= 2', 'keyboard activation must start playback');
  await click('[data-sg-mode]'); // loop -> single
  await evaluate("audio.currentTime = 20; audio.dispatchEvent(new Event('ended'))");
  assert.ok((await snapshot()).time < 3);
  assert.equal((await snapshot()).calls.load, 1);
  await click('[data-sg-mode]'); await click('[data-sg-mode]'); // random -> loop
  await evaluate("audio.dispatchEvent(new Event('ended'))");
  await until("document.querySelector('[data-sg-track-title]').textContent === 'Track B' && audio.readyState >= 2", 'loop end must advance');
});

test('AbortError never skips or arms a global retry', async () => {
  const id = await open();
  await evaluate(`audio.play = () => { calls.play++; return Promise.reject(new DOMException('Cancelled', 'AbortError')); };`);
  await click('[data-sg-play]');
  await sleep(80);
  const state = await snapshot();
  assert.equal(state.src, `/media/${id}/0.wav`);
  assert.equal(state.calls.play, 1);
  assert.equal(state.toast, '');
  assert.equal(await evaluate("document.querySelector('[data-sg-player]').classList.contains('is-blocked')"), false);
});

test('empty playlists disable controls and issue no stream request', async () => {
  const id = await open({ empty: true });
  const state = await snapshot();
  assert.equal(state.title, '歌单为空');
  assert.equal(state.src, null);
  assert.equal(state.calls.load, 0);
  assert.equal(state.calls.play, 0);
  assert.equal(await evaluate("document.querySelector('[data-sg-play]').disabled"), true);
  assert.deepEqual(requests.filter(item => item.id === id), []);
});

try {
  let port;
  for (let i = 0; i < 100; i++) {
    try { port = Number((await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); } catch { /* wait for browser */ }
    if (port) break;
    assert.equal(child.exitCode, null, 'Chrome exited before CDP was ready'); await sleep(100);
  }
  assert.ok(port, 'Chrome CDP did not start');
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.method === 'Runtime.exceptionThrown') browserErrors.push(msg.params.exceptionDetails);
    if (!pending.has(msg.id)) return;
    const item = pending.get(msg.id); pending.delete(msg.id); clearTimeout(item.timer);
    if (msg.error) item.reject(new Error(msg.error.message)); else item.resolve(msg.result);
  };
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
  await send('Runtime.enable'); await send('Page.enable');
  for (const [name, run] of tests) {
    try { await run(); console.log(`PASS ${name}`); }
    catch (error) { failures.push(name); console.error(`FAIL ${name}\n${error.stack}`); }
  }
  if (browserErrors.length) { failures.push('uncaught browser errors'); console.error(JSON.stringify(browserErrors)); }
  console.log(`Player loading: ${tests.length - failures.length}/${tests.length} passed (${version.Browser})`);
  process.exitCode = failures.length ? 1 : 0;
} finally {
  try { if (ws?.readyState === WebSocket.OPEN) await send('Browser.close', {}, undefined); } catch { /* browser may already be gone */ }
  ws?.close();
  for (const item of pending.values()) clearTimeout(item.timer);
  if (child.exitCode === null) {
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), sleep(1500)]);
    if (child.exitCode === null) child.kill();
  }
  server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  await fs.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
}
