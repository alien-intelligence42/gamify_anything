// An animated person in the world: procedural poses layered every frame —
//   stance (stand ↔ kneel-sit 跽坐) · gait (walk/run cycle matched to real displacement)
//   · action overlay (bow, talk, drink, dance, bash, thrust, stagger, fall...) · look-at · breath.
import * as THREE from 'three';
import { buildBody, B } from './body.js';
import { G } from '../render/hooks.js';

const D = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const damp = THREE.MathUtils.damp;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const pulse = (t, start, peak, end) => ss(start, peak, t) * (1 - ss(peak, end, t));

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
    // A convex wood-and-hide shield at the forearm, with a real thickness and rim.
    // Its old cylinder sector was centred far outside the grip and never contacted a body.
    const hide = pm('shieldHide', () => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const cx = c.getContext('2d');
      cx.fillStyle = '#250906'; cx.fillRect(0, 0, 256, 256);
      let seed = 74;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (let i = 0; i < 17000; i++) {
        cx.fillStyle = `rgba(${rnd() > 0.5 ? '79,34,19' : '5,3,2'},${0.03 + rnd() * 0.12})`;
        cx.fillRect(rnd() * 256, rnd() * 256, 1 + rnd(), 1 + rnd());
      }
      for (let i = 0; i < 70; i++) {
        const x = rnd() * 256, y = rnd() * 256;
        cx.strokeStyle = `rgba(105,54,28,${0.05 + rnd() * 0.15})`; cx.lineWidth = 0.5;
        cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + rnd() * 7, y + 6 + rnd() * 25); cx.stroke();
      }
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshPhysicalMaterial({ map, color: 0x9b5d4d, roughness: 0.62, clearcoat: 0.08, clearcoatRoughness: 0.55, bumpMap: map, bumpScale: 0.002, envMapIntensity: 0.3 });
    });
    const edge = pm('shieldEdge', () => new THREE.MeshStandardMaterial({ color: 0x302b22, roughness: 0.48, metalness: 0.65 }));
    const outline = new THREE.Shape();
    outline.moveTo(-0.23, -0.44); outline.lineTo(0.23, -0.44);
    outline.quadraticCurveTo(0.285, -0.41, 0.285, -0.34); outline.lineTo(0.285, 0.34);
    outline.quadraticCurveTo(0.28, 0.46, 0.2, 0.48); outline.lineTo(-0.2, 0.48);
    outline.quadraticCurveTo(-0.28, 0.46, -0.285, 0.34); outline.lineTo(-0.285, -0.34);
    outline.quadraticCurveTo(-0.285, -0.41, -0.23, -0.44);
    // Subdivide the front: bending a few giant extrusion triangles produces a flat,
    // faceted board. These strips carry continuous curvature and a fine lacquer grain.
    const shieldSurface = (back = false) => {
      const vertices = [], uvs = [], indices = [], cols = 20, rows = 30;
      for (let j = 0; j <= rows; j++) {
        const v = j / rows, y = -0.44 + v * 0.92;
        const edgeT = Math.max(0, (Math.abs(y - 0.02) - 0.32) / 0.14);
        const width = 0.285 - 0.065 * edgeT * edgeT;
        for (let i = 0; i <= cols; i++) {
          const u = i / cols, x = (u * 2 - 1) * width;
          vertices.push(x, y, 0.075 * (1 - (x / 0.3) ** 2) + (back ? -0.027 : 0));
          uvs.push(u, v);
        }
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i, b = a + cols + 1;
        if (back) indices.push(a, b, a + 1, a + 1, b, b + 1);
        else indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices); geo.computeVertexNormals();
      return geo;
    };
    add(shieldSurface(), hide);
    add(shieldSurface(true), wood);
    // A narrow binding, not an oversized ornamental boss.
    const rimPts = outline.getPoints(40).map((p) => new THREE.Vector3(p.x, p.y, 0.075 * (1 - (p.x / 0.3) ** 2) - 0.01));
    rimPts.push(rimPts[0].clone());
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts, true), 100, 0.008, 5, true), edge);
    for (const x of [-0.247, 0.247]) for (let j = 0; j < 7; j++) {
      add(new THREE.SphereGeometry(0.009, 7, 5), bronze, x, -0.35 + j * 0.12, 0.028);
    }
    for (const x of [-0.17, 0, 0.17]) add(new THREE.BoxGeometry(0.035, 0.81, 0.022), wood, x, 0, -0.005);
    const strap = pm('shieldStrap', () => new THREE.MeshStandardMaterial({ color: 0x221711, roughness: 0.85 }));
    add(new THREE.BoxGeometry(0.31, 0.045, 0.035), strap, 0, -0.08, -0.025);
    add(new THREE.BoxGeometry(0.31, 0.045, 0.035), strap, 0, 0.14, -0.025);
    // Raised horizontal grip behind the face; the fist closes around this bar.
    const handle = add(new THREE.CylinderGeometry(0.014, 0.014, 0.17, 10), strap, 0, -0.08, -0.085);
    handle.rotation.z = Math.PI / 2;
    for (const x of [-0.085, 0.085]) add(new THREE.BoxGeometry(0.018, 0.035, 0.065), bronze, x, -0.08, -0.05);
    g.userData.shield = true;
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
    upperArmL: [0.08, 0, 0.055], upperArmR: [0.12, 0, -0.062], foreArmL: [-0.3, 0, 0], foreArmR: [-0.38, 0, 0],
    thighL: [-0.1, 0, 0.045], thighR: [0.015, 0, -0.05], shinL: [0.125, 0, 0], shinR: [0.09, 0, 0],
    footL: [-0.025, 0.09, 0], footR: [-0.105, -0.12, 0],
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

