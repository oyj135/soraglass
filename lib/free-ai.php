<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

const SG_SUPPLY_GROUPS = ['api' => '模型 API', 'code' => '编程工具', 'art' => 'AI 创作', 'edu' => '学生福利', 'cloud' => '云端算力'];
const SG_SUPPLY_TAGS = ['国内直连', '免绑卡', '免实名', '需实名', '长期免费', '每日刷新', '新用户'];
const SG_SUPPLY_RESETS = [
    'daily' => '每天 08:00',
    'pacific' => '按美西午夜重置，夏令时 15:00，冬令时 16:00',
    'monthly' => '每月 1 日 08:00',
];

function sg_free_ai_text($value): string
{
    return is_string($value) ? trim($value) : '';
}

function sg_free_ai_link($value): string
{
    $url = sg_free_ai_text($value);
    if (!str_starts_with($url, 'https://') || !filter_var($url, FILTER_VALIDATE_URL) || parse_url($url, PHP_URL_USER) !== null) return '';
    return $url;
}

function sg_free_ai_date($value): string
{
    $date = sg_free_ai_text($value);
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $date, $parts)) return '';
    return checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1]) ? $date : '';
}

function sg_free_ai_list($values, array $allowed): array
{
    if (!is_array($values)) return [];
    return array_values(array_unique(array_intersect(array_filter($values, 'is_string'), $allowed)));
}

function sg_free_ai_catalog(string $raw, string $today): array
{
    $rows = json_decode($raw, true, 32);
    $valid = str_starts_with(ltrim($raw), '[') && is_array($rows);
    $invalid = !$valid || count($rows) > 200;
    $offers = [];
    $events = [];
    foreach (array_slice($valid ? $rows : [], 0, 200) as $row) {
        $name = sg_free_ai_text($row['name'] ?? null);
        $url = sg_free_ai_link($row['url'] ?? null);
        if ($name === '' || $url === '') {
            $invalid = true;
            continue;
        }
        $note = sg_free_ai_text($row['note'] ?? null);
        $end = sg_free_ai_date($row['end'] ?? null);
        if (isset($row['end']) && $row['end'] !== '' && !$end) {
            $invalid = true;
            continue;
        }
        if (($row['type'] ?? '') === 'event') {
            $date = sg_free_ai_date($row['date'] ?? null);
            if (!$date || ($end && $end < $date)) {
                $invalid = true;
                continue;
            }
            $state = $date > $today ? 'upcoming' : (($end ?: $date) < $today ? 'past' : 'active');
            $paid = is_bool($row['paid'] ?? null) ? $row['paid'] : null;
            $events[] = compact('name', 'url', 'note', 'date', 'end', 'state', 'paid');
            continue;
        }
        $id = sg_free_ai_text($row['id'] ?? null);
        if ($id === '') $id = substr(hash('sha256', $name . '|' . $url), 0, 16);
        $groups = sg_free_ai_list($row['groups'] ?? [], array_keys(SG_SUPPLY_GROUPS));
        $quota = sg_free_ai_text($row['quota'] ?? null);
        if (!preg_match('/^[a-z0-9_-]{1,64}$/D', $id) || isset($offers[$id]) || !$groups || $quota === '') {
            $invalid = true;
            continue;
        }
        $reset = sg_free_ai_text($row['reset'] ?? null);
        $plan = [];
        if (is_array($row['plan'] ?? null)) {
            foreach (['name', 'price', 'limit', 'cycle', 'tools', 'fit'] as $field) {
                $plan[$field] = sg_free_ai_text($row['plan'][$field] ?? null);
            }
            if ($plan['price'] === '' || $plan['name'] === '') $plan = [];
        }
        $planOnly = ($row['planOnly'] ?? false) === true;
        if ($planOnly && !$plan) {
            $invalid = true;
            continue;
        }
        $offer = compact('id', 'name', 'url', 'groups', 'quota', 'note', 'plan', 'planOnly', 'end') + [
            'tags' => sg_free_ai_list($row['tags'] ?? [], SG_SUPPLY_TAGS),
            'checked' => sg_free_ai_date($row['checked'] ?? null),
            'reset' => isset(SG_SUPPLY_RESETS[$reset]) ? $reset : '',
            'featured' => ($row['featured'] ?? false) === true,
            'program' => ($row['program'] ?? false) === true,
            'guide' => sg_free_ai_link($row['guide'] ?? null),
            'base' => sg_free_ai_link($row['base'] ?? null),
        ];
        foreach (['unit', 'warning', 'detail', 'review', 'model', 'resetName', 'cycle'] as $field) {
            $offer[$field] = sg_free_ai_text($row[$field] ?? null);
        }
        if ($end && !$planOnly) {
            $events[] = [
                'date' => '', 'end' => $end, 'state' => $end < $today ? 'past' : 'active', 'paid' => false,
                'name' => $name . ' · ' . $quota . ' ' . $offer['unit'], 'url' => $offer['guide'] ?: $url,
                'note' => trim($note . ' ' . $offer['warning']),
            ];
        }
        $offers[$id] = $offer;
    }
    usort($events, static fn($left, $right) => ($right['date'] ?: $right['end']) <=> ($left['date'] ?: $left['end']));
    return compact('offers', 'events', 'invalid');
}

