/**
 * Hidden Word (隐藏词语 / 히든 워드) — Offline Bilingual Semantic Engine & Deterministic Rules
 * Day 5 Main Match (EP 11) · The Devil's Plan Season 3: Dead Again
 *
 * Pure ES module: zero DOM dependencies, zero external APIs, deterministic via ctx.rng.
 */

export const ENVELOPE_SIZE = 5;
export const MAX_HINTS = 10;
export const OVERLOAD_THRESHOLD = 95.0;
export const STARTING_PIECES = 2;

export const CATEGORIES = [
  { id: 'nature', zh: '自然天象', en: 'Nature' },
  { id: 'food', zh: '饮食风味', en: 'Food & Drink' },
  { id: 'objects', zh: '日常器物', en: 'Objects' },
  { id: 'places', zh: '建筑场所', en: 'Places' },
  { id: 'tech', zh: '科技探索', en: 'Tech & Sci' },
  { id: 'concept', zh: '情感观念', en: 'Concepts' },
  { id: 'animals', zh: '飞禽走兽', en: 'Animals' },
  { id: 'culture', zh: '文化艺术', en: 'Arts & Sport' },
];

/**
 * 16-dim semantic vector axes (0..10):
 * [0:living, 1:natural, 2:edible, 3:handheld, 4:spatial, 5:tech, 6:abstract, 7:warm,
 *  8:cold, 9:bright, 10:loud, 11:fluid, 12:ancient, 13:social, 14:danger, 15:precious]
 *
 * Compact target builder: [id, zh, en, cat, vec16, [[zh, en, sim], ...]]
 */
