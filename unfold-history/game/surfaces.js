import * as THREE from 'three';
// Procedural PBR surfaces, generated offline on the CPU. Every field is built from periodic
// (tileable) value noise / Voronoi on Float32Arrays, then packed into DataTextures:
//   map (sRGB albedo) · height (grayscale, legacy bumpMap) · normal (tangent space, OpenGL +Y)
//   roughness (gray in all channels) · metalness (bronze only, otherwise null).
// Kinds: wood, planks, lacquer, redlacquer, cloth, bronze, stone, leather.

let SIZE = 1024;
const cache = new Map();
export const SURFACE_KINDS = ['wood', 'planks', 'lacquer', 'redlacquer', 'cloth', 'bronze', 'stone', 'leather'];
const ALIAS = { earth: 'stone', floor: 'planks', boards: 'planks', hemp: 'cloth', canvas: 'cloth', silk: 'cloth', armor: 'bronze' };

/** 'low' → 512², 'high' → 1024² (default). Only effective before the first surface() call. */
export function setTextureQuality(q) {
  const n = q === 'low' || q === 'medium' ? 512 : typeof q === 'number' ? 1 << Math.round(Math.log2(Math.max(128, Math.min(2048, q)))) : 1024;
  if (cache.size && n !== SIZE) return false;
  SIZE = n; return true;
}
export function textureQuality() { return SIZE; }

// ---------------------------------------------------------------- deterministic helpers
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function prng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hashI(n) { n = Math.imul(n ^ 0x27d4eb2d, 0x165667b1); n ^= n >>> 15; n = Math.imul(n, 0x85ebca6b); n ^= n >>> 13; return (n >>> 0) / 4294967296; }
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- periodic noise
// Separable Catmull-Rom value noise: px × py lattice cells across an r×r tile (integers ⇒ seamless).
// Catmull-Rom (not smoothstep) avoids the flat lattice spots that show as a grid in normal maps.
function tables(N, p) { const I = new Int32Array(N * 4), W = new Float32Array(N * 4);
  for (let x = 0, k = 0; x < N; x++, k += 4) { const f = x * p / N, i = Math.floor(f), t = f - i, t2 = t * t, t3 = t2 * t;
    I[k] = (i - 1 + p) % p; I[k + 1] = i % p; I[k + 2] = (i + 1) % p; I[k + 3] = (i + 2) % p;
    W[k] = -.5 * t3 + t2 - .5 * t; W[k + 1] = 1.5 * t3 - 2.5 * t2 + 1; W[k + 2] = -1.5 * t3 + 2 * t2 + .5 * t; W[k + 3] = .5 * t3 - .5 * t2; }
  return [I, W]; }
function addNoise(out, N, px, py, amp, R, NY = N) {
  px = Math.max(1, Math.min(N, px | 0)); py = Math.max(1, Math.min(NY, py | 0));
  const g = new Float32Array(px * py); for (let i = 0; i < g.length; i++) g[i] = R() * 2 - 1;
  const [X, W] = tables(N, px), tmp = new Float32Array(py * N);
  for (let j = 0; j < py; j++) { const row = j * px, o = j * N;
    for (let x = 0, k = 0; x < N; x++, k += 4) tmp[o + x] = g[row + X[k]] * W[k] + g[row + X[k + 1]] * W[k + 1] + g[row + X[k + 2]] * W[k + 2] + g[row + X[k + 3]] * W[k + 3]; }
  const [Y, V] = tables(NY, py);
  for (let y = 0, k = 0; y < NY; y++, k += 4) {
    const r0 = Y[k] * N, r1 = Y[k + 1] * N, r2 = Y[k + 2] * N, r3 = Y[k + 3] * N, a0 = V[k] * amp, a1 = V[k + 1] * amp, a2 = V[k + 2] * amp, a3 = V[k + 3] * amp, o = y * N;
    for (let x = 0; x < N; x++) out[o + x] += tmp[r0 + x] * a0 + tmp[r1 + x] * a1 + tmp[r2 + x] * a2 + tmp[r3 + x] * a3;
  }
}
// Periodic bilinear upsample r×r → n×n (n a multiple of r), added into dst (or a new array).
function upsample(src, r, n, dst = new Float32Array(n * n)) {
  const X0 = new Int32Array(n), X1 = new Int32Array(n), WX = new Float32Array(n), f = r / n;
  for (let x = 0; x < n; x++) { const g = x * f, i = Math.floor(g); X0[x] = i % r; X1[x] = (i + 1) % r; WX[x] = g - i; }
  for (let y = 0; y < n; y++) { const r0 = X0[y] * r, r1 = X1[y] * r, ty = WX[y], o = y * n;
    for (let x = 0; x < n; x++) { const a0 = src[r0 + X0[x]], a1 = src[r1 + X0[x]], b0 = src[r0 + X1[x]], b1 = src[r1 + X1[x]], tx = WX[x], a = a0 + (a1 - a0) * ty;
      dst[o + x] += a + (b0 + (b1 - b0) * ty - a) * tx; } }
  return dst;
}
// Normalise to mean .5, ±2.5σ → [0,1] (clamped). Stats from a strided subsample.
function norm(a) { const n = a.length, st = n > 70000 ? 7 : 1; let m = 0, v = 0, c = 0;
  for (let i = 0; i < n; i += st, c++) m += a[i]; m /= c; for (let i = 0; i < n; i += st) { const d = a[i] - m; v += d * d; }
  const k = 1 / (5 * Math.sqrt(v / c) + 1e-9); for (let i = 0; i < n; i++) { const t = .5 + (a[i] - m) * k; a[i] = t < 0 ? 0 : t > 1 ? 1 : t; } return a; }
