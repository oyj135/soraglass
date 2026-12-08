/** node scripts/test-search-accessibility.mjs; PHP_BINARY/CHROME_BIN optional. */
import assert from 'node:assert/strict';
import { browserFixture } from './test-search-accessibility-browser.mjs';
const page = await browserFixture({
  fixture: 'scripts/test-search-accessibility-fixture.php',
  styles: 'theme',
  entry: `import { initSearch } from './src/scripts/modules/search';
    import { initNavigation } from './src/scripts/modules/navigation';
    window.__documentToken = Math.random(); initSearch(); initNavigation(initSearch);`,
  json: kw => ({ status: kw === 'error' ? 503 : 200, body: { ok: true, items: kw === 'empty' ? [] : [
    { title: '&amp;lt;域名&amp;gt; &amp; &#x4E2D;', url: '/archives/1/', type: 'post', date: '2026.12.07', excerpt: '使用 &lt;域名&gt; 和 &quot;引号&quot; &amp; 配置' },
    { title: '&amp;lt;img src=x onerror=window.__xss=1&amp;gt;域名', url: '/archives/2/', type: 'page', date: '', excerpt: '</textarea><img src=x onerror=window.__xss=2> &amp;lt;script&amp;gt;window.__xss=3&amp;lt;/script&amp;gt;' },
  ], more: false } }),
});
try {
  await page.navigate();
  await page.key('k', 'KeyK', 2);
  await page.wait(`document.querySelector('[data-sg-search]').open`);
  assert.equal(await page.evaluate(`document.querySelector('[data-sg-search-input]').getAttribute('aria-label')`), '搜索文章与独立页', 'Search needs an explicit accessible name, not just a placeholder');
  assert.equal(await page.evaluate(`document.querySelector('[data-sg-search-input]').labels?.[0]?.textContent.trim()`), '搜索文章与独立页', 'Search needs an associated label');
  console.log('PASS search accessible name and associated label in real PHP/Chrome');
  await page.command('Input.insertText', { text: '域名' });
  await page.wait(`document.querySelectorAll('[role="option"]').length === 2`);
  assert.equal(await page.evaluate(`document.querySelector('.sg-search-item-title').textContent`), '<域名> & 中', 'Decode title entities, including double encoding, before highlighting');
  assert.equal(await page.evaluate(`document.querySelector('.sg-search-item-excerpt').textContent`), '使用 <域名> 和 "引号" & 配置');
  assert.equal(await page.evaluate(`document.querySelector('.sg-search-item-title mark').textContent`), '域名');
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-search-item-title')[1].textContent`), '<img src=x onerror=window.__xss=1>域名');
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-search-item-excerpt')[1].textContent`), '</textarea><img src=x onerror=window.__xss=2> <script>window.__xss=3</script>');
  assert.equal(await page.evaluate(`document.querySelector('[data-sg-search-list]').querySelectorAll('img, script, iframe, svg').length`), 0);
  assert.equal(await page.evaluate(`window.__xss || 0`), 0, 'Decoded markup must remain inert text');
  console.log('PASS entity decoding/highlighting; literal and double-encoded XSS stay text');
  const token = await page.evaluate('window.__documentToken');
  await page.key('ArrowDown');
  assert.equal(await page.evaluate(`document.querySelector('[data-sg-search-input]').getAttribute('aria-activedescendant')`), 'sg-search-opt-0');
  await page.key('ArrowDown'); await page.key('ArrowUp'); await page.key('Enter');
  await page.wait(`location.pathname === '/archives/1/' && !document.querySelector('[data-sg-search]').open`);
  assert.equal(await page.evaluate('window.__documentToken'), token, 'Enter must use real PJAX, not reload');
  await page.evaluate(`document.querySelector('[data-sg-search-open]').focus(); document.querySelector('[data-sg-search-open]').click()`);
  await page.wait(`document.querySelector('[data-sg-search]').open`);
  assert.equal(await page.evaluate(`document.activeElement.id`), 'sg-search-input', 'Search remains mounted after PJAX');
  await page.key('Escape');
  await page.wait(`document.activeElement.hasAttribute('data-sg-search-open')`);
  console.log('PASS arrow keys/Enter PJAX, search remount and Escape focus return');
  for (const [kw, message] of [['empty', '没有匹配'], ['error', '搜索暂时不可用']]) {
    await page.key('k', 'KeyK', 2);
    await page.command('Input.insertText', { text: kw });
    await page.wait(`document.querySelector('[data-sg-search-status]').textContent.includes(${JSON.stringify(message)})`);
    assert.equal(await page.evaluate(`document.querySelector('[data-sg-search-input]').getAttribute('aria-expanded')`), 'false');
    assert.equal(await page.evaluate(`document.querySelector('[data-sg-search-all]').hidden`), false);
    await page.key('Enter');
    await page.wait(`location.search === '?s=${kw}' && !document.querySelector('[data-sg-search]').open`);
    assert.equal(await page.evaluate('window.__documentToken'), token);
  }
  console.log('PASS empty/error fallback and complete-results Enter navigation');
  await page.key('k', 'KeyK', 2);
  await page.command('Input.insertText', { text: '域名' });
  await page.wait(`document.querySelectorAll('[role="option"]').length === 2`);
  for (const dark of [false, true]) {
    await page.evaluate(`document.documentElement.classList.toggle('dark', ${dark})`);
    await page.screenshot('search-' + (dark ? 'dark' : 'light'));
  }
  await page.command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await page.screenshot('search-mobile');
  assert.deepEqual(page.problems, []);
  console.log('PASS no browser exceptions; light/dark/mobile screenshots');
} finally { await page.close(); }
