import { endeavor } from './endeavor.js';
import { examples } from './examples.js';
import { voyage } from './voyage.js';
import { encounter } from './history.js';
import { MAX_SOURCE, validateStory } from '../history/runtime.js';
import { manuscript, expedition, pledge, chronicle } from './paths.js';

// Accept plain text, a title on its own line, or an explicit role. No markup
// from the manuscript is interpreted. Keep excerpts at Unicode boundaries.
const clip = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/[\uD800-\uDBFF]$/, '') + '…';
const compact = s => s.replace(/\s+/gu, '');
const names = /诸葛亮|孔明|陈胜|吴广|赵括|赵高|司马相如|姜子牙|周文王|田单|刘备|关羽|张飞|赵云|周瑜|鲁肃|孙权|曹操|曹冲|司马懿|刘邦|项羽|张良|樊哙|韩信|萧何|范增|项伯|项庄|勾践|夫差|范蠡|西施|蔺相如|廉颇|秦王|赵王|荆轲|燕太子丹|秦始皇|嬴政|管仲|鲍叔牙|齐桓公|晏子|孔子|孟子|庄子|墨子|老子|屈原|孙膑|田忌|孙武|商鞅|司马迁|苏武|张骞|卫青|霍去病|李世民|魏征|武则天|李清照|李白|杜甫|白居易|王维|苏轼|陶渊明|汪伦|岳飞|文天祥|郑和|王阳明|花木兰|木兰|大禹|愚公|精卫|夸父|女娲|后羿|嫦娥|伯牙|钟子期|司马光|孔融|孟母|匡衡|王羲之|王昭君|班超|张衡|鲁班|王戎|孙悟空|唐僧/g;
const occupations = /探险家|宇航员|考古学家|研究员|科学家|航海家|工程师|图书管理员|守夜人|守塔人|送信人|渔夫|渔人|少年|少女|小女孩|小男孩|小学生|学生|老人|老人家|女孩|男孩|小王子|公主|耕者|农民|船夫|裁缝|工匠|匠人|木匠|青年|年轻人|旅人|商人|诗人|樵夫|书生|农夫|学徒|将军|使者|村民|牧童|船长|医生|侦探|记者|邮差|画家|老师|骑士|巫师|精灵|机器人|小狐狸|小白兔|小猫|小狗/;
const nick = /(?:名叫|名为|叫作|叫做|叫)([\p{Script=Han}]{1,4}?)(?=的|[，。\s、]|住在|在|从|$)|(?:^|[，。\s]|少年|少女|邮差|侦探|医生|工程师|记者|女孩|男孩|学生|船长|守塔人|宇航员|科学家|主人公)([小阿老][\p{Script=Han}])(?=和|在|是|想|有|来|要|正|因|[,，。\s]|来到|一|从|走|捡|发|遇|接|去|被|乘|离|向|为|到|找|打|带|拿|看|站|每|将|决|回|误|听|住|与|偷偷|独自|得到|穿|意外|喜欢|进入|为了|$)/u;
const subject = /(?:^|[，。\s]|少年|少女|邮差|侦探|医生|工程师|记者|女孩|男孩|学生|船长|守塔人|宇航员|科学家|主人公)([赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦许何吕张孔曹华金魏陶姜谢邹苏潘范彭鲁韦马方任袁柳唐罗宋林徐郭高胡郑梁叶刘陆顾萧][\p{Script=Han}]{1,2}?)(?=在|是|来到|从|走进|捡到|发现|遇|接|去|被|乘|离|向|到|找|带|拿|看|站|每|将|决定|回|误|听|住|与|偷偷|独自|得到|穿|意外|喜欢|进入|为了)/u;
const location = /月球基地|空间站|太空站|火星|月球|孤岛|海岛|小岛|灯塔|图书馆|博物馆|实验室|校园|学校|车站|古城|宫殿|皇宫|草堂|山村|村庄|小镇|森林|树林|山洞|桃花林|沙漠|雪山|草原|大海|海边|湖边|江边|河边|河岸|山谷|长安|洛阳|咸阳|杭州|北京|上海|西湖|长江|黄河|东海|西域|隆中|鸿门|赤壁/;
const object = /传国玉玺|和氏璧|玉佩|宝藏|秘密|真相|宝石|地图|日记|钥匙|信封|书信|信件|来信|古书|手稿|石头|水晶|古钟|宝箱|箱子|盒子|老钟|怀表|时钟|日晷|铃铛|照片|种子|泉水|水源|水井|食物|药草|草药|解药|粮食|粮草|物资|黄金鸟|黄金|乐谱|镜子|书法|小鸟|小猫|小狗|风筝|气球|礼物|灯笼|花朵|月光|太阳|阳光|星光|流星|陨石|飞船|轮船|信号|密码|电台|电池|能源|氧气|数据|记忆|时间|梦想|自由|光合作用|水循环/;
const journey = /寻找|出发|前往|迷路|发现|捡到|走进|探险|迷失|寻觅|遇见|追寻|探索|漂流|找回|出海|闯入|救出|找到了|找寻|旅行|捡起|穿越|潜入|进入|航行|出使|找到|失踪|失去|秘密|消失|旅程|\b(?:found|find|lost|explore|discover(?:ed)?)\b/i;
const deadline = /立下|许诺|承诺|期限|约定|天内|日内|必须|来不及|截止|答应|之前|来得及|誓言|限期|限时|军令状|交付|如期|到期|\bdeadline\b/i;

