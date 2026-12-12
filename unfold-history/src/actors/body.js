// Procedural people: a humanoid skeleton and continuous skinned lofts (no seams at the joints),
// dressed as the Shiji's cast — robes with contrasting borders (緣), wide sleeves, cross collars
// closing to the right (右衽), lamellar armour, caps and helmets, sculpted heads and beards.
import * as THREE from 'three';
import { G, patchWet } from '../render/hooks.js';

// rest pose: standing, arms hanging, facing +z; character's left is +x
export const BONES = [
  ['hips', null, [0, 0.95, 0]],
  ['spine', 'hips', [0, 1.07, 0]],
  ['chest', 'spine', [0, 1.27, 0]],
  ['neck', 'chest', [0, 1.48, 0]],
  ['head', 'neck', [0, 1.57, 0]],
  ['shoulderL', 'chest', [0.04, 1.43, 0]],
  ['upperArmL', 'shoulderL', [0.19, 1.42, 0]],
  ['foreArmL', 'upperArmL', [0.215, 1.13, 0]],
  ['handL', 'foreArmL', [0.225, 0.885, 0.01]],
  ['shoulderR', 'chest', [-0.04, 1.43, 0]],
  ['upperArmR', 'shoulderR', [-0.19, 1.42, 0]],
  ['foreArmR', 'upperArmR', [-0.215, 1.13, 0]],
  ['handR', 'foreArmR', [-0.225, 0.885, 0.01]],
  ['thighL', 'hips', [0.095, 0.92, 0]],
  ['shinL', 'thighL', [0.1, 0.5, 0.0]],
  ['footL', 'shinL', [0.1, 0.085, -0.02]],
  ['thighR', 'hips', [-0.095, 0.92, 0]],
  ['shinR', 'thighR', [-0.1, 0.5, 0.0]],
  ['footR', 'shinR', [-0.1, 0.085, -0.02]],
  ['skirt', 'hips', [0, 0.92, 0]],
];
export const B = Object.fromEntries(BONES.map(([n], i) => [n, i]));
const REST = Object.fromEntries(BONES.map(([n, , p]) => [n, new THREE.Vector3(...p)]));

export function makeSkeleton(scale = 1) {
  const bones = [];
  for (const [name, parent, p] of BONES) {
    const b = new THREE.Bone();
    b.name = name;
    const pp = parent ? BONES.find((x) => x[0] === parent)[2] : [0, 0, 0];
    b.position.set((p[0] - pp[0]) * scale, (p[1] - pp[1]) * scale, (p[2] - pp[2]) * scale);
    if (parent) bones[B[parent]].add(b);
    bones.push(b);
  }
  // inverse bind matrices are taken from the rest pose with the root at the origin
  bones[0].updateMatrixWorld(true);
  return new THREE.Skeleton(bones);
}

