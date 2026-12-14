<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;
$sgEventLists = ['current' => [], 'updates' => [], 'paid' => [], 'history' => []];
foreach ($sgEvents as $sgEvent) {
    $sgEvent['group'] = match ($sgEvent['paid']) { true => 'paid', false => 'current', null => 'updates' };
    $sgEventLists[$sgEvent['state'] === 'past' ? 'history' : $sgEvent['group']][] = $sgEvent;
}
?>
<section id="supply-radar" aria-labelledby="supply-radar-title">
  <h2 id="supply-radar-title" tabindex="-1">官方额度重置与免费活动监控</h2>
  <p>下次重置按北京时间从近到远排列。点击平台名称查看规则，个人余额需登录官网查询。</p>
  <?php if ($sgClocks) : ?>
  <div class="sg-supply-schedule" data-schedule>
    <?php foreach (SG_SUPPLY_RESETS as $sgReset => $sgRule) : if (empty($sgClocks[$sgReset])) continue; ?>
    <article class="sg-supply-reset">
      <div><time data-reset-time></time><small><?php echo $sgRule; ?></small></div>
      <div class="sg-supply-links">
        <?php foreach ($sgClocks[$sgReset] as $sgOffer) : ?>
        <a data-platform href="<?php echo sg_e($sgOffer['guide'] ?: $sgOffer['url']); ?>" target="_blank" rel="noopener noreferrer"><?php echo sg_e($sgOffer['resetName'] ?: $sgOffer['name']); ?><?php echo sg_icon('arrow-up-right'); ?></a>
        <?php endforeach; ?>
      </div>
      <span class="sg-supply-remaining" role="timer" data-reset="<?php echo $sgReset; ?>"></span>
    </article>
    <?php endforeach; ?>
  </div>
  <?php endif; ?>
  <?php $sgEventGroup = 'current'; $sgHeading = '限时免费与预告'; require SG_ROOT . '/partials/free-ai-events.php'; ?>
  <div class="sg-supply-news">
    <h3>官方公告追踪</h3>
    <p>打开时查询近 90 天的额度、免费档和计费公告，每家最多 4 条，缓存 2 小时。活动资格请查看原文。</p>
    <div class="sg-supply-links">
      <a href="https://blog.github.com/changelog/?label=copilot" target="_blank" rel="noopener noreferrer">GitHub Copilot <?php echo sg_icon('arrow-up-right'); ?></a>
      <a href="https://developers.cloudflare.com/workers-ai/changelog/" target="_blank" rel="noopener noreferrer">Workers AI <?php echo sg_icon('arrow-up-right'); ?></a>
      <a href="https://developers.openai.com/codex/changelog/" target="_blank" rel="noopener noreferrer">OpenAI Codex <?php echo sg_icon('arrow-up-right'); ?></a>
    </div>
    <div class="sg-supply-source"><span data-news-status role="status"></span><button type="button" data-retry-news hidden>重新加载</button></div>
    <div data-news></div>
  </div>
  <?php foreach (['program' => ['按资格申请', $sgPrograms], 'cycle' => ['个人周期与其他额度', $sgCycles]] as $sgKind => [$sgTitle, $sgItems]) : if (!$sgItems) continue; ?>
  <details class="sg-supply-extra" data-list="<?php echo $sgKind; ?>">
    <summary><?php echo $sgTitle; ?> <small><?php echo count($sgItems); ?> 项</small><?php echo sg_icon('chevron-down'); ?></summary>
    <div>
      <?php foreach ($sgItems as $sgOffer) : ?>
      <article>
        <a href="<?php echo sg_e($sgOffer['guide'] ?: $sgOffer['url']); ?>" target="_blank" rel="noopener noreferrer"><?php echo sg_e($sgOffer['name']); ?> <?php echo sg_icon('arrow-up-right'); ?></a>
        <p><?php echo sg_e($sgKind === 'cycle' ? $sgOffer['cycle'] : $sgOffer['quota'] . ' ' . $sgOffer['unit'] . ' · ' . $sgOffer['note']); ?></p>
        <?php if ($sgOffer['warning']) : ?><p class="sg-supply-warning"><?php echo sg_e($sgOffer['warning']); ?></p><?php endif; ?>
      </article>
      <?php endforeach; ?>
    </div>
  </details>
  <?php endforeach; ?>
  <?php foreach (['updates' => '活动与政策公告', 'paid' => '付费优惠', 'history' => '历史记录'] as $sgEventGroup => $sgHeading) : ?>
    <?php require SG_ROOT . '/partials/free-ai-events.php'; ?>
  <?php endforeach; ?>
