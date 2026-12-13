// 鸿门宴 — the playable story. Lines in 「」 follow 《史记·项羽本纪》; the rest is dramatised.
// Each act can start fresh from its checkpoint (saves resume at the start of an act).
import * as THREE from 'three';
import { G } from '../render/hooks.js';
import * as S from './state.js';
import { SEATS, DANCE } from '../world/hall.js';
import { GREAT_TENT as GT, POSTERN, WICKET } from '../world/layout.js';
import { GateFight } from '../game/combat.js';
import { Patrols } from '../game/stealth.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const W = -Math.PI / 2, E = Math.PI / 2;
export const ORDER = ['arrive', 'feast', 'dance', 'gate', 'fankuai', 'escape', 'end'];

// ------------------------------------------------------------------ companions that keep up with you
class Followers {
  constructor(game, leader, list) { this.game = game; this.leader = leader; this.list = list; }
  update() {
    const L = this.leader;
    this.list.forEach((a, i) => {
      if (a.hold) return;
      const back = 1.6 + Math.floor(i / 2) * 1.3, side = (i % 2 ? 1 : -1) * 0.9;
      const fx = Math.sin(L.yaw), fz = Math.cos(L.yaw);
      const tx = L.pos.x - fx * back - fz * side, tz = L.pos.z - fz * back + fx * side;
      const d = Math.hypot(tx - a.pos.x, tz - a.pos.z);
      if (d > 1.2) { a.walkTo([[tx, tz]], { speed: d > 5 ? 4 : Math.max(1.3, L.speed * 1.05) }); a.stance = L.stance === 'crouch' ? 'crouch' : 'stand'; }
      else if (d < 0.5) { a.path = null; a.turnTo(L.yaw, 0.05, 2); }
    });
  }
}

function seat(game, key, seatKey = key) {
  const a = game.cast[key], s = SEATS[seatKey];
  a.place(s.x, s.z, s.yaw);
  a.stance = 'sit';
  a.sitW = 1;
  a.stop(0.01);
  return a;
}
function stand(game, key, x, z, yaw) { const a = game.cast[key]; a.place(x, z, yaw); a.stance = 'stand'; a.sitW = 0; a.group.visible = true; return a; }
const walk = (game, key, pts, speed = 1.4) => new Promise((r) => game.cast[key].walkTo(pts, { speed, onArrive: () => r() }));
const head = (game, key, dy = 0) => game.cast[key].headWorld(V(0, 0, 0)).add(V(0, dy, 0));

function hideAll(game, keys) { keys.forEach((k) => { if (game.cast[k]) game.cast[k].group.visible = false; }); }
function showAll(game, keys) { keys.forEach((k) => { if (game.cast[k]) game.cast[k].group.visible = true; }); }

