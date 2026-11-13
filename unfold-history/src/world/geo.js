// Geometry helpers: parametric sheets, tubes between points, merging, instancing.
import * as THREE from 'three';
import { ParametricGeometry } from 'three/examples/jsm/geometries/ParametricGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export { mergeGeometries, mergeVertices };

// fn(u, v, target:Vector3); uv scaled to metres by (su, sv) for texture density
export function sheet(fn, nu, nv, su = 1, sv = 1) {
  const g = new ParametricGeometry(fn, nu, nv);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}

const _up = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();

// cylinder from a to b
export function rod(a, b, r0, r1 = r0, seg = 6, capped = false) {
  _a.set(...a); _b.set(...b);
  const len = _a.distanceTo(_b);
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, !capped);
  g.translate(0, len / 2, 0);
  const dir = _b.clone().sub(_a).normalize();
  _q.setFromUnitVectors(_up, dir);
  g.applyQuaternion(_q);
  g.translate(_a.x, _a.y, _a.z);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(0.3, r0 * 6.28), uv.getY(i) * len);
  return g;
}

// a rope hanging between two points with catenary-ish sag
export function rope(a, b, sag = 0.1, r = 0.012, seg = 8) {
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 4, false);
}

export function box(w, h, d, x = 0, y = 0, z = 0, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  // uv in metres
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const su = ax > 0.5 ? d : w, sv = ay > 0.5 ? d : h;
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  return g;
}

export function strip(geos) { return geos.map((g) => (g.index ? g.toNonIndexed() : g)); }

// merge geometries that may differ in index presence
export function merge(geos) {
  const clean = geos.map((g) => {
    const c = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k);
    return c;
  });
  return mergeGeometries(clean, false);
}

export function instanced(geo, mat, transforms, { shadow = true, receive = true, colors = null } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, transforms.length);
  const o = new THREE.Object3D();
  transforms.forEach((t, i) => {
    o.position.set(t.x ?? 0, t.y ?? 0, t.z ?? 0);
    o.rotation.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0);
    if (t.s !== undefined) o.scale.setScalar(t.s); else o.scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (colors) m.setColorAt(i, colors[i]);
  });
  m.castShadow = shadow;
  m.receiveShadow = receive;
  m.computeBoundingSphere();
  return m;
}

export function rng(seed = 1) {
  let s = seed | 0; // mulberry32
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
