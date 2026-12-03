/**
 * Real Typecho/PDO SQLite analytics tests (no database/query mocks).
 * Usage: node scripts/test-analytics.mjs [php-binary] [typecho-root]
 * Or set PHP_BINARY and TYPECHO_ROOT. All databases are temporary and removed.
 * The Typecho root must contain var/Typecho/Db.php; its config is never loaded.
 */
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const php = process.argv[2] || process.env.PHP_BINARY || 'php';
let typecho = process.argv[3] || process.env.TYPECHO_ROOT || '';
if (!typecho) {
  for (const candidate of [path.resolve(root, '../typecho'), 'D:/typecho-sandbox']) {
    if (await fs.access(path.join(candidate, 'var/Typecho/Db.php')).then(() => true, () => false)) { typecho = candidate; break; }
  }
}
assert.ok(typecho, 'Supply a real Typecho root as the second argument or TYPECHO_ROOT');
await fs.access(path.join(typecho, 'var/Typecho/Db.php'));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'sg-analytics-test-'));
const fixture = path.join(here, 'test-analytics-fixture.php');
const results = [];
let server;
let serverStopped;
let serverLogs = '';
const envFor = database => ({ ...process.env, SG_ANALYTICS_TEST_TYPECHO: typecho, SG_ANALYTICS_TEST_DB: path.join(temporary, database) });
const invoke = async (mode, database = 'suite.sqlite') => {
  let result;
  try { result = await run(php, [fixture, mode], { cwd: root, env: envFor(database), timeout: 20000, maxBuffer: 1024 * 1024 }); }
  catch (error) {
    if (error.stdout?.trim().startsWith('{')) result = error;
    else throw error;
  }
  assert.equal(result.stderr, '', 'PHP fixture must emit no warnings');
  return JSON.parse(result.stdout);
};
const test = async (name, action) => {
  try { await action(); results.push({ name, ok: true }); console.log(`PASS ${name}`); }
  catch (error) { results.push({ name, ok: false, error: error.stack || String(error) }); console.error(`FAIL ${name}\n${error.stack || error}`); }
};
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/145.0';
const event = (id, cid = 1, source = 'direct') => ({ event: 'pageview', page: id.toString(16).padStart(32, '0'), cid, source });
let base;
const request = (method, target, body, headers = {}) => new Promise((resolve, reject) => {
  const value = typeof body === 'string' || body === undefined ? body : JSON.stringify(body);
  const req = http.request(new URL(target, base), { method, headers: { 'User-Agent': UA, ...headers } }, response => {
    const chunks = [];
    response.on('data', chunk => chunks.push(chunk));
    response.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      let json;
      try { json = text ? JSON.parse(text) : undefined; } catch {}
      resolve({ status: response.statusCode, headers: response.headers, text, json });
    });
  });
  req.setTimeout(5000, () => req.destroy(new Error('HTTP fixture request timed out')));
  req.on('error', reject);
  if (value !== undefined) req.write(value);
  req.end();
});
const collect = (body, headers = {}) => request('POST', '/?sg-analytics=collect', body, { Origin: base, 'Content-Type': 'application/json', ...headers });
const data = async (days = 7) => {
  const response = await request('GET', `/?sg-analytics=data&days=${days}`);
  assert.equal(response.status, 200, response.text);
  assert.equal(response.json?.ok, true, response.text);
  return response.json.data;
};
const rejected = (response, status) => {
  assert.equal(response.status, status, response.text);
  assert.equal(response.json?.ok, false, response.text);
  assert.match(response.headers['cache-control'] || '', /no-store/);
  assert.equal(response.headers['x-content-type-options'], 'nosniff');
  assert.equal(response.headers['set-cookie'], undefined, 'rejected request must not create visitor cookie');
};