// ================================================================== 第一幕 赴宴
async function arrive(game) {
  const { cast: c, ui } = game;
  game.setLight(0.0, true);
  G.uRain.value = 0.75;
  ui.setAct('第一幕 · 赴宴');
  showAll(game, Object.keys(c));
  game.patrolMen.forEach((a) => (a.group.visible = false));
  hideAll(game, ['xiangyu']);
  stand(game, 'liubang', 118, 1.5, W);
  stand(game, 'zhangliang', 119.6, -0.6, W);
  stand(game, 'fankuai', 120.8, 2.8, W);
  for (let i = 0; i < 4; i++) stand(game, 'escort' + i, 123 + i * 1.3, i % 2 ? 2.4 : -0.8, W);
  stand(game, 'xiangbo', 6, -11.5, 0).base = 'behind';
  stand(game, 'fanzeng', -27.5, -23.6, E).base = 'behind';
  stand(game, 'xiangzhuang', -25.6, -23.8, W);
  game.gateGuards.forEach((g, i) => { g.place(...[[-14.6, -1.3], [-14.6, 1.3], [-13.8, -3.6], [-13.8, 3.6], [-24.6, -4.4], [-24.6, 4.4]][i], E); g.group.visible = true; g.fall = 0; g.base = 'holdJi'; g.stop(0.01); });
  game.player.control(c.liubang);
  game.player.allowCrouch = true;
  game.rig.setBehind(c.liubang, 0.08);

  // opening shot: the road, the camp against the burning gap in the clouds
  game.cinematic(true);
  game.shot([135, 2.2, 9], [90, 5, -2], { fov: 40, dur: 9, to: V(124, 1.9, 5.5), lookTo: V(100, 3.5, 0) });
  ui.location('HONGMEN · 206 BC', '鸿 门', '楚军大营 · 冬 · 黄昏 · 雨');
  await game.wait(2.2);
  await game.narrate('汉元年冬。项羽四十万大军驻鸿门，旦日飨士卒，欲击沛公。');
  await game.narrate('沛公兵十万，在霸上。他只带了百余骑，冒雨来见项王。');
  game.ots('liubang', 'zhangliang', { side: -1, dist: 1.8, fov: 36 });
  c.liubang.lookAt = head(game, 'zhangliang'); c.zhangliang.lookAt = head(game, 'liubang');
  await game.say('zhangliang', '主公。项伯昨夜已替你在项王面前说过话。今日入帐，只谢罪，不争功。');
  game.ots('zhangliang', 'fankuai', { side: 1, dist: 2.2, fov: 36 });
  c.fankuai.lookAt = head(game, 'liubang');
  await game.say('fankuai', '我在帐外候着。有事，便喊一声。');
  c.liubang.lookAt = c.zhangliang.lookAt = c.fankuai.lookAt = null;
  ui.hideComms();

  const party = ['zhangliang', 'fankuai', 'escort0', 'escort1', 'escort2', 'escort3'].map((k) => c[k]);
  const follow = new Followers(game, c.liubang, party);
  game.systems.add(follow);
  game.play();
  ui.showHud(true);
  ui.setDanger(game.state.danger);
  ui.setClues(game.state.clues.length, 4);
  game.objective('入营', '沿大道向西，营门就在前方。鼠标转动视角，WASD 移动，Shift 疾行。');

  // ---- the east gate
  await game.until(() => c.liubang.pos.x < 86);
  game.cinematic(true);
  game.systems.delete(follow);
  party.forEach((a) => (a.path = null));
  const eg = game.eastGuards[0];
  eg.lookAt = head(game, 'liubang');
  game.shot([88.5, 1.7, -6.5], [81, 1.6, -3.2], { fov: 38, to: V(88, 1.7, -5.8), dur: 6 });
  await game.say(null, '来者何人？', { who: '营门卫士' });
  game.ots('liubang', 'zhangliang', { side: 1, dist: 2, fov: 38 });
  await game.say('zhangliang', '沛公来谢项王。');
  await game.say(null, '车骑留在营外。只许沛公与从者二人入营。', { who: '营门卫士' });
  eg.lookAt = null;
  // the escort waits at the gate; Zhang Liang and Fan Kuai go ahead to the compound gate
  for (let i = 0; i < 4; i++) c['escort' + i].walkTo([[86.5 + (i % 2) * 1.5, -4 + i * 2.4]], { speed: 1.3 });
  c.zhangliang.walkTo([[60, -1], [20, -1.5], [-10, -1.6]], { speed: 1.5, onArrive: (a) => { a.yaw = W; } });
  c.fankuai.walkTo([[60, 2], [20, 2.5], [-9, 2.6]], { speed: 1.5, onArrive: (a) => { a.yaw = W; a.base = 'stand'; } });
  await game.say('zhangliang', '我与樊哙先到军门等你。项王的帐在营地最西头。');
  await game.say('zhangliang', '若有余暇，营中走走也好——多知道一些，席间便少一分凶险。');
  game.play();
  game.objective('入帐谒见项王', '张良与樊哙在西面的军门等你。营中可四处查看：项伯、兵士、营地的出路。');

  // ---- what can be learned in the camp
  const talkXiangbo = game.interact({
    id: 'xiangbo', at: () => c.xiangbo.pos, r: 2.6, verb: '交谈', label: '项伯', when: () => !S.hasClue(game.state, 'xiangbo'),
    run: async () => {
      game.cinematic(true);
      c.xiangbo.face(c.liubang.pos, 1, 99); c.liubang.face(c.xiangbo.pos, 1, 99);
      c.xiangbo.lookAt = head(game, 'liubang'); c.liubang.lookAt = head(game, 'xiangbo');
      c.liubang.play('gong', { dur: 2.4 });
      game.ots('liubang', 'xiangbo', { side: 1, dist: 1.7 });
      await game.say('xiangbo', '沛公。子房昨夜把你的话都对我说了。');
      await game.say('xiangbo', '我已对项王说：「沛公不先破关中，公岂敢入乎？今人有大功而击之，不义也，不如因善遇之。」');
      game.ots('xiangbo', 'liubang', { side: -1, dist: 1.7 });
      await game.say('liubang', '项伯之恩，刘季不敢忘。来日两家结为婚姻，永为一家。');
      game.ots('liubang', 'xiangbo', { side: 1, dist: 1.7 });
      await game.say('xiangbo', '项王已许了。只是亚父……他一心要你死。席间若有变故，我自会护你。');
      c.xiangbo.lookAt = c.liubang.lookAt = null;
      game.clue('xiangbo');
      game.play();
    },
  });
  const talkSoldier = game.interact({
    id: 'soldier', at: () => c.talker.pos, r: 2.6, verb: '搭话', label: '烤火的楚兵', when: () => !S.hasClue(game.state, 'caowushang'),
    run: async () => {
      game.cinematic(true);
      c.talker.face(c.liubang.pos, 1, 99); c.talker.lookAt = head(game, 'liubang');
      c.liubang.face(c.talker.pos, 1, 99);
      game.ots('liubang', 'talker', { side: 1, dist: 1.8 });
      await game.say('talker', '你是哪营的？雨这么大，过来烤烤。');
      await game.say('talker', '听说了么——沛公手下的左司马曹无伤，昨天派人来报：「沛公欲王关中，使子婴为相，珍宝尽有之。」');
      await game.say('talker', '项王大怒，说今早犒劳士卒，就要打过去。谁知那沛公自己倒送上门来了。');
      game.ots('talker', 'liubang', { side: -1, dist: 1.8 });
      await game.say('liubang', '……曹无伤。', { whisper: true });
      c.talker.lookAt = null;
      game.clue('caowushang');
      game.play();
    },
  });
  const posternLook = game.interact({
    id: 'postern', at: [POSTERN.x, POSTERN.z - 1.2], r: 3.2, verb: '查看', label: '南墙小门', when: () => !S.hasClue(game.state, 'postern'),
    run: async () => {
      game.cinematic(true);
      game.shot([POSTERN.x + 2.5, 1.9, POSTERN.z - 4], [POSTERN.x - 3, 0.5, POSTERN.z + 14], { fov: 42, dur: 6, to: V(POSTERN.x + 1.5, 1.8, POSTERN.z - 3) });
      await game.narrate('南墙一扇小门，只容一人侧身。门外是一道冲沟，雨水正顺着它流向骊山。');
      await game.narrate('车骑过不去。但人，可以走。');
      game.clue('postern');
      game.play();
    },
  });

  // eavesdropping on Fan Zeng and Xiang Zhuang (crouch, keep the tents between you)
  const plot = [
    ['fanzeng', '君王为人不忍。'],
    ['fanzeng', '待会儿你入前为寿。寿毕，请以剑舞，因击沛公于坐，杀之。'],
    ['fanzeng', '我在席上举玉玦为号。'],
    ['xiangzhuang', '……诺。'],
    ['fanzeng', '不者，若属皆且为所虏。'],
  ];
  const eaves = {
    i: 0, t: 0, blown: false, spoken: false,
    update(dt) {
      if (S.hasClue(game.state, 'plot') || this.blown || game.player.enabled === false) return;
      const p = c.liubang.pos, f = c.fanzeng.pos;
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      if (d < 16 && !this.hinted) { this.hinted = true; ui.toast('提示', '按 C 蹲伏，借帐篷遮挡，靠近偷听'); }
      const seen = !game.world.collision.blocked(f.x, f.z, p.x, p.z) && c.liubang.crouchW < 0.5 && d < 7.5;
      if (seen && d < 6.5) {
        this.blown = true;
        (async () => {
          game.cinematic(true);
          c.fanzeng.lookAt = head(game, 'liubang'); c.xiangzhuang.lookAt = head(game, 'liubang');
          game.ots('liubang', 'fanzeng', { side: 1, dist: 2.2 });
          await game.say('fanzeng', '沛公在营中走动，倒是自在。');
          await game.say('fanzeng', '帐中酒已备好。请。');
          game.addDanger(4);
          c.fanzeng.lookAt = c.xiangzhuang.lookAt = null;
          game.play();
        })();
        return;
      }
      if (d < 9) {
        this.t += dt;
        if (this.t > 1.2 && this.i < plot.length && !this.speaking) {
          this.speaking = true;
          const [k, line] = plot[this.i++];
          game.say(k, line, { whisper: true }).then(() => { this.speaking = false; this.t = 0.6; if (this.i >= plot.length) game.clue('plot'); });
        }
      } else this.t = 0;
    },
  };
  game.systems.add(eaves);

  // ---- the compound gate: Zhang Liang waits there
  await new Promise((resolve) => {
    game.interact({ id: 'enter', at: () => c.zhangliang.pos, r: 3, verb: '入帐', label: '随张良谒见项王', run: async () => resolve() });
  });
  ['xiangbo', 'soldier', 'postern', 'enter'].forEach((id) => game.clearInteract(id));
  game.systems.delete(eaves);
  void talkXiangbo; void talkSoldier; void posternLook;
}