// fbm with octave doubling. Each octave is evaluated at the lowest power-of-two resolution that
// still gives ≥16 texels per lattice cell, then the levels are chained up with bilinear upsampling.
function fbm(N, px, py, oct, R, gain = .5) {
  const lv = new Map(); let a = 1;
  for (let o = 0; o < oct && px <= N && py <= N; o++, a *= gain, px *= 2, py *= 2) {
    let r = 64; while (r < N && r < Math.max(px, py) * 16) r *= 2; r = Math.min(r, N);
    if (!lv.has(r)) lv.set(r, new Float32Array(r * r)); addNoise(lv.get(r), r, px, py, a, R);
  }
  const rs = [...lv.keys()].sort((x, y) => x - y); let acc = lv.get(rs[0]), ar = rs[0];
  for (let k = 1; k < rs.length; k++) { acc = upsample(acc, ar, rs[k], lv.get(rs[k])); ar = rs[k]; }
  norm(acc); return ar === N ? acc : upsample(acc, ar, N);
}
// 1D periodic noise for `count` independent rows of length N (thread slubs etc.).
function noise1(N, count, p, oct, R) { const out = new Float32Array(count * N); let a = 1;
  for (let o = 0; o < oct; o++, a *= .5, p *= 2) { const [X, W] = tables(N, p);
    for (let c = 0; c < count; c++) { const g = new Float32Array(p); for (let i = 0; i < p; i++) g[i] = R() * 2 - 1;
      for (let x = 0, k = 0; x < N; x++, k += 4) out[c * N + x] += a * (g[X[k]] * W[k] + g[X[k + 1]] * W[k + 1] + g[X[k + 2]] * W[k + 2] + g[X[k + 3]] * W[k + 3]); } }
  return norm(out); }
// Periodic Voronoi with padded feature points; vor(V, x, y) sets VF1/VF2 (cell units) and VID. Evaluate lazily.
let VF1 = 0, VF2 = 0, VID = 0;
function makeVor(N, cells, R, jitter = .9) {
  const C = cells + 3, X = new Float32Array(C * C), Y = new Float32Array(C * C), I = new Int32Array(C * C), bx = new Float32Array(cells * cells), by = new Float32Array(cells * cells);
  for (let i = 0; i < cells * cells; i++) { bx[i] = .5 + (R() - .5) * jitter; by[i] = .5 + (R() - .5) * jitter; }
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const cj = j - 1, ci = i - 1, k = ((cj + cells) % cells) * cells + (ci + cells) % cells, q = j * C + i; X[q] = ci + bx[k]; Y[q] = cj + by[k]; I[q] = k; }
  return { C, X, Y, I, sc: cells / N };
}
function vor(V, x, y) {
  const gx = (x + .5) * V.sc, gy = (y + .5) * V.sc, cx = Math.floor(gx), cy = Math.floor(gy), C = V.C, X = V.X, Y = V.Y; let d1 = 9, d2 = 9, b = 0;
  for (let j = 0; j < 3; j++) { let q = (cy + j) * C + cx;
    for (let i = 0; i < 3; i++, q++) { const dx = X[q] - gx, dy = Y[q] - gy, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; b = q; } else if (d < d2) d2 = d; } }
  VF1 = Math.sqrt(d1); VF2 = Math.sqrt(d2); VID = V.I[b];
}
// Thin anti-aliased line strokes (scratches, straw, scuffs) splatted into a max-buffer; wraps around.
function strokes(buf, N, R, count, { len = [20, 120], dir = null, spread = Math.PI, bend = .3, strength = [.4, 1] } = {}) {
  const M = N - 1, s = N / 1024;
  for (let n = 0; n < count; n++) {
    let x = R() * N, y = R() * N, a = dir === null ? R() * Math.PI * 2 : dir + (R() - .5) * spread;
    const L = (len[0] + R() * (len[1] - len[0])) * s, st = strength[0] + R() * (strength[1] - strength[0]), da = (R() - .5) * bend / Math.max(1, L);
    for (let t = 0; t < L; t += .5) {
      const v = st * Math.sqrt(Math.sin(Math.PI * t / L)); a += da; x += Math.cos(a) * .5; y += Math.sin(a) * .5;
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
      const sp = (xx, yy, w) => { const i = (yy & M) * N + (xx & M), q = v * w; if (q > buf[i]) buf[i] = q; };
      sp(xi, yi, (1 - fx) * (1 - fy) * 1.6); sp(xi + 1, yi, fx * (1 - fy) * 1.6); sp(xi, yi + 1, (1 - fx) * fy * 1.6); sp(xi + 1, yi + 1, fx * fy * 1.6);
    }
  }
  for (let i = 0; i < buf.length; i++) if (buf[i] > 1) buf[i] = 1;
  return buf;
}
const wrapD = (d, N) => d - N * Math.round(d / N);

