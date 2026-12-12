// Soldiers' ridge tents and the great tent of Xiang Yu.
import * as THREE from 'three';
import { sheet, rod, rope, box, merge, instanced, rng } from './geo.js';
import { TENTS, GREAT_TENT as GT } from './layout.js';

// ------------------------------------------------------------------ soldier tent (unit: w 4.4, d 5.6, h 2.7)
function soldierTentParts() {
  const w = 4.4, d = 5.6, h = 2.7, wall = 0.55;
  const canvas = [], wood = [], cord = [];
  const ridgeY = (u) => h - 0.16 * Math.sin(Math.PI * u);
  for (const s of [-1, 1]) {
    // roof panel: eave (v=0) to ridge (v=1), sagging between the end poles and across the slope
    canvas.push(sheet((u, v, t) => {
      const z = (u - 0.5) * d;
      const yr = ridgeY(u);
      const x = s * (w / 2) * (1 - v);
      const sagAcross = 0.09 * Math.sin(Math.PI * v) * (0.4 + 0.6 * Math.sin(Math.PI * u));
      const y = wall + (yr - wall) * v - sagAcross;
      t.set(x, y, z);
    }, 14, 8, d / 2, Math.hypot(w / 2, h - wall) / 2));
    // side wall, slightly flared at the hem
    canvas.push(sheet((u, v, t) => {
      const z = (u - 0.5) * d;
      t.set(s * (w / 2 + 0.06 * (1 - v)) + s * 0.03 * Math.sin(u * 40), wall * v, z);
    }, 14, 2, d / 2, wall / 2));
  }
  // end walls: back closed; front has a door with the flaps tied back
  for (const e of [-1, 1]) {
    const z = e * d / 2;
    const front = e > 0;
    canvas.push(sheet((u, v, t) => {
      // u across (-1..1), v up (0..1): a gable outline
      const x = (u - 0.5) * w;
      const top = wall + (h - wall) * (1 - Math.abs(u - 0.5) * 2);
      let y = top * v;
      t.set(x, y, z + e * 0.02 * Math.sin(Math.PI * v));
    }, 12, 6, w / 2, h / 2));
    if (front) {
      // tied-back flaps (rolled canvas) either side of the door
      for (const s of [-1, 1]) wood.push(rod([s * 0.75, 0.05, z + 0.05], [s * 0.2, h - 0.25, z + 0.05], 0.09, 0.05, 6));
    }
    wood.push(rod([0, 0, z], [0, h + 0.25, z], 0.05, 0.04, 6));
    // guy rope from pole top to stake
    cord.push(rope([0, h + 0.2, z], [0, 0, z + e * 2.2], 0.05, 0.012, 6));
    wood.push(rod([0, -0.1, z + e * 2.2], [0, 0.25, z + e * 2.1], 0.03, 0.02, 4));
  }
  // ridge pole
  wood.push(rod([0, h - 0.02, -d / 2 - 0.15], [0, h - 0.02, d / 2 + 0.15], 0.045, 0.045, 6));
  // eave guy ropes and stakes
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const z = (k - 1) * (d / 2.6);
    cord.push(rope([s * (w / 2), wall + 0.02, z], [s * (w / 2 + 1.1), 0.05, z], 0.03, 0.01, 5));
    wood.push(rod([s * (w / 2 + 1.1), -0.1, z], [s * (w / 2 + 1.05), 0.22, z], 0.025, 0.018, 4));
  }
  return { canvas: merge(canvas), wood: merge(wood), cord: merge(cord) };
}

// the dark inside of a tent seen through the door
function doorShadowGeo() {
  const g = new THREE.PlaneGeometry(1.5, 2.1);
  g.translate(0, 1.05, 2.78);
  return g;
}

export function buildSoldierTents(M) {
  const parts = soldierTentParts();
  const r = rng(11);
  const tf = TENTS.map((t) => ({ x: t.x, z: t.z, ry: t.rot, sx: t.w / 4.4, sy: t.h / 2.7, sz: t.d / 5.6 }));
  const colors = TENTS.map((t) => {
    const k = 0.78 + r() * 0.3;
    const warm = r();
    return new THREE.Color(k * (1 + warm * 0.08), k, k * (1 - warm * 0.1));
  });
  const g = new THREE.Group();
  g.add(instanced(parts.canvas, M.canvas, tf, { colors }));
  g.add(instanced(parts.wood, M.timber, tf));
  g.add(instanced(parts.cord, M.rope, tf, { shadow: false }));
  const dark = new THREE.MeshBasicMaterial({ color: 0x050403 });
  g.add(instanced(doorShadowGeo(), dark, tf, { shadow: false, receive: false }));
  g.name = 'soldier-tents';
  return g;
}

