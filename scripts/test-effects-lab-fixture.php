<?php
declare(strict_types=1);

define('__TYPECHO_ROOT_DIR__', __DIR__);
define('SG_ROOT', __DIR__);

$sgFixtureQuery = [];
parse_str((string) parse_url($argv[2] ?? '/', PHP_URL_QUERY), $sgFixtureQuery);
$GLOBALS['sgEffectsFixtureBody'] = (string) ($sgFixtureQuery['body'] ?? '');

function sg_e(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
}

function sg_page_sub(object $page, string $default): string
{
    return $default;
}

function sg_page_raw_text(object $page): string
{
    return $GLOBALS['sgEffectsFixtureBody'];
}

final class EffectsLabFixturePage
{
    public string $title = '前端效果展厅';

    public function render(): void
    {
        include __DIR__ . '/../page-effects.php';
    }

    public function need(string $template): void
    {
        if ($template === 'header.php') {
            echo '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">';
            echo '<meta name="viewport" content="width=device-width, initial-scale=1">';
            echo '<title>前端效果展厅 fixture</title><link rel="stylesheet" href="/theme.css">';
            echo '<script type="module" src="/entry.js"></script></head><body>';
            return;
        }

        if ($template === 'footer.php') {
            echo '</body></html>';
        }
    }
}

(new EffectsLabFixturePage())->render();
