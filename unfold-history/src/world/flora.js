// Winter flora: leafless elms and poplars along the road and the loess edges, and tufts of
// dead grass outside the palisade, all swaying a little in the wind.
import * as THREE from 'three';
import { rod, merge, rng } from './geo.js';
import { heightAt } from './terrain.js';
import { CAMP, PATHS } from './layout.js';
import { patchWet } from '../render/hooks.js';

function tree(seed, kind) {
  const r = rng(seed);
  const parts = [];
  const grow = (p, dir, len, rad, depth) => {
    const end = p.clone().addScaledVector(dir, len);
    parts.push(rod(p.toArray(), end.toArray(), rad, rad * 0.72, depth > 2 ? 3 : 6));
    if (depth >= (kind === 'poplar' ? 6 : 5) || rad < 0.008) return;
    const n = depth === 0 ? 3 + Math.floor(r() * 2) : 2 + (r() < 0.45 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const spread = kind === 'poplar' ? 0.32 : 0.75;
      const axis = new THREE.Vector3(r() - 0.5, 0, r() - 0.5).normalize();
      const d = dir.clone().applyAxisAngle(axis, (0.35 + r() * spread) * (depth === 0 ? 1 : 0.9));
      d.y += kind === 'poplar' ? 0.35 : 0.08;   // poplars reach up; elms spread
      d.normalize();
      const at = p.clone().lerp(end, depth === 0 ? 0.55 + r() * 0.45 : 0.7 + r() * 0.3);
      grow(at, d, len * (0.62 + r() * 0.18), rad * (0.55 + r() * 0.1), depth + 1);
    }
  };
  const h = kind === 'poplar' ? 5.5 : 3.2;
  grow(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((r() - 0.5) * 0.15, 1, (r() - 0.5) * 0.15).normalize(), h, kind === 'poplar' ? 0.22 : 0.3, 0);
  return merge(parts);
}

