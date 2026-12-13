// Soldiers' ridge tents and the great tent of Xiang Yu.
import * as THREE from 'three';
import { sheet, rod, rope, box, merge, instanced, rng } from './geo.js';
import { TENTS, GREAT_TENT as GT } from './layout.js';
import { motif } from './brocade.js';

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
  const silk = [], red = [], gilt = [], dark = [];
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

  // The east ridge rests on a lintel and jambs, leaving the centre of the door clear.
  const posts = [];
  for (const x of [-8, 0, 8]) for (const z of [-7.2, 7.2]) posts.push([x, z, eave + (ridge - eave) * (1 - 7.2 / hz) - 0.1]);
  posts.push([-hx + 0.6, 0, ridge - 0.25]);
  wood.push(box(0.28, 0.25, door + 0.9, hx - 0.3, 4.14, 0));
  for (const s of [-1, 1]) {
    posts.push([hx - 0.3, s * (door / 2 + 0.18), 4.28]);
    wood.push(rod([hx - 0.3, 4.19, s * (door / 2 + 0.18)], [hx - 0.3, ridge - 0.32, 0], 0.12, 0.11, 8));
  }
  for (const [x, z, top] of posts) {
    lacq.push(rod([x, 0, z], [x, top, z], 0.17, 0.15, 12));
    lacq.push(box(0.5, 0.18, 0.5, x, 0.09, z)); // plinth
    for (const y of [0.42, top - 0.26]) {
      dark.push(rod([x, y - 0.17, z], [x, y + 0.17, z], 0.205, 0.205, 10));
      for (const h of [y - 0.17, y + 0.14]) gilt.push(rod([x, h, z], [x, h + 0.037, z], 0.21, 0.21, 10, true));
    }
  }
  // beams
  wood.push(rod([-hx, ridge - 0.25, 0], [hx, ridge - 0.25, 0], 0.16, 0.16, 8));
  for (const x of [-8, 0, 8]) for (const z of [-7.2, 7.2]) {
    wood.push(rod([x, 5.3, 0], [x, 4.52, z], 0.12, 0.12, 8));
  }
  for (const z of [-7.2, 7.2]) wood.push(rod([-hx, 4.52, z], [hx, 4.52, z], 0.12, 0.12, 6));
  // Heavy silk loops over the purlins. The embroidered hem follows each
  // curved edge, while smaller folds catch light near the gathering points.
  const swag = (x, y, z, span, sag, alongX = false) => {
    const panel = (from, to) => sheet((u, v, p) => {
      const t = from + (to - from) * v;
      const centre = Math.sin(Math.PI * u);
      const slope = alongX ? 0 : 0.78 * (z < 0 ? 1 - u : u);
      const height = y - slope - sag * (0.55 + 0.45 * centre + 0.46 * t) * centre - t * 0.22;
      const depth = 0.17 * Math.sin(Math.PI * t * 4 + 0.8 * centre) * centre + 0.09 * Math.sin(u * 29) * (1 - centre);
      const offset = (u - 0.5) * span;
      p.set(x + (alongX ? offset : depth), height, z + (alongX ? depth : offset));
    }, 18, from ? 1 : 6);
    red.push(panel(0, 0.78));
    silk.push(motif(panel(0.78, 1), 'band'));
  };
  for (const x of [-8, 0, 8]) {
    for (const s of [-1, 1]) {
      const z = s * 7.2;
      dark.push(box(0.57, 0.25, 0.57, x, 4.5, z));
      wood.push(rod([x, 3.84, z], [x, 4.66, z - s * 1.15], 0.095, 0.12, 6));
      swag(x, 5.26, z * 0.5, 7.2, x === -8 ? 0.88 : 0.72);
      // Tied folds narrow at the gold sash, then pool lightly on the floor.
      red.push(sheet((u, v, p) => {
        const width = 0.39 + (v < 0.4 ? 0.58 : 2.35) * Math.abs(0.4 - v);
        p.set(x + 0.2 + Math.sin(u * 23) * width * 0.1, 0.19 + v * 4.27, z + s * ((u - 0.5) * width + 0.21));
      }, 16, 5));
      gilt.push(rod([x + 0.14, 1.89, z + s * 0.19], [x + 0.14, 2.04, z + s * 0.19], 0.31, 0.31, 10, true));
      gilt.push(rod([x + 0.4, 1.38, z], [x + 0.4, 1.92, z], 0.046, 0.02, 6));
    }
    dark.push(rod([x, 4.75, 0], [x, 5.36, 0], 0.13, 0.16, 8));
    gilt.push(rod([x, 4.54, 0], [x, 4.79, 0], 0.028, 0.15, 8, true));
  }
  for (const s of [-1, 1]) for (const x of [-4, 4]) swag(x, 4.51, s * 7.2, 8, 0.94, true);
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
  silk.push(motif(sheet((u, v, t) => {
    const z = (u - 0.5) * aw;
    const scal = 0.12 * Math.abs(Math.sin(u * Math.PI * 9));
    t.set(hx + ad + 0.06 * Math.sin(57 * u), eave - 0.4 - 0.17 * Math.sin(Math.PI * u) - (0.44 + scal) * (1 - v), z);
  }, 54, 2), 'band'));
  for (const s of [-1, 1]) {
    lacq.push(rod([hx + ad, 0, s * aw / 2], [hx + ad, eave - 0.35, s * aw / 2], 0.1, 0.09, 10));
    // Plain forked tails between the outer standards and the embroidered door.
    dark.push(sheet((u, v, p) => {
      const y = 0.55 + 3.65 * v + (1 - v) * (1 - Math.abs(2 * u - 1)) * 0.7;
      p.set(hx + 0.19 + 0.062 * Math.sin(18 * u + v), y, s * (6.13 + 1.74 * u));
    }, 16, 3));
    for (const dz of [-0.63, 0.63]) red.push(sheet((u, v, p) => {
      p.set(hx + 0.27 + 0.043 * Math.sin(v * 5), 0.78 + 3.42 * v, s * (7 + dz + (u - 0.5) * 0.135));
    }, 1, 5));
    wood.push(rod([hx + 0.15, 4.2, s * 7 - 1.1], [hx + 0.15, 4.2, s * 7 + 1.1], 0.062, 0.062, 8));
    red.push(sheet((u, v, t) => {
      const z = s * (aw / 2 - u * 0.8 * (0.72 + Math.abs(v - 0.46)));
      t.set(hx + ad + 0.055 * Math.sin(19 * u + v * 2), 0.18 + v * 2.76, z);
    }, 16, 6));
    for (const y of [0.46, 2.6]) gilt.push(rod([hx + ad, y, s * aw / 2], [hx + ad, y + 0.08, s * aw / 2], 0.126, 0.126, 10, true));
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
    new THREE.Mesh(merge(silk), M.brocade),
    new THREE.Mesh(merge(red), M.vermilion),
    new THREE.Mesh(merge(dark), M.blueBlack),
    new THREE.Mesh(merge(gilt), M.gilt),
    new THREE.Mesh(merge(trim), M.trimCloth ?? trimMat),
    new THREE.Mesh(merge(wood), M.timberIn),
    new THREE.Mesh(merge(lacq), M.lacquerRed),
    new THREE.Mesh(merge(cord), M.rope),
  ];
  meshes.forEach((m) => { m.castShadow = m.material !== M.gilt; m.receiveShadow = true; g.add(m); });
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
