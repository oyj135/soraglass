import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { browserFixture, root } from './test-search-accessibility-browser.mjs';

const page = await browserFixture({
  fixture: 'scripts/test-frontend-interactions-fixture.php',
  styles: 'theme',
  entry: (await build({ stdin: { resolveDir: root, loader: 'ts', contents: [
    "import { initHome } from './src/scripts/modules/home';",
    "import { initNav, initNavMore } from './src/scripts/modules/navigation-ui';",
    "import { initTimeMachine } from './src/scripts/modules/time-machine';",
    "import { initArticle } from './src/scripts/modules/article';",
    "import { initSearch } from './src/scripts/modules/search';",
    "import { initNavigation } from './src/scripts/modules/navigation';",
    "import { initPlayer } from './src/scripts/modules/player';",
    "import { disposePage } from './src/scripts/modules/lifecycle';",
    'window.SG = { playlist: [] };',
    'window.__interactionMount = () => { initHome(); initNav(); initNavMore(); initTimeMachine(); initArticle(); initPlayer(); };',
    'window.__interactionDispose = disposePage;',
    'window.__interactionMount(); initSearch(); initNavigation(window.__interactionMount);',
  ].join(' ') }, bundle: true, write: false, format: 'esm', target: 'es2020', loader: { '.css': 'empty' } })).outputFiles[0].text,
  json: kw => ({ body: { ok: true, items: [{ title: kw, url: '/result/', type: 'post', date: '', excerpt: '搜索结果' }] } }),
});
const cases = [];
const test = (name, run) => cases.push({ name, run });
const settle = () => page.evaluate('new Promise(resolve => setTimeout(resolve, 650))');

test('typing', async () => {
  await page.wait('document.querySelectorAll(".sg-front-char").length === 3');
  assert.deepEqual(await page.evaluate('[...document.querySelectorAll(".sg-front-char")].map(el => el.textContent)'), ['字', '🌙', '🏳️‍🌈']);
  assert.notEqual(await page.evaluate('getComputedStyle(document.querySelector(".sg-front-char")).animationName'), 'none');
  await page.wait('!!document.querySelector(".sg-front-char.is-leaving")');
  await page.wait('document.querySelectorAll(".sg-front-char").length === 0');
  await page.wait('document.querySelectorAll(".sg-front-char").length === 3');
});

test('typing-reserve', async () => {
  await page.command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const lines = ['👨‍👩‍👧‍👦'.repeat(40), 'i'.repeat(50)];
  const config = JSON.stringify({ lines, speed: 400, hold: 400, erase: 40, loop: true });
  await page.evaluate(`(() => {
    const element = document.querySelector('.sg-front-sub');
    element.dataset.sgTypewriter = ${JSON.stringify(config)};
    window.__interactionDispose();
    window.__interactionMount();
    window.__interactionDispose();
  })()`);
  const measurements = await page.evaluate(`(() => {
    const element = document.querySelector('.sg-front-sub');
    const config = JSON.parse(element.dataset.sgTypewriter);
    const reserved = parseFloat(element.style.minHeight);
    const heights = config.lines.map(line => {
      element.replaceChildren();
      const text = document.createElement('span');
      text.className = 'sg-front-type-text';
      for (const part of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(line)) {
        const character = document.createElement('span');
        character.className = 'sg-front-char';
        character.style.animation = 'none';
        character.textContent = part.segment;
        text.appendChild(character);
      }
      const caret = document.createElement('span');
      caret.className = 'sg-front-caret';
      element.append(text, caret);
      return element.offsetHeight;
    });
    return { reserved, heights, width: element.getBoundingClientRect().width };
  })()`);
  assert.ok(measurements.reserved + 1 >= Math.max(...measurements.heights), 'Reserved height covers every configured line at 390px: ' + JSON.stringify(measurements));
  const caretMeasurement = await page.evaluate(`(() => {
    const element = document.querySelector('.sg-front-sub');
    const line = '字'.repeat(10);
    element.replaceChildren();
    const probe = document.createElement('span');
    probe.className = 'sg-front-type-text';
    for (const character of line) {
      const glyph = document.createElement('span');
      glyph.className = 'sg-front-char';
      glyph.style.animation = 'none';
      glyph.textContent = character;
      probe.appendChild(glyph);
    }
    element.appendChild(probe);
    const width = [...probe.children].reduce((total, glyph) => total + glyph.getBoundingClientRect().width, 0);
    element.style.width = (width + 1) + 'px';
    element.dataset.sgTypewriter = JSON.stringify({ lines: [line], speed: 400 });
    window.__interactionMount();
    window.__interactionDispose();
    const reserved = parseFloat(element.style.minHeight);
    // Fixture 的 CSS 编译未生成 sr-only 工具类，测量仅保留可见文字和光标。
    element.querySelector('.sr-only').remove();
    element.querySelector('.sg-front-type-text').replaceChildren(...probe.children);
    return { reserved, height: element.offsetHeight, width: element.getBoundingClientRect().width };
  })()`);
  assert.ok(caretMeasurement.reserved + 1 >= caretMeasurement.height, 'Reserved height includes a wrapping caret: ' + JSON.stringify(caretMeasurement));
});

