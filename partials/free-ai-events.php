<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;
$sgGroupItems = $sgEventLists[$sgEventGroup];
$sgOptional = in_array($sgEventGroup, ['paid', 'updates'], true);
?>
<div data-events="<?php echo $sgEventGroup; ?>"<?php if (!$sgGroupItems && $sgOptional) echo ' hidden'; ?>>
  <h3><?php echo $sgHeading; ?></h3>
  <?php foreach ($sgGroupItems as $sgEvent) : ?>
  <article class="sg-supply-event" data-start="<?php echo $sgEvent['date']; ?>" data-end="<?php echo $sgEvent['end']; ?>" data-event-group="<?php echo $sgEvent['group']; ?>">
    <div>
      <b><?php echo ['active' => '进行中', 'upcoming' => '即将开始', 'past' => '已归档'][$sgEvent['state']]; ?></b>
      <span>
        <?php if ($sgEvent['date']) : ?><time><?php echo $sgEvent['date']; ?></time><?php endif; ?>
        <?php if ($sgEvent['end']) : ?><?php echo $sgEvent['date'] ? ' 至 ' : '领取截止 '; ?><time><?php echo $sgEvent['end']; ?></time><?php endif; ?>
      </span>
    </div>
    <div>
      <a href="<?php echo sg_e($sgEvent['url']); ?>" target="_blank" rel="noopener noreferrer"><?php echo sg_e($sgEvent['name']); ?> <?php echo sg_icon('arrow-up-right'); ?></a>
      <p><?php echo sg_e($sgEvent['note']); ?></p>
    </div>
  </article>
  <?php endforeach; ?>
  <?php if (!$sgOptional) : ?>
  <p data-no-events <?php if ($sgGroupItems) echo 'hidden'; ?>><?php echo $sgEventGroup === 'history' ? '暂无历史记录。' : '暂无进行中或即将开始的免费活动。'; ?></p>
  <?php endif; ?>
</div>
