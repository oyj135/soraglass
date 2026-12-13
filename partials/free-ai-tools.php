<?php if (!defined('__TYPECHO_ROOT_DIR__')) exit; ?>
<section id="supply-radar" aria-label="额度雷达">
  <h2>近期动态</h2>
  <?php foreach (['current' => '活动与公告', 'history' => '历史记录'] as $sgEventGroup => $sgHeading) : ?>
  <div data-events="<?php echo $sgEventGroup; ?>">
    <?php if ($sgEventGroup === 'history') : ?><h3><?php echo $sgHeading; ?></h3><?php endif; ?>
    <?php $sgHasEvent = false; foreach ($sgEvents as $sgEvent) :
        if (($sgEvent['state'] === 'past') !== ($sgEventGroup === 'history')) continue;
        $sgHasEvent = true;
    ?>
    <article class="sg-supply-event" data-start="<?php echo $sgEvent['date']; ?>" data-end="<?php echo $sgEvent['end']; ?>">
      <div><b><?php echo ['active' => '进行中', 'upcoming' => '即将开始', 'past' => '已归档'][$sgEvent['state']]; ?></b>
        <span><time><?php echo $sgEvent['date']; ?></time><?php if ($sgEvent['end']) : ?> 至 <time><?php echo $sgEvent['end']; ?></time><?php endif; ?></span></div>
      <div><a href="<?php echo sg_e($sgEvent['url']); ?>" target="_blank" rel="noopener noreferrer"><?php echo sg_e($sgEvent['name']); ?> <?php echo sg_icon('arrow-up-right'); ?></a>
        <p><?php echo sg_e($sgEvent['note']); ?></p></div>
    </article>
    <?php endforeach; ?>
    <p data-no-events <?php if ($sgHasEvent) echo 'hidden'; ?>><?php echo $sgEventGroup === 'history' ? '暂无历史记录。' : '暂无进行中或即将开始的活动。'; ?></p>
  </div>
  <?php endforeach; ?>
  <h3>额度怎么恢复？</h3>
  <p>页头倒计时只显示统一重置的额度。按首次使用时间或账单日滚动的额度，请登录对应平台查询。活动日期仅供参考，截止时刻以官方公告为准。</p>
  <div class="sg-supply-links">
    <?php foreach ($sgPlans as $sgOffer) : ?>
    <a href="<?php echo sg_e($sgOffer['guide'] ?: $sgOffer['url']); ?>" target="_blank" rel="noopener noreferrer"><?php echo sg_e($sgOffer['plan']['name']); ?> <?php echo sg_icon('arrow-up-right'); ?></a>
    <?php endforeach; ?>
  </div>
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
        <td data-label="免费入口"><?php echo $sgOffer['planOnly'] ? '此项仅列付费方案' : sg_e($sgOffer['quota'] . ' ' . $sgOffer['unit']); ?></td>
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
