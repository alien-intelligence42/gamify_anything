// 脱身: slipping out of the camp at last light. Patrols carry torches and walk their rounds;
// each has a vision cone shortened by dark and rain and by crouching, blocked by tents and
// fences, lengthened when you stand in a brazier's light.
import * as THREE from 'three';

const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

export class Patrols {
  constructor({ patrols, player, collision, fires, ui, audio }) {
    // patrols: [{ actor, route: [[x,z],...], speed }]
    this.list = patrols.map((p) => ({ ...p, leg: 0, level: 0, wait: 0, alert: 0, chase: false }));
    this.player = player;
    this.collision = collision;
    this.fires = fires;
    this.ui = ui;
    this.audio = audio;
    this.spotted = null;    // callback(patrol)
    this.cooldown = 0;
    this.dark = 0.6;        // 0 daylight .. 1 night
  }

  litAt(x, z) {
    let l = 0;
    for (const f of this.fires) {
      if (f.kind === 'lamp' || f.inside) continue;
      const d = Math.hypot(f.pos.x - x, f.pos.z - z);
      if (d < 7) l = Math.max(l, 1 - d / 7);
    }
    return l;
  }

  update(dt) {
    const pa = this.player.actor;
    const crouch = pa.crouchW;
    const moving = Math.min(1, pa.speed / 3);
    const light = this.litAt(pa.pos.x, pa.pos.z);
    const camYaw = this.player.rig.yaw;
    const pips = [];
    let maxLevel = 0;
    this.cooldown = Math.max(0, this.cooldown - dt);
    for (const p of this.list) {
      const a = p.actor;
      // walk the round
      if (!p.chase) {
        if (p.wait > 0) { p.wait -= dt; }
        else if (!a.path) {
          p.leg = (p.leg + 1) % p.route.length;
          const [x, z] = p.route[p.leg];
          a.walkTo([[x, z]], { speed: p.speed ?? 1.2, onArrive: () => { p.wait = 1.2 + Math.random() * 2.5; } });
        }
      }
      // vision
      const dx = pa.pos.x - a.pos.x, dz = pa.pos.z - a.pos.z, d = Math.hypot(dx, dz);
      const range = (14 - this.dark * 4) * (1 - crouch * 0.42) * (1 + light * 0.6) * (1 + moving * 0.15);
      const half = 0.75;
      const ang = Math.abs(angDiff(Math.atan2(dx, dz), a.yaw));
      let see = 0;
      if (d < range && ang < half && !this.collision.blocked(a.pos.x, a.pos.z, pa.pos.x, pa.pos.z)) {
        see = (1 - d / range) * (1 - ang / half * 0.5);
      }
      // too close to miss, even from the side
      if (d < 2.2 && !this.collision.blocked(a.pos.x, a.pos.z, pa.pos.x, pa.pos.z)) see = Math.max(see, 0.7 * (1 - crouch * 0.6));
      const rate = see > 0 ? 0.55 + see * 2.2 : -0.35;
      p.level = THREE.MathUtils.clamp(p.level + rate * dt, 0, 1);
      if (see > 0) a.lookAt = pa.pos.clone().setY(pa.pos.y + 1.4);
      else if (p.level < 0.2) a.lookAt = null;
      // turn toward a noise once suspicious
      if (p.level > 0.45 && !p.chase) { a.path = null; a.face(pa.pos, dt, 2); }
      if (p.level >= 1 && !p.chase && this.cooldown <= 0) {
        p.chase = true;
        this.cooldown = 4;
        this.audio?.alarm();
        this.spotted?.(p);
      }
      maxLevel = Math.max(maxLevel, p.level);
      if (p.level > 0.02) {
        // direction of the watcher on screen (relative to the camera's forward)
        const worldAng = Math.atan2(a.pos.x - pa.pos.x, a.pos.z - pa.pos.z);
        const camFwd = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
        pips.push({ angle: -angDiff(worldAng, camFwd), level: p.level });
      }
    }
    const hidden = crouch > 0.5 ? (light > 0.3 ? '蹲伏 · 火光下' : '蹲伏 · 隐于暗处') : (light > 0.3 ? '站立 · 火光下' : '站立');
    this.ui.stealthStats({ level: maxLevel, alert: maxLevel > 0.85, hidden, pips });
    return maxLevel;
  }

  reset(p) { p.chase = false; p.level = 0; p.actor.lookAt = null; }
}
