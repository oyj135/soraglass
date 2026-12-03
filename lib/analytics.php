<?php
/** First-party analytics: daily aggregates, daily rotating IDs, no IP/referrer/UA storage. */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

function sg_analytics_enabled(): bool
{
    return sg_opt('sgAnalytics', 'on') === 'on';
}

/** Typecho stores its site timezone as a UTC offset in seconds. */
function sg_analytics_now(): \DateTimeImmutable
{
    $options = sg_options();
    $offset = max(-43200, min(50400, (int) ($options->timezone ?? 0)));
    $zone = sprintf('%s%02d:%02d', $offset < 0 ? '-' : '+', intdiv(abs($offset), 3600), intdiv(abs($offset) % 3600, 60));
    return new \DateTimeImmutable('now', new \DateTimeZone($zone));
}

function sg_analytics_endpoint(): string
{
    $options = sg_options();
    return rtrim((string) ($options->index ?? '/'), '/') . '/?sg-analytics=collect';
}

/** Only supported adapters and safe identifiers may enter our small SQL dialect layer. */
function sg_analytics_store(): array
{
    static $store;
    if (isset($store)) return $store;
    $db = \Typecho\Db::get();
    $adapter = strtolower($db->getAdapterName());
    $driver = strpos($adapter, 'mysql') !== false ? 'mysql' : (strpos($adapter, 'sqlite') !== false ? 'sqlite' : (strpos($adapter, 'pgsql') !== false ? 'pgsql' : ''));
    $prefix = $db->getPrefix();
    if ($driver === '' || !preg_match('/^[a-zA-Z0-9_]*$/D', $prefix)) throw new \RuntimeException('Unsupported analytics database');
    $tables = [];
    foreach (['daily', 'visitors', 'pages'] as $name) {
        $tables[$name] = ($driver === 'mysql' ? '`' : '"') . $prefix . 'sg_analytics_' . $name . ($driver === 'mysql' ? '`' : '"');
    }
    try {
        // Probe all tables without reading rows. Steady-state collection needs no DDL.
        $db->query('SELECT 1 FROM ' . implode(', ', $tables) . ' WHERE 1 = 0', \Typecho\Db::WRITE);
    } catch (\Throwable $e) {
        $tail = $driver === 'mysql' ? ' ENGINE=InnoDB' : '';
        $db->query('CREATE TABLE IF NOT EXISTS ' . $tables['daily'] . ' (day VARCHAR(10) NOT NULL, metric VARCHAR(24) NOT NULL, dimension VARCHAR(128) NOT NULL, value BIGINT NOT NULL DEFAULT 0, PRIMARY KEY (day, metric, dimension))' . $tail, \Typecho\Db::WRITE);
        $db->query('CREATE TABLE IF NOT EXISTS ' . $tables['visitors'] . ' (day VARCHAR(10) NOT NULL, visitor_hash CHAR(64) NOT NULL, PRIMARY KEY (day, visitor_hash))' . $tail, \Typecho\Db::WRITE);
        $db->query('CREATE TABLE IF NOT EXISTS ' . $tables['pages'] . ' (day VARCHAR(10) NOT NULL, page_hash CHAR(64) NOT NULL, cid BIGINT NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, page_hash))' . $tail, \Typecho\Db::WRITE);
    }
    $store = [$db, $driver, $tables];
    return $store;
}

/** Typecho query() is not a parameter-binding API; quote through its real adapter. */
function sg_analytics_quote($db, string $value): string
{
    return $db->getAdapter()->quoteValue($value);
}

function sg_analytics_insert($db, string $driver, string $table, array $values): int
{
    $columns = implode(', ', array_keys($values));
    $quoted = implode(', ', array_map(static fn($value): string => is_int($value) ? (string) $value : sg_analytics_quote($db, (string) $value), array_values($values)));
    $sql = ($driver === 'mysql' ? 'INSERT IGNORE INTO ' : 'INSERT INTO ') . $table . ' (' . $columns . ') VALUES (' . $quoted . ')';
    if ($driver !== 'mysql') $sql .= ' ON CONFLICT DO NOTHING';
    return (int) $db->query($sql, \Typecho\Db::WRITE, \Typecho\Db::UPDATE);
}

