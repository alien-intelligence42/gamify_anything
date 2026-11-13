// An animated person in the world: procedural poses layered every frame —
//   stance (stand ↔ kneel-sit 跽坐) · gait (walk/run cycle matched to real displacement)
//   · action overlay (bow, talk, drink, dance, bash, thrust, stagger, fall...) · look-at · breath.
import * as THREE from 'three';
import { buildBody, B } from './body.js';
import { G } from '../render/hooks.js';

const D = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- props held in the hands
const propMats = {};
function pm(name, make) { return propMats[name] ?? (propMats[name] = make()); }
export function makeProp(kind) {
  const g = new THREE.Group();
  const iron = pm('iron', () => new THREE.MeshStandardMaterial({ color: 0x8a8a88, roughness: 0.25, metalness: 1 }));
  const bronze = pm('bronze', () => new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.35, metalness: 1 }));
  const wood = pm('wood', () => new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.7 }));
  const lac = pm('lac', () => new THREE.MeshPhysicalMaterial({ color: 0x4a0a06, roughness: 0.35, clearcoat: 0.6 }));
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  if (kind === 'sword') {
    // a long iron jian; held in the right hand, blade along the hand's -y
    add(new THREE.BoxGeometry(0.035, 0.82, 0.007), iron, 0, -0.55, 0);
    add(new THREE.ConeGeometry(0.018, 0.06, 4), iron, 0, -0.99, 0).rotation.x = Math.PI;
    add(new THREE.BoxGeometry(0.09, 0.02, 0.03), bronze, 0, -0.13, 0);
    add(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 8), wood, 0, -0.02, 0);
    add(new THREE.SphereGeometry(0.022, 8, 6), bronze, 0, 0.09, 0);
    g.rotation.set(0, 0, 0);
  } else if (kind === 'ji') {
    // 戟: a long shaft with a spear point and a side blade (ge)
    add(new THREE.CylinderGeometry(0.017, 0.02, 2.7, 6), wood, 0, 0.55, 0);
    add(new THREE.ConeGeometry(0.03, 0.26, 4), iron, 0, 2.03, 0);
    const ge = add(new THREE.BoxGeometry(0.26, 0.05, 0.008), iron, 0.12, 1.8, 0);
    ge.rotation.z = -0.15;
    add(new THREE.CylinderGeometry(0.022, 0.016, 0.1, 6), bronze, 0, -0.82, 0);
  } else if (kind === 'shield') {
    // a tall Han shield of lacquered leather over wood, slightly curved, with a painted boss line
    const geo = new THREE.CylinderGeometry(0.9, 0.9, 0.85, 12, 1, true, -0.3, 0.6);
    const m = add(geo, lac, 0, 0, -0.85);
    m.scale.set(1, 1, 1);
    m.rotation.y = Math.PI;
    add(new THREE.BoxGeometry(0.03, 0.8, 0.02), bronze, 0, 0, 0.06);
  } else if (kind === 'torch') {
    add(new THREE.CylinderGeometry(0.022, 0.018, 0.65, 6), wood, 0, 0.18, 0);
    add(new THREE.CylinderGeometry(0.04, 0.03, 0.12, 8), pm('rag', () => new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.9 })), 0, 0.52, 0);
    // flame: two crossed cards, noise-shaped, HDR
    const fm = pm('flame', () => new THREE.ShaderMaterial({
      uniforms: { uTime: G.uTime },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        float hh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        float nn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hh( i ), hh( i + vec2( 1, 0 ) ), f.x ), mix( hh( i + vec2( 0, 1 ) ), hh( i + vec2( 1, 1 ) ), f.x ), f.y ); }
        void main() {
          float n = nn( vec2( vUv.x * 4.0, vUv.y * 3.0 - uTime * 4.0 ) );
          float w = 0.42 * ( 1.0 - vUv.y ) * ( 0.6 + 0.5 * n );
          float b = smoothstep( w, w * 0.2, abs( vUv.x - 0.5 ) ) * smoothstep( 0.0, 0.1, vUv.y ) * ( 1.0 - smoothstep( 0.4, 1.0, vUv.y + n * 0.3 ) );
          gl_FragColor = vec4( mix( vec3( 4.0, 0.9, 0.15 ), vec3( 10.0, 5.0, 1.4 ), b * ( 1.0 - vUv.y ) ) * b, 1.0 );
          if ( b < 0.01 ) discard;
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    for (const r of [0, Math.PI / 2]) { const f = add(new THREE.PlaneGeometry(0.2, 0.42), fm, 0, 0.78, 0); f.rotation.y = r; f.castShadow = false; }
  } else if (kind === 'cup') {
    add(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 14, 1, false), lac, 0, -0.06, 0.05);
  } else if (kind === 'jue') {
    add(new THREE.TorusGeometry(0.045, 0.014, 8, 20, Math.PI * 1.75), pm('jade', () => new THREE.MeshPhysicalMaterial({ color: 0xd8e0cc, roughness: 0.15, clearcoat: 0.5 })), 0, -0.1, 0.03);
  } else if (kind === 'staff') {
    add(new THREE.CylinderGeometry(0.018, 0.022, 1.55, 6), wood, 0, -0.3, 0);
  }
  return g;
}

