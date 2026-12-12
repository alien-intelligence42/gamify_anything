// Pure story logic for 鸿门: no rendering, no DOM — tested in tests/state.test.mjs.
// 杀机 (danger) rises with every misstep; at 100 Xiang Yu gives the order and the feast ends badly.

export const SAVE_KEY = 'hongmen-v2';
export const MAX_DANGER = 100;

export const CLUES = {
  xiangbo: { name: '项伯之约', text: '项伯昨夜私见张良，已与沛公约为婚姻，许诺在项王面前为你说话。' },
  plot: { name: '亚父之谋', text: '范增与项庄低语：席间举玉玦为号，项庄以舞剑为名，击沛公于坐。' },
  caowushang: { name: '曹无伤', text: '楚兵说，项王大怒，是因沛公左司马曹无伤派人来告：「沛公欲王关中」。' },
  postern: { name: '南面小门', text: '营地南墙有一处小门，门外沟壑直通骊山小道。车骑过不去，人可步行。' },
};

// Every choice in the story. effects: danger (杀机), favour (项王好感), flags.
export const CHOICES = {
  opening: {
    prompt: '项王按剑而坐，等你开口。',
    options: [
      { id: 'humble', label: '谢罪', text: '「臣与将军戮力而攻秦，将军战河北，臣战河南。不自意能先入关破秦，得复见将军于此。今者有小人之言，令将军与臣有郤。」', danger: -10, favour: 2 },
      { id: 'informer', label: '点破谗言', text: '「臣闻有人在将军面前进言，说臣欲王关中。此乃臣之左司马曹无伤，离间你我。」', danger: -15, favour: 2, needs: 'caowushang' },
      { id: 'claim', label: '据理力争', text: '「怀王有约：先入关者王之。臣闭关守之，是为将军守。」', danger: 30, favour: -2 },
      { id: 'defer', label: '让张良代言', text: '（你看向张良。）', danger: 5, favour: 0 },
    ],
  },
  jue1: {
    prompt: '范增举起所佩玉玦，示意项王。项王默然。',
    options: [
      { id: 'praise', label: '颂巨鹿之战', text: '「巨鹿一战，诸侯将入辕门，无不膝行而前，莫敢仰视。今日得饮将军之酒，臣之幸也。」', danger: -6, favour: 1 },
      { id: 'drink', label: '低头饮酒', text: '（你低头饮酒，不动声色。）', danger: 2, favour: 0 },
      { id: 'question', label: '问亚父举玦何意', text: '「亚父频举玉玦，所为何事？」', danger: 18, favour: -1 },
    ],
  },
  jue2: {
    prompt: '范增再举玉玦，目视项王。',
    options: [
      { id: 'kin', label: '与项伯叙婚约', text: '「项伯与臣，已约为婚姻。他日两家，当为一家。」', danger: -10, favour: 1, needs: 'xiangbo', otherwise: { danger: 6 } },
      { id: 'virtue', label: '称项王仁厚', text: '「天下皆知将军仁而爱人。臣今日来，正是信将军不负故人。」', danger: -5, favour: 1 },
      { id: 'leave', label: '起身告辞', text: '「臣不胜酒力，请先告退。」', danger: 22, favour: -1 },
    ],
  },
  jue3: {
    prompt: '范增第三次举玦，玉在火光中一亮。',
    options: [
      { id: 'pour', label: '为项王斟酒', text: '（你起身，亲手为项王斟满一卮，挡住了范增的视线。）', danger: -6, favour: 1 },
      { id: 'ask', label: '请教兵法', text: '「臣闻将军少时学剑，又学万人敌。愿闻其详。」', danger: 0, favour: 1 },
      { id: 'stare', label: '直视范增', text: '（你放下酒杯，直视范增。）', danger: 10, favour: 0 },
    ],
  },
  speech: {
    prompt: '项王：「壮士！能复饮乎？」',
    options: [
      { id: 'history', label: '直陈功过', text: '「臣死且不避，卮酒安足辞！夫秦王有虎狼之心，杀人如不能举，刑人如恐不胜，天下皆叛之。怀王与诸将约曰『先破秦入咸阳者王之』。今沛公先破秦入咸阳，毫毛不敢有所近，封闭宫室，还军霸上，以待大王来。劳苦而功高如此，未有封侯之赏，而听细说，欲诛有功之人。此亡秦之续耳，窃为大王不取也！」', danger: -20, favour: 2 },
      { id: 'humble', label: '谢酒不言', text: '「臣为沛公参乘，饮酒而已，何敢多言。」', danger: 0, favour: 0 },
      { id: 'threat', label: '以命相胁', text: '「今日谁敢动沛公一根毫毛，先问过樊哙手中这口剑！」', danger: 18, favour: -1 },
    ],
  },
  depart: {
    prompt: '帐外雨大了。沛公：「今者出，未辞也，为之奈何？」',
    options: [
      { id: 'go', label: '即刻脱身', text: '樊哙：「大行不顾细谨，大礼不辞小让。如今人方为刀俎，我为鱼肉，何辞为？」', danger: 0, favour: 0 },
      { id: 'return', label: '回帐辞别', text: '「不辞而去，失礼于项王。我回去辞别再走。」', danger: 25, favour: 0 },
    ],
  },
};

