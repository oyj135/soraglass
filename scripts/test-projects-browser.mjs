import assert from 'node:assert/strict';
import { browserFixture } from './test-search-accessibility-browser.mjs';

const entry = [
  "import { initProjects } from './src/scripts/modules/projects';",
  "import { disposePage } from './src/scripts/modules/lifecycle';",
  "const root = () => document.querySelector('[data-sg-page=\"projects\"]');",
  'window.mountProjects = () => { const page = root(); if (page) initProjects(page); };',
  'window.disposeProjects = disposePage;',
  'window.mountProjects();',
].join('\n');

function projectsLayoutReport() {
  const skyNode = document.querySelector('[data-sg-projects-sky]');
  if (!skyNode) return { issues: ['missing sky'] };
  const issues = [];
  const epsilon = 1;
  const visible = element => {
    if (!element || !element.getClientRects().length) return false;
    for (let parent = element; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse' || Number(style.opacity) === 0) return false;
    }
    return true;
  };
  const rect = element => {
    const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
    return { left, right, top, bottom, width, height };
  };
  const inside = (inner, outer) => inner.left >= outer.left - epsilon && inner.right <= outer.right + epsilon && inner.top >= outer.top - epsilon && inner.bottom <= outer.bottom + epsilon;
  const overlaps = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > epsilon && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > epsilon;
  const name = element => element.getAttribute('aria-label')?.split('，')[0] || element.textContent.trim().replace(/\s+/g, ' ').slice(0, 75);
  const pairwise = (items, type) => {
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (items[i].element.contains(items[j].element) || items[j].element.contains(items[i].element)) continue;
        if (overlaps(items[i].rect, items[j].rect)) issues.push(type + ' overlap: ' + items[i].name + ' / ' + items[j].name);
      }
    }
  };
  const sky = rect(skyNode);
  const allStars = Array.from(document.querySelectorAll('.sg-projects-star'));
  const stars = allStars.filter(visible).map(element => ({ element, name: name(element), rect: rect(element) }));
  const labels = [];
  if (stars.length !== allStars.length) issues.push('not all project buttons are visible');
  for (const star of stars) {
    if (star.rect.width < 44 - epsilon || star.rect.height < 44 - epsilon) issues.push('hit target under 44px: ' + star.name);
    if (!inside(star.rect, sky)) issues.push('button outside sky: ' + star.name);
    const field = star.element.closest('.sg-projects-cluster-field');
    if (!field) issues.push('missing cluster field: ' + star.name);
    else if (!inside(star.rect, rect(field))) issues.push('button outside its field: ' + star.name);
    const label = star.element.querySelector('.sg-projects-star-label');
    if (!visible(label)) issues.push('project label is not permanently visible: ' + star.name);
    else {
      const item = { element: label, name: star.name, rect: rect(label) };
      labels.push(item);
      if (!inside(item.rect, sky)) issues.push('label outside sky: ' + item.name);
      if (!inside(item.rect, star.rect)) issues.push('label outside its button: ' + item.name);
    }
  }
  pairwise(stars, 'button');
  pairwise(labels, 'label');
  const protectedItems = Array.from(document.querySelectorAll('.sg-projects-top, .sg-projects-heading, .sg-projects-observation, .sg-projects-language-nav button, .sg-projects-sky-foot, .sg-projects-constellation')).filter(visible).map(element => ({ element, name: element.className + ': ' + name(element), rect: rect(element) }));
  for (const item of protectedItems) {
    // The atlas toolbar precedes the sky; other protected regions belong inside it.
    if (!item.element.matches('.sg-projects-top') && !inside(item.rect, sky)) issues.push('heading/footer outside sky: ' + item.name);
    for (const star of stars) if (overlaps(item.rect, star.rect)) issues.push('button meets heading/footer: ' + star.name + ' / ' + item.name);
    for (const label of labels) if (overlaps(item.rect, label.rect)) issues.push('label meets heading/footer: ' + label.name + ' / ' + item.name);
  }
  pairwise(protectedItems, 'heading/footer');
  if (document.documentElement.scrollWidth > innerWidth + epsilon) issues.push('page overflows horizontally');
  return { issues, sky, starCount: stars.length, labelCount: labels.length, clusterCount: document.querySelectorAll('.sg-projects-cluster').length };
}