test('drawer-stagger', async () => {
  await page.evaluate('document.querySelector("[data-sg-sheet-open]").click()');
  const delays = await page.evaluate('[...document.querySelector(".sg-sheet-panel").children].filter(el => getComputedStyle(el).animationName !== "none").map(el => parseFloat(getComputedStyle(el).animationDelay))');
  assert.ok(delays.length >= 3 && new Set(delays).size >= 3, 'Drawer content enters in separate phases');
  await page.evaluate(`document.querySelectorAll('.sg-sheet-panel > :not(.sg-divider)').forEach(item => {
    item.getAnimations().forEach(animation => { animation.pause(); animation.currentTime = 0; });
  })`);
  await page.key('Tab');
  assert.equal(await page.evaluate(`(() => {
    const item = document.activeElement;
    return item.matches('.sg-sheet-panel > .sg-sheet-link') && getComputedStyle(item).opacity === '1';
  })()`), true, 'A navigation link reached during stagger remains visible');
  await page.key('Tab');
  await page.key('Enter');
  await page.key('Tab');
  assert.equal(await page.evaluate(`(() => {
    const group = document.activeElement.closest('[data-sg-sheet-group]');
    return document.activeElement.matches('.sg-sheet-sub') && group && getComputedStyle(group).opacity === '1';
  })()`), true, 'A focused group link remains visible during stagger');
});

test('drawer-groups', async () => {
  await page.evaluate('document.querySelector("[data-sg-sheet-open]").click()');
  assert.ok(await page.evaluate('!!document.querySelector("[data-sg-sheet-group]")'), 'Real navigation template renders collapsible groups');
  await page.evaluate('document.querySelector("[data-sg-sheet-group] button").click()');
  assert.equal(await page.evaluate('document.querySelector("[data-sg-sheet-group] button").getAttribute("aria-expanded")'), 'true');
  await page.evaluate('document.querySelector("[data-sg-sheet-group] button").click()');
  assert.equal(await page.evaluate('document.querySelector("[data-sg-sheet-group] .sg-sheet-group-body").inert'), true);
  await page.key('Escape');
  assert.equal(await page.evaluate('document.querySelector("[data-sg-sheet]").open'), false);
});

