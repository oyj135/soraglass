<?php
/**
 * 顶部导航 + 移动端半圆盘 + 抽屉。
 * 高亮规则：首页 → index；独立页 → 缩略名；归档 → 归档页（timeline）。
 *
 * 「碎语」是合并后的统一入口（2026-11-22 第五十八轮重写）：slug 为 notes 或模板为碎语模板
 * （notes.php）的页面都视为统一入口，按它在页面层级里的位置自然显示（父页组内或顶层直链）；
 * 旧 chatter / moments 地址仅作兼容，不再生成第二份导航条目；真碎语页不存在时才回落兼容条目，
 * 保证任何时候都只有一个入口、且不会指向死链。
 *
 * 分组导航（2026-11-22，参考 miraii.cn 的分组顶栏）：
 *   主路径 = Typecho 原生父子页面 —— 后台独立页选择父级后，父页自动变成
 *   顶栏「组按钮」（组名 = 父页标题），子页收进横排下拉面板。
 *   未配置父子关系时，标准栏目按模板或缩略名分组，其余页面显示为直链。
 *   「首页」恒为独立直链；顶栏超限时尾部直链自动收进「更多」组。
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

$sgActive = sg_current_slug($this);
$sgHome = rtrim((string) $this->options->siteUrl, '/') . '/';
$sgBrandTitle = sg_opt('sgNavTitle', (string) $this->options->title);
$sgBrandSuffix = sg_opt('sgNavSuffix', 'の');
$sgBrandAfter = sg_opt('sgNavAfter', '空璃');

/* 先把独立页收成数组：要在遍历过程中插入「碎语」，不能边查边输出。 */
$sgPages = [];
$this->widget('Widget_Contents_Page_List')->to($sgNavPages);
while ($sgNavPages->next()) {
    ob_start();
    $sgNavPages->permalink();
    $sgPages[] = [
        'cid'     => (int) $sgNavPages->cid,
        'slug'    => (string) $sgNavPages->slug,
        'title'   => (string) $sgNavPages->title,
        'url'     => trim((string) ob_get_clean()),
        'template' => (string) $sgNavPages->template,
        'parent'  => (int) $sgNavPages->parent,
    ];
}

$sgMergedSlugs = ['chatter', 'moments'];   // 合并进「碎语」的旧页面
$sgHiddenSlugs = array_merge(['tree', 'season'], $sgMergedSlugs);

/* 碎语统一入口（2026-11-22 第五十八轮重写）：slug 为 notes 或模板为碎语模板（notes.php）
   的页面都视为统一入口 —— 真碎语页按它在页面层级里的位置自然显示（父页组内或顶层直链），
   旧 chatter/moments 地址仅作兼容、不再生成第二份导航条目（此前新建碎语页 slug 不是
   notes 时，兼容条目会重复出现一份「碎语」）。真碎语页不存在时才回落兼容/合成条目。 */
$sgNotesEntry = null;
$sgNotesIsReal = false;
foreach ($sgPages as $sgPage) {
    $sgPageTpl = preg_replace('/^(?:page-)|\.php$/i', '', basename((string) $sgPage['template']));
    if ($sgPage['slug'] === 'notes' || $sgPageTpl === 'notes') {
        $sgNotesEntry = $sgPage;
        $sgNotesIsReal = true;
        break;
    }
}
if ($sgNotesEntry === null) {
    /* 没有 notes 页就复用旧页面地址，标题统一叫「碎语」 */
    foreach ($sgPages as $sgPage) {
        if (in_array($sgPage['slug'], $sgMergedSlugs, true)) {
            $sgNotesEntry = ['slug' => $sgPage['slug'], 'title' => '碎语', 'url' => $sgPage['url']];
            break;
        }
    }
}
if ($sgNotesEntry === null) {
    $sgNotesEntry = ['slug' => 'notes', 'title' => '碎语', 'url' => sg_page_url('notes')];
}