async function settleProjectsLayout(page) {
  const stable = await page.evaluate(`(async () => {
    if (document.fonts) await document.fonts.ready;
    let previous = '', matches = 0;
    for (let frame = 0; frame < 36; frame++) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const nodes = document.querySelectorAll('[data-sg-projects-sky], .sg-projects-star, .sg-projects-star-label, .sg-projects-cluster-field, .sg-projects-constellation');
      const current = Array.from(nodes).map(element => {
        const r = element.getBoundingClientRect();
        return [r.left, r.top, r.width, r.height].map(n => n.toFixed(2)).join(',');
      }).join('|');
      matches = current === previous ? matches + 1 : 0;
      if (matches >= 3) return true;
      previous = current;
    }
    return false;
  })()`);
  assert.equal(stable, true, 'project layout must stabilize after fonts and ResizeObserver');
}

async function assertProjectsLayout(page, context) {
  await settleProjectsLayout(page);
  const report = await page.evaluate('(' + projectsLayoutReport.toString() + ')()');
  assert.deepEqual(report.issues, [], context + ': ' + JSON.stringify(report));
  assert.equal(report.starCount, 13, context + ': expected all dense fixture projects');
  assert.equal(report.labelCount, 13, context + ': every project name must be visible');
  return report;
}

async function assertPreviewKeepsStarsStable(page, context) {
  const before = await page.evaluate("Array.from(document.querySelectorAll('.sg-projects-star')).map(star => star.getBoundingClientRect().top)");
  await page.evaluate("document.querySelector('.sg-projects-star[data-sg-project-id=\"4\"]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))");
  await settleProjectsLayout(page);
  const after = await page.evaluate("Array.from(document.querySelectorAll('.sg-projects-star')).map(star => star.getBoundingClientRect().top)");
  const drift = Math.max(...after.map((top, index) => Math.abs(top - before[index])));
  assert.ok(drift <= 1, context + ': observing a long project name must not move the star targets (' + drift + 'px)');
  await page.evaluate("document.querySelector('.sg-projects-star[data-sg-project-id=\"0\"]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))");
  await page.evaluate("document.querySelector('.sg-projects-star[data-sg-project-id=\"0\"]').dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }))");
  await settleProjectsLayout(page);
}

