// Close-range set dressing for the passage from the wet military gate into the hall.
// The curtain is visual only: the sequence owns when the player may cross its threshold.
import * as THREE from 'three';
import { GREAT_TENT as GT } from './layout.js';
import { rod, rope, box, merge, rng, sheet } from './geo.js';

export function createBreachDetail(scene, world) {
  const group = new THREE.Group();
  group.name = 'breach-detail';
  scene.add(group);
  const { M, heightAt } = world;
  const doorX = GT.x + GT.w / 2 + 0.12;
  const random = rng(621);
  const ownedMaterials = [];
  const add = (geometry, material, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // Water-darkened framing, restrained rope lashings and a worn timber threshold.
  const timber = [], bindings = [], iron = [];
  for (const side of [-1, 1]) {
    const z = side * (GT.door / 2 + 0.04);
    timber.push(rod([doorX, 0.08, z], [doorX, 4.15, z], 0.092, 0.075, 12));
    for (let k = 0; k < 5; k++) bindings.push(rope([doorX + 0.09, 3.7 + k * 0.024, z - 0.09], [doorX - 0.1, 3.72 + k * 0.024, z + 0.09], 0.028, 0.012));
    for (const y of [0.65, 2.2]) iron.push(box(0.2, 0.07, 0.21, doorX, y, z));
  }
  timber.push(rod([doorX, 4.1, -3.65], [doorX, 4.1, 3.65], 0.08, 0.075, 12));
  timber.push(box(0.32, 0.06, 6.8, doorX, 0.14, 0));
  add(merge(timber), M.timber);
  add(merge(bindings), M.rope);
  add(merge(iron), M.iron);

  // A pair of heavy cloth panels can be drawn aside for the reveal. Their lower
  // edges respond most to the wind; opening gathers fabric into deep vertical folds.
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0x6a3930, map: M.canvas.map, normalMap: M.canvas.normalMap,
    roughness: 0.83, side: THREE.DoubleSide, vertexColors: true,
    envMapIntensity: 0.65,
  });
  clothMat.normalScale.set(0.45, 0.45);
  ownedMaterials.push(clothMat);
  const panels = [-1, 1].map((side) => {
    const geometry = sheet((u, v, p) => p.set(doorX, 0.19 + 3.76 * v, side * (0.03 + u * 3.45)), 28, 18, 1.8, 2.0);
    const colors = [];
    for (let i = 0; i < geometry.attributes.position.count; i++) {
      const y = geometry.attributes.position.getY(i);
      const u = geometry.attributes.uv.getX(i) / 1.8;
      const darkHem = y < 0.36 || u < 0.025 || u > 0.975;
      const mud = THREE.MathUtils.smoothstep(y, 0.19, 1.0);
      const c = new THREE.Color(darkHem ? 0x35231a : 0xffffff);
      c.multiplyScalar(0.5 + mud * 0.5);
      colors.push(c.r, c.g, c.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
    const mesh = add(geometry, clothMat);
    mesh.frustumCulled = false;
    return { mesh, side };
  });

  // Flattened straw, splintered timber and small stones, kept clear of the route.
  const debris = [], straw = [], stones = [];
  for (let i = 0; i < 36; i++) {
    const x = -14 - random() * 10, z = (random() > 0.5 ? 1 : -1) * (1.7 + random() * 2.2);
    const y = heightAt(x, z);
    const angle = random() * Math.PI;
    if (i % 5 === 0) debris.push(box(0.08 + random() * 0.09, 0.025, 0.3 + random() * 0.4, x, y + 0.035, z, angle));
    for (let j = 0; j < 3; j++) {
      const len = 0.12 + random() * 0.2;
      straw.push(rod([x, y + 0.02, z], [x + Math.cos(angle + j * 0.3) * len, y + 0.025, z + Math.sin(angle + j * 0.3) * len], 0.003, 0.002, 3));
    }
    if (i % 4 === 0) {
      const stone = new THREE.IcosahedronGeometry(0.07 + random() * 0.06, 1);
      stone.scale(1.3, 0.5, 0.8); stone.translate(x, y + 0.025, z);
      stones.push(stone);
    }
  }
  add(merge(debris), M.timber);
  add(merge(straw), M.straw, false);
  add(merge(stones), M.rammed);

  // Continuous runoff falls from the awning's front edge, rather than appearing
  // indoors with the camera-relative rain. Fine lines avoid an opaque waterfall.
  const runoffGeo = new THREE.BufferGeometry();
  const runoffCount = 44;
  const dropPos = new Float32Array(runoffCount * 6);
  const drops = Array.from({ length: runoffCount }, () => ({ z: (random() - 0.5) * 8.8, phase: random(), speed: 1.4 + random() * 0.9 }));
  runoffGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3).setUsage(THREE.DynamicDrawUsage));
  const runoffMat = new THREE.LineBasicMaterial({ color: 0xb9c5c1, transparent: true, opacity: 0.24, depthWrite: false });
  ownedMaterials.push(runoffMat);
  const runoff = new THREE.LineSegments(runoffGeo, runoffMat);
  runoff.frustumCulled = false;
  group.add(runoff);

  let time = 0, openness = 1, target = 1, frame = 0;
  const update = (dt = 0) => {
    time += dt;
    openness += (target - openness) * (1 - Math.exp(-dt * 4.8));
    for (const { mesh, side } of panels) {
      const positions = mesh.geometry.attributes.position, uv = mesh.geometry.attributes.uv;
      for (let i = 0; i < positions.count; i++) {
        const u = uv.getX(i) / 1.8, v = uv.getY(i) / 2;
        const low = 1 - v;
        const pleat = Math.sin(u * Math.PI * 16 + 0.3) * (0.025 + openness * 0.17);
        const gust = Math.sin(time * 1.3 + u * 5 + side) * Math.sin(time * 0.71 + side) * low * low * 0.08;
        const z = side * (0.03 + (u + openness * (1 - u) * 0.92) * 3.45);
        positions.setXYZ(i, doorX + pleat + gust - openness * low * 0.18, 0.19 + 3.76 * v + Math.sin(u * Math.PI) * openness * low * 0.18, z);
      }
      positions.needsUpdate = true;
      if (frame % 3 === 0) mesh.geometry.computeVertexNormals();
    }
    const edgeX = GT.x + GT.w / 2 + 4.5;
    for (let i = 0; i < drops.length; i++) {
      const drop = drops[i], age = (time * drop.speed + drop.phase) % 1;
      const y = 2.85 - age * age * 2.8;
      const x = edgeX + age * 0.16;
      dropPos.set([x, y, drop.z, x + 0.004, y - 0.055 - age * 0.045, drop.z - 0.004], i * 6);
    }
    runoffGeo.attributes.position.needsUpdate = true;
    frame++;
  };
  update();

  return {
    group,
    update,
    setOpen(amount, instant = false) {
      target = THREE.MathUtils.clamp(amount, 0, 1);
      if (instant) { openness = target; update(); }
    },
    get openness() { return openness; },
    dispose() {
      group.removeFromParent();
      group.traverse((node) => node.geometry?.dispose());
      ownedMaterials.forEach((material) => material.dispose());
    },
  };
}
