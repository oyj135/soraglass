import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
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

const frameSessions = new Map();
let mediaFeatures = [];

async function evaluateFrame(index, expression) {
  const { root } = await page.command('DOM.getDocument');
  const { nodeIds } = await page.command('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'iframe' });
  assert.ok(nodeIds[index], 'sample iframe ' + index + ' must exist');
  const { node } = await page.command('DOM.describeNode', { nodeId: nodeIds[index] });
  const { targetInfos } = await page.command('Target.getTargets');
  const target = targetInfos.find(info => info.type === 'iframe' && info.targetId === node.frameId);
  let targetSessionId;
  let contextId;
  if (target) {
    if (!frameSessions.has(target.targetId)) {
      const { sessionId } = await page.command('Target.attachToTarget', { targetId: target.targetId, flatten: true });
      frameSessions.set(target.targetId, sessionId);
    }
    targetSessionId = frameSessions.get(target.targetId);
    await page.command('Emulation.setEmulatedMedia', { features: mediaFeatures }, targetSessionId);
  } else {
    const { executionContextId } = await page.command('Page.createIsolatedWorld', { frameId: node.frameId, worldName: 'effects-sample-check' });
    contextId = executionContextId;
  }
  const result = await page.command('Runtime.evaluate', { expression, ...(contextId ? { contextId } : {}), returnByValue: true, awaitPromise: true }, targetSessionId);
  assert.equal(result.exceptionDetails, undefined, 'sample iframe ' + index + ' evaluation must succeed');
  return result.result.value;
}

async function waitInFrame(index, expression) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await evaluateFrame(index, "location.href === 'about:srcdoc' && (" + expression + ')')) return;
    await delay(50);
  }
  const state = await evaluateFrame(index, "({ url: location.href, ready: document.readyState, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, text: document.body.innerText })");
  assert.fail('Timed out in sample iframe ' + index + ' waiting for ' + expression + '; state=' + JSON.stringify(state));
}

