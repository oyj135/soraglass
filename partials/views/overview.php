<?php
/** 小站数据总览；可由默认独立页或 page-overview.php 加载。 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;
if (!defined('SG_ROOT')) require_once dirname(__DIR__, 2) . '/functions.php';

$sgOverviewDays = isset($_GET['period']) ? (int) $_GET['period'] : 30;
if (!in_array($sgOverviewDays, [7, 30, 90], true)) $sgOverviewDays = 30;
$sgOverview = function_exists('sg_overview_data') ? sg_overview_data($sgOverviewDays) : ['available' => false];
$sgAnalytics = function_exists('sg_analytics_data') ? sg_analytics_data($sgOverviewDays) : ['enabled' => false, 'available' => false];
$sgOverview = is_array($sgOverview) ? $sgOverview : ['available' => false];
$sgAnalytics = is_array($sgAnalytics) ? $sgAnalytics : ['enabled' => false, 'available' => false];
$sgOverviewAvailable = !empty($sgOverview['available']);
$sgAnalyticsEnabled = !empty($sgAnalytics['enabled']);
$sgAnalyticsAvailable = $sgAnalyticsEnabled && !empty($sgAnalytics['available']);
$sgTraffic = $sgAnalyticsAvailable && isset($sgAnalytics['traffic']) && is_array($sgAnalytics['traffic']) ? $sgAnalytics['traffic'] : [];
$sgLabels = isset($sgAnalytics['labels']) && is_array($sgAnalytics['labels']) ? $sgAnalytics['labels'] : [];
$sgTrafficHasSamples = false;
$sgDailyUvTotal = 0;
$sgDailyUvHasSamples = false;
$sgVisibleSecondsTotal = 0;
$sgVisibleSamples = 0;
$sgPvSeries = [];
$sgUvSeries = [];
$sgStaySeries = [];
foreach ($sgTraffic as $sgIndex => $sgDay) {
    $sgDay = is_array($sgDay) ? $sgDay : [];
    $sgPv = isset($sgDay['pv']) && is_numeric($sgDay['pv']) ? (int) $sgDay['pv'] : null;
    $sgUv = isset($sgDay['uv']) && is_numeric($sgDay['uv']) ? (int) $sgDay['uv'] : null;
    $sgSeconds = isset($sgDay['seconds']) && is_numeric($sgDay['seconds']) ? (int) $sgDay['seconds'] : null;
    $sgSessions = isset($sgDay['sessions']) && is_numeric($sgDay['sessions']) ? (int) $sgDay['sessions'] : 0;
    if ($sgPv !== null || $sgUv !== null) $sgTrafficHasSamples = true;
    if ($sgUv !== null) { $sgDailyUvTotal += $sgUv; $sgDailyUvHasSamples = true; }
    if ($sgSeconds !== null && $sgSessions > 0) { $sgVisibleSecondsTotal += $sgSeconds; $sgVisibleSamples += $sgSessions; }
    $sgPvSeries[] = $sgPv;
    $sgUvSeries[] = $sgUv;
    $sgStaySeries[] = $sgSeconds !== null && $sgSessions > 0 ? $sgSeconds / $sgSessions : null;
}
$sgPeriodPv = $sgAnalyticsAvailable && $sgTrafficHasSamples && isset($sgAnalytics['totals']['pv']) ? (int) $sgAnalytics['totals']['pv'] : null;
$sgPeriodUv = $sgAnalyticsAvailable && $sgDailyUvHasSamples ? $sgDailyUvTotal : null;
$sgAverageStay = $sgVisibleSamples > 0 ? $sgVisibleSecondsTotal / $sgVisibleSamples : null;
$sgFormatStay = static function ($seconds): string {
    if ($seconds === null || !is_numeric($seconds)) return '—';
    $seconds = max(0, (int) round((float) $seconds));
    $minutes = intdiv($seconds, 60);
    $remainder = $seconds % 60;
    return $minutes > 0 ? $minutes . ' 分 ' . $remainder . ' 秒' : $remainder . ' 秒';
};
$sgHome = rtrim((string) $this->options->siteUrl, '/') . '/';
$sgSiteOrigin = parse_url($sgHome);
$sgSafeOverviewUrl = static function ($url) use ($sgSiteOrigin): string {
    $url = trim((string) $url);
    if ($url === '' || preg_match('/[\x00-\x20\\\\]/', $url)) return '';
    $parts = parse_url($url);
    if ($parts === false) return '';
    if (!isset($parts['scheme'])) {
        if (isset($parts['host']) || strpos($url, '//') === 0) return '';
        return $url;
    }
    if (!in_array(strtolower($parts['scheme']), ['http', 'https'], true) || empty($parts['host']) || empty($sgSiteOrigin['host'])) return '';
    $scheme = strtolower($parts['scheme']);
    $siteScheme = strtolower((string) ($sgSiteOrigin['scheme'] ?? ''));
    $port = isset($parts['port']) ? (int) $parts['port'] : ($scheme === 'https' ? 443 : 80);
    $sitePort = isset($sgSiteOrigin['port']) ? (int) $sgSiteOrigin['port'] : ($siteScheme === 'https' ? 443 : 80);
    if ($scheme !== $siteScheme || strtolower($parts['host']) !== strtolower($sgSiteOrigin['host']) || $port !== $sitePort) return '';
    return $url;
};
$sgPublished = $sgOverviewAvailable && isset($sgOverview['published']) && is_array($sgOverview['published']) ? array_map('intval', $sgOverview['published']) : [];
$sgPublishLabels = $sgOverviewAvailable && isset($sgOverview['labels']) && is_array($sgOverview['labels']) ? $sgOverview['labels'] : [];
$sgCategories = $sgOverviewAvailable && isset($sgOverview['categories']) && is_array($sgOverview['categories']) ? $sgOverview['categories'] : [];
$sgCalendar = $sgOverviewAvailable && isset($sgOverview['calendar']) && is_array($sgOverview['calendar']) ? $sgOverview['calendar'] : ['range' => [], 'values' => []];
$sgCalendarRange = isset($sgCalendar['range']) && is_array($sgCalendar['range']) ? array_values($sgCalendar['range']) : [];
$sgCalendarValues = isset($sgCalendar['values']) && is_array($sgCalendar['values']) ? $sgCalendar['values'] : [];
$sgHeat = [];
foreach ($sgCalendarValues as $sgCalendarItem) {
    if (!is_array($sgCalendarItem)) continue;
    $sgDate = (string) ($sgCalendarItem['date'] ?? $sgCalendarItem[0] ?? '');
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $sgDate)) $sgHeat[$sgDate] = max(0, (int) ($sgCalendarItem['count'] ?? $sgCalendarItem[1] ?? 0));
}
$sgWeeks = [];
try {
    $sgTimezone = function_exists('sg_analytics_now') ? sg_analytics_now()->getTimezone() : new DateTimeZone(date_default_timezone_get());
    $sgStartText = (string) ($sgCalendarRange[0] ?? '');
    $sgEndText = (string) ($sgCalendarRange[1] ?? '');
    $sgCalendarStart = DateTimeImmutable::createFromFormat('!Y-m-d', $sgStartText, $sgTimezone);
    $sgCalendarEnd = DateTimeImmutable::createFromFormat('!Y-m-d', $sgEndText, $sgTimezone);
    if ($sgCalendarStart && $sgCalendarEnd && $sgCalendarStart->format('Y-m-d') === $sgStartText && $sgCalendarEnd->format('Y-m-d') === $sgEndText && $sgCalendarStart <= $sgCalendarEnd && $sgCalendarStart->diff($sgCalendarEnd)->days <= 365) {
        $sgCursor = $sgCalendarStart->modify('-' . (int) $sgCalendarStart->format('w') . ' days');
        $sgWeek = [];
        while ($sgCursor <= $sgCalendarEnd) {
            $sgWeek[] = $sgCursor < $sgCalendarStart ? null : $sgCursor->getTimestamp();
            if (count($sgWeek) === 7) { $sgWeeks[] = $sgWeek; $sgWeek = []; }
            $sgCursor = $sgCursor->modify('+1 day');
        }
        if ($sgWeek) $sgWeeks[] = array_pad($sgWeek, 7, null);
    }
} catch (Throwable $sgCalendarError) {
    $sgWeeks = [];
}
$sgCalendarTotal = array_sum($sgHeat);
$sgOverviewTop = $sgOverviewAvailable && isset($sgOverview['topPosts']) && is_array($sgOverview['topPosts']) ? $sgOverview['topPosts'] : [];
$sgAnalyticsTop = $sgAnalyticsAvailable && isset($sgAnalytics['topPosts']) && is_array($sgAnalytics['topPosts']) ? $sgAnalytics['topPosts'] : [];
$sgNormalizePosts = static function (array $posts) use ($sgSafeOverviewUrl): array {
    $normalized = [];
    foreach ($posts as $post) {
        if (!is_array($post)) continue;
        $url = $sgSafeOverviewUrl($post['url'] ?? '');
        $normalized[] = [
            'cid' => isset($post['cid']) ? (int) $post['cid'] : 0,
            'title' => (string) ($post['title'] ?? '未命名文章'),
            'url' => $url,
            'views' => isset($post['views']) ? max(0, (int) $post['views']) : 0,
        ];
    }
    return $normalized;
};
$sgOverviewTop = $sgNormalizePosts($sgOverviewTop);
$sgAnalyticsTop = $sgNormalizePosts($sgAnalyticsTop);
$sgInitialTopMode = $sgAnalyticsTop ? 'period' : 'cumulative';
$sgSources = $sgAnalyticsAvailable && isset($sgAnalytics['sources']) && is_array($sgAnalytics['sources']) ? $sgAnalytics['sources'] : [];
$sgDevices = $sgAnalyticsAvailable && isset($sgAnalytics['devices']) && is_array($sgAnalytics['devices']) ? $sgAnalytics['devices'] : [];
$sgSources = array_values(array_filter($sgSources, static function ($item): bool { return is_array($item) && isset($item['name'], $item['value']) && (int) $item['value'] > 0; }));
$sgDevices = array_values(array_filter($sgDevices, static function ($item): bool { return is_array($item) && isset($item['name'], $item['value']) && (int) $item['value'] > 0; }));
$sgSourceStatus = !$sgAnalyticsEnabled ? '访客统计尚未启用。' : (!$sgAnalyticsAvailable ? '暂时无法读取访客统计，请稍后刷新。' : (!$sgTrafficHasSamples ? '访问记录仅从部署后开始累积；当前周期暂无访客样本。' : '访问来源仅记录归类结果，不保存原始来源地址。'));
$sgSiteStats = [
    'overviewAvailable' => $sgOverviewAvailable,
    'days' => $sgOverviewDays,
    'labels' => array_values($sgLabels),
    'traffic' => $sgTraffic,
    'pv' => $sgPvSeries,
    'uv' => $sgUvSeries,
    'stay' => $sgStaySeries,
    'published' => $sgPublished,
    'publishedLabels' => array_values($sgPublishLabels),
    'categories' => $sgCategories,
    'calendar' => ['range' => $sgCalendarRange, 'values' => $sgCalendarValues],
    'sources' => $sgSources,
    'devices' => $sgDevices,
    'topPosts' => ['period' => $sgAnalyticsTop, 'cumulative' => $sgOverviewTop],
    'initialTopMode' => $sgInitialTopMode,
    'analytics' => ['enabled' => $sgAnalyticsEnabled, 'available' => $sgAnalyticsAvailable],
];
?>
<main id="sg-main" tabindex="-1" class="sg-main sg-overview" data-sg-page="overview">
  <header class="sg-overview-head">
    <a class="sg-overview-back" href="<?php echo sg_e($sgHome); ?>">← 返回首页</a>
    <div class="sg-overview-intro-copy">
      <p class="sg-overview-eyebrow">SITE ANALYTICS · 空璃小站</p>
      <h1><?php echo sg_e((string) $this->title); ?></h1>
      <p class="sg-overview-intro">把小站的访问、内容与创作节奏，整理成一张可阅读的地图。</p>
    </div>
    <nav class="sg-overview-anchors" aria-label="看板快速导航"><a href="#traffic">流量分析</a><a href="#content">内容分析</a><a href="#popular">热门文章</a><a href="#devices">设备构成</a></nav>
    <form class="sg-overview-period" method="get" action="<?php echo sg_e((string) $this->permalink); ?>" aria-label="选择统计周期" data-sg-overview-form>
      <label for="sg-overview-period">统计周期</label>
      <select id="sg-overview-period" name="period" data-sg-overview-period>
        <?php foreach ([7 => '近 7 天', 30 => '近 30 天', 90 => '近 90 天'] as $sgDays => $sgLabel) : ?>
        <option value="<?php echo $sgDays; ?>"<?php echo $sgOverviewDays === $sgDays ? ' selected' : ''; ?>><?php echo $sgLabel; ?></option>
        <?php endforeach; ?>
      </select>
      <button type="submit">更新</button>
    </form>
  </header>

  <?php if (!$sgOverviewAvailable) : ?><p class="sg-overview-notice" role="status">文章统计暂时不可用；访客统计状态和可用内容仍会分别显示。</p><?php endif; ?>
  <p class="sg-overview-notice sg-overview-notice--analytics" role="status"><?php echo sg_e($sgSourceStatus); ?><?php if (!empty($sgAnalytics['startedAt'])) : ?> 数据起始：<?php echo sg_e((string) $sgAnalytics['startedAt']); ?>。<?php endif; ?>日访客合计为所选周期每日 UV 相加，不跨日去重。</p>

  <section class="sg-overview-kpis" aria-label="核心指标">
    <article class="sg-overview-kpi"><div class="sg-overview-kpi-top"><span>周期访问量</span><span class="sg-overview-icon" aria-hidden="true">↗</span></div><strong><?php echo $sgPeriodPv === null ? '—' : number_format($sgPeriodPv); ?></strong><small><?php echo $sgPeriodPv === null ? '暂无可用访客样本' : 'PV · 近 ' . $sgOverviewDays . ' 天'; ?></small><div class="sg-overview-spark" data-sg-overview-spark="pv" role="img" aria-label="周期每日访问量趋势"></div></article>
    <article class="sg-overview-kpi"><div class="sg-overview-kpi-top"><span>日访客合计</span><span class="sg-overview-icon" aria-hidden="true">◉</span></div><strong><?php echo $sgPeriodUv === null ? '—' : number_format($sgPeriodUv); ?></strong><small>每日 UV 相加 · 不跨日去重</small><div class="sg-overview-spark" data-sg-overview-spark="uv" role="img" aria-label="周期每日访客量趋势"></div></article>
    <article class="sg-overview-kpi"><div class="sg-overview-kpi-top"><span>公开文章</span><span class="sg-overview-icon" aria-hidden="true">▤</span></div><strong><?php echo $sgOverviewAvailable ? number_format((int) ($sgOverview['posts'] ?? 0)) : '—'; ?></strong><small><?php echo $sgOverviewAvailable ? '累计公开文章 · 本周期新增 ' . number_format(array_sum($sgPublished)) . ' 篇' : '文章统计暂不可用'; ?></small><div class="sg-overview-spark" data-sg-overview-spark="published" role="img" aria-label="每日发布文章数趋势"></div></article>
    <article class="sg-overview-kpi"><div class="sg-overview-kpi-top"><span>文章可见停留</span><span class="sg-overview-icon" aria-hidden="true">◷</span></div><strong><?php echo $sgAverageStay === null ? '—' : sg_e($sgFormatStay($sgAverageStay)); ?></strong><small><?php echo $sgAverageStay === null ? '暂无有效文章样本' : '仅统计有效可见样本 · 近 ' . $sgOverviewDays . ' 天'; ?></small><div class="sg-overview-spark" data-sg-overview-spark="stay" role="img" aria-label="每日文章可见停留均值趋势"></div></article>
  </section>

  <section class="sg-overview-grid" id="traffic" aria-label="流量分析">
    <article class="sg-overview-card sg-overview-card--wide" data-sg-overview-chart="traffic">
      <header><div><p class="sg-overview-kicker">VISITORS · <?php echo $sgOverviewDays; ?> DAYS</p><h2>访问趋势</h2></div><span>PV / UV · 近 <?php echo $sgOverviewDays; ?> 天</span></header>
      <figure class="sg-overview-figure"><?php if ($sgAnalyticsAvailable && $sgTrafficHasSamples) : ?><div class="sg-overview-chart sg-overview-chart--traffic" role="img" aria-label="每日 PV 与 UV 折线图，数据明细可展开查看"></div><?php else : ?><p class="sg-overview-chart-empty"><?php echo sg_e(!$sgAnalyticsEnabled ? '访客统计未启用' : (!$sgAnalyticsAvailable ? '暂时无法读取访客统计' : '部署后尚无可展示的访问历史')); ?></p><?php endif; ?></figure>
      <details class="sg-overview-details" open><summary>查看每日访问明细</summary>
        <?php if ($sgTraffic) : ?><div class="sg-overview-table-wrap" tabindex="0" role="region" aria-label="每日 PV、UV 和可见停留明细"><table><caption>访客统计明细（近 <?php echo $sgOverviewDays; ?> 天）</caption><thead><tr><th scope="col">日期</th><th scope="col">PV</th><th scope="col">UV</th><th scope="col">可见停留秒数</th><th scope="col">样本数</th></tr></thead><tbody>
          <?php foreach ($sgTraffic as $sgIndex => $sgDay) : $sgDay = is_array($sgDay) ? $sgDay : []; ?><tr><th scope="row"><?php echo sg_e((string) ($sgLabels[$sgIndex] ?? ($sgAnalytics['dates'][$sgIndex] ?? ''))); ?></th><td><?php echo isset($sgDay['pv']) && $sgDay['pv'] !== null ? number_format((int) $sgDay['pv']) : '—'; ?></td><td><?php echo isset($sgDay['uv']) && $sgDay['uv'] !== null ? number_format((int) $sgDay['uv']) : '—'; ?></td><td><?php echo isset($sgDay['seconds']) && $sgDay['seconds'] !== null ? number_format((int) $sgDay['seconds']) : '—'; ?></td><td><?php echo isset($sgDay['sessions']) ? number_format((int) $sgDay['sessions']) : '—'; ?></td></tr><?php endforeach; ?>
        </tbody></table></div><?php else : ?><p class="sg-overview-empty">当前周期尚无访问明细。</p><?php endif; ?>
      </details>
    </article>
    <article class="sg-overview-card" data-sg-overview-chart="sources">
      <header><div><p class="sg-overview-kicker">DISCOVERY</p><h2>访问来源</h2></div></header>
      <figure class="sg-overview-figure"><?php if ($sgSources) : ?><div class="sg-overview-chart sg-overview-chart--donut" role="img" aria-label="访问来源构成环形图，明细可展开查看"></div><?php else : ?><p class="sg-overview-chart-empty"><?php echo sg_e(!$sgAnalyticsEnabled ? '访客统计未启用' : (!$sgAnalyticsAvailable ? '暂时无法读取来源数据' : '暂无访问来源样本')); ?></p><?php endif; ?></figure>
      <details class="sg-overview-details" open><summary>查看来源明细</summary><?php if ($sgSources) : ?><ul class="sg-overview-category-list"><?php foreach ($sgSources as $sgSource) : ?><li><span><?php echo sg_e((string) $sgSource['name']); ?></span><b><?php echo number_format((int) $sgSource['value']); ?></b></li><?php endforeach; ?></ul><?php else : ?><p class="sg-overview-empty">暂无来源统计。</p><?php endif; ?></details>
    </article>
  </section>

  <section class="sg-overview-grid sg-overview-grid--content" id="content" aria-label="内容结构与创作节奏">
    <article class="sg-overview-card" data-sg-overview-chart="categories">
      <header><div><p class="sg-overview-kicker">CONTENT MAP</p><h2>内容分类</h2></div><span><?php echo $sgOverviewAvailable ? number_format((int) ($sgOverview['posts'] ?? 0)) . ' 篇' : '—'; ?></span></header>
      <figure class="sg-overview-figure"><?php if ($sgCategories) : ?><div class="sg-overview-chart sg-overview-chart--category" role="img" aria-label="各分类文章数量横向柱状图，明细可展开查看"></div><?php else : ?><p class="sg-overview-chart-empty"><?php echo $sgOverviewAvailable ? '暂无分类数据' : '文章统计暂不可用'; ?></p><?php endif; ?></figure>
      <details class="sg-overview-details" open><summary>查看分类明细</summary><?php if ($sgCategories) : ?><ul class="sg-overview-category-list"><?php foreach ($sgCategories as $sgCategory) : ?><li><span><?php echo sg_e((string) ($sgCategory['name'] ?? '未分类')); ?></span><b><?php echo number_format((int) ($sgCategory['count'] ?? 0)); ?></b></li><?php endforeach; ?></ul><?php else : ?><p class="sg-overview-empty">暂无分类统计。</p><?php endif; ?></details>
    </article>
    <article class="sg-overview-card sg-overview-card--calendar" data-sg-overview-chart="calendar">
      <header><div><p class="sg-overview-kicker">WRITING RHYTHM</p><h2>创作日历</h2></div><span>按站点时区</span></header>
      <figure class="sg-overview-figure">
        <?php if ($sgWeeks && $sgCalendarValues) : ?>
        <div class="sg-heat sg-overview-calendar-heat">
          <div class="sg-heat-title"><span><?php echo number_format($sgCalendarTotal); ?></span> 条创作活动 · 最近一年</div>
          <?php include dirname(__DIR__) . '/components/heatmap-grid.php'; ?>
        </div>
        <?php else : ?><p class="sg-overview-chart-empty"><?php echo $sgOverviewAvailable ? '暂无日历数据' : '文章统计暂不可用'; ?></p><?php endif; ?>
      </figure>
      <details class="sg-overview-details"><summary>查看每日创作明细</summary><?php if ($sgCalendarValues) : ?><div class="sg-overview-table-wrap" tabindex="0" role="region" aria-label="每日创作数量明细"><table><thead><tr><th scope="col">日期</th><th scope="col">文章数</th></tr></thead><tbody><?php foreach ($sgCalendarValues as $sgCalendarItem) : if (!is_array($sgCalendarItem)) continue; ?><tr><th scope="row"><?php echo sg_e((string) ($sgCalendarItem['date'] ?? $sgCalendarItem[0] ?? '')); ?></th><td><?php echo (int) ($sgCalendarItem['count'] ?? $sgCalendarItem[1] ?? 0); ?></td></tr><?php endforeach; ?></tbody></table></div><?php else : ?><p class="sg-overview-empty">暂无日历明细。</p><?php endif; ?></details>
    </article>
  </section>

  <section class="sg-overview-grid sg-overview-grid--popular" id="popular" aria-label="热门文章">
    <article class="sg-overview-card sg-overview-card--wide" data-sg-overview-chart="top-posts" data-top-mode="<?php echo sg_e($sgInitialTopMode); ?>">
      <header><div><p class="sg-overview-kicker">MOST READ</p><h2>热门文章</h2></div><div class="sg-overview-switch" role="group" aria-label="热门文章排行口径" hidden><button type="button" data-sg-top-mode="period" aria-pressed="<?php echo $sgInitialTopMode === 'period' ? 'true' : 'false'; ?>">所选周期</button><button type="button" data-sg-top-mode="cumulative" aria-pressed="<?php echo $sgInitialTopMode === 'cumulative' ? 'true' : 'false'; ?>">累计阅读</button></div></header>
      <figure class="sg-overview-figure"><div class="sg-overview-chart sg-overview-chart--ranking" role="img" aria-label="热门文章阅读量排名横向柱状图，文章链接和完整标题见下方明细"></div></figure>
      <details class="sg-overview-details" open><summary>所选周期文章明细（近 <?php echo $sgOverviewDays; ?> 天）</summary><?php if ($sgAnalyticsTop) : ?><div class="sg-overview-table-wrap" tabindex="0" role="region" aria-label="所选周期热门文章"><table><thead><tr><th scope="col">文章</th><th scope="col">阅读量</th></tr></thead><tbody><?php foreach ($sgAnalyticsTop as $sgPost) : ?><tr><th scope="row"><?php if ($sgPost['url'] !== '') : ?><a href="<?php echo sg_e($sgPost['url']); ?>"><?php echo sg_e($sgPost['title']); ?></a><?php else : ?><?php echo sg_e($sgPost['title']); ?><?php endif; ?></th><td><?php echo number_format($sgPost['views']); ?></td></tr><?php endforeach; ?></tbody></table></div><?php else : ?><p class="sg-overview-empty">当前周期暂无文章阅读样本。</p><?php endif; ?></details>
      <details class="sg-overview-details" open><summary>累计阅读文章明细</summary><?php if ($sgOverviewTop) : ?><div class="sg-overview-table-wrap" tabindex="0" role="region" aria-label="累计阅读热门文章"><table><thead><tr><th scope="col">文章</th><th scope="col">阅读量</th></tr></thead><tbody><?php foreach ($sgOverviewTop as $sgPost) : ?><tr><th scope="row"><?php if ($sgPost['url'] !== '') : ?><a href="<?php echo sg_e($sgPost['url']); ?>"><?php echo sg_e($sgPost['title']); ?></a><?php else : ?><?php echo sg_e($sgPost['title']); ?><?php endif; ?></th><td><?php echo number_format($sgPost['views']); ?></td></tr><?php endforeach; ?></tbody></table></div><?php else : ?><p class="sg-overview-empty">暂无累计阅读数据。</p><?php endif; ?></details>
    </article>
  </section>

  <section class="sg-overview-grid sg-overview-grid--equal" id="devices" aria-label="设备构成与文章概要">
    <article class="sg-overview-card" data-sg-overview-chart="devices">
      <header><div><p class="sg-overview-kicker">READING DEVICES</p><h2>读者设备</h2></div></header>
      <figure class="sg-overview-figure"><?php if ($sgDevices) : ?><div class="sg-overview-chart sg-overview-chart--donut" role="img" aria-label="访问设备构成环形图，明细可展开查看"></div><?php else : ?><p class="sg-overview-chart-empty"><?php echo sg_e(!$sgAnalyticsEnabled ? '访客统计未启用' : (!$sgAnalyticsAvailable ? '暂时无法读取设备数据' : '暂无设备样本')); ?></p><?php endif; ?></figure>
      <details class="sg-overview-details" open><summary>查看设备明细</summary><?php if ($sgDevices) : ?><ul class="sg-overview-category-list"><?php foreach ($sgDevices as $sgDevice) : ?><li><span><?php echo sg_e((string) $sgDevice['name']); ?></span><b><?php echo number_format((int) $sgDevice['value']); ?></b></li><?php endforeach; ?></ul><?php else : ?><p class="sg-overview-empty">暂无设备统计。</p><?php endif; ?></details>
    </article>
    <article class="sg-overview-card sg-overview-card--summary">
      <header><div><p class="sg-overview-kicker">CONTENT NOTES</p><h2>内容小结</h2></div></header>
      <?php if ($sgOverviewAvailable) : ?><dl class="sg-overview-summary"><div><dt>文章总字数</dt><dd><?php echo sg_e(sg_words_format((int) ($sgOverview['words'] ?? 0))); ?></dd></div><div><dt>获准评论</dt><dd><?php echo number_format((int) ($sgOverview['comments'] ?? 0)); ?></dd></div><div><dt>本周期发布</dt><dd><?php echo number_format(array_sum($sgPublished)); ?> 篇</dd></div></dl><?php else : ?><p class="sg-overview-empty">文章汇总暂不可用。</p><?php endif; ?>
      <p class="sg-overview-small-note">文章可见停留统计有效文章页样本；它反映页面在前台可见的时长，不代表完整阅读时长。会话样本为空时不计算均值。</p>
    </article>
  </section>

  <p class="sg-overview-footnote">页面浏览与文章数据分别来源于部署后的真实访问采集和 Typecho 已发布内容；历史访问不倒推，所有图表均保留可展开的数据明细。</p>
  <script type="application/json" data-sg-overview-data><?php echo json_encode($sgSiteStats, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?></script>
</main>
