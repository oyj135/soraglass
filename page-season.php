<?php
/**
 * 岁候
 * @package custom
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

if (!defined('SG_ROOT')) {
    require_once __DIR__ . '/functions.php';
}

$sgSNow = sg_season_now();
$sgSThisYear = (int) ($sgSNow['year'] ?? (int) date('Y'));

/* 参数：非法值一律退回默认，不报错 */
$sgSYear = (int) ($_GET['y'] ?? 0);
$sgST = trim((string) ($_GET['t'] ?? ''));
$sgSG = trim((string) ($_GET['g'] ?? ''));
$sgSD = trim((string) ($_GET['d'] ?? ''));
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $sgSD)) {
    $sgSD = '';
}
/* ?d= 自动推年份（1 月 1 日至小寒前归上一年） */
if ($sgSD !== '' && !isset($_GET['y'])) {
    $sgSDYear = sg_season_year_of($sgSD);
    if ($sgSDYear > 0) {
        $sgSYear = $sgSDYear;
    }
}
if ($sgSYear < 1900 || $sgSYear > 2100) {
    $sgSYear = $sgSThisYear;
}

$sgSTerms = sg_season_terms($sgSYear);
$sgSGongs = sg_season_gongs();
$sgSHouNames = ['一候', '二候', '三候'];

/* ---------- 选中态：参数即状态，不另立状态机 ---------- */
$sgSMode = 'term';
$sgSTIndex = $sgST !== '' ? sg_season_index($sgST) : -1;
$sgSGIndex = $sgSG !== '' ? sg_season_gong_index($sgSG) : -1;
$sgSHouIndex = -1;
$sgSFrom = 0;
$sgSTo = 0;
$sgSTerm = 0;

if (!$sgSTerms) {
    /* 年份越界或表缺失：整页空态，不渲染环 */
    $sgSMode = 'none';
} elseif ($sgSTIndex >= 0) {
    $sgSTerm = $sgSTIndex;
    $sgSFrom = (int) $sgSTerms[$sgSTIndex]['ts'];
    $sgSTo = (int) $sgSTerms[$sgSTIndex]['end'];
} elseif ($sgSGIndex >= 0) {
    $sgSMode = 'gong';
    $sgSTerm = $sgSGIndex * 2;
    $sgSFrom = (int) $sgSTerms[$sgSTerm]['ts'];
    $sgSSecond = $sgSTerm === 18 ? (sg_season_terms($sgSYear + 1)[19] ?? null) : $sgSTerms[$sgSTerm + 1];
    $sgSTo = (int) ($sgSSecond['end'] ?? $sgSTerms[$sgSTerm]['end']);
} elseif ($sgSD !== '' && ($sgSHouRange = sg_season_hou_range($sgSYear, $sgSD))) {
    $sgSMode = 'day';
    $sgSTerm = (int) $sgSHouRange['term'];
    $sgSHouIndex = (int) $sgSHouRange['houIndex'];
    $sgSFrom = (int) $sgSHouRange['from'];
    $sgSTo = (int) $sgSHouRange['to'];
} else {
    /* 当令：公历年与今年相同时用今日所在节气，否则沿用同一节气序 */
    $sgSTerm = $sgSYear === $sgSThisYear && $sgSNow ? (int) $sgSNow['term'] : (int) ($sgSNow['term'] ?? 19);
    if (!isset($sgSTerms[$sgSTerm])) {
        $sgSTerm = 19;
    }
    $sgSFrom = (int) $sgSTerms[$sgSTerm]['ts'];
    $sgSTo = (int) $sgSTerms[$sgSTerm]['end'];
}

$sgSCurTerm = $sgSTerms[$sgSTerm] ?? [];
$sgSCurGong = $sgSGongs[(int) ($sgSCurTerm['gong'] ?? 0)] ?? $sgSGongs[0];
$sgSCounts = $sgSTerms ? sg_season_buckets($sgSYear) : ['terms' => [], 'gongs' => [], 'notes' => [], 'from' => 0, 'to' => 0, 'skipped' => 0];

/* ---------- 文档标题与 canonical（header.php 读取，模板不能事后改 <title>） ---------- */
$sgSDateRange = static function (array $from, array $to): string {
    $start = sg_season_local_date((int) $from['ts'], 'm.d');
    /* end 是下一节气的 00:00（开区间），显示给读者的末日要退一天 */
    $end = sg_season_local_date((int) $to['end'] - 86400, 'm.d');
    return $start . ' – ' . $end;
};

