<?php
/**
 * 关于
 * @package custom
 */
if (!defined('__TYPECHO_ROOT_DIR__')) exit;

if (!defined('SG_ROOT')) {
    require_once __DIR__ . '/functions.php';
}
$this->need('header.php');

$sgAuthor = sg_opt('sgAuthorName', '博主');
$sgAvatar = sg_media(sg_opt('sgAvatarUrl', ''), sg_theme_url('dist/img/avatar.svg'));
$sgBanner = sg_media(sg_field($this, 'cover', sg_opt('sgDefaultCover', '')), sg_theme_url('dist/img/about-intro.jpg'));
$sgWorkCover = sg_media(sg_field($this, 'aboutWorkCover', sg_opt('sgAboutWorkCover', '')), sg_theme_url('dist/img/about-work.jpg'));
$sgLifeCover = sg_media(sg_field($this, 'aboutLifeCover', sg_opt('sgAboutLifeCover', '')), sg_theme_url('dist/img/about-life.jpg'));
$sgHome = rtrim((string) $this->options->siteUrl, '/') . '/';
$sgEyebrow = sg_field($this, 'subtitle', "你好，我是 {$sgAuthor}。");
$sgAboutSignature = trim(sg_field($this, 'aboutSignature', sg_opt('sgAboutSignature', '')));
$sgAboutMotto = trim(sg_field($this, 'aboutMotto', ''));
$sgAboutBody = trim((string) $this->content);
$sgAboutStatus = [];
foreach (preg_split('/[\r\n,，|｜]+/u', sg_field($this, 'aboutStatus', sg_opt('sgAboutStatus', ''))) ?: [] as $sgStatusItem) {
    $sgStatusItem = trim($sgStatusItem);
    if ($sgStatusItem !== '') $sgAboutStatus[] = $sgStatusItem;
    if (count($sgAboutStatus) === 4) break;
}

