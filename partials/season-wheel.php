<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

$season = $GLOBALS['SG_SEASON'];
$wheel = $season['wheel'];
$term = $wheel['term'];
$year = $season['year'];
$seasons = ['春', '夏', '秋', '冬'];
$phase = ($term['i'] + 3) % 24;
$quarter = intdiv($phase, 6);
$cycle = $term['i'] === 19 || $term['i'] === 20 ? $year - 1 : $year;
$timeline = [];
foreach ([$year - 1, $year, $year + 1] as $calendarYear) {
    $calendar = sg_season_terms($calendarYear);
    foreach (sg_season_order($calendarYear) as $ordinal => $index) {
        $item = $calendar[$index];
        $key = ($calendarYear - $cycle) * 24 + $ordinal - 2;
        $timeline[$key] = [
            'url' => sg_season_url(['t' => $item['slug'], 'y' => $calendarYear]),
            'year' => $calendarYear,
            'name' => $item['name'],
            'date' => sg_season_local_date($item['ts'], 'm.d'),
            'end' => sg_season_local_date($item['end'] - 86400, 'm.d'),
            'gloss' => $item['gloss'],
            'slug' => $item['slug'],
        ];
    }
}
$now = $wheel['now'];
$current = $now ? ($now['year'] - $cycle) * 24 + (($now['term'] + 5) % 24) - 2 : null;
$entry = $season['range']['posts'][0] ?? null;
$hou = $season['rangeMeta']['houCurrent'];
$entryTime = $entry['created'] ?? $term['ts'] + $hou * 5 * 86400;
$entryTerm = $entry ? sg_season_meta()[$entry['term']][1] : $term['name'];
$entryTitle = $entry ? (trim($entry['title']) ?: '未命名文章') : $term['hou'][$hou];
$entrySub = $entry ? $season['groups'][$entry['term'] . '-' . $entry['houIndex']]['label'] : $season['rangeMeta']['hou'][$hou]['date'];
$sceneYear = (int) sg_season_local_date($term['ts'], 'Y');
$compareYear = $sceneYear === (int) ($now['year'] ?? $year) - 1 ? (int) ($now['year'] ?? $year) : $sceneYear - 1;
if ($compareYear < 1900) {
    $compareYear = $sceneYear + 1;
} elseif ($compareYear > 2100) {
    $compareYear = $sceneYear - 1;
}
$compareKey = null;
foreach ($timeline as $key => $item) {
    if ($item['slug'] === $term['slug'] && $item['year'] === $compareYear) {
        $compareKey = $key;
        break;
    }
}
$photo = $season['range']['photos'][0] ?? null;
?>
<section class="sg-season-stage" data-sg-stage data-phase="<?php echo $phase; ?>" data-year="<?php echo $sceneYear; ?>" data-current-year="<?php echo (int) ($now['year'] ?? $year); ?>" data-quarter="<?php echo $quarter; ?>" data-mode="<?php echo sg_e($wheel['mode']); ?>">
  <canvas class="sg-season-painting" aria-hidden="true"></canvas>
  <header class="sg-river-mast">
    <div class="sg-river-brand"><h1>岁轮</h1><span data-sg-orbit-year><?php echo (int) $sceneYear; ?></span></div>
    <nav aria-label="选择季节">
      <?php foreach ($seasons as $part => $label) : ?>
      <?php $target = $part * 6 + $phase % 6; ?>
      <?php if (isset($timeline[$target])) : ?>
      <a href="<?php echo sg_e($timeline[$target]['url']); ?>" data-quarter-link="<?php echo $part; ?>" data-go="<?php echo $target; ?>" aria-label="<?php echo $label; ?>季"<?php echo $part === $quarter ? ' aria-current="true"' : ''; ?>><?php echo $label; ?></a>
      <?php endif; ?>
      <?php endforeach; ?>
    </nav>
  </header>
  <div class="sg-river-inscription" aria-live="polite" aria-atomic="true">
    <h2><span data-sg-orbit-title><?php echo sg_e($wheel['title']); ?></span><small data-sg-orbit-season><?php echo ['孟','仲','季'][intdiv($phase % 6, 2)] . $seasons[$quarter]; ?></small></h2>
    <div class="sg-season-dates" data-sg-orbit-dates><?php echo sg_e($wheel['range']); ?></div>
    <p data-sg-orbit-gloss><?php echo sg_e($wheel['gloss']); ?></p>
  </div>
  <?php if ($photo) : ?>
  <a class="sg-river-photo" href="<?php echo sg_e(sg_media((string) $photo['url'])); ?>" target="_blank" rel="noopener" aria-label="查看照片：<?php echo sg_e((string) $photo['caption']); ?>">
    <img src="<?php echo sg_e(sg_media((string) ($photo['thumb'] ?: $photo['url']))); ?>" alt="<?php echo sg_e((string) $photo['caption']); ?>" draggable="false" fetchpriority="high">
    <?php if ((string) $photo['caption'] !== '') : ?><span><?php echo sg_e((string) $photo['caption']); ?></span><?php endif; ?>
  </a>
  <?php endif; ?>
  <?php if ($entry) : ?>
  <a class="sg-river-boat" href="<?php echo sg_e($entry['url']); ?>" aria-label="打开手记：<?php echo sg_e($entryTitle); ?>">
    <canvas aria-hidden="true"></canvas><span>手记 · <?php echo sg_e($entryTitle); ?></span><small>顺水读一页</small>
  </a>
  <?php else : ?>
  <div class="sg-river-phenology"><span>物候</span><p><?php echo sg_e($term['hou'][$hou]); ?></p></div>
  <?php endif; ?>
  <a class="sg-river-tide" href="<?php echo $compareKey !== null ? sg_e($timeline[$compareKey]['url']) : '#'; ?>"<?php if ($compareKey !== null) : ?> data-go="<?php echo $compareKey; ?>" aria-label="在水面查看<?php echo $compareYear; ?>年的<?php echo sg_e($term['name']); ?>"<?php else : ?> hidden aria-disabled="true"<?php endif; ?>>
    <span>同一节气</span><b data-sg-water-year><?php echo $compareYear; ?> 年</b><small>照见另一年</small>
  </a>
  <nav class="sg-river-strip" aria-label="选择节气">
    <?php if (isset($timeline[$phase - 1])) : ?>
    <a class="sg-river-step" data-step="-1" href="<?php echo sg_e($timeline[$phase - 1]['url']); ?>" aria-label="上一个节气"><?php echo sg_icon('chevron-left'); ?></a>
    <?php endif; ?>
    <div class="sg-river-terms">
      <?php foreach ($timeline as $key => $item) : ?>
      <?php $slot = ($key % 24 + 24) % 24; $termQuarter = intdiv($slot, 6); ?>
      <a class="sg-river-term" draggable="false" data-sg-term-i="<?php echo $key; ?>" data-year="<?php echo $item['year']; ?>" data-season="<?php echo $termQuarter; ?>" data-slug="<?php echo sg_e($item['slug']); ?>"
         href="<?php echo sg_e($item['url']); ?>" data-end="<?php echo sg_e($item['end']); ?>" data-gloss="<?php echo sg_e($item['gloss']); ?>"
         aria-label="<?php echo sg_e($item['name'] . '，' . $item['year'] . ' 年 ' . $item['date']); ?>"<?php echo $key === $phase ? ' aria-current="true"' : ''; ?><?php echo $key < 0 || $key > 23 || $termQuarter !== $quarter ? ' hidden' : ''; ?>>
        <span><?php echo sg_e($item['name']); ?></span><small><?php echo sg_e($item['date']); ?></small>
      </a>
      <?php endforeach; ?>
    </div>
    <?php if (isset($timeline[$phase + 1])) : ?>
    <a class="sg-river-step" data-step="1" href="<?php echo sg_e($timeline[$phase + 1]['url']); ?>" aria-label="下一个节气"><?php echo sg_icon('chevron-right'); ?></a>
    <?php endif; ?>
  </nav>
