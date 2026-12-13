<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;
require_once SG_ROOT . '/lib/archives.php';

$sgError = false;
try {
    ['years' => $sgYears, 'selected' => $sgSelected, 'months' => $sgMonths] = sg_archives_index($this, $_GET['sg_year'] ?? null);
} catch (\Throwable $error) {
    $sgError = true;
    $sgYears = [];
}
$sgTotal = array_sum(array_column($sgYears, 'count'));
$sgPageUrl = (string) $this->permalink;
$sgYearUrl = $sgPageUrl . (str_contains($sgPageUrl, '?') ? '&' : '?') . 'sg_year=';
$sgHead = [
    'title' => trim(htmlspecialchars_decode((string) $this->title, ENT_QUOTES)) ?: '文章归档',
    'sub' => $sgError ? '' : ($sgTotal ? '共 ' . $sgTotal . ' 篇记录' : '还没有文章'),
    'center' => true,
];
?>
<main id="sg-main" tabindex="-1" class="sg-main sg-main--pad sg-main--narrow" data-sg-page="archives">
  <?php sg_page_head($sgHead); ?>
  <?php if (!$sgYears) : ?>
  <div class="sg-glass sg-notfound">
    <?php if ($sgError) : ?>
    <h2>归档暂时无法加载</h2>
    <p>请稍后再试。</p>
    <a class="sg-btn sg-btn--ghost" href="<?php echo sg_e($sgPageUrl); ?>" data-no-navigation>重新加载</a>
    <?php else : ?>
    <span class="sg-notfound-code">0</span>
    <h2>还没有可归档的内容</h2>
    <p>发布第一篇文章后，这里会自动按年月排好。</p>
    <div class="sg-notfound-actions">
      <a class="sg-btn sg-btn--ghost" href="<?php echo sg_e(rtrim((string) $this->options->siteUrl, '/')); ?>/"><?php echo sg_icon_color('arrow-left'); ?>回到首页</a>
    </div>
    <?php endif; ?>
  </div>
  <?php else : ?>
  <div class="sg-archives">
    <nav class="sg-archives-years" aria-label="选择归档年份">
      <?php foreach ($sgYears as $sgYear => $sgInfo) : ?>
      <a href="<?php echo sg_e($sgYearUrl . $sgYear); ?>"<?php if ($sgYear === $sgSelected) echo ' aria-current="page"'; ?>
         aria-label="<?php echo $sgYear; ?> 年，<?php echo $sgInfo['count']; ?> 篇">
        <span><?php echo $sgYear; ?></span><small><?php echo $sgInfo['count']; ?> 篇</small>
      </a>
      <?php endforeach; ?>
    </nav>
    <div class="sg-archives-volume">
      <?php $sgNote = trim(sg_field($this, 'archiveNote' . $sgSelected)); ?>
      <?php if ($sgNote !== '') : ?><p class="sg-archives-note"><?php echo sg_e($sgNote); ?></p><?php endif; ?>
      <?php foreach ($sgMonths as $sgMonth => $sgMonthData) : ?>
      <?php $sgAnchor = 'sg-month-' . $sgSelected . '-' . $sgMonth; ?>
      <section class="sg-archives-month" id="<?php echo sg_e($sgAnchor); ?>">
        <h2>
          <a href="<?php echo sg_e($sgYearUrl . $sgSelected . '#' . $sgAnchor); ?>" aria-label="<?php echo $sgSelected; ?> 年 <?php echo (int) $sgMonth; ?> 月"><?php echo (int) $sgMonth; ?> 月</a>
          <small><?php echo $sgMonthData['count']; ?> 篇</small>
        </h2>
        <?php foreach ($sgMonthData['days'] as $sgDay => $sgDayPosts) : ?>
        <div class="sg-archives-day">
          <time datetime="<?php echo sg_e("$sgSelected-$sgMonth-$sgDay"); ?>"><?php echo sg_e($sgDay); ?> 日</time>
          <div>
            <?php foreach (sg_archives_day($sgDayPosts) as $sgEntry) : ?>
            <?php if ($sgEntry['series'] !== null) : ?>
            <h3 class="sg-archives-series"><?php echo sg_e($sgEntry['series']); ?></h3>
            <?php endif; ?>
            <?php foreach ($sgEntry['posts'] as $sgItem) : ?>
            <?php if ($sgEntry['series'] !== null) : ?>
            <a class="sg-archives-post" href="<?php echo sg_e($sgItem['url']); ?>" aria-label="<?php echo sg_e($sgItem['title']); ?>">
              <span><?php echo sg_e($sgItem['number']); ?></span><?php echo sg_e($sgItem['chapter']); ?>
            </a>
            <?php else : ?>
            <a class="sg-archives-post" href="<?php echo sg_e($sgItem['url']); ?>"><?php echo sg_e($sgItem['title']); ?></a>
            <?php endif; ?>
            <?php endforeach; ?>
            <?php endforeach; ?>
          </div>
        </div>
        <?php endforeach; ?>
      </section>
      <?php endforeach; ?>
    </div>
  </div>
  <?php endif; ?>
</main>