const RAW_LEXICON = [
  // ===== 1. NATURE (8) =====
  ['volcano', '火山', 'volcano', 'nature', [0,10,0,0,7,0,1,10,0,8,9,4,9,1,10,2], [
    ['岩浆','magma',96.4],['熔岩','lava',95.6],['火山口','crater',91.2],['喷发','eruption',88.5],
    ['灰烬','ash',79.4],['地震','earthquake',74.8],['地热','geothermal',71.3],['硫磺','sulfur',68.6],
    ['山脉','mountain',66.2],['岛屿','island',59.4],['黑曜石','obsidian',64.5],['烟雾','smoke',57.2],
    ['温泉','hot spring',54.8],['岩石','rock',52.1],['庞贝','pompeii',62.7],['烈焰','flame',61.9],
    ['悬崖','cliff',44.3],['雷电','lightning',38.6],['沙漠','desert',34.2],['海洋','ocean',28.5],
  ]],
  ['glacier', '冰川', 'glacier', 'nature', [0,10,0,0,8,0,1,0,10,7,2,8,9,0,6,4], [
    ['冰山','iceberg',95.8],['冰河','ice sheet',95.2],['极地','polar',89.4],['雪峰','snowpeak',84.6],
    ['寒霜','frost',78.2],['南极','antarctica',82.5],['峡湾','fjord',76.4],['融雪','meltwater',72.8],
    ['雪崩','avalanche',69.5],['寒风','blizzard',64.1],['企鹅','penguin',58.3],['北极熊','polar bear',56.9],
    ['水晶','crystal',51.4],['河流','river',48.7],['冬季','winter',61.2],['雾气','mist',41.6],
    ['海洋','ocean',45.2],['山谷','valley',53.8],['礁石','reef',33.4],['气候','climate',47.9],
  ]],
  ['rainbow', '彩虹', 'rainbow', 'nature', [0,10,0,0,4,0,4,5,3,10,0,5,6,3,0,7], [
    ['霓虹','iridescence',95.4],['七色光','spectrum',91.6],['棱镜','prism',86.4],['折射','refraction',82.7],
    ['骤雨','shower',76.8],['晴空','sunshine',73.5],['云层','cloud',67.2],['瀑布','waterfall',64.8],
    ['水雾','spray',69.3],['桥梁','bridge',55.4],['画笔','palette',49.2],['童话','fairytale',52.6],
    ['黎明','dawn',48.1],['极光','aurora',74.2],['阳光','sunlight',71.4],['天空','sky',63.9],
    ['蝴蝶','butterfly',39.8],['微风','breeze',36.5],['露珠','dew',58.1],['星辰','star',34.7],
  ]],
  ['eclipse', '日食', 'eclipse', 'nature', [0,10,0,0,6,3,5,4,5,8,1,0,10,4,3,8], [
    ['日冕','corona',95.5],['月影','umbra',92.4],['天狗','syzygy',88.6],['月球','moon',84.2],
    ['太阳','sun',83.5],['轨道','orbit',78.9],['天文','astronomy',76.4],['暮色','twilight',71.2],
    ['望远镜','telescope',68.5],['星象','astrology',63.7],['黑夜','darkness',65.4],['光环','halo',74.8],
    ['宇宙','cosmos',61.3],['预言','prophecy',52.6],['阴影','shadow',69.1],['潮汐','tide',49.8],
    ['流星','meteor',54.2],['指南针','compass',32.4],['沙漠','desert',27.1],['时钟','clock',41.5],
  ]],
  ['desert', '沙漠', 'desert', 'nature', [1,10,0,0,9,0,2,10,2,9,2,1,8,1,7,2], [
    ['沙丘','dune',95.9],['戈壁','gobi',93.4],['绿洲','oasis',89.2],['骆驼','camel',86.7],
    ['海市蜃楼','mirage',84.5],['撒哈拉','sahara',87.8],['仙人掌','cactus',81.3],['干旱','drought',78.4],
    ['沙暴','sandstorm',82.6],['烈日','scorching sun',74.2],['金字塔','pyramid',69.5],['商队','caravan',67.8],
    ['蝎子','scorpion',65.2],['峡谷','canyon',59.4],['黄沙','sand',88.1],['风化','erosion',56.3],
    ['草原','steppe',46.8],['星空','starry sky',43.5],['旅人','nomad',54.7],['荒野','wilderness',62.1],
  ]],
  ['waterfall', '瀑布', 'waterfall', 'nature', [0,10,0,0,8,0,2,3,7,6,9,10,8,2,5,5], [
    ['飞瀑','cascade',96.2],['激流','rapids',91.4],['悬崖','cliff',85.6],['水帘','curtain of water',88.3],
    ['深潭','pool',81.2],['水雾','mist',79.6],['溪流','stream',76.4],['河谷','gorge',74.8],
    ['彩虹','rainbow',68.5],['奔腾','torrent',77.3],['岩石','boulder',62.1],['轰鸣','roar',66.4],
    ['森林','forest',58.7],['温泉','spring',54.2],['水坝','dam',57.9],['漂流','rafting',55.6],
    ['湖泊','lake',59.8],['雨林','rainforest',61.4],['浪花','foam',64.2],['微风','breeze',39.1],
  ]],
  ['aurora', '极光', 'aurora', 'nature', [0,10,0,0,6,2,5,1,9,10,1,3,7,2,1,9], [
    ['北极光','northern lights',97.1],['磁暴','geomagnetic',91.8],['极夜','polar night',88.4],['太阳风','solar wind',86.2],
    ['冰岛','iceland',81.5],['星空','starfield',78.4],['霓裳','ribbon',72.6],['挪威','norway',77.3],
    ['大气层','atmosphere',74.9],['雪原','tundra',69.2],['寒夜','frost night',67.5],['翡翠','emerald glow',64.8],
    ['宇宙','universe',61.7],['彩虹','rainbow',71.2],['流星','meteor',66.4],['帐篷','camp',48.3],
    ['指南针','compass',52.6],['梦境','dream',46.9],['镜面','reflection',43.2],['雪橇','sled',49.5],
  ]],
  ['tornado', '龙卷风', 'tornado', 'nature', [0,10,0,0,7,0,1,4,4,2,10,5,6,1,10,0], [
    ['飓风','cyclone',95.4],['漏斗云','funnel cloud',93.8],['漩涡','vortex',89.6],['风暴','tempest',86.2],
    ['台风','typhoon',87.4],['狂风','gale',82.5],['雷暴','thunderstorm',79.3],['平原','prairie',68.7],
    ['警报','siren',71.4],['残骸','debris',69.8],['气压','barometer',66.2],['乌云','stormcloud',74.5],
    ['避难所','shelter',64.1],['闪电','lightning',67.9],['尘埃','dust',58.4],['灾难','disaster',73.6],
    ['海啸','tsunami',65.3],['雨滴','rain',51.2],['屋顶','roof',47.6],['气候','weather',56.8],
  ]],

  // ===== 2. FOOD & DRINK (8) =====
  ['coffee', '咖啡', 'coffee', 'food', [1,4,10,6,2,2,2,9,3,2,2,9,7,8,1,5], [
    ['浓缩','espresso',96.3],['拿铁','latte',95.1],['咖啡豆','roast bean',91.8],['咖啡因','caffeine',89.4],
    ['烘焙','roasting',85.2],['苦味','bitterness',78.6],['手冲','pour-over',84.3],['摩卡','mocha',86.7],
    ['清晨','morning',73.4],['提神','awake',75.8],['焦糖','caramel',67.2],['奶泡','foam',74.1],
    ['茶杯','mug',69.5],['书店','cafe',77.9],['可可','cocoa',68.4],['红茶','black tea',65.2],
    ['熬夜','night owl',61.8],['香气','aroma',72.3],['砂糖','sugar',58.6],['面包','pastry',56.4],
  ]],
  ['chocolate', '巧克力', 'chocolate', 'food', [0,3,10,7,0,0,3,7,2,2,0,3,7,7,0,7], [
    ['可可','cocoa',96.1],['松露','truffle',91.5],['甜点','dessert',86.4],['黑巧','cacao',94.2],
    ['焦糖','caramel',81.2],['融化','melt',78.5],['情人节','valentine',77.8],['奶油','cream',74.3],
    ['坚果','hazelnut',72.6],['糖果','candy',82.9],['蛋糕','cake',79.4],['苦甜','bittersweet',75.1],
    ['瑞士','switzerland',68.7],['烘焙','bakery',66.2],['香草','vanilla',69.5],['礼盒','gift box',63.4],
    ['咖啡','coffee',64.8],['蜂蜜','honey',57.3],['草莓','strawberry',59.6],['冰淇淋','ice cream',68.1],
  ]],
  ['ramen', '拉面', 'ramen', 'food', [0,2,10,5,1,0,1,10,0,3,4,9,7,7,0,3], [
    ['豚骨','tonkotsu',95.7],['面条','noodles',93.4],['高汤','broth',89.6],['叉烧','chashu',88.2],
    ['溏心蛋','soft egg',84.5],['海苔','nori',79.8],['味噌','miso',82.4],['筷子','chopsticks',77.6],
    ['宵夜','midnight snack',75.2],['葱花','scallion',73.9],['乌冬','udon',81.3],['热气','steam',69.4],
    ['辣椒油','chili oil',67.8],['瓷碗','bowl',71.5],['居酒屋','izakaya',66.2],['饺子','gyoza',72.1],
    ['鲜味','umami',76.4],['食堂','diner',62.3],['小麦','wheat',56.8],['咖喱','curry',59.5],
  ]],
  ['honey', '蜂蜜', 'honey', 'food', [2,9,10,4,0,0,2,7,0,7,1,9,9,4,1,7], [
    ['蜂巢','honeycomb',96.4],['花蜜','nectar',95.3],['蜜蜂','bee',91.7],['琥珀','amber',81.4],
    ['甜味','sweetness',84.6],['花粉','pollen',82.8],['金黄','golden',77.5],['糖浆','syrup',83.2],
    ['黏稠','viscous',76.4],['黑熊','bear',69.8],['花朵','blossom',74.2],['柠檬','lemon',68.5],
    ['果酱','jam',75.1],['松饼','pancake',67.3],['玻璃罐','jar',64.9],['润喉','soothing',62.4],
    ['森林','forest',54.8],['枫糖','maple',78.6],['牛奶','milk',59.2],['蜡烛','beeswax',66.7],
  ]],
  ['cheese', '奶酪', 'cheese', 'food', [1,4,10,5,0,0,1,5,4,6,0,2,8,6,0,6], [
    ['芝士','cheddar',96.5],['发酵','fermentation',88.4],['乳制品','dairy',91.2],['披萨','pizza',85.6],
    ['红酒','red wine',81.3],['牛奶','milk',84.7],['奶油','butter',82.5],['法国','france',73.4],
    ['帕玛森','parmesan',89.6],['火锅','fondue',83.8],['老鼠','mouse',71.2],['三明治','sandwich',74.9],
    ['面包','bread',72.6],['牧场','pasture',64.5],['浓香','savory',69.8],['切片','slice',66.3],
    ['意大利面','pasta',73.2],['酸奶','yogurt',70.4],['地窖','cellar',59.7],['葡萄','grape',62.1],
  ]],
  ['sushi', '寿司', 'sushi', 'food', [1,5,10,6,1,0,2,2,7,5,1,3,8,7,1,7], [
    ['刺身','sashimi',95.4],['握寿司','nigiri',96.8],['芥末','wasabi',89.6],['海苔','seaweed',87.4],
    ['醋饭','vinegar rice',91.2],['三文鱼','salmon',86.5],['金枪鱼','tuna',85.8],['酱油','soy sauce',82.3],
    ['鳗鱼','eel',79.4],['鱼子','roe',81.6],['姜片','ginger',74.2],['回转','conveyor',72.8],
    ['刀工','knife craft',69.5],['海鲜','seafood',83.7],['清酒','sake',73.1],['木板','geta board',64.3],
    ['海洋','ocean',58.6],['竹帘','bamboo mat',71.4],['抹茶','matcha',56.9],['居酒屋','izakaya',63.8],
  ]],
  ['popcorn', '爆米花', 'popcorn', 'food', [0,3,10,6,1,0,1,8,0,6,6,0,4,8,0,1], [
    ['电影院','cinema',92.4],['玉米粒','kernel',95.6],['焦糖','caramel',86.3],['黄油','butter',84.7],
    ['纸桶','bucket',81.2],['酥脆','crunchy',79.5],['银幕','screen',76.8],['零食','snack',85.4],
    ['膨化','puffed',88.2],['微波炉','microwave',77.4],['咸味','salty',71.6],['游乐园','carnival',73.8],
    ['薯片','chips',74.2],['可乐','soda',78.6],['爆裂','pop',82.9],['玉米','corn',91.5],
    ['夜晚','movie night',64.3],['棉花糖','cotton candy',68.7],['热气','warm',54.2],['沙发','couch',58.9],
  ]],
  ['tea', '茶叶', 'tea', 'food', [2,9,9,5,1,0,4,8,2,4,1,8,10,8,0,7], [
    ['绿茶','green tea',95.8],['茶道','tea ceremony',92.4],['龙井','oolong',91.6],['沸水','boiling water',84.5],
    ['紫砂壶','teapot',88.3],['清香','fragrance',82.7],['抹茶','matcha',87.2],['回甘','aftertaste',81.4],
    ['茶园','plantation',83.6],['嫩芽','leaf bud',79.5],['红茶','black tea',90.8],['陶瓷','porcelain',74.2],
    ['禅意','zen',71.8],['普洱','puerh',86.4],['咖啡','coffee',68.9],['点心','dim sum',66.5],
    ['山雾','mountain mist',64.2],['竹林','bamboo',58.7],['下午','afternoon',63.1],['杯盏','cup',72.6],
  ]],

  // ===== 3. OBJECTS (8) =====
  ['compass', '指南针', 'compass', 'objects', [0,3,0,9,3,6,4,2,4,5,1,2,9,2,2,6], [
    ['罗盘','magnetic needle',96.5],['北极','north pole',91.4],['磁铁','magnet',89.6],['航海','navigation',88.2],
    ['地图','map',85.7],['方向','direction',87.4],['经纬度','coordinates',81.3],['探险','expedition',78.6],
    ['指针','needle',84.2],['荒野','wilderness',71.5],['帆船','sailship',74.8],['星辰','polaris',72.3],
    ['表盘','dial',73.9],['黄铜','brass',69.4],['迷路','lost',67.8],['雷达','radar',65.2],
    ['灯塔','lighthouse',68.4],['望远镜','spyglass',73.1],['旅途','journey',61.7],['沙漠','desert',52.4],
  ]],
  ['hourglass', '沙漏', 'hourglass', 'objects', [0,2,0,8,1,2,7,4,3,4,1,5,10,2,2,6], [
    ['计时器','sandglass',96.8],['细沙','fine sand',92.5],['时间','time',89.4],['流逝','passage',86.7],
    ['倒计时','countdown',88.2],['玻璃','glass bulb',81.6],['时钟','clock',84.3],['翻转','flip',78.5],
    ['秒表','stopwatch',79.8],['沙粒','grain',83.4],['期限','deadline',74.6],['古老','antique',71.2],
    ['漏斗','funnel',76.9],['命运','destiny',62.8],['静止','stillness',56.4],['怀表','pocket watch',75.3],
    ['瓶颈','neck',69.1],['黄铜','brass frame',65.7],['沙漠','desert',54.2],['记忆','memory',51.8],
  ]],
  ['umbrella', '雨伞', 'umbrella', 'objects', [0,2,0,9,2,1,1,2,6,3,2,7,6,4,1,2], [
    ['遮雨','raincoat',91.4],['伞骨','ribs',95.2],['骤雨','downpour',86.7],['手柄','handle',82.4],
    ['阳伞','parasol',95.8],['雨滴','raindrop',84.3],['折叠','folding',81.6],['乌云','overcast',74.5],
    ['防水','waterproof',79.8],['长靴','rain boots',76.2],['梅雨','monsoon',73.9],['站台','bus stop',61.4],
    ['水洼','puddle',71.8],['狂风','gust',68.2],['庇护','shelter',67.5],['街道','street',58.3],
    ['屋檐','eaves',66.4],['彩虹','rainbow',55.7],['风衣','trench coat',64.1],['清晨','commute',49.6],
  ]],
  ['mirror', '镜子', 'mirror', 'objects', [0,1,0,7,3,2,6,2,5,9,0,3,8,4,2,6], [
    ['倒影','reflection',95.6],['玻璃','silvered glass',91.4],['镜像','symmetry',89.8],['梳妆台','vanity',84.2],
    ['折射','optics',81.5],['影像','image',85.3],['自省','self-view',76.4],['万花筒','kaleidoscope',79.2],
    ['相框','frame',71.8],['湖面','still lake',73.6],['魔镜','looking glass',93.4],['迷宫','maze',64.7],
    ['光芒','glint',72.1],['双眼','gaze',66.5],['双胞胎','twin',63.8],['舞台','dressing room',59.4],
    ['裂纹','shatter',68.2],['水晶','crystal',67.3],['画作','portrait',65.9],['幻象','illusion',74.5],
  ]],
  ['key', '钥匙', 'key', 'objects', [0,0,0,10,2,3,5,2,5,5,2,0,9,3,2,7], [
    ['锁孔','keyhole',95.9],['门锁','padlock',94.2],['保险箱','safe',86.4],['密码','passcode',84.7],
    ['黄铜','brass',78.5],['开启','unlock',88.9],['钥匙扣','keychain',91.3],['秘密','secret',79.6],
    ['大门','door',81.2],['齿痕','notches',83.5],['宝箱','treasure chest',77.8],['线索','clue',74.2],
    ['监狱','prison',68.5],['地牢','dungeon',66.9],['玄关','foyer',62.4],['卡片','keycard',82.1],
    ['工具','tool',63.7],['答案','solution',71.4],['金牌','emblem',56.8],['铁匠','locksmith',76.3],
  ]],
  ['telescope', '望远镜', 'telescope', 'objects', [0,2,0,7,4,9,3,1,5,8,0,0,7,2,1,7], [
    ['天文台','observatory',93.4],['镜片','lens',91.8],['星空','stars',88.5],['双筒','binoculars',95.6],
    ['放大','magnify',86.2],['星云','nebula',83.4],['伽利略','galileo',87.1],['焦距','focus',84.6],
    ['月球','moon',81.3],['航海','lookout',76.8],['三脚架','tripod',79.2],['行星','planet',82.7],
    ['显微镜','microscope',78.4],['远方','horizon',75.1],['夜空','night sky',80.9],['宇宙','cosmos',77.5],
    ['折射','refraction',74.3],['日食','eclipse',71.6],['指南针','compass',64.8],['灯塔','lighthouse',59.2],
  ]],
  ['lantern', '灯笼', 'lantern', 'objects', [0,1,0,8,3,2,3,9,1,10,1,0,9,7,2,5], [
    ['纸灯','paper lamp',96.1],['烛火','candlelight',91.5],['夜市','night market',84.6],['元宵','festival',87.2],
    ['微光','glow',85.4],['竹篾','bamboo frame',82.8],['提灯','hand lamp',94.5],['火光','flame',81.3],
    ['古街','old town',76.4],['红绸','red silk',78.9],['油灯','oil lamp',88.7],['祈福','wish',74.2],
    ['孔明灯','sky lantern',92.3],['长夜','night',73.5],['屋檐','eaves',71.8],['灯塔','beacon',69.4],
    ['萤火虫','firefly',66.2],['温暖','warmth',72.1],['烟火','fireworks',68.5],['庙会','temple fair',75.6],
  ]],
  ['violin', '小提琴', 'violin', 'objects', [0,2,0,9,1,1,5,6,2,4,9,2,9,7,0,9], [
    ['琴弓','bow',95.8],['琴弦','strings',94.2],['交响乐','symphony',89.6],['松香','rosin',91.4],
    ['大提琴','cello',92.7],['乐谱','sheet music',85.3],['音乐厅','concert hall',84.6],['弦乐','string quartet',90.5],
    ['指板','fingerboard',86.2],['优雅','elegance',76.4],['旋律','melody',83.8],['钢琴','piano',79.5],
    ['木材','spruce wood',72.3],['独奏','solo',81.7],['莫扎特','mozart',78.9],['吉他','guitar',77.2],
    ['指挥棒','baton',74.6],['歌剧','opera',71.4],['节拍器','metronome',73.8],['舞台','stage',70.2],
  ]],

  // ===== 4. PLACES (8) =====
  ['lighthouse', '灯塔', 'lighthouse', 'places', [0,5,0,0,10,4,3,4,6,10,4,6,8,2,5,5], [
    ['航标','beacon',96.4],['海岸','coastline',91.2],['探照灯','searchlight',88.7],['礁石','reef',85.4],
    ['迷雾','fog',84.6],['港口','harbor',82.9],['悬崖','cliff',81.3],['守塔人','keeper',89.5],
    ['船只','vessel',79.8],['指引','guidance',83.2],['海浪','waves',77.4],['旋转灯','rotating beam',87.6],
    ['海鸥','seagull',71.2],['风暴','storm',73.8],['孤岛','island',78.5],['螺旋梯','spiral stair',74.9],
    ['罗盘','compass',69.3],['夜海','night sea',76.1],['码头','pier',72.6],['笛声','foghorn',75.4],
  ]],
  ['library', '图书馆', 'library', 'places', [0,0,0,2,10,3,7,4,4,5,1,0,9,7,0,8], [
    ['书架','bookshelf',95.7],['典籍','archive',92.4],['安静','silence',87.6],['借阅','borrow',91.2],
    ['阅读','reading',89.5],['古籍','manuscript',85.8],['自习室','study hall',88.3],['目录','catalog',83.4],
    ['智慧','knowledge',82.1],['书籍','books',93.8],['书签','bookmark',79.6],['台灯','desk lamp',75.4],
    ['博物馆','museum',76.8],['大学','university',78.2],['纸香','paper scent',74.5],['管理员','librarian',90.4],
    ['字典','encyclopedia',81.7],['书店','bookstore',86.9],['历史','history',72.3],['笔记','notebook',73.1],
  ]],
  ['subway', '地铁', 'subway', 'places', [0,0,0,0,10,8,1,3,5,5,9,2,2,10,3,2], [
    ['隧道','tunnel',95.2],['月台','platform',93.8],['轨道','rail track',91.4],['通勤','commute',88.6],
    ['检票口','turnstile',89.5],['换乘','transfer',90.2],['列车','train',92.7],['地下','underground',87.4],
    ['车厢','carriage',86.3],['高峰期','rush hour',84.1],['路线图','transit map',85.8],['广播','announcement',78.4],
    ['电梯','escalator',77.2],['城市','metropolis',76.5],['交通卡','metro card',83.6],['铁轨','railway',82.9],
    ['车站','station',88.1],['高铁','bullet train',74.8],['人潮','crowd',75.3],['灯光','fluorescent',61.2],
  ]],
  ['museum', '博物馆', 'museum', 'places', [0,1,0,1,10,2,7,3,4,6,1,0,10,7,0,10], [
    ['文物','artifact',95.6],['展柜','display case',92.8],['化石','fossil',87.4],['美术馆','gallery',91.3],
    ['考古','archaeology',88.5],['馆藏','collection',90.2],['历史','history',86.7],['雕塑','sculpture',84.2],
    ['导览','curator',89.4],['古董','antique',85.9],['油画','painting',81.6],['王朝','dynasty',76.8],
    ['玻璃','glass case',74.5],['门票','ticket',75.2],['金字塔','pyramid',72.4],['陶瓷','porcelain',77.3],
    ['图书馆','library',78.6],['建筑','architecture',73.9],['警报','security laser',68.7],['宝藏','treasure',79.1],
  ]],
  ['observatory', '天文台', 'observatory', 'places', [0,6,0,0,10,9,5,2,6,8,1,0,7,4,1,8], [
    ['穹顶','dome',95.8],['望远镜','telescope',94.6],['星象','stargazing',91.2],['夜空','night sky',88.4],
    ['山顶','summit',84.5],['星系','galaxy',86.7],['天文学','astronomy',92.3],['轨道','orbit',81.6],
    ['光污染','dark sky',79.4],['彗星','comet',82.8],['行星','planet',83.5],['观测','observation',89.7],
    ['星图','star chart',85.1],['宇宙','cosmos',84.2],['日食','eclipse',78.9],['科研','research',76.3],
    ['雷达','radio dish',77.6],['气象','meteorology',71.4],['极光','aurora',72.8],['实验室','laboratory',74.2],
  ]],
  ['castle', '城堡', 'castle', 'places', [0,2,0,0,10,0,4,3,5,4,4,2,10,6,5,9], [
    ['护城河','moat',95.4],['堡垒','fortress',94.8],['骑士','knight',89.2],['王座','throne',87.6],
    ['塔楼','turret',91.5],['中世纪','medieval',90.4],['城墙','battlement',88.7],['吊桥','drawbridge',92.3],
    ['公主','princess',81.4],['石砖','stonework',79.8],['地牢','dungeon',84.6],['旗帜','banner',78.2],
    ['宫殿','palace',88.9],['箭塔','watchtower',85.1],['传说','legend',74.5],['盔甲','armor',80.7],
    ['宴会厅','banquet hall',77.3],['山巅','hilltop',72.6],['迷宫','labyrinth',69.4],['钟楼','clocktower',73.8],
  ]],
  ['harbor', '港口', 'harbor', 'places', [0,5,0,0,10,5,1,4,5,5,7,9,7,8,3,5], [
    ['码头','dock',96.2],['船坞','shipyard',92.5],['货轮','cargo ship',89.4],['集装箱','container',87.8],
    ['锚链','anchor',88.6],['海湾','bay',86.3],['灯塔','lighthouse',84.7],['航线','sea route',83.2],
    ['起重机','crane',81.5],['海风','sea breeze',77.4],['渔船','fishing boat',82.1],['关税','customs',76.8],
    ['海鸥','seagull',74.6],['贸易','trade',79.3],['水手','sailor',80.4],['防波堤','breakwater',85.9],
    ['渡轮','ferry',81.8],['汽笛','horn',75.2],['海岸','coast',78.5],['仓库','warehouse',73.4],
  ]],
  ['theater', '剧院', 'theater', 'places', [0,0,0,0,10,3,6,6,2,8,9,0,8,10,0,8], [
    ['舞台','stage',95.9],['帷幕','curtain',93.4],['戏剧','drama',91.8],['聚光灯','spotlight',89.6],
    ['观众席','auditorium',92.2],['掌声','applause',86.5],['演员','actor',88.7],['歌剧','opera',87.4],
    ['剧本','script',84.2],['后台','backstage',85.8],['包厢','balcony box',83.6],['门票','ticket',79.4],
    ['交响乐','orchestra',82.1],['谢幕','curtain call',88.3],['面具','mask',76.9],['音乐剧','musical',86.7],
    ['灯光','lighting',78.5],['台词','dialogue',80.3],['电影院','cinema',77.6],['道具','props',75.8],
  ]],

  // ===== 5. TECH & SCIENCE (8) =====
  ['satellite', '卫星', 'satellite', 'tech', [0,2,0,1,6,10,3,2,8,7,1,0,1,4,3,8], [
    ['轨道','orbit',95.8],['太空','space',91.4],['太阳能板','solar array',89.6],['信号','signal',87.5],
    ['导航','gps',92.3],['火箭','rocket',88.2],['遥感','telemetry',86.4],['天线','antenna',84.7],
    ['空间站','space station',87.9],['发射','launch',83.5],['月球','moon',79.2],['雷达','radar',81.6],
    ['地球','earth',78.4],['通信','telecom',85.1],['气象','weather',76.8],['探测器','probe',88.9],
    ['微重力','zero gravity',74.3],['宇航员','astronaut',75.7],['天文台','observatory',72.1],['芯片','microchip',69.4],
  ]],
  ['robot', '机器人', 'robot', 'tech', [2,0,0,3,2,10,4,3,6,5,5,0,1,6,4,7], [
    ['人工智能','ai',95.2],['机械臂','mech arm',93.4],['传感器','sensor',89.6],['算法','algorithm',87.8],
    ['自动化','automation',91.5],['芯片','processor',86.4],['电路','circuit',85.2],['钢铁','steel',78.6],
    ['科幻','sci-fi',81.3],['编程','coding',84.7],['仿生','android',94.6],['电池','battery',79.5],
    ['工厂','factory',77.4],['无人机','drone',83.2],['伺服','actuator',82.8],['齿轮','gear',76.1],
    ['未来','future',75.9],['激光','laser',72.3],['终端','terminal',71.8],['实验室','lab',73.5],
  ]],
  ['battery', '电池', 'battery', 'tech', [0,1,0,9,0,10,1,5,3,4,1,3,1,2,4,5], [
    ['锂离子','lithium',95.6],['充电','charging',93.8],['电量','voltage',91.4],['正负极','anode',92.5],
    ['电流','current',88.7],['续航','endurance',86.4],['能源','energy',87.2],['电源','power supply',90.6],
    ['电路','circuit',83.5],['插座','outlet',81.2],['手机','smartphone',78.9],['电动车','ev',82.4],
    ['太阳能','solar power',76.8],['过热','overheat',74.3],['回收','recycle',71.6],['闪电','electricity',80.1],
    ['电容','capacitor',84.9],['手电筒','flashlight',75.2],['芯片','chip',72.7],['磁铁','magnet',66.4],
  ]],
  ['prism', '棱镜', 'prism', 'tech', [0,3,0,9,1,7,5,2,5,10,0,1,6,1,0,8], [
    ['折射','refraction',96.1],['光谱','spectrum',95.4],['彩虹','rainbow',91.2],['光学','optics',92.6],
    ['三角形','triangle',85.4],['水晶','crystal',86.8],['白光','white light',88.3],['牛顿','newton',84.7],
    ['色散','dispersion',93.5],['玻璃','glass',83.2],['激光','laser',81.5],['透明','transparent',79.6],
    ['镜片','lens',82.4],['波长','wavelength',84.1],['钻石','diamond',78.9],['反射','reflection',80.3],
    ['几何','geometry',76.2],['实验室','lab',72.4],['万花筒','kaleidoscope',77.5],['光线','beam',85.8],
  ]],
  ['radar', '雷达', 'radar', 'tech', [0,1,0,2,6,10,3,2,5,7,4,0,2,3,5,6], [
    ['声呐','sonar',95.3],['电磁波','microwave',91.6],['扫描','scanning',92.4],['天线','antenna',89.5],
    ['探测','detection',90.8],['回波','echo',88.2],['频率','frequency',84.6],['航管','air traffic',85.7],
    ['气象','weather',82.4],['屏幕','monitor',81.3],['卫星','satellite',83.8],['潜艇','submarine',80.5],
    ['预警','early warning',86.9],['坐标','coordinates',84.1],['信号','signal',87.2],['飞机','aircraft',79.6],
    ['脉冲','pulse',85.4],['盲区','blind spot',78.2],['导航','navigation',82.9],['基地','station',74.5],
  ]],
  ['microscope', '显微镜', 'microscope', 'tech', [1,2,0,6,1,10,3,2,5,7,0,1,4,2,1,7], [
    ['细胞','cell',95.4],['载玻片','glass slide',94.2],['放大','magnify',91.8],['细菌','bacteria',89.6],
    ['物镜','objective lens',92.7],['实验室','laboratory',88.5],['微生物','microbe',90.4],['焦距','focus',86.2],
    ['生物','biology',85.3],['样本','specimen',87.9],['DNA','dna',82.6],['望远镜','telescope',81.4],
    ['光学','optics',84.8],['观察','observe',83.5],['滴管','pipette',79.2],['试管','test tube',80.7],
    ['原子','atom',77.4],['医学','medicine',78.9],['精密','precision',76.3],['像素','pixel',62.5],
  ]],
  ['submarine', '潜艇', 'submarine', 'tech', [0,2,0,0,9,10,1,2,8,3,5,9,3,4,8,6], [
    ['潜望镜','periscope',95.8],['深海','deep sea',92.4],['声呐','sonar',91.6],['鱼雷','torpedo',89.5],
    ['水压','pressure',87.2],['下潜','submerge',90.8],['舰艇','vessel',88.4],['氧气','oxygen',81.6],
    ['海沟','trench',83.5],['船员','crew',79.8],['核动力','nuclear',84.2],['鲸鱼','whale',72.4],
    ['雷达','radar',80.7],['螺旋桨','propeller',82.9],['密闭','airtight',78.5],['海洋','ocean',85.1],
    ['暗流','current',74.6],['钢铁','hull',77.3],['探险','expedition',73.9],['港口','harbor',71.2],
  ]],
  ['magnet', '磁铁', 'magnet', 'tech', [0,4,0,9,1,8,3,2,5,3,1,0,7,1,2,5], [
    ['磁场','magnetic field',96.2],['南北极','polarity',94.8],['吸引','attraction',91.5],['排斥','repulsion',89.7],
    ['铁屑','iron filings',90.4],['指南针','compass',88.6],['电磁','electromagnet',93.2],['金属','metal',84.3],
    ['磁悬浮','maglev',87.5],['线圈','coil',83.8],['感应','induction',85.2],['冰箱贴','fridge magnet',86.4],
    ['物理','physics',81.7],['电流','current',80.5],['引力','gravity',76.8],['马蹄形','horseshoe',82.1],
    ['矿石','lodestone',84.9],['电极','electrode',77.4],['机械','motor',78.2],['极光','aurora',66.5],
  ]],

  // ===== 6. CONCEPTS & EMOTIONS (8) =====
  ['memory', '记忆', 'memory', 'concept', [3,1,0,0,2,4,10,6,3,4,2,3,9,7,1,9], [
    ['回忆','recollection',96.5],['遗忘','forgetting',92.4],['大脑','brain',88.7],['海马体','hippocampus',91.2],
    ['童年','childhood',84.6],['照片','photograph',82.3],['日记','diary',83.8],['怀旧','nostalgia',89.5],
    ['碎片','fragment',81.4],['梦境','dream',80.2],['时间','time',82.9],['思念','longing',85.1],
    ['印象','impression',86.4],['档案','archive',77.5],['密码','password',72.6],['留声机','phonograph',73.8],
    ['历史','history',78.4],['故事','story',76.9],['芯片','memory chip',75.3],['香气','scent',71.2],
  ]],
  ['dream', '梦境', 'dream', 'concept', [3,2,0,0,4,1,10,5,4,6,2,5,7,5,2,8], [
    ['睡眠','sleep',95.4],['噩梦','nightmare',94.6],['潜意识','subconscious',91.8],['幻想','fantasy',90.2],
    ['枕头','pillow',83.5],['清醒','lucid',88.4],['星空','starry night',77.6],['迷宫','labyrinth',78.9],
    ['飞翔','flying',81.2],['虚幻','illusion',87.3],['黎明','dawn',76.4],['记忆','memory',82.7],
    ['预兆','omen',79.5],['童话','fairytale',80.8],['黑夜','midnight',82.1],['现实','reality',84.6],
    ['时钟','clock',68.4],['蝴蝶','butterfly',74.2],['云端','clouds',75.8],['灵魂','soul',77.1],
  ]],
  ['gravity', '重力', 'gravity', 'concept', [0,9,0,0,7,8,9,2,4,3,2,3,9,0,5,4], [
    ['引力','gravitation',96.8],['苹果','apple',87.4],['牛顿','newton',93.5],['失重','weightless',92.4],
    ['坠落','falling',89.6],['质量','mass',88.2],['轨道','orbit',86.7],['地球','earth',85.4],
    ['潮汐','tide',83.1],['黑洞','black hole',87.9],['宇宙','cosmos',84.3],['磁场','magnetism',79.5],
    ['太空','space',82.8],['加速度','acceleration',86.2],['天平','scale',75.6],['火箭','rocket',78.4],
    ['月球','moon',81.2],['物理','physics',85.9],['重心','balance',83.7],['压强','pressure',74.1],
  ]],
  ['silence', '寂静', 'silence', 'concept', [0,4,0,0,5,0,10,2,7,3,0,2,7,3,2,6], [
    ['无声','noiseless',96.3],['安静','quiet',95.4],['深夜','midnight',87.6],['图书馆','library',84.5],
    ['空谷','empty valley',85.2],['呼吸','breath',78.4],['冥想','meditation',83.9],['禅意','zen',82.1],
    ['孤独','solitude',86.7],['微风','whisper',79.6],['雪夜','snowy night',84.3],['暂停','pause',81.2],
    ['真空','vacuum',83.4],['耳鸣','ringing',74.8],['秘境','sanctuary',77.5],['心跳','heartbeat',76.2],
    ['黑夜','darkness',80.9],['湖面','calm lake',78.1],['休止符','musical rest',85.7],['秘密','secret',73.4],
  ]],
  ['labyrinth', '迷宫', 'labyrinth', 'concept', [0,2,0,0,10,2,8,2,5,3,2,1,9,2,6,6], [
    ['迷途','maze',96.7],['死胡同','dead end',92.4],['出口','exit',89.6],['分岔路','fork',90.8],
    ['线索','thread',85.4],['高墙','stone wall',84.2],['谜题','puzzle',87.5],['神话','minotaur',86.3],
    ['方向','direction',82.7],['指南针','compass',81.4],['困局','trap',85.9],['回廊','corridor',86.8],
    ['镜像','mirror',77.2],['探索','explore',80.5],['地图','map',83.1],['旋转','spiral',79.6],
    ['城堡','castle',76.4],['秘密','mystery',81.9],['脚步','footstep',71.3],['花园','hedge',78.5],
  ]],
  ['promise', '誓言', 'promise', 'concept', [2,0,0,0,0,0,10,8,1,5,3,0,8,10,2,9], [
    ['约定','vow',96.4],['诺言','oath',95.8],['信任','trust',91.2],['契约','pact',90.5],
    ['忠诚','loyalty',88.4],['背叛','betrayal',84.7],['戒指','ring',82.6],['永恒','eternity',85.3],
    ['握手','handshake',83.9],['联盟','alliance',86.2],['印章','seal',80.4],['真诚','sincerity',84.1],
    ['守护','protect',81.8],['见证','witness',79.5],['秘密','secret',77.2],['勇气','courage',74.6],
    ['记忆','memory',76.3],['星光','starlight',66.8],['签名','signature',78.9],['命运','fate',75.4],
  ]],
  ['echo', '回声', 'echo', 'concept', [0,6,0,0,7,3,8,2,5,2,9,3,7,4,1,4], [
    ['回音','reverberation',96.6],['山谷','canyon',91.4],['声波','soundwave',92.8],['空旷','hollow',86.5],
    ['洞穴','cave',89.2],['反射','reflection',87.4],['呼喊','shout',85.6],['声呐','sonar',88.3],
    ['重叠','repeat',84.7],['余韵','resonance',90.1],['蝙蝠','bat',82.4],['雷达','radar',81.2],
    ['教堂','cathedral',77.8],['寂静','silence',79.5],['悬崖','cliff',78.9],['钟声','bell toll',80.6],
    ['节奏','rhythm',74.3],['声音','voice',86.2],['记忆','memory',73.1],['涟漪','ripple',76.4],
  ]],
  ['shadow', '影子', 'shadow', 'concept', [1,6,0,0,5,0,8,2,6,4,0,2,7,3,4,3], [
    ['剪影','silhouette',95.8],['暗影','shade',95.1],['光源','light source',89.4],['轮廓','outline',90.2],
    ['黑夜','darkness',86.5],['日晷','sundial',87.3],['黄昏','dusk',84.6],['倒影','reflection',85.9],
    ['皮影','puppetry',88.2],['追踪','stalk',79.4],['太阳','sun',81.7],['隐藏','conceal',83.5],
    ['双生','double',77.8],['墙面','wall',75.2],['路灯','streetlamp',80.4],['日食','eclipse',82.1],
    ['幽灵','phantom',78.6],['微光','glimmer',76.3],['脚步','footstep',72.9],['秘密','secret',74.8],
  ]],

  // ===== 7. ANIMALS (8) =====
  ['penguin', '企鹅', 'penguin', 'animals', [10,8,0,0,3,0,1,2,10,4,4,6,5,8,1,5], [
    ['南极','antarctica',95.4],['冰川','glacier',89.6],['燕尾服','tuxedo',88.2],['摇摆','waddle',86.5],
    ['海鸟','seabird',91.3],['滑雪','slide',81.4],['寒冰','ice floe',87.8],['潜泳','diving',84.6],
    ['鱼群','fish',79.5],['羽毛','feathers',82.1],['孵化','hatching',80.4],['黑白','monochrome',83.7],
    ['极地','polar',90.2],['海豹','seal',81.9],['鲸鱼','whale',74.6],['暴风雪','blizzard',78.3],
    ['群居','colony',82.8],['翅膀','flipper',85.4],['北极熊','polar bear',77.2],['雪原','snowfield',76.9],
  ]],
  ['owl', '猫头鹰', 'owl', 'animals', [10,8,0,0,3,0,4,2,6,4,4,0,8,2,4,6], [
    ['夜行','nocturnal',95.2],['枭鸟','raptor',93.6],['智慧','wisdom',88.4],['森林','forest',84.7],
    ['大眼','wide eyes',87.2],['羽毛','plumage',85.1],['静音','silent flight',89.5],['树洞','tree hollow',86.3],
    ['月夜','moonlight',83.8],['田鼠','field mouse',79.4],['转头','neck turn',84.2],['魔法','magic',78.6],
    ['信使','messenger',81.5],['鸣叫','hoot',88.9],['猛禽','hawk',82.7],['利爪','talon',83.4],
    ['暗夜','midnight',80.2],['学院','academy',74.3],['枯枝','branch',76.8],['松树','pine',71.5],
  ]],
  ['chameleon', '变色龙', 'chameleon', 'animals', [10,9,0,2,2,1,4,7,1,6,1,1,6,1,2,6], [
    ['伪装','camouflage',96.3],['蜥蜴','lizard',94.5],['变色','color shift',95.2],['长舌','long tongue',91.4],
    ['雨林','rainforest',85.6],['爬行','reptile',90.8],['树枝','branch',83.2],['昆虫','insect',82.7],
    ['卷尾','curled tail',87.9],['保护色','mimicry',92.6],['马达加斯加','madagascar',84.5],['独立眼','swivel eye',88.4],
    ['隐身','invisible',86.1],['色彩','pigment',85.3],['热带','tropical',79.8],['树叶','foliage',81.4],
    ['缓慢','slow',74.6],['壁虎','gecko',83.9],['间谍','spy',72.3],['万花筒','kaleidoscope',71.5],
  ]],
  ['octopus', '章鱼', 'octopus', 'animals', [10,9,5,0,3,1,3,2,7,3,1,10,6,2,5,4], [
    ['触手','tentacle',96.1],['墨汁','ink',94.8],['八爪','eight arms',95.4],['吸盘','suction cup',92.5],
    ['鱿鱼','squid',91.2],['深海','deep sea',87.6],['伪装','camouflage',86.4],['软体','mollusk',89.3],
    ['海鲜','seafood',82.5],['智力','intelligence',84.7],['礁石','coral reef',81.8],['喷射','jet',80.4],
    ['海洋','ocean',85.2],['逃脱','escape',83.1],['丸子','takoyaki',79.6],['三颗心','three hearts',88.9],
    ['潜艇','submarine',68.4],['贝壳','shell',75.2],['海星','starfish',76.8],['水母','jellyfish',78.3],
  ]],
  ['firefly', '萤火虫', 'firefly', 'animals', [10,9,0,1,3,1,4,7,2,10,1,2,7,5,0,7], [
    ['荧光','bioluminescence',96.4],['夏夜','summer night',92.8],['微光','twinkle',91.2],['昆虫','beetle',88.5],
    ['溪边','creek',85.4],['草丛','meadow',84.6],['灯笼','lantern',82.9],['星光','starlight',83.5],
    ['求偶','signal flash',86.7],['翅膀','wings',81.2],['森林','woods',79.8],['童年','childhood',80.4],
    ['玻璃瓶','glass jar',84.1],['露珠','dew',76.5],['浪漫','romance',77.9],['夜晚','dusk',82.3],
    ['池塘','pond',78.6],['蝉鸣','cicada',75.4],['梦境','dream',72.8],['光点','spark',85.1],
  ]],
  ['whale', '鲸鱼', 'whale', 'animals', [10,10,0,0,7,0,4,3,7,3,7,10,9,6,3,7], [
    ['蓝鲸','blue whale',96.5],['深海','ocean depths',92.1],['喷水','blowhole',93.4],['哺乳','mammal',89.6],
    ['鲸歌','whale song',94.2],['磷虾','krill',86.5],['迁徙','migration',85.8],['巨兽','leviathan',88.4],
    ['尾鳍','fluke',90.2],['海洋','ocean',91.5],['海豚','dolphin',87.3],['浮冰','iceberg',78.4],
    ['声呐','sonar',82.6],['潜艇','submarine',76.9],['沉船','shipwreck',71.8],['鲸落','whale fall',91.8],
    ['帆船','whaler',75.4],['海浪','waves',81.2],['回声','echo',79.5],['星辰','cosmos',65.3],
  ]],
  ['fox', '狐狸', 'fox', 'animals', [10,9,0,0,3,0,5,6,5,5,3,0,8,4,4,6], [
    ['狡猾','cunning',95.3],['尾巴','bushy tail',91.6],['赤狐','red fox',96.4],['森林','forest',85.2],
    ['耳朵','pointed ears',86.4],['犬科','canine',88.7],['雪原','arctic fox',89.5],['童话','fable',84.1],
    ['小王子','little prince',87.3],['敏捷','agile',83.6],['洞穴','den',82.4],['狼群','wolf',81.8],
    ['机智','clever',89.2],['毛皮','fur',80.5],['狩猎','hunt',79.8],['迷雾','mist',73.4],
    ['神社','shrine',78.6],['葡萄','grapes',76.2],['暮色','twilight',74.9],['猎犬','hound',77.5],
  ]],
  ['butterfly', '蝴蝶', 'butterfly', 'animals', [10,9,0,1,2,0,6,7,1,8,0,2,6,4,0,8], [
    ['破茧','cocoon',95.8],['翅膀','wings',93.4],['花蜜','nectar',89.6],['毛毛虫','caterpillar',92.5],
    ['蜕变','metamorphosis',94.2],['花丛','flowerbed',87.8],['斑纹','pattern',85.3],['飞蛾','moth',88.7],
    ['春天','spring',84.2],['对称','symmetry',83.5],['轻盈','flutter',86.9],['标本','specimen',81.4],
    ['微风','breeze',78.6],['彩虹','rainbow',76.9],['蜜蜂','bee',82.1],['效应','chaos effect',85.7],
    ['梦境','dream',77.3],['花粉','pollen',80.8],['花园','garden',83.2],['翡翠','emerald',71.4],
  ]],

  // ===== 8. CULTURE, ARTS & SPORT (8) =====
  ['chess', '国际象棋', 'chess', 'culture', [0,0,0,7,4,3,8,3,5,4,2,0,10,9,4,7], [
    ['将死','checkmate',96.5],['国王','king',91.4],['皇后','queen',92.6],['棋盘','chessboard',95.2],
    ['骑士','knight',89.8],['城堡','rook',87.5],['黑白格','checkered',90.4],['兵卒','pawn',88.7],
    ['策略','strategy',86.3],['残局','endgame',89.1],['开局','opening',85.4],['象棋','xiangqi',84.2],
    ['计时钟','chess clock',83.6],['对弈','duel',84.9],['大师','grandmaster',87.8],['陷阱','gambit',86.5],
    ['围棋','go board',81.7],['思维','logic',82.3],['城堡','castle',76.4],['雕塑','ivory piece',74.8],
  ]],
  ['origami', '折纸', 'origami', 'culture', [0,2,0,10,1,0,5,5,2,5,1,0,9,6,0,6], [
    ['纸鹤','paper crane',96.2],['折痕','crease',93.5],['方纸','square paper',92.4],['手工','craft',88.6],
    ['千纸鹤','thousand cranes',94.8],['几何','geometry',84.7],['对称','symmetry',86.2],['宣纸','washi',85.4],
    ['剪纸','papercut',87.3],['童年','childhood',79.5],['折叠','folding',91.2],['艺术','paper art',89.4],
    ['蝴蝶','butterfly',78.6],['纸船','paper boat',86.8],['纸飞机','paper plane',85.9],['祈愿','wish',80.3],
    ['精巧','delicate',77.4],['模型','model',76.2],['风车','pinwheel',79.1],['书签','bookmark',72.8],
  ]],
  ['fireworks', '烟花', 'fireworks', 'culture', [0,2,0,2,6,5,4,10,1,10,10,2,8,10,6,7], [
    ['焰火','pyrotechnics',96.5],['夜空','night sky',92.4],['火药','gunpowder',90.8],['绽放','bloom',89.2],
    ['庆典','celebration',88.6],['爆竹','firecracker',93.1],['火花','sparks',91.5],['新年','new year',87.4],
    ['倒计时','countdown',83.8],['流星','shooting star',82.6],['轰鸣','boom',84.5],['璀璨','dazzling',86.3],
    ['河岸','riverbank',76.9],['夏日','summer festival',85.1],['余烬','ember',81.7],['彩虹','multicolor',79.4],
    ['灯笼','lantern',77.8],['瞬间','fleeting',80.2],['硝烟','smoke',78.5],['欢呼','cheers',82.9],
  ]],
  ['carnival', '嘉年华', 'carnival', 'culture', [2,1,4,1,9,2,4,9,0,10,10,1,7,10,2,5], [
    ['游行','parade',95.4],['摩天轮','ferris wheel',91.8],['狂欢','festival',95.9],['面具','masquerade',89.6],
    ['马戏团','circus',90.4],['彩车','float',88.7],['气球','balloon',86.2],['棉花糖','cotton candy',84.5],
    ['烟花','fireworks',85.3],['音乐','samba',83.8],['小丑','clown',87.1],['旋转木马','carousel',89.2],
    ['霓虹','neon',81.4],['巴西','rio',82.6],['欢乐','joy',84.9],['爆米花','popcorn',80.7],
    ['过山车','rollercoaster',83.5],['门票','ticket',78.2],['舞台','stage',79.6],['灯光','lights',81.9],
  ]],
  ['marathon', '马拉松', 'marathon', 'culture', [5,3,1,0,9,1,5,8,2,5,6,3,8,9,3,5], [
    ['长跑','distance run',96.3],['终点线','finish line',92.8],['耐力','endurance',91.5],['跑道','course',88.4],
    ['补给站','water station',90.2],['配速','pace',91.8],['奖牌','medal',86.7],['汗水','sweat',85.4],
    ['起跑线','start line',89.1],['跑鞋','running shoes',87.6],['公里','42km',94.6],['奥运','olympics',84.3],
    ['冲刺','sprint',83.9],['号码布','race bib',88.7],['体能','stamina',87.2],['街道','city street',79.5],
    ['呼吸','breathing',81.4],['极限','limit',82.8],['计时','stopwatch',83.1],['加油','cheering',78.6],
  ]],
  ['symphony', '交响乐', 'symphony', 'culture', [1,0,0,1,5,1,8,5,2,6,10,3,9,9,0,9], [
    ['管弦乐','orchestra',96.4],['指挥家','conductor',93.5],['音乐厅','concert hall',92.1],['贝多芬','beethoven',90.8],
    ['乐章','movement',91.4],['小提琴','violin',88.7],['乐谱','score',87.5],['协奏曲','concerto',92.6],
    ['铜管','brass section',86.2],['定音鼓','timpani',85.4],['和声','harmony',89.3],['古典','classical',88.9],
    ['旋律','melody',86.8],['大提琴','cello',85.9],['歌剧','opera',84.2],['指挥棒','baton',87.1],
    ['掌声','applause',81.5],['钢琴','piano',83.4],['舞台','stage',80.6],['史诗','epic',77.8],
  ]],
  ['sculpture', '雕塑', 'sculpture', 'culture', [0,3,0,3,5,0,7,3,6,5,1,0,10,6,0,9], [
    ['大理石','marble',95.4],['雕像','statue',96.2],['刻刀','chisel',92.8],['青铜','bronze',89.5],
    ['艺术品','artwork',90.4],['米开朗基罗','michelangelo',88.7],['底座','pedestal',87.2],['石膏','plaster',86.4],
    ['博物馆','museum',85.8],['浮雕','relief',91.6],['轮廓','form',83.5],['泥塑','clay',88.1],
    ['纹理','texture',81.2],['展览','exhibition',82.9],['人体','figure',84.6],['油画','painting',80.4],
    ['广场','plaza',76.8],['神殿','temple',78.3],['手工','craft',79.5],['永恒','timeless',75.6],
  ]],
  ['cinema', '电影院', 'cinema', 'culture', [0,0,2,0,10,7,5,6,3,7,9,0,4,10,0,6], [
    ['银幕','big screen',96.1],['放映机','projector',94.5],['爆米花','popcorn',91.2],['胶片','film reel',90.8],
    ['导演','director',87.6],['预告片','trailer',89.4],['字幕','subtitles',86.5],['音效','surround sound',88.2],
    ['座位','theater seat',87.3],['门票','movie ticket',89.7],['暗场','dark room',84.1],['演员','actor',83.5],
    ['剧本','screenplay',82.4],['首映','premiere',86.9],['剧院','theater',85.6],['彩蛋','post-credit',81.8],
    ['灯光','dim lights',79.2],['大片','blockbuster',85.3],['掌声','applause',74.6],['海报','poster',83.7],
  ]],
];