</section>
<div class="sg-season-journal">
  <time datetime="<?php echo sg_season_local_date($entryTime); ?>"><b><?php echo sg_season_local_date($entryTime, 'd'); ?></b><?php echo sg_season_local_date($entryTime, 'n'); ?> 月</time>
  <div class="sg-season-writing">
    <span><?php echo sg_e($entryTerm . ($entry ? '手记' : '物候')); ?></span>
    <h2><?php if ($entry) : ?><a href="<?php echo sg_e($entry['url']); ?>"><?php echo sg_e($entryTitle); ?></a><?php else : ?><?php echo sg_e($entryTitle); ?><?php endif; ?></h2>
    <p><?php echo sg_e($entrySub); ?></p>
  </div>
</div>
<div class="sg-season-tools">
  <details class="sg-season-almanac"<?php echo $wheel['mode'] === 'day' ? ' open' : ''; ?>>
    <summary><?php echo sg_e($term['name']); ?>三候 <?php echo sg_icon('chevron-down'); ?></summary>
    <div class="sg-season-meta">
      <?php if ($wheel['gong'] && ($term['i'] !== 19 || $year > 1900)) : ?>
      <a href="<?php echo sg_e(sg_season_url(['g' => $wheel['gong'][0], 'y' => $year - (int) ($term['i'] === 19)])); ?>"><?php echo sg_e($wheel['gong'][1] . '宫'); ?></a> ·
      <?php endif; ?>
      黄经 <?php echo (int) $term['lon']; ?>° · 共 <?php echo (int) $wheel['days']; ?> 天
      <?php if ($current === $phase) : ?> · 距<?php echo sg_e($now['nextName']); ?> <?php echo (int) $now['nextDays']; ?> 天<?php endif; ?>
    </div>
    <div class="sg-range-hou-rail">
      <?php foreach ($season['rangeMeta']['hou'] as $index => $item) : ?>
      <a class="sg-range-hou-btn<?php echo $index === $hou ? ' is-now' : ''; ?>" href="<?php echo sg_e($item['url']); ?>"<?php echo $index === $hou ? ' aria-current="true"' : ''; ?>>
        <span class="sg-range-hou-ord"><?php echo sg_e($item['ord']); ?></span>
        <span class="sg-range-hou-name"><?php echo sg_e($item['name']); ?></span>
        <span class="sg-range-hou-date"><?php echo sg_e($item['date']); ?></span>
      </a>
      <?php endforeach; ?>
    </div>
  </details>
  <a class="sg-season-today" href="<?php echo sg_e(sg_season_url()); ?>"<?php if (isset($timeline[$current])) : ?> data-go="<?php echo $current; ?>"<?php endif; ?>><?php echo sg_icon('calendar'); ?>回到当令</a>
  <button class="sg-wheel-draw" data-sg-draw type="button" hidden><?php echo sg_icon('shuffle'); ?>求签</button>
</div>