function sg_analytics_increment($db, string $driver, string $table, string $day, string $metric, string $dimension, int $amount = 1): void
{
    if ($amount <= 0) return;
    $values = implode(', ', [sg_analytics_quote($db, $day), sg_analytics_quote($db, $metric), sg_analytics_quote($db, $dimension), (string) $amount]);
    $sql = 'INSERT INTO ' . $table . ' (day, metric, dimension, value) VALUES (' . $values . ')';
    $sql .= $driver === 'mysql' ? ' ON DUPLICATE KEY UPDATE value = value + ' . $amount : ' ON CONFLICT (day, metric, dimension) DO UPDATE SET value = ' . $table . '.value + ' . $amount;
    $db->query($sql, \Typecho\Db::WRITE);
}

function sg_analytics_device(): string
{
    $ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
    if ($ua === '' || preg_match('/bot|spider|crawl|slurp|headless|preview/i', $ua)) return 'bot';
    if (preg_match('/ipad|tablet|kindle|silk|android(?!.*mobile)/i', $ua)) return 'tablet';
    return preg_match('/mobile|iphone|ipod|windows phone/i', $ua) ? 'mobile' : 'desktop';
}

function sg_analytics_opted_out(): bool
{
    return ($_SERVER['HTTP_DNT'] ?? '') === '1' || ($_SERVER['HTTP_SEC_GPC'] ?? '') === '1';
}

/** A random cookie expires at site midnight. The DB sees only a day-specific hash. */
function sg_analytics_visitor(\DateTimeImmutable $now): string
{
    $day = $now->format('Y-m-d');
    $raw = $_COOKIE['sg_analytics_day'] ?? '';
    if (!is_string($raw) || !preg_match('/^' . preg_quote($day, '/') . '\.[a-f0-9]{32}$/D', $raw)) {
        $raw = $day . '.' . bin2hex(random_bytes(16));
        $options = sg_options();
        $path = (string) parse_url((string) ($options->siteUrl ?? '/'), PHP_URL_PATH);
        $path = '/' . trim($path, '/');
        if ($path !== '/') $path .= '/';
        setcookie('sg_analytics_day', $raw, [
            'expires' => $now->modify('tomorrow')->setTime(0, 0)->getTimestamp(), 'path' => $path,
            'secure' => strtolower((string) parse_url((string) ($options->siteUrl ?? ''), PHP_URL_SCHEME)) === 'https',
            'httponly' => true, 'samesite' => 'Lax',
        ]);
        $_COOKIE['sg_analytics_day'] = $raw;
    }
    return hash('sha256', $raw);
}

function sg_analytics_same_origin(): bool
{
    $options = sg_options();
    $expected = parse_url((string) ($options->siteUrl ?? ''));
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if (!is_string($origin) || $origin === '' || $origin === 'null' || !is_array($expected)) return false;
    $actual = parse_url($origin);
    if (!is_array($actual) || isset($actual['user']) || isset($actual['pass']) || isset($actual['path']) || isset($actual['query']) || isset($actual['fragment'])) return false;
    $scheme = strtolower((string) ($expected['scheme'] ?? ''));
    $actualScheme = strtolower((string) ($actual['scheme'] ?? ''));
    $port = (int) ($expected['port'] ?? ($scheme === 'https' ? 443 : 80));
    $actualPort = (int) ($actual['port'] ?? ($actualScheme === 'https' ? 443 : 80));
    return in_array($scheme, ['http', 'https'], true) && $scheme === $actualScheme && $port === $actualPort
        && strtolower((string) ($actual['host'] ?? '')) === strtolower((string) ($expected['host'] ?? ''))
        && (!isset($_SERVER['HTTP_SEC_FETCH_SITE']) || in_array($_SERVER['HTTP_SEC_FETCH_SITE'], ['same-origin', 'none'], true));
}

