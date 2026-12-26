import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../src/scripts/modules/navigation.ts', import.meta.url))],
  bundle: true, write: false, format: 'iife', globalName: 'navigation', platform: 'browser',
});

function setup(initial = '/a.html') {
  const requests = [], timers = new Map(), handlers = new Map(), assigned = [];
  const location = new URL(initial, 'https://theme.test');
  location.assign = href => assigned.push(href);
  let timerId = 0, mounted = 0, positioned = null;
  class Element {
    attrs = new Map();
    open = false;
    closeCount = 0;
    showModal() { this.open = true; }
    close() { this.open = false; this.closeCount++; }
    classes = new Set();
    classList = {
      add: (...names) => names.forEach(name => this.classes.add(name)),
      remove: (...names) => names.forEach(name => this.classes.delete(name)),
      contains: name => this.classes.has(name),
      toggle: (name, force = !this.classes.has(name)) => { if (force) this.classes.add(name); else this.classes.delete(name); return force; },
    };
    constructor(owner, selector) { this.owner = owner; this.selector = selector; }
    getAttribute(name) { return this.attrs.get(name) ?? null; }
    setAttribute(name, value) { this.attrs.set(name, value); }
    removeAttribute(name) { this.attrs.delete(name); }
    hasAttribute(name) { return this.attrs.has(name); }
    replaceWith(next) { this.owner.nodes.set(this.selector, next); next.owner = this.owner; }
    focus() {}
    scrollIntoView() { positioned = this.selector; }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    closest(selector) { return selector === 'a[href]' ? this : null; }
  }
  function page(path) {
    const doc = {
      title: path, nodes: new Map(),
      querySelector(selector) { return this.nodes.get(selector) ?? null; },
      querySelectorAll(selector) { return this.nodes.has(selector) ? [this.nodes.get(selector)] : []; },
      getElementById(id) { return this.nodes.get(`#${id}`) ?? null; },
      addEventListener(type, handler) { handlers.set(`document:${type}`, handler); },
      dispatchEvent() {}, head: { append() {} },
    };
    for (const selector of ['#sg-main', '[data-sg-config]', '[data-sg-style]', '[data-sg-bg]', '[data-sg-nav]', '[data-sg-sheet]', '[data-sg-sheet-open]', '[data-sg-rightside]', '#section']) {
      doc.nodes.set(selector, new Element(doc, selector));
    }
    doc.documentElement = new Element(doc, 'html');
    doc.querySelector('#sg-main').path = path;
    doc.querySelector('[data-sg-sheet]').path = path;
    doc.querySelector('[data-sg-rightside]').path = path;
    doc.querySelector('[data-sg-config]').textContent = '{}';
    doc.querySelector('[data-sg-style]').setAttribute('href', '/theme.css');
    return doc;
  }
  const document = page(initial);
  const entries = [{ href: location.href, state: null }];
  let index = 0;
  const history = {
    state: null,
    replaceState(state, _, href) { this.state = state; location.href = new URL(href, location).href; entries[index] = { href: location.href, state }; },
    pushState(state, _, href) { this.state = state; location.href = new URL(href, location).href; entries.splice(++index); entries.push({ href: location.href, state }); },
  };
  const context = vm.createContext({
    URL, AbortController, Element, HTMLElement: Element, HTMLAnchorElement: Element,
    CustomEvent: class { constructor(type) { this.type = type; } },
    document, location, history, scrollY: 0,
    setTimeout(fn, ms) { const id = ++timerId; timers.set(id, { fn, ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    scrollTo() {}, requestAnimationFrame(fn) { fn(); return 1; },
    matchMedia() { return { matches: false, addEventListener() {}, removeEventListener() {} }; },
    addEventListener(type, handler) { handlers.set(`window:${type}`, handler); },
    DOMParser: class { parseFromString(text) { return page(text); } },
    fetch(url, options) {
      return new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true });
        requests.push({ url: new URL(url), signal: options.signal, resolve, reject });
      });
    },
  });
  context.window = context;
  vm.runInContext(outputFiles[0].text, context);
  context.navigation.initNavigation(() => mounted++);
  const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  return {
    document, location, entries, requests, assigned, timers,
    get mounted() { return mounted; }, get positioned() { return positioned; },
    navigate: context.navigation.navigate, settle,
    back() { const entry = entries[--index]; location.href = entry.href; history.state = entry.state; handlers.get('window:popstate')({ state: entry.state }); },
    click(href, extra = {}) {
      const link = new Element(document, 'a'); link.href = new URL(href, location).href;
      link.setAttribute('href', href);
      const event = { button: 0, target: link, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
      handlers.get('document:click')(event); return event;
    },
    async respond(request = requests.at(-1), { status = 200, type = 'text/html', redirect } = {}) {
      const url = redirect ? new URL(redirect, location) : new URL(request.url);
      url.hash = '';
      request.resolve({ ok: status === 200, url: url.href, headers: { get: () => type }, text: async () => url.pathname });
      await settle();
    },
  };
}