// One foot rolls from heel to toe while the other passes it. The stance foot
// moves back by the distance travelled, independent of frame rate and height.
// Solve the two links in the skeleton's rest space (metres before actor scale).
function stridePose(acc, side, phase, stride, drop, run, weight) {
  const cycle = phase - Math.floor(phase);
  const stance = 0.5 - 0.15 * run;
  const planted = cycle < stance;
  const u = planted ? cycle / stance : (cycle - stance) / (1 - stance);
  const reach = stride * stance;
  const z = reach * (planted ? 0.5 - u : ss(0, 1, u) - 0.5);
  const lift = planted ? 0 : Math.sin(u * Math.PI) * (0.118 + run * 0.19);
  const y = 0.835 - drop - lift;
  const knee = Math.acos(clamp((y*y + z*z - 0.42**2 - 0.415**2) / (2 * 0.42 * 0.415), -1, 1));
  const hip = -Math.atan2(z, y) - Math.atan2(0.415 * Math.sin(knee), 0.42 + 0.415 * Math.cos(knee));
  const toe = planted ? 0 : Math.sin(Math.PI * u) * (0.34 - 0.54 * u + run * 0.28);
  const thigh = acc['thigh' + side], shin = acc['shin' + side], foot = acc['foot' + side];
  thigh[0] = lerp(thigh[0], hip, weight);
  shin[0] = lerp(shin[0], knee, weight);
  foot[0] = lerp(foot[0], toe - hip - knee, weight);
}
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
    this.neckYaw = 0; this.torsoYaw = 0;
    this.lastYaw = 0;
    this.talking = 0;
    this.wasTalking = false;
    this.speech = 0;
    this.lineTime = 0;
    this.mouth = 0;
    this.blinkIn = 1 + Math.random() * 3;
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
    this.travelled = 0;
    this.fallSide = 1;
  }

  attach(kind, hand = 'R') {
    const p = makeProp(kind);
    const bone = this.bones['hand' + hand];
    // hand-local placement: the grip sits in the palm
    if (kind === 'shield') { this.bones.foreArmL.add(p); p.position.set(0.035, -0.12, 0.045); }
    else if (kind === 'ji') { bone.add(p); p.position.set(0.02, -0.075, 0); p.userData.upright = true; p.userData.twoHanded = true; }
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
    this.lastYaw = yaw;
    this.lean = 0;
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
    this.travelled = moved.length();
    const inst = dt > 0 ? this.travelled / dt : 0;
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

    // A turn starts in the gaze. The chest catches up as the body settles.
    // Unwrap the measured rotation without altering the actor's world motion.
    const delta = this.yaw - this.lastYaw;
    this.lastYaw = this.yaw;
    const turn = dt > 0 ? Math.atan2(Math.sin(delta), Math.cos(delta)) / dt : 0;
    this.lean = damp(this.lean, clamp(turn / 4, -1, 1), 9, dt);
    const free = (1 - this.actionW) * (1 - this.fall);
    const turning = this.lean * free * standW;
    // gait
    const sp = this.speed;
    const planted = a && ['bash', 'thrust', 'sweep', 'stagger', 'hit'].includes(a.name) ? this.actionW : 0;
    const moveW = ss(0.15, 0.6, sp) * (1 - this.sitW) * (1 - planted) * (1 - this.fall);
    // An off-centre stance lets the character rest on one leg. Ease it out
    // before stepping so the planted foot follows the travel cycle.
    const brace = (this.base === 'guard' || a?.name === 'levelJi') ? standW * (1 - moveW) * (1 - planted) : 0;
    if (brace > 0) {
      blendInto(acc, {
        root: { y: -0.034 }, thighL: [-0.27, 0, 0.13], thighR: [0.03, 0, -0.14],
        shinL: [0.27, 0, 0], shinR: [0.22, 0, 0],
        footL: [0, 0.1, -0.13], footR: [-0.25, -0.26, 0.14],
      }, brace);
    }
    if (moveW > 0) {
      const run = ss(2.0, 3.8, sp);
      const stride = lerp(1.32, 2.04, run);
      this.phase += (this.travelled / (stride * this.body.scale)) * Math.PI * 2 * (this.backward ? -1 : 1);
      const ph = this.phase;
      const s = Math.cos(ph);
      const drop = 0.021 + 0.053 * s * s + run * 0.022;
      const step = ph / (2 * Math.PI);
      // The crouch pose has already lowered the hips. Keep stepping from that height.
      const legDrop = drop - acc.root.y;
      stridePose(acc, 'L', step, stride, legDrop, run, moveW);
      stridePose(acc, 'R', step + 0.5, stride, legDrop, run, moveW);
      const lead = Math.cos(ph + .32), trail = Math.cos(ph - .52);
      const g = {
        root: { y: -drop * moveW, rz: Math.sin(ph) * 0.023 * moveW },
        spine: [run * .16 * moveW, s * .066 * moveW, 0],
        chest: [(run * .045 + .012 * Math.sin(2*ph-.4)) * moveW, lead * .065 * moveW, -.017*Math.sin(ph-.4)*moveW],
        neck: [-run * .16 * moveW, -.087 * s * moveW, 0],
        head: [-.009 * Math.sin(2*ph-1) * moveW, -.032 * lead * moveW, 0],
        skirt: [0, trail * .05 * moveW, 0],
      };
      // arms swing opposite the legs unless busy
      const armFree = 1 - this.actionW;
      const armBusy = ['holdJi', 'torch', 'behind', 'gong', 'guard', 'levelJi'].includes(this.base) ? 0.25 : 1;
      // The shoulder leads the swing. Elbow and wrist follow after the
      // upper arm has changed direction, especially on a running stride.
      const arms = moveW * armFree * armBusy;
      const swing = lerp(.32, .68, run) * arms * Math.cos(ph - .13);
      const bend = (.13 + .71 * run) * arms;
      const release = trail * (.11 + .12 * run) * arms;
      g.shoulderL = [0, .055 * lead * arms, 0];
      g.shoulderR = [0, .055 * lead * arms, 0];
      g.upperArmL = [swing, 0, run * .085 * arms];
      g.upperArmR = [-swing, 0, -run * .085 * arms];
      g.foreArmL = [-bend + release, 0, 0];
      g.foreArmR = [-bend - release, 0, 0];
      g.handL = [-.4 * release, 0, 0];
      g.handR = [.4 * release, 0, 0];
      blendInto(acc, g, 1);
    }
    acc.spine[2] -= turning * (.018 + .08 * moveW);
    acc.chest[1] += .072 * turning;
    acc.head[2] += .035 * turning;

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
      // Knees yield first; the shoulder catches the ground before the body settles.
      const side = this.fallSide;
      const collapse = { root: { y: -0.22, rx: -0.35, rz: side * 0.14 }, thighL: [-0.7, 0, 0.12], thighR: [-0.35, 0, -0.12], shinL: [0.95, 0, 0], shinR: [0.65, 0, 0], spine: [-0.3, 0, side * 0.12], upperArmL: [-0.35, 0, 0.6], upperArmR: [-0.25, 0, -0.65], neck: [0.1, 0, 0] };
      const settled = { ...P.fallen, root: { y: -0.8, rx: -1.4, rz: side * 0.2 }, upperArmL: [0.1, 0, 0.65], upperArmR: [-0.2, 0, -0.5], foreArmL: [-0.5, 0, 0], foreArmR: [-0.8, 0, 0] };
      const fallPose = this.fall < 0.35 ? lerpPose(P.stagger, collapse, ss(0, 0.35, this.fall)) : lerpPose(collapse, settled, ss(0.35, 1, this.fall));
      blendInto(acc, fallPose, this.fall);
    }

    // A short intake followed by a longer release. The shoulders settle
    // after the ribcage, and the head stays comparatively level.
    const rest = (1 - moveW) * free;
    const idle = t + this.idleSeed;
    this.breath += dt * (1.48 + sp * .47 + .13 * Math.sin(idle * .72));
    const breath = this.breath + .26 * Math.sin(this.breath);
    const inhale = Math.sin(breath) * free;
    const settle = Math.sin(breath - .42) * free;
    acc.chest[0] -= .017 * inhale;
    acc.neck[0] += .009 * settle;
    acc.shoulderL[2] += .012 * settle;
    acc.shoulderR[2] -= .011 * Math.sin(breath - .58) * free;

    // Transfer a small amount of weight between planted feet. Correct at
    // the hips and ankles to avoid dragging the feet along with the pelvis.
    const balance = Math.tanh(1.6 * Math.sin(idle * .61) + .38 * Math.sin(idle * 1.42));
    const shift = balance * rest * standW * (this.base === 'stand' ? .019 : .008);
    const angle = shift / .835;
    acc.thighL[2] -= angle; acc.thighR[2] -= angle;
    acc.footL[2] += angle; acc.footR[2] += angle;
    acc.spine[2] += angle * .78;
    acc.chest[1] += Math.sin(idle * .76 + 1.2) * .021 * rest;
    acc.head[2] -= angle * .55;
    if (this.base === 'stand') {
      const slack = rest * standW;
      acc.upperArmL[2] += .041 * slack;
      acc.upperArmR[2] -= .052 * slack;
      acc.foreArmL[0] += (.06 + .028 * Math.sin(idle * .93)) * slack;
      acc.foreArmR[0] -= (.05 + .036 * Math.sin(idle * .84 + .7)) * slack;
      acc.handL[2] -= .075 * slack;
      acc.handR[2] += .094 * slack;
    }

    // Unvoiced dialogue uses small, separated phrases relative to the
    // start of the line. The listener gets a quiet beat between phrases.
    if (this.talking && !this.wasTalking) this.lineTime = 0;
    this.wasTalking = !!this.talking;
    if (this.talking || this.speech > .001) this.lineTime += dt;
    this.speech = damp(this.speech, this.talking, 8, dt);
    this.blinkIn -= dt;
    if (this.blinkIn < -0.17) this.blinkIn = 2 + Math.random() * 3.2;
    const blink = ss(0, 0.065, -this.blinkIn) * (1 - ss(0.07, 0.165, -this.blinkIn));
    const line = this.lineTime;
    const phrase = (line * (1 + .1 * Math.sin(this.idleSeed))) % 3.8;
    const voice = pulse(phrase, .03, .34, 1.34) + pulse(phrase, 1.46, 1.85, 2.52) + pulse(phrase, 2.62, 2.84, 3.4);
    const articulation = .24 + .11 * Math.sin(14 * line + Math.sin(line * 5)) + .07 * Math.sin(21 * line);
    this.mouth = damp(this.mouth, this.talking ? voice * this.speech * articulation : 0, 17, dt);
    this.body.setExpression(blink, this.mouth);
    if (this.body.ribbon) {
      const gust = 0.5 + 0.22 * Math.sin(3.5*t) + 0.15 * Math.sin(6.6*t + 1.4);
      this.body.ribbon[0] = Math.min(1, gust * (1 - 0.78 * G.uInterior.value) + moveW * 0.26);
    }
    const nod = (pulse(line, .08, .4, 1.02) - .38 * pulse(line, 1.1, 1.7, 2.36)) * rest * this.speech;
    acc.neck[0] += .019 * nod;
    acc.head[0] += .032 * nod;
    if (this.base === 'stand') {
      const gesture = rest * standW * this.speech;
      acc.upperArmR[0] -= .11 * pulse(line, .2, .64, 1.65) * gesture;
      acc.foreArmR[0] -= .24 * pulse(line, .32, .82, 1.88) * gesture;
      acc.handR[0] += .09 * pulse(line, .45, .93, 1.99) * gesture;
    }

    // look at
    let wantYaw = .18 * turning, wantPitch = 0;
    if (this.lookAt) {
      const hp = _v.copy(this.pos).add(_w.set(0, (1.65 + acc.root.y) * this.body.scale, 0));
      const dx = this.lookAt.x - hp.x, dz = this.lookAt.z - hp.z, dy = this.lookAt.y - hp.y;
      let rel = Math.atan2(dx, dz) - this.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      // The torso can already be rotated by the current stance.
      wantYaw = clamp(rel - acc.spine[1] - acc.chest[1], -1.1, 1.1);
      wantPitch = clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.6);
      wantPitch -= acc.spine[0] + acc.chest[0];
      wantYaw *= 1 - ss(1.85, 2.25, Math.abs(rel));
    } else {
      const glance = idle % 8.3;
      wantYaw += rest * (.067 * pulse(glance, .2, .76, 2.63) - .048 * pulse(glance, 4.7, 5.46, 6.5));
      wantPitch += rest * .025 * pulse(glance, 4.86, 5.31, 6.12);
    }
    this.headYaw = damp(this.headYaw, wantYaw, 8, dt);
    this.headPitch = damp(this.headPitch, wantPitch, 6, dt);
    this.neckYaw = damp(this.neckYaw, this.headYaw, 10, dt);
    this.torsoYaw = damp(this.torsoYaw, this.neckYaw, 4.5, dt);
    acc.neck[1] += this.neckYaw * .33; acc.head[1] += this.headYaw * .52;
    acc.neck[0] += this.headPitch * 0.4; acc.head[0] += this.headPitch * 0.6;
    acc.chest[1] += this.torsoYaw * .15;

    // apply
    const bones = this.bones;
    for (const n of BONE_NAMES) {
      const r = acc[n];
      _e.set(r[0], r[1], r[2], 'XYZ');
      bones[n].quaternion.setFromEuler(_e);
    }
    const hips = bones.hips;
    hips.position.copy(this.restPos.hips);
    hips.position.x += shift;
    hips.position.y += acc.root.y;
    _e.set(acc.root.rx + acc.hips[0], acc.hips[1], acc.root.rz + acc.hips[2], 'XYZ');
    hips.quaternion.setFromEuler(_e);
    // kneeling: the pelvis sits back over the heels
    hips.position.z -= this.sitW * 0.2;
    if (this.fall > 0) hips.position.z -= this.fall * 0.3;
    // poles held upright: counter-rotate against the hand so the shaft stays plumb
    for (const p of Object.values(this.props)) {
      if (p.userData.shield && this.fall < 0.2) {
        p.parent.updateWorldMatrix(true, false);
        this.bones.handL.updateWorldMatrix(true, false);
        const drive = a?.name === 'bash' ? Math.sin(clamp(a.t / (a.dur || 0.82), 0, 1) * Math.PI) : 0;
        _e.set(0.035 - drive * 0.07, this.yaw - 0.04, -0.04 + drive * 0.03);
        _q2.setFromEuler(_e);
        // Position in world space before transforming back to the forearm. Offsetting
        // in forearm-local z can put the sleeve and fist through the front of a rotated shield.
        _v.set(-0.02, -0.075, 0).applyMatrix4(this.bones.handL.matrixWorld);
        // The rear handle is at (0,-.08,-.085) in shield space. Anchor that exact
        // point to the fist, including when the arm lowers after the fight.
        _w.set(0, 0.08, 0.085).multiplyScalar(this.body.scale).applyQuaternion(_q2);
        _v.add(_w);
        p.position.copy(p.parent.worldToLocal(_v));
        p.parent.getWorldQuaternion(_q).invert();
        p.quaternion.copy(_q).multiply(_q2);
        continue;
      }
      if (p.userData.twoHanded && this.fall < 0.2 && a && ['levelJi', 'thrust', 'sweep'].includes(a.name)) {
        // The shaft is a line through the two actual palm grips. No detached weapon
        // orientation or assumed hand angle is allowed to pull it out of either hand.
        this.bones.handR.updateWorldMatrix(true, false);
        this.bones.handL.updateWorldMatrix(true, false);
        _v.set(0.02, -0.075, 0).applyMatrix4(this.bones.handR.matrixWorld);
        _w.set(-0.02, -0.075, 0).applyMatrix4(this.bones.handL.matrixWorld).sub(_v);
        if (_w.lengthSq() > 0.0001) {
          _w.normalize();
          _q2.setFromUnitVectors(_up, _w);
          p.parent.getWorldQuaternion(_q).invert();
          p.quaternion.copy(_q).multiply(_q2);
        }
        continue;
      }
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
        const u = clamp(k / (a.dur || 0.82), 0, 1);
        const load = { ...P.guard, root: { y: -0.045 }, spine: [0.08, -0.33, 0.02], chest: [-0.04, -0.24, 0], upperArmL: [-0.65, 0.35, 0.22], foreArmL: [-1.7, 0.25, -0.2], thighL: [-0.12, 0, 0.05], thighR: [-0.2, 0, -0.06], shinL: [0.25, 0, 0], shinR: [0.3, 0, 0] };
        const contact = { ...P.guard, root: { y: -0.095, rx: 0.04 }, spine: [0.3, -0.12, 0], chest: [0.12, 0.15, 0], upperArmL: [-1.1, 0.22, 0.12], foreArmL: [-0.72, 0.12, -0.1], thighL: [-0.42, 0, 0.07], shinL: [0.65, 0, 0], footL: [-0.14, 0, 0], thighR: [0.25, 0, -0.06], shinR: [0.16, 0, 0], upperArmR: [-0.15, 0, -0.3], foreArmR: [-1.15, 0, 0.2] };
        const absorb = { ...P.guard, root: { y: -0.07 }, spine: [0.17, -0.2, 0], chest: [-0.05, -0.05, 0], thighL: [-0.25, 0, 0.06], shinL: [0.4, 0, 0], thighR: [0.1, 0, -0.05], shinR: [0.2, 0, 0] };
        if (u < 0.23) return lerpPose(P.guard, load, ss(0, 0.23, u));
        if (u < 0.47) return lerpPose(load, contact, ss(0.23, 0.47, u));
        if (u < 0.66) return lerpPose(contact, absorb, ss(0.47, 0.66, u));
        return lerpPose(absorb, P.guard, ss(0.66, 1, u));
      }
      case 'slash': {
        const u = clamp(k / (a.dur || 0.42), 0, 1);
        const w = u < 0.35 ? u / 0.35 : 1 - (u - 0.35) / 0.65;
        const from = { spine: [0.05, 0.6, 0], chest: [0, 0.3, 0], upperArmR: [-2.3, 0, -0.6], foreArmR: [-0.6, 0, 0], handR: [0.6, 0, 0], upperArmL: P.guard.upperArmL, foreArmL: P.guard.foreArmL };
        const to = { spine: [0.3, -0.6, 0], chest: [0.1, -0.4, 0], upperArmR: [-0.8, -0.8, -0.2], foreArmR: [-0.2, 0, 0], handR: [1.4, 0, 0], upperArmL: [-0.4, 0.2, 0.5], foreArmL: [-1.3, 0, 0], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0], thighR: [0.3, 0, 0] };
        return lerpPose(from, to, u < 0.35 ? 0 : (u - 0.35) / 0.65 * 1.0 + 0 * w);
      }
      case 'thrust': {
        // ji thrust: draw back, then lunge
        const u = clamp(k / (a.dur || 0.9), 0, 1);
        const back = ss(0, 0.5, u) * (1 - ss(0.55, 0.66, u));
        const out = ss(0.55, 0.66, u) * (1 - ss(0.82, 1.0, u));
        const p = lerpPose(P.levelJi, { spine: [0.0, 0.5, 0], upperArmR: [-0.2, 0, -0.35], foreArmR: [-1.5, 0.4, 0.3], upperArmL: [-0.6, -0.4, 0.2] }, back);
        return lerpPose(p, { root: { y: -0.1 }, spine: [0.35, 0.1, 0], upperArmR: [-1.2, 0, -0.2], foreArmR: [-0.4, 0.2, 0.2], handR: [1.5, 0, 0], upperArmL: [-1.3, -0.2, 0.1], foreArmL: [-0.2, 0, 0], thighL: [-0.8, 0, 0.1], shinL: [0.5, 0, 0], thighR: [0.4, 0, 0] }, out);
      }
      case 'sweep': {
        const u = clamp(k / (a.dur || 0.9), 0, 1);
        const sw = Math.sin(ss(0.35, 0.7, u) * Math.PI);
        return lerpPose({ ...P.levelJi, spine: [0.1, 0.9, 0] }, { root: { y: -0.15 }, spine: [0.3, -0.9, 0], chest: [0.1, -0.4, 0], upperArmR: [-1.0, -0.6, -0.6], handR: [1.4, 0, 0], upperArmL: [-0.8, -0.8, 0.4], thighL: [-0.6, 0, 0.1], shinL: [0.6, 0, 0] }, ss(0.3, 0.6, u) * (1 - ss(0.85, 1, u)) + sw * 0);
      }
      case 'stagger': {
        const u = clamp(k / (a.dur || 0.78), 0, 1);
        const catchStep = { ...P.stagger, root: { y: -0.07, rz: 0.04 }, spine: [-0.18, 0.12, 0.06], thighL: [0.35, 0, 0.1], thighR: [-0.4, 0, -0.1], shinL: [0.35, 0, 0], shinR: [0.65, 0, 0], upperArmL: [-0.3, 0, 0.48], upperArmR: [-0.3, 0, -0.6] };
        if (u < 0.35) return lerpPose(P.stagger, catchStep, ss(0, 0.35, u));
        return lerpPose(catchStep, P.levelJi, ss(0.35, 1, u));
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