function keyTerm(body, ignored) {
  // Rank recurring content words, skipping function words and punctuation.
  const counts = new Map();
  if (Intl.Segmenter) {
    const words = new Intl.Segmenter('zh', { granularity: 'word' }).segment(body);
    for (const { segment: w, isWordLike } of words) {
      if (!isWordLike || ignored.includes(w) || w.length < 2 || w.length > 12 || !/\p{Letter}/u.test(w) ||
        /^(?:公元前|公元|一个|一天|从前|之前|有个|一下|没有|因为|所以|不能|正在|我们|他们|为了|还有|这个|最后|自己|怎么|什么|来到|于是|有一|就是|如果|this|story|about|who|the|and|an|of|to|at|in|on|was|is|he|she|it|for|from|that|with|one|there|as|but|his|her)$/i.test(w)) continue;
      counts.set(w, (counts.get(w) || 0) + 1);
    }
  }
  let best, score = 0;
  for (const [key, n] of counts) {
    if (n > score) { best = key; score = n; }
  }
  return best || clip(body, 10);
}

function historical(body, people) {
  for (const [match, kind, title, hero, guest, task] of [
    [/完璧归赵|蔺相如.{0,25}(?:和氏璧|奉璧|入秦)|和氏璧.{0,70}蔺相如/, 'retelling', '完璧归赵', '蔺相如', '秦王'],
    [/桃花源记|武陵人捕鱼|晋太元中.{0,20}渔/, 'retelling', '桃花源记', '武陵渔人'],
    [/三顾茅庐|三顾草庐|隆中对|刘备.{0,26}(?:拜访|请|寻访|求见).{0,16}(?:诸葛亮|孔明)/, 'visit', '三顾茅庐', '刘备', '诸葛亮'],
    [/负荆请罪|将相和|廉颇.{0,25}(?:请罪|道歉|避让|不服)/, 'reconcile', '负荆请罪', '廉颇', '蔺相如'],
    [/鸿门宴|项庄舞剑|刘邦.{0,18}鸿门/, 'feast', '鸿门宴', '刘邦', '项羽'],
    [/草船借箭|诸葛亮.{0,30}(?:借箭|十万支箭)/, 'voyage', '草船借箭', '诸葛亮', '周瑜'],
    [/苏武牧羊/, 'endeavor', '苏武牧羊', '苏武', null, '守住使节的承诺，回到故国'],
    [/精卫填海|精卫.{0,20}(?:衔|填)/, 'endeavor', '精卫填海', '精卫', null, '填平东海'],
    [/愚公移山|愚公.{0,20}(?:山|移)/, 'endeavor', '愚公移山', '愚公', null, '移走门前的两座山'],
    [/夸父逐日/, 'endeavor', '夸父逐日', '夸父', null, '追上太阳'],
    [/大禹治水/, 'endeavor', '大禹治水', '大禹', null, '平息水患'],
    [/凿壁偷光/, 'endeavor', '凿壁偷光', '匡衡', null, '借来灯火读完手中的书'],
    [/守株待兔|田中有株|兔走触株/, 'endeavor', '守株待兔', '农夫', null, '让全家吃饱饭'],
    [/刻舟求剑|楚人有涉江者/, 'endeavor', '刻舟求剑', '渡江的楚人', null, '找回落水的失物'],
  ]) if (match.test(body)) return { kind, title, hero, guest, task };
  const [hero, guest] = people;
  if (guest) {
    if (/拜访|求贤|求教|拜师|求见/.test(body)) return { kind: 'visit', hero, guest };
    if (/请罪|和解|赔罪|道歉/.test(body)) return { kind: 'reconcile', hero, guest };
    if (body.includes(guest + '赴宴') || /设宴|宴请/.test(body.slice(body.indexOf(hero), body.indexOf(guest)))) return { kind: 'feast', hero: guest, guest: hero };
    if (/赴宴|设宴|宴会|宴请/.test(body)) return { kind: 'feast', hero, guest };
  }
  return {};
}

