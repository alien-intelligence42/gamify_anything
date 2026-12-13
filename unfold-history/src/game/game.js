// The running game: world, people, player, camera, story helpers and the frame loop.
import * as THREE from 'three';
import { G } from '../render/hooks.js';
import { buildWorld } from '../world/world.js';
import { GREAT_TENT as GT } from '../world/layout.js';
import { HALL_FLOOR } from '../world/hall.js';
import { Actor } from '../actors/actor.js';
import { CAST } from '../actors/cast.js';
import { surface } from '../render/texgen.js';
import { Input } from './input.js';
import { Rig } from './rig.js';
import { Player } from './player.js';
import * as S from '../story/state.js';

const inTent = (x, z) => Math.abs(x - GT.x) < GT.w / 2 - 0.2 && Math.abs(z - GT.z) < GT.d / 2 - 0.2;

export class Game {
  constructor({ stage, ui, audio, quality }) {
    this.stage = stage;
    this.ui = ui;
    this.audio = audio;
    this.scene = stage.scene;
    this.camera = stage.camera;
    this.world = buildWorld(stage, { quality });
    this.input = new Input(stage.renderer.domElement, ui);
    this.rig = new Rig(this.camera, this.world.collision, this.world.heightAt);
    this.rig.indoor = inTent;
    this.player = new Player(this.input, this.rig, this.world.collision);
    this.player.footstep = (a, sp) => audio.footstep(sp / 3, inTent(a.pos.x, a.pos.z));
    this.state = S.newState();
    this.timeScale = 1;
    this.hitstop = 0;
    this.slow = { t: 0, scale: 1 };
    this.time = 0;
    this.interactables = [];
    this.focus = null;
    this.paused = false;
    this.systems = new Set();      // objects with update(dt, rawDt)
    this.light = 0;
    this.lightWant = 0;

    this.tex = { robe: surface(stage.renderer, 'robe'), lamellar: surface(stage.renderer, 'lamellar') };
    this.cast = {};
    this.extras = [];
    this.makePeople();
    this.flash = 0;
    audio.onThunder = () => { this.flash = 1; };
  }

  // ------------------------------------------------------------------ people
  person(key, specId, x, z, yaw = 0, opts = {}) {
    const spec = { ...CAST[specId], ...opts.spec };
    const a = new Actor(spec, this.tex, { heightAt: this.world.heightAt });
    a.floor = (px, pz) => (inTent(px, pz) ? HALL_FLOOR : null);
    a.place(x, z, yaw);
    a.key = key;
    this.scene.add(a.group);
    if (key) this.cast[key] = a;
    else this.extras.push(a);
    return a;
  }

  makePeople() {
    const c = this.cast;
    const P = (k, id, x, z, yaw, o) => this.person(k, id, x, z, yaw, o);
    const W = -Math.PI / 2, E = Math.PI / 2, N = Math.PI, Sx = 0;
    P('liubang', 'liubang', 118, 1.5, W);
    P('zhangliang', 'zhangliang', 119.6, -0.6, W);
    P('fankuai', 'fankuai', 120.8, 2.8, W);
    c.fankuai.attach('shield', 'L'); c.fankuai.attach('sword');
    // the escort: 夏侯婴、靳强、纪信 and one more rider
    const names = ['夏侯婴', '靳强', '纪信', '汉骑'];
    names.forEach((n, i) => { const a = P('escort' + i, 'escort', 123 + i * 1.3, (i % 2 ? 2.4 : -0.8), W); a.name = n; });
    P('xiangyu', 'xiangyu', -50.5, -1.4, E);
    P('xiangbo', 'xiangbo', 6, -11.5, Sx);
    P('fanzeng', 'fanzeng', -27.5, -23.6, E);
    P('xiangzhuang', 'xiangzhuang', -25.6, -23.8, W);
    c.xiangzhuang.attach('sword');
    c.fanzeng.base = 'behind';
    c.xiangyu.base = 'behind';

    // gate guards: crossed halberds at the compound gate (军门), and at the tent door
    this.gateGuards = [
      P('g0', 'guard', -14.6, -1.3, E), P('g1', 'guard', -14.6, 1.3, E),
      P('g2', 'guard', -13.8, -3.6, E), P('g3', 'guard', -13.8, 3.6, E),
      P('g4', 'guard', -24.6, -4.4, E), P('g5', 'guard', -24.6, 4.4, E),
    ];
    this.eastGuards = [P('e0', 'guard', 80.5, -4.6, E), P('e1', 'guard', 80.5, 4.6, E)];
    for (const g of [...this.gateGuards, ...this.eastGuards]) { g.attach('ji'); g.base = 'holdJi'; }

    // soldiers at their fires and doors
    const idle = [[40.6, 6.9, N], [38.6, 5.4, E], [41.4, 3.6, -0.6], [-28.4, 31.4, 2.2], [-31.6, 29.2, 0.9], [29.3, 31.8, 2.4],
      [-3.4, -35.0, 0.3], [47.5, 39.5, 3.0], [-0.6, -37.4, 2.5], [62, -8.5, 0.1]];
    this.soldiers = idle.map(([x, z, y], i) => {
      const a = P(i === 0 ? 'talker' : null, 'soldier', x, z, y);
      if (i % 3 === 1) a.stance = 'sit';
      return a;
    });
    c.talker.name = '楚兵';
    // patrols for the escape (hidden until then)
    this.patrolMen = [0, 1, 2, 3, 4].map((i) => { const a = P('p' + i, 'soldier', 0, 0, 0); a.attach('torch', 'L'); a.base = 'torch'; a.group.visible = false; return a; });
    // torch flames follow the patrol hands
    this.torchFires = this.patrolMen.map((a) => ({ pos: new THREE.Vector3(), size: 0.22, kind: 'torch', dim: 0, actor: a }));
    this.world.fx.fires.push(...this.torchFires);
  }