$sgNavItems = [];
foreach ($sgPages as $sgPage) {
    /* 旧碎语地址（chatter/moments）、tree 与退役岁轮页面永不出现在导航；
       真碎语页与其它页面一样，按自己的层级位置自然进入导航（不在这里特殊插入）。 */
    $sgPageTpl = preg_replace('/^(?:page-)|\.php$/i', '', basename((string) $sgPage['template']));
    if (in_array($sgPage['slug'], $sgHiddenSlugs, true)
        || $sgPageTpl === 'season'
        || ($sgNotesIsReal && ($sgPage['slug'] === 'notes' || $sgPageTpl === 'notes') && $sgPage['cid'] !== $sgNotesEntry['cid'])) {
        continue;
    }
    $sgNavItems[] = $sgPage;
}
if (!$sgNotesIsReal) {
    $sgNavItems[] = $sgNotesEntry; // 无真实碎语页时，兼容条目放在末尾
}

/* 高亮：「碎语」相关页面（notes / 兼容旧页 / 旧页被访问时）统一高亮这一条 */
$sgActiveKey = in_array($sgActive, array_merge(['notes'], $sgMergedSlugs), true) ? $sgNotesEntry['slug'] : $sgActive;

/* 入口区分（2026-11-14 第二阶段）：评审指出「归档」和「知识档案」对新访客
   区别不直观。按 slug 挂 title 提示，悬停可见；不动页面标题、不加设置、不改 slug。
   未列出的 slug 不受影响。 */
$sgNavHints = [
    'archives' => '按时间翻阅全部文章',
    'timeline' => '按主题整理的知识条目',
];

/* 只匹配标准模板/slug，不用站长自定义标题猜测栏目归属。 */
$sgNavKey = static function (array $page): string {
    $template = preg_replace('/\.php$/i', '', basename((string) ($page['template'] ?? '')));
    $template = preg_replace('/^page-/', '', $template);
    return $template !== '' ? $template : (string) ($page['slug'] ?? '');
};
$sgNavGroups = [
    'archives' => '文章', 'timeline' => '文章', 'time' => '文章', 'notes' => '文章',
    'chatter' => '文章', 'moments' => '文章', 'categories' => '文章', 'label' => '文章',
    'photowall' => '画廊', 'gallery' => '画廊',
    'about' => '关于', 'friends' => '关于',
];
$sgNavGroupFor = static function (array $page) use ($sgNavKey, $sgNavGroups): string {
    return $sgNavGroups[$sgNavKey($page)] ?? $sgNavGroups[$page['slug'] ?? ''] ?? '';
};
$sgNavIconMap = [
    'archives' => 'archive', 'timeline' => 'book-open', 'time' => 'clock',
    'notes' => 'message', 'chatter' => 'message', 'moments' => 'message',
    'categories' => 'folder', 'label' => 'tag',
    'nav' => 'link', 'projects' => 'code', 'music' => 'music', 'overview' => 'activity',
    'ai-daily' => 'book-open', 'free-ai' => 'sparkles', 'photowall' => 'image', 'gallery' => 'image',
    'about' => 'user', 'friends' => 'users',
];
$sgNavIcon = static function (array $page) use ($sgNavKey, $sgNavIconMap): string {
    $icon = $sgNavIconMap[$sgNavKey($page)] ?? $sgNavIconMap[$page['slug'] ?? ''] ?? 'link';
    return '<span class="sg-nav-ico">' . sg_icon($icon) . '</span>';
};

/* 先收集原生自定义组，再处理标准栏目和独立链接。
   用已去重的可见页面建树，隐藏父页不会把可见子页一并吞掉。 */