// ================================================================== 第二幕 谢罪
async function feast(game) {
  const { cast: c, ui } = game;
  game.cinematic(true);
  game.setLight(0.16, true);
  G.uRain.value = 0.85;
  ui.setAct('第二幕 · 谢罪');
  ui.showHud(true);
  hideAll(game, ['escort0', 'escort1', 'escort2', 'escort3', 'talker']);
  showAll(game, ['xiangyu', 'xiangbo', 'fanzeng']);
  seat(game, 'xiangyu'); seat(game, 'xiangbo'); seat(game, 'fanzeng');
  c.xiangyu.base = 'stand'; c.fanzeng.base = 'stand'; c.xiangbo.base = 'stand';
  c.xiangzhuang.group.visible = false;
  stand(game, 'fankuai', -9.5, 2.6, W);
  stand(game, 'liubang', GT.x + 13, 0.6, W);
  stand(game, 'zhangliang', GT.x + 13.4, -0.9, W);
  game.gateGuards.forEach((g, i) => { g.place(...[[-14.6, -1.3], [-14.6, 1.3], [-13.8, -3.6], [-13.8, 3.6], [-24.6, -4.4], [-24.6, 4.4]][i], E); g.fall = 0; g.stop(0.01); });

  // into the tent: the long walk to the seat of honour
  ui.location('项王军帐', '鸿门宴', '项王、项伯东向坐 · 亚父南向坐 · 沛公北向坐 · 张良西向侍', 5200);
  game.shot([GT.x - 9, 1.5, -3.6], [GT.x + 12, 1.4, 0.4], { fov: 40, dur: 8, to: V(GT.x - 7.5, 1.45, -3.2) });
  walk(game, 'zhangliang', [[GT.x + 5.5, -0.8]], 1.2);
  await walk(game, 'liubang', [[GT.x + 4.2, 0.4]], 1.2);
  c.liubang.yaw = W;
  c.liubang.play('bow', { hold: true });
  c.zhangliang.play('bow', { dur: 3 });
  c.xiangyu.lookAt = head(game, 'liubang');
  c.fanzeng.lookAt = head(game, 'liubang');
  game.shot([GT.x - 6.4, 1.1, -1.2], [GT.x - 10.5, 1.2, -1.4], { fov: 34, dur: 6, to: V(GT.x - 6.8, 1.12, -1.25) });
  await game.wait(1.2);
  await game.say('xiangyu', '沛公。');
  game.shot([GT.x + 6.6, 1.7, 1.4], [GT.x + 4.2, 1.45, 0.4], { fov: 36 });
  const open = await game.choose('opening');
  c.liubang.stop();
  c.liubang.talking = 1;
  await game.say('liubang', open.text.replace(/^（|）$/g, ''), { hold: open.id === 'humble' ? 9500 : 0 });
  c.liubang.talking = 0;
  game.shot([GT.x - 6.4, 1.1, -1.2], [GT.x - 10.5, 1.2, -1.4], { fov: 32 });
  if (open.id === 'humble') {
    await game.say('xiangyu', '此沛公左司马曹无伤言之；不然，籍何以至此。');
  } else if (open.id === 'informer') {
    await game.say('xiangyu', '……你倒清楚。不错，正是曹无伤。不然，籍何以至此。');
  } else if (open.id === 'claim') {
    c.xiangyu.play('hilt', { hold: true });
    await game.say('xiangyu', '先入关者王？你闭关拒我，也是替我守的？');
    game.shot([GT.x + 5, 1.6, -2.4], [GT.x - 2, 1.0, -5.6], { fov: 36 });
    await game.say('fanzeng', '（冷笑）项王听见了。', { whisper: true });
    c.xiangyu.stop();
  } else {
    game.ots('liubang', 'zhangliang', { side: 1 });
    await game.say('zhangliang', '沛公不敢背德。封府库、还军霸上，皆为等将军到来。左右之言，请将军明察。');
    game.shot([GT.x - 6.4, 1.1, -1.2], [GT.x - 10.5, 1.2, -1.4], { fov: 32 });
    await game.say('xiangyu', '……哼。');
  }
  if (game.state.captured) return;
  await game.say('xiangyu', '坐。今日留沛公与饮。');
  c.xiangyu.lookAt = null; c.fanzeng.lookAt = null;

  // to the seats
  c.liubang.walkTo([[SEATS.liubang.x, SEATS.liubang.z]], { speed: 1.2, onArrive: () => seat(game, 'liubang') });
  c.zhangliang.walkTo([[SEATS.zhangliang.x, SEATS.zhangliang.z]], { speed: 1.2, onArrive: () => seat(game, 'zhangliang') });
  game.shot([GT.x + 8.5, 4.6, 7.6], [GT.x - 4, 0.6, -0.5], { fov: 44, dur: 7, to: V(GT.x + 7.8, 3.9, 6.8) });
  await game.wait(5.2);
  seat(game, 'liubang'); seat(game, 'zhangliang');
  await game.narrate('项王、项伯东向坐；亚父南向坐——亚父者，范增也；沛公北向坐；张良西向侍。');

  // ---- three times the jade jue
  const jueLines = [
    [['xiangyu', '沛公，饮。'], ['xiangbo', '（举杯）沛公远来，当满饮此杯。']],
    [['xiangyu', '这雨下得好，关中的雨。']],
    [['xiangyu', '沛公怎么不饮了？']],
  ];
  c.fanzeng.attach('jue');
  for (let k = 1; k <= 3; k++) {
    if (k > 1) game.setLight(0.16 + k * 0.03);
    for (const [who, line] of jueLines[k - 1]) {
      if (who === 'xiangyu') game.shot([GT.x - 5.8, 1.0, 2.2], [GT.x - 10.5, 0.95, -1.4], { fov: 34, dur: 5, to: V(GT.x - 6.2, 1.0, 2.0) });
      else game.shot([GT.x - 6.2, 1.0, -2.6], [GT.x - 10.5, 0.95, 1.7], { fov: 34 });
      await game.say(who, line);
    }
    // Fan Zeng lifts the jue
    c.fanzeng.lookAt = head(game, 'xiangyu');
    c.fanzeng.play('raiseJue', { hold: true, fade: 0.5 });
    game.shot([GT.x + 0.6, 1.0, -3.0], [GT.x - 2, 1.25, -5.6], { fov: 30, dur: 4, to: V(GT.x + 0.2, 1.0, -3.3) });
    game.audio.sting('danger');
    await game.wait(1.6);
    await game.narrate(k === 1 ? '范增数目项王，举所佩玉玦以示之。' : k === 2 ? '范增再举玉玦。' : '范增举玦者三。');
    game.shot([GT.x - 6.6, 1.05, 0.8], [GT.x - 10.5, 1.0, -1.4], { fov: 30 });
    c.xiangyu.lookAt = head(game, 'fanzeng');
    await game.narrate('项王默然不应。');
    c.xiangyu.lookAt = head(game, 'liubang');
    game.shot([GT.x - 0.6, 1.2, 3.0], [GT.x - 2, 0.95, 5.6], { fov: 34 });
    const o = await game.choose('jue' + k);
    c.fanzeng.stop(0.6);
    if (o.id === 'pour') { c.liubang.stance = 'stand'; await game.wait(0.6); }
    await game.say('liubang', o.text.replace(/^（|）$/g, ''));
    if (o.id === 'pour') { c.liubang.stance = 'sit'; }
    if (game.state.captured) return;
    // reactions
    game.shot([GT.x - 6.2, 1.0, 1.6], [GT.x - 10.5, 1.0, -1.4], { fov: 32 });
    const reply = {
      praise: ['xiangyu', '（大笑）巨鹿！那一仗，诸侯壁上观。来，饮！'],
      drink: ['xiangyu', '……'],
      question: ['fanzeng', '老夫手冷，摩挲玉玦罢了。沛公眼尖。'],
      kin: S.hasClue(game.state, 'xiangbo') ? ['xiangbo', '正是。项王，沛公与我已是亲家。'] : ['xiangbo', '（项伯一愣，不知如何接话。）'],
      virtue: ['xiangyu', '我是不忍。'],
      leave: ['xiangyu', '酒还未尽，沛公急什么？'],
      pour: ['xiangyu', '好！'],
      ask: ['xiangyu', '剑，一人敌，不足学。学万人敌！'],
      stare: ['fanzeng', '……'],
    }[o.id];
    if (reply) await game.say(reply[0], reply[1]);
  }
  c.fanzeng.detach('jue');
  // Fan Zeng goes out to fetch Xiang Zhuang
  game.shot([GT.x + 2, 1.3, 4.4], [GT.x - 2, 1.0, -5.4], { fov: 38 });
  c.fanzeng.stance = 'stand';
  await game.wait(1);
  await game.narrate('范增起，出。');
  c.fanzeng.walkTo([[GT.x + 6, -3.5], [GT.x + 15, -1.5], [GT.x + 18, -3]], { speed: 1.1, onArrive: (a) => { a.group.visible = false; } });
  game.ots('liubang', 'zhangliang', { side: -1, dist: 2 });
  if (S.hasClue(game.state, 'plot')) {
    await game.say('liubang', '子房，亚父出去了。是去叫项庄。', { whisper: true });
    await game.say('zhangliang', '我明白。我这就去军门找樊哙。', { whisper: true });
    game.state = { ...game.state, warned: true };
  }
  await game.wait(1.5);
}