export const LEXICON = RAW_LEXICON.map(([id, zh, en, cat, vec, rawClues]) => ({
  id,
  zh,
  en,
  cat,
  vec,
  clues: rawClues.map(([czh, cen, s]) => ({ zh: czh, en: cen, s })),
}));

export const LEXICON_MAP = Object.fromEntries(LEXICON.map((w) => [w.id, w]));

// Build reverse index from every clue word -> weighted 16-dim semantic vector for cross-word scoring
const WORD_VECTOR_INDEX = new Map();
function normWord(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-_'".,!?。，！？、·]/g, '');
}

(function buildVectorIndex() {
  const accum = new Map();
  const addVec = (key, vec, weight) => {
    if (!key) return;
    let rec = accum.get(key);
    if (!rec) {
      rec = { sum: new Array(16).fill(0), w: 0 };
      accum.set(key, rec);
    }
    for (let i = 0; i < 16; i++) rec.sum[i] += vec[i] * weight;
    rec.w += weight;
  };

  for (const item of LEXICON) {
    addVec(normWord(item.zh), item.vec, 3.0);
    addVec(normWord(item.en), item.vec, 3.0);
    for (const c of item.clues) {
      const w = Math.max(0.2, c.s / 100);
      addVec(normWord(c.zh), item.vec, w);
      addVec(normWord(c.en), item.vec, w);
    }
  }
  for (const [k, rec] of accum.entries()) {
    WORD_VECTOR_INDEX.set(
      k,
      rec.sum.map((v) => v / rec.w)
    );
  }
})();

