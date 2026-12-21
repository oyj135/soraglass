import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const home = read('src/styles/home.css');
const overview = read('src/scripts/modules/overview-charts.ts');
const season = read('src/scripts/modules/time-model-chart.ts');
const pages = read('src/styles/components/pages.css');

const rule = (source, selector) => {
  const escaped = selector.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&');
  const match = source.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 's'));
  assert.ok(match, `Missing style rule: ${selector}`);
  return match[1];
};

const homeBar = rule(home, '.sg-hinfo-bar-fill');
assert.match(homeBar, /--sg-accent-2/);
assert.match(homeBar, /border-radius:\s*\.45rem\s+\.45rem\s+0\s+0/);
assert.match(rule(home, '.sg-hinfo-bars'), /border-bottom:\s*1px solid var\(--sg-line\)/);

assert.match(overview, /barBorderRadius/);
assert.match(overview, /barBorderRadius:\s*\[0,\s*8,\s*8,\s*0\]/);
assert.match(overview, /--sg-accent-2/);
assert.match(overview, /const colors = \(\): string\[\] => \[token\('--sg-accent-deep'/);
assert.match(overview, /showBackground:\s*true/);
assert.match(rule(pages, '.sg-overview-share-list li'), /--sg-overview-series-color:\s*var\(--sg-accent-deep\)/);

assert.match(season, /barBorderRadius/);
assert.match(season, /--sg-accent-2/);
assert.doesNotMatch(season, /symbol:\s*'pin'/);
assert.doesNotMatch(season, /markPoint:/);
assert.match(pages, /\.sg-time-model-chart\s*\{[^}]*background:\s*var\(--sg-card\)/s);

assert.doesNotMatch(read('partials/views/overview.php'), /<summary>查看每日访问明细<\/summary>/);
assert.doesNotMatch(read('partials/views/overview.php'), /查看每日访问明细|sg-overview-daily-data/);
assert.match(rule(read('src/styles/components/article.css'), '.sg-page-head::before'), /content:\s*none/);
assert.match(rule(read('src/styles/gallery.css'), '.sg-curated-meta'), /background:\s*transparent/);
assert.match(rule(read('src/styles/gallery.css'), '.sg-curated-meta'), /box-shadow:\s*none/);
console.log('UI cleanup contract: PASS');
