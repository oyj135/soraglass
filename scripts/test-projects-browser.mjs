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
  assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'tablet page must not overflow horizontally');
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('.sg-projects-star')).every(star => { const r = star.getBoundingClientRect(); const sky = document.querySelector('[data-sg-projects-sky]').getBoundingClientRect(); return r.left >= sky.left - 1 && r.right <= sky.right + 1 && r.top >= sky.top - 1 && r.bottom <= sky.bottom + 1; })"), true, 'tablet stars must stay inside the sky');

  await page.command('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });
  await page.evaluate('window.dispatchEvent(new Event("resize"))');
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
  assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, 'small mobile page must not overflow horizontally');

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