function cosineSim(a, b) {
  let dot = 0;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < 16; i++) {
    dot += a[i] * b[i];
    ma += a[i] * a[i];
    mb += b[i] * b[i];
  }
  if (ma === 0 || mb === 0) return 0;
  return dot / (Math.sqrt(ma) * Math.sqrt(mb));
}

function stableHash01(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 10000) / 10000;
}

/**
 * Check if a hint illegally contains the secret word or its direct substring/root.
 */
export function isForbiddenHint(target, rawText) {
  const n = normWord(rawText);
  if (!n) return { forbidden: true, reason: 'EMPTY' };
  const tZh = normWord(target.zh);
  const tEn = normWord(target.en);
  if (n === tZh || n === tEn) return { forbidden: true, reason: 'EXACT_MATCH' };
  if (tZh.length >= 2 && (n.includes(tZh) || (n.length >= 2 && tZh.includes(n)))) {
    return { forbidden: true, reason: 'SUBSTRING_LEAK' };
  }
  if (tEn.length >= 3 && (n.includes(tEn) || (n.length >= 3 && tEn.includes(n)))) {
    return { forbidden: true, reason: 'SUBSTRING_LEAK' };
  }
  return { forbidden: false, reason: null };
}

/**
 * Compute deterministic 0.0–99.9% semantic similarity between target and any bilingual noun.
 */
