<?php
/** Render the real post.php and sg_e; only CMS data and outer chrome are fixtures. */
error_reporting(E_ALL);
define('__TYPECHO_ROOT_DIR__', dirname(__DIR__));
require __DIR__ . '/../lib/config.php';
require __DIR__ . '/../lib/icons.php';
$base = $argv[1];
parse_str(parse_url($argv[2] ?? '/', PHP_URL_QUERY) ?: '', $params);
$mode = $params['mode'] ?? 'sample';
$longTitle = '白色封面上的完整文章标题：测试两行截断，同时保留辅助技术可以读取的完整链接名称';
/* Card mode loads the real fields/search modules; this adapter only supplies read-only CMS rows. */
if ($mode === 'cards' || $mode === 'home-cards') {
    date_default_timezone_set('UTC');
    class PostLinksFixtureOptions {
        public static function alloc(): object { return (object) ['timezone' => 28800]; }
    }
    class_alias(PostLinksFixtureOptions::class, 'Widget\\Options');
    class PostLinksFixtureDb {
        public array $queries = [];
        public static function get(): self { static $db; return $db ??= new self(); }
        public function getPrefix(): string { return 'fixture_'; }
        public function fetchAll(string $sql): array {
            $this->queries[] = $sql;
            if (str_contains($sql, "f.name = 'sticky'")) return [];
            if (str_contains($sql, 'FROM fixture_contents')) return $GLOBALS['fixtureRows'];
            if (str_contains($sql, 'FROM fixture_fields')) return [
                ['cid' => 1, 'name' => 'cover', 'type' => 'str', 'str_value' => '', 'int_value' => 0],
                ['cid' => 2, 'name' => 'cover', 'type' => 'str', 'str_value' => '/cover.svg', 'int_value' => 0],
                ['cid' => 2, 'name' => 'views', 'type' => 'int', 'str_value' => '999', 'int_value' => 0],
                ['cid' => 3, 'name' => 'views', 'type' => 'str', 'str_value' => '42', 'int_value' => 999],
            ];
            if (str_contains($sql, "m.type = 'category'")) return [['cid' => 1, 'name' => '无路由分类', 'slug' => ''], ['cid' => 2, 'name' => '技术', 'slug' => 'tech']];
            if (str_contains($sql, "m.type = 'tag'")) return [['cid' => 1, 'name' => '无路由标签', 'slug' => ''], ['cid' => 2, 'name' => 'PHP', 'slug' => 'php']];
            throw new RuntimeException('Unexpected query: ' . $sql);
        }
        public function query($sql): never { throw new RuntimeException('Card tests must not write'); }
    }
    class PostLinksFixtureRouter {
        public static function url(string $type, array $row, string $index = ''): string {
            return $type === 'post' ? '/archives/' . $row['cid'] . '/' : $index . $type . '/' . ($row['slug'] ?? '') . '/';
        }
    }
    class PostLinksFixtureCommon {
        public static function url(string $path, string $index): string { return rtrim($index, '/') . '/' . ltrim($path, '/'); }
    }
    class_alias(PostLinksFixtureDb::class, 'Typecho\\Db');
    class_alias(PostLinksFixtureRouter::class, 'Typecho\\Router');
    class_alias(PostLinksFixtureCommon::class, 'Typecho\\Common');
    require __DIR__ . '/../lib/fields.php';
    require __DIR__ . '/../lib/search.php';
    $options = new class($base) {
        public string $siteUrl;
        public string $index;
        public string $sgDefaultCover = '/configured-default.svg';
        public function __construct(string $base) { $this->siteUrl = $this->index = $base . '/'; }
        public function __get($name) { return null; }
    };
    $GLOBALS['SG_CONTEXT'] = (object) ['options' => $options];
    $GLOBALS['fixtureRows'] = array_map(static fn(int $cid): array => [
        'cid' => $cid, 'title' => $cid === 3 ? null : ($cid === 1 ? '\"><script>window.__cardXss=1</script>' : $longTitle),
        'slug' => 'post-' . $cid, 'type' => 'post', 'created' => strtotime('2025-12-31 17:30:00 UTC'),
        'text' => '<p>常驻摘要与真实阅读量。保留完整的标题文本以及分类标签。</p>' . ($cid === 3 ? '' : '<img src="' . ($cid === 1 ? '/body-image-cover.svg' : '/body-image-explicit-ignored.svg') . '">'),
    ], [1, 2, 3]);
    $db = PostLinksFixtureDb::get();
    $home = sg_home_articles(3);
    $homeQueryCount = count($db->queries);
    $search = sg_search_cards($GLOBALS['fixtureRows']);
    $searchQueryCount = count($db->queries) - $homeQueryCount;
    $values = array_map('sg_card_views', [null, '', 'invalid', 0, '0', ['type' => 'int', 'int_value' => 0, 'str_value' => '99'], ['type' => 'str', 'str_value' => '42', 'int_value' => 99]]);

    if ($mode === 'home-cards') {
        $homeCards = $home;
        foreach ($homeCards as &$homeCard) {
            $homeCard['homeFeatured'] = true;
            $homeCard['cover'] = '/home-cover.svg';
        }
        unset($homeCard);
        $homeCards[0]['title'] = '湖岸步行随记：雨后从旧街走到山脚';
        $homeCards[1]['title'] = 'Markdown 语法与外挂标签的写法汇总，以及在站点页面中的完整渲染效果';
        $homeCards[1]['sticky'] = 1;
        $homeCards[2]['title'] = '再读一次多年前写下的旅行日记';
        $textOnlyCard = [
            'homeFeatured' => true,
            'title' => '留在纸上的旧信',
            'url' => $base . '/archives/4/',
            'cover' => '',
            'created' => 0,
            'quote' => '这张卡片用于核对首页纯文字文章仍保留既有的标题、日期栏和摘要样式。',
            'cates' => [['name' => '随笔', 'url' => '']],
            'tagRows' => [['name' => '手记', 'url' => '']],
            'views' => 12,
        ];
        $homeSourceCards = array_merge($homeCards, array_slice($homeCards, 0, 3));
        $homeSourceCards[5] = $textOnlyCard;
        $homeCount = max(0, min(6, (int) ($params['count'] ?? 6)));
        $homeLayoutCards = array_slice($homeSourceCards, 0, $homeCount);
        echo '<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/theme.css"></head><body>';
        echo '<main id="sg-main" class="sg-main sg-main--home"><div class="sg-home-body"><div class="sg-home-main">';
        echo sg_home_featured_section_html($homeLayoutCards);
        echo '</div><aside class="sg-home-aside"></aside></div></main></body></html>';
        exit;
    }

    echo '<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/theme.css"></head><body><main id="sg-main" class="sg-main sg-main--pad">';
    echo '<script type="application/json" id="card-data">' . json_encode([
        'home' => $home, 'search' => $search, 'values' => $values,
        'queries' => [$homeQueryCount, $searchQueryCount],
        'media' => [sg_media('usr/uploads/cover.svg'), sg_media('dist/img/own.svg')],
        'genericCover' => sg_cover((object) ['fields' => (object) []]),
        'defaultListCover' => $home[2]['cover'],
    ], JSON_HEX_TAG | JSON_UNESCAPED_UNICODE) . '</script>';
    echo '<section class="sg-reading-list">';
    $search[1]['sticky'] = 1;
    $search[1]['cates'][] = ['name' => '很长很长的中文分类和英文OutsideTheMountainAndBeyondTheSunrise', 'url' => '/category/long/'];
    foreach (array_merge($home, $search) as $card) echo sg_feature_card_html($card);
    echo sg_feature_card_html(['title' => $longTitle, 'quote' => str_repeat('常驻文字摘要。', 30), 'url' => '/archives/8/', 'sticky' => 1, 'archive' => true, 'views' => 0]);
    $sgCardArchive = (object) ['title' => 'Widget 卡片', 'cid' => 9, 'permalink' => '/archives/9/', 'created' => strtotime('2026-01-01 15:30:00 UTC'), 'date' => (object) ['timeStamp' => strtotime('2026-01-01 23:30:00 UTC')], 'categories' => [], 'tags' => [], 'fields' => (object) ['description' => 'Widget 已载入字段', 'cover' => '', 'views' => 0]];
    require __DIR__ . '/../partials/card-post.php';
    $sgCardArchive->created = 0;
    $sgCardArchive->date->timeStamp = 28800;
    $sgCardArchive->fields->cover = '/cover.svg';
    $sgCardArchive->fields->views = null;
    $sgCardArchive->categories = [['name' => '独立分类', 'permalink' => '/category/only/']];
    require __DIR__ . '/../partials/card-post.php';
    echo sg_feature_card_html(['title' => '无附加信息', 'quote' => '无需空白分隔线']);
    echo '</section></main></body></html>';
    exit;
}
if ($mode === 'notes') {
    date_default_timezone_set('UTC');
    function sg_page_head(array $head): void {}
    function sg_media(string $value, string $fallback = ''): string { return '/cover.svg'; }
    function sg_notes(int $limit): array {
        $created = strtotime('2025-12-31 17:30:00 UTC');
        $recent = time() - 7200;
        return [
            ['ts' => $created + 28800, 'created' => $created, 'body' => '跨年碎语', 'tag' => '日常', 'images' => ['/cover.svg']],
            ['ts' => $recent + 28800, 'created' => $recent, 'body' => '两小时前'],
            ['ts' => 0, 'created' => 0, 'body' => '日期未知'],
        ];
    }
}
if ($mode !== 'cards') {
function sg_categories($archive): array { return []; }
function sg_tag_chips($archive): string { return ''; }
function sg_field($archive, $key, $default = '') { return $default; }
function sg_is_note($cid): bool { return false; }
function sg_reading_stats($html): array { return ['chars' => 8, 'minutes' => 1]; }
function sg_views_bump($archive): string { return '0'; }
function sg_adjacent_post($archive, $direction = 'prev'): ?array {
    global $mode, $longTitle;
    if ($mode === 'empty' || ($mode === 'single' && $direction === 'next')) return null;
    return ['url' => '/archives/' . ($direction === 'prev' ? '1' : '2') . '/', 'cover' => '/cover.svg', 'title' => $mode === 'null' ? null : ($mode === 'escape' ? '"><img src=x onerror=window.__xss=1>' : $longTitle)];
}
function sg_related_posts($archive, $limit = 6): array {
    global $mode, $longTitle;
    if ($mode === 'empty' || $mode === 'single') return [];
    return [['url' => '/archives/3/', 'cover' => '/cover.svg', 'title' => $mode === 'null' ? null : ($mode === 'escape' ? '"><script>window.__xss=2</script>' : $longTitle), 'date' => '2026-12-07']];
}
}
$view = new class($base) {
    public object $options;
    public function __construct(string $base) { $this->options = (object) ['siteUrl' => $base]; }
    // Like Typecho: magic values are read via __get, not echoing methods or __isset.
    public function __get($name) { return ['title' => '真实文章模板测试', 'cid' => 7, 'created' => 1796553600, 'modified' => 1796553600, 'slug' => 'sample-page', 'fields' => (object) ['view' => 'default']][$name] ?? null; }
    public function content(): void {
        global $mode;
        echo '<p>文章正文夹具。汉字高亮测试。</p>';
        if ($mode !== 'reading') return;
        echo '<h2>技术阅读夹具</h2><p>列表与段落保持可读。</p><ul><li>外层<ul><li>内层<ul><li>第三层</li></ul></li></ul></li></ul><ol><li>步骤<ol><li>子步骤</li></ol></li></ol>';
        echo '<table id="reading-table"><caption id="parameter-caption">接口参数</caption><thead><tr><th id="parameter-name" scope="col">参数</th><th id="parameter-detail" scope="col">说明</th><th scope="col">示例</th></tr></thead><tbody><tr><th scope="row"><code>description</code></th><td headers="parameter-detail">一段不会被裁切的说明文字</td><td><code>https://example.test/a/long/unbroken/parameter/example</code></td></tr></tbody></table>';
        echo '<table id="unnamed-table"><tbody><tr><td>无标题表格</td></tr></tbody></table><table><caption>无需改写的标题</caption><tbody><tr><td>值</td></tr></tbody></table>';
        echo '<div class="sg-table-wrap" tabindex="0" role="region" aria-label="作者包装"><table id="prewrapped"><tr><td>保留原包装</td></tr></table></div>';
        echo '<pre><code class="lang-json">{"description":"原始 JSON"}</code></pre><pre class="language-bash"><code>printf "%s" "original bash"</code></pre><pre class="lang-php"><code>&lt;?php echo "original php";</code></pre><pre><code>unmarked text</code></pre>';
    }
    public function date($format): void { echo date($format, $this->created); }
    public function need($path): void {}
    public function render(): void {
        global $mode;
        if ($mode === 'notes') {
            require __DIR__ . '/../partials/notes-stream.php';
        } elseif ($mode === 'page') {
            require __DIR__ . '/../page.php';
        } else {
            require __DIR__ . '/../post.php';
        }
    }
};
?><!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Post links fixture</title><link rel="stylesheet" href="/theme.css" data-sg-style></head><body>
<?php $view->render(); ?>
</body></html>
