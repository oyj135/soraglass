<?php
/** 小站总览视图片段；由默认独立页或 page-overview.php 外层模板加载。 */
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
    <article class="sg-overview-kpi"><span>已发布文章</span><strong><?php echo number_format($sgOverview['posts']); ?></strong><small>文章总量</small></article>
    <article class="sg-overview-kpi"><span>累计阅读</span><strong><?php echo number_format($sgOverview['views']); ?></strong><small>文章阅读字段</small></article>
    <article class="sg-overview-kpi"><span>文字总量</span><strong><?php echo sg_e(sg_words_format($sgOverview['words'])); ?></strong><small>已发布文章正文</small></article>
    <article class="sg-overview-kpi"><span>获准评论</span><strong><?php echo number_format($sgOverview['comments']); ?></strong><small>审核通过</small></article>
  </section>

  <section class="sg-overview-grid" aria-label="小站数据图表">
    <article class="sg-overview-card sg-overview-card--wide" data-sg-overview-chart="published">
      <header><div><p class="sg-overview-kicker">WRITING RHYTHM</p><h2>创作趋势</h2></div><span>近 <?php echo $sgOverviewDays; ?> 天 · 每日发布量</span></header>
      <figure class="sg-overview-figure"><div class="sg-overview-chart" role="img" aria-label="近 <?php echo $sgOverviewDays; ?> 天每日文章发布数量图表，明细可展开查看"></div><figcaption>按文章发布时间统计 · 数据来自已发布文章</figcaption></figure>
      <details class="sg-overview-details" open><summary>查看每日发布数据</summary>
        <div class="sg-overview-table-wrap" tabindex="0" role="region" aria-label="每日文章发布数明细">
          <table><caption>每日发布文章数（近 <?php echo $sgOverviewDays; ?> 天）</caption><thead><tr><th scope="col">日期</th><th scope="col">文章数</th></tr></thead><tbody>
          <?php foreach ($sgOverview['labels'] as $sgIndex => $sgLabel) : ?><tr><th scope="row"><?php echo sg_e($sgLabel); ?></th><td><?php echo (int) $sgOverview['published'][$sgIndex]; ?></td></tr><?php endforeach; ?>
          </tbody></table>
        </div>
      </details>
    </article>
    <article class="sg-overview-card" data-sg-overview-chart="categories">
      <header><div><p class="sg-overview-kicker">CONTENT MAP</p><h2>内容结构</h2></div><span><?php echo number_format($sgOverview['posts']); ?> 篇文章</span></header>
      <figure class="sg-overview-figure"><?php if ($sgOverview['categories']) : ?><div class="sg-overview-chart sg-overview-chart--donut" role="img" aria-label="文章分类占比图表，明细可展开查看"></div><?php else : ?><p class="sg-overview-chart-empty">暂无分类数据</p><?php endif; ?><figcaption>按分类统计文章数量与占比</figcaption></figure>
      <details class="sg-overview-details" open><summary>查看分类明细</summary>
        <?php if ($sgOverview['categories']) : ?><ul class="sg-overview-category-list"><?php foreach ($sgOverview['categories'] as $sgCategory) : ?><li><span><?php echo sg_e($sgCategory['name']); ?></span><b><?php echo (int) $sgCategory['count']; ?></b></li><?php endforeach; ?></ul><?php else : ?><p class="sg-overview-empty">暂无分类统计。</p><?php endif; ?>
      </details>
    </article>
    <article class="sg-overview-card sg-overview-card--wide" data-sg-overview-chart="top-posts">
      <header><div><p class="sg-overview-kicker">MOST READ</p><h2>热门文章</h2></div><span>累计阅读量 TOP <?php echo count($sgOverview['topPosts']); ?></span></header>
      <figure class="sg-overview-figure"><?php if ($sgOverview['topPosts']) : ?><div class="sg-overview-chart sg-overview-chart--ranking" role="img" aria-label="热门文章累计阅读量排名图表，标题及链接可展开查看"></div><?php else : ?><p class="sg-overview-chart-empty">暂无热门文章数据</p><?php endif; ?><figcaption>按文章累计阅读数字段排序 · 非访客实时流量</figcaption></figure>
      <details class="sg-overview-details" open><summary>查看文章标题与阅读量</summary>
        <?php if ($sgOverview['topPosts']) : ?>
        <div class="sg-overview-table-wrap" tabindex="0" role="region" aria-label="热门文章阅读量明细">
          <table><thead><tr><th scope="col">文章</th><th scope="col">阅读量</th></tr></thead><tbody>
          <?php foreach ($sgOverview['topPosts'] as $sgPost) : ?><tr><th scope="row"><a href="<?php echo sg_e($sgPost['url']); ?>"><?php echo sg_e($sgPost['title']); ?></a></th><td><?php echo number_format($sgPost['views']); ?></td></tr><?php endforeach; ?>
          </tbody></table>
        </div>
        <?php else : ?><p class="sg-overview-empty">暂无文章数据。</p><?php endif; ?>
      </details>
    </article>
  </section>
  <p class="sg-overview-footnote">数据直接读取 Typecho 已发布内容与主题文章阅读数字段；主题目前没有访客访问历史日志，因此不展示虚构的 PV / UV 趋势。</p>
  <?php endif; ?>
</main>
<script type="application/json" data-sg-overview-data><?php echo json_encode([
    'labels' => $sgOverview['labels'], 'published' => $sgOverview['published'], 'categories' => $sgOverview['categories'],
    'topPosts' => array_map(static function (array $post): array { return ['title' => $post['title'], 'views' => $post['views'], 'url' => $post['url']]; }, $sgOverview['topPosts']),
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?></script>