// ---------------------------------------------------------------- wood (shared by wood/planks)
// Flat-sawn grain running along V: ring phase = k·u + warp (+ knot swirls); latewood bands, fibres, pores, checks.
// Fields are reused at decorrelated offsets (S) instead of generating a fresh fbm per feature.
const S = (a, N, x, y) => a[(y & (N - 1)) * N + (x & (N - 1))];
function woodLayer(N, R, o) {
  const P = N * N, M = N - 1, s = N / 1024, H = N >> 1, Q = N >> 2;
  const w1 = fbm(N, 3, 1, 5, R, .6), fib = fbm(N, 128, 3, 2, R, .65), tone = fbm(N, 2, 2, 4, R, .55);
  const ph = new Float32Array(P), knot = new Float32Array(P), kring = new Float32Array(P);
  for (let y = 0; y < N; y++) { const o2 = ((y + H) & M) * N; for (let x = 0; x < N; x++) { const i = y * N + x; ph[i] = o.rings * x / N + o.warp * (w1[i] - .5) + o.warp2 * (w1[o2 + ((x + Q) & M)] - .5); } }
  for (let k = 0; k < o.knots; k++) {
    const kx = Math.floor(R() * N), ky = Math.floor(R() * N), r0 = (7 + R() * 13) * s * (o.knotScale || 1), ri = r0 * 4.5, ey = 1.7, sgn = R() < .5 ? -1 : 1, st = 1.6 + R() * 1.4;
    for (let dy = Math.floor(-ri * ey); dy <= ri * ey; dy++) for (let dx = Math.floor(-ri); dx <= ri; dx++) {
      const e = (dx / ri) ** 2 + (dy / (ri * ey)) ** 2; if (e > 1) continue;
      const i = ((ky + dy) & M) * N + ((kx + dx) & M); ph[i] += sgn * st * Math.exp(-e * 5);
      const dk = Math.sqrt((dx / r0) ** 2 + (dy / (r0 * 1.25)) ** 2), km = 1 - ss(.7, 1.05, dk);
      if (km > knot[i]) { knot[i] = km; kring[i] = dk; } if (dk > .9 && dk < 1.25) kring[i] = Math.max(kring[i], dk);
    }
  }
  const chk = new Float32Array(P);
  for (let c = 0; c < o.checks; c++) {
    const x0 = R() * N, y0 = R() * N, L = N * (.12 + R() * .4), w = (.7 + R() * 1.3) * s, f = R() * 6, amp = (1 + R() * 3) * s;
    for (let t = 0; t < L; t++) { const xc = x0 + Math.sin(t / L * f) * amp, taper = Math.sqrt(Math.sin(Math.PI * t / L)), yy = (Math.floor(y0 + t) & M) * N;
      for (let dx = -3; dx <= 3; dx++) { const xi = Math.floor(xc) + dx, d = Math.abs(xi + .5 - xc), v = (1 - ss(w * .3, w, d)) * taper, i = yy + (xi & M); if (v > chk[i]) chk[i] = v; } }
  }
  const col = new Float32Array(P * 3), h = new Float32Array(P), r = new Float32Array(P);
  const [e0, e1, e2] = o.early, [l0, l1, l2] = o.late, [k0, k1, k2] = o.knot || [.17, .1, .055], rings = o.rings, ringI = new Float32Array(rings);
  for (let k = 0; k < rings; k++) ringI[k] = .55 + .45 * R();
  for (let y = 0; y < N; y++) { const yp = ((y + Q + 17) & M) * N, yt = ((y + H) & M) * N;
    for (let x = 0; x < N; x++) {
      const i = y * N + x, p = ph[i], fl = Math.floor(p), f = p - fl, lw = ss(.5, .93, f) * (1 - ss(.965, 1, f)) * ringI[((fl % rings) + rings) % rings];
      const pr = ss(.74, .88, fib[yp + ((x + H + 31) & M)]) * (1 - lw * .6), fb = fib[i] - .5, tn = tone[i] - .5, pol = tone[yt + ((x + H) & M)];
      const br = (1 + .38 * tn + .22 * fb) * (1 - .4 * pr);
      let cr = mix(e0, l0, lw) * br, cg = mix(e1, l1, lw) * br * (1 - .05 * tn), cb = mix(e2, l2, lw) * br * (1 - .1 * tn);
      const km = knot[i], kr = kring[i];
      if (kr > 0) { const rim = Math.exp(-(((kr - 1) / .1) ** 2)), kb = .75 + .45 * Math.abs(Math.sin(kr * 9));
        cr = mix(cr, k0 * kb, km); cg = mix(cg, k1 * kb, km); cb = mix(cb, k2 * kb, km); const dk = 1 - .55 * rim; cr *= dk; cg *= dk; cb *= dk; }
      const c = chk[i], dc = 1 - .85 * c; col[3 * i] = cr * dc; col[3 * i + 1] = cg * dc; col[3 * i + 2] = cb * dc;
      h[i] = .55 + .16 * lw + .14 * fb + .1 * (w1[i] - .5) - .14 * pr + .07 * km - .4 * c;
      r[i] = clamp01(.66 - .12 * lw + .2 * pr + .05 * fb - .24 * ss(.5, .85, pol) - .12 * km + .3 * c);
    } }
  return { col, h, r, tone, fib };
}

