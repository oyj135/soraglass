/** About room checks against the real PHP template, stylesheet, and page module. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { browserFixture, root } from './test-search-accessibility-browser.mjs';

const mainSource = await fs.readFile(path.join(root, 'src/scripts/main.ts'), 'utf8');
assert.match(mainSource, /function loadAbout\(\): void/, 'browser checks must include the normal main.ts About loader');
assert.match(mainSource, /loadAbout\(\);/, 'boot and PJAX remount must both use the normal page entry');
const entry = mainSource
  .replace(/^import ['"]\.\.\/styles\/main\.css['"];?\s*\r?\n/m, '')
  .replace(/import\((['"])\S+\.css\1\)/g, 'Promise.resolve()')
  .replace(/(["'])\.\/modules\//g, '$1./src/scripts/modules/') + '\n' + [
  "import { disposePage } from './src/scripts/modules/lifecycle';",
  "import { initAbout } from './src/scripts/modules/about';",
  "const aboutRoot = () => document.querySelector('[data-sg-page=\"about\"][data-sg-about-room]');",
  'window.mountAbout = () => { const page = aboutRoot(); if (page) initAbout(page); };',
  'window.disposeAbout = disposePage;',
].join('\n');

const chapters = ['about', 'work', 'life'];
const viewports = [[1440, 1000], [1000, 1000], [768, 1000], [390, 900], [360, 800]];
const inspect = (page, fn, ...args) => page.evaluate('(' + fn.toString() + ')(' + args.map(value => JSON.stringify(value)).join(',') + ')');

async function settle(page) {
  await inspect(page, async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function navigateAbout(page, route = '/about/sample/') {
  await page.navigate(route);
  await page.wait('typeof window.mountAbout === "function" && !!document.querySelector("[data-sg-about-tabs]:not([hidden])")');
  await settle(page);
}

async function selectChapter(page, chapter) {
  await inspect(page, value => document.querySelector('[data-sg-about-tab="' + value + '"]').click(), chapter);
  await settle(page);
  await assertSelected(page, chapter);
}

async function assertSelected(page, chapter) {
  const state = await inspect(page, () => ({
    tabs: Array.from(document.querySelectorAll('[data-sg-about-tab]')).map(tab => ({
      name: tab.dataset.sgAboutTab,
      selected: tab.getAttribute('aria-selected'),
      tabIndex: tab.tabIndex,
      controls: tab.getAttribute('aria-controls'),
      role: tab.getAttribute('role'),
    })),
    panels: Array.from(document.querySelectorAll('[data-sg-about-panel]')).map(panel => ({
      name: panel.dataset.sgAboutPanel,
      hidden: panel.hidden,
      role: panel.getAttribute('role'),
      labelledBy: panel.getAttribute('aria-labelledby'),
    })),
  }));
  assert.deepEqual(state.tabs.map(tab => tab.name), chapters, 'all three chapter controls must remain available');
  assert.deepEqual(state.panels.map(panel => panel.name), chapters, 'all three chapter panels must remain in the document');
  for (const tab of state.tabs) {
    assert.equal(tab.selected, String(tab.name === chapter), tab.name + ': aria-selected must match the selected chapter');
    assert.equal(tab.tabIndex, tab.name === chapter ? 0 : -1, tab.name + ': only the selected tab belongs in the Tab order');
    assert.equal(tab.controls, 'sg-about-panel-' + tab.name);
    assert.equal(tab.role, 'tab');
  }
  for (const panel of state.panels) {
    assert.equal(panel.hidden, panel.name !== chapter, panel.name + ': hidden must match the selected chapter');
    assert.equal(panel.role, 'tabpanel');
    assert.equal(panel.labelledBy, 'sg-about-tab-' + panel.name, panel.name + ': enhanced panels must be labelled by their tabs');
  }
}

/** Measure rendered text ranges, including clipped text in nested containers. */
function aboutLayoutReport() {
  const root = document.querySelector('[data-sg-about-room]');
  const issues = [];
  const epsilon = 1.5;
  if (!root) return { issues: ['missing About root'] };
  const visible = element => {
    if (!element || !element.getClientRects().length) return false;
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      if (ancestor.hidden || style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse' || Number(style.opacity) === 0) return false;
    }
    return true;
  };
  const label = element => element.id || element.className || `${element.tagName.toLowerCase()}${element.parentElement?.className ? '.' + element.parentElement.className : ''}`;
  const addIssue = value => { if (!issues.includes(value)) issues.push(value); };
  if (document.documentElement.scrollWidth > innerWidth + epsilon) addIssue('page overflows horizontally');
  const active = Array.from(root.querySelectorAll('[data-sg-about-panel]')).filter(visible);
  if (active.length !== 1) addIssue('enhanced page must show exactly one panel');
  if (active[0]?.dataset.sgAboutPanel === 'work') {
    const heat = active[0].querySelector('.sg-heat-scroll');
    if (!heat?.clientWidth) addIssue('missing visible annual heatmap');
    else if (heat.scrollWidth > heat.clientWidth + epsilon) {
      if (innerWidth >= 1000) addIssue(`desktop heatmap requires horizontal scrolling: ${heat.scrollWidth} > ${heat.clientWidth}`);
      else if (!['auto', 'scroll'].includes(getComputedStyle(heat).overflowX)) addIssue('narrow heatmap must allow horizontal scrolling');
    }
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  let textNodes = 0;
  while ((node = walker.nextNode())) {
    const element = node.parentElement;
    if (!node.textContent.trim() || !visible(element) || element.closest('script, style, svg, .sg-heat-scroll')) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rectangles = Array.from(range.getClientRects()).filter(rect => rect.width > epsilon && rect.height > epsilon);
    if (!rectangles.length) continue;
    textNodes++;
    for (const rectangle of rectangles) {
      if (rectangle.left < -epsilon || rectangle.right > innerWidth + epsilon) addIssue('text outside viewport: ' + label(element) + ` [${rectangle.left},${rectangle.right},${innerWidth}]`);
      for (let ancestor = element; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor);
        const bounds = ancestor.getBoundingClientRect();
        if (['hidden', 'clip'].includes(style.overflowX) && (rectangle.left < bounds.left - epsilon || rectangle.right > bounds.right + epsilon)) addIssue('text clipped horizontally: ' + label(element) + ' by ' + label(ancestor));
        if (['hidden', 'clip'].includes(style.overflowY) && (rectangle.top < bounds.top - epsilon || rectangle.bottom > bounds.bottom + epsilon)) addIssue('text clipped vertically: ' + label(element) + ' by ' + label(ancestor));
      }
    }
  }
  const images = Array.from(root.querySelectorAll('img')).filter(visible);
  for (const image of images) {
    const rectangle = image.getBoundingClientRect();
    if (rectangle.width <= 0 || rectangle.height <= 0) addIssue('empty image box: ' + image.alt);
    if (rectangle.left < -epsilon || rectangle.right > innerWidth + epsilon) addIssue('image outside viewport: ' + image.alt);
  }
  for (const tab of root.querySelectorAll('[data-sg-about-tab]')) {
    const rectangle = tab.getBoundingClientRect();
    if (innerWidth >= 1000) {
      const thumbnail = tab.querySelector('img');
      const cover = document.getElementById(tab.getAttribute('aria-controls'))?.querySelector('figure img');
      if (!visible(thumbnail) || thumbnail.getAttribute('alt') !== '' || thumbnail.src !== cover?.src) {
        addIssue('expected a decorative thumbnail matching the chapter cover: ' + tab.dataset.sgAboutTab);
      }
    }
    if (rectangle.width < 44 - epsilon || rectangle.height < 44 - epsilon) addIssue('chapter target below 44px: ' + tab.dataset.sgAboutTab);
    if (rectangle.left < -epsilon || rectangle.right > innerWidth + epsilon) addIssue('chapter target outside viewport: ' + tab.dataset.sgAboutTab);
  }
  return { issues, textNodes, visiblePanels: active.map(panel => panel.dataset.sgAboutPanel), imageCount: images.length };
}