// ================================================================== 第三幕 剑舞
async function dance(game) {
  const { cast: c, ui } = game;
  game.cinematic(true);
  game.setLight(0.3);
  ui.setAct('第三幕 · 剑舞');
  ['xiangyu', 'xiangbo', 'liubang', 'zhangliang'].forEach((k) => { if (c[k].stance !== 'sit') seat(game, k); });
  c.fanzeng.group.visible = true; seat(game, 'fanzeng');
  const zhuang = stand(game, 'xiangzhuang', GT.x + 8, -1, W);
  zhuang.walkTo([[DANCE.x + 1.5, 0]], { speed: 1.3 });
  game.shot([GT.x + 2, 1.4, 4.8], [GT.x + 6, 1.5, -0.8], { fov: 40, dur: 4 });
  await game.wait(3.2);
  zhuang.play('bow', { dur: 2 });
  game.shot([GT.x - 6, 1.05, 0.4], [GT.x - 1.8, 1.6, 0], { fov: 36 });
  await game.say('xiangzhuang', '君王与沛公饮，军中无以为乐，请以剑舞。');
  game.shot([GT.x - 6.6, 1.05, 0.8], [GT.x - 10.5, 1.0, -1.4], { fov: 32 });
  await game.say('xiangyu', '诺。');

  // the dance: Xiang Zhuang works his way toward Liu Bang; Xiang Bo rises to shield him
  zhuang.play('dance', { loop: true, hold: true });
  ui.location('剑舞', '项庄舞剑', '意在沛公', 3600);
  const passes = game.state.warned ? 3 : 4;
  const lb = SEATS.liubang;
  for (let k = 0; k < passes; k++) {
    // circle, then sweep in toward the guest
    const a = k * 1.7;
    const sx = DANCE.x + Math.cos(a) * 2.4, sz = DANCE.z + Math.sin(a) * 1.6 - 0.5;
    zhuang.walkTo([[sx, sz]], { speed: 2.2 });
    game.shot([GT.x + 3.5, 1.6, -4.8], [DANCE.x, 1.1, 0.5], { fov: 44, dur: 2.2, to: V(GT.x + 3, 1.5, -4.2) });
    await game.wait(1.6);
    if (k === 1) {
      // 项伯亦拔剑起舞，常以身翼蔽沛公
      const bo = c.xiangbo; bo.stance = 'stand';
      bo.attach('sword');
      bo.play('dance', { loop: true, hold: true });
      bo.walkTo([[lb.x + 0.4, lb.z - 1.6]], { speed: 1.8 });
      await game.narrate('项伯亦拔剑起舞，常以身翼蔽沛公，庄不得击。');
    }
    // the blade comes in: dodge on the cue
    zhuang.walkTo([[lb.x + (k % 2 ? 0.9 : -0.9), lb.z - 1.1]], { speed: 3.2 });
    game.shot([lb.x - 0.2, 1.15, lb.z + 1.5], [lb.x + 0.2, 1.0, lb.z - 1.6], { fov: 48 });
    await game.wait(0.45);
    const dur = Math.max(0.55, 0.95 - k * 0.1);
    ui.qte('on', dur);
    game.audio.tell();
    const t0 = game.time, p0 = performance.now();
    let evaded = false;
    await game.until(() => {
      if (game.input.since(p0, 'dodge', 'click', 'act') || game.autoplay) { evaded = game.time - t0 > dur * 0.35 || !!game.autoplay; return game.time - t0 > dur * 0.4 || !game.autoplay; }
      return game.time - t0 > dur + 0.1;
    });
    ui.qte(evaded ? 'hit' : 'miss', dur);
    game.audio.whoosh(1.2);
    if (evaded) { c.liubang.play('dodge', { dur: 0.6 }); game.hitStop(0.35, 0.25); }
    else { c.liubang.play('hit', { dur: 0.5 }); game.rig.shake = 0.8; game.stage.pipeline.params.hurt = 0.6; game.audio.impact('blade'); }
    const before = game.state.danger;
    game.state = S.dancePass(game.state, evaded);
    game.syncDanger(before);
    await game.wait(0.8);
    ui.qte(null);
    if (k === 1 && !evaded) await game.say('xiangbo', '（项伯横身挡在沛公身前）');
    if (game.state.captured) return;
  }
  game.shot([GT.x + 4, 1.4, 5.5], [GT.x + 9, 1.4, 0.6], { fov: 40, dur: 3 });
  c.zhangliang.stance = 'stand';
  c.zhangliang.walkTo([[GT.x + 12, 0.5], [GT.x + 16, 0.5]], { speed: 2.2, onArrive: (a) => { a.group.visible = false; } });
  await game.narrate('于是张良至军门，见樊哙。');
}

