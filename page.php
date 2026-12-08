<?php
/**
 * 独立页模板（所有页面的默认落点）。
 *
 * 两个职责：
 * 1. 白名单分发：缩略名命中 archives / categories / label / overview 时，直接渲染对应视图；
 *    视图文件位于 partials/views/。Typecho 只按 contents.template 选模板文件，
 *    page-{slug}.php 不会自动生效；放在这里就不需要去后台逐个选模板。
 * 2. 兜底：其余页面仍按「封面 + 正文 + 目录」渲染。
 *
 * 想关掉分发，在页面自定义字段里加 view=default 即可。
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

if (!defined('SG_ROOT')) {
    require_once __DIR__ . '/functions.php';
}
$this->need('header.php');

$sgHome = rtrim((string) $this->options->siteUrl, '/') . '/';
$sgLead = sg_field($this, 'description', '');

$sgViews = ['archives', 'categories', 'label', 'overview'];
$sgView = '';

try {
    $sgSlug = (string) $this->slug;
    if ($sgSlug !== '' && in_array($sgSlug, $sgViews, true)) {
        $sgView = $sgSlug;
    }
    if ((string) $this->fields->view === 'default') {
        $sgView = '';
    }
} catch (\Throwable $e) {
    $sgView = '';
}

if ($sgView !== '') {
    if ($sgView === 'overview') {
        $this->need('partials/views/overview.php');
    } else {
        $this->need('partials/views/' . $sgView . '.php');
    }
    $this->need('footer.php');
    return;
}
?>
<main id="sg-main" tabindex="-1" class="sg-main sg-article-layout" data-sg-page="page" data-sg-cid="<?php echo (int) $this->cid; ?>">
  <header class="sg-post-banner">
    <h1 class="sg-post-banner-title"><?php echo sg_e(trim((string) $this->title) ?: '未命名页面'); ?></h1>
    <div class="sg-post-banner-meta">
      <div class="sg-post-meta-line">
        <span class="sg-post-meta-item is-updated"><?php echo sg_icon('history'); ?>更新于 <?php $this->date('Y-m-d H:i'); ?></span>
      </div>
    </div>
  </header>
  <section class="sg-post-waves" aria-hidden="true">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 24 150 28" preserveAspectRatio="none" shape-rendering="auto">
      <defs><path id="sg-gentle-wave" d="M -160 44 c 30 0 58 -18 88 -18 s 58 18 88 18 s 58 -18 88 -18 s 58 18 88 18 v 44 h -352 Z"/><linearGradient id="sg-rainbow" x1="0" y1="0" x2="150" y2="0"><stop offset="0" stop-color="#eae5d6"/><stop offset=".5" stop-color="#a8aeb2"/><stop offset="1" stop-color="#eae5d6"/></linearGradient></defs>
      <g class="parallax"><use href="#sg-gentle-wave" x="48" y="0" fill="url(#sg-rainbow)" fill-opacity=".5"/><use href="#sg-gentle-wave" x="48" y="3" fill="url(#sg-rainbow)" fill-opacity=".4"/><use href="#sg-gentle-wave" x="48" y="5" fill="url(#sg-rainbow)" fill-opacity=".5"/><use href="#sg-gentle-wave" x="48" y="7" fill="url(#sg-rainbow)" fill-opacity=".65"/></g>
    </svg>
  </section>
  <article class="sg-glass sg-article sg-reading-surface">
    <div class="sg-article-body">
      <?php if ($sgLead !== '') : ?><p class="sg-lead"><?php echo sg_e($sgLead); ?></p><?php endif; ?>
      <div class="sg-prose" data-sg-article><?php $this->content(); ?></div>
    </div>
  </article>
  <aside class="sg-aside">
    <div class="sg-aside-pin" data-sg-aside-pin>
      <?php $this->need('partials/author-card.php'); ?>
      <?php $this->need('partials/toc.php'); ?>
    </div>
  </aside>
</main>
<?php $this->need('footer.php'); ?>
