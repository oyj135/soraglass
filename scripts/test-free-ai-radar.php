<?php
declare(strict_types=1);

define('__TYPECHO_ROOT_DIR__', dirname(__DIR__));
set_error_handler(static function (int $severity, string $message): bool {
    if (!(error_reporting() & $severity)) return false;
    throw new ErrorException($message, 0, $severity);
});
require __TYPECHO_ROOT_DIR__ . '/lib/config.php';
require SG_ROOT . '/lib/sidebar-data.php';
require SG_ROOT . '/lib/free-ai.php';
require_once SG_ROOT . '/lib/free-ai-radar.php';

function verify(bool $valid, string $message): void
{
    if (!$valid) throw new RuntimeException($message);
    echo "PASS $message\n";
}

function radar_rss(string ...$items): string
{
    return '<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>'
        . implode('', $items) . '</channel></rss>';
}

function radar_item(string $title, string $url, string $published, string $extra = ''): string
{
    return "<item><title>$title</title><link>$url</link><pubDate>$published</pubDate>$extra</item>";
}

function sg_http_get(string $url, array $headers, int $timeout, float $deadline): string
{
    global $requests, $responses;
    $requests[] = compact('url', 'headers', 'timeout', 'deadline');
    if (!array_key_exists($url, $responses)) throw new RuntimeException("Unknown feed $url");
    return $responses[$url];
}

$copilot = 'GitHub Copilot';
$cloudflare = 'Cloudflare Workers AI';
$codex = 'OpenAI Codex';
$githubUrl = 'https://blog.github.com/changelog/';
$workersUrl = 'https://developers.cloudflare.com/changelog/post/';
$codexUrl = 'https://developers.openai.com/codex/changelog/#';
$published = 'Sat, 12 Dec 2026 19:00:00 +0000';
$now = strtotime('2026-12-13T12:00:00Z');
$item = radar_item('<![CDATA[<b>Copilot</b> Free &amp; student credits]]>', $githubUrl . 'free/', $published);
$noise = radar_rss(
    $item, $item,
    radar_item('Free GitHub Actions credits', $githubUrl . 'actions/', $published),
    radar_item('GitHub Desktop with Copilot', $githubUrl . 'desktop/', $published, '<description>Reset to a previous commit. Free to download.</description>'),
    radar_item('Free Copilot credits', 'https://blog.github.com.example.com/changelog/rewards/', $published),
    radar_item('Free Copilot credits', 'https://someone@blog.github.com/changelog/offer/', $published),
    radar_item('Free Copilot credits', 'http://github.blog/changelog/offer/', $published),
    radar_item('Free Copilot credits', $workersUrl . 'offer/', $published),
    radar_item('Free Copilot credits', $githubUrl . 'past/', 'Mon, 09 Mar 2026 12:00:00 GMT'),
    radar_item('Free Copilot credits', $githubUrl . 'future/', 'Mon, 14 Dec 2026 12:00:00 GMT'),
    radar_item('Free Copilot credits', $githubUrl . 'invalid/', 'Tue, 31 Nov 2026 12:00:00 GMT')
);
verify(sg_free_ai_radar_items($copilot, $noise, $now) === [[
    'source' => $copilot, 'title' => 'Copilot Free & student credits', 'url' => $githubUrl . 'free/', 'date' => '2026-12-13', 'timestamp' => strtotime($published),
]], 'Keep recent Copilot news, sanitize titles, restrict links, deduplicate and convert to Beijing dates');
$valid = radar_rss(radar_item('Usage limits reset', 'https://github.blog/changelog/resets/', $published, '<category>Release</category><category><![CDATA[Copilot]]></category>'));
verify(count(sg_free_ai_radar_items($copilot, $valid, $now)) === 1, 'Accept Copilot category and both GitHub Blog hostnames');
$irrelevant = radar_rss(radar_item('New model', $workersUrl . 'model/', $published, '<description>See pricing. The model has no free-form output.</description>'));
verify(sg_free_ai_radar_items($cloudflare, $irrelevant, $now) === [], 'Ordinary release notes and pricing links do not signal changes');
$mobile = radar_rss(radar_item('ChatGPT for iOS', $codexUrl . 'mobile', $published, '<description>Widgets show the weekly limit and reset times.</description>'));
verify(sg_free_ai_radar_items($codex, $mobile, $now) === [], 'Ignore unrelated mobile usage widgets in the combined Codex feed');
$invalid = ['', '<html/>', '<rss><channel><item>', '<!DOCTYPE rss>' . $valid, $valid . str_repeat(' ', 6 * 1024 * 1024)];
if (function_exists('gzencode')) $invalid[] = gzencode(end($invalid));
foreach ($invalid as $index => $xml) {
    verify(sg_free_ai_radar_items($copilot, $xml, $now) === null, 'Reject invalid or oversized feed ' . $index);
}
$many = [];
foreach (range(6, 0) as $days) {
    $many[] = radar_item('Free trial ' . $days, $workersUrl . $days . '/', gmdate('D, d M Y H:i:s \G\M\T', $now - 86400 * $days));
}
$top = sg_free_ai_radar_items($cloudflare, radar_rss(...$many), $now);
verify(array_column($top, 'title') === ['Free trial 0', 'Free trial 1', 'Free trial 2', 'Free trial 3'], 'Only the four most recent matches per source');
$sameDay = [];
foreach ([3, 1, 4, 2, 5] as $hour) {
    $sameDay[] = radar_item('Free trial ' . $hour, $workersUrl . $hour . '/', 'Sun, 13 Dec 2026 0' . $hour . ':00:00 +0800');
}
$top = sg_free_ai_radar_items($cloudflare, radar_rss(...$sameDay), $now);
verify(array_column($top, 'title') === ['Free trial 5', 'Free trial 4', 'Free trial 3', 'Free trial 2'], 'Order same-day announcements by publication time before taking four');