// ---------------------------------------------------------------- poses
// bone → [rx, ry, rz] (radians); 'root' → { y, rx, rz } offsets
export const P = {
  stand: {
    upperArmL: [0.05, 0, 0.08], upperArmR: [0.05, 0, -0.08], foreArmL: [-0.15, 0, 0], foreArmR: [-0.15, 0, 0],
  },
  // 跽坐: kneeling, sitting back on the heels
  sit: {
    root: { y: -0.6 },
    thighL: [-0.92, 0, 0.04], thighR: [-0.92, 0, -0.04], shinL: [2.45, 0, 0], shinR: [2.45, 0, 0], footL: [0.9, 0, 0], footR: [0.9, 0, 0],
    skirt: [-0.35, 0, 0],
    spine: [0.04, 0, 0], chest: [-0.02, 0, 0],
    upperArmL: [-0.15, 0, 0.12], upperArmR: [-0.15, 0, -0.12], foreArmL: [-0.75, 0, -0.3], foreArmR: [-0.75, 0, 0.3], handL: [0.3, 0, 0], handR: [0.3, 0, 0],
  },
  // 拱手: hands joined before the chest, a slight bow
  bow: {
    spine: [0.24, 0, 0], chest: [0.14, 0, 0], neck: [0.12, 0, 0],
    upperArmL: [-0.4, 0, 0.05], upperArmR: [-0.4, 0, -0.05], foreArmL: [-1.3, 0, -1.15], foreArmR: [-1.3, 0, 1.15], handL: [0.5, 0, -0.3], handR: [0.5, 0, 0.3],
  },
  // 拱手 without the bow (formal standing)
  gong: {
    upperArmL: [-0.25, 0, 0.05], upperArmR: [-0.25, 0, -0.05], foreArmL: [-1.35, 0, -1.15], foreArmR: [-1.35, 0, 1.15], handL: [0.5, 0, -0.3], handR: [0.5, 0, 0.3],
  },
  // hands clasped behind the back (Xiang Yu pacing, guards at ease)
  behind: {
    upperArmL: [0.45, 0, 0.18], upperArmR: [0.45, 0, -0.18], foreArmL: [-1.1, 0.6, 0.6], foreArmR: [-1.1, -0.6, -0.6],
  },
  // holding a ji upright in the right hand, butt on the ground
  holdJi: {
    upperArmR: [0.15, 0, -0.22], foreArmR: [-1.05, 0, 0.15],
  },
  // torch raised in the left hand
  torch: {
    upperArmL: [-0.75, 0, 0.3], foreArmL: [-1.3, 0, -0.1],
  },
  // shield on the left arm, sword in the right (Fan Kuai's guard)
  guard: {
    spine: [0.1, -0.2, 0], chest: [0.05, -0.15, 0],
    upperArmL: [-0.8, 0.3, 0.35], foreArmL: [-1.4, 0.3, -0.3], handL: [0, 0, 0],
    upperArmR: [-0.3, 0, -0.45], foreArmR: [-1.0, 0, 0.2], handR: [0.6, 0, 0],
  },
  // ji levelled at the enemy
  levelJi: {
    spine: [0.12, 0.25, 0], chest: [0.06, 0.15, 0],
    upperArmR: [-0.5, 0, -0.35], foreArmR: [-1.2, 0.4, 0.3], handR: [1.4, 0, 0],
    upperArmL: [-0.9, -0.4, 0.2], foreArmL: [-0.6, -0.4, 0], handL: [1.4, 0, 0],
  },
  // stagger: thrown back
  stagger: {
    spine: [-0.3, 0.1, 0.1], chest: [-0.2, 0, 0], neck: [-0.2, 0, 0],
    upperArmL: [-0.6, 0, 0.9], upperArmR: [-0.6, 0, -0.9], foreArmL: [-0.4, 0, 0], foreArmR: [-0.4, 0, 0],
  },
  // lying on the back
  fallen: {
    root: { y: -0.8, rx: -1.45 },
    upperArmL: [0, 0, 1.2], upperArmR: [0, 0, -1.2], thighL: [-0.3, 0, 0.15], thighR: [-0.1, 0, -0.12], shinL: [0.5, 0, 0],
    neck: [0.3, 0, 0],
  },
  // crouched stealth walk
  crouch: {
    root: { y: -0.32 }, spine: [0.45, 0, 0], chest: [0.1, 0, 0], neck: [-0.4, 0, 0],
    thighL: [-0.7, 0, 0.05], thighR: [-0.7, 0, -0.05], shinL: [1.3, 0, 0], shinR: [1.3, 0, 0], footL: [-0.5, 0, 0], footR: [-0.5, 0, 0],
    upperArmL: [-0.3, 0, 0.2], upperArmR: [-0.3, 0, -0.2], foreArmL: [-0.8, 0, 0], foreArmR: [-0.8, 0, 0],
  },
  // the old man raises the jade jue high so Xiang Yu cannot miss it
  raiseJue: {
    upperArmR: [-2.4, 0, -0.25], foreArmR: [-0.5, 0, 0.1], handR: [0.3, 0, 0], neck: [-0.1, 0.4, 0], head: [0, 0.3, 0],
  },
  // drinking from a cup in the right hand
  drink: {
    upperArmR: [-1.25, 0, -0.1], foreArmR: [-1.9, 0, 0.9], handR: [0.4, 0, 0], neck: [-0.3, 0, 0], head: [-0.25, 0, 0],
  },
  // pointing / emphatic speech (right hand)
  point: {
    chest: [0.05, -0.15, 0], upperArmR: [-1.3, 0.2, -0.1], foreArmR: [-0.25, 0, 0], handR: [0.1, 0, 0],
  },
  // glaring forward, fists down, chest out (Fan Kuai's stare: 瞋目视项王)
  glare: {
    spine: [-0.05, 0, 0], chest: [-0.1, 0, 0], neck: [0.12, 0, 0], head: [0.05, 0, 0],
    upperArmL: [0.0, 0, 0.3], upperArmR: [0.0, 0, -0.3], foreArmL: [-0.4, 0, 0], foreArmR: [-0.4, 0, 0],
  },
  // hand on sword hilt (Xiang Yu: 按剑而跽)
  hilt: {
    spine: [-0.08, 0, 0], upperArmR: [-0.2, 0, -0.35], foreArmR: [-1.5, 0.3, 0.6], handR: [0.4, 0, 0],
    upperArmL: [-0.4, 0, 0.1], foreArmL: [-1.0, 0, -0.15],
  },
};