/** Never accept hidden/password/future posts as a public ranking or duration sample. */
function sg_analytics_public_post(int $cid): ?array
{
    if ($cid <= 0) return null;
    $db = \Typecho\Db::get();
    $row = $db->fetchRow($db->select('cid', 'title', 'slug', 'created', 'type')->from('table.contents')
        ->where('cid = ?', $cid)->where('type = ?', 'post')->where('status = ?', 'publish')
        ->where('(password IS NULL OR password = ?)', '')->where('created <= ?', time())->limit(1));
    return $row ?: null;
}

/** Idempotent page events and cumulative article-visible seconds, committed atomically. */
function sg_analytics_record(array $input): array
{
    if (!sg_analytics_enabled()) return ['ok' => true, 'ignored' => 'disabled'];
    if (sg_analytics_opted_out() || sg_analytics_device() === 'bot') return ['ok' => true, 'ignored' => 'privacy-or-bot'];
    $event = $input['event'] ?? null;
    $page = $input['page'] ?? null;
    $cid = array_key_exists('cid', $input) ? $input['cid'] : 0;
    $source = array_key_exists('source', $input) ? $input['source'] : 'direct';
    if (!in_array($event, ['pageview', 'reading'], true) || !is_string($page) || !preg_match('/^[a-f0-9]{32}$/D', $page)
        || !is_int($cid) || $cid < 0 || !is_string($source) || !in_array($source, ['direct', 'search', 'social', 'internal', 'other'], true)) {
        throw new \InvalidArgumentException('invalid-event');
    }
    $now = sg_analytics_now();
    $day = $now->format('Y-m-d');
    $seconds = 0;
    if ($event === 'reading') {
        $seconds = $input['seconds'] ?? null;
        $eventDay = $input['day'] ?? null;
        if (!is_int($seconds) || $seconds < 5 || $seconds > 1800 || !is_string($eventDay)
            || !in_array($eventDay, [$day, $now->modify('-1 day')->format('Y-m-d')], true)) throw new \InvalidArgumentException('invalid-duration');
        $day = $eventDay;
    }
    if ($cid > 0 && !sg_analytics_public_post($cid)) return ['ok' => true, 'ignored' => 'non-public'];
    if ($event === 'reading' && $cid === 0) return ['ok' => true, 'ignored' => 'not-article'];
    [$db, $driver, $tables] = sg_analytics_store();
    $visitor = sg_analytics_visitor($now);
    $pageHash = hash('sha256', $page);
    $d = sg_analytics_quote($db, $day);
    $p = sg_analytics_quote($db, $pageHash);
    $db->query($driver === 'sqlite' ? 'BEGIN IMMEDIATE' : 'BEGIN', \Typecho\Db::WRITE);
    try {
        if ($event === 'pageview') {
            $new = sg_analytics_insert($db, $driver, $tables['pages'], ['day' => $day, 'page_hash' => $pageHash, 'cid' => $cid, 'seconds' => 0]);
            if ($new) {
                sg_analytics_insert($db, $driver, $tables['daily'], ['day' => '0000-00-00', 'metric' => 'started', 'dimension' => 'all', 'value' => $now->getTimestamp()]);
                $dims = ['all', 'source:' . $source, 'device:' . sg_analytics_device()];
                if ($cid > 0) $dims[] = 'article:' . $cid;
                foreach ($dims as $dim) sg_analytics_increment($db, $driver, $tables['daily'], $day, 'pv', $dim);
                if (sg_analytics_insert($db, $driver, $tables['visitors'], ['day' => $day, 'visitor_hash' => $visitor])) {
                    sg_analytics_increment($db, $driver, $tables['daily'], $day, 'uv', 'all');
                }
            }
        } else {
            $lock = $driver === 'sqlite' ? '' : ' FOR UPDATE';
            $rows = $db->fetchAll($db->query('SELECT cid, seconds FROM ' . $tables['pages'] . " WHERE day = {$d} AND page_hash = {$p}" . $lock, \Typecho\Db::WRITE));
            $row = $rows[0] ?? null;
            if ($row && (int) $row['cid'] === $cid && $seconds > (int) $row['seconds']) {
                $delta = $seconds - (int) $row['seconds'];
                foreach (['all', 'article:' . $cid] as $dim) {
                    sg_analytics_increment($db, $driver, $tables['daily'], $day, 'read_seconds', $dim, $delta);
                    if ((int) $row['seconds'] === 0) sg_analytics_increment($db, $driver, $tables['daily'], $day, 'read_sessions', $dim);
                }
                $db->query('UPDATE ' . $tables['pages'] . " SET seconds = {$seconds} WHERE day = {$d} AND page_hash = {$p}", \Typecho\Db::WRITE);
            }
        }
        // One maintenance pass per day; aggregates last 90 days, dedup IDs at most 2 days.
        if (sg_analytics_insert($db, $driver, $tables['daily'], ['day' => $now->format('Y-m-d'), 'metric' => 'maintenance', 'dimension' => 'all', 'value' => 1])) {
            $cutoff = sg_analytics_quote($db, $now->modify('-89 days')->format('Y-m-d'));
            $short = sg_analytics_quote($db, $now->modify('-1 day')->format('Y-m-d'));
            $db->query('DELETE FROM ' . $tables['daily'] . " WHERE day < {$cutoff} AND day <> '0000-00-00'", \Typecho\Db::WRITE);
            foreach (['visitors', 'pages'] as $table) $db->query('DELETE FROM ' . $tables[$table] . " WHERE day < {$short}", \Typecho\Db::WRITE);
        }
        $db->query('COMMIT', \Typecho\Db::WRITE);
    } catch (\Throwable $e) {
        try { $db->query('ROLLBACK', \Typecho\Db::WRITE); } catch (\Throwable $ignored) {}
        throw $e;
    }
    return ['ok' => true, 'day' => $day];
}

