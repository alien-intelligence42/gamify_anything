// Procedural people: a humanoid skeleton and continuous skinned lofts (no seams at the joints),
// dressed as the Shiji's cast — robes with contrasting borders (緣), wide sleeves, cross collars
// closing to the right (右衽), lamellar armour, caps and helmets, sculpted heads and beards.
import * as THREE from 'three';
import { inkCharacter } from '../render/ink-character.js';
import { portrait } from './portrait.js';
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
    const front = new THREE.Vector3().crossVectors(side, d).normalize().negate();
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
const tint = (colour, gain) => colour.clone().multiplyScalar(gain);
const featured = s => s.id === 'fankuai' || s.id === 'xiangyu';

// ---------------------------------------------------------------- body parts

// Two tapering strokes of a cloud. map() wraps them over the garment and
// returns its bone weights, so there is no separate object or decal pass.
function cloud(bld, colour, map) {
  for (const path of [
    [[-1,-.35],[-.72,-.18],[-.42,-.11],[-.54,.04],[-.42,.22],[-.18,.2],[-.08,.45],[.14,.53],
      [.39,.43],[.47,.21],[.7,.23],[.88,.05],[.79,-.15],[.54,-.16],[.42,-.02],[.5,.075],[.63,.04]],
    [[-.92,-.51],[-.35,-.28],[.05,-.22],[.22,-.04],[.11,.1],[-.04,.02],[.02,-.09]],
    [[.23,-.23],[.49,-.36],[.74,-.37],[1,-.26]],
  ]) {
    const curve = new THREE.CatmullRomCurve3(path.map(([x,y]) => V(x,y,0)));
    const points = curve.getPoints((path.length-1)*3);
    points.forEach((p,i) => {
      const n = points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(0,i-1)]).normalize();
      const w = .012 + .045 * Math.sin(Math.PI*i/(points.length-1)) ** .55;
      const k = bld.count;
      for (const side of [-1,1]) {
        const [point,weights] = map(p.x-side*n.y*w,p.y+side*n.x*w);
        bld.vert(point,V(0,0,1),[p.x,p.y],colour,weights);
      }
      if (i) bld.idx.push(k-2,k-1,k, k,k-1,k+1);
    });
  }
}