test('years', async () => {
  await page.evaluate('document.querySelectorAll("[data-sg-time-year]")[5].scrollIntoView({block:"start",behavior:"instant"})');
  await page.wait('document.querySelectorAll("[data-sg-time-pill]")[5].getAttribute("aria-pressed") === "true"');
  const scroll = await page.evaluate('scrollY');
  await settle();
  assert.equal(await page.evaluate('scrollY'), scroll, 'Centering the chip bar keeps the document scroll position');
  assert.ok(await page.evaluate('(() => { const p=document.querySelectorAll("[data-sg-time-pill]")[5], bar=p.parentElement, a=p.getBoundingClientRect(), b=bar.getBoundingClientRect(); return Math.abs(a.left+a.width/2-b.left-b.width/2)<3; })()'));
  await page.evaluate('document.querySelectorAll("[data-sg-time-year]")[2].scrollIntoView({block:"start",behavior:"instant"})');
  await page.wait('document.querySelectorAll("[data-sg-time-pill]")[2].getAttribute("aria-pressed") === "true"');
  assert.equal(await page.evaluate('[...document.querySelectorAll("[data-sg-time-year]")].every(el=>!el.hidden)'), true);
});

test('year-final-boundary', async () => {
  await page.evaluate('document.querySelectorAll("#time-section ~ section").forEach(el=>el.hidden=true); document.querySelectorAll("[data-sg-time-year]")[9].style.minHeight="40px"; window.scrollTo(0, document.documentElement.scrollHeight)');
  await page.wait('document.querySelectorAll("[data-sg-time-pill]")[9].getAttribute("aria-pressed") === "true"');
});

test('history', async () => {
  await page.evaluate('localStorage.clear(); document.querySelector("[data-sg-search-open]").click()');
  await page.command('Input.insertText', { text: '山水' });
  await page.wait('document.querySelectorAll(".sg-search-item").length === 1');
  await page.evaluate('document.querySelector(".sg-search-item").click()');
  assert.deepEqual(await page.evaluate('JSON.parse(localStorage.getItem("sg-search-history") || "[]")'), ['山水']);
  await page.evaluate('document.querySelector("[data-sg-search-open]").click(); const input=document.querySelector("[data-sg-search-input]"); input.value=""; input.dispatchEvent(new Event("input",{bubbles:true}));');
  assert.equal(await page.evaluate('document.querySelector("[data-sg-search-history]").hidden'), false);
  await page.evaluate('document.querySelector("[data-sg-search-history-remove]").click()');
  assert.deepEqual(await page.evaluate('JSON.parse(localStorage.getItem("sg-search-history"))'), []);
});

test('history-boundaries', async () => {
  await page.evaluate('localStorage.setItem("sg-search-history", JSON.stringify([" 一 ", "二", "三", "四", "五", "六", "七", "八", "九", "一", 7, "   "]))');
  await page.evaluate('document.querySelector("[data-sg-search-open]").click()');
  assert.deepEqual(await page.evaluate('[...document.querySelectorAll("[data-sg-search-history-term]")].map(button=>button.textContent)'), ['一', '二', '三', '四', '五', '六', '七', '八']);
  assert.equal(await page.evaluate('document.querySelector("[data-sg-search-history]").hidden'), false);
  await page.evaluate('document.querySelector("[data-sg-search-history-clear]").click()');
  assert.deepEqual(await page.evaluate('JSON.parse(localStorage.getItem("sg-search-history"))'), []);
});

test('history-blocked-storage', async () => {
  await page.evaluate('Object.defineProperty(Storage.prototype,"getItem",{configurable:true,value(){throw new Error("blocked")}}); Object.defineProperty(Storage.prototype,"setItem",{configurable:true,value(){throw new Error("blocked")}}); document.querySelector("[data-sg-search-open]").click()');
  await page.command('Input.insertText', { text: '仅本次会话' });
  await page.wait('document.querySelectorAll(".sg-search-item").length === 1');
  await page.evaluate('document.querySelector(".sg-search-item").click()');
  await page.wait('!document.querySelector("[data-sg-search]").open');
  await page.evaluate('document.querySelector("[data-sg-search-open]").click()');
  assert.deepEqual(await page.evaluate('[...document.querySelectorAll("[data-sg-search-history-term]")].map(button=>button.textContent)'), ['仅本次会话']);
});

