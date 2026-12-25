// 仅维护布局和查找信息。输入类型、默认值和保存仍由 themeConfig 注册的控件决定。
export interface Section {
  title: string;
  hint?: string;
  related?: string[];
  fields: { key: string; label: string }[];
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
          { key: 'sgFrontTitle', label: '首屏大标题' },
          { key: 'sgFrontTyping', label: '首屏打字机' }
        ]
      },
      {
        title: '宽幅卡',
        related: ['sgDefaultCover', 'sgBriefingBg'],
        fields: [
          { key: 'sgPosterMode', label: '宽幅卡内容来源' },
          { key: 'sgPoster', label: '自定义宽幅卡' }
        ]
      },
      {
        title: '文章与列表',
        related: ['sgPosterMode'],
        fields: [
          { key: 'sgDefaultCover', label: '默认文章封面' },
          { key: 'sgPageSize', label: '每页条数上限' }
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
          { key: 'sgBgLight', label: '日间壁纸' },
          { key: 'sgBgDark', label: '夜间壁纸' },
          { key: 'sgBgInterval', label: '壁纸轮播间隔' },
          { key: 'sgWallQuality', label: '上传壁纸的 WebP 质量' }
        ]
      },
      {
        title: '背景效果',
        related: ['sgBgLight', 'sgBgDark'],
        fields: [
          { key: 'sgBgBlur', label: '背景模糊' },
          { key: 'sgPalette', label: '默认配色' },
          { key: 'sgThemeColors', label: '呼吸渐变色' }
        ]
      },
      {
        title: '动画与粒子',
        related: ['sgFrontTyping'],
        fields: [
          { key: 'sgSeason', label: '季节粒子' },
          { key: 'sgEffects', label: '全局粒子特效' },
          { key: 'sgClickEffect', label: '点击涟漪' },
          { key: 'sgSplash', label: '开屏动画' },
          { key: 'sgDanmaku', label: '背景弹幕' }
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
          { key: 'sgAuthorName', label: '博主昵称' },
          { key: 'sgAvatarUrl', label: '头像地址' },
          { key: 'sgAuthorStatus', label: '作者状态气泡' }
        ]
      },
      {
        title: '社交链接',
        related: ['sgFrontTitle', 'sgAuthorName'],
        fields: [
          { key: 'sgSocial', label: '社交链接' }
        ]
      },
      {
        title: '关于页',
        related: ['sgAvatarUrl', 'sgSocial'],
        fields: [
          { key: 'sgAboutSignature', label: '短签名' },
          { key: 'sgAboutStatus', label: '状态标签' },
          { key: 'sgAboutDoing', label: '正在做' },
          { key: 'sgAboutLikes', label: '喜欢的事' },
          { key: 'sgAboutContact', label: '联系说明' },
          { key: 'sgAboutWorkCover', label: '创作配图' },
          { key: 'sgAboutLifeCover', label: '生活配图' }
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
          { key: 'sgCalendarDetail', label: '首页详细日期' },
          { key: 'sgCalendarTimezone', label: '日历时区' }
        ]
      },
      {
        title: '欢迎与定位',
        related: ['sgWeatherHost', 'sgWeatherKey'],
        fields: [
          { key: 'sgSidebarLocation', label: '首页欢迎信息' },
          { key: 'sgSiteCity', label: '站长城市' },
          { key: 'sgGeoKey', label: '访客定位密钥' },
          { key: 'sgSiteLatitude', label: '站长城市纬度' },
          { key: 'sgSiteLongitude', label: '站长城市经度' },
          { key: 'sgSiteTimezone', label: '站长城市时区' }
        ]
      },
      {
        title: '天气',
        hint: '和风天气和城市坐标查询共用同一个 Host 和凭据。',
        related: ['sgSiteCity', 'sgWeatherJwtKid'],
        fields: [
          { key: 'sgWeather', label: '首页天气' },
          { key: 'sgWeatherHost', label: '和风 API Host' },
          { key: 'sgWeatherKey', label: '和风 API Key' }
        ]
      },
      {
        title: '和风 JWT',
        hint: '和风 JWT 四项填齐后优先使用。采用 API Key 时可留空。',
        related: ['sgWeatherHost', 'sgWeatherKey'],
        fields: [
          { key: 'sgWeatherJwtKid', label: '和风 JWT 凭据 ID' },
          { key: 'sgWeatherDevId', label: '和风开发者 ID' },
          { key: 'sgWeatherProjectId', label: '和风项目 ID' },
          { key: 'sgWeatherJwtKey', label: '和风 JWT 私钥' }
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
          { key: 'sgAiProvider', label: '模型服务商' },
          { key: 'sgAiKey', label: '模型 API Key' },
          { key: 'sgAiEndpoint', label: '模型接口地址' },
          { key: 'sgAiModel', label: '模型名称' }
        ]
      },
      {
        title: '联网搜索',
        hint: 'AI 日报和助手共用这套联网搜索配置。',
        related: ['sgAiKey', 'sgAiFeedsAi'],
        fields: [
          { key: 'sgAiChatWebSearch', label: '联网搜索' },
          { key: 'sgAiChatSearchEndpoint', label: '搜索接口地址' },
          { key: 'sgAiChatSearchKey', label: '搜索 API Key' }
        ]
      },
      {
        title: 'AI 日报',
        related: ['sgAiKey', 'sgAiChatWebSearch', 'sgAiFeedsAi'],
        fields: [
          { key: 'sgAiTopicMode', label: '主题来源' },
          { key: 'sgAiTopics', label: '主题与兴趣参考' },
          { key: 'sgAiCount', label: '每日条数' },
          { key: 'sgBriefingBg', label: '日报背景图' }
        ]
      },
      {
        title: '日报订阅源',
        related: ['sgAiKey', 'sgAiChatWebSearch'],
        fields: [
          { key: 'sgAiFeedsAi', label: '模型与应用源（RSS）' },
          { key: 'sgAiFeedsPaper', label: '研究与探索源（RSS）' }
        ]
      },
      {
        title: 'AI 助手',
        related: ['sgAiKey', 'sgAiChatWebSearch', 'sgCalendarTimezone'],
        fields: [
          { key: 'sgAiChat', label: '显示 AI 助手' },
          { key: 'sgAiChatDaily', label: '每日问答上限' }
        ]
      }
    ]
  },
  {
    title: '作品集', summary: 'GitHub 仓库、展示顺序与项目内容', icon: 'code',
    sections: [
      {
        title: 'GitHub 来源',
        hint: '填写 GitHub 账号以启用仓库来源。前台数据使用缓存，账号仓库请求仅获取第一页。',
        fields: [
          { key: 'sgGithubUser', label: 'GitHub 账号' },
          { key: 'sgGithubLimit', label: '仓库上限' }
        ]
      },
      {
        title: '仓库清单与卡片覆盖',
        hint: '可拉取并勾选仓库，再在清单 JSON 中调整条目顺序、封面、简介和网站地址。写回后点击「保存设置」生效。',
        fields: [
          { key: 'sgProjectList', label: '项目清单' }
        ]
      },
      {
        title: '手动项目数据',
        hint: '页面正文数组优先于本栏。本栏有有效项目时优先于 GitHub 来源。',
        fields: [
          { key: 'sgProjects', label: '项目数据（兜底）' }
        ]
      }
    ]
  },
  {
    title: '音乐与独立页', summary: '歌单与时光机', icon: 'music',
    sections: [
      {
        title: '音乐盒',
        fields: [
          { key: 'sgPlaylist', label: 'Meting 歌单接口地址' },
          { key: 'sgPlaylistLimit', label: '歌单上限' }
        ]
      },
      {
        title: '时光机',
        fields: [
          { key: 'sgTimeModels', label: '使用过的模型与占比' }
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
          { key: 'sgNavTitle', label: '导航前缀' },
          { key: 'sgNavSuffix', label: '导航分隔符' },
          { key: 'sgNavAfter', label: '导航后缀' },
          { key: 'sgFavicon', label: '网站图标' }
        ]
      },
      {
        title: '页脚',
        related: ['sgAnalytics'],
        fields: [
          { key: 'sgIcp', label: '备案号' },
          { key: 'sgUptimeSince', label: '建站日期' }
        ]
      },
      {
        title: '访问统计',
        related: ['sgUptimeSince'],
        fields: [
          { key: 'sgAnalytics', label: '匿名访问统计' }
        ]
      }
    ]
  }
];
