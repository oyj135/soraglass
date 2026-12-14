// 仅维护布局和查找信息。输入类型、默认值和保存仍由 themeConfig 注册的控件决定。
export interface Section {
  title: string;
  hint?: string;
  related?: string[];
  fields: { key: string; label: string; aliases: string }[];
}

export interface Group {
  title: string;
  summary: string;
  icon: string;
  sections: Section[];
}

export const groups: Group[] = [
  {
    title: '首页与文章', summary: '首屏、宽幅卡、文章封面', icon: 'home',
    sections: [
      {
        title: '首屏文字',
        related: ['sgBgLight', 'sgBgDark', 'sgSocial', 'sgNavTitle'],
        fields: [
          { key: 'sgFrontTitle', label: '首屏大标题', aliases: '首页标题 首页文字 首屏文案 首页文案 站名 博客名 网站名称 首页大字 首屏标题 主标题' },
          { key: 'sgFrontTyping', label: '首屏打字机', aliases: '首屏打字机 JSON 打字效果 首页副标题 首屏副标题 打字机文案 首屏短句 首页文案 一句话 标语 签名 滚动文字 文案 速度' }
        ]
      },
      {
        title: '宽幅卡',
        related: ['sgDefaultCover', 'sgBriefingBg'],
        fields: [
          { key: 'sgPosterMode', label: '宽幅卡内容来源', aliases: '首页宽幅卡 首页海报 首页卡片 海报 右侧大海报 光影画廊 最新相册 最新文章 自定义 横幅 海报来源' },
          { key: 'sgPoster', label: '自定义宽幅卡', aliases: '宽幅卡 JSON 海报内容 海报封面 海报背景图 首页海报 首页右侧大海报 跳转链接' }
        ]
      },
      {
        title: '文章与列表',
        related: ['sgPosterMode'],
        fields: [
          { key: 'sgDefaultCover', label: '默认文章封面', aliases: '默认封面 文章配图 题图 头图 缩略图 封面兜底图 cover' },
          { key: 'sgPageSize', label: '每页条数上限', aliases: '每页文章数 每页几篇 每页条数 分页 列表数量 搜索结果 条数限制' }
        ]
      }
    ]
  },
  {
    title: '壁纸与动效', summary: '日夜壁纸、粒子、弹幕', icon: 'image',
    sections: [
      {
        title: '日夜壁纸',
        hint: '首页首屏和正文共用壁纸。日间和夜间各从第一张开始轮播。',
        related: ['sgFrontTitle', 'sgBgBlur', 'sgBriefingBg'],
        fields: [
          { key: 'sgBgLight', label: '日间壁纸', aliases: '背景壁纸 日间 白天壁纸 浅色壁纸 亮色 日间背景 换背景 换壁纸 换背景图 背景图 首页背景 首页背景图 首屏背景图 首屏背景 首屏图 首页壁纸 首屏壁纸 主页壁纸 主页背景 首页大图 顶图 上传壁纸 sgBg sgFrontImg' },
          { key: 'sgBgDark', label: '夜间壁纸', aliases: '背景壁纸 夜间 晚上壁纸 深色壁纸 黑夜 暗色 夜间背景 换背景 换壁纸 换背景图 背景图 首页背景 首页背景图 首屏背景图 首屏背景 首屏图 首页壁纸 首屏壁纸 主页壁纸 主页背景 首页大图 顶图 上传壁纸 sgBg sgFrontImgDark' },
          { key: 'sgBgInterval', label: '壁纸轮播间隔', aliases: '背景壁纸 轮播间隔 轮换速度 自动更换壁纸 切换时间 停止轮播' },
          { key: 'sgWallQuality', label: '上传壁纸的 WebP 质量', aliases: '壁纸上传 WebP 质量 图片压缩 上传质量 画质 清晰度 压缩率' }
        ]
      },
      {
        title: '背景效果',
        related: ['sgBgLight', 'sgBgDark'],
        fields: [
          { key: 'sgBgBlur', label: '背景模糊', aliases: '背景虚化 只糊壁纸 壁纸模糊 毛玻璃 模糊程度' },
          { key: 'sgThemeColors', label: '呼吸渐变色', aliases: '壁纸之上的光晕 渐变背景 背景色 主题颜色 光效 氛围色 配色' }
        ]
      },
      {
        title: '动画与粒子',
        related: ['sgFrontTyping'],
        fields: [
          { key: 'sgSeason', label: '季节粒子', aliases: '樱花 花瓣 下雪 飘雪 萤火虫 秋叶 落叶 季节特效' },
          { key: 'sgEffects', label: '全局粒子特效', aliases: '粒子效果 全局特效 网页特效 粒子动画 性能' },
          { key: 'sgClickEffect', label: '点击涟漪', aliases: '点击特效 鼠标特效 点击效果 水波纹 点击粒子' },
          { key: 'sgSplash', label: '开屏动画', aliases: '启动动画 首次加载 进入动画 品牌遮罩 开场动画 loading' },
          { key: 'sgDanmaku', label: '背景弹幕', aliases: '弹幕文字 飘字 滚动字幕 弹幕内容 背景文字' }
        ]
      }
    ]
  },
  {
    title: '作者与关于', summary: '头像、社交链接、关于页', icon: 'user',
    sections: [
      {
        title: '作者卡',
        related: ['sgSocial', 'sgAboutSignature'],
        fields: [
          { key: 'sgAuthorName', label: '博主昵称', aliases: '作者昵称 作者名字 站长名称 姓名 个人资料 侧栏 个人卡片' },
          { key: 'sgAvatarUrl', label: '头像地址', aliases: '博主头像 作者头像 站长头像 个人头像 换头像 个人卡片 侧栏 avatar' },
          { key: 'sgAuthorStatus', label: '作者状态气泡', aliases: '个人状态 博主状态 头像气泡 侧栏 表情 emoji 近况' }
        ]
      },
      {
        title: '社交链接',
        related: ['sgFrontTitle', 'sgAuthorName'],
        fields: [
          { key: 'sgSocial', label: '社交链接', aliases: '社交链接 JSON 社交图标 联系方式 个人主页 邮箱 GitHub 首屏图标 侧栏' }
        ]
      },
      {
        title: '关于页',
        related: ['sgAvatarUrl', 'sgSocial'],
        fields: [
          { key: 'sgAboutSignature', label: '短签名', aliases: '关于页 短签名 个人简介 个性签名 自我介绍 一句话 aboutSignature' },
          { key: 'sgAboutStatus', label: '状态标签', aliases: '关于页 状态标签 个人标签 近况 aboutStatus' },
          { key: 'sgAboutDoing', label: '正在做', aliases: '关于页 正在做 最近动态 近况 在做什么 aboutDoing' },
          { key: 'sgAboutLikes', label: '喜欢的事', aliases: '关于页 喜欢的事 兴趣爱好 喜好 aboutLikes' },
          { key: 'sgAboutContact', label: '联系说明', aliases: '关于页 联系说明 联系方式 联系我 邮箱 aboutContact' }
        ]
      }
    ]
  },
  {
    title: '日历与天气', summary: '欢迎卡、定位、和风天气', icon: 'calendar',
    sections: [
      {
        title: '日历',
        related: ['sgWeather', 'sgSiteCity'],
        fields: [
          { key: 'sgCalendarDetail', label: '首页详细日期', aliases: '侧栏 日历卡片 日期卡片 首页日期 大日期 农历 生肖 阴历' },
          { key: 'sgCalendarTimezone', label: '日历时区', aliases: '侧栏 日历时间 北京时间 日期 AI助手时区 时差 timezone' }
        ]
      },
      {
        title: '欢迎与定位',
        related: ['sgWeatherHost', 'sgWeatherKey'],
        fields: [
          { key: 'sgSidebarLocation', label: '首页欢迎信息', aliases: '侧栏 欢迎卡 欢迎语 访客位置 IP归属地 地理位置 站长城市' },
          { key: 'sgSiteCity', label: '站长城市', aliases: '侧栏 所在地 天气城市 城市名称 站长位置 经纬度 反查坐标 城市定位' },
          { key: 'sgGeoKey', label: '访客定位密钥', aliases: '侧栏 腾讯地图 腾讯位置服务 访客IP定位 定位key 位置服务密钥 地图密钥 API key' },
          { key: 'sgSiteLatitude', label: '站长城市纬度', aliases: '侧栏 城市坐标 经纬度 站长纬度 位置 latitude' },
          { key: 'sgSiteLongitude', label: '站长城市经度', aliases: '侧栏 城市坐标 经纬度 站长经度 位置 longitude' },
          { key: 'sgSiteTimezone', label: '站长城市时区', aliases: '侧栏 本地时间 城市时区 站长时区 天气时区 timezone' }
        ]
      },
      {
        title: '天气',
        hint: '和风天气和城市坐标查询共用同一个 Host 和凭据。',
        related: ['sgSiteCity', 'sgWeatherJwtKid'],
        fields: [
          { key: 'sgWeather', label: '首页天气', aliases: '侧栏 天气开关 天气预报 和风天气 天气卡片 日历天气' },
          { key: 'sgWeatherHost', label: '和风 API Host', aliases: '侧栏 和风天气 天气接口地址 天气域名 和风host QWeather 天气API' },
          { key: 'sgWeatherKey', label: '和风 API Key', aliases: '侧栏 和风天气密钥 天气key 天气密钥 和风密钥 天气API key QWeather' }
        ]
      },
      {
        title: '和风 JWT',
        hint: '和风 JWT 四项填齐后优先使用。采用 API Key 时可留空。',
        related: ['sgWeatherHost', 'sgWeatherKey'],
        fields: [
          { key: 'sgWeatherJwtKid', label: '和风 JWT 凭据 ID', aliases: '天气凭据 和风凭证 ID JWT kid 和风天气认证' },
          { key: 'sgWeatherDevId', label: '和风开发者 ID', aliases: '天气开发者 账号 ID JWT iss 和风天气认证' },
          { key: 'sgWeatherProjectId', label: '和风项目 ID', aliases: '天气项目编号 JWT sub 和风天气认证' },
          { key: 'sgWeatherJwtKey', label: '和风 JWT 私钥', aliases: '天气私钥 和风天气私钥 和风私钥 JWT密钥 签名 Ed25519 PEM private key' }
        ]
      }
    ]
  },
  {
    title: 'AI 日报与助手', summary: '共用模型、联网搜索、RSS', icon: 'sparkles',
    sections: [
      {
        title: '共用模型',
        hint: 'AI 日报和助手共用下方模型与密钥。联网搜索另有独立的密钥。',
        related: ['sgAiTopicMode', 'sgAiChat', 'sgAiChatWebSearch'],
        fields: [
          { key: 'sgAiProvider', label: '模型服务商', aliases: 'AI 日报 服务商 切换模型 AI助手服务商 供应商 大模型 OpenAI DeepSeek 智谱 Kimi 千问 豆包 MiniMax Claude Gemini Perplexity' },
          { key: 'sgAiKey', label: '模型 API Key', aliases: 'AI 日报 API Key AI助手密钥 AI助手key AI助手API key AI密钥 AI Key 日报密钥 模型密钥 聊天密钥 OpenAI key' },
          { key: 'sgAiEndpoint', label: '模型接口地址', aliases: 'AI 日报 接口地址 AI助手接口 AI接口 自定义接口 中转站 API地址 endpoint base url' },
          { key: 'sgAiModel', label: '模型名称', aliases: 'AI 日报 模型 AI助手模型 聊天模型 模型名 大模型 切换模型 model' }
        ]
      },
      {
        title: '联网搜索',
        hint: 'AI 日报和助手共用这套联网搜索配置。',
        related: ['sgAiKey', 'sgAiFeedsAi'],
        fields: [
          { key: 'sgAiChatWebSearch', label: '联网搜索', aliases: 'AI 助手 联网搜索 AI联网搜索 联网密钥 AI日报联网 联网开关 搜索开关 网页搜索 网络检索 Tavily' },
          { key: 'sgAiChatSearchEndpoint', label: '搜索接口地址', aliases: 'AI 助手 搜索接口地址 联网地址 搜索API 搜索服务 端点 Tavily endpoint' },
          { key: 'sgAiChatSearchKey', label: '搜索 API Key', aliases: 'AI 助手 搜索 API Key AI助手搜索密钥 搜索密钥 联网密钥 联网搜索密钥 搜索key Tavily key' }
        ]
      },
      {
        title: 'AI 日报',
        related: ['sgAiKey', 'sgAiChatWebSearch', 'sgAiFeedsAi'],
        fields: [
          { key: 'sgAiTopicMode', label: '主题来源', aliases: 'AI 日报 主题来源 自动选题 手动选题 生成方式' },
          { key: 'sgAiTopics', label: '主题与兴趣参考', aliases: 'AI 日报 主题 兴趣参考 兴趣方向 选题 话题 关键词 sgAiTopic' },
          { key: 'sgAiCount', label: '每日条数', aliases: 'AI 日报 每日条数 日报数量 文章数量 资讯条数' },
          { key: 'sgBriefingBg', label: '日报背景图', aliases: 'AI 日报 背景图 日报封面 日报卡片 横幅 轮播图 选刊封面' }
        ]
      },
      {
        title: '日报订阅源',
        related: ['sgAiKey', 'sgAiChatWebSearch'],
        fields: [
          { key: 'sgAiFeedsAi', label: '模型与应用源（RSS）', aliases: 'AI 日报 模型与应用源 RSS 左栏 订阅链接 资讯来源 Atom sgAiFeeds' },
          { key: 'sgAiFeedsPaper', label: '研究与探索源（RSS）', aliases: 'AI 日报 研究与探索源 RSS 右栏 论文来源 订阅链接 Atom sgAiFeeds' }
        ]
      },
      {
        title: 'AI 助手',
        related: ['sgAiKey', 'sgAiChatWebSearch', 'sgCalendarTimezone'],
        fields: [
          { key: 'sgAiChat', label: '显示 AI 助手', aliases: 'AI助手开关 AI聊天 AI问答 聊天机器人 悬浮按钮 助手入口' },
          { key: 'sgAiChatDaily', label: '每日问答上限', aliases: 'AI 助手 每日上限 聊天次数 问答次数 限流 配额 额度 每日限制' }
        ]
      }
    ]
  },
  {
    title: '音乐与独立页', summary: '歌单、项目、岁候、时光机', icon: 'music',
    sections: [
      {
        title: '音乐盒',
        fields: [
          { key: 'sgPlaylist', label: 'Meting 歌单接口地址', aliases: '音乐 音乐播放器 背景音乐 音乐盒 歌单地址 播放器 网易云音乐 歌单链接 音乐接口 歌曲地址 BGM' },
          { key: 'sgPlaylistLimit', label: '歌单上限', aliases: '音乐 歌单上限 歌曲数量 播放列表 曲目条数 音乐数量' }
        ]
      },
      {
        title: '项目',
        fields: [
          { key: 'sgGithubUser', label: 'GitHub 账号', aliases: 'GitHub用户名 仓库账号 项目来源 项目页 用户名' },
          { key: 'sgGithubLimit', label: '仓库上限', aliases: 'GitHub仓库上限 项目数量 仓库个数 自动模式' },
          { key: 'sgProjectList', label: '项目清单', aliases: '项目清单 项目列表 代码仓库 JSON GitHub 仓库列表 仓库选择 拉取仓库 项目封面 排序' },
          { key: 'sgProjects', label: '项目数据（兜底）', aliases: '项目 JSON 兜底 项目页数据 手填项目 自定义项目' }
        ]
      },
      {
        title: '岁候',
        fields: [
          { key: 'sgGongRing', label: '宫位入口', aliases: '岁候 宫位入口 岁轮 三候 二十四节气 十二宫 宫内环 黄道宫位' }
        ]
      },
      {
        title: '时光机',
        fields: [
          { key: 'sgTimeModels', label: '使用过的模型与占比', aliases: '时光机 使用过的模型与占比 模型比例 AI模型分布 百分比 历史记录' }
        ]
      }
    ]
  },
  {
    title: '站点与导航', summary: '图标、备案、访问统计', icon: 'sliders-h',
    sections: [
      {
        title: '导航与图标',
        hint: '需要给导航菜单分组时，在 Typecho 的独立页面里设置父子关系。',
        related: ['sgFrontTitle', 'sgSocial'],
        fields: [
          { key: 'sgNavTitle', label: '导航前缀', aliases: '网站名称 博客名 站名 导航标题 导航栏 标题前缀 顶栏文字 logo' },
          { key: 'sgNavSuffix', label: '导航分隔符', aliases: '导航栏 分割符 间隔符 站名分隔符 连接符 顶栏' },
          { key: 'sgNavAfter', label: '导航后缀', aliases: '导航栏 站名后缀 网站名称 顶栏标题 导航文字' },
          { key: 'sgFavicon', label: '网站图标', aliases: '站点图标 标签页图标 浏览器图标 favicon 网站logo 小图标' }
        ]
      },
      {
        title: '页脚',
        related: ['sgAnalytics'],
        fields: [
          { key: 'sgIcp', label: '备案号', aliases: 'ICP备案 ICP备案号 网站备案 工信部 页脚 底部备案' },
          { key: 'sgUptimeSince', label: '建站日期', aliases: '网站运行时间 网站运行天数 网站上线日期 博客生日 站点建立时间' }
        ]
      },
      {
        title: '访问统计',
        related: ['sgUptimeSince'],
        fields: [
          { key: 'sgAnalytics', label: '匿名访问统计', aliases: '数据总览 匿名访问统计 访问量 访客统计 站点统计 流量统计' }
        ]
      }
    ]
  }
];
