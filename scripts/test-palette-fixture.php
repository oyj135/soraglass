<?php
declare(strict_types=1);

/* 配色专项 fixture：渲染真实 partials/rightside.php，并输出 header.php 里同一段首帧配色脚本。
   查询参数：default=后台默认配色（可故意给非法值），theme=dark 切夜间。 */
define('__TYPECHO_ROOT_DIR__', dirname(__DIR__));
require __DIR__ . '/../lib/config.php';
require __DIR__ . '/../lib/icons.php';

if (!function_exists('sg_assistant_enabled')) {
    function sg_assistant_enabled(): bool { return false; }
}

parse_str((string) parse_url($argv[2] ?? '/', PHP_URL_QUERY), $fixtureParams);

final class PaletteNoPages
{
    public function next(): bool { return false; }
    public function to(mixed &$target): void { $target = $this; }
}

$view = new class((string) ($fixtureParams['default'] ?? '')) {
    public object $options;
    public string $slug = 'about';
    public function __construct(string $palette)
    {
        $this->options = new class($palette) {
            public function __construct(private string $palette) {}
            public function __get(string $name): mixed { return $name === 'sgPalette' ? $this->palette : null; }
        };
    }
    public function is(string $type): bool { return false; }
    public function widget(string $name): PaletteNoPages { return new PaletteNoPages(); }
    public function need(string $template): void { require __DIR__ . '/../' . $template; }
};
sg_context($view);

$header = (string) file_get_contents(__DIR__ . '/../header.php');
$whitelist = '<?php echo json_encode(array_keys(sg_palettes())); ?>';
if (!preg_match('#/\* 配色只接受白名单.*?\} catch \(e\) \{\}#su', $header, $paletteScript) || !str_contains($paletteScript[0], $whitelist)) {
    throw new RuntimeException('header.php 首帧配色脚本未找到');
}
$paletteBoot = str_replace($whitelist, json_encode(array_keys(sg_palettes())), $paletteScript[0]);
$dark = ($fixtureParams['theme'] ?? '') === 'dark';
?><!doctype html>
<html lang="zh-CN"<?php echo $dark ? ' class="dark"' : ''; ?> data-sg-palette="<?php echo sg_e(sg_palette_default()); ?>">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>配色专项</title><link rel="stylesheet" href="/theme.css" data-sg-style>
<script>
(function () {
  var d = document.documentElement;
  <?php echo $paletteBoot; ?>
})();
</script>
<style>body { min-height: 1600px; background: var(--sg-page); }</style>
</head><body class="sg-body">
<main id="sg-main" class="sg-main" tabindex="-1">
  <button type="button" data-outside>页面其他位置</button>
</main>
<?php $view->need('partials/rightside.php'); ?>
<script type="application/json" data-sg-config>{}</script><script type="module" src="/entry.js"></script>
</body></html>