test('normal navigation updates content, navigation and page-specific controls together', async () => {
  const h = setup(); h.click('/b.html'); await h.respond();
  assert.equal(h.document.querySelector('#sg-main').path, '/b.html');
  assert.equal(h.document.querySelector('[data-sg-sheet]').path, '/b.html');
  assert.equal(h.document.querySelector('[data-sg-rightside]').path, '/b.html');
  assert.equal(h.mounted, 1);
  assert.equal(h.assigned.length, 0);
});

test('clicking the destination while back navigation loads must not leave old content', async () => {
  const h = setup(); h.click('/b.html'); await h.respond();
  h.back(); h.click('/a.html'); await h.respond();
  assert.equal(h.location.pathname, '/a.html');
  assert.equal(h.document.querySelector('#sg-main').path, '/a.html');
});

test('a repeated current-page click closes the drawer without adding history', async () => {
  const h = setup();
  const sheet = h.document.querySelector('[data-sg-sheet]');
  sheet.classList.add('is-open'); sheet.showModal();
  h.document.documentElement.classList.add('sg-lock');
  h.document.querySelector('[data-sg-sheet-open]').setAttribute('aria-expanded', 'true');
  h.click('/a.html');
  assert.equal(sheet.classList.contains('is-open'), false);
  assert.equal(sheet.open, false);
  assert.equal(sheet.inert, true, 'Closed drawers must stay outside the focus order');
  assert.equal(sheet.closeCount, 1);
  assert.equal(h.document.documentElement.classList.contains('sg-lock'), false);
  assert.equal(h.document.querySelector('[data-sg-sheet-open]').getAttribute('aria-expanded'), 'false');
  assert.equal(h.entries.length, 1);
});

test('cross-page fragment survives fetch and scrolls to its target', async () => {
  const h = setup(); h.click('/b.html#section'); await h.respond();
  assert.equal(h.location.hash, '#section');
  assert.equal(h.positioned, '#section');
});

test('repeated clicks reuse the pending request instead of restarting it', async () => {
  const h = setup(); h.click('/b.html'); h.click('/b.html'); h.click('/b.html');
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].signal.aborted, false);
  await h.respond();
  assert.equal(h.document.querySelector('#sg-main').path, '/b.html');
});

test('only the most recent navigation can replace the page', async () => {
  const h = setup(); h.click('/b.html'); const first = h.requests[0];
  h.click('/c.html'); await h.respond(); await h.respond(first);
  assert.equal(first.signal.aborted, true);
  assert.equal(h.document.querySelector('#sg-main').path, '/c.html');
  assert.equal(h.assigned.length, 0);
});

test('selecting the displayed page cancels a pending destination', async () => {
  const h = setup(); h.click('/b.html'); h.click('/a.html'); await h.respond();
  assert.equal(h.document.querySelector('#sg-main').path, '/a.html');
  assert.equal(h.document.documentElement.classList.contains('sg-navigating'), false);
  assert.equal(h.assigned.length, 0);
});

test('failed requests fall back to full navigation and release busy state', async () => {
  const h = setup(); h.click('/b.html'); await h.respond(undefined, { status: 500 });
  assert.deepEqual(h.assigned, ['https://theme.test/b.html']);
  assert.equal(h.document.querySelector('#sg-main').hasAttribute('aria-busy'), false);
  assert.equal(h.timers.size, 0);
});

test('timeout falls back to full navigation', async () => {
  const h = setup(); h.click('/b.html'); [...h.timers.values()][0].fn(); await h.settle();
  assert.deepEqual(h.assigned, ['https://theme.test/b.html']);
  assert.equal(h.timers.size, 0);
});

