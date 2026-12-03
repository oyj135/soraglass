<?php
/**
 * Isolated overview browser fixture. Never loaded by the theme.
 * Usage: php scripts/test-overview-fixture.php <loopback-base> <request-path>
 * Only the two public aggregation functions are stubbed; the real partial and
 * manifest main entry render every page. All values below are explicit QA data.
 */
declare(strict_types=1);

define('SG_ROOT', dirname(__DIR__));
define('__TYPECHO_ROOT_DIR__', SG_ROOT);
error_reporting(E_ALL);
ini_set('display_errors', 'stderr');
set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
    throw new ErrorException($message, 0, $severity, $file, $line);
});
$fixtureBase = rtrim((string) ($argv[1] ?? 'http://127.0.0.1:8199'), '/');
$fixtureRequest = (string) ($argv[2] ?? '/overview/sample/');
$fixturePath = (string) (parse_url($fixtureRequest, PHP_URL_PATH) ?: '/overview/sample/');
parse_str((string) (parse_url($fixtureRequest, PHP_URL_QUERY) ?: ''), $_GET);
$fixtureState = explode('/', trim($fixturePath, '/'))[1] ?? 'sample';
if (!in_array($fixtureState, ['sample', 'empty', 'disabled', 'unavailable'], true)) $fixtureState = 'sample';

