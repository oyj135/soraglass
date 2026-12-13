<?php
use Typecho\Db;

if (PHP_SAPI !== 'cli') exit;

define('__TYPECHO_ROOT_DIR__', getenv('TYPECHO_ROOT') ?: 'D:/typecho-sandbox');
define('__TYPECHO_ROOT_URL__', $argv[1] ?? 'https://example.invalid/blog/');
define('__TYPECHO_PLUGIN_DIR__', '/__no_plugins__');
define('__TYPECHO_THEME_DIR__', '/__no_themes__');
require __TYPECHO_ROOT_DIR__ . '/var/Typecho/Common.php';
require dirname(__DIR__) . '/lib/config.php';
require SG_ROOT . '/lib/fields.php';
require SG_ROOT . '/lib/icons.php';

date_default_timezone_set('UTC');
$db = new Db('Pdo_SQLite', 'qa_');
$db->addServer(['file' => ':memory:'], Db::READ);
Db::set($db);
$pdo = $db->selectDb(Db::READ);
Widget\Options::alloc(['test' => 1])->push([
    'siteUrl' => __TYPECHO_ROOT_URL__, 'rewrite' => isset($argv[1]), 'timezone' => 28800,
    'secret' => 'fixture', 'theme' => 'qa', 'pageSize' => 10, 'postsListSize' => 10,
]);
Typecho\Date::setTimezoneOffset(28800);
Typecho\Date::$serverTimeStamp = strtotime('2026-12-13');
Typecho\Router::setRoutes([
    'post' => ['url' => '/[year]/[month]/[day]/[slug]/[cid]/'],
    'page' => ['url' => '/[slug]/'],
]);
Typecho\Plugin::init([]);

class ArchiveFixture extends Widget\Archive
{
    public function execute(): void {}

    public function render(): string
    {
        ob_start();
        require SG_ROOT . '/partials/views/archives.php';
        return ob_get_clean();
    }
}