async function assertLayout(page, context) {
  const report = await inspect(page, aboutLayoutReport);
  assert.ok(report.textNodes > 4, context + ': layout measurement must inspect rendered text');
  assert.deepEqual(report.issues, [], context + ': ' + JSON.stringify(report));
  return report;
}

async function assertContentAndEscaping(page) {
  const result = await inspect(page, () => {
    const expected = JSON.parse(document.querySelector('[data-about-fixture-expectations]').textContent);
    const root = document.querySelector('[data-sg-about-room]');
    const text = root.textContent;
    const normalize = value => value.replace(/\s+/g, ' ').trim();
    const projects = Array.from(root.querySelectorAll('[data-sg-about-panel="work"] details'));
    const social = root.querySelector('[data-sg-about-contact-content]');
    const fieldKeys = ['subtitle', 'aboutSignature', 'aboutDoing', 'aboutLikes', 'aboutPlace', 'aboutReading', 'aboutListening', 'aboutTools', 'aboutMotto', 'aboutContact'];
    const allLinks = Array.from(root.querySelectorAll('a[href]'));
    return {
      missingFields: fieldKeys.filter(key => expected.fields[key] && !normalize(text).includes(normalize(expected.fields[key]))),
      hasAuthor: text.includes(expected.author),
      projectCount: projects.length,
      projectNames: projects.map(project => project.querySelector('summary').textContent.trim()),
      projectDescriptions: projects.map(project => project.querySelector('p')?.textContent.trim() || ''),
      projectHrefs: projects.map(project => project.querySelector('a[href]')?.getAttribute('href') || ''),
      expectedProjectNames: expected.projects.map(project => project.name),
      expectedProjectDescriptions: expected.projects.map(project => project.description || project.note || ''),
      expectedProjectHrefs: expected.projects.map(project => project.githubUrl || project.url),
      socialValues: social ? Array.from(social.querySelectorAll('a[href]')).map(link => ({ name: link.textContent.trim(), href: link.getAttribute('href'), target: link.target, rel: link.rel })) : [],
      expectedSocial: expected.social,
      bodyStrong: root.querySelector('[data-about-fixture-rich] strong')?.textContent,
      bodyHref: root.querySelector('[data-about-fixture-body-link]')?.getAttribute('href'),
      injectedMarkup: !!root.querySelector('[data-about-fixture-injected]'),
      doubleEscapedText: /&(?:amp|quot|lt|gt|#0?39);/.test(text),
      fourthProjectPresent: text.includes('第四个项目不应出现在关于页'),
      globalSignaturePresent: text.includes('全局签名不应覆盖页面字段'),
      fifthStatusPresent: text.includes('第五项不应出现'),
      heatCells: root.querySelectorAll('.sg-heat-grid .sg-heat-cell:not(.is-blank)').length,
      activeHeatCells: root.querySelectorAll('.sg-heat-grid .sg-heat-cell:not([data-level="0"]):not(.is-blank)').length,
      heatCount: root.querySelector('.sg-heat-count')?.textContent.trim(),
      expectedYearPosts: expected.yearPosts,
      feedItems: expected.feed.map(item => {
        const link = allLinks.find(candidate => candidate.getAttribute('href') === item.url);
        return { found: !!link, titlePresent: !!link?.textContent.includes(item.title), chapter: link?.closest('[data-sg-about-panel]')?.dataset.sgAboutPanel };
      }),
    };
  });
  assert.deepEqual(result.missingFields, [], 'existing About fields must remain available');
  assert.equal(result.hasAuthor, true, 'author must come from the theme setting');
  assert.equal(result.projectCount, 3, 'About must show at most three configured projects');
  assert.deepEqual(result.projectNames, result.expectedProjectNames, 'project names must be escaped exactly once');
  assert.deepEqual(result.projectDescriptions, result.expectedProjectDescriptions, 'project descriptions and note fallback must remain complete');
  assert.deepEqual(result.projectHrefs, result.expectedProjectHrefs, 'project href query characters must survive one escaping pass');
  assert.deepEqual(result.socialValues.map(({ name, href }) => ({ name, href })), result.expectedSocial.map(({ name, url }) => ({ name, href: url })), 'social names and hrefs must be escaped exactly once');
  assert.ok(result.socialValues.every(link => link.target === '_blank' && link.rel.includes('noopener') && link.rel.includes('noreferrer')));
  assert.equal(result.bodyStrong, '加粗 & "正文"', 'page body must preserve rich HTML');
  assert.equal(result.bodyHref, '/notes/?from=about&name="body"');
  assert.equal(result.injectedMarkup, false, 'project data must remain text');
  assert.equal(result.doubleEscapedText, false, 'visible text must not contain HTML entity spellings');
  assert.equal(result.fourthProjectPresent, false);
  assert.equal(result.globalSignaturePresent, false, 'page fields must retain precedence over global defaults');
  assert.equal(result.fifthStatusPresent, false, 'status list must retain its four-item limit');
  assert.ok(result.heatCells >= 365 && result.heatCells <= 371, 'annual heatmap must render a complete year');
  assert.equal(result.activeHeatCells, 3, 'fixture heatmap must expose its three active dates');
  assert.equal(Number(result.heatCount), result.expectedYearPosts);
  assert.ok(result.feedItems.every(item => item.found && item.titlePresent && ['work', 'life'].includes(item.chapter)), 'recent articles and moments must remain reachable inside work/life');
}

async function assertCoverFields(page, overrides = false) {
  const result = await inspect(page, () => Object.fromEntries(Array.from(document.querySelectorAll('[data-sg-about-panel]')).map(panel => {
    const image = panel.querySelector('figure img');
    const url = new URL(image.getAttribute('src'), location.href);
    return [panel.dataset.sgAboutPanel, { fixture: url.searchParams.get('fixture'), asset: url.searchParams.get('theme-asset'), alt: image.alt }];
  })));
  assert.equal(result.about.fixture, 'about', 'intro visual must honor the page cover');
  assert.ok(Object.values(result).every(image => image.alt.trim()), 'scene visuals must keep useful alt text');
  if (overrides) {
    assert.equal(result.work.fixture, 'work-custom');
    assert.equal(result.life.fixture, 'life-custom');
  } else {
    assert.equal(result.work.asset, 'dist/img/about-work.jpg', 'unset work cover must use the bundled photo');
    assert.equal(result.life.asset, 'dist/img/about-life.jpg', 'unset life cover must use the bundled photo');
  }
}

async function assertGlobalCoverFallback(page) {
  await navigateAbout(page, '/about/sample/?globalcovers=1');
  const result = await inspect(page, () => Object.fromEntries(Array.from(document.querySelectorAll('[data-sg-about-panel]')).map(panel => {
    const image = panel.querySelector('figure img');
    const url = new URL(image.getAttribute('src'), location.href);
    return [panel.dataset.sgAboutPanel, url.searchParams.get('fixture')];
  })));
  assert.equal(result.work, 'work-global', 'global work cover setting must be the page-field fallback');
  assert.equal(result.life, 'life-global', 'global life cover setting must be the page-field fallback');
}

async function assertNoJavaScript(page) {
  await page.navigate('/about/sample/?nojs=1');
  await settle(page);
  const result = await inspect(page, () => ({
    mounted: typeof window.mountAbout === 'function',
    tabsHidden: document.querySelector('[data-sg-about-tabs]').hidden,
    coverFilters: Array.from(document.querySelectorAll('[data-sg-about-panel] figure img'), image => getComputedStyle(image).filter),
    panels: Array.from(document.querySelectorAll('[data-sg-about-panel]')).map(panel => ({ hidden: panel.hidden, visible: panel.getClientRects().length > 0, text: panel.textContent.trim().length })),
    contactVisible: (() => { const content = document.querySelector('[data-sg-about-contact-content]'); return !!content?.getClientRects().length && !content.closest('dialog'); })(),
    openersHidden: Array.from(document.querySelectorAll('[data-sg-about-contact-open]')).every(button => button.hidden),
    contactHrefs: Array.from(document.querySelectorAll('[data-sg-about-contact-content] a')).map(link => link.getAttribute('href')),
  }));
  assert.equal(result.mounted, false, 'plain fixture must omit the About module');
  assert.equal(result.tabsHidden, true, 'chapter controls must begin hidden before enhancement');
  assert.deepEqual(result.coverFilters, ['none', 'none', 'none'], 'chapter photos must be clear without the image loader');
  assert.equal(result.panels.length, 3);
  assert.ok(result.panels.every(panel => !panel.hidden && panel.visible && panel.text > 20), 'all three chapters must be readable before JavaScript enhancement');
  assert.equal(result.contactVisible, true, 'contact links must remain usable in the static page');
  assert.equal(result.openersHidden, true, 'dialog-only controls must begin hidden');
  assert.equal(result.contactHrefs.length, 2);
}

async function assertKeyboard(page) {
  await navigateAbout(page);
  await assertSelected(page, 'about');
  await page.evaluate('document.querySelector("[data-sg-about-tab=about]").focus()');
  const sequence = [['ArrowRight', 'work'], ['ArrowRight', 'life'], ['ArrowRight', 'about'], ['ArrowLeft', 'life'], ['Home', 'about'], ['End', 'life']];
  for (const [key, chapter] of sequence) {
    await page.key(key);
    await assertSelected(page, chapter);
    assert.equal(await inspect(page, () => document.activeElement?.dataset.sgAboutTab), chapter, key + ': focus must follow the selected tab');
  }
  await page.key('Tab');
  assert.equal(await inspect(page, () => document.activeElement?.matches('[data-sg-about-tab]')), false, 'Tab must leave the roving tablist');
  await selectChapter(page, 'work');
  const initial = await page.evaluate('document.querySelector("[data-sg-about-panel=work] details").open');
  await page.evaluate('document.querySelector("[data-sg-about-panel=work] details summary").focus()');
  await page.key('Enter');
  assert.equal(await page.evaluate('document.querySelector("[data-sg-about-panel=work] details").open'), !initial, 'project summary must retain native keyboard toggling');
  await page.key('Enter');
  assert.equal(await page.evaluate('document.querySelector("[data-sg-about-panel=work] details").open'), initial);
}

async function assertContactAndLifecycle(page) {
  await navigateAbout(page);
  await page.evaluate('window.aboutFixtureOpener = document.querySelector("[data-sg-about-contact-open]"); window.aboutFixtureOpener.focus(); window.aboutFixtureOpener.click()');
  await page.wait('document.querySelector("[data-sg-about-contact]").open');
  assert.equal(await page.evaluate('document.querySelector("[data-sg-about-contact]").contains(document.activeElement)'), true, 'opening contact must move focus inside the modal');
  assert.equal(await page.evaluate('document.querySelectorAll("[data-sg-about-contact] [data-sg-about-contact-content]").length'), 1, 'modal must reuse the static contact content');
  await page.key('Escape');
  await page.wait('!document.querySelector("[data-sg-about-contact]").open');
  assert.equal(await page.evaluate('document.activeElement === window.aboutFixtureOpener'), true, 'Escape must restore the trigger focus');
  await page.evaluate('window.aboutFixtureOpener.click()');
  await page.wait('document.querySelector("[data-sg-about-contact]").open');
  await page.evaluate('document.querySelector("[data-sg-about-contact-close]").click()');
  assert.equal(await page.evaluate('document.querySelector("[data-sg-about-contact]").open'), false);
  assert.equal(await page.evaluate('document.activeElement === window.aboutFixtureOpener'), true, 'close button must restore the trigger focus');

  // The dialog queues its close event. A tab focused in the meantime must keep focus.
  await inspect(page, () => {
    window.aboutFixtureOpener.click();
    document.querySelector('[data-sg-about-contact]').close();
    document.querySelector('[data-sg-about-tab=about]').focus();
  });
  await page.wait('!document.body.classList.contains("sg-about-contact-open")');
  assert.equal(await page.evaluate('document.activeElement.dataset.sgAboutTab'), 'about', 'a delayed close event must not steal tab focus');

  for (let cycle = 0; cycle < 3; cycle++) {
    await page.evaluate('document.querySelector("[data-sg-about-contact-open]").click(); window.disposeAbout()');
    const disposed = await inspect(page, () => ({
      dialogClosed: !document.querySelector('[data-sg-about-contact]').open,
      contentRestored: !document.querySelector('[data-sg-about-contact-content]').closest('dialog'),
      contentCount: document.querySelectorAll('[data-sg-about-contact-content]').length,
      panelsReadable: Array.from(document.querySelectorAll('[data-sg-about-panel]')).every(panel => !panel.hidden),
      tabsHidden: document.querySelector('[data-sg-about-tabs]').hidden,
      bodyClassesClean: !document.body.classList.contains('sg-about-room-active') && !document.body.classList.contains('sg-about-contact-open'),
    }));
    assert.ok(disposed.dialogClosed && disposed.contentRestored && disposed.panelsReadable && disposed.tabsHidden && disposed.bodyClassesClean, 'dispose must restore the static document: ' + JSON.stringify(disposed));
    assert.equal(disposed.contentCount, 1, 'dispose must preserve one contact section');
    await page.evaluate('window.mountAbout()');
    await assertSelected(page, 'about');
  }
  await page.evaluate('(() => { const dialog = document.querySelector("[data-sg-about-contact]"); const nativeShowModal = dialog.showModal.bind(dialog); window.aboutFixtureModalCalls = 0; dialog.showModal = () => { window.aboutFixtureModalCalls++; nativeShowModal(); }; document.querySelector("[data-sg-about-contact-open]").click(); })()');
  assert.equal(await page.evaluate('window.aboutFixtureModalCalls'), 1, 'repeated disposal/remount must leave one active contact handler');
  await page.key('Escape');
  await page.evaluate('document.querySelector("[data-sg-about-tab=about]").focus()');
  await page.key('ArrowRight');
  await assertSelected(page, 'work');
}

async function assertFooterClearance(page) {
  await page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)');
  await settle(page);
  const result = await inspect(page, () => {
    const footer = document.querySelector('[data-about-fixture-footer]').getBoundingClientRect();
    const navElement = document.querySelector('[data-sg-about-tabs]');
    const nav = navElement.getBoundingClientRect();
    const main = document.querySelector('#sg-main').getBoundingClientRect();
    const tabs = navElement.querySelectorAll('button');
    return { footerTop: footer.top, footerBottom: footer.bottom, navTop: nav.top, navBottom: nav.bottom, navHeight: nav.height, navPosition: getComputedStyle(navElement).position, mainTop: main.top, mainBottom: main.bottom, scrollY, height: innerHeight, tabHeights: Array.from(tabs).map(tab => tab.getBoundingClientRect().height) };
  });
  assert.ok(result.footerTop >= -1 && result.footerBottom <= result.navTop + 1, 'bottom chapter bar must leave the global footer reachable: ' + JSON.stringify(result));
}