test('modified clicks and external links retain native navigation', () => {
  const h = setup();
  assert.equal(h.click('/b.html', { ctrlKey: true }).defaultPrevented, false);
  assert.equal(h.click('/b.html', { button: 1 }).defaultPrevented, false);
  assert.equal(h.click('https://other.test/').defaultPrevented, false);
  assert.equal(h.requests.length, 0);
});

const uiBundle = (await build({
  stdin: {
    contents: `export { initNav, initNavMore, closeNavigationUI } from './navigation-ui'; export { disposePage } from './lifecycle';`,
    resolveDir: fileURLToPath(new URL('../src/scripts/modules/', import.meta.url)), loader: 'ts',
  },
  bundle: true, write: false, format: 'iife', globalName: 'ui', platform: 'browser',
})).outputFiles[0].text;

function setupUI(y = 0) {
  const document = new EventTarget(), window = new EventTarget(), desktop = new EventTarget();
  const frames = new Map(), closed = [];
  let sequence = 0, hovered = null;
  const elements = [];
  class Element extends EventTarget {
    attrs = new Map(); classes = new Set(); open = false; isConnected = true; focusCount = 0;
    parent = null; child = null;
    constructor() { super(); elements.push(this); }
    get relatedTarget() { return document.activeElement instanceof Element ? document.activeElement : null; }
    closest(selector) { return selector === '[data-sg-nav-group]' ? (this.attrs.has('data-sg-nav-group') ? this : this.parent?.closest(selector) ?? null) : null; }
    matches(selector) { return selector === ':hover' && (hovered === this || hovered?.parent === this); }
    contains(node) { return node === this || node === this.child || node === this.parent?.child; }
    querySelector(selector) { return selector === 'button' || selector === '.sg-nav-group-btn' ? this.child : null; }

    classList = {
      add: (...names) => names.forEach(name => this.classes.add(name)),
      remove: (...names) => names.forEach(name => this.classes.delete(name)),
      contains: name => this.classes.has(name),
      toggle: (name, force = !this.classes.has(name)) => { if (force) this.classes.add(name); else this.classes.delete(name); return force; },
    };
    getAttribute(name) { return this.attrs.get(name) ?? null; }
    setAttribute(name, value) { this.attrs.set(name, String(value)); }
    removeAttribute(name) { this.attrs.delete(name); }
    hasAttribute(name) { return this.attrs.has(name); }
    toggleAttribute(name, force = !this.attrs.has(name)) { if (force) this.attrs.set(name, ''); else this.attrs.delete(name); return force; }
    get inert() { return this.hasAttribute('inert'); }
    set inert(value) { this.toggleAttribute('inert', value); }
    get hidden() { return this.hasAttribute('hidden'); }
    set hidden(value) { this.toggleAttribute('hidden', value); }
    focus() { const previous = document.activeElement; this.focusCount++; if (previous === this) return; if (previous instanceof Element) previous.dispatchEvent(Object.assign(new Event('focusout'), { relatedTarget: this })); document.activeElement = this; this.dispatchEvent(new Event('focusin')); this.closest('[data-sg-nav-group]')?.dispatchEvent(new Event('focusin')); }
    showModal() { assert.equal(this.inert, false, 'Remove the drawer inert state before showModal'); this.open = true; }
    close() { this.open = false; closed.push(() => this.dispatchEvent(new Event('close'))); }
    querySelector(selector) { return selector === '.sg-nav-group-btn' || selector === 'button' ? this.child : null; }
  }
  const nav = new Element(), sheet = new Element(), opener = new Element(), closer = new Element(), pageName = new Element();
  const group = new Element(), groupButton = new Element(), groupMenu = new Element();
  group.setAttribute('data-sg-nav-group', ''); groupButton.setAttribute('aria-expanded', 'false');
  group.child = groupButton; groupButton.parent = group; groupMenu.parent = group;
  const nodes = new Map([
    ['[data-sg-nav]', nav], ['[data-sg-sheet]', sheet], ['[data-sg-sheet-open]', opener],
    ['[data-sg-sheet-close]', closer], ['[data-sg-nav-page]', pageName],
    ['[data-sg-nav-group]', group],
  ]);
  document.documentElement = new Element();
  document.activeElement = opener;
  document.title = 'Test page - Test site';
  document.querySelector = selector => nodes.get(selector) ?? null;
  document.querySelectorAll = selector => selector === '[data-sg-nav-group]' ? [group]
    : nodes.has(selector) ? [nodes.get(selector)] : [];
  sheet.inert = true; pageName.hidden = true;
  opener.setAttribute('aria-expanded', 'false');
  nav.classList.add('is-hidden');
  desktop.matches = false;
  const hoverMedia = { matches: true, addEventListener() {}, removeEventListener() {} };
  window.scrollY = y;
  window.matchMedia = query => query.includes('hover') ? hoverMedia : desktop;
  document.addEventListener('click', event => {
    for (const el of elements) if (el.contains(event.target)) el.dispatchEvent(new Event('click'));
  });
  const pageListeners = [];
  const rememberPageEvent = target => {
    const add = target.addEventListener.bind(target);
    target.addEventListener = (type, handler, options) => {
      const result = add(type, handler, options);
      pageListeners.push({ target, type, handler });
      return result;
    };
  };
  [document, window, nav, sheet, opener, closer, group, groupButton].forEach(rememberPageEvent);
  const context = vm.createContext({
    document, window, HTMLElement: Element, Element, Node: Element, HTMLDialogElement: Element, AbortController,
    requestAnimationFrame(fn) { const id = ++sequence; frames.set(id, fn); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
  });
  vm.runInContext(uiBundle, context);
  context.ui.initNav();
  context.ui.initNavMore();
  const flush = () => { for (const [id, fn] of [...frames]) { frames.delete(id); fn(0); } };
  return {
    nav, sheet, opener, closer, pageName, document, desktop,
    click(node) {
      node.dispatchEvent(new Event('click'));
      document.dispatchEvent(Object.assign(new Event('click'), { detail: 0, pointerType: '' }));
    },
    scroll(value, immediate = true) { window.scrollY = value; window.dispatchEvent(new Event('scroll')); if (immediate) flush(); },
    flush, flushClose() { closed.splice(0).forEach(fn => fn()); },
    hoverGroup() { hovered = group; group.dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'mouse' })); },
    leaveGroup() { hovered = null; group.dispatchEvent(new Event('pointerleave')); },
    group, groupButton, groupListeners: pageListeners.filter(item => item.target === group).map(item => item.type),
    dispose: context.ui.disposePage, get frameCount() { return frames.size; },
    key(value) { document.dispatchEvent(Object.assign(new Event('keydown'), { key: value })); },
  };
}

