import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { browserFixture } from './test-search-accessibility-browser.mjs';

const sampleTitles = [
  '圆锥渐变边框',
  '波浪文本加载',
  '点击涟漪',
  '玻璃卡片悬停',
  '墨迹光标',
  '火环光圈',
  '笑脸开关',
  '科幻分片卡片',
  '动画圆形进度条',
  '3D 波浪圆',
  '聚光灯文字',
  '未来感光束按钮',
  '纯 CSS 水滴',
  '3D 加载旋转器',
  '指针发光粒子',
  '等距立方体阵列',
  '矩阵数字雨',
  '咖啡烟雾开关',
  '数字计数预加载',
  '蜂窝悬浮网格',
  '立体单选按钮',
  '三角形复选框',
  '波浪边缘面板',
  '焦点模糊文字',
  '无限楼梯',
  '等距文字立方体',
  '像素爆炸卡片',
  '随机字符解码',
  '像素边框按钮',
  '错峰线条按钮',
];
const sampleFilterCounts = [['css', 28], ['interaction', 21], ['pointer', 12], ['all', sampleTitles.length]];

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
  const state = await evaluateFrame(index, "({ url: location.href, ready: document.readyState, hidden: document.hidden, visibility: document.visibilityState, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, motion: document.querySelector('[data-motion]')?.dataset.motion, text: document.body.innerText })");
  assert.fail('Timed out in sample iframe ' + index + ' waiting for ' + expression + '; state=' + JSON.stringify(state));
}