function sg_e($value): string { return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function sg_words_format(int $words): string { return number_format($words); }
function fixture_dates(int $days): array
{
    $today = new DateTimeImmutable('2026-12-03', new DateTimeZone('+08:00'));
    $dates = [];
    for ($index = $days - 1; $index >= 0; --$index) $dates[] = $today->modify('-' . $index . ' days')->format('Y-m-d');
    return $dates;
}
function fixture_posts(string $mode): array
{
    global $fixtureBase;
    $longTitle = '超长完整文章标题：从真实数据到图表可读性的旅程 🌌 ' . str_repeat('UnbrokenTitle', 9);
    $prefix = $mode === 'period' ? '周期' : '累计';
    $values = $mode === 'period' ? [305, 207, 101] : [1905, 1707, 1401];
    return [
        ['cid' => 101, 'title' => $prefix . '第一篇 · ' . $longTitle, 'views' => $values[0], 'url' => $fixtureBase . '/archives/101/'],
        ['cid' => 102, 'title' => $prefix . '第二篇 <QA & escaped title>', 'views' => $values[1], 'url' => $fixtureBase . '/archives/102/'],
        ['cid' => 103, 'title' => $prefix . '第三篇：夜色与纸张', 'views' => $values[2], 'url' => $fixtureBase . '/archives/103/'],
    ];
}
function sg_overview_data(int $days = 30): array
{
    global $fixtureState;
    if ($fixtureState === 'unavailable') return ['available' => false];
    $empty = $fixtureState === 'empty';
    $dates = fixture_dates($days);
    $calendarDates = fixture_dates(365);
    return [
        'available' => true, 'days' => $days, 'posts' => $empty ? 0 : 47,
        'words' => $empty ? 0 : 123456, 'views' => $empty ? 0 : 5013, 'comments' => $empty ? 0 : 89,
        'dates' => $dates, 'labels' => array_map(static fn(string $date): string => substr($date, 5), $dates),
        'published' => array_map(static fn(int $index): int => $empty ? 0 : ($index % 5 === 0 ? 2 : 0), array_keys($dates)),
        'categories' => $empty ? [] : [
            ['name' => '探索灵感与漫长旅途的超长分类名称 ' . str_repeat('LongCategory', 7), 'count' => 19],
            ['name' => '前端与交互', 'count' => 12], ['name' => '生活随笔', 'count' => 9],
            ['name' => '星空与摄影', 'count' => 5], ['name' => '未分类', 'count' => 2],
        ],
        'topPosts' => $empty ? [] : fixture_posts('cumulative'),
        'calendar' => [
            'range' => [$calendarDates[0], $calendarDates[364]],
            'values' => array_map(static fn(int $index): array => [$calendarDates[$index], $empty ? 0 : ($index % 11 === 0 ? $index % 5 + 1 : 0)], array_keys($calendarDates)),
        ],
    ];
}
function sg_analytics_data(int $days = 30): array
{
    global $fixtureState;
    $enabled = $fixtureState !== 'disabled';
    $available = $fixtureState !== 'unavailable';
    $sample = $fixtureState === 'sample';
    $dates = fixture_dates($days);
    $recent = [
        ['pv' => 120, 'uv' => 80, 'seconds' => 600, 'sessions' => 10],
        ['pv' => 0, 'uv' => 0, 'seconds' => 0, 'sessions' => 0],
        ['pv' => 240, 'uv' => 160, 'seconds' => 2400, 'sessions' => 20],
        ['pv' => 360, 'uv' => 240, 'seconds' => 6000, 'sessions' => 30],
    ];
    $traffic = [];
    foreach ($dates as $index => $date) {
        $traffic[] = $sample && $index >= $days - 4 ? $recent[$index - $days + 4] : ['pv' => null, 'uv' => null, 'seconds' => null, 'sessions' => null];
    }
    return [
        'enabled' => $enabled, 'available' => $available, 'days' => $days, 'timezone' => '+08:00',
        'startedAt' => $sample ? $dates[$days - 4] : null,
        'dates' => $dates, 'labels' => array_map(static fn(string $date): string => substr($date, 5), $dates),
        'traffic' => $traffic,
        'totals' => ['pv' => $sample ? 720 : 0, 'uv' => $sample ? 480 : 0, 'seconds' => $sample ? 9000 : 0, 'sessions' => $sample ? 60 : 0],
        'sources' => $sample ? [['name' => '直接访问', 'value' => 360], ['name' => '站内跳转', 'value' => 180], ['name' => '搜索引擎', 'value' => 120], ['name' => '社交媒体', 'value' => 60]] : [],
        'devices' => $sample ? [['name' => '桌面端', 'value' => 480], ['name' => '移动端', 'value' => 210], ['name' => '平板', 'value' => 30]] : [],
        'topPosts' => $sample ? fixture_posts('period') : [],
    ];
}
final class OverviewFixtureContext
{
    public object $options;
    public string $title = '空璃小站数据总览';
    public string $permalink;
    public function __construct(string $base, string $state)
    {
        $this->options = (object) ['siteUrl' => $base . '/', 'title' => 'Soraglass QA'];
        $this->permalink = $base . '/overview/' . $state . '/';
    }
    public function render(): void { include SG_ROOT . '/partials/views/overview.php'; }
}
$manifest = json_decode((string) file_get_contents(SG_ROOT . '/dist/.vite/manifest.json'), true, 512, JSON_THROW_ON_ERROR);
$entry = $manifest['src/scripts/main.ts'] ?? null;
if (!$entry || empty($entry['file']) || empty($entry['css'])) throw new RuntimeException('Build dist main CSS/JS before rendering the overview fixture.');
$config = [
    'themeUrl' => $fixtureBase . '/', 'themeColors' => ['#648e85', '#a76455'], 'bgImages' => [],
    'danmaku' => [], 'effects' => false, 'clickEffect' => false, 'season' => '', 'placeholder' => '', 'playlist' => [], 'nav' => [],
    'analytics' => ['enabled' => false],
];
$jsonFlags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT;
?>
<!DOCTYPE html>
<html lang="zh-CN" class="sg-ready" data-sg-blur="none">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light dark">
<title>Overview browser QA · <?php echo sg_e($fixtureState); ?></title>
<?php foreach ($entry['css'] as $css) : ?><link rel="stylesheet" data-sg-style href="/dist/<?php echo sg_e($css); ?>">
<?php endforeach; ?>
<script type="application/json" data-sg-config><?php echo json_encode($config, $jsonFlags); ?></script>
<script>window.SG=JSON.parse(document.querySelector('[data-sg-config]').textContent);</script>
<script type="module" src="/dist/<?php echo sg_e($entry['file']); ?>"></script>
</head>
<body class="sg-body">
<a class="sg-skip" href="#sg-main">跳到正文</a>
<div class="sg-bg" aria-hidden="true"><div class="sg-gradient"></div><div class="sg-glow sg-glow-a"></div><div class="sg-glow sg-glow-b"></div></div>
<?php if ($fixturePath === '/' || str_starts_with($fixturePath, '/away/')) : ?>
<main id="sg-main" tabindex="-1" class="sg-main sg-overview" data-sg-page="fixture-away"><h1>Overview lifecycle QA destination</h1><a href="/overview/sample/?period=30" data-qa-return>Return to overview</a></main>
<?php else : (new OverviewFixtureContext($fixtureBase, $fixtureState))->render(); endif; ?>
<div class="sg-toast" data-sg-toast role="status" aria-live="polite"></div>
</body>
</html>
