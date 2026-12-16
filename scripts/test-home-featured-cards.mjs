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
    const lead = document.querySelector('.sg-home-feature-lead');
    const support = document.querySelector('.sg-home-feature-support');
    const more = document.querySelector('.sg-home-grid');
    return {
      count: cards.length,
      coverCount: cards.filter(card => card.classList.contains('has-cover')).length,
      groups: {
        lead: lead?.querySelectorAll('[data-sg-home-feature-card]').length ?? 0,
        support: support?.querySelectorAll('[data-sg-home-feature-card]').length ?? 0,
        more: more?.querySelectorAll('[data-sg-home-feature-card]').length ?? 0,
        moreTitle: document.querySelector('.sg-home-continued-title')?.textContent.trim() ?? null,
      },
      titles: cards.map(card => card.querySelector('.sg-feature-title a')?.textContent.trim()),
      dates: cards.slice(0, 3).map(card => ({ label: card.querySelector('time.sg-feature-published')?.textContent.trim(), date: card.querySelector('time.sg-feature-published')?.dateTime })),
      textOnly: {
        hasCover: cards.at(-1).classList.contains('has-cover'),
        date: cards.at(-1).querySelector('time.sg-feature-date')?.dateTime ?? null,
        quote: cards.at(-1).querySelector('.sg-feature-quote')?.textContent.trim(),
        views: cards.at(-1).querySelector('.is-views')?.textContent.trim(),
        height: cards.at(-1).getBoundingClientRect().height,
        width: cards.at(-1).getBoundingClientRect().width,
        padding: getComputedStyle(cards.at(-1).querySelector('.sg-feature-body')).paddingInline,
        quoteSize: getComputedStyle(cards.at(-1).querySelector('.sg-feature-quote')).fontSize,
      },
      pinned: cards[1].querySelector('.sg-sticky-badge')?.textContent.trim(),
      meta: [...cards[1].querySelectorAll('.sg-feature-meta .sg-meta-link')].map(link => link.textContent.trim()),
      titleClamp: getComputedStyle(cards[1].querySelector('.sg-feature-cover-title span')).webkitLineClamp,
      noOverflow: cards.every(card => [...card.querySelectorAll('*')].every(element =>
        element.clientWidth === 0 || element.scrollWidth <= element.clientWidth + 1)),
    };
  })()`);

  assert.equal(content.count, 6);
  assert.equal(content.coverCount, 5);
  assert.deepEqual(content.groups, { lead: 1, support: 2, more: 3, moreTitle: '继续阅读' });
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
  assert.equal(content.textOnly.padding, content.textOnly.width <= 339 ? '16px' : '20px', 'Text-only cards retain the shared compact padding rule at narrow card widths');
  assert.equal(content.textOnly.quoteSize, '14.4px', 'The cover-card excerpt scale does not leak into text-only cards');
  assert.equal(content.titleClamp, '3');
  assert.equal(content.noOverflow, true);
  console.log('PASS real PHP home cards render cover titles, site dates, metadata and unchanged text-only structure');

  const sampleCounts = [0, 1, 2, 3, 4, 6];
  for (const count of sampleCounts) {
    await page.navigate(`/?mode=home-cards&count=${count}`);
    const groups = await page.evaluate(`(() => ({
      count: document.querySelectorAll('[data-sg-home-feature-card]').length,
      sectionCount: document.querySelectorAll('.sg-home-latest').length,
      lead: document.querySelectorAll('.sg-home-feature-lead > [data-sg-home-feature-card]').length,
      support: document.querySelectorAll('.sg-home-feature-support > [data-sg-home-feature-card]').length,
      more: document.querySelectorAll('.sg-home-grid > [data-sg-home-feature-card]').length,
      moreTitle: document.querySelector('.sg-home-continued-title')?.textContent.trim() ?? null,
    }))()`);
    const expectedLead = count > 0 ? 1 : 0;
    assert.deepEqual(groups, {
      count,
      sectionCount: expectedLead,
      lead: expectedLead,
      support: Math.min(Math.max(count - 1, 0), 2),
      more: Math.max(count - 3, 0),
      moreTitle: count > 3 ? '继续阅读' : null,
    }, `Article grouping remains valid with ${count} articles`);
    if (count === 2) {
      const heights = await page.evaluate(`(() => ({
        lead: document.querySelector('.sg-home-feature-lead [data-sg-home-feature-card]').getBoundingClientRect().height,
        support: document.querySelector('.sg-home-feature-support [data-sg-home-feature-card]').getBoundingClientRect().height,
      }))()`);
      assert.ok(heights.support < heights.lead * .7, `A single secondary card keeps its compact height: ${JSON.stringify(heights)}`);
    }
  }
  await page.navigate('/?mode=home-cards');
  await page.wait(`[...document.querySelectorAll('.sg-feature-media img')].every(image => image.complete && image.naturalWidth === 960)`);
  await page.evaluate(`[...document.querySelectorAll('.sg-feature-media img')].forEach(image => image.classList.add('sg-img-loaded'))`);

  const viewports = [
    [320, 1, 1, 1], [390, 1, 1, 1], [572, 1, 1, 1], [768, 1, 2, 2],
    [1023, 2, 1, 3], [1024, 2, 1, 3], [1280, 2, 1, 3], [1439, 2, 1, 3], [1440, 2, 1, 3], [1920, 2, 1, 3],
  ];
  for (const [width, expectedFeatureColumns, expectedSupportColumns, expectedMoreColumns] of viewports) {
    await page.command('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width < 768 });
    const layout = await page.evaluate(`(() => {
      const section = document.querySelector('.sg-home-latest');
      const feature = document.querySelector('.sg-home-feature-layout');
      const support = document.querySelector('.sg-home-feature-support');
      const more = document.querySelector('.sg-home-grid');
      const firstRowColumns = cards => {
        if (!cards.length) return 0;
        const firstTop = cards[0].getBoundingClientRect().top;
        return cards.filter(card => Math.abs(card.getBoundingClientRect().top - firstTop) < 1).length;
      };
      const featureChildren = [...feature.children];
      const supportCards = [...(support?.children ?? [])];
      const moreCards = [...(more?.children ?? [])];
      const cards = [...document.querySelectorAll('[data-sg-home-feature-card]')];
      const leadCard = document.querySelector('.sg-home-feature-lead [data-sg-home-feature-card]');
      const coverCards = cards.filter(card => card.classList.contains('has-cover'));
      const sectionWidth = section.getBoundingClientRect().width;
      return {
        featureColumns: firstRowColumns(featureChildren),
        supportColumns: firstRowColumns(supportCards),
        moreColumns: firstRowColumns(moreCards),
        width: sectionWidth,
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        cardWidths: cards.map(card => card.getBoundingClientRect().width),
        lead: { height: leadCard.getBoundingClientRect().height, coverHeight: leadCard.querySelector('.sg-feature-top').getBoundingClientRect().height },
        supportHeights: supportCards.map(card => card.getBoundingClientRect().height),
        covers: coverCards.map(card => {
          const cover = card.querySelector('.sg-feature-top').getBoundingClientRect();
          const cardRect = card.getBoundingClientRect();
          return { height: cardRect.height, width: cardRect.width, coverHeight: cover.height, coverWidth: cover.width };
        }),
      };
    })()`);
    assert.equal(layout.featureColumns, expectedFeatureColumns, `Lead/support layout at ${width}px: ${JSON.stringify(layout)}`);
    assert.equal(layout.supportColumns, expectedSupportColumns, `Secondary-card layout at ${width}px: ${JSON.stringify(layout)}`);
    assert.equal(layout.moreColumns, expectedMoreColumns, `Continue-reading grid at ${width}px: ${JSON.stringify(layout)}`);
    assert.ok(layout.pageOverflow <= 1, `No viewport overflow at ${width}px: ${JSON.stringify(layout)}`);
    assert.ok(layout.cardWidths.every(cardWidth => cardWidth <= layout.width + 1), `Cards stay in the home column at ${width}px`);
    assert.ok(layout.covers.every(cover => cover.coverHeight > 0 && cover.coverHeight < cover.height && cover.coverWidth <= cover.width + 1), `Cover and paper regions stay within each card at ${width}px: ${JSON.stringify(layout.covers)}`);
    assert.ok(layout.lead.height >= 500 && layout.lead.coverHeight >= 250, `Lead card remains the visual anchor at ${width}px: ${JSON.stringify(layout.lead)}`);
    assert.ok(layout.supportHeights.every(height => height < layout.lead.height * .7), `Secondary cards stay compact at ${width}px: ${JSON.stringify(layout.supportHeights)}`);
    if (width >= 1024) {
      assert.ok(layout.covers.every(cover => cover.coverHeight >= 120), `Cover retains a substantial area on desktop at ${width}px`);
    }
    console.log(`PASS ${width}px home layout uses ${layout.featureColumns} lead/support columns, ${layout.supportColumns} secondary columns and ${layout.moreColumns} continuation columns`);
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
