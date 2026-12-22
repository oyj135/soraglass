<?php
/**
 * 前端效果展厅
 * @package custom
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;
if (!defined('SG_ROOT')) require_once __DIR__ . '/functions.php';
$this->need('header.php');
$sgEffectsTitle = trim((string) $this->title);
$sgEffectsSubtitle = sg_page_sub($this, '把 CSS 动画与 JavaScript 交互写入页面正文，可在这里预览和筛选。');
$sgEffectBlocks = [];
$sgInvalidEffectBlocks = 0;
$sgEffectBody = str_replace(["\r\n", "\r"], "\n", sg_page_raw_text($this));
$sgCurrentEffect = null;
$sgAllowedEffectTags = ['css', 'interaction', 'pointer'];
$sgFinishEffectBlock = static function (array $block) use (&$sgEffectBlocks, &$sgInvalidEffectBlocks, $sgAllowedEffectTags): void {
    $tags = preg_split('/[\s,]+/', strtolower(trim($block['metadata']['tags'] ?? '')), -1, PREG_SPLIT_NO_EMPTY) ?: [];
    $tags = array_values(array_unique(array_intersect($tags, $sgAllowedEffectTags)));
    $source = trim(implode("\n", $block['source']));

    if (
        $block['malformed']
        || trim($block['metadata']['title'] ?? '') === ''
        || trim($block['metadata']['description'] ?? '') === ''
        || $tags === []
        || $source === ''
    ) {
        $sgInvalidEffectBlocks++;
        return;
    }

    $sgEffectBlocks[] = [
        'title' => trim($block['metadata']['title']),
        'description' => trim($block['metadata']['description']),
        'tags' => $tags,
        'source' => $source,
    ];
};

foreach (explode("\n", $sgEffectBody) as $sgEffectLine) {
    $sgTrimmedEffectLine = trim($sgEffectLine);

    if ($sgCurrentEffect === null) {
        if ($sgTrimmedEffectLine === ':::effect') {
            $sgCurrentEffect = ['metadata' => [], 'source' => [], 'in_source' => false, 'source_closed' => false, 'malformed' => false];
        }
        continue;
    }

    if ($sgCurrentEffect['in_source']) {
        if ($sgTrimmedEffectLine === '~~~~') {
            $sgCurrentEffect['in_source'] = false;
            $sgCurrentEffect['source_closed'] = true;
        } else {
            $sgCurrentEffect['source'][] = $sgEffectLine;
        }
        continue;
    }

    if ($sgCurrentEffect['source_closed']) {
        if ($sgTrimmedEffectLine === ':::') {
            $sgFinishEffectBlock($sgCurrentEffect);
            $sgCurrentEffect = null;
        } elseif ($sgTrimmedEffectLine !== '') {
            $sgCurrentEffect['malformed'] = true;
        }
        continue;
    }

    if ($sgTrimmedEffectLine === ':::') {
        $sgInvalidEffectBlocks++;
        $sgCurrentEffect = null;
        continue;
    }

    if ($sgTrimmedEffectLine === ':::effect') {
        $sgInvalidEffectBlocks++;
        $sgCurrentEffect = ['metadata' => [], 'source' => [], 'in_source' => false, 'source_closed' => false, 'malformed' => false];
        continue;
    }

    if ($sgTrimmedEffectLine === '~~~~html') {
        $sgCurrentEffect['in_source'] = true;
        continue;
    }

    if (preg_match('/^(title|description|tags)[ \t]*=(.*)$/', $sgTrimmedEffectLine, $sgEffectMetadata)) {
        $sgMetadataName = $sgEffectMetadata[1];
        if (array_key_exists($sgMetadataName, $sgCurrentEffect['metadata'])) {
            $sgCurrentEffect['malformed'] = true;
        } else {
            $sgCurrentEffect['metadata'][$sgMetadataName] = trim($sgEffectMetadata[2]);
        }
    } elseif ($sgTrimmedEffectLine !== '') {
        $sgCurrentEffect['malformed'] = true;
    }
}

if ($sgCurrentEffect !== null) {
    $sgInvalidEffectBlocks++;
}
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
        <p>把效果代码写入本页正文后，可在这里预览和筛选。</p>
      </div>
      <div class="sg-effects-lab__filters" role="group" aria-label="按类型筛选效果" data-effects-filters hidden>
        <button type="button" data-effect-filter="all" aria-pressed="true">全部</button>
        <button type="button" data-effect-filter="css" aria-pressed="false">CSS</button>
        <button type="button" data-effect-filter="interaction" aria-pressed="false">交互</button>
        <button type="button" data-effect-filter="pointer" aria-pressed="false">指针</button>
      </div>
    </header>
    <p class="sg-effects-lab__count" role="status" aria-live="polite" data-effect-count>显示 <?php echo count($sgEffectBlocks); ?> 个效果</p>
    <?php if ($sgInvalidEffectBlocks > 0): ?>
      <p class="sg-effects-lab__block-message" role="status" aria-live="polite" data-effect-block-message>有 <?php echo $sgInvalidEffectBlocks; ?> 个效果块格式不完整或标签不受支持，已跳过。请检查标题、说明、标签和 HTML 源码围栏。</p>
    <?php endif; ?>
    <div class="sg-effects-lab__grid">
      <?php foreach ($sgEffectBlocks as $sgEffectBlock): ?>
        <?php
        $sgEffectLabel = implode(' · ', array_map(static fn (string $tag): string => $sgEffectTagLabels[$tag], $sgEffectBlock['tags']));
        ?>
        <article class="sg-effects-lab__card sg-effects-lab__card--custom" data-effect-card data-effect-tags="<?php echo sg_e(implode(' ', $sgEffectBlock['tags'])); ?>">
          <header class="sg-effects-lab__card-head"><h3><?php echo sg_e($sgEffectBlock['title']); ?></h3><span><?php echo sg_e($sgEffectLabel); ?></span></header>
          <p class="sg-effects-lab__description" data-effect-description><?php echo sg_e($sgEffectBlock['description']); ?></p>
          <div class="sg-effects-lab__demo sg-effects-lab__demo--custom">
            <iframe title="<?php echo sg_e($sgEffectBlock['title']); ?>" sandbox="allow-scripts" loading="lazy" srcdoc="<?php echo sg_e($sgEffectBlock['source']); ?>"></iframe>
          </div>
        </article>
      <?php endforeach; ?>
    </div>
  </section>
</main>
<?php $this->need('footer.php'); ?>