// The robe (or tunic): one loft from the neck to the hem, weighted spine → hips → skirt/thighs.
function robe(bld, s) {
  const hem = s.hem ?? 0.06;             // hem height (0.06 floor-length, 0.5 knee-length tunic)
  const girth = s.girth ?? 1;
  const trim = new THREE.Color(s.trim ?? '#1a1210');
  const base = new THREE.Color(s.robe ?? '#6b5a48');
  const scholar = s.id === 'zhangliang';
  const gold = new THREE.Color(scholar ? '#e1ba74' : '#c5a464');
  const lining = new THREE.Color(scholar ? '#fff1d6' : '#e3d4b1');
  const ys = [1.515, 1.49, 1.45, 1.4];
  for (let y = 1.37; y > hem; y -= 0.025) ys.push(y);
  if (ys[ys.length - 1] > hem + 0.01) ys.push(hem);
  if (scholar || featured(s)) {
    ys.push(hem+.053, hem+.062, hem+.066, hem+.071, hem+.078);
    ys.sort((a,b) => b-a);
  }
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
    const belly = s.armour ? 0 : (s.belly ?? 0) * sstep(1.2, 1.05, y) * sstep(0.85, 0.96, y);
    if (y>1.495) { a*=.78; b*=.78; }
    a *= girth; b *= girth;
    const tunic = hem > 0.3;
    if (tunic && y < 0.9) { a *= 0.92; b *= 0.9; }
    if (scholar) a *= 1 + .1*sstep(.95,.11,y);
    return {
      c: V(0, y, 0.0),
      a, b: b + belly * 0.5,
      off: (th) => {
        // Folds are actual silhouettes: compressed at the belt, deeper at the hem.
        const hang = sstep(1.03, hem, y);
        const fold = scholar
          ? (.009*Math.sin(8*th+1.9*y) + .004*Math.sin(13*th-y*2))*(.24+hang*1.65)
          : (Math.sin(th * 12 + y * 2.8) * 0.006 + Math.sin(th * 21 - y * 3.5) * 0.0025) * (0.4 + hang * 1.6);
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
        if ((scholar || featured(s)) && Math.abs(y-hem-.064)<.004) return scholar ? gold : new THREE.Color(s.piping);
        if (y - hem < 0.075) return trim;
        if (s.armour && y > 1.44) return trim;
        if (!s.armour && y > 1.5) return new THREE.Color('#e3d4b1');
        if (s.belt && Math.abs(y - 1.03) < 0.035) return new THREE.Color(s.belt);
        if (scholar) return tint(base,.65+.42*sstep(.16,1.35,y)+.16*Math.sin(th*8+1.9*y));
        return tint(base, 0.89 + Math.sin(th * 12 + y * 2.8) * sstep(0.95, hem, y) * 0.17);
      },
    };
  });
  loft(bld, rings, { seg: (s.silk || featured(s)) ? 64 : 48, vScale: 2, uScale: 3 });
  if (s.armour) return;
  // The silk lapels are actual folded edges with a light inner lining.
  if (scholar) {
    // Match the height, folds and skin weights of the adjacent silk rings.
    const embroider = (angle, height, arc, size) => cloud(bld, gold, (x,v) => {
      const th = angle + x*arc, y = height + size*v;
      const i = rings.findIndex(r => r.c.y <= y);
      const hi = rings[i-1], lo = rings[i];
      const at = r => V((r.a+.004)*Math.cos(th),r.c.y,(r.b+.004)*Math.sin(th)).add(r.off(th));
      return [at(hi).lerp(at(lo),(hi.c.y-y)/(hi.c.y-lo.c.y)),lo.w(th)];
    });
    embroider(2.24,1.322,.35,.065);
    embroider(1.02,1.237,-.39,.065);
    embroider(1.5*Math.PI,1.343,.62,.092);
    for (let i=0;i<6;i++) embroider(i*Math.PI/3+.48,hem+.139,.39,.081);
    loft(bld,[[1.072,.002,trim],[1.065,.009,gold],[1.061,.009,gold],[1.055,.01,trim],
      [1.015,.012,new THREE.Color(s.belt)],[1.006,.01,trim],[1,.009,gold],[.994,.005,trim]].map(([y,r,colour])=>{
      const [a,b] = rad(y);
      return { c:V(0,y,0), a:a+r, b:b+r, col:()=>colour, w:()=>lerpW(B.spine,B.chest,sstep(1,1.2,y)) };
    }),{seg:48});
  }
  for (const side of [-1,1]) {
    const rows=[];
    for (let i=0;i<=24;i++) {
      const t=i/24, y=1.506-t*(side===1 ? .45 : .127), [a,b]=rad(y);
      const x=side*(.044-(1.506-y)*.35), w=scholar ? .032 : .021;
      const z=u=>b*Math.sqrt(Math.max(.08,1-(u/a)**2))+.008+(side===1 ? .009 : 0);
      const weights = y>1.46 ? lerpW(B.chest,B.neck,sstep(1.46,1.52,y)) : lerpW(B.spine,B.chest,sstep(1,1.2,y));
      rows.push([V(x,y,z(x)),V(w,0,(z(x+w)-z(x-w))*.5),V(0,0,.004),weights]);
    }
    const colours = scholar
      ? [[-1,lining],[-.38,lining],[-.28,trim],[.6,trim],[.7,gold],[.84,gold],[.92,trim],[1,trim]]
      : [[-1,lining],[-.7,lining],[-.6,trim],[-.44,gold],[-.34,trim],[.8,trim],[.92,gold],[1,trim]];
    ribbon(bld,rows,scholar && side<0 ? colours.map(([u,c])=>[-u,c]).reverse() : colours);
  }
  // Ivory under-collar meets the crossed edges below the throat.
  const inset=[];
  for (let i=0;i<=10;i++) {
    const t=i/10, y=1.507-t*.129, [,b]=rad(y);
    inset.push([V(0,y,b+.004),V(.034*(1-t),0,0),V(0,0,.002),lerpW(B.chest,B.neck,sstep(1.46,1.52,y))]);
  }
  ribbon(bld,inset,scholar ? [[-1,lining],[0,tint(lining,.84)],[1,lining]] : [[-1,trim],[0,lining],[1,trim]]);
}

