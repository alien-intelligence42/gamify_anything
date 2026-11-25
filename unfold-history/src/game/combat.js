// 樊哙闯帐: 「交戟之卫士欲止不内，樊哙侧其盾以撞，卫士仆地。」
// Fan Kuai shoulders through the halberd guards at the compound gate. Shield bashes knock men
// down; the flat of the sword staggers; a dodge at the last instant slows the world and fills
// his fury; full fury lets him roar (瞋目) and scatter everyone near. Nobody has to die.
import * as THREE from 'three';

const _v = new THREE.Vector3();
const smooth = (a, b, x) => { const u = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

export class GateFight {
  constructor({ hero, guards, input, rig, ui, audio, goal, onHitstop, fx, collision, door, cinematic = false, onImpact = null, onGateOpen = null, holdDown = false, duration = 70 }) {
    this.cinematic = cinematic;
    this.onImpact = onImpact;
    this.onGateOpen = onGateOpen;
    this.holdDown = holdDown;
    this.collision = collision;
    this.door = door;            // { x, z } the point the guards defend
    this.hero = hero;
    this.guards = guards.map((a, i) => ({ a, i, state: 'idle', t: 0, poise: 1, hp: 1, cool: 1 + i * 0.7, down: 0, strafe: i % 2 ? 1 : -1, kind: i % 3 === 2 ? 'sweep' : 'thrust',
      // the first two cross their halberds in the gateway and do not leave it
      post: i < 2 ? (cinematic ? { x: a.pos.x, z: a.pos.z } : { x: -15.1, z: i ? 0.85 : -0.85 }) : null, vx: 0, vz: 0 }));
    this.input = input; this.rig = rig; this.ui = ui; this.audio = audio;
    this.goal = goal;            // (x, z) => true when Fan Kuai has reached the tent door
    this.onHitstop = onHitstop;  // (seconds, scale)
    this.fx = fx;
    this.hp = 1;
    this.fury = 0;
    this.act = null;             // current hero action { name, t, dur }
    this.inv = 0;
    this.time = 0;
    this.done = null;
    this.danceDur = duration;
    this.wasShut = this.gateShut;
    this.attacker = null;
    const posts = this.guards.filter((g) => g.post);
    this.barrier = cinematic && posts.length ? { x: posts.reduce((v, g) => v + g.post.x, 0) / posts.length, z: posts.reduce((v, g) => v + g.post.z, 0) / posts.length } : { x: -15.2, z: 0 };
  }

  get gateShut() { return this.guards.some((g) => g.post && g.state !== 'down'); }
  colliders() {
    const c = this.guards.filter((g) => g.state !== 'down').map((g) => ({ type: 'circle', x: g.a.pos.x, z: g.a.pos.z, r: 0.42 }));
    // 交戟: while a gate guard stands, the crossed halberds bar the gateway
    if (this.gateShut) c.push({ type: 'box', x: this.barrier.x, z: this.barrier.z, hw: 0.35, hd: 2.6 });
    return c;
  }

  heroAct(name, dur) {
    this.act = { name, t: 0, dur, hit: false, origin: this.hero.pos.clone(), yaw: this.hero.yaw };
    if (this.cinematic) {
      const target = this.nearestGuard(2.5, 1.4);
      if (target) {
        this.act.target = target;
        this.act.yaw = Math.atan2(target.a.pos.x - this.hero.pos.x, target.a.pos.z - this.hero.pos.z);
        this.act.travel = Math.min(0.32, Math.max(0, target.a.pos.distanceTo(this.hero.pos) - 0.8));
      }
    }
    this.hero.play(name, { dur, fade: 0.08 });
  }

  nearestGuard(maxD = 3.2, maxAng = 1.2) {
    let best = null, bd = 1e9;
    for (const g of this.guards) {
      if (g.state === 'down') continue;
      const dx = g.a.pos.x - this.hero.pos.x, dz = g.a.pos.z - this.hero.pos.z, d = Math.hypot(dx, dz);
      const ang = Math.abs(angDiff(Math.atan2(dx, dz), this.hero.yaw));
      const score = d + ang * 1.2;
      if (d < maxD && ang < maxAng && score < bd) { bd = score; best = g; }
    }
    return best;
  }

  update(dt, rawDt) {
    if (this.done) return;
    this.time += rawDt;
    const h = this.hero, inp = this.input;
    this.inv = Math.max(0, this.inv - dt);

    // ---------------------------------------------------------------- hero
    if (this.act) {
      const a = this.act;
      a.t += dt;
      if (this.cinematic && (a.name === 'bash' || a.name === 'slash')) {
        // Plant the rear foot, drive through the shield, then absorb the reaction.
        // Root motion owns this short action so held WASD cannot skate the feet.
        const u = a.t / a.dur;
        const drive = (a.travel ?? 0.22) * smooth(0.23, 0.48, u) - 0.055 * smooth(0.52, 0.7, u);
        const load = -0.035 * smooth(0, 0.2, u) * (1 - smooth(0.22, 0.4, u));
        h.turnTo(a.yaw, dt, 14);
        h.pos.x = a.origin.x + Math.sin(a.yaw) * (drive + load);
        h.pos.z = a.origin.z + Math.cos(a.yaw) * (drive + load);
      }
      if (a.name === 'dodge') {
        const k = 1 - a.t / a.dur;
        h.pos.x += a.dx * dt * 7 * k; h.pos.z += a.dz * dt * 7 * k;
      }
      if ((a.name === 'bash' || a.name === 'slash') && !a.hit && a.t > a.dur * (this.cinematic ? 0.46 : 0.38)) {
        a.hit = true;
        // lunge a little into the blow
        if (!this.cinematic) {
          h.pos.x += Math.sin(h.yaw) * (a.name === 'bash' ? 0.35 : 0.15);
          h.pos.z += Math.cos(h.yaw) * (a.name === 'bash' ? 0.35 : 0.15);
        }
        this.resolveHeroHit(a.name);
      }
      if (a.t >= a.dur) this.act = null;
    }
    if (!this.act) {
      const target = this.nearestGuard(4.5, Math.PI);
      if (inp.pressed('bash')) { this.face(target); this.heroAct('bash', this.cinematic ? 0.82 : 0.55); this.audio?.whoosh(0.6); }
      else if (inp.pressed('strike')) { this.face(target); this.heroAct('slash', this.cinematic ? 0.66 : 0.42); this.audio?.whoosh(1); }
      else if (inp.pressed('dodge')) {
        const ax = inp.axis();
        const f = this.rig.forward(_v);
        let dx = f.x * ax.y - f.z * ax.x, dz = f.z * ax.y + f.x * ax.x;
        if (Math.hypot(dx, dz) < 0.1) { dx = -Math.sin(h.yaw); dz = -Math.cos(h.yaw); }
        const l = Math.hypot(dx, dz); dx /= l; dz /= l;
        this.act = { name: 'dodge', t: 0, dur: 0.42, dx, dz };
        h.play('dodge', { dur: 0.42, fade: 0.06 });
        this.inv = 0.32;
        this.dodgeAt = this.time;
        this.audio?.whoosh(0.4);
      } else if (!this.cinematic && inp.pressed('roar') && this.fury >= 1) {
        this.fury = 0;
        this.heroAct('glare', 1.0);
        this.ui.combatMsg('瞋目', 'var(--alarm)');
        this.audio?.roar();
        this.rig.shake = 1.2;
        for (const g of this.guards) {
          if (g.state === 'down') continue;
          if (g.a.pos.distanceTo(h.pos) < 6) this.staggerGuard(g, 0.75, true);
        }
      }
    }
    // whatever moved him (dodge, lunge, shove), he cannot pass through a standing guard
    if (this.collision) { const r = this.collision.resolve(h.pos.x, h.pos.z, h.radius, this.colliders()); h.pos.x = r.x; h.pos.z = r.z; }
    // keep the shield up while moving
    if (!this.act && h.action?.name !== 'guard') h.play('guard', { hold: true, fade: 0.2 });

    // ---------------------------------------------------------------- guards
    let attackers = this.guards.filter((g) => g.state === 'windup' || g.state === 'attack').length;
    for (const g of this.guards) {
      const wasAttacking = g.state === 'windup' || g.state === 'attack';
      this.updateGuard(g, dt, attackers);
      if (!wasAttacking && (g.state === 'windup' || g.state === 'attack')) attackers++;
    }

    // the dance does not wait
    const dance = this.time / this.danceDur;
    const up = this.guards.filter((g) => g.state !== 'down').length;
    this.ui.combatStats({ hp: this.hp, stamina: this.fury, dance, foes: this.gateShut ? `交戟当门 · 卫士 ${up} / ${this.guards.length}` : `军门已开 · 冲进大帐` });
    if (this.wasShut && !this.gateShut) { this.ui.combatMsg('军门已开'); this.onGateOpen?.(); }
    this.wasShut = this.gateShut;

    if (this.hp <= 0) { this.done = { won: false, time: this.time }; return; }
    // Reaching the tent by circling the collision barrier is not a successful breach.
    if (!this.gateShut && this.goal(h.pos.x, h.pos.z)) this.done = { won: true, time: this.time };
  }

  face(g) { if (g && !this.cinematic) this.hero.yaw = Math.atan2(g.a.pos.x - this.hero.pos.x, g.a.pos.z - this.hero.pos.z); }

  resolveHeroHit(kind) {
    const h = this.hero;
    let any = false;
    // The closest body receives the shield; a single shove cannot hit through a second man.
    const ordered = [...this.guards].sort((a, b) => a.a.pos.distanceToSquared(h.pos) - b.a.pos.distanceToSquared(h.pos));
    for (const g of ordered) {
      if (g.state === 'down' || g.state === 'rise') continue;
      const dx = g.a.pos.x - h.pos.x, dz = g.a.pos.z - h.pos.z, d = Math.hypot(dx, dz);
      const ang = d > 1e-4 ? Math.abs(angDiff(Math.atan2(dx, dz), h.yaw)) : 0;
      const reach = this.cinematic ? (kind === 'bash' ? 1.42 : 1.8) : (kind === 'bash' ? 1.75 : 2.0);
      const arc = kind === 'bash' ? 0.9 : 1.1;
      if (d > reach || ang > arc) continue;
      any = true;
      const open = g.state === 'windup' || (this.cinematic && g.state === 'recover');
      const dmg = kind === 'bash' ? (open ? 1.2 : 0.55) : (open ? 0.6 : 0.3);
      const ux = d > 1e-4 ? dx / d : Math.sin(h.yaw);
      const uz = d > 1e-4 ? dz / d : Math.cos(h.yaw);
      this.staggerGuard(g, dmg, kind === 'bash');
      // Impulse decays over subsequent frames, keeping recoil and footwork continuous.
      g.vx = ux * (kind === 'bash' ? (g.state === 'down' ? 2.3 : 1.15) : 0.65);
      g.vz = uz * (kind === 'bash' ? (g.state === 'down' ? 2.3 : 1.15) : 0.65);
      this.fury = Math.min(1, this.fury + (kind === 'bash' ? 0.12 : 0.08));
      const contact = h.pos.clone().lerp(g.a.pos, 0.6).add(new THREE.Vector3(0, 1.12, 0));
      // Wood/leather contact has no shower of metal sparks.
      if (!this.cinematic || kind === 'slash') this.fx?.sparks(contact, this.cinematic ? 3 : kind === 'bash' ? 10 : 16);
      if (kind === 'bash') { this.fx?.mud?.(g.a.pos, 0.7); this.audio?.armor?.(0.35); }
      this.onImpact?.({ kind, target: g.a, position: contact, opened: g.state === 'down', blocked: !open });
      if (this.cinematic && kind === 'bash') break;
    }
    if (any) {
      this.onHitstop?.(this.cinematic ? 0.055 : kind === 'bash' ? 0.09 : 0.06, this.cinematic ? 0.3 : 0.05);
      this.rig.shake = Math.max(this.rig.shake, this.cinematic ? 0.32 : kind === 'bash' ? 0.8 : 0.45);
      this.audio?.impact(kind === 'bash' ? 'shield' : 'blade');
    }
    return any;
  }

  staggerGuard(g, dmg, knock) {
    g.poise -= dmg;
    g.a.lookAt = null;
    g.a.path = null;
    if (g.poise <= 0 && knock) {
      g.state = 'down'; g.t = 0; g.down = 0; g.landed = false;
      g.a.fallSide = g.i % 2 ? 1 : -1;
      g.a.play('stagger', { dur: 0.42, fade: 0.025 });
      if (!this.cinematic) this.ui.combatMsg('仆地');
    } else {
      g.state = 'stagger'; g.t = 0;
      g.a.play('stagger', { dur: 0.78, fade: 0.035 });
    }
  }

  updateGuard(g, dt, attackers) {
    const a = g.a, h = this.hero;
    g.t += dt;
    if (Math.hypot(g.vx, g.vz) > 0.005) {
      a.pos.x += g.vx * dt; a.pos.z += g.vz * dt;
      const damping = Math.exp(-dt * (g.state === 'down' ? 4.8 : 7));
      g.vx *= damping; g.vz *= damping;
      if (this.collision) { const r = this.collision.resolve(a.pos.x, a.pos.z, 0.28); a.pos.x = r.x; a.pos.z = r.z; }
    }
    const dx = h.pos.x - a.pos.x, dz = h.pos.z - a.pos.z, d = Math.hypot(dx, dz);
    const toHero = Math.atan2(dx, dz);
    switch (g.state) {
      case 'idle':
        g.state = 'approach';
        a.play('levelJi', { hold: true, fade: 0.3 });
        break;
      case 'approach': {
        a.turnTo(toHero, dt, 6);
        let tx, tz, behind = false;
        if (g.post) { tx = g.post.x; tz = g.post.z; }
        else {
          // harass: hold a loose line between Fan Kuai and the tent door
          const D = this.door;
          let ux = D.x - h.pos.x, uz = D.z - h.pos.z;
          const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
          const lateral = (g.i - 3.5) * 1.1;
          const ahead = Math.min(2.2 + (g.i % 2) * 0.6, Math.max(0.8, ul - 0.5));
          tx = h.pos.x + ux * ahead - uz * lateral; tz = h.pos.z + uz * ahead + ux * lateral;
          behind = (a.pos.x - h.pos.x) * ux + (a.pos.z - h.pos.z) * uz < 0;
        }
        const ex = tx - a.pos.x, ez = tz - a.pos.z, el = Math.hypot(ex, ez);
        const sp = behind ? 3.4 : el > 2 ? 2.8 : 1.6;
        if (el > 0.15) { const k = Math.min(el, sp * dt); a.pos.x += ex / el * k; a.pos.z += ez / el * k; }
        // guards keep apart and out of the hero
        for (const o of this.guards) {
          if (o === g || o.state === 'down') continue;
          const qx = a.pos.x - o.a.pos.x, qz = a.pos.z - o.a.pos.z, ql = Math.hypot(qx, qz);
          if (ql < 0.8 && ql > 1e-4) { a.pos.x += qx / ql * (0.8 - ql) * 0.5; a.pos.z += qz / ql * (0.8 - ql) * 0.5; }
        }
        if (this.collision) { const r = this.collision.resolve(a.pos.x, a.pos.z, 0.3); a.pos.x = r.x; a.pos.z = r.z; }
        g.cool -= dt;
        if (g.cool <= 0 && d < (g.post ? 2.8 : 3.0) && attackers < (this.cinematic ? 1 : 2)) {
          g.state = 'windup'; g.t = 0;
          g.windup = this.cinematic ? 0.82 : g.kind === 'sweep' ? 0.55 : 0.5;
          a.play(g.kind, { dur: this.cinematic ? 1.5 : g.kind === 'sweep' ? 1.0 : 0.9, fade: 0.08 });
          this.audio?.tell();
          g.glint = 1;
        }
        g.poise = Math.min(1, g.poise + dt * 0.08);
        break;
      }
      case 'windup':
        a.turnTo(toHero, dt, 3);
        if (g.t > (g.windup ?? (g.kind === 'sweep' ? 0.55 : 0.5))) { g.state = 'attack'; g.t = 0; g.hitDone = false; }
        break;
      case 'attack':
        if (!g.hitDone && g.t > 0.04) {
          g.hitDone = true;
          const ang = Math.abs(angDiff(toHero, a.yaw));
          const reach = g.kind === 'sweep' ? 2.7 : 3.0, arc = g.kind === 'sweep' ? 1.1 : 0.35;
          if (d < reach && ang < arc) {
            if (this.inv > 0) {
              // perfect dodge: within a hair of the blow
              if (this.time - (this.dodgeAt ?? -9) < 0.28) {
                this.fury = Math.min(1, this.fury + 0.35);
                this.onHitstop?.(this.cinematic ? 0.14 : 0.7, this.cinematic ? 0.65 : 0.25);
                if (!this.cinematic) { this.ui.combatMsg('识破', 'var(--signal)'); this.audio?.slowmo(); }
              }
            } else {
              this.hp -= g.kind === 'sweep' ? 0.13 : 0.11;
              h.play('hit', { dur: 0.35, fade: 0.05 });
              this.act = null;
              this.rig.shake = this.cinematic ? 0.4 : 1;
              this.onHitstop?.(0.07, this.cinematic ? 0.4 : 0.1);
              this.audio?.impact('flesh');
              this.hurt = 1;
            }
          }
        }
        if (g.t > 0.45) { g.state = 'recover'; g.t = 0; }
        break;
      case 'recover':
        if (g.t > 0.7) { g.state = 'approach'; g.cool = 1.4 + Math.random() * 1.6; a.play('levelJi', { hold: true, fade: 0.3 }); }
        break;
      case 'stagger':
        if (g.t > 0.8) { g.state = 'approach'; g.cool = 0.9 + Math.random(); a.play('levelJi', { hold: true, fade: 0.25 }); }
        break;
      case 'down':
        g.down += dt;
        a.fall = smooth(0.09, 0.78, g.down);
        if (!g.landed && g.down > 0.64) {
          g.landed = true; this.audio?.thud(); this.fx?.mud?.(a.pos, 1.15);
          this.onImpact?.({ kind: 'ground', target: a, position: a.pos.clone(), opened: true, blocked: false });
        }
        if (!this.holdDown && g.down > (g.post ? 9 : 7)) { g.state = 'rise'; g.t = 0; }
        break;
      case 'rise':
        a.fall = Math.max(0, a.fall - dt * 1.6);
        if (a.fall === 0) { g.state = 'approach'; g.poise = 0.6; g.cool = 1.5; a.play('levelJi', { hold: true, fade: 0.3 }); }
        break;
    }
    g.glint = Math.max(0, (g.glint ?? 0) - dt * 1.5);
  }
}