$sgByCid = [];
foreach ($sgNavItems as $sgPage) {
    if ((int) ($sgPage['cid'] ?? 0) > 0) $sgByCid[(int) $sgPage['cid']] = $sgPage;
}
$sgChildrenOf = [];
foreach ($sgNavItems as $sgPage) {
    $parent = (int) ($sgPage['parent'] ?? 0);
    if ($parent > 0 && isset($sgByCid[$parent])) $sgChildrenOf[$parent][] = $sgPage;
}
$sgTopLevelEffectsOf = [];
$sgEffectExhibitions = [];
foreach ($sgNavItems as $sgPage) {
    if ($sgNavKey($sgPage) === 'effects') $sgEffectExhibitions[] = $sgPage;
}
foreach ($sgNavItems as $sgPage) {
    if ($sgNavKey($sgPage) !== 'effects-category' || (int) ($sgPage['parent'] ?? 0) !== 0) continue;
    $categorySlug = (string) ($sgPage['slug'] ?? '');
    $match = null;
    $longestSlug = 0;
    foreach ($sgEffectExhibitions as $sgExhibition) {
        $exhibitionSlug = trim((string) ($sgExhibition['slug'] ?? ''));
        if (
            $exhibitionSlug !== ''
            && strlen($exhibitionSlug) > $longestSlug
            && str_starts_with($categorySlug, $exhibitionSlug . '-')
        ) {
            $match = (int) ($sgExhibition['cid'] ?? 0);
            $longestSlug = strlen($exhibitionSlug);
        }
    }
    if ($match) $sgTopLevelEffectsOf[$match][] = $sgPage;
}
$sgNavSeq = [];
$sgGrouped = [];
$sgStandardPositions = [];
$sgCollectGroup = static function (array $page, bool $includeSelf = false) use (&$sgCollectGroup, &$sgGrouped, $sgChildrenOf, $sgNavKey, $sgTopLevelEffectsOf): array {
    $cid = (int) ($page['cid'] ?? 0);
    if ($cid > 0 && isset($sgGrouped[$cid])) return [];
    if ($cid > 0) $sgGrouped[$cid] = true;
    $items = $includeSelf ? [$page] : [];
    foreach ($sgChildrenOf[$cid] ?? [] as $child) {
        $items = array_merge($items, $sgCollectGroup($child, true));
    }
    if ($sgNavKey($page) === 'effects') {
        foreach ($sgTopLevelEffectsOf[$cid] ?? [] as $category) {
            $items = array_merge($items, $sgCollectGroup($category, true));
        }
    }
    return $items;
};
/* 自定义父组优先归集，子页顺序不影响是否重复输出。 */
foreach ($sgNavItems as $sgItem) {
    $cid = (int) ($sgItem['cid'] ?? 0);
    if ((isset($sgChildrenOf[$cid]) || !empty($sgTopLevelEffectsOf[$cid])) && $sgNavGroupFor($sgItem) === ''
        && !isset($sgGrouped[$cid]) && !isset($sgByCid[(int) ($sgItem['parent'] ?? 0)])) {
        $sgNavSeq[] = ['type' => 'group', 'name' => $sgItem['title'], 'items' => $sgCollectGroup($sgItem, $sgNavKey($sgItem) === 'effects')];
    }
}
foreach ($sgNavItems as $sgItem) {
    if (isset($sgGrouped[(int) ($sgItem['cid'] ?? 0)])) continue;
    $group = $sgNavGroupFor($sgItem);
    if ($group === '') {
        $sgNavSeq[] = ['type' => 'link', 'item' => $sgItem];
        continue;
    }
    if (!isset($sgStandardPositions[$group])) {
        $sgStandardPositions[$group] = count($sgNavSeq);
        $sgNavSeq[] = ['type' => 'group', 'name' => $group, 'items' => []];
    }
    $sgNavSeq[$sgStandardPositions[$group]]['items'][] = $sgItem;
}

/* 顶栏超限兜底：首页 + 序列 > 8 个位置时，从尾部摘直链进「更多」组（组按钮不动） */
$sgNavMax = 8;
$sgNavMoreItems = [];
while (count($sgNavSeq) + 1 > $sgNavMax) {
    $sgPopped = false;
    for ($i = count($sgNavSeq) - 1; $i >= 0; $i--) {
        if ($sgNavSeq[$i]['type'] === 'link') {
            $sgNavMoreItems[] = $sgNavSeq[$i]['item'];
            array_splice($sgNavSeq, $i, 1);
            $sgPopped = true;
            break;
        }
    }
    if (!$sgPopped) {
        break; // 全是组按钮时不再强摘，顶栏允许被组撑宽
    }
}
$sgNavMoreItems = array_reverse($sgNavMoreItems);
$sgMoreActive = false;
foreach ($sgNavMoreItems as $sgMorePage) {
    if ($sgActiveKey === $sgMorePage['slug']) {
        $sgMoreActive = true;
        break;
    }
}