test('desktop disclosure synchronizes hover, focus, Escape, submenu focus and click state', () => {
  const h = setupUI();
  const button = h.groupButton;
  h.hoverGroup();
  assert.deepEqual(h.groupListeners, ['pointerenter', 'pointerleave', 'focusin', 'focusout']);
  assert.equal(h.group.classList.contains('is-open'), true);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  h.leaveGroup();
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  h.groupButton.focus();
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  h.key('Escape');
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  h.click(button);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  h.click(button);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  h.dispose();
});

test('navigation initializes restored scroll position without replacing links with a page name', () => {
  for (const y of [0, 16, 240]) {
    const h = setupUI(y);
    assert.equal(h.nav.classList.contains('is-hidden'), false);
    assert.equal(h.nav.classList.contains('is-scrolled'), y > 16);
    assert.equal(h.pageName.hidden, true);
    assert.equal(h.sheet.inert, true);
    h.dispose();
  }
});

test('ordinary down/up scrolling never hides links and resets at sixteen pixels', () => {
  const h = setupUI();
  for (const y of [240, 800, 400, 16, 15, 0]) {
    h.scroll(y);
    assert.equal(h.nav.classList.contains('is-hidden'), false, `Links must remain available at ${y}px`);
    assert.equal(h.nav.classList.contains('is-scrolled'), y > 16);
    assert.equal(h.pageName.hidden, true);
  }
  h.scroll(300, false); h.scroll(500, false);
  assert.equal(h.frameCount, 1, 'Scroll updates must be coalesced');
  h.dispose(); h.flush();
  assert.equal(h.frameCount, 0, 'Disposal cancels pending page frames');
});

