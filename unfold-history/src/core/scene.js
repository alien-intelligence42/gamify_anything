// The same data contract is used by the workshop, standalone player and site.
// A scene may override just one field. Targets always follow choice order.
const climates = {
  court: ['dust'], gate: ['mist', 'dust', 'stars'], study: ['dust'],
  river: ['petals', 'mist', 'fireflies'], village: ['petals', 'fireflies'],
  forest: ['fireflies', 'mist', 'petals'], radio: ['rain', 'mist', 'stars'],
  pier: ['mist', 'rain', 'stars'], city: ['rain', 'stars', 'mist'], orbit: ['stars', 'dust'],
};
const heroes = ['envoy', 'fisher', 'keeper', 'traveler'];
const weatherTypes = ['petals', 'rain', 'fireflies', 'dust', 'snow', 'stars', 'mist'];
const kinds = ['king', 'scribe', 'elder', 'jade', 'map', 'letter', 'boat', 'tree', 'grain',
  'radio', 'lamp', 'box', 'book', 'sign', 'gate', 'stone', 'console'];
const validObject = t => kinds.includes(t?.kind) && typeof t.name === 'string' &&
  /^[\p{L}\p{N}· -]{1,6}$/u.test(t.name) && t.name.trim().length > 0;

// Only return the small set of fields that the renderer understands. Never
// forward downloaded properties as HTML, URLs, CSS or drawing instructions.
export function sceneData(scene, count) {
  if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return null;
  const { place, hero, weather, targets, item } = scene;
  const data = {};
  if (place !== undefined) {
    if (typeof place !== 'string' || !Object.hasOwn(climates, place)) return null;
    data.place = place;
  }
  if (hero !== undefined) {
    if (!heroes.includes(hero)) return null;
    data.hero = hero;
  }
  if (weather !== undefined) {
    if (!weatherTypes.includes(weather)) return null;
    data.weather = weather;
  }
  if (targets !== undefined) {
    if (!Array.isArray(targets) || targets.length !== count) return null;
    data.targets = [];
    for (const t of targets) {
      if (!validObject(t) || data.targets.some(other => other.name === t.name.trim())) return null;
      data.targets.push({ name: t.name.trim(), kind: t.kind });
    }
  }
  if (item !== undefined) {
    if (!validObject(item) || ['king', 'scribe', 'elder'].includes(item.kind)) return null;
    const { name, kind, note, unlock } = item;
    if (typeof note !== 'string' || !note.trim() || [...note].length > 70 || /[<>]/.test(note) ||
        !Number.isInteger(unlock) || unlock < 0 || unlock >= count) return null;
    data.item = { name: name.trim(), kind, note: note.trim(), unlock };
  }
  return Object.keys(data).length ? data : null;
}

const settings = [
  ['orbit', /太空|宇航|宇宙|飞船|空间站|星际|星球|银河系|星舰|火星|月球|月面|舷窗|舱门|轨道舱|外星|航天|\b(astronaut|orbit|mars|lunar|spaceship|spacecraft|space station)\b/i],
  ['radio', /无线电|电台|对讲机|收音机|值班室|灯塔|灯室|中继站|广播站|\b(lighthouse|radio)\b/i],
  ['pier', /海岸|大海|海边|海岛|海港|海上|海面|海浪|海洋|海底|海滩|海风|海湾|出海|填海|东海|航海|孤岛|小岛|港口|码头|渡轮|船长|轮船|沙滩|礁石|\b(ocean|sea|beach|coast|island|pier|harbor)\b/i],
  ['city', /霓虹|都市|现代|城市|街灯|汽车|地铁|公交|车站|高铁|出租车|路灯|马路|十字路口|电梯|商场|大厦|公寓|医院|校园|学校|放学|街头|侦探|记者|手机|电脑|实验室|机器人|程序员|工程师|警察|上海|北京|\b(city|metro|school|train|robot|street)\b/i],
  ['gate', /宫门|城门|关外|城墙|入城|城楼|城头|都城|古城|邯郸|咸阳|关隘|入关|府门|窄巷|军营|营门|帐外|营地|出城|京城|负荆请罪|避车|门槛/],
  ['court', /宫殿|章台|宫廷|王宫|皇宫|大殿|殿前|朝堂|入朝|宫中|朝中|君王|皇帝|秦王|赵王|项羽|鸿门|赴宴|宴席|入席|帐中|九宾/],
  ['river', /江上|江边|江面|长江|黄河|河边|河岸|河畔|河水|河道|水车|河湾|湖边|西湖|渡口|划船|渔船|草船|渡江|渡船|船头|船舷|溪水|潭水|桥下|桥头|过桥|溪边|水患|洪水|\b(river|creek|lake|ferry)\b/i],
  ['study', /书房|书斋|书阁|书桌|藏书楼|图书馆|驿舍|屋里|室内|书箧|舆图|灯下|案上|案头|窗下|落款|誊写|原稿|凿壁|书法|练字|字帖|老钟|门内|\b(library|desk|study)\b/i],
  ['village', /三顾|隆中|草堂|草庐|茅庐|村|农田|田埂|耕田|农夫|春耕|稻田|家乡|小镇|民居|桃源|守株待兔|水井|\b(village|farm)\b/i],
  ['forest', /山上|山间|山脚|山路|山谷|山洞|藏到树后|山林|山野|雪山|移山|森林|树林|竹林|林中|林间|树下|林子|桃花林|荒野|草原|小路|\b(forest|woods|mountain|jungle)\b/i],
];
const locate = text => settings.find(([, rule]) => rule.test(text))?.[0];

