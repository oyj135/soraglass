import assert from 'node:assert/strict';
import { browserFixture } from './test-search-accessibility-browser.mjs';

const entry = `
  import { initArchive } from './src/scripts/modules/archive';
  import { initNavigation } from './src/scripts/modules/navigation';
  initArchive();
  initNavigation(initArchive);
`;
const page = await browserFixture({ fixture: 'scripts/test-archives.php', styles: 'theme', entry });
const { navigate, command, evaluate, wait, screenshot } = page;
const resize = (width, height) => command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 640 });
const selected = `document.querySelector('.sg-archives-years [aria-current]')`;
const years = `document.querySelector('.sg-archives-years')`;
const post = `document.querySelector('.sg-archives-post')`;
const checkYear = async year => {
  await wait(`${selected}?.firstElementChild.textContent === '${year}' && !document.querySelector('#sg-main[aria-busy]')`);
  await wait(`(() => {
    const link = ${selected}.getBoundingClientRect(), list = ${years}.getBoundingClientRect();
    return link.left >= list.left - 1 && link.right <= list.right + 1 && link.top >= list.top - 1 && link.bottom <= list.bottom + 1;
  })()`);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth && document.querySelector(".sg-archives").scrollWidth <= document.querySelector(".sg-archives").clientWidth'), true);
};
const settle = () => evaluate(`Promise.all([document.fonts.ready, ...document.getAnimations().filter(animation => animation.effect.getTiming().iterations === 1).map(animation => animation.finished.catch(() => {}))]).then(() => true)`);

try {
  await resize(1440, 1000);
  await navigate('/archives/');
  await checkYear(2026);
  await settle();
  assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.sg-archives-month h2 small'), item => item.textContent)`), ['2 篇', '5 篇', '1 篇', '1 篇', '1 篇']);
  assert.equal(await evaluate(`document.querySelectorAll('.sg-archives-series').length`), 1);
  await screenshot('archives-desktop');
  const bounds = await evaluate(`${post}.getBoundingClientRect().toJSON()`);
  await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bounds.left + 20, y: bounds.top + 15 });
  await wait(`getComputedStyle(${post}, '::before').opacity === '1'`);
  assert.notEqual(await evaluate(`getComputedStyle(${post}).transform`), 'none');
  await evaluate(`window.sameDocument = true; ${years}.querySelector('[href$="2025"]').focus()`);
  await page.key('Enter');
  await checkYear(2025);
  assert.equal(await evaluate('window.sameDocument'), true);
  assert.equal(await evaluate(`document.querySelectorAll('.sg-archives-post').length`), 205);
  await evaluate(`document.querySelector('#sg-month-2025-03 a').click()`);
  await wait(`location.hash === '#sg-month-2025-03' && scrollY > 1000`);
  await settle();
  assert.ok(await evaluate(`${years}.getBoundingClientRect().top >= 64 && ${years}.getBoundingClientRect().top < 100`));
  await evaluate('history.back()');
  await wait(`location.hash === ''`);
  await evaluate('history.back()');
  await checkYear(2026);
  await evaluate('history.forward()');
  await checkYear(2025);
  console.log('PASS hover bookmark, keyboard year navigation, monthly counts, anchor, sticky desktop, PJAX history');

  await resize(390, 844);
  await navigate('/archives/?sg_year=2026');
  await checkYear(2026);
  await settle();
  await screenshot('archives-mobile');
  await evaluate(`document.documentElement.classList.add('dark')`);
  await settle();
  await screenshot('archives-night');
  await evaluate(`${years}.querySelector('[href$="2021"]').click()`);
  await checkYear(2021);
  assert.equal(await evaluate(`Array.from(${years}.children).filter(link => {
    const box = link.getBoundingClientRect(), list = ${years}.getBoundingClientRect();
    return box.left >= list.left - 1 && box.right <= list.right + 1;
  }).length`), 4);
  await evaluate(`${years}.querySelector('[href$="2017"]').click()`);
  await checkYear(2017);
  await resize(900, 440);
  await checkYear(2017);
  await resize(320, 640);
  await checkYear(2017);
  await evaluate(`${years}.querySelector('[href$="2026"]').click()`);
  await checkYear(2026);
  await settle();
  await evaluate(`document.querySelector('#sg-month-2026-11 a').click()`);
  await wait(`location.hash === '#sg-month-2026-11' && scrollY > 100`);
  await wait(`document.querySelector('#sg-month-2026-11').getBoundingClientRect().top >= ${years}.getBoundingClientRect().bottom`);
  console.log('PASS 390px, 320px, long title, oldest year visibility, rotation and mobile anchor');

  await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await navigate('/archives/');
  await evaluate(`${post}.focus()`);
  await page.key('Tab');
  assert.equal(await evaluate(`document.activeElement.matches('.sg-archives-post:focus-visible')`), true);
  await wait(`getComputedStyle(document.activeElement, '::before').opacity === '1'`);
  assert.equal(await evaluate(`getComputedStyle(document.activeElement).transform`), 'none');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#sg-main')).animationName`), 'none');
  await navigate('/archives/?plain&sg_year=2017');
  assert.equal(await evaluate('typeof window.SG'), 'undefined');
  assert.equal(await evaluate(`${selected}.firstElementChild.textContent`), '2017');
  await evaluate(`${years}.querySelector('[href$="2024"]').click()`);
  await checkYear(2024);
  assert.deepEqual(page.problems, []);
  console.log('PASS reduced motion, focus bookmark and normal year links without enhancement');
} finally {
  await page.close();
}
