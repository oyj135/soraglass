/**
 * 前台配色专项（2026-12-22）：真实 rightside.php + header.php 首帧脚本 + 主题样式级联。
 * 用法：node scripts/test-palette.mjs（需要本机 Chrome 或 Edge；SG_PALETTE_CASE=a,b 只跑指定用例）
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { browserFixture, root } from './test-search-accessibility-browser.mjs';

const PALETTES = ['paper', 'celadon', 'sky', 'sakura'];
const PAGE_COLORS = {
  light: { paper: '#f9f2e0', celadon: '#edf5f3', sky: '#edf2f8', sakura: '#f9eff3' },
  dark: { paper: '#252229', celadon: '#0f1918', sky: '#0e1520', sakura: '#191115' },
};

const header = await fs.readFile(path.join(root, 'header.php'), 'utf8');
assert.match(header, /<html [^\n]*data-sg-palette="<\?php echo sg_e\(\$sgPalette\); \?>">/, 'header.php 的 <html> 输出后台默认配色');
assert.match(header, /localStorage\.getItem\('sg-palette'\)/, 'header.php 首帧读取 sg-palette');

const page = await browserFixture({
  fixture: 'scripts/test-palette-fixture.php',
  styles: 'theme',
  entry: [
    "import { initRightside } from './src/scripts/modules/rightside';",
    "import { initPalette } from './src/scripts/modules/palette';",
    "import { disposePage } from './src/scripts/modules/lifecycle';",
    'window.__paletteMount = () => { initRightside(); initPalette(); };',
    'window.__paletteDispose = disposePage;',
    'window.__paletteMount();',
  ].join('\n'),
});

const cases = [];
const test = (name, run) => cases.push({ name, run });
const state = () => page.evaluate(`({
  palette: document.documentElement.dataset.sgPalette,
  stored: localStorage.getItem('sg-palette'),
  pressed: [...document.querySelectorAll('[data-sg-palette-option][aria-pressed="true"]')].map(el => el.dataset.sgPaletteOption),
  open: !document.querySelector('[data-sg-palette-panel]').hidden,
  expanded: document.querySelector('[data-sg-palette-toggle]').getAttribute('aria-expanded'),
  groupOpen: document.querySelector('[data-sg-rightside-hidden]').classList.contains('is-open'),
  focus: document.activeElement?.dataset.sgPaletteOption ?? (document.activeElement?.hasAttribute('data-sg-palette-toggle') ? 'toggle' : document.activeElement?.tagName),
})`);
const fresh = async (route) => {
  await page.evaluate('localStorage.clear()');
  await page.navigate(route);
};
const openPanel = async () => {
  await page.evaluate('document.querySelector("[data-sg-rightside-config]").click()');
  await page.evaluate('document.querySelector("[data-sg-palette-toggle]").click()');
};

test('admin-default', async () => {
  await fresh('/?default=sky');
  assert.deepEqual(await state(), { palette: 'sky', stored: null, pressed: ['sky'], open: false, expanded: 'false', groupOpen: false, focus: 'BODY' });
  await fresh('/?default=%22%3E%3Cscript%3E');
  assert.equal((await state()).palette, 'paper', '非法后台值回落纸墨');
  await fresh('/');
  assert.equal((await state()).palette, 'paper', '未设置时为纸墨');
});

test('stored-choice-wins', async () => {
  await fresh('/?default=sky');
  await page.evaluate('localStorage.setItem("sg-palette", "sakura")');
  await page.navigate('/?default=sky&reload=1');
  assert.deepEqual((await state()).pressed, ['sakura']);
  assert.equal((await state()).palette, 'sakura');
  await page.evaluate('localStorage.setItem("sg-palette", "neon")');
  await page.navigate('/?default=celadon&reload=2');
  assert.equal((await state()).palette, 'celadon', '存储值不在白名单时保留后台默认');
  assert.deepEqual((await state()).pressed, ['celadon']);
});

test('select-and-persist', async () => {
  await fresh('/');
  await openPanel();
  let current = await state();
  assert.equal(current.open, true);
  assert.equal(current.expanded, 'true');
  assert.equal(current.focus, 'paper', '打开后焦点落在当前选中项');
  await page.evaluate('document.querySelector("[data-sg-palette-option=celadon]").click()');
  current = await state();
  assert.equal(current.palette, 'celadon');
  assert.equal(current.stored, 'celadon');
  assert.deepEqual(current.pressed, ['celadon']);
  assert.equal(current.open, true, '选中后浮层保持打开，方便对比');
  assert.equal(await page.evaluate('getComputedStyle(document.documentElement).getPropertyValue("--sg-page").trim()'), PAGE_COLORS.light.celadon);
  await page.navigate('/?reload=1');
  current = await state();
  assert.equal(current.palette, 'celadon', '刷新后保留访客选择');
  assert.deepEqual(current.pressed, ['celadon']);
});

test('keyboard-and-dismiss', async () => {
  await fresh('/?default=sky');
  await openPanel();
  assert.equal((await state()).focus, 'sky');
  await page.key('Escape');
  let current = await state();
  assert.equal(current.open, false, 'Esc 收起浮层');
  assert.equal(current.focus, 'toggle', 'Esc 后焦点回到配色按钮');
  assert.equal(current.groupOpen, true, '浮层内 Esc 不连带收起按钮组');
  await page.key('Escape');
  assert.equal((await state()).groupOpen, false, '再按 Esc 才收起按钮组');

  await openPanel();
  await page.evaluate('document.querySelector("[data-outside]").click()');
  current = await state();
  assert.equal(current.open, false, '点外部收起浮层');
  assert.equal(current.expanded, 'false');

  await openPanel();
  await page.evaluate('document.querySelector("[data-sg-rightside-config]").click()');
  current = await state();
  assert.equal(current.open, false, '收起齿轮时浮层一起收');
  assert.equal(current.groupOpen, false);

  await openPanel();
  await page.evaluate('document.querySelector("[data-sg-palette-option=sakura]").focus()');
  await page.key('Tab');
  assert.equal((await state()).open, false, '焦点离开组件时收起');
});

test('remount', async () => {
  await fresh('/?default=sakura');
  await page.evaluate('document.documentElement.dataset.sgPalette = "sky"; window.__paletteDispose(); window.__paletteMount();');
  assert.deepEqual((await state()).pressed, ['sky'], '重新挂载按 <html> 同步选中态');
  await openPanel();
  assert.equal((await state()).open, true, '重挂载后单击只开一次，监听没有叠加');
});

test('cascade', async () => {
  for (const mode of ['light', 'dark']) {
    await fresh(mode === 'dark' ? '/?theme=dark' : '/');
    for (const palette of PALETTES) {
      const value = await page.evaluate(`(() => {
        document.documentElement.dataset.sgPalette = ${JSON.stringify(palette)};
        return getComputedStyle(document.documentElement).getPropertyValue('--sg-page').trim();
      })()`);
      assert.equal(value, PAGE_COLORS[mode][palette], `${mode} ${palette} 页面底色`);
    }
  }
});

test('contrast', async () => {
  const failures = [];
  for (const mode of ['light', 'dark']) {
    await fresh(mode === 'dark' ? '/?theme=dark' : '/');
    const results = await page.evaluate(`(() => {
      const probe = document.createElement('i');
      document.body.append(probe);
      const read = (name) => {
        probe.style.color = 'var(' + name + ')';
        const parts = getComputedStyle(probe).color.match(/[\\d.]+/g).map(Number);
        return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
      };
      const over = (top, base) => ({ r: top.r * top.a + base.r * (1 - top.a), g: top.g * top.a + base.g * (1 - top.a), b: top.b * top.a + base.b * (1 - top.a), a: 1 });
      const lum = (c) => [c.r, c.g, c.b].map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
      const ratio = (fg, bg) => { const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x); return (hi + .05) / (lo + .05); };
      const out = [];
      for (const palette of ${JSON.stringify(PALETTES)}) {
        document.documentElement.dataset.sgPalette = palette;
        const page = read('--sg-page');
        const card = over(read('--sg-card'), page);
        const pairs = [
          ['--sg-text', 'card', card], ['--sg-muted', 'card', card], ['--sg-faint', 'card', card],
          ['--sg-text', 'page', page], ['--sg-muted', 'page', page], ['--sg-faint', 'page', page],
          ['--sg-accent-ink', 'card', card], ['--sg-warm', 'card', card],
        ];
        for (const [fg, label, bg] of pairs) out.push({ palette, pair: fg + ' / ' + label, ratio: ratio(over(read(fg), bg), bg) });
        const ink = read('--sg-wall-white-ink');
        for (const fill of ['--sg-accent', '--sg-warm-fill']) out.push({ palette, pair: '--sg-wall-white-ink / ' + fill, ratio: ratio(ink, over(read(fill), page)) });
      }
      probe.remove();
      return out;
    })()`);
    for (const item of results) {
      if (item.ratio < 4.5) failures.push(`${mode} ${item.palette} ${item.pair} = ${item.ratio.toFixed(2)}`);
    }
    const lowest = results.filter(item => item.palette !== 'paper').sort((x, y) => x.ratio - y.ratio).slice(0, 3);
    console.log(`INFO ${mode} 最低对比：` + lowest.map(item => `${item.palette} ${item.pair} ${item.ratio.toFixed(2)}`).join('；'));
  }
  assert.deepEqual(failures, [], '日夜两档文字与实底对比度 ≥4.5:1');
});

test('mobile-panel', async () => {
  await page.command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await fresh('/?default=celadon');
  await openPanel();
  const box = await page.evaluate(`(() => {
    const rect = document.querySelector('[data-sg-palette-panel]').getBoundingClientRect();
    const option = document.querySelector('[data-sg-palette-option]').getBoundingClientRect();
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, optionHeight: option.height, width: innerWidth, height: innerHeight };
  })()`);
  assert.ok(box.left >= 8 && box.right <= box.width && box.top >= 0 && box.bottom <= box.height, '390px 下浮层完整落在视口内：' + JSON.stringify(box));
  assert.ok(box.optionHeight >= 44, '选项触控高度 ≥44px：' + box.optionHeight);
  await page.evaluate('new Promise(resolve => setTimeout(resolve, 400))');
  await page.screenshot('palette-mobile-open');
});

let failures = 0;
try {
  const selected = cases.filter(item => !process.env.SG_PALETTE_CASE || process.env.SG_PALETTE_CASE.split(',').includes(item.name));
  assert.ok(selected.length > 0, 'SG_PALETTE_CASE must match at least one case');
  for (const { name, run } of selected) {
    await page.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await page.navigate('/?case=' + name);
    try { await run(); console.log('PASS ' + name); }
    catch (error) { failures++; console.error('FAIL ' + name + ': ' + error.message); }
  }
  assert.deepEqual(page.problems, [], 'No PHP or browser exceptions');
  assert.equal(failures, 0, 'Every palette case must pass');
} finally { await page.close(); }
