<?php
/**
 * 知识档案
 * @package custom
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

if (!defined('SG_ROOT')) {
    require_once __DIR__ . '/functions.php';
}
$this->need('header.php');

$sgSize = 200;                 // 全量取数上限（与归档页一致，不受 sgPageSize 影响）
$sgPageSize = 9;               // 显示层每页 9 篇（3×3 矩阵）
$sgCurrentPage = max(1, (int) ($_GET['p'] ?? 1));
$sgActiveTag = trim((string) ($_GET['tag'] ?? ''));

$sgAllPosts = [];
$sgCids  = [];
try {
    $sgNoteTotal = count(sg_note_cids());
    $this->widget('Widget_Contents_Post_Recent', 'pageSize=' . ($sgSize + $sgNoteTotal))->to($sgRecent);
    while ($sgRecent->next()) {
        if (sg_is_note((int) $sgRecent->cid)) {
            continue;
        }
        if (count($sgAllPosts) >= $sgSize) {
            break;
        }
        $sgCids[] = (int) $sgRecent->cid;
        /* 分类/标签全量 + permalink（第十八轮对齐源站 meta 行，修复「标签不全」） */
        $sgRowCates = [];
        try {
            foreach ((array) $sgRecent->categories as $sgCateRow) {
                $sgRowCates[] = ['name' => (string) ($sgCateRow['name'] ?? ''), 'url' => (string) ($sgCateRow['permalink'] ?? '')];
            }
        } catch (\Throwable $e) {
            $sgRowCates = [];
        }
        $sgRowTags = [];
        try {
            foreach ((array) $sgRecent->tags as $sgTagRow) {
                $sgRowTags[] = ['name' => (string) ($sgTagRow['name'] ?? ''), 'url' => (string) ($sgTagRow['permalink'] ?? '')];
            }
        } catch (\Throwable $e) {
            $sgRowTags = [];
        }
        $sgAllPosts[] = [
            'cid'       => (int) $sgRecent->cid,
            'title'     => (string) $sgRecent->title,
            'permalink' => (string) $sgRecent->permalink,
            // Widget::date() 是「打印」而非「返回」，取格式化串要用 ->date->format()
            'date'      => $sgRecent->date->format('Y.m.d'),
            'stamp'     => (int) ($sgRecent->date->timeStamp ?? 0),
            'sticky'    => (int) sg_field($sgRecent, 'sticky', '0'),
            'cover'     => sg_media(sg_field($sgRecent, 'cover', '')),
            'views'     => sg_card_views($sgRecent->fields->views ?? null),
            'desc'      => sg_card_desc($sgRecent),
            'cates'     => $sgRowCates,
            'tagRows'   => $sgRowTags,
        ];
    }
} catch (\Throwable $e) {
    $sgAllPosts = [];
}

// 标签总表：slug => ['name'=>..,'count'=>..]，基于全量，按出现次数倒序，最多 18 个
$sgTagMap   = sg_post_tags_map($sgCids);
$sgTagStats = [];
foreach ($sgTagMap as $sgRowTags) {
    foreach ($sgRowTags as $sgTag) {
        $sgKey = $sgTag['slug'];
        if (!isset($sgTagStats[$sgKey])) {
            $sgTagStats[$sgKey] = ['name' => $sgTag['name'], 'count' => 0];
        }
        $sgTagStats[$sgKey]['count'] += 1;
    }
}
uasort($sgTagStats, static function (array $a, array $b): int {
    return $b['count'] <=> $a['count'];
});
$sgTagStats = array_slice($sgTagStats, 0, 18, true);

/* ---- 服务端筛选：标签 slug ---- */
$sgFiltered = [];
foreach ($sgAllPosts as $sgPost) {
    $sgRowTags = $sgTagMap[$sgPost['cid']] ?? [];
    $sgSlugs   = array_map(static fn(array $t): string => (string) $t['slug'], $sgRowTags);

    if ($sgActiveTag !== '' && !in_array($sgActiveTag, $sgSlugs, true)) {
        continue;
    }
    $sgFiltered[] = $sgPost;
}

/* ---- 服务端切片：只把当前页的 9 篇渲染成 HTML ---- */
$sgTotal = count($sgFiltered);
$sgTotalPages = max(1, (int) ceil($sgTotal / $sgPageSize));
if ($sgCurrentPage > $sgTotalPages) {
    $sgCurrentPage = $sgTotalPages;
}
$sgPosts = array_slice($sgFiltered, ($sgCurrentPage - 1) * $sgPageSize, $sgPageSize);

/* ---- 分页/筛选链接构造：相对 query，PJAX 可接管，无 JS 也能翻页 ---- */
// 翻页链接：换页码，保留当前标签。
$sgUrl = static function (int $p) use ($sgActiveTag): string {
    $sgQuery = [];
    if ($p > 1) { $sgQuery['p'] = $p; }
    if ($sgActiveTag !== '') { $sgQuery['tag'] = $sgActiveTag; }
    return '?' . ($sgQuery ? http_build_query($sgQuery) : '');
};
// 标签切换：回到第 1 页；「全部」清空 tag。
$sgTagUrl = static function (string $tag): string {
    $sgQuery = [];
    if ($tag !== '') { $sgQuery['tag'] = $tag; }
    return '?' . (($sgQuery) ? http_build_query($sgQuery) : '');
};
// 标签使用主题统一的低饱和强调色，避免 JSON/CSS 输出体系外色值。
$sgTagColor = static fn (string $name): string => 'var(--sg-accent-ink)';

