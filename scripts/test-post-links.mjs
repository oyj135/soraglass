/** Real post.php + complete source CSS cascade. No production build or database writes. */
import assert from 'node:assert/strict';
import { browserFixture, root } from './test-search-accessibility-browser.mjs';
import { build } from 'esbuild';
const page = await browserFixture({ fixture: 'scripts/test-post-links-fixture.php', styles: 'theme' });
async function checkViewportWave() {
  const wave = await page.evaluate(`(() => {
    const el = document.querySelector('.sg-post-waves'), rect = el.getBoundingClientRect();
    const root = document.documentElement, main = el.parentElement, layers = [...el.querySelectorAll('.parallax use')];
    return { left: rect.left, right: rect.right, height: rect.height, viewport: innerWidth, pageWidth: root.scrollWidth,
      tolerance: Math.max(2, (innerWidth - root.clientWidth) / 2 + 1), mainWidth: main.getBoundingClientRect().width,
      position: getComputedStyle(el).position, layers: layers.length, animation: layers.every(use => getComputedStyle(use).animationName === 'sg-wave-flow') };
  })()`);
  assert.ok(Math.abs(wave.left) <= wave.tolerance && Math.abs(wave.right - wave.viewport) <= wave.tolerance, 'Wave spans the viewport within scrollbar-aware tolerance: ' + JSON.stringify(wave));
  assert.ok(wave.mainWidth < wave.viewport - 1 && wave.pageWidth <= wave.viewport + 1, 'Viewport wave must not widen .sg-main or overflow the page');
  assert.ok(wave.height > 0 && wave.height <= 64, 'Viewport width must not become the wave height in the mobile flex column: ' + JSON.stringify(wave));
  assert.equal(wave.position, 'relative', 'Wave breakout stays in flex flow');
  assert.equal(wave.layers, 4);
  assert.equal(wave.animation, true, 'Wave SVG animation remains active');
}
try {
  await page.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await page.navigate();
  assert.equal(await page.evaluate(`matchMedia('(hover: hover) and (pointer: fine)').matches`), true);
  const cards = await page.evaluate(`(() => [...document.querySelectorAll('.sg-post-nav-item, .sg-related-item')].map(link => {
    const text = link.querySelector('.sg-post-nav-info, .sg-related-content');
    return { title: text.textContent.trim(), opacity: getComputedStyle(text).opacity, aria: link.getAttribute('aria-label') };
  }))()`);
  assert.equal(cards.length, 3);
  assert.ok(cards.every(card => card.title.length > 10), 'Real PHP must render title text, not a NULL sg_e value');
  assert.ok(cards.every(card => card.opacity === '1'), 'Post links must show titles before hover: ' + JSON.stringify(cards));
  console.log('PASS post titles are always visible without hover');
  const title = '白色封面上的完整文章标题：测试两行截断，同时保留辅助技术可以读取的完整链接名称';
  assert.deepEqual(cards.map(card => card.aria), ['上一篇：' + title, '下一篇：' + title, '相关推荐：' + title], 'Accessible names must include the complete, untruncated title');
  console.log('PASS post links have complete accessible names');
  const visuals = await page.evaluate(`(() => [...document.querySelectorAll('.sg-post-nav-item, .sg-related-item')].map(link => {
    const text = link.querySelector('.sg-post-nav-info, .sg-related-content'), title = link.querySelector('b, .sg-related-title');
    const rect = link.getBoundingClientRect(), textRect = text.getBoundingClientRect(), style = getComputedStyle(title);
    return { bottomGap: rect.bottom - textRect.bottom, clamp: style.webkitLineClamp, color: style.color, transform: getComputedStyle(text).transform, gradient: getComputedStyle(text).backgroundImage, fullCardGradient: getComputedStyle(link, '::after').backgroundImage, height: title.getBoundingClientRect().height, line: parseFloat(style.lineHeight) };
  }))()`);
  assert.ok(visuals.every(item => item.bottomGap <= 24 && item.bottomGap >= 0), 'Title layers belong at the bottom: ' + JSON.stringify(visuals));
  assert.ok(visuals.every(item => item.clamp === '2' && item.color === 'rgb(255, 255, 255)' && item.transform === 'none' && item.gradient.includes('linear-gradient') && item.fullCardGradient === 'none'), 'Two-line white titles use local gradients, not full-card overlays: ' + JSON.stringify(visuals));
  assert.ok(visuals.every(item => item.height <= item.line * 2 + 1));
  console.log('PASS bottom-aligned two-line white titles over dark gradients');
  await page.navigate('/?mode=null');
  assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('.sg-post-nav-info b, .sg-related-title')].map(el => el.textContent)`), ['未命名文章', '未命名文章', '未命名文章'], 'NULL titles need the same visible fallback as empty titles');
  assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('.sg-post-nav-item, .sg-related-item')].map(el => el.getAttribute('aria-label'))`), ['上一篇：未命名文章', '下一篇：未命名文章', '相关推荐：未命名文章']);
  console.log('PASS NULL title fallback is visible and accessible');
  await page.navigate('/?mode=escape');
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-post-nav-item img, .sg-related-item img').length`), 3, 'Escaped titles must not add markup');
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-post-nav-item script, .sg-related-item script').length`), 0);
  assert.equal(await page.evaluate(`window.__xss || 0`), 0);
  await page.navigate('/?mode=single');
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-post-nav-item.is-full').length`), 1);
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-related').length`), 0);
  await page.navigate('/?mode=empty');
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-post-nav, .sg-related').length`), 0);
  console.log('PASS escaped titles, single adjacent post and empty related list');
  await page.navigate();
  await page.evaluate('document.fonts.ready');
  for (const [width, height, mobile, dark] of [[1440, 1000, false, false], [1440, 1000, false, true], [390, 844, true, false], [390, 844, true, true]]) {
    await page.command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await page.command('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    await page.evaluate(`document.documentElement.classList.toggle('dark', ${dark}); document.querySelector('.sg-post-nav').scrollIntoView({block:'center', behavior:'instant'})`);
    await checkViewportWave();
    const visible = await page.evaluate(`[...document.querySelectorAll('.sg-post-nav-info, .sg-related-content')].every(el => getComputedStyle(el).opacity === '1' && el.getBoundingClientRect().height > 0)`);
    assert.equal(visible, true);
    assert.equal(await page.evaluate(`[...document.querySelectorAll('.sg-post-nav-info b, .sg-post-nav-info em, .sg-related-title, .sg-related-date')].every(el => { const layer = el.closest('.sg-post-nav-info, .sg-related-content'), r = el.getBoundingClientRect(), g = layer.getBoundingClientRect(); return r.top >= g.top && r.bottom <= g.bottom && g.height < layer.parentElement.getBoundingClientRect().height; })`), true, 'Gradient is confined to the text-bearing bottom region');
    await page.screenshot(`post-${width}-${dark ? 'dark' : 'light'}`);
  }
  await page.navigate('/?mode=page');
  assert.equal(await page.evaluate(`document.querySelector('#sg-main').dataset.sgPage`), 'page');
  for (const [width, height, mobile] of [[1440, 1000, false], [390, 844, true]]) {
    await page.command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await checkViewportWave();
  }
  console.log('PASS real post and standalone page waves span the viewport without growing taller or overflowing');
  await page.navigate();
  const luminance = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  const contrast = opacity => (luminance(opacity + (1 - opacity) * .25) + .05) / (luminance(.25) + .05);
  assert.ok(contrast(1) >= 7 && contrast(.85) >= 5);
  console.log(`PASS white-cover conservative contrast: title=${contrast(1).toFixed(2)}:1 label=${contrast(.85).toFixed(2)}:1`);
  await page.command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  assert.equal(await page.evaluate(`[...document.querySelectorAll('.sg-post-nav-info, .sg-related-content')].every(el => getComputedStyle(el).opacity === '1')`), true);
  assert.equal(await page.evaluate(`[...document.querySelectorAll('.sg-post-waves .parallax use')].every(el => getComputedStyle(el).animationName === 'none')`), true, 'Reduced motion keeps the wave static');
  // Real list data helpers: a read-only fixture DB verifies one batch, not a query per card.
  await page.navigate('/?mode=cards');
  const data = await page.evaluate(`JSON.parse(document.querySelector('#card-data').textContent)`);
  assert.deepEqual(data.values, [null, null, null, 0, 0, 0, 42]);
  assert.deepEqual(data.home.map(card => [card.cover, card.views]), [['/body-image-cover.svg', null], ['/cover.svg', 0], ['/configured-default.svg', 42]]);
  assert.deepEqual(data.search.map(card => [card.cover, card.views]), [['', null], ['/cover.svg', 0], ['', 42]]);
  assert.deepEqual(data.queries, [5, 3], 'Use existing field/taxonomy batches, without per-card view queries');
  assert.equal(data.genericCover, '/configured-default.svg', 'Generic sg_cover keeps its configured default');
  assert.equal(data.defaultListCover, '/configured-default.svg');
  assert.ok(data.media[0].endsWith('/usr/uploads/cover.svg') && data.media[1].endsWith('/usr/themes/soraglass/dist/img/own.svg'));
  const listCards = await page.evaluate(`(() => [...document.querySelectorAll('.sg-feature-card')].map(card => ({
    textOnly: card.classList.contains('is-text-only'), hasCover: card.classList.contains('has-cover'), images: card.querySelectorAll('img').length,
    image: card.querySelector('.sg-feature-media img')?.getAttribute('src') ?? null,
    copy: !!card.querySelector('.sg-feature-copy'), media: !!card.querySelector('.sg-feature-media'), quote: !!card.querySelector('.sg-feature-quote'),
    views: card.querySelector('.is-views')?.textContent.trim() ?? null,
    title: card.querySelector('h3.sg-feature-title a')?.textContent,
    emptyLinks: card.querySelectorAll('a[href=""], a[aria-hidden="true"], a a').length
  })))()`);
  assert.equal(listCards.length, 10);
  assert.ok(listCards.every(card => card.quote && card.title && !card.emptyLinks));
  assert.ok(listCards.filter(card => card.textOnly).every(card => !card.images && !card.media && !card.copy));
  assert.deepEqual(listCards.slice(0, 3).map(card => [card.hasCover, card.image, card.copy]), [
    [true, '/body-image-cover.svg', true],
    [true, '/cover.svg', true],
    [true, '/configured-default.svg', true],
  ], 'Shared feature cards keep all three home cover sources');
  assert.equal(listCards[0].views, null);
  assert.equal(listCards[1].views, '阅读量 0');
  assert.equal(listCards[2].views, '阅读量 42');
  assert.equal(listCards[2].title, '未命名文章');
  assert.equal(listCards[7].views, '阅读量 0', 'Widget fields preserve integer zero');
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-feature-taxonomy span.sg-meta-link').length`), 4);
  assert.equal(await page.evaluate(`document.querySelectorAll('[data-sg-archive-card]').length`), 1);
  assert.equal(await page.evaluate(`window.__cardXss || 0`), 0);
  assert.equal(await page.evaluate(`performance.getEntriesByType('resource').some(e => /default-must-not-load|body-image-explicit-ignored/.test(e.name))`), false);
  console.log('PASS real home/search/Widget cards: explicit cover, missing/zero/int/str views, batching, taxonomy and escaped text');

  const dates = await page.evaluate(`[...document.querySelectorAll('.sg-feature-card')].map(card => card.querySelector('time.sg-feature-date')?.dateTime ?? null)`);
  assert.deepEqual(dates, [null, null, null, '2026-01-01', null, '2026-01-01', null, '2026-01-01', null, null], 'Only dated text cards show the site date');
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-feature-card.has-cover time, .sg-feature-top .is-cate').length`), 0);
  assert.deepEqual(await page.evaluate(`[...document.querySelector('.is-text-only time.sg-feature-date').children].map(part => part.textContent)`), ['01', '1月', '2026']);
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-feature-card')[8].querySelector('.sg-feature-meta .is-cate a').pathname`), '/category/only/');
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-feature-card')[9].querySelector('.sg-feature-meta')`), null);
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-feature-top .sg-sticky-badge, .is-text-only .sg-sticky-badge').length`), 2);
  for (const width of [320, 572, 1069, 1440]) {
    await page.command('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 });
    const layout = await page.evaluate(`(async () => {
      await document.fonts.ready;
      return [...document.querySelectorAll('.sg-feature-card')].map(card => {
        const bounds = card.getBoundingClientRect();
        const media = card.querySelector('.sg-feature-media')?.getBoundingClientRect();
        const date = card.querySelector('time')?.getBoundingClientRect();
        const body = card.querySelector('.sg-feature-body').getBoundingClientRect();
        const title = card.querySelector('.sg-feature-title').getBoundingClientRect();
        const excerpt = card.querySelector('.sg-feature-quote').getBoundingClientRect();
        const category = card.querySelector('.is-cate')?.getBoundingClientRect();
        const badge = card.querySelector('.sg-sticky-badge')?.getBoundingClientRect();
        const meta = card.querySelector('.sg-feature-meta')?.getBoundingClientRect();
        return {
          fits: card.scrollWidth <= card.clientWidth + 1 && bounds.right <= innerWidth + 1 && excerpt.height > 0 && excerpt.bottom <= bounds.bottom,
          placement: media ? title.top >= media.bottom && (!badge || badge.bottom <= body.top)
            : (!date || date.right <= title.left || date.bottom <= title.top) && (!badge || badge.bottom <= title.top),
          footer: (!meta || (meta.top >= excerpt.bottom - 1 && meta.bottom <= bounds.bottom))
            && (!category || (!!card.querySelector('.sg-feature-meta .is-cate') && category.top >= meta.top && category.bottom <= meta.bottom + 1))
        };
      });
    })()`);
    assert.ok(layout.every(item => item.fits && item.placement && item.footer), 'Badge, date rail and category footer at ' + width + ': ' + JSON.stringify(layout));
    const targets = await page.evaluate(`(() => {
      const card = document.querySelectorAll('.sg-feature-card')[1];
      card.scrollIntoView({ block: 'center', behavior: 'instant' });
      return ['.sg-feature-media', '.sg-feature-title', '.sg-feature-quote', '.is-views', '.is-cate a', '.is-tags a'].map(selector => {
        const rect = card.querySelector(selector).getBoundingClientRect();
        return document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)?.closest('a')?.pathname;
      });
    })()`);
    assert.deepEqual(targets, [...Array(4).fill('/archives/2/'), '/category/tech/', '/tag/php/'], 'Independent card and taxonomy targets at ' + width);
  }
  await page.evaluate(`document.querySelectorAll('.sg-feature-card')[1].querySelector('.sg-feature-media').focus()`);
  for (const selector of ['.sg-feature-title a', '.is-cate a', '.is-tags a']) {
    await page.key('Tab');
    assert.ok(await page.evaluate(`document.activeElement === document.querySelectorAll('.sg-feature-card')[1].querySelector('${selector}')`), 'Tab reaches ' + selector);
  }
  await page.command('Emulation.setTouchEmulationEnabled', { enabled: false });
  assert.deepEqual(await page.evaluate(`(() => {
    const card = document.activeElement.closest('.sg-feature-card');
    return [getComputedStyle(card).translate, getComputedStyle(card.querySelector('img')).transform];
  })()`), ['none', 'none'], 'Reduced motion suppresses card lift and zoom');
  await page.command('Emulation.setTouchEmulationEnabled', { enabled: true });
  console.log('PASS text date rail, footer categories, independent links, Tab and reduced motion at 320/572/1069/1440px');

  await page.navigate('/?mode=notes');
  const moments = await page.evaluate(`[...document.querySelectorAll('.sg-moment[data-sg-tl-item]')].map(card => {
    const date = card.querySelector('time.sg-moment-day');
    const clock = card.querySelector('.sg-moment-who time');
    return { day: date?.dateTime, label: date?.getAttribute('aria-label'), title: date?.title,
      parts: date && [...date.children].map(part => part.textContent), clock: clock?.textContent,
      times: card.querySelectorAll('time').length, tag: card.dataset.tag, stamp: Number(card.dataset.ts) };
  })`);
  assert.equal(moments.length, 3);
  assert.equal(moments[0].day, '2026-01-01');
  assert.equal(moments[0].label, '2026年1月1日');
  assert.deepEqual(moments[0].parts, ['2026.01', '01']);
  assert.equal(moments[0].clock, '01:30');
  assert.equal(moments[0].tag, '日常');
  assert.equal(moments[0].stamp, Date.parse('2026-01-01T01:30:00Z') / 1000);
  assert.match(moments[1].title, /2 小时前$/, 'Use the raw timestamp for relative time');
  assert.equal(moments[2].times, 0, 'Missing dates must not create a 1970 calendar or clock');
  console.log('PASS notes calendar, site clock, relative time and missing dates');

  const notesBundle = (await build({
    stdin: { contents: "import { initNotes } from './src/scripts/modules/notes'; initNotes();", resolveDir: root, loader: 'ts' },
    bundle: true, write: false, target: 'es2020',
  })).outputFiles[0].text;
  await page.evaluate(notesBundle);
  for (const [width, columns] of [[1440, 3], [640, 2], [639, 1], [320, 1], [1024, 3]]) {
    await page.command('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 });
    await page.wait(`new Set([...document.querySelectorAll('.sg-moment')].map(card => card.style.gridColumn)).size === ${columns}`);
    assert.ok(await page.evaluate(`(() => {
      const cards = [...document.querySelectorAll('.sg-moment')];
      return cards.every((card, index) => {
        const bounds = card.getBoundingClientRect(), date = card.querySelector('.sg-moment-day')?.getBoundingClientRect();
        const head = card.querySelector('.sg-moment-who').getBoundingClientRect();
        return card.scrollWidth <= card.clientWidth + 1 && bounds.right <= innerWidth + 1
          && (!date || (Math.abs(date.top - bounds.top) < 2 && date.left > head.right && date.right <= bounds.right))
          && cards.slice(0, index).every(other => {
            const earlier = other.getBoundingClientRect();
            return earlier.bottom <= bounds.top || earlier.right <= bounds.left || earlier.left >= bounds.right;
          });
      });
    })()`), 'Keep notes and date slips within their columns at ' + width);
  }
  console.log('PASS notes resize between three, two and one columns without overlapping dates');

  // Bundle the real article module only in memory; the fixture never boots a database-backed Typecho route.
  const articleBundle = (await build({
    stdin: { contents: "export { initArticle } from './src/scripts/modules/article';", resolveDir: root, loader: 'ts' },
    bundle: true, write: false, format: 'iife', globalName: 'articleModule', target: 'es2020', loader: { '.css': 'empty' },
  })).outputFiles[0].text;
  await page.navigate('/?hl=%E6%B1%89');
  await page.evaluate(`window.originalZiText = document.querySelector('[data-sg-article]').textContent`);
  await page.evaluate(articleBundle);
  await page.evaluate('articleModule.initArticle();');
  assert.equal(await page.evaluate(`document.querySelectorAll('[data-sg-article] mark.sg-zi-hl').length`), 1, '?hl=汉 inserts a mark into article text');
  assert.equal(await page.evaluate(`document.querySelector('.sg-zi-hl-badge')?.textContent.includes('清除')`), true, 'Highlighter clear badge appears');
  await page.evaluate(`document.querySelector('.sg-zi-hl-badge').click()`);
  assert.equal(await page.evaluate(`document.querySelectorAll('[data-sg-article] mark.sg-zi-hl').length`), 0, 'Clear badge removes highlight marks');
  assert.equal(await page.evaluate(`location.search`), '', 'Clear badge removes the hl query without reloading');
  assert.equal(await page.evaluate(`document.querySelector('[data-sg-article]').textContent === window.originalZiText`), true, 'Clearing highlights preserves article text');
  console.log('PASS independent ?hl=汉 highlight and clear behavior');
  await page.command('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  await page.navigate('/?mode=reading');
  await page.evaluate(`window.originalTable = document.querySelector('#reading-table'); window.originalMarkup = originalTable.innerHTML; window.originalHeading = document.querySelector('[data-sg-article] h2'); window.originalCode = [...document.querySelectorAll('pre code')].map(code => code.textContent);`);
  await page.evaluate(articleBundle);
  await page.evaluate('articleModule.initArticle(); articleModule.initArticle();');
  await page.wait(`document.querySelectorAll('.sg-code-lang').length === 4`);
  assert.equal(await page.evaluate(`document.querySelector('#reading-table') === window.originalTable && originalTable.innerHTML === window.originalMarkup && document.querySelector('[data-sg-article] h2') === window.originalHeading`), true, 'Enhancement moves nodes without rewriting author content');
  assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('.sg-table-wrap')].map(wrap => ({tabindex:wrap.tabIndex, role:wrap.getAttribute('role'), label:wrap.getAttribute('aria-label'), labelledby:wrap.getAttribute('aria-labelledby')}))`), [
    { tabindex: 0, role: 'region', label: null, labelledby: 'parameter-caption' },
    { tabindex: 0, role: 'region', label: '表格 2', labelledby: null },
    { tabindex: 0, role: 'region', label: '无需改写的标题', labelledby: null },
    { tabindex: 0, role: 'region', label: '作者包装', labelledby: null },
  ]);
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-table-wrap .sg-table-wrap').length`), 0);
  assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('.sg-code-lang')].map(el => el.textContent)`), ['JSON', 'Bash', 'PHP', 'Text']);
  assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('pre code')].map(code => code.textContent)`), await page.evaluate('window.originalCode'));
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-code-copy').length`), 4);
  await page.evaluate(`document.querySelector('.sg-code-fold').click()`);
  assert.equal(await page.evaluate(`document.querySelector('.sg-code-fold').getAttribute('aria-expanded')`), 'false');
  await page.evaluate(`document.querySelector('.sg-code-fold').click()`);
  assert.equal(await page.evaluate(`document.querySelector('.sg-code-fold').getAttribute('aria-expanded')`), 'true');
  for (const dark of [false, true]) {
    await page.evaluate(`document.documentElement.classList.toggle('dark', ${dark}); originalTable.parentElement.scrollIntoView({block:'center'}); originalTable.parentElement.focus();`);
    assert.equal(await page.evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`), true);
    assert.equal(await page.evaluate(`originalTable.parentElement.scrollWidth > originalTable.parentElement.clientWidth && getComputedStyle(originalTable).display === 'table'`), true);
    assert.equal(await page.evaluate(`(() => { const c=originalTable.querySelector('tbody code').getBoundingClientRect(), cell=originalTable.querySelector('tbody th').getBoundingClientRect(); return c.left >= cell.left && c.right <= cell.right; })()`), true, 'description fits intact inside the first cell');
  }
  await page.evaluate(`originalTable.parentElement.scrollLeft=0; originalTable.parentElement.focus()`);
  await page.command('Input.dispatchKeyEvent', {type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
  await page.command('Input.dispatchKeyEvent', {type:'keyUp',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
  await page.wait(`originalTable.parentElement.scrollLeft > 0`);
  console.log('PASS real article DOM: named idempotent table regions, preserved semantics, keyboard scroll, code aliases/copy controls/folding');
  await page.screenshot('reading-375-dark');
  await page.command('Emulation.setScriptExecutionDisabled', { value: true });
  await page.navigate('/?mode=reading');
  assert.equal(await page.evaluate(`document.querySelectorAll('.sg-table-wrap').length`), 1, 'Without JS, only the author wrapper exists');
  assert.equal(await page.evaluate(`(() => {const t=document.querySelector('#reading-table'); return getComputedStyle(t).overflowX === 'auto' && t.scrollWidth > t.clientWidth && document.documentElement.scrollWidth <= innerWidth + 1;})()`), true);
  console.log('PASS no-JS table overflow fallback without page overflow');
  await page.navigate();
  assert.equal(await page.evaluate(`[...document.querySelectorAll('.sg-post-nav-info b, .sg-related-title')].every(el => el.textContent.length > 10)`), true);
  assert.deepEqual(page.problems, []);
  console.log('PASS desktop/mobile light/dark, reduced motion and no-JS titles; no PHP/browser exceptions');
} finally { await page.close(); }