// sword dance keys: [time(s), pose]; loops; root motion handled by the director
const DANCE = [
  { spine: [0.1, 0.6, 0], chest: [0, 0.3, 0], upperArmR: [-1.5, 0.4, -0.6], foreArmR: [-0.2, 0, 0], handR: [1.4, 0, 0], upperArmL: [-0.4, 0, 1.2], foreArmL: [-0.5, 0, 0], thighL: [-0.5, 0, 0.1], shinL: [0.6, 0, 0], thighR: [0.2, 0, -0.1] },
  { spine: [0.2, -0.5, 0.1], chest: [0.1, -0.4, 0], upperArmR: [-0.4, -0.6, -1.4], foreArmR: [-0.3, 0, 0], handR: [1.6, 0, 0], upperArmL: [-0.2, 0, 0.7], foreArmL: [-1.4, 0, 0], thighR: [-0.6, 0, -0.1], shinR: [0.8, 0, 0], thighL: [0.25, 0, 0.1] },
  { root: { y: -0.25 }, spine: [0.5, 0.2, 0], chest: [0.1, 0, 0], upperArmR: [-1.7, 0, -0.2], foreArmR: [0, 0, 0], handR: [1.5, 0, 0], upperArmL: [0.4, 0, 1.0], foreArmL: [-0.3, 0, 0], thighL: [-1.0, 0, 0.2], shinL: [1.1, 0, 0], thighR: [0.4, 0, -0.1], shinR: [0.6, 0, 0] },
  { spine: [-0.1, 0.9, 0], chest: [-0.05, 0.4, 0], upperArmR: [-2.6, 0.2, -0.3], foreArmR: [-0.4, 0, 0], handR: [1.0, 0, 0], upperArmL: [-0.8, 0, 0.6], foreArmL: [-1.2, 0, 0], thighL: [-0.2, 0, 0.1], thighR: [-0.2, 0, -0.1] },
];