// ---------------------------------------------------------------- kinds
function genWood(N, R) {
  const W = woodLayer(N, R, { rings: 14, warp: 3, warp2: .9, knots: 2, checks: 7, early: [.5, .35, .22], late: [.26, .155, .085] });
  const P = N * N, M = N - 1, Q = N >> 2;
  for (let y = 0; y < N; y++) { const yo = ((y + Q) & M) * N; for (let x = 0; x < N; x++) { // dirt in low grain
    const i = y * N + x, cav = 1 - ss(.3, .62, W.h[i]), g = (.82 + .18 * W.tone[yo + ((x + 3 * Q) & M)]) * (1 - .3 * cav);
    W.col[3 * i] *= g; W.col[3 * i + 1] *= g; W.col[3 * i + 2] *= g * .97; W.r[i] = clamp01(W.r[i] + .12 * cav); } }
  return { col: W.col, h: W.h, rough: W.r, strength: 3 };
}

function genPlanks(N, R) {
  const P = N * N, M = N - 1, s = N / 1024, B = 3, H = N >> 1;
  const W = woodLayer(N, R, { rings: 26, warp: 4, warp2: 1.1, knots: 7, knotScale: .8, checks: 10, early: [.46, .35, .24], late: [.25, .17, .1] });
  const dirtN = fbm(N, 16, 16, 3, R, .5), wear = W.tone;
  const joists = [N / 6, N / 2, 5 * N / 6], perm = [0, 1, 2].sort(() => R() - .5);
  const cols = [];
  for (let c = 0; c < B; c++) {
    const joints = [joists[perm[c]]]; if (R() < .45) joints.push(joists[(perm[c] + 1 + Math.floor(R() * 2)) % 3]); joints.sort((a, b) => a - b);
    cols.push({ x0: Math.round(c * N / B), x1: Math.round((c + 1) * N / B), joints, boards: joints.map(() => { const b = .8 + R() * .32;
      return { ox: Math.floor(R() * N), oy: Math.floor(R() * N), flip: R() < .5, tint: [b, b * (.95 + R() * .08), b * (.9 + R() * .12)], gray: R() * .35, wear: .6 + R() * .6 }; }) });
  }
  const col = new Float32Array(P * 3), h = new Float32Array(P), r = new Float32Array(P);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = Math.min(B - 1, Math.floor(x * B / N)), C = cols[c], J = C.joints;
    let seg = -1; for (let k = 0; k < J.length; k++) if (y >= J[k]) seg = k; if (seg < 0) seg = J.length - 1;
    const bd = C.boards[seg]; let dY = 1e9; for (let k = 0; k < J.length; k++) dY = Math.min(dY, Math.abs(wrapD(y + .5 - J[k], N)));
    const dE = Math.min(x + .5 - C.x0, C.x1 - x - .5, dY);
    const sx = bd.flip ? bd.ox - x : bd.ox + x, si = ((y + bd.oy) & M) * N + (sx & M), i = y * N + x;
    const gl = (W.col[3 * si] + W.col[3 * si + 1] + W.col[3 * si + 2]) / 3;
    let cr = mix(W.col[3 * si], gl, bd.gray) * bd.tint[0], cg = mix(W.col[3 * si + 1], gl, bd.gray) * bd.tint[1], cb = mix(W.col[3 * si + 2], gl * .95, bd.gray) * bd.tint[2];
    const wr = ss(.35, .8, S(wear, N, x + H, y)) * bd.wear, edge = ss(1.5 * s, 9 * s, dE), dn = dirtN[i];
    const dirt = (1 - ss(1 * s, (9 + 16 * dn) * s, dE)) * .75 + .3 * (1 - wr) * ss(.45, .8, dn);
    const hh = W.h[si] * .55 + .3 - .3 * (1 - edge) * (1 - edge) - .05 * wr, rr = W.r[si] - .2 * wr * edge + .25 * dirt;
    const lift = 1 + .12 * wr * edge, q = .62 * dirt; cr = mix(cr * lift, .11, q); cg = mix(cg * lift, .09, q); cb = mix(cb * lift, .07, q);
    const sp = hashI(i * 31 + 7); if (sp > .985) { const k = 1 - .5 * (sp - .985) / .015; cr *= k; cg *= k; cb *= k; }
    const gap = 1 - ss(.8 * s, 2.2 * s, dE);
    col[3 * i] = mix(cr, .025, gap); col[3 * i + 1] = mix(cg, .02, gap); col[3 * i + 2] = mix(cb, .016, gap);
    h[i] = mix(hh, 0, gap); r[i] = clamp01(mix(rr, 1, gap));
  }
  // Iron nail heads: two per board over each joist, doubled either side of a butt joint.
  const rn = 4.6 * s;
  for (const C of cols) { const bw = C.x1 - C.x0, xs = [C.x0 + bw * .22, C.x1 - bw * .22];
    for (const jy of joists) { const ys = C.joints.includes(jy) ? [jy - 11 * s, jy + 11 * s] : [jy];
      for (const ny0 of ys) for (const nx0 of xs) {
        const nx = nx0 + (R() - .5) * 6 * s, ny = ny0 + (R() - .5) * 6 * s, rs = .4 + R() * .6, R2 = Math.ceil(rn * 2.6);
        for (let dy = -R2; dy <= R2; dy++) for (let dx = -R2; dx <= R2; dx++) {
          const xi = Math.floor(nx) + dx, yi = Math.floor(ny) + dy, d = Math.hypot(xi + .5 - nx, yi + .5 - ny) / rn, i = (yi & M) * N + (xi & M);
          if (d < 1) { const dome = Math.sqrt(1 - d * d), n = S(dirtN, N, xi * 4, yi * 4), ir = .07 + .07 * dome + .04 * n, rf = ss(.45, .7, n) * rs;
            col[3 * i] = mix(ir, .3, rf); col[3 * i + 1] = mix(ir * .95, .15, rf); col[3 * i + 2] = mix(ir * .9, .07, rf);
            h[i] = .46 + .1 * dome; r[i] = .38 + .45 * rf + .1 * (1 - dome); }
          else if (d < 2.6) { const q = (1 - ss(1, 2.6, d)) * .65 * rs; col[3 * i] = mix(col[3 * i], .2, q); col[3 * i + 1] = mix(col[3 * i + 1], .1, q); col[3 * i + 2] = mix(col[3 * i + 2], .05, q);
            if (d < 1.25) h[i] -= .08 * (1 - ss(1, 1.25, d)); r[i] = clamp01(r[i] + .2 * q); }
        } } } }
  return { col, h, rough: r, strength: 3 };
}