async function runDenseLayoutChecks(page) {
  for (const [width, height] of [[1440, 1000], [1000, 1000], [768, 1000], [390, 900], [360, 800]]) {
    await page.command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    await page.navigate('/?dense=1');
    await page.wait("document.querySelector('#sg-main.is-ready [data-sg-projects-atlas]:not([hidden])')");
    assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-star.is-featured').length"), 4, 'dense fixture must retain four same-language featured projects');
    const sameJavaPartition = await page.evaluate(`(() => {
      const data = JSON.parse(document.querySelector('[data-sg-projects-data]').textContent);
      const java = Array.from({ length: 6 }, (_, id) => document.querySelector('.sg-projects-star[data-sg-project-id="' + id + '"]'));
      return data.length === 13 && data.slice(0, 6).every(project => project.language === 'Java') && java.every(Boolean) && java.slice(0, 4).every(star => star.closest('.sg-projects-cluster') === java[0].closest('.sg-projects-cluster')) && java.every(star => star.closest('.sg-projects-cluster').querySelector('.sg-projects-constellation').textContent.startsWith('Java'));
    })()`);
    assert.equal(sameJavaPartition, true, 'four featured projects must share one Java cluster, with six Java projects in total');
    const closed = await assertProjectsLayout(page, width + 'px, directory closed');
    await assertPreviewKeepsStarsStable(page, width + 'px, directory closed');
    if (width === 1440) {
      const original = await page.evaluate("document.querySelectorAll('.sg-projects-star')[1].style.cssText");
      await page.evaluate("(() => { const [a, b] = document.querySelectorAll('.sg-projects-star'); b.style.left = a.style.left; b.style.top = a.style.top; })()");
      const collision = await page.evaluate('(' + projectsLayoutReport.toString() + ')()');
      assert.ok(collision.issues.some(issue => issue.startsWith('button overlap:')) && collision.issues.some(issue => issue.startsWith('label overlap:')), 'layout measurement must detect a deliberately overlapping counterexample');
      await page.evaluate("document.querySelectorAll('.sg-projects-star')[1].style.cssText = " + JSON.stringify(original));
      await assertProjectsLayout(page, 'counterexample restored');
    }
    if (width === 1440 || width === 390) await page.screenshot('projects-dense-' + width);
    await page.evaluate("document.querySelector('[data-sg-projects-toggle]').click()");
    await page.wait("document.querySelector('#sg-projects-directory').open");
    const open = await assertProjectsLayout(page, width + 'px, directory open');
    await assertPreviewKeepsStarsStable(page, width + 'px, directory open');
    if (width > 900) {
      assert.ok(open.sky.width < closed.sky.width - 100, width + 'px: sidebar must actually narrow the tested sky');
      if (width === 1000) await page.screenshot('projects-dense-1000-directory');
    }
    await page.key('Escape');
    await page.wait("!document.querySelector('#sg-projects-directory').open");
    const restored = await assertProjectsLayout(page, width + 'px, directory closed again');
    assert.ok(Math.abs(restored.sky.width - closed.sky.width) <= 1, width + 'px: closing directory must restore sky width');
  }
}

