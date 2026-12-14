<?php
declare(strict_types=1);

define('__TYPECHO_ROOT_DIR__', dirname(__DIR__));
set_error_handler(static function (int $severity, string $message): bool {
    if (!(error_reporting() & $severity)) return false;
    throw new ErrorException($message, 0, $severity);
});
require __TYPECHO_ROOT_DIR__ . '/lib/config.php';
require SG_ROOT . '/lib/fields.php';
require SG_ROOT . '/lib/sidebar-data.php';
require SG_ROOT . '/lib/free-ai.php';

function verify(bool $valid, string $message): void
{
    if (!$valid) throw new RuntimeException($message);
    echo "PASS $message\n";
}

$sample = file_get_contents(SG_ROOT . '/public/data/free-ai.json');
$catalog = sg_free_ai_catalog($sample, '2026-12-13');
verify(!$catalog['invalid'] && count(array_filter($catalog['offers'], static fn($item) => !$item['planOnly'])) === 29, 'Built-in free resources');
verify($catalog['offers']['claude']['planOnly'] && !$catalog['offers']['copilot']['planOnly'], 'Paid-only plans stay out of the resource list');
verify(count(array_filter($catalog['offers'], static fn($item) => $item['plan'])) >= 5, 'Coding plans');
verify(array_count_values(array_filter(array_column($catalog['offers'], 'reset'))) == ['daily' => 3, 'monthly' => 1, 'pacific' => 1], 'Only confirmed UTC and Pacific resets');
verify($catalog['offers']['gemini']['reset'] === 'pacific' && $catalog['offers']['zerogpu']['cycle'] && !$catalog['offers']['zerogpu']['reset'], 'Pacific and rolling cycles stay distinct');
verify(count(array_filter($catalog['offers'], static fn($item) => $item['program'])) >= 6, 'Application programs have no invented deadline');
verify(count(array_filter($catalog['events'], static fn($event) => $event['paid'])) === 1, 'Paid promotion is separate');
verify(count(array_filter($catalog['events'], static fn($event) => $event['date'] === '' && $event['state'] === 'active' && $event['end'] === '2026-12-31')) === 1, 'Claim deadline without a fictitious start');
verify(in_array('active', array_column($catalog['events'], 'state'), true), 'Active event');
verify(!in_array('active', array_column(sg_free_ai_catalog($sample, '2027-01-01')['events'], 'state'), true), 'Expired event moves into history');
$item = ['name' => 'Example', 'url' => 'https://example.org', 'quota' => 'Daily', 'groups' => ['api']];
$bad = array_replace($item, ['url' => 'javascript:alert(1)']);
$raw = sg_page_text_cleanup("<!--markdown-->\n```json\n" . json_encode([$bad, $item, $item, null]) . "\n```");
$custom = sg_free_ai_catalog($raw, '2026-12-13');
verify($custom['invalid'] && count($custom['offers']) === 1 && !$custom['events'], 'Skip invalid links and duplicates, preserve valid custom records');
verify(sg_free_ai_catalog('[invalid', '2026-12-13')['invalid'], 'Invalid JSON is reported');
verify(!sg_free_ai_catalog('[]', '2026-12-13')['offers'], 'Explicit empty list');
$malformed = array_replace($item, ['id' => 'test', 'reset' => 'personal', 'plan' => ['price' => []], 'tags' => ['<script>', []], 'guide' => 'data:text/plain,unsafe']);
$safe = sg_free_ai_catalog(json_encode([$malformed]), '2026-12-13')['offers']['test'];
verify(!$safe['reset'] && !$safe['plan'] && !$safe['tags'] && !$safe['guide'], 'Untrusted optional fields');
$planOnly = $item + ['planOnly' => true, 'plan' => ['name' => 'Starter', 'price' => '0']];
verify(array_values(sg_free_ai_catalog(json_encode([$planOnly]), '2026-12-13')['offers'])[0]['planOnly'], 'Zero price is valid');
verify(sg_free_ai_catalog(json_encode([$item + ['id' => '0']]), '2026-12-13')['offers'][0]['id'] === '0', 'Stable zero ID');
verify(!sg_free_ai_catalog(json_encode([$item + ['planOnly' => true]]), '2026-12-13')['offers'], 'Incomplete paid-only plan is skipped');
verify(sg_free_ai_catalog(json_encode([$item + ['end' => '2026-02-29']]), '2026-12-13')['invalid'], 'Reject a malformed claim deadline');
$limited = sg_free_ai_catalog(json_encode([$item + ['end' => '2026-12-13', 'checked' => '2026-12-12']]), '2026-12-14');
verify($limited['events'][0]['state'] === 'past' && $limited['events'][0]['date'] === '', 'Verification date is not a promotion start date');
$upcoming = sg_free_ai_catalog(json_encode([$item + ['type' => 'event', 'date' => '2026-12-14', 'end' => '2026-12-20']]), '2026-12-13');
verify($upcoming['events'][0]['state'] === 'upcoming' && $upcoming['events'][0]['paid'] === null, 'Legacy events still display as upcoming without implying free access');