export function analyze(source) {
  const lines = source.trim().split(/\n+/).map(s => s.trim()).filter(Boolean);
  let heading = '', assigned = '';
  if (lines.length > 1 && lines[0].length <= 24 && !/[，。！？：:,.!?]/.test(lines[0])) {
    heading = lines.shift().replace(/^#+\s*/, '').replace(/^《|》$/g, '').trim();
  }
  const roleLine = lines[0]?.match(/^(?:角色|主角|扮演)[：:]\s*(.{1,20})$/);
  if (lines.length > 1 && roleLine) { assigned = roleLine[1].trim(); lines.shift(); }
  const body = lines.join(' ').replace(/\s+/g, ' ');
  const parts = lines.flatMap(s => s.split(/(?<=[。！？!?；;])|(?<=\.)\s+/)).map(s => s.trim()).filter(Boolean);
  if (parts.length === 1 && body.length > 20) parts.splice(0, 1, ...body.split(/[，,]/).filter(Boolean));
  const opening = clip(parts[0] || body, 55);
  const middle = parts.length > 2 ? clip(parts[Math.floor(parts.length / 2)], 55) : '';
  const closing = parts.length > 1 ? clip(parts.at(-1), 55) : '';
  const people = [...new Set(body.match(names))];
  const facts = historical(heading + ' ' + body, people);
  const nickname = body.match(nick);
  const english = body.match(/\b([A-Z][a-z]{1,17})\s+(?:found|finds|left|discovered|walked|was|had|wants|travels|is|lives|lived|went)\b/)?.[1];
  const animal = body.match(/一只(小?(?:猫头鹰|猫|狗|狐狸|兔子|鸟|松鼠|乌龟|鹿|熊猫))/)?.[1];
  const inferred = [people[0], nickname?.[1], nickname?.[2], body.match(subject)?.[1], animal]
    .filter(Boolean).sort((a, b) => body.indexOf(a) - body.indexOf(b))[0];
  const person = assigned || facts.hero || inferred || body.match(occupations)?.[0] ||
    (english && !/^(This|That|There|What|She|The|It|They)$/.test(english) ? english : undefined);
  const other = [facts.guest, ...people].find(p => p && p !== person);
  const place = body.match(location)?.[0];
  const target = body.match(/(?:寻找|找回|找到|失去了?|追寻|发现了?|捡到了?)(?:一[个位只封颗本张盏把座枚])?([\p{Script=Han}]{2,8})(?=[，。；！\s]|$)/u)?.[1];
  const item = target?.match(object)?.[0] || target?.split('的').at(-1) ||
    body.match(object)?.[0] || body.match(/\b(?:found|lost|finds?|discovered) (?:an? |the |its |his |her |their |my )?([a-z]{2,12})\b/i)?.[1];
  const term = item || place || keyTerm(body, [...people, person]);
  const wish = body.match(/(?:立志要?|决心要?|发誓要?|想要|愿望是|希望能?|打算|为了|决定要?|梦想是)([\p{Script=Han}]{2,16})(?=[，。；！\s]|$)/u)?.[1];
  const task = facts.task || wish;
  // An explicit protagonist takes priority over a conflicting scripted role.
  let kind = !assigned || assigned === facts.hero ? facts.kind : null;
  if (!kind) {
    if (deadline.test(body)) kind = 'pledge';
    else if (task) kind = 'endeavor';
    else if (journey.test(body)) kind = 'journey';
    else if (person || /公元|战国|朝代|典故|皇帝|春秋/.test(body)) kind = 'chronicle';
    else kind = 'manuscript';
  }
  const title = heading || facts.title || body.match(/^《([^》]{1,24})》/)?.[1]?.trim() ||
    (body.length <= 12 ? body.replace(/[。！？，]+$/, '').trim() : '') ||
    (person && place ? clip(person + ' · ' + place, 24) : clip((item || person || term) + (kind === 'pledge' ? '之约' : '异闻'), 24));
  const role = person || { manuscript: '守卷人', pledge: '受托人', chronicle: '史官', endeavor: '追梦人', journey: '寻路人' }[kind];
  const time = body.match(/(?:[一二三四五六七八九十百两数\d]{1,8}[日天年时刻分秒]{1,2}(?:之?内|前|后)?|天亮前|天黑前|日落前|今夜|明早)/)?.[0];
  return { role, title, kind, other, place, item, term, task, time, opening, middle, closing };
}

export function adapt(raw) {
  const source = raw.trim();
  if (!source || raw.length > MAX_SOURCE) throw new Error('请输入 1 至 10000 字的原文。');
  const sample = examples.find(e => compact(source) === compact(e.source) || source === e.story.title);
  if (sample) return validateStory(sample.story);
  const facts = analyze(source);
  if (facts.kind === 'retelling') {
    const { story } = examples.find(e => e.story.role === facts.role);
    const first = story.nodes[0];
    return validateStory({ ...story, title: facts.title, nodes: [
      { ...first, text: '「' + facts.opening + '」\n' + first.text }, ...story.nodes.slice(1),
    ] });
  }
  const build = { chronicle, endeavor, visit: encounter, reconcile: encounter, feast: encounter, voyage, pledge, journey: expedition, manuscript }[facts.kind];
  return validateStory(build(facts));
}
