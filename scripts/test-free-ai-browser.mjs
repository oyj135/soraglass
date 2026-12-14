import assert from 'node:assert/strict';
import { browserFixture } from './test-search-accessibility-browser.mjs';

const entry = `
  import { initFreeAi } from './src/scripts/modules/free-ai';
  import { initNavigation } from './src/scripts/modules/navigation';
  const request = window.fetch;
  window.requests = 0;
  window.newsRequests = 0;
  window.fetch = async (url, options) => {
    const feed = new URL(url, location.href).searchParams.get('sg-free-ai');
    if (feed === 'radar') window.newsRequests++;
    else if (feed === 'models') window.requests++;
    else return request(url, options);
    if (window.mode === 'pending') return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => {
      window.cancelled = true;
      reject(new DOMException('Cancelled', 'AbortError'));
    }));
    if (window.mode === 'error') return new Response('{}', { status: 503 });
    if (feed === 'radar') return Response.json({
      items:window.mode === 'empty' ? [] : [
        {source:'GitHub Copilot', title:'<b>Free tier update</b>', url:'https://github.blog/changelog/', date:'2026-12-12'},
        {source:'Other', title:'Bad link', url:'javascript:void(0)', date:'2026-12-11'}
      ],
      updated:Math.floor(Date.now()/1000), stale:window.mode === 'stale', unavailable:window.mode === 'stale' ? ['Workers AI'] : []
    });
    const models = window.mode === 'empty' ? [] : [
      {name:'Example A', id:'example/a:free', context:4096, input:['text','image'], output:['text'], tools:true},
      {name:'Example B', id:'example/b:free', context:0, input:['text'], output:['text'], tools:false}
    ];
    return Response.json({models, updated:Math.floor(Date.now()/1000), stale:window.mode === 'stale'});
  };
  Object.defineProperty(navigator, 'clipboard', {value:{writeText:async value=>{
    if (window.denyCopy) throw new Error('Clipboard unavailable');
    window.copied = value;
  }}});
  const RealDate = Date;
  window.now = '2026-12-13T14:04:17Z';
  window.Date = class extends RealDate {
    constructor(...values) { super(...(values.length || !window.now ? values : [window.now])); }
  };
  function mount() {
    const root = document.querySelector('.sg-supply');
    if (root) initFreeAi(root);
  }
  mount();
  initNavigation(mount);
`;
const page = await browserFixture({ fixture: 'scripts/test-free-ai-fixture.php', styles: 'theme', entry });
const { evaluate, wait, navigate, command } = page;
const find = selector => `document.querySelector(${JSON.stringify(selector)})`;
const click = selector => evaluate(`${find(selector)}.click()`);
const count = selector => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].filter(el=>el.getClientRects().length).length`);
const search = (selector, text) => evaluate(`(() => { const input = ${find(selector)}; input.value = ${JSON.stringify(text)}; input.dispatchEvent(new Event('input', {bubbles:true})); })()`);
const open = async () => {
  await navigate('/free-ai/');
  await wait('!!document.querySelector(".sg-supply.is-ready")');
};
const resize = width => command('Emulation.setDeviceMetricsOverride', {width, height:960, deviceScaleFactor:1, mobile:width < 600});
const check = async (name, verify) => { await verify(); console.log(`PASS ${name}`); };

try {
  await resize(1440);
  await check('Static template without enhancement', async () => {
    await navigate('/free-ai/?plain');
    assert.equal(await count('.sg-supply-body > section'), 4);
    assert.equal(await count('[data-enhance]'), 0);
    assert.equal(await evaluate('document.querySelectorAll("[data-offer]").length'), 29);
    const expired = await evaluate(`new Date(Date.now() + 28800000).toISOString().slice(0,10) > '2026-12-31'`);
    assert.equal(await count('[data-offer]'), expired ? 28 : 29);
    assert.equal(await count('[data-platform]'), 5);
    assert.equal(await count('.sg-supply-news a'), 3);
    assert.equal(await count('#supply-models a'), 1);
  });
  await check('Filter, compare, favorite, reload and clear', async () => {
    await open();
    assert.equal(await evaluate('window.requests'), 0);
    await click('[data-group="api"]');
    await click('[data-tag][value="国内直连"]');
    await click('[data-tag][value="需实名"]');
    assert.equal(await count('[data-offer]'), 2);
    await search('[data-find]', '百炼');
    await click('[data-compare]');
    assert.equal(await count('.is-compare [data-offer]'), 1);
    await click('[data-offer="bailian"] [data-save]');
    await open();
    await click('[data-saved]');
    assert.equal(await count('[data-offer]'), 1);
    await click('[data-offer="bailian"] [data-save]');
    assert.equal(await count('[data-empty]'), 1);
    assert.equal(await evaluate(`document.activeElement === ${find('[data-saved]')}`), true);
    await click('[data-clear]');
    assert.equal(await count('[data-offer]'), 29);
    assert.equal(await evaluate(`document.activeElement === ${find('[data-find]')}`), true);
  });
  await check('Keyboard details, clipboard, manual copy and disabled storage', async () => {
    await evaluate(`${find('[data-offer="openrouter"] summary')}.focus()`);
    await page.key('Enter');
    await wait('!!document.querySelector("details[open]")');
    await click('details[open] [data-copy]');
    assert.equal(await evaluate('window.copied'), 'https://openrouter.ai/api/v1');
    await evaluate(`window.denyCopy = true; Object.defineProperty(window, 'localStorage', {get(){throw new Error('Disabled')}}); true`);
    await click('details[open] [data-copy]');
    assert.equal(await evaluate('window.getSelection().toString()'), 'https://openrouter.ai/api/v1');
    await click('[data-save]');
    assert.equal(await count('[data-save][aria-pressed="true"]'), 1);
    assert.match(await evaluate(`${find('[data-sg-toast]')}.textContent`), /仅在本页/);
  });
  await check('Closest reset, explicit Beijing date, free activities and separate paid deals', async () => {
    await command('Emulation.setTimezoneOverride', {timezoneId:'America/New_York'});
    await open();
    assert.equal(await evaluate('window.newsRequests'), 0);
    assert.equal(await evaluate(`${find('[data-next-time]')}.textContent`), '12 月 14 日 08:00');
    assert.equal(await evaluate(`${find('[data-next-left]')}.textContent`), '还剩 9 小时 55 分 43 秒');
    assert.equal(await evaluate(`${find('[data-next-platforms]')}.textContent`), 'OpenRouter、Workers AI、Lovable 构建积分');
    await evaluate(`${find('[data-open-radar]')}.focus()`);
    await page.key('Enter');
    await wait(`!${find('#supply-radar')}.hidden`);
    assert.equal(await evaluate('document.activeElement.id'), 'supply-radar-title');
    assert.equal(await evaluate(`${find('#supply-radar h2')}.textContent`), '官方额度重置与免费活动监控');
    assert.equal(await evaluate(`${find('[data-reset="monthly"]')}.closest('article').querySelector('time').textContent`), '2027 年 1 月 1 日 08:00');
    assert.match(await evaluate(`${find('[data-reset="pacific"]')}.closest('article').querySelector('small').textContent`), /夏令时 15:00.*冬令时 16:00/);
    assert.equal(await evaluate(`${find('[data-reset="monthly"]')}.textContent`), '还剩 18 天 9 小时 55 分 43 秒');
    assert.match(await evaluate(`${find('[data-events="current"]')}.textContent`), /TokenHub/);
    assert.match(await evaluate(`${find('[data-events="paid"]')}.textContent`), /七折/);
    assert.equal(await evaluate(`${find('[data-event-count]')}.textContent`), '1');
    await click('[data-list="program"] summary');
    await click('[data-list="cycle"] summary');
    assert.equal(await count('[data-list="program"] article'), 9);
    assert.match(await evaluate(`${find('[data-list="cycle"]')}.innerText`), /24 小时恢复/);
    await command('Emulation.setTimezoneOverride', {timezoneId:''});
  });
  await check('Pacific midnight crosses both DST transitions on the correct dates', async () => {
    for (const [day, clock] of [['03-08', '16:00'], ['03-09', '15:00'], ['11-01', '15:00'], ['11-02', '16:00']]) {
      await evaluate(`window.now = '2026-${day}T01:00:00Z'`);
      await wait(`${find('[data-next-time]')}.dateTime.startsWith('2026-${day}') && ${find('[data-next-time]')}.textContent.endsWith('${clock}')`);
      assert.equal(await evaluate(`${find('[data-next-platforms]')}.textContent`), 'Gemini API');
      assert.equal(await evaluate(`${find('[data-schedule] article:first-child [data-reset]')}.dataset.reset`), 'pacific');
    }
    await evaluate(`window.now = '2026-11-02T08:00:00Z'`);
    await wait(`${find('[data-next-time]')}.textContent === '11 月 3 日 08:00'`);
  });
  await check('Beijing event expiry and UTC month boundary', async () => {
    await open();
    await click('[data-view="radar"]');
    await evaluate(`window.now = '2026-12-31T15:59:59Z'`);
    await wait(`${find('[data-reset="daily"]')}.textContent === '还剩 8 小时 1 秒'`);
    assert.equal(await evaluate(`${find('[data-next-time]')}.textContent`), '2027 年 1 月 1 日 08:00');
    assert.equal(await count('[data-events="current"] [data-start]'), 1);
    assert.equal(await evaluate(`${find('[data-offer="tokenhub"]')}.hidden`), false);
    await evaluate(`window.now = '2026-12-31T16:00:00Z'`);
    await wait(`${find('[data-offer="tokenhub"]')}.hidden`);
    assert.equal(await evaluate(`${find('[data-next-time]')}.textContent`), '1 月 1 日 08:00');
    assert.equal(await evaluate(`${find('[data-count]')}.textContent`), '28 项资源');
    await evaluate(`window.now = '2026-12-31T23:59:59Z'`);
    await wait(`${find('[data-reset="monthly"]')}.textContent === '还剩 1 秒'`);
    assert.match(await evaluate(`${find('[data-next-platforms]')}.textContent`), /等 4 项/);
    assert.equal(await count('[data-events="history"] [data-start]'), 3);
    assert.equal(await count('[data-events="paid"]'), 0);
    assert.equal(await count('[data-event-count]'), 0);
    await evaluate(`window.now = '2027-01-01T00:00:00Z'`);
    await wait(`${find('[data-reset="daily"]')}.textContent === '还剩 1 天'`);
    assert.equal(await evaluate(`${find('[data-reset="monthly"]')}.textContent`), '还剩 31 天');
  });
  await check('Lazy announcement request, failure, retry, partial stale data, escaping and empty feed', async () => {
    await open();
    await evaluate(`window.mode = 'error'`);
    await click('[data-view="radar"]');
    await wait(`!${find('[data-retry-news]')}.hidden`);
    assert.equal(await count('[data-platform]'), 5);
    await evaluate(`window.mode = 'stale'`);
    await click('[data-retry-news]');
    await wait(`${find('[data-news-status]')}.textContent.includes('缓存')`);
    assert.match(await evaluate(`${find('[data-news-status]')}.textContent`), /未能更新 Workers AI/);
    assert.equal(await count('[data-news] a'), 1);
    assert.equal(await evaluate(`${find('[data-news] a')}.textContent`), '<b>Free tier update</b>');
    assert.equal(await count('[data-news] b'), 0);
    await click('[data-view="radar"]');
    assert.equal(await evaluate('window.newsRequests'), 2);
    await open();
    await evaluate(`window.mode = 'empty'`);
    await click('[data-view="radar"]');
    await wait(`${find('[data-news-status]')}.textContent.includes('暂无匹配')`);
  });
  await check('Custom and empty page overrides with no fixed schedule', async () => {
    await navigate('/free-ai/?custom');
    await wait('!!document.querySelector(".sg-supply.is-ready")');
    assert.equal(await count('[data-offer]'), 1);
    assert.equal(await count('[data-offer] em'), 0);
    assert.equal(await count('[data-next-time]'), 0);
    await click('[data-open-radar]');
    assert.equal(await evaluate(`${find('[data-events="current"] b')}.textContent`), '即将开始');
    assert.match(await evaluate(`${find('[data-events="updates"]')}.textContent`), /旧清单折扣/);
    assert.equal(await evaluate(`${find('[data-event-count]')}.textContent`), '1');
    await click('[data-list="cycle"] summary');
    assert.equal(await count('[data-list="cycle"] b'), 0);
    await navigate('/free-ai/?empty');
    await wait('!!document.querySelector(".sg-supply.is-ready")');
    assert.equal(await count('[data-offer]'), 0);
    await click('[data-open-radar]');
    assert.equal(await count('[data-events="current"] [data-no-events]'), 1);
    assert.equal(await count('[data-reset]'), 0);
    await open();
  });
  await check('Expired trial disappears from the free column while the paid plan remains', async () => {
    await navigate('/free-ai/?limited');
    await wait('!!document.querySelector(".sg-supply.is-ready")');
    await click('[data-view="plans"]');
    assert.equal(await count('[data-claim]'), 1);
    await evaluate(`window.now = '2026-12-13T16:00:00Z'`);
    await wait(`${find('[data-claim]')}.hidden`);
    assert.equal(await count('[data-plan]'), 1);
    assert.equal(await count('[data-claim] + span'), 1);
    await open();
  });
  await check('Compare two plans and restore all', async () => {
    await click('[data-view="plans"]');
    await click('[data-pick="kiro"]');
    await click('[data-pick="glm"]');
    assert.equal(await count('[data-plan]'), 2);
    await click('[data-all-plans]');
    assert.equal(await count('[data-plan]'), 5);
  });
  await check('Lazy model request, error, retry, stale data, search and copy', async () => {
    assert.equal(await evaluate('window.requests'), 0);
    await evaluate(`window.mode = 'error'`);
    await click('[data-view="models"]');
    await wait(`!${find('[data-retry]')}.hidden`);
    await evaluate(`window.mode = 'stale'`);
    await click('[data-retry]');
    await wait(`${find('[data-model-status]')}.textContent.includes('缓存')`);
    assert.equal(await count('.sg-supply-model'), 2);
    await click('[data-tools]');
    assert.equal(await count('.sg-supply-model'), 1);
    await click('[data-tools]');
    await click('[data-vision]');
    assert.equal(await count('.sg-supply-model'), 1);
    await search('[data-model-find]', 'b:free');
    assert.equal(await count('.sg-supply-model'), 0);
    await click('[data-vision]');
    await click('.sg-supply-model [data-copy]');
    assert.equal(await evaluate('window.copied'), 'example/b:free');
    await click('[data-view="models"]');
    assert.equal(await evaluate('window.requests'), 2);
  });
  await check('Empty model feed', async () => {
    await open();
    await evaluate(`window.mode = 'empty'`);
    await click('[data-view="models"]');
    await wait(`${find('[data-model-status]')}.textContent.includes('当前没有')`);
    assert.equal(await count('[data-model-filters]'), 0);
  });
  await check('PJAX cancels pending feed and remounts', async () => {
    await open();
    await evaluate(`window.mode = 'pending'; window.timer = document.querySelector('[data-reset]'); true`);
    await click('[data-view="models"]');
    await click('a.sg-brand');
    await wait('window.cancelled && !!document.querySelector("[data-return]")');
    const previous = await evaluate('window.timer.textContent');
    await click('[data-return]');
    await wait('!!document.querySelector(".sg-supply.is-ready")');
    await evaluate(`window.mode = 'success'; window.now = '2027-01-01T23:59:42Z'`);
    await wait(`${find('[data-reset]')}.textContent === '还剩 18 秒'`);
    assert.equal(await evaluate('window.timer.textContent'), previous);
    await click('[data-view="models"]');
    await wait('document.querySelectorAll(".sg-supply-model").length === 2');
    assert.equal(await evaluate('window.requests'), 2);
  });
  await check('PJAX cancels pending radar and reloads announcements on remount', async () => {
    await open();
    await evaluate(`window.mode = 'pending'`);
    await click('[data-open-radar]');
    await click('a.sg-brand');
    await wait('window.cancelled && !!document.querySelector("[data-return]")');
    await click('[data-return]');
    await wait('!!document.querySelector(".sg-supply.is-ready")');
    await evaluate(`window.mode = 'success'`);
    await click('[data-open-radar]');
    await wait('!!document.querySelector("[data-news] a")');
    assert.equal(await evaluate('window.newsRequests'), 2);
  });
  await check('Removing a favorite with collapsed filters restores keyboard focus', async () => {
    await resize(390);
    await open();
    await click('[data-save]');
    await click('[data-more-filters]');
    await click('[data-saved]');
    await click('[data-more-filters]');
    await evaluate(`${find('[data-save]')}.focus()`);
    await page.key('Enter');
    assert.equal(await count('[data-empty]'), 1);
    assert.equal(await evaluate(`document.activeElement === ${find('[data-more-filters]')}`), true);
  });
  for (const width of [1440, 1024, 768, 390, 320]) {
    await check(`Responsive layouts at ${width}px`, async () => {
      await resize(width);
      await open();
      if (width === 390 || width === 1440) await evaluate(`document.documentElement.classList.add('dark')`);
      if (width <= 900) {
        assert.equal(await count('[data-find]'), 0);
        await click('[data-more-filters]');
        assert.equal(await count('[data-find]'), 1);
        await click('[data-more-filters]');
      }
      for (const view of ['resources', 'compare', 'radar', 'plans', 'models']) {
        if (view === 'compare') await click('[data-compare]');
        else await click(`[data-view="${view}"]`);
        if (view === 'models') await wait('!!document.querySelector(".sg-supply-model")');
        if (view === 'radar') {
          await wait('!!document.querySelector("[data-news] a")');
          await click('[data-list="program"] summary');
          await click('[data-list="cycle"] summary');
        }
        await evaluate('document.fonts.ready.then(() => true)');
        const overflow = await evaluate(`[...document.querySelectorAll('.sg-supply :is(button, a, input, summary, table, [data-offer], section, [data-reset])')].filter(node => {
          const rect = node.getBoundingClientRect();
          return rect.left < -1 || rect.right > innerWidth + 1 || node.scrollWidth > node.clientWidth + 2;
        }).map(node => node.outerHTML.slice(0,100))`);
        assert.deepEqual(overflow, [], view);
        if (view === 'compare') assert.equal(await evaluate(`[...document.querySelectorAll('.sg-supply-actions')].every(node => node.querySelector('summary').getBoundingClientRect().right <= node.querySelector(':scope > a').getBoundingClientRect().left)`), true);
      }
    });
  }
  assert.deepEqual(page.problems, []);
} finally {
  await page.close();
}