function genLacquer(N, R, red) {
  const P = N * N, H = N >> 1, Q = N >> 2;
  const fibre = fbm(N, 96, 3, 1, R), lo = fbm(N, 3, 3, 4, R, .55), peel = fbm(N, 48, 48, 1, R), wearN = fbm(N, 5, 5, 6, R, .58);
  const V1 = makeVor(N, 20, R, .95), V2 = makeVor(N, 56, R, .95), scr = strokes(new Float32Array(P), N, R, 900, { len: [6, 70], bend: 1.5, strength: [.15, .6] });
  const base = red ? [.30, .045, .03] : [.028, .021, .019], under = red ? [.03, .02, .018] : [.36, .06, .035];
  const col = new Float32Array(P * 3), h = new Float32Array(P), r = new Float32Array(P);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, m1 = ss(.42, .62, S(lo, N, x + H, y + Q)), m2 = ss(.55, .7, S(lo, N, x + Q, y + H)), smudge = S(lo, N, x + 3 * Q, y + 3 * Q); let crack = 0;
    if (m1 > 0) { vor(V1, x, y); crack = (1 - ss(0, .045, VF2 - VF1)) * m1; }
    if (m2 > 0) { vor(V2, x, y); crack = Math.max(crack, .7 * (1 - ss(0, .07, VF2 - VF1)) * m2); }
    const wv = wearN[i] + .06 * (peel[i] - .5), wRed = ss(.71, .735, wv), wWood = ss(.8, .83, wv), l = lo[i] - .5;
    let cr = base[0] * (1 + .5 * l) + (red ? 0 : .035 * ss(.5, .9, lo[i])), cg = base[1] * (1 + .3 * l), cb = base[2] * (1 + .25 * l);
    cr = mix(cr, under[0] * (1 + .4 * l), wRed); cg = mix(cg, under[1], wRed); cb = mix(cb, under[2], wRed);
    const wf = .75 + .5 * fibre[i]; cr = mix(cr, .4 * wf, wWood); cg = mix(cg, .28 * wf, wWood); cb = mix(cb, .17 * wf, wWood);
    const cc = crack * (1 - wWood); // cracks read as dull dusty hairlines
    cr = mix(cr, .1 + cr * .3, cc * .6); cg = mix(cg, .075 + cg * .3, cc * .6); cb = mix(cb, .06 + cb * .3, cc * .6);
    const sc = scr[i] * (1 - wWood); cr += .03 * sc; cg += .025 * sc; cb += .022 * sc;
    col[3 * i] = cr; col[3 * i + 1] = cg; col[3 * i + 2] = cb;
    h[i] = .72 + .03 * (peel[i] - .5) + .05 * l - .16 * wRed - .2 * wWood + .08 * wWood * (fibre[i] - .5) - .22 * cc - .02 * sc;
    r[i] = clamp01(mix(mix(.13 + .12 * ss(.4, .85, smudge) + .03 * (peel[i] - .5), .42, wRed), .72, wWood) + .45 * cc + .22 * sc);
  }
  return { col, h, rough: r, strength: 2 };
}

