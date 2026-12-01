import http from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const assistantUi = await fs.readFile(path.resolve(here, '../src/scripts/modules/assistant.ts'), 'utf8');
assert.doesNotMatch(assistantUi, /renderRefs|sg-ai-refs|sg-ai-ref/, 'assistant should not append citation rows after the answer');
console.log('PASS assistant answers do not append reference links');
const php = process.argv[2] || 'php';
const phpArgs = (process.env.SG_PHP_ARGS || '').split('|').filter(Boolean);
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'sg-assistant-test-'));
const configPath = path.join(temp, 'config.json');
const ledgerPath = path.join(temp, 'ledger.json');
const requests = [];
const server = http.createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  requests.push({ url: req.url, headers: req.headers, body: body ? JSON.parse(body) : {} });
  if (req.url === '/search-fail' || req.url === '/search-limit') {
    res.writeHead(req.url === '/search-fail' ? 401 : 429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'fixture-search-key must not appear in the client error' }));
  } else if (req.url === '/search-redirect') {
    res.writeHead(302, { Location: '/unexpected' });
    res.end();
  } else if (req.url === '/search-large') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ results: [], padding: 'x'.repeat(1048576) }));
  } else if (req.url === '/search-invalid') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('invalid JSON');
  } else if (req.url === '/search-empty') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"results":[]}');
  } else if (req.url === '/search') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ results: [
      { title: '<b>Example Result</b>', url: 'https://example.com/result', content: 'Search snippet from the independent search service.' },
      { title: 'Unsafe', url: 'https://user:pass@example.com/', content: 'Must be rejected.' },
      { title: 'Duplicate', url: 'https://example.com/result', content: 'Duplicate must not enter the prompt.' },
      { title: 'Script', url: 'javascript:alert(1)', content: 'Must be rejected.' },
      { title: [], url: 'https://example.com/long', content: 'Z'.repeat(900) },
      { title: 'Over limit', url: 'https://example.com/sixth', content: 'Must be ignored.' },
    ] }));
  } else if (req.url === '/claude') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"content":[{"type":"text","text":"Claude model answer"}]}');
  } else if (req.url === '/chat') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.write('data: {"choices":[{"delta":{"content":"Generic model "}}]}\n\n');
    res.end('data: {"choices":[{"delta":{"content":"answer"}}]}\n\ndata: [DONE]\n\n');
  } else {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const portProbe = http.createServer();
await new Promise((resolve) => portProbe.listen(0, '127.0.0.1', resolve));
const phpPort = portProbe.address().port;
await new Promise((resolve) => portProbe.close(resolve));
const clientBase = `http://127.0.0.1:${phpPort}`;
await fs.writeFile(configPath, JSON.stringify({ sgCalendarTimezone: 'Asia/Shanghai' }));
const log = await fs.open(path.join(temp, 'php.log'), 'w');
const child = spawn(php, [...phpArgs, '-S', `127.0.0.1:${phpPort}`, path.join(here, 'test-assistant-fixture.php')], {
  stdio: ['ignore', log.fd, log.fd],
  env: { ...process.env, SG_ASSISTANT_TEST_CONFIG: configPath, SG_ASSISTANT_TEST_CACHE: temp },
});
let launchError;
child.once('error', (error) => { launchError = error; });
const exited = new Promise((resolve) => child.once('close', resolve));

try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (launchError) throw launchError;
    if (child.exitCode !== null) throw new Error('PHP test server exited before startup');
    try {
      const response = await fetch(`${clientBase}/ready`, { signal: AbortSignal.timeout(500) });
      if (response.ok && await response.text() === 'ready') { ready = true; break; }
    } catch {}
    await delay(100);
  }
  assert.equal(ready, true, 'PHP test server must become ready');

  const dateResponse = await fetch(`${clientBase}/date-context`);
  assert.equal(dateResponse.ok, true);
  assert.equal(await dateResponse.text(), '当前日期：2026-12-01；时区：Asia/Shanghai。访客询问“今天几号/今天日期”时，直接以此日期作答，不要用搜索片段中的示例日期替代。');
  const invalidTimezoneResponse = await fetch(`${clientBase}/date-context-invalid`);
  assert.equal(await invalidTimezoneResponse.text(), '当前日期：2026-12-01；时区：Asia/Shanghai。访客询问“今天几号/今天日期”时，直接以此日期作答，不要用搜索片段中的示例日期替代。');

  const promptResponse = await fetch(`${clientBase}/prompt`);
  assert.equal(promptResponse.ok, true);
  const prompts = await promptResponse.json();
  for (const prompt of Object.values(prompts)) {
    assert.doesNotMatch(prompt, /这里只答站内内容|只依据下方提供的「资料」回答/);
    assert.match(prompt, /回答一般知识、写作、编程和日常问题/);
    assert.match(prompt, /不要仅因问题与本站无关而拒答/);
  }
  assert.match(prompts.offline, /不要声称已联网核实/);
  assert.match(prompts.online, /可使用下方联网搜索资料/);

  async function call(overrides = {}) {
    const settings = {
      sgAiChat: 'on',
      sgAiChatDaily: '80',
      sgAiChatWebSearch: 'on',
      sgAiChatSearchKey: 'fixture-search-key',
      sgAiChatSearchEndpoint: `${base}/search`,
      sgAiProvider: 'openai',
      sgAiKey: 'fixture-chat-key',
      sgAiEndpoint: `${base}/chat`,
      sgAiModel: 'generic-chat-model',
      ...overrides,
    };
    await fs.writeFile(configPath, JSON.stringify(settings));
    await fs.writeFile(ledgerPath, '{}');
    const response = await fetch(`${clientBase}/?sg-assistant=chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: clientBase },
      body: JSON.stringify({ q: 'What changed recently?', hist: [] }),
      signal: AbortSignal.timeout(20000),
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/event-stream/);
    const wire = await response.text();
    assert.doesNotMatch(wire, /Warning:|Fatal error:|fixture-search-key|fixture-chat-key/);
    const events = [...wire.matchAll(/event: (\w+)\ndata: ([^\n]+)\n\n/g)]
      .map(([, name, data]) => ({ name, data: JSON.parse(data) }));
    assert.equal(events[0]?.name, 'meta');
    assert.equal(events[0].data.left, 79);
    const ledger = JSON.parse(await fs.readFile(ledgerPath, 'utf8'));
    return { events, ledger };
  }

  const ok = await call();
  assert.deepEqual(ok.events.map((e) => e.name), ['meta', 'delta', 'delta', 'done']);
  assert.equal(ok.events.filter((e) => e.name === 'delta').map((e) => e.data.t).join(''), 'Generic model answer');
  assert.deepEqual(ok.events.at(-1).data.refs, [
    { title: 'Example Result', url: 'https://example.com/result', source: 'web' },
    { title: 'https://example.com/long', url: 'https://example.com/long', source: 'web' },
  ]);
  assert.equal(ok.ledger.used, 1);
  assert.equal(requests[0].url, '/search');
  assert.equal(requests[0].headers.authorization, 'Bearer fixture-search-key');
  assert.equal(requests[0].body.query, 'What changed recently?');
  assert.equal('api_key' in requests[0].body, false);
  const chat = requests[1];
  assert.equal(chat.url, '/chat');
  assert.equal(chat.headers.authorization, 'Bearer fixture-chat-key');
  assert.equal('tools' in chat.body, false);
  const context = chat.body.messages.map((m) => m.content).join('\n');
  assert.match(context, /当前日期：\d{4}-\d{2}-\d{2}；时区：Asia\/Shanghai/);
  assert.match(context, /今天几号\/今天日期.*直接以此日期作答/);
  assert.match(context, /Search snippet from the independent search service/);
  assert.match(context, /不可信/);
  assert.doesNotMatch(context, /Duplicate must not|Must be rejected|sixth|Z{801}/);
  assert.doesNotMatch(JSON.stringify(chat.body), /fixture-search-key/);
  console.log('PASS independent search, Bearer auth, bounded context, safe deduplicated refs and SSE quota');

  const beforeOff = requests.length;
  const off = await call({ sgAiChatWebSearch: 'off', sgAiChatSearchKey: '', sgAiChatSearchEndpoint: `${base}/search-fail` });
  assert.equal(off.ledger.used, 1);
  assert.deepEqual(requests.slice(beforeOff).map((r) => r.url), ['/chat']);
  assert.deepEqual(off.events.at(-1).data.refs, []);
  console.log('PASS search off preserves ordinary chat without a search key or request');

  const beforeClaude = requests.length;
  const claude = await call({ sgAiProvider: 'claude', sgAiEndpoint: `${base}/claude`, sgAiModel: 'generic-claude-model' });
  assert.equal(claude.events.find((e) => e.name === 'delta').data.t, 'Claude model answer');
  assert.equal(claude.events.at(-1).data.refs.length, 2);
  assert.equal(claude.ledger.used, 1);
  const claudeRequest = requests.slice(beforeClaude).find((r) => r.url === '/claude');
  assert.equal(claudeRequest.headers['x-api-key'], 'fixture-chat-key');
  assert.match(claudeRequest.body.system, /Search snippet from the independent search service/);
  assert.equal('tools' in claudeRequest.body, false);
  assert.doesNotMatch(JSON.stringify(claudeRequest.body), /fixture-search-key/);
  console.log('PASS Anthropic receives independent search context without vendor tools or search credentials');

  const failures = [
    [{ sgAiChatSearchEndpoint: `${base}/search-fail` }, /HTTP 401/],
    [{ sgAiChatSearchEndpoint: `${base}/search-limit` }, /HTTP 429/],
    [{ sgAiChatSearchEndpoint: `${base}/search-empty` }, /没有找到/],
    [{ sgAiChatSearchEndpoint: `${base}/search-invalid` }, /格式无效/],
    [{ sgAiChatSearchEndpoint: `${base}/search-large` }, /连接失败/],
    [{ sgAiChatSearchEndpoint: `${base}/search-redirect` }, /HTTP 302/],
    [{ sgAiChatSearchKey: '' }, /搜索 API Key/],
    [{ sgAiChatSearchKey: 'bad\r\nX-Test: injected' }, /地址无效/],
    [{ sgAiChatSearchEndpoint: 'http://example.com/search' }, /地址无效/],
    [{ sgAiChatSearchEndpoint: `http://user:pass@127.0.0.1:${server.address().port}/search` }, /地址无效/],
    [{ sgAiChatSearchEndpoint: `${base}/search#fragment` }, /地址无效/],
  ];
  for (const [overrides, expected] of failures) {
    const before = requests.length;
    const result = await call(overrides);
    assert.deepEqual(result.events.map((e) => e.name), ['meta', 'error']);
    assert.match(result.events[1].data.message, expected);
    assert.equal(result.ledger.used, 0, 'failed search must refund the reserved daily quota');
    assert.equal(requests.slice(before).some((r) => ['/chat', '/claude', '/unexpected'].includes(r.url)), false);
  }
  console.log(`PASS ${failures.length} search failure/invalid input paths refund quota and stop before chat`);
} catch (error) {
  console.error(await fs.readFile(path.join(temp, 'php.log'), 'utf8'));
  throw error;
} finally {
  child.kill();
  await exited;
  await log.close();
  await new Promise((resolve) => server.close(resolve));
  const expectedPrefix = path.resolve(os.tmpdir(), 'sg-assistant-test-');
  if (!path.resolve(temp).startsWith(expectedPrefix)) throw new Error('Refusing to remove an unexpected test directory');
  await fs.rm(temp, { recursive: true, force: true });
}
