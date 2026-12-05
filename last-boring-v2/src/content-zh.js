/**
 * THE LAST BORING PORTFOLIO v2 — 纯中文雕塑级叙事清单
 * 仅供 /last-boring-v2/zh/ 独立使用（零中英混排堆叠）
 */

export const CONTENT_ZH = {
  lang: 'zh',
  siblingPath: '../en/',
  siblingLabel: 'EN',

  chrome: {
    wordmark: 'jz.',
    soundOn: '声场开启',
    soundOff: '已静音',
    autoPlay: '导演巡航',
    autoPlaying: '巡航中',
    hint: '滚轮或拖拽穿行空间  ·  ← → 空格逐幕跃迁  ·  A 自动巡航  ·  M 空间声场',
    chapters: [
      '00 · 幻灯',
      '01 · 原点',
      '02 · 裸金属',
      '03 · 低延迟',
      '04 · 七器',
      '05 · 论文',
      '06 · 剧场',
      '07 · 跃迁',
      '08 · 地平线',
    ],
  },

  slide0: {
    deckHeader: '个人学术与工程履历  —  默认演示文稿 v1.0',
    slideCounter: '第 1 / 24 页',
    title: '赵敬浩  Jinghao Zhao',
    subtitle: 'Google Cloud 软件工程师  ·  加州大学洛杉矶分校（UCLA）计算机科学博士',
    bullets: [
      '当前方向：Google Cloud — GCE Bare Metal 裸金属云基础设施',
      '博士研究：网络系统与移动安全，UCLA（导师：Songwu Lu 教授）',
      '本科背景：上海交通大学 电子工程学士',
      '学术发表：12 篇同行评审顶会与期刊论文（SIGCOMM、MobiCom、NSDI、TON、TMC）',
    ],
    footerPrompt: '点击或向下滚动翻至第 2 页 →',
    soundHint: '点击任意位置，伴随空间声场进入',
    jamNotice: '页面切换异常 — 二维平面锁定已解除',
    overrideLines: [
      '十二年系统工程——从毫米级 SIM 硅片到全球裸金属云底座——',
      '岂能压扁在几张白底幻灯片里？',
      '不。我们直接潜入系统深处。',
    ],
  },

  identity: {
    kicker: '01  /  原点',
    name: 'Jinghao Zhao',
    role: '系统架构师 · 交互设计者',
    lead: '从裸金属硅片向上构建云与网络系统——',
    italic: '深潜系统底层，精雕交互表层。',
    caption: '既在乎系统在引擎盖下的确定性运转，也在乎界面落入指尖时的清澈与分寸。',
    milestones: {
      google: {
        era: '当下',
        place: 'Google Cloud',
        role: 'GCE Bare Metal 团队',
        note: '让专用物理服务器成为云原生平台的一等公民。',
      },
      ucla: {
        era: '博士',
        place: 'UCLA 计算机科学',
        role: '师从 Songwu Lu 教授',
        note: '追踪真实网络系统如何失效、自愈与逼近极限。',
      },
      sjtu: {
        era: '本科',
        place: '上海交通大学',
        role: '电子工程学士',
        note: '硬件电路、通信信号与物理层工程底座。',
      },
    },
  },

  bareMetal: {
    kicker: '02  /  GOOGLE CLOUD · GCE BARE METAL',
    headline: '专用物理硅片，',
    headlineItalic: '以云的秩序重塑。',
    body: '贯通硬件隔离边界、自动化机群生命周期，以及跨全栈可预测的高速网络表现。',
    tiers: [
      {
        index: '01',
        title: '主机与网络织物',
        detail: '专用硅片算力、高速网络互连与存储 I/O 物理边界。',
      },
      {
        index: '02',
        title: '机群生命周期',
        detail: '自动化裸机供给、编排调度与控制面安全状态迁移。',
      },
      {
        index: '03',
        title: '端到端确定性',
        detail: '大规模生产环境下的可预测延迟、故障隔离与可观测运维。',
      },
    ],
  },

  cmeWaveguide: {
    kicker: '03  /  架构落地 · 平台实践',
    headline: 'Google Cloud × 芝商所 CME',
    headlineItalic: '超低延迟全球金融交易底座。',
    body: '在 GCE Bare Metal 侧参与构建 Google Cloud 与 CME Group 联合低延迟交易平台，将物理裸机精度与确定性网络带入核心金融市场。',
    provenance: '架构背景引自 Google Cloud（U4 计算实例）与 CME Group 公开技术公报。',
    links: [
      {
        label: 'Google Cloud U4 架构纪实 ↗',
        url: 'https://cloud.google.com/blog/topics/financial-services/ultra-low-latency-solution-with-u4-enables-high-velocity-trading',
      },
      {
        label: 'CME 迁云里程碑公报 (2026.10) ↗',
        url: 'https://www.cmegroup.com/media-room/press-releases/2026/10/12/cme_group_announcescloudmigrationmilestones.html',
      },
    ],
  },

  projects: {
    seed: {
      index: '04.1',
      venue: 'ACM SIGCOMM 2022',
      name: 'SEED',
      headline: '植根 SIM 芯片的 5G 故障自愈回路。',
      body: '让 SIM 卡内嵌小程序与 5G 核心网跨层协同，即便终端彻底失联也能现场完成故障诊断与自愈恢复。',
      cta: '阅读 SIGCOMM 论文 ↗',
      url: 'https://zhaojinghao.com/docs/SEED-A%20SIM-Based%20Solution%20to%205G%20Failures.pdf',
    },
    securesim: {
      index: '04.2',
      venue: 'ACM MobiCom 2021',
      name: 'SecureSIM',
      headline: '重构 SIM 与 eSIM 的硬件级权限边界。',
      body: '在蜂窝身份的硬件信任根上重塑双向认证与细粒度访问控制，封堵底层电信凭证攻击面。',
      cta: '阅读 MobiCom 论文 ↗',
      url: 'https://dl.acm.org/doi/pdf/10.1145/3447993.3483254',
    },
    flora: {
      index: '04.3',
      venue: '开放软件定义移动网络',
      name: 'Flora',
      headline: '贯通 eSIM、空口、核心网与边缘。',
      body: '将移动通信四层基础设施完整打通的可编程软件定义移动网络架构。',
      cta: '访问 Flora 项目 ↗',
      url: 'https://project-flora.github.io/Flora/',
    },
    sonica: {
      index: '04.4',
      venue: '开放 NB-IoT 实验床',
      name: 'Sonica',
      headline: '真实空口上的开放蜂窝物联网。',
      body: '面向真实物联网终端与无线信道构建的可复现 NB-IoT 开源无线与核心网平台。',
      cta: '查看 GitHub 仓库 ↗',
      url: 'https://github.com/sonica-nbiot/sonica',
    },
    'mobile-vr': {
      index: '04.5',
      venue: 'USENIX NSDI 2021',
      name: 'Mobile VR Latency',
      headline: '削平 LTE 上行尖峰，释放无线 VR 沉浸感。',
      body: '无需终端 Root 权限的应用层主动式上行调度，显著压缩交互帧延迟。',
      cta: '阅读 NSDI 论文 ↗',
      url: 'https://www.usenix.org/system/files/nsdi21-tan.pdf',
    },
    'gpt-code-learner': {
      index: '04.6',
      venue: '开源代码智能工具',
      name: 'GPT-Code-Learner',
      headline: '以对话拆解陌生的大型代码库。',
      body: '融合代码语法树上下文检索与大语言模型，让复杂仓库的调用脉络一目了然。',
      cta: '查看开源仓库 ↗',
      url: 'https://github.com/JinghaoZhao/GPT-Code-Learner',
    },
    acemap: {
      index: '04.7',
      venue: '2,208 个研究主题  ·  19 大学科',
      name: 'Acemap',
      headline: '测绘人类学术知识的引力星图。',
      body: '横跨 19 个学科门类、连接 2,208 个研究主题演进脉络的交互式学术知识星系。',
      cta: '探索 Acemap 星图 ↗',
      url: 'https://acemap.sjtu.edu.cn/',
      disciplines: ['计算机系统', '通信网络', '移动安全', '人工智能', '集成电路', '信息论'],
    },
  },

  research: {
    kicker: '05  /  学术发表长卷  ·  2019–2023',
    headline: '十二篇顶会与期刊代表作',
    sub: 'SIGCOMM  ·  MobiCom (×4)  ·  NSDI (×2)  ·  IEEE TMC  ·  IEEE/ACM TON  ·  TOSN  ·  CNS  ·  IJCNN',
    papers: [
      {
        num: '01',
        venue: 'ACM MobiCom 2023',
        title: 'Sign-to-911: Enabling 911 Service for Sign Language Users on Assistive AR Glasses',
        authors: 'Y. Guo, Jinghao Zhao, B. Ding, C. Tan, W. Lin, Z. Tan, H. Du, J. Miyaki, S. Lu',
        url: 'https://doi.org/10.1145/3570361.3613260',
      },
      {
        num: '02',
        venue: 'USENIX NSDI 2023',
        title: 'CellDAM: User-Space, Rootless Detection and Mitigation for 5G Data Plane',
        authors: 'Z. Tan, Jinghao Zhao, B. Ding, S. Lu',
        url: 'https://www.usenix.org/system/files/nsdi23-tan.pdf',
      },
      {
        num: '03',
        venue: 'IEEE TMC 2023',
        title: 'LDRP: Device-Centric Latency Diagnostic and Reduction for Cellular Networks without Root',
        authors: 'Z. Tan, Jinghao Zhao, Y. Li, Y. Xu, S. Lu',
        url: 'https://doi.org/10.1109/TMC.2023.3267805',
      },
      {
        num: '04',
        venue: 'ACM SIGCOMM 2022',
        title: 'SEED: A SIM-Based Solution to 5G Failures',
        authors: 'Jinghao Zhao, Z. Tan, Y. Xu, Z. Zhang, S. Lu',
        url: 'https://zhaojinghao.com/docs/SEED-A%20SIM-Based%20Solution%20to%205G%20Failures.pdf',
      },
      {
        num: '05',
        venue: 'IEEE CNS 2022',
        title: '5G Messaging: System Insecurity and Defenses',
        authors: 'Jinghao Zhao, Q. Li, Z. Yuan, Z. Zhang, S. Lu',
        url: 'https://doi.org/10.1109/CNS56114.2022.9947238',
      },
      {
        num: '06',
        venue: 'IEEE/ACM TON 2022',
        title: 'Movement-Based Reliable Mobility Management for Beyond 5G Cellular Networks',
        authors: 'Z. Zhang, Y. Li, Q. Li, Jinghao Zhao, G. Baig, L. Qiu, S. Lu',
        url: 'https://doi.org/10.1109/TNET.2022.3190788',
      },
      {
        num: '07',
        venue: 'ACM TOSN 2022',
        title: 'Breaking Cellular IoT with Forged Data-Plane Signaling: Attacks and Countermeasure',
        authors: 'Z. Tan, B. Ding, Jinghao Zhao, Y. Guo, S. Lu',
        url: 'https://doi.org/10.1145/3534124',
      },
      {
        num: '08',
        venue: 'ACM MobiCom 2021',
        title: 'SecureSIM: Rethinking Authentication and Access Control for SIM/eSIM',
        authors: 'Jinghao Zhao, B. Ding, Y. Guo, Z. Tan, S. Lu',
        url: 'https://dl.acm.org/doi/10.1145/3447993.3483254',
      },
      {
        num: '09',
        venue: 'ACM MobiCom 2021',
        title: 'Data-Plane Signaling in Cellular IoT: Attacks and Defense',
        authors: 'Z. Tan, B. Ding, Jinghao Zhao, Y. Guo, S. Lu',
        url: 'https://doi.org/10.1145/3447993.3483255',
      },
      {
        num: '10',
        venue: 'ACM MobiCom 2021',
        title: 'Experience: A Five-Year Retrospective of MobileInsight',
        authors: 'Y. Li, C. Peng, Z. Zhang, Z. Tan, H. Deng, Jinghao Zhao 等',
        url: 'https://doi.org/10.1145/3447993.3448138',
      },
      {
        num: '11',
        venue: 'USENIX NSDI 2021',
        title: 'Device-Based LTE Latency Reduction at the Application Layer',
        authors: 'Z. Tan, Jinghao Zhao, Y. Li, Y. Xu, S. Lu',
        url: 'https://www.usenix.org/system/files/nsdi21-tan.pdf',
      },
      {
        num: '12',
        venue: 'IJCNN 2019',
        title: "Skip The Question You Don't Know: An Embedding Space Approach",
        authors: 'K. Chen, Jinghao Zhao',
        url: 'https://doi.org/10.1109/IJCNN.2019.8852003',
      },
    ],
  },

  worlds: {
    kicker: '06  /  交互实验与可玩博弈剧场',
    headline: '当系统理性遇见审美与博弈。',
    portals: {
      'seven-editions': {
        tag: '七日轮转视觉实验室',
        title: '七日主页变奏展厅',
        desc: '经典 · 棱镜 · 巨石 · 示波 · 银幕 · 星轨 · 空间，同源身份的七种空间演绎。',
        cta: '进入七日展厅 ↗',
        url: '../../editions/',
      },
      'daily-tech': {
        tag: '持续技术深读',
        title: '每日前沿系统札记',
        desc: '围绕 AI 推理系统、算力硅片与云底座的深度拆解归档。',
        cta: '阅读技术札记 ↗',
        url: '../../daily-tech/',
      },
      'devils-plan': {
        tag: '27 局完整可玩策略游戏',
        title: '《魔鬼的计谋 S3》竞技场',
        desc: '内置智能博弈对手的 27 款高张力推理与筹码策略网页复刻。',
        cta: '进入博弈剧场 ↗',
        url: '../../devils-plan-s3/',
      },
      'the-genius': {
        tag: '20 局经典死亡竞赛',
        title: '《游戏的法则》竞技场',
        desc: '20 款经典数学与心理博弈死亡竞赛的完整交互重制。',
        cta: '挑战死亡竞赛 ↗',
        url: '../../the-genius-death-match/',
      },
    },
  },

  scaleMarkers: {
    m0: { label: '微观数据包与硅晶门电路', sub: '32,768 枚实例化晶粒 · 移动光标扰动三维涡流力场' },
    m2: { label: '裸金属机柜与蜂窝网络织物', sub: '跨越物理主机边界的确定性调度' },
    m4: { label: '区域云骨干与知识拓扑星群', sub: '2,208 个互联学科节点与控制面协同' },
    m7: { label: '行星级轨道云底座地平线', sub: '从硅片到轨道，跨越七个数量级的连续尺度' },
  },

  finale: {
    kicker: '始终好奇下一程的风景',
    question: '下一程，我们一起构建什么？',
    sub: '一切值得铭记的系统与作品，都始于一次对话。',
    links: [
      { label: 'LinkedIn 联络 ↗', url: 'https://www.linkedin.com/in/jinghaozhao/', primary: true },
      { label: 'GitHub ↗', url: 'https://github.com/JinghaoZhao' },
      { label: 'Google Scholar ↗', url: 'https://scholar.google.com/citations?user=0JvRKBUAAAAJ' },
      { label: '完整简历 CV ↗', url: 'https://drive.google.com/file/d/1w_XJ42SjzV_rB1WRCMU-FlWVH3ZQ_RF9/view?usp=sharing' },
      { label: '返回主站 zhaojinghao.com ↗', url: 'https://zhaojinghao.com/?stay=1' },
    ],
    replay: '↺ 重新穿行全程',
  },
};
