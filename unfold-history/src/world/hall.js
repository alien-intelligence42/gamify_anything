// Inside the great tent: the feast laid out as the Shiji records it —
//   项王、项伯东向坐；亚父南向坐；沛公北向坐；张良西向侍。
// East-facing is the seat of honour at the west wall; Liu Bang sits on the south side facing north.
import * as THREE from 'three';
import { rod, box, merge, rng } from './geo.js';
import { GREAT_TENT as GT } from './layout.js';

const FLOOR = 0.16;
export const HALL_FLOOR = FLOOR;

// world positions + facing (yaw: direction the person faces, radians, 0 = +z)
const yawTo = (dx, dz) => Math.atan2(dx, dz);
export const SEATS = {
  xiangyu: { x: GT.x - 10.5, z: -1.4, yaw: yawTo(1, 0) },
  xiangbo: { x: GT.x - 10.5, z: 1.7, yaw: yawTo(1, 0) },
  fanzeng: { x: GT.x - 2, z: -5.6, yaw: yawTo(0, 1) },
  liubang: { x: GT.x - 2, z: 5.6, yaw: yawTo(0, -1) },
  zhangliang: { x: GT.x + 6.5, z: 0.6, yaw: yawTo(-1, 0) },
};
export const DANCE = { x: GT.x - 3.5, z: 0 };
export const HALL_DOOR = { x: GT.x + GT.w / 2, z: 0 };

function lacquerScreenTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = '#0a0706'; g.fillRect(0, 0, 1024, 384);
  // red cloud scrolls (云气纹), painted freehand
  const r = rng(9);
  g.strokeStyle = '#7a1c10'; g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = r() * 1024, y = 40 + r() * 300, s = 20 + r() * 50;
    g.lineWidth = 3 + r() * 5;
    g.beginPath();
    for (let k = 0; k < 40; k++) {
      const a = k * 0.32, rr = s * (1 - k / 46);
      const px = x + Math.cos(a) * rr + k * 3, py = y + Math.sin(a) * rr * 0.6;
      k ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.stroke();
  }
  g.strokeStyle = '#a3842f'; g.lineWidth = 6;
  g.strokeRect(10, 10, 1004, 364);
  for (const x of [341, 682]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 384); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildHall(M) {
  const root = new THREE.Group();
  root.name = 'hall';
  const fires = [];
  const colliders = [];
  const lac = [], lacR = [], bronze = [], mats = [], food = [], wood = [];
  const props = {};

  const table = (x, z, yaw, w = 1.5) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const T = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const top = new THREE.BoxGeometry(w, 0.06, 0.62);
    top.rotateY(yaw); const [tx, tz] = T(0, 0); top.translate(tx, FLOOR + 0.32, tz);
    lac.push(top);
    const inset = new THREE.BoxGeometry(w - 0.12, 0.012, 0.5);
    inset.rotateY(yaw); inset.translate(tx, FLOOR + 0.356, tz);
    lacR.push(inset);
    for (const [lx, lz] of [[-w / 2 + 0.08, -0.24], [w / 2 - 0.08, -0.24], [-w / 2 + 0.08, 0.24], [w / 2 - 0.08, 0.24]]) {
      const [px, pz] = T(lx, lz);
      lac.push(rod([px, FLOOR, pz], [px, FLOOR + 0.3, pz], 0.025, 0.03, 5));
    }
    colliders.push({ type: 'box', x: tx, z: tz, hw: Math.abs(c) * w / 2 + Math.abs(s) * 0.31, hd: Math.abs(s) * w / 2 + Math.abs(c) * 0.31, low: true });
    // vessels: a lidded ding, two eared cups, a stemmed dou with meat
    const [dx, dz] = T(-0.45, 0.02);
    const ding = new THREE.LatheGeometry([[0, 0], [0.12, 0.01], [0.16, 0.08], [0.15, 0.16], [0.13, 0.17]].map(([a, b]) => new THREE.Vector2(a, b)), 14);
    ding.translate(dx, FLOOR + 0.42, dz); bronze.push(ding);
    for (let k = 0; k < 3; k++) { const a = k * 2.09; bronze.push(rod([dx + Math.cos(a) * 0.1, FLOOR + 0.35, dz + Math.sin(a) * 0.1], [dx + Math.cos(a) * 0.11, FLOOR + 0.44, dz + Math.sin(a) * 0.11], 0.012, 0.012, 4)); }
    for (const lx of [0.15, 0.45]) {
      const [cx, cz] = T(lx, 0.12);
      const cup = new THREE.SphereGeometry(0.07, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
      cup.scale(1.3, 0.5, 0.8); cup.rotateY(yaw); cup.translate(cx, FLOOR + 0.39, cz);
      lacR.push(cup);
    }
    const [mx, mz] = T(0.1, -0.12);
    const dou = new THREE.LatheGeometry([[0.07, 0], [0.025, 0.02], [0.02, 0.1], [0.11, 0.13], [0.12, 0.15]].map(([a, b]) => new THREE.Vector2(a, b)), 14);
    dou.translate(mx, FLOOR + 0.35, mz); lac.push(dou);
    const meat = new THREE.SphereGeometry(0.08, 8, 6); meat.scale(1.2, 0.6, 1); meat.translate(mx, FLOOR + 0.52, mz);
    food.push(meat);
  };
  const seatMat = (x, z, yaw) => {
    const g = new THREE.PlaneGeometry(1.6, 1.3); g.rotateX(-Math.PI / 2); g.rotateY(yaw); g.translate(x, FLOOR + 0.006, z);
    mats.push(g);
  };
  for (const [key, s] of Object.entries(SEATS)) {
    // the table sits in front of the seat, between the diner and the floor
    const fx = s.x + Math.sin(s.yaw) * 0.85, fz = s.z + Math.cos(s.yaw) * 0.85;
    seatMat(s.x, s.z, s.yaw);
    if (key !== 'zhangliang') table(fx, fz, s.yaw);
  }
  // a broad mat under the whole feast
  const floorMat = new THREE.PlaneGeometry(18, 13); floorMat.rotateX(-Math.PI / 2); floorMat.translate(GT.x - 3, FLOOR + 0.004, 0);
  const floorMesh = new THREE.Mesh(floorMat, M.mat);
  floorMesh.material = M.mat.clone();
  floorMesh.material.map = M.mat.map;
  floorMesh.material.color.setRGB(0.55, 0.5, 0.45);
  floorMesh.receiveShadow = true;
  // repeat texture by scaling uvs
  const fuv = floorMat.attributes.uv; for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * 6, fuv.getY(i) * 4.5);
  root.add(floorMesh);

  // painted screen behind Xiang Yu
  const screenTex = lacquerScreenTexture();
  const screenMat = new THREE.MeshPhysicalMaterial({ map: screenTex, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.5 });
  for (let k = -1; k <= 1; k++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.3, 2.0), screenMat);
    const uv = p.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + k + 1) / 3);
    p.position.set(GT.x - 12.6 + Math.abs(k) * 0.35, FLOOR + 1.2, k * 2.0);
    p.rotation.y = -k * 0.32;
    p.castShadow = p.receiveShadow = true;
    root.add(p);
  }
  colliders.push({ type: 'box', x: GT.x - 12.6, z: 0, hw: 0.4, hd: 3.2 });
  // the dais under Xiang Yu and Xiang Bo
  wood.push(box(2.4, 0.12, 5.4, GT.x - 10.7, FLOOR + 0.06, 0.15));

  // standing lamps (bronze, a figure holding up the dish)
  const lamps = [[GT.x - 11.8, -3.6], [GT.x - 11.8, 3.9], [GT.x - 4.5, -7.6], [GT.x - 4.5, 7.6], [GT.x + 2.5, -7.6], [GT.x + 2.5, 7.6], [GT.x + 8.5, -3.4], [GT.x + 8.5, 3.4]];
  for (const [x, z] of lamps) {
    const stem = new THREE.LatheGeometry([[0.2, 0], [0.18, 0.04], [0.05, 0.1], [0.03, 1.1], [0.05, 1.2], [0.16, 1.25], [0.18, 1.3], [0.12, 1.3]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
    stem.translate(x, FLOOR, z);
    bronze.push(stem);
    fires.push({ pos: new THREE.Vector3(x, FLOOR + 1.36, z), size: 0.12, kind: 'lamp' });
    colliders.push({ type: 'circle', x, z, r: 0.25 });
  }
  // two braziers near the door
  for (const s of [-1, 1]) {
    const x = GT.x + 9.5, z = s * 6.2;
    const bowl = new THREE.LatheGeometry([[0.1, 0], [0.45, 0.1], [0.6, 0.35], [0.62, 0.4], [0.57, 0.4]].map(([a, b]) => new THREE.Vector2(a, b)), 18);
    bowl.translate(x, FLOOR + 0.5, z);
    bronze.push(bowl);
    for (let k = 0; k < 3; k++) { const a = k * 2.09 + 0.5; bronze.push(rod([x + Math.cos(a) * 0.5, FLOOR, z + Math.sin(a) * 0.5], [x + Math.cos(a) * 0.35, FLOOR + 0.55, z + Math.sin(a) * 0.35], 0.04, 0.035, 5)); }
    fires.push({ pos: new THREE.Vector3(x, FLOOR + 0.82, z), size: 0.6, kind: 'brazier', inside: true });
    colliders.push({ type: 'circle', x, z, r: 0.75 });
  }
  // standards flanking the screen
  for (const s of [-1, 1]) wood.push(rod([GT.x - 12.2, FLOOR, s * 3.5], [GT.x - 12.2, 6.2, s * 3.5], 0.05, 0.04, 6));

  const add = (geos, mat, shadow = true) => {
    if (!geos.length) return null;
    const m = new THREE.Mesh(merge(geos), mat);
    m.castShadow = shadow; m.receiveShadow = true;
    root.add(m);
    return m;
  };
  add(lac, M.lacquerBlack);
  add(lacR, M.lacquerRed);
  add(bronze, M.bronzeIn);
  add(mats, M.mat, false);
  add(wood, M.timberIn);
  add(food, new THREE.MeshStandardMaterial({ color: 0x4a2a1a, roughness: 0.5 }));

  // story props, shown when needed
  const jade = new THREE.MeshPhysicalMaterial({ color: 0xcfd8c4, roughness: 0.2, transmission: 0.2, thickness: 0.05, clearcoat: 0.4 });
  const bi = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.045, 10, 24), jade);           // 白璧
  bi.rotation.x = Math.PI / 2;
  const jue = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 8, 20, Math.PI * 1.8), jade); // 玉玦 (a ring with a gap)
  const dou = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.08, 16, 1, true), jade); // 玉斗
  const zhi = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.16, 16, 1, false), M.lacquerRed); // 卮 a big cup of wine
  const pork = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: 0x7a3a28, roughness: 0.6 }));
  pork.scale.set(1.6, 0.7, 0.9);
  Object.assign(props, { bi, jue, dou, zhi, pork });
  for (const p of Object.values(props)) { p.visible = false; p.castShadow = true; root.add(p); }

  return { root, fires, colliders, props };
}