$model = [
    'id' => 'example/model:free', 'name' => 'Example (free)', 'context_length' => 8192,
    'architecture' => ['input_modalities' => ['text', 'image'], 'output_modalities' => ['text']],
    'supported_parameters' => ['tools'], 'pricing' => ['prompt' => '0', 'completion' => '0.00'],
];
$rawModels = [$model, $model, null, ['id' => 'no/pricing:free']];
foreach ([['request' => '1'], ['image' => '0.002'], ['prompt' => ''], ['completion' => null], ['completion' => '-1'], ['overrides' => [['prompt' => '1']]]] as $index => $price) {
    $rawModels[] = array_replace($model, ['id' => "other/model$index:free", 'pricing' => array_replace($model['pricing'], $price)]);
}
$rawModels[] = array_replace($model, ['id' => 'other/expired:free', 'expiration_date' => '2020-01-01']);
$rawModels[] = array_replace($model, ['id' => 'other/paid']);
$validModels = sg_free_ai_models($rawModels);
verify(count($validModels) === 1 && $validModels[0]['id'] === $model['id'], 'Require explicit free variants, no charge or ambiguous pricing');
verify($validModels[0]['tools'] && $validModels[0]['input'] === ['text', 'image'] && $validModels[0]['context'] === 8192, 'Capabilities and context');

function sg_http_get(string $url, array $headers, int $timeout, float $deadline): string
{
    global $requests, $upstream;
    ++$requests;
    verify($url === 'https://openrouter.ai/api/v1/models' && $deadline > microtime(true), 'Bounded public request');
    return $upstream;
}

$dir = sys_get_temp_dir() . '/sg-free-ai-test-' . bin2hex(random_bytes(8));
mkdir($dir, 0700);
try {
    $requests = 0;
    $upstream = json_encode(['data' => [$model]]);
    $first = sg_free_ai_feed($dir);
    verify(!$first['stale'] && $first['models'] === $validModels, 'Successful feed');
    $upstream = '{"error":"offline"}';
    verify(sg_free_ai_feed($dir) === $first && $requests === 1, 'Fresh cache avoids network');
    $file = glob($dir . '/*.json')[0];
    $cached = sg_sidebar_json_read($file);
    $cached['at'] -= 21601;
    sg_sidebar_json_write($file, $cached);
    verify(sg_free_ai_feed($dir)['stale'] && $requests === 2, 'Expired cache returned on failure');
    verify(sg_free_ai_feed($dir)['stale'] && $requests === 2, 'Failure cooldown');
    $cached['at'] -= 86400;
    sg_sidebar_json_write($file, $cached);
    verify(sg_free_ai_feed($dir) === null && sg_free_ai_feed('') === null, 'No usable cache or directory');
} finally {
    foreach (glob($dir . '/data-*') as $file) unlink($file);
    rmdir($dir);
}
