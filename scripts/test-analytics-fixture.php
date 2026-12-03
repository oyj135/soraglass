<?php
/**
 * Isolated analytics integration fixture. Uses the real Typecho Db and Query
 * classes, never the site's config.inc.php or existing database.
 *
 * SG_ANALYTICS_TEST_TYPECHO must name a Typecho root containing var/Typecho/Db.php.
 * SG_ANALYTICS_TEST_DB must name a disposable SQLite database.
 */
declare(strict_types=1);

$typechoRoot = rtrim((string) getenv('SG_ANALYTICS_TEST_TYPECHO'), '/\\');
$database = (string) getenv('SG_ANALYTICS_TEST_DB');
if (!is_file($typechoRoot . '/var/Typecho/Db.php') || $database === '') {
    fwrite(STDERR, "Set SG_ANALYTICS_TEST_TYPECHO and SG_ANALYTICS_TEST_DB for the isolated fixture.\n");
    exit(2);
}
define('__TYPECHO_ROOT_DIR__', $typechoRoot);
define('SG_ROOT', dirname(__DIR__));
spl_autoload_register(static function (string $class) use ($typechoRoot): void {
    if (str_starts_with($class, 'Typecho\\')) {
        $file = $typechoRoot . '/var/' . str_replace('\\', '/', $class) . '.php';
        if (is_file($file)) require_once $file;
    }
});

/** Configuration shell only: database behavior always comes from real Typecho. */
final class AnalyticsFixtureOptions
{
    private static ?self $instance = null;
    public string $siteUrl;
    public string $index;
    public int $timezone = 28800;
    public string $secret = 'isolated-analytics-fixture-secret';
    public int $time;
    public array $routingTable = [];
    public function __construct()
    {
        $this->siteUrl = rtrim((string) (getenv('SG_ANALYTICS_TEST_SITE') ?: 'http://127.0.0.1:8199'), '/') . '/';
        $this->index = $this->siteUrl;
        $this->time = time();
    }
    public static function alloc(): self { return self::$instance ??= new self(); }
    public function __get(string $key) { return null; }
}
class_alias(AnalyticsFixtureOptions::class, 'Widget\\Options');
function sg_options() { return AnalyticsFixtureOptions::alloc(); }
function sg_opt($key, $default = '') { return $GLOBALS['analyticsFixtureConfig'][$key] ?? $default; }
function sg_note_cids(): array { return $GLOBALS['analyticsFixtureNoteCids'] ?? []; }
function sg_chatter_tag_cids(): array { return $GLOBALS['analyticsFixtureChatterCids'] ?? []; }
function sg_search_permalink($row): string
{
    return sg_options()->siteUrl . 'archives/' . (int) (is_array($row) ? $row['cid'] : $row->cid) . '/';
}

$db = new \Typecho\Db('Pdo_SQLite', 'qa_');
$db->addServer(['file' => $database], \Typecho\Db::READ | \Typecho\Db::WRITE);
\Typecho\Db::set($db);
$db->query('CREATE TABLE IF NOT EXISTS qa_contents (cid INTEGER PRIMARY KEY, title TEXT, slug TEXT, type VARCHAR(16), status VARCHAR(16), password TEXT, created INTEGER, modified INTEGER, text TEXT DEFAULT \'\', authorId INTEGER, template TEXT, parent INTEGER DEFAULT 0)', \Typecho\Db::WRITE);
$db->query('CREATE TABLE IF NOT EXISTS qa_fields (cid INTEGER, name VARCHAR(150), type VARCHAR(16), str_value TEXT, int_value INTEGER, float_value REAL, PRIMARY KEY(cid, name))', \Typecho\Db::WRITE);
$db->query('CREATE TABLE IF NOT EXISTS qa_metas (mid INTEGER PRIMARY KEY, name TEXT, slug TEXT, type VARCHAR(16))', \Typecho\Db::WRITE);
$db->query('CREATE TABLE IF NOT EXISTS qa_relationships (cid INTEGER, mid INTEGER)', \Typecho\Db::WRITE);
$db->query('CREATE TABLE IF NOT EXISTS qa_comments (coid INTEGER PRIMARY KEY, cid INTEGER, status VARCHAR(16))', \Typecho\Db::WRITE);
foreach ([
    [1, 'Visible published article', 'public', 'post', 'publish', '', 1],
    [2, 'DO-NOT-LEAK-PRIVATE-TITLE', 'private-secret', 'post', 'private', '', 1],
    [3, 'DO-NOT-LEAK-DRAFT-TITLE', 'draft-secret', 'post', 'draft', '', 1],
    [4, 'DO-NOT-LEAK-PASSWORD-TITLE', 'protected-secret', 'post', 'publish', 'secret', 1],
    [5, 'Visible page', 'page', 'page', 'publish', '', 1],
    [6, 'DO-NOT-LEAK-FUTURE-TITLE', 'future-secret', 'post', 'publish', '', time() + 86400],
    [7, 'Second visible article', 'public-two', 'post', 'publish', null, 1],
] as [$cid, $title, $slug, $type, $status, $password, $created]) {
    if (!$db->fetchRow($db->select('cid')->from('table.contents')->where('cid = ?', $cid))) {
        $db->query($db->insert('table.contents')->rows(compact('cid', 'title', 'slug', 'type', 'status', 'password', 'created')));
    }
}
require SG_ROOT . '/lib/analytics.php';
require SG_ROOT . '/lib/stats.php';