// Sleeves: shoulder to wrist; Han robes have deep hanging cuffs (袂)
function sleeves(bld, s) {
  const scholar = s.id === 'zhangliang';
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
    // A deeper, softly rounded bag behind the scholar's wrist unfolds below
    // the forearm as he raises his hand. Keep the opening clear at the palm.
    if (scholar) {
      pts[4].a = .109; pts[4].b = .164; pts[4].c.z -= .041;
      pts[5].a = .125; pts[5].b = .196; pts[5].c.z -= .073;
    }
    // Bunch the fabric at the elbow and turn the woven edge back inside the cuff.
    const seam = (from, to, t, scale, colour) => {
      const a = pts[from], b = pts[to];
      const mix = (x, y) => THREE.MathUtils.lerp(x, y, t);
      return {
        c: a.c.clone().lerp(b.c, t), d: b.d,
        a: mix(a.a, b.a) * scale, b: mix(a.b, b.b) * scale,
        t: mix(a.t, b.t), drop: mix(a.drop || 0, b.drop || 0), colour,
      };
    };
    const edge = scholar ? new THREE.Color('#dab067') : s.piping ? new THREE.Color(s.piping) : tint(base, 1.4);
    const cuff = scholar ? [
      seam(4,5,.28,1.01), seam(4,5,.35,1.01,trim), seam(4,5,.42,1.02,edge),
      seam(4,5,.46,1.02,edge), seam(4,5,.51,1.02,trim), seam(4,5,.88,1,trim),
      seam(4,5,.93,1,edge), pts[5], seam(4,5,.98,.92,new THREE.Color('#eeddc2')), seam(4,5,.81,.86,trim),
    ] : [
      seam(4,5,.51,1.01), seam(4,5,.55,1.02,edge), seam(4,5,.60,1.02,trim),
      seam(4,5,.86,1.01,trim), seam(4,5,.90,1.01,edge), pts[5], seam(4,5,.97,.88,trim),
    ];
    const rings = [
      { ...pts[0], c:sh.clone().add(V(-side*.067,.042,0)), a:.03,b:.029 },
      { ...pts[0], c:sh.clone().add(V(-side*.051,.033,0)), a:.045,b:.054 },
      { ...pts[0], c:sh.clone().add(V(-side*.037,.020,0)), a:.057,b:.066 },
      { ...pts[0], c:sh.clone().add(V(-side*.025,.004,0)), a:.067,b:.074 },
      { ...pts[1], c:sh.clone().add(V(-side*.017,-.015,0)), a:.071 },
      { ...pts[1], c:sh.clone().add(V(-side*.009,-.041,0)), a:.073 },
      pts[2], seam(2,3,.51,1.1), seam(2,3,.65,scholar ? 1.05 : .94), seam(2,3,.79,1.15), pts[3],
      seam(3,4,.18,scholar ? 1.04 : .94), seam(3,4,.32,1.10), pts[4], ...cuff,
    ].map((p) => ({
      c: p.c, d: p.d, a: p.a, b: p.b,
      // hanging cuff: the sleeve bag falls toward the floor (local -y), i.e. sags on its "back" side here
      off: (th) => {
        const fold = Math.sin(th * 7 + p.t * 5) * (0.003 + p.t * 0.003);
        const crease = Math.exp(-((p.t - .48) ** 2) * 85) * Math.sin(th * 2 + p.t * 6) * .018;
        const sag = scholar ? (.5-.5*Math.sin(th)) : Math.max(0, -Math.cos(th));
        return V(Math.cos(th) * fold, crease - (p.drop ?? 0) * sag, Math.sin(th) * fold);
      },
      w: () => p.t < .15
        ? lerpW(B['shoulder'+L],B['upperArm'+L],sstep(.05,-.065,p.c.y-sh.y))
        : lerpW(B['upperArm'+L],B['foreArm'+L],sstep(.37,.63,p.t)),
      col: th => tint(p.colour ?? (p.t > .9 ? trim : base), .89 + .12 * Math.sin(th * 7 + p.t * 5)),
    }));
    loft(bld, rings, { seg: scholar ? 32 : 24, vScale: 2, cap0:true });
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
      { c: wr.clone(), d: V(0, -1, 0), a: 0.022, b: 0.025, w: () => lerpW(B['foreArm' + L], B['hand' + L], 0.5), col: () => skin },
      { c: wr.clone().add(V(0,-.013,0)), d: V(0,-1,0), a:.017, b:.023, w:()=>[[B['hand' + L],1]], col:()=>skin },
    ], { seg: 12 });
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
      { c: kn.clone().lerp(an, 0.4), a: 0.05, b: 0.05, w: () => [[B['shin' + L], 1]], col: () => wrap },
      { c: an.clone().add(V(0, 0.13, 0)), a: 0.041, b: 0.044, w: () => [[B['shin' + L], 1]], col: () => boot },
      { c: an.clone().add(V(0, 0.04, 0)), a: 0.045, b: 0.05, w: () => lerpW(B['shin' + L], B['foot' + L], 0.6), col: () => boot },
    ], { seg: 12 });
    // Overlapping puttees slope in opposite directions down the calves.
    const tie=tint(wrap,.46), edge=tint(wrap,1.42);
    const bands=[];
    for (let i=0;i<6;i++) {
      for (const [dy,dr,c] of [[0,.002,tie],[-.007,.004,edge],[-.027,.001,wrap]]) {
        const y=.372-.039*i+dy, r=.052+.009*sstep(.13,.30,y);
        bands.push({
          c: an.clone().add(V(0,y,.02*y/.42)), a:r+dr,b:r+dr+.002, w:()=>[[B['shin'+L],1]], col:()=>c,
          off:th=>V(0,side*Math.cos(th)*.005*(i%2 ? 1 : -1),0),
        });
      }
    }
    loft(bld,bands,{seg:14});
    // A continuous instep, leather heel, stitched welt and flat, broad sole.
    const welt = new THREE.Color('#91603d'), sole = new THREE.Color('#211d21');
    const shape=[[.146,.056,.057,.006,boot],[.139,.059,.060,.006,welt],[.128,.058,.060,.006,boot],
      [.072,.051,.052,.003,boot],[.036,.052,.061,.005,boot],[.009,.054,.085,.024,boot],
      [-.020,.060,.123,.052,boot],[-.044,.064,.132,.055,boot],[-.051,.066,.134,.055,welt],
      [-.057,.067,.135,.055,sole],[-.079,.067,.134,.055,sole],[-.083,.062,.126,.055,sole]];
    loft(bld,shape.map(([y,a,b,z,c])=>({
      c:an.clone().add(V(0,y,z)),a,b,
      w:()=>lerpW(B['foot'+L],B['shin'+L],sstep(.0,.12,y)), col:()=>c,
      off:th=>V(Math.cos(th)*Math.sin(th)**2*.023, Math.max(0,Math.sin(th))**7*.017*sstep(0,-.04,y),0),
    })),{seg:18,cap0:true,cap1:true});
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
    { c: V(0, 1.52, -0.006), a: 0.038, b: 0.039, w: () => [[B.neck, 1]], col: () => tint(skin,.84) },
    { c: V(0, 1.574, -0.006), a: 0.035, b: 0.038, w: () => [[B.head, 1]], col: () => tint(skin,.71) },
    { c: V(0, 1.61, 0), a: 0.042, b: 0.038, w: () => [[B.head, 1]], col: () => skin },
  ], { seg: 24 });
}

