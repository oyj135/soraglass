<?php
/**
 * 空璃小站数据总览（由 slug=overview 的默认独立页自动分发）。
 * @package custom
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;
if (!defined('SG_ROOT')) require_once __DIR__ . '/functions.php';

$sgOverviewDays = isset($_GET['period']) ? (int) $_GET['period'] : 30;
if (!in_array($sgOverviewDays, [7, 30, 90], true)) $sgOverviewDays = 30;
$sgOverview = sg_overview_data($sgOverviewDays);
$sgHome = rtrim((string) $this->options->siteUrl, '/') . '/';
?>
<main id="sg-main" tabindex="-1" class="sg-main sg-overview" data-sg-page="overview">
  <header class="sg-overview-head">
    <a class="sg-overview-back" href="<?php echo sg_e($sgHome); ?>">← 返回首页</a>
    <p class="sg-overview-eyebrow">SITE ANALYTICS · 空璃小站</p>
    <h1><?php echo sg_e((string) $this->title); ?></h1>
    <p class="sg-overview-intro">从内容、阅读与创作节奏，看看小站一路留下的轨迹。</p>
    <form class="sg-overview-period" method="get" action="<?php echo sg_e((string) $this->permalink); ?>" aria-label="选择统计周期" data-sg-overview-form>
      <label for="sg-overview-period">创作趋势周期</label>
      <select id="sg-overview-period" name="period" data-sg-overview-period>
        <?php foreach ([7 => '近 7 天', 30 => '近 30 天', 90 => '近 90 天'] as $sgDays => $sgLabel) : ?>
        <option value="<?php echo $sgDays; ?>"<?php echo $sgOverviewDays === $sgDays ? ' selected' : ''; ?>><?php echo $sgLabel; ?></option>
        <?php endforeach; ?>
      </select>
      <noscript><button type="submit">更新</button></noscript>
    </form>
  </header>

  <?php if (!$sgOverview['available']) : ?>
  <p class="sg-overview-notice" role="status">暂时无法读取统计数据，请稍后刷新页面。</p>
  <?php else : ?>
  <section class="sg-overview-kpis" aria-label="小站关键数据">
    <article class="sg-overview-kpi"><span>已发布文章</span><strong><?php echo number_format($sgOverview['posts']); ?></strong><small>不含草稿与独立页面</small></article>
    <article class="sg-overview-kpi"><span>累计阅读</span><strong><?php echo number_format($sgOverview['views']); ?></strong><small>来自文章 views 字段</small></article>
    <article class="sg-overview-kpi"><span>文字总量</span><strong><?php echo sg_e(sg_words_format($sgOverview['words'])); ?></strong><small>已发布文章正文</small></article>
    <article class="sg-overview-kpi"><span>获准评论</span><strong><?php echo number_format($sgOverview['comments']); ?></strong><small>已审核通过</small></article>
  </section>

  <section class="sg-overview-grid" aria-label="内容统计图表">
    <article class="sg-overview-card sg-overview-card--wide" data-sg-overview-chart="published">
      <header><div><p class="sg-overview-kicker">WRITING RHYTHM</p><h2>创作节奏</h2></div><span>按日发布文章数</span></header>
      <div class="sg-overview-chart" role="img" aria-label="近 <?php echo $sgOverviewDays; ?> 天每日文章发布数量，详见下方数据表"></div>
      <div class="sg-overview-table-wrap" tabindex="0" role="region" aria-label="每日文章发布数明细">
        <table><caption>每日发布文章数（近 <?php echo $sgOverviewDays; ?> 天）</caption><thead><tr><th scope="col">日期</th><th scope="col">文章数</th></tr></thead><tbody>
        <?php foreach ($sgOverview['labels'] as $sgIndex => $sgLabel) : ?><tr><th scope="row"><?php echo sg_e($sgLabel); ?></th><td><?php echo (int) $sgOverview['published'][$sgIndex]; ?></td></tr><?php endforeach; ?>
        </tbody></table>
      </div>
    </article>
    <article class="sg-overview-card" data-sg-overview-chart="categories">
      <header><div><p class="sg-overview-kicker">CONTENT MAP</p><h2>内容分类</h2></div><span>已发布文章</span></header>
      <div class="sg-overview-chart sg-overview-chart--donut" role="img" aria-label="文章分类分布，详见下方列表"></div>
      <?php if ($sgOverview['categories']) : ?><ul class="sg-overview-category-list"><?php foreach ($sgOverview['categories'] as $sgCategory) : ?><li><span><?php echo sg_e($sgCategory['name']); ?></span><b><?php echo (int) $sgCategory['count']; ?></b></li><?php endforeach; ?></ul><?php else : ?><p class="sg-overview-empty">暂无分类统计。</p><?php endif; ?>
    </article>
  </section>

  <section class="sg-overview-card sg-overview-top" aria-labelledby="sg-overview-top-title">
    <header><div><p class="sg-overview-kicker">MOST READ</p><h2 id="sg-overview-top-title">热门文章</h2></div><span>按累计阅读量排序</span></header>
    <?php if ($sgOverview['topPosts']) : ?>
    <div class="sg-overview-table-wrap" tabindex="0" role="region" aria-labelledby="sg-overview-top-title">
      <table><thead><tr><th scope="col">文章</th><th scope="col">阅读量</th></tr></thead><tbody>
      <?php foreach ($sgOverview['topPosts'] as $sgPost) : ?><tr><th scope="row"><a href="<?php echo sg_e($sgPost['url']); ?>"><?php echo sg_e($sgPost['title']); ?></a></th><td><?php echo number_format($sgPost['views']); ?></td></tr><?php endforeach; ?>
      </tbody></table>
    </div>
    <?php else : ?><p class="sg-overview-empty">暂无文章数据。</p><?php endif; ?>
  </section>
  <p class="sg-overview-footnote">数据直接读取 Typecho 已发布内容与主题文章阅读数字段；主题目前没有访客访问历史日志，因此不展示虚构的 PV / UV 趋势。</p>
  <?php endif; ?>
</main>
<script type="application/json" data-sg-overview-data><?php echo json_encode([
    'labels' => $sgOverview['labels'], 'published' => $sgOverview['published'], 'categories' => $sgOverview['categories'],
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?></script>
