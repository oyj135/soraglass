<?php
/**
 * 归档 / 分类 / 标签列表里的文章卡（参考图样式 2026-11-16）。
 * 显式封面可选；摘要、标题、日期、分类/标签与真实阅读量由统一 helper 渲染。
 * 2026-11-17 起卡片标记统一由 sg_feature_card_html() 输出（与首页直查数据共用），
 * 本模板只负责从 Widget 上下文组装字段。
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

$sgCardCtx = isset($sgCardArchive) && $sgCardArchive ? $sgCardArchive : $this;
$sgCardTitle = trim((string) $sgCardCtx->title);
/* 摘要一律走 sg_excerpt()：它内部用 ob 捕获 excerpt() 的输出并返回字符串。
   直接调 $archive->excerpt() 会在独立 widget（首页列表）里把原文 echo 到卡片 DOM 之外。 */
$sgCardDesc = sg_card_desc($sgCardCtx);
$sgCardCates = [];
try {
    foreach ((array) $sgCardCtx->categories as $sgCate) {
        $sgCardCates[] = ['name' => (string) ($sgCate['name'] ?? ''), 'url' => (string) ($sgCate['permalink'] ?? '')];
    }
} catch (\Throwable $e) {
    $sgCardCates = [];
}
$sgCardTagRows = [];
try {
    foreach ((array) $sgCardCtx->tags as $sgTag) {
        $sgCardTagRows[] = ['name' => (string) ($sgTag['name'] ?? ''), 'url' => (string) ($sgTag['permalink'] ?? '')];
    }
} catch (\Throwable $e) {
    $sgCardTagRows = [];
}

echo sg_feature_card_html([
    /* permalink 属性返回 URL 字符串；permalink() 方法会直接 echo，
       用在字符串里会把裸链接打印到卡片 DOM 之外（2026-11-18 分类页裸链接 bug）。 */
    'url'      => (string) $sgCardCtx->permalink,
    'cover'    => sg_media(sg_field($sgCardCtx, 'cover', '')),
    'views'    => sg_card_views($sgCardCtx->fields->views ?? null),
    'quote'    => $sgCardDesc,
    'title'    => $sgCardTitle,
    'created'  => (int) ($sgCardCtx->created ?? 0),
    'cates'    => $sgCardCates,
    'tagRows'  => $sgCardTagRows,
    'sticky'   => (int) sg_field($sgCardCtx, 'sticky', '0'),
]);