// Each row describes the centre, half-width vector, raised centre fold and bones
// of a cloth strip. The same shape can follow the chest, a moving arm or a knot.
function ribbon(bld, rows, colours) {
  const base = bld.count, n = colours.length;
  rows.forEach(([centre, width, lift, weights], i) => {
    colours.forEach(([u, colour], j) => {
      const p = centre.clone().addScaledVector(width, u).addScaledVector(lift, 1 - u*u);
      bld.vert(p, lift, [u * .09, i / rows.length], colour, weights);
      if (i && j) {
        const k = base + i*n + j;
        bld.idx.push(k-n-1, k-1, k, k-n-1, k, k-n);
      }
    });
  });
}

function collar(bld, s) {
  const trim = new THREE.Color(s.trim), edge = new THREE.Color(s.piping ?? s.robe);
  const silk = new THREE.Color(s.id === 'fankuai' ? '#932e22' : s.silk ? '#d9bb93' : '#543329');
  const profile = [
    [1.511,.033,.036,trim], [1.526,.048,.048,edge], [1.521,.059,.064,silk],
    [1.514,.073,.077,silk], [1.505,.082,.080,trim], [1.499,.09,.086,edge],
    [1.492,.106,.092,trim], [1.446,.169*(s.girth ?? 1),.123*(s.girth ?? 1),trim],
  ];
  const lining = [[1.507,.035,.036,trim],[1.520,.043,.044,silk],[1.511,.054,.055,silk],
    [1.496,.066,.066,silk],[1.486,.069,.069,silk]];
  loft(bld, (s.armour ? profile : lining).map(([y,a,b,c], i) => ({
    c: V(0,y,-.005), a, b,
    w: () => lerpW(B.chest, B.neck, sstep(1.46, 1.55, y)),
    off: th => V(0, -(s.armour ? .038 : .007) * Math.max(0, Math.sin(th)) ** 6 + .003 * Math.cos(th + i*.18), 0),
    col: () => c,
  })), { seg: 32 });
}