// ================================================================== 樊哙闯帐 (combat)
async function gate(game) {
  const { cast: c, ui } = game;
  game.cinematic(true);
  game.setLight(0.38, true);
  ui.setAct('第三幕 · 闯帐');
  const fk = stand(game, 'fankuai', -6.5, 1.2, W);
  stand(game, 'zhangliang', -8.6, -0.4, E);
  fk.base = 'stand';
  const spots = [[-14.6, -1.3], [-14.6, 1.3], [-13.8, -3.6], [-13.8, 3.6], [-24.6, -4.4], [-24.6, 4.4]];
  game.gateGuards.forEach((g, i) => { g.place(...spots[i], E); g.group.visible = true; g.fall = 0; g.base = 'holdJi'; g.stop(0.01); g.collide = true; });
  game.shot([-4, 1.6, 4.5], [-9, 1.5, 0.2], { fov: 38, dur: 6, to: V(-4.6, 1.55, 3.8) });
  c.zhangliang.lookAt = head(game, 'fankuai'); fk.lookAt = head(game, 'zhangliang');
  await game.say('fankuai', '今日之事何如？');
  await game.say('zhangliang', '甚急！今者项庄拔剑舞，其意常在沛公也。', { panel: 'zhangliang' });
  game.ots('zhangliang', 'fankuai', { side: 1, dist: 1.6 });
  await game.say('fankuai', '此迫矣！臣请入，与之同命。', { panel: 'fankuai' });
  c.zhangliang.lookAt = fk.lookAt = null;
  game.shot([-12, 1.2, 5.2], [-15, 1.6, 0], { fov: 40, dur: 3 });
  game.gateGuards.slice(0, 2).forEach((g) => g.play('levelJi', { hold: true }));
  await game.say(null, '站住！', { who: '持戟卫士' });

  for (;;) {
    ui.location('军门', '樊哙闯帐', '交戟之卫士欲止不内', 3200);
    game.player.control(fk);
    game.player.allowCrouch = false;
    game.rig.setBehind(fk, 0.16);
    game.rig.distWant = 4.0;
    c.zhangliang.group.visible = false;
    const fight = new GateFight({
      hero: fk, guards: game.gateGuards, input: game.input, rig: game.rig, ui, audio: game.audio, fx: game.world.fx,
      goal: (x, z) => x < GT.x + GT.w / 2 + 0.6 && Math.abs(z) < 3.2,
      collision: game.world.collision, door: { x: GT.x + GT.w / 2 + 0.5, z: 0 },
      onHitstop: (s, k) => { game.hitStop(s, k); if (s > 0.3) { game.slowFx = 1; setTimeout(() => (game.slowFx = 0), s * 1000); } },
    });
    // guards push you back too
    game.player.extraColliders = [];
    const glue = { update: (dt, rawDt) => { game.player.extraColliders = fight.colliders(); fight.update(dt, rawDt); game.stage.pipeline.params.hurt = Math.max(game.stage.pipeline.params.hurt, (fight.hurt ?? 0) * 0.8); fight.hurt = 0; } };
    game.systems.add(glue);
    game.fight = fight;
    game.tension = 0.9;
    game.play();
    ui.combat(true);
    ui.objective('撞倒当门交戟的两名卫士，闯入帐中', '趁卫士举戟蓄势时盾撞（J / 左键），一撞即倒。K 剑击 · 空格 闪避 · 气满后 L 怒喝');
    ui.touchButtons(['bash', 'dodge', 'act']);
    await game.until(() => fight.done);
    game.systems.delete(glue);
    game.player.extraColliders = [];
    ui.combat(false);
    game.tension = null;
    const before = game.state.danger;
    game.state = S.fightResult(game.state, fight.done);
    game.syncDanger(before);
    fk.stop(0.2);
    if (game.state.captured) return;
    if (fight.done.won) break;
    game.cinematic(true);
    fk.fall = 0.8;
    ui.combatMsg('力竭', 'var(--alarm)');
    await game.wait(1.5);
    const i = await ui.choose('樊哙倒在泥里。帐中剑舞未停。', [{ label: '再闯一次', gloss: '杀机会更重一分。' }]);
    void i;
    fk.fall = 0;
    fk.place(-6.5, 1.2, W);
    game.gateGuards.forEach((g, k) => { g.place(...spots[k], E); g.fall = 0; g.stop(0.01); });
  }
  game.gateGuards.forEach((g) => { if (g.fall > 0.5) g.fall = 1; });
}