try {
  const environment = await invoke('--environment');
  assert.equal(environment.adapter, 'Pdo_SQLite');
  assert.deepEqual(environment.queryParameters, ['query', 'op', 'action']);
  console.log(`Runtime PHP ${environment.php}, SQLite ${environment.sqlite}, real Typecho Db ${environment.typechoDb}`);
  const integration = await invoke('--suite');
  for (const item of integration.tests) {
    results.push(item);
    (item.ok ? console.log : console.error)(`${item.ok ? 'PASS' : 'FAIL'} ${item.name}${item.error ? `: ${item.error} (fixture line ${item.line})` : ''}`);
  }

  const reserve = net.createServer();
  await new Promise((resolve, reject) => { reserve.once('error', reject); reserve.listen(0, '127.0.0.1', resolve); });
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  base = `http://127.0.0.1:${port}`;
  server = spawn(php, ['-S', `127.0.0.1:${port}`, fixture], {
    cwd: root, env: { ...envFor('http.sqlite'), SG_ANALYTICS_TEST_SITE: base }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverError;
  server.once('error', error => { serverError = error; });
  serverStopped = new Promise(resolve => server.once('close', resolve));
  for (const stream of [server.stdout, server.stderr]) stream.on('data', chunk => { serverLogs = (serverLogs + chunk).slice(-20000); });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (serverError) throw serverError;
    if (server.exitCode !== null) throw new Error(`PHP server exited: ${serverLogs}`);
    try { ready = (await request('GET', '/ready')).json?.ready === true; } catch {}
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  assert.ok(ready, `PHP fixture did not start: ${serverLogs}`);

  await test('HTTP fresh data exposes null samples and supports range defaults, HEAD, and no-store headers', async () => {
    const initial = await data();
    assert.equal(initial.startedAt, null);
    assert.equal(initial.days, 7);
    assert.ok(initial.traffic.every(point => Object.values(point).every(value => value === null)));
    assert.equal((await data(90)).traffic.length, 90);
    assert.equal((await data(8)).days, 30);
    const invalidRange = await request('GET', '/?sg-analytics=data&days[]=7');
    assert.equal(invalidRange.status, 200);
    assert.equal(invalidRange.json.data.days, 30);
    const head = await request('HEAD', '/?sg-analytics=data');
    assert.equal(head.status, 200);
    assert.equal(head.text, '');
    assert.match(head.headers['cache-control'] || '', /private/);
    assert.match(head.headers['cache-control'] || '', /no-store/);
    assert.equal(head.headers['x-content-type-options'], 'nosniff');
  });

  await test('HTTP dispatch rejects unsupported methods, unknown actions, and array action values', async () => {
    const get = await request('GET', '/?sg-analytics=collect');
    rejected(get, 405);
    assert.equal(get.headers.allow, 'POST');
    const post = await request('POST', '/?sg-analytics=data', '{}');
    rejected(post, 405);
    assert.equal(post.headers.allow, 'GET, HEAD');
    rejected(await request('GET', '/?sg-analytics=missing'), 404);
    rejected(await request('GET', '/?sg-analytics[]=collect'), 404);
    const head = await request('HEAD', '/?sg-analytics=collect');
    assert.equal(head.status, 405);
    assert.equal(head.text, '');
  });

  await test('HTTP collector enforces exact origin scheme, host, port, fetch-site and valid Origin syntax', async () => {
    const invalid = [undefined, 'null', 'https://cross-site.invalid', base.replace('127.0.0.1', 'localhost'), base.replace('http:', 'https:'), `http://127.0.0.1:${port + 1}`, `http://user@127.0.0.1:${port}`, `${base}/`, `${base}/path`, `${base}?query=1`, `${base}#fragment`, `${base}, https://cross-site.invalid`];
    for (const origin of invalid) {
      const headers = { 'Content-Type': 'application/json' };
      if (origin !== undefined) headers.Origin = origin;
      rejected(await request('POST', '/?sg-analytics=collect', event(100), headers), 403);
    }
    for (const fetchSite of ['cross-site', 'same-site']) rejected(await collect(event(100), { 'Sec-Fetch-Site': fetchSite }), 403);
    assert.equal((await data()).startedAt, null, 'rejected cross-origin input cannot start collection');
  });

  await test('HTTP collector requires JSON media type, object body, bounded size and valid event types', async () => {
    for (const contentType of [undefined, 'text/plain', 'application/jsonp', 'application/json, text/plain']) {
      const headers = { Origin: base };
      if (contentType !== undefined) headers['Content-Type'] = contentType;
      rejected(await request('POST', '/?sg-analytics=collect', event(101), headers), 415);
    }
    for (const raw of ['', '{', '[]', 'null', 'true', '"string"', '{"event":', JSON.stringify({ nested: [[[[[[[[[1]]]]]]]]] })]) rejected(await collect(raw), 400);
    rejected(await collect(' '.repeat(2049)), 413);
    rejected(await collect({ ...event(101), pad: 'x'.repeat(2048) }), 413);
    for (const patch of [{ event: 'bogus' }, { event: [] }, { page: 'INVALID' }, { page: null }, { cid: -1 }, { cid: '1' }, { cid: null }, { source: null }, { source: 'https://sensitive.invalid/' }]) rejected(await collect({ ...event(101), ...patch }), 400);
    assert.equal((await data()).startedAt, null, 'bad requests do not create synthetic zero collection');
  });

  let cookie;
  let acceptedDay;
  await test('HTTP accepts exactly 2048 bytes, sets daily HttpOnly/SameSite cookie and counts a PV once', async () => {
    const payload = { ...event(110, 1, 'search'), pad: '' };
    payload.pad = 'x'.repeat(2048 - Buffer.byteLength(JSON.stringify(payload)));
    const raw = JSON.stringify(payload);
    assert.equal(Buffer.byteLength(raw), 2048);
    const accepted = await collect(raw, { 'Content-Type': 'application/json; charset=utf-8', 'Sec-Fetch-Site': 'same-origin' });
    assert.equal(accepted.status, 200, accepted.text);
    assert.equal(accepted.json?.ok, true, accepted.text);
    acceptedDay = accepted.json.day;
    const setCookie = accepted.headers['set-cookie']?.find(value => value.startsWith('sg_analytics_day='));
    assert.ok(setCookie, 'accepted PV creates daily cookie');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    assert.match(setCookie, /path=\//i);
    assert.doesNotMatch(setCookie, /;\s*secure/i, 'HTTP fixture cookie has no Secure flag');
    cookie = setCookie.split(';')[0];
    assert.match(decodeURIComponent(cookie), new RegExp(`^sg_analytics_day=${acceptedDay}\\.[a-f0-9]{32}$`));
    const expiry = /expires=([^;]+)/i.exec(setCookie)?.[1];
    assert.ok(expiry, 'daily cookie must expire');
    const nextSiteMidnight = new Date(new Date(`${acceptedDay}T00:00:00+08:00`).getTime() + 86400000).toISOString();
    assert.equal(new Date(expiry).toISOString(), nextSiteMidnight, 'expires exactly at next site midnight');
    const before = (await data()).totals;
    const retry = await collect(event(110, 1, 'search'), { Cookie: cookie });
    assert.equal(retry.status, 200, retry.text);
    assert.equal(retry.headers['set-cookie'], undefined, 'valid same-day cookie is reused');
    assert.deepEqual((await data()).totals, before, 'retry does not add any counters');
  });

  await test('HTTP cumulative reading requires accepted day/page/article and remains idempotent on retry', async () => {
    const baseline = (await data()).totals;
    const reading = { ...event(110), event: 'reading', day: acceptedDay, seconds: 15 };
    for (const patch of [{ seconds: 4 }, { seconds: 1801 }, { seconds: '15' }, { day: '2000-01-01' }, { day: null }]) rejected(await collect({ ...reading, ...patch }, { Cookie: cookie }), 400);
    for (const seconds of [15, 15, 45, 20]) {
      const response = await collect({ ...reading, seconds }, { Cookie: cookie });
      assert.equal(response.status, 200, response.text);
    }
    const actual = (await data()).totals;
    assert.equal(actual.seconds - baseline.seconds, 45);
    assert.equal(actual.sessions - baseline.sessions, 1);
    assert.equal(actual.pv, baseline.pv);
    assert.equal(actual.uv, baseline.uv);
    await collect({ ...reading, page: 'f'.repeat(32), seconds: 60 }, { Cookie: cookie });
    await collect({ ...reading, cid: 7, seconds: 60 }, { Cookie: cookie });
    assert.deepEqual((await data()).totals, actual, 'unmatched page/article cannot report reading');
  });

  await test('HTTP privacy signals and hidden/unknown content add no counters or cookies', async () => {
    const before = (await data()).totals;
    for (const headers of [{ DNT: '1' }, { 'Sec-GPC': '1' }, { 'User-Agent': 'Googlebot' }, { 'User-Agent': '' }, { 'User-Agent': 'HeadlessChrome' }]) {
      const response = await collect(event(120), headers);
      assert.equal(response.status, 200, response.text);
      assert.equal(response.json?.ignored, 'privacy-or-bot');
      assert.equal(response.headers['set-cookie'], undefined);
    }
    for (const cid of [2, 3, 4, 5, 6, 999999]) {
      const response = await collect(event(cid + 200, cid));
      assert.equal(response.status, 200, response.text);
      assert.equal(response.json?.ignored, 'non-public');
      assert.equal(response.headers['set-cookie'], undefined);
    }
    const after = await data();
    assert.deepEqual(after.totals, before);
    assert.doesNotMatch(JSON.stringify(after), /DO-NOT-LEAK|private-secret|draft-secret|protected-secret|future-secret/);
  });

  await test('HTTP distinct pages share daily UV, another cookie adds one UV, and public API dimensions agree', async () => {
    const before = (await data()).totals;
    const same = await collect(event(130, 7, 'social'), { Cookie: cookie });
    assert.equal(same.status, 200, same.text);
    const other = await collect(event(131, 0, 'internal'), { 'User-Agent': 'Mozilla/5.0 Android Mobile' });
    assert.equal(other.status, 200, other.text);
    const actual = await data();
    assert.equal(actual.totals.pv - before.pv, 2);
    assert.equal(actual.totals.uv - before.uv, 1);
    assert.equal(actual.sources.reduce((sum, item) => sum + item.value, 0), actual.totals.pv);
    assert.equal(actual.devices.reduce((sum, item) => sum + item.value, 0), actual.totals.pv);
    assert.ok(actual.topPosts.every(post => [1, 7].includes(post.cid)));
    assert.ok(actual.topPosts.every(post => post.title && post.url.startsWith(base)));
  });

  await test('stored schema contains only daily aggregates, hashes and bounded reading state', async () => {
    const snapshot = await invoke('--snapshot', 'http.sqlite');
    assert.deepEqual(snapshot.schema, { daily: ['day', 'metric', 'dimension', 'value'], visitors: ['day', 'visitor_hash'], pages: ['day', 'page_hash', 'cid', 'seconds'] });
    const stored = JSON.stringify(snapshot.rows);
    assert.doesNotMatch(stored, /Mozilla|Firefox|127\.0\.0\.1|DO-NOT-LEAK|http:\/\//);
    assert.ok(!stored.includes(decodeURIComponent(cookie.split('=')[1])), 'raw rotating cookie is never stored');
    assert.ok(snapshot.rows.visitors.every(row => /^[a-f0-9]{64}$/.test(row.visitor_hash)));
    assert.ok(snapshot.rows.pages.every(row => /^[a-f0-9]{64}$/.test(row.page_hash)));
  });
} finally {
  if (server && server.exitCode === null) server.kill();
  if (serverStopped) await serverStopped;
  assert.ok(path.resolve(temporary).startsWith(path.resolve(os.tmpdir()) + path.sep + 'sg-analytics-test-'));
  await fs.rm(temporary, { recursive: true, force: true });
}
const failed = results.filter(item => !item.ok);
console.log(`\nAnalytics: ${results.length - failed.length}/${results.length} test groups passed (real Typecho SQLite + loopback HTTP).`);
if (failed.length) process.exitCode = 1;
