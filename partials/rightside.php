<?php
/**
 * 右侧悬浮按钮组 + 顶部胶囊加载条（对齐 Fomalhaut #rightside 与 pace 效果）。
 * 第一百二十三轮：AI 助手入口放在本组最上方（原注释「AI 助手不加」作废）——
 *   助手面板挂在 footer.php，与按钮组同在 #sg-main 之外，PJAX 换页保留对话。
 * DOM 挂点：[data-sg-pace] [data-sg-rightside] [data-sg-rightside-config]
 *           [data-sg-go-up] [data-sg-go-up-percent] [data-sg-go-down] [data-sg-assistant-open]
 * 昼夜 / 阅读模式按钮复用 core.ts 的 data-sg-theme-toggle / data-sg-readmode-toggle 挂点。
 * 2026-11-21：原左下角音乐馆圆钮（partials/toolbox.php）并入这里展开组的第一项。
 * 2026-12-22：昼夜按钮下方加「配色」按钮与浮层（palette.ts），选项来自 sg_palettes()。
 *
 * 找「音乐」独立页的 permalink；找不到就不渲染这个按钮（与旧 toolbox.php 同逻辑）。 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

$sgMusicHref = '';
try {
    $this->widget('Widget_Contents_Page_List')->to($sgMusicPages);
    while ($sgMusicPages->next()) {
        if ((string) $sgMusicPages->slug === 'music') {
            $sgMusicHref = (string) $sgMusicPages->permalink;
            break;
        }
    }
} catch (\Throwable $e) {
    $sgMusicHref = '';
}
?>
<div class="sg-pace" data-sg-pace aria-hidden="true"><span class="sg-pace-progress"></span></div>
<div class="sg-rightside" data-sg-rightside>
  <?php /* 未配 Key 或后台关闭时不渲染整枚按钮，页面上不留空位 */ ?>
  <?php if (sg_assistant_enabled()) : ?>
  <button class="sg-rightside-btn sg-rightside-ai" type="button" data-sg-assistant-open
    aria-label="AI 助手" aria-haspopup="dialog" aria-controls="sg-assistant">
    AI
  </button>
  <?php endif; ?>
  <div class="sg-rightside-hidden" id="sg-rightside-hidden" data-sg-rightside-hidden>
    <?php if ($sgMusicHref !== '') : ?>
    <a class="sg-rightside-btn" data-sg-music-entry href="<?php echo sg_e($sgMusicHref); ?>" aria-label="音乐馆" title="音乐馆">
      <?php echo sg_icon('music'); ?>
    </a>
    <?php endif; ?>
    <button class="sg-rightside-btn" type="button" data-sg-theme-toggle aria-label="切换昼夜模式">
      <?php echo sg_icon('sun', 'sg-i-sun'); ?>
      <?php echo sg_icon('moon', 'sg-i-moon'); ?>
    </button>
    <div class="sg-palette" data-sg-palette-picker>
      <button class="sg-rightside-btn" type="button" data-sg-palette-toggle aria-label="选择配色" title="配色" aria-expanded="false" aria-controls="sg-palette-panel">
        <?php echo sg_icon('palette'); ?>
      </button>
      <div class="sg-palette-panel" id="sg-palette-panel" data-sg-palette-panel role="group" aria-label="主题配色" hidden>
        <p class="sg-palette-title" aria-hidden="true">配色</p>
        <div class="sg-palette-grid">
          <?php foreach (sg_palettes() as $sgPaletteKey => $sgPaletteName) : ?>
          <button class="sg-palette-option" type="button" data-sg-palette-option="<?php echo sg_e($sgPaletteKey); ?>" aria-pressed="false">
            <span class="sg-palette-swatch" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="sg-palette-name"><?php echo sg_e($sgPaletteName); ?></span>
          </button>
          <?php endforeach; ?>
        </div>
      </div>
    </div>
    <?php if (sg_is_reading_page($this)) : ?>
    <button class="sg-rightside-btn" type="button" data-sg-readmode-toggle aria-label="切换阅读模式" aria-pressed="false">
      <?php echo sg_icon('book-open'); ?>
    </button>
    <?php endif; ?>
    <button class="sg-rightside-btn sg-rightside-down" type="button" data-sg-go-down aria-label="直达底部">
      <?php echo sg_icon('arrow-down'); ?>
    </button>
  </div>
  <button class="sg-rightside-btn" type="button" data-sg-rightside-config aria-label="展开设置" aria-expanded="false" aria-controls="sg-rightside-hidden">
    <?php echo sg_icon('settings'); ?>
  </button>
  <button class="sg-rightside-btn sg-go-up" type="button" data-sg-go-up aria-label="回到顶部">
    <?php echo sg_icon('arrow-up'); ?>
    <span class="sg-go-up-percent" data-sg-go-up-percent>0<span>%</span></span>
  </button>
  <button class="sg-rightside-btn sg-rightside-down" type="button" data-sg-go-down aria-label="直达底部">
    <?php echo sg_icon('arrow-down'); ?>
  </button>
</div>