/* 组按钮图标：取组内第一项自己的彩色图标 */
$sgGroupIcon = static function (array $sgSeqEntry) use ($sgNavIcon): string {
    return $sgNavIcon($sgSeqEntry['items'][0] ?? []);
};

/* 组内当前页判定：当前页在组里 → 组按钮高亮 */
$sgGroupHasActive = static function (array $sgSeqEntry) use ($sgActiveKey): bool {
    foreach ($sgSeqEntry['items'] as $sgItem) {
        if ($sgActiveKey === $sgItem['slug']) {
            return true;
        }
    }
    return false;
};
?>
<header class="sg-nav" data-sg-nav>
  <div class="sg-nav-inner">
    <a class="sg-brand" href="<?php echo sg_e($sgHome); ?>" aria-label="<?php echo sg_e($sgBrandTitle . $sgBrandSuffix . $sgBrandAfter); ?>"><span class="sg-brand-full"><?php echo sg_e($sgBrandTitle); ?><span class="sg-brand-accent"><?php echo sg_e($sgBrandSuffix); ?></span></span><span class="sg-brand-short"><?php echo sg_e($sgBrandAfter !== '' ? $sgBrandAfter : $sgBrandTitle); ?></span></a>
    <?php /* 兼容挂点保留且持续隐藏，主导航不再被滚动页名替换。 */ ?>
    <a class="sg-nav-page" data-sg-nav-page href="#" data-tip="回到顶部" hidden></a>
    <nav class="sg-nav-links" aria-label="主导航">
      <a class="sg-nav-link<?php echo $sgActive === 'index' ? ' is-active' : ''; ?>"<?php echo $sgActive === 'index' ? ' aria-current="page"' : ''; ?> href="<?php echo sg_e($sgHome); ?>"><span class="sg-nav-ico"><?php echo sg_icon('home'); ?></span>首页<?php if ($sgActive === 'index') : ?><span class="sg-nav-dot"></span><?php endif; ?></a>
      <?php foreach ($sgNavSeq as $sgSeqEntry) : ?>
      <?php if ($sgSeqEntry['type'] === 'link') : $sgPage = $sgSeqEntry['item']; ?>
      <a class="sg-nav-link<?php echo $sgActiveKey === $sgPage['slug'] ? ' is-active' : ''; ?>"<?php echo $sgActiveKey === $sgPage['slug'] ? ' aria-current="page"' : ''; ?> href="<?php echo sg_e($sgPage['url']); ?>"<?php echo isset($sgNavHints[$sgPage['slug']]) ? ' title="' . sg_e($sgNavHints[$sgPage['slug']]) . '"' : ''; ?>><?php echo $sgNavIcon($sgPage); ?><?php echo sg_e($sgPage['title']); ?><?php if ($sgActiveKey === $sgPage['slug']) : ?><span class="sg-nav-dot"></span><?php endif; ?></a>
      <?php else : ?>
      <div class="sg-nav-group<?php echo $sgGroupHasActive($sgSeqEntry) ? ' is-active-group' : ''; ?>" data-sg-nav-group>
        <button class="sg-nav-link sg-nav-group-btn" type="button" aria-expanded="false">
          <?php echo $sgGroupIcon($sgSeqEntry); ?><?php echo sg_e($sgSeqEntry['name']); ?><?php echo sg_icon('chevron-down'); ?>
        </button>
        <div class="sg-nav-group-menu">
          <?php foreach ($sgSeqEntry['items'] as $sgPage) : ?>
          <a class="sg-nav-group-item<?php echo $sgActiveKey === $sgPage['slug'] ? ' is-active' : ''; ?>"<?php echo $sgActiveKey === $sgPage['slug'] ? ' aria-current="page"' : ''; ?> href="<?php echo sg_e($sgPage['url']); ?>"<?php echo isset($sgNavHints[$sgPage['slug']]) ? ' title="' . sg_e($sgNavHints[$sgPage['slug']]) . '"' : ''; ?>><?php echo $sgNavIcon($sgPage); ?><?php echo sg_e($sgPage['title']); ?></a>
          <?php endforeach; ?>
        </div>
      </div>
      <?php endif; ?>
      <?php endforeach; ?>
      <?php if ($sgNavMoreItems) : ?>
      <div class="sg-nav-group<?php echo $sgMoreActive ? ' is-active-group' : ''; ?>" data-sg-nav-group>
        <button class="sg-nav-link sg-nav-group-btn" type="button" aria-expanded="false">
          更多<?php echo sg_icon('chevron-down'); ?>
        </button>
        <div class="sg-nav-group-menu">
          <?php foreach ($sgNavMoreItems as $sgPage) : ?>
          <a class="sg-nav-group-item<?php echo $sgActiveKey === $sgPage['slug'] ? ' is-active' : ''; ?>"<?php echo $sgActiveKey === $sgPage['slug'] ? ' aria-current="page"' : ''; ?> href="<?php echo sg_e($sgPage['url']); ?>"<?php echo isset($sgNavHints[$sgPage['slug']]) ? ' title="' . sg_e($sgNavHints[$sgPage['slug']]) . '"' : ''; ?>><?php echo $sgNavIcon($sgPage); ?><?php echo sg_e($sgPage['title']); ?></a>
          <?php endforeach; ?>
        </div>
      </div>
      <?php endif; ?>
    </nav>
    <div class="sg-nav-actions">
      <button class="sg-nav-search" type="button" data-sg-search-open aria-label="搜索" aria-haspopup="dialog" aria-controls="sg-search">
        <?php echo sg_icon('search'); ?><kbd aria-hidden="true">Ctrl K</kbd>
      </button>
      <button class="sg-disc" type="button" data-sg-sheet-open aria-label="打开导航" aria-expanded="false" aria-haspopup="dialog" aria-controls="sg-sheet">
        <span class="sg-disc-label" aria-hidden="true">菜单</span>
        <span class="sg-disc-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      </button>
    </div>
  </div>
