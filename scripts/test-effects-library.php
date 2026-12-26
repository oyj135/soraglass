<?php
declare(strict_types=1);

use Typecho\Db;

if (PHP_SAPI !== 'cli') exit;
define('__TYPECHO_ROOT_DIR__', getenv('TYPECHO_ROOT') ?: 'D:/typecho-sandbox');
define('__TYPECHO_ROOT_URL__', $argv[1] ?? 'https://example.invalid/blog/');
define('__TYPECHO_PLUGIN_DIR__', '/__no_plugins__');
define('__TYPECHO_THEME_DIR__', '/__no_themes__');
require __TYPECHO_ROOT_DIR__ . '/var/Typecho/Common.php';
require dirname(__DIR__) . '/lib/config.php';
require SG_ROOT . '/lib/fields.php';
require SG_ROOT . '/lib/effects-lab.php';

date_default_timezone_set('UTC');
$db = new Db('Pdo_SQLite', 'qa_');
$db->addServer(['file' => ':memory:'], Db::READ);
Db::set($db);
$pdo = $db->selectDb(Db::READ);
Widget\Options::alloc(['test' => 1])->push([
    'siteUrl' => __TYPECHO_ROOT_URL__, 'rewrite' => 1, 'timezone' => 0,
    'secret' => 'fixture', 'theme' => 'qa', 'pageSize' => 10,
]);
Typecho\Date::$serverTimeStamp = strtotime('2026-12-26');
Typecho\Router::setRoutes(['page' => ['url' => '/[slug]/']]);
Typecho\Plugin::init([]);
$pdo->exec('CREATE TABLE qa_contents (
    cid INTEGER PRIMARY KEY, title TEXT, slug TEXT, text TEXT,
    type TEXT DEFAULT \'page\', status TEXT DEFAULT \'publish\',
    created INTEGER DEFAULT 1, modified INTEGER DEFAULT 1,
    parent INTEGER DEFAULT 0, template TEXT DEFAULT \'page-effects-category.php\',
    password TEXT DEFAULT \'\', authorId INTEGER DEFAULT 0,
    "order" INTEGER DEFAULT 0, commentsNum INTEGER DEFAULT 0,
    allowComment INTEGER DEFAULT 0, allowPing INTEGER DEFAULT 0, allowFeed INTEGER DEFAULT 0
);
CREATE TABLE qa_fields (cid INTEGER, name TEXT, type TEXT, str_value TEXT);');

$effect = static fn(string $title, string $tags = 'css'): string =>
    ":::effect\ntitle=$title\ndescription=可交互的演示\ntags=$tags\n~~~~html\n<button data-demo>测试 &amp; 预览</button><script>document.querySelector('button').onclick = e => e.target.textContent = '完成';</script>\n~~~~\n:::";
