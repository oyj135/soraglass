<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

const SG_FREE_AI_RADAR_FEEDS = [
    'GitHub Copilot' => [
        'feed' => 'https://blog.github.com/changelog/feed/',
        'link' => '~^https://(?:blog\.github\.com|github\.blog)/changelog/[\w.-]+/?$~D',
    ],
    'Cloudflare Workers AI' => [
        'feed' => 'https://developers.cloudflare.com/changelog/rss/workers-ai.xml',
        'link' => '~^https://developers\.cloudflare\.com/changelog/(?:post/)?[\w.-]+/?$~D',
    ],
    'OpenAI Codex' => [
        'feed' => 'https://learn.chatgpt.com/docs/changelog/rss.xml',
        'link' => '~^https://developers\.openai\.com/codex/changelog/#[\w.-]+$~D',
    ],
];

function sg_free_ai_radar_match(string $source, string $title, SimpleXMLElement $item): bool
{
    if ($source === 'GitHub Copilot' && !preg_match('/\bCopilot\b/i', $title)
        && !in_array('Copilot', (array) $item->category, true)) return false;
    if (str_starts_with($title, 'Codex CLI Release:') || str_starts_with($title, 'ChatGPT for ')) return false;
    if (preg_match('/\b(?:free(?!-form)|credits?|pricing|billing|discounts?|cheaper|paid plan)\b/i', $title)) return true;

    $content = $item->children('http://purl.org/rss/1.0/modules/content/');
    $text = $title . ' ' . (string) $item->description . ' ' . (string) $content->encoded;
    $text = preg_replace('/\s+/', ' ', strip_tags(html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8')));
    return (bool) preg_match('/\b(?:quotas?|(?:usage|rate|daily|monthly|weekly)[ -]limits?|reset times?'
        . '|free (?:tier|plan|trial|access|users?|and go|to use|for|until)|(?:copilot|chatgpt) free|at no (?:extra )?cost'
        . '|(?:bonus|free|extra|additional|AI) credits?|\d+x (?:more )?usage|limited[ -]time offer'
        . '|usage-based billing|billed separately|(?:pricing|billing) (?:changes?|updates?)|promotional pricing)\b/i', $text);
}

function sg_free_ai_radar_items(string $source, string $xml, int $now): ?array
{
    $limit = 6 * 1024 * 1024;
    if (!isset(SG_FREE_AI_RADAR_FEEDS[$source]) || !function_exists('simplexml_load_string') || strlen($xml) > $limit) return null;
    if (str_starts_with($xml, "\x1f\x8b")) $xml = function_exists('gzdecode') ? (@gzdecode($xml, $limit) ?: '') : '';
    if ($xml === '' || strlen($xml) > $limit || str_contains($xml, "\0") || stripos($xml, '<!DOCTYPE') !== false) return null;
    $rss = simplexml_load_string($xml, 'SimpleXMLElement', LIBXML_NONET | LIBXML_NOCDATA | LIBXML_NOERROR | LIBXML_NOWARNING);
    if ($rss === false || $rss->getName() !== 'rss' || !isset($rss->channel->item)) return null;

    $items = [];
    $beijing = new DateTimeZone('Asia/Shanghai');
    foreach ($rss->channel->item as $item) {
        $published = DateTimeImmutable::createFromFormat(DATE_RSS, trim((string) $item->pubDate));
        if (!$published || (DateTimeImmutable::getLastErrors()['warning_count'] ?? 0)) continue;
        $timestamp = $published->getTimestamp();
        if ($timestamp > $now || $timestamp < $now - 90 * 86400) continue;
        $url = sg_free_ai_link((string) $item->link);
        if (!preg_match(SG_FREE_AI_RADAR_FEEDS[$source]['link'], $url) || isset($items[$url])) continue;
        $title = strip_tags(html_entity_decode((string) $item->title, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        $title = sg_free_ai_text(preg_replace('/\s+/u', ' ', $title));
        if ($title === '' || strlen($title) > 512 || !sg_free_ai_radar_match($source, $title, $item)) continue;
        $date = $published->setTimezone($beijing)->format('Y-m-d');
        $items[$url] = compact('source', 'title', 'url', 'date', 'timestamp');
    }
    usort($items, static fn($left, $right) => $right['timestamp'] <=> $left['timestamp']);
    return array_slice($items, 0, 4);
}

function sg_free_ai_radar(string $dir): ?array
{
    if ($dir === '') return null;
    $deadline = microtime(true) + 6;
    $headers = ['Accept: application/rss+xml, application/xml', 'Accept-Encoding: ' . (function_exists('gzdecode') ? 'gzip' : 'identity')];
    $items = $unavailable = [];
    $updated = null;
    $stale = false;
    $remaining = count(SG_FREE_AI_RADAR_FEEDS);
    foreach (SG_FREE_AI_RADAR_FEEDS as $source => $config) {
        $start = microtime(true);
        $sourceDeadline = $start + ($deadline - $start) / $remaining--;
        $feed = sg_sidebar_cached($dir, 'free-ai-radar-v2:' . $source, 7200, 86400, false,
            static function () use ($source, $config, $headers, $sourceDeadline): ?array {
                $xml = sg_http_get($config['feed'], $headers, 6, $sourceDeadline);
                $items = sg_free_ai_radar_items($source, $xml, time());
                return $items === null ? null : ['items' => $items, 'updated' => time()];
            }, microtime(true) < $deadline && function_exists('simplexml_load_string'));
        if ($feed === null || $feed['stale']) $unavailable[] = $source;
        if ($feed === null) continue;
        $stale = $stale || $feed['stale'];
        $updated = min($updated ?? PHP_INT_MAX, $feed['updated']);
        array_push($items, ...$feed['items']);
    }
    if ($updated === null) return null;
    usort($items, static fn($left, $right) => $right['timestamp'] <=> $left['timestamp']);
    return compact('items', 'updated', 'stale', 'unavailable');
}