async function runConstellationUpgradeChecks(page) {
  await page.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await page.navigate('/?dense=1');
  await page.wait("document.querySelector('#sg-main.is-ready [data-sg-projects-atlas]:not([hidden])')");
  await settleProjectsLayout(page);
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-observation-name]').textContent"), 'AiForge', 'featured project should seed the observation panel');
  await page.evaluate("(() => { const star = document.querySelector('.sg-projects-star[data-sg-project-id=\"6\"]'); star.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); })()");
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-observation-name]').textContent"), 'soraglass', 'pointing at a star should update the observation panel');
  await page.evaluate("document.querySelector('.sg-projects-star[data-sg-project-id=\"6\"]').dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }))");
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-observation-name]').textContent"), 'soraglass', 'the last observed project should remain in the panel');
  await page.evaluate("document.querySelector('.sg-projects-star[data-sg-project-id=\"0\"]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))");
  await page.evaluate("document.querySelector('[data-sg-projects-observation-open]').click()");
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-detail]').open"), true, 'observation action must open detail');
  assert.equal(await page.evaluate("document.querySelector('#sg-projects-detail-title').textContent"), 'AiForge');
  await page.key('Escape');
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-detail]').open"), false);

  await page.evaluate("document.querySelector('.sg-projects-language-nav button:nth-child(2)').click()");
  assert.equal(await page.evaluate("document.querySelector('[data-sg-page=projects]').dataset.sgProjectsLanguage"), 'java');
  assert.equal(await page.evaluate("document.querySelector('.sg-projects-language-nav button:nth-child(2)').textContent.includes('Java 6')"), true, 'language nav must show canonical group count');
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-star.is-outside-language').length"), 7, 'language focus must dim only other languages');
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('.sg-projects-cluster')).filter(cluster => !cluster.classList.contains('is-outside-language')).every(cluster => cluster.dataset.sgProjectsLanguage === 'java')"), true, 'split Java clusters must focus together');
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-lines line.is-active').length"), 4, 'language focus must highlight Java links');
  await page.evaluate("document.querySelector('.sg-projects-language-nav button:nth-child(2)').click()");
  assert.equal(await page.evaluate("document.querySelector('[data-sg-page=projects]').dataset.sgProjectsLanguage"), 'all', 'clicking the locked language again must reset');
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-star.is-outside-language').length"), 0);

  await page.evaluate("document.querySelector('.sg-projects-star[data-sg-project-id=\"0\"]').focus()");
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-observation-name]').textContent"), 'AiForge');
  assert.equal(await page.evaluate("document.querySelector('[data-sg-page=projects]').dataset.sgProjectsLanguage"), 'all', 'transient keyboard focus must not create a persistent language lock');
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-star.is-outside-language').length"), 7, 'keyboard focus should highlight its language visually');
  assert.equal(await page.evaluate("document.querySelector('.sg-projects-language-nav button:nth-child(1)').getAttribute('aria-pressed')"), 'true', 'transient focus must not change persistent language aria state');
  assert.equal(await page.evaluate("document.querySelector('.sg-projects-language-nav button:nth-child(2)').getAttribute('aria-pressed')"), 'false');
  await page.evaluate("document.querySelector('.sg-projects-star[data-sg-project-id=\"6\"]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))");
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-star.is-outside-language').length"), 12, 'pointer emphasis should temporarily take precedence over keyboard focus');
  await page.evaluate("document.querySelector('.sg-projects-star[data-sg-project-id=\"6\"]').dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }))");
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-star.is-outside-language').length"), 7, 'leaving a pointed star must restore the keyboard-focused language');
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-observation-name]').textContent"), 'AiForge', 'leaving a pointed star must restore the keyboard-focused preview');
  await page.evaluate("document.querySelector('.sg-projects-star[data-sg-project-id=\"6\"]').focus()");
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-observation-name]').textContent"), 'soraglass');
  assert.equal(await page.evaluate("document.querySelector('[data-sg-page=projects]').dataset.sgProjectsLanguage"), 'all');
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-star.is-outside-language').length"), 12);
  await page.evaluate('document.activeElement.blur()');
  assert.equal(await page.evaluate("document.querySelector('[data-sg-page=projects]').dataset.sgProjectsLanguage"), 'all', 'leaving a transient project focus must restore all languages');

  await page.evaluate("(() => { const button = document.querySelector('.sg-projects-language-nav button:nth-child(2)'); button.focus(); button.click(); })()");
  await page.screenshot('projects-focused-java');
  await page.evaluate("document.querySelector('[data-sg-projects-toggle]').click()");
  await page.evaluate("(() => { const input = document.querySelector('[data-sg-projects-search]'); input.value = 'markdown'; input.dispatchEvent(new Event('input', { bubbles: true })); })()");
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-list-row:not([hidden])').length"), 2, 'directory search must remain independent of constellation focus');
  await page.key('Escape');
  assert.equal(await page.evaluate("document.querySelector('#sg-projects-directory').open"), false);
  assert.equal(await page.evaluate("document.querySelector('[data-sg-page=projects]').dataset.sgProjectsLanguage"), 'java', 'first Escape must close the directory while retaining the language lock');
  await page.key('Escape');
  assert.equal(await page.evaluate("document.querySelector('[data-sg-page=projects]').dataset.sgProjectsLanguage"), 'all', 'second Escape must clear the language lock after dialogs are closed');

  await page.command('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });
  await page.navigate('/?dense=1');
  await page.wait("document.querySelector('#sg-main.is-ready [data-sg-projects-atlas]:not([hidden])')");
  await settleProjectsLayout(page);
  await page.evaluate("document.querySelector('.sg-projects-star[data-sg-project-id=\"0\"]').focus()");
  await page.key('End');
  const endRect = await page.evaluate("(() => { const r = document.activeElement.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: innerHeight }; })()");
  assert.ok(endRect.top >= -1 && endRect.bottom <= endRect.height + 1, 'direction key focus must follow the target into the mobile viewport');
}

