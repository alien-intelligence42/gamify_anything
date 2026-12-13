// Inside the great tent: the feast laid out as the Shiji records it —
//   项王、项伯东向坐；亚父南向坐；沛公北向坐；张良西向侍。
// East-facing is the seat of honour at the west wall; Liu Bang sits on the south side facing north.
import * as THREE from 'three';
import { rod, box, merge, sheet } from './geo.js';
import { motif, standard } from './brocade.js';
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

export function buildHall(M) {
  const root = new THREE.Group();
  root.name = 'hall';
  const fires = [];
  const colliders = [];
  const lac = [], lacR = [], bronze = [], mats = [], food = [], wood = [];
  const props = {};
  const gold = [], silk = [], dark = [], red = [];
  const lathe = (x, y, z, profile, segments = 12) => {
    const geo = new THREE.LatheGeometry(profile.map(([radius, h]) => new THREE.Vector2(radius, h)), segments);
    return geo.translate(x, y, z);
  };

  const table = (x, z, yaw, w = 1.5) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const T = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const top = new THREE.BoxGeometry(w, 0.06, 0.62);
    top.rotateY(yaw); const [tx, tz] = T(0, 0); top.translate(tx, FLOOR + 0.32, tz);
    lac.push(top);
    const inset = new THREE.BoxGeometry(w - 0.12, 0.012, 0.5);
    inset.rotateY(yaw); inset.translate(tx, FLOOR + 0.356, tz);
    lacR.push(inset);
    gold.push(box(w + 0.006, 0.014, 0.626, tx, FLOOR + 0.326, tz, yaw));
    lacR.push(box(w - 0.17, 0.066, 0.465, tx, FLOOR + 0.26, tz, yaw));
    for (const [lx, lz] of [[-w / 2 + 0.08, -0.24], [w / 2 - 0.08, -0.24], [-w / 2 + 0.08, 0.24], [w / 2 - 0.08, 0.24]]) {
      const [px, pz] = T(lx, lz);
      lac.push(rod([px, FLOOR, pz], [px, FLOOR + 0.3, pz], 0.025, 0.03, 5));
      gold.push(box(0.063, 0.03, 0.064, px, FLOOR + 0.21, pz, yaw));
    }
    colliders.push({ type: 'box', x: tx, z: tz, hw: Math.abs(c) * w / 2 + Math.abs(s) * 0.31, hd: Math.abs(s) * w / 2 + Math.abs(c) * 0.31, low: true });
    // vessels: a lidded ding, two eared cups, a stemmed dou with meat
    const [dx, dz] = T(-0.45, 0.02);
    bronze.push(lathe(dx, FLOOR + 0.42, dz, [[0, 0], [0.12, 0.01], [0.16, 0.08], [0.15, 0.16], [0.13, 0.17]], 14));
    bronze.push(lathe(dx, FLOOR + 0.59, dz, [[0.144, 0], [0.127, 0.028], [0.024, 0.063], [0.031, 0.085], [0, 0.089]], 14));
    gold.push(lathe(dx, FLOOR + 0.57, dz, [[0.151, 0], [0.153, 0.018], [0.138, 0.022]], 14));
    for (const side of [-1, 1]) {
      const [xx, zz] = T(-0.45 + side * 0.147, 0.02);
      const lug = new THREE.TorusGeometry(0.043, 0.009, 5, 10);
      lug.rotateY(yaw + Math.PI / 2); lug.translate(xx, FLOOR + 0.601, zz); bronze.push(lug);
    }
    for (let k = 0; k < 3; k++) { const a = k * 2.09; bronze.push(rod([dx + Math.cos(a) * 0.1, FLOOR + 0.35, dz + Math.sin(a) * 0.1], [dx + Math.cos(a) * 0.11, FLOOR + 0.44, dz + Math.sin(a) * 0.11], 0.012, 0.012, 4)); }
    for (const lx of [0.15, 0.45]) {
      const [cx, cz] = T(lx, 0.12);
      const cup = lathe(0, 0, 0, [[0.04, 0], [0.065, 0.022], [0.071, 0.05], [0.066, 0.05], [0.057, 0.025], [0, 0.012]]);
      cup.scale(1.36, 1, 0.88).rotateY(yaw).translate(cx, FLOOR + 0.36, cz); lacR.push(cup);
      for (const side of [-1, 1]) {
        const [xx, zz] = T(lx, 0.12 + side * 0.055);
        const ear = new THREE.SphereGeometry(0.043, 8, 4);
        ear.scale(1, 0.16, 0.46).rotateY(yaw).translate(xx, FLOOR + 0.407, zz); gold.push(ear);
      }
    }
    const [mx, mz] = T(0.1, -0.12);
    lac.push(lathe(mx, FLOOR + 0.35, mz, [[0.07, 0], [0.025, 0.02], [0.02, 0.1], [0.11, 0.13], [0.12, 0.15]], 14));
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

  // Adjacent strips share one plane, between the straw mats and the foot shadows.
  const runner = (z0, z1, i = 0, count = 1) => sheet((u, v, p) => {
    p.set(GT.x - 7.9 + (i + u) * 20.2 / count, FLOOR + 0.007, z0 + v * (z1 - z0));
  }, 1, 1);
  dark.push(runner(-1.62, 1.62));
  for (const side of [-1, 1]) {
    red.push(runner(1.62 * side, 1.7 * side), runner(2 * side, 2.08 * side));
    for (let i = 0; i < 6; i++) silk.push(motif(runner(1.7 * side, 2 * side, i, 6), 'band'));
  }

  // Hinged lacquer panels. Rotate each wing about the centre panel's edge.
  for (let k = -1; k <= 1; k++) {
    const yaw = k * 0.32;
    const x = GT.x - 12.6 + Math.abs(Math.sin(yaw)), z = k * (1 + Math.cos(yaw));
    const at = (geo) => geo.rotateY(yaw).translate(x, FLOOR + 1.29, z);
    dark.push(at(box(0.085, 2.4, 2)));
    const panel = new THREE.PlaneGeometry(2, 2.36).rotateY(Math.PI / 2).translate(0.046, 0, 0);
    const uv = panel.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + 1 - k) / 3);
    silk.push(at(motif(panel, 'screen')));
    for (const s of [-1, 1]) {
      lacR.push(at(box(0.14, 2.54, 0.056, 0, 0, s * 0.965)));
      gold.push(at(box(0.15, 0.029, 2, 0, s * 1.18, 0)));
      for (const h of [-1.12, 0, 1.12]) gold.push(at(box(0.16, 0.075, 0.069, 0, h, s * 0.965)));
    }
  }
  colliders.push({ type: 'box', x: GT.x - 12.6, z: 0, hw: 0.4, hd: 3.2 });
  // the dais under Xiang Yu and Xiang Bo
  wood.push(box(2.4, 0.12, 5.4, GT.x - 10.7, FLOOR + 0.06, 0.15));
  dark.push(box(0.04, 0.115, 5.4, GT.x - 9.49, FLOOR + 0.058, 0.15));
  gold.push(box(0.052, 0.016, 5.41, GT.x - 9.49, FLOOR + 0.097, 0.15));

  // standing lamps (bronze, a figure holding up the dish)
  const lamps = [[GT.x - 11.8, -3.6], [GT.x - 11.8, 3.9], [GT.x - 4.5, -7.6], [GT.x - 4.5, 7.6], [GT.x + 2.5, -7.6], [GT.x + 2.5, 7.6], [GT.x + 8.5, -3.4], [GT.x + 8.5, 3.4]];
  for (const [x, z] of lamps) {
    bronze.push(lathe(x, FLOOR, z, [[0.2, 0], [0.18, 0.04], [0.05, 0.1], [0.03, 1.1], [0.05, 1.2], [0.16, 1.25], [0.18, 1.3], [0.12, 1.3]]));
    gold.push(lathe(x, FLOOR + 1.28, z, [[0.18, 0], [0.182, 0.026], [0.12, 0.026]]));
    fires.push({ pos: new THREE.Vector3(x, FLOOR + 1.36, z), size: 0.12, kind: 'lamp' });
    colliders.push({ type: 'circle', x, z, r: 0.25 });
  }
  // two braziers near the door
  for (const s of [-1, 1]) {
    const x = GT.x + 9.5, z = s * 6.2;
    bronze.push(lathe(x, FLOOR + 0.5, z, [[0.1, 0], [0.45, 0.1], [0.6, 0.35], [0.62, 0.4], [0.57, 0.4]], 18));
    for (let k = 0; k < 3; k++) { const a = k * 2.09 + 0.5; bronze.push(rod([x + Math.cos(a) * 0.5, FLOOR, z + Math.sin(a) * 0.5], [x + Math.cos(a) * 0.35, FLOOR + 0.55, z + Math.sin(a) * 0.35], 0.04, 0.035, 5)); }
    fires.push({ pos: new THREE.Vector3(x, FLOOR + 0.82, z), size: 0.6, kind: 'brazier', inside: true });
    colliders.push({ type: 'circle', x, z, r: 0.75 });
  }
  // Standards and two racks of graduated bronze bells on the rear wall.
  for (const s of [-1, 1]) {
    const x = GT.x - 12.38, z = s * 4.13;
    wood.push(rod([x, FLOOR, z], [x, 5.76, z], 0.065, 0.048, 8));
    red.push(box(0.126, 0.11, 1.67, x, 5.35, z));
    silk.push(standard(x + 0.09, 5.34, z, 1.46, 3.12, s));
    const bx = GT.x - 13.76, bz = 6.5 * s;
    dark.push(box(0.25, 0.21, 4.27, bx, 2.35, bz));
    red.push(box(0.19, 0.12, 4.48, bx, 2.52, bz));
    for (const off of [-1.93, 1.93]) {
      red.push(rod([bx, FLOOR, bz + off], [bx, 2.67, bz + off], 0.11, 0.09, 8));
      for (const y of [0.45, 2.12, 2.65]) gold.push(rod([bx, y, bz + off], [bx, y + 0.09, bz + off], 0.128, 0.128, 8, true));
    }
    for (let i = 0; i < 7; i++) {
      const zz = bz + (i - 3) * 0.51 * s, size = 1 - 0.066 * i;
      const bell = lathe(0, 0, 0, [[0.236, -0.95], [0.2, -0.82], [0.17, -0.33], [0.08, -0.24], [0.034, -0.2], [0.034, 0]]);
      bronze.push(bell.scale(size * 0.8, size, size).translate(bx, 2.26, zz));
      const rim = lathe(0, 0, 0, [[0.239, -0.95], [0.233, -0.9]]);
      gold.push(rim.scale(size * 0.8, size, size).translate(bx, 2.26, zz));
    }
  }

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
  add(dark, M.blueBlack);
  add(red, M.vermilion);
  add(silk, M.brocade, false);
  add(gold, M.gilt, false);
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