async function assertLayouts(page) {
  for (const [width, height] of viewports) {
    await page.command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    for (const state of ['sample', 'long']) {
      await navigateAbout(page, '/about/' + state + '/');
      for (const chapter of chapters) {
        await selectChapter(page, chapter);
        assert.equal(await page.evaluate('window.scrollY'), 0, width + 'px ' + state + ': chapter must open at its start');
        if (chapter === 'work') await page.evaluate('document.querySelectorAll("[data-sg-about-panel=work] details").forEach(project => { project.open = true; })');
        await assertLayout(page, width + 'px ' + state + ' ' + chapter);
        await assertFooterClearance(page);
      }
    }
  }
}

async function assertEmptyAndLegacyRoutes(page) {
  await navigateAbout(page, '/about/empty/');
  assert.equal(await page.evaluate('document.querySelectorAll("[data-sg-about-panel=work] details").length'), 0);
  assert.equal(await page.evaluate('document.querySelector("[data-sg-about-contact]")'), null, 'empty contact data must omit the modal');
  assert.equal(await page.evaluate('document.querySelectorAll("[data-sg-about-contact-open]").length'), 0);
  for (const chapter of chapters) {
    await selectChapter(page, chapter);
    await assertLayout(page, 'empty ' + chapter);
  }
  for (const route of ['/about/sample/?tab=research', '/about/sample/#about-activity']) {
    await navigateAbout(page, route);
    await assertSelected(page, 'work');
  }
}

