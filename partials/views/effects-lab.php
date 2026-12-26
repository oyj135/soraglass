<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;
$sgEffectsTitle = trim((string) $this->title);
$sgEffectsSubtitle = sg_page_sub($this, '搜索、预览并复制喜欢的前端效果。');
$sgEffectBlocks = $sgEffectsLibrary['blocks'];
$sgInvalidEffectBlocks = $sgEffectsLibrary['invalid'];
$sgEffectTagLabels = ['css' => 'CSS', 'interaction' => '交互', 'pointer' => '指针'];
?>
<main id="sg-main" tabindex="-1" class="sg-main sg-main--pad sg-main--wide sg-effects-lab" data-sg-page="effects-lab">
  <section class="sg-effects-lab__intro" aria-labelledby="effects-lab-title">
    <div class="sg-effects-lab__intro-copy">
      <h1 id="effects-lab-title"><?php echo sg_e($sgEffectsTitle !== '' ? $sgEffectsTitle : '前端效果展厅'); ?></h1>
      <p><?php echo sg_e($sgEffectsSubtitle); ?></p>
      <a class="sg-effects-lab__start" href="#effects-gallery">浏览效果</a>
    </div>
    <div class="sg-effects-lab__feature" role="img" aria-label="圆锥渐变边框动画示例">
      <div class="sg-effects-lab__conic sg-effects-lab__conic--feature" aria-hidden="true"><span>CSS</span></div>
    </div>
  </section>
  <section id="effects-gallery" class="sg-effects-lab__gallery" aria-labelledby="effects-gallery-title">
    <header class="sg-effects-lab__gallery-head">
      <div>
        <h2 id="effects-gallery-title">从这里开始试</h2>
        <p>按分类浏览，找到喜欢的效果并复制源码。</p>
      </div>
      <div class="sg-effects-lab__filters" role="group" aria-label="按类型筛选效果" data-effects-filters hidden>
        <button type="button" data-effect-filter="all" aria-pressed="true">全部</button>
        <button type="button" data-effect-filter="css" aria-pressed="false">CSS</button>
        <button type="button" data-effect-filter="interaction" aria-pressed="false">交互</button>
        <button type="button" data-effect-filter="pointer" aria-pressed="false">指针</button>
      </div>
    </header>
    <div class="sg-effects-lab__search" data-effect-search-wrap hidden>
      <label for="effects-search">搜索效果</label>
      <input id="effects-search" type="search" placeholder="搜索名称、说明或标签" autocomplete="off" data-effect-search>
    </div>
    <?php if ($sgEffectsLibrary['categories'] !== []): ?>
      <div class="sg-effects-lab__filters sg-effects-lab__categories" role="group" aria-label="按分类筛选效果" data-effect-categories hidden>
        <button type="button" data-effect-category-filter="all" aria-pressed="true">全部分类</button>
        <?php foreach ($sgEffectsLibrary['categories'] as $sgEffectCategory): ?>
          <button type="button" data-effect-category-filter="<?php echo sg_e($sgEffectCategory['id']); ?>" aria-pressed="false"><?php echo sg_e($sgEffectCategory['title']); ?> <span><?php echo $sgEffectCategory['count']; ?></span></button>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
    <p class="sg-effects-lab__count" role="status" aria-live="polite" data-effect-count>显示 <?php echo count($sgEffectBlocks); ?> 个效果</p>
    <?php if ($sgEffectsLibrary['error']): ?>
      <p class="sg-effects-lab__block-message" role="status">分类素材暂时无法读取，请检查分类页的父级、发布状态和模板设置后重试。</p>
    <?php endif; ?>
    <?php if ($sgInvalidEffectBlocks > 0): ?>
      <p class="sg-effects-lab__block-message" role="status" aria-live="polite" data-effect-block-message>有 <?php echo $sgInvalidEffectBlocks; ?> 个效果块格式不完整或标签不受支持，已跳过。请检查标题、说明、标签和 HTML 源码围栏。</p>
    <?php endif; ?>
    <p class="sg-effects-lab__empty" data-effect-empty <?php if ($sgEffectBlocks !== []) echo 'hidden'; ?>><?php echo $sgEffectBlocks === [] ? '这里还没有效果，添加并发布效果分类页后即可展示。' : '没有找到匹配的效果，请调整关键词或筛选条件。'; ?></p>
    <div class="sg-effects-lab__grid">
      <?php foreach ($sgEffectBlocks as $sgEffectBlock): ?>
        <?php
        $sgEffectLabel = implode(' · ', array_map(static fn (string $tag): string => $sgEffectTagLabels[$tag], $sgEffectBlock['tags']));
        ?>
        <article class="sg-effects-lab__card sg-effects-lab__card--custom" data-effect-card data-effect-category="<?php echo sg_e($sgEffectBlock['category']); ?>" data-effect-tags="<?php echo sg_e(implode(' ', $sgEffectBlock['tags'])); ?>">
          <header class="sg-effects-lab__card-head"><h3><?php echo sg_e($sgEffectBlock['title']); ?></h3><span><?php echo sg_e($sgEffectLabel); ?></span></header>
          <?php if (!$sgEffectsLibrary['is_category']): ?><p class="sg-effects-lab__category" data-effect-category-title><?php echo sg_e($sgEffectBlock['category_title']); ?></p><?php endif; ?>
          <p class="sg-effects-lab__description" data-effect-description><?php echo sg_e($sgEffectBlock['description']); ?></p>
          <div class="sg-effects-lab__demo sg-effects-lab__demo--custom">
            <iframe title="<?php echo sg_e($sgEffectBlock['title']); ?>" sandbox="allow-scripts" loading="lazy" srcdoc="<?php echo sg_e($sgEffectBlock['source']); ?>"></iframe>
          </div>
          <details class="sg-effects-lab__source">
            <summary>查看源码</summary>
            <div class="sg-effects-lab__source-actions">
              <button type="button" data-effect-copy hidden aria-label="<?php echo sg_e('复制“' . $sgEffectBlock['title'] . '”的源码'); ?>">复制源码</button>
              <span role="status" aria-live="polite" data-effect-copy-status></span>
            </div>
            <pre tabindex="0" aria-label="<?php echo sg_e($sgEffectBlock['title'] . '的演示源码'); ?>"><code data-effect-source><?php echo sg_e($sgEffectBlock['source']); ?></code></pre>
          </details>
        </article>
      <?php endforeach; ?>
    </div>
  </section>
</main>
