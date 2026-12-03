<?php
/**
 * Shared calendar heatmap grid used by the About activity panel and the overview dashboard.
 * Inputs: $sgWeeks = week columns of Unix timestamps/null; $sgHeat = YYYY-MM-DD => count.
 */
if (!isset($sgWeeks, $sgHeat) || !is_array($sgWeeks) || !is_array($sgHeat)) return;
?>
<div class="sg-heat-scroll" data-sg-heat>
  <div class="sg-heat-inner">
    <div class="sg-heat-months" aria-hidden="true">
      <?php foreach ($sgWeeks as $sgWeekDays) : ?>
      <?php $sgFirst = is_array($sgWeekDays) ? ($sgWeekDays[0] ?? null) : null; ?>
      <span><?php echo ($sgFirst !== null && (int) date('j', $sgFirst) <= 7) ? date('n', $sgFirst) . '月' : ''; ?></span>
      <?php endforeach; ?>
    </div>
    <div class="sg-heat-body">
      <div class="sg-heat-weekdays" aria-hidden="true"><span></span><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span></div>
      <div class="sg-heat-grid" role="img" aria-label="按日统计的年度创作热力图">
        <?php foreach ($sgWeeks as $sgWeekDays) : ?>
          <?php foreach ($sgWeekDays as $sgTs) : ?>
            <?php if ($sgTs === null) : ?>
              <i class="sg-heat-cell is-blank" aria-hidden="true"></i>
            <?php else : ?>
              <?php
                $sgKey = date('Y-m-d', $sgTs);
                $sgNum = (int) ($sgHeat[$sgKey] ?? 0);
                $sgLevel = $sgNum === 0 ? 0 : ($sgNum === 1 ? 1 : ($sgNum === 2 ? 2 : ($sgNum === 3 ? 3 : 4)));
                $sgCellLabel = $sgKey . '：' . $sgNum . ' 篇';
              ?>
              <i class="sg-heat-cell" data-level="<?php echo $sgLevel; ?>" role="img" aria-label="<?php echo sg_e($sgCellLabel); ?>" title="<?php echo sg_e($sgCellLabel); ?>"></i>
            <?php endif; ?>
          <?php endforeach; ?>
        <?php endforeach; ?>
      </div>
    </div>
  </div>
</div>
<div class="sg-heat-legend" aria-hidden="true"><span>少</span><i class="sg-heat-cell" data-level="0"></i><i class="sg-heat-cell" data-level="1"></i><i class="sg-heat-cell" data-level="2"></i><i class="sg-heat-cell" data-level="3"></i><i class="sg-heat-cell" data-level="4"></i><span>多</span></div>