test('history-unicode', async () => {
  await page.evaluate('localStorage.clear()');
  const recorded = [];
  for (const keyword of ['a'.repeat(39) + '🌙', '🌙'.repeat(40)]) {
    await page.evaluate('document.querySelector("[data-sg-search-open]").click()');
    await page.evaluate(`(() => { const input = document.querySelector('[data-sg-search-input]');
      input.value = ${JSON.stringify(keyword)};
      input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await page.wait('document.querySelectorAll(".sg-search-item").length === 1');
    assert.equal(await page.evaluate(`document.querySelector('.sg-search-item').textContent.includes(${JSON.stringify(keyword)})`), true, 'Search keeps complete astral characters at the limit');
    await page.evaluate('document.querySelector("[data-sg-search-form]").requestSubmit()');
    await page.wait(`!document.querySelector('[data-sg-search]').open && new URL(location.href).searchParams.get('s') === ${JSON.stringify(keyword)}`);
    recorded.unshift(keyword);
    assert.deepEqual(await page.evaluate('JSON.parse(localStorage.getItem("sg-search-history"))'), recorded);
  }
  const malformed = ['bad\ud800', '🌙'.repeat(41) + '\udfff'];
  await page.evaluate(`(() => { localStorage.setItem('sg-search-history', ${JSON.stringify(JSON.stringify(malformed))});
    document.querySelector('[data-sg-search-open]').click();
    const input = document.querySelector('[data-sg-search-input]');
    input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  assert.deepEqual(await page.evaluate('[...document.querySelectorAll("[data-sg-search-history-term]")].map(button=>button.textContent)'), ['bad', '🌙'.repeat(40)]);
  await page.evaluate('document.querySelector("[data-sg-search-history-term]").click()');
  await page.wait('document.querySelector(".sg-search-item")?.textContent.includes("bad")');
});

test('code', async () => {
  assert.ok(await page.evaluate('!!document.querySelector("#long-code .sg-code-preview-toggle")'), 'Long code offers a preview control');
  assert.equal(await page.evaluate('document.querySelector("#short-code .sg-code-preview-toggle")'), null);
  assert.ok(await page.evaluate('document.querySelector("#long-code code").clientHeight <= 231'));
  await page.evaluate('document.querySelector("#long-code .sg-code-preview-toggle").click()');
  assert.ok(await page.evaluate('document.querySelector("#long-code code").clientHeight > 500'));
  await page.evaluate('document.querySelector("#long-code .sg-code-fold").click()');
  assert.equal(await page.evaluate('getComputedStyle(document.querySelector("#long-code code")).display'), 'none');
  await page.evaluate('document.querySelector("#long-code .sg-code-fold").click()');
  assert.equal(await page.evaluate('document.querySelector("#long-code code").textContent.split(String.fromCharCode(10)).length'), 40);
});

test('toc', async () => {
  assert.equal(await page.evaluate('document.querySelectorAll(".sg-toc-list > li > .sg-toc-children").length'), 2);
  await page.evaluate('document.querySelector("#chapter-two-child").scrollIntoView({block:"start",behavior:"instant"})');
  await page.wait('document.querySelector(".sg-toc-list a[aria-current]")?.hash === "#chapter-two-child"');
  assert.equal(await page.evaluate('document.querySelector(".sg-toc-list > li:first-child .sg-toc-children").hidden'), true);
  assert.equal(await page.evaluate('document.querySelector(".sg-toc-list > li:nth-child(2) .sg-toc-children").hidden'), false);
});

test('toc-keyboard', async () => {
  await page.evaluate(`document.querySelector('#chapter-one').scrollIntoView({ block: 'start', behavior: 'instant' });
    document.querySelector('.sg-toc-list a').focus({ preventScroll: true });`);
  const focusIsVisible = `(() => {
    const holder = document.querySelector('[data-sg-toc-list]');
    const link = document.activeElement;
    const bounds = holder.getBoundingClientRect();
    const focus = link.getBoundingClientRect();
    return holder.contains(link) && focus.top >= bounds.top - 1 && focus.bottom <= bounds.bottom + 1;
  })()`;
  for (let count = 0; count < 50; count++) await page.key('Tab');
  assert.equal(await page.evaluate(focusIsVisible), true, 'Tab keeps a later directory link visible while reading the first chapter');
  for (let count = 0; count < 20; count++) await page.key('Tab', 'Tab', 8);
  assert.equal(await page.evaluate(focusIsVisible), true, 'Shift+Tab keeps the focused directory link visible');
});

test('timeline', async () => {
  await page.evaluate('document.querySelector(".sg-time-item").scrollIntoView({block:"center",behavior:"instant"})');
  const before = await page.evaluate('getComputedStyle(document.querySelector(".sg-time-item"),"::before").boxShadow');
  const bounds = await page.evaluate('document.querySelector(".sg-time-card").getBoundingClientRect().toJSON()');
  await page.command('Input.dispatchMouseEvent', { type:'mouseMoved', x:bounds.left+30, y:bounds.top+20 });
  await settle();
  assert.notEqual(await page.evaluate('getComputedStyle(document.querySelector(".sg-time-item"),"::before").boxShadow'), before);
});

test('gallery', async () => {
  await page.evaluate('document.querySelector(".sg-curated-album").scrollIntoView({block:"center",behavior:"instant"})');
  const description = await page.evaluate('getComputedStyle(document.querySelector(".sg-curated-meta p")).opacity');
  const line = await page.evaluate('getComputedStyle(document.querySelector(".sg-curated-meta h2"),"::after").transform');
  await page.evaluate('document.querySelector(".sg-curated-album").focus({preventScroll:true})');
  await settle();
  assert.notEqual(await page.evaluate('getComputedStyle(document.querySelector(".sg-curated-meta h2"),"::after").transform'), line);
  assert.ok(Number(description) < Number(await page.evaluate('getComputedStyle(document.querySelector(".sg-curated-meta p")).opacity')));
});

test('tabs', async () => {
  await page.evaluate('document.querySelector("#playlist-tab").click()');
  assert.equal(await page.evaluate('document.querySelector("#playlist-panel").hidden'), false);
  assert.notEqual(await page.evaluate('getComputedStyle(document.querySelector("#playlist-panel")).animationName'), 'none');
});

test('reduced-motion', async () => {
  await page.command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await page.navigate('/?case=reduced-motion');
  assert.equal(await page.evaluate('document.querySelectorAll(".sg-front-char").length'), 0);
  assert.equal(await page.evaluate('document.querySelector(".sg-front-sub").textContent'), '字🌙🏳️‍🌈');
  await page.evaluate('document.querySelector(".sg-curated-album").focus({preventScroll:true})');
  assert.equal(await page.evaluate('getComputedStyle(document.querySelector(".sg-curated-meta p")).opacity'), '1');
  assert.equal(await page.evaluate('getComputedStyle(document.querySelector(".sg-curated-meta p")).transitionProperty'), 'none');
  await page.evaluate('document.querySelector("#playlist-tab").click()');
  assert.equal(await page.evaluate('getComputedStyle(document.querySelector("#playlist-panel")).animationName'), 'none');
  await page.command('Emulation.setEmulatedMedia', { features: [] });
});

let failures = 0;
try {
  const selected = cases.filter(item => !process.env.SG_INTERACTION_CASE || process.env.SG_INTERACTION_CASE.split(',').includes(item.name));
  assert.ok(selected.length > 0, 'SG_INTERACTION_CASE must match at least one interaction');
  for (const { name, run } of selected) {
    await page.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await page.navigate('/?case=' + name);
    try { await run(); console.log('PASS ' + name); }
    catch (error) { failures++; console.error('FAIL ' + name + ': ' + error.message); }
  }
  assert.deepEqual(page.problems, [], 'No PHP or browser exceptions');
  assert.equal(failures, 0, 'Every requested interaction must pass');
} finally { await page.close(); }
