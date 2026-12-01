<?php
/** Local HTTP router: exercise the real assistant dispatch without a Typecho database. */
define('SG_ROOT', dirname(__DIR__));
// 本地 fixture 无 Typecho 运行时，补上根守卫所需的常量，以便直接 require 主题 lib。
define('__TYPECHO_ROOT_DIR__', SG_ROOT);
require __DIR__ . '/../lib/http.php';
require __DIR__ . '/../lib/ai.php';
require __DIR__ . '/../lib/assistant.php';

$settings = json_decode((string) file_get_contents(getenv('SG_ASSISTANT_TEST_CONFIG')), true);
function sg_opt($key, $default = '') { return $GLOBALS['settings'][$key] ?? $default; }
function sg_options() { return (object) ['siteUrl' => 'http://' . $_SERVER['HTTP_HOST'], 'time' => time()]; }
function sg_cache_file($name) { return getenv('SG_ASSISTANT_TEST_CACHE') . '/ledger.json'; }
function sg_user_is_admin() { return false; }
function sg_sidebar_client_ip() { return '127.0.0.1'; }
function sg_search_rows($question, $limit) { return []; }
function sg_note_cids() { return []; }
function sg_chatter_tag_cids() { return []; }

if (parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) === '/ready') {
    echo 'ready';
    return;
}
if (parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) === '/date-context-invalid') {
    $GLOBALS['settings']['sgCalendarTimezone'] = 'Not/A_Timezone';
    echo sg_assistant_date_context(new DateTimeImmutable('2026-11-30T16:30:00+00:00'));
    return;
}
if (parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) === '/date-context') {
    echo sg_assistant_date_context(new DateTimeImmutable('2026-11-30T16:30:00+00:00'));
    return;
}
if (parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) === '/prompt') {
    echo json_encode([
        'offline' => sg_assistant_system(false),
        'online' => sg_assistant_system(true),
    ], JSON_UNESCAPED_UNICODE);
    return;
}
sg_assistant_dispatch();
http_response_code(404);
