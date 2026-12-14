<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
define('__TYPECHO_ROOT_DIR__', dirname(__DIR__));
date_default_timezone_set('UTC');
require __TYPECHO_ROOT_DIR__ . '/lib/config.php';
require SG_ROOT . '/lib/season.php';
require SG_ROOT . '/lib/icons.php';
require SG_ROOT . '/lib/fields.php';
require SG_ROOT . '/lib/gallery.php';
set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
    throw new ErrorException($message, 0, $severity, $file, $line);
});

final class SeasonOptions
{
    public static function alloc(): object
    {
        return (object) ['timezone' => 28800, 'index' => '/', 'siteUrl' => '/season/', 'themeUrl' => '/usr/themes/soraglass/', 'sgGongRing' => $_GET['ring'] ?? 'gong'];
    }
}
final class SeasonDb
{
    public static function get(): self { return new self(); }
    public function getPrefix(): string { return 'fixture_'; }
    public function query(string $sql): string { return $sql; }
    public function fetchAll(string $sql): array
    {
        $rows = [];
        $limited = preg_match('/c.created >= (\d+) AND c.created < (\d+)/', $sql, $range);
        foreach ([
            ['2024-12-25', '冬至小记'], ['2025-01-09', '小寒 <窗花>'], ['2025-01-11', '天光', true],
            ['2025-02-04', '立春'], ['2025-08-08', '在山里等一场秋雨'], ['2025-08-12', '第一片黄叶'],
        ] as $index => $item) {
            $created = strtotime($item[0] . ' 09:00 +0800');
            if ($limited && ($created < $range[1] || $created >= $range[2])) continue;
            $rows[] = ['cid' => $index + 1, 'created' => $created, 'title' => $item[1], 'is_notes' => $item[2] ?? false];
        }
        return $rows;
    }
}
final class SeasonCommon
{
    public static function url(string $path, string $index): string { return $path; }
}
class_alias(SeasonOptions::class, 'Widget\\Options');
class_alias(SeasonDb::class, 'Typecho\\Db');
class_alias(SeasonCommon::class, 'Typecho\\Common');

final class SeasonPage
{
    public object $fields;
    public bool $withPhoto = false;
    public function need(string $file): void
    {
        if ($this->withPhoto && $file === 'partials/season-wheel.php') {
            $GLOBALS['SG_SEASON']['range']['photos'] = [['url' => '/img/bg-1.svg', 'thumb' => '/img/bg-1.svg', 'caption' => '测试相片 · 渡口浅滩']];
        }
        if (str_starts_with($file, 'partials/')) require SG_ROOT . '/' . $file;
    }
    public function render(string $query): string
    {
        parse_str($query, $_GET);
        $this->fields = (object) ['subtitle' => ''];
        ob_start();
        require SG_ROOT . '/page-season.php';
        return ob_get_clean();
    }
}

function expectSeason(bool $condition, string $message): void
{
    if (!$condition) throw new RuntimeException($message);
}

$page = new SeasonPage();
if (isset($argv[1])) {
    $page->withPhoto = ($argv[2] ?? '') === 'photo';
    $main = $page->render($argv[1]);
    echo json_encode(['main' => $main, 'title' => $GLOBALS['SG_DOC_TITLE'], 'canonical' => $GLOBALS['SG_CANONICAL']], JSON_THROW_ON_ERROR);
    exit;
}