const page = await browserFixture({ fixture: 'scripts/test-projects-fixture.php', entry, styles: 'theme' });
try {
  await page.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await page.navigate();
  await page.wait("document.querySelector('#sg-main.is-ready [data-sg-projects-atlas]:not([hidden])')");
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-star').length"), 7);
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-star.is-featured').length"), 4);
  assert.equal(await page.evaluate("document.querySelector('.sg-project-grid').hidden"), true);
  assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'desktop page must not overflow horizontally');
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('.sg-projects-star')).every(star => { const r = star.getBoundingClientRect(); const sky = document.querySelector('[data-sg-projects-sky]').getBoundingClientRect(); return r.width >= 44 && r.left >= sky.left - 1 && r.right <= sky.right + 1 && r.top >= sky.top - 1 && r.bottom <= sky.bottom + 1; })"), true, 'star hit areas must stay inside the sky');
  await page.screenshot('projects-desktop');

  await page.evaluate("document.querySelector('.sg-projects-star').click()");
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-detail]').open"), true);
  assert.equal(await page.evaluate("document.querySelector('#sg-projects-detail-title').textContent"), 'soraglass');
  await page.key('Escape');
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-detail]').open"), false);
  assert.equal(await page.evaluate("document.activeElement.matches('.sg-projects-star')"), true, 'closing detail must restore star focus');

  await page.evaluate("document.querySelector('[data-sg-projects-toggle]').click()");
  assert.equal(await page.evaluate("document.querySelector('#sg-projects-directory').open"), true);
  await page.evaluate("(() => { const input = document.querySelector('[data-sg-projects-search]'); input.value = 'markdown'; input.dispatchEvent(new Event('input', { bubbles: true })); })()");
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-list-row:not([hidden])').length"), 1);
  await page.evaluate("document.querySelector('[data-sg-projects-search]').value = ''; document.querySelector('[data-sg-projects-search]').dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-sg-projects-filter=\"featured\"]').click()");
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-list-row:not([hidden])').length"), 4);
  await page.key('Escape');
  assert.equal(await page.evaluate("document.querySelector('#sg-projects-directory').open"), false);

  await page.command('Emulation.setDeviceMetricsOverride', { width: 768, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.evaluate('window.dispatchEvent(new Event("resize"))');
  await settleProjectsLayout(page);
  assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'tablet page must not overflow horizontally');
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('.sg-projects-star')).every(star => { const r = star.getBoundingClientRect(); const sky = document.querySelector('[data-sg-projects-sky]').getBoundingClientRect(); return r.left >= sky.left - 1 && r.right <= sky.right + 1 && r.top >= sky.top - 1 && r.bottom <= sky.bottom + 1; })"), true, 'tablet stars must stay inside the sky');

  await page.command('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });
  await page.evaluate('window.dispatchEvent(new Event("resize"))');
  await settleProjectsLayout(page);
  await page.evaluate("document.querySelector('[data-sg-projects-toggle]').click()");
  assert.equal(await page.evaluate("getComputedStyle(document.querySelector('#sg-projects-directory')).position"), 'fixed');
  await page.evaluate("document.querySelector('.sg-projects-list-row').click()");
  assert.equal(await page.evaluate("document.querySelector('#sg-projects-directory').open"), false);
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-detail]').open"), true);
  await page.key('Escape');
  assert.equal(await page.evaluate("document.querySelector('[data-sg-projects-detail]').open"), false);
  assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'mobile page must not overflow horizontally');
  await page.screenshot('projects-mobile');

  await page.command('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
  await page.evaluate('window.dispatchEvent(new Event("resize"))');
  await settleProjectsLayout(page);
  assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'small mobile page must not overflow horizontally');

  await runDenseLayoutChecks(page);
  await runConstellationUpgradeChecks(page);

  await page.command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await page.navigate();
  await page.wait("document.querySelector('#sg-main.is-ready [data-sg-projects-atlas]:not([hidden])')");
  assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.sg-projects-star.is-recent .sg-projects-star-core')).animationName"), 'none', 'reduced motion must stop star twinkle');
  await page.navigate('/?explicit=1');
  await page.wait("document.querySelector('#sg-main.is-ready [data-sg-projects-atlas]:not([hidden])')");
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-projects-star.is-featured').length"), 1, 'explicit featured fields must override the first-four fallback');
  await page.command('Emulation.setEmulatedMedia', { features: [] });
  assert.deepEqual(page.problems, [], 'fixture must finish without browser or server errors');
  console.log('Projects star map browser checks passed.');
} finally {
  await page.close();
}