export function computeSimilarity(target, rawText) {
  const n = normWord(rawText);
  if (!n) return 0;

  // 1. Direct curated association hit
  for (const c of target.clues) {
    if (normWord(c.zh) === n || normWord(c.en) === n) {
      return Math.round(c.s * 10) / 10;
    }
  }

  // 2. Cross-lexicon 16-dim semantic vector cosine similarity
  const vec = WORD_VECTOR_INDEX.get(n);
  if (vec) {
    const cos = cosineSim(target.vec, vec);
    // Map cosine [0.1..1.0] smoothly into [11.0%..84.5%] with slight deterministic dispersion
    const jitter = (stableHash01(`${target.id}:${n}`) - 0.5) * 6.0;
    const raw = 10 + Math.pow(Math.max(0, cos), 1.35) * 74 + jitter;
    return Math.round(Math.max(5.2, Math.min(89.4, raw)) * 10) / 10;
  }

  // 3. Free-text character/bigram overlap + smooth deterministic semantic hash fallback
  let overlap = 0;
  for (const c of target.clues) {
    const cz = normWord(c.zh);
    const ce = normWord(c.en);
    for (const ch of n) {
      if (cz.includes(ch)) overlap = Math.max(overlap, c.s * 0.62);
    }
    if (n.length >= 3 && ce.length >= 3 && (ce.includes(n.slice(0, 3)) || n.includes(ce.slice(0, 3)))) {
      overlap = Math.max(overlap, c.s * 0.58);
    }
  }
  const base = overlap > 0 ? overlap : 8 + stableHash01(`${target.id}:${n}`) * 46;
  return Math.round(Math.max(4.5, Math.min(72.0, base)) * 10) / 10;
}

