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
$sgAvatar = sg_opt('sgAvatarUrl', sg_theme_url('dist/img/avatar.svg'));
$sgBanner = sg_field($this, 'cover', sg_opt('sgDefaultCover', sg_placeholder(1015, 1600, 600)));
$sgHome   = rtrim((string) $this->options->siteUrl, '/') . '/';

/* 关于页复用现有字段，将个人简介、近况与公开动态整理成连续阅读路径。 */
$sgEyebrow = sg_field($this, 'subtitle', "Hello World, I'm {$sgAuthor}");
$sgAboutSignature = trim(sg_field($this, 'aboutSignature', sg_opt('sgAboutSignature', '')));
$sgAboutStatus = [];
foreach (preg_split('/[\r\n,，|｜]+/u', sg_field($this, 'aboutStatus', sg_opt('sgAboutStatus', ''))) ?: [] as $sgStatusItem) {
    $sgStatusItem = trim($sgStatusItem);
    if ($sgStatusItem !== '') {
        $sgAboutStatus[] = $sgStatusItem;
    }
    if (count($sgAboutStatus) === 4) {
        break;
    }
}

$sgAboutSocial = sg_json('sgSocial', 'social', []);
$sgAboutSocial = array_values(array_filter($sgAboutSocial, static function ($sgSocialItem): bool {
    return is_array($sgSocialItem) && trim((string) sg_value($sgSocialItem, 'url', '')) !== '';
}));
$sgAboutContact = trim(sg_field($this, 'aboutContact', sg_opt('sgAboutContact', '')));
$sgAboutHasContact = $sgAboutContact !== '' || $sgAboutSocial !== [];

$sgProjectsUrl = sg_page_exists('projects') ? sg_page_url('projects') : '';
$sgAboutProjects = $sgProjectsUrl !== ''
    ? array_slice(sg_projects_for_page(null, sg_page_raw_text_by_slug('projects')), 0, 3)
    : [];

$sgAboutDoing = trim(sg_field($this, 'aboutDoing', sg_opt('sgAboutDoing', '')));
$sgAboutLikes = trim(sg_field($this, 'aboutLikes', sg_opt('sgAboutLikes', '')));
$sgAboutReading = trim(sg_field($this, 'aboutReading', ''));
$sgAboutListening = trim(sg_field($this, 'aboutListening', ''));
$sgAboutPlace = trim(sg_field($this, 'aboutPlace', ''));
$sgAboutTools = trim(sg_field($this, 'aboutTools', ''));
$sgBento = array_values(array_filter([
    ['mod' => 'doing',     'icon' => 'code',      'label' => '正在做',   'text' => $sgAboutDoing,     'now' => true],
    ['mod' => 'likes',     'icon' => 'heart',     'label' => '喜欢的事', 'text' => $sgAboutLikes,     'now' => false],
], static fn (array $sgCell): bool => $sgCell['text'] !== ''));

$sgHeat = sg_post_heatmap();
$sgFeed = sg_activity_feed(12);
$sgContrib = array_sum($sgHeat);

// 一年热力图按「周」切片：从 52 周前的周日开始，每 7 天一周，DOM 顺序即列顺序
$sgToday = strtotime(date('Y-m-d'));
$sgStart = strtotime('-' . (364 + (int) date('w')) . ' days', $sgToday);
$sgWeeks = [];
$sgWeek = [];
for ($sgDay = $sgStart; $sgDay <= $sgToday; $sgDay += 86400) {
    $sgWeek[] = $sgDay;
    if (count($sgWeek) === 7) {
        $sgWeeks[] = $sgWeek;
        $sgWeek = [];
    }
}
if ($sgWeek) {
    $sgWeeks[] = array_pad($sgWeek, 7, null);
}

$sgAboutBody = trim((string) $this->content);
$sgAboutStats = [
    ['number' => $sgContrib, 'label' => '过去一年文章'],
    ['number' => count($sgAboutProjects), 'label' => '精选项目'],
    ['number' => count($sgAboutSocial), 'label' => '公开链接'],
];

