<?php
/**
 * 时光机
 * @package custom
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

if (!defined('SG_ROOT')) {
    require_once __DIR__ . '/functions.php';
}
$this->need('header.php');

/* ---------- 行内格式：转义后加粗 / 代码 ---------- */

$sgTimeInline = static function (string $text): string {
    $text = sg_e($text);
    $text = preg_replace('/\*\*(.+?)\*\*/u', '<strong>$1</strong>', $text) ?? $text;
    return preg_replace('/`([^`]+)`/u', '<code>$1</code>', $text) ?? $text;
};

$sgTimeSubs = static function (string $body): array {
    $parts = preg_split('/((?:^|(?<=[。；：！？—;:!?]))\h*[①-⑳㉑-㉟㊱-㊿]|\*\*\(\d+\).*?\*\*)/u', $body, -1, PREG_SPLIT_DELIM_CAPTURE);
    if (!$parts || count($parts) === 1) {
        return [];
    }
    static $numbers = null;
    $numbers ??= array_flip(preg_split('//u', '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔㉕㉖㉗㉘㉙㉚㉛㉜㉝㉞㉟㊱㊲㊳㊴㊵㊶㊷㊸㊹㊺㊻㊼㊽㊾㊿', -1, PREG_SPLIT_NO_EMPTY));
    $subs = [];
    if (trim($parts[0]) !== '') {
        $subs[] = ['num' => 0, 'title' => '', 'text' => trim($parts[0])];
    }
    for ($index = 1; $index < count($parts); $index += 2) {
        $marker = trim($parts[$index]);
        $text = $parts[$index + 1];
        $title = '';
        if (isset($numbers[$marker])) {
            $num = $numbers[$marker] + 1;
            if (preg_match('/^([^：*`]{1,72})(：.*)$/u', $text, $matches)) {
                $title = trim($matches[1]);
                $text = $matches[2];
            }
        } elseif (preg_match('/^\*\*\((\d+)\)\s*(.*?)\*\*$/u', $marker, $matches)) {
            $num = (int) $matches[1];
            $title = trim($matches[2]);
        } else {
            $num = 0;
            $text = $marker . $text;
        }
        $subs[] = ['num' => $num, 'title' => $title, 'text' => $text];
    }
    return $subs;
};

$sgTimeParse = static function (string $raw) use ($sgTimeInline, $sgTimeSubs): array {
    $groups = [];
    $date = null;
    foreach (preg_split('/\r\n|\r|\n/', $raw) ?: [] as $line) {
        $line = trim($line);
        if ($line === '' || strpos($line, '# ') === 0) {
            continue; // 空行与文档一级标题不渲染
        }
        if (preg_match('/^#{2,3}\s+(.+)$/u', $line, $heading)) {
            $date = trim($heading[1]);
            continue;
        }
        if ($date === null) {
            continue; // 标题前的散行不渲染
        }
        $text = preg_replace('/^(?:\d+[.、．]\s*|[-*]\s+)/u', '', $line) ?? $line;
        if ($text === '') {
            continue;
        }
        /* 轮次 = 标题（首段）+ 正文（按小序号拆子项） */
        $lead = $text;
        $body = '';
        if (preg_match('/^(?:\*\*(.+?)\*\*|(.+?）))\s*：\s*(.*)$/u', $text, $matches)) {
            $lead = trim($matches[1] !== '' ? $matches[1] : $matches[2]);
            $body = trim($matches[3]);
        }
        $groups[$date][] = [
            'lead' => $sgTimeInline($lead),
            'body' => $body,
            'subs' => $body !== '' ? $sgTimeSubs($body) : [],
        ];
    }
    krsort($groups, SORT_STRING);
    return $groups;
};

$sgTimeFile = __DIR__ . '/data/history.md';
$sgTimeRaw = is_readable($sgTimeFile) ? (string) file_get_contents($sgTimeFile) : '';
$sgTimeGroups = $sgTimeRaw !== '' ? $sgTimeParse($sgTimeRaw) : [];

/* ---------- 统计与年份聚合 ---------- */

$sgTimeTotal = 0;
$sgTimeYears = [];
$sgTimeMilestones = [];
foreach ($sgTimeGroups as $sgDate => $sgItems) {
    $sgYear = substr($sgDate, 0, 4);
    $sgTimeTotal += count($sgItems);
    $sgTimeYears[$sgYear] ??= ['count' => 0, 'dates' => []];
    $sgTimeYears[$sgYear]['count'] += count($sgItems);
    $sgTimeYears[$sgYear]['dates'][] = $sgDate;
    if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $sgDate, $sgParts)
        && checkdate((int) $sgParts[2], (int) $sgParts[3], (int) $sgParts[1])) {
        $sgTimeMilestones[$sgYear] = $sgDate;
    }
}