async function assertReducedMotion(page) {
  await page.command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await navigateAbout(page);
  await page.evaluate('(() => { const nativeScroll = window.scrollTo.bind(window); window.aboutFixtureScrolls = []; window.scrollTo = (...args) => { window.aboutFixtureScrolls.push(args); nativeScroll(...args); }; })()');
  await selectChapter(page, 'work');
  const result = await inspect(page, () => ({
    smoothScroll: window.aboutFixtureScrolls.some(args => args[0]?.behavior === 'smooth'),
    animations: document.querySelector('[data-sg-about-room]').getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length,
    scrollBehavior: getComputedStyle(document.querySelector('[data-sg-about-panel="work"]')).scrollBehavior,
  }));
  assert.equal(result.smoothScroll, false, 'reduced motion chapter changes must avoid smooth scrolling');
  assert.equal(result.animations, 0, 'reduced motion must leave no running About animation');
  assert.equal(result.scrollBehavior, 'auto');
  await page.command('Emulation.setEmulatedMedia', { features: [] });
}

async function assertPjaxRemount(page) {
  await navigateAbout(page);
  await selectChapter(page, 'work');
  await page.evaluate('document.querySelector("[data-about-fixture-away]").click()');
  await page.wait('location.pathname === "/away/" && !!document.querySelector("[data-about-fixture-return]")');
  assert.equal(await page.evaluate('document.querySelector("[data-sg-about-tabs]")'), null, 'PJAX must remove the old About root');
  await page.evaluate('document.querySelector("[data-about-fixture-return]").click()');
  await page.wait('location.pathname === "/about/sample/" && !!document.querySelector("[data-sg-about-tabs]:not([hidden])")');
  await settle(page);
  await assertSelected(page, 'about');
  await page.evaluate('document.querySelector("[data-sg-about-tab=work]").focus()');
  await page.key('ArrowRight');
  await assertSelected(page, 'life');
  await page.evaluate('document.querySelector("[data-sg-about-contact-open]").click()');
  await page.wait('document.querySelector("[data-sg-about-contact]").open');
  await page.key('Escape');
  assert.equal(await page.evaluate('document.querySelector("[data-sg-about-contact]").open'), false, 'PJAX remount must have one functional dialog handler');
  await assertLayout(page, 'PJAX remounted About');
}

