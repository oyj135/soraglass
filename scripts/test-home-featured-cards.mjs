import assert from 'node:assert/strict';
import { browserFixture } from './test-search-accessibility-browser.mjs';

const page = await browserFixture({ fixture: 'scripts/test-post-links-fixture.php', styles: 'theme' });

try {
  await page.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await page.navigate('/?mode=home-cards');
  await page.evaluate('document.fonts.ready');
  await page.wait(`[...document.querySelectorAll('.sg-feature-media img')].every(image => image.complete && image.naturalWidth === 960)`);
  await page.evaluate(`[...document.querySelectorAll('.sg-feature-media img')].forEach(image => image.classList.add('sg-img-loaded'))`);

  const content = await page.evaluate(`(() => {
    const cards = [...document.querySelectorAll('[data-sg-home-feature-card]')];
    return {
      count: cards.length,
      coverCount: cards.filter(card => card.classList.contains('has-cover')).length,
      titles: cards.map(card => card.querySelector('.sg-feature-title a')?.textContent.trim()),
      dates: cards.slice(0, 3).map(card => ({ label: card.querySelector('time.sg-feature-published')?.textContent.trim(), date: card.querySelector('time.sg-feature-published')?.dateTime })),
      textOnly: {
        hasCover: cards[3].classList.contains('has-cover'),
        date: cards[3].querySelector('time.sg-feature-date')?.dateTime ?? null,
        quote: cards[3].querySelector('.sg-feature-quote')?.textContent.trim(),
        views: cards[3].querySelector('.is-views')?.textContent.trim(),
        height: cards[3].getBoundingClientRect().height,
        padding: getComputedStyle(cards[3].querySelector('.sg-feature-body')).paddingInline,
        quoteSize: getComputedStyle(cards[3].querySelector('.sg-feature-quote')).fontSize,
      },
      pinned: cards[1].querySelector('.sg-sticky-badge')?.textContent.trim(),
      meta: [...cards[1].querySelectorAll('.sg-feature-meta .sg-meta-link')].map(link => link.textContent.trim()),
      titleClamp: getComputedStyle(cards[1].querySelector('.sg-feature-cover-title span')).webkitLineClamp,
      noOverflow: cards.every(card => [...card.querySelectorAll('*')].every(element =>
        element.clientWidth === 0 || element.scrollWidth <= element.clientWidth + 1)),
    };
  })()`);

  assert.equal(content.count, 4);
  assert.equal(content.coverCount, 3);
  assert.deepEqual(content.dates.map(date => [date.date, date.label]), [
    ['2026-01-01', '发表于 2026年01月01日'],
    ['2026-01-01', '发表于 2026年01月01日'],
    ['2026-01-01', '发表于 2026年01月01日'],
  ]);
  assert.equal(content.pinned, '精选');
  assert.ok(content.meta.includes('技术') && content.meta.includes('PHP'));
  assert.equal(content.textOnly.hasCover, false);
  assert.equal(content.textOnly.date, null, 'Missing creation dates must not create an invalid date rail');
  assert.match(content.textOnly.quote, /纯文字文章/);
  assert.equal(content.textOnly.views, '阅读量 12');
  assert.ok(content.textOnly.height < 300, `Text-only homepage cards keep their natural height: ${content.textOnly.height}px`);
  assert.equal(content.textOnly.padding, '20px', 'The homepage cover-card padding does not leak into text-only cards');
  assert.equal(content.textOnly.quoteSize, '14.4px', 'The cover-card excerpt scale does not leak into text-only cards');
  assert.equal(content.titleClamp, '3');
  assert.equal(content.noOverflow, true);
  console.log('PASS real PHP home cards render cover titles, site dates, metadata and unchanged text-only structure');

  const viewports = [
    [320, 1], [390, 1], [572, 1], [768, 1], [1023, 2], [1024, 1], [1280, 2], [1440, 2],
  ];
  for (const [width, expectedColumns] of viewports) {
    await page.command('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width < 768 });
    const layout = await page.evaluate(`(() => {
      const grid = document.querySelector('.sg-home-grid');
      const cards = [...grid.querySelectorAll('.sg-feature-card')];
      const firstTop = cards[0].getBoundingClientRect().top;
      const columns = cards.filter(card => Math.abs(card.getBoundingClientRect().top - firstTop) < 1).length;
      const gridRect = grid.getBoundingClientRect();
      return {
        columns,
        width: gridRect.width,
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        cardWidths: cards.map(card => card.getBoundingClientRect().width),
        covers: cards.slice(0, 3).map(card => {
          const cover = card.querySelector('.sg-feature-top').getBoundingClientRect();
          const cardRect = card.getBoundingClientRect();
          return { height: cardRect.height, coverHeight: cover.height, coverWidth: cover.width };
        }),
      };
    })()`);
    assert.equal(layout.columns, expectedColumns, `Actual home-column width at ${width}px: ${JSON.stringify(layout)}`);
    assert.ok(layout.pageOverflow <= 1, `No viewport overflow at ${width}px: ${JSON.stringify(layout)}`);
    assert.ok(layout.cardWidths.every(cardWidth => cardWidth <= layout.width + 1), `Cards stay in the home column at ${width}px`);
    assert.ok(layout.covers.every(cover => cover.coverHeight > 0 && cover.coverHeight < cover.coverWidth), `Cover image region remains responsive at ${width}px: ${JSON.stringify(layout.covers)}`);
    if (layout.columns === 2) {
      assert.ok(layout.covers.every(cover => cover.height >= 520), `Two-column featured cards are visibly larger at ${width}px: ${JSON.stringify(layout.covers)}`);
    }
    if (width >= 1024) {
      assert.ok(layout.covers.every(cover => cover.height >= 180), `Cover retains a substantial area on desktop at ${width}px`);
    }
    console.log(`PASS ${width}px home layout uses ${layout.columns} column${layout.columns === 1 ? '' : 's'} without page overflow`);
  }

  await page.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  const contrast = await page.evaluate(`(() => {
    const card = document.querySelector('[data-sg-home-feature-card].has-cover');
    const title = getComputedStyle(card.querySelector('.sg-feature-cover-title a'));
    const top = getComputedStyle(card.querySelector('.sg-feature-top'));
    const titleShade = top.getPropertyValue('--sg-home-feature-title-shade').match(/[\\d.]+/g).map(Number);
    const edgeShade = top.getPropertyValue('--sg-home-feature-edge-shade').match(/[\\d.]+/g).map(Number);
    const combinedOpacity = 1 - (1 - edgeShade[3]) * (1 - titleShade[3]);
    const overWhite = titleShade.slice(0, 3).map(channel => channel * combinedOpacity + 255 * (1 - combinedOpacity));
    const luminance = channels => channels.map(channel => channel / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
    const foreground = title.color.match(/[\\d.]+/g).slice(0, 3).map(Number);
    const light = luminance(foreground), dark = luminance(overWhite);
    return { ratio: (Math.max(light, dark) + .05) / (Math.min(light, dark) + .05), color: title.color, overlay: combinedOpacity, edgeOverlay: edgeShade[3] };
  })()`);
  assert.ok(contrast.ratio >= 4.5, `White title remains readable over a bright-cover worst case: ${JSON.stringify(contrast)}`);
  const titleBounds = await page.evaluate(`(() => {
    const bounds = document.querySelector('[data-sg-home-feature-card] .sg-feature-cover-title a').getBoundingClientRect();
    return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  })()`);
  await page.command('Input.dispatchMouseEvent', { type: 'mouseMoved', ...titleBounds });
  assert.equal(await page.evaluate(`document.querySelector('[data-sg-home-feature-card] .sg-feature-cover-title a').matches(':hover')`), true);
  assert.equal(await page.evaluate(`getComputedStyle(document.querySelector('[data-sg-home-feature-card] .sg-feature-cover-title a:is(:hover, :focus-visible)')).color`), 'rgb(249, 242, 224)');
  console.log(`PASS cover title contrast stays ${contrast.ratio.toFixed(2)}:1 on a white-cover worst case and keeps white on hover`);

  const clickTargets = await page.evaluate(`(() => {
    const card = document.querySelectorAll('[data-sg-home-feature-card]')[1];
    const targets = ['.sg-feature-cover-title span', '.sg-feature-published', '.sg-feature-quote', '.is-views', '.is-cate a', '.is-tags a'];
    return targets.map(selector => {
      const bounds = card.querySelector(selector).getBoundingClientRect();
      return document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)?.closest('a')?.pathname;
    });
  })()`);
  assert.deepEqual(clickTargets, ['/archives/2/', '/archives/2/', '/archives/2/', '/archives/2/', '/category/tech/', '/tag/php/']);

  await page.evaluate(`document.querySelectorAll('[data-sg-home-feature-card]')[1].querySelector('.sg-feature-media').focus()`);
  assert.equal(await page.evaluate(`getComputedStyle(document.querySelector('[data-sg-home-feature-card] .sg-feature-top'), '::after').outlineWidth`), '3px');
  await page.key('Tab');
  assert.equal(await page.evaluate(`document.activeElement === document.querySelectorAll('[data-sg-home-feature-card]')[1].querySelector('.sg-feature-cover-title a')`), true);
  assert.equal(await page.evaluate(`getComputedStyle(document.querySelectorAll('[data-sg-home-feature-card]')[1].querySelector('.sg-feature-cover-title span')).outlineWidth`), '3px');
  await page.key('Tab');
  assert.equal(await page.evaluate(`document.activeElement === document.querySelectorAll('[data-sg-home-feature-card]')[1].querySelector('.sg-feature-meta .is-cate a')`), true);
  await page.key('Tab');
  assert.equal(await page.evaluate(`document.activeElement === document.querySelectorAll('[data-sg-home-feature-card]')[1].querySelector('.sg-feature-meta .is-tags a')`), true);
  console.log('PASS cover, title, category and tag links keep independent click targets and visible keyboard focus');

  await page.command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  assert.deepEqual(await page.evaluate(`(() => {
    const card = document.querySelectorAll('[data-sg-home-feature-card]')[1];
    return [getComputedStyle(card).translate, getComputedStyle(card.querySelector('img')).transform];
  })()`), ['none', 'none']);
  await page.evaluate(`document.documentElement.classList.add('dark')`);
  assert.equal(await page.evaluate(`getComputedStyle(document.querySelector('[data-sg-home-feature-card] .sg-feature-cover-title a')).color`), 'rgb(249, 242, 224)');
  assert.notEqual(await page.evaluate(`getComputedStyle(document.querySelector('[data-sg-home-feature-card] .sg-feature-body')).backgroundColor`), 'rgba(0, 0, 0, 0)');
  await page.screenshot('home-cards-desktop-dark');
  await page.evaluate(`document.documentElement.classList.remove('dark')`);
  await page.screenshot('home-cards-desktop-light');
  await page.command('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 1, mobile: true });
  await page.screenshot('home-cards-mobile-light');
  assert.deepEqual(page.problems, []);
  console.log('PASS light/dark themes and reduced motion without browser exceptions');
} finally {
  await page.close();
}