test('drawer close and immediate reopen ignore delayed close events', () => {
  const h = setupUI();
  h.click(h.opener);
  assert.equal(h.sheet.open, true); assert.equal(h.sheet.inert, false);
  assert.equal(h.opener.getAttribute('aria-expanded'), 'true');
  h.click(h.closer);
  assert.equal(h.sheet.open, false); assert.equal(h.sheet.inert, true);
  assert.equal(h.document.documentElement.classList.contains('sg-lock'), false);
  assert.equal(h.document.activeElement, h.opener);
  assert.equal(h.opener.focusCount, 1);
  h.click(h.opener); h.flushClose();
  assert.equal(h.sheet.open, true); assert.equal(h.sheet.inert, false);
  assert.equal(h.opener.getAttribute('aria-expanded'), 'true');
  assert.equal(h.document.documentElement.classList.contains('sg-lock'), true);
  h.dispose();
});

test('cancel, backdrop, desktop and page disposal all restore the closed drawer contract', () => {
  for (const reason of ['cancel', 'backdrop', 'desktop', 'dispose']) {
    const h = setupUI(); h.click(h.opener);
    if (reason === 'cancel') h.sheet.dispatchEvent(new Event('cancel', { cancelable: true }));
    if (reason === 'backdrop') h.click(h.sheet);
    if (reason === 'desktop') { h.desktop.matches = true; h.desktop.dispatchEvent(new Event('change')); }
    if (reason === 'dispose') { h.opener.isConnected = false; h.dispose(); }
    h.flushClose();
    assert.equal(h.sheet.open, false, reason);
    assert.equal(h.sheet.inert, true, reason);
    assert.equal(h.opener.getAttribute('aria-expanded'), 'false', reason);
    assert.equal(h.document.documentElement.classList.contains('sg-lock'), false, reason);
    if (reason === 'dispose') {
      assert.equal(h.opener.focusCount, 0, 'A detached opener must not receive focus');
      h.click(h.opener);
      assert.equal(h.sheet.open, false, 'Disposed listeners cannot reopen the sheet');
    } else h.dispose();
  }
});

// Render the actual navigation template against read-only CMS rows, not a copied menu.
const php = process.env.PHP_BINARY || (existsSync('D:/php82/php.exe') ? 'D:/php82/php.exe' : 'php');
const renderNav = async (pages, active = 'index') => {
  const source = String.raw`
    error_reporting(E_ALL);
    define('__TYPECHO_ROOT_DIR__', $argv[1]);
    require $argv[1] . '/lib/config.php';
    require $argv[1] . '/lib/icons.php';
    $input = json_decode(base64_decode($argv[2]), true, 512, JSON_THROW_ON_ERROR);
    class NavRows {
      private int $index = -1;
      public function __construct(private array $rows) {}
      public function to(&$target): void { $target = $this; }
      public function next(): bool { return ++$this->index < count($this->rows); }
      public function __get($name) { return $this->rows[$this->index][$name] ?? ''; }
      public function permalink(): void { echo $this->url; }
    }
    $view = new class($input) {
      public object $options;
      public string $slug;
      public function __construct(private array $input) {
        $this->slug = $input['active'];
        $this->options = (object) ['siteUrl' => 'https://theme.test/', 'title' => 'Fixture',
          'sgNavTitle' => '', 'sgNavSuffix' => '', 'sgNavAfter' => ''];
      }
      public function is($type): bool { return $type === ($this->slug === 'index' ? 'index' : 'page'); }
      public function widget($name): NavRows { return new NavRows($this->input['pages']); }
      public function need($path): void {}
      public function render(): array {
        ob_start(); require __TYPECHO_ROOT_DIR__ . '/partials/nav.php';
        return ['html' => ob_get_clean(), 'sequence' => $sgNavSeq, 'more' => $sgNavMoreItems];
      }
    };
    sg_context($view);
    echo json_encode($view->render(), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
  `;
  const { stdout, stderr } = await promisify(execFile)(php, ['-r', source, '--',
    fileURLToPath(new URL('../', import.meta.url)), Buffer.from(JSON.stringify({ pages, active })).toString('base64'),
  ], { timeout: 10000, maxBuffer: 1024 * 1024 });
  assert.equal(stderr, '', 'Navigation PHP must not produce warnings');
  return JSON.parse(stdout);
};
const navRow = (cid, slug, parent = 0, template = '') => ({ cid, slug, parent, template, title: slug, url: `https://theme.test/${slug}.html` });
const menuHrefs = html => [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map(match => match[1].replaceAll('&amp;', '&'));
const assertMenus = (html, expected) => {
  const desktop = /<nav\b[^>]*class="sg-nav-links"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1];
  const drawer = /<dialog\b[^>]*data-sg-sheet[\s\S]*?<\/dialog>/.exec(html)?.[0];
  assert.ok(desktop && drawer, 'Both menus must render');
  assert.deepEqual(menuHrefs(desktop).sort(), [...expected].sort(), 'Desktop keeps every intended URL once');
  assert.deepEqual(menuHrefs(drawer).sort(), [...expected].sort(), 'Drawer uses the same complete URL collection');
  assert.match(drawer, /^<dialog\b[^>]*\binert(?:\s|>)/);
  assert.equal((html.match(/data-sg-sheet-open/g) || []).length, 1, 'Only one mobile menu trigger');
  assert.match(html, /<header\b[\s\S]*?data-sg-sheet-open[\s\S]*?<\/header>/);
};