if ($sgSMode === 'none') {
    $GLOBALS['SG_DOC_TITLE'] = '岁候 · 日子的两种读法';
    $GLOBALS['SG_CANONICAL'] = sg_season_url(['y' => $sgSYear]);
} elseif ($sgSMode === 'gong') {
    $sgSGongTerms = $sgSTerms[$sgSTerm]['name'] . ' · ' . $sgSTerms[$sgSTerm + 1]['name'];
    $GLOBALS['SG_DOC_TITLE'] = $sgSCurGong[1] . '宫 · ' . $sgSGongTerms . ' · 岁候';
    $GLOBALS['SG_CANONICAL'] = sg_season_url(['g' => $sgSCurGong[0], 'y' => $sgSYear]);
} elseif ($sgSMode === 'day') {
    $sgSHouName = $sgSHouNames[$sgSHouIndex] ?? '一候';
    $GLOBALS['SG_DOC_TITLE'] = $sgSCurTerm['name'] . ' · ' . $sgSHouName . ' · 岁候';
    /* ?d= 的 canonical 指向所属 ?t=（评审稿 §6.3） */
    $GLOBALS['SG_CANONICAL'] = sg_season_url(['t' => $sgSCurTerm['slug'], 'y' => $sgSYear]);
} else {
    $GLOBALS['SG_DOC_TITLE'] = $sgSCurTerm['name'] . ' · ' . $sgSCurGong[1] . '宫 · 岁候';
    $GLOBALS['SG_CANONICAL'] = sg_season_url(['t' => $sgSCurTerm['slug'], 'y' => $sgSYear]);
}

$this->need('header.php');

/* ---------- 区间内容 ---------- */
$sgSRange = $sgSMode === 'none'
    ? ['posts' => [], 'notes' => [], 'photos' => [], 'empty' => true, 'nearPrev' => [], 'nearNext' => []]
    : sg_season_range($sgSFrom, $sgSTo, $sgSYear);

/* 按「节气 × 候」分组：展陈区的小标题是「立冬 · 二候 · 地始冻」，不是读数 */
$sgSGroups = [];
foreach ($sgSRange['posts'] as $sgPost) {
    $sgKey = $sgPost['term'] . '-' . $sgPost['houIndex'];
    if (!isset($sgSGroups[$sgKey])) {
        $sgT = $sgSTerms[$sgPost['term']];
        $sgSGroups[$sgKey] = [
            'label' => $sgT['name'] . ' · ' . ($sgSHouNames[$sgPost['houIndex']] ?? '一候') . ' · ' . $sgT['hou'][$sgPost['houIndex']],
            'order' => $sgPost['term'] * 10 + $sgPost['houIndex'],
            'posts' => [],
            'houIndex' => (int) $sgPost['houIndex'],
            'id' => 'hou-' . $sgPost['term'] . '-' . $sgPost['houIndex'], /* P1-16 锚点 id */
        ];
    }
    $sgSGroups[$sgKey]['posts'][] = $sgPost;
}
uasort($sgSGroups, static fn(array $a, array $b): int => $a['order'] <=> $b['order']);

/* P1-16 三候尺的候数据（三候名 + 日期区间 + 当前候）；文案字段在下方 $sgSRangeEyebrow 定好后再合。 */
$sgSHouRail = [];
$sgSHouCurrent = -1;
if ($sgSMode !== 'none' && isset($sgSTerms[$sgSTerm])) {
    $sgCurTermData = $sgSTerms[$sgSTerm];
    for ($sgHi = 0; $sgHi < 3; $sgHi++) {
        $sgHouFrom = (int) $sgCurTermData['ts'] + $sgHi * 5 * 86400;
        $sgHouTo = $sgHi === 2 ? (int) $sgCurTermData['end'] : $sgHouFrom + 5 * 86400;
        $sgSHouRail[$sgHi] = [
            'ord' => $sgSHouNames[$sgHi] ?? '一候',
            'name' => $sgCurTermData['hou'][$sgHi],
            'url' => sg_season_url(['d' => sg_season_local_date($sgHouFrom)]),
            'date' => sg_season_local_date($sgHouFrom, 'm.d') . ' – ' . sg_season_local_date($sgHouTo - 86400, 'm.d'),
        ];
    }
    /* 当令：用今天的候；看别的段：按区间起始落在第几候 */
    if ($sgSMode === 'day') {
        $sgSHouCurrent = $sgSHouIndex;
    } elseif ($sgSYear === $sgSThisYear && $sgSNow && (int) $sgSNow['term'] === $sgSTerm) {
        $sgSHouCurrent = (int) $sgSNow['houIndex'];
    } else {
        $sgDayInTerm = max(1, min(16, (int) floor(($sgSFrom - $sgCurTermData['ts']) / 86400) + 1));
        $sgSHouCurrent = min(2, intdiv($sgDayInTerm - 1, 5));
    }
}

