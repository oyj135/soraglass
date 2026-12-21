<?php
declare(strict_types=1);

define('__TYPECHO_ROOT_DIR__', dirname(__DIR__));
require __DIR__ . '/../lib/config.php';
require __DIR__ . '/../lib/icons.php';
require __DIR__ . '/../lib/search.php';

$base = $argv[1];
parse_str((string) parse_url($argv[2] ?? '/', PHP_URL_QUERY), $fixtureParams);
$longToc = ($fixtureParams['case'] ?? '') === 'toc-keyboard';

final class InteractionPages
{
    private int $index = -1;
    private array $pages = [
        ['cid' => 1, 'slug' => 'reading', 'title' => '阅读', 'template' => '', 'parent' => 0],
        ['cid' => 2, 'slug' => 'time', 'title' => '时光机', 'template' => 'page-time.php', 'parent' => 1],
        ['cid' => 3, 'slug' => 'archives', 'title' => '文章归档', 'template' => 'page.php', 'parent' => 1],
        ['cid' => 4, 'slug' => 'music', 'title' => '音乐', 'template' => 'page-music.php', 'parent' => 0],
    ];
    public function __get(string $name): mixed { return $this->pages[$this->index][$name] ?? null; }
    public function next(): bool { return ++$this->index < count($this->pages); }
    public function permalink(): void { echo '/' . $this->slug . '/'; }
    public function to(mixed &$target): void { $target = $this; }
}

$view = new class($base) {
    public object $options;
    public string $slug = 'music';
    public function __construct(string $base)
    {
        $this->options = new class($base) {
            public string $title = '交互测试';
            public string $siteUrl;
            public string $index;
            public function __construct(string $base) { $this->siteUrl = $base; $this->index = $base . '/'; }
            public function __get(string $name): mixed { return null; }
        };
    }
    public function is(string $type): bool { return $type === 'page'; }
    public function widget(string $name): InteractionPages { return new InteractionPages(); }
    public function need(string $template): void { require __DIR__ . '/../' . $template; }
};
sg_context($view);
?><!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>前端交互专项</title><link rel="stylesheet" href="/theme.css" data-sg-style>
<style>
body { background:#66797b; }
.interaction-section { max-width:1100px; margin:4rem auto; padding:2rem; }
.interaction-heading { min-height:420px; }
.interaction-toc { position:fixed; right:12px; top:90px; width:240px; z-index:20; }
.sg-time-year { min-height:650px; }
@media(max-width:1023.98px) { .interaction-toc { position:static; width:auto; } }
</style></head><body class="sg-body">
<?php $view->need('partials/nav.php'); ?>
<main id="sg-main" class="sg-main" tabindex="-1">
  <section class="sg-front" data-sg-front style="min-height:500px">
    <div class="sg-front-inner"><h1 class="sg-front-title">交互测试</h1>
      <p class="sg-front-sub" data-sg-typewriter='{"lines":["字🌙🏳️‍🌈"],"speed":35,"hold":500,"erase":25,"loop":true}'>字🌙🏳️‍🌈</p>
    </div>
  </section>
  <section class="interaction-section sg-reading-layout">
    <article class="sg-prose" data-sg-article>
      <h2 id="chapter-one">第一章</h2><p class="interaction-heading">第一章内容。</p>
      <h3 id="chapter-one-child">第一章细节</h3><p class="interaction-heading">子章节内容。</p>
      <h2 id="chapter-two">第二章</h2><p class="interaction-heading">第二章内容。</p>
      <h3 id="chapter-two-child">第二章细节</h3><p class="interaction-heading">第二节内容。</p>
      <?php if ($longToc): for ($chapter = 1; $chapter <= 36; $chapter++): ?>
      <h2 id="extra-chapter-<?php echo $chapter; ?>">附加章节 <?php echo $chapter; ?></h2>
      <p class="interaction-heading">长目录键盘检查。</p>
      <h3 id="extra-child-<?php echo $chapter; ?>">附加小节 <?php echo $chapter; ?></h3>
      <p class="interaction-heading">小节内容。</p>
      <?php endfor; endif; ?>
      <pre id="long-code"><code class="language-text"><?php echo sg_e(implode(PHP_EOL, array_map(static fn (int $n): string => 'const line' . $n . ' = ' . $n . ';', range(1, 40)))); ?></code></pre>
      <pre id="short-code"><code class="language-text">short code</code></pre>
    </article>
    <aside class="interaction-toc"><?php $view->need('partials/toc.php'); ?></aside>
  </section>
  <section class="interaction-section" id="time-section">
    <div class="sg-time-yearpills" style="max-width:380px"><?php for ($year=2026; $year>=2017; $year--) : ?>
      <button class="sg-time-yearpill" type="button" data-sg-time-pill="<?php echo $year; ?>" aria-pressed="<?php echo $year===2026 ? 'true' : 'false'; ?>"><span class="sg-time-yearpill-year"><?php echo $year; ?></span><span class="sg-time-yearpill-count">12</span></button>
    <?php endfor; ?></div>
    <?php for ($year=2026; $year>=2017; $year--) : ?>
    <section class="sg-time-year" data-sg-time-year="<?php echo $year; ?>">
      <h2><?php echo $year; ?></h2>
      <ol class="sg-time"><li class="sg-time-item"><p class="sg-time-when">12 月 21 日</p><div class="sg-time-card"><p><a href="#time-section">这一年的记录</a></p></div></li></ol>
    </section>
    <?php endfor; ?>
  </section>
  <section class="interaction-section" data-sg-gallery>
    <a class="sg-curated-album" href="#album" style="max-width:400px">
      <div class="sg-curated-image"><div class="sg-album-stack"><div class="sg-album-front"><img src="/cover.svg" alt="相册封面"></div></div></div>
      <div class="sg-curated-meta"><h2>山水相册</h2><p>沿着水面记录每一天。</p></div>
    </a>
  </section>
  <section class="interaction-section" data-sg-music-side>
    <div class="sg-mtab-group" role="tablist" aria-label="歌词与歌单">
      <button class="sg-mtab is-active" id="lyrics-tab" role="tab" type="button" data-sg-music-tab="lyrics" aria-controls="lyrics-panel" aria-selected="true">歌词</button>
      <button class="sg-mtab" id="playlist-tab" role="tab" type="button" data-sg-music-tab="playlist" aria-controls="playlist-panel" aria-selected="false" tabindex="-1">歌单</button>
    </div>
    <div id="lyrics-panel" data-sg-music-panel="lyrics" role="tabpanel" aria-labelledby="lyrics-tab">当前歌词</div>
    <div id="playlist-panel" data-sg-music-panel="playlist" role="tabpanel" aria-labelledby="playlist-tab" hidden>当前歌单</div>
  </section>
</main>
<script type="application/json" data-sg-config>{}</script><script type="module" src="/entry.js"></script>
</body></html>
