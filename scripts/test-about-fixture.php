<?php
/**
 * Isolated Typecho host for the real About template.
 * Usage: php scripts/test-about-fixture.php <loopback-base> <request-path>
 * All content is explicit QA data. No database or external service is used.
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') exit;
define('__TYPECHO_ROOT_DIR__', dirname(__DIR__));
define('SG_ROOT', dirname(__DIR__));
error_reporting(E_ALL);
ini_set('display_errors', 'stderr');
set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $severity)) return false;
    throw new ErrorException($message, 0, $severity, $file, $line);
});

$aboutFixtureBase = rtrim((string) ($argv[1] ?? 'http://127.0.0.1:8199'), '/');
$aboutFixtureRequest = (string) ($argv[2] ?? '/about/sample/');
$aboutFixturePath = (string) (parse_url($aboutFixtureRequest, PHP_URL_PATH) ?: '/about/sample/');
parse_str((string) (parse_url($aboutFixtureRequest, PHP_URL_QUERY) ?: ''), $_GET);
$_SERVER['REQUEST_URI'] = $aboutFixtureRequest;
$aboutFixtureState = explode('/', trim($aboutFixturePath, '/'))[1] ?? 'sample';
if (!in_array($aboutFixtureState, ['sample', 'empty', 'long', 'overrides'], true)) $aboutFixtureState = 'sample';
$aboutFixtureEmpty = $aboutFixtureState === 'empty';
$aboutFixtureLong = $aboutFixtureState === 'long';
$aboutFixtureSuffix = $aboutFixtureLong ? ' · ' . str_repeat('在日常里保持好奇，认真记录光影与细节。', 5) . str_repeat('UnbrokenAboutValue', 8) : '';
$aboutFixtureFields = $aboutFixtureEmpty ? [] : [
    'cover' => '/home-cover.svg?fixture=about&caption="林间"',
    'subtitle' => '你好，欢迎走进我的生活 & "展厅"' . $aboutFixtureSuffix,
    'aboutSignature' => '记录生活 & "折腾" 技术，慢慢成为自己。' . $aboutFixtureSuffix,
    'aboutStatus' => '写代码, 读书 & "散步", 保持好奇, 记录日常, 第五项不应出现',
    'aboutDoing' => '打磨自己的博客 & "数字花园"。' . "\n" . '把想法做成可使用的小东西。' . $aboutFixtureSuffix,
    'aboutLikes' => '摄影、夜色与雨声 & "路过的光"。' . $aboutFixtureSuffix,
    'aboutPlace' => '杭州 & "中国"' . $aboutFixtureSuffix,
    'aboutReading' => '《设计中的设计》 & "日常"' . $aboutFixtureSuffix,
    'aboutListening' => '窗外的雨声 & "慢歌"' . $aboutFixtureSuffix,
    'aboutTools' => 'Typecho / PHP / TypeScript & "Vite"' . $aboutFixtureSuffix,
    'aboutMotto' => '认真生活 & "保持好奇"' . $aboutFixtureSuffix,
    'aboutContact' => '欢迎交流博客、界面 & "生活"。' . "\n" . '邮箱与公开链接都在这里。' . $aboutFixtureSuffix,
];
if ($aboutFixtureState === 'overrides') {
    $aboutFixtureFields['aboutWorkCover'] = '/home-cover.svg?fixture=work-custom&caption="书桌"';
    $aboutFixtureFields['aboutLifeCover'] = '/cover.svg?fixture=life-custom&caption="湖面"';
}

$aboutFixtureProjects = $aboutFixtureEmpty ? [] : [
    ['name' => 'Soraglass & "空璃" <mark data-about-fixture-injected>原样文字</mark>' . $aboutFixtureSuffix, 'description' => '把阅读 & "表达" 放进自己的博客。' . $aboutFixtureSuffix, 'githubUrl' => 'https://example.test/project?from=about&name="soraglass"', 'language' => 'TypeScript', 'tags' => ['theme', 'Typecho']],
    ['name' => 'Gallery & "光影"' . $aboutFixtureSuffix, 'description' => '为照片保留一个妥帖的位置 & "注脚"。' . $aboutFixtureSuffix, 'url' => 'https://example.test/gallery?from=about&name="gallery"', 'language' => 'PHP', 'tags' => ['photos']],
    ['name' => 'Frontend & "实验"' . $aboutFixtureSuffix, 'note' => '没有固定题目的界面练习 & "新想法"。' . $aboutFixtureSuffix, 'url' => '/projects/?from=about&name="experiments"', 'language' => 'CSS', 'tags' => []],
    ['name' => '第四个项目不应出现在关于页', 'description' => '最多只展示三个精选项目。', 'url' => 'https://example.test/fourth'],
];
$aboutFixtureSocial = $aboutFixtureEmpty ? [] : [
    ['name' => 'GitHub & "代码"' . ($aboutFixtureLong ? $aboutFixtureSuffix : ''), 'icon' => 'github', 'url' => 'https://example.test/profile?from=about&name="author"'],
    ['name' => 'Mail & "联系"', 'icon' => 'mail', 'url' => 'mailto:about@example.test?subject=Hello&body="About"'],
];
$aboutFixtureBody = $aboutFixtureEmpty ? '' : '<h2 data-about-fixture-heading>生活里的一些片刻</h2>'
    . '<p data-about-fixture-rich>保留 <strong>加粗 &amp; &quot;正文&quot;</strong> 与 <a data-about-fixture-body-link href="/notes/?from=about&amp;name=&quot;body&quot;">正文链接</a>。'
    . ($aboutFixtureLong ? htmlspecialchars($aboutFixtureSuffix, ENT_QUOTES, 'UTF-8') : '') . '</p>'
    . '<p><a data-about-fixture-away href="/away/">离开关于页 fixture</a></p>'
    . '<ul><li>为自己留一点写作的时间。</li><li>读书、散步，记录身边的变化。</li></ul>';
$aboutFixtureOptions = [
    'sgAuthorName' => '林间 & "小路"' . ($aboutFixtureLong ? $aboutFixtureSuffix : ''),
    'sgAvatarUrl' => '/cover.svg?fixture=avatar&name="author"',
    'sgDefaultCover' => '/home-cover.svg?fixture=global-cover&name="default"',
    'sgAboutSignature' => $aboutFixtureEmpty ? '' : '全局签名不应覆盖页面字段',
    'sgAboutStatus' => '', 'sgAboutDoing' => '', 'sgAboutLikes' => '', 'sgAboutContact' => '',
];
if (isset($_GET['globalcovers'])) {
    $aboutFixtureOptions['sgAboutWorkCover'] = '/home-cover.svg?fixture=work-global&caption="工作台"';
    $aboutFixtureOptions['sgAboutLifeCover'] = '/cover.svg?fixture=life-global&caption="日常"';
}

function sg_e($value): string { return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8'); }
function sg_opt(string $key, string $default = ''): string
{
    $value = $GLOBALS['aboutFixtureOptions'][$key] ?? null;
    return is_string($value) && $value !== '' ? $value : $default;
}

// Match lib/fields.php, including the already-escaped sg_value() return value.
function sg_field($archive, string $key, string $default = ''): string
{
    $value = $archive->fields->{$key} ?? null;
    return is_string($value) && $value !== '' ? $value : $default;
}
function sg_value($row, string $key, string $default = ''): string
{
    if (!is_array($row) || !isset($row[$key]) || !is_scalar($row[$key]) || (string) $row[$key] === '') return $default;
    return sg_e((string) $row[$key]);
}
function sg_theme_url(string $path = ''): string
{
    // The shared fixture host serves this image in memory. Keep the requested
    // theme asset in the query so fallback selection remains observable.
    return $GLOBALS['aboutFixtureBase'] . '/cover.svg?theme-asset=' . rawurlencode(ltrim($path, '/'));
}
function sg_bg_url(string $value): string
{
    $value = trim($value);
    if ($value === '') return '';
    if (preg_match('#^(?:https?:)?//#i', $value) === 1 || preg_match('#^data:image/[a-z0-9.+-]+;base64,#i', $value) === 1 || str_starts_with($value, '/')) return $value;
    if (str_starts_with($value, 'data:')) return '';
    if (str_starts_with($value, 'usr/') || str_starts_with($value, 'www/')) return $GLOBALS['aboutFixtureBase'] . '/' . $value;
    return sg_theme_url($value);
}
function sg_media(string $value, string $fallback = ''): string { return sg_bg_url($value) ?: $fallback; }
function sg_placeholder(int $id = 1015, int $width = 1200, int $height = 600): string { return sg_theme_url('dist/img/ph-4.svg'); }
function sg_json(string $key, string $name, array $default = []): array { return $key === 'sgSocial' ? $GLOBALS['aboutFixtureSocial'] : $default; }
function sg_page_exists(string $slug): bool { return $slug === 'archives' || ($slug === 'projects' && !$GLOBALS['aboutFixtureEmpty']); }
function sg_page_url(string $slug): string { return $GLOBALS['aboutFixtureBase'] . '/' . $slug . '/'; }
function sg_page_raw_text_by_slug(string $slug): string { return $slug === 'projects' ? json_encode($GLOBALS['aboutFixtureProjects'], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR) : ''; }
function sg_projects_for_page($archive, string $rawText = '', bool &$fromBody = false): array
{
    $fromBody = $rawText !== '';
    return $GLOBALS['aboutFixtureProjects'];
}
function sg_post_heatmap(): array
{
    if ($GLOBALS['aboutFixtureEmpty']) return [];
    return [date('Y-m-d') => 2, date('Y-m-d', strtotime('-1 day')) => 1, date('Y-m-d', strtotime('-30 days')) => 3];
}
function sg_activity_feed(int $limit = 12): array
{
    if ($GLOBALS['aboutFixtureEmpty']) return [];
    return array_slice([
        ['url' => $GLOBALS['aboutFixtureBase'] . '/archives/101/?from=about&name="feed"', 'kind' => '文章', 'action' => '更新了', 'title' => '记录 & "林间" 的光' . $GLOBALS['aboutFixtureSuffix'], 'date' => date('Y-m-d'), 'time' => time()],
        ['url' => $GLOBALS['aboutFixtureBase'] . '/notes/102/', 'kind' => '碎语', 'action' => '记录了', 'title' => '今天也在保持好奇', 'date' => date('Y-m-d', strtotime('-1 day')), 'time' => strtotime('-1 day')],
    ], 0, $limit);
}
require SG_ROOT . '/lib/icons.php';

final class AboutFixturePage
{
    public string $title = '关于 & "林间小路"';
    public string $slug = 'about';
    public int $cid = 9;
    public string $content;
    public object $fields;
    public object $options;
    public function __construct()
    {
        $this->content = $GLOBALS['aboutFixtureBody'];
        $this->fields = (object) $GLOBALS['aboutFixtureFields'];
        $this->options = (object) ['siteUrl' => $GLOBALS['aboutFixtureBase'] . '/', 'title' => 'Soraglass About QA'];
    }
    public function render(): void { require SG_ROOT . '/page-about.php'; }
    public function content(): void { echo $this->content; }
    public function need(string $template): void
    {
        if ($template === 'header.php') {
            echo '<!doctype html><html lang="zh-CN" class="sg-ready" data-sg-palette="paper"><head><meta charset="utf-8">';
            echo '<meta name="viewport" content="width=device-width,initial-scale=1"><title>About fixture</title><link rel="stylesheet" data-sg-style href="/theme.css">';
            echo '<script type="application/json" data-sg-config>{"themeUrl":"/","themeColors":[],"bgImages":[],"danmaku":[],"effects":false,"clickEffect":false,"season":"none","placeholder":"","playlist":[],"nav":[],"analytics":{"enabled":false}}</script>';
            echo '<script>window.SG=JSON.parse(document.querySelector("[data-sg-config]").textContent);</script>';
            if (!isset($_GET['nojs'])) echo '<script type="module" src="/entry.js"></script>';
            echo '</head><body class="sg-body"><a class="sg-skip" href="#sg-main">跳到正文</a>';
            echo '<div class="sg-bg" aria-hidden="true"><div class="sg-gradient"></div></div>';
            return;
        }
        if ($template === 'footer.php') {
            $expectations = [
                'state' => $GLOBALS['aboutFixtureState'], 'author' => sg_opt('sgAuthorName'), 'fields' => $GLOBALS['aboutFixtureFields'],
                'projects' => array_slice($GLOBALS['aboutFixtureProjects'], 0, 3), 'social' => $GLOBALS['aboutFixtureSocial'],
                'feed' => sg_activity_feed(), 'yearPosts' => array_sum(sg_post_heatmap()),
            ];
            echo '<script type="application/json" data-about-fixture-expectations>' . json_encode($expectations, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR) . '</script>';
            echo '<div class="sg-loading" id="sg-loading" aria-hidden="true"></div><div class="sg-footer-zone"><footer class="sg-footer-wrap"><div class="sg-footer" data-about-fixture-footer>关于页浏览器夹具</div></footer></div></body></html>';
            return;
        }
        // Typecho Archive::need() requires files in this method scope as well.
        // Locals owned by page-about.php must be passed through a direct include.
        require SG_ROOT . '/' . ltrim($template, '/');
    }
}

$aboutFixturePage = new AboutFixturePage();
if ($aboutFixturePath === '/away/') {
    $aboutFixturePage->need('header.php');
    echo '<main id="sg-main" tabindex="-1" data-sg-page="fixture-away"><h1>About lifecycle QA destination</h1><a data-about-fixture-return href="/about/sample/">Return to About</a></main>';
    $aboutFixturePage->need('footer.php');
} else {
    $aboutFixturePage->render();
}