$sgTimeEarliest = array_key_last($sgTimeGroups) ?? '';
$sgTimeLatest = array_key_first($sgTimeGroups) ?? '';
$sgTimeSpanDays = 0;
$sgTimeSpanY = 0;
$sgTimeSpanM = 0;
$sgTimeSpanD = 0;
$sgTimeSinceDays = 0;
if ($sgTimeEarliest !== '' && $sgTimeLatest !== '') {
    try {
        $sgA = new DateTimeImmutable($sgTimeEarliest);
        $sgB = new DateTimeImmutable($sgTimeLatest);
        $sgTimeDiff = $sgA->diff($sgB);
        $sgTimeSpanDays = (int) $sgTimeDiff->days;
        $sgTimeSpanY = (int) $sgTimeDiff->y;
        $sgTimeSpanM = (int) $sgTimeDiff->m;
        $sgTimeSpanD = (int) $sgTimeDiff->d;
        $sgTimeSinceDays = (int) $sgB->diff(new DateTimeImmutable(date('Y-m-d')))->days;
    } catch (Throwable $e) {
        // 日期解析失败时统计留 0，不阻塞页面
    }
}

/* ---------- 使用过的模型与占比（后台 sgTimeModels，留空不输出） ---------- */

$sgTimeModels = [];
foreach (preg_split('/\r\n|\r|\n/', trim(sg_opt('sgTimeModels', ''))) ?: [] as $sgModelLine) {
    $sgModelLine = trim($sgModelLine);
    if ($sgModelLine === '' || strpos($sgModelLine, '|') === false) {
        continue;
    }
    $sgModelParts = explode('|', $sgModelLine, 2);
    $sgModelName = trim($sgModelParts[0]);
    $sgModelRatio = (float) str_replace('%', '', trim($sgModelParts[1] ?? ''));
    if ($sgModelName === '' || $sgModelRatio <= 0) {
        continue;
    }
    $sgTimeModels[] = ['name' => $sgModelName, 'ratio' => min(100, $sgModelRatio)];
}
usort($sgTimeModels, static fn (array $a, array $b): int => $b['ratio'] <=> $a['ratio']);
?>
<main id="sg-main" tabindex="-1" class="sg-main sg-main--pad" data-sg-page="time">
  <?php /* 大底板：整页内容收纳进一张纸面卡（与书签盒同语言，2026-11-25）；纯视觉容器，无 data 挂点。 */ ?>
  <div class="sg-time-sheet">
  <?php /* 页头：徽章 + 大标题 + 统计行 + 年份筛选（版式参考源站「旧时光」年报） */ ?>
  <header class="sg-time-hero">
    <span class="sg-time-badge">SITE CHANGELOG</span>
    <h1 class="sg-time-title"><?php echo sg_e((string) $this->title); ?></h1>
    <?php if ($sgTimeTotal > 0) : ?>
    <p class="sg-time-stats">
      <span>从 <b><?php echo sg_e($sgTimeEarliest); ?></b> 记到 <b><?php echo sg_e($sgTimeLatest); ?></b></span>
      <i>·</i>
      <span>历时 <b><?php echo $sgTimeSpanDays; ?></b> 天<?php
        if ($sgTimeSpanY > 0 && $sgTimeSpanM > 0) : ?>（约 <?php echo $sgTimeSpanY; ?> 年 <?php echo $sgTimeSpanM; ?> 个月）<?php
        elseif ($sgTimeSpanY > 0 && $sgTimeSpanD > 0) : ?>（约 <?php echo $sgTimeSpanY; ?> 年 <?php echo $sgTimeSpanD; ?> 天）<?php
        elseif ($sgTimeSpanY > 0) : ?>（整 <?php echo $sgTimeSpanY; ?> 年）<?php
        elseif ($sgTimeSpanM > 0) : ?>（约 <?php echo $sgTimeSpanM; ?> 个月）<?php
        endif; ?></span>
      <i>·</i>
      <span><?php echo $sgTimeSinceDays > 0 ? '更新 <b>' . $sgTimeSinceDays . '</b> 天前' : '更新于<b>今天</b>'; ?></span>
      <i>·</i>
      <span>共 <b><?php echo $sgTimeTotal; ?></b> 条记录</span>
      <i>·</i>
      <span>横跨 <b><?php echo count($sgTimeYears); ?></b> 个年份</span>
    </p>
    <div class="sg-time-yearpills" role="group" aria-label="按年份跳转" data-sg-time-pills>
      <?php $sgMaxYearCount = max(array_column(array_values($sgTimeYears), 'count')); ?>
      <?php foreach ($sgTimeYears as $sgYear => $sgInfo) : ?>
      <button class="sg-time-yearpill" type="button" data-sg-time-pill="<?php echo sg_e($sgYear); ?>" aria-pressed="false">
        <span class="sg-time-yearpill-year"><?php echo sg_e($sgYear); ?></span>
        <span class="sg-time-yearpill-count"><?php echo (int) $sgInfo['count']; ?> 条</span>
        <span class="sg-time-yearpill-bar" aria-hidden="true"><span style="width:<?php echo (int) round($sgInfo['count'] / max(1, $sgMaxYearCount) * 100); ?>%"></span></span>
      </button>
      <?php endforeach; ?>
    </div>
    <?php endif; ?>
  </header>

  <?php if ($sgTimeMilestones) : ?>
  <section class="sg-time-milestones" aria-label="站史里程碑">
    <h2 class="sg-time-section-title">站史 · 里程碑</h2>
    <ol class="sg-time-ms-list">
      <?php foreach ($sgTimeMilestones as $sgDate) : ?>
      <li class="sg-time-ms">
        <time class="sg-time-ms-date"><?php echo sg_e($sgDate); ?></time>
        <div class="sg-time-ms-body">
          <h3><?php echo $sgTimeGroups[$sgDate][0]['lead']; ?></h3>
          <p>当天共 <?php echo count($sgTimeGroups[$sgDate]); ?> 条记录</p>
        </div>
      </li>
      <?php endforeach; ?>
    </ol>
  </section>
  <?php endif; ?>

  <?php if ($sgTimeModels) : ?>
  <?php /* data-sg-model-chart：ECharts 柱状图挂点（2026-11-25）；下方横条列表保留为无 JS 降级与读屏内容。 */ ?>
  <section class="sg-time-models" aria-label="使用过的模型与占比" data-sg-model-chart>
    <h2 class="sg-time-section-title">使用过的模型</h2>
    <ul class="sg-time-model-list">
      <?php foreach ($sgTimeModels as $sgModel) : ?>
      <li class="sg-time-model">
        <span class="sg-time-model-name"><?php echo sg_e($sgModel['name']); ?></span>
        <span class="sg-time-model-bar" aria-hidden="true"><span style="width:<?php echo (int) $sgModel['ratio']; ?>%"></span></span>
        <span class="sg-time-model-ratio"><?php echo (int) $sgModel['ratio']; ?>%</span>
      </li>
      <?php endforeach; ?>
    </ul>
  </section>
  <?php endif; ?>

  <?php if ($sgTimeGroups) : ?>
  <?php foreach ($sgTimeYears as $sgYear => $sgYearInfo) : ?>
  <section class="sg-time-year" data-sg-time-year="<?php echo sg_e($sgYear); ?>">
    <div class="sg-time-year-head">
      <h2 class="sg-time-year-num"><?php echo sg_e($sgYear); ?></h2>
      <span class="sg-time-year-meta"><?php echo (int) $sgYearInfo['count']; ?> 条记录 · <?php echo count($sgYearInfo['dates']); ?> 天</span>
    </div>
    <ol class="sg-time">
      <?php foreach ($sgYearInfo['dates'] as $sgDate) : ?>
      <li class="sg-time-item"<?php echo $sgDate === $sgTimeLatest ? ' data-sg-time-latest' : ''; ?>>
        <h3 class="sg-time-when"><span class="sg-time-when-year"><?php echo sg_e($sgYear); ?></span><span class="sg-time-when-day"><?php echo sg_e(substr($sgDate, 5)); ?></span></h3>
        <?php if ($sgDate === $sgTimeLatest) : ?><span class="sg-time-latest">最新记录</span><?php endif; ?>
        <div class="sg-time-card">
          <ol class="sg-time-rounds">
            <?php foreach ($sgTimeGroups[$sgDate] as $sgRi => $sgItem) : ?>
            <li class="sg-time-round">
              <span class="sg-time-round-num" aria-hidden="true"><?php echo $sgRi + 1; ?></span>
              <div class="sg-time-round-body">
                <p class="sg-time-round-title"><?php echo $sgItem['lead']; ?><?php if ($sgRi === 0 && ($sgTimeMilestones[$sgYear] ?? null) === $sgDate) : ?> <span class="sg-time-ms-tag">里程碑</span><?php endif; ?></p>
                <?php if ($sgItem['subs']) : ?>
                <ol class="sg-time-subs">
                  <?php foreach ($sgItem['subs'] as $sgSub) : ?>
                  <li>
                    <span class="sg-time-sub-num" aria-hidden="true"><?php echo $sgSub['num'] > 0 ? $sgSub['num'] : '·'; ?></span>
                    <div class="sg-time-sub-text"><?php if ($sgSub['title'] !== '') : ?><strong><?php echo $sgTimeInline($sgSub['title']); ?></strong><?php endif; echo $sgTimeInline($sgSub['text']); ?></div>
                  </li>
                  <?php endforeach; ?>
                </ol>
                <?php elseif ($sgItem['body'] !== '') : ?>
                <p class="sg-time-round-text"><?php echo $sgTimeInline($sgItem['body']); ?></p>
                <?php endif; ?>
              </div>
            </li>
            <?php endforeach; ?>
          </ol>
        </div>
      </li>
      <?php endforeach; ?>
    </ol>
  </section>
  <?php endforeach; ?>
  <?php else : ?>
  <div class="sg-time-empty">
    <p>时光轴还没有记录。</p>
    <p class="sg-time-empty-hint">在仓库 <code>docs/HISTORY.md</code> 里按「## 日期 + - 条目」补几行，跑 <code>npm run release</code> 重新打包即可看到这里。</p>
  </div>
  <?php endif; ?>
  </div>
</main>

<?php $this->need('footer.php'); ?>