</header>

<dialog class="sg-sheet" id="sg-sheet" data-sg-sheet aria-labelledby="sg-sheet-title" inert>
  <div class="sg-sheet-panel">
    <div class="sg-sheet-head">
      <h2 id="sg-sheet-title">站点导航</h2>
      <button class="sg-sheet-close" type="button" data-sg-sheet-close aria-label="关闭导航" autofocus>关闭</button>
    </div>
    <a class="sg-sheet-link<?php echo $sgActive === 'index' ? ' is-active' : ''; ?>"<?php echo $sgActive === 'index' ? ' aria-current="page"' : ''; ?> href="<?php echo sg_e($sgHome); ?>"><span class="sg-nav-ico"><?php echo sg_icon('home'); ?></span>首页</a>
    <?php foreach ($sgNavSeq as $sgSeqIndex => $sgSeqEntry) : ?>
    <?php if ($sgSeqEntry['type'] === 'link') : $sgPage = $sgSeqEntry['item']; ?>
    <a class="sg-sheet-link<?php echo $sgActiveKey === $sgPage['slug'] ? ' is-active' : ''; ?>"<?php echo $sgActiveKey === $sgPage['slug'] ? ' aria-current="page"' : ''; ?> href="<?php echo sg_e($sgPage['url']); ?>"<?php echo isset($sgNavHints[$sgPage['slug']]) ? ' title="' . sg_e($sgNavHints[$sgPage['slug']]) . '"' : ''; ?>><?php echo $sgNavIcon($sgPage); ?><?php echo sg_e($sgPage['title']); ?></a>
    <?php else : $sgSheetGroupOpen = $sgGroupHasActive($sgSeqEntry); $sgSheetGroupId = 'sg-sheet-group-' . $sgSeqIndex; ?>
    <div class="sg-sheet-group<?php echo $sgSheetGroupOpen ? ' is-open is-active-group' : ''; ?>" data-sg-sheet-group>
      <button class="sg-sheet-link sg-sheet-group-toggle" type="button" aria-expanded="<?php echo $sgSheetGroupOpen ? 'true' : 'false'; ?>" aria-controls="<?php echo sg_e($sgSheetGroupId); ?>">
        <?php echo $sgGroupIcon($sgSeqEntry); ?><span><?php echo sg_e($sgSeqEntry['name']); ?></span><?php echo sg_icon('chevron-down'); ?>
      </button>
      <div class="sg-sheet-group-body" id="<?php echo sg_e($sgSheetGroupId); ?>" aria-hidden="<?php echo $sgSheetGroupOpen ? 'false' : 'true'; ?>"<?php echo $sgSheetGroupOpen ? '' : ' inert'; ?>>
        <div class="sg-sheet-group-items">
          <?php foreach ($sgSeqEntry['items'] as $sgPage) : ?>
          <a class="sg-sheet-link sg-sheet-sub<?php echo $sgActiveKey === $sgPage['slug'] ? ' is-active' : ''; ?>"<?php echo $sgActiveKey === $sgPage['slug'] ? ' aria-current="page"' : ''; ?> href="<?php echo sg_e($sgPage['url']); ?>"<?php echo isset($sgNavHints[$sgPage['slug']]) ? ' title="' . sg_e($sgNavHints[$sgPage['slug']]) . '"' : ''; ?>><?php echo $sgNavIcon($sgPage); ?><?php echo sg_e($sgPage['title']); ?></a>
          <?php endforeach; ?>
        </div>
      </div>
    </div>
    <?php endif; ?>
    <?php endforeach; ?>
    <?php if ($sgNavMoreItems) : ?>
    <div class="sg-sheet-group<?php echo $sgMoreActive ? ' is-open is-active-group' : ''; ?>" data-sg-sheet-group>
      <button class="sg-sheet-link sg-sheet-group-toggle" type="button" aria-expanded="<?php echo $sgMoreActive ? 'true' : 'false'; ?>" aria-controls="sg-sheet-group-more">
        <span>更多</span><?php echo sg_icon('chevron-down'); ?>
      </button>
      <div class="sg-sheet-group-body" id="sg-sheet-group-more" aria-hidden="<?php echo $sgMoreActive ? 'false' : 'true'; ?>"<?php echo $sgMoreActive ? '' : ' inert'; ?>>
        <div class="sg-sheet-group-items">
          <?php foreach ($sgNavMoreItems as $sgPage) : ?>
          <a class="sg-sheet-link sg-sheet-sub<?php echo $sgActiveKey === $sgPage['slug'] ? ' is-active' : ''; ?>"<?php echo $sgActiveKey === $sgPage['slug'] ? ' aria-current="page"' : ''; ?> href="<?php echo sg_e($sgPage['url']); ?>"<?php echo isset($sgNavHints[$sgPage['slug']]) ? ' title="' . sg_e($sgNavHints[$sgPage['slug']]) . '"' : ''; ?>><?php echo $sgNavIcon($sgPage); ?><?php echo sg_e($sgPage['title']); ?></a>
          <?php endforeach; ?>
        </div>
      </div>
    </div>
    <?php endif; ?>
    <hr class="sg-divider">
    <button class="sg-sheet-link" type="button" data-sg-search-open aria-haspopup="dialog" aria-controls="sg-search"><?php echo sg_icon('search'); ?> 搜索</button>
    <button class="sg-sheet-link" type="button" data-sg-theme-toggle><?php echo sg_icon('sun', 'sg-i-sun'); ?><?php echo sg_icon('moon', 'sg-i-moon'); ?> 切换昼夜</button>
  </div>
</dialog>
<?php /* 搜索面板必须放在 [data-sg-nav] / [data-sg-sheet] 之外：
   PJAX 换页会整体替换这两个节点，放里面会被换掉、打开状态丢失 */ ?>
<?php $this->need('partials/search.php'); ?>