function genCloth(N, R) {
  const P = N * N, T = 64, w = N / T, H = N >> 1, Q = N >> 2;
  const jit = fbm(N, 6, 6, 3, R), JA = .5 * w, slW = noise1(N, T, 10, 2, R), slF = noise1(N, T, 10, 2, R);
  const fibV = fbm(N, 256, 16, 1, R), fibU = fbm(N, 16, 256, 1, R), stainN = fbm(N, 3, 3, 5, R, .55), sootA = fbm(N, 7, 1, 4, R, .55);
  const col = new Float32Array(P * 3), h = new Float32Array(P), r = new Float32Array(P);
  const thr = new Float32Array(T * 2); for (let k = 0; k < T * 2; k++) thr[k] = .8 + .35 * R() * R() + .1 * R();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, xx = x + JA * (jit[i] - .5) * 2, yy = y + JA * (S(jit, N, x + H, y + Q) - .5) * 2;
    const fx = xx / w, ix = Math.floor(fx), tx = fx - ix - .5, iw = ((ix % T) + T) % T;
    const fy = yy / w, iy = Math.floor(fy), ty = fy - iy - .5, jw = ((iy % T) + T) % T;
    const sw = slW[iw * N + y], sf = slF[jw * N + x];
    const thW = .7 + .55 * ss(.6, .95, sw) - .12 * ss(.35, .1, sw), thF = .7 + .55 * ss(.6, .95, sf) - .12 * ss(.35, .1, sf);
    const over = ((iw + jw) & 1) === 0, aw = 2 * Math.abs(tx) / thW, af = 2 * Math.abs(ty) / thF;
    const pw = aw < 1 ? Math.sqrt(1 - aw * aw) : -1, pf = af < 1 ? Math.sqrt(1 - af * af) : -1;
    const zW = pw >= 0 ? (over ? .33 : -.33) * (1 - 4 * ty * ty) + .42 * pw * thW : -9, zF = pf >= 0 ? (over ? -.33 : .33) * (1 - 4 * tx * tx) + .42 * pf * thF : -9;
    let z, lum, rr;
    if (zW < -1 && zF < -1) { z = -.55; lum = .28; rr = 1; }
    else if (zW >= zF) { z = zW; lum = thr[iw] * (.82 + .36 * fibV[i]) * (.62 + .38 * pw) * (1 + .1 * ss(.6, .95, sw)); rr = .86 - .06 * pw; }
    else { z = zF; lum = thr[T + jw] * (.82 + .36 * fibU[i]) * (.62 + .38 * pf) * (1 + .1 * ss(.6, .95, sf)) * .96; rr = .88 - .06 * pf; }
    const t = S(stainN, N, x + H, y + H) - .5; let cr = .68 * lum * (1 + .12 * t), cg = .64 * lum * (1 + .1 * t), cb = .56 * lum * (1 + .06 * t);
    // tide-marked stains and soot running down from the roof line
    const sn = stainN[i], st = ss(.62, .72, sn), tide = Math.exp(-(((sn - .625) / .018) ** 2)) * .6 + st * .35, st2 = ss(.6, .8, S(stainN, N, x + Q, y + 3 * Q)) * .45;
    cr *= 1 - .3 * tide - .25 * st2; cg *= 1 - .36 * tide - .3 * st2; cb *= 1 - .5 * tide - .38 * st2;
    const soot = ss(.45, .85, sootA[i]) * ss(.3, .75, S(stainN, N, x + 3 * Q, y + Q)) * .7; cr = mix(cr, .06, soot); cg = mix(cg, .055, soot); cb = mix(cb, .05, soot);
    col[3 * i] = cr; col[3 * i + 1] = cg; col[3 * i + 2] = cb;
    h[i] = (z + .6) / 1.4; r[i] = clamp01(rr + .06 * soot - .04 * tide);
  }
  return { col, h, rough: r, strength: 2.4 };
}

function genBronze(N, R) {
  const P = N * N, H = N >> 1, Q = N >> 2;
  const lo = fbm(N, 4, 4, 4, R, .5), det = fbm(N, 24, 24, 4, R, .5), pitN = fbm(N, 128, 128, 1, R);
  const scr = strokes(new Float32Array(P), N, R, 520, { len: [15, 160], dir: R() * Math.PI, spread: 1.2, bend: .6, strength: [.35, 1] });
  strokes(scr, N, R, 260, { len: [4, 30], strength: [.2, .7] });
  const col = new Float32Array(P * 3), h = new Float32Array(P), r = new Float32Array(P), m = new Float32Array(P);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, gr = hashI(i * 13 + 5) - .5, pit = ss(.27, .14, pitN[i]), base = .62 * lo[i] + .38 * det[i];
    const pat = Math.max(ss(.5, .36, base + .12 * (det[i] - .5)), pit * .95), pu = ss(.66, .78, S(det, N, x + H, y + Q)) * pat;
    const cup = ss(.58, .44, base) * (1 - pat), tv = S(lo, N, x + H, y + H);
    let cr = mix(.72, .44, .3 + .6 * tv), cg = mix(.53, .31, .3 + .6 * tv), cb = mix(.32, .17, .3 + .6 * tv);
    cr = mix(cr, .32, cup * .8); cg = mix(cg, .17, cup * .8); cb = mix(cb, .1, cup * .8);
    const vl = det[i], az = ss(.55, .8, S(lo, N, x + Q, y + 3 * Q)) * .6; let vr = mix(.2, .44, vl), vg = mix(.42, .66, vl), vb = mix(.33, .55, vl);
    vr = mix(vr, .2, az); vg = mix(vg, .42, az); vb = mix(vb, .55, az); const gv = 1 + .2 * gr;
    cr = mix(cr, vr * gv, pat); cg = mix(cg, vg * gv, pat); cb = mix(cb, vb * gv, pat);
    const sc = scr[i] * (1 - pat * .85); cr = mix(cr, .92, sc * .6); cg = mix(cg, .72, sc * .6); cb = mix(cb, .46, sc * .6);
    col[3 * i] = cr; col[3 * i + 1] = cg; col[3 * i + 2] = cb;
    h[i] = .35 + .35 * lo[i] + .22 * det[i] - .3 * pit + .14 * pu + .02 * gr - .03 * sc;
    r[i] = clamp01(mix(mix(.26 + .24 * tv, .62, cup), .86 + .08 * gr, pat) - .12 * sc);
    m[i] = clamp01(mix(mix(1, .45, cup), 0, pat) + .2 * sc);
  }
  return { col, h, rough: r, metal: m, strength: 2.6 };
}