</section>
<section id="supply-plans" aria-label="套餐对比">
  <h2>编程套餐对比</h2>
  <?php if ($sgPlans) : ?>
  <p>按个人月付标价对照。不同平台的积分消耗规则不同，价格随地区和活动变化。</p>
  <div class="sg-supply-controls" role="group" aria-label="选择要对比的套餐" data-enhance hidden>
    <button type="button" data-all-plans aria-pressed="true">全部</button>
    <?php foreach ($sgPlans as $sgOffer) : ?>
    <button type="button" data-pick="<?php echo sg_e($sgOffer['id']); ?>" aria-pressed="false"><?php echo sg_e($sgOffer['plan']['name']); ?></button>
    <?php endforeach; ?>
  </div>
  <table class="sg-supply-table">
    <thead><tr><th>方案</th><th>月付</th><th>免费入口</th><th>订阅额度与恢复周期</th><th>工具与用途</th></tr></thead>
    <tbody>
    <?php foreach ($sgPlans as $sgOffer) : $sgPlan = $sgOffer['plan']; ?>
      <tr data-plan="<?php echo sg_e($sgOffer['id']); ?>">
        <th scope="row"><a href="<?php echo sg_e($sgOffer['url']); ?>" target="_blank" rel="noopener noreferrer"><?php echo sg_e($sgPlan['name']); ?> <?php echo sg_icon('arrow-up-right'); ?></a>
          <small><?php echo $sgOffer['checked'] ? $sgOffer['checked'] . ' 核对' : '待核对'; ?></small></th>
        <td data-label="月付"><strong><?php echo sg_e($sgPlan['price']); ?></strong></td>
        <td data-label="免费入口">
          <?php if ($sgOffer['planOnly']) : ?>此项仅列付费方案
          <?php elseif ($sgOffer['end']) : ?>
          <span data-claim="<?php echo $sgOffer['end']; ?>"<?php if ($sgOffer['end'] < $sgToday) echo ' hidden'; ?>><?php echo sg_e($sgOffer['quota'] . ' ' . $sgOffer['unit']); ?></span>
          <span<?php if ($sgOffer['end'] >= $sgToday) echo ' hidden'; ?>>领取已截止</span>
          <?php else : echo sg_e($sgOffer['quota'] . ' ' . $sgOffer['unit']); endif; ?>
        </td>
        <td data-label="用量与周期"><div><?php echo sg_e($sgPlan['limit']); ?><small><?php echo sg_e($sgPlan['cycle']); ?></small>
          <?php if ($sgOffer['guide']) : ?><a href="<?php echo sg_e($sgOffer['guide']); ?>" target="_blank" rel="noopener noreferrer">用量规则 <?php echo sg_icon('arrow-up-right'); ?></a><?php endif; ?></div></td>
        <td data-label="工具与用途"><div><?php echo sg_e($sgPlan['tools']); ?><small><?php echo sg_e($sgPlan['fit']); ?></small></div></td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table>
  <?php else : ?><p>还没有收录编程套餐。</p><?php endif; ?>
</section>
<section id="supply-models" aria-label="免费模型">
  <h2>OpenRouter 免费模型</h2>
  <p>仅列出明确标记为 <code>:free</code> 且公开价格为零的模型。免费调用仍有限频，使用前请查看 <a href="https://openrouter.ai/models?max_price=0" target="_blank" rel="noopener noreferrer">官方模型库 <?php echo sg_icon('arrow-up-right'); ?></a></p>
  <div class="sg-supply-options" data-model-filters hidden>
    <label class="sg-supply-search"><?php echo sg_icon('search'); ?><input type="search" data-model-find aria-label="搜索模型" placeholder="搜索名称或模型 ID"></label>
    <label><input type="checkbox" data-tools>支持工具调用</label>
    <label><input type="checkbox" data-vision>支持图片输入</label>
  </div>
  <div class="sg-supply-source"><span role="status" data-model-status></span><button type="button" data-retry hidden>重新加载</button></div>
  <div data-models></div>
  <template data-model-template>
    <article class="sg-supply-model">
      <div><h3></h3><code></code></div>
      <span data-context></span><span data-capabilities></span>
      <button type="button" data-copy><?php echo sg_icon('copy'); ?>复制 ID</button>
    </article>
  </template>
</section>