/**
 * Check if a guess matches the secret target word (ZH or EN).
 */
export function isGuessMatch(target, rawGuess) {
  const n = normWord(rawGuess);
  if (!n || !target) return false;
  return n === normWord(target.zh) || n === normWord(target.en);
}

/**
 * Return curated + cross-category Temperature Radar quick-pick clues for Host UI (24+ legal options).
 */
export function getHostRadarOptions(targetId, usedNorms = new Set()) {
  const target = LEXICON_MAP[targetId];
  if (!target) return [];
  const out = [];
  const seen = new Set(usedNorms);

  const pushOpt = (zh, en, sim) => {
    const kz = normWord(zh);
    const ke = normWord(en);
    if (seen.has(kz) || seen.has(ke)) return;
    if (isForbiddenHint(target, zh).forbidden || isForbiddenHint(target, en).forbidden) return;
    seen.add(kz);
    seen.add(ke);
    out.push({ zh, en, sim });
  };

  for (const c of target.clues) {
    pushOpt(c.zh, c.en, c.s);
  }

  // Add 8 neighbor words from the broader lexicon so Host always has rich cold/warm/hot options
  const neighbors = LEXICON.filter((w) => w.id !== targetId)
    .map((w) => ({ w, sim: computeSimilarity(target, w.zh) }))
    .sort((a, b) => b.sim - a.sim);
  for (const { w, sim } of neighbors.slice(0, 10)) {
    pushOpt(w.zh, w.en, sim);
  }

  return out;
}

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}

function startNextHostTurn(state) {
  const s = cloneState(state);
  const hostSeatId = s.seatOrder[s.hostCursor];
  s.phase = 'select_word';
  s.hostSeatId = hostSeatId;
  s.currentTurnSeatId = hostSeatId;
  s.pendingSeatIds = [hostSeatId];
  s.secretTargetId = null;
  s.hints = [];
  s.overloadTriggered = false;
  s.maxHintIndex = -1;
  s.guesses = {};
  s.turnReveal = null;
  return s;
}

function transitionToGuessPhase(state) {
  const s = cloneState(state);
  s.phase = 'guess_phase';
  // Highlight max similarity hint
  let bestIdx = -1;
  let bestSim = -1;
  s.hints.forEach((h, idx) => {
    if (h.similarity > bestSim) {
      bestSim = h.similarity;
      bestIdx = idx;
    }
  });
  s.maxHintIndex = bestIdx;
  s.currentTurnSeatId = null;
  s.pendingSeatIds = s.seatOrder.filter((sid) => sid !== s.hostSeatId);
  s.guesses = {};
  return s;
}