export function newState() {
  return {
    v: 2,
    act: 1,
    checkpoint: 'arrive',
    danger: 30,      // the army came to kill him; it starts high
    favour: 0,
    clues: [],
    picks: {},
    dodges: 0,
    fight: { tries: 0, won: false, time: 0 },
    stealth: { spotted: 0, caught: false },
    captured: false,
    ending: null,
    started: Date.now(),
  };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function hasClue(s, id) { return s.clues.includes(id); }

export function addClue(s, id) {
  if (!CLUES[id] || hasClue(s, id)) return s;
  return { ...s, clues: [...s.clues, id] };
}

export function addDanger(s, d) {
  const danger = clamp(s.danger + d, 0, MAX_DANGER);
  return { ...s, danger, captured: s.captured || danger >= MAX_DANGER };
}

// options shown for a choice, given clues
export function optionsFor(s, choiceId) {
  return CHOICES[choiceId].options.filter((o) => !o.needs || o.otherwise || hasClue(s, o.needs));
}

export function choose(s, choiceId, optionId) {
  const c = CHOICES[choiceId];
  const o = c?.options.find((x) => x.id === optionId);
  if (!o) throw new Error(`unknown choice ${choiceId}/${optionId}`);
  let eff = o;
  if (o.needs && !hasClue(s, o.needs)) {
    if (!o.otherwise) throw new Error(`${choiceId}/${optionId} needs ${o.needs}`);
    eff = { ...o, ...o.otherwise, favour: 0 };
  }
  let n = { ...s, picks: { ...s.picks, [choiceId]: optionId }, favour: s.favour + (eff.favour ?? 0) };
  n = addDanger(n, eff.danger ?? 0);
  return n;
}

// the sword dance: each pass of Xiang Zhuang's blade is either evaded or not
export function dancePass(s, evaded) {
  const n = addDanger(s, evaded ? -2 : 12);
  return { ...n, dodges: s.dodges + (evaded ? 1 : 0) };
}

// Fan Kuai's charge through the gate guards
export function fightResult(s, { won, time }) {
  let n = { ...s, fight: { tries: s.fight.tries + 1, won, time } };
  if (!won) return addDanger(n, 8);
  // every second Xiang Zhuang's sword keeps dancing costs a little
  return addDanger(n, time > 60 ? 15 : time > 35 ? 6 : 0);
}

export function spotted(s) {
  const n = { ...s, stealth: { ...s.stealth, spotted: s.stealth.spotted + 1 } };
  if (n.stealth.spotted >= 3) return { ...n, stealth: { ...n.stealth, caught: true } };
  return n;
}

export function endingOf(s) {
  if (s.captured || s.stealth.caught) return 'captured';
  if (s.stealth.spotted >= 1 || s.danger >= 65 || s.picks.depart === 'return') return 'narrow';
  return 'escape';
}

export const ENDINGS = {
  escape: {
    title: '脱身归汉',
    lines: [
      '你与樊哙、夏侯婴、靳强、纪信四人持剑盾步走，从骊山下，道芷阳间行。',
      '张良估算你已到军中，入帐献上白璧一双、玉斗一双。项王受璧，置之坐上。',
      '亚父受玉斗，置之地，拔剑撞而破之：「唉！竖子不足与谋。夺项王天下者，必沛公也。」',
      '沛公至军，立诛杀曹无伤。',
    ],
  },
  narrow: {
    title: '险渡一夜',
    lines: [
      '你活着回到了霸上，但楚营已经惊动。',
      '追兵的火把在骊山脚下来回了一夜，纪信断后，浑身是泥。',
      '张良入帐献璧时，项王面色铁青。亚父击碎玉斗，帐中无人敢言。',
      '这一夜之后，楚汉之间，再无回旋。',
    ],
  },
  captured: {
    title: '困于鸿门',
    lines: [
      '项王终于点了头。',
      '帐外的卫士涌入，樊哙的盾挡住了第一戟，挡不住第二戟。',
      '史书在这里拐了一个弯。没有楚汉相争，也没有四百年的汉。',
      '（这不是历史。再来一次。）',
    ],
  },
};

export function grade(s) {
  const e = endingOf(s);
  if (e === 'captured') return '—';
  let score = 100 - s.danger * 0.6 - s.stealth.spotted * 12 + s.clues.length * 4 + s.dodges * 2 - Math.max(0, s.fight.tries - 1) * 5;
  if (e === 'narrow') score -= 15;
  return score >= 80 ? '甲' : score >= 55 ? '乙' : '丙';
}

// saves: plain JSON, validated
export function serialize(s) { return JSON.stringify(s); }
export function deserialize(text) {
  try {
    const s = JSON.parse(text);
    if (!s || s.v !== 2 || typeof s.danger !== 'number' || !Array.isArray(s.clues) || typeof s.checkpoint !== 'string') return null;
    const base = newState();
    return { ...base, ...s, fight: { ...base.fight, ...s.fight }, stealth: { ...base.stealth, ...s.stealth }, clues: s.clues.filter((c) => CLUES[c]) };
  } catch {
    return null;
  }
}