export function buildFlora(M, { grass = 7000 } = {}) {
  const group = new THREE.Group();
  group.name = 'flora';
  const r = rng(21);
  const barkMat = M.bark;

  // ---------------------------------------------------------------- trees
  const variants = [tree(3, 'elm'), tree(8, 'elm'), tree(13, 'poplar'), tree(19, 'poplar')];
  const spots = [[], [], [], []];
  const place = (x, z) => {
    const v = Math.floor(r() * 4);
    spots[v].push({ x, y: heightAt(x, z), z, ry: r() * 6.28, s: 0.85 + r() * 0.5 });
  };
  // a line of poplars along the east road
  for (let x = 92; x < 260; x += 9 + r() * 6) { place(x, -6.5 - r() * 2); if (r() < 0.6) place(x + 4, 7 + r() * 2); }
  // scattered elms round the camp and on the terraces
  for (let i = 0; i < 160; i++) {
    const a = r() * Math.PI * 2, d = 105 + r() * 220;
    const x = Math.cos(a) * d, z = Math.sin(a) * d * 0.8;
    if (Math.abs(z) < 12 && x > 80) continue;
    place(x, z);
  }
  // along the escape gully
  for (let z = 70; z < 200; z += 8 + r() * 8) place(-62 - (z - 60) * 0.3 + (r() - 0.5) * 18, z);
  variants.forEach((geo, i) => {
    const m = new THREE.InstancedMesh(geo, barkMat, spots[i].length);
    const o = new THREE.Object3D();
    spots[i].forEach((t, k) => { o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.ry, 0); o.scale.setScalar(t.s); o.updateMatrix(); m.setMatrixAt(k, o.matrix); });
    m.castShadow = true; m.receiveShadow = true;
    m.computeBoundingSphere();
    group.add(m);
  });

  // ---------------------------------------------------------------- dead grass
  const blade = [];
  const br = rng(4);
  for (let b = 0; b < 11; b++) {
    const a = br() * Math.PI * 2, lean = 0.2 + br() * 0.5, h = 0.35 + br() * 0.45, w = 0.025;
    const ox = Math.cos(a) * 0.08, oz = Math.sin(a) * 0.08;
    const seg = 4;
    const pos = [], uv = [];
    for (let s = 0; s <= seg; s++) {
      const t = s / seg;
      const bend = lean * t * t;
      const cx = ox + Math.cos(a) * bend * h, cz = oz + Math.sin(a) * bend * h, cy = h * t * (1 - lean * 0.3 * t);
      const ww = w * (1 - t * 0.9);
      pos.push(cx - Math.sin(a) * ww, cy, cz + Math.cos(a) * ww, cx + Math.sin(a) * ww, cy, cz - Math.cos(a) * ww);
      uv.push(0, t, 1, t);
    }
    const idx = [];
    for (let s = 0; s < seg; s++) { const i = s * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    blade.push(g);
  }
  const tuft = merge(blade);
  // normals point up-ish so the tufts light like a soft canopy rather than flat cards
  const nrm = tuft.attributes.normal;
  for (let i = 0; i < nrm.count; i++) { const y = nrm.getY(i); nrm.setXYZ(i, nrm.getX(i) * 0.4, Math.abs(y) * 0.4 + 0.8, nrm.getZ(i) * 0.4); }
  const gm = new THREE.MeshStandardMaterial({ color: 0x9a8455, roughness: 0.9, side: THREE.DoubleSide });
  patchWet(gm, { porosity: 0.7 });
  const prev = gm.onBeforeCompile;
  gm.onBeforeCompile = (shader, rr) => {
    prev(shader, rr);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `vec3 transformed = vec3( position );
        #ifdef USE_INSTANCING
        vec3 iw = instanceMatrix[3].xyz;
        #else
        vec3 iw = vec3( 0.0 );
        #endif
        float k = uv.y * uv.y;
        float gust = sin( iw.x * 0.15 + uTime * 1.7 ) * 0.5 + 0.5;
        transformed.x += k * ( 0.08 + 0.1 * gust ) * ( 0.6 + 0.4 * sin( uTime * 3.1 + iw.z * 2.0 ) );
        transformed.z -= k * 0.04 * gust;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_COLOR
        #endif`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= mix( 0.45, 1.1, vGrassT );`)
      .replace('#include <common>', '#include <common>\nvarying float vGrassT;');
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vGrassT;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvGrassT = uv.y;');
  };
  gm.customProgramCacheKey = () => 'grass';
  const onPath = (x, z) => PATHS.some((p) => p.pts.some(([px, pz], i) => {
    if (!i) return false;
    const [ax, az] = p.pts[i - 1];
    const dx = px - ax, dz = pz - az, L = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < p.w * 0.6 + 0.5;
  }));
  const tufts = [];
  let guard = 0;
  while (tufts.length < grass && guard++ < grass * 6) {
    // dense near the road and the camp edge, where the player looks
    const near = r() < 0.7;
    const x = near ? 60 + r() * 160 : -190 + r() * 380;
    const z = near ? (r() - 0.5) * 70 : -150 + r() * 330;
    const inside = x > CAMP.x0 - 3 && x < CAMP.x1 + 3 && z > CAMP.z0 - 3 && z < CAMP.z1 + 3;
    if (inside || onPath(x, z)) continue;
    // clumps
    if (Math.sin(x * 0.21) * Math.cos(z * 0.17) + r() * 0.8 < 0.2) continue;
    tufts.push([x, z]);
  }
  const gi = new THREE.InstancedMesh(tuft, gm, tufts.length);
  const o = new THREE.Object3D();
  tufts.forEach(([x, z], i) => {
    o.position.set(x, heightAt(x, z) - 0.02, z);
    o.rotation.set(0, r() * 6.28, 0);
    o.scale.setScalar(0.7 + r() * 0.8);
    o.updateMatrix();
    gi.setMatrixAt(i, o.matrix);
  });
  gi.receiveShadow = true;
  gi.castShadow = false;
  gi.computeBoundingSphere();
  group.add(gi);
  return group;
}