// ================================================================== 第三幕（续）樊哙
async function fankuai(game) {
  const { cast: c, ui } = game;
  game.cinematic(true);
  game.setLight(0.46, true);
  ui.setAct('第三幕 · 樊哙');
  ['xiangyu', 'fanzeng', 'liubang'].forEach((k) => seat(game, k));
  c.xiangbo.detach('sword'); seat(game, 'xiangbo');
  c.xiangzhuang.stop(0.2);
  stand(game, 'xiangzhuang', DANCE.x - 1.5, 2.4, Math.PI * 0.8);
  c.xiangzhuang.play('guard', { hold: true });
  stand(game, 'zhangliang', GT.x + 7.6, 2.2, W);
  const fk = stand(game, 'fankuai', GT.x + 13, 0, W);
  fk.walkTo([[GT.x + 4.5, -0.2]], { speed: 3.4, onArrive: (a) => { a.yaw = W; } });
  game.shot([GT.x - 8.5, 1.3, 3.6], [GT.x + 10, 1.6, -0.4], { fov: 40, dur: 3.5 });
  await game.wait(2.6);
  fk.play('glare', { hold: true });
  ui.location('项王军帐', '樊哙', '披帷西向立，瞋目视项王', 3600);
  game.shot([GT.x + 1.8, 1.65, -0.9], [GT.x + 4.5, 1.75, -0.2], { fov: 30, dur: 5, to: V(GT.x + 2.2, 1.7, -0.75) });
  await game.narrate('哙即带剑拥盾入军门。披帷西向立，瞋目视项王，头发上指，目眦尽裂。');
  c.xiangyu.play('hilt', { hold: true });
  c.xiangyu.lookAt = head(game, 'fankuai');
  game.shot([GT.x - 6.6, 1.0, 0.9], [GT.x - 10.5, 1.0, -1.4], { fov: 30 });
  await game.say('xiangyu', '（按剑而跽）客何为者？', { panel: 'xiangyu' });
  game.ots('fankuai', 'zhangliang', { side: 1 });
  await game.say('zhangliang', '沛公之参乘樊哙者也。');
  game.shot([GT.x - 6.6, 1.0, 0.9], [GT.x - 10.5, 1.0, -1.4], { fov: 30 });
  await game.say('xiangyu', '壮士！赐之卮酒。');
  c.xiangyu.stop();
  fk.stop();
  fk.attach('cup');
  game.shot([GT.x + 2.4, 1.5, 1.6], [GT.x + 4.5, 1.6, -0.2], { fov: 36 });
  fk.play('drink', { dur: 2.6 });
  await game.narrate('则与斗卮酒。哙拜谢，起，立而饮之。');
  fk.detach('cup');
  game.shot([GT.x - 6.6, 1.0, 0.9], [GT.x - 10.5, 1.0, -1.4], { fov: 30 });
  await game.say('xiangyu', '赐之彘肩。');
  game.shot([GT.x + 2.6, 1.2, 1.8], [GT.x + 4.5, 1.0, -0.2], { fov: 38 });
  fk.play('eat', { loop: true, hold: true });
  await game.narrate('则与一生彘肩。樊哙覆其盾于地，加彘肩上，拔剑切而啖之。');
  fk.stop();
  game.shot([GT.x - 6.6, 1.0, 0.9], [GT.x - 10.5, 1.0, -1.4], { fov: 30 });
  const o = await game.choose('speech');
  game.shot([GT.x + 1.6, 1.7, -1.2], [GT.x + 4.5, 1.75, -0.2], { fov: 32 });
  fk.play(o.id === 'threat' ? 'point' : 'glare', { hold: true });
  if (o.id === 'history') {
    const parts = o.text.replace(/[「」]/g, '').split(/(?<=[！。])/).filter(Boolean);
    for (const p of parts) await game.say('fankuai', p);
  } else await game.say('fankuai', o.text.replace(/[「」]/g, ''));
  fk.stop();
  game.shot([GT.x - 6.6, 1.0, 0.9], [GT.x - 10.5, 1.0, -1.4], { fov: 30 });
  if (o.id === 'history') { await game.narrate('项王未有以应。'); await game.say('xiangyu', '坐。'); }
  else if (o.id === 'humble') await game.say('xiangyu', '（大笑）坐！');
  else { c.xiangyu.play('hilt', { hold: true }); await game.say('xiangyu', '……你好大的胆。坐下。'); c.xiangyu.stop(); }
  c.xiangyu.lookAt = null;
  if (game.state.captured) return;
  fk.walkTo([[SEATS.zhangliang.x + 0.2, SEATS.zhangliang.z + 1.3]], { speed: 1.4, onArrive: (a) => { a.yaw = W; a.stance = 'sit'; } });
  await game.narrate('樊哙从良坐。坐须臾，沛公起如厕，因招樊哙出。');
}