// Thin individual lamellae, with a planar face, a narrow bevel and dark lacing holes.
// Keeping plate normals flat avoids the inflated, quilted-metal appearance of a
// continuous corrugated surface, especially under a warm grazing light.
function armour(bld, cloth, s) {
  const k = s.girth ?? 1;
  const plate = new THREE.Color(s.plate ?? '#424748');
  const cord = new THREE.Color(s.cord ?? '#3b3026');
  const edge = new THREE.Color(s.piping ?? '#927454');
  const leather = new THREE.Color(s.belt ?? '#392d25');
  const key = [[1.44, 0.17, 0.11], [1.39, 0.205, 0.14], [1.3, 0.198, 0.145], [1.18, 0.187, 0.14], [1.06, 0.178, 0.14], [0.96, 0.19, 0.15], [0.86, 0.21, 0.16], [0.76, 0.225, 0.175]];
  const radAt = (y) => {
    for (let i = 0; i < key.length - 1; i++) {
      const [y0, a0, b0] = key[i], [y1, a1, b1] = key[i + 1];
      if (y <= y0 && y >= y1) { const t = (y0 - y) / (y0 - y1); return [a0 + (a1 - a0) * t, b0 + (b1 - b0) * t]; }
    }
    return [key[key.length - 1][1], key[key.length - 1][2]];
  };
  const weightsAt = (y) => y >= 1.2 ? [[B.chest, 1]] : y >= 1.0 ? lerpW(B.spine, B.chest, sstep(1, 1.2, y)) : y >= 0.9 ? lerpW(B.hips, B.spine, sstep(0.9, 1, y)) : [[B.hips, 0.65], [B.skirt, 0.35]];
  if (featured(s)) return layeredArmour(bld, cloth, s, radAt, weightsAt);
  const tile = (centre, right, up, normal, hw, hh, colour, weights) => {
    const bevel = 0.0012, thickness = 0.0017, cut = Math.min(hw, hh) * 0.22;
    const poly = [[-hw+cut,-hh],[hw-cut,-hh],[hw,-hh+cut],[hw,hh-cut],[hw-cut,hh],[-hw+cut,hh],[-hw,hh-cut],[-hw,-hh+cut]];
    const point = (x, y, z) => centre.clone().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(normal,z);
    const inner = poly.map(([x,y]) => [x-Math.sign(x)*bevel,y-Math.sign(y)*bevel]);
    const base = bld.count;
    bld.vert(point(0,0,thickness),normal,[0.5,0.5],colour,weights);
    for (const [x,y] of inner) bld.vert(point(x,y,thickness),normal,[x/(hw*2)+0.5,y/(hh*2)+0.5],tint(colour,.79-y/hh*.18),weights);
    for (let j=0;j<8;j++) bld.idx.push(base,base+1+j,base+1+(j+1)%8);
    const rim = tint(colour, 1.7).lerp(edge, s.plume ? .25 : .06);
    const v = bld.count;
    for (let j=0;j<8;j++) {
      const q = (j+1)%8, a = v+j*2, b = v+q*2;
      bld.vert(point(...inner[j],thickness),normal,[0,0],rim,weights);
      bld.vert(point(...poly[j],0),normal,[0,0],tint(rim,.53),weights);
      bld.idx.push(a, a+1, b, b, a+1, b+1);
    }
    // The two ends of a raised, coloured lace disappear into black slots.
    const tie = bld.count;
    for (const dx of [-.69,-.47,.47,.69]) for (const dy of [.29,.53]) {
      const end = Math.abs(dx) > .5;
      bld.vert(point(dx*hw,dy*hh,thickness+(end ? .00018 : .00086)),normal,[0,0],end?tint(cord,.09):cord,weights);
    }
    for (let i=tie; i<tie+6; i+=2) bld.idx.push(i,i+2,i+1, i+1,i+2,i+3);
  };
  const n=28, step=0.048;
  for (let row=0;row<14;row++) {
    const y=1.416-row*step, [aa,bb]=radAt(y), a=aa*k+0.007, b=bb*k+0.01;
    for (let j=0;j<n;j++) {
      const th=(j+(row%2)*0.5)/n*Math.PI*2, cs=Math.cos(th), sn=Math.sin(th);
      const centre=V(a*cs,y,b*sn+0.005);
      const normal=V(cs/a,0,sn/b).normalize(), right=V(a*sn,0,-b*cs).normalize();
      const hw=Math.sqrt(a*a*sn*sn+b*b*cs*cs)*Math.PI/n*0.98;
      const shade=0.86+((j*7+row*3)%9)*0.035;
      tile(centre,right,V(0,1,0),normal,hw,step*0.56,tint(plate,shade),weightsAt(y));
    }
  }
  // Short articulated shoulder caps: follow the upper arm rather than projecting
  // as a broad conical metallic sleeve. The cloth sleeve remains visible below.
  for (const side of [1,-1]) {
    const L=side>0?'L':'R', sh=REST['upperArm'+L];
    const arm = B['upperArm'+L], shoulder = B['shoulder'+L];
    loft(cloth, [[.052,.018,.016,leather], [.048,.065,.062,leather], [.038,.094,.085,edge],
      [.019,.096,.089,leather], [-.07,.103,.095,leather], [-.103,.106,.098,cord],
      [-.109,.107,.098,edge], [-.114,.103,.096,leather]].map(([dy,a,b,c]) => ({
      c: sh.clone().add(V(.008*side,dy,0)), a,b, col:()=>c,
      w:()=>lerpW(arm,shoulder,.2*sstep(.02,.055,dy)),
      off:th=>V(0,-.009*side*Math.cos(th)*sstep(.055,.03,dy),0),
    })), {seg:20,cap0:true});
    for(let row=0;row<4;row++) for(let j=0;j<8;j++) {
      const th=-Math.PI*0.48+j/7*Math.PI*0.96;
      const cs=Math.cos(th), sn=Math.sin(th), r=0.087+row*0.003;
      const centre=sh.clone().add(V(side*(0.014+cs*r),0.018-row*0.036,sn*r));
      const normal=V(side*cs,0.2,sn).normalize(), right=V(sn,0,-side*cs).normalize();
      tile(centre,right,V(0,1,0),normal,0.019,0.021,tint(plate,0.9+(j%3)*0.08),[[arm,1]]);
    }
  }
  // Raised bindings hide the ends of the rows, including the joins at the waist.
  const band = (y, profile) => loft(cloth, profile.map(([dy, dr, colour]) => {
    const [a,b] = radAt(Math.min(1.44,y+dy));
    return { c:V(0,y+dy,.005), a:a*k+.007+dr, b:b*k+.01+dr, col:()=>colour, w:()=>weightsAt(y+dy) };
  }), {seg:40});
  band(1.43, [[.027,-.008,leather],[.015,.017,edge],[.006,.03,cord],[-.008,.018,leather]]);
  band(.79, [[.009,.006,leather],[-.004,.01,cord],[-.01,.009,edge],[-.018,.004,leather]]);
  band(1.032, [[.048,.005,leather],[.042,.015,cord],[.032,.02,edge],[.027,.022,leather],
    [0,.024,leather],[-.02,.024,leather],[-.025,.023,edge],[-.032,.022,cord],[-.044,.008,leather]]);
}