function resolveTurnGuesses(state) {
  const s = cloneState(state);
  const target = LEXICON_MAP[s.secretTargetId];
  const mult = s.round >= 2 ? 2 : 1;
  const guessers = s.seatOrder.filter((sid) => sid !== s.hostSeatId);

  const results = [];
  let anyMatched = false;

  for (const sid of guessers) {
    const g = s.guesses[sid] || { guess1: '', guess2: '', usedPiece: false };
    const hit1 = isGuessMatch(target, g.guess1);
    const hit2 = Boolean(g.usedPiece && g.guess2 && isGuessMatch(target, g.guess2));
    const matched = hit1 || hit2;
    if (matched) {
      anyMatched = true;
      s.players[sid].score += 1 * mult;
      s.players[sid].correctGuesses += 1;
    }
    results.push({
      seatId: sid,
      guess1: g.guess1 || '—',
      guess2: g.usedPiece ? g.guess2 || '—' : null,
      usedPiece: Boolean(g.usedPiece),
      matched,
      delta: matched ? 1 * mult : 0,
    });
  }

  const hostDefended = !anyMatched;
  const hostDelta = hostDefended ? 1 * mult : 0;
  if (hostDefended) {
    s.players[s.hostSeatId].score += hostDelta;
    s.players[s.hostSeatId].successfulDefenses += 1;
  }

  s.turnReveal = {
    round: s.round,
    mult,
    hostSeatId: s.hostSeatId,
    target: { id: target.id, zh: target.zh, en: target.en, cat: target.cat },
    hostDefended,
    hostDelta,
    overloadTriggered: s.overloadTriggered,
    results,
  };
  s.turnHistory.push(s.turnReveal);

  s.phase = 'turn_reveal';
  s.currentTurnSeatId = null;
  s.pendingSeatIds = s.seatOrder.slice();
  return s;
}

/**
 * Semantic AI for both Host (strategic clue heat control) and Guesser (vector/clue solver).
 */
function decideBotAction(fullState, botSeatId, ctx) {
  const rng = ctx?.rng || Math.random;

  if (fullState.phase === 'select_word' && fullState.hostSeatId === botSeatId) {
    const env = fullState.envelopes[botSeatId] || [];
    const available = env.filter((e) => !e.used);
    const pick = available[Math.floor(rng() * available.length)] || env[0];
    if (pick) return { type: 'SELECT_WORD', payload: { wordId: pick.wordId } };
    return null;
  }

  if (fullState.phase === 'hint_phase' && fullState.hostSeatId === botSeatId) {
    const target = LEXICON_MAP[fullState.secretTargetId];
    if (!target) return null;

    // Bot stops after 5–8 hints if it has given a solid mix without hitting 95%
    const desiredCount = 5 + Math.floor(rng() * 3);
    if (fullState.hints.length >= desiredCount && fullState.hints.length < MAX_HINTS && rng() < 0.55) {
      return { type: 'FINISH_HINTS', payload: {} };
    }

    const used = new Set(fullState.hints.map((h) => normWord(h.text)));
    const pool = getHostRadarOptions(target.id, used);
    if (pool.length === 0) return { type: 'FINISH_HINTS', payload: {} };

    // Prefer safe sweet-spot clues (42%..89%) so AI doesn't trivially self-destruct,
    // with ~8% chance of accidentally slipping into a >=95% overload trap!
    const safePool = pool.filter((c) => c.sim >= 40 && c.sim < 90);
    const riskyPool = pool.filter((c) => c.sim >= 90);
    let chosen = null;
    if (riskyPool.length > 0 && rng() < 0.08) {
      chosen = riskyPool[Math.floor(rng() * riskyPool.length)];
    } else if (safePool.length > 0) {
      chosen = safePool[Math.floor(rng() * safePool.length)];
    } else {
      chosen = pool[Math.floor(rng() * pool.length)];
    }
    return { type: 'SUBMIT_HINT', payload: { text: chosen.zh, en: chosen.en } };
  }

  if (fullState.phase === 'guess_phase' && fullState.pendingSeatIds.includes(botSeatId)) {
    const hints = fullState.hints || [];
    // Score every word in the 64-word lexicon against the observed (hint, similarity) pairs!
    const scored = LEXICON.map((cand) => {
      let errSum = 0;
      for (const h of hints) {
        const pred = computeSimilarity(cand, h.text);
        const diff = pred - h.similarity;
        errSum += diff * diff;
      }
      // Realistic human deduction noise (smaller when hints are hot/numerous)
      const maxSim = hints.reduce((m, h) => Math.max(m, h.similarity), 0);
      const noiseScale = maxSim >= 95 ? 18 : maxSim >= 85 ? 85 : 220;
      const noise = rng() * noiseScale;
      return { cand, loss: errSum / Math.max(1, hints.length) + noise };
    }).sort((a, b) => a.loss - b.loss);

    const top1 = scored[0]?.cand || LEXICON[0];
    const top2 = scored[1]?.cand || LEXICON[1];
    const pl = fullState.players[botSeatId];
    const usePiece = Boolean(
      pl.pieces >= 1 && (fullState.round >= 2 || rng() < 0.25) && top2 && top2.id !== top1.id
    );

    return {
      type: 'SUBMIT_GUESS',
      payload: {
        guess1: top1.zh,
        guess2: usePiece ? top2.zh : '',
        usePiece,
      },
    };
  }

  if (fullState.phase === 'turn_reveal' && fullState.pendingSeatIds.includes(botSeatId)) {
    return { type: 'ADVANCE_TURN', payload: {} };
  }

  return null;
}