test('real navigation PHP preserves active pages and omits retired pages', async () => {
  const pages = [
    navRow(1, 'archives'), navRow(2, 'knowledge', 0, 'page-timeline.php'), navRow(3, 'photowall'),
    navRow(4, 'projects'), navRow(5, 'about'),
    navRow(16, 'season'), navRow(17, 'old-season', 7, 'page-season.php'),
    navRow(8, 'custom-child', 7), navRow(7, 'custom-parent'), navRow(9, 'custom-grandchild', 8),
    navRow(10, 'tree'), navRow(11, 'visible-orphan', 10),
    navRow(12, 'daily', 7, 'page-notes.php'), navRow(13, 'notes'), navRow(14, 'chatter'), navRow(15, 'moments'),
    ...Array.from({ length: 7 }, (_, i) => navRow(20 + i, `custom-${i}`)),
  ];
  pages.find(page => page.cid === 8).title = '"><script>window.__navXss=1</script>';
  const { html, sequence, more } = await renderNav(pages, 'daily');
  const omitted = new Set([7, 10, 13, 14, 15, 16, 17]);
  assertMenus(html, ['https://theme.test/', ...pages.filter(page => !omitted.has(page.cid)).map(page => page.url)]);
  assert.deepEqual(sequence.filter(item => item.type === 'group').map(item => item.name).sort(), ['custom-parent', '文章', '画廊', '关于'].sort());
  assert.ok(sequence.some(item => item.type === 'link' && item.item.slug === 'projects'));
  assert.ok(!html.includes('百宝箱'));
  assert.deepEqual(sequence.find(item => item.name === 'custom-parent').items.map(item => item.cid), [8, 9, 12], 'The custom group root is the trigger, and descendants stay available');
  assert.ok(more.length > 0, 'Exercise the overflow menu without dropping URLs');
  assert.equal((html.match(/aria-current="page"/g) || []).length, 2, 'Current entry is identified in each menu');
  assert.ok(html.includes('&lt;script&gt;'));
  assert.equal(html.includes('<script>window.__navXss'), false, 'Custom titles must remain escaped text');
});

test('effects library categories stay out of both navigation menus', async () => {
  const exhibition = navRow(50, 'frontend-lab', 0, 'page-effects.php');
  exhibition.slug = 'effects';
  const category = navRow(51, 'effects-buttons', 0, 'page-effects-category.php');
  const text = navRow(52, 'effects-text', 0, 'page-effects-category.php');
  const notes = navRow(53, 'notes');
  const overlappingExhibition = navRow(54, 'effects-ui', 0, 'page-effects.php');
  const overlappingCategory = navRow(55, 'effects-ui-buttons', 0, 'page-effects-category.php');
  const pages = [exhibition, category, text, notes, overlappingExhibition, overlappingCategory];
  const expected = ['https://theme.test/', exhibition.url, notes.url, overlappingExhibition.url];
  for (const active of [exhibition.slug, category.slug, overlappingExhibition.slug, overlappingCategory.slug]) {
    const { html, sequence } = await renderNav(pages, active);
    assertMenus(html, expected);
    assert.ok(!html.includes(category.url) && !html.includes(text.url) && !html.includes(overlappingCategory.url));
    assert.deepEqual(sequence.flatMap(item => item.type === 'group' ? item.items.map(page => page.cid) : []), [53]);
    assert.equal((html.match(/aria-current="page"/g) || []).length, active === category.slug || active === overlappingCategory.slug ? 0 : 2);
  }
});

