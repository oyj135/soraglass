<?php
/**
 * 前端效果展厅
 * @package custom
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;
if (!defined('SG_ROOT')) require_once __DIR__ . '/functions.php';
$this->need('header.php');
$sgEffectsTitle = trim((string) $this->title);
$sgEffectsSubtitle = sg_page_sub($this, '收集与拆解 CSS 动画和 JavaScript 交互。试着点击、悬停或移动指针，看看界面如何回应。');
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
        <p>每个样例都可以直接操作。</p>
      </div>
      <div class="sg-effects-lab__filters" role="group" aria-label="按类型筛选效果" data-effects-filters hidden>
        <button type="button" data-effect-filter="all" aria-pressed="true">全部</button>
        <button type="button" data-effect-filter="css" aria-pressed="false">CSS</button>
        <button type="button" data-effect-filter="interaction" aria-pressed="false">交互</button>
        <button type="button" data-effect-filter="pointer" aria-pressed="false">指针</button>
      </div>
    </header>
    <p class="sg-effects-lab__count" role="status" aria-live="polite" data-effect-count>显示 <?php echo 5 + count($sgEffectBlocks); ?> 个效果</p>
    <?php if ($sgInvalidEffectBlocks > 0): ?>
      <p class="sg-effects-lab__block-message" role="status" aria-live="polite" data-effect-block-message>有 <?php echo $sgInvalidEffectBlocks; ?> 个效果块格式不完整或标签不受支持，已跳过。请检查标题、说明、标签和 HTML 源码围栏。</p>
    <?php endif; ?>
    <div class="sg-effects-lab__grid">
      <article class="sg-effects-lab__card" data-effect-card data-effect-tags="css">
        <header class="sg-effects-lab__card-head"><h3>圆锥渐变边框</h3><span>CSS · @property</span></header>
        <p class="sg-effects-lab__description">角度变量推动渐变沿着卡片边缘循环，留下一道流动的光。</p>
        <div class="sg-effects-lab__demo sg-effects-lab__demo--conic"><div class="sg-effects-lab__conic" role="img" aria-label="渐变光沿边框旋转"><span>CSS</span></div></div>
      </article>
      <article class="sg-effects-lab__card" data-effect-card data-effect-tags="css">
        <header class="sg-effects-lab__card-head"><h3>波浪文本加载</h3><span>CSS · animation</span></header>
        <p class="sg-effects-lab__description">字符依次起伏，可作为加载状态，也能单独观察每一拍的节奏。</p>
        <div class="sg-effects-lab__demo sg-effects-lab__demo--wave">
          <span class="sg-effects-lab__visually-hidden">加载中</span>
          <span class="sg-effects-lab__wave" aria-hidden="true"><span style="--sg-wave-index: 0">加</span><span style="--sg-wave-index: 1">载</span><span style="--sg-wave-index: 2">中</span><span style="--sg-wave-index: 3">…</span></span>
        </div>
      </article>
      <article class="sg-effects-lab__card" data-effect-card data-effect-tags="interaction pointer">
        <header class="sg-effects-lab__card-head"><h3>点击涟漪</h3><span>JavaScript · pointer</span></header>
        <p class="sg-effects-lab__description">光圈从实际点击的位置扩散，按钮也支持键盘操作。</p>
        <div class="sg-effects-lab__demo sg-effects-lab__demo--ripple">
          <button type="button" class="sg-effects-lab__ripple-button" data-ripple-button>点这里</button>
          <button type="button" class="sg-effects-lab__ripple-button" data-ripple-button>再试一次</button>
        </div>
      </article>
      <article class="sg-effects-lab__card" data-effect-card data-effect-tags="css pointer">
        <header class="sg-effects-lab__card-head"><h3>玻璃卡片悬停</h3><span>CSS · hover</span></header>
        <p class="sg-effects-lab__description">悬停、聚焦或点按，让叠在一起的半透明卡片舒展开来。</p>
        <div class="sg-effects-lab__demo sg-effects-lab__demo--glass">
          <button type="button" class="sg-effects-lab__glass-toggle" data-glass-toggle aria-label="锁定玻璃卡片的展开状态" aria-pressed="false">
            <span class="sg-effects-lab__glass-pane" style="--sg-glass-tilt: -15deg"><b>CSS</b><small>样式</small></span>
            <span class="sg-effects-lab__glass-pane" style="--sg-glass-tilt: 5deg"><b>&lt;/&gt;</b><small>结构</small></span>
            <span class="sg-effects-lab__glass-pane" style="--sg-glass-tilt: 25deg"><b>JS</b><small>交互</small></span>
          </button>
        </div>
      </article>
      <article class="sg-effects-lab__card sg-effects-lab__card--ink" data-effect-card data-effect-tags="interaction pointer">
        <header class="sg-effects-lab__card-head"><h3>墨迹光标</h3><span>JavaScript · pointer</span></header>
        <p class="sg-effects-lab__description">移动指针或拖动手指，延迟跟随的墨点会留下一串轨迹。</p>
        <div class="sg-effects-lab__demo sg-effects-lab__demo--ink">
          <div class="sg-effects-lab__ink-stage" data-ink-zone tabindex="0" role="group" aria-label="墨迹光标效果演示区域" aria-describedby="effects-ink-instruction">
            <span class="sg-effects-lab__ink-copy" data-ink-instruction>移动指针<br>留下轨迹</span>
            <span class="sg-effects-lab__ink-hint" data-ink-hint aria-hidden="true">聚焦后按 Enter 播放示例</span>
          </div>
          <p id="effects-ink-instruction" class="sg-effects-lab__visually-hidden" data-ink-status>移动鼠标或拖动手指，也可以聚焦演示区后按 Enter 播放轨迹。</p>
        </div>
      </article>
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