$sgAboutSocial = array_values(array_filter(sg_json('sgSocial', 'social', []), static function ($sgItem): bool {
    return is_array($sgItem) && trim((string) sg_value($sgItem, 'url', '')) !== '';
}));
$sgAboutContact = trim(sg_field($this, 'aboutContact', sg_opt('sgAboutContact', '')));
$sgAboutHasContact = $sgAboutContact !== '' || $sgAboutSocial !== [];
$sgProjectsUrl = sg_page_exists('projects') ? sg_page_url('projects') : '';
$sgAboutProjects = $sgProjectsUrl !== '' ? array_slice(array_values(array_filter(
    sg_projects_for_page(null, sg_page_raw_text_by_slug('projects')),
    static fn ($sgProject): bool => trim(sg_value($sgProject, 'name', '')) !== ''
)), 0, 3) : [];
$sgAboutDoing = trim(sg_field($this, 'aboutDoing', sg_opt('sgAboutDoing', '')));
$sgAboutTools = trim(sg_field($this, 'aboutTools', ''));
$sgAboutLife = array_values(array_filter([
    ['label' => '喜欢的事', 'text' => trim(sg_field($this, 'aboutLikes', sg_opt('sgAboutLikes', '')))],
    ['label' => '当前坐标', 'text' => trim(sg_field($this, 'aboutPlace', ''))],
    ['label' => '正在读', 'text' => trim(sg_field($this, 'aboutReading', ''))],
    ['label' => '在听', 'text' => trim(sg_field($this, 'aboutListening', ''))],
], static fn (array $sgFact): bool => $sgFact['text'] !== ''));
$sgAboutPlace = trim(sg_field($this, 'aboutPlace', ''));
$sgHeat = sg_post_heatmap();
$sgFeed = sg_activity_feed(12);
$sgContrib = array_sum($sgHeat);
$sgToday = strtotime(date('Y-m-d'));
$sgStart = strtotime('-' . (364 + (int) date('w')) . ' days', $sgToday);
$sgWeeks = [];
$sgWeek = [];
for ($sgDay = $sgStart; $sgDay <= $sgToday; $sgDay = strtotime('+1 day', $sgDay)) {
    $sgWeek[] = $sgDay;
    if (count($sgWeek) === 7) {
        $sgWeeks[] = $sgWeek;
        $sgWeek = [];
    }
}
if ($sgWeek) $sgWeeks[] = array_pad($sgWeek, 7, null);
?>
<main id="sg-main" tabindex="-1" class="sg-main sg-about-room" data-sg-page="about" data-sg-about-room>
  <div class="sg-about-room-width">
    <header class="sg-about-room-masthead">
      <a class="sg-about-room-author" href="<?php echo sg_e($sgHome); ?>">
        <img src="<?php echo sg_e($sgAvatar); ?>" alt="" width="36" height="36">
        <span><?php echo sg_e($sgAuthor); ?></span>
      </a>
      <div class="sg-about-room-toplinks">
        <?php if ($sgAboutPlace !== '') : ?><span><?php echo sg_e($sgAboutPlace); ?></span><?php endif; ?>
        <a href="<?php echo sg_e($sgHome); ?>">返回首页</a>
      </div>
    </header>

    <section class="sg-about-room-scene" id="sg-about-panel-about" data-sg-about-panel="about" aria-labelledby="sg-about-heading-about">
      <header class="sg-about-room-heading">
        <p class="sg-about-room-eyebrow"><?php echo sg_e($sgEyebrow); ?></p>
        <h1 id="sg-about-heading-about"><?php echo nl2br(sg_e($sgAboutSignature !== '' ? $sgAboutSignature : (string) $this->title)); ?></h1>
      </header>
      <figure class="sg-about-room-visual">
        <img src="<?php echo sg_e($sgBanner); ?>" alt="<?php echo sg_e($sgAuthor); ?>的个人封面" width="1000" height="1250" decoding="async" fetchpriority="high">
        <figcaption><span><?php echo sg_e((string) $this->title); ?></span><span>认识我</span></figcaption>
      </figure>
      <div class="sg-about-room-body">
        <div class="sg-prose sg-about-room-prose" data-sg-article id="about-profile">
          <?php $this->content(); ?>
          <?php if ($sgAboutBody === '') : ?><p>欢迎来到我的个人空间。</p><?php endif; ?>
        </div>
        <?php if ($sgAboutMotto !== '') : ?><blockquote class="sg-about-room-motto"><?php echo nl2br(sg_e($sgAboutMotto)); ?></blockquote><?php endif; ?>
        <?php if ($sgAboutStatus) : ?>
        <ul class="sg-about-room-status" aria-label="当前状态"><?php foreach ($sgAboutStatus as $sgStatusItem) : ?><li><?php echo sg_e($sgStatusItem); ?></li><?php endforeach; ?></ul>
        <?php endif; ?>
        <dl class="sg-about-room-facts">
          <div><dt>过去一年文章</dt><dd><?php echo (int) $sgContrib; ?> 篇</dd></div>
          <?php if ($sgAboutProjects) : ?><div><dt>精选项目</dt><dd><?php echo count($sgAboutProjects); ?> 个</dd></div><?php endif; ?>
          <?php if ($sgAboutSocial) : ?><div><dt>公开链接</dt><dd><?php echo count($sgAboutSocial); ?> 个</dd></div><?php endif; ?>
        </dl>
        <?php if ($sgAboutHasContact) : ?><button class="sg-about-room-link" type="button" data-sg-about-contact-open hidden>来打个招呼 <?php echo sg_icon_color('mail'); ?></button><?php endif; ?>
      </div>
    </section>

    <section class="sg-about-room-scene" id="sg-about-panel-work" data-sg-about-panel="work" aria-labelledby="sg-about-heading-work">
      <header class="sg-about-room-heading">
        <p class="sg-about-room-eyebrow">正在做与想要做的事</p>
        <h2 id="sg-about-heading-work">创作中</h2>
      </header>
      <figure class="sg-about-room-visual">
        <img src="<?php echo sg_e($sgWorkCover); ?>" alt="创作中的一角" width="1000" height="1250" decoding="async" loading="lazy">
        <figcaption><span><?php echo sg_e($sgAuthor); ?>的创作记录</span><span>创作中</span></figcaption>
      </figure>
      <div class="sg-about-room-body">
        <?php if ($sgAboutDoing !== '') : ?><p class="sg-about-room-intro"><?php echo nl2br(sg_e($sgAboutDoing)); ?></p><?php endif; ?>
        <?php if ($sgAboutTools !== '') : ?><p class="sg-about-room-tools"><span>常用工具</span><?php echo nl2br(sg_e($sgAboutTools)); ?></p><?php endif; ?>
        <?php if ($sgAboutProjects) : ?>
        <div class="sg-about-room-projects" id="about-projects">
          <?php foreach ($sgAboutProjects as $sgProjectIndex => $sgProject) : ?>
          <?php
            $sgProjectName = trim(sg_value($sgProject, 'name', ''));
            $sgProjectDesc = sg_value($sgProject, 'description', sg_value($sgProject, 'note', ''));
            // sg_value already escapes text and attributes once.
            $sgProjectHref = sg_value($sgProject, 'githubUrl', '');
            if ($sgProjectHref === '') $sgProjectHref = sg_value($sgProject, 'url', '');
            if ($sgProjectHref === '') $sgProjectHref = sg_e($sgProjectsUrl);
            $sgProjectBlank = preg_match('~^https?://~i', $sgProjectHref) === 1;
          ?>
          <details class="sg-about-room-project"<?php echo $sgProjectIndex === 0 ? ' open' : ''; ?>>
            <summary><?php echo $sgProjectName; ?></summary>
            <?php if ($sgProjectDesc !== '') : ?><p><?php echo $sgProjectDesc; ?></p><?php endif; ?>
            <a href="<?php echo $sgProjectHref; ?>"<?php echo $sgProjectBlank ? ' target="_blank" rel="noopener noreferrer"' : ''; ?>>查看项目 <?php echo sg_icon_color('arrow-up-right'); ?></a>
          </details>
          <?php endforeach; ?>
        </div>
        <?php endif; ?>
        <?php if ($sgProjectsUrl !== '') : ?><a class="sg-about-room-link" href="<?php echo sg_e($sgProjectsUrl); ?>">全部项目 <?php echo sg_icon_color('arrow-up-right'); ?></a><?php endif; ?>

        <section class="sg-about-room-activity" id="about-activity" aria-labelledby="sg-about-activity-title">
          <div class="sg-about-room-sectionhead"><h3 id="sg-about-activity-title">创作轨迹</h3><?php if (sg_page_exists('archives')) : ?><a href="<?php echo sg_e(sg_page_url('archives')); ?>">查看归档</a><?php endif; ?></div>
          <section class="sg-heat" aria-label="近一年文章热力图">
            <h4 class="sg-heat-title"><span class="sg-heat-count"><?php echo (int) $sgContrib; ?></span> 篇文章 <span>近一年</span></h4>
            <?php include __DIR__ . '/partials/components/heatmap-grid.php'; ?>
          </section>
          <?php if ($sgFeed) : ?>
          <ol class="sg-about-room-feed" aria-label="最近更新">
            <?php foreach ($sgFeed as $sgItem) : ?>
            <?php $sgKind = (string) ($sgItem['kind'] ?? '文章'); ?>
            <li><a href="<?php echo sg_e($sgItem['url']); ?>"><time datetime="<?php echo sg_e($sgItem['date']); ?>"><?php echo sg_e($sgItem['date']); ?></time><span><small><?php echo sg_e(($sgItem['action'] ?? '更新了') . ' ' . $sgKind); ?></small><?php echo sg_e(($sgItem['title'] ?? '') !== '' ? $sgItem['title'] : '一则生活碎语'); ?></span></a></li>
            <?php endforeach; ?>
          </ol>
          <?php else : ?><p class="sg-about-room-empty">这里会留下文章与碎语的更新记录。</p><?php endif; ?>
        </section>
      </div>
    </section>

    <section class="sg-about-room-scene" id="sg-about-panel-life" data-sg-about-panel="life" aria-labelledby="sg-about-heading-life">
      <header class="sg-about-room-heading">
        <p class="sg-about-room-eyebrow">屏幕之外的一些片刻</p>
        <h2 id="sg-about-heading-life">生活里</h2>
      </header>
      <figure class="sg-about-room-visual">
        <img src="<?php echo sg_e($sgLifeCover); ?>" alt="生活里的风景" width="1000" height="1250" decoding="async" loading="lazy">
        <figcaption><span><?php echo sg_e($sgAuthor); ?>的日常片段</span><span>生活里</span></figcaption>
      </figure>
      <div class="sg-about-room-body">
        <?php if ($sgAboutLife) : ?>
        <dl class="sg-about-room-life" id="about-facts">
          <?php foreach ($sgAboutLife as $sgFact) : ?><div><dt><?php echo sg_e($sgFact['label']); ?></dt><dd><?php echo nl2br(sg_e($sgFact['text'])); ?></dd></div><?php endforeach; ?>
        </dl>
        <?php else : ?><p class="sg-about-room-empty">生活里的片段，还在慢慢收集。</p><?php endif; ?>
        <?php if ($sgAboutHasContact) : ?><button class="sg-about-room-link" type="button" data-sg-about-contact-open hidden>保持联系 <?php echo sg_icon_color('mail'); ?></button><?php endif; ?>
      </div>
    </section>

    <?php if ($sgAboutHasContact) : ?>
    <section class="sg-about-room-contact-content" data-sg-about-contact-content aria-labelledby="sg-about-contact-title">
      <h2 id="sg-about-contact-title">保持联系</h2>
      <?php if ($sgAboutContact !== '') : ?><p><?php echo nl2br(sg_e($sgAboutContact)); ?></p><?php endif; ?>
      <?php if ($sgAboutSocial) : ?>
      <div class="sg-about-room-social">
        <?php foreach ($sgAboutSocial as $sgSocialItem) : ?>
        <a href="<?php echo sg_value($sgSocialItem, 'url', ''); ?>" target="_blank" rel="noopener noreferrer"><?php echo sg_social_svg(sg_social_icon($sgSocialItem)); ?><span><?php echo sg_value($sgSocialItem, 'name', '链接'); ?></span></a>
        <?php endforeach; ?>
      </div>
      <?php endif; ?>
      <button class="sg-about-room-close" type="button" data-sg-about-contact-close hidden>关闭</button>
    </section>
    <dialog class="sg-about-room-dialog" id="sg-about-contact" data-sg-about-contact aria-labelledby="sg-about-contact-title"></dialog>
    <?php endif; ?>
    <footer class="sg-about-room-foot"><span><?php echo sg_e($sgAuthor); ?>的个人空间</span><a href="https://unsplash.com/" target="_blank" rel="noopener noreferrer">内置照片来自 Unsplash</a></footer>
  </div>
  <nav class="sg-about-room-nav" data-sg-about-tabs aria-label="关于页章节" hidden>
    <div class="sg-about-room-width sg-about-room-tabs">
      <button type="button" id="sg-about-tab-about" data-sg-about-tab="about" aria-controls="sg-about-panel-about"><span>认识我</span><small>在这里，先打个招呼</small></button>
      <button type="button" id="sg-about-tab-work" data-sg-about-tab="work" aria-controls="sg-about-panel-work"><span>创作中</span><small>正在做与想要做的事</small></button>
      <button type="button" id="sg-about-tab-life" data-sg-about-tab="life" aria-controls="sg-about-panel-life"><span>生活里</span><small>屏幕之外的一些片刻</small></button>
    </div>
  </nav>
</main>
<?php $this->need('footer.php'); ?>