const BONE_NAMES = Object.keys(B);
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3();

function blendInto(acc, pose, w) {
  if (!pose || w <= 0) return;
  for (const k in pose) {
    if (k === 'root') {
      const r = pose.root;
      acc.root.y += (r.y ?? 0) * w; acc.root.rx += (r.rx ?? 0) * w; acc.root.rz += (r.rz ?? 0) * w;
      continue;
    }
    const a = acc[k], p = pose[k];
    a[0] += p[0] * w; a[1] += p[1] * w; a[2] += p[2] * w;
  }
}
function lerpPose(a, b, t) {
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (k === 'root') { const ra = a.root ?? {}, rb = b.root ?? {}; out.root = { y: lerp(ra.y ?? 0, rb.y ?? 0, t), rx: lerp(ra.rx ?? 0, rb.rx ?? 0, t), rz: lerp(ra.rz ?? 0, rb.rz ?? 0, t) }; continue; }
    const pa = a[k] ?? [0, 0, 0], pb = b[k] ?? [0, 0, 0];
    out[k] = [lerp(pa[0], pb[0], t), lerp(pa[1], pb[1], t), lerp(pa[2], pb[2], t)];
  }
  return out;
}

export class Actor {
  constructor(spec, tex, { heightAt = () => 0 } = {}) {
    this.spec = spec;
    this.id = spec.id;
    this.name = spec.name;
    this.heightAt = heightAt;
    const body = buildBody(spec, tex);
    this.body = body;
    this.group = body.group;
    this.group.userData.actor = this;
    this.bones = Object.fromEntries(body.skeleton.bones.map((b) => [b.name, b]));
    this.restPos = Object.fromEntries(body.skeleton.bones.map((b) => [b.name, b.position.clone()]));

    this.pos = new THREE.Vector3();
    this.yaw = 0;           // facing (0 = +z)
    this.prevPos = new THREE.Vector3();
    this.speed = 0;         // ground speed (m/s), smoothed
    this.phase = Math.random() * 6;
    this.stance = 'stand';  // stand | sit | crouch
    this.sitW = 0; this.crouchW = 0;
    this.base = spec.base ?? 'stand';   // idle arm pose: stand | behind | holdJi | torch | gong
    this.action = null;     // { name, t, dur, loop, w }
    this.actionW = 0;
    this.lookAt = null;     // Vector3 or null
    this.lookW = 0;
    this.headYaw = 0; this.headPitch = 0;
    this.talking = 0;
    this.radius = 0.32;
    this.path = null;       // NPC waypoints
    this.moveSpeed = 1.4;
    this.onArrive = null;
    this.floor = null;      // function (x, z) => y for indoor floors
    this.props = {};
    this.fall = 0;
    this.lean = 0;          // body lean into turns/sprint
    this.turnRate = 6;
    this.visible = true;
    this.breath = Math.random() * 6;
    this.idleSeed = Math.random() * 100;
  }

  attach(kind, hand = 'R') {
    const p = makeProp(kind);
    const bone = this.bones['hand' + hand];
    // hand-local placement: the grip sits in the palm
    if (kind === 'shield') { this.bones.foreArmL.add(p); p.position.set(0.09, -0.12, 0.02); p.rotation.set(0, Math.PI / 2, 0); }
    else if (kind === 'ji') { bone.add(p); p.position.set(0, -0.08, 0.02); p.userData.upright = true; }
    else if (kind === 'torch') { bone.add(p); p.position.set(0, -0.08, 0.03); p.userData.upright = true; p.userData.uprightInAction = true; }
    else if (kind === 'staff') { bone.add(p); p.position.set(0, -0.08, 0.02); p.userData.upright = true; }
    else { bone.add(p); p.position.set(0, -0.08, 0.02); }
    this.props[kind] = p;
    return p;
  }
  detach(kind) { const p = this.props[kind]; if (p) { p.parent?.remove(p); delete this.props[kind]; } }

