#!/usr/bin/env node
/** Run the real analytics.ts in a deterministic browser/clock VM, without a browser or PHP. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const here = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(here, '../src/scripts/modules/analytics.ts');
const compiled = ts.transpileModule(await fs.readFile(sourcePath, 'utf8'), {
  fileName: sourcePath,
  reportDiagnostics: true,
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});
const diagnostics = (compiled.diagnostics ?? []).filter(item => item.category === ts.DiagnosticCategory.Error);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {
  getCurrentDirectory: () => path.dirname(sourcePath),
  getCanonicalFileName: value => value,
  getNewLine: () => '\n',
}));

const serverDay = '2026-12-03';
const response = (status = 200, body = { ok: true, day: serverDay }) => ({
  status, ok: status >= 200 && status < 300, json: async () => body,
});
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
// Fetch -> async JSON -> result -> catch may need several native promise turns.
const settle = async () => { for (let i = 0; i < 16; i += 1) await Promise.resolve(); };

function target(extra = {}) {
  const listeners = new Map();
  return {
    ...extra,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    emit(type) { for (const fn of [...(listeners.get(type) ?? [])]) fn({ type }); },
  };
}

function harness(options = {}) {
  let now = 0, nextTimer = 1, randomCalls = 0;
  const timers = new Map();
  const requests = [];
  const document = target({ visibilityState: options.visibility ?? 'visible', referrer: options.referrer ?? '' });
  const location = new URL(options.href ?? 'https://site.example/article/first?private_query=one');
  const window = target({ SG: { analytics: {
    enabled: true, endpoint: 'https://site.example/?sg-analytics=collect', cid: 1,
    ...options.config,
  } } });
  const navigator = { doNotTrack: options.dnt ?? '0', globalPrivacyControl: options.gpc ?? false };
  let owner = { aborted: false, events: [], disposers: new Set() };
  const schedule = (fn, ms, interval = 0) => {
    const id = nextTimer++;
    timers.set(id, { fn, due: now + ms, interval });
    return id;
  };
  const lifecycle = {
    onPageDispose(fn) {
      const current = owner;
      current.disposers.add(fn);
      return () => current.disposers.delete(fn);
    },
    pageOn(eventTarget, type, fn) {
      eventTarget.addEventListener(type, fn);
      owner.events.push(() => eventTarget.removeEventListener(type, fn));
    },
    pageInterval(fn, ms) {
      const current = owner;
      const id = schedule(() => { if (!current.aborted) fn(); }, ms, ms);
      lifecycle.onPageDispose(() => timers.delete(id));
      return id;
    },
    pageTimeout(fn, ms) {
      const current = owner;
      let remove = () => {};
      const id = schedule(() => { remove(); if (!current.aborted) fn(); }, ms);
      remove = lifecycle.onPageDispose(() => timers.delete(id));
      return id;
    },
  };
  const module = { exports: {} };
  const context = vm.createContext({
    module, exports: module.exports,
    require(name) {
      assert.equal(name, './lifecycle', 'only lifecycle browser services may be substituted');
      return lifecycle;
    },
    URL, window, document, location, navigator,
    crypto: options.crypto === false ? undefined : {
      getRandomValues(bytes) {
        randomCalls += 1;
        for (let i = 0; i < bytes.length; i += 1) bytes[i] = (randomCalls * 31 + i) % 256;
        return bytes;
      },
    },
    performance: { now: () => now },
    fetch(input, init) {
      const request = {
        url: String(input), at: now, body: JSON.parse(init.body), wire: init.body,
        method: init.method, credentials: init.credentials, keepalive: init.keepalive,
        headers: { ...init.headers }, referrer: init.referrer, referrerPolicy: init.referrerPolicy,
      };
      requests.push(request);
      try {
        const result = options.fetch?.(request, requests.length) ?? response();
        return result instanceof Error ? Promise.reject(result) : Promise.resolve(result);
      } catch (error) { return Promise.reject(error); }
    },
  });
  new vm.Script(compiled.outputText, { filename: sourcePath }).runInContext(context);
  const mount = async (config = undefined) => {
    if (config) window.SG.analytics = { ...window.SG.analytics, ...config };
    module.exports.initAnalytics();
    await settle();
  };
  const advance = async (ms) => {
    assert.ok(Number.isFinite(ms) && ms >= 0, 'advance requires a positive virtual duration');
    const until = now + ms;
    let runs = 0;
    while (true) {
      let selected;
      for (const entry of timers) {
        if (entry[1].due <= until && (!selected || entry[1].due < selected[1].due
            || (entry[1].due === selected[1].due && entry[0] < selected[0]))) selected = entry;
      }
      if (!selected) break;
      assert.ok(++runs < 10000, 'virtual timers must not spin without advancing');
      const [id, timer] = selected;
      now = timer.due;
      if (timer.interval) timer.due += timer.interval;
      else timers.delete(id);
      timer.fn();
      await settle();
    }
    now = until;
    await settle();
  };
  const emit = async (eventTarget, type) => { eventTarget.emit(type); await settle(); };
  const visibility = async (state) => {
    document.visibilityState = state;
    await emit(document, 'visibilitychange');
  };
  const dispose = async () => {
    const previous = owner;
    previous.aborted = true;
    for (const remove of previous.events) remove();
    for (const fn of previous.disposers) fn();
    owner = { aborted: false, events: [], disposers: new Set() };
    await settle();
  };
  return {
    requests, document, window, location, navigator, mount, advance, visibility, dispose,
    online: () => emit(window, 'online'),
    pagehide: () => emit(window, 'pagehide'),
    pageshow: () => emit(window, 'pageshow'),
    pageviews: () => requests.filter(item => item.body.event === 'pageview'),
    readings: () => requests.filter(item => item.body.event === 'reading'),
    pendingTimers: () => timers.size,
    now: () => now,
  };
}

const tests = [];
const test = (name, run) => tests.push([name, run]);

test('network and 5xx retries preserve token, 1s/2s backoff, visible elapsed and server day', async () => {
  const h = harness({ fetch: (request, ordinal) => request.body.event !== 'pageview' ? response()
    : ordinal === 1 ? new Error('network offline') : ordinal === 2 ? response(503) : response() });
  await h.mount();
  assert.equal(h.pageviews().length, 1);
  await h.advance(999);
  assert.equal(h.pageviews().length, 1);
  await h.advance(1);
  assert.equal(h.pageviews().length, 2);
  await h.advance(1999);
  assert.equal(h.pageviews().length, 2);
  await h.advance(1);
  assert.deepEqual(h.pageviews().map(item => item.at), [0, 1000, 3000]);
  assert.equal(new Set(h.pageviews().map(item => item.body.page)).size, 1);
  await h.advance(2000);
  await h.visibility('hidden');
  assert.equal(h.readings().at(-1)?.body.seconds, 5, 'PV retries must not reset visible elapsed');
  assert.equal(h.readings().at(-1)?.body.day, serverDay);
});

test('failed pageviews stop after three attempts despite later timers/online/visibility events', async () => {
  const h = harness({ config: { cid: 0 }, fetch: () => response(503) });
  await h.mount();
  await h.advance(10000);
  await h.online();
  await h.visibility('hidden');
  await h.visibility('visible');
  await h.advance(60000);
  assert.equal(h.pageviews().length, 3);
  assert.equal(new Set(h.pageviews().map(item => item.body.page)).size, 1);
  assert.equal(h.pendingTimers(), 0);
});

test('dispose cancels scheduled retries and rejects late failures without scheduling more', async () => {
  const scheduled = harness({ config: { cid: 0 }, fetch: () => new Error('network') });
  await scheduled.mount();
  assert.equal(scheduled.pendingTimers(), 1);
  await scheduled.dispose();
  await scheduled.advance(10000);
  await scheduled.online();
  assert.equal(scheduled.pageviews().length, 1);
  assert.equal(scheduled.pendingTimers(), 0);
  const pending = deferred();
  const late = harness({ config: { cid: 0 }, fetch: () => pending.promise });
  await late.mount();
  await late.dispose();
  pending.reject(new Error('late network failure'));
  await settle();
  await late.advance(10000);
  assert.equal(late.pageviews().length, 1);
  assert.equal(late.pendingTimers(), 0);
});

test('4xx and ignored pageview responses are terminal', async () => {
  for (const terminal of [response(400), response(403), response(429), response(200, { ok: true, ignored: 'privacy-or-bot' })]) {
    const h = harness({ fetch: () => terminal });
    await h.mount();
    await h.advance(60000);
    await h.online();
    await h.visibility('hidden');
    await h.visibility('visible');
    assert.equal(h.requests.length, 1);
    await h.dispose();
  }
});

test('online retries an interrupted pageview without duplicate requests while one is pending', async () => {
  const pending = deferred();
  const h = harness({ config: { cid: 0 }, fetch: (request, ordinal) => ordinal === 1 ? new Error('offline') : pending.promise });
  await h.mount();
  await h.advance(250);
  await h.online();
  await h.online();
  assert.equal(h.pageviews().length, 2);
  await h.advance(1000); // Original queued retry is harmless while this request is in flight.
  assert.equal(h.pageviews().length, 2);
  pending.resolve(response());
  await settle();
  await h.online();
  assert.equal(h.pageviews().length, 2);
});

test('reading starts at exactly five cumulative visible seconds and excludes hidden time', async () => {
  const h = harness();
  await h.mount();
  await h.advance(4999);
  await h.visibility('hidden');
  assert.equal(h.readings().length, 0);
  await h.advance(120000);
  assert.equal(h.readings().length, 0);
  await h.visibility('visible');
  await h.advance(1);
  await h.visibility('hidden');
  assert.deepEqual(h.readings().map(item => item.body.seconds), [5]);
  await h.advance(60000);
  assert.equal(h.readings().length, 1);
  await h.visibility('visible');
  await h.advance(5000);
  await h.visibility('hidden');
  assert.deepEqual(h.readings().map(item => item.body.seconds), [5, 10]);
  await h.dispose();
  assert.equal(h.readings().length, 2, 'unchanged cumulative duration must not be resent');
});

test('reading flushes every 30 seconds, caps at 30 minutes and never sends a lower value', async () => {
  const h = harness();
  await h.mount();
  await h.advance(30000);
  assert.deepEqual(h.readings().map(item => item.body.seconds), [30]);
  await h.advance(1770000);
  assert.equal(h.readings().length, 60);
  assert.equal(h.readings().at(-1).body.seconds, 1800);
  await h.advance(300000);
  await h.visibility('hidden');
  await h.dispose();
  assert.equal(h.readings().length, 60);
  assert.ok(h.readings().every((item, index, list) => item.body.seconds <= 1800
    && (!index || item.body.seconds > list[index - 1].body.seconds)));
});

test('a failed reading can resend the same cumulative value and a success suppresses duplicates', async () => {
  let failed = false;
  const h = harness({ fetch: request => {
    if (request.body.event === 'reading' && !failed) { failed = true; return new Error('lost reading'); }
    return response();
  } });
  await h.mount();
  await h.advance(5000);
  await h.visibility('hidden');
  await h.visibility('visible');
  await h.visibility('hidden');
  await h.visibility('visible');
  assert.deepEqual(h.readings().map(item => item.body.seconds), [5, 5]);
});

test('initially hidden pages wait for visibility and ignore all earlier hidden time', async () => {
  const h = harness({ visibility: 'hidden' });
  await h.mount();
  await h.advance(120000);
  assert.equal(h.requests.length, 0);
  await h.visibility('visible');
  assert.equal(h.pageviews().length, 1);
  await h.advance(5000);
  await h.visibility('hidden');
  assert.equal(h.readings().at(-1)?.body.seconds, 5);
});

test('pagehide/pageshow exclude time away and dispose flushes the final visible duration', async () => {
  const h = harness();
  await h.mount();
  await h.advance(5000);
  // A hidden/BFCache document is not visible while the browser is showing another page.
  h.document.visibilityState = 'hidden';
  await h.pagehide();
  assert.equal(h.readings().at(-1)?.body.seconds, 5);
  await h.advance(120000);
  h.document.visibilityState = 'visible';
  await h.pageshow();
  await h.advance(5000);
  await h.dispose();
  assert.deepEqual(h.readings().map(item => item.body.seconds), [5, 10]);
  assert.equal(h.pendingTimers(), 0);
  await h.advance(60000);
  assert.equal(h.readings().length, 2);
});

test('late successful pageview after dispose flushes elapsed once using its original token/cid/day', async () => {
  const pending = deferred();
  const h = harness({ fetch: request => request.body.event === 'pageview' ? pending.promise : response() });
  await h.mount();
  await h.advance(7000);
  const page = h.pageviews()[0].body.page;
  await h.dispose();
  h.location.href = 'https://site.example/article/second';
  h.window.SG.analytics.cid = 7;
  pending.resolve(response(200, { ok: true, day: '2026-12-02' }));
  await settle();
  assert.deepEqual(h.readings().map(item => item.body), [{ event: 'reading', day: '2026-12-02', seconds: 7, page, cid: 1 }]);
  await h.advance(60000);
  assert.equal(h.readings().length, 1);
});

test('DNT/GPC, disabled configuration, missing crypto and cross-origin endpoints produce no requests', async () => {
  for (const options of [
    { dnt: '1' }, { gpc: true }, { config: { enabled: false } }, { crypto: false },
    { config: { endpoint: 'https://elsewhere.example/collect' } }, { config: { endpoint: 'https://[' } },
  ]) {
    const h = harness(options);
    await h.mount();
    await h.advance(60000);
    await h.visibility('hidden');
    await h.visibility('visible');
    await h.online();
    await h.dispose();
    assert.equal(h.requests.length, 0, JSON.stringify(options));
    assert.equal(h.pendingTimers(), 0);
  }
});

test('collect requests suppress the browser-generated Referer containing the current page URL', async () => {
  const h = harness({ href: 'https://site.example/private-slug?secret-page-token=yes' });
  await h.mount();
  await h.advance(5000);
  await h.visibility('hidden');
  for (const request of h.requests) {
    // Same-origin fetch otherwise inherits the document referrer policy and may send its full URL.
    assert.ok(request.referrerPolicy === 'no-referrer' || request.referrer === '',
      'collection must explicitly suppress the browser Referer, independently of the JSON payload');
  }
});

test('payload contains only category/opaque-token fields, never raw page/referrer URLs', async () => {
  const referrer = 'https://www.google.com/search?q=secret-referrer-token';
  const href = 'https://site.example/private-slug?secret-page-token=yes#secret-fragment';
  const h = harness({ referrer, href });
  await h.mount();
  await h.advance(5000);
  await h.visibility('hidden');
  assert.equal(h.pageviews()[0].body.source, 'search');
  for (const request of h.requests) {
    assert.equal(request.url, 'https://site.example/?sg-analytics=collect');
    assert.equal(request.method, 'POST');
    assert.equal(request.credentials, 'same-origin');
    assert.equal(request.keepalive, true);
    assert.deepEqual(request.headers, { 'Content-Type': 'application/json' });
    assert.match(request.body.page, /^[a-f0-9]{32}$/);
    assert.doesNotMatch(request.wire, /secret-|https?:|private-slug|google|referrer/i);
    assert.deepEqual(Object.keys(request.body).sort(), (request.body.event === 'pageview'
      ? ['event', 'source', 'page', 'cid'] : ['event', 'day', 'seconds', 'page', 'cid']).sort());
  }
});

test('PJAX mount receives a new token/cid and uses internal source from the previous page', async () => {
  const h = harness({ referrer: 'https://weibo.com/profile/secret-social-user' });
  await h.mount();
  await h.advance(6000);
  await h.dispose();
  h.location.href = 'https://site.example/article/second?secret-pjax-query=yes';
  await h.mount({ cid: 7 });
  assert.equal(h.pageviews().length, 2);
  assert.equal(h.pageviews()[0].body.source, 'social');
  assert.equal(h.pageviews()[1].body.source, 'internal');
  assert.notEqual(h.pageviews()[0].body.page, h.pageviews()[1].body.page);
  assert.equal(h.pageviews()[1].body.cid, 7);
  await h.advance(7000);
  await h.dispose();
  assert.deepEqual(h.readings().map(item => [item.body.cid, item.body.seconds]), [[1, 6], [7, 7]]);
  assert.equal(h.readings()[0].body.page, h.pageviews()[0].body.page);
  assert.equal(h.readings()[1].body.page, h.pageviews()[1].body.page);
  assert.equal(h.requests.some(item => /secret-|https?:|weibo/i.test(item.wire)), false);
});

test('non-article and unsafe cids produce pageviews with cid zero and no reading timers', async () => {
  for (const cid of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '1', null]) {
    const h = harness({ config: { cid } });
    await h.mount();
    await h.advance(60000);
    await h.visibility('hidden');
    await h.dispose();
    assert.equal(h.pageviews()[0].body.cid, 0);
    assert.equal(h.requests.length, 1);
    assert.equal(h.pendingTimers(), 0);
  }
});

let failed = 0;
for (const [name, run] of tests) {
  try { await run(); console.log(`PASS ${name}`); }
  catch (error) { failed += 1; console.error(`FAIL ${name}\n${error.stack ?? error}`); }
}
console.log(`${tests.length - failed}/${tests.length} analytics client test groups passed (real analytics.ts, TypeScript ${ts.version}, Node ${process.version})`);
if (failed) process.exitCode = 1;
