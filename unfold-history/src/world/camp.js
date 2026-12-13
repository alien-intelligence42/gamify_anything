// The Chu encampment at Hongmen: palisade, gates, towers, the fenced compound round the great
// tent, braziers, banners, the war drum, weapon racks and the clutter of an army in the rain.
import * as THREE from 'three';
import { rod, rope, box, merge, instanced, rng, sheet } from './geo.js';
import { CAMP, EAST_GATE, POSTERN, INNER, TENTS, BRAZIERS, GREAT_TENT } from './layout.js';
import { heightAt } from './terrain.js';
import { G, patchWet } from '../render/hooks.js';
import { motif, standard } from './brocade.js';

export function buildCamp(M) {
  const root = new THREE.Group();
  root.name = 'camp';
  const colliders = [];
  const fires = [];      // { pos: Vector3, size, kind }
  const banners = [];
  const r = rng(5);

  // ---------------------------------------------------------------- palisade
  // sharpened logs, gaps for the east gate and the south postern
  const logGeo = (() => {
    const g = new THREE.CylinderGeometry(0.16, 0.18, 1, 7, 1, true);
    g.translate(0, 0.5, 0);
    const tip = new THREE.ConeGeometry(0.16, 0.45, 7, 1, true);
    tip.translate(0, 1 + 0.225, 0);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * 4);
    return merge([g, tip]);
  })();
  const logs = [];
  const runs = [];
  const addRun = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.floor(len / 0.34);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t + (r() - 0.5) * 0.05, z = z0 + (z1 - z0) * t + (r() - 0.5) * 0.05;
      const h = 3.1 + r() * 0.7;
      logs.push({ x, y: heightAt(x, z) - 0.3, z, sy: h, sx: 0.85 + r() * 0.35, sz: 0.85 + r() * 0.35, ry: r() * 6, rx: (r() - 0.5) * 0.04, rz: (r() - 0.5) * 0.04 });
    }
    runs.push([x0, z0, x1, z1]);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const horiz = Math.abs(z1 - z0) < Math.abs(x1 - x0);
    colliders.push({ type: 'box', x: cx, z: cz, hw: horiz ? len / 2 : 0.3, hd: horiz ? 0.3 : len / 2 });
  };
  const { x0, x1, z0, z1 } = CAMP;
  addRun(x0, z0, x1, z0);                                           // north
  addRun(x0, z1, POSTERN.x - POSTERN.w / 2, z1);                    // south, west of postern
  addRun(POSTERN.x + POSTERN.w / 2, z1, x1, z1);                    // south, east of postern
  addRun(x0, z0, x0, z1);                                           // west
  addRun(x1, z0, x1, EAST_GATE.z - EAST_GATE.w / 2);                // east, north of gate
  addRun(x1, EAST_GATE.z + EAST_GATE.w / 2, x1, z1);                // east, south of gate
  root.add(instanced(logGeo, M.bark, logs));
  // binding rails along the inside
  const rails = [];
  for (const [ax, az, bx, bz] of runs) for (const y of [0.9, 2.3]) {
    const nx = Math.abs(bz - az) > Math.abs(bx - ax) ? (ax < 0 ? 0.25 : -0.25) : 0;
    const nz = nx === 0 ? (az < 0 ? 0.25 : -0.25) : 0;
    rails.push(rod([ax + nx, y, az + nz], [bx + nx, y, bz + nz], 0.06, 0.06, 5));
  }
  const railMesh = new THREE.Mesh(merge(rails), M.timber);
  railMesh.castShadow = railMesh.receiveShadow = true;
  root.add(railMesh);

  // ---------------------------------------------------------------- east gate: two towers and a lintel
  const towerParts = [];
  const towerRoof = [];
  for (const s of [-1, 1]) {
    const tx = x1, tz = EAST_GATE.z + s * (EAST_GATE.w / 2 + 1.4);
    for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) towerParts.push(rod([tx + dx, -0.3, tz + dz], [tx + dx * 0.85, 8.2, tz + dz * 0.85], 0.14, 0.12, 7));
    towerParts.push(box(2.8, 0.18, 2.8, tx, 6.2, tz));
    for (const [dx, dz, w, d] of [[0, -1.35, 2.8, 0.08], [0, 1.35, 2.8, 0.08], [-1.35, 0, 0.08, 2.8], [1.35, 0, 0.08, 2.8]]) towerParts.push(box(w, 1.1, d, tx + dx, 6.85, tz + dz));
    for (const y of [1.6, 3.6]) {
      towerParts.push(rod([tx - 1.1, y, tz - 1.1], [tx + 1.1, y + 1.4, tz + 1.1], 0.06, 0.06, 5));
      towerParts.push(rod([tx + 1.1, y, tz - 1.1], [tx - 1.1, y + 1.4, tz + 1.1], 0.06, 0.06, 5));
    }
    towerRoof.push(sheet((u, v, t) => {
      const a = u * Math.PI * 2, rr = 2.3 * (1 - v);
      t.set(tx + Math.cos(a) * rr, 8.0 + v * 1.5 - 0.15 * Math.sin(Math.PI * v), tz + Math.sin(a) * rr);
    }, 4, 3, 4, 1.5));
    colliders.push({ type: 'box', x: tx, z: tz, hw: 1.3, hd: 1.3 });
    // a lookout with a torch
    fires.push({ pos: new THREE.Vector3(tx - 1.2, 7.6, tz + s * -1.2), size: 0.35, kind: 'torch' });
  }
  towerParts.push(box(0.4, 0.5, EAST_GATE.w + 5, x1, 5.2, EAST_GATE.z));
  const towerMesh = new THREE.Mesh(merge(towerParts), M.timber);
  towerMesh.castShadow = towerMesh.receiveShadow = true;
  root.add(towerMesh);
  const roofMesh = new THREE.Mesh(merge(towerRoof), M.straw);
  roofMesh.castShadow = true;
  root.add(roofMesh);

  // ---------------------------------------------------------------- inner compound fence and its gate (the 军门)
  const fence = [];
  const fenceRun = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(len / 2.4);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      fence.push(rod([x, 0, z], [x, 1.9, z], 0.07, 0.06, 6));
    }
    for (const y of [0.55, 1.15, 1.75]) fence.push(rod([ax, y, az], [bx, y, bz], 0.045, 0.045, 5));
    // woven wattle panels
    fence.push(sheet((u, v, t) => t.set(ax + (bx - ax) * u, 0.1 + 1.6 * v, az + (bz - az) * u + 0.03 * Math.sin(u * len * 9)), Math.ceil(len * 2), 2, len / 1.5, 1));
    const horiz = Math.abs(bz - az) < Math.abs(bx - ax);
    colliders.push({ type: 'box', x: (ax + bx) / 2, z: (az + bz) / 2, hw: horiz ? len / 2 : 0.2, hd: horiz ? 0.2 : len / 2 });
  };
  const gz = INNER.gateW / 2;
  fenceRun(INNER.x0, INNER.z0, INNER.x1, INNER.z0);
  fenceRun(INNER.x0, INNER.z1, -47.2, INNER.z1);
  fenceRun(-44.6, INNER.z1, INNER.x1, INNER.z1);
  fenceRun(INNER.x0, INNER.z0, INNER.x0, INNER.z1);
  fenceRun(INNER.x1, INNER.z0, INNER.x1, -gz);
  fenceRun(INNER.x1, gz, INNER.x1, INNER.z1);
  // side wicket in the south fence: how Liu Bang slips away
  const fenceMesh = new THREE.Mesh(merge(fence), M.timber);
  fenceMesh.castShadow = fenceMesh.receiveShadow = true;
  root.add(fenceMesh);
  root.add(militaryGate(M));
  for (const s of [-1, 1]) colliders.push({ type: 'circle', x: INNER.x1, z: s * (gz + 0.2), r: 0.3 });

  // ---------------------------------------------------------------- braziers: bronze basins on tripods
  const brz = [];
  for (const [bx, bz] of BRAZIERS) {
    const y = heightAt(bx, bz);
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3;
      brz.push(rod([bx + Math.cos(a) * 0.55, y, bz + Math.sin(a) * 0.55], [bx + Math.cos(a) * 0.32, y + 1.05, bz + Math.sin(a) * 0.32], 0.035, 0.03, 5));
    }
    const bowl = new THREE.LatheGeometry([[0.08, 0], [0.42, 0.1], [0.55, 0.32], [0.58, 0.36], [0.54, 0.36]].map(([x, yy]) => new THREE.Vector2(x, yy)), 16);
    bowl.translate(bx, y + 0.95, bz);
    brz.push(bowl);
    fires.push({ pos: new THREE.Vector3(bx, y + 1.25, bz), size: 0.9, kind: 'brazier' });
    colliders.push({ type: 'circle', x: bx, z: bz, r: 0.7 });
  }
  const brzMesh = new THREE.Mesh(merge(brz), M.bronze);
  brzMesh.castShadow = brzMesh.receiveShadow = true;
  root.add(brzMesh);

  // ---------------------------------------------------------------- banners (旌旗)
  const bannerTex = makeBannerTextures();
  const bannerSpots = [
    [72, -9, 0], [72, 9, 1], [20, -12, 1], [20, 12, 0], [-13, -5, 1], [-13, 5, 1], [-25, -10, 0], [-25, 10, 0],
    [46, -9, 0], [46, 9, 1], [0, -30, 0], [10, 30, 1], [-56, -16, 1], [-56, 16, 0], [-64, -40, 0], [60, 44, 1],
  ];
  const poles = [];
  for (const [bx, bz, kind] of bannerSpots) {
    const y = heightAt(bx, bz);
    const h = 8.5 + r() * 1.5;
    poles.push(rod([bx, y - 0.2, bz], [bx, y + h, bz], 0.07, 0.05, 6));
    // finial: a bronze spear point
    poles.push(rod([bx, y + h, bz], [bx, y + h + 0.5, bz], 0.04, 0.0, 4));
    banners.push({ x: bx, y: y + h - 0.3, z: bz, kind, len: 4.2 + r() * 0.8, phase: r() * 6 });
    colliders.push({ type: 'circle', x: bx, z: bz, r: 0.2 });
  }
  const poleMesh = new THREE.Mesh(merge(poles), M.timber);
  poleMesh.castShadow = true;
  root.add(poleMesh);
  root.add(buildBanners(banners, bannerTex));

  // ---------------------------------------------------------------- war drum on its stand in the plaza
  const drum = new THREE.Group();
  const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.2, 28, 1, true), M.lacquerRedOut);
  drumBody.rotation.z = Math.PI / 2;
  drumBody.position.y = 2.0;
  const head = new THREE.Mesh(new THREE.CircleGeometry(0.93, 28), M.hide);
  head.rotation.y = Math.PI / 2; head.position.set(0.6, 2.0, 0);
  const head2 = head.clone(); head2.rotation.y = -Math.PI / 2; head2.position.x = -0.6;
  const stand = new THREE.Mesh(merge([
    rod([-0.4, 0, -0.9], [-0.4, 2.8, -0.9], 0.08, 0.07), rod([-0.4, 0, 0.9], [-0.4, 2.8, 0.9], 0.08, 0.07),
    rod([0.4, 0, -0.9], [0.4, 2.8, -0.9], 0.08, 0.07), rod([0.4, 0, 0.9], [0.4, 2.8, 0.9], 0.08, 0.07),
    box(1.0, 0.12, 2.0, 0, 2.8, 0), box(0.9, 0.1, 0.1, 0, 1.0, -0.9), box(0.9, 0.1, 0.1, 0, 1.0, 0.9),
  ]), M.timber);
  [drumBody, head, head2, stand].forEach((m) => { m.castShadow = m.receiveShadow = true; drum.add(m); });
  drum.position.set(4, heightAt(4, -8), -8);
  root.add(drum);
  colliders.push({ type: 'circle', x: 4, z: -8, r: 1.3 });

  // ---------------------------------------------------------------- weapon racks with ji (戟)
  const rackGeo = (() => {
    const p = [box(2.4, 0.1, 0.1, 0, 1.6, 0), box(2.4, 0.1, 0.1, 0, 0.5, 0), rod([-1.15, 0, 0], [-1.15, 1.7, 0], 0.05, 0.05), rod([1.15, 0, 0], [1.15, 1.7, 0], 0.05, 0.05)];
    return merge(p);
  })();
  const jiShaft = rod([0, 0, 0], [0, 2.9, 0], 0.022, 0.02, 5);
  const jiHead = merge([box(0.03, 0.4, 0.06, 0, 3.05, 0), box(0.28, 0.05, 0.03, 0.12, 2.82, 0)]);
  const racks = [], shafts = [], heads = [];
  const rackSpots = [[30, -6.5, 0], [30, 6.5, 0], [-6, -14, 0], [-6, 14, 0], [64, -14, 0.1], [-30, -30, 1.57], [36, -30, 0], [-10, 40, 0.3]];
  for (const [rx, rz, ry] of rackSpots) {
    racks.push({ x: rx, y: heightAt(rx, rz), z: rz, ry });
    for (let k = 0; k < 6; k++) {
      const off = -1.0 + k * 0.4;
      const lean = 0.2;
      const px = rx + Math.cos(ry) * off - Math.sin(ry) * 0.25, pz = rz - Math.sin(ry) * off - Math.cos(ry) * 0.25;
      shafts.push({ x: px, y: heightAt(rx, rz), z: pz, ry: ry + Math.PI / 2, rz: 0, rx: lean });
      heads.push({ x: px, y: heightAt(rx, rz), z: pz, ry: ry + Math.PI / 2, rx: lean });
    }
    colliders.push({ type: 'box', x: rx, z: rz, hw: Math.abs(Math.cos(ry)) * 1.3 + 0.3, hd: Math.abs(Math.sin(ry)) * 1.3 + 0.4 });
  }
  root.add(instanced(rackGeo, M.timber, racks));
  root.add(instanced(jiShaft, M.timber, shafts));
  root.add(instanced(jiHead, M.iron, heads));

  // ---------------------------------------------------------------- clutter: jars, hay, carts, crates
  const jar = new THREE.LatheGeometry([[0, 0], [0.18, 0.02], [0.3, 0.25], [0.32, 0.45], [0.22, 0.68], [0.14, 0.74], [0.16, 0.8], [0.12, 0.8]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const hay = (() => { const g = new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 0.9, 1); return g; })();
  const crate = box(1.0, 0.7, 0.8, 0, 0.35, 0);
  const jars = [], hays = [], crates = [];
  for (const t of TENTS) {
    if (r() < 0.5) {
      const a = t.rot + (r() < 0.5 ? 1 : -1) * 1.2, d = 3.2;
      const jx = t.x + Math.sin(a) * d, jz = t.z + Math.cos(a) * d;
      for (let k = 0; k < 1 + Math.floor(r() * 3); k++) jars.push({ x: jx + (r() - 0.5) * 1.2, y: heightAt(jx, jz), z: jz + (r() - 0.5) * 1.2, s: 0.8 + r() * 0.5, ry: r() * 6 });
    }
    if (r() < 0.25) {
      const hx = t.x + (r() - 0.5) * 7, hz = t.z + (t.z > 0 ? 4.5 : -4.5);
      hays.push({ x: hx, y: heightAt(hx, hz) - 0.1, z: hz, sx: 1.2 + r() * 0.6, sy: 1 + r() * 0.4, sz: 1.2 + r() * 0.6, ry: r() * 6 });
      colliders.push({ type: 'circle', x: hx, z: hz, r: 1.3 });
    }
    if (r() < 0.3) {
      const cx = t.x + (r() - 0.5) * 6, cz = t.z + (t.z > 0 ? -3.6 : 3.6);
      crates.push({ x: cx, y: heightAt(cx, cz), z: cz, ry: r() * 0.6 });
      if (r() < 0.5) crates.push({ x: cx + 0.1, y: heightAt(cx, cz) + 0.7, z: cz, ry: r() * 0.6 });
      colliders.push({ type: 'circle', x: cx, z: cz, r: 0.6 });
    }
  }
  root.add(instanced(jar, M.pottery, jars));
  root.add(instanced(hay, M.straw, hays));
  root.add(instanced(crate, M.timber, crates));

  // carts parked along the north palisade
  const cartGeo = buildCartGeo();
  const carts = [];
  for (let i = 0; i < 9; i++) {
    const cx = -50 + i * 12 + r() * 3, cz = CAMP.z0 + 4.5;
    carts.push({ x: cx, y: heightAt(cx, cz), z: cz, ry: Math.PI / 2 + (r() - 0.5) * 0.3 });
    colliders.push({ type: 'box', x: cx, z: cz, hw: 1.3, hd: 2.4 });
  }
  root.add(instanced(cartGeo.wood, M.timber, carts));

  // tent colliders
  for (const t of TENTS) colliders.push({ type: 'box', x: t.x, z: t.z, hw: t.w / 2 + 0.2, hd: t.d / 2 + 0.2, rot: t.rot });

  return { root, colliders, fires, banners };
}