try {
  await page.command('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.addEventListener("message", event => {
      if (event.data?.type === "effects-lab-custom-demo") window.customEffectMessage = event.data;
    });`,
  });
  await page.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await page.navigate();
  console.log('Fixture page loaded.');
  await page.wait("typeof window.mountEffectsLab === 'function'");
  await page.wait("getComputedStyle(document.querySelector('#sg-main')).opacity === '1'");
  assert.equal(await page.evaluate("document.querySelector('[data-effects-filters]').hidden"), true);
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]:not([hidden])').length"), 0);
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 0 个效果');
  assert.equal(await page.evaluate("document.querySelector('.sg-effects-lab__intro-copy > p').textContent"), '把 CSS 动画与 JavaScript 交互写入页面正文，可在这里预览和筛选。');
  assert.equal(await page.evaluate("document.querySelector('[data-effect-block-message]')"), null);
  await page.screenshot('effects-lab-empty');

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
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]').length"), 1);
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 1 个效果');
  assert.deepEqual(await page.evaluate("(() => { const card = document.querySelector('[data-effect-card]:last-child'); const frame = card.querySelector('iframe'); return { title: card.querySelector('h3').textContent, description: card.querySelector('[data-effect-description]').textContent, tags: card.dataset.effectTags, frameTitle: frame.title, sandbox: frame.getAttribute('sandbox'), frameMarkupEscaped: !frame.outerHTML.includes('<script>') }; })()"), { title: '光晕按钮 & "明亮" <实验>', description: '移入 & 点击，观察 <光线> 变化。', tags: 'css interaction pointer', frameTitle: '光晕按钮 & "明亮" <实验>', sandbox: 'allow-scripts', frameMarkupEscaped: true });
  await page.evaluate("document.querySelector('[data-effect-card]:last-child iframe').scrollIntoView({ block: 'center' })");
  await page.wait('!!window.customEffectMessage');
  assert.deepEqual(await page.evaluate('window.customEffectMessage'), { type: 'effects-lab-custom-demo', parentAccess: 'blocked', text: '已运行 & <安全>', literal: '</script> & "' });
  assert.equal(await page.evaluate("document.documentElement.dataset.effectLabInjected"), undefined);
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('[data-effect-block-message]')).filter(node => node.getAttribute('role') === 'status' && node.getAttribute('aria-live') === 'polite').length"), 1);
  assert.equal(await page.evaluate("document.querySelector('[data-effect-block-message]').textContent.includes('3')"), true);

  for (const [filter, count] of [['css', 1], ['interaction', 1], ['pointer', 1], ['all', 1]]) {
    await page.evaluate("document.querySelector('[data-effect-filter=\"" + filter + "\"]').click()");
    assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]:not([hidden])').length"), count);
    assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 ' + count + ' 个效果');
  }
  await page.navigate('/?samples=1');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('[data-effect-card] h3'), node => node.textContent)"), ['圆锥渐变边框', '波浪文本加载', '点击涟漪', '玻璃卡片悬停', '墨迹光标']);
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 5 个效果');
  assert.equal(await page.evaluate("document.querySelector('[data-effect-block-message]')"), null);
  assert.equal(await page.evaluate("document.querySelectorAll('iframe[sandbox=\"allow-scripts\"]').length"), 5);
  assert.equal(await page.evaluate("document.querySelector('.sg-effects-lab__conic, [data-ripple-button], [data-glass-toggle], [data-ink-zone]')"), null, 'sample implementation must stay inside its iframe');
  await page.evaluate("document.querySelectorAll('iframe').forEach(frame => { frame.loading = 'eager'; })");
  for (let index = 0; index < 5; index += 1) {
    await waitInFrame(index, "document.readyState === 'complete'");
  }
  await page.screenshot('effects-lab-desktop');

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

  await evaluateFrame(2, "document.querySelector('[data-ripple-button]').click()");
  await waitInFrame(2, "!!document.querySelector('.sg-effects-lab__ripple')");
  await waitInFrame(2, "!document.querySelector('.sg-effects-lab__ripple')");

  const glass = '[data-glass-toggle]';
  await evaluateFrame(3, "document.querySelector('" + glass + "').click()");
  assert.equal(await evaluateFrame(3, "document.querySelector('" + glass + "').getAttribute('aria-pressed')"), 'true');
  assert.equal(await evaluateFrame(3, "document.querySelector('" + glass + "').getAttribute('aria-label')"), '取消锁定玻璃卡片');

  const stage = '[data-ink-zone]';
  await page.evaluate("document.activeElement?.blur(); window.scrollTo(0, 0)");
  let stageFocused = false;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await page.key('Tab');
    if (await evaluateFrame(4, "document.activeElement?.matches('[data-ink-zone]')")) {
      stageFocused = true;
      break;
    }
  }
  assert.equal(stageFocused, true, 'keyboard navigation must reach the ink demo');
  assert.deepEqual(await evaluateFrame(4, "(() => { const stage = document.querySelector('[data-ink-zone]'); const style = getComputedStyle(stage); return { focused: document.activeElement === stage, visible: stage.matches(':focus-visible'), width: style.outlineWidth, offset: style.outlineOffset, color: style.outlineColor }; })()"), { focused: true, visible: true, width: '3px', offset: '-6px', color: 'rgb(16, 18, 26)' });
  await evaluateFrame(4, "document.querySelector('" + stage + "').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 240, clientY: 90 }))");
  await waitInFrame(4, "Array.from(document.querySelectorAll('.sg-effects-lab__ink-dot')).some(dot => Number(dot.style.opacity) > 0)");
  await evaluateFrame(4, "document.querySelector('" + stage + "').dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }))");
  assert.equal(await evaluateFrame(4, "Array.from(document.querySelectorAll('.sg-effects-lab__ink-dot')).every(dot => Number(dot.style.opacity) === 0)"), true);
  await evaluateFrame(4, "document.querySelector('[data-ink-zone]').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'touch', clientX: 180, clientY: 120 }))");
  await waitInFrame(4, "Array.from(document.querySelectorAll('.sg-effects-lab__ink-dot')).some(dot => Number(dot.style.opacity) > 0)");
  await evaluateFrame(4, "document.querySelector('[data-ink-zone]').dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }))");

  await evaluateFrame(4, "document.querySelector('" + stage + "').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))");
  await waitInFrame(4, "Array.from(document.querySelectorAll('.sg-effects-lab__ink-dot')).some(dot => Number(dot.style.opacity) > 0)");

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
    for (let index = 0; index < 5; index += 1) {
      assert.equal(await evaluateFrame(index, 'document.documentElement.scrollWidth <= window.innerWidth + 1'), true, width + 'px viewport must keep sample ' + index + ' inside its iframe');
    }
  }
  await page.evaluate("window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })");
  await page.screenshot('effects-lab-footer');
  await page.command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await page.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })");
  await page.screenshot('effects-lab-mobile');

  mediaFeatures = [{ name: 'prefers-reduced-motion', value: 'reduce' }];
  await page.command('Emulation.setEmulatedMedia', { features: mediaFeatures });
  await page.navigate('/?samples=1&motion=reduce');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  await page.evaluate("document.querySelectorAll('iframe').forEach(frame => { frame.loading = 'eager'; })");
  await page.evaluate("document.querySelectorAll('iframe')[4].scrollIntoView({ block: 'center' })");
  await waitInFrame(4, "document.querySelector('[data-ink-instruction]')?.textContent.includes('系统已减少')");
  assert.equal(await evaluateFrame(0, "getComputedStyle(document.querySelector('.sg-effects-lab__conic')).animationName"), 'none');
  assert.deepEqual(await evaluateFrame(1, "(() => { const style = getComputedStyle(document.querySelector('.sg-effects-lab__wave > span')); return { animation: style.animationName, color: style.color, stroke: style.webkitTextStrokeWidth }; })()"), { animation: 'none', color: 'rgb(247, 246, 241)', stroke: '0px' });
  assert.equal(await evaluateFrame(4, "Array.from(document.querySelectorAll('.sg-effects-lab__ink-dot')).every(dot => Number(dot.style.opacity) === 0)"), true);

  const remount = await page.evaluate(`(async () => {
    const html = await (await fetch('/?samples=1')).text();
    const freshDocument = new DOMParser().parseFromString(html, 'text/html');
    const replacement = freshDocument.querySelector('[data-sg-page="effects-lab"]');
    const root = document.querySelector('[data-sg-page="effects-lab"]');
    const initiallyHidden = replacement.querySelector('[data-effects-filters]').hidden;
    window.disposeEffectsLab();
    root.querySelector('[data-effect-filter="css"]').click();
    const disposedVisibleCount = root.querySelectorAll('[data-effect-card]:not([hidden])').length;
    root.replaceWith(replacement);
    window.mountEffectsLab();
    replacement.querySelector('[data-effect-filter="css"]').click();
    return { initiallyHidden, disposedVisibleCount, filtersHidden: replacement.querySelector('[data-effects-filters]').hidden, visibleCount: replacement.querySelectorAll('[data-effect-card]:not([hidden])').length, frames: replacement.querySelectorAll('iframe').length };
  })()`);
  assert.deepEqual(remount, { initiallyHidden: true, disposedVisibleCount: 5, filtersHidden: false, visibleCount: 3, frames: 5 }, 'fresh page must initialize after disposal and bind its own filters');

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
  await page.navigate('/?samples=1&javascript=off');
  assert.equal(await page.evaluate("document.querySelector('[data-effects-filters]').hidden"), true);
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]:not([hidden])').length"), 5);
  assert.equal(await page.evaluate('getComputedStyle(document.body).backgroundColor'), 'rgb(16, 18, 26)');
  await page.navigate('/?javascript=off');
  assert.equal(await page.evaluate("document.querySelector('[data-effects-filters]').hidden"), true);
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]').length"), 0);
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 0 个效果');
  assert.equal(page.problems.length, 0, 'browser must not report uncaught exceptions');
  console.log('PASS empty-body exhibition, five text-authored iframe samples, filters, ripple, glass toggle, ink trail, keyboard focus, reduced motion, fresh-DOM remount, no-JavaScript fallback and 320–1920px full-width background/overflow checks. Screenshots: ' + page.evidence);
} finally {
  await page.close();
}
