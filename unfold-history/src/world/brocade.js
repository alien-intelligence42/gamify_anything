// One dye / lacquer atlas for the standards, folding screen and tent hangings.
// The stitched bands and the paired phoenix motif carry from the gate to the dais.
import * as THREE from 'three';
import { rng, sheet } from './geo.js';

const fields = {
  standard: [0, 0, 256, 512], door: [256, 0, 256, 512],
  seal: [512, 0, 512, 512], screen: [0, 512, 1024, 384], band: [0, 896, 1024, 128],
};
const ink = '#11202c', cinnabar = '#cf2816', gold = '#ffda89', brass = '#ca8941';

export function brocade() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d'), random = rng(172);
  const fill = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const stroke = (path, color, width) => {
    g.strokeStyle = color; g.lineWidth = width; g.stroke(new Path2D(path));
  };
  const circle = (x, y, r, color) => {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill();
  };
  const border = (w, h, inset, color, thick) => {
    g.strokeStyle = color; g.lineWidth = thick; g.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  };
  const paint = (name, draw) => {
    const [x, y, w, h] = fields[name];
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    fill(ink, 0, 0, w, h); draw(w, h); g.restore();
  };
  // Long-necked bird, trailing crown feathers, recurved wing and cloud tail.
  const bird = (x, y, scale, mirror = 1) => {
    g.save(); g.translate(x, y); g.scale(scale * mirror, scale);
    g.fillStyle = cinnabar;
    g.fill(new Path2D('M-73 -25Q-15 -6 5 17C-19 -30 64 -37 23 -58Q52 -87 81 -57Q61 -61 50 -51C71 -16 6 -17 32 15Q56 38 98 15Q71 47 31 38Q-29 21 -73 -25Z'));
    stroke('M81 -57Q54 -80 30 -55C61 -32 1 -32 11 5Q18 47 85 28', gold, 4);
    stroke('M45 -65C18 -81 9 -44 -39 -71M36 -65C17 -58 12 -49 -17 -52', brass, 4);
    circle(52, -60, 4, gold);
    stroke('M26 33C-9 19 -22 -18 -91 -36Q-28 -7 -30 22C-32 53 -76 43 -66 23Q-57 11 -51 25', gold, 4);
    stroke('M5 28C-26 31 -21 66 -56 60Q-79 59 -89 78Q-71 65 -49 70C-8 79 -4 35 29 47Q48 57 38 72Q24 86 17 69Q14 58 25 59', cinnabar, 7);
    stroke('M-84 47C-98 7 -56 -12 -45 14M-16 80Q-4 57 9 54M51 57Q80 59 93 39', brass, 3);
    g.restore();
  };
  const braid = (y, count) => {
    const step = 1024 / count;
    for (let i = 0; i < count; i++) {
      g.save(); g.translate(step * i, y); g.scale(step / 64, step / 64);
      stroke('M0 0L32 -21L64 0L32 21Z', brass, 3);
      stroke('M15 0L32 -10L49 0L32 10Z', cinnabar, 4);
      circle(32, 0, 4, gold); g.restore();
    }
  };
  paint('standard', (w, h) => {
    fill(cinnabar, 20, 0, w - 40, h);
    fill(ink, 33, 94, w - 66, 266);
    for (const x of [13, 27, 227, 241]) fill(gold, x, 0, 2, h);
    for (const y of [76, 372]) fill(gold, 20, y, w - 40, 5);
    bird(128, 226, 0.96);
    for (const y of [48, 414]) {
      stroke(`M65 ${y}l63 -21l63 21l-63 21Z`, gold, 4); circle(128, y, 9, ink);
    }
  });
  paint('door', (w, h) => {
    fill(cinnabar, 0, 0, w, h);
    border(w, h, 17, ink, 28); border(w, h, 11, brass, 2); border(w, h, 25, gold, 3);
    for (let i = 0; i < 16; i++) for (const x of [18, 238]) circle(x, 16 + i * 32, 3, brass);
    circle(128, 226, 96, gold); circle(128, 226, 92, ink);
    bird(128, 226, 0.85);
    for (const s of [-1, 1]) {
      g.save(); g.translate(128, 226 + s * 96); g.scale(1, s);
      stroke('M-95 -61Q-78 -9 0 10Q78 -9 95 -61M-51 7L0 41L51 7M-26 42L0 59L26 42', brass, 4);
      circle(0, 71, 4, gold); g.restore();
    }
    fill(ink, 31, 415, 194, 30); g.save(); g.translate(32, 430); g.scale(0.1875, 0.52); braid(0, 5); g.restore();
  });
  paint('seal', () => {
    for (const [r, color] of [[247, brass], [238, ink], [224, gold], [216, cinnabar], [192, ink], [183, brass], [178, ink]]) circle(256, 256, r, color);
    for (let i = 0; i < 32; i++) circle(256 + 204 * Math.sin(i * Math.PI / 16), 256 + 204 * Math.cos(i * Math.PI / 16), 5, gold);
    // 楚, drawn directly so the seal is identical on offline devices without CJK fonts.
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const x of [194, 318]) {
      g.save(); g.translate(x, 0); stroke('M-46 166H46M0 127V233M-53 223Q-22 204 0 166Q20 195 51 217', gold, 15); g.restore();
    }
    stroke('M151 258H361L334 289M252 261V363M255 314H315M203 301Q188 347 163 364M194 326Q255 391 361 350', gold, 16);
  });
  paint('screen', (w, h) => {
    border(w, h, 7, brass, 8); border(w, h, 15, cinnabar, 4); border(w, h, 43, brass, 3);
    braid(29, 32); braid(h - 29, 32);
    for (const [r, color] of [[133, brass], [129, ink], [121, cinnabar], [111, ink], [66, gold], [62, cinnabar], [49, ink]]) circle(512, 192, r, color);
    for (let i = 0; i < 12; i++) {
      g.save(); g.translate(512, 192); g.rotate(i * Math.PI / 6);
      stroke('M-8 73Q-12 100 12 105Q0 96 -8 73', gold, 4); g.restore();
    }
    bird(181, 187, 1.57); bird(843, 187, 1.57, -1);
    for (const x of [341, 683]) for (const s of [-1, 1]) {
      g.save(); g.translate(x, 192); g.scale(1, s);
      stroke('M0 0L-20 80L0 143L20 80Z', brass, 3); stroke('M0 42V120', cinnabar, 7); g.restore();
    }
  });
  paint('band', () => {
    for (const y of [9, 113]) fill(gold, 0, y, 1024, 6);
    for (const y of [20, 98]) fill(cinnabar, 0, y, 1024, 10);
    braid(64, 12);
  });
  // Threads and streaks break up the flat dyes without per-frame shader work.
  for (let y = 0; y < 1024; y += 2) fill('rgba(24,6,2,.09)', 0, y, 1024, 1);
  for (let i = 0; i < 4800; i++) fill('rgba(18,8,7,.055)', random() * 1024, random() * 1024, 2 + random() * 8, 2 + random() * 48);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    map, side: THREE.DoubleSide, roughness: 0.68, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.11,
  });
}

// Remap a section of the atlas once, before batching geometry by material.
export function motif(geo, name) {
  const [x, y, w, h] = fields[name], uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (x + 3 + uv.getX(i) * (w - 6)) / 1024, 1 - (y + 3 + (1 - uv.getY(i)) * (h - 6)) / 1024);
  }
  return geo;
}

export function standard(x, top, z, width, height, side) {
  return motif(sheet((u, v, p) => {
    const fold = 0.045 * Math.sin(19 * u + side * 1.4 * v) + 0.11 * (1 - v) ** 2;
    const point = Math.abs(u - 0.5) * 0.34;
    p.set(x + fold, top - height * (1 - v) * (1 - point), z + (0.5 - u) * width * side);
  }, 18, 5), 'standard');
}