// The gateway is framed in local coordinates, looking towards -x. The crown
// and cloth are supported off the existing fence line and paired gateposts.
function militaryGate(M) {
  const group = new THREE.Group();
  group.name = 'military-gate';
  group.position.x = INNER.x1;
  const red = [], dark = [], gold = [], silk = [];
  const post = INNER.gateW / 2 + 0.2;
  red.push(box(0.45, 0.42, 7.5, 0, 3.91, 0));
  dark.push(box(0.5, 0.21, 7.95, 0, 4.19, 0), box(0.42, 0.11, 7.2, 0, 3.62, 0));
  silk.push(motif(sheet((u, v, p) => p.set(0.233, 3.73 + v * 0.37, (0.5 - u) * 7.45), 1, 1), 'band'));
  for (const s of [-1, 1]) {
    const z = post * s;
    red.push(rod([0, -0.04, z], [0, 4.24, z], 0.232, 0.215, 12));
    dark.push(box(0.56, 0.38, 0.56, 0, 0.19, z));
    for (const [y, h] of [[0.48, 0.26], [1.71, 0.16], [3.09, 0.22]]) {
      dark.push(rod([0, y - h / 2, z], [0, y + h / 2, z], 0.25, 0.25, 12));
      for (const dy of [-h / 2, h / 2]) gold.push(rod([0, y + dy - 0.019, z], [0, y + dy + 0.019, z], 0.26, 0.26, 12, true));
    }
    for (const arm of [-1, 1]) {
      dark.push(rod([0, 2.88, z], [0, 3.66, z + arm * 0.95], 0.11, 0.12, 4));
      red.push(rod([0, 3.08, z], [0, 3.66, z + arm * 0.95], 0.095, 0.1, 4));
    }
    for (let i = 0; i < 3; i++) {
      const y = 3.31 + i * 0.15, size = 0.55 + 0.32 * i;
      (i === 1 ? dark : red).push(box(size, 0.16, size, 0, y, z));
      gold.push(box(size + 0.02, 0.035, size + 0.02, 0, y - 0.065, z));
    }
    // Hanging standards are separated from the doorway to leave the two fires visible.
    const edge = s * 5.32;
    dark.push(rod([0, 0, edge], [0, 4.41, edge], 0.085, 0.074, 8));
    red.push(rod([0, 4.05, edge - 1], [0, 4.05, edge + 1], 0.061, 0.061, 8));
    gold.push(rod([0, 4.27, edge], [0, 4.57, edge], 0.128, 0.04, 8, true));
    silk.push(standard(0.12, 4.05, edge, 1.5, 3.45, s));
    for (const y of [0.36, 1.89]) dark.push(box(0.22, 0.13, 10, 0, y, s * (post + 5)));
    for (let i = 0; i < 8; i++) {
      const az = s * (post + 0.63 + i * 1.19);
      for (const dir of [-1, 1]) dark.push(rod([0.09, 0.37, az - 0.55 * dir], [0.09, 1.81, az + 0.55 * dir], 0.043, 0.043, 4));
    }
    // Twin roof slopes curve upwards at their ends.
    const rise = u => 0.43 * (2 * u - 1) ** 6;
    dark.push(sheet((u, v, p) => p.set(s * (1 - v), 4.25 + 0.69 * v ** 1.55 + rise(u) * (1 - v), (u - 0.5) * 8.77), 24, 5));
    red.push(sheet((u, v, p) => p.set(s * 0.99, 4.1 + 0.15 * v + rise(u), (u - 0.5) * 8.77), 24, 1));
    gold.push(sheet((u, v, p) => p.set(s, 4.23 + 0.036 * v + rise(u), (0.5 - u) * 8.77 * s), 24, 1));
    const end = s * 4.52;
    red.push(rod([0, 4.96, end - 0.32 * s], [0, 5.29, end + 0.19 * s], 0.087, 0.13, 5, true));
    gold.push(rod([0, 5.26, end + 0.16 * s], [0, 5.34, end + 0.25 * s], 0.145, 0.132, 5, true));
  }
  dark.push(box(0.22, 0.16, 9.2, 0, 4.98, 0));
  dark.push(rod([0.24, 3.65, 0], [0.43, 3.65, 0], 0.61, 0.57, 32, true));
  const seal = new THREE.CircleGeometry(0.565, 32);
  seal.rotateY(Math.PI / 2); seal.translate(0.435, 3.65, 0);
  silk.push(motif(seal, 'seal'));
  for (const [parts, mat] of [[red, M.vermilion], [dark, M.blueBlack], [gold, M.gilt], [silk, M.brocade]]) {
    const mesh = new THREE.Mesh(merge(parts), mat);
    mesh.castShadow = parts !== gold; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function buildCartGeo() {
  const p = [];
  p.push(box(1.6, 0.12, 3.0, 0, 0.95, 0));
  for (const s of [-1, 1]) {
    p.push(box(0.08, 0.5, 3.0, s * 0.8, 1.25, 0));
    // wheel: rim + spokes
    const rim = new THREE.TorusGeometry(0.75, 0.05, 6, 24);
    rim.rotateY(Math.PI / 2); rim.translate(s * 0.95, 0.78, -0.3);
    p.push(rim);
    for (let k = 0; k < 10; k++) {
      const a = k * Math.PI / 5;
      p.push(rod([s * 0.95, 0.78, -0.3], [s * 0.95, 0.78 + Math.sin(a) * 0.72, -0.3 + Math.cos(a) * 0.72], 0.02, 0.02, 4));
    }
  }
  p.push(rod([0, 0.78, -0.3], [0, 0.78, -0.3], 0.05, 0.05));
  for (const s of [-1, 1]) p.push(rod([s * 0.45, 0.9, 1.5], [s * 0.3, 0.3, 4.2], 0.05, 0.04, 5));
  return { wood: merge(p) };
}

// ------------------------------------------------------------------ banners
function makeBannerTextures() {
  const make = (char, bg, fg) => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 1024;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 256, 1024);
    // dye unevenness
    for (let i = 0; i < 600; i++) {
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
      g.fillRect(Math.random() * 256, Math.random() * 1024, 2 + Math.random() * 40, 2 + Math.random() * 60);
    }
    // border band
    g.strokeStyle = fg; g.lineWidth = 14; g.strokeRect(16, 16, 224, 992);
    g.fillStyle = fg;
    g.font = '700 190px "STKaiti","Kaiti SC","KaiTi","BiauKai","Songti SC","STSong","SimSun","Noto Serif SC",serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(char, 128, 300);
    // swallow tail cut handled by alpha in geometry; here just frayed hem
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return [make('楚', '#5e1210', '#120806'), make('項', '#141010', '#7a1a12')];
}

function buildBanners(list, textures) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1.1, 1, 6, 24);
  geo.translate(0.55, -0.5, 0); // hangs from the top-left (pole side)
  const mats = textures.map((map) => {
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide });
    patchWet(m, { porosity: 0.9 });
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (shader, rnd) => {
      prev(shader, rnd);
      shader.uniforms.uPhase = { value: 0 };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <beginnormal_vertex>', `
          float bx = position.x, by = -position.y;
          float ph = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.21;
          float wv = sin( bx * 2.6 - uTime * 3.1 + ph + by * 0.6 ) * 0.22 * bx + sin( bx * 5.0 - uTime * 5.3 + ph * 2.0 ) * 0.05 * bx;
          float dwdx = cos( bx * 2.6 - uTime * 3.1 + ph + by * 0.6 ) * 0.57 * bx + 0.22 * sin( bx * 2.6 - uTime * 3.1 + ph + by * 0.6 );
          vec3 objectNormal = normalize( vec3( -dwdx, 0.0, 1.0 ) );
          #ifdef USE_TANGENT
          vec3 objectTangent = vec3( 1.0, 0.0, 0.0 );
          #endif`)
        .replace('#include <begin_vertex>', `vec3 transformed = vec3( position );
          transformed.z += wv;
          transformed.y -= 0.08 * bx * bx;`);
    };
    m.customProgramCacheKey = () => 'banner';
    return m;
  });
  for (const b of list) {
    const m = new THREE.Mesh(geo, mats[b.kind]);
    m.position.set(b.x + 0.06, b.y, b.z);
    m.scale.set(1, b.len, 1);
    // banners stream with the wind from the west-south-west
    m.rotation.y = -0.35 + (b.phase - 3) * 0.05;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  group.name = 'banners';
  return group;
}

void G; void rope; void GREAT_TENT;
