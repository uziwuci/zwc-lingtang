/**
 * 赛博灵堂前端可配置项
 * 修改此文件即可快速更换人物信息、挽联、花圈落款、照片裁剪焦点与背景音乐路径
 */
window.MEMORIAL_CONFIG = {
  siteTitle: '张伟城赛博灵堂',
  plaqueName: '张伟城',
  plaqueTag: '死的猥琐',
  plaqueDates: '2026年12月26号已死，不用怀念',

  coupletTop: '永不超生',
  coupletLeft: '死轻于鸿毛',
  coupletRight: '生活的像狗',

  // 左右大型中式花圈挽带落款
  wreaths: {
    left: {
      top: '全班同学',
      bottom: '敬挽',
    },
    right: {
      top: '沉痛悼念',
      bottom: '痛失冤种',
    },
  },

  // 遗像路径与居中面部裁剪参数
  // 原图 1500x2000，面部中心约在 (34%, 44%)，通过放大和平移居中并裁掉右下角前景遮挡物
  portraitUrl: '/portrait.jpg',
  portraitAlt: '张伟城黑白纪念遗像',
  portraitFocus: {
    scale: 1.52,
    offsetX: '16%',
    offsetY: '6%',
  },

  // 可选本地哀乐 / 唢呐音频文件，放入 public/bgm.mp3 即可启用；不存在时静默不报错
  bgmUrl: '/bgm.mp3',

  // 磕头大字飘窗文案
  kowtowBannerText: '咚！咚！咚！心诚则灵',

  // 仪式飘字文案（每次点击随机抽选一条）
  ritualMessages: {
    incense: [
      '香火 +1',
      '心诚则灵',
      '已托梦收到',
      '赛博功德 +1',
      'Wi-Fi 已连通彼岸',
      '大哥一路走好',
      '九泉之下甚感欣慰',
      '香烟袅袅，信号满格',
    ],
    flower: [
      '白菊 +1',
      '花香直达赛博彼岸',
      '好兄弟有心了',
      '一朵菊花寄哀思',
      '电子花圈已到账',
    ],
    kowtow: [
      '咚！咚！咚！心诚则灵',
      '电子磕头 +1',
      '心意已同步云端',
      '孝心感动机房',
    ],
  },

  // 界面文案与限制
  defaultNickname: '匿名好兄弟',
  maxNicknameLength: 24,
  maxMessageLength: 200,
  messagesPageSize: 10,
  ritualCooldownMs: 1200,
};
