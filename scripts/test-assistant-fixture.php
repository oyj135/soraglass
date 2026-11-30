<?php
/** Local transport fixture for test-assistant.mjs. */
require __DIR__ . '/../lib/http.php';
require __DIR__ . '/../lib/ai.php';
require __DIR__ . '/../lib/assistant.php';

$opts = [];
function sg_opt($key, $default = '') { return $GLOBALS['opts'][$key] ?? $default; }

$opts = [
    'sgAiChatWebSearch' => $argv[2],
    'sgAiProvider' => 'openai',
    'sgAiKey' => 'fixture-key',
    'sgAiEndpoint' => $argv[1],
    'sgAiModel' => 'deepseek-v4.1-flash-1017',
];
$cfg = sg_assistant_cfg();
$text = '';
$refs = [];
[$received, $error] = sg_assistant_stream(
    $cfg,
    [['role' => 'user', 'content' => 'Test question']],
    static function (string $delta) use (&$text): void { $text .= $delta; },
    static function (array $annotations) use (&$refs): void { $refs = array_merge($refs, sg_assistant_citation_refs($annotations)); }
);
$output = json_encode(compact('received', 'error', 'text', 'refs'), JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
if (isset($argv[3])) {
    file_put_contents($argv[3], $output);
} else {
    echo $output;
}