function sg_analytics_data(int $days = 30): array
{
    $days = in_array($days, [7, 30, 90], true) ? $days : 30;
    $now = sg_analytics_now();
    $start = $now->setTime(0, 0)->modify('-' . ($days - 1) . ' days');
    $out = ['enabled' => sg_analytics_enabled(), 'available' => false, 'startedAt' => null, 'timezone' => $now->format('P'), 'days' => $days,
        'dates' => [], 'labels' => [], 'traffic' => [], 'totals' => ['pv' => 0, 'uv' => 0, 'seconds' => 0, 'sessions' => 0], 'sources' => [], 'devices' => [], 'topPosts' => []];
    $lookup = [];
    for ($i = 0; $i < $days; ++$i) {
        $date = $start->modify('+' . $i . ' days');
        $lookup[$date->format('Y-m-d')] = $i;
        $out['dates'][] = $date->format('Y-m-d'); $out['labels'][] = $date->format('n/j');
        $out['traffic'][] = ['pv' => null, 'uv' => null, 'seconds' => null, 'sessions' => null];
    }
    if (!$out['enabled']) return $out;
    try {
        [$db, $driver, $tables] = sg_analytics_store();
        $from = sg_analytics_quote($db, $start->format('Y-m-d'));
        $to = sg_analytics_quote($db, $now->format('Y-m-d'));
        $rows = $db->fetchAll('SELECT day, metric, dimension, value FROM ' . $tables['daily'] . " WHERE (day >= {$from} AND day <= {$to}) OR (day = '0000-00-00' AND metric = 'started')");
        foreach ($rows as $row) if ($row['metric'] === 'started') $out['startedAt'] = (new \DateTimeImmutable('@' . (int) $row['value']))->setTimezone($now->getTimezone())->format('Y-m-d');
        foreach ($out['dates'] as $i => $day) if ($out['startedAt'] !== null && $day >= $out['startedAt']) $out['traffic'][$i] = ['pv' => 0, 'uv' => 0, 'seconds' => 0, 'sessions' => 0];
        $sources = []; $devices = []; $posts = [];
        foreach ($rows as $row) {
            $day = (string) $row['day']; $metric = (string) $row['metric']; $dim = (string) $row['dimension']; $value = max(0, (int) $row['value']);
            if (!isset($lookup[$day])) continue;
            $key = ['pv' => 'pv', 'uv' => 'uv', 'read_seconds' => 'seconds', 'read_sessions' => 'sessions'][$metric] ?? null;
            if ($dim === 'all' && $key !== null) { $out['traffic'][$lookup[$day]][$key] = $value; $out['totals'][$key] += $value; }
            if ($metric !== 'pv') continue;
            if (strpos($dim, 'source:') === 0) $sources[substr($dim, 7)] = ($sources[substr($dim, 7)] ?? 0) + $value;
            if (strpos($dim, 'device:') === 0) $devices[substr($dim, 7)] = ($devices[substr($dim, 7)] ?? 0) + $value;
            if (strpos($dim, 'article:') === 0) $posts[(int) substr($dim, 8)] = ($posts[(int) substr($dim, 8)] ?? 0) + $value;
        }
        $sourceNames = ['direct' => '直接访问', 'search' => '搜索引擎', 'social' => '社交媒体', 'internal' => '站内导航', 'other' => '其他外链'];
        foreach ($sourceNames as $key => $name) if (($sources[$key] ?? 0) > 0) $out['sources'][] = ['name' => $name, 'value' => $sources[$key]];
        foreach (['desktop' => '桌面设备', 'mobile' => '移动设备', 'tablet' => '平板设备'] as $key => $name) if (($devices[$key] ?? 0) > 0) $out['devices'][] = ['name' => $name, 'value' => $devices[$key]];
        arsort($posts);
        foreach ($posts as $cid => $views) {
            $post = sg_analytics_public_post((int) $cid);
            if (!$post) continue;
            $out['topPosts'][] = ['cid' => (int) $cid, 'title' => (string) $post['title'], 'url' => sg_search_permalink($post), 'views' => $views];
            if (count($out['topPosts']) === 8) break;
        }
        $out['available'] = true;
    } catch (\Throwable $e) {
        // Collection failure must never break the site or masquerade as zero traffic.
    }
    return $out;
}