// ================================================================== 第四幕 归途 (stealth)
async function escape(game) {
  const { cast: c, ui } = game;
  game.cinematic(true);
  game.setLight(0.8, true);
  G.uRain.value = 1;
  ui.setAct('第四幕 · 归途');
  ['xiangyu', 'xiangbo', 'fanzeng'].forEach((k) => seat(game, k));
  hideAll(game, ['xiangzhuang', 'talker']);
  const lb = stand(game, 'liubang', GT.x + 1, GT.d / 2 + 2.6, W);
  const fk = stand(game, 'fankuai', GT.x + 2.4, GT.d / 2 + 2.2, W);
  fk.base = 'stand';
  stand(game, 'zhangliang', GT.x + 3.2, GT.d / 2 + 3.2, W);
  game.gateGuards.forEach((g) => { g.fall = 0; g.stop(0.01); });
  game.shot([GT.x - 2.5, 1.7, GT.d / 2 + 5.6], [GT.x + 1.5, 1.5, GT.d / 2 + 2.4], { fov: 38, dur: 6, to: V(GT.x - 2, 1.65, GT.d / 2 + 5) });
  ui.location('帐外 · 夜', '归 途', '从郦山下，道芷阳间行', 4200);
  lb.lookAt = head(game, 'fankuai'); fk.lookAt = head(game, 'liubang');
  const d = await game.choose('depart');
  await game.say(d.id === 'go' ? 'fankuai' : 'liubang', d.text.replace(/^樊哙：/, '').replace(/[「」]/g, ''));
  if (d.id === 'return') {
    game.shot([GT.x - 6.6, 1.0, 0.9], [GT.x - 10.5, 1.0, -1.4], { fov: 30 });
    await game.narrate('你回帐辞别。项王醉眼看你良久，范增的手按在剑上。');
    if (game.state.captured) return;
    await game.say('xiangyu', '……去罢。');
    await game.narrate('出帐时，你听见亚父低声唤人。营中的火把，一处一处多了起来。');
    game.shot([GT.x - 2.5, 1.7, GT.d / 2 + 5.6], [GT.x + 1.5, 1.5, GT.d / 2 + 2.4], { fov: 38 });
  }
  game.ots('fankuai', 'liubang', { side: 1, dist: 1.6 });
  await game.say('liubang', '我持白璧一双，欲献项王；玉斗一双，欲与亚父。会其怒，不敢献。公为我献之。');
  await game.say('zhangliang', '谨诺。');
  await game.say('liubang', '从此道至吾军，不过二十里耳。度我至军中，公乃入。');
  lb.lookAt = fk.lookAt = null;
  c.zhangliang.group.visible = false;
  await game.narrate('沛公则置车骑，脱身独骑，与樊哙、夏侯婴、靳强、纪信等四人持剑盾步走。');

  // companions
  const comp = [fk, ...['escort0', 'escort1', 'escort2'].map((k, i) => stand(game, k, WICKET.x + 1 + i, WICKET.z + 2.5, Math.PI * 0.9))];
  const follow = new Followers(game, lb, comp);
  game.systems.add(follow);
  // patrols
  const extra = game.state.picks.depart === 'return';
  const routes = [
    [[-40, 25], [-20, 25], [-20, 36], [-40, 36]],
    [[-62, 28], [-62, 48], [-44, 48], [-44, 28]],
    [[-55, 54], [-47, 54]],
    [[-30, 47], [-10, 47], [-10, 30]],
    [[-62, 76], [-72, 96], [-60, 88]],
  ];
  const patrols = routes.slice(0, extra ? 5 : 4).map((r, i) => {
    const a = game.patrolMen[i];
    a.group.visible = true; a.fall = 0; a.stop(0.01);
    a.place(r[0][0], r[0][1], 0);
    return { actor: a, route: r, speed: i === 2 ? 0.7 : 1.15 };
  });
  if (!extra) game.patrolMen[4].group.visible = false;
  const pt = new Patrols({ patrols, player: game.player, collision: game.world.collision, fires: game.world.fires, ui, audio: game.audio });
  pt.dark = 0.75;
  const route = S.hasClue(game.state, 'postern') ? '你记得南墙那扇小门。' : '张良说过：营地南面，有路通骊山。';
  pt.spotted = async (p) => {
    const before = game.state.danger;
    game.state = S.spotted(game.state);
    game.syncDanger(before);
    game.cinematic(true);
    ui.combatMsg(game.state.stealth.caught ? '被擒' : '被发现', 'var(--alarm)');
    const a = p.actor;
    game.shot([a.pos.x + 2.5, 1.7, a.pos.z + 2.5], [a.pos.x, 1.3, a.pos.z], { fov: 40 });
    await game.say(null, '什么人！', { who: '巡卒' });
    if (game.state.stealth.caught) { done = true; return; }
    // Fan Kuai deals with him
    fk.place(a.pos.x + Math.sin(a.yaw) * 1.4, a.pos.z + Math.cos(a.yaw) * 1.4, a.yaw + Math.PI);
    fk.play('bash', { dur: 0.6 });
    game.audio.impact('shield');
    await game.wait(0.3);
    a.fall = 1; a.path = null;
    game.rig.shake = 0.8;
    await game.say('fankuai', '走！');
    pt.list = pt.list.filter((x) => x !== p);
    game.play();
    game.objective('脱身', `${route} 还能被发现 ${3 - game.state.stealth.spotted - 1} 次。`);
  };
  let done = false;
  const sys = { update: (dt) => { if (game.player.enabled) pt.update(dt); } };
  game.systems.add(sys);
  game.player.control(lb);
  game.player.allowCrouch = true;
  game.player.allowRun = true;
  game.rig.distWant = 3.3;
  game.rig.setBehind(lb, 0.1);
  game.play();
  ui.stealth(true);
  ui.touchButtons(['crouch', 'act']);
  game.objective('脱身：出南面小门，下骊山', `${route} C 蹲伏，避开火把与巡卒的视线。`);
  game.tension = 0.5;
  await game.until(() => done || (lb.pos.z > 98 && lb.pos.x < -50) || (lb.pos.z > 62 && Math.abs(lb.pos.x - POSTERN.x) < 12 && lb.pos.z > 112));
  game.systems.delete(sys);
  game.systems.delete(follow);
  ui.stealth(false);
  game.tension = null;
}