  place(x, z, yaw = this.yaw) {
    this.pos.set(x, this.groundY(x, z), z);
    this.prevPos.copy(this.pos);
    this.yaw = yaw;
    this.path = null;
    this.speed = 0;
    this.sync();
  }
  groundY(x, z) { return this.floor ? (this.floor(x, z) ?? this.heightAt(x, z)) : this.heightAt(x, z); }

  play(name, { dur = 0, loop = false, fade = 0.35, hold = false } = {}) {
    this.action = { name, t: 0, dur, loop, fade, hold };
  }
  stop(fade = 0.4) { if (this.action) { this.action.ending = true; this.action.fade = fade; } }

  walkTo(points, { speed = 1.4, onArrive = null } = {}) {
    this.path = points.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], 0, p[1])));
    this.moveSpeed = speed;
    this.onArrive = onArrive;
  }

  face(target, dt, rate = this.turnRate) {
    const want = Math.atan2(target.x - this.pos.x, target.z - this.pos.z);
    this.turnTo(want, dt, rate);
  }
  turnTo(want, dt, rate = this.turnRate) {
    let d = want - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * Math.min(1, dt * rate);
    return Math.abs(d);
  }

  // NPC path following; the player controller moves `pos` itself
  stepPath(dt, collision) {
    if (!this.path || !this.path.length) return;
    const tgt = this.path[0];
    _v.set(tgt.x - this.pos.x, 0, tgt.z - this.pos.z);
    const d = _v.length();
    if (d < 0.12) {
      this.path.shift();
      if (!this.path.length) { this.path = null; const f = this.onArrive; this.onArrive = null; f?.(this); }
      return;
    }
    this.turnTo(Math.atan2(_v.x, _v.z), dt, 5);
    const step = Math.min(d, this.moveSpeed * dt);
    this.pos.x += _v.x / d * step;
    this.pos.z += _v.z / d * step;
    if (collision && this.collide !== false) {
      const r = collision.resolve(this.pos.x, this.pos.z, this.radius * 0.8);
      this.pos.x = r.x; this.pos.z = r.z;
    }
  }

  sync() {
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
  }

  update(dt, collision) {
    this.stepPath(dt, collision);
    this.pos.y = this.groundY(this.pos.x, this.pos.z);
    // measured ground speed drives the gait
    const moved = _w.subVectors(this.pos, this.prevPos); moved.y = 0;
    const inst = dt > 0 ? moved.length() / dt : 0;
    this.speed += (Math.min(inst, 8) - this.speed) * Math.min(1, dt * 10);
    // direction of travel relative to facing (for strafing / backpedal in combat)
    const fwd = Math.sin(this.yaw) * moved.x + Math.cos(this.yaw) * moved.z;
    this.backward = inst > 0.2 && fwd < -0.3 * moved.length();
    this.prevPos.copy(this.pos);
    this.sync();
    this.animate(dt);
  }

  animate(dt) {
    const t = G.uTime.value;
    // stance weights
    this.sitW += ((this.stance === 'sit' ? 1 : 0) - this.sitW) * Math.min(1, dt * 3);
    this.crouchW += ((this.stance === 'crouch' ? 1 : 0) - this.crouchW) * Math.min(1, dt * 5);
    // action weight
    const a = this.action;
    if (a) {
      a.t += dt;
      if (a.ending) {
        this.actionW = Math.max(0, this.actionW - dt / a.fade);
        if (this.actionW === 0) this.action = null;
      } else {
        this.actionW = Math.min(1, this.actionW + dt / a.fade);
        if (a.dur && a.t >= a.dur && !a.loop && !a.hold) a.ending = true;
      }
    }

    const acc = { root: { y: 0, rx: 0, rz: 0 } };
    for (const n of BONE_NAMES) acc[n] = [0, 0, 0];

    // stance
    const standW = 1 - this.sitW - this.crouchW * (1 - this.sitW);
    blendInto(acc, P[this.base] ?? P.stand, Math.max(0, standW) * (1 - this.actionW * 0.999));
    blendInto(acc, P.sit, this.sitW);
    blendInto(acc, P.crouch, this.crouchW * (1 - this.sitW));

    // gait
    const sp = this.speed;
    const moveW = ss(0.15, 0.6, sp) * (1 - this.sitW);
    if (moveW > 0) {
      const run = ss(2.0, 3.8, sp);
      const stride = lerp(1.3, 2.4, run) * (this.body.scale);
      this.phase += (sp * dt / stride) * Math.PI * 2 * (this.backward ? -1 : 1);
      const ph = this.phase;
      const s = Math.sin(ph), c = Math.cos(ph);
      const A = lerp(0.42, 0.75, run) * moveW;
      const knee = (x) => Math.max(0, x);
      const g = {
        root: { y: (-Math.abs(c) * 0.035 - 0.015) * moveW - run * 0.05 * moveW, rx: run * 0.12 * moveW, rz: s * 0.03 * moveW },
        thighL: [-s * A, 0, 0.02], thighR: [s * A, 0, -0.02],
        shinL: [knee(Math.sin(ph + 1.2)) * (0.75 + run * 0.7) * moveW + 0.1 * moveW, 0, 0],
        shinR: [knee(Math.sin(ph + 1.2 + Math.PI)) * (0.75 + run * 0.7) * moveW + 0.1 * moveW, 0, 0],
        footL: [Math.max(0, -Math.sin(ph + 0.4)) * 0.35 * moveW - 0.1 * moveW, 0, 0],
        footR: [Math.max(0, -Math.sin(ph + 0.4 + Math.PI)) * 0.35 * moveW - 0.1 * moveW, 0, 0],
        spine: [run * 0.18 * moveW, s * 0.08 * moveW, 0], chest: [0, -s * 0.1 * moveW, 0],
        skirt: [0, s * 0.05 * moveW, 0],
      };
      // arms swing opposite the legs unless busy
      const armFree = 1 - this.actionW;
      const armBusy = ['holdJi', 'torch', 'behind', 'gong', 'guard', 'levelJi'].includes(this.base) ? 0.25 : 1;
      const armA = lerp(0.32, 0.7, run) * moveW * armFree;
      g.upperArmL = [s * armA, 0, run * 0.1];
      g.upperArmR = [-s * armA * armBusy, 0, -run * 0.1];
      g.foreArmL = [-(0.25 + run * 0.9) * moveW * armFree, 0, 0];
      g.foreArmR = [-(0.25 + run * 0.9) * moveW * armFree * armBusy, 0, 0];
      blendInto(acc, g, 1);
    }

    // action overlay
    if (a && this.actionW > 0) {
      const pose = this.actionPose(a, t);
      if (pose) {
        // replace the upper body, add to legs
        const w = this.actionW;
        for (const n of ['spine', 'chest', 'neck', 'head', 'shoulderL', 'shoulderR', 'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'handL', 'handR']) {
          acc[n][0] *= 1 - w * 0.85; acc[n][1] *= 1 - w * 0.85; acc[n][2] *= 1 - w * 0.85;
        }
        if (pose.legs === false) delete pose.legs;
        blendInto(acc, pose, w);
      }
    }

    // fall (knocked down): override everything
    if (this.fall > 0) {
      for (const n of BONE_NAMES) { acc[n][0] *= 1 - this.fall; acc[n][1] *= 1 - this.fall; acc[n][2] *= 1 - this.fall; }
      acc.root.y *= 1 - this.fall; acc.root.rx *= 1 - this.fall;
      blendInto(acc, P.fallen, this.fall);
    }

    // breathing, idle sway, talk gestures
    this.breath += dt * (1.6 + sp * 0.6);
    const br = Math.sin(this.breath) * 0.018;
    acc.chest[0] -= br; acc.neck[0] += br * 0.6;
    acc.upperArmL[2] += br * 0.15; acc.upperArmR[2] -= br * 0.15;
    if (this.talking > 0) {
      const k = this.talking;
      const s1 = Math.sin(t * 2.1 + this.idleSeed), s2 = Math.sin(t * 3.7 + this.idleSeed * 2);
      acc.neck[0] += 0.04 * s2 * k; acc.head[1] += 0.05 * s1 * k; acc.head[0] += 0.03 * Math.sin(t * 5.3) * k;
      // the right hand speaks (if it is free and standing or sitting)
      if (!a && this.base !== 'holdJi') {
        acc.upperArmR[0] += (-0.35 + 0.15 * s1) * k * (1 - this.crouchW);
        acc.foreArmR[0] += (-0.6 + 0.25 * s2) * k;
        acc.foreArmR[1] += 0.3 * k;
        acc.handR[0] += 0.3 * k;
      }
    }

    // look at
    let wantYaw = 0, wantPitch = 0;
    if (this.lookAt) {
      const hp = _v.copy(this.pos).add(_w.set(0, 1.6 * this.body.scale + acc.root.y, 0));
      const dx = this.lookAt.x - hp.x, dz = this.lookAt.z - hp.z, dy = this.lookAt.y - hp.y;
      let rel = Math.atan2(dx, dz) - this.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      wantYaw = clamp(rel, -1.2, 1.2);
      wantPitch = clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.6);
      if (Math.abs(rel) > 2.2) wantYaw = 0;
    }
    this.headYaw += (wantYaw - this.headYaw) * Math.min(1, dt * 5);
    this.headPitch += (wantPitch - this.headPitch) * Math.min(1, dt * 5);
    acc.neck[1] += this.headYaw * 0.4; acc.head[1] += this.headYaw * 0.6;
    acc.neck[0] += this.headPitch * 0.4; acc.head[0] += this.headPitch * 0.6;
    acc.chest[1] += this.headYaw * 0.15;

    // apply
    const bones = this.bones;
    for (const n of BONE_NAMES) {
      const r = acc[n];
      _e.set(r[0], r[1], r[2], 'XYZ');
      bones[n].quaternion.setFromEuler(_e);
    }
    const hips = bones.hips;
    hips.position.copy(this.restPos.hips);
    hips.position.y += acc.root.y;
    _e.set(acc.root.rx + acc.hips[0], acc.hips[1], acc.root.rz + acc.hips[2], 'XYZ');
    hips.quaternion.setFromEuler(_e);
    // kneeling: the pelvis sits back over the heels
    hips.position.z -= this.sitW * 0.2;
    if (this.fall > 0) hips.position.z -= this.fall * 0.3;
    // poles held upright: counter-rotate against the hand so the shaft stays plumb
    for (const p of Object.values(this.props)) {
      if (!p.userData.upright || this.fall > 0.2 || (this.action && this.actionW > 0.3 && !p.userData.uprightInAction)) continue;
      p.parent.updateWorldMatrix(true, false);
      p.parent.getWorldQuaternion(_q).invert();
      p.quaternion.copy(_q).multiply(_q2.setFromAxisAngle(_up, this.yaw));
    }
  }

  actionPose(a, t) {
    const k = a.t;
    switch (a.name) {
      case 'dance': {
        const period = 1.1;
        const f = (k / period) % DANCE.length;
        const i = Math.floor(f), u = f - i;
        const e = u * u * (3 - 2 * u);
        return lerpPose(DANCE[i], DANCE[(i + 1) % DANCE.length], e);
      }
      case 'bash': {
        // shield bash: wind up, lunge
        const u = clamp(k / 0.5, 0, 1);
        const lunge = Math.sin(u * Math.PI);
        return lerpPose(P.guard, { root: { y: -0.12 }, spine: [0.45, -0.3, 0], chest: [0.1, -0.3, 0], upperArmL: [-1.2, 0.5, 0.2], foreArmL: [-1.0, 0.3, -0.3], thighL: [-0.9, 0, 0.1], shinL: [0.6, 0, 0], thighR: [0.45, 0, -0.1], upperArmR: [-0.2, 0, -0.5], foreArmR: [-1.1, 0, 0.2] }, lunge);
      }
      case 'slash': {
        const u = clamp(k / 0.42, 0, 1);
        const w = u < 0.35 ? u / 0.35 : 1 - (u - 0.35) / 0.65;
        const from = { spine: [0.05, 0.6, 0], chest: [0, 0.3, 0], upperArmR: [-2.3, 0, -0.6], foreArmR: [-0.6, 0, 0], handR: [0.6, 0, 0], upperArmL: P.guard.upperArmL, foreArmL: P.guard.foreArmL };
        const to = { spine: [0.3, -0.6, 0], chest: [0.1, -0.4, 0], upperArmR: [-0.8, -0.8, -0.2], foreArmR: [-0.2, 0, 0], handR: [1.4, 0, 0], upperArmL: [-0.4, 0.2, 0.5], foreArmL: [-1.3, 0, 0], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0], thighR: [0.3, 0, 0] };
        return lerpPose(from, to, u < 0.35 ? 0 : (u - 0.35) / 0.65 * 1.0 + 0 * w);
      }
      case 'thrust': {
        // ji thrust: draw back, then lunge
        const u = clamp(k / 0.9, 0, 1);
        const back = ss(0, 0.5, u) * (1 - ss(0.55, 0.66, u));
        const out = ss(0.55, 0.66, u) * (1 - ss(0.82, 1.0, u));
        const p = lerpPose(P.levelJi, { spine: [0.0, 0.5, 0], upperArmR: [-0.2, 0, -0.35], foreArmR: [-1.5, 0.4, 0.3], upperArmL: [-0.6, -0.4, 0.2] }, back);
        return lerpPose(p, { root: { y: -0.1 }, spine: [0.35, 0.1, 0], upperArmR: [-1.2, 0, -0.2], foreArmR: [-0.4, 0.2, 0.2], handR: [1.5, 0, 0], upperArmL: [-1.3, -0.2, 0.1], foreArmL: [-0.2, 0, 0], thighL: [-0.8, 0, 0.1], shinL: [0.5, 0, 0], thighR: [0.4, 0, 0] }, out);
      }
      case 'sweep': {
        const u = clamp(k / 0.9, 0, 1);
        const sw = Math.sin(ss(0.35, 0.7, u) * Math.PI);
        return lerpPose({ ...P.levelJi, spine: [0.1, 0.9, 0] }, { root: { y: -0.15 }, spine: [0.3, -0.9, 0], chest: [0.1, -0.4, 0], upperArmR: [-1.0, -0.6, -0.6], handR: [1.4, 0, 0], upperArmL: [-0.8, -0.8, 0.4], thighL: [-0.6, 0, 0.1], shinL: [0.6, 0, 0] }, ss(0.3, 0.6, u) * (1 - ss(0.85, 1, u)) + sw * 0);
      }
      case 'stagger': {
        const u = clamp(k / 0.6, 0, 1);
        return lerpPose(P.stagger, P.stand, ss(0.3, 1, u));
      }
      case 'hit': {
        const u = clamp(k / 0.35, 0, 1);
        return lerpPose({ spine: [-0.25, 0.2, 0.1], neck: [-0.2, 0, 0] }, {}, u);
      }
      case 'dodge': {
        const u = clamp(k / 0.4, 0, 1);
        const d = Math.sin(u * Math.PI);
        return lerpPose({}, { root: { y: -0.35 }, spine: [0.5, 0, 0], thighL: [-0.9, 0, 0.1], shinL: [1.3, 0, 0], thighR: [-0.4, 0, -0.1], shinR: [1.4, 0, 0], upperArmL: [-0.9, 0.3, 0.3], foreArmL: [-1.3, 0, 0] }, d);
      }
      case 'drink': {
        const u = clamp(k / (a.dur || 2.4), 0, 1);
        return lerpPose(P.stand, P.drink, ss(0, 0.3, u) * (1 - ss(0.75, 1, u)));
      }
      case 'eat': {
        // Fan Kuai cuts the raw shoulder on his shield and eats it
        const u = (k % 1.2) / 1.2;
        return { spine: [0.35, 0, 0], upperArmL: [-0.9, 0.3, 0.2], foreArmL: [-1.2, 0.3, -0.3], upperArmR: [-0.9, 0, -0.2], foreArmR: [-1.0 - 0.4 * Math.sin(u * Math.PI * 2), 0.3, 0.2], handR: [1.0, 0, 0], neck: [0.3, 0, 0] };
      }
      default:
        return P[a.name] ?? null;
    }
  }

  // head position in world space (for cameras and subtitles)
  headWorld(target = new THREE.Vector3()) {
    this.bones.head.updateWorldMatrix(true, false);
    return target.setFromMatrixPosition(this.bones.head.matrixWorld).add(_w.set(0, 0.08 * this.body.scale, 0));
  }
}