export const GameRules = {
  createInitialState(seats, ctx) {
    const rng = ctx?.rng || Math.random;
    const opts = ctx?.options || {};
    const totalRounds = Number(opts.totalRounds) === 1 ? 1 : 2;
    const hintTimerSec = opts.hintTimer === '0' ? 0 : Number(opts.hintTimer) || 90;
    const guessTimerSec = opts.guessTimer === '0' ? 0 : Number(opts.guessTimer) || 60;

    const seatOrder = seats.map((s) => s.seatId);
    const players = {};
    const shuffledWords = shuffle(LEXICON, rng);
    const envelopes = {};

    seats.forEach((s, idx) => {
      players[s.seatId] = {
        seatId: s.seatId,
        name: s.name,
        avatar: s.avatar || '◆',
        isBot: Boolean(s.isBot),
        score: 0,
        pieces: STARTING_PIECES,
        correctGuesses: 0,
        successfulDefenses: 0,
      };
      const slice = shuffledWords.slice(idx * ENVELOPE_SIZE, (idx + 1) * ENVELOPE_SIZE);
      envelopes[s.seatId] = slice.map((w) => ({
        wordId: w.id,
        used: false,
      }));
    });

    const base = {
      phase: 'select_word', // 'select_word' | 'hint_phase' | 'guess_phase' | 'turn_reveal' | 'ended'
      round: 1,
      totalRounds,
      hintTimerSec,
      guessTimerSec,
      seatOrder,
      hostCursor: 0,
      hostSeatId: seatOrder[0],
      currentTurnSeatId: seatOrder[0],
      pendingSeatIds: [seatOrder[0]],
      players,
      envelopes,
      secretTargetId: null,
      hints: [],
      overloadTriggered: false,
      maxHintIndex: -1,
      guesses: {},
      turnReveal: null,
      turnHistory: [],
    };

    return startNextHostTurn(base);
  },

  validateAction(fullState, seatId, action) {
    if (!fullState || !action || !action.type) {
      return { ok: false, reason: 'Invalid action' };
    }

    if (action.type === 'SELECT_WORD') {
      if (fullState.phase !== 'select_word') return { ok: false, reason: 'Not selecting a word' };
      if (fullState.hostSeatId !== seatId) return { ok: false, reason: 'Only the active Host picks a word' };
      const wordId = action.payload?.wordId;
      const env = fullState.envelopes[seatId] || [];
      const entry = env.find((e) => e.wordId === wordId && !e.used);
      if (!entry) return { ok: false, reason: 'Word not available in your envelope' };
      return { ok: true };
    }

    if (action.type === 'SUBMIT_HINT') {
      if (fullState.phase !== 'hint_phase') return { ok: false, reason: 'Hint phase is closed' };
      if (fullState.hostSeatId !== seatId) return { ok: false, reason: 'Only the active Host can give hints' };
      if (fullState.hints.length >= MAX_HINTS) return { ok: false, reason: 'Max 10 hints reached' };
      const raw = String(action.payload?.text || '').trim();
      if (!raw || raw.length > 24) return { ok: false, reason: 'Enter a valid noun hint (1–24 chars)' };
      const target = LEXICON_MAP[fullState.secretTargetId];
      const check = isForbiddenHint(target, raw);
      if (check.forbidden) {
        return {
          ok: false,
          reason:
            check.reason === 'EXACT_MATCH'
              ? 'Cannot submit the hidden word itself!'
              : 'Hint illegally contains the hidden word root/substring!',
        };
      }
      const n = normWord(raw);
      if (fullState.hints.some((h) => normWord(h.text) === n)) {
        return { ok: false, reason: 'Duplicate hint already submitted' };
      }
      return { ok: true };
    }

    if (action.type === 'FINISH_HINTS') {
      if (fullState.phase !== 'hint_phase') return { ok: false, reason: 'Not in hint phase' };
      if (fullState.hostSeatId !== seatId) return { ok: false, reason: 'Only the active Host can finish hints' };
      if (fullState.hints.length < 1) return { ok: false, reason: 'Give at least 1 hint before opening guesses' };
      return { ok: true };
    }

    if (action.type === 'SUBMIT_GUESS') {
      if (fullState.phase !== 'guess_phase') return { ok: false, reason: 'Not in guess phase' };
      if (fullState.hostSeatId === seatId) return { ok: false, reason: 'Host cannot guess own word' };
      if (!fullState.pendingSeatIds.includes(seatId)) return { ok: false, reason: 'Guess already locked' };
      const g1 = String(action.payload?.guess1 || '').trim();
      const usePiece = Boolean(action.payload?.usePiece);
      const g2 = String(action.payload?.guess2 || '').trim();
      if (!g1 || g1.length > 24) return { ok: false, reason: 'Enter your guess word' };
      if (usePiece) {
        if ((fullState.players[seatId]?.pieces || 0) < 1) {
          return { ok: false, reason: 'Not enough Devil Pieces for extra guess' };
        }
        if (!g2 || g2.length > 24) {
          return { ok: false, reason: 'Enter your 2nd guess word for the Piece privilege' };
        }
      }
      return { ok: true };
    }

    if (action.type === 'ADVANCE_TURN') {
      if (fullState.phase !== 'turn_reveal') return { ok: false, reason: 'Not in reveal phase' };
      if (!fullState.pendingSeatIds.includes(seatId)) return { ok: false, reason: 'Already ready' };
      return { ok: true };
    }

    return { ok: false, reason: `Unknown action: ${action.type}` };
  },

  applyAction(fullState, seatId, action) {
    if (action.type === 'SELECT_WORD') {
      const next = cloneState(fullState);
      const wordId = action.payload.wordId;
      const entry = next.envelopes[seatId].find((e) => e.wordId === wordId);
      if (entry) entry.used = true;
      next.secretTargetId = wordId;
      next.phase = 'hint_phase';
      next.currentTurnSeatId = seatId;
      next.pendingSeatIds = [seatId];
      return { state: next, events: [{ type: 'WORD_SELECTED', hostSeatId: seatId }] };
    }

    if (action.type === 'SUBMIT_HINT') {
      const next = cloneState(fullState);
      const target = LEXICON_MAP[next.secretTargetId];
      const text = String(action.payload.text).trim();
      const sim = computeSimilarity(target, text);
      // Try to find bilingual display pair if it matched a curated clue or lexicon entry
      let enAlt = action.payload.en || null;
      if (!enAlt) {
        const hit = target.clues.find((c) => normWord(c.zh) === normWord(text) || normWord(c.en) === normWord(text));
        if (hit) enAlt = normWord(hit.zh) === normWord(text) ? hit.en : hit.zh;
      }

      const hintObj = {
        index: next.hints.length + 1,
        text,
        alt: enAlt,
        similarity: sim,
        overload: sim >= OVERLOAD_THRESHOLD,
      };
      next.hints.push(hintObj);

      if (sim >= OVERLOAD_THRESHOLD) {
        next.overloadTriggered = true;
        return {
          state: transitionToGuessPhase(next),
          events: [{ type: 'HINT_OVERLOAD', similarity: sim, text }],
        };
      }

      if (next.hints.length >= MAX_HINTS) {
        return {
          state: transitionToGuessPhase(next),
          events: [{ type: 'HINTS_MAXED', count: next.hints.length }],
        };
      }

      return { state: next, events: [{ type: 'HINT_ADDED', similarity: sim, text }] };
    }

    if (action.type === 'FINISH_HINTS') {
      return {
        state: transitionToGuessPhase(fullState),
        events: [{ type: 'HINTS_FINISHED' }],
      };
    }

    if (action.type === 'SUBMIT_GUESS') {
      const next = cloneState(fullState);
      const usePiece = Boolean(action.payload?.usePiece);
      if (usePiece) {
        next.players[seatId].pieces -= 1;
      }
      next.guesses[seatId] = {
        guess1: String(action.payload.guess1).trim(),
        guess2: usePiece ? String(action.payload.guess2).trim() : '',
        usedPiece: usePiece,
      };
      next.pendingSeatIds = next.pendingSeatIds.filter((id) => id !== seatId);

      if (next.pendingSeatIds.length === 0) {
        return {
          state: resolveTurnGuesses(next),
          events: [{ type: 'TURN_RESOLVED', round: next.round }],
        };
      }

      return { state: next, events: [{ type: 'GUESS_LOCKED', seatId }] };
    }

    if (action.type === 'ADVANCE_TURN') {
      const next = cloneState(fullState);
      next.pendingSeatIds = next.pendingSeatIds.filter((id) => id !== seatId);
      if (next.pendingSeatIds.length > 0) {
        return { state: next, events: [{ type: 'READY_NEXT', seatId }] };
      }

      // Advance host cursor or round
      next.hostCursor += 1;
      if (next.hostCursor >= next.seatOrder.length) {
        if (next.round >= next.totalRounds) {
          next.phase = 'ended';
          next.currentTurnSeatId = null;
          next.pendingSeatIds = [];
          return { state: next, events: [{ type: 'MATCH_ENDED' }] };
        }
        next.round += 1;
        next.hostCursor = 0;
      }
      return {
        state: startNextHostTurn(next),
        events: [{ type: 'NEXT_HOST', round: next.round, hostSeatId: next.seatOrder[next.hostCursor] }],
      };
    }

    return { state: fullState };
  },

  onPhaseTimeout(fullState, ctx) {
    const rng = ctx?.rng || Math.random;
    if (fullState.phase === 'select_word') {
      const act = decideBotAction(fullState, fullState.hostSeatId, { rng });
      if (act) return GameRules.applyAction(fullState, fullState.hostSeatId, act, ctx);
    }
    if (fullState.phase === 'hint_phase') {
      let s = cloneState(fullState);
      if (s.hints.length === 0) {
        const act = decideBotAction(s, s.hostSeatId, { rng });
        if (act && act.type === 'SUBMIT_HINT') {
          s = GameRules.applyAction(s, s.hostSeatId, act, ctx).state;
        }
      }
      if (s.phase === 'hint_phase') {
        return { state: transitionToGuessPhase(s), events: [{ type: 'HINT_TIMEOUT' }] };
      }
      return { state: s, events: [{ type: 'HINT_TIMEOUT' }] };
    }
    if (fullState.phase === 'guess_phase') {
      const next = cloneState(fullState);
      for (const sid of next.pendingSeatIds) {
        next.guesses[sid] = { guess1: '—', guess2: '', usedPiece: false };
      }
      next.pendingSeatIds = [];
      return { state: resolveTurnGuesses(next), events: [{ type: 'GUESS_TIMEOUT' }] };
    }
    if (fullState.phase === 'turn_reveal') {
      const next = cloneState(fullState);
      next.pendingSeatIds = [];
      next.hostCursor += 1;
      if (next.hostCursor >= next.seatOrder.length) {
        if (next.round >= next.totalRounds) {
          next.phase = 'ended';
          next.currentTurnSeatId = null;
          return { state: next, events: [{ type: 'MATCH_ENDED' }] };
        }
        next.round += 1;
        next.hostCursor = 0;
      }
      return { state: startNextHostTurn(next), events: [{ type: 'TURN_TIMEOUT_ADVANCE' }] };
    }
    return null;
  },

  getPhaseTimer(fullState) {
    if (fullState.phase === 'select_word') {
      return { phaseKey: `sel-r${fullState.round}-h${fullState.hostCursor}`, durationMs: 30000 };
    }
    if (fullState.phase === 'hint_phase' && fullState.hintTimerSec > 0) {
      return {
        phaseKey: `hint-r${fullState.round}-h${fullState.hostCursor}`,
        durationMs: fullState.hintTimerSec * 1000,
      };
    }
    if (fullState.phase === 'guess_phase' && fullState.guessTimerSec > 0) {
      return {
        phaseKey: `guess-r${fullState.round}-h${fullState.hostCursor}`,
        durationMs: fullState.guessTimerSec * 1000,
      };
    }
    if (fullState.phase === 'turn_reveal') {
      return { phaseKey: `rev-r${fullState.round}-h${fullState.hostCursor}`, durationMs: 35000 };
    }
    return null;
  },

  /**
   * STRICT SECRET PROJECTION:
   * - Envelopes: viewer ONLY sees their own 5-word envelope.
   * - secretTarget: ONLY visible to active Host (during select/hint/guess) or to everyone during turn_reveal/ended!
   * - guesses: during guess_phase, viewer ONLY sees whether others locked in (never their guess text!).
   */
  projectState(fullState, viewerSeatId) {
    const isReveal = fullState.phase === 'turn_reveal' || fullState.phase === 'ended';
    const isHostViewer = Boolean(viewerSeatId && viewerSeatId === fullState.hostSeatId);
    const targetObj = fullState.secretTargetId ? LEXICON_MAP[fullState.secretTargetId] : null;
    const canSeeTarget = Boolean(targetObj && (isHostViewer || isReveal));

    const myEnvelope = viewerSeatId
      ? (fullState.envelopes[viewerSeatId] || []).map((e) => {
          const w = LEXICON_MAP[e.wordId];
          return { wordId: e.wordId, zh: w.zh, en: w.en, cat: w.cat, used: e.used };
        })
      : [];

    const usedHintNorms = new Set(fullState.hints.map((h) => normWord(h.text)));
    const hostRadarOptions =
      isHostViewer && fullState.phase === 'hint_phase' && targetObj
        ? getHostRadarOptions(targetObj.id, usedHintNorms).slice(0, 24)
        : [];

    const playersView = fullState.seatOrder.map((sid) => {
      const pl = fullState.players[sid];
      return {
        seatId: sid,
        name: pl.name,
        avatar: pl.avatar,
        isBot: pl.isBot,
        score: pl.score,
        pieces: pl.pieces,
        correctGuesses: pl.correctGuesses,
        successfulDefenses: pl.successfulDefenses,
        isHost: sid === fullState.hostSeatId,
        isPending: fullState.pendingSeatIds.includes(sid),
        submittedGuess: fullState.phase === 'guess_phase' && sid !== fullState.hostSeatId && !fullState.pendingSeatIds.includes(sid),
      };
    });

    return {
      phase: fullState.phase,
      round: fullState.round,
      totalRounds: fullState.totalRounds,
      multiplier: fullState.round >= 2 ? 2 : 1,
      hostCursor: fullState.hostCursor,
      hostSeatId: fullState.hostSeatId,
      currentTurnSeatId: fullState.currentTurnSeatId,
      pendingSeatIds: fullState.pendingSeatIds.slice(),
      players: playersView,
      mySeatId: viewerSeatId,
      myEnvelope,
      secretTarget: canSeeTarget
        ? { id: targetObj.id, zh: targetObj.zh, en: targetObj.en, cat: targetObj.cat }
        : null,
      hints: fullState.hints.slice(),
      overloadTriggered: fullState.overloadTriggered,
      maxHintIndex: fullState.maxHintIndex,
      hostRadarOptions,
      myGuess: viewerSeatId && fullState.guesses[viewerSeatId] ? { ...fullState.guesses[viewerSeatId] } : null,
      turnReveal: isReveal ? fullState.turnReveal : null,
      turnHistoryCount: fullState.turnHistory.length,
    };
  },

  computeBotAction(fullState, botSeatId, ctx) {
    return decideBotAction(fullState, botSeatId, ctx);
  },

  getResult(fullState) {
    if (fullState.phase !== 'ended') return null;
    const ranked = fullState.seatOrder
      .map((sid) => fullState.players[sid])
      .slice()
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.correctGuesses - a.correctGuesses ||
          b.successfulDefenses - a.successfulDefenses ||
          b.pieces - a.pieces
      );

    const top = ranked[0]?.score ?? 0;
    const winnerSeatIds = ranked.filter((p) => p.score === top).map((p) => p.seatId);

    return {
      winnerSeatIds,
      rankings: ranked.map((p, idx) => ({
        seatId: p.seatId,
        score: p.score,
        label: `${p.score} pts (✓${p.correctGuesses} · 🛡${p.successfulDefenses})${
          idx === 0 ? ' ★' : idx === ranked.length - 1 ? ' ✕' : ''
        }`,
      })),
      summary: {
        zh: `${fullState.totalRounds} 大轮语义暗战落幕！冠军以 ${top} 分斩获「联盟徽章」直通生活馆！`,
        en: `${fullState.totalRounds}-round semantic deduction complete! Champion claims the Alliance Token with ${top} pts!`,
      },
    };
  },
};
