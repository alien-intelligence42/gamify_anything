// A self-contained playable moment: the gate, the curtain, and the king.
// Progress is deliberately independent of the four-act story's saved game.
import * as THREE from 'three';
import { G } from '../render/hooks.js';
import { SEATS, DANCE } from '../world/hall.js';
import { GateFight } from '../game/combat.js';
import { createBreachDetail } from '../world/breach-detail.js';

const W = -Math.PI / 2, E = Math.PI / 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const head = (a) => a.headWorld(new THREE.Vector3());

export function prepareBreach(game) {
  const c = game.cast;
  game.actors.forEach((a) => { a.group.visible = false; a.path = null; a.lookAt = null; });
  const stand = (a, x, z, yaw) => {
    a.group.visible = true; a.stance = 'stand'; a.sitW = 0; a.fall = 0;
    a.stop(0.01); a.place(x, z, yaw);
  };
  stand(c.fankuai, -7.5, 0.65, W);
  c.fankuai.base = 'guard';
  stand(c.zhangliang, -9.2, -2.2, E);
  game.gateGuards.slice(0, 2).forEach((a, i) => {
    stand(a, -15.1, i ? 0.85 : -0.85, E);
    a.base = 'holdJi'; a.play('levelJi', { hold: true });
  });
  for (const k of ['xiangyu', 'xiangbo', 'fanzeng', 'liubang']) {
    const s = SEATS[k];
    stand(c[k], s.x, s.z, s.yaw);
    c[k].stance = 'sit'; c[k].sitW = 1;
  }
  stand(c.xiangzhuang, DANCE.x + 1.5, -0.3, W);
  c.xiangzhuang.play('dance', { loop: true, hold: true });
  if (!game.breachDetail) game.breachDetail = createBreachDetail(game.scene, game.world);
  game.breachDetail.setOpen(0, true);
  game.systems.add(game.breachDetail);
  if (!game.breachGrounding) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const fade = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    fade.addColorStop(0, 'rgba(0,0,0,.48)'); fade.addColorStop(0.4, 'rgba(0,0,0,.24)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade; ctx.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    const geometry = new THREE.PlaneGeometry(1.05, 0.72);
    const shadows = game.actors.map((actor) => {
      const mesh = new THREE.Mesh(geometry, material); mesh.rotation.x = -Math.PI / 2;
      game.breachDetail.group.add(mesh); return { actor, mesh };
    });
    game.breachGrounding = { update() {
      for (const { actor, mesh } of shadows) {
        mesh.visible = actor.group.visible;
        mesh.position.set(actor.pos.x, actor.pos.y + 0.008, actor.pos.z);
        mesh.rotation.z = -actor.yaw;
        mesh.scale.set(1 + actor.fall * 0.5, 1 + actor.fall * 1.2, 1);
      }
    } };
  }
  game.systems.add(game.breachGrounding);
  game.setLight(0.52, true);
  G.uRain.value = 0.85;
  game.stage.pipeline.params.grain = 0.016;
  game.stage.pipeline.params.bloom = 0.035;
  game.stage.pipeline.params.vol = 0.14;
  // Local lighting keeps the shield, faces and doorway readable against the storm.
  if (!game.breachLights) {
    const lights = new THREE.Group(); lights.name = 'breach-lighting';
    const fill = new THREE.HemisphereLight(0x8299b1, 0x21130c, 0.55);
    lights.add(fill);
    const key = new THREE.SpotLight(0xffc28e, 65, 22, 0.72, 0.9, 1.7);
    key.position.set(-12.5, 4.8, -4.5); key.target.position.set(-14.8, 1.1, 0);
    lights.add(key, key.target);
    const doorway = new THREE.PointLight(0xffad60, 28, 12, 1.8);
    doorway.position.set(-28.4, 2.8, -2.6); lights.add(doorway);
    const king = new THREE.PointLight(0xffd5af, 12, 9, 1.6);
    king.position.set(-47.4, 2.7, -2.6); lights.add(king);
    game.scene.add(lights); game.breachLights = lights;
  }
  game.breachLights.visible = true;
  game.player.control(c.fankuai);
  game.cinematic(true);
  game.letterboxWant = 0;
  game.shot([-2.4, 2.3, 6.3], [-16, 1.6, -0.5], {
    fov: 40, dur: 55, to: V(-4.1, 2.05, 5.2), lookTo: V(-17.5, 1.5, -0.3),
  });
}