test('top-level and legacy child effect categories stay out of a nested exhibition group', async () => {
  const parent = navRow(49, 'toolbox');
  const exhibition = navRow(50, 'effects', 49, 'page-effects.php');
  const buttons = navRow(51, 'effects-buttons', 0, 'page-effects-category.php');
  const text = navRow(52, 'effects-text', 0, 'page-effects-category.php');
  const legacyCategory = navRow(56, 'legacy-buttons', 50, 'page-effects-category.php');
  const notes = navRow(53, 'notes');
  const { html, sequence } = await renderNav([parent, exhibition, buttons, text, legacyCategory, notes], buttons.slug);
  assertMenus(html, ['https://theme.test/', exhibition.url, notes.url]);
  assert.deepEqual(sequence.find(item => item.name === parent.title).items.map(item => item.cid), [50]);
  assert.ok(!html.includes(buttons.url) && !html.includes(text.url) && !html.includes(legacyCategory.url));
  assert.equal((html.match(/aria-current="page"/g) || []).length, 0, 'Hidden categories do not create current-page menu markers');
});

test('real navigation PHP keeps exactly one legacy notes fallback', async () => {
  const pages = [navRow(1, 'chatter'), navRow(2, 'moments'), navRow(3, 'about')];
  const { html } = await renderNav(pages, 'moments');
  assertMenus(html, ['https://theme.test/', pages[0].url, pages[2].url]);
  assert.equal((html.match(/aria-current="page"/g) || []).length, 2);
});

test('free AI uses its published title and permalink as a direct link with a custom slug', async () => {
  const page = { ...navRow(1, 'ai-guide', 0, 'page-free-ai.php'), title: '我的 AI 清单' };
  const notes = navRow(2, 'notes');
  const { html, sequence } = await renderNav([page, notes], page.slug);
  assertMenus(html, ['https://theme.test/', page.url, notes.url]);
  assert.deepEqual(sequence[0], { type: 'link', item: page });
  assert.ok(!html.includes('百宝箱'));
  assert.equal(html.split(page.title).length - 1, 2);
  assert.equal((html.match(/aria-current="page" href="https:\/\/theme\.test\/ai-guide\.html"/g) || []).length, 2);
});

test('tool pages stay in page order without inventing a toolbox or a missing free AI entry', async () => {
  const tools = ['nav', 'projects', 'music', 'overview', 'ai-daily'].map((slug, index) => navRow(index + 1, slug));
  const notes = navRow(6, 'notes');
  const { html, sequence } = await renderNav([...tools, notes]);
  assertMenus(html, ['https://theme.test/', ...tools.map(page => page.url), notes.url]);
  assert.deepEqual(sequence.filter(entry => entry.type === 'link').map(entry => entry.item.slug), tools.map(page => page.slug));
  assert.ok(!html.includes('百宝箱'));
});

test('only the chosen parent groups free AI, including when the parent is called 百宝箱', async () => {
  const page = navRow(1, 'free-ai', 2, 'page-free-ai.php');
  const notes = navRow(3, 'notes');
  const sibling = navRow(4, 'projects');
  for (const title of ['百宝箱', '我的工具']) {
    const parent = { ...navRow(2, 'tools'), title };
    const { html, sequence } = await renderNav([page, parent, notes, sibling], page.slug);
    assertMenus(html, ['https://theme.test/', page.url, notes.url, sibling.url]);
    assert.deepEqual(sequence.find(entry => entry.name === title)?.items, [page]);
    assert.ok(sequence.some(entry => entry.type === 'link' && entry.item.slug === sibling.slug));
    assert.equal(html.split(title).length - 1, 2);
    assert.equal((html.match(/aria-current="page"/g) || []).length, 2);
  }
  const { html, sequence } = await renderNav([page, notes]);
  assertMenus(html, ['https://theme.test/', page.url, notes.url]);
  assert.deepEqual(sequence[0], { type: 'link', item: page });
  assert.ok(!html.includes('百宝箱'));
});

test('top-level free AI follows other direct links into More when the navigation is full', async () => {
  const pages = [navRow(1, 'notes'), ...Array.from({ length: 6 }, (_, index) => navRow(2 + index, `custom-${index}`))];
  const page = navRow(8, 'free-ai');
  const { html, more } = await renderNav([...pages, page], page.slug);
  assertMenus(html, ['https://theme.test/', ...pages.map(entry => entry.url), page.url]);
  assert.deepEqual(more, [page]);
  assert.ok(!html.includes('百宝箱'));
  assert.equal((html.match(/aria-current="page"/g) || []).length, 2);
});