$pdo->exec("CREATE TABLE qa_contents (
    cid INTEGER PRIMARY KEY, created INTEGER, title TEXT, slug TEXT, type TEXT DEFAULT 'post',
    status TEXT DEFAULT 'publish', password TEXT DEFAULT '', authorId INTEGER DEFAULT 2,
    modified INTEGER, commentsNum INTEGER, allowComment INTEGER, allowPing INTEGER, allowFeed INTEGER,
    template TEXT, parent INTEGER
);
CREATE TABLE qa_metas (mid INTEGER, type TEXT, slug TEXT, name TEXT);
CREATE TABLE qa_relationships (mid INTEGER, cid INTEGER);
CREATE TABLE qa_fields (cid INTEGER, name TEXT, type TEXT, str_value TEXT);
INSERT INTO qa_metas VALUES (1, 'category', 'notes', '随笔'), (2, 'category', 'chat', '碎语');
INSERT INTO qa_relationships VALUES (1, 11), (2, 12);
INSERT INTO qa_fields VALUES (99, 'archiveNote2026', 'str', '这一年，写了些技术，也建起了自己的小天地。');");
$insert = $pdo->prepare('INSERT INTO qa_contents (cid, created, title, slug) VALUES (?, ?, ?, ?)');
$add = static function (int $cid, string $date, string $title) use ($insert): void {
    $insert->execute([$cid, strtotime($date), htmlspecialchars($title), 'post-' . $cid]);
};
$add(1, '2026-12-11', '一架纸飞机，飞过白昼与夜晚');
$add(2, '2026-12-05', '冬日散步，在街角遇到一棵银杏');
$add(3, '2026-11-29 01:00', 'Soraglass 使用文档 · 01 安装与更新');
$add(4, '2026-11-29 02:00', 'Soraglass 使用文档 · 02 主题设置');
$add(5, '2026-11-29 03:00', '写在十一月末');
$add(6, '2026-11-29 04:00', 'Soraglass 使用文档 · 03 页面与导航');
$add(7, '2026-11-14', 'Soraglass 使用文档 · 04 独立的一篇');
$add(8, '2026-05-09', '密文标题');
$add(9, '2026-03-10', str_repeat('LongTitle', 12) . ' <b>测试</b>');
$add(10, '2025-12-31 16:00', '新年第一篇');
foreach ([11, 12, 13, 14] as $cid) $add($cid, '2026-09-30', '应排除的文章');
$add(15, '2026-12-14', '应排除的文章');
$pdo->exec("UPDATE qa_contents SET password = 'fixture' WHERE cid = 8;
    UPDATE qa_contents SET status = 'draft' WHERE cid = 13;
    UPDATE qa_contents SET type = 'page' WHERE cid = 14;");
for ($index = 1; $index <= 205; $index++) {
    $add(100 + $index, '2025-01-01 +' . $index . ' days', '去年的第 ' . $index . ' 篇');
}
for ($year = 2017; $year <= 2024; $year++) $add($year, $year . '-03-01', $year . ' 年的春天');

$page = ArchiveFixture::alloc(['type' => 'page']);
$page->push(['cid' => 99, 'slug' => 'archives', 'type' => 'page', 'title' => '归档', 'created' => 1767196799]);
sg_context($page);
if (isset($argv[1])) {
    parse_str(parse_url($argv[2], PHP_URL_QUERY) ?? '', $_GET);
    ?>
<!doctype html>
<html lang="zh-CN" class="sg-ready"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>归档</title><link rel="stylesheet" data-sg-style href="/theme.css">
<style>body { background: linear-gradient(162deg, #204777, #397cac 45%, #8fb8d4 80%, #edc9c1) fixed; } .dark body { background: linear-gradient(162deg, #182238, #273850 45%, #645b73 80%, #503d50) fixed; }</style>
<script type="application/json" data-sg-config>{}</script>
<?php if (!isset($_GET['plain'])) : ?><script>window.SG={}</script><script type="module" src="/entry.js"></script><?php endif; ?>
</head><body class="sg-body"><?php echo $page->render(); ?></body></html>
    <?php
    exit;
}

function checkArchive(bool $result, string $message): void
{
    if (!$result) throw new RuntimeException($message);
    echo "PASS $message\n";
}

$html = $page->render();
checkArchive(str_contains($html, '共 223 篇记录'), 'Count all eligible posts across years');
checkArchive(!str_contains($html, '应排除') && !str_contains($html, '去年的第'), 'Exclude notes, drafts, future posts, pages and unselected years');
checkArchive(str_contains($html, '这一年，写了些技术') && str_contains($html, '/blog/index.php/archives/?sg_year=2025'), 'Year note and subdirectory year URL');
checkArchive(str_contains($html, 'datetime="2026-01-01"') && str_contains($html, '/blog/index.php/2026/01/01/post-10/10/'), 'Site timezone and custom post route');
checkArchive(!str_contains($html, '密文标题') && str_contains($html, '此内容被密码保护'), 'Protected post title');
checkArchive(str_contains($html, '&lt;b&gt;测试&lt;/b&gt;') && !str_contains($html, '<b>测试'), 'Escape titles');
checkArchive(substr_count($html, 'datetime="2026-11-29"') === 1 && substr_count($html, 'class="sg-archives-post"') === 10, 'One date per day, one link per post');
checkArchive(strpos($html, '/post-3/3/') < strpos($html, '/post-4/4/') && strpos($html, '/post-4/4/') < strpos($html, '/post-6/6/')
    && str_contains($html, 'aria-label="Soraglass 使用文档 · 01 安装与更新"') && str_contains($html, 'Soraglass 使用文档 · 04 独立的一篇'), 'Series order, accessible name and ungrouped singleton');
foreach (['1998', '2025x', ['2025']] as $invalid) {
    $_GET['sg_year'] = $invalid;
    checkArchive($page->render() === $html, 'Fallback to most recent year');
}
$_GET['sg_year'] = '2025';
$older = $page->render();
checkArchive(substr_count($older, 'class="sg-archives-post"') === 205 && !str_contains($older, '这一年，写了些技术'), 'Whole year above the previous cap, no inherited note');
$_GET['sg_year'] = '2017';
checkArchive(str_contains($page->render(), '2017 年的春天') && $page->cid === 99, 'Oldest year accessible, page context intact');
$add(310, '2017-02-01 01:00', 'A & B · 2 <二>');
$add(311, '2017-02-01 02:00', 'A & B · 10 "十"');
$series = $page->render();
checkArchive(str_contains($series, 'aria-label="A &amp; B · 2 &lt;二&gt;"') && str_contains($series, 'aria-label="A &amp; B · 10 &quot;十&quot;"')
    && strpos($series, '/post-310/310/') < strpos($series, '/post-311/311/'), 'Typecho title entities and numeric chapter order');
$pdo->exec('DELETE FROM qa_contents');
checkArchive(str_contains($page->render(), '还没有可归档的内容'), 'Empty archive');
$pdo->exec('DROP TABLE qa_contents');
checkArchive(str_contains($page->render(), '归档暂时无法加载'), 'Query error distinct from empty archive');