// ------------------------------------------------------------------ the great tent
// Gabled hall, ridge along x, door in the east gable (+x). Local origin at its centre.
export function buildGreatTent(M) {
  const { w, d, ridge, eave, door } = GT;
  const g = new THREE.Group();
  g.position.set(GT.x, 0, GT.z);
  g.name = 'great-tent';
  const outer = [], inner = [], wood = [], lacq = [], cord = [], trim = [];
  const hx = w / 2, hz = d / 2;

  // roof: two slopes, ridge sagging between the posts, scalloped valance at the eave
  for (const s of [-1, 1]) {
    outer.push(sheet((u, v, t) => {
      const x = (u - 0.5) * (w + 1.2);
      const sagX = 0.25 * Math.abs(Math.sin(Math.PI * u * 3));
      const yr = ridge - sagX;
      const z = s * (hz + 0.6) * (1 - v);
      const y = (eave - 0.15) + (yr - eave + 0.15) * v - 0.18 * Math.sin(Math.PI * v);
      t.set(x, y, z);
    }, 36, 12, (w + 1.2) / 2, Math.hypot(hz, ridge - eave) / 2));
    // valance with scallops
    trim.push(sheet((u, v, t) => {
      const x = (u - 0.5) * (w + 1.2);
      const scal = 0.12 * Math.abs(Math.sin(u * Math.PI * 22));
      t.set(x, eave - 0.15 - (0.55 - scal) * v, s * (hz + 0.62));
    }, 66, 1, (w + 1.2) / 2, 0.3));
  }
  // side walls (north and south), slightly bellied by the wind
  for (const s of [-1, 1]) {
    outer.push(sheet((u, v, t) => {
      const x = (u - 0.5) * w;
      t.set(x, eave * v, s * (hz + 0.08 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u * 4) ** 2));
    }, 40, 4, w / 2, eave / 2));
  }
  // gable ends
  const gable = (e, openings) => {
    const x = e * hx;
    // wall panels between posts; openings: list of [z0, z1, y0, y1] cut out
    const N = 84, cols = [];
    for (let i = 0; i < N; i++) {
      const z0 = -hz + (i / N) * d, z1 = -hz + ((i + 1) / N) * d;
      const zc = (z0 + z1) / 2;
      const topAt = (z) => eave + (ridge - eave) * (1 - Math.abs(z) / hz);
      let cuts = openings.filter(([a, b]) => zc > a && zc < b);
      const roofEdge = Math.min(topAt(z0), topAt(z1));
      let ys = [[0, roofEdge]];
      for (const [, , y0, y1] of cuts) ys = ys.flatMap(([a, b]) => [[a, Math.min(b, y0)], [Math.max(a, y1), b]].filter(([p, q]) => q - p > 0.01));
      for (const [y0, y1] of ys) {
        cols.push(sheet((u, v, t) => {
          const z = z0 + (z1 - z0) * u;
          const top = Math.abs(y1 - roofEdge) < 0.0001 ? topAt(z) : Math.min(y1, topAt(z));
          t.set(x + e * 0.03 * Math.sin(Math.PI * v), y0 + (top - y0) * v, z);
        }, 1, 4, (z1 - z0) / 2, (y1 - y0) / 2));
      }
    }
    return cols;
  };
  // east: the door; west: high slits under the eaves let the low sun in
  outer.push(...gable(1, [[-door / 2, door / 2, 0, eave + 0.6]]));
  outer.push(...gable(-1, [
    [-6.7, -6.45, 2.8, 4.9], [-2.55, -2.3, 3.8, 6.4], [2.3, 2.55, 3.8, 6.4], [6.45, 6.7, 2.8, 4.9],
  ]));

  // posts: lacquered red; two rows plus the ridge posts inside each gable
  const posts = [];
  for (const x of [-8, 0, 8]) for (const z of [-7.2, 7.2]) posts.push([x, z, eave + (ridge - eave) * (1 - 7.2 / hz) - 0.1]);
  posts.push([-hx + 0.6, 0, ridge - 0.25], [hx - 0.6, 0, ridge - 0.25]);
  for (const [x, z, top] of posts) {
    lacq.push(rod([x, 0, z], [x, top, z], 0.17, 0.15, 12));
    lacq.push(box(0.5, 0.18, 0.5, x, 0.09, z)); // plinth
  }
  // beams
  wood.push(rod([-hx, ridge - 0.25, 0], [hx, ridge - 0.25, 0], 0.16, 0.16, 8));
  for (const x of [-8, 0, 8]) wood.push(rod([x, eave + 1.9, -7.2], [x, eave + 1.9, 7.2], 0.12, 0.12, 6));
  for (const z of [-7.2, 7.2]) wood.push(rod([-hx + 0.3, eave + 1.9, z], [hx - 0.3, eave + 1.9, z], 0.12, 0.12, 6));
  // wall posts round the edge
  for (let i = 0; i <= 8; i++) {
    const x = -hx + (i / 8) * w;
    for (const s of [-1, 1]) wood.push(rod([x, 0, s * (hz - 0.1)], [x, eave, s * (hz - 0.1)], 0.08, 0.07, 6));
  }

  // awning over the door, on two poles with guys
  const aw = 9, ad = 4.5;
  outer.push(sheet((u, v, t) => {
    const z = (u - 0.5) * aw;
    const x = hx + ad * v;
    const y = eave + 0.5 - 0.9 * v - 0.18 * Math.sin(Math.PI * u) * v;
    t.set(x, y, z);
  }, 12, 6, aw / 2, ad / 2));
  trim.push(sheet((u, v, t) => {
    const z = (u - 0.5) * aw;
    const scal = 0.1 * Math.abs(Math.sin(u * Math.PI * 9));
    t.set(hx + ad, eave - 0.4 - (0.45 - scal) * v, z);
  }, 36, 1, aw / 2, 0.3));
  for (const s of [-1, 1]) {
    lacq.push(rod([hx + ad, 0, s * aw / 2], [hx + ad, eave - 0.35, s * aw / 2], 0.1, 0.09, 10));
    cord.push(rope([hx + ad, eave - 0.4, s * aw / 2], [hx + ad + 2.6, 0, s * (aw / 2 + 1.2)], 0.06, 0.015));
  }
  // guy ropes along the sides
  for (let i = 0; i <= 6; i++) {
    const x = -hx + 1 + (i / 6) * (w - 2);
    for (const s of [-1, 1]) {
      cord.push(rope([x, eave - 0.1, s * (hz + 0.6)], [x, 0.05, s * (hz + 3.2)], 0.08, 0.016));
      wood.push(rod([x, -0.1, s * (hz + 3.2)], [x, 0.3, s * (hz + 3.15)], 0.04, 0.03, 5));
    }
  }

  // floor: a plank platform inside, raised a hand's breadth
  wood.push(box(w - 0.4, 0.16, d - 0.4, 0, 0.08, 0));

  const outerMesh = new THREE.Mesh(merge(outer), M.darkcloth);
  const trimMat = M.lacquerRedOut;
  const meshes = [
    outerMesh,
    new THREE.Mesh(merge(trim), M.trimCloth ?? trimMat),
    new THREE.Mesh(merge(wood), M.timberIn),
    new THREE.Mesh(merge(lacq), M.lacquerRed),
    new THREE.Mesh(merge(cord), M.rope),
  ];
  meshes.forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });
  g.userData.inner = inner;
  return g;
}

// colliders for the great tent walls (world space), leaving the door open
export function greatTentColliders() {
  const { x, z, w, d, door } = GT;
  const hx = w / 2, hz = d / 2, t = 0.3;
  const c = [
    { type: 'box', x, z: z - hz, hw: hx, hd: t },
    { type: 'box', x, z: z + hz, hw: hx, hd: t },
    { type: 'box', x: x - hx, z, hw: t, hd: hz },
    { type: 'box', x: x + hx, z: z - (hz + door / 2) / 2, hw: t, hd: (hz - door / 2) / 2 },
    { type: 'box', x: x + hx, z: z + (hz + door / 2) / 2, hw: t, hd: (hz - door / 2) / 2 },
  ];
  for (const px of [-8, 0, 8]) for (const pz of [-7.2, 7.2]) c.push({ type: 'circle', x: x + px, z: z + pz, r: 0.35 });
  for (const s of [-1, 1]) c.push({ type: 'circle', x: x + hx + 4.5, z: z + s * 4.5, r: 0.25 });
  return c;
}