function genStone(N, R) {
  const P = N * N, M = N - 1, s = N / 1024, H = N >> 1, Q = N >> 2;
  const lo = fbm(N, 3, 3, 4, R, .55), mid = fbm(N, 16, 16, 3, R, .5), grain = fbm(N, 256, 256, 1, R), VC = makeVor(N, 7, R, .9);
  const col = new Float32Array(P * 3), h = new Float32Array(P), r = new Float32Array(P);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, cm = ss(.5, .62, S(lo, N, x + H, y + Q)); let crack = 0; if (cm > 0) { vor(VC, x, y); crack = (1 - ss(0, .035, VF2 - VF1)) * cm; }
    const g = grain[i], d = ss(.45, .75, S(lo, N, x + Q, y + H)), fine = hashI(i * 7 + 3);
    let cr = mix(.40, .33, mid[i]), cg = mix(.33, .31, mid[i]), cb = mix(.25, .27, mid[i]);
    const b = (1 + .25 * (lo[i] - .5)) * (1 - .3 * d); cr *= b; cg *= b; cb *= b;
    if (g > .66) { const q = ss(.66, .8, g) * .5; cr = mix(cr, .58, q); cg = mix(cg, .52, q); cb = mix(cb, .43, q); }
    if (g < .3) { const q = ss(.3, .18, g) * .45; cr *= 1 - q; cg *= 1 - q; cb *= 1 - q; }
    const fk = fine > .9 ? .22 : fine < .08 ? -.2 : 0; cr *= 1 + fk; cg *= 1 + fk; cb *= 1 + fk;
    cr = mix(cr, .1, crack * .75); cg = mix(cg, .085, crack * .75); cb = mix(cb, .07, crack * .75);
    col[3 * i] = cr; col[3 * i + 1] = cg; col[3 * i + 2] = cb;
    h[i] = .4 + .2 * (lo[i] - .5) + .14 * (mid[i] - .5) + .1 * (g - .5) + .03 * (fine - .5) - .25 * crack;
    r[i] = clamp01(.9 + .06 * (g - .5) - .12 * d + .1 * crack);
  }
  // Pebbles: power-law sizes, irregular outline from noise, partly buried, with a dark soil ring.
  const pal = [[.46, .45, .42], [.45, .36, .27], [.52, .43, .3], [.27, .26, .24], [.6, .58, .53], [.38, .33, .3]];
  for (let n = 0; n < 340; n++) {
    const cx = R() * N, cy = R() * N, rad = (2.5 + 22 * R() ** 2.6) * s, asp = .6 + R() * .4, rot = R() * Math.PI, ca = Math.cos(rot), sa = Math.sin(rot);
    const pc = pal[Math.floor(R() * pal.length)], pb = .8 + .35 * R(), bury = .15 + .45 * R(), hs = .1 + .3 * Math.min(1, rad / (14 * s)), h0 = h[(Math.floor(cy) & M) * N + (Math.floor(cx) & M)];
    const E = Math.ceil(rad * 1.5);
    for (let dy = -E; dy <= E; dy++) for (let dx = -E; dx <= E; dx++) {
      const xi = Math.floor(cx) + dx, yi = Math.floor(cy) + dy, i = (yi & M) * N + (xi & M), px = xi + .5 - cx, py = yi + .5 - cy;
      const a = (px * ca + py * sa) / rad, b = (-px * sa + py * ca) / (rad * asp), rr = Math.sqrt(a * a + b * b) * (1 + .28 * (mid[i] - .5) + .1 * (grain[i] - .5));
      if (rr < 1) { const dome = Math.sqrt(1 - rr * rr), top = h0 + hs * (dome - bury);
        if (top > h[i]) { const sh = (.78 + .3 * grain[i]) * pb * (1 - .35 * ss(.6, 1, rr)) * (1 + .1 * (hashI(i) - .5));
          col[3 * i] = pc[0] * sh; col[3 * i + 1] = pc[1] * sh; col[3 * i + 2] = pc[2] * sh; h[i] = top; r[i] = .5 + .2 * grain[i] + .15 * ss(.7, 1, rr); } }
      else if (rr < 1.45) { const q = (1 - ss(1, 1.45, rr)) * .4; col[3 * i] *= 1 - q; col[3 * i + 1] *= 1 - q; col[3 * i + 2] *= 1 - q; }
    }
  }
  const straw = strokes(new Float32Array(P), N, R, 70, { len: [10, 50], bend: .4, strength: [.4, .9] });
  for (let i = 0; i < P; i++) if (straw[i] > .05) { const q = straw[i] * .8; col[3 * i] = mix(col[3 * i], .55, q); col[3 * i + 1] = mix(col[3 * i + 1], .45, q); col[3 * i + 2] = mix(col[3 * i + 2], .26, q); h[i] += .03 * q; }
  return { col, h, rough: r, strength: 4.5 };
}

