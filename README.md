# Soraglass · 空璃

<div align="center">

[![GitHub Stars](https://img.shields.io/github/stars/oyj135/soraglass?style=social)](https://github.com/oyj135/soraglass)
[![GitHub Forks](https://img.shields.io/github/forks/oyj135/soraglass?style=social)](https://github.com/oyj135/soraglass/network/members)
[![GitHub Issues](https://img.shields.io/github/issues/oyj135/soraglass)](https://github.com/oyj135/soraglass/issues)
[![GitHub Pull Requests](https://img.shields.io/github/issues-pr/oyj135/soraglass)](https://github.com/oyj135/soraglass/pulls)
[![License](https://img.shields.io/github/license/oyj135/soraglass)](LICENSE)
[![Typecho](https://img.shields.io/badge/Typecho-1.2%20%7C%201.3-1e9e88)](https://typecho.org/)
[![PHP](https://img.shields.io/badge/PHP-%E2%89%A5%208.1-777BB4?logo=php&logoColor=white)](https://www.php.net/)
[![使用文档](https://img.shields.io/badge/%F0%9F%93%96_%E4%BD%BF%E7%94%A8%E6%96%87%E6%A1%A3-%E5%9C%A8%E7%BA%BF-FF7A00)](https://blog.ouyangjian.com/index.php/archives/77/)

以纸墨卡片与昼夜双景为视觉基调，为 Typecho 提供文章阅读、个人主页、光影画廊、岁候节气和音乐等博客体验，并可选接入 AI 能力。

[功能预览](#功能预览) · [安装](#安装) · [主题亮点](#主题亮点) · [独立页面](#独立页面) · [更多文档](#更多文档)

</div>

---

## 功能预览

<table>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href=".github/readme/home.webp"><img src=".github/readme/home.webp" width="100%" alt="首页预览：云海封面、顶部导航与主题工具"></a>
      <br><sub>首页</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href=".github/readme/about.webp"><img src=".github/readme/about.webp" width="100%" alt="关于页预览：个人简介与主页内容"></a>
      <br><sub>关于</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href=".github/readme/photowall.webp"><img src=".github/readme/photowall.webp" width="100%" alt="光影画廊预览：相册照片以叠放卡片展示"></a>
      <br><sub>光影画廊</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href=".github/readme/music.webp"><img src=".github/readme/music.webp" width="100%" alt="音乐页预览：唱片播放器与歌单"></a>
      <br><sub>音乐</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href=".github/readme/timeline.webp"><img src=".github/readme/timeline.webp" width="100%" alt="知识档案预览：按标签整理的文章档案"></a>
      <br><sub>知识档案</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href=".github/readme/season.webp"><img src=".github/readme/season.webp" width="100%" alt="岁候页面的云海、节气弧线与手记"></a>
      <br><sub>岁候</sub>
    </td>
  </tr>
</table>

## 安装

### 环境要求

| 项目 | 要求 |
|---|---|
| Typecho | 1.2 / 1.3（基于 1.3.0 验证） |
| PHP | ≥ 8.1，推荐 8.2 |
| 数据库 | MySQL / MariaDB / SQLite |
| 可选扩展 | PHP sodium（和风天气 JWT 认证使用） |
| 配套插件 | [SoraglassGallery](https://github.com/oyj135/soraglassGallery)，用于画廊与云存储功能；插件要求 PHP ≥ 8.2 |

### 安装步骤

1. 从 [GitHub Releases](https://github.com/oyj135/soraglass/releases) 下载主题整包。
2. 解压到 Typecho 的 `usr/themes/`，确认 `usr/themes/soraglass/` 第一层包含 `index.php`、`lib/` 和 `dist/`。
3. 在 Typecho 后台打开「控制台 → 外观」，启用 **Soraglass**。
4. 按[快速上手指南](https://blog.ouyangjian.com/index.php/archives/79/)配置站点身份、导航、独立页面与壁纸。

> 请使用 Releases 中的部署整包。直接克隆源码缺少构建产物 `dist/`，不能直接作为主题安装。

## 主题亮点

- **昼夜双景**：纸墨与青瓷两套色调，可手动切换；支持壁纸轮播、柔化背景和随系统减少动效降级。
- **文章阅读**：目录、字数与阅读时长、代码块复制、正文灯箱、上下篇导航，以及封面和摘要字段。
- **个人页面**　提供关于、友链、项目、书签、AI 补给站、碎语、知识档案、时光机和岁候等页面模板。
- **画廊与附件**：配合独立的 SoraglassGallery 插件管理相册，并接入腾讯云 COS 或阿里云 OSS。
- **AI 能力**：可配置 OpenAI 兼容服务，用于 AI 日报和 AI 助手；联网搜索为可选功能。
- **岁候与氛围**　沿云海天际线转动二十四节气，阅读当季手记、三候与黄道十二宫对照表。支持季节粒子、点击涟漪和首页弹幕。
- **小站资讯**：可展示站点内容统计、天气、位置欢迎卡、农历日历与春节倒计时。
- **音乐盒**：Meting 歌单，首页与音乐页共享播放状态，站内切页可继续播放。
- **访问总览**：可选匿名访问统计与 ECharts 数据看板；详细统计范围和数据口径见[设置文档](https://blog.ouyangjian.com/index.php/archives/80/)。

## 独立页面

以下 11 个页面需要在 Typecho 独立页面编辑器中选择对应模板，建议使用表中缩略名。

| 缩略名 | 模板文件 | 页面用途 |
|---|---|---|
| `about` | `page-about.php` | 关于、社交信息与精选项目 |
| `friends` | `page-friends.php` | 友情链接 |
| `projects` | `page-projects.php` | 项目展示 |
| `nav` | `page-nav.php` | 分组书签 |
| `free-ai` | `page-free-ai.php` | AI 补给站，查免费额度、重置时间与活动公告，对比编程套餐，筛选免费模型 |
| `photowall` | `page-photowall.php` | 光影画廊，数据由配套插件提供 |
| `music` | `page-music.php` | 音乐盒 |
| `notes` | `page-notes.php` | 碎语 |
| `timeline` | `page-timeline.php` | 按标签整理的知识档案 |
| `time` | `page-time.php` | 时光机 |
| `season` | `page-season.php` | 岁候节气 |

**AI 补给站**和书签盒、项目等页面一样，公开发布为顶层页面后，导航直接显示页面标题。需要分组时，在 Typecho 中选择一个公开的普通页面作为父级，导航会用父页标题作为组名。

页头显示离现在最近的一次统一重置，同时标明北京时间和还要等多久。点击「官方额度重置与免费活动监控」可查看其他平台的时间、限时免费活动、申请条件和官方公告。个人余额和滚动额度请登录各平台查询。

正文留空即可使用内置清单。需要调整资源、活动或套餐时，复制 [free-ai.json](public/data/free-ai.json) 到页面正文再编辑，只填公开资料。自定义清单会整份替换内置内容，升级主题后需自行合并新增条目。

访客打开「活动监控」时，博客按需读取 GitHub Copilot、Cloudflare Workers AI 和 OpenAI Codex 的公开更新，每个来源缓存 2 小时。公告只作查询线索，领取条件以官方原文为准。打开「免费模型」时按需读取 OpenRouter 公开目录，缓存 6 小时。两项都无需 API Key。

另有 4 个页面由默认独立页模板按缩略名自动分发，创建时无需选择专用模板：

| 缩略名 | 页面用途 |
|---|---|
| `archives` | 按年月浏览文章归档 |
| `categories` | 分类总览 |
| `label` | 标签云 |
| `overview` | 数据总览（也可直接选择 `page-overview.php`） |

缩略名需要与主题导航使用的路径一致。模板数据格式与设置步骤见[独立页面指南](https://blog.ouyangjian.com/index.php/archives/81/)和[数据格式示例](https://blog.ouyangjian.com/index.php/archives/82/)。

## 更多文档

完整使用文档从[总目录](https://blog.ouyangjian.com/index.php/archives/77/)进入：

| 分区 | 文档 |
|---|---|
| 开始使用 | [安装与更新](https://blog.ouyangjian.com/index.php/archives/78/) · [快速上手](https://blog.ouyangjian.com/index.php/archives/79/) · [主题设置](https://blog.ouyangjian.com/index.php/archives/80/) |
| 页面与内容 | [独立页面](https://blog.ouyangjian.com/index.php/archives/81/) · [数据格式](https://blog.ouyangjian.com/index.php/archives/82/) · [内容创作](https://blog.ouyangjian.com/index.php/archives/83/) |
| 外观与扩展 | [壁纸与氛围特效](https://blog.ouyangjian.com/index.php/archives/84/) · [天气与外部能力](https://blog.ouyangjian.com/index.php/archives/85/) |
| 排查 | [常见问题](https://blog.ouyangjian.com/index.php/archives/86/) |

## 技术栈

| 类别 | 技术 |
|---|---|
| 主题模板 | PHP |
| 前端 | TypeScript、CSS、ES modules |
| 构建 | Vite 6、Tailwind CSS 4 |
| 图表 | ECharts |

## 许可证

主题采用 [MIT License](LICENSE) © 2026 oyj135。内置字体、KaTeX 等第三方资源遵循各自的许可。