async function focusInFrame(index, selector) {
  await page.evaluate("document.querySelectorAll('iframe')[" + index + "].scrollIntoView({ block: 'center' })");
  await page.command('Page.bringToFront');
  const { root } = await page.command('DOM.getDocument');
  const { nodeIds } = await page.command('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'iframe' });
  const { node } = await page.command('DOM.describeNode', { nodeId: nodeIds[index] });
  const { targetInfos } = await page.command('Target.getTargets');
  const target = targetInfos.find(info => info.type === 'iframe' && info.targetId === node.frameId);
  const sessionId = target && frameSessions.get(target.targetId);
  await page.command('DOM.focus', { nodeId: nodeIds[index] });
  if (target) {
    assert.ok(sessionId, 'sample iframe ' + index + ' must have an attached CDP session');
    const { root: frameDocument } = await page.command('DOM.getDocument', {}, sessionId);
    const { nodeId } = await page.command('DOM.querySelector', { nodeId: frameDocument.nodeId, selector }, sessionId);
    await page.command('DOM.focus', { nodeId }, sessionId);
  } else {
    await evaluateFrame(index, 'document.querySelector(' + JSON.stringify(selector) + ').focus()');
  }
  assert.equal(await evaluateFrame(index, 'document.activeElement.matches(' + JSON.stringify(selector) + ')'), true);
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('iframe')).indexOf(document.activeElement)"), index);
  return sessionId;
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
  assert.equal(await page.evaluate("document.querySelectorAll('.sg-effects-lab__intro > .sg-effects-lab__feature').length"), 1, 'the introduction must keep its gradient preview when the body is empty');
  assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.sg-effects-lab__feature .sg-effects-lab__conic')).animationName"), 'sg-effects-border-turn');
  assert.equal(await page.evaluate("document.querySelector('.sg-effects-lab__intro-copy > p').textContent"), '搜索、预览并复制喜欢的前端效果。');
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
  await page.navigate('/?library=1');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  assert.equal(await page.evaluate("document.querySelector('[data-effect-search-wrap]').hidden"), false, 'search must be available to visitors');
  assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('[data-effect-category-filter]'), node => node.dataset.effectCategoryFilter)"), ['all', '100', '102', '101', '108', '110']);
  await page.evaluate("document.querySelector('[data-effect-category-filter=\"101\"]').click()");
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]:not([hidden])').length"), 2);
  await page.evaluate("const search = document.querySelector('[data-effect-search]'); search.value = '蓝色 CSS'; search.dispatchEvent(new Event('input', {bubbles:true}));");
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 1 个效果');
  await page.evaluate("document.querySelector('[data-effect-filter=\"pointer\"]').click()");
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 0 个效果');
  assert.equal(await page.evaluate("document.querySelector('[data-effect-empty]').hidden"), false);
  await page.evaluate("document.querySelector('[data-effect-filter=\"all\"]').click(); document.querySelector('[data-effect-search]').value = ''; document.querySelector('[data-effect-search]').dispatchEvent(new Event('input')); ");
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]:not([hidden])').length"), 2);
  await page.evaluate("document.querySelector('[data-effect-category-filter=\"all\"]').click()");
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]:not([hidden])').length"), 5);
  await page.evaluate("document.querySelector('[data-effect-category-filter=\"108\"]').click()");
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 0 个效果');
  await page.evaluate("document.querySelector('[data-effect-category-filter=\"all\"]').click(); document.querySelector('details').open = true; Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{writeText:async text => {window.copiedEffectSource = text;}}}); document.querySelector('[data-effect-copy]').click()");
  await page.wait("document.querySelector('[data-effect-copy-status]').textContent === '已复制'");
  assert.equal(await page.evaluate("window.copiedEffectSource === document.querySelector('[data-effect-source]').textContent"), true, 'copy preserves source text and contains no effect wrapper');
  assert.equal(await page.evaluate("window.copiedEffectSource.startsWith(':::effect')"), false);
  await page.evaluate("Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{writeText:async () => {throw new Error('denied');}}}); document.execCommand = () => false; document.querySelector('[data-effect-copy]').click()");
  await page.wait("document.querySelector('[data-effect-copy-status]').textContent.includes('手动复制')");
  assert.equal(await page.evaluate("getSelection().toString() === document.querySelector('[data-effect-source]').textContent"), true, 'denied clipboard leaves source selected for manual copy');
  await page.evaluate("getSelection().removeAllRanges(); window.scrollTo({top:0,behavior:'instant'})");
  await page.screenshot('effects-library-desktop');
  await page.navigate('/?category=101');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('[data-effect-card] h3'), node => node.textContent)"), ['蓝色按钮', '涟漪按钮']);
  await page.navigate('/?samples=1');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  await page.navigate('/?catalog=1');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  const catalogTitles = [
    '点击涟漪', '未来感光束按钮', '像素边框按钮', '错峰线条按钮',
    '笑脸开关', '咖啡烟雾开关', '立体单选按钮', '三角形复选框',
    '玻璃卡片悬停', '科幻分片卡片', '蜂窝悬浮网格', '像素爆炸卡片',
    '聚光灯文字', '焦点模糊文字', '随机字符解码',
    '波浪文本加载', '动画圆形进度条', '3D 加载旋转器', '数字计数预加载',
    '圆锥渐变边框', '火环光圈', '纯 CSS 水滴', '波浪边缘面板',
    '墨迹光标', '指针发光粒子', '矩阵数字雨',
    '3D 波浪圆', '等距立方体阵列', '无限楼梯', '等距文字立方体',
    '滚动活动导航', '纵向滚动横向分屏', '模拟与数字时钟', '拟物计算器',
  ];
  assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('[data-effect-card] h3'), node => node.textContent)"), catalogTitles);
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 ' + catalogTitles.length + ' 个效果');
  assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('[data-effect-category-filter] span'), node => Number(node.textContent))"), [4, 4, 4, 3, 4, 4, 3, 4, 2, 2]);
  assert.deepEqual(await page.evaluate("Array.from(new Set(Array.from(document.querySelectorAll('[data-effect-card]'), card => card.dataset.effectCategory))).length"), 10);
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('[data-effect-source]')).every(node => node.textContent.length > 0)"), true);
  assert.equal(await page.evaluate("Array.from(document.querySelectorAll('[data-effect-copy]')).every(node => !node.hidden)"), true);
  assert.equal(await page.evaluate("document.querySelector('[data-effect-card] details').open"), false);
  await page.evaluate("document.querySelector('[data-effect-search]').value='计算器'; document.querySelector('[data-effect-search]').dispatchEvent(new Event('input',{bubbles:true}))");
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 1 个效果');
  assert.equal(await page.evaluate("document.querySelector('[data-effect-card]:not([hidden]) h3').textContent"), '拟物计算器');
  await page.navigate('/?category=201');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('[data-effect-card] h3'), node => node.textContent)"), ['点击涟漪', '未来感光束按钮', '像素边框按钮', '错峰线条按钮']);
  assert.equal(await page.evaluate("document.querySelector('.sg-effects-lab__intro h1').textContent"), '按钮与链接');
  await page.navigate('/?library=1');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('[data-effect-card] h3'), node => node.textContent)"), ['旧页面效果', '光线文字', '蓝色按钮', '涟漪按钮', '重名分类效果'], 'legacy root-body samples are included ahead of category pages while migrating');
  await page.navigate('/?samples=1');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  assert.deepEqual(await page.evaluate("(() => { const style = getComputedStyle(document.querySelector('[data-effect-card] .sg-effects-lab__card-head > span')); return { fontSize: style.fontSize, textAlign: style.textAlign, color: style.color, backgroundColor: style.backgroundColor, borderRadius: style.borderRadius }; })()"), { fontSize: '16px', textAlign: 'right', color: 'rgb(143, 242, 208)', backgroundColor: 'rgba(143, 242, 208, 0.12)', borderRadius: '999px' }, 'the category label must use the mint pill style at the upper right');
  assert.equal(await page.evaluate("document.querySelector('[data-effect-block-message]')"), null);
  assert.equal(await page.evaluate("document.querySelectorAll('iframe[sandbox=\"allow-scripts\"]').length"), sampleTitles.length);
  assert.equal(await page.evaluate("document.querySelector('.sg-effects-lab__grid').querySelector('.sg-effects-lab__conic, [data-ripple-button], [data-glass-toggle], [data-ink-zone], .fire-ring, [data-smile-switch], [data-scifi-toggle], [data-progress-ring], .wave-rings')"), null, 'sample implementation must stay inside its iframe');
  await page.evaluate("document.querySelectorAll('iframe').forEach(frame => { frame.loading = 'eager'; })");
  for (let index = 0; index < sampleTitles.length; index += 1) {
    await waitInFrame(index, "document.readyState === 'complete'");
  }
  const initialFeatureAngle = await page.evaluate("getComputedStyle(document.querySelector('.sg-effects-lab__feature .sg-effects-lab__conic')).getPropertyValue('--sg-effects-angle')");
  await delay(100);
  assert.notEqual(await page.evaluate("getComputedStyle(document.querySelector('.sg-effects-lab__feature .sg-effects-lab__conic')).getPropertyValue('--sg-effects-angle')"), initialFeatureAngle, 'the introduction gradient must animate');
  await page.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })");
  await page.screenshot('effects-lab-desktop');

  const originalRootClasses = await page.evaluate('document.documentElement.className');
  const lightThemeColors = await page.evaluate("(() => { document.documentElement.classList.remove('dark'); const main = document.querySelector('#sg-main'); return { background: getComputedStyle(main).backgroundColor, text: getComputedStyle(main.querySelector('h1')).color }; })()");
  const darkThemeColors = await page.evaluate("(() => { document.documentElement.classList.add('dark'); const main = document.querySelector('#sg-main'); return { background: getComputedStyle(main).backgroundColor, text: getComputedStyle(main.querySelector('h1')).color }; })()");
  assert.deepEqual(darkThemeColors, lightThemeColors);
  assert.deepEqual(lightThemeColors, { background: 'rgb(16, 18, 26)', text: 'rgb(247, 246, 241)' });
  await page.evaluate('document.documentElement.className = ' + JSON.stringify(originalRootClasses));

  for (const [filter, count] of sampleFilterCounts) {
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

  assert.notEqual(await evaluateFrame(5, "getComputedStyle(document.querySelector('.fire-ring')).filter"), 'none');
  assert.notEqual(await evaluateFrame(5, "getComputedStyle(document.querySelector('.fire-ring'), '::before').animationName"), 'none');
  assert.equal(await evaluateFrame(5, "document.querySelector('svg[data-fire-filter]').animationsPaused()"), false);

  assert.equal(await evaluateFrame(6, "document.querySelector('[data-smile-switch]').type"), 'checkbox');
  assert.equal(await evaluateFrame(6, "document.querySelector('[data-smile-switch]').checked"), false);
  await evaluateFrame(6, "document.querySelector('[data-smile-switch]').closest('label').click()");
  assert.equal(await evaluateFrame(6, "document.querySelector('[data-smile-switch]').checked"), true);
  await page.key('Tab');
  await focusInFrame(6, '[data-smile-switch]');
  assert.equal(await evaluateFrame(6, "document.activeElement.matches('[data-smile-switch]:focus-visible')"), true);
  await page.command('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' });
  await page.command('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  assert.equal(await evaluateFrame(6, "document.querySelector('[data-smile-switch]').checked"), false, 'Space must operate the native smile checkbox');

  assert.equal(await evaluateFrame(7, "document.querySelector('[data-scifi-toggle]').tagName"), 'BUTTON');
  assert.notEqual(await evaluateFrame(7, "getComputedStyle(document.querySelector('.scifi-fragment')).clipPath"), 'none');
  await evaluateFrame(7, "document.querySelector('[data-scifi-toggle]').click()");
  assert.equal(await evaluateFrame(7, "document.querySelector('[data-scifi-toggle]').getAttribute('aria-pressed')"), 'true');
  const scifiSession = await focusInFrame(7, '[data-scifi-toggle]');
  await page.command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }, scifiSession);
  await page.command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, scifiSession);
  await waitInFrame(7, "document.querySelector('[data-scifi-toggle]').getAttribute('aria-pressed') === 'false'");
  assert.equal(await evaluateFrame(7, "document.querySelector('[data-scifi-toggle]').getAttribute('aria-pressed')"), 'false', 'Enter must operate the science-fiction card');

  await waitInFrame(8, "document.querySelector('[data-progress-ring]')?.getAttribute('aria-valuenow') === '84'");
  assert.deepEqual(await evaluateFrame(8, "(() => { const ring = document.querySelector('[data-progress-ring]'); return { role: ring.getAttribute('role'), target: ring.dataset.target, value: ring.getAttribute('aria-valuenow'), number: document.querySelector('[data-progress-number]').textContent, replay: document.querySelector('[data-progress-replay]').tagName }; })()"), { role: 'progressbar', target: '84', value: '84', number: '84%', replay: 'BUTTON' });
  const replayStart = await evaluateFrame(8, "(() => { document.querySelector('[data-progress-replay]').click(); return Number(document.querySelector('[data-progress-ring]').getAttribute('aria-valuenow')); })()");
  assert.ok(replayStart < 84, 'replay must reset the progress before it animates');
  await waitInFrame(8, "document.querySelector('[data-progress-ring]').getAttribute('aria-valuenow') === '84'");
  assert.equal(await evaluateFrame(9, "document.querySelectorAll('.wave-rings > span').length"), 12);
  assert.notEqual(await evaluateFrame(9, "getComputedStyle(document.querySelector('.wave-rings > span')).animationName"), 'none');

  await evaluateFrame(10, "document.querySelector('[data-spotlight-toggle]').click()");
  assert.equal(await evaluateFrame(10, "document.querySelector('[data-spotlight-stage]').dataset.enabled"), 'false');
  await evaluateFrame(11, "document.querySelector('[data-beam-button]').click()");
  assert.equal(await evaluateFrame(11, "document.querySelector('[data-beam-button]').getAttribute('aria-pressed')"), 'true');
  assert.equal(await evaluateFrame(12, "!!document.querySelector('[data-water-drop]')"), true);
  assert.equal(await evaluateFrame(13, "getComputedStyle(document.querySelector('.loader-glow')).animationName"), 'loader-spin');
  await page.evaluate("document.querySelectorAll('iframe')[14].scrollIntoView({ block: 'center' })");
  await evaluateFrame(14, "document.querySelector('[data-particle-replay]').click()");
  await waitInFrame(14, "document.querySelector('[data-particle-canvas]').dataset.motion === 'running'");
  const particleCount = await evaluateFrame(14, "Number(document.querySelector('[data-particle-canvas]').dataset.particleCount)");
  assert.ok(particleCount > 0 && particleCount <= 42, 'pointer particles must stay within their configured limit');
  await evaluateFrame(15, "document.querySelector('[data-iso-toggle]').click()");
  assert.equal(await evaluateFrame(15, "document.querySelector('[data-iso-toggle]').getAttribute('aria-pressed')"), 'true');
  assert.equal(await evaluateFrame(15, "document.querySelector('[data-iso-field]').dataset.motion"), 'paused');
  assert.equal(await evaluateFrame(15, "document.querySelectorAll('.iso-cube').length"), 9);
  await page.evaluate("document.querySelectorAll('iframe')[16].scrollIntoView({ block: 'center' })");
  await evaluateFrame(16, "document.querySelector('[data-matrix-toggle]').click()");
  assert.equal(await evaluateFrame(16, "document.querySelector('[data-matrix-canvas]').dataset.motion"), 'paused');
  const pausedMatrixDraws = await evaluateFrame(16, "document.querySelector('[data-matrix-canvas]').dataset.draws");
  await delay(120);
  assert.equal(await evaluateFrame(16, "document.querySelector('[data-matrix-canvas]').dataset.draws"), pausedMatrixDraws, 'paused matrix must stop drawing');

  await page.evaluate("document.querySelectorAll('iframe')[17].scrollIntoView({ block: 'center' })");
  await evaluateFrame(17, "document.querySelector('[data-coffee-toggle]').click()");
  assert.equal(await evaluateFrame(17, "document.querySelector('[data-coffee-toggle]').checked"), true);
  assert.equal(await evaluateFrame(17, "document.querySelector('[data-coffee-state]').textContent"), '热咖啡准备好了');
  await waitInFrame(17, "document.querySelectorAll('.coffee-smoke').length === 0");
  await page.evaluate("document.querySelectorAll('iframe')[18].scrollIntoView({ block: 'center' })");
  await waitInFrame(18, "document.querySelector('[data-counter-progress]').getAttribute('aria-valuenow') === '100'");
  assert.equal(await evaluateFrame(18, "(() => { document.querySelector('[data-counter-replay]').click(); return document.querySelector('[data-counter-progress]').getAttribute('aria-valuenow'); })()"), '0');
  await waitInFrame(18, "document.querySelector('[data-counter-progress]').getAttribute('aria-valuenow') === '100'");
  assert.equal(await evaluateFrame(18, "document.querySelector('[data-counter-number]').textContent"), '100');
  assert.equal(await evaluateFrame(19, "document.querySelectorAll('[data-honey-cell]').length"), 20);
  await evaluateFrame(19, "document.querySelector('[data-honey-cell]').click()");
  assert.equal(await evaluateFrame(19, "document.querySelector('[data-honey-cell]').getAttribute('aria-pressed')"), 'true');
  await evaluateFrame(20, "document.querySelectorAll('[data-choice-radio]')[1].click()");
  assert.deepEqual(await evaluateFrame(20, "Array.from(document.querySelectorAll('[data-choice-radio]'), radio => radio.checked)"), [false, true]);
  await evaluateFrame(21, "document.querySelector('[data-triangle-toggle]').click()");
  assert.equal(await evaluateFrame(21, "document.querySelector('[data-triangle-toggle]').checked"), true);
  assert.equal(await evaluateFrame(22, "document.querySelectorAll('[data-wave-edge-panel]').length"), 2);
  await evaluateFrame(23, "document.querySelector('[data-focus-text]').click()");
  assert.equal(await evaluateFrame(23, "document.querySelector('[data-focus-text]').getAttribute('aria-pressed')"), 'true');

  assert.equal(await evaluateFrame(24, "getComputedStyle(document.querySelector('[data-infinite-stairs]'), '::before').animationName"), 'stair-ball');
  assert.equal(await evaluateFrame(24, "document.querySelectorAll('.stair-step').length"), 10);
  await evaluateFrame(25, "document.querySelector('[data-isometric-toggle]').click()");
  assert.equal(await evaluateFrame(25, "document.querySelector('[data-isometric-toggle]').getAttribute('aria-pressed')"), 'true');
  assert.equal(await evaluateFrame(25, "document.querySelector('[data-isometric-box]').style.getPropertyValue('--turn')"), '148deg');
  assert.equal(await evaluateFrame(26, "document.querySelectorAll('[data-pixel-card-grid] > span').length"), 80);
  await evaluateFrame(26, "document.querySelector('[data-pixel-card]').click()");
  assert.deepEqual(await evaluateFrame(26, "(() => { const card = document.querySelector('[data-pixel-card]'); return { pressed: card.getAttribute('aria-pressed'), expanded: card.getAttribute('aria-expanded'), description: card.getAttribute('aria-describedby'), hidden: document.querySelector('#pixel-poem').getAttribute('aria-hidden') }; })()"), { pressed: 'true', expanded: 'true', description: 'pixel-poem', hidden: 'false' });
  await page.evaluate("document.querySelectorAll('iframe')[27].scrollIntoView({ block: 'center' })");
  assert.deepEqual(await evaluateFrame(27, "(() => { const output = document.querySelector('[data-scramble-output]'); return { role: output.getAttribute('role'), label: output.getAttribute('aria-label') }; })()"), { role: 'img', label: 'HELLO WORLD' });
  assert.equal(await evaluateFrame(27, "(() => { document.querySelector('[data-scramble-replay]').click(); return document.querySelector('[data-scramble-output]').dataset.running; })()"), 'true');
  await waitInFrame(27, "document.querySelector('[data-scramble-output]').dataset.running === 'false'");
  assert.equal(await evaluateFrame(27, "document.querySelector('[data-scramble-text]').textContent"), 'HELLO WORLD');
  assert.equal(await evaluateFrame(28, "document.querySelectorAll('[data-pixel-button-grid] > span').length"), 84);
  await evaluateFrame(28, "document.querySelector('[data-pixel-button]').click()");
  assert.equal(await evaluateFrame(28, "document.querySelector('[data-pixel-button]').getAttribute('aria-pressed')"), 'true');
  assert.equal(await evaluateFrame(29, "document.querySelectorAll('[data-stagger-lines] > span').length"), 32);
  await evaluateFrame(29, "document.querySelector('[data-stagger-button]').click()");
  assert.equal(await evaluateFrame(29, "document.querySelector('[data-stagger-button]').getAttribute('aria-pressed')"), 'true');

  const triangleSession = await focusInFrame(21, '[data-triangle-toggle]');
  await page.command('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' }, triangleSession);
  await page.command('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }, triangleSession);
  assert.equal(await evaluateFrame(21, "document.querySelector('[data-triangle-toggle]').checked"), false, 'Space must operate the native triangle checkbox');
  const pixelCardSession = await focusInFrame(26, '[data-pixel-card]');
  await page.command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }, pixelCardSession);
  await page.command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, pixelCardSession);
  assert.equal(await evaluateFrame(26, "document.querySelector('[data-pixel-card]').getAttribute('aria-expanded')"), 'false', 'Enter must collapse the pixel card');
  assert.equal(await evaluateFrame(26, "document.querySelector('#pixel-poem').getAttribute('aria-hidden')"), 'true');

  for (let index = 5; index < sampleTitles.length; index += 1) {
    assert.equal(await evaluateFrame(index, "document.querySelector('script[src], link[rel=stylesheet], img[src]')"), null, sampleTitles[index] + ' must include its own presentation resources');
  }
  await page.evaluate("document.querySelectorAll('iframe')[5].scrollIntoView({ block: 'center' })");
  await page.screenshot('effects-lab-supplement-top');
  for (const index of [10, 14, 18, 22, 26]) {
    await page.evaluate("document.querySelectorAll('[data-effect-card]')[" + index + "].scrollIntoView({ block: 'start', behavior: 'instant' })");
    await page.screenshot('effects-lab-expanded-' + index);
  }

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
    const featureLayout = await page.evaluate(`(() => {
      const copy = document.querySelector('.sg-effects-lab__intro-copy').getBoundingClientRect();
      const feature = document.querySelector('.sg-effects-lab__feature');
      const bounds = feature.querySelector('.sg-effects-lab__conic').getBoundingClientRect();
      return {
        width: bounds.width,
        height: bounds.height,
        left: bounds.left,
        right: bounds.right,
        besideTitle: feature.getBoundingClientRect().left >= copy.right,
        belowTitle: feature.getBoundingClientRect().top >= copy.bottom,
        countedAsCard: feature.matches('[data-effect-card]'),
      };
    })()`);
    assert.ok(featureLayout.width > 0 && featureLayout.height > 0, width + 'px viewport must show the introduction preview');
    assert.ok(featureLayout.left >= 0 && featureLayout.right <= width, width + 'px viewport must keep the introduction preview in view');
    assert.equal(width >= 760 ? featureLayout.besideTitle : featureLayout.belowTitle, true, width + 'px viewport must place the introduction preview beside or below the title');
    assert.equal(featureLayout.countedAsCard, false, 'the introduction preview must be independent of the gallery count');
    if (width <= 620) {
      assert.deepEqual(await page.evaluate("(() => { const label = document.querySelector('[data-effect-card] .sg-effects-lab__card-head > span'); const style = getComputedStyle(label); return { display: style.display, textAlign: style.textAlign, backgroundColor: style.backgroundColor, width: label.getBoundingClientRect().width < 120 }; })()"), { display: 'inline-flex', textAlign: 'left', backgroundColor: 'rgba(143, 242, 208, 0.12)', width: true }, 'the mobile category label must keep its compact pill appearance');
    }
    for (let index = 0; index < sampleTitles.length; index += 1) {
      assert.equal(await evaluateFrame(index, 'document.documentElement.scrollWidth <= window.innerWidth + 1'), true, width + 'px viewport must keep sample ' + index + ' inside its iframe');
      if (index >= 5) {
        assert.equal(await evaluateFrame(index, 'document.documentElement.scrollHeight <= window.innerHeight + 1'), true, width + 'px viewport must keep ' + sampleTitles[index] + ' within the iframe height');
      }
    }
  }
  await page.evaluate("window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })");
  await page.screenshot('effects-lab-footer');
  await page.command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await page.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })");
  await page.screenshot('effects-lab-mobile');
  await page.evaluate("document.querySelectorAll('iframe')[6].scrollIntoView({ block: 'center' })");
  await page.screenshot('effects-lab-supplement-mobile');
  await page.evaluate("document.querySelectorAll('iframe')[26].scrollIntoView({ block: 'center' })");
  await page.screenshot('effects-lab-expanded-mobile');

  mediaFeatures = [{ name: 'prefers-reduced-motion', value: 'reduce' }];
  await page.command('Emulation.setEmulatedMedia', { features: mediaFeatures });
  await page.navigate('/?samples=1&motion=reduce');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.sg-effects-lab__feature .sg-effects-lab__conic')).animationName"), 'none');
  assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.sg-effects-lab__feature .sg-effects-lab__conic')).backgroundImage.includes('conic-gradient')"), true, 'reduced motion must keep the static introduction gradient');
  await page.evaluate("document.querySelectorAll('iframe').forEach(frame => { frame.loading = 'eager'; })");
  await page.evaluate("document.querySelectorAll('iframe')[4].scrollIntoView({ block: 'center' })");
  await waitInFrame(4, "document.querySelector('[data-ink-instruction]')?.textContent.includes('系统已减少')");
  assert.equal(await evaluateFrame(0, "getComputedStyle(document.querySelector('.sg-effects-lab__conic')).animationName"), 'none');
  assert.deepEqual(await evaluateFrame(1, "(() => { const style = getComputedStyle(document.querySelector('.sg-effects-lab__wave > span')); return { animation: style.animationName, color: style.color, stroke: style.webkitTextStrokeWidth }; })()"), { animation: 'none', color: 'rgb(247, 246, 241)', stroke: '0px' });
  assert.equal(await evaluateFrame(4, "Array.from(document.querySelectorAll('.sg-effects-lab__ink-dot')).every(dot => Number(dot.style.opacity) === 0)"), true);
  for (let index = 5; index < sampleTitles.length; index += 1) {
    if (index >= 10) {
      await page.evaluate("document.querySelectorAll('iframe')[" + index + "].scrollIntoView({ block: 'center' })");
    }
    await waitInFrame(index, "document.readyState === 'complete' && matchMedia('(prefers-reduced-motion: reduce)').matches");
    if (index >= 10) {
      await waitInFrame(index, "!document.getAnimations().some(animation => animation.playState === 'running')");
    }
  }
  await waitInFrame(5, "document.querySelector('svg[data-fire-filter]')?.animationsPaused()");
  assert.equal(await evaluateFrame(5, "getComputedStyle(document.querySelector('.fire-ring')).filter"), 'none');
  assert.equal(await evaluateFrame(5, "getComputedStyle(document.querySelector('.fire-ring'), '::before').animationName"), 'none');
  await evaluateFrame(6, "document.querySelector('[data-smile-switch]').click()");
  assert.equal(await evaluateFrame(6, "document.querySelector('[data-smile-switch]').checked"), true);
  assert.equal(await evaluateFrame(6, "document.getAnimations().some(animation => animation.playState === 'running')"), false, 'smile switch must change state without animation under reduced motion');
  await evaluateFrame(7, "document.querySelector('[data-scifi-toggle]').click()");
  assert.equal(await evaluateFrame(7, "document.querySelector('[data-scifi-toggle]').getAttribute('aria-pressed')"), 'true');
  assert.equal(await evaluateFrame(7, "document.getAnimations().some(animation => animation.playState === 'running')"), false, 'science-fiction card must expand without animation under reduced motion');
  await page.evaluate("document.querySelectorAll('iframe')[8].scrollIntoView({ block: 'center' })");
  await waitInFrame(8, "document.querySelector('[data-progress-ring]')?.getAttribute('aria-valuenow') === '84'");
  assert.equal(await evaluateFrame(8, "(() => { document.querySelector('[data-progress-replay]').click(); return document.querySelector('[data-progress-ring]').getAttribute('aria-valuenow'); })()"), '84', 'reduced-motion replay must show its final value immediately');
  assert.equal(await evaluateFrame(9, "Array.from(document.querySelectorAll('.wave-rings > span')).every(ring => getComputedStyle(ring).animationName === 'none')"), true);

  for (const [index, selector] of [[14, '[data-particle-canvas]'], [16, '[data-matrix-canvas]']]) {
    await page.evaluate("document.querySelectorAll('iframe')[" + index + "].scrollIntoView({ block: 'center' })");
    const syncControl = index === 14 ? '[data-particle-replay]' : '[data-matrix-toggle]';
    await evaluateFrame(index, 'document.querySelector(' + JSON.stringify(syncControl) + ').click()');
    await waitInFrame(index, 'document.querySelector(' + JSON.stringify(selector) + ").dataset.motion === 'reduced'");
    const draws = await evaluateFrame(index, 'document.querySelector(' + JSON.stringify(selector) + ').dataset.draws');
    await delay(160);
    assert.equal(await evaluateFrame(index, 'document.querySelector(' + JSON.stringify(selector) + ').dataset.draws'), draws, sampleTitles[index] + ' must stop its Canvas animation under reduced motion');
  }
  assert.equal(await evaluateFrame(14, "Number(document.querySelector('[data-particle-canvas]').dataset.particleCount)"), 18);
  await page.evaluate("document.querySelectorAll('iframe')[15].scrollIntoView({ block: 'center' })");
  await evaluateFrame(15, "document.querySelector('[data-iso-toggle]').click()");
  await waitInFrame(15, "document.querySelector('[data-iso-field]').dataset.motion === 'reduced'");
  const staticCube = await evaluateFrame(15, "document.querySelector('[data-iso-field]').dataset.activeIndex");
  await delay(1150);
  assert.equal(await evaluateFrame(15, "document.querySelector('[data-iso-field]').dataset.activeIndex"), staticCube, 'reduced-motion cubes must stop their interval');
  await evaluateFrame(17, "document.querySelector('[data-coffee-toggle]').click()");
  assert.equal(await evaluateFrame(17, "document.querySelectorAll('.coffee-smoke').length"), 0, 'reduced-motion coffee toggle must skip smoke particles');
  await page.evaluate("document.querySelectorAll('iframe')[18].scrollIntoView({ block: 'center' })");
  await waitInFrame(18, "document.querySelector('[data-counter-progress]').getAttribute('aria-valuenow') === '100'");
  assert.equal(await evaluateFrame(18, "(() => { document.querySelector('[data-counter-replay]').click(); return document.querySelector('[data-counter-progress]').getAttribute('aria-valuenow'); })()"), '100', 'reduced-motion counter replay must finish synchronously');
  await evaluateFrame(26, "document.querySelector('[data-pixel-card]').click()");
  assert.equal(await evaluateFrame(26, "document.querySelector('[data-pixel-card]').getAttribute('aria-expanded')"), 'true');
  assert.equal(await evaluateFrame(26, "document.getAnimations().some(animation => animation.playState === 'running')"), false);
  await page.evaluate("document.querySelectorAll('iframe')[27].scrollIntoView({ block: 'center' })");
  assert.deepEqual(await evaluateFrame(27, "(() => { document.querySelector('[data-scramble-replay]').click(); return { running: document.querySelector('[data-scramble-output]').dataset.running, text: document.querySelector('[data-scramble-text]').textContent }; })()"), { running: 'false', text: 'HELLO WORLD' });
  mediaFeatures = [{ name: 'prefers-reduced-motion', value: 'no-preference' }];
  await page.command('Emulation.setEmulatedMedia', { features: mediaFeatures });
  await waitInFrame(27, "!matchMedia('(prefers-reduced-motion: reduce)').matches");
  await evaluateFrame(27, 'new Promise(resolve => requestAnimationFrame(() => resolve(true)))');
  assert.equal(await evaluateFrame(27, "(() => { document.querySelector('[data-scramble-replay]').click(); return document.querySelector('[data-scramble-output]').dataset.running; })()"), 'true');
  mediaFeatures = [{ name: 'prefers-reduced-motion', value: 'reduce' }];
  await page.command('Emulation.setEmulatedMedia', { features: mediaFeatures });
  await waitInFrame(27, "document.querySelector('[data-scramble-output]').dataset.running === 'false'");
  assert.equal(await evaluateFrame(27, "document.querySelector('[data-scramble-text]').textContent"), 'HELLO WORLD', 'changing the motion preference must finish active character decoding');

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
  assert.deepEqual(remount, { initiallyHidden: true, disposedVisibleCount: sampleTitles.length, filtersHidden: false, visibleCount: sampleFilterCounts.find(([filter]) => filter === 'css')[1], frames: sampleTitles.length }, 'fresh page must initialize after disposal and bind its own filters');

  const pageBackgrounds = await page.evaluate(`(() => {
    const main = document.querySelector('#sg-main');
    const original = main.className;
    main.classList.remove('sg-effects-lab');
    const ordinaryBackground = getComputedStyle(document.body).backgroundColor;
    main.className = original;
    return { ordinaryBackground, effectsBackground: getComputedStyle(document.body).backgroundColor };
  })()`);
  assert.deepEqual(pageBackgrounds, { ordinaryBackground: 'rgba(0, 0, 0, 0)', effectsBackground: 'rgb(16, 18, 26)' }, 'page background must follow the current PJAX page root');

  await page.navigate('/?catalog=1');
  await page.wait("!document.querySelector('[data-effects-filters]').hidden");
  await page.evaluate("Array.from(document.querySelectorAll('iframe')).slice(30).forEach(frame => { frame.loading = 'eager'; })");
  for (const index of [30, 31, 32, 33]) {
    await page.evaluate("document.querySelectorAll('iframe')[" + index + "].scrollIntoView({block:'center'})");
    await waitInFrame(index, "document.readyState === 'complete'");
  }
  await page.evaluate("document.querySelectorAll('iframe')[30].scrollIntoView({block:'center'})");
  await evaluateFrame(30, "document.querySelector('a[href=\"#contact\"]').click()");
  await waitInFrame(30, "document.querySelector('a[aria-current]').getAttribute('href') === '#contact'");
  assert.equal(await evaluateFrame(30, "document.querySelector('.viewport').scrollTop > 0"), true);
  await page.evaluate("document.querySelectorAll('iframe')[31].scrollIntoView({block:'center'})");
  await evaluateFrame(31, "document.querySelector('#next').click()");
  await waitInFrame(31, "document.querySelector('#position').textContent === '2 / 5'");
  const navigationSession = await focusInFrame(31, '.viewport');
  await page.command('Input.dispatchKeyEvent', {type:'keyDown',key:'End',code:'End',windowsVirtualKeyCode:35}, navigationSession);
  await page.command('Input.dispatchKeyEvent', {type:'keyUp',key:'End',code:'End',windowsVirtualKeyCode:35}, navigationSession);
  await waitInFrame(31, "document.querySelector('#position').textContent === '5 / 5'");
  await page.evaluate("document.querySelectorAll('iframe')[32].scrollIntoView({block:'center'})");
  await waitInFrame(32, "!!document.querySelector('#time').dateTime");
  const clockTime = await evaluateFrame(32, "document.querySelector('#time').dateTime");
  await delay(1200);
  assert.notEqual(await evaluateFrame(32, "document.querySelector('#time').dateTime"), clockTime, 'clock ticks once per second while visible');
  assert.equal(await evaluateFrame(32, "getComputedStyle(document.querySelector('.blink')).animationName"), 'none');
  for (const [keys, result] of [[['7','+','5','='],'12'], [['clear','1','/','0','='],'错误'], [['clear','0','.','1','+','0','.','2','='],'0.3']]) {
    await evaluateFrame(33, JSON.stringify(keys) + ".forEach(key => Array.from(document.querySelectorAll('[data-key]')).find(button => button.dataset.key === key).click())");
    assert.equal(await evaluateFrame(33, "document.querySelector('#display').textContent"), result);
  }
  const calculatorSession = await focusInFrame(33, '[data-key="clear"]');
  await page.command('Input.dispatchKeyEvent', {type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'}, calculatorSession);
  await page.command('Input.dispatchKeyEvent', {type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13}, calculatorSession);
  assert.equal(await evaluateFrame(33, "document.querySelector('#display').textContent"), '0');
  for (const width of [320, 390, 768, 1440, 1920]) {
    await page.command('Emulation.setDeviceMetricsOverride', {width,height:1000,deviceScaleFactor:1,mobile:false});
    await page.evaluate("document.querySelectorAll('details').forEach(details => { details.open = true; })");
    assert.equal(await page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), true, 'classified source panels fit at ' + width);
    for (const index of [30,31,32,33]) assert.equal(await evaluateFrame(index, "document.documentElement.scrollWidth <= innerWidth + 1"), true, 'new sample ' + index + ' fits at ' + width);
  }
  await page.command('Emulation.setDeviceMetricsOverride', {width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await page.evaluate("document.querySelectorAll('details').forEach(details => { details.open = false; }); document.querySelector('#effects-gallery').scrollIntoView({block:'start'})");
  await page.screenshot('effects-library-categories-desktop');
  await page.command('Emulation.setDeviceMetricsOverride', {width:390,height:1000,deviceScaleFactor:1,mobile:false});
  await page.evaluate("document.querySelector('#effects-gallery').scrollIntoView({block:'start'})");
  await page.screenshot('effects-library-categories-mobile');

  await page.command('Emulation.setScriptExecutionDisabled', { value: true });
  await page.navigate('/?category=210');
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]').length"), 2);
  await page.evaluate("document.querySelector('details').open=true");
  assert.equal(await page.evaluate("document.querySelector('[data-effect-source]').textContent.includes('<!doctype html>')"), true, 'source can be read without JavaScript');
  assert.equal(await page.evaluate("document.querySelector('[data-effect-copy]').hidden"), true);
  await page.navigate('/?samples=1&javascript=off');
  assert.equal(await page.evaluate("document.querySelector('[data-effects-filters]').hidden"), true);
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]:not([hidden])').length"), sampleTitles.length);
  assert.equal(await page.evaluate('getComputedStyle(document.body).backgroundColor'), 'rgb(16, 18, 26)');
  await page.navigate('/?javascript=off');
  assert.equal(await page.evaluate("document.querySelector('[data-effects-filters]').hidden"), true);
  assert.equal(await page.evaluate("document.querySelector('.sg-effects-lab__feature').getAttribute('role')"), 'img');
  assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.sg-effects-lab__feature .sg-effects-lab__conic')).backgroundImage.includes('conic-gradient')"), true, 'the introduction preview must render without JavaScript');
  assert.equal(await page.evaluate("document.querySelectorAll('[data-effect-card]').length"), 0);
  assert.equal(await page.evaluate("document.querySelector('[data-effect-count]').textContent"), '显示 0 个效果');
  assert.equal(page.problems.length, 0, 'browser must not report uncaught exceptions');
  console.log('PASS ten-category library with 34 text-authored iframe samples, search and combined filters, source viewing/copy/fallback, direct category pages, navigation/clock/calculator interactions, responsive introduction gradient, legacy samples, native controls, keyboard activation, Canvas limits/pause, progress replay, pixel cards/buttons, character decoding, reduced motion, fresh-DOM remount, no-JavaScript fallback and 320–1920px full-width background/source-panel/overflow checks. Screenshots: ' + page.evidence);
} finally {
  await page.close();
}
