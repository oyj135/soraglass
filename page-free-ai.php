<?php
/**
 * AI 补给站
 * @package custom
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;
if (!defined('SG_ROOT')) require_once __DIR__ . '/functions.php';
require_once SG_ROOT . '/lib/free-ai.php';
if (in_array($_GET['sg-free-ai'] ?? '', ['models', 'radar'], true)) {
    sg_free_ai_respond($_GET['sg-free-ai']);
    exit;
}

$this->need('header.php');
$sgRaw = sg_page_raw_text($this);
if ($sgRaw === '') {
    $sgDataFile = SG_ROOT . '/dist/data/free-ai.json';
    $sgRaw = (string) @file_get_contents(is_file($sgDataFile) ? $sgDataFile : SG_ROOT . '/public/data/free-ai.json');
}
$sgToday = gmdate('Y-m-d', time() + 28800);
$sgSupply = sg_free_ai_catalog($sgRaw, $sgToday);
$sgOffers = $sgSupply['offers'];
$sgEvents = $sgSupply['events'];
$sgPlans = array_filter($sgOffers, static fn($offer) => $offer['plan']);
$sgResources = array_filter($sgOffers, static fn($offer) => !$offer['planOnly']);
$sgRegular = array_filter($sgResources, static fn($offer) => !$offer['end']);
$sgClocks = [];
foreach ($sgRegular as $sgOffer) {
    if ($sgOffer['reset']) $sgClocks[$sgOffer['reset']][] = $sgOffer;
}
$sgCycles = array_filter($sgRegular, static fn($offer) => !$offer['reset'] && $offer['cycle']);
$sgPrograms = array_filter($sgRegular, static fn($offer) => $offer['program']);
$sgGroups = ['all' => '全部', 'featured' => '精选'] + SG_SUPPLY_GROUPS;
$sgGroupIcons = ['api' => 'fork', 'code' => 'code', 'art' => 'image', 'edu' => 'book-open', 'cloud' => 'activity'];
$sgUsedGroups = array_merge(...array_column($sgResources, 'groups'));
$sgTags = array_intersect(SG_SUPPLY_TAGS, array_merge(...array_column($sgResources, 'tags')));
$sgViews = ['resources' => '资源中心', 'radar' => '活动监控', 'plans' => '套餐对比', 'models' => '免费模型'];
?>
<main id="sg-main" tabindex="-1" class="sg-main sg-main--pad sg-supply" data-sg-page="free-ai">
  <div class="sg-supply-top sg-glass">
    <header class="sg-supply-hero">
      <svg class="sg-supply-land" aria-hidden="true" viewBox="0 0 800 190" preserveAspectRatio="xMaxYMid slice">
        <defs>
          <linearGradient id="sg-mist" x2="0" y2="1"><stop stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity=".06"/></linearGradient>
          <radialGradient id="sg-dawn"><stop stop-color="var(--disc)" stop-opacity=".68"/><stop offset="1" stop-color="var(--disc)" stop-opacity="0"/></radialGradient>
        </defs>
        <circle cx="576" cy="75" r="108" fill="url(#sg-dawn)"/><circle cx="576" cy="75" r="35" fill="var(--disc)"/>
        <g fill="url(#sg-mist)">
          <path opacity=".42" d="M0 175 Q140 120 192 133 Q226 116 255 109 L271 110 320 82 353 98 370 97 419 70 434 74 462 60 517 91 553 105 566 101 608 80 636 87 711 43 733 47 800 16V190H0Z"/>
          <path opacity=".68" d="M0 190 Q132 163 203 162 L253 140 270 141 304 123 335 127 372 112 420 129 457 133 483 120 499 121 542 98 576 117 601 110 639 102 686 72 710 75 758 49 787 54 800 43V190Z"/>
          <path d="M213 190 Q292 180 378 154 L404 155 452 142 481 153 514 155 530 145 568 142 633 118 666 124 718 96 744 89 800 60V190Z"/>
        </g>
        <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.3">
          <path d="M341 50q9 -2 14 4 4 -8 15 -10M386 30q6 0 9 3 1 -5 8 -7M393 62q4 -1 7 2 3 -5 7 -5"/>
        </g>
        <g fill="var(--haze)" opacity=".55">
          <path d="M402 122q103 0 208 5-137 7-208-5M547 149q145-8 228-5-78 6-228 5M188 170q155-9 330-3-160 9-330 3"/>
        </g>
      </svg>
      <h1><?php echo sg_e($this->title ?: 'AI 补给站'); ?><span aria-hidden="true">空璃</span></h1>
      <p><?php echo sg_e(sg_page_sub($this, '找免费额度，查重置时间，选适合自己的编程工具。')); ?></p>
    </header>
    <a class="sg-supply-clocks" href="#supply-radar" data-open-radar>
      <span class="sg-supply-radar-title"><?php echo sg_icon('activity'); ?>官方额度重置与免费活动监控 <?php echo sg_icon('chevron-right'); ?></span>
      <?php if ($sgClocks) : ?>
      <span class="sg-supply-next" data-enhance hidden><span data-next-platforms></span><small>下次重置 <time data-next-time></time>（北京时间）</small></span>
      <span class="sg-supply-remaining" role="timer" data-next-left></span>
      <?php endif; ?>
    </a>
  </div>

  <?php if ($sgSupply['invalid']) : ?>
  <p role="alert" class="sg-glass sg-supply-message">部分清单未能读取。请检查页面正文的 JSON、重复标识和 HTTPS 链接。</p>
  <?php endif; ?>
  <div class="sg-supply-body sg-glass">
    <div class="sg-supply-views" role="group" aria-label="补给站栏目" data-enhance hidden>
      <?php foreach ($sgViews as $sgView => $sgLabel) : ?>
      <button type="button" data-view="<?php echo $sgView; ?>" aria-controls="supply-<?php echo $sgView; ?>" aria-pressed="<?php echo $sgView === 'resources' ? 'true' : 'false'; ?>"><?php echo $sgLabel; ?><?php if ($sgView === 'radar') : ?><span data-event-count hidden></span><?php endif; ?></button>
      <?php endforeach; ?>
    </div>
    <section id="supply-resources" aria-label="资源中心">
      <?php if ($sgResources) : ?>
      <div class="sg-supply-filters" data-enhance hidden>
        <div class="sg-supply-controls" role="group" aria-label="资源分类">
          <?php foreach ($sgGroups as $sgKey => $sgLabel) :
              if ($sgKey === 'featured' && !in_array(true, array_column($sgResources, 'featured'), true)) continue;
              if (isset(SG_SUPPLY_GROUPS[$sgKey]) && !in_array($sgKey, $sgUsedGroups, true)) continue;
          ?>
          <button type="button" data-group="<?php echo $sgKey; ?>" aria-pressed="<?php echo $sgKey === 'all' ? 'true' : 'false'; ?>"><?php echo $sgLabel; ?></button>
          <?php endforeach; ?>
        </div>
        <button type="button" data-more-filters aria-controls="supply-filters" aria-expanded="false"><?php echo sg_icon('sliders-h'); ?><span>搜索筛选</span></button>
        <div id="supply-filters">
          <label class="sg-supply-search"><?php echo sg_icon('search'); ?><input type="search" data-find aria-label="搜索资源" placeholder="搜索平台或用途"></label>
          <div class="sg-supply-options">
            <?php foreach ($sgTags as $sgTag) : ?>
            <label><input type="checkbox" value="<?php echo $sgTag; ?>" data-tag><?php echo $sgTag; ?></label>
            <?php endforeach; ?>
            <label><input type="checkbox" data-saved>仅看收藏</label>
          </div>
        </div>
        <span data-count role="status"></span>
        <button type="button" data-compare aria-pressed="false" aria-controls="supply-offers">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 4v16"/></svg>对比额度
        </button>
      </div>
      <div class="sg-supply-grid" id="supply-offers">
        <?php foreach ($sgResources as $sgOffer) : ?>
        <article class="sg-supply-offer" data-offer="<?php echo sg_e($sgOffer['id']); ?>" data-groups="<?php echo implode(' ', $sgOffer['groups']) . ($sgOffer['featured'] ? ' featured' : ''); ?>" data-tags="<?php echo implode(' ', $sgOffer['tags']); ?>"<?php if ($sgOffer['end']) echo ' data-until="' . $sgOffer['end'] . '"' . ($sgOffer['end'] < $sgToday ? ' hidden' : ''); ?>>
          <header>
            <span class="sg-supply-icon"><?php echo sg_icon($sgGroupIcons[$sgOffer['groups'][0]]); ?></span>
            <h2><?php echo sg_e($sgOffer['name']); ?></h2>
            <button type="button" data-save data-enhance hidden aria-pressed="false" aria-label="收藏 <?php echo sg_e($sgOffer['name']); ?>"><?php echo sg_icon('bookmark'); ?></button>
          </header>
          <p class="sg-supply-quota"><strong><?php echo sg_e($sgOffer['quota']); ?></strong> <?php echo sg_e($sgOffer['unit']); ?></p>
          <div class="sg-supply-desc">
            <p><?php echo sg_e($sgOffer['note']); ?></p>
            <?php if ($sgOffer['end']) : ?><p class="sg-supply-warning">领取截止 <time><?php echo $sgOffer['end']; ?></time></p><?php endif; ?>
            <?php if ($sgOffer['warning']) : ?><p class="sg-supply-warning"><?php echo sg_e($sgOffer['warning']); ?></p><?php endif; ?>
            <div class="sg-supply-meta"><?php echo implode(' · ', $sgOffer['tags']); ?></div>
          </div>
          <div class="sg-supply-actions">
            <details>
              <summary>使用条件 <?php echo sg_icon('chevron-down'); ?></summary>
              <div class="sg-supply-rule">
                <?php if ($sgOffer['detail']) : ?><p><?php echo sg_e($sgOffer['detail']); ?></p><?php endif; ?>
                <?php if ($sgOffer['review']) : ?><p><b>博主手记</b>　<?php echo sg_e($sgOffer['review']); ?></p><?php endif; ?>
                <?php foreach (['base' => '接口地址', 'model' => '模型 ID'] as $sgKey => $sgLabel) : if (!$sgOffer[$sgKey]) continue; ?>
                <div class="sg-supply-copy"><code><?php echo sg_e($sgOffer[$sgKey]); ?></code><button data-copy data-enhance hidden type="button"><?php echo sg_icon('copy'); ?>复制<?php echo $sgLabel; ?></button></div>
                <?php endforeach; ?>
                <div class="sg-supply-source">
                  <span><?php echo $sgOffer['checked'] ? $sgOffer['checked'] . ' 核对' : '待核对'; ?></span>
                  <?php if ($sgOffer['guide']) : ?><a href="<?php echo sg_e($sgOffer['guide']); ?>" target="_blank" rel="noopener noreferrer">查看说明 <?php echo sg_icon('arrow-up-right'); ?></a><?php endif; ?>
                </div>
              </div>
            </details>
            <a href="<?php echo sg_e($sgOffer['url']); ?>" aria-label="前往 <?php echo sg_e($sgOffer['name']); ?> 官网" target="_blank" rel="noopener noreferrer">前往官网 <?php echo sg_icon('arrow-up-right'); ?></a>
          </div>
        </article>
        <?php endforeach; ?>
      </div>
      <div class="sg-supply-message" data-empty hidden>没有符合条件的资源。<button type="button" data-clear>清除筛选</button></div>
      <?php else : ?><p class="sg-supply-message">暂无资源，稍后再来看看。</p><?php endif; ?>
    </section>
    <?php require SG_ROOT . '/partials/free-ai-tools.php'; ?>
    <p class="sg-supply-foot">额度、价格及适用地区以官方页面为准。使用前请核对计费和隐私设置。</p>
  </div>
</main>
<?php $this->need('footer.php'); ?>