$sgSub = sg_page_sub($this, '总计 ' . $sgTotal . ' 篇研究记录');
if ($sgTotal !== count($sgAllPosts)) {
    $sgSub .= ' · 当前筛选 ' . $sgTotal . ' 篇';
}
$sgHead = [
    'title'  => trim((string) $this->title) ?: '知识档案',
    'sub'    => $sgSub,
    'center' => false,
];
?>
<main id="sg-main" tabindex="-1" class="sg-main sg-main--wide sg-main--pad sg-archive" data-sg-page="timeline" data-sg-archive data-sg-grid>
  <?php sg_page_head($sgHead); ?>

  <div class="sg-archive-toolbar">
    <nav class="sg-filter sg-archive-tags" aria-label="按标签筛选">
      <?php $sgAllActive = $sgActiveTag === ''; ?>
      <a class="sg-filter-btn<?php echo $sgAllActive ? ' is-active' : ''; ?>" href="<?php echo sg_e($sgTagUrl('')); ?>"<?php echo $sgAllActive ? ' aria-current="page"' : ''; ?>>全部档案</a>
      <?php foreach ($sgTagStats as $sgSlug => $sgStat) : ?>
      <?php $sgOn = ($sgActiveTag === (string) $sgSlug); ?>
      <a class="sg-filter-btn<?php echo $sgOn ? ' is-active' : ''; ?>" style="--sg-tag-c: <?php echo $sgTagColor((string) $sgStat['name']); ?>" href="<?php echo sg_e($sgTagUrl((string) $sgSlug)); ?>"<?php echo $sgOn ? ' aria-current="page"' : ''; ?>><?php echo sg_e($sgStat['name']); ?><span class="sg-filter-count"><?php echo (int) $sgStat['count']; ?></span></a>
      <?php endforeach; ?>
    </nav>
  </div>

  <div class="sg-archive-list">
    <?php foreach ($sgPosts as $sgPost) : ?>
    <?php
      $sgAgo = sg_time_ago((int) ($sgPost['stamp'] ?? 0));
      $sgDesc = trim((string) $sgPost['desc']);
      /* 引号摘要精简（2026-11-17）：最多 48 字（两行以内），与首页/归档卡片同步 */
      if (function_exists('mb_strlen') && mb_strlen($sgDesc, 'UTF-8') > 48) {
          $sgDesc = mb_substr($sgDesc, 0, 48, 'UTF-8') . '…';
      }
    ?>
    <?php echo sg_feature_card_html([
        'url' => $sgPost['permalink'],
        'cover' => $sgPost['cover'],
        'quote' => $sgDesc,
        'title' => $sgPost['title'],
        'dateText' => $sgAgo !== '' ? '发表于 ' . $sgAgo : '发表于 ' . $sgPost['date'],
        'cates' => $sgPost['cates'],
        'tagRows' => $sgPost['tagRows'],
        'sticky' => $sgPost['sticky'],
        'views' => $sgPost['views'],
        'archive' => true,
    ]); ?>
    <?php endforeach; ?>
  </div>

  <?php if ($sgTotal === 0 && $sgAllPosts) : ?>
  <p class="sg-filter-empty">这个频段没有接收到任何信号，换个标签试试。</p>
  <?php endif; ?>

  <!-- 服务端分页条（每页 9 篇）：真实 <a> 链接，PJAX 可接管，无 JS 也能翻页 -->
  <?php if ($sgTotalPages > 1) : ?>
  <nav class="sg-page-nav" data-sg-page-nav aria-label="知识档案分页">
    <?php
      $sgPrev = $sgCurrentPage > 1 ? $sgCurrentPage - 1 : 0;
      $sgNext = $sgCurrentPage < $sgTotalPages ? $sgCurrentPage + 1 : 0;
    ?>
    <?php if ($sgPrev) : ?>
    <a class="sg-page-btn sg-page-btn--nav" href="<?php echo sg_e($sgUrl($sgPrev)); ?>" rel="prev" aria-label="上一页"><?php echo sg_icon_color('chevron-left'); ?></a>
    <?php endif; ?>

    <?php for ($sgP = 1; $sgP <= $sgTotalPages; $sgP++) : ?>
    <?php if ($sgP === $sgCurrentPage) : ?>
    <span class="sg-page-btn is-active" aria-current="page" aria-label="第 <?php echo $sgP; ?> 页"><?php echo $sgP; ?></span>
    <?php else : ?>
    <a class="sg-page-btn" href="<?php echo sg_e($sgUrl($sgP)); ?>" aria-label="第 <?php echo $sgP; ?> 页"><?php echo $sgP; ?></a>
    <?php endif; ?>
    <?php endfor; ?>

    <?php if ($sgNext) : ?>
    <a class="sg-page-btn sg-page-btn--nav" href="<?php echo sg_e($sgUrl($sgNext)); ?>" rel="next" aria-label="下一页"><?php echo sg_icon_color('chevron-right'); ?></a>
    <?php endif; ?>
  </nav>
  <?php endif; ?>

  <?php if (!$sgAllPosts) : ?>
  <div class="sg-glass sg-notfound">
    <span class="sg-notfound-code">空</span>
    <h2>还没有研究记录</h2>
    <p>发布第一篇文章后，这里会自动按时间归档。</p>
  </div>
  <?php endif; ?>
</main>
<?php $this->need('footer.php'); ?>
