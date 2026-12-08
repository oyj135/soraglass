# Soraglass · 空璃

一款「东方纸墨」风格的 Typecho 主题：纸白卡面、玄墨文字、朱砂点缀，昼夜双景。内置光影画廊、AI 日报、岁候节气、时光机、书签盒与音乐盒，开箱即用。

![Soraglass · 空璃](https://blogcdn.ouyangjian.com/article/2026/11/d937ffe4d4a0dd3f6f7200a08b218b8a.webp)

> 当前版本 **v1.4.9** · 配套插件 [SoraglassGallery](https://github.com/oyj135/soraglassGallery) v1.3.0 · 作者 oyj135
>
> 完整使用文档（安装更新 / 快速上手 / 设置详解 / 数据格式 / 排查手册）见线上使用文档系列：从 [总目录](https://blog.ouyangjian.com/index.php/archives/77/) 开始。

## 特性一览

- **昼夜双景**：日间纸墨、夜间青瓷，右下齿轮一键切换；首次进入约 0.6 秒品牌开屏（同会话不重放）；
- **壁纸轮播**：日 / 夜各一组最多 4 张，浏览器端自动转 WebP 压缩上传；可选壁纸模糊（只糊壁纸，不糊内容）；
- **文章体验**：自动字数与阅读时长、标题目录、图文上下篇、代码块复制 / 折叠、正文灯箱；封面与摘要自定义字段；
- **阅读量自计数**：服务端每次文章页请求 +1（爬虫除外），`views` 是真实可手改的自定义字段，页面加载即显示；
- **12 个独立页面**：关于（社交行 + 贡献热力图 + 精选项目）、友链、项目、书签盒、光影画廊、音乐、知识档案、时光机、碎语、岁候、归档 / 分类 / 标签墙；
- **岁候节气**：二十四节气 × 黄道十二宫「盘转针定」轮盘，文章按发表日期自动落节气与宫；
- **AI 日报**：OpenAI 兼容端点 + 主题化选刊；可优先复用 AI 助手 Tavily 搜索，失败回退 RSS，保留每日缓存；
- **AI 助手**：优先基于站内文章回答，也支持一般知识、写作、编程和日常问答；可选独立联网搜索（默认关闭），另配搜索 API Key 与 Tavily 兼容 HTTPS 端点；搜索摘要只作为回答上下文，界面不在回答后追加来源链接；
- **氛围特效**：季节粒子（樱花 / 飘雪 / 萤火虫）、点击涟漪、呼吸渐变光晕、首页弹幕（均可随系统减少动效自动降级）；
- **小站资讯**：站内统计（文章 / 字数 / 友链数）+ 和风天气 + 站长 / 访客定位欢迎卡 + 农历日历与春节倒计时；
- **音乐盒**：Meting 接口歌单，首页与音乐页共用播放状态，站内切页不中断；
- **配套插件**：SoraglassGallery 提供相册管理与腾讯云 COS / 阿里云 OSS 上传，文章附件服务端转 WebP。

## v1.4.9 更新

- 升级首页、导航、文章页与知识档案的视觉样式，统一卡片、排版和悬浮工具体验。
- 优化数据总览图表与页面布局，精简重复卡片和图表文案。
- 改进搜索交互与无障碍支持，完善导航、文章链接和播放器加载行为。
- 补充导航、播放器、文章链接及搜索无障碍回归验证。

## 环境要求

| 项目 | 要求 |
|---|---|
| Typecho | 1.2 / 1.3（基于 1.3.0 验证） |
| PHP | ≥ 8.1，推荐 8.2 |
| 数据库 | MySQL / MariaDB / SQLite |
| 可选 | PHP sodium 扩展（和风天气 JWT 认证） |
| 配套插件 | [SoraglassGallery](https://github.com/oyj135/soraglassGallery)（PHP ≥ 8.2，画廊与云存储需要） |

## 安装

1. 从 [Releases](https://github.com/oyj135/soraglass/releases) 下载 `soraglass.zip`；
2. 上传到 `usr/themes/` 解压，保证目录名为 `soraglass`（第一层直接是 `index.php`、`lib/`、`dist/`，不要出现嵌套目录）；
3. 后台 → 控制台 → 外观，启用 **Soraglass**；
4. 按[使用文档 · 快速上手](https://blog.ouyangjian.com/index.php/archives/79/)完成身份、导航、内容与壁纸配置；
5. 新建独立页面时，**缩略名与模板必须按下方对照表设置**——Typecho 只按页面属性里选中的模板加载 `page-*.php`，只填缩略名不选模板会落到默认版式。

> 请使用 Release 整包；直接 clone 的源码没有构建产物 `dist/`，不能直接当主题使用。

## 独立页面与缩略名

主题的导航链接按页面**缩略名**取永久链接，缩略名不一致会导致对应入口回落到首页。后台「管理 → 独立页面 → 新增」时按下表填写：

| 缩略名 | 后台「模板」下拉 | 模板文件 | 说明 |
|---|---|---|---|
| `about` | 关于 | `page-about.php` | 社交行 + 贡献热力图 + 精选项目 |
| `friends` | 友链 | `page-friends.php` | 正文粘贴友链 JSON 数组 |
| `projects` | 项目 | `page-projects.php` | 正文粘贴项目 JSON 数组 |
| `nav` | 书签盒 | `page-nav.php` | 正文粘贴分组书签 JSON |
| `photowall` | 光影画廊 | `page-photowall.php` | 相册数据来自配套插件 |
| `music` | 音乐 | `page-music.php` | Meting 接口歌单 |
| `notes` | 碎语 | `page-notes.php` | 正文粘贴碎语 JSON 数组 |
| `timeline` | 知识档案 | `page-timeline.php` | 按标签聚合的档案视图 |
| `time` | 时光机 | `page-time.php` | 读取主题内 `data/history.md` |
| `season` | 岁候 | `page-season.php` | 二十四节气 × 黄道十二宫轮盘 |

另有四个页面**无需选择模板**，用默认「独立页」模板创建即可，由 `page.php` 按缩略名自动分发：

| 缩略名 | 渲染内容 |
|---|---|
| `archives` | 按年月归档的全部文章 |
| `categories` | 分类总览卡片 |
| `label` | 标签云 |
| `overview` | ECharts 数据看板：访问趋势、来源、设备、分类、创作日历和热门文章（也可直接选择 `page-overview.php` 模板） |

> `page-chatter.php` 与 `page-moments.php` 是旧地址兼容模板，刻意不注册到后台下拉，无需创建。

## 数据总览的统计口径

后台「外观 → 设置外观 → 数据总览 · 匿名访问统计」默认开启。首次打开前台或总览时自动创建 `sg_analytics_daily`、`sg_analytics_visitors`、`sg_analytics_pages` 三张带 Typecho 前缀的表，需要数据库建表权限；支持 MySQL / SQLite / PostgreSQL 对应适配器。关闭后停止采集并隐藏访问统计，公开内容统计仍可用。

- **历史与周期**：7 / 30 / 90 天按 Typecho 站点时区分桶，访问历史从启用后开始积累，之前显示“尚无采集记录”，不会将文章累计阅读量或 Vercount 总计倒推成历史趋势。总览自身和 PJAX 成功挂载的新页面也计入 PV；后台、预取、禁用 JS 的访问不计，常见爬虫及 DNT / GPC 请求跳过。
- **访客**：随机第一方 HttpOnly / SameSite=Lax Cookie 在站点午夜轮换，数据库只保留当日哈希。UV 按日去重，周期指标是“日访客合计”，不表示跨日去重人数；禁用 Cookie 或多设备访问会影响去重准确性。
- **停留**：只统计公开文章页面的可见停留，样本至少 5 秒、单次最多 30 分钟，隐藏标签页时间排除。它不是精确阅读时长或访问会话长度。重复事件和重复累计时长不会重复计数。
- **内容**：仅公开、已发布、非密码且非未来文章，排除主题碎语；分类可多选，分类数量之和不一定等于文章总数。日历使用发布时间与数据库保留的最近修改时间，不还原历次编辑。累计阅读榜来自原文章 `views` 字段，周期榜来自新增采集，二者口径分开。
- **存储与排查**：不保存 IP、完整 URL、原始 Referer 或 User-Agent；来源只发分类、设备只存类型。保留最近 90 天日聚合，去重标识最多保留两个站点自然日，由后续采集触发清理。停用或无后续访问时不会运行定时清理。数据库权限不足时显示统计不可用，页面其余功能继续工作。访问总计与页脚 Vercount 独立，数值不要求相同。

不要让页面缓存、CDN 或安全插件缓存/拦截 `?sg-analytics=collect` 的 POST 与 `?sg-analytics=data` 的 GET；接口发送 `Cache-Control: private, no-store`。部署后清除页面缓存与 OPcache，正常浏览几页再刷新总览即可看到首批记录。

本地验证：`npm run test:analytics -- <php路径> <Typecho根目录>` 使用临时 SQLite 数据库，覆盖幂等、事务回滚、隐私、保留期与 HTTP 输入边界，不读取真实站点数据库。`npm run test:analytics-client` 验证前端可见时长、重试与页面生命周期；构建后运行 `npm run test:overview -- <php路径>` 验证真实模板与 ECharts 的桌面、手机、明暗主题及空状态。

## 更新

整包覆盖 `usr/themes/soraglass/` → 重启 PHP（清 OPcache）→ 有 CDN / 页面缓存则一并清除 → 管理员访问 `首页?sg-refresh=1` 强刷统计缓存 → 后台「外观」核对版本号。主题统计缓存位于 `/tmp/soraglass-cache/<站点哈希>/`，排查数字异常时可整个删除，下次访问自动重建。详见[安装与更新](https://blog.ouyangjian.com/index.php/archives/78/)。

## 文档

| 文档 | 内容 |
|---|---|
| [使用总目录](https://blog.ouyangjian.com/index.php/archives/77/) | 使用须知 + 九篇系列目录 |
| [01 安装与更新](https://blog.ouyangjian.com/index.php/archives/78/) | 安装、更新五步法、缓存与备份、异常排查 |
| [02 快速上手](https://blog.ouyangjian.com/index.php/archives/79/) | 五步建站与导航分组 |
| [03 主题设置详解](https://blog.ouyangjian.com/index.php/archives/80/) | 后台全部设置项速查 |
| [04 独立页面指南](https://blog.ouyangjian.com/index.php/archives/81/) | 12 个页面的模板与数据来源 |
| [05 数据格式与示例](https://blog.ouyangjian.com/index.php/archives/82/) | 社交 / 友链 / 项目 / 书签 / 歌单等八类 JSON |
| [06 内容创作](https://blog.ouyangjian.com/index.php/archives/83/) | 文章字段、碎语、图片与阅读量口径 |
| [07 壁纸与氛围特效](https://blog.ouyangjian.com/index.php/archives/84/) | 壁纸组、粒子、弹幕、昼夜切换 |
| [08 天气与外部能力](https://blog.ouyangjian.com/index.php/archives/85/) | 和风天气、定位、AI 日报、AI 助手与独立联网搜索配置、Meting、画廊插件 |
| [09 常见问题与排查](https://blog.ouyangjian.com/index.php/archives/86/) | 高频问题对照表 |

## 许可证

[MIT](LICENSE) © 2026 oyj135

可自由使用、修改与再分发（含商业用途），保留版权声明与许可声明即可。主题内置的 LXGW WenKai 字体、KaTeX 等第三方资源遵循其各自许可。
