import assert from 'node:assert/strict';
import { browserFixture } from './test-search-accessibility-browser.mjs';

const entry = [
  "import { initEffectsLab } from './src/scripts/modules/effects-lab';",
  "import { disposePage } from './src/scripts/modules/lifecycle';",
  "const pageRoot = () => document.querySelector<HTMLElement>('[data-sg-page=\"effects-lab\"]');",
  'const testWindow = window as Window & { mountEffectsLab: () => void; disposeEffectsLab: () => void };',
  'testWindow.mountEffectsLab = () => { const root = pageRoot(); if (root) initEffectsLab(root); };',
  'testWindow.disposeEffectsLab = disposePage;',
  'testWindow.mountEffectsLab();',
].join('\n');

console.log('Starting Chromium fixture...');
const page = await browserFixture({
  fixture: 'scripts/test-effects-lab-fixture.php',
  entry,
  styles: 'theme',
});
console.log('Chromium fixture ready.');

try {
  await page.command('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.addEventListener("message", event => {
      if (event.data?.type === "effects-lab-custom-demo") window.customEffectMessage = event.data;
    });`,
  });
  await page.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await page.navigate();
  console.log('Fixture page loaded.');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  await page.wait("getComputedStyle(document.querySelector('#sg-main')).opacity === '1'");
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]:not([hidden])').length"), 5);
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 5 个效果');
  assert.equal(await page.evaluate("document.querySelector('[data-effect-block-message]')"), null);
  await page.screenshot('effects-lab-desktop');

  const customEffectBody = [
    '<!--markdown-->',
    ':::effect',
    'title=光晕按钮 & "明亮" <实验>',
    'description=移入 & 点击，观察 <光线> 变化。',
    'tags=css interaction pointer unsupported',
    '~~~~html',
    '<style>#custom-demo { color: rgb(17, 34, 51); }</style>',
    "<div id='custom-demo' data-literal='</script> &amp; &quot;'>等待运行</div>",
    '<script>',
    "const demo = document.querySelector('#custom-demo');",
    "demo.textContent = '已运行 & <安全>';",
    "let parentAccess = 'blocked';",
    "try { parent.document.documentElement.dataset.effectLabInjected = 'yes'; parentAccess = 'granted'; } catch {}",
    "parent.postMessage({ type: 'effects-lab-custom-demo', parentAccess, text: demo.textContent, literal: demo.dataset.literal }, '*');",
    '</script>',
    '~~~~',
    ':::',
    ':::effect',
    'title=缺少 HTML 源码',
    'tags=css',
    ':::',
    ':::effect',
    'title=不支持的分类',
    'description=只有不支持的标签时跳过此效果',
    'tags=webgl',
    '~~~~html',
    '<div>不会渲染</div>',
    '~~~~',
    ':::',
    ':::effect',
    'title=未闭合的效果块',
  ].join('\r\n');
  const encodedEffectBody = encodeURIComponent(customEffectBody).replace(/'/g, '%27');
  await page.navigate('/?body=' + encodedEffectBody);
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]').length"), 6);
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 6 个效果');
  assert.deepEqual(await page.evaluate("(() => { const card = document.querySelector('[data-effect-card]:last-child'); const frame = card.querySelector('iframe'); return { title: card.querySelector('h3').textContent, description: card.querySelector('[data-effect-description]').textContent, tags: card.dataset.effectTags, frameTitle: frame.title, sandbox: frame.getAttribute('sandbox'), frameMarkupEscaped: !frame.outerHTML.includes('<script>') }; })()"), { title: '光晕按钮 & "明亮" <实验>', description: '移入 & 点击，观察 <光线> 变化。', tags: 'css interaction pointer', frameTitle: '光晕按钮 & "明亮" <实验>', sandbox: 'allow-scripts', frameMarkupEscaped: true });
  await page.evaluate("document.querySelector('[data-effect-card]:last-child iframe').scrollIntoView({ block: 'center' })");
  await page.wait('!!window.customEffectMessage');
  assert.deepEqual(await page.evaluate('window.customEffectMessage'), { type: 'effects-lab-custom-demo', parentAccess: 'blocked', text: '已运行 & <安全>', literal: '</script> & "' });
  assert.equal(await page.evaluate("document.documentElement.dataset.effectLabInjected"), undefined);
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('[data-effect-block-message]')).filter(node => node.getAttribute('role') === 'status' && node.getAttribute('aria-live') === 'polite').length"), 1);
  assert.equal(await page.evaluate("document.querySelector('[data-effect-block-message]').textContent.includes('3')"), true);

  for (const [filter, count] of [['css', 4], ['interaction', 3], ['pointer', 4], ['all', 6]]) {
    await page.evaluate("document.querySelector('[data-effect-filter=\"" + filter + "\"]').click()");
    assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]:not([hidden])').length"), count);
    assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 ' + count + ' 个效果');
  }
  await page.navigate('/');

  const originalRootClasses = await page.evaluate('document.documentElement.className');
  const lightThemeColors = await page.evaluate("(() => { document.documentElement.classList.remove('dark'); const main = document.querySelector('#sg-main'); return { background: getComputedStyle(main).backgroundColor, text: getComputedStyle(main.querySelector('h1')).color }; })()");
  const darkThemeColors = await page.evaluate("(() => { document.documentElement.classList.add('dark'); const main = document.querySelector('#sg-main'); return { background: getComputedStyle(main).backgroundColor, text: getComputedStyle(main.querySelector('h1')).color }; })()");
  assert.deepEqual(darkThemeColors, lightThemeColors);
  assert.deepEqual(lightThemeColors, { background: 'rgb(16, 18, 26)', text: 'rgb(247, 246, 241)' });
  await page.evaluate('document.documentElement.className = ' + JSON.stringify(originalRootClasses));

  for (const [filter, count] of [['css', 3], ['interaction', 2], ['pointer', 3], ['all', 5]]) {
    await page.evaluate("document.querySelector('[data-effect-filter=\"" + filter + "\"]').click()");
    assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]:not([hidden])').length"), count);
    assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 ' + count + ' 个效果');
  }

  await page.evaluate("document.querySelector('[data-ripple-button]').click()");
  await page.wait("!!document.querySelector('.sg-effects-lab__ripple')");
  await page.wait("!document.querySelector('.sg-effects-lab__ripple')");

  const glass = '[data-glass-toggle]';
  await page.evaluate("document.querySelector('" + glass + "').click()");
  assert.equal(await page.evaluate("document.querySelector('" + glass + "').getAttribute('aria-pressed')"), 'true');
  assert.equal(await page.evaluate("document.querySelector('" + glass + "').getAttribute('aria-label')"), '取消锁定玻璃卡片');

  const stage = '[data-ink-zone]';
  await page.evaluate('document.activeElement?.blur()');
  let stageFocused = false;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await page.key('Tab');
    if (await page.evaluate("document.activeElement?.matches('[data-ink-zone]')")) {
      stageFocused = true;
      break;
    }
  }
  assert.equal(stageFocused, true, 'keyboard navigation must reach the ink demo');
  assert.deepEqual(await page.evaluate("(() => { const stage = document.querySelector('[data-ink-zone]'); const style = getComputedStyle(stage); return { focused: document.activeElement === stage, visible: stage.matches(':focus-visible'), width: style.outlineWidth, offset: style.outlineOffset, color: style.outlineColor }; })()"), { focused: true, visible: true, width: '3px', offset: '-6px', color: 'rgb(16, 18, 26)' });
  await page.evaluate("document.querySelector('" + stage + "').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 240, clientY: 90 }))");
  await page.wait("Array.from(document.querySelectorAll('.sg-effects-lab__ink-dot')).some(dot => Number(dot.style.opacity) > 0)");
  await page.evaluate("document.querySelector('" + stage + "').dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }))");
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('.sg-effects-lab__ink-dot')).every(dot => Number(dot.style.opacity) === 0)"), true);
  await page.evaluate("document.querySelector('[data-ink-zone]').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'touch', clientX: 180, clientY: 120 }))");
  await page.wait("Array.from(document.querySelectorAll('.sg-effects-lab__ink-dot')).some(dot => Number(dot.style.opacity) > 0)");
  await page.evaluate("document.querySelector('[data-ink-zone]').dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }))");

  await page.evaluate("document.querySelector('" + stage + "').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))");
  await page.wait("Array.from(document.querySelectorAll('.sg-effects-lab__ink-dot')).some(dot => Number(dot.style.opacity) > 0)");

  for (const width of [320, 390, 768, 1440, 1920]) {
    await page.command('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 });
    assert.equal(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), true, width + 'px viewport has horizontal overflow');
    const layout = await page.evaluate(`(() => {
      const main = document.querySelector('#sg-main');
      const bounds = main.getBoundingClientRect();
      const style = getComputedStyle(main);
      return {
        left: bounds.left,
        right: bounds.right,
        viewportWidth: document.documentElement.clientWidth,
        appearance: {
          marginLeft: style.marginLeft,
          marginRight: style.marginRight,
          borderWidth: style.borderWidth,
          borderRadius: style.borderRadius,
          rootBackground: getComputedStyle(document.documentElement).backgroundColor,
          bodyBackground: getComputedStyle(document.body).backgroundColor,
        },
      };
    })()`);
    assert.equal(layout.left, 0, width + 'px viewport must have no left gutter');
    assert.equal(layout.right, layout.viewportWidth, width + 'px viewport must have no right gutter');
    assert.deepEqual(layout.appearance, {
      marginLeft: '0px', marginRight: '0px', borderWidth: '0px', borderRadius: '0px',
      rootBackground: 'rgb(16, 18, 26)', bodyBackground: 'rgb(16, 18, 26)',
    }, width + 'px viewport must use a continuous dark page background');
  }
  await page.evaluate("window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })");
  await page.screenshot('effects-lab-footer');
  await page.command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await page.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })");
  await page.screenshot('effects-lab-mobile');

  await page.command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await page.navigate('/?motion=reduce');
  await page.wait("document.querySelector('[data-ink-instruction]').textContent.includes('系统已减少')");
  assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.sg-effects-lab__conic')).animationName"), 'none');
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('.sg-effects-lab__ink-dot')).every(dot => Number(dot.style.opacity) === 0)"), true);

  const remount = await page.evaluate("(async () => {\n    const html = await (await fetch('/')).text();\n    const freshDocument = new DOMParser().parseFromString(html, 'text/html');\n    const replacement = freshDocument.querySelector('[data-sg-page=\"effects-lab\"]');\n    const root = document.querySelector('[data-sg-page=\"effects-lab\"]');\n    const initiallyHidden = replacement.querySelector('[data-effects-filters]').hidden;\n    window.disposeEffectsLab();\n    root.querySelector('[data-effect-filter=\"css\"]').click();\n    const disposedVisibleCount = root.querySelectorAll('[data-effect-card]:not([hidden])').length;\n    root.replaceWith(replacement);\n    window.mountEffectsLab();\n    replacement.querySelector('[data-effect-filter=\"css\"]').click();\n    return { initiallyHidden, disposedVisibleCount, filtersHidden: replacement.querySelector('[data-effects-filters]').hidden, visibleCount: replacement.querySelectorAll('[data-effect-card]:not([hidden])').length, dots: replacement.querySelectorAll('.sg-effects-lab__ink-dot').length };\n  })()");
  assert.deepEqual(remount, { initiallyHidden: true, disposedVisibleCount: 5, filtersHidden: false, visibleCount: 3, dots: 26 }, 'fresh page must initialize after disposal and bind its own filters');

  const pageBackgrounds = await page.evaluate(`(() => {
    const main = document.querySelector('#sg-main');
    const original = main.className;
    main.classList.remove('sg-effects-lab');
    const ordinaryBackground = getComputedStyle(document.body).backgroundColor;
    main.className = original;
    return { ordinaryBackground, effectsBackground: getComputedStyle(document.body).backgroundColor };
  })()`);
  assert.deepEqual(pageBackgrounds, { ordinaryBackground: 'rgba(0, 0, 0, 0)', effectsBackground: 'rgb(16, 18, 26)' }, 'page background must follow the current PJAX page root');

  await page.command('Emulation.setScriptExecutionDisabled', { value: true });
  await page.navigate('/?javascript=off');
  assert.equal(await page.evaluate("document.querySelector('[data-effects-filters]').hidden"), true);
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]:not([hidden])').length"), 5);
  assert.equal(await page.evaluate('getComputedStyle(document.body).backgroundColor'), 'rgb(16, 18, 26)');
  assert.equal(page.problems.length, 0, 'browser must not report uncaught exceptions');
  console.log('PASS effects filters, ripple, glass toggle, ink trail, keyboard focus, reduced motion, fresh-DOM remount, no-JavaScript fallback and 320–1920px full-width background/overflow checks. Screenshots: ' + page.evidence);
} finally {
  await page.close();
}