const page = await browserFixture({ fixture: 'scripts/test-about-fixture.php', entry, styles: 'theme', ignoreCss: true });
try {
  await page.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await assertNoJavaScript(page);
  await navigateAbout(page);
  await assertContentAndEscaping(page);
  await assertCoverFields(page);
  await assertLayout(page, 'desktop baseline');
  await page.screenshot('about-room-desktop');

  // Verify that the range measurement catches a deliberately clipped paragraph.
  const previousStyle = await page.evaluate('document.querySelector("[data-about-fixture-rich]").getAttribute("style")');
  await page.evaluate('document.querySelector("[data-about-fixture-rich]").style.cssText = "width:20px;max-width:20px;overflow:hidden;white-space:nowrap"');
  const clipped = await inspect(page, aboutLayoutReport);
  assert.ok(clipped.issues.some(issue => issue.includes('text clipped horizontally')), 'layout measurement must reject a deliberately clipped counterexample');
  await inspect(page, style => { const paragraph = document.querySelector('[data-about-fixture-rich]'); if (style === null) paragraph.removeAttribute('style'); else paragraph.setAttribute('style', style); }, previousStyle);
  await assertLayout(page, 'counterexample restored');

  await assertKeyboard(page);
  await assertContactAndLifecycle(page);
  await navigateAbout(page, '/about/overrides/');
  await assertCoverFields(page, true);
  await assertLayout(page, 'desktop custom covers');
  await assertGlobalCoverFallback(page);
  await assertLayout(page, 'desktop global covers');
  await assertLayouts(page);
  await page.screenshot('about-room-long-mobile');
  await assertEmptyAndLegacyRoutes(page);
  await assertReducedMotion(page);
  await assertPjaxRemount(page);
  assert.deepEqual(page.problems, [], 'About fixture must finish without browser or PHP host errors');
  console.log('About room browser checks passed.');
} finally {
  await page.close();
}