// ================================================================== 尾声
async function end(game) {
  const { cast: c, ui } = game;
  game.cinematic(true);
  ui.showHud(false);
  game.ui.qte(null);
  const ending = S.endingOf(game.state);
  game.state = { ...game.state, ending };
  if (ending !== 'captured') {
    // inside: Zhang Liang presents the gifts; Fan Zeng breaks the jade dou
    game.setLight(0.85, true);
    ['xiangyu', 'xiangbo', 'fanzeng'].forEach((k) => seat(game, k));
    const z = stand(game, 'zhangliang', GT.x + 1.5, 0.4, W);
    z.play('bow', { hold: true });
    const { bi, dou } = game.world.hall.props;
    bi.visible = true; bi.position.set(SEATS.xiangyu.x + 0.85, 0.52, SEATS.xiangyu.z);
    dou.visible = true; dou.position.set(SEATS.fanzeng.x, 0.25, SEATS.fanzeng.z + 1.0);
    game.shot([GT.x - 4, 1.4, 3.4], [GT.x - 8, 1.0, -1.4], { fov: 40, dur: 10, to: V(GT.x - 5, 1.3, 2.6) });
    await game.say('zhangliang', '沛公不胜桮杓，不能辞。谨使臣良奉白璧一双，再拜献大王足下；玉斗一双，再拜奉大将军足下。');
    await game.say('xiangyu', '沛公安在？');
    await game.say('zhangliang', '闻大王有意督过之，脱身独去，已至军矣。');
    c.fanzeng.stance = 'stand';
    game.shot([GT.x + 0.5, 1.3, -2.4], [GT.x - 2, 1.2, -5.6], { fov: 34 });
    await game.wait(1);
    c.fanzeng.attach('sword');
    c.fanzeng.play('slash', { dur: 0.6 });
    await game.wait(0.3);
    dou.visible = false;
    game.world.fx.sparks(dou.position, 18);
    game.audio.impact('blade');
    await game.say('fanzeng', '唉！竖子不足与谋。夺项王天下者，必沛公也。吾属今为之虏矣！');
    c.fanzeng.detach('sword');
  } else {
    game.setLight(0.7, true);
    game.shot([GT.x + 18, 3, 9], [GT.x, 3, 0], { fov: 40, dur: 10, to: V(GT.x + 16, 2.6, 7) });
  }
  await game.wait(0.5);
  ui.hideComms();
  return ending;
}

export const ACTS = { arrive, feast, dance, gate, fankuai, escape, end };

export async function run(game, from = 'arrive') {
  for (let i = Math.max(0, ORDER.indexOf(from)); i < ORDER.length; i++) {
    const id = ORDER[i];
    game.checkpoint(id);
    game.interactables = [];
    if (id !== 'end' && game.state.captured) { await end(game); return S.endingOf(game.state); }
    await ACTS[id](game);
    if (id !== 'end' && game.state.captured) { await end(game); return S.endingOf(game.state); }
  }
  return S.endingOf(game.state);
}