  get actors() { return [...Object.values(this.cast), ...this.extras]; }

  // ------------------------------------------------------------------ story helpers
  async wait(s) {
    return new Promise((r) => { const end = this.time + s; const f = () => (this.time >= end ? r() : requestAnimationFrame(f)); f(); });
  }
  async until(pred) {
    return new Promise((r) => { const f = () => (pred() ? r() : requestAnimationFrame(f)); f(); });
  }
  async say(key, text, opts = {}) {
    const a = this.cast[key];
    const who = opts.who ?? (a ? a.name : '');
    if (a) a.talking = 1;
    await this.ui.say(who, text, opts);
    if (a) a.talking = 0;
  }
  async narrate(text, opts = {}) { await this.ui.say('', text, { narr: true, ...opts }); }
  async choose(id) {
    const opts = S.optionsFor(this.state, id);
    const c = S.CHOICES[id];
    const i = await this.ui.choose(c.prompt, opts.map((o) => ({ label: o.label, gloss: o.text, need: o.needs && S.hasClue(this.state, o.needs) })));
    const o = opts[i];
    const before = this.state.danger;
    this.state = S.choose(this.state, id, o.id);
    this.syncDanger(before);
    return o;
  }
  syncDanger(before = this.state.danger) {
    this.ui.setDanger(this.state.danger);
    if (this.state.danger > before + 4) this.audio.sting('danger');
  }
  addDanger(d) { const b = this.state.danger; this.state = S.addDanger(this.state, d); this.syncDanger(b); }
  clue(id) {
    if (S.hasClue(this.state, id)) return;
    this.state = S.addClue(this.state, id);
    this.ui.toast('线索', S.CLUES[id].name);
    this.ui.setClues(this.state.clues.length, Object.keys(S.CLUES).length);
    this.audio.sting('clue');
    this.save();
  }
  objective(t, s) { this.ui.objective(t, s); }
  checkpoint(id) { this.state = { ...this.state, checkpoint: id }; this.save(); }
  save() { try { localStorage.setItem(S.SAVE_KEY, S.serialize(this.state)); } catch { /* private mode */ } }

  // camera helpers
  shot(pos, look, opts) { this.rig.cut(new THREE.Vector3(...pos), new THREE.Vector3(...look), opts); }
  glide(pos, look, opts) { this.rig.glide(new THREE.Vector3(...pos), new THREE.Vector3(...look), opts); }
  // over the shoulder of `from`, framing `to`
  ots(fromKey, toKey, { side = 1, dist = 1.5, fov = 38, dur = 0 } = {}) {
    const a = this.cast[fromKey], b = this.cast[toKey];
    const ha = a.headWorld(new THREE.Vector3()), hb = b.headWorld(new THREE.Vector3());
    const dir = hb.clone().sub(ha); dir.y = 0; dir.normalize();
    const right = new THREE.Vector3(-dir.z, 0, dir.x);
    const pos = ha.clone().addScaledVector(dir, -dist * 0.55).addScaledVector(right, side * 0.42).add(new THREE.Vector3(0, 0.08, 0));
    const look = hb.clone().add(new THREE.Vector3(0, -0.06, 0));
    if (dur) this.rig.glide(pos, look, { fov, dur }); else this.rig.cut(pos, look, { fov });
  }
  letterbox(on) { this.letterboxWant = on ? 1 : 0; }
  cinematic(on) {
    this.letterbox(on);
    this.player.enabled = !on;
    this.ui.prompt(null);
    if (on) this.input.releaseLock();
  }
  play() {
    this.ui.hideComms();
    this.cinematic(false);
    this.rig.follow(this.player.actor);
    this.input.wantLock = true;
  }
  setLight(t, instant = false) { this.lightWant = t; if (instant) { this.light = t; this.stage.applyLight(t, true); } }