// Broad overlapping courses for the two principal silhouettes. Each course
// shares normals across the curved side and carries recessed vertical joins.
function layeredArmour(bld, cloth, s, radAt, weightsAt) {
  const king = s.id === 'xiangyu', k = s.girth;
  const plate = new THREE.Color(s.plate), gold = new THREE.Color(s.piping);
  const fabric = new THREE.Color(s.cord), leather = new THREE.Color(s.belt);
  const dark = tint(plate,.42), glint = tint(plate,1.72);
  const bounds = [1.424,1.323,1.235,1.15,1.064,.974,.877,.777];
  for (let row=1;row<bounds.length;row++) {
    const top = bounds[row-1], bottom = bounds[row];
    const profile = [
      [top,.001,dark], [top-.009,.003,tint(plate,.76)], [bottom+.011,.008,plate],
      [bottom+.006,.009,glint], [bottom+.003,.009,plate], [bottom,.003,dark],
    ];
    loft(bld, profile.map(([y,r,colour]) => {
      const [a,b] = radAt(y);
      // Sixteen large sections, with a shallow V toward the spine.
      const groove = th => Math.sin(8*th)**12;
      return {
        c:V(0,y,.005), a:a*k+.007+r, b:b*k+.01+r,
        off:th => V(-.003*Math.cos(th)*groove(th),-.011*Math.abs(Math.sin(th))**6,-.003*Math.sin(th)*groove(th)),
        col:th => tint(colour,1+.11*Math.cos(4*th)-.57*groove(th)),
        w:()=>weightsAt(y),
      };
    }), {seg:128});
  }

  // Curved shoulder guards sit under a raised gilt edge. Their lowest point
  // follows the outer upper arm when it swings away from the torso.
  for (const side of [1,-1]) {
    const L = side>0 ? 'L' : 'R', sh = REST['upperArm'+L];
    const arm = B['upperArm'+L], shoulder = B['shoulder'+L];
    const cap = [
      [.063,.018,leather], [.056,.066,plate], [.04,.093,glint], [.032,.098,gold],
      [.025,.099,dark], [-.015,.104,plate], [-.03,.112,glint], [-.034,.107,dark],
      [-.064,.108,plate], [-.079,.116,glint], [-.085,.11,dark],
      [-.108,.116,plate], [-.117,.121,gold], [-.125,.12,gold], [-.133,.115,fabric], [-.14,.103,leather],
    ];
    loft(bld, cap.map(([dy,r,colour]) => ({
      c:sh.clone().add(V(side*.009,dy,0)), a:r*(king ? 1.09 : 1), b:r*.96,
      col:()=>colour, w:()=>lerpW(arm,shoulder,.2*sstep(.02,.055,dy)),
      off:th=>V(0,-.021*side*Math.cos(th)*sstep(.062,-.035,dy),0),
    })), {seg:32,cap0:true});
  }

  const band = profile => loft(cloth, profile.map(([y,r,colour]) => {
    const [a,b] = radAt(Math.min(y,1.44));
    return { c:V(0,y,.005), a:a*k+.007+r, b:b*k+.01+r,
      off:th=>V(0,-.011*Math.abs(Math.sin(th))**6,0), col:()=>colour, w:()=>weightsAt(y) };
  }), {seg:56});
  band([[1.448,-.006,leather],[1.436,.009,plate],[1.429,.013,gold],[1.423,.013,gold],[1.413,.01,dark]]);
  band([[.80,.009,dark],[.79,.014,fabric],[.783,.014,gold],[.777,.012,gold],[.769,.004,leather]]);
  band([[1.08,.009,dark],[1.072,.022,gold],[1.065,.025,leather],[1.034,.027,leather],
    [1.021,.027,tint(leather,1.36)],[1.002,.025,leather],[.995,.024,gold],[.987,.022,fabric],[.978,.008,dark]]);

  const colours = [[-1,leather],[-.91,gold],[-.82,gold],[-.73,fabric],[-.39,tint(fabric,.68)],
    [.13,tint(fabric,1.34)],[.65,fabric],[.81,gold],[.91,gold],[1,leather]];
  for (const face of [-1,1]) {
    const depth = (x,y,r) => {
      const [a,b] = radAt(Math.min(y,1.44));
      return .005 + face*(b*k+.01+r)*Math.sqrt(Math.max(.05,1-(x/(a*k+.007+r))**2));
    };
    // Paired gold cloud hooks on the king's black cuirass. Fan Kuai's
    // single diagonal leaves space for a larger embroidered cloud.
    for (const side of king ? [-1,1] : [-1]) {
      cloud(cloth,gold,(u,v)=>{
        const x = side*(king ? .038+.035*u : .09+.06*u);
        const y = king ? 1.288+v*.061 : 1.316+v*.071;
        return [V(x,y,depth(x,y,.015)),weightsAt(y)];
      });
    }
    for (const side of king ? [-1,1] : [1]) {
      const rows = [];
      for (let i=0;i<=24;i++) {
        const t = i/24, y = 1.441 - t*.386;
        const x = side*(king ? .133-.067*t : .135-.26*t+.008*Math.sin(t*Math.PI));
        const w = king ? .029 : .048-.006*t, r = .019-.011*t**10;
        const left = depth(x-w,y,r), right = depth(x+w,y,r), z = (left+right)/2;
        rows.push([V(x,y,z),V(w,0,(right-left)/2),V(0,0,depth(x,y,r)-z+face*.006),weightsAt(y)]);
      }
      // Wrap the woven edge over the shoulder to meet its other half.
      const [p,width,lift,weights] = rows[0];
      for (let i=1;i<=7;i++) {
        const angle = i*Math.PI/14, t = Math.cos(angle), up = Math.sin(angle);
        rows.unshift([
          V(p.x,p.y+.056*up,.005+(p.z-.005)*t),
          V(width.x,-side*.003*up,width.z*t),V(0,.005*up,lift.z*t),weights,
        ]);
      }
      ribbon(cloth, rows, colours);
    }
    // The ornament follows the curve of the chest, including the back view.
    const cx = king ? 0 : .021, cy = king ? 1.185 : 1.259;
    const base = cloth.count;
    for (const [scale,colour] of [[1,leather],[.86,gold],[.68,gold],[.56,leather],[.33,fabric],[.14,gold]]) {
      const start = cloth.count;
      [[0,.057],[.042,0],[0,-.057],[-.042,0]].forEach(([dx,dy],j) => {
        const x=cx+dx*scale, y=cy+dy*scale;
        cloth.vert(V(x,y,depth(x,y,.029+.008*(1-scale))),V(0,0,face),[dx,dy],colour,weightsAt(y));
        if (start===base) return;
        const a=start+j, b=start+(j+1)%4;
        cloth.idx.push(a-4,b-4,a, b-4,b,a);
      });
    }
    cloth.idx.push(cloth.count-4,cloth.count-3,cloth.count-2,cloth.count-2,cloth.count-1,cloth.count-4);

    // Two unequal tails fold back over the armour skirt from the waist.
    if (!king && face<0) for (const side of [-1,1]) {
      const rows = [];
      for (let i=0;i<=20;i++) {
        const t=i/20, y=1.05-(side<0 ? .351 : .474)*t;
        const x=-.126 + side*(.012+.069*t)+.017*Math.sin(4*t);
        const w=(side<0 ? .024 : .033)*(1-.3*t);
        const z=depth(x,Math.max(y,.78),.038+.012*Math.sin(6*t));
        const weights = y>.89 ? weightsAt(y) : [[B.hips,.65],[B.skirt,.35]];
        rows.push([V(x,y,z),V(w,side*.02*t**7,(depth(x+w,.8,.04)-depth(x-w,.8,.04))*.5),V(0,0,-.007),weights]);
      }
      ribbon(cloth,rows,colours);
    }
  }
}