function protagonist(role, home) {
  if (/渔|捕鱼|船夫|摆渡|fisher/i.test(role)) return 'fisher';
  if (/精卫|夸父|大禹|愚公|守卷人/.test(role)) return 'traveler';
  if (/蔺相如|使者|使臣|大臣|刘备|刘邦|廉颇|诸葛亮|将军|史官|丞相|书生|孔明/.test(role)) return 'envoy';
  if (['pier', 'radio', 'orbit', 'city'].includes(home)) return 'keeper';
  return ['court', 'gate'].includes(home) ? 'envoy' : 'traveler';
}

function climate(text, place, index) {
  if (/雪|冰封|严冬|\bsnow/i.test(text)) return 'snow';
  if (/雨|雷声|风暴|\b(rain|storm)/i.test(text)) return 'rain';
  if (/雾|朦胧|\b(fog|mist)/i.test(text)) return 'mist';
  if (/落花|花瓣|桃花|梨花|樱花|春风/.test(text)) return 'petals';
  if (/萤火|流萤/.test(text)) return 'fireflies';
  if (/星空|星光|夜色|入夜|半夜|深夜|月光|夜晚|\bnight/i.test(text)) return 'stars';
  const palette = climates[place];
  return palette[index % palette.length];
}

// Prefer what the player is acting upon. If an action only says "wait" or
// "accept", ground it in a visible object from the scene, then its setting.
const objects = [
  ['scribe', /托人留下名帖/, '书童'],
  ['gate', /推窗|打开窗/, '木窗'],
  ['gate', /门外的人|开门/, '门口'],
  ['console', /氧气/, '供氧台'],
  ['console', /能源/, '供能台'],
  ['tree', /树后|树下/, '老树'],
  ['stone', /最后一颗/, '石子'],
  ['letter', /签字|署名/, '约书'],
  ['gate', /登门/, '府门'],
  ['book', /原文|故事/, '书卷'],
  ['king', /秦王|赵王|项羽|君王|国王|皇帝|主君|大王|周瑜/],
  ['elder', /诸葛亮|孔明|先生|村长|长者|老船家|老人|村老|师父|老朋友|师傅/],
  ['scribe', /张飞|随从|书吏|史官|小吏|张良|鲁肃|蔺相如|廉颇|使者|车夫|门客|舍人|少年|村人|孩子|同伴|同行人/],
  ['map', /舆图|地图|海图|星图|图册|路线图|藏宝图|图纸|草图|图卷|折痕/],
  ['jade', /和氏璧|玉佩|玉玺|白璧|玉璧|关印|印章|宝石|水晶/],
  ['letter', /名帖|请帖|纸条|信封|书信|国书|旧信|来信|回信|家书|回执|收条|字条|白纸|告示|归票|约书|空纸/],
  ['book', /字帖|旧簿|薄簿|手稿|原稿|笔记|日记|日誌|日志|古书|名册|簿子|名簿|旧令|册子|档案|缺页|卷宗|书卷|账本|书籍/],
  ['box', /蓝铁盒|铁盒|木箱|箱子|盒子|玉匣|宝箱|老钟|钥匙|行囊|礼物|工具箱|氧气瓶|钱袋/],
  ['radio', /对讲机|无线电|旧电台|电台|广播|收音机|电话|手机|信号/],
  ['console', /控制台|控制器|终端|电脑|机器|开关|屏幕|键盘|数据|密码/],
  ['lamp', /塔灯|信号灯|灯笼|路灯|油灯|灯火|烛火|蜡烛|手电筒|火把/],
  ['boat', /官船|渡船|小船|渔船|渡轮|轮船|草船|船桨|船帆|浮舟|帆船/],
  ['grain', /谷种|稻种|粮食|稻谷|种子|粮仓|粮车|粮草|存粮|食物/],
  ['tree', /桃树|老树|树枝|柳树|树干|树根|大树|松树|梨树|树桩|藤条/],
  ['gate', /舱门|大门|山门|帐门|宫门|门口|后门|城门|入口|出口|洞口|房门/],
  ['stone', /小石子|石子|石头|陨石|石碑|石块|石缝|巨石|礁石/],
  ['sign', /沿着「[^」]+」的标记/, '路标'],
  ['sign', /路牌|站牌|标记|招牌|路标|指示牌|记号|界碑/],
];