function fixture_json($value): void
{
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
}

function fixture_check(bool $condition, string $message): void
{
    if (!$condition) throw new RuntimeException($message);
}
function fixture_equal($actual, $expected, string $message): void
{
    if ($actual !== $expected) throw new RuntimeException($message . ': expected ' . json_encode($expected) . ', received ' . json_encode($actual));
}
function fixture_reset(): void
{
    [$db, , $tables] = sg_analytics_store();
    foreach ($tables as $table) $db->query('DELETE FROM ' . $table, \Typecho\Db::WRITE);
    $_COOKIE = [];
    $_SERVER['HTTP_USER_AGENT'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/145.0';
    unset($_SERVER['HTTP_DNT'], $_SERVER['HTTP_SEC_GPC']);
    $GLOBALS['analyticsFixtureConfig'] = [];
    sg_options()->timezone = 28800;
}
function fixture_event(int $id, int $cid = 1, string $source = 'direct'): array
{
    return ['event' => 'pageview', 'page' => str_pad(dechex($id), 32, '0', STR_PAD_LEFT), 'cid' => $cid, 'source' => $source];
}
function fixture_snapshot(): array
{
    [$db, , $tables] = sg_analytics_store();
    $out = [];
    foreach ($tables as $name => $table) {
        $rows = $db->fetchAll('SELECT * FROM ' . $table);
        usort($rows, static fn(array $a, array $b): int => strcmp(json_encode($a), json_encode($b)));
        $out[$name] = $rows;
    }
    return $out;
}
function fixture_metric(string $metric, string $dimension = 'all', ?string $day = null): int
{
    [$db, , $tables] = sg_analytics_store();
    $day ??= sg_analytics_now()->format('Y-m-d');
    $sql = 'SELECT value FROM ' . $tables['daily'] . ' WHERE day = ' . sg_analytics_quote($db, $day)
        . ' AND metric = ' . sg_analytics_quote($db, $metric) . ' AND dimension = ' . sg_analytics_quote($db, $dimension);
    $row = $db->fetchRow($sql);
    return (int) ($row['value'] ?? 0);
}
function fixture_test(string $name, callable $test): void
{
    try {
        fixture_reset();
        $test();
        $GLOBALS['analyticsFixtureResults'][] = ['name' => $name, 'ok' => true];
    } catch (Throwable $error) {
        $GLOBALS['analyticsFixtureResults'][] = ['name' => $name, 'ok' => false, 'error' => get_class($error) . ': ' . $error->getMessage(), 'line' => $error->getLine()];
    }
}
function fixture_suite(): array
{
    $GLOBALS['analyticsFixtureResults'] = [];
    fixture_test('uncollected dates stay null, with native 7/30/90 day windows and Typecho timezone', static function (): void {
        foreach ([7, 30, 90] as $days) {
            $data = sg_analytics_data($days);
            fixture_equal($data['available'], true, 'fresh SQLite storage is available');
            fixture_equal($data['startedAt'], null, 'no deployment marker before accepted PV');
            fixture_equal(count($data['dates']), $days, 'date count');
            fixture_equal(count($data['labels']), $days, 'label count');
            fixture_equal($data['dates'][$days - 1], sg_analytics_now()->format('Y-m-d'), 'site today is last date');
            fixture_equal($data['timezone'], '+08:00', 'site offset');
            foreach ($data['traffic'] as $point) fixture_equal($point, ['pv' => null, 'uv' => null, 'seconds' => null, 'sessions' => null], 'pre-collection sample');
            fixture_equal($data['totals'], ['pv' => 0, 'uv' => 0, 'seconds' => 0, 'sessions' => 0], 'no invented totals');
        }
        fixture_equal(sg_analytics_data(8)['days'], 30, 'invalid range defaults to 30');
        sg_options()->timezone = -12600;
        fixture_equal(sg_analytics_now()->format('P'), '-03:30', 'fractional negative timezone');
        sg_options()->timezone = 50400;
        fixture_equal(sg_analytics_now()->format('P'), '+14:00', 'maximum site timezone');
    });
    fixture_test('strict event validation rejects malformed values without mutating storage', static function (): void {
        $base = fixture_event(1);
        $invalid = [];
        foreach (['event' => [null, [], 'bogus', 1], 'page' => [null, [], 'ABCDEF0123456789abcdef0123456789ab', 'x', str_repeat('a', 33)], 'cid' => [-1, '1', 1.0, true, [], null], 'source' => [null, [], 'https://leak.invalid/path', 'unknown']] as $key => $values) {
            foreach ($values as $value) $invalid[] = array_replace($base, [$key => $value]);
        }
        $reading = array_replace($base, ['event' => 'reading', 'seconds' => 5, 'day' => sg_analytics_now()->format('Y-m-d')]);
        foreach ([4, 1801, '5', 5.0, true, [], null] as $value) $invalid[] = array_replace($reading, ['seconds' => $value]);
        foreach (['2026-02-31', '0000-00-00', [], null, sg_analytics_now()->modify('-2 days')->format('Y-m-d'), sg_analytics_now()->modify('+1 day')->format('Y-m-d')] as $value) $invalid[] = array_replace($reading, ['day' => $value]);
        $before = fixture_snapshot();
        foreach ($invalid as $input) {
            $thrown = false;
            try { sg_analytics_record($input); } catch (InvalidArgumentException $expected) { $thrown = true; }
            fixture_check($thrown, 'must reject ' . json_encode($input));
        }
        fixture_equal(fixture_snapshot(), $before, 'all malformed events leave DB unchanged');
    });
    fixture_test('unknown/private/draft/password/future/non-post cids produce no public data', static function (): void {
        foreach ([2, 3, 4, 5, 6, 999999] as $cid) {
            $result = sg_analytics_record(fixture_event($cid, $cid));
            fixture_equal($result['ignored'] ?? null, 'non-public', 'non-public cid is ignored');
        }
        fixture_equal(sg_analytics_data(7)['startedAt'], null, 'hidden content does not start collection');
        fixture_equal(fixture_snapshot(), ['daily' => [], 'visitors' => [], 'pages' => []], 'hidden metadata is not stored');
    });
    fixture_test('bot/no-UA/DNT/GPC/disabled requests respect privacy without writing counters', static function (): void {
        foreach (['', 'Googlebot', 'Mozilla HeadlessChrome', 'Example spider', 'link preview'] as $ua) {
            $_SERVER['HTTP_USER_AGENT'] = $ua;
            fixture_equal(sg_analytics_record(fixture_event(1))['ignored'] ?? null, 'privacy-or-bot', 'bot/no-UA ignored');
        }
        $_SERVER['HTTP_USER_AGENT'] = 'Mozilla/5.0';
        foreach (['HTTP_DNT', 'HTTP_SEC_GPC'] as $header) {
            $_SERVER[$header] = '1';
            fixture_equal(sg_analytics_record(fixture_event(1))['ignored'] ?? null, 'privacy-or-bot', 'privacy preference ignored');
            unset($_SERVER[$header]);
        }
        $GLOBALS['analyticsFixtureConfig']['sgAnalytics'] = 'off';
        fixture_equal(sg_analytics_record(fixture_event(1))['ignored'] ?? null, 'disabled', 'disabled collection');
        fixture_equal(sg_analytics_data(7)['enabled'], false, 'disabled contract');
        fixture_equal(fixture_snapshot(), ['daily' => [], 'visitors' => [], 'pages' => []], 'privacy does not mutate counters');
        fixture_equal($_COOKIE, [], 'ignored events do not create analytics identity');
    });
    fixture_test('pageview retries are idempotent; daily UV spans pages while source/device/article dimensions agree', static function (): void {
        $first = fixture_event(1, 1, 'search');
        $result = sg_analytics_record($first);
        fixture_equal($result['day'], sg_analytics_now()->format('Y-m-d'), 'accepted day');
        $cookie = $_COOKIE['sg_analytics_day'] ?? '';
        fixture_check((bool) preg_match('/^' . preg_quote($result['day'], '/') . '\\.[a-f0-9]{32}$/D', $cookie), 'daily rotating cookie shape');
        sg_analytics_record($first);
        sg_analytics_record(array_replace($first, ['source' => 'social']));
        sg_analytics_record(fixture_event(2, 1, 'search'));
        $_COOKIE = [];
        $_SERVER['HTTP_USER_AGENT'] = 'Mozilla/5.0 iPhone Mobile';
        sg_analytics_record(fixture_event(3, 7, 'social'));
        $_SERVER['HTTP_USER_AGENT'] = 'Mozilla/5.0 iPad';
        sg_analytics_record(fixture_event(4, 0, 'internal'));
        $data = sg_analytics_data(7);
        fixture_equal($data['available'], true, 'aggregation is available');
        fixture_equal($data['totals'], ['pv' => 4, 'uv' => 2, 'seconds' => 0, 'sessions' => 0], 'PV/UV totals');
        fixture_equal(fixture_metric('pv', 'source:search'), 2, 'search PV');
        fixture_equal(fixture_metric('pv', 'source:social'), 1, 'retry cannot change source');
        fixture_equal(fixture_metric('pv', 'device:desktop'), 2, 'desktop PV');
        fixture_equal(fixture_metric('pv', 'device:mobile'), 1, 'mobile PV');
        fixture_equal(fixture_metric('pv', 'device:tablet'), 1, 'tablet PV');
        fixture_equal(array_column($data['topPosts'], 'cid'), [1, 7], 'public post rankings');
        fixture_equal(array_column($data['topPosts'], 'views'), [2, 1], 'article ranking counts');
        fixture_check(str_contains($data['topPosts'][0]['url'], '/archives/1/'), 'permalink helper used');
        fixture_equal(count(fixture_snapshot()['pages']), 4, 'dedup pages are one per accepted token');
        fixture_equal(count(fixture_snapshot()['visitors']), 2, 'visitor dedup spans all pages');
        foreach (fixture_snapshot()['visitors'] as $row) {
            fixture_check((bool) preg_match('/^[a-f0-9]{64}$/D', $row['visitor_hash']), 'only visitor hashes are stored');
            fixture_check($row['visitor_hash'] !== $cookie, 'raw cookie never stored');
        }
    });
    fixture_test('reading accepts cumulative seconds once, ignores repeats/regressions/unmatched pages and mismatched cids', static function (): void {
        $pv = fixture_event(10);
        $day = sg_analytics_record($pv)['day'];
        $reading = array_replace($pv, ['event' => 'reading', 'day' => $day, 'seconds' => 5]);
        sg_analytics_record(array_replace($reading, ['page' => str_repeat('f', 32)]));
        sg_analytics_record(array_replace($reading, ['cid' => 7]));
        fixture_equal(fixture_metric('read_seconds'), 0, 'requires matching existing page and article');
        foreach ([5, 5, 20, 10, 1800, 1800] as $seconds) sg_analytics_record(array_replace($reading, ['seconds' => $seconds]));
        fixture_equal(fixture_metric('read_seconds'), 1800, 'cumulative max only');
        fixture_equal(fixture_metric('read_sessions'), 1, 'one completed sample per page');
        fixture_equal(fixture_metric('read_seconds', 'article:1'), 1800, 'article seconds match site');
        fixture_equal(fixture_metric('read_sessions', 'article:1'), 1, 'article session matches site');
        $pv2 = fixture_event(11);
        sg_analytics_record($pv2);
        sg_analytics_record(array_replace($pv2, ['event' => 'reading', 'day' => $day, 'seconds' => 10]));
        fixture_equal(sg_analytics_data(7)['totals'], ['pv' => 2, 'uv' => 1, 'seconds' => 1810, 'sessions' => 2], 'two reading sessions');
        $generic = fixture_event(12, 0);
        sg_analytics_record($generic);
        fixture_equal(sg_analytics_record(array_replace($generic, ['event' => 'reading', 'day' => $day, 'seconds' => 60]))['ignored'] ?? null, 'not-article', 'generic pages never duration samples');
    });
    fixture_test('SQLite trigger failure rolls back PV dedup, aggregates, UV and deployment marker atomically', static function (): void {
        [$db, , $tables] = sg_analytics_store();
        $db->query("CREATE TEMP TRIGGER qa_fail_uv BEFORE INSERT ON qa_sg_analytics_daily WHEN NEW.metric = 'uv' BEGIN SELECT RAISE(FAIL, 'qa-injected-uv-failure'); END", \Typecho\Db::WRITE);
        $before = fixture_snapshot();
        $thrown = false;
        try { sg_analytics_record(fixture_event(20)); } catch (Throwable $error) { $thrown = true; }
        finally { $db->query('DROP TRIGGER qa_fail_uv', \Typecho\Db::WRITE); }
        fixture_check($thrown, 'injected DB failure reaches caller');
        fixture_equal(fixture_snapshot(), $before, 'all transaction writes rolled back');
        sg_analytics_record(fixture_event(20));
        fixture_equal(sg_analytics_data(7)['totals']['pv'], 1, 'failed token can retry once');
        fixture_equal(sg_analytics_data(7)['totals']['uv'], 1, 'failed visitor can retry once');
    });
    fixture_test('SQLite failure during cumulative reading rolls back partial seconds and permits retry', static function (): void {
        [$db, , $tables] = sg_analytics_store();
        $pv = fixture_event(21);
        $day = sg_analytics_record($pv)['day'];
        $reading = array_replace($pv, ['event' => 'reading', 'day' => $day, 'seconds' => 30]);
        $db->query("CREATE TEMP TRIGGER qa_fail_read BEFORE INSERT ON qa_sg_analytics_daily WHEN NEW.metric = 'read_sessions' BEGIN SELECT RAISE(FAIL, 'qa-injected-reading-failure'); END", \Typecho\Db::WRITE);
        $before = fixture_snapshot();
        $thrown = false;
        try { sg_analytics_record($reading); } catch (Throwable $error) { $thrown = true; }
        finally { $db->query('DROP TRIGGER qa_fail_read', \Typecho\Db::WRITE); }
        fixture_check($thrown, 'reading failure reaches caller');
        fixture_equal(fixture_snapshot(), $before, 'all partial reading writes rolled back');
        sg_analytics_record($reading);
        fixture_equal(fixture_metric('read_seconds'), 30, 'reading retry counted once');
        fixture_equal(fixture_metric('read_sessions'), 1, 'reading retry session counted once');
    });
    fixture_test('daily UV is summed across days; pre-deployment nulls become real collected zeros only after start', static function (): void {
        [$db, $driver, $tables] = sg_analytics_store();
        $now = sg_analytics_now();
        $today = $now->format('Y-m-d');
        $yesterday = $now->modify('-1 day')->format('Y-m-d');
        $start = $now->modify('-2 days');
        sg_analytics_insert($db, $driver, $tables['daily'], ['day' => '0000-00-00', 'metric' => 'started', 'dimension' => 'all', 'value' => $start->getTimestamp()]);
        foreach ([$today, $yesterday] as $day) {
            sg_analytics_increment($db, $driver, $tables['daily'], $day, 'pv', 'all', 2);
            sg_analytics_increment($db, $driver, $tables['daily'], $day, 'uv', 'all', 1);
        }
        $data = sg_analytics_data(7);
        fixture_equal($data['totals']['uv'], 2, 'sum of daily UV, not cross-day unique');
        fixture_equal($data['traffic'][3]['pv'], null, 'before start remains null');
        fixture_equal($data['traffic'][4], ['pv' => 0, 'uv' => 0, 'seconds' => 0, 'sessions' => 0], 'known empty day is zero');
        fixture_equal($data['traffic'][5]['uv'], 1, 'yesterday UV');
        fixture_equal($data['traffic'][6]['uv'], 1, 'today UV');
    });
    fixture_test('midnight reading stays on its pageview day and a stale daily cookie rotates', static function (): void {
        [$db, $driver, $tables] = sg_analytics_store();
        $yesterday = sg_analytics_now()->modify('-1 day')->format('Y-m-d');
        $pv = fixture_event(30);
        sg_analytics_insert($db, $driver, $tables['pages'], ['day' => $yesterday, 'page_hash' => hash('sha256', $pv['page']), 'cid' => 1, 'seconds' => 0]);
        $_COOKIE['sg_analytics_day'] = $yesterday . '.' . str_repeat('a', 32);
        sg_analytics_record(array_replace($pv, ['event' => 'reading', 'day' => $yesterday, 'seconds' => 45]));
        fixture_equal(fixture_metric('read_seconds', 'all', $yesterday), 45, 'yesterday reading stays yesterday');
        fixture_equal(fixture_metric('read_seconds'), 0, 'does not leak into today');
        fixture_check(str_starts_with($_COOKIE['sg_analytics_day'], sg_analytics_now()->format('Y-m-d') . '.'), 'daily cookie rotates');
        sg_analytics_record(fixture_event(31));
        fixture_equal(fixture_metric('uv'), 1, 'rotated visitor counts in new day');
    });
    fixture_test('retention keeps exactly 90 aggregate dates and 2 days of hashed dedup rows', static function (): void {
        [$db, $driver, $tables] = sg_analytics_store();
        $now = sg_analytics_now();
        foreach ([-91, -90, -89, -2, -1, 0, 1] as $offset) {
            $day = $now->modify(($offset < 0 ? '' : '+') . $offset . ' days')->format('Y-m-d');
            sg_analytics_increment($db, $driver, $tables['daily'], $day, 'pv', 'all', 1);
            sg_analytics_insert($db, $driver, $tables['pages'], ['day' => $day, 'page_hash' => hash('sha256', (string) $offset), 'cid' => 1, 'seconds' => 0]);
            sg_analytics_insert($db, $driver, $tables['visitors'], ['day' => $day, 'visitor_hash' => hash('sha256', (string) $offset)]);
        }
        sg_analytics_record(fixture_event(40));
        $state = fixture_snapshot();
        foreach ($state['daily'] as $row) fixture_check($row['day'] === '0000-00-00' || $row['day'] >= $now->modify('-89 days')->format('Y-m-d'), 'aggregate expired');
        foreach (['pages', 'visitors'] as $table) foreach ($state[$table] as $row) fixture_check($row['day'] >= $now->modify('-1 day')->format('Y-m-d'), 'dedup expired');
        fixture_equal(fixture_metric('pv', 'all', $now->modify('-89 days')->format('Y-m-d')), 1, '90th date retained');
        fixture_equal(sg_analytics_data(90)['totals']['pv'], 5, 'future and out-of-window aggregates excluded');
    });
    fixture_test('ranking rechecks visibility after collection and never returns unknown/private titles or URLs', static function (): void {
        [$db, $driver, $tables] = sg_analytics_store();
        sg_analytics_record(fixture_event(50));
        sg_analytics_record(fixture_event(51, 7));
        $day = sg_analytics_now()->format('Y-m-d');
        foreach ([2, 3, 4, 5, 6, 999999] as $cid) sg_analytics_increment($db, $driver, $tables['daily'], $day, 'pv', 'article:' . $cid, 99);
        $data = sg_analytics_data(30);
        fixture_equal(array_column($data['topPosts'], 'cid'), [1, 7], 'only current public posts');
        fixture_check(!str_contains(json_encode($data), 'DO-NOT-LEAK'), 'hidden titles absent');
        $db->query($db->update('table.contents')->rows(['status' => 'private'])->where('cid = ?', 1));
        try {
            $after = sg_analytics_data(30);
            fixture_equal(array_column($after['topPosts'], 'cid'), [7], 'unpublished article disappears immediately');
            fixture_check(!str_contains(json_encode($after), 'Visible published article'), 'formerly public title absent');
        } finally { $db->query($db->update('table.contents')->rows(['status' => 'publish'])->where('cid = ?', 1)); }
    });
    fixture_test('article/source/device totals sum over dates and exclude data outside the selected range or in the future', static function (): void {
        [$db, $driver, $tables] = sg_analytics_store();
        sg_analytics_record(fixture_event(60));
        $now = sg_analytics_now();
        $db->query('UPDATE ' . $tables['daily'] . ' SET value = ' . $now->modify('-2 days')->getTimestamp() . " WHERE day = '0000-00-00' AND metric = 'started'", \Typecho\Db::WRITE);
        foreach ([[-1, 10], [-7, 50], [1, 1000]] as [$offset, $count]) {
            $day = $now->modify(($offset < 0 ? '' : '+') . $offset . ' days')->format('Y-m-d');
            foreach (['all', 'article:1', 'source:direct', 'device:desktop'] as $dimension) sg_analytics_increment($db, $driver, $tables['daily'], $day, 'pv', $dimension, $count);
        }
        $seven = sg_analytics_data(7);
        fixture_equal($seven['totals']['pv'], 11, '7-day PV excludes 8th date and future');
        fixture_equal($seven['topPosts'][0]['views'], 11, 'article views add across dates');
        fixture_equal(array_sum(array_column($seven['sources'], 'value')), 11, 'source sum across dates');
        fixture_equal(array_sum(array_column($seven['devices'], 'value')), 11, 'device sum across dates');
        fixture_equal(sg_analytics_data(30)['topPosts'][0]['views'], 61, '30-day article sum adds the 8th date but not future');
    });
    fixture_test('storage failure reports unavailable and leaves every uncollected sample null', static function (): void {
        $db = \Typecho\Db::get();
        $db->query('ALTER TABLE qa_sg_analytics_daily RENAME TO qa_sg_analytics_daily_unavailable', \Typecho\Db::WRITE);
        try {
            $data = sg_analytics_data(7);
            fixture_equal($data['available'], false, 'storage failure is not successful zero data');
            fixture_equal($data['startedAt'], null, 'failed storage does not invent a start date');
            foreach ($data['traffic'] as $point) fixture_equal($point, ['pv' => null, 'uv' => null, 'seconds' => null, 'sessions' => null], 'failure sample stays null');
        } finally { $db->query('ALTER TABLE qa_sg_analytics_daily_unavailable RENAME TO qa_sg_analytics_daily', \Typecho\Db::WRITE); }
    });
    fixture_test('overview runs real Typecho query/group/join and counts only public non-note posts, words, categories and comments', static function (): void {
        $db = \Typecho\Db::get();
        $today = sg_analytics_now()->setTime(0, 0);
        $yesterday = $today->modify('-1 day');
        $thirdDay = $today->modify('-3 days');
        foreach (['fields', 'metas', 'relationships', 'comments'] as $table) $db->query('DELETE FROM qa_' . $table, \Typecho\Db::WRITE);
        $db->query($db->update('table.contents')->rows(['created' => $yesterday->setTime(0, 30)->getTimestamp(), 'modified' => $yesterday->setTime(20, 0)->getTimestamp(), 'text' => '<p>甲 乙 A</p>'])->where('cid = ?', 1));
        $db->query($db->update('table.contents')->rows(['created' => $thirdDay->setTime(23, 30)->getTimestamp(), 'modified' => $yesterday->setTime(1, 0)->getTimestamp(), 'text' => '<!--markdown--><p>丙丁</p>'])->where('cid = ?', 7));
        foreach ([8, 9] as $cid) $db->query($db->insert('table.contents')->rows(['cid' => $cid, 'title' => 'DO-NOT-LEAK-NOTE-' . $cid, 'slug' => 'note-' . $cid, 'type' => 'post', 'status' => 'publish', 'password' => '', 'created' => $yesterday->getTimestamp(), 'modified' => $yesterday->getTimestamp(), 'text' => str_repeat('secret', 100)]));
        $GLOBALS['analyticsFixtureNoteCids'] = [8];
        $GLOBALS['analyticsFixtureChatterCids'] = [9];
        foreach ([[1, 'str', '13', 0], [7, 'int', '', 7], [2, 'int', '', 999], [8, 'int', '', 999]] as [$cid, $type, $str, $int]) $db->query($db->insert('table.fields')->rows(['cid' => $cid, 'name' => 'views', 'type' => $type, 'str_value' => $str, 'int_value' => $int]));
        foreach ([[1, 'Alpha', 'category'], [2, 'Beta', 'category'], [3, 'Hidden-category', 'category'], [4, 'Tag-only', 'tag']] as [$mid, $name, $type]) $db->query($db->insert('table.metas')->rows(compact('mid', 'name', 'type')));
        foreach ([[1, 1], [1, 1], [7, 1], [1, 2], [2, 2], [2, 3], [8, 3], [1, 4]] as [$cid, $mid]) $db->query($db->insert('table.relationships')->rows(compact('cid', 'mid')));
        foreach ([[1, 'approved'], [1, 'waiting'], [7, 'approved'], [2, 'approved'], [8, 'approved']] as [$cid, $status]) $db->query($db->insert('table.comments')->rows(compact('cid', 'status')));
        try {
            $data = sg_overview_data(7);
            fixture_equal($data['available'], true, 'real overview queries complete');
            fixture_equal($data['posts'], 2, 'only two public non-note posts');
            fixture_equal($data['words'], 5, 'CJK/Latin text without tags, whitespace or markdown marker');
            fixture_equal($data['views'], 20, 'str/int legacy views');
            fixture_equal($data['comments'], 2, 'only approved public-post comments');
            fixture_equal($data['categories'], [['name' => 'Alpha', 'count' => 2], ['name' => 'Beta', 'count' => 1]], 'real category group/join DISTINCT');
            fixture_equal(array_column($data['topPosts'], 'cid'), [1, 7], 'ranked public cids');
            fixture_equal(array_column($data['topPosts'], 'views'), [13, 7], 'ranked legacy views');
            fixture_equal(array_sum($data['published']), 2, 'two publication events in selected window');
            fixture_equal($data['published'][5], 1, 'site-local yesterday publication');
            fixture_equal($data['published'][3], 1, 'site-local third-day publication');
            fixture_equal(count($data['calendar']['values']), 365, '365-day calendar');
            $calendar = array_column($data['calendar']['values'], 1, 0);
            fixture_equal($calendar[$yesterday->format('Y-m-d')], 2, 'created plus modified same article/day counts once');
            fixture_equal($calendar[$thirdDay->format('Y-m-d')], 1, 'creation day retained');
            fixture_equal(array_sum($calendar), 3, 'calendar counts article/day contributions');
            fixture_check(!str_contains(json_encode($data), 'DO-NOT-LEAK'), 'private/note titles absent from overview');
            fixture_equal(sg_overview_data(90)['days'], 90, 'overview 90-day range');
            fixture_equal(sg_overview_data(8)['days'], 30, 'overview invalid-range default');
        } finally {
            $GLOBALS['analyticsFixtureNoteCids'] = [];
            $GLOBALS['analyticsFixtureChatterCids'] = [];
            $db->query($db->delete('table.contents')->where('cid IN ?', [8, 9]));
            foreach (['fields', 'metas', 'relationships', 'comments'] as $table) $db->query('DELETE FROM qa_' . $table, \Typecho\Db::WRITE);
        }
    });
    return $GLOBALS['analyticsFixtureResults'];
}

if (PHP_SAPI === 'cli') {
    ob_start(); // Prevent CLI setcookie warnings while collecting test results.
    $mode = $argv[1] ?? '--environment';
    if ($mode === '--snapshot') {
        $schema = [];
        foreach (['daily', 'visitors', 'pages'] as $table) $schema[$table] = array_column($db->fetchAll('PRAGMA table_info(qa_sg_analytics_' . $table . ')'), 'name');
        fixture_json(['rows' => fixture_snapshot(), 'schema' => $schema]);
        exit;
    }
    if ($mode === '--suite') {
        $results = fixture_suite();
        fixture_json(['ok' => count(array_filter($results, static fn(array $row): bool => !$row['ok'])) === 0, 'tests' => $results]);
        exit(count(array_filter($results, static fn(array $row): bool => !$row['ok'])) === 0 ? 0 : 1);
    }
    if ($mode === '--environment') {
        fixture_json([
            'php' => PHP_VERSION,
            'adapter' => $db->getAdapterName(),
            'sqlite' => $db->getVersion(),
            'typechoDb' => (new ReflectionClass(\Typecho\Db::class))->getFileName(),
            'queryParameters' => array_map(static fn(ReflectionParameter $p): string => $p->getName(), (new ReflectionMethod(\Typecho\Db::class, 'query'))->getParameters()),
            'contents' => count($db->fetchAll($db->select('cid')->from('table.contents'))),
        ]);
        exit;
    }
    fwrite(STDERR, "Unknown fixture CLI mode: {$mode}\n");
    exit(2);
}
if (parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) === '/ready') {
    fixture_json(['ready' => true, 'adapter' => $db->getAdapterName()]);
    return;
}
sg_analytics_dispatch();
http_response_code(404);
fixture_json(['ok' => false, 'error' => 'fixture-not-found']);
