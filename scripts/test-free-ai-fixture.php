<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
define('__TYPECHO_ROOT_DIR__', dirname(__DIR__));
require __TYPECHO_ROOT_DIR__ . '/lib/config.php';
require SG_ROOT . '/lib/icons.php';
require SG_ROOT . '/lib/fields.php';
set_error_handler(static function (int $severity, string $message): bool {
    if (!(error_reporting() & $severity)) return false;
    throw new ErrorException($message, 0, $severity);
});

final class SupplyDb
{
    public static function get(): self { return new self(); }
    public function select(): self { return $this; }
    public function from(): self { return $this; }
    public function where(): self { return $this; }
    public function fetchRow(): array
    {
        $text = match (parse_url($GLOBALS['argv'][2], PHP_URL_QUERY)) {
            'empty' => '[]',
            'custom' => json_encode([
                ['id' => 'demo', 'name' => 'Demo <em>name</em>', 'url' => 'https://example.org', 'groups' => ['api'], 'quota' => '10', 'cycle' => '<b>24 小时</b>', 'program' => true],
                ['type' => 'event', 'name' => '活动预告', 'date' => '2026-12-15', 'url' => 'https://example.org', 'paid' => false],
                ['type' => 'event', 'name' => '旧清单折扣', 'date' => '2026-12-13', 'url' => 'https://example.org'],
            ]),
            'limited' => json_encode([
                ['name' => 'Trial', 'url' => 'https://example.org', 'groups' => ['code'], 'quota' => '10', 'end' => '2026-12-13', 'plan' => ['name' => 'Pro', 'price' => '$1']],
            ]),
            default => file_get_contents(SG_ROOT . '/public/data/free-ai.json'),
        };
        return ['text' => $text];
    }
}
class_alias(SupplyDb::class, 'Typecho\\Db');

final class SupplyPages
{
    private int $index = -1;
    private array $pages = ['notes' => '碎语', 'photowall' => '画廊', 'season' => '岁候', 'free-ai' => 'AI 补给站', 'about' => '关于'];
    public function to(&$target): void { $target = $this; }
    public function next(): bool { return ++$this->index < count($this->pages); }
    public function __get(string $name)
    {
        $slug = array_keys($this->pages)[$this->index];
        return ['slug' => $slug, 'cid' => $this->index + 1, 'title' => $this->pages[$slug], 'template' => "page-$slug.php", 'parent' => 0][$name];
    }
    public function permalink(): void { echo '/' . $this->slug . '/'; }
}

final class SupplyPage
{
    public string $title = 'AI 补给站';
    public int $cid = 4;
    public object $fields;
    public object $options;
    public function __construct(string $base, public string $slug)
    {
        $this->fields = (object) ['subtitle' => ''];
        $this->options = (object) ['siteUrl' => $base, 'title' => 'SoraGlass', 'sgNavTitle' => '', 'sgNavAfter' => '', 'sgNavSuffix' => ''];
    }
    public function is(string $type): bool { return $type === ($this->slug ? 'page' : 'index'); }
    public function widget(string $name): SupplyPages { return new SupplyPages(); }
    public function need(string $file): void {}
    public function render(): void
    {
        require SG_ROOT . '/partials/nav.php';
        if ($this->slug === 'free-ai') require SG_ROOT . '/page-free-ai.php';
        else echo '<main id="sg-main" class="sg-main"><a href="/free-ai/" data-return>AI 补给站</a></main>';
    }
}

$base = $argv[1];
$page = new SupplyPage($base, trim(parse_url($argv[2], PHP_URL_PATH), '/'));
sg_context($page);
$config = ['themeUrl' => $base . '/', 'themeColors' => ['#648e85', '#a76455'], 'bgImages' => [], 'danmaku' => [],
    'effects' => false, 'clickEffect' => false, 'season' => '', 'placeholder' => '', 'playlist' => [], 'nav' => [], 'analytics' => ['enabled' => false]];
?>
<!doctype html>
<html lang="zh-CN" class="sg-ready" data-sg-blur="none">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI 补给站</title>
<link rel="stylesheet" data-sg-style href="/theme.css">
<script type="application/json" data-sg-config><?php echo json_encode($config, JSON_HEX_TAG); ?></script>
<script>window.SG=JSON.parse(document.querySelector('[data-sg-config]').textContent);</script>
<?php if (!str_contains($argv[2], '?plain')) : ?><script type="module" src="/entry.js"></script><?php endif; ?>
</head>
<body class="sg-body">
<div class="sg-bg" aria-hidden="true"><div class="sg-gradient"></div><div class="sg-glow sg-glow-a"></div><div class="sg-glow sg-glow-b"></div></div>
<?php $page->render(); ?>
<div data-sg-toast class="sg-toast" role="status"></div>
</body>
</html>
