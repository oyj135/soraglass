<?php
/** Real search partial and escaping helper; only the Typecho host is a fixture. */
error_reporting(E_ALL);
define('__TYPECHO_ROOT_DIR__', dirname(__DIR__));
require __DIR__ . '/../lib/config.php';
require __DIR__ . '/../lib/icons.php';
require __DIR__ . '/../lib/search.php';

$base = $argv[1];
$route = $argv[2] ?? '/';
$view = new class($base) {
    public object $options;
    public function __construct(string $base) { $this->options = (object) ['siteUrl' => $base, 'index' => $base . '/']; }
    public function render(): void { require __DIR__ . '/../partials/search.php'; }
};
sg_context($view);
?><!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Search fixture</title><link rel="stylesheet" href="/theme.css" data-sg-style></head><body>
<nav data-sg-nav><button type="button" data-sg-search-open>搜索</button></nav>
<main id="sg-main" tabindex="-1"><h1><?php echo sg_e($route); ?></h1></main>
<?php $view->render(); ?>
<script type="application/json" data-sg-config>{}</script><script type="module" src="/entry.js"></script>
</body></html>