$sgAboutFacts = array_values(array_filter([
    ['label' => '当前坐标', 'value' => $sgAboutPlace],
    ['label' => '在读', 'value' => $sgAboutReading],
    ['label' => '在听', 'value' => $sgAboutListening],
    ['label' => '工具箱', 'value' => $sgAboutTools],
], static fn (array $sgFact): bool => trim($sgFact['value']) !== ''));
?>
<main id="sg-main" tabindex="-1" class="sg-main sg-main--wide sg-main--pad sg-about-page" data-sg-page="about" data-sg-grid>
  <article class="sg-glass sg-about">
    <div class="sg-about-banner">
      <img src="<?php echo sg_e($sgBanner); ?>" alt="<?php echo sg_e((string) $this->title); ?>">
      <div class="sg-about-veil"></div>
      <div class="sg-about-map-grid" aria-hidden="true"></div>
      <div class="sg-about-banner-copy">
        <a class="sg-about-back" href="<?php echo sg_e($sgHome); ?>"><?php echo sg_icon_color('arrow-left'); ?>返回首页</a>
      </div>
    </div>

    <div class="sg-about-inner">
      <header class="sg-about-hero">
        <div class="sg-about-avatar">
          <img src="<?php echo sg_e($sgAvatar); ?>" alt="<?php echo sg_e($sgAuthor); ?>">
        </div>
        <div class="sg-about-head">
          <div class="sg-about-title">
            <p class="sg-about-eyebrow"><?php echo sg_e($sgEyebrow); ?></p>
            <h1><?php echo sg_e((string) $this->title); ?></h1>
            <?php if ($sgAboutSignature !== '') : ?>
            <p class="sg-about-signature"><?php echo sg_e($sgAboutSignature); ?></p>
            <?php endif; ?>
            <?php if ($sgAboutStatus) : ?>
            <ul class="sg-about-status" aria-label="当前状态">
              <?php foreach ($sgAboutStatus as $sgStatusItem) : ?>
              <li><?php echo sg_e($sgStatusItem); ?></li>
              <?php endforeach; ?>
            </ul>
            <?php endif; ?>
          </div>
          <nav class="sg-about-actions" aria-label="关于页快捷入口">
            <a class="sg-about-action" href="<?php echo sg_e($sgHome); ?>">回到首页 <?php echo sg_icon_color('arrow-right'); ?></a>
            <?php if ($sgProjectsUrl !== '') : ?>
            <a class="sg-about-action sg-about-action--quiet" href="<?php echo sg_e($sgProjectsUrl); ?>">查看项目 <?php echo sg_icon_color('arrow-up-right'); ?></a>
            <?php endif; ?>
          </nav>
        </div>
      </header>

      <div class="sg-about-hero-rail">
        <dl class="sg-about-stats" aria-label="关于页统计">
          <?php foreach ($sgAboutStats as $sgAboutStat) : ?>
          <div class="sg-about-stat">
            <dt><?php echo sg_e($sgAboutStat['label']); ?></dt>
            <dd><?php echo (int) $sgAboutStat['number']; ?></dd>
          </div>
          <?php endforeach; ?>
        </dl>
        <nav class="sg-about-anchor-nav" aria-label="关于页章节">
          <a href="#about-profile">个人简介</a>
          <?php if ($sgAboutFacts) : ?><a href="#about-facts">资料卡</a><?php endif; ?>
          <?php if ($sgBento) : ?><a href="#about-now">现在的我</a><?php endif; ?>
          <?php if ($sgAboutProjects) : ?><a href="#about-projects">精选项目</a><?php endif; ?>
          <a href="#about-activity">创作轨迹</a>
        </nav>
      </div>

      <div class="sg-about-rule" aria-hidden="true"></div>

      <div class="sg-about-sections">
        <section id="about-profile" class="sg-about-section sg-about-intro sg-about-card sg-about-card--profile">
          <div class="sg-about-section-heading">
            <h2 class="sg-about-section-title">关于我</h2>
            <p class="sg-about-section-desc">这里记录正在学习的东西，也保留日常生活留下的光。</p>
          </div>
          <div class="sg-about-intro-grid">
            <div class="sg-prose sg-about-prose" data-sg-article>
              <?php $this->content(); ?>
              <?php if ($sgAboutBody === '') : ?>
              <p class="sg-about-empty">这个页面还没有正文。到后台「管理 → 独立页面」编辑它，内容会原样显示在这里。</p>
              <?php endif; ?>
            </div>
            <?php if ($sgAboutMotto = trim(sg_field($this, 'aboutMotto', ''))) : ?>
            <aside class="sg-about-motto" aria-label="座右铭">
              <span class="sg-about-motto-note">座右铭</span>
              <p class="sg-about-motto-text"><?php echo sg_e($sgAboutMotto); ?></p>
              <span class="sg-about-motto-seal" aria-hidden="true">印</span>
            </aside>
            <?php endif; ?>
          </div>
        </section>

        <?php if ($sgAboutFacts) : ?>
        <section id="about-facts" class="sg-about-section sg-about-card sg-about-card--facts">
          <div class="sg-about-section-heading">
            <h2 class="sg-about-section-title">资料卡</h2>
            <p class="sg-about-section-desc">把主页上最常用的几条信息放在同一张卡片里。</p>
          </div>
          <dl class="sg-about-facts-grid">
            <?php foreach ($sgAboutFacts as $sgAboutFact) : ?>
            <div class="sg-about-fact">
              <dt><?php echo sg_e($sgAboutFact['label']); ?></dt>
              <dd><?php echo sg_e($sgAboutFact['value']); ?></dd>
            </div>
            <?php endforeach; ?>
          </dl>
        </section>
        <?php endif; ?>

        <?php if ($sgBento) : ?>
        <section id="about-now" class="sg-about-section sg-about-card sg-about-card--now">
          <div class="sg-about-section-heading">
            <h2 class="sg-about-section-title">现在的我</h2>
            <p class="sg-about-section-desc">一些正在发生的小事，组成了这段时间的生活。</p>
          </div>
          <div class="sg-about-bento">
            <?php foreach ($sgBento as $sgCell) : ?>
            <article class="sg-about-tile sg-about-tile--<?php echo sg_e($sgCell['mod']); ?>">
              <span class="sg-about-tile-mark" aria-hidden="true"><?php echo sg_icon_color($sgCell['icon']); ?></span>
              <h3 class="sg-about-tile-title"><span class="sg-about-tile-icon" aria-hidden="true"><?php echo sg_icon_color($sgCell['icon']); ?></span><?php echo sg_e($sgCell['label']); ?><?php if ($sgCell['now']) : ?><span class="sg-about-now" aria-hidden="true"></span><?php endif; ?></h3>
              <p><?php echo nl2br(sg_e($sgCell['text'])); ?></p>
            </article>
            <?php endforeach; ?>
          </div>
        </section>
        <?php endif; ?>

        <?php if ($sgAboutHasContact) : ?>
        <section id="about-contact" class="sg-about-contact sg-about-card" aria-label="联系方式">
          <div>
            <h2 class="sg-about-section-title">保持联系</h2>
            <?php if ($sgAboutContact !== '') : ?>
            <p class="sg-about-contact-copy"><?php echo nl2br(sg_e($sgAboutContact)); ?></p>
            <?php else : ?>
            <p class="sg-about-contact-copy">欢迎通过下面的公开链接找到我。</p>
            <?php endif; ?>
          </div>
          <?php if ($sgAboutSocial) : ?>
          <div class="sg-about-pills">
            <?php foreach ($sgAboutSocial as $sgSocialItem) : ?>
            <a class="sg-about-pill <?php echo sg_e(sg_social_brand_class($sgSocialItem)); ?>" href="<?php echo sg_e(sg_value($sgSocialItem, 'url', '')); ?>" target="_blank" rel="noopener noreferrer" title="<?php echo sg_e(sg_value($sgSocialItem, 'name', '链接')); ?>">
              <?php echo sg_social_svg(sg_social_icon($sgSocialItem)); ?>
              <span><?php echo sg_e(sg_value($sgSocialItem, 'name', '链接')); ?></span>
            </a>
            <?php endforeach; ?>
          </div>
          <?php endif; ?>
        </section>
        <?php endif; ?>

        <?php if ($sgAboutProjects) : ?>
        <section id="about-projects" class="sg-about-section sg-about-projects sg-about-card">
          <div class="sg-about-section-heading sg-about-section-heading--row">
            <div>
              <h2 class="sg-about-section-title">精选项目</h2>
              <p class="sg-about-section-desc">把长期维护的东西放在这里，方便从一个入口继续往下看。</p>
            </div>
            <a class="sg-about-projects-more" href="<?php echo sg_e($sgProjectsUrl); ?>">全部项目 <?php echo sg_icon_color('arrow-up-right'); ?></a>
          </div>
          <div class="sg-about-projects-grid">
            <?php foreach ($sgAboutProjects as $sgAboutProjectIndex => $sgAboutProject) : ?>
            <?php
              if (!is_array($sgAboutProject)) { continue; }
              $sgProjName = trim((string) sg_value($sgAboutProject, 'name', ''));
              if ($sgProjName === '') { continue; }
              $sgProjDesc = trim((string) sg_value($sgAboutProject, 'description', ''));
              if ($sgProjDesc === '') { $sgProjDesc = trim((string) sg_value($sgAboutProject, 'note', '')); }
              $sgProjHref = trim((string) sg_value($sgAboutProject, 'githubUrl', ''));
              if ($sgProjHref === '') { $sgProjHref = trim((string) sg_value($sgAboutProject, 'url', '')); }
              $sgProjBlank = preg_match('~^https?://~i', $sgProjHref) === 1;
              if ($sgProjHref === '') { $sgProjHref = $sgProjectsUrl; }
            ?>
            <a class="sg-about-project" href="<?php echo sg_e($sgProjHref); ?>"<?php echo $sgProjBlank ? ' target="_blank" rel="noopener noreferrer"' : ''; ?>>
              <span class="sg-about-project-index"><?php echo str_pad((string) ($sgAboutProjectIndex + 1), 2, '0', STR_PAD_LEFT); ?></span>
              <h3><?php echo sg_e($sgProjName); ?></h3>
              <?php if ($sgProjDesc !== '') : ?><span><?php echo sg_e($sgProjDesc); ?></span><?php endif; ?>
              <span class="sg-about-project-arrow" aria-hidden="true"><?php echo sg_icon_color('arrow-up-right'); ?></span>
            </a>
            <?php endforeach; ?>
          </div>
        </section>
        <?php endif; ?>

        <section id="about-activity" class="sg-about-section sg-about-activity sg-about-card">
          <div class="sg-about-section-heading sg-about-section-heading--row">
            <div>
              <h2 class="sg-about-section-title">创作轨迹</h2>
              <p class="sg-about-section-desc">近一年发布的文章与碎语，按时间留下足迹。</p>
            </div>
            <?php if (sg_page_exists('archives')) : ?>
            <a class="sg-about-projects-more" href="<?php echo sg_e(sg_page_url('archives')); ?>">查看全部动态 <?php echo sg_icon_color('arrow-up-right'); ?></a>
            <?php endif; ?>
          </div>

          <section class="sg-heat" aria-label="近一年文章热力图">
            <h3 class="sg-heat-title">
              <?php echo sg_icon_color('chart'); ?>
              <span class="sg-heat-count"><?php echo (int) $sgContrib; ?></span> 篇文章
              <span class="sg-heat-caption">· 近一年</span>
            </h3>
            <?php $this->need('partials/components/heatmap-grid.php'); ?>
          </section>

          <?php if ($sgFeed) : ?>
          <div class="sg-timeline" aria-label="最近更新">
            <?php foreach ($sgFeed as $sgItem) : ?>
            <?php
              $sgKind = (string) ($sgItem['kind'] ?? '文章');
              $sgIsMoment = in_array($sgKind, ['碎语', '说说'], true);
              $sgTone = $sgIsMoment ? 'is-pink' : 'is-indigo';
            ?>
            <a class="sg-timeline-node" href="<?php echo sg_e($sgItem['url']); ?>">
              <span class="sg-timeline-dot" aria-hidden="true"></span>
              <span class="sg-timeline-card">
                <span class="sg-timeline-who">
                  <img class="sg-timeline-avatar" src="<?php echo sg_e($sgAvatar); ?>" alt="">
                  <span class="sg-timeline-names">
                    <b><?php echo sg_e($sgAuthor); ?></b>
                    <em class="<?php echo $sgTone; ?>"><?php echo sg_e(($sgItem['action'] ?? '更新了') . ' ' . $sgKind); ?></em>
                  </span>
                </span>
                <?php if (!$sgIsMoment && ($sgItem['title'] ?? '') !== '') : ?>
                <span class="sg-timeline-sep" aria-hidden="true"></span>
                <span class="sg-timeline-title">《<?php echo sg_e($sgItem['title']); ?>》</span>
                <?php else : ?>
                <span class="sg-timeline-title is-empty"></span>
                <?php endif; ?>
                <time class="sg-timeline-time" datetime="<?php echo sg_e($sgItem['date']); ?>"><?php echo sg_e($sgItem['date']); ?></time>
              </span>
            </a>
            <?php endforeach; ?>
          </div>
          <?php else : ?>
          <p class="sg-about-empty">还没有发布过文章，这里会显示最近的创作记录。</p>
          <?php endif; ?>
        </section>
      </div>
    </div>
  </article>
</main>
<?php $this->need('footer.php'); ?>