// Keep shared vertices on all the curved parts. Expanding them into triangles
// would run the full skinning shader five or six times per forehead vertex.
function mergeSkinned(parts) {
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
  const indices = [];
  let base = 0;
  for (const part of parts) {
    const n = part.attributes.position.count;
    for (let i = 0; i < (part.index?.count ?? n); i++) indices.push(base + (part.index ? part.index.getX(i) : i));
    base += n;
  }
  out.setIndex(indices);
  return out;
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
  return inkCharacter(patchWet(m, { porosity: kind === 'cloth' ? 0.8 : kind === 'silk' ? 0.55 : kind === 'skin' ? 0.12 : kind === 'armour' ? 0.55 : 0.2, cover: kind === 'armour' ? 0.35 : 0.68 }), kind);
}
export function bodyMaterials() {
  if (MATS) return MATS;
  MATS = {
    robe: characterMaterial('cloth', { roughness: 0.88, sheen: 0.2, sheenColor: new THREE.Color('#b3a38c'), sheenRoughness: 0.9 }),
    silk: characterMaterial('silk', { roughness: 0.52, sheen: 0.5, sheenColor: new THREE.Color('#c8b597'), sheenRoughness: 0.65 }),
    skin: characterMaterial('skin', { roughness: .78, specularIntensity: .12 }),
    hair: characterMaterial('hair', { roughness: .71, specularIntensity: .24 }),
    eye: inkCharacter(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .48, specularIntensity: .12, side: THREE.DoubleSide }), 'eye'),
    armour: characterMaterial('armour', { roughness: 0.71, metalness: 0.28, clearcoat: 0.04, clearcoatRoughness: 0.5 }),
    metal: characterMaterial('metal', { color: 0x53595a, roughness: 0.52, metalness: 0.63 }),
    leather: characterMaterial('leather', { roughness: 0.72, clearcoat: 0.05 }),
    headwear: characterMaterial('cloth', { roughness: .85 }),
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
    collar(cloth, spec);
    const plates = new Builder();
    if (spec.armour) armour(plates, cloth, spec);
    const skin = new Builder();
    hands(skin, spec);
    neck(skin, spec);
    const lower = new Builder();
    if ((spec.hem ?? 0.06) > 0.3) legs(lower, spec); else shoes(lower, spec);
    const hp = portrait(spec, Builder, REST.head, B.head);
    parts = {
      cloth: cloth.geometry(),
      skin: mergeSkinned([skin.geometry(), hp.skin]),
      lower: lower.geometry(),
      hair: hp.hair, hat: hp.hat, eyes: hp.eyes,
    };
    if (spec.armour) parts.armour = plates.geometry();
    for (const g of Object.values(parts)) if (g && !g.attributes.normal) g.computeVertexNormals();
    if (key) geoCache.set(key, parts);
  }
  const scale = spec.height ? spec.height / 1.75 : 1;
  const skeleton = makeSkeleton(1);
  skeleton.bones[B.head].scale.setScalar(1.13);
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
    return m;
  };
  add(parts.cloth, spec.silk ? M.silk : M.robe);
  add(parts.skin, M.skin);
  add(parts.lower, M.leather);
  add(parts.hair, M.hair);
  const hat = add(parts.hat, M.headwear);
  const eyes = add(parts.eyes, M.eye);
  add(parts.armour, M.armour);
  function setExpression(blink = 0, talk = 0) {
    eyes.morphTargetInfluences[0] = THREE.MathUtils.clamp(blink, 0, 1);
    eyes.morphTargetInfluences[1] = THREE.MathUtils.clamp(talk, 0, 1);
  }
  const ribbon = hat.morphTargetInfluences;
  return { group, holder, skeleton, meshes, scale, setExpression, ribbon };
}

export const REST_POS = REST;