const fixtures = {
  court: ['君王 king', '史官 scribe', '国书 letter'],
  gate: ['城门 gate', '告示 sign', '使者 scribe'],
  study: ['书卷 book', '信笺 letter', '烛台 lamp'],
  river: ['小船 boat', '岸柳 tree', '青石 stone'],
  village: ['村民 scribe', '老树 tree', '村口 gate'],
  forest: ['路标 sign', '古树 tree', '山石 stone'],
  pier: ['小艇 boat', '信号灯 lamp', '对讲机 radio'],
  radio: ['电台 radio', '操作台 console', '旧铁盒 box'],
  city: ['路牌 sign', '路灯 lamp', '终端 console'],
  orbit: ['控制台 console', '舱门 gate', '通讯器 radio'],
};

function interactions(node, place, role, item) {
  const used = new Set([role, item?.name]);
  const modern = ['radio', 'pier', 'city', 'orbit'].includes(place);
  function find(text) {
    for (const [kind, rule, alias] of objects) {
      const match = rule.exec(text);
      if (!match) continue;
      const name = alias || match[0];
      if (used.has(name)) continue;
      if (modern && ['scribe', 'elder'].includes(kind)) {
        if (!used.has('通讯器')) return { name: '通讯器', kind: 'radio' };
        continue;
      }
      return { name, kind };
    }
  }
  function fallback() {
    for (const entry of [...fixtures[place], '纸条 letter', '提灯 lamp']) {
      const [name, kind] = entry.split(' ');
      if (!used.has(name)) return { name, kind };
    }
  }
  // Reserve explicit references before using context to fill gaps.
  const direct = node.choices.map(({ label }) => {
    const target = find(label);
    if (target) used.add(target.name);
    return target;
  });
  return direct.map(target => {
    if (target) return target;
    const prop = find(node.title + ' ' + node.text) || fallback();
    used.add(prop.name);
    return prop;
  });
}

// Require both a prop in the opening and an action that actually uses it.
// An authored scene, even one specifying only weather, always takes priority.
function openingItem({ text, choices }) {
  if (choices.length < 2) return;
  const action = choices[1].label;
  for (const [name, kind, use, note] of [
    ['名帖', 'letter', /名帖|托人传话/, '名帖上写着「求贤若渴」。你可以把它交给书童，托他转呈。'],
    ['关印', 'jade', /关印|交印/, '你认出印上的关名。把它放在案前，足以让席上众人看清你的诚意。'],
    ['军令状', 'letter', /署名|成败|作保/, '纸上写明了交期和数目。看清自己的落款，你可以当众担下这份责任。'],
    ['钥匙', 'box', /开门|开锁|打开|解锁|钥匙/, '钥匙的齿痕和锁孔吻合。现在可以试着打开它了。'],
    ['电池', 'box', /启动|供电|接通|打开|充电/, '电池还剩一点电，足够启动一次设备。'],
    ['海图', 'map', /引航|航行|航线|出海/, '海图上用细线标出了避开暗礁的航道。'],
    ['地图', 'map', /叫住同行人/, '摊开折角，你发现两条路在前方交会。站在这里，正好能叫住同行人。'],
    ['地图', 'map', /地图|寻路|近路|带路/, '地图的折痕里还藏着一条小路。'],
    ['手稿', 'book', /那页|藏好|收进|手稿/, '那页纸上是明日的日期。你可以先把它单独收好。'],
    ['原稿', 'book', /拓回原稿/, '薄纸下还留着一点墨香。把掌纹按在这里，或许能留住字迹。'],
  ]) {
    if (text.includes(name) && use.test(action)) return { name, kind, note, unlock: 1 };
  }
}

export function sceneFor(story, index, art = 'valley') {
  const { nodes, title, role, goal } = story;
  const node = nodes[index];
  const explicit = sceneData(node.scene, node.choices.length) || {};
  const opening = nodes[0].text.split('\n')[0];
  const home = locate([title, role, opening, goal].join(' ')) ||
    (art === 'palace' ? 'court' : art === 'sea' ? 'pier' : 'forest');
  const place = explicit.place || locate(node.title) || (index === 0 && locate(opening)) || locate(node.text) || home;
  const item = explicit.item || (index === 0 && !node.scene && openingItem(node));
  return {
    place,
    hero: explicit.hero || protagonist(role, home),
    weather: explicit.weather || climate(node.title + ' ' + node.text, place, index),
    targets: explicit.targets || interactions(node, place, role, item),
    ...(item ? { item } : {}),
  };
}