$now = sg_season_now(sg_season_day_ts(2027, 1, 2));
$river = $page->render('t=liqiu&y=2025');
expectSeason(str_contains($river, 'class="sg-season-painting"') && str_contains($river, 'data-year="2025"'), 'river painting uses selected year');
expectSeason(str_contains($river, 'class="sg-river-boat" href="/archives/6/"'), 'paper boat opens the latest real article');
$hasComparison = preg_match('/class="sg-river-tide" href="\/season\/\?t=liqiu&amp;y=(\d{4})"/', $river, $comparisonYear) === 1;
expectSeason($hasComparison && (int) $comparisonYear[1] !== 2025 && (int) $comparisonYear[1] >= 1900 && (int) $comparisonYear[1] <= 2100, 'water compares the same term in another real year');
expectSeason(!str_contains($page->render('t=chunfen&y=2026'), 'class="sg-river-boat"'), 'no paper boat without a real article');
expectSeason(!str_contains($river, 'class="sg-river-photo"'), 'no invented photograph without gallery data');
$GLOBALS['SG_SEASON']['range']['photos'] = [['url' => '/photo/full.jpg', 'thumb' => '/photo/small.jpg', 'caption' => '春日 <浅滩>']];
ob_start();
$page->need('partials/season-wheel.php');
$photo = ob_get_clean();
expectSeason(str_contains($photo, 'class="sg-river-photo"') && str_contains($photo, 'href="/photo/full.jpg"') && str_contains($photo, 'src="/photo/small.jpg"'), 'hanging photograph uses real gallery URLs');
expectSeason(str_contains($photo, '春日 &lt;浅滩&gt;') && !str_contains($photo, '春日 <浅滩>'), 'photo caption is escaped');
$GLOBALS['SG_SEASON']['range']['photos'][0]['thumb'] = '';
ob_start();
$page->need('partials/season-wheel.php');
$photoFallback = ob_get_clean();
expectSeason(str_contains($photoFallback, 'src="/photo/full.jpg"'), 'hanging photograph falls back to the real original');
expectSeason([$now['year'], $now['term'], $now['houIndex'], $now['nextDays']] === [2026, 18, 2, 3], 'January before Xiaohan');
$winter = $page->render('t=dongzhi&y=2026');
expectSeason(str_contains($winter, '12.22 – 01.04') && str_contains($winter, 'data-step="1" href="/season/?t=xiaohan&amp;y=2027"'), 'winter to next year');
$day = $page->render('d=2027-01-02');
expectSeason(str_contains($day, '冬至 · 三候') && $GLOBALS['SG_CANONICAL'] === '/season/?t=dongzhi&y=2026', 'day canonical');
expectSeason(str_contains($page->render('d=2026-05-20'), '05.15 – 05.20'), 'last day of a 16-day term');
$winterGong = $page->render('g=capricorn&y=2024');
expectSeason(str_contains($winterGong, '小寒手记') && str_contains($winterGong, '小寒 &lt;窗花&gt;'), 'featured entry label and encoding');
expectSeason(count($GLOBALS['SG_SEASON']['range']['posts']) === 2 && count($GLOBALS['SG_SEASON']['range']['notes']) === 1, 'cross-year posts and notes');
expectSeason($GLOBALS['SG_SEASON']['table']['gongs'][9]['count'] === 2, 'gong table count');
expectSeason(str_contains($page->render('t=xiaohan&y=2025'), 'href="/season/?g=capricorn&amp;y=2024"'), 'Xiaohan links to previous winter');
expectSeason(str_contains($page->render('t=liqiu&y=2025'), '<h2><a href="/archives/6/">第一片黄叶</a></h2>'), 'latest article');
expectSeason(!str_contains($page->render('t=liqiu&y=2025&ring=off'), '>狮子宫</a>'), 'hidden gong entry');
$firstYear = $page->render('t=xiaohan&y=1900');
$lastYear = $page->render('t=dongzhi&y=2100');
expectSeason(str_contains($firstYear, '01.06') && !str_contains($lastYear, 'data-step="1"'), 'term table boundaries');
expectSeason(!str_contains($firstYear, 'data-step="-1"') && !str_contains($firstYear, 'y=1899'), 'first term cannot navigate before the calendar');
expectSeason(!str_contains($lastYear, 'y=2101'), 'last term cannot navigate beyond the calendar');
expectSeason(str_contains($firstYear, 'class="sg-river-tide" href="/season/?t=xiaohan&amp;y=1901"') && str_contains($lastYear, 'class="sg-river-tide" href="/season/?t=dongzhi&amp;y=2099"'), 'water year comparison stays inside the calendar boundaries');
foreach (sg_season_terms(2026) as $term) {
    $html = $page->render('t=' . $term['slug'] . '&y=2026');
    expectSeason(str_contains($html, 'data-sg-orbit-title>' . $term['name'] . '</span>'), $term['slug']);
    expectSeason(substr_count($html, 'class="sg-range-hou-btn') === 3, 'three links per term');
    expectSeason(str_contains($html, '这一段还没有落笔。'), 'empty term');
}
echo "Season template and date checks passed.\n";
