<?php
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

// 仅在后台表单渲染时输出。资源不可用时让 Typecho 继续显示完整表单。
?>
<p class="description sg-settings-status"<?php if ($sgBuildReady) echo ' data-ready'; ?>><?php echo $sgBuildState; ?></p>
<?php if ($sgSettingsReady) : ?>
<?php echo sg_asset('src/scripts/admin.ts'); ?>
<div id="sg-settings" hidden>
  <?php foreach (['home', 'image', 'user', 'calendar', 'sparkles', 'music', 'sliders-h', 'arrow-up-right'] as $icon) : ?>
    <template data-icon="<?php echo $icon; ?>"><?php echo sg_icon($icon, 'icon'); ?></template>
  <?php endforeach; ?>
  <div class="bar">
    <div class="row brand">
      <img width="33" height="33" alt="" src="<?php echo sg_e(sg_theme_url('dist/favicon.svg')); ?>">
      <span class="wordmark">Soraglass</span><small>主题设置</small>
    </div>
    <div class="search">
      <div class="row query">
        <?php echo sg_icon('search', 'icon'); ?>
        <input id="sg-search" role="combobox" autocomplete="off" aria-expanded="false" aria-controls="sg-matches"
               aria-autocomplete="list" aria-label="查找全部主题设置" placeholder="搜索主题设置">
        <button type="button" class="square" id="sg-clearSearch" aria-label="清空搜索" hidden><?php echo sg_icon('close', 'icon'); ?></button>
        <kbd id="sg-shortcut">Ctrl K</kbd>
      </div>
      <div id="sg-searchPop" hidden>
        <div class="search-caption" id="sg-searchCaption" role="status"></div>
        <div id="sg-matches" role="listbox" aria-label="设置搜索结果"></div>
        <div class="search-foot">↑ ↓ 选择　 Enter 跳转到设置　 Esc 关闭</div>
      </div>
    </div>
    <div class="row save">
      <button type="button" id="sg-changes" aria-haspopup="dialog" hidden></button>
    </div>
  </div>
  <div class="shell">
    <aside class="rail">
      <div class="row spread mobile"><h2>设置分类</h2><button type="button" class="square" data-close aria-label="关闭分类"><?php echo sg_icon('close', 'icon'); ?></button></div>
      <nav class="directory" aria-label="主题设置分类"></nav>
      <div class="art"></div>
    </aside>
    <div class="workspace">
      <section class="editor" aria-labelledby="sg-heading">
        <div class="row spread title-line">
          <div class="row">
            <button type="button" id="sg-menu" class="mobile square" aria-label="打开设置分类" aria-haspopup="dialog"><?php echo sg_icon('sliders-h', 'icon'); ?></button>
            <h2 id="sg-heading"></h2>
          </div>
          <button type="button" class="row map-trigger mobile" aria-haspopup="dialog"><?php echo sg_icon('map-pin', 'icon'); ?> 在首页找</button>
        </div>
        <nav class="tabs" aria-label="分类下的设置"></nav>
        <div id="sg-fields"></div>
        <div class="links"></div>
      </section>
      <aside class="map" aria-label="按首页区域查找设置">
        <div class="map-head row spread">
          <h2 class="row"><?php echo sg_icon('map-pin', 'icon'); ?> 在首页找</h2>
          <div class="row">
            <div class="segment" aria-label="首页示意图昼夜模式">
              <button type="button" id="sg-day" aria-pressed="true" aria-label="日间示意图"><?php echo sg_icon('sun', 'icon'); ?></button>
              <button type="button" id="sg-night" aria-pressed="false" aria-label="夜间示意图"><?php echo sg_icon('moon', 'icon'); ?></button>
            </div>
            <button type="button" class="square close mobile" data-close aria-label="关闭首页示意图"><?php echo sg_icon('close', 'icon'); ?></button>
          </div>
        </div>
        <div class="model" data-title="<?php echo sg_e(sg_options()->title ?? ''); ?>" data-description="<?php echo sg_e(sg_options()->description ?? ''); ?>">
          <div class="hero">
            <button type="button" class="background" data-jump="sgBgLight" aria-label="设置日间壁纸">
              <img alt="" src="<?php echo sg_e(sg_theme_url('dist/img/season-clouds.webp')); ?>" data-night="<?php echo sg_e(sg_theme_url('screenshot.png')); ?>">
              <span>换壁纸</span>
            </button>
            <button type="button" class="mini-nav" data-jump="sgNavTitle"><b></b><span>首页　归档　岁轮　<?php echo sg_icon('search', 'icon'); ?></span></button>
            <button type="button" class="hero-title truncate" data-jump="sgFrontTitle"></button>
            <button type="button" class="hero-type truncate" data-jump="sgFrontTyping"></button>
            <button type="button" class="social" data-jump="sgSocial" aria-label="设置社交链接">
              <?php echo sg_icon('rss', 'icon'), sg_icon('github', 'icon'), sg_icon('mail', 'icon'); ?>
            </button>
          </div>
          <div class="mini-body">
            <div class="mini-column">
              <button type="button" class="mini-cover" data-jump="sgDefaultCover"><span class="cover-art"></span><span class="cover-name">文章封面<i></i></span></button>
              <button type="button" class="mini-album" data-jump="sgPosterMode">宽幅卡</button>
              <button type="button" class="mini-daily" data-jump="sgAiTopicMode"><?php echo sg_icon('sparkles', 'icon'); ?> AI 日报<i></i></button>
            </div>
            <div class="mini-column">
              <button type="button" class="mini-author" data-jump="sgAvatarUrl">
                <img width="40" height="40" alt="" src="<?php echo sg_e(sg_theme_url('dist/img/avatar.svg')); ?>">
                <span class="truncate"></span><small class="truncate"></small>
              </button>
              <button type="button" class="mini-side" data-jump="sgPlaylist"><?php echo sg_icon('music', 'icon'); ?> 音乐盒</button>
              <button type="button" class="mini-side" data-jump="sgCalendarDetail"><?php echo sg_icon('calendar', 'icon'); ?> 日历</button>
              <button type="button" class="mini-side" data-jump="sgWeather"><?php echo sg_icon('sun', 'icon'); ?> 天气</button>
            </div>
          </div>
          <div class="mini-foot">
            <button type="button" data-jump="sgIcp">页脚备案</button>
            <button type="button" data-jump="sgAiChat" class="row"><?php echo sg_icon('message', 'icon'); ?> AI 助手</button>
          </div>
        </div>
        <p class="quiet map-hint">点击示意图中的文字、图片或卡片，直接定位设置</p>
      </aside>
    </div>
  </div>
  <dialog id="sg-sheet"></dialog>
  <dialog id="sg-review" aria-labelledby="sg-reviewTitle">
    <div class="row spread">
      <h2 id="sg-reviewTitle">待保存的修改</h2>
      <button type="button" class="square" aria-label="关闭修改清单" data-close><?php echo sg_icon('close', 'icon'); ?></button>
    </div>
    <div id="sg-listChanges"></div>
    <button type="button" class="primary" id="sg-saveAll">保存全部修改</button>
  </dialog>
</div>
<?php endif; ?>