function genLeather(N, R) {
  const P = N * N, H = N >> 1, Q = N >> 2;
  // Pebbled grain = network of fine creases from ridged noise; larger flex creases from anisotropic ridged fbm.
  const gN = fbm(N, 64, 64, 2, R, .6), cA = fbm(N, 4, 12, 4, R, .55), cB = fbm(N, 14, 5, 3, R, .5), lo = fbm(N, 3, 3, 4, R, .5);
  const scuff = strokes(new Float32Array(P), N, R, 220, { len: [8, 60], bend: .8, strength: [.2, .8] });
  const col = new Float32Array(P * 3), h = new Float32Array(P), r = new Float32Array(P);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, gv = 1 - Math.abs(2 * gN[i] - 1), net = gv * gv * gv * gv, bump = 1 - net, ca = 1 - Math.abs(2 * cA[i] - 1), cb = 1 - Math.abs(2 * cB[i] - 1);
    const crease = Math.max(ca ** 14, .7 * cb ** 18), wr = ss(.5, .78, S(lo, N, x + H, y + Q)), l = lo[i], fine = hashI(i * 3 + 1) - .5;
    let cr = mix(.19, .36, l), cg = mix(.105, .21, l), cb2 = mix(.055, .11, l);
    const top = wr * bump; cr = mix(cr, .5, top * .45); cg = mix(cg, .33, top * .45); cb2 = mix(cb2, .19, top * .45);
    const gd = .8 + .2 * bump; cr *= gd; cg *= gd; cb2 *= gd;
    cr = mix(cr, .07, crease * .75); cg = mix(cg, .04, crease * .75); cb2 = mix(cb2, .02, crease * .75);
    const sc = scuff[i]; cr = mix(cr, .42, sc * .5); cg = mix(cg, .32, sc * .5); cb2 = mix(cb2, .24, sc * .5);
    col[3 * i] = cr; col[3 * i + 1] = cg; col[3 * i + 2] = cb2;
    h[i] = .55 + .12 * bump + .12 * (l - .5) - .32 * crease + .02 * fine - .05 * sc;
    r[i] = clamp01(.62 - .22 * top + .25 * crease + .25 * sc + .04 * fine);
  }
  return { col, h, rough: r, strength: 2.4 };
}

const GEN = { wood: genWood, planks: genPlanks, lacquer: (N, R) => genLacquer(N, R, false), redlacquer: (N, R) => genLacquer(N, R, true), cloth: genCloth, bronze: genBronze, stone: genStone, leather: genLeather };

// ---------------------------------------------------------------- packing
function tex(data, N, srgb) {
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
function gray(a, N) { const out = new Uint8ClampedArray(N * N * 4); for (let i = 0, j = 0; i < a.length; i++, j += 4) { const v = a[i] * 255; out[j] = v; out[j + 1] = v; out[j + 2] = v; out[j + 3] = 255; } return new Uint8Array(out.buffer); }
// Sobel → tangent-space normal (OpenGL convention: +X = +U, +Y = +V; DataTexture rows run along +V).
function normals(h, N, strength) {
  const out = new Uint8ClampedArray(N * N * 4), M = N - 1, k = strength * N / 1024 / 8; // strength = relief depth in texels at 1024²
  for (let y = 0; y < N; y++) { const ym = ((y - 1) & M) * N, y0 = y * N, yp = ((y + 1) & M) * N;
    for (let x = 0; x < N; x++) { const xm = (x - 1) & M, xp = (x + 1) & M;
      const dx = (h[ym + xp] + 2 * h[y0 + xp] + h[yp + xp]) - (h[ym + xm] + 2 * h[y0 + xm] + h[yp + xm]);
      const dy = (h[yp + xm] + 2 * h[yp + x] + h[yp + xp]) - (h[ym + xm] + 2 * h[ym + x] + h[ym + xp]);
      const nx = -dx * k, ny = -dy * k, il = 1 / Math.sqrt(nx * nx + ny * ny + 1), j = (y0 + x) * 4;
      out[j] = (nx * il + 1) * 127.5; out[j + 1] = (ny * il + 1) * 127.5; out[j + 2] = (il + 1) * 127.5; out[j + 3] = 255; } }
  return new Uint8Array(out.buffer);
}

/** Returns cached {map, height, normal, roughness, metalness|null, size, ms} for a surface kind. */
export function surface(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const real = ALIAS[kind] || (GEN[kind] ? kind : 'stone');
  if (real !== kind && cache.has(real)) { cache.set(kind, cache.get(real)); return cache.get(kind); }
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now(), N = SIZE, R = prng(hashStr(real) ^ 0x9e3779b9);
  const d = GEN[real](N, R), P = N * N, cc = new Uint8ClampedArray(P * 4), col = d.col;
  for (let i = 0, j = 0, q = 0; i < P; i++, j += 4, q += 3) { cc[j] = col[q] * 255; cc[j + 1] = col[q + 1] * 255; cc[j + 2] = col[q + 2] * 255; cc[j + 3] = 255; }
  const c = new Uint8Array(cc.buffer);
  const out = { kind: real, size: N, map: tex(c, N, true), height: tex(gray(d.h, N), N, false), normal: tex(normals(d.h, N, d.strength), N, false),
    roughness: tex(gray(d.rough, N), N, false), metalness: d.metal ? tex(gray(d.metal, N), N, false) : null };
  out.ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  cache.set(real, out); cache.set(kind, out); return out;
}
/** Generate several kinds up front (e.g. behind a loading screen). Returns total ms. */
export function preloadSurfaces(kinds = SURFACE_KINDS) { let ms = 0; for (const k of kinds) ms += cache.has(k) ? 0 : surface(k).ms; return ms; }
