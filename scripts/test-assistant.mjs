import http from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const php = process.argv[2] || 'php';
const phpArgs = (process.env.SG_PHP_ARGS || '').split('|').filter(Boolean);
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'sg-assistant-test-'));
const requests = [];
const citation = (url, title) => ({ type: 'url_citation', url_citation: { url, title } });
const annotations = [
  citation('https://example.com/source', 'Example'),
  citation('https://example.com/source', 'Example'),
  citation('javascript:alert(1)', 'bad'),
  citation('https://user:pass@example.com/', 'bad'),
  citation(['https://example.com/'], 'bad'),
  citation('//example.com/relative', 'bad'),
];
const server = http.createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  requests.push(JSON.parse(body));
  if (req.url.includes('/unsupported/')) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'Unsupported tool: deepseek_web_search' } }));
    return;
  }
  if (req.url.includes('/json/')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: 'JSON answer', annotations } }] }, null, 2));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  res.write('data: {"choices":[{"delta":{"content":"Fixture answer"}}]}\r\n\r\n');
  res.write('data: {"choices":[{"delta":{},"server_tool_event":{"type":"web_search.started"}}]}\n\n');
  res.end(`data: ${JSON.stringify({ choices: [{ delta: { annotations }, finish_reason: 'stop' }] })}`);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
try {
  const endpoint = `http://127.0.0.1:${server.address().port}/v1/chat/completions`;
  async function call(search, mode = 'sse') {
    const output = path.join(temp, `${mode}-${search}.json`);
    const child = spawn(php, [...phpArgs, path.join(here, 'test-assistant-fixture.php'), `${endpoint}/${mode}/`, search, output], { stdio: 'inherit' });
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', resolve);
    });
    assert.equal(code, 0, `PHP fixture exited with ${code}`);
    return JSON.parse(await fs.readFile(output, 'utf8'));
  }
  const off = await call('off');
  assert.equal(off.received, true);
  assert.equal(off.text, 'Fixture answer');
  assert.equal(off.refs.length, 0);
  assert.equal('tools' in requests[0], false, 'web tool must be absent when disabled');

  const on = await call('on');
  assert.equal(on.received, true);
  assert.deepEqual(requests[1].tools, [{ type: 'deepseek_web_search' }]);
  assert.deepEqual(on, { received: true, error: '', text: 'Fixture answer', refs: [{ title: 'Example', url: 'https://example.com/source', source: 'web' }] });
  const json = await call('on', 'json');
  assert.deepEqual(json, { ...on, text: 'JSON answer' });
  const unsupported = await call('on', 'unsupported');
  assert.equal(unsupported.received, false);
  assert.match(unsupported.error, /deepseek_web_search/);
  assert.equal(requests.length, 4, 'must not retry without the tool');
  console.log('PASS search disabled sends no tools');
  console.log('PASS enabled sends DeepSeek web search tool');
  console.log('PASS SSE answer and safe URL citations are parsed');
} finally {
  await new Promise((resolve) => server.close(resolve));
  await fs.rm(temp, { recursive: true, force: true });
}