$recentTime = strtotime('yesterday 06:00 UTC');
$recent = gmdate(DATE_RSS, $recentTime);
$sameDateEarlier = gmdate(DATE_RSS, $recentTime - 3600);
$earlier = gmdate('D, d M Y H:i:s \G\M\T', time() - 86400 * 3);
$githubFeed = 'https://blog.github.com/changelog/feed/';
$cloudflareFeed = 'https://developers.cloudflare.com/changelog/rss/workers-ai.xml';
$codexFeed = 'https://learn.chatgpt.com/docs/changelog/rss.xml';
$githubXml = radar_rss(radar_item('Image generation in GitHub Copilot', $githubUrl . 'images/', $earlier,
    '<content:encoded><![CDATA[<p>Generation counts toward your AI credits.</p>]]></content:encoded>'),
    radar_item('Copilot Free', $githubUrl . 'free/', $sameDateEarlier));
$codexXml = radar_rss(radar_item('GPT model in Codex', $codexUrl . 'codex-model', $recent,
    '<content:encoded>&lt;p&gt;Free and Go users can access this model.&lt;/p&gt;</content:encoded>'));
$responses = [$githubFeed => $githubXml, $cloudflareFeed => '', $codexFeed => function_exists('gzencode') ? gzencode($codexXml) : $codexXml];
$requests = [];
$dir = sys_get_temp_dir() . '/sg-free-ai-radar-' . bin2hex(random_bytes(8));
mkdir($dir, 0700);
try {
    verify(sg_free_ai_radar('') === null && !$requests, 'No requests without a cache directory');
    $start = microtime(true);
    $first = sg_free_ai_radar($dir);
    verify(!$first['stale'] && $first['unavailable'] === [$cloudflare] && $first['updated'] >= (int) $start
        && array_column($first['items'], 'url') === [$codexUrl . 'codex-model', $githubUrl . 'free/', $githubUrl . 'images/'],
        'Partial failure keeps other sources, sorted by publication time across feeds');
    $deadlines = array_column($requests, 'deadline');
    verify(count($requests) === 3 && count(array_unique(array_column($requests, 'url'))) === 3
        && $deadlines[0] > $start && $deadlines[0] < $deadlines[1] && $deadlines[1] < $deadlines[2] && $deadlines[2] <= $start + 6.1,
        'Reserve a part of the six-second request budget for each fixed source');
    foreach ($requests as $request) {
        verify($request['headers'] === ['Accept: application/rss+xml, application/xml', 'Accept-Encoding: ' . (function_exists('gzdecode') ? 'gzip' : 'identity')],
            'Public request uses only RSS and compression headers');
    }
    verify(sg_free_ai_radar($dir) === $first && count($requests) === 3, 'Fresh cache and failure cooldown avoid repeated network calls');
    $failure = glob($dir . '/*.fail')[0];
    touch($failure, time() - 61);
    clearstatcache();
    $responses[$cloudflareFeed] = radar_rss(radar_item('New release', $workersUrl . 'new/', $recent));
    $recovered = sg_free_ai_radar($dir);
    verify(!$recovered['unavailable'] && count($requests) === 4 && $requests[3]['url'] === $cloudflareFeed
        && count($recovered['items']) === 3, 'Retry only the failed source, distinguish no matches from failure');
    $files = glob($dir . '/*.json');
    foreach ($files as $file) {
        $cache = sg_sidebar_json_read($file);
        $cache['at'] -= 7201;
        sg_sidebar_json_write($file, $cache);
    }
    $responses[$githubFeed] = '<rss/>';
    $stale = sg_free_ai_radar($dir);
    verify($stale['stale'] && $stale['unavailable'] === [$copilot] && $stale['items'] === $first['items'] && count($requests) === 7,
        'After two hours report a stale source and preserve its previous results');
    foreach ($files as $file) {
        $cache = sg_sidebar_json_read($file);
        $cache['at'] -= 86401;
        sg_sidebar_json_write($file, $cache);
    }
    $responses = array_fill_keys(array_keys($responses), '');
    verify(sg_free_ai_radar($dir) === null, 'All unavailable with no cache younger than 24 hours');
} finally {
    foreach (glob($dir . '/data-*') as $file) unlink($file);
    rmdir($dir);
}
