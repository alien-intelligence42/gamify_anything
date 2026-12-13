// Shared materials. Each is PBR with generated maps and rain wetness; created once.
import * as THREE from 'three';
import { surface } from '../render/texgen.js';
import { patchWet } from '../render/hooks.js';
import { brocade } from './brocade.js';

let M = null;

function std(renderer, name, { nScale = 1, ...opts } = {}, wet = {}) {
  const s = name ? surface(renderer, name) : null;
  const m = new THREE.MeshStandardMaterial({
    map: s?.map ?? null,
    roughnessMap: s?.orm ?? null,
    aoMap: s?.orm ?? null,
    normalMap: s?.normalMap ?? null,
    roughness: 1,
    metalness: 0,
    ...opts,
  });
  if (s) m.normalScale.set(nScale, nScale);
  return patchWet(m, wet);
}

export function materials(renderer) {
  if (M) return M;
  M = {
    brocade: brocade(),
    gilt: new THREE.MeshStandardMaterial({ color: 0xe9ad55, metalness: 0.48, roughness: 0.34, emissive: 0x41210b }),
    blueBlack: new THREE.MeshStandardMaterial({ color: 0x172735, roughness: 0.52, side: THREE.DoubleSide }),
    vermilion: new THREE.MeshStandardMaterial({ color: 0xc61e10, roughness: 0.74, side: THREE.DoubleSide, emissive: 0x310603 }),
    canvas: std(renderer, 'canvas', { side: THREE.DoubleSide }, { porosity: 0.9 }),
    canvasDry: std(renderer, 'canvas', { side: THREE.DoubleSide }, { porosity: 0.9, cover: 1 }),
    darkcloth: std(renderer, 'darkcloth', { side: THREE.DoubleSide }, { porosity: 0.8 }),
    darkclothIn: std(renderer, 'darkcloth', { side: THREE.DoubleSide, envMapIntensity: 0.35 }, { porosity: 0.8, cover: 1 }),
    bark: std(renderer, 'bark', {}, { porosity: 0.7 }),
    timber: std(renderer, 'timber', {}, { porosity: 0.6 }),
    timberIn: std(renderer, 'timber', { envMapIntensity: 0.4 }, { cover: 1 }),
    mat: std(renderer, 'mat', { envMapIntensity: 0.4 }, { cover: 1 }),
    lamellar: std(renderer, 'lamellar', { metalness: 0.1 }, { porosity: 0.1 }),
    bronze: std(renderer, 'bronze', { metalness: 0.85 }, { porosity: 0.05 }),
    bronzeIn: std(renderer, 'bronze', { metalness: 0.85, envMapIntensity: 0.5 }, { cover: 1 }),
    rammed: std(renderer, 'rammed', {}, { porosity: 0.9 }),
    lacquerRed: patchWet(new THREE.MeshPhysicalMaterial({ color: 0x5a0d07, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.6 }), { porosity: 0, cover: 1 }),
    lacquerBlack: patchWet(new THREE.MeshPhysicalMaterial({ color: 0x0b0807, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2, envMapIntensity: 0.6 }), { porosity: 0, cover: 1 }),
    lacquerRedOut: patchWet(new THREE.MeshPhysicalMaterial({ color: 0x4e0c06, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 }), { porosity: 0 }),
    iron: patchWet(new THREE.MeshStandardMaterial({ color: 0x3a3836, roughness: 0.45, metalness: 0.9 }), { porosity: 0 }),
    rope: patchWet(new THREE.MeshStandardMaterial({ color: 0x6b5a42, roughness: 0.95 }), { porosity: 1 }),
    straw: patchWet(new THREE.MeshStandardMaterial({ color: 0x8a7444, roughness: 0.95 }), { porosity: 1 }),
    pottery: patchWet(new THREE.MeshStandardMaterial({ color: 0x5c4434, roughness: 0.75 }), { porosity: 0.5 }),
    hide: patchWet(new THREE.MeshStandardMaterial({ color: 0x8c7660, roughness: 0.7 }), { porosity: 0.5 }),
  };
  return M;
}