/* ---------- 对照表 ---------- */
$sgTableGongs = [];
$sgSNextWinter = isset($sgSTerms[18]) && $sgSTerms[18]['end'] <= time() ? sg_season_buckets($sgSYear + 1) : [];
$sgSNowGongYear = $sgSThisYear - (int) (($sgSNow['term'] ?? null) === 19);
foreach ($sgSGongs as $sgGI => $sgG) {
    $sgStart = $sgSTerms[$sgGI * 2] ?? [];
    $sgTableGongs[] = [
        'name' => $sgG[1],
        'startName' => (string) ($sgStart['name'] ?? ''),
        'startDate' => $sgStart ? sg_season_local_date((int) $sgStart['ts'], 'm.d') : '',
        'span' => $sgStart ? $sgStart['name'] . ' → ' . ($sgSTerms[$sgGI * 2 + 1]['name'] ?? '') : '',
        'count' => $sgGI === 9 ? count($sgSCounts['terms'][18] ?? []) + count($sgSNextWinter['terms'][19] ?? []) : count($sgSCounts['gongs'][$sgGI] ?? []),
        'selected' => $sgSMode === 'gong' && $sgGI === $sgSGIndex,
        'now' => $sgSYear === $sgSNowGongYear && $sgSNow && (int) $sgSNow['gong'] === $sgGI,
        'url' => sg_season_url(['g' => $sgG[0], 'y' => $sgSYear]),
    ];
}
$sgTableTerms = [];
foreach ($sgSTerms as $sgI => $sgT) {
    $sgTableTerms[] = [
        'name' => $sgT['name'],
        'startDate' => sg_season_local_date((int) $sgT['ts'], 'm.d'),
        'lon' => $sgT['lon'],
        'gongName' => $sgSGongs[$sgT['gong']][1],
        'count' => count($sgSCounts['terms'][$sgI] ?? []),
        'selected' => $sgSMode === 'term' && $sgI === $sgSTerm,
        'url' => sg_season_url(['t' => $sgT['slug'], 'y' => $sgSYear]),
    ];
}

/* 年份切换保留当前选择参数（§5 F5） */
$sgSYears = sg_season_years();
if ($sgSYears && !in_array($sgSYear, $sgSYears, true)) {
    $sgSYears[] = $sgSYear;
    sort($sgSYears);
}
$sgSYearUrl = static function (int $y) use ($sgSMode, $sgSCurTerm, $sgSCurGong, $sgSGIndex, $sgSD): string {
    if ($sgSMode === 'gong') {
        return sg_season_url(['g' => $sgSCurGong[0], 'y' => $y]);
    }
    if ($sgSMode === 'day' && $sgSD !== '') {
        return sg_season_url(['t' => $sgSCurTerm['slug'] ?? '', 'y' => $y]);
    }
    return sg_season_url(['t' => $sgSCurTerm['slug'] ?? '', 'y' => $y]);
};
$sgSShowGong = sg_opt('sgGongRing', 'gong') !== 'off';

/* 幕二的小标题在三幕输出之前就要定好（片段从 $GLOBALS 取，模板局部变量传不进去） */
if ($sgSMode === 'gong') {
    $sgSRangeEyebrow = '这一宫';
    $sgSRangeTitle = $sgSCurGong[1] . '宫';
    $sgSRangeSub = $sgSTerms[$sgSTerm]['name'] . ' – ' . $sgSTerms[$sgSTerm + 1]['name'] . ' · ' . $sgSCurGong[2];
} elseif ($sgSMode === 'day') {
    $sgSRangeEyebrow = '这一候';
    $sgSRangeTitle = $sgSCurTerm['name'] . ' · ' . ($sgSHouNames[$sgSHouIndex] ?? '一候');
    $sgSRangeSub = $sgSDateRange(['ts' => $sgSFrom], ['end' => $sgSTo]) . ' · ' . $sgSCurTerm['hou'][$sgSHouIndex];
} elseif ($sgSMode === 'none') {
    $sgSRangeEyebrow = '这一年';
    $sgSRangeTitle = (string) $sgSYear;
    $sgSRangeSub = '';
} else {
    $sgSRangeEyebrow = '这一段';
    $sgSRangeTitle = $sgSCurTerm['name'];
    $sgSRangeSub = $sgSDateRange($sgSCurTerm, $sgSCurTerm) . ' · ' . $sgSCurTerm['gloss'];
}

/* 组装 rangeMeta（含三候尺所需 hou 数组） */
$sgSRangeMeta = [
    'eyebrow' => $sgSRangeEyebrow,
    'title' => $sgSRangeTitle,
    'sub' => $sgSRangeSub,
    'hou' => $sgSHouRail,
    'houCurrent' => $sgSHouCurrent,
];

