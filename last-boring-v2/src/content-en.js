/**
 * THE LAST BORING PORTFOLIO v2 — PURE ENGLISH EDITORIAL MANIFEST
 * Used exclusively by /last-boring-v2/en/
 */

export const CONTENT_EN = {
  lang: 'en',
  siblingPath: '../zh/',
  siblingLabel: '中文',

  chrome: {
    wordmark: 'jz.',
    soundOn: 'Sound On',
    soundOff: 'Muted',
    autoPlay: 'Director Flight',
    autoPlaying: 'Flying',
    hint: 'Scroll or drag through space  ·  ← → Space to step  ·  A auto-flight  ·  M sound',
    chapters: [
      '00 · Slide',
      '01 · Origin',
      '02 · Bare Metal',
      '03 · Velocity',
      '04 · Systems',
      '05 · Research',
      '06 · Worlds',
      '07 · Scale',
      '08 · Horizon',
    ],
  },

  slide0: {
    deckHeader: 'PERSONAL OVERVIEW  —  STATIC DECK v1.0',
    slideCounter: 'Slide 1 of 24',
    title: 'Jinghao Zhao',
    subtitle: 'Software Engineer, Google Cloud  ·  Ph.D. in Computer Science, UCLA',
    bullets: [
      'Current Focus: Google Cloud — GCE Bare Metal Infrastructure',
      'Doctoral Research: Networked Systems & Mobile Security, UCLA (Prof. Songwu Lu)',
      'Undergraduate: B.S. in Electronic Engineering, Shanghai Jiao Tong University',
      'Selected Record: 12 Peer-Reviewed Publications (SIGCOMM, MobiCom, NSDI, TON, TMC)',
    ],
    footerPrompt: 'Click or scroll for Slide 2 →',
    soundHint: 'Click anywhere to enter with spatial audio',
    jamNotice: 'SLIDE TRANSITION FAULT — PERSPECTIVE LOCK RELEASED',
    overrideLines: [
      'Twelve years of systems—from SIM silicon to bare-metal clouds—',
      'compressed onto flat white rectangles?',
      'No. Step inside the stack.',
    ],
  },

  identity: {
    kicker: '01  /  ORIGIN',
    name: 'Jinghao Zhao',
    role: 'Engineer & Designer',
    lead: 'Architecting cloud and networked systems from bare metal up—',
    italic: 'with an eye for clarity, craft, and interaction.',
    caption: 'Deep in the stack. Deliberate on the surface.',
    milestones: {
      google: {
        era: 'NOW',
        place: 'Google Cloud',
        role: 'GCE Bare Metal',
        note: 'Dedicated physical machines as first-class cloud citizens.',
      },
      ucla: {
        era: 'PH.D.',
        place: 'UCLA Computer Science',
        role: 'Advised by Prof. Songwu Lu',
        note: 'Tracing how real networked systems fail, recover, and perform.',
      },
      sjtu: {
        era: 'B.S.',
        place: 'Shanghai Jiao Tong Univ.',
        role: 'Electronic Engineering',
        note: 'Hardware, signals, and physical-layer foundations.',
      },
    },
  },

  bareMetal: {
    kicker: '02  /  GOOGLE CLOUD · GCE BARE METAL',
    headline: 'Dedicated silicon,',
    headlineItalic: 'architected for the cloud.',
    body: 'Bridging physical hardware boundaries, automated fleet lifecycle, and predictable fabric behavior across the stack.',
    tiers: [
      {
        index: '01',
        title: 'Host & Fabric',
        detail: 'Dedicated silicon, high-speed networking & storage I/O boundaries.',
      },
      {
        index: '02',
        title: 'Fleet Lifecycle',
        detail: 'Automated provisioning, orchestration & safe control-plane transitions.',
      },
      {
        index: '03',
        title: 'End-to-End Behavior',
        detail: 'Predictable latency, fault isolation & operability at scale.',
      },
    ],
  },

  cmeWaveguide: {
    kicker: '03  /  IN PRACTICE · PLATFORM ARCHITECTURE',
    headline: 'Google Cloud × CME Group',
    headlineItalic: 'Ultra-low-latency financial markets.',
    body: 'Contributing on the GCE Bare Metal side to bring dedicated physical compute and deterministic networking to global financial markets.',
    provenance: 'Public platform context via Google Cloud (U4 compute) & CME Group.',
    links: [
      {
        label: 'Google Cloud U4 Architecture ↗',
        url: 'https://cloud.google.com/blog/topics/financial-services/ultra-low-latency-solution-with-u4-enables-high-velocity-trading',
      },
      {
        label: 'CME Migration Milestone (Oct 2026) ↗',
        url: 'https://www.cmegroup.com/media-room/press-releases/2026/10/12/cme_group_announcescloudmigrationmilestones.html',
      },
    ],
  },

  projects: {
    seed: {
      index: '04.1',
      venue: 'ACM SIGCOMM 2022',
      name: 'SEED',
      headline: '5G self-recovery anchored inside the SIM.',
      body: 'Coordinating SIM-level applets with the 5G core to diagnose and heal failures even when the device loses data connectivity.',
      cta: 'Read SIGCOMM Paper ↗',
      url: 'https://zhaojinghao.com/docs/SEED-A%20SIM-Based%20Solution%20to%205G%20Failures.pdf',
    },
    securesim: {
      index: '04.2',
      venue: 'ACM MobiCom 2021',
      name: 'SecureSIM',
      headline: 'Cryptographic access control for SIM & eSIM.',
      body: 'Rethinking authentication and fine-grained privilege isolation at the hardware root of cellular identity.',
      cta: 'Read MobiCom Paper ↗',
      url: 'https://dl.acm.org/doi/pdf/10.1145/3447993.3483254',
    },
    flora: {
      index: '04.3',
      venue: 'OPEN SDN MOBILE STACK',
      name: 'Flora',
      headline: 'Programmable across eSIM, radio, core & edge.',
      body: 'A unified software-defined mobile network spanning all four strata of cellular infrastructure.',
      cta: 'Explore Project Flora ↗',
      url: 'https://project-flora.github.io/Flora/',
    },
    sonica: {
      index: '04.4',
      venue: 'OPEN NB-IoT TESTBED',
      name: 'Sonica',
      headline: 'Real-device cellular IoT in the open.',
      body: 'An open narrowband-IoT radio and core network engineered for reproducible experiments over live airwaves.',
      cta: 'View on GitHub ↗',
      url: 'https://github.com/sonica-nbiot/sonica',
    },
    'mobile-vr': {
      index: '04.5',
      venue: 'USENIX NSDI 2021',
      name: 'Mobile VR Latency',
      headline: 'Taming LTE uplink spikes for interactive VR.',
      body: 'Proactive application-layer uplink scheduling without device root—cutting frame delay for fluid immersion.',
      cta: 'Read NSDI Paper ↗',
      url: 'https://www.usenix.org/system/files/nsdi21-tan.pdf',
    },
    'gpt-code-learner': {
      index: '04.6',
      venue: 'OPEN-SOURCE DEVELOPER TOOL',
      name: 'GPT-Code-Learner',
      headline: 'Conversing with unfamiliar codebases.',
      body: 'Structural context retrieval paired with LLMs to trace architecture across complex repositories.',
      cta: 'View Repository ↗',
      url: 'https://github.com/JinghaoZhao/GPT-Code-Learner',
    },
    acemap: {
      index: '04.7',
      venue: '2,208 TOPICS  ·  19 DISCIPLINES',
      name: 'Acemap',
      headline: 'Mapping the topology of human research.',
      body: 'An interactive academic knowledge galaxy connecting 2,208 research topics across 19 scholarly disciplines.',
      cta: 'Launch Acemap ↗',
      url: 'https://acemap.sjtu.edu.cn/',
      disciplines: ['Systems', 'Networking', 'Security', 'AI', 'Silicon', 'Information Theory'],
    },
  },

  research: {
    kicker: '05  /  PUBLISHED RESEARCH  ·  2019–2023',
    headline: 'Twelve Peer-Reviewed Works',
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
        authors: 'Y. Li, C. Peng, Z. Zhang, Z. Tan, H. Deng, Jinghao Zhao, et al.',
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
    kicker: '06  /  INTERACTION CRAFT & PLAYABLE WORLDS',
    headline: 'Where Systems Rigor Meets Play.',
    portals: {
      'seven-editions': {
        tag: '7 DAILY EDITIONS',
        title: 'Rotating Homepage Atelier',
        desc: 'Classic · Prism · Monolith · Scope · Cinema · Orbital · Spatial.',
        cta: 'Enter Atelier ↗',
        url: '../../editions/',
      },
      'daily-tech': {
        tag: 'DEEP-READ ARCHIVE',
        title: 'Daily Technology Dispatches',
        desc: 'Architectural synthesis on AI inference, silicon, and cloud systems.',
        cta: 'Read Dispatches ↗',
        url: '../../daily-tech/',
      },
      'devils-plan': {
        tag: '27 PLAYABLE GAMES',
        title: "The Devil's Plan S3 Arena",
        desc: 'Full browser simulations of 27 high-stakes game-theory matches.',
        cta: 'Play Arena ↗',
        url: '../../devils-plan-s3/',
      },
      'the-genius': {
        tag: '20 DEATH MATCHES',
        title: 'The Genius (S1–S4) Arena',
        desc: 'Interactive psychological & mathematical Death Match archive.',
        cta: 'Enter Matches ↗',
        url: '../../the-genius-death-match/',
      },
    },
  },

  scaleMarkers: {
    m0: { label: 'SINGLE PACKET & SILICON GATE', sub: '32,768 instanced nodes · move cursor to perturb field' },
    m2: { label: 'BARE-METAL RACK & CELLULAR FABRIC', sub: 'Deterministic scheduling across host boundaries' },
    m4: { label: 'REGIONAL CLOUD & KNOWLEDGE TOPOLOGY', sub: '2,208 interconnected disciplines & control planes' },
    m7: { label: 'PLANETARY BACKBONE HORIZON', sub: 'Four orders of magnitude from silicon to orbit' },
  },

  finale: {
    kicker: "ALWAYS CURIOUS ABOUT WHAT'S NEXT",
    question: 'What should we build next?',
    sub: 'Good things start with a conversation.',
    links: [
      { label: 'LinkedIn ↗', url: 'https://www.linkedin.com/in/jinghaozhao/', primary: true },
      { label: 'GitHub ↗', url: 'https://github.com/JinghaoZhao' },
      { label: 'Google Scholar ↗', url: 'https://scholar.google.com/citations?user=0JvRKBUAAAAJ' },
      { label: 'CV ↗', url: 'https://drive.google.com/file/d/1w_XJ42SjzV_rB1WRCMU-FlWVH3ZQ_RF9/view?usp=sharing' },
      { label: 'zhaojinghao.com ↗', url: 'https://zhaojinghao.com/?stay=1' },
    ],
    replay: '↺ Replay Flight',
  },
};