// ---------------------------------------------------------------- geometry builder
class Builder {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.col = []; this.si = []; this.sw = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  vert(p, n, uv, c, weights) {
    this.pos.push(p.x, p.y, p.z);
    this.nrm.push(n.x, n.y, n.z);
    this.uv.push(uv[0], uv[1]);
    this.col.push(c.r, c.g, c.b);
    const w = weights.slice().sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = w.reduce((s, [, x]) => s + x, 0) || 1;
    for (let i = 0; i < 4; i++) { this.si.push(w[i] ? w[i][0] : 0); this.sw.push(w[i] ? w[i][1] / sum : 0); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

const WHITE = new THREE.Color(1, 1, 1);
const _t = new THREE.Vector3(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

/**
 * Loft through rings. rings: [{ c: Vector3 centre, d: Vector3 axis dir (default up), a: radius along side, b: radius front/back,
 *   off?: (theta) => Vector3 extra offset, w: (theta) => [[bone, weight]...], col?: (theta) => Color }]
 * theta = 0 at +x (character's left), increasing toward +z (front).
 */
function loft(bld, rings, { seg = 20, cap0 = false, cap1 = false, vScale = 1, uScale = 1 } = {}) {
  const base = bld.count;
  let vAcc = 0;
  rings.forEach((r, i) => {
    if (i) vAcc += r.c.distanceTo(rings[i - 1].c);
    const d = (r.d ?? _t.set(0, 1, 0)).clone().normalize();
    // frame: side axis ~ +x projected perpendicular to d, front = side x d
    const side = (Math.abs(d.x) > 0.9 ? _a.set(0, 0, 1) : _a.set(1, 0, 0)).clone();
    side.addScaledVector(d, -side.dot(d)).normalize();
    const front = new THREE.Vector3().crossVectors(side, d).normalize().multiplyScalar(d.y >= 0 || Math.abs(d.y) < 0.5 ? -1 : -1);
    if (front.z < 0 && Math.abs(d.y) > 0.5) front.negate();
    for (let k = 0; k <= seg; k++) {
      const th = (k / seg) * Math.PI * 2;
      const cs = Math.cos(th), sn = Math.sin(th);
      const p = r.c.clone().addScaledVector(side, cs * r.a).addScaledVector(front, sn * r.b);
      if (r.off) p.add(r.off(th));
      _n.copy(side).multiplyScalar(cs / r.a).addScaledVector(front, sn / r.b).normalize();
      bld.vert(p, _n, [k / seg * uScale, vAcc * vScale], r.col ? r.col(th) : WHITE, r.w(th));
    }
  });
  const row = seg + 1;
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) {
    const a = base + i * row + k, b = a + row;
    bld.idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const capAt = (ri, flip) => {
    const r = rings[ri];
    const ci = bld.count;
    bld.vert(r.c, _n.set(0, flip ? -1 : 1, 0), [0.5, 0.5], r.col ? r.col(0) : WHITE, r.w(0));
    for (let k = 0; k < seg; k++) {
      const a = base + ri * row + k;
      if (flip) bld.idx.push(ci, a, a + 1); else bld.idx.push(ci, a + 1, a);
    }
  };
  if (cap0) capAt(0, true);
  if (cap1) capAt(rings.length - 1, false);
}

const lerpW = (b0, b1, t) => [[b0, 1 - t], [b1, t]];
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- body parts

// The robe (or tunic): one loft from the neck to the hem, weighted spine → hips → skirt/thighs.
function robe(bld, s) {
  const hem = s.hem ?? 0.06;             // hem height (0.06 floor-length, 0.5 knee-length tunic)
  const girth = s.girth ?? 1;
  const trim = new THREE.Color(s.trim ?? '#1a1210');
  const base = new THREE.Color(s.robe ?? '#6b5a48');
  const ys = [1.515, 1.49, 1.45, 1.4];
  for (let y = 1.37; y > hem; y -= 0.025) ys.push(y);
  if (ys[ys.length - 1] > hem + 0.01) ys.push(hem);
  const rad = (y) => {
    // [a (side), b (front/back)]
    const pts = [[1.515, 0.062, 0.062], [1.49, 0.085, 0.08], [1.45, 0.16, 0.1], [1.4, 0.2, 0.125], [1.3, 0.185, 0.13], [1.18, 0.17, 0.125], [1.06, 0.155, 0.12], [0.98, 0.165, 0.13], [0.9, 0.19, 0.15], [0.78, 0.205, 0.165], [0.62, 0.215, 0.18], [0.46, 0.23, 0.2], [0.3, 0.25, 0.22], [0.16, 0.27, 0.24], [0.06, 0.285, 0.255]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [y0, a0, b0] = pts[i], [y1, a1, b1] = pts[i + 1];
      if (y <= y0 && y >= y1) { const t = (y0 - y) / (y0 - y1); return [a0 + (a1 - a0) * t, b0 + (b1 - b0) * t]; }
    }
    return [0.28, 0.25];
  };
  const rings = ys.map((y, i) => {
    let [a, b] = rad(y);
    const belly = y < 1.2 && y > 0.85 ? (s.belly ?? 0) : 0;
    a *= girth; b *= girth;
    const tunic = hem > 0.3;
    if (tunic && y < 0.9) { a *= 0.92; b *= 0.9; }
    return {
      c: V(0, y, 0.0),
      a, b: b + belly * 0.5,
      off: (th) => {
        // Folds are actual silhouettes: compressed at the belt, deeper at the hem.
        const hang = sstep(1.03, hem, y);
        const fold = (Math.sin(th * 12 + y * 2.8) * 0.006 + Math.sin(th * 21 - y * 3.5) * 0.0025) * (0.4 + hang * 1.6);
        const chestFold = Math.sin(th * 7 + y * 24) * 0.003 * sstep(1.48, 1.1, y) * sstep(0.98, 1.12, y);
        return V(Math.cos(th) * (fold + chestFold), 0, Math.sin(th) * (fold + chestFold) + Math.max(0, Math.sin(th)) * belly * 0.5);
      },
      w: (th) => {
        if (y >= 1.46) return lerpW(B.chest, B.neck, sstep(1.46, 1.52, y));
        if (y >= 1.2) return [[B.chest, 1]];
        if (y >= 1.0) return lerpW(B.spine, B.chest, sstep(1.0, 1.2, y));
        if (y >= 0.92) return lerpW(B.hips, B.spine, sstep(0.92, 1.0, y));
        // skirt: hips + skirt bone + the thigh on that side (more at the front and the hem)
        const f = sstep(0.92, 0.3, y);
        const cs = Math.cos(th), sn = Math.sin(th);
        const front = 0.5 + 0.5 * sn;
        const legL = sstep(-0.3, 0.8, cs), legR = sstep(-0.3, 0.8, -cs);
        const leg = f * (0.25 + 0.45 * front);
        return [[B.hips, (1 - f) * 0.7 + 0.05], [B.skirt, 0.3 + f * 0.4], [B.thighL, leg * legL], [B.thighR, leg * legR]];
      },
      col: (th) => {
        // borders (緣): at the hem, and the crossed collar running from the left shoulder to the right hip
        if (y - hem < 0.075) return trim;
        const cs = Math.cos(th), sn = Math.sin(th);
        if (sn > 0.2) {
          // collar line: x position of the lapel edge at this height (left over right)
          const t = sstep(1.5, 1.0, y);
          const edgeX = 0.05 - t * 0.22;
          const x = cs * a;
          if (y > 0.98 && Math.abs(x - edgeX) < 0.03) return trim;
          if (y > 1.44) return trim;   // the layered neckband
        }
        if (s.belt && Math.abs(y - 1.03) < 0.035) return new THREE.Color(s.belt);
        return base;
      },
    };
  });
  loft(bld, rings, { seg: 64, vScale: 2, uScale: 3 });
}

// Sleeves: shoulder to wrist; Han robes have deep hanging cuffs (袂)
function sleeves(bld, s) {
  const wide = s.sleeve ?? 1;
  const base = new THREE.Color(s.robe ?? '#6b5a48');
  const trim = new THREE.Color(s.trim ?? '#1a1210');
  for (const side of [1, -1]) {
    const L = side > 0 ? 'L' : 'R';
    const sh = REST['upperArm' + L], el = REST['foreArm' + L], wr = REST['hand' + L];
    const dU = _b.subVectors(el, sh).normalize().clone(), dF = _a.subVectors(wr, el).normalize().clone();
    const pts = [
      { c: sh.clone().add(V(-side * 0.07, 0.0, 0)), d: dU, a: 0.06, b: 0.06, t: 0 },
      { c: sh.clone().add(V(-side * 0.01, -0.02, 0)), d: dU, a: 0.08, b: 0.078, t: 0.05 },
      { c: sh.clone().lerp(el, 0.35), d: dU, a: 0.07 * (0.9 + 0.1 * wide), b: 0.065, t: 0.2 },
      { c: el.clone(), d: dU.clone().add(dF).normalize(), a: 0.065 + 0.02 * (wide - 1), b: 0.07 + 0.04 * (wide - 1), t: 0.5, drop: 0.02 * wide },
      { c: el.clone().lerp(wr, 0.55), d: dF, a: 0.07 + 0.05 * (wide - 1), b: 0.08 + 0.1 * (wide - 1), t: 0.75, drop: 0.05 * (wide - 1) },
      { c: wr.clone().add(V(0, 0.03, 0)), d: dF, a: 0.075 + 0.06 * (wide - 1), b: 0.085 + 0.13 * (wide - 1), t: 1, drop: 0.07 * (wide - 1) },
    ];
    const rings = pts.map((p) => ({
      c: p.c, d: p.d, a: p.a, b: p.b,
      // hanging cuff: the sleeve bag falls toward the floor (local -y), i.e. sags on its "back" side here
      off: (th) => {
        const fold = Math.sin(th * 9 + p.t * 3) * (0.002 + p.t * 0.003);
        return V(Math.cos(th) * fold, -(p.drop ?? 0) * Math.max(0, -Math.sin(th + Math.PI / 2)), Math.sin(th) * fold);
      },
      w: () => (p.t < 0.15 ? [[B['shoulder' + L], 0.4], [B['upperArm' + L], 0.6]] : p.t < 0.45 ? [[B['upperArm' + L], 1]] : p.t < 0.6 ? lerpW(B['upperArm' + L], B['foreArm' + L], 0.5) : [[B['foreArm' + L], 1]]),
      col: () => (p.t > 0.9 ? trim : base),
    }));
    loft(bld, rings, { seg: 32, vScale: 2 });
  }
}

// Bare forearm stubs and hands (skin)
function hands(bld, s) {
  const skin = new THREE.Color(s.skin ?? '#c49072');
  for (const side of [1, -1]) {
    const L = side > 0 ? 'L' : 'R';
    const wr = REST['hand' + L];
    const el = REST['foreArm' + L];
    // wrist emerging from the cuff
    loft(bld, [
      { c: el.clone().lerp(wr, 0.6), d: V(0, -1, 0), a: 0.032, b: 0.028, w: () => [[B['foreArm' + L], 1]], col: () => skin },
      { c: wr.clone(), d: V(0, -1, 0), a: 0.03, b: 0.025, w: () => lerpW(B['foreArm' + L], B['hand' + L], 0.5), col: () => skin },
    ], { seg: 8 });
    // A palm and four separately modelled, gently curled fingers. The fingertip
    // silhouettes remain visible around a grip instead of forming a mitten.
    const w = () => [[B['hand' + L], 1]];
    loft(bld, [
      { c: wr.clone().add(V(0, -0.004, 0)), d: V(0, -1, 0), a: 0.019, b: 0.029, w, col: () => skin },
      { c: wr.clone().add(V(0, -0.035, 0.002)), d: V(0, -1, 0), a: 0.017, b: 0.038, w, col: () => skin },
      { c: wr.clone().add(V(0, -0.064, 0.002)), d: V(0, -1, 0), a: 0.014, b: 0.035, w, col: () => skin },
    ], { seg: 14, cap1: true });
    for (let fi = 0; fi < 4; fi++) {
      const z = -0.025 + fi * 0.017, len = [0.052, 0.067, 0.063, 0.051][fi];
      const colour = skin.clone().multiplyScalar(fi % 2 ? 0.96 : 1);
      const joints = s.armour ? [
        [0, -0.053, z, 0.009],
        [-side * 0.009, -0.078, z + 0.001, 0.010],
        [-side * 0.030, -0.084, z + 0.002, 0.009],
        [-side * 0.037, -0.064, z + 0.003, 0.007],
      ] : [
        [0, -0.057, z, 0.009],
        [-side * 0.004, -0.057 - len * 0.38, z + 0.001, 0.0095],
        [-side * 0.014, -0.057 - len * 0.7, z + 0.002, 0.008],
        [-side * 0.023, -0.057 - len * 0.9, z + 0.003, 0.006],
      ];
      loft(bld, joints.map(([x, y, zz, r], i) => ({ c: wr.clone().add(V(x, y, zz)), d: V(-side * (i > 0 ? 0.45 : 0), -1, 0), a: r * 0.8, b: r, w, col: () => colour })), { seg: 10, cap1: true });
    }
    loft(bld, [
      { c: wr.clone().add(V(0, -0.025, 0.031)), d: V(0, -0.5, 0.6), a: 0.013, b: 0.014, w, col: () => skin },
      { c: wr.clone().add(V(-side * 0.009, -0.048, 0.047)), d: V(-side * 0.4, -0.7, 0.3), a: 0.011, b: 0.011, w, col: () => skin },
      { c: wr.clone().add(V(-side * 0.026, -0.068, 0.041)), d: V(-side * 0.4, -0.8, -0.3), a: 0.008, b: 0.009, w, col: () => skin },
    ], { seg: 12, cap1: true });

  }
}

// Legs (trousers / wrapped puttees) and boots — only visible under a knee-length tunic
function legs(bld, s) {
  const cloth = new THREE.Color(s.trousers ?? '#3a332c');
  const wrap = new THREE.Color(s.puttee ?? '#5a5044');
  const boot = new THREE.Color(s.boot ?? '#1e1814');
  for (const side of [1, -1]) {
    const L = side > 0 ? 'L' : 'R';
    const hip = REST['thigh' + L], kn = REST['shin' + L], an = REST['foot' + L];
    loft(bld, [
      { c: hip.clone().add(V(0, 0.02, 0)), a: 0.1, b: 0.1, w: () => [[B.hips, 0.4], [B['thigh' + L], 0.6]], col: () => cloth },
      { c: hip.clone().lerp(kn, 0.5), a: 0.075, b: 0.08, w: () => [[B['thigh' + L], 1]], col: () => cloth },
      { c: kn.clone().add(V(0, 0.03, 0.01)), a: 0.058, b: 0.062, w: () => lerpW(B['thigh' + L], B['shin' + L], 0.4), col: () => cloth },
      { c: kn.clone().add(V(0, -0.05, 0.01)), a: 0.056, b: 0.06, w: () => lerpW(B['thigh' + L], B['shin' + L], 0.85), col: () => wrap },
      { c: kn.clone().lerp(an, 0.4), a: 0.055, b: 0.058, w: () => [[B['shin' + L], 1]], col: () => wrap },
      { c: an.clone().add(V(0, 0.13, 0)), a: 0.042, b: 0.045, w: () => [[B['shin' + L], 1]], col: () => boot },
      { c: an.clone().add(V(0, 0.04, 0)), a: 0.045, b: 0.05, w: () => lerpW(B['shin' + L], B['foot' + L], 0.6), col: () => boot },
    ], { seg: 12 });
    // boot foot: a rounded wedge pointing forward
    loft(bld, [
      { c: an.clone().add(V(0, 0.0, -0.045)), d: V(0, 0, 1), a: 0.042, b: 0.045, w: () => [[B['foot' + L], 1]], col: () => boot, off: (th) => V(0, Math.sin(th) < 0 ? 0 : 0, 0) },
      { c: an.clone().add(V(0, -0.03, 0.05)), d: V(0, 0, 1), a: 0.046, b: 0.045, w: () => [[B['foot' + L], 1]], col: () => boot },
      { c: an.clone().add(V(0, -0.045, 0.13)), d: V(0, 0, 1), a: 0.04, b: 0.03, w: () => [[B['foot' + L], 1]], col: () => boot },
      { c: an.clone().add(V(0, -0.055, 0.17)), d: V(0, 0, 1), a: 0.025, b: 0.018, w: () => [[B['foot' + L], 1]], col: () => boot },
    ], { seg: 10, cap0: true, cap1: true });
  }
}

// Shoes peeking out under a floor-length robe
function shoes(bld, s) {
  const c = new THREE.Color(s.shoe ?? '#14100e');
  for (const side of [1, -1]) {
    const L = side > 0 ? 'L' : 'R';
    const an = REST['foot' + L];
    loft(bld, [
      { c: an.clone().add(V(0, -0.02, -0.03)), d: V(0, 0, 1), a: 0.042, b: 0.04, w: () => [[B['foot' + L], 1]], col: () => c },
      { c: an.clone().add(V(0, -0.04, 0.08)), d: V(0, 0, 1), a: 0.044, b: 0.035, w: () => [[B['foot' + L], 1]], col: () => c },
      { c: an.clone().add(V(0, -0.045, 0.16)), d: V(0, 0, 1), a: 0.03, b: 0.03, w: () => [[B['foot' + L], 1]], col: () => c, off: () => V(0, 0.02, 0) },
    ], { seg: 10, cap0: true, cap1: true });
  }
}

// Neck: skin from chest into the head
function neck(bld, s) {
  const skin = new THREE.Color(s.skin ?? '#c49072');
  loft(bld, [
    { c: V(0, 1.44, -0.005), a: 0.055, b: 0.052, w: () => [[B.chest, 1]], col: () => skin },
    { c: V(0, 1.52, -0.01), a: 0.05, b: 0.05, w: () => [[B.neck, 1]], col: () => skin },
    { c: V(0, 1.585, 0.0), a: 0.048, b: 0.052, w: () => [[B.head, 1]], col: () => skin },
  ], { seg: 12 });
}

// Thin individual lamellae, with a planar face, a narrow bevel and dark lacing holes.
// Keeping plate normals flat avoids the inflated, quilted-metal appearance of a
// continuous corrugated surface, especially under a warm grazing light.
function armour(bld, s) {
  const k = s.girth ?? 1;
  const plate = new THREE.Color(s.plate ?? '#424748');
  const cord = new THREE.Color(s.cord ?? '#3b3026');
  const hole = new THREE.Color('#111411');
  const key = [[1.44, 0.17, 0.11], [1.39, 0.205, 0.14], [1.3, 0.198, 0.145], [1.18, 0.187, 0.14], [1.06, 0.178, 0.14], [0.96, 0.19, 0.15], [0.86, 0.21, 0.16], [0.76, 0.225, 0.175]];
  const radAt = (y) => {
    for (let i = 0; i < key.length - 1; i++) {
      const [y0, a0, b0] = key[i], [y1, a1, b1] = key[i + 1];
      if (y <= y0 && y >= y1) { const t = (y0 - y) / (y0 - y1); return [a0 + (a1 - a0) * t, b0 + (b1 - b0) * t]; }
    }
    return [key[key.length - 1][1], key[key.length - 1][2]];
  };
  const weightsAt = (y) => y >= 1.2 ? [[B.chest, 1]] : y >= 1.0 ? lerpW(B.spine, B.chest, sstep(1, 1.2, y)) : y >= 0.9 ? lerpW(B.hips, B.spine, sstep(0.9, 1, y)) : [[B.hips, 0.65], [B.skirt, 0.35]];
  const tile = (centre, right, up, normal, hw, hh, colour, weights, seed) => {
    const bevel = 0.0007, thickness = 0.0013, cut = Math.min(hw, hh) * 0.13;
    const poly = [[-hw+cut,-hh],[hw-cut,-hh],[hw,-hh+cut],[hw,hh-cut],[hw-cut,hh],[-hw+cut,hh],[-hw,hh-cut],[-hw,-hh+cut]];
    const point = (x, y, z) => centre.clone().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(normal,z);
    const inner = poly.map(([x,y]) => [x-Math.sign(x)*bevel,y-Math.sign(y)*bevel]);
    const base = bld.count;
    bld.vert(point(0,0,thickness),normal,[0.5,0.5],colour,weights);
    for (const [x,y] of inner) bld.vert(point(x,y,thickness),normal,[x/(hw*2)+0.5,y/(hh*2)+0.5],colour,weights);
    for (let j=0;j<8;j++) bld.idx.push(base,base+1+j,base+1+(j+1)%8);
    const edge = colour.clone().multiplyScalar(1.16);
    for (let j=0;j<8;j++) {
      const q=(j+1)%8, v=bld.count;
      for (const [x,y,z] of [[...inner[j],thickness],[...inner[q],thickness],[...poly[j],0],[...poly[q],0]]) bld.vert(point(x,y,z),normal,[x/hw,y/hh],edge,weights);
      bld.idx.push(v,v+1,v+2,v+1,v+3,v+2);
    }
    // Paired dark lacing slots and a short leather thong across each plate top.
    for (const dx of [-hw*0.48,hw*0.48]) {
      const v=bld.count, cy=hh*0.48, w=0.0012, h=0.0017;
      for (const [x,y] of [[dx-w,cy-h],[dx+w,cy-h],[dx+w,cy+h],[dx-w,cy+h]]) bld.vert(point(x,y,thickness+0.00015),normal,[0,0],hole,weights);
      bld.idx.push(v,v+1,v+2,v,v+2,v+3);
    }
    if (seed%2===0) {
      const v=bld.count, yy=hh*0.47;
      for (const [x,y] of [[-hw*0.55,yy-0.0006],[hw*0.55,yy-0.0006],[hw*0.55,yy+0.0006],[-hw*0.55,yy+0.0006]]) bld.vert(point(x,y,thickness+0.0003),normal,[0,0],cord,weights);
      bld.idx.push(v,v+1,v+2,v,v+2,v+3);
    }
  };
  const n=36, step=0.048;
  for (let row=0;row<14;row++) {
    const y=1.416-row*step, [aa,bb]=radAt(y), a=aa*k+0.007, b=bb*k+0.01;
    for (let j=0;j<n;j++) {
      const th=(j+(row%2)*0.5)/n*Math.PI*2, cs=Math.cos(th), sn=Math.sin(th);
      const centre=V(a*cs,y,b*sn+0.005);
      const normal=V(cs/a,0,sn/b).normalize(), right=V(a*sn,0,-b*cs).normalize();
      const hw=Math.sqrt(a*a*sn*sn+b*b*cs*cs)*Math.PI/n*0.94;
      const shade=0.91+((j*7+row*3)%9)*0.018;
      tile(centre,right,V(0,1,0),normal,hw,step*0.56,plate.clone().multiplyScalar(shade),weightsAt(y),j+row);
    }
  }
  // Short articulated shoulder caps: follow the upper arm rather than projecting
  // as a broad conical metallic sleeve. The cloth sleeve remains visible below.
  for (const side of [1,-1]) {
    const L=side>0?'L':'R', sh=REST['upperArm'+L];
    for(let row=0;row<4;row++) for(let j=0;j<8;j++) {
      const th=-Math.PI*0.48+j/7*Math.PI*0.96;
      const cs=Math.cos(th), sn=Math.sin(th), r=0.087+row*0.003;
      const centre=sh.clone().add(V(side*(0.014+cs*r),0.018-row*0.036,sn*r));
      const normal=V(side*cs,0.2,sn).normalize(), right=V(sn,0,-side*cs).normalize();
      tile(centre,right,V(0,1,0),normal,0.0165,0.021,plate.clone().multiplyScalar(0.95+(j%3)*0.025),[[B['upperArm'+L],1]],row+j);
    }
  }
}

// ---------------------------------------------------------------- the head
// Anatomical displacement fields are evaluated in skull coordinates. The eyes are inset
// geometry below; no painted eye symbols or clay slip is used on the skin.
function sculptHead(s) {
  const closeCast = ['fankuai', 'xiangyu', 'liubang', 'zhangliang'].includes(s.geoKey);
  const geo = new THREE.SphereGeometry(1, closeCast ? 88 : 56, closeCast ? 68 : 44);
  const pos = geo.attributes.position, col = [];
  const skin = new THREE.Color(s.skin ?? '#c49072');
  const hairC = new THREE.Color(s.hair ?? '#17120f');
  const lips = skin.clone().lerp(new THREE.Color('#803f37'), 0.48);
  const crease = skin.clone().multiplyScalar(0.5);
  const beard = s.beard ?? 0, age = s.age ?? 0.3;
  const g = (x, m, w) => Math.exp(-((x - m) * (x - m)) / (w * w));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(x), front = sstep(0.22, 0.82, z);
    const jaw = s.jaw ?? 0.5;
    let sx = 0.079, sy = 0.108, sz = 0.091;
    if (y < 0) {
      sx *= 1 - Math.pow(-y, 1.6) * (0.28 - jaw * 0.19);
      sz *= 1 - (-y) * 0.12;
    }
    let X = x * sx, Y = y * sy, Z = z * sz;
    // Temporal recess, masseter and angular jaw, cheek bones and a fuller chin.
    X += Math.sign(x) * (0.0035 * g(y, -0.48, 0.18) * jaw - 0.003 * g(y, 0.3, 0.2)) * front;
    Z += (0.007 * (g(x, 0.48, 0.17) + g(x, -0.48, 0.17)) * g(y, -0.17, 0.18)
      + 0.009 * g(x, 0, 0.34) * g(y, -0.78, 0.15)) * front;
    // Orbit, brow ridge and lower eyelid bags; the socket accepts a real almond eye.
    const eyes = g(x, 0.34, 0.16) + g(x, -0.34, 0.16);
    Z -= eyes * g(y, 0.075, 0.08) * 0.0105 * front;
    Z += eyes * g(y, 0.23, 0.09) * (0.006 + jaw * 0.003) * front;
    Z += eyes * g(y, -0.015, 0.05) * 0.002 * (1 + age) * front;
    // Nose bridge, distinct tip and alar wings, with nostril recesses.
    const noseK = s.nose ?? 1;
    Z += noseK * front * (g(x, 0, 0.105) * g(y, 0.03, 0.31) * 0.017
      + g(x, 0, 0.13) * g(y, -0.22, 0.095) * 0.028
      + (g(x, 0.16, 0.065) + g(x, -0.16, 0.065)) * g(y, -0.25, 0.065) * 0.008);
    Z -= (g(x, 0.11, 0.04) + g(x, -0.11, 0.04)) * g(y, -0.28, 0.03) * 0.005 * front;
    // Philtrum and formed lips, subtle nasolabial folds.
    Z -= g(x, 0, 0.025) * g(y, -0.355, 0.065) * 0.0025 * front;
    const mouthW = 0.22 + jaw * 0.025;
    const mouthShape = g(x, 0, mouthW);
    Z += mouthShape * (g(y, -0.445, 0.042) * 0.005 + g(y, -0.51, 0.045) * 0.005) * front;
    Z -= mouthShape * g(y, -0.476, 0.012) * 0.003 * front;
    Z -= (g(x, 0.24 + (-y - 0.3) * 0.25, 0.025) + g(x, -0.24 - (-y - 0.3) * 0.25, 0.025))
      * g(y, -0.38, 0.17) * (0.001 + age * 0.002) * front;
    for (const fy of [0.42, 0.52, 0.62]) Z -= g(y, fy + x * x * 0.1, 0.012) * g(x, 0, 0.6) * front * age * 0.0007;
    // Hair follows a receding, uneven hairline with actual volume around the skull.
    let line = -0.49 + 0.94 * sstep(-0.25, 0.8, z);
    line -= 0.18 * sstep(0.45, 0.85, ax) * sstep(-0.2, 0.55, z);
    line += age * 0.06 * g(ax, 0.47, 0.18) * front;
    const hair = sstep(line - 0.012, line + 0.016, y);
    const vol = hair * (0.003 + 0.004 * sstep(0.0, -0.8, z) + Math.sin(x * 67 + y * 21) * 0.0005);
    X += x * vol; Y += y * vol; Z += z * vol;
    pos.setXYZ(i, X, Y, Z);

    let c = skin.clone();
    // Warmth at the nose and cheeks, cool pores and uneven skin pigmentation.
    const skinN = Math.sin(x * 19 + y * 17) * Math.sin(y * 31 - z * 13);
    c.multiplyScalar(0.97 + skinN * 0.018);
    c.lerp(new THREE.Color('#a15e4c'), 0.14 * (g(ax, 0.47, 0.19) * g(y, -0.16, 0.18) + g(x, 0, 0.2) * g(y, -0.2, 0.13)) * front);
    c.lerp(crease, eyes * g(y, 0.06, 0.13) * front * 0.19);
    c.lerp(lips, mouthShape * (g(y, -0.445, 0.035) + g(y, -0.51, 0.035)) * front * 0.8);
    c.lerp(new THREE.Color('#321b17'), mouthShape * g(y, -0.476, 0.013) * front * 0.85);
    c.lerp(crease, (g(x, 0.11, 0.035) + g(x, -0.11, 0.035)) * g(y, -0.29, 0.025) * front * 0.75);
    // Short hairs remain irregular; these are not flat painted moustache strokes.
    if (s.stubble || beard > 0) {
      const stubble = sstep(-0.32, -0.68, y) * (1 - g(x, 0, 0.32) * g(y, -0.47, 0.11));
      c.lerp(hairC, stubble * front * (s.stubble ? 0.33 : 0.16));
    }
    for (const sd of [1, -1]) {
      const bx = (x * sd - 0.34) / 0.19;
      const by = 0.245 + 0.042 * (1 - bx * bx) - bx * 0.012;
      c.lerp(hairC, (s.browDark ?? 0.9) * g(y, by, 0.024) * sstep(1.2, 0.7, Math.abs(bx)) * front);
    }
    c.lerp(hairC, hair);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

function rigidToBone(geo, boneIndex, offset) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.translate(offset.x, offset.y, offset.z);
  const n = g.attributes.position.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = boneIndex; sw[i * 4] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  if (!g.attributes.color) {
    const c = new Float32Array(n * 3).fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

function mergeSkinned(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const attrs = ['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight'];
  const out = new THREE.BufferGeometry();
  for (const a of attrs) {
    const size = parts[0].attributes[a].itemSize;
    const total = parts.reduce((s, g) => s + g.attributes[a].count, 0);
    const arr = a === 'skinIndex' ? new Uint16Array(total * size) : new Float32Array(total * size);
    let off = 0;
    for (const g of parts) { arr.set(g.attributes[a].array, off); off += g.attributes[a].array.length; }
    out.setAttribute(a, new THREE.BufferAttribute(arr, size));
  }
  return out;
}

// headwear, hair, beards, eyes, ears: rigid pieces on the head bone (head-local coordinates, origin at the head bone)
function headPieces(s) {
  const skinParts = [], hairParts = [], hatParts = [], eyeParts = [], metalParts = [];
  const H = REST.head; // the head bone sits at the base of the skull
  const C = V(0, 0.062, 0.012);  // centre of the skull relative to the head bone
  const head = sculptHead(s);
  skinParts.push(rigidToBone(head, B.head, H.clone().add(C)));
  const skinColour = new THREE.Color(s.skin ?? '#c49072');
  const hairColour = new THREE.Color(s.hair ?? '#17120f');
  const paint = (geo, colour) => {
    const cs = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < cs.length; i += 3) { cs[i] = colour.r; cs[i + 1] = colour.g; cs[i + 2] = colour.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(cs, 3));
    return geo;
  };
  const strand = (points, radius, colour, target, segments = 18) => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    target.push(rigidToBone(paint(new THREE.TubeGeometry(curve, segments, radius, 5, false), colour), B.head, H.clone().add(C)));
  };
  // The eye is a curved almond, with the iris clipped by the lids. A full sphere would
  // protrude out of the face and make the close-up read like a doll.
  for (const side of [1, -1]) {
    const positions = [], colours = [], uvs = [], indices = [];
    const ex = side * 0.027, ey = 0.008, ez = 0.0805;
    const nx = 40, ny = 10;
    for (let i = 0; i <= nx; i++) {
      const u = i / nx * 2 - 1;
      const half = 0.0039 * Math.pow(Math.max(0, 1 - u * u), 0.75);
      for (let j = 0; j <= ny; j++) {
        const v = j / ny * 2 - 1;
        const x = u * 0.0115, y = v * half + u * side * 0.001;
        const z = 0.0046 * Math.sqrt(Math.max(0, 1 - u * u - v * v * 0.15));
        positions.push(ex + x, ey + y, ez + z);
        const r = Math.hypot(x + side * 0.0005, y);
        const iris = 1 - sstep(0.0035, 0.0042, r);
        const pupil = 1 - sstep(0.0015, 0.0019, r);
        const radial = 0.8 + Math.sin(Math.atan2(y, x) * 37 + r * 1500) * 0.16;
        const c = new THREE.Color('#b5b4a8').lerp(new THREE.Color('#3b2416').multiplyScalar(radial), iris);
        c.lerp(new THREE.Color('#070808'), pupil);
        c.multiplyScalar(0.88 + 0.12 * (1 - Math.abs(u)));
        colours.push(c.r, c.g, c.b); uvs.push(i / nx, j / ny);
        if (i < nx && j < ny) { const a = i * (ny + 1) + j, b = a + ny + 1; indices.push(a, b, a + 1, a + 1, b, b + 1); }
      }
    }
    const eye = new THREE.BufferGeometry();
    eye.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    eye.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    eye.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    eye.setIndex(indices); eye.computeVertexNormals();
    eyeParts.push(rigidToBone(eye, B.head, H.clone().add(C)));
    for (const lid of [-1, 1]) {
      const points = [];
      for (let k = 0; k <= 12; k++) {
        const u = k / 6 - 1;
        points.push([ex + u * 0.0116, ey + lid * 0.004 * Math.pow(Math.max(0, 1 - u * u), 0.75) + u * side * 0.001,
          ez + 0.0046 * Math.sqrt(Math.max(0, 0.85 - u * u)) + 0.0004]);
      }
      strand(points, lid > 0 ? 0.00135 : 0.0009, skinColour.clone().multiplyScalar(lid > 0 ? 0.8 : 0.92), skinParts, 24);
    }
    // Sparse geometric brow hairs catch the light from the fire.
    for (let k = 0; k < 14; k++) {
      const t = k / 13;
      const x = side * (0.014 + t * 0.026), y = 0.029 + Math.sin(t * Math.PI) * 0.003;
      strand([[x, y - 0.001, 0.088], [x + side * 0.001, y + 0.001, 0.089], [x + side * 0.003, y + 0.002, 0.087]], 0.00033, hairColour, hairParts, 5);
    }
  }
  // ears, with a depressed concha and a fine helix rather than a flat oval
  for (const side of [1, -1]) {
    const e = new THREE.SphereGeometry(1, 24, 18);
    e.scale(0.009, 0.026, 0.017);
    e.rotateY(side * 0.3);
    const ec = new Float32Array(e.attributes.position.count * 3);
    const sk = new THREE.Color(s.skin ?? '#c49072');
    const sl = sk.clone().lerp(new THREE.Color('#9c5749'), 0.1);
    for (let i = 0; i < ec.length; i += 3) { ec[i] = sl.r * 0.95; ec[i + 1] = sl.g * 0.92; ec[i + 2] = sl.b * 0.92; }
    e.setAttribute('color', new THREE.BufferAttribute(ec, 3));
    skinParts.push(rigidToBone(e, B.head, H.clone().add(C).add(V(side * 0.074, 0.0, -0.01))));
    const helix = [];
    for (let k = 0; k <= 16; k++) { const t = k / 16 * Math.PI * 1.8 - 0.8; helix.push([side * (0.078 + Math.sin(t) * 0.004), Math.cos(t) * 0.021, -0.006 + Math.sin(t) * 0.012]); }
    strand(helix, 0.002, sl.clone().multiplyScalar(1.03), skinParts);
  }
  // topknot (髻)
  const knot = new THREE.SphereGeometry(0.034, 14, 10);
  knot.scale(1, 0.85, 1);
  hairParts.push(rigidToBone(paint(knot, hairColour), B.head, H.clone().add(C).add(V(0, 0.105, -0.012))));

  // beard: hangs from the chin, tapering; moustache drooping past the corners of the mouth
  if (s.beard) {
    const len = Math.max(0.004, s.beard - 0.025);
    const bld = new Builder();
    const w = () => [[B.head, 1]];
    const base = H.clone().add(C);
    loft(bld, [
      { c: base.clone().add(V(0, -0.07, 0.045)), a: 0.043, b: 0.022, w },
      { c: base.clone().add(V(0, -0.092, 0.055)), a: 0.037, b: 0.018, w },
      { c: base.clone().add(V(0, -0.095 - len * 0.45, 0.06 + len * 0.12)), a: 0.026, b: 0.012, w },
      { c: base.clone().add(V(0, -0.095 - len, 0.055 + len * 0.18)), a: 0.012, b: 0.006, w },
    ], { seg: 14, cap1: true });
    hairParts.push(paint(bld.geometry(), hairColour));
    // Uneven tapered tips soften the solid beard silhouette.
    for (let k = 0; k < 30; k++) {
      const u = k / 29 * 2 - 1, l = len * (0.65 + 0.3 * Math.cos(k * 2.39));
      strand([[u * 0.037, -0.07, 0.061], [u * 0.027, -0.10 - l * 0.4, 0.071], [u * 0.016, -0.102 - l, 0.065 + l * 0.18]],
        0.0005 + (k % 3) * 0.0002, hairColour.clone().multiplyScalar(0.8 + (k % 5) * 0.1), hairParts, 9);
    }
    for (const side of [1, -1]) for (let k = 0; k < 7; k++) {
      strand([[side * 0.006, -0.037 + k * 0.0006, 0.094], [side * 0.017, -0.041 + k * 0.0005, 0.09], [side * 0.026, -0.055 - k * 0.001, 0.077]], 0.0005, hairColour, hairParts, 8);
    }
  }

  // headwear
  const top = H.clone().add(C).add(V(0, 0.1, 0));
  const hat = s.hat ?? 'none';
  if (hat === 'liu') {
    // 刘氏冠: a tall, narrow crown of lacquered bamboo bark, flat-topped, tied under the chin
    const crown = new THREE.BoxGeometry(0.035, 0.17, 0.14);
    crown.translate(0, 0.09, 0);
    crown.rotateX(-0.25);
    hatParts.push(rigidToBone(crown, B.head, top.clone().add(V(0, 0.0, -0.01))));
    const band = new THREE.CylinderGeometry(0.04, 0.045, 0.03, 12);
    hatParts.push(rigidToBone(band, B.head, top.clone().add(V(0, 0.005, -0.01))));
  } else if (hat === 'jinxian') {
    // 进贤冠: the scholar-official's cap with its sloping front beam
    const back = new THREE.BoxGeometry(0.1, 0.06, 0.09);
    hatParts.push(rigidToBone(back, B.head, top.clone().add(V(0, 0.0, -0.02))));
    const beam = new THREE.BoxGeometry(0.09, 0.012, 0.13);
    beam.rotateX(0.75);
    hatParts.push(rigidToBone(beam, B.head, top.clone().add(V(0, 0.05, 0.015))));
  } else if (hat === 'wuguan') {
    // 武冠 / 鹖冠: soft black cap for military men, with a pheasant feather pair for a commander
    const capG = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    capG.scale(0.088, 0.08, 0.104);
    capG.rotateX(-0.35);
    hatParts.push(rigidToBone(capG, B.head, top.clone().add(V(0, -0.04, -0.01))));
    if (s.plume) for (const side of [1, -1]) {
      const f = new THREE.CylinderGeometry(0.004, 0.01, 0.32, 5);
      f.translate(0, 0.16, 0); f.rotateZ(-side * 0.18); f.rotateX(-0.25);
      metalParts.push(rigidToBone(f, B.head, top.clone().add(V(side * 0.05, 0.0, -0.02))));
    }
  } else if (hat === 'helmet') {
    // iron helmet with cheek guards and a crest tube
    const dome = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
    dome.scale(0.1, 0.11, 0.115);
    dome.rotateX(-0.42);
    metalParts.push(rigidToBone(dome, B.head, H.clone().add(C).add(V(0, 0.018, -0.005))));
    for (const side of [1, -1]) {
      const cheek = new THREE.BoxGeometry(0.012, 0.08, 0.07);
      cheek.rotateZ(side * 0.12);
      metalParts.push(rigidToBone(cheek, B.head, H.clone().add(C).add(V(side * 0.086, -0.03, -0.02))));
    }
    const crest = new THREE.CylinderGeometry(0.008, 0.012, 0.06, 6);
    metalParts.push(rigidToBone(crest, B.head, H.clone().add(C).add(V(0, 0.125, -0.005))));
  } else if (hat === 'ze') {
    // 帻: a red head-cloth wrapped round the topknot (rank and file)
    const wrap = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    wrap.scale(0.086, 0.1, 0.104);
    wrap.rotateX(-0.55);
    metalParts.push(rigidToBone(wrap, B.head, H.clone().add(C).add(V(0, 0.012, -0.008))));
  } else if (hat === 'douli') {
    // 斗笠: a broad rain hat of bamboo and leaves
    const hatG = new THREE.ConeGeometry(0.3, 0.14, 24, 1, true);
    hatParts.push(rigidToBone(hatG, B.head, top.clone().add(V(0, 0.0, 0))));
  }
  // The shared hair material is neutral; retain grey hair on Fan Zeng and each cast colour.
  for (const geo of hairParts) if (!geo.attributes.color) paint(geo, hairColour);
  return { skinParts, hairParts, hatParts, eyeParts, metalParts };
}

// ---------------------------------------------------------------- materials (shared)
let MATS = null;
// Material-specific microstructure: skin pores, woven threads, longitudinal hair fibres
// and hammered/scratched metal. The relief is evaluated in rest coordinates so it stays
// attached to the skinned surface while a character moves.
function characterMaterial(kind, options = {}) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, ...options });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, G);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCharacterPos;\nvarying vec2 vCharacterUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvCharacterPos = position;\nvCharacterUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vCharacterPos; varying vec2 vCharacterUv;
float chrHash(vec3 p) { return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
float chrNoise(vec3 p) {
  vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(chrHash(i),chrHash(i+vec3(1,0,0)),f.x),mix(chrHash(i+vec3(0,1,0)),chrHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(chrHash(i+vec3(0,0,1)),chrHash(i+vec3(1,0,1)),f.x),mix(chrHash(i+vec3(0,1,1)),chrHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float chrRelief(vec3 p, vec2 uv) {
  ${kind === 'cloth' || kind === 'silk' ? `
  vec2 thread = uv * 420.0;
  vec2 aa = 1.0 - smoothstep(vec2(0.25), vec2(1.0), fwidth(thread));
  return (sin(thread.x * 6.28318) * aa.x + sin(thread.y * 6.28318) * aa.y) * 0.00011
    + chrNoise(p*80.0) * 0.00022;` : kind === 'skin' ? `
  return chrNoise(p * 1150.0) * 0.000035 + chrNoise(p*170.0) * 0.000075;` : kind === 'hair' ? `
  return sin(p.x * 2800.0 + p.y * 40.0) * 0.00005 + chrNoise(p*400.0) * 0.00008;` : kind === 'metal' || kind === 'armour' ? `
  return chrNoise(p*350.0) * 0.00010 + chrNoise(p*60.0) * 0.00012;` : `
  return chrNoise(p*260.0) * 0.00016;`}
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float mottling = chrNoise(vCharacterPos * 34.0);
  diffuseColor.rgb *= 0.96 + 0.08 * mottling;
  ${kind === 'cloth' || kind === 'silk' || kind === 'leather' ? `
  float mud = (1.0 - smoothstep(0.15,0.52,vCharacterPos.y)) * smoothstep(0.25,0.75,chrNoise(vCharacterPos*23.0));
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.065,0.044,0.025),mud*0.55);` : ''}
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (chrNoise(vCharacterPos*65.0)-0.5)*0.12,0.08,1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float h = chrRelief(vCharacterPos, vCharacterUv);
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy,normal), r2 = cross(normal,sx);
  float det = dot(sx,r1);
  vec3 grad = sign(det) * (dFdx(h)*r1 + dFdy(h)*r2);
  normal = normalize(max(abs(det),1e-10)*normal - grad);
}`);
  };
  m.customProgramCacheKey = () => 'character-v3-' + kind;
  return patchWet(m, { porosity: kind === 'cloth' ? 0.8 : kind === 'silk' ? 0.55 : kind === 'skin' ? 0.12 : kind === 'armour' ? 0.55 : 0.2, cover: kind === 'armour' ? 0.35 : 0 });
}
export function bodyMaterials() {
  if (MATS) return MATS;
  MATS = {
    robe: characterMaterial('cloth', { roughness: 0.88, sheen: 0.2, sheenColor: new THREE.Color('#b3a38c'), sheenRoughness: 0.9 }),
    silk: characterMaterial('silk', { roughness: 0.52, sheen: 0.5, sheenColor: new THREE.Color('#c8b597'), sheenRoughness: 0.65 }),
    skin: characterMaterial('skin', { roughness: 0.51, metalness: 0, clearcoat: 0.08, clearcoatRoughness: 0.45, specularIntensity: 0.38 }),
    hair: characterMaterial('hair', { roughness: 0.42, clearcoat: 0.18, clearcoatRoughness: 0.4 }),
    eye: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.17, clearcoat: 0.9, clearcoatRoughness: 0.04, specularIntensity: 0.7, side: THREE.DoubleSide }),
    armour: characterMaterial('armour', { roughness: 0.71, metalness: 0.28, clearcoat: 0.04, clearcoatRoughness: 0.5 }),
    metal: characterMaterial('metal', { color: 0x53595a, roughness: 0.52, metalness: 0.63 }),
    leather: characterMaterial('leather', { roughness: 0.72, clearcoat: 0.05 }),
    hatBlack: characterMaterial('cloth', { color: 0x191916, roughness: 0.76 }),
    redCloth: characterMaterial('cloth', { color: 0x652c23, roughness: 0.82 }),
  };
  return MATS;
}

const geoCache = new Map();

// Build the meshes for a character spec; they share one skeleton.
export function buildBody(spec, tex) {
  const M = bodyMaterials(tex);
  const key = spec.geoKey ?? null;
  let parts = key && geoCache.get(key);
  if (!parts) {
    const cloth = new Builder();
    robe(cloth, spec);
    sleeves(cloth, spec);
    const skin = new Builder();
    hands(skin, spec);
    neck(skin, spec);
    const lower = new Builder();
    if ((spec.hem ?? 0.06) > 0.3) legs(lower, spec); else shoes(lower, spec);
    const hp = headPieces(spec);
    parts = {
      cloth: cloth.geometry(),
      skin: mergeSkinned([skin.geometry(), ...hp.skinParts]),
      lower: lower.geometry(),
      hair: hp.hairParts.length ? mergeSkinned(hp.hairParts.map((g) => ensure(g))) : null,
      hat: hp.hatParts.length ? mergeSkinned(hp.hatParts.map((g) => ensure(g))) : null,
      metal: hp.metalParts.length ? mergeSkinned(hp.metalParts.map((g) => ensure(g))) : null,
      eyes: hp.eyeParts.length ? mergeSkinned(hp.eyeParts.map((g) => ensure(g))) : null,
    };
    if (spec.armour) { const a = new Builder(); armour(a, spec); parts.armour = a.geometry(); }
    for (const g of Object.values(parts)) if (g && !g.attributes.normal) g.computeVertexNormals();
    if (key) geoCache.set(key, parts);
  }
  const scale = spec.height ? spec.height / 1.75 : 1;
  const skeleton = makeSkeleton(1);
  const group = new THREE.Group();
  const rootBone = skeleton.bones[0];
  const holder = new THREE.Group();
  holder.scale.setScalar(scale);
  holder.add(rootBone);
  group.add(holder);
  const meshes = [];
  const add = (geo, mat) => {
    if (!geo) return;
    const m = new THREE.SkinnedMesh(geo, mat);
    m.bind(skeleton, new THREE.Matrix4());
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    holder.add(m);
    meshes.push(m);
  };
  add(parts.cloth, spec.silk ? M.silk : M.robe);
  add(parts.skin, M.skin);
  add(parts.lower, M.leather);
  add(parts.hair, M.hair);
  add(parts.hat, M.hatBlack);
  add(parts.metal, spec.hat === 'ze' ? M.redCloth : M.metal);
  add(parts.eyes, M.eye);
  add(parts.armour, M.armour);
  return { group, holder, skeleton, meshes, scale };
}

function ensure(g) {
  if (!g.attributes.color) { const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); }
  if (!g.attributes.uv) { const n = g.attributes.position.count; g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); }
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

export const REST_POS = REST;