$sgSWheel = [
    'term' => $sgSCurTerm,
    'title' => $sgSMode === 'gong' ? $sgSRangeTitle : ($sgSCurTerm['name'] ?? ''),
    'gloss' => $sgSMode === 'gong' ? $sgSCurGong[2] : ($sgSMode === 'day' ? $sgSHouName . ' · ' . $sgSCurTerm['hou'][$sgSHouIndex] : ($sgSCurTerm['gloss'] ?? '')),
    'range' => $sgSDateRange(['ts' => $sgSFrom], ['end' => $sgSTo]),
    'days' => (int) round(($sgSTo - $sgSFrom) / 86400),
    'gong' => $sgSShowGong ? $sgSCurGong : null,
    'mode' => $sgSMode,
    'subtitle' => sg_page_sub($this, ''),
    'now' => $sgSNow,
];

/* 三幕与三个片段共用的页面态。Typecho 的 $this->need() 在 Widget 方法作用域里 require，
   模板局部变量传不进去，所以统一走 $GLOBALS（与 page-notes.php 的 SG_NOTES_HEAD 同惯例）。 */
$GLOBALS['SG_SEASON'] = [
    'year' => $sgSYear,
    'wheel' => $sgSWheel,
    'range' => $sgSRange,
    'groups' => $sgSGroups,
    'rangeMeta' => $sgSRangeMeta,
    'table' => ['gongs' => $sgTableGongs, 'terms' => $sgTableTerms],
];
?>
<main id="sg-main" tabindex="-1" class="sg-main sg-main--pad sg-season" data-sg-page="season">
  <div class="sg-season-sheet">
  <?php if ($sgSMode === 'none') : ?>
  <div class="sg-season-empty">
    <h1>岁轮</h1>
    <p>这一年还没有节气数据。</p>
    <p><a href="<?php echo sg_e(sg_season_url()); ?>">回到当令 →</a></p>
  </div>
  </div>
  <?php else : ?>
  <?php $this->need('partials/season-wheel.php'); ?>

  <?php if ($sgSYears) : ?>
  <nav class="sg-wheel-years" aria-label="年份">
    <?php
    $sgSYearAt = array_search($sgSYear, $sgSYears, true);
    $sgSYearPrev = $sgSYearAt !== false && $sgSYearAt > 0 ? (int) $sgSYears[$sgSYearAt - 1] : 0;
    $sgSYearNext = $sgSYearAt !== false && $sgSYearAt < count($sgSYears) - 1 ? (int) $sgSYears[$sgSYearAt + 1] : 0;
    ?>
    <a class="sg-wheel-year-step<?php echo $sgSYearPrev ? '' : ' is-disabled'; ?>" href="<?php echo $sgSYearPrev ? sg_e($sgSYearUrl($sgSYearPrev)) : '#'; ?>"<?php echo $sgSYearPrev ? '' : ' aria-disabled="true" tabindex="-1"'; ?> rel="prev">‹</a>
    <div class="sg-years-row">
      <?php foreach ($sgSYears as $sgY) : ?>
      <a class="sg-year<?php echo $sgY === $sgSYear ? ' is-current' : ''; ?>" href="<?php echo sg_e($sgSYearUrl($sgY)); ?>"<?php echo $sgY === $sgSYear ? ' aria-current="true"' : ''; ?>><?php echo (int) $sgY; ?></a>
      <?php endforeach; ?>
    </div>
    <a class="sg-wheel-year-step<?php echo $sgSYearNext ? '' : ' is-disabled'; ?>" href="<?php echo $sgSYearNext ? sg_e($sgSYearUrl($sgSYearNext)) : '#'; ?>"<?php echo $sgSYearNext ? '' : ' aria-disabled="true" tabindex="-1"'; ?> rel="next">›</a>
  </nav>
  <?php endif; ?>

  <?php /* 幕二 · 年表：与舞台同处一张纸，展陈与对照表仍挂同一条时间轴脊柱 */ ?>
  <section class="sg-season-chronicle" data-sg-reveal>
    <?php $this->need('partials/season-range.php'); ?>
    <?php $this->need('partials/season-table.php'); ?>
  </section>
  </div>
  <?php /* 纸面到此合上；跋在纸外，单独一条低对比页脚 */ ?>

  <footer class="sg-season-colophon" data-sg-reveal>
    <div class="sg-season-note">
      <p>采用回归黄道，春分点为白羊宫 0°，与节气同源；不使用恒星黄道。</p>
      <p>宫界按中气实日逐年计算，不采用固定月日的通行星座表。</p>
      <p>此处为黄道十二宫（signs），非天文星座；黄道带上实际有 13 个星座，含蛇夫座。宫名取通行译名，古译作室女 / 人马 / 磨羯 / 宝瓶。</p>
      <p>长卷按日期排列，四季从立春、立夏、立秋、立冬起算。对照表按黄经排列，春分为 0°。</p>
    </div>
  </footer>
  <?php endif; ?>
</main>
<?php $this->need('footer.php'); ?>