function sg_free_ai_models(array $rows): array
{
    $models = [];
    $today = gmdate('Y-m-d');
    foreach ($rows as $row) {
        $id = sg_free_ai_text($row['id'] ?? null);
        $pricing = $row['pricing'] ?? null;
        $expiry = sg_free_ai_text($row['expiration_date'] ?? null);
        if (!preg_match('#^[\w.~+-]+/[\w.+-]+:free$#D', $id) || !is_array($pricing)
            || !isset($pricing['prompt'], $pricing['completion']) || ($expiry !== '' && $expiry <= $today)) continue;
        foreach ($pricing as $key => $price) {
            if ($key === 'overrides' && $price === []) continue;
            if (!is_numeric($price) || !preg_match('/^0(?:\.0+)?$/D', (string) $price)) continue 2;
        }
        $modalities = ['text', 'image', 'audio', 'video', 'file'];
        $models[$id] = [
            'id' => $id,
            'name' => sg_free_ai_text($row['name'] ?? null) ?: $id,
            'context' => is_int($row['context_length'] ?? null) ? max(0, $row['context_length']) : 0,
            'input' => sg_free_ai_list($row['architecture']['input_modalities'] ?? [], $modalities),
            'output' => sg_free_ai_list($row['architecture']['output_modalities'] ?? [], $modalities),
            'tools' => is_array($row['supported_parameters'] ?? null) && in_array('tools', $row['supported_parameters'], true),
        ];
        if (count($models) === 200) break;
    }
    return array_values($models);
}

function sg_free_ai_feed(string $dir): ?array
{
    if ($dir === '') return null;
    return sg_sidebar_cached($dir, 'free-ai-models-v1', 21600, 86400, false, static function (): ?array {
        $response = sg_http_get('https://openrouter.ai/api/v1/models', ['Accept: application/json'], 5, microtime(true) + 5);
        $rows = json_decode($response, true, 32)['data'] ?? null;
        if (!is_array($rows) || !array_is_list($rows)) return null;
        return ['models' => sg_free_ai_models($rows), 'updated' => time()];
    });
}

function sg_free_ai_respond(string $view): void
{
    header('Content-Type: application/json; charset=UTF-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method !== 'GET') {
        header('Allow: GET');
        $status = 405;
        $payload = ['error' => 'method-not-allowed'];
    } else {
        try {
            $path = sg_cache_file('free-ai');
            $dir = $path !== '' ? dirname($path) : '';
            if ($view === 'radar') {
                require_once SG_ROOT . '/lib/free-ai-radar.php';
                $feed = sg_free_ai_radar($dir);
            } else {
                $feed = sg_free_ai_feed($dir);
            }
        } catch (\Throwable $error) {
            $feed = null;
        }
        $status = $feed === null ? 503 : 200;
        $payload = $feed ?? ['error' => 'unavailable'];
    }
    http_response_code($status);
    try { \Typecho\Response::getInstance()->setStatus($status); } catch (\Throwable $error) {}
    if ($method !== 'HEAD') echo json_encode($payload, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}