function sg_analytics_dispatch(): void
{
    if (!isset($_GET['sg-analytics'])) return;
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    $action = $_GET['sg-analytics'];
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $status = 200; $payload = [];
    if (!is_string($action) || !in_array($action, ['collect', 'data'], true)) { $status = 404; $payload = ['ok' => false, 'error' => 'unknown-action']; }
    elseif (($action === 'collect' && $method !== 'POST') || ($action === 'data' && !in_array($method, ['GET', 'HEAD'], true))) {
        $status = 405; header('Allow: ' . ($action === 'collect' ? 'POST' : 'GET, HEAD')); $payload = ['ok' => false, 'error' => 'method-not-allowed'];
    } elseif ($action === 'data') {
        $days = filter_var($_GET['days'] ?? 30, FILTER_VALIDATE_INT);
        $data = sg_analytics_data($days === false ? 30 : $days);
        $payload = ['ok' => $data['available'] || !$data['enabled'], 'data' => $data];
        if (!$payload['ok']) $status = 503;
    } elseif (!sg_analytics_same_origin()) { $status = 403; $payload = ['ok' => false, 'error' => 'forbidden']; }
    elseif (!preg_match('/^application\/json(?:\s*;|$)/i', (string) ($_SERVER['CONTENT_TYPE'] ?? ''))) { $status = 415; $payload = ['ok' => false, 'error' => 'json-required']; }
    else {
        $raw = file_get_contents('php://input', false, null, 0, 2049);
        if (!is_string($raw) || strlen($raw) > 2048) { $status = 413; $payload = ['ok' => false, 'error' => 'payload-too-large']; }
        else {
            $input = json_decode($raw, true, 8);
            if (!is_array($input) || substr(ltrim($raw), 0, 1) !== '{') { $status = 400; $payload = ['ok' => false, 'error' => 'invalid-json']; }
            else try { $payload = sg_analytics_record($input); }
            catch (\InvalidArgumentException $e) { $status = 400; $payload = ['ok' => false, 'error' => $e->getMessage()]; }
            catch (\Throwable $e) { $status = 503; $payload = ['ok' => false, 'error' => 'storage-unavailable']; }
        }
    }
    http_response_code($status);
    try { \Typecho\Response::getInstance()->setStatus($status); } catch (\Throwable $e) {}
    if ($method !== 'HEAD') echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG);
    exit;
}