export async function runBreach(game) {
  const { ui, cast: c, audio } = game;
  const fk = c.fankuai;
  const started = game.time;
  const state = game.breach = { phase: 'approach', contacts: 0, opened: false, started };
  ui.root.classList.add('breach-mode');
  ui.showHud(true); ui.setAct('闯 帐'); ui.objective('');
  ui.breachHint('帐内剑舞未停', '你是樊哙。沛公命悬一线。');
  ui.touchButtons(['bash', 'dodge']);
  game.tension = 0.45;
  game.cinematic(true);
  game.shot([-5.3, 1.7, 3.1], [-9.0, 1.5, -0.6], {
    fov: 42, dur: 4.5, to: V(-6.2, 1.62, 2.6), lookTo: V(-10.5, 1.5, -0.2),
  });
  c.zhangliang.lookAt = head(fk);
  ui.caption('张良', '甚急！今者项庄拔剑舞，其意常在沛公也。');
  await game.wait(3.6);
  ui.caption('樊哙', '此迫矣！臣请入，与之同命。');
  audio.breath?.(0.35);
  await game.wait(2.8);
  ui.hideComms();
  c.zhangliang.lookAt = null;
  c.zhangliang.walkTo([[-8.8, -4.8]], { speed: 1.2 });

  game.player.allowCrouch = false;
  game.player.speeds = { walk: 2.0, run: 3.5, crouch: 1.0 };
  game.player.bounds = { x0: -53, x1: -5, z0: -2.1, z1: 2.1 };
  game.rig.distWant = 2.65;
  game.rig.shoulder = 0.55;
  game.rig.height = 1.52;
  game.rig.followFov = 48;
  game.rig.setBehind(fk, 0.10);
  game.play(); game.rig.snap = true;
  ui.breachHint('闯过军门', 'WASD 移动 · 鼠标转向 · J / 左键 盾撞 · 空格 闪避');
  state.phase = 'gate';
  const fight = new GateFight({
    hero: fk, guards: game.gateGuards.slice(0, 2), input: game.input,
    rig: game.rig, ui, audio, fx: game.world.fx,
    collision: game.world.collision, door: { x: -26, z: 0 },
    cinematic: true, holdDown: true, duration: 90,
    goal: (x, z) => x < -23.8 && Math.abs(z) < 3,
    onHitstop: (seconds, scale) => game.hitStop(seconds, scale),
    onImpact: (event) => {
      state.contacts++;
      if (!event.blocked) audio.breath?.(0.7);
    },
    onGateOpen: () => {
      state.opened = true;
      game.player.bounds.z0 = -4.5; game.player.bounds.z1 = 4.5;
      ui.breachHint('门开了，冲进帐中', '向前移动 · Shift 疾行');
      game.tension = 0.8;
    },
  });
  game.fight = fight;
  let breathAt = game.time + 5, warned = false;
  const glue = { update(dt, rawDt) {
    game.player.extraColliders = fight.colliders();
    // Plant the feet while delivering a blow; root motion belongs to the action.
    game.player.motionScale = fight.act && fight.act.name !== 'dodge' ? 0.16 : 1;
    fight.update(dt, rawDt);
    game.stage.pipeline.params.hurt = Math.max(game.stage.pipeline.params.hurt, (fight.hurt || 0) * 0.42);
    fight.hurt = 0;
    if (!warned && fk.pos.x < -11.2) {
      warned = true; ui.caption('卫士', '止！');
      ui.breachHint('等他举戟，贴近盾撞', 'J / 左键 盾撞 · 空格 闪避');
      state.clearCaptionAt = game.time + 1.2;
    }
    if (state.clearCaptionAt && game.time > state.clearCaptionAt) { ui.hideComms(); state.clearCaptionAt = 0; }
    if (game.time > breathAt) { audio.breath?.(0.35 + (1 - fight.hp) * 0.35); breathAt = game.time + 4.6; }
  } };
  game.systems.add(glue);
  await game.until(() => fight.done);
  game.systems.delete(glue);
  game.player.extraColliders = [];
  game.player.motionScale = 1;
  ui.hideComms();
  if (!fight.done.won) {
    game.cinematic(true); fk.stop();
    state.phase = 'failed';
    ui.breachHint('', '');
    audio.suspend?.(3);
    await game.wait(1.6);
    return { won: false, seconds: Math.round(game.time - started), contacts: state.contacts };
  }

  // The player reaches the canvas. A brief authored hand-off maintains forward movement.
  state.phase = 'threshold';
  game.cinematic(true); ui.breachHint('', '');
  game.player.vel.set(0, 0, 0);
  fk.stop(0.15);
  game.rig.glide(V(-22.8, 1.85, 2.7), V(-28.8, 1.45, 0), { fov: 45, dur: 1.1 });
  audio.breachReveal?.();
  game.tension = 0;
  const reveal = { t: 0, update(dt) { this.t += dt; game.breachDetail.setOpen(Math.min(1, this.t / 1.5)); } };
  game.systems.add(reveal);
  fk.walkTo([[-26.8, 0.65], [-29.4, 0.65]], { speed: 2.1 });
  await game.until(() => !fk.path);
  game.systems.delete(reveal); game.breachDetail.setOpen(1);
  c.xiangzhuang.stop(0.4);
  c.xiangzhuang.base = 'stand';
  // Zhang Liang follows through the cleared gate, then takes the eastern attendant's place.
  c.zhangliang.walkTo([[-14.1, -1.6], [-23.3, -1.6], [-28.3, -1.6], [-34.4, 1.9]], { speed: 3.2 });
  for (const k of ['xiangyu', 'xiangbo', 'fanzeng', 'liubang', 'xiangzhuang']) c[k].lookAt = head(fk);
  c.xiangyu.play('hilt', { hold: true, fade: 0.9 });
  audio.suspend?.(16);
  game.rig.setBehind(fk, 0.035);
  game.rig.distWant = 2.15;
  game.rig.shoulder = 0.47;
  game.rig.followFov = 44;
  game.play();
  state.phase = 'hall';
  ui.breachHint('西向而立，直视项王', 'WASD 向帐内走去');
  // Turn heads toward the approaching player, not a stale point at the doorway.
  const attention = { update() {
    for (const k of ['xiangyu', 'xiangbo', 'fanzeng', 'liubang', 'xiangzhuang']) c[k].lookAt = head(fk);
  } };
  game.systems.add(attention);
  game.player.bounds = { x0: -46.4, x1: -27.7, z0: -3.3, z1: 3.3 };
  game.player.speeds.walk = 1.65;
  game.player.allowRun = false;
  await game.until(() => fk.pos.x < -44.2);
  await game.until(() => !c.zhangliang.path);
  state.phase = 'confrontation';
  game.cinematic(true);
  game.player.vel.set(0, 0, 0);
  fk.path = null; fk.turnTo(W, 1, 99); fk.play('glare', { hold: true, fade: 0.6 });
  ui.breachHint('', '');
  game.shot([-46.8, 1.4, 0.6], [-50.5, 1.25, -1.4], {
    fov: 35, dur: 5, to: V(-47.4, 1.35, 0.25), lookTo: V(-50.5, 1.26, -1.4),
  });
  await game.wait(1.5);
  ui.caption('项羽', '客何为者？');
  await game.wait(2.8);
  ui.hideComms();
  game.shot([-47.2, 1.65, -1.8], [fk.pos.x, 1.65, fk.pos.z], {
    fov: 34, dur: 4.5, to: V(-46.6, 1.62, -1.3), lookTo: V(fk.pos.x, 1.65, fk.pos.z),
  });
  audio.breath?.(0.55);
  await game.wait(1.3);
  ui.caption('张良', '沛公之参乘樊哙者也。');
  await game.wait(3.1);
  ui.hideComms();
  game.systems.delete(attention);
  state.phase = 'complete';
  return { won: true, seconds: Math.round(game.time - started), contacts: state.contacts };
}