  // interactions: { id, at: [x,z] | () => Vector3, r, verb, label, when: () => bool, run: async () => {} }
  interact(def) { this.interactables.push(def); return def; }
  clearInteract(id) { this.interactables = this.interactables.filter((d) => d.id !== id); }

  hitStop(seconds, scale) { this.hitstopT = seconds; this.hitstopScale = scale; }

  // ------------------------------------------------------------------ frame
  update(rawDt) {
    if (this.paused) return;
    this.ui.advanceDialogue(rawDt);
    // time scale: slow motion from perfect dodges, hit-stop on blows
    let ts = this.timeScale;
    if (this.hitstopT > 0) { this.hitstopT -= rawDt; ts *= this.hitstopScale; }
    const dt = rawDt * ts;
    this.time += rawDt;
    G.uTime.value += dt;

    // light of the evening
    if (Math.abs(this.light - this.lightWant) > 0.0005) {
      this.light += (this.lightWant - this.light) * Math.min(1, rawDt * 0.25);
      this.stage.applyLight(this.light);
    }

    // player and interactions
    this.player.update(dt);
    const pa = this.player.actor;
    this.updateInteract();

    for (const s of this.systems) s.update?.(dt, rawDt);
    for (const a of this.actors) {
      if (!a.group.visible) continue;
      a.update(dt, a === pa ? null : this.world.collision);
    }
    // torches on patrol follow the hand
    for (const f of this.torchFires) {
      if (!f.actor.group.visible) { f.dim = 0; continue; }
      const t = f.actor.props.torch;
      if (t) { t.updateWorldMatrix(true, false); f.pos.set(0, 0.62, 0).applyMatrix4(t.matrixWorld); }
      f.dim = 1;
    }

    // camera
    const look = this.player.enabled ? this.input.consumeLook() : (this.input.consumeLook(), null);
    this.rig.update(rawDt, look);
    const cp = this.camera.position;
    const inside = inTent(cp.x, cp.z) && cp.y < GT.ridge;
    G.uInterior.value += ((inside ? 1 : 0) - G.uInterior.value) * Math.min(1, rawDt * 3);
    // under the canvas the sky light is mostly shut out; lamps and the door carry the scene
    this.scene.environmentIntensity = THREE.MathUtils.lerp(1, 0.22, G.uInterior.value);

    // post
    const pp = this.stage.pipeline.params;
    pp.focus = this.rig.shot && this.ui.comms.classList.contains('on') ? cp.distanceTo(this.rig.look) : 0;
    this.letterboxV = (this.letterboxV ?? 0) + ((this.letterboxWant ?? 0) - (this.letterboxV ?? 0)) * Math.min(1, rawDt * 3);
    pp.letterbox = this.letterboxV;
    pp.sat = THREE.MathUtils.lerp(1, 0.55, this.slowFx ?? 0);
    pp.hurt = Math.max(0, (pp.hurt ?? 0) - rawDt * 0.8);
    this.stage.exposureMul = 1 + this.flash * 0.6;
    this.flash = Math.max(0, this.flash - rawDt * 2.5);
    this.stage.sky.uniforms.uFlash.value = this.flash * 3;

    // fx + audio
    const focus = pa ? pa.pos : cp;
    this.world.fx.update(dt, this.camera, focus);
    let fireNear = 0;
    for (const f of this.world.fires) { const d = f.pos.distanceTo(cp); if (d < 8) fireNear = Math.max(fireNear, (1 - d / 8) * (f.kind === 'lamp' ? 0.3 : 1)); }
    this.audio.update(rawDt, { rain: G.uRain.value, indoor: G.uInterior.value, fireNear, tension: this.tension ?? this.state.danger / 100 });
    this.input.endFrame();
  }

  updateInteract() {
    const pa = this.player.actor;
    if (!pa || !this.player.enabled || this.busy) { this.focus = null; this.ui.prompt(null); return; }
    let best = null, bd = 1e9;
    for (const d of this.interactables) {
      if (d.when && !d.when()) continue;
      const p = typeof d.at === 'function' ? d.at() : { x: d.at[0], z: d.at[1] };
      const dist = Math.hypot(p.x - pa.pos.x, p.z - pa.pos.z);
      if (dist < (d.r ?? 2.4) && dist < bd) { bd = dist; best = d; }
    }
    this.focus = best;
    if (best) this.ui.prompt(best.verb, best.label, this.input.touch ? '交互' : 'E');
    else this.ui.prompt(null);
    if (best && this.input.pressed('act')) {
      this.busy = true;
      this.ui.prompt(null);
      Promise.resolve(best.run()).finally(() => { this.busy = false; });
    }
  }
}

export { inTent };
