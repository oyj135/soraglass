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
$sgSubtitle = trim(sg_field($this, 'subtitle', ''));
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
$sgAboutPlace = trim(sg_field($this, 'aboutPlace', ''));
$sgAboutLikes = trim(sg_field($this, 'aboutLikes', sg_opt('sgAboutLikes', '')));
$sgAboutLife = array_filter([
    ['label' => '正在读', 'icon' => 'book-open', 'text' => trim(sg_field($this, 'aboutReading', ''))],
    ['label' => '在听', 'icon' => 'music', 'text' => trim(sg_field($this, 'aboutListening', ''))],
], static fn (array $sgFact): bool => $sgFact['text'] !== '');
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
  <section id="sg-about-panel-about" data-sg-about-panel="about" aria-labelledby="sg-about-heading-about">
    <div class="sg-about-room-scene sg-about-room-portrait">
      <figure class="sg-about-room-visual">
        <img src="<?php echo sg_e($sgBanner); ?>" alt="<?php echo sg_e($sgAuthor); ?>的个人封面" width="1600" height="1066" decoding="async" fetchpriority="high">
      </figure>
      <div class="sg-about-room-width sg-about-room-profile">
        <div class="sg-about-room-bio">
          <header class="sg-about-room-heading">
            <div class="sg-about-room-identity">
              <a class="sg-about-room-author" href="<?php echo sg_e($sgHome); ?>">
                <img src="<?php echo sg_e($sgAvatar); ?>" alt="" width="52" height="52">
                <span><?php echo sg_e($sgSubtitle === '' ? "你好，我是 {$sgAuthor}" : $sgAuthor); ?></span>
              </a>
              <?php if ($sgAboutPlace !== '') : ?><span class="sg-about-room-place"><?php echo sg_icon('map-pin'), sg_e($sgAboutPlace); ?></span><?php endif; ?>
            </div>
            <?php if ($sgSubtitle !== '') : ?><p class="sg-about-room-subtitle"><?php echo sg_e($sgSubtitle); ?></p><?php endif; ?>
            <h1 id="sg-about-heading-about"><?php echo nl2br(sg_e($sgAboutSignature !== '' ? $sgAboutSignature : (string) $this->title)); ?></h1>
          </header>
          <div class="sg-prose sg-about-room-prose" data-sg-article id="about-profile">
            <?php $this->content(); ?>
            <?php if ($sgAboutBody === '') : ?><p>欢迎来到我的个人空间。</p><?php endif; ?>
          </div>
          <?php if ($sgAboutStatus) : ?>
          <ul class="sg-about-room-status" aria-label="当前状态">
            <?php foreach ($sgAboutStatus as $sgStatusItem) : ?><li><?php echo sg_e($sgStatusItem); ?></li><?php endforeach; ?>
          </ul>
          <?php endif; ?>
          <div class="sg-about-room-actions">
            <?php if ($sgAboutHasContact) : ?><button class="sg-about-room-contact" type="button" data-sg-about-contact-open hidden><?php echo sg_icon('mail'); ?>来打个招呼</button><?php endif; ?>
            <dl class="sg-about-room-facts">
              <div><dt>近一年文章</dt><dd><?php echo (int) $sgContrib; ?></dd></div>
              <?php if ($sgAboutProjects) : ?><div><dt>精选项目</dt><dd><?php echo count($sgAboutProjects); ?></dd></div><?php endif; ?>
              <?php if ($sgAboutSocial) : ?><div><dt>公开链接</dt><dd><?php echo count($sgAboutSocial); ?></dd></div><?php endif; ?>
            </dl>
          </div>
        </div>
        <?php if ($sgAboutMotto !== '') : ?><blockquote class="sg-about-room-motto"><?php echo nl2br(sg_e($sgAboutMotto)); ?></blockquote><?php endif; ?>
      </div>
    </div>
  </section>

  <section id="sg-about-panel-work" data-sg-about-panel="work" aria-labelledby="sg-about-heading-work">
    <div class="sg-about-room-scene sg-about-room-desk">
      <figure class="sg-about-room-visual">
        <img src="<?php echo sg_e($sgWorkCover); ?>" alt="创作中的一角" width="1200" height="800" decoding="async" loading="lazy">
      </figure>
      <header class="sg-about-room-width sg-about-room-heading">
        <h2 id="sg-about-heading-work">创作中</h2>
        <?php if ($sgAboutDoing !== '') : ?><p class="sg-about-room-intro"><?php echo nl2br(sg_e($sgAboutDoing)); ?></p><?php endif; ?>
        <?php if ($sgAboutTools !== '') : ?>
        <p class="sg-about-room-tools">
          <?php echo sg_icon('code'); ?><span>常用工具</span>
          <span><?php echo nl2br(sg_e($sgAboutTools)); ?></span>
        </p>
        <?php endif; ?>
      </header>
    </div>
    <div class="sg-about-room-width sg-about-room-journal">
      <?php if ($sgProjectsUrl !== '') : ?>
        <section class="sg-about-room-projects" id="about-projects" aria-labelledby="sg-about-project-title">
          <div class="sg-about-room-sectionhead">
            <h3 id="sg-about-project-title"><?php echo $sgAboutProjects ? '精选项目' : '项目'; ?></h3>
            <a href="<?php echo sg_e($sgProjectsUrl); ?>">全部项目 <?php echo sg_icon('arrow-up-right'); ?></a>
          </div>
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
            <a href="<?php echo $sgProjectHref; ?>"<?php echo $sgProjectBlank ? ' target="_blank" rel="noopener noreferrer"' : ''; ?>>查看项目 <?php echo sg_icon('arrow-up-right'); ?></a>
          </details>
          <?php endforeach; ?>
        </section>
      <?php endif; ?>

        <section class="sg-about-room-activity" id="about-activity" aria-labelledby="sg-about-activity-title">
          <div class="sg-about-room-sectionhead">
            <h3 id="sg-about-activity-title">创作轨迹</h3>
            <?php if (sg_page_exists('archives')) : ?><a href="<?php echo sg_e(sg_page_url('archives')); ?>">查看归档 <?php echo sg_icon('arrow-up-right'); ?></a><?php endif; ?>
          </div>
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

  <section id="sg-about-panel-life" data-sg-about-panel="life" aria-labelledby="sg-about-heading-life">
    <div class="sg-about-room-scene sg-about-room-landscape">
      <figure class="sg-about-room-visual">
        <img src="<?php echo sg_e($sgLifeCover); ?>" alt="生活里的风景" width="1800" height="1200" decoding="async" loading="lazy">
      </figure>
      <div class="sg-about-room-width sg-about-room-life" id="about-facts">
        <header class="sg-about-room-heading">
          <?php if ($sgAboutPlace !== '') : ?><span class="sg-about-room-place"><?php echo sg_icon('map-pin'), sg_e($sgAboutPlace); ?></span><?php endif; ?>
          <h2 id="sg-about-heading-life">生活里</h2>
          <?php if ($sgAboutLikes !== '') : ?><p class="sg-about-room-intro"><?php echo nl2br(sg_e($sgAboutLikes)); ?></p>
          <?php elseif (!$sgAboutLife && $sgAboutPlace === '') : ?><p class="sg-about-room-empty">生活里的片段，还在慢慢收集。</p><?php endif; ?>
        </header>
        <?php if ($sgAboutLife) : ?>
        <dl class="sg-about-room-notes">
          <?php foreach ($sgAboutLife as $sgFact) : ?>
          <div>
            <dt><?php echo sg_icon($sgFact['icon']), sg_e($sgFact['label']); ?></dt>
            <dd><?php echo nl2br(sg_e($sgFact['text'])); ?></dd>
          </div>
          <?php endforeach; ?>
        </dl>
        <?php endif; ?>
        <?php if ($sgAboutHasContact) : ?><button class="sg-about-room-contact" type="button" data-sg-about-contact-open hidden><?php echo sg_icon('mail'); ?>保持联系</button><?php endif; ?>
      </div>
    </div>
  </section>

  <div class="sg-about-room-width">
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
    <footer class="sg-about-room-foot"><a href="https://unsplash.com/" target="_blank" rel="noopener noreferrer">内置照片来自 Unsplash</a></footer>
  </div>
  <nav class="sg-about-room-nav" data-sg-about-tabs aria-label="关于页章节" hidden>
    <div class="sg-about-room-tabs">
      <button type="button" id="sg-about-tab-about" data-sg-about-tab="about" aria-controls="sg-about-panel-about"><img src="<?php echo sg_e($sgBanner); ?>" alt="" width="52" height="36"><span>认识我</span></button>
      <button type="button" id="sg-about-tab-work" data-sg-about-tab="work" aria-controls="sg-about-panel-work"><img src="<?php echo sg_e($sgWorkCover); ?>" alt="" width="52" height="36" fetchpriority="low"><span>创作中</span></button>
      <button type="button" id="sg-about-tab-life" data-sg-about-tab="life" aria-controls="sg-about-panel-life"><img src="<?php echo sg_e($sgLifeCover); ?>" alt="" width="52" height="36" fetchpriority="low"><span>生活里</span></button>
    </div>
  </nav>
</main>
<?php $this->need('footer.php'); ?>