$insert = $pdo->prepare('INSERT INTO qa_contents (cid, title, slug, text, parent, template, "order", status, password, created, type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
$add = static function (int $cid, string $title, string $body, int $parent = 100, string $template = 'page-effects-category.php', int $order = 0, string $status = 'publish', string $password = '', int $created = 1, string $type = 'page') use ($insert): void {
    $insert->execute([$cid, $title, 'effect-' . $cid, $body, $parent, $template, $order, $status, $password, $created, $type]);
};
$add(1, '前端效果展厅', '', 0, 'page-effects.php');
$add(100, '前端素材库', $effect('旧页面效果'), 0, 'page-effects.php');
$add(101, '按钮 & 链接', $effect('蓝色按钮', 'css interaction') . "\n\n" . $effect('涟漪按钮', 'interaction pointer'), 100, 'page-effects-category.php', 2);
$add(102, '文字 <实验>', "<!--markdown-->\r\n" . $effect('光线文字'), 100, 'page-effects-category.php', 1);
$add(103, '草稿', $effect('草稿秘密'), 100, 'page-effects-category.php', 0, 'draft');
$add(104, '密码分类', $effect('密码秘密'), 100, 'page-effects-category.php', 0, 'publish', 'fixture');
$add(105, '未来分类', $effect('未来秘密'), 100, 'page-effects-category.php', 0, 'publish', '', 2147483647);
$add(106, '无关模板', $effect('无关效果'), 100, 'page.php');
$add(107, '别的父级', $effect('其他素材'), 999);
$add(108, '空分类', '', 100, 'page-effects-category.php', 3);
$add(109, '嵌套分类', $effect('深层素材'), 101);
$add(110, '按钮 & 链接', $effect('重名分类效果'), 100, 'page-effects-category.php', 4);
$add(111, '文章', $effect('文章内容'), 100, 'page-effects-category.php', 0, 'publish', '', 1, 'post');
$add(200, '前端效果素材库', '', 0, 'page-effects.php');
$pdo->exec("UPDATE qa_contents SET slug = 'effects' WHERE cid = 200");
$sampleCategories = [
    'buttons' => '按钮与链接', 'forms' => '表单与输入', 'cards' => '卡片与面板',
    'text' => '文字与排版', 'loading' => '加载与进度', 'borders' => '边框与几何',
    'backgrounds' => '背景与光影', 'three-d' => '3D 与空间',
    'navigation' => '页面动效与导航', 'tools' => '工具与小游戏',
];
foreach (array_keys($sampleCategories) as $index => $slug) {
    $categoryId = 201 + $index;
    $add($categoryId, $sampleCategories[$slug], (string) file_get_contents(SG_ROOT . '/../docs/usage/effects-library/' . $slug . '.txt'), 0, 'page-effects-category.php', $index);
    $pdo->prepare('UPDATE qa_contents SET slug = ? WHERE cid = ?')->execute(['effects-' . $slug, $categoryId]);
}
$add(112, '无关顶层效果分类', $effect('不可聚合效果'), 0, 'page-effects-category.php');
$add(300, '独立的空间效果展厅', '', 0, 'page-effects.php');
$pdo->exec("UPDATE qa_contents SET slug = 'effects-ui' WHERE cid = 300");
$add(301, '界面按钮分类', $effect('界面按钮效果'), 0, 'page-effects-category.php');
$pdo->exec("UPDATE qa_contents SET slug = 'effects-ui-buttons' WHERE cid = 301");

class EffectsLibraryFixture extends Widget\Archive
{
    public function execute(): void {}

    public function render(): void
    {
        include SG_ROOT . ($this->template === 'page-effects-category.php' ? '/page-effects-category.php' : '/page-effects.php');
    }

    public function need(string $fileName): void
    {
        if ($fileName === 'header.php') {
            echo '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">';
            echo '<title>效果素材库 fixture</title><link rel="stylesheet" href="/theme.css"><script type="module" src="/entry.js"></script></head><body class="sg-body">';
            echo '<div class="sg-bg" aria-hidden="true" style="background: #e11d48"></div>';
        } elseif ($fileName === 'footer.php') {
            echo '<div class="sg-footer-zone"><footer class="sg-footer-wrap"><div class="sg-footer">页脚预览</div></footer></div></body></html>';
        }
    }
}
$page = EffectsLibraryFixture::alloc(['type' => 'page']);
$load = static function (int $cid) use ($db, $page): object {
    $page->push($db->fetchRow($db->select()->from('table.contents')->where('cid = ?', $cid)));
    sg_context($page);
    return $page;
};

if (isset($argv[1])) {
    parse_str((string) parse_url($argv[2] ?? '/', PHP_URL_QUERY), $query);
    $body = (string) ($query['body'] ?? '');
    if (isset($query['samples'])) $body = (string) file_get_contents(SG_ROOT . '/../docs/usage/effects-lab-samples.txt');
    $pdo->prepare('UPDATE qa_contents SET text = ? WHERE cid = 1')->execute([$body]);
    $cid = 1;
    if (isset($query['library'])) $cid = 100;
    if (isset($query['catalog'])) $cid = 200;
    if (isset($query['category'])) $cid = (int) $query['category'];
    $load($cid)->render();
    exit;
}

$check = static function (bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
};
$library = sg_effects_library($load(100));
$check(array_column($library['categories'], 'id') === ['100', '102', '101', '108', '110'], 'classifications follow page order with stable page IDs');
$check(array_column($library['blocks'], 'title') === ['旧页面效果', '光线文字', '蓝色按钮', '涟漪按钮', '重名分类效果'], 'only public direct category pages are aggregated and old body remains usable');
$check($library['invalid'] === 0 && !$library['error'], 'valid library loads cleanly');
$category = sg_effects_library($load(101), true);
$check(array_column($category['blocks'], 'title') === ['蓝色按钮', '涟漪按钮'], 'direct category contains only its own effects');
$topLevelCategory = sg_effects_library($load(201), true);
$check(array_column($topLevelCategory['blocks'], 'title') === ['点击涟漪', '未来感光束按钮', '像素边框按钮', '错峰线条按钮'], 'top-level category pages are directly accessible by exhibition slug prefix');
$check(sg_effects_library($load(104), true)['blocks'] === [], 'protected category source is never exposed');
$check(sg_effects_library($load(105), true)['blocks'] === [], 'future category source is never exposed');
$check(sg_effects_library($load(107), true)['blocks'] === [], 'category needs an actual public exhibition parent');
$empty = sg_effects_library($load(1));
$check($empty['blocks'] === [] && !$empty['error'], 'empty exhibition stays empty');
$catalog = sg_effects_library($load(200));
$check(count($catalog['blocks']) === 34 && $catalog['invalid'] === 0, 'top-level prefixed category pages aggregate all production-parser samples');
$check(!in_array('不可聚合效果', array_column($catalog['blocks'], 'title'), true), 'unrelated top-level category pages are not exposed');
$overlappingCatalog = sg_effects_library($load(300));
$check(array_column($overlappingCatalog['blocks'], 'title') === ['界面按钮效果'], 'longest exhibition slug prefix owns an overlapping top-level category');
$check(array_column(sg_effects_library($load(301), true)['blocks'], 'title') === ['界面按钮效果'], 'top-level category direct access resolves the longest matching exhibition');
$check(array_column($catalog['categories'], 'count') === [4, 4, 4, 3, 4, 4, 3, 4, 2, 2], 'ten categories have their intended counts');
ob_start();
$load(100)->render();
$html = ob_get_clean();
$check(str_contains($html, 'data-effect-category="101"'), 'rendered cards expose category identity');
$check(str_contains($html, 'data-effect-source'), 'visitor can view the source');
$check(str_contains($html, '&lt;script&gt;'), 'source is escaped when displayed');
$check(!str_contains($html, '密码秘密'), 'protected source is absent from the entire response');
$check(substr_count($html, 'sandbox="allow-scripts"') === 5, 'all previews remain isolated');
$pdo->exec('DROP TABLE qa_contents');
$check(sg_effects_library($page)['error'], 'database failure is explicitly reported');
echo "PASS Typecho SQLite category aggregation, publication visibility, stable order/IDs, category rendering, escaped source, sandbox, legacy body and error status\n";
