<?php
declare(strict_types=1);

define('__TYPECHO_ROOT_DIR__', __DIR__);
define('SG_ROOT', __DIR__);

$fixtureQuery = [];
parse_str((string) parse_url($argv[2] ?? '/', PHP_URL_QUERY), $fixtureQuery);
$GLOBALS['sgProjectsExplicitFeatured'] = isset($fixtureQuery['explicit']);
$GLOBALS['sgProjectsDense'] = isset($fixtureQuery['dense']);

function sg_e(string $value): string { return htmlspecialchars($value, ENT_QUOTES, 'UTF-8'); }
function sg_page_raw_text(object $page): string { return ''; }
function sg_page_sub(object $page, string $default): string { return $default; }
function sg_theme_url(string $path): string { return '/' . ltrim($path, '/'); }
function sg_opt(string $key, string $default = ''): string { return $default; }
function sg_icon_color(string $name): string { return '<span aria-hidden="true">' . sg_e($name) . '</span>'; }
function sg_lang_color(string $language): string {
    $colors = ['php' => '#4f5d95', 'typescript' => '#3178c6', 'javascript' => '#f1e05a', 'css' => '#563d7c', 'python' => '#3572a5', 'go' => '#00add8', 'java' => '#b07219'];
    return $colors[strtolower(trim($language))] ?? 'var(--sg-accent-ink)';
}
function sg_value($row, string $key, string $default = ''): string {
    $value = is_array($row) && array_key_exists($key, $row) ? $row[$key] : $default;
    return is_scalar($value) ? (string) $value : $default;
}
function sg_bg_url(string $url): string { return $url; }
function sg_project_cover(array $project): string { return ''; }
function sg_github_source_line(int $count): string { return $count . ' 个示意仓库'; }
function sg_user_is_admin(): bool { return false; }
function sg_github_error(): string { return ''; }
function sg_projects_diag(): string { return ''; }
function sg_page_head(array $head): void {
    echo '<header class="sg-page-head"><h1>' . sg_e((string) ($head['title'] ?? '项目')) . '</h1></header>';
}

function sg_projects_for_page($archive, string $rawText = '', bool &$fromBody = false): array {
    $fromBody = false;
    $projects = [
        ['name' => 'soraglass', 'description' => 'Typecho 主题与前端实验室。', 'githubUrl' => 'https://github.com/example/soraglass', 'homepage' => 'https://example.com/soraglass', 'language' => 'TypeScript', 'stars' => 128, 'forks' => 12, 'updated' => '2026.12.22', 'tags' => ['typecho', 'theme']],
        ['name' => 'meteor-shower', 'description' => '一场流星雨背景效果。', 'githubUrl' => 'https://github.com/example/meteor-shower', 'language' => 'JavaScript', 'stars' => 27, 'forks' => 2, 'updated' => '2026.12.10', 'tags' => ['canvas', 'effect']],
        ['name' => 'glass-ui-kit', 'description' => '零依赖的毛玻璃组件。', 'githubUrl' => 'https://github.com/example/glass-ui-kit', 'language' => 'CSS', 'stars' => 72, 'forks' => 9, 'updated' => '2026.07.14', 'tags' => ['css', 'design-system']],
        ['name' => 'moon-phase-api', 'description' => '返回月相和月出时间。', 'githubUrl' => 'https://github.com/example/moon-phase-api', 'language' => 'Go', 'stars' => 57, 'forks' => 8, 'updated' => '2026.09.27', 'tags' => ['api', 'astronomy']],
        ['name' => 'typecho-markdown-toolkit-with-extended-syntax-support', 'description' => '给编辑器补上扩展语法。', 'githubUrl' => 'https://github.com/example/markdown', 'language' => 'PHP', 'stars' => 9, 'forks' => 1, 'updated' => '2026.08.03', 'tags' => ['markdown', 'parser']],
        ['name' => 'reading-stats', 'description' => '已停止维护的旧脚本。', 'githubUrl' => 'https://github.com/example/reading-stats', 'language' => 'Python', 'stars' => 4, 'forks' => 0, 'updated' => '2025.06.11', 'tags' => ['notes'], 'badge' => '已归档', 'archived' => true],
        ['name' => 'untagged-experiment', 'description' => '', 'githubUrl' => '', 'language' => '', 'stars' => 0, 'forks' => 0, 'updated' => '', 'tags' => []],
    ];
    if (!empty($GLOBALS['sgProjectsDense'])) {
        // 同语言稠密数据复现真实星团；仍使用默认前四项精选逻辑。
        $projects = array_merge([
            ['name' => 'AiForge', 'description' => 'AI 赋能网站搭建，支持项目协作、版本管理及一键导出。', 'githubUrl' => 'https://github.com/example/aiforge', 'language' => 'Java', 'stars' => 180, 'updated' => '2026.12.22', 'tags' => ['ai', 'builder']],
            ['name' => 'InkPic-intelligent-collaborative-image-library', 'description' => '墨图智能图库，收集、检索和协作管理图片素材。', 'githubUrl' => 'https://github.com/example/inkpic', 'language' => 'Java', 'stars' => 120, 'updated' => '2026.12.21', 'tags' => ['album', 'image-library']],
            ['name' => 'collaborative-ai-website-workbench', 'description' => '多用户协作的网站实验工作台，简介故意保留为较长的中文内容，用来复现旧版常驻简介重叠。', 'githubUrl' => 'https://github.com/example/workbench', 'language' => 'Java', 'stars' => 88, 'updated' => '2026.12.20', 'tags' => ['workspace']],
            ['name' => 'distributed-project-dashboard', 'description' => '为项目发布和维护提供统一仪表板，包含环境状态、统计和配置说明。', 'githubUrl' => 'https://github.com/example/dashboard', 'language' => 'Java', 'stars' => 72, 'updated' => '2026.12.19', 'tags' => ['dashboard']],
            ['name' => 'typecho-content-synchronization-with-custom-markdown-extensions', 'description' => '用于验证无空格超长英文项目名在两行内换行。', 'githubUrl' => 'https://github.com/example/synchronization', 'language' => 'Java', 'stars' => 39, 'updated' => '2026.12.18', 'tags' => ['markdown']],
            ['name' => '多语言协作项目管理与自动化任务编排实验工作台超长名称检查', 'description' => '用于验证中文长名称与同星团多个项目之间的空间。', 'githubUrl' => 'https://github.com/example/long-name', 'language' => 'Java', 'stars' => 12, 'updated' => '2026.12.17', 'tags' => ['automation']],
        ], $projects);
    }
    if (!empty($GLOBALS['sgProjectsExplicitFeatured'])) {
        $projects[0]['featured'] = true;
        $projects[1]['featured'] = false;
    }
    return $projects;
}

final class ProjectsFixturePage {
    public string $title = 'Soraglass';
    public function render(): void { include __DIR__ . '/../page-projects.php'; }
    public function need(string $template): void {
        if ($template === 'header.php') {
            echo '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Projects fixture</title><link rel="stylesheet" href="/theme.css"><script type="module" src="/entry.js"></script></head><body class="sg-body">';
        } elseif ($template === 'footer.php') {
            echo '</body></html>';
        }
    }
}

$page = new ProjectsFixturePage();
$page->render();
