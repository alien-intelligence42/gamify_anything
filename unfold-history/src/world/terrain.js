// Ground: a wide loess plain round the camp, rising to terraces and the long ridge of Lishan
// to the south. The ground shader is fully procedural in world space (no tiling):
// wet loess mud, churned ruts along the paths, straw litter, dead winter grass outside the
// palisade, puddles that mirror the sky, and rain rings on every puddle.
import * as THREE from 'three';
import { G } from '../render/hooks.js';
import { NOISE } from '../render/sky.js';
import { CAMP, PATHS, TENTS, GREAT_TENT, INNER } from './layout.js';

// --------------------------------------------------------------- height
function hsh(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vn(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hsh(ix, iz), b = hsh(ix + 1, iz), c = hsh(ix, iz + 1), d = hsh(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbmJ(x, z, oct = 5) { let a = 0.5, s = 0; for (let i = 0; i < oct; i++) { s += a * vn(x, z); x = x * 2.03 + 17.1; z = z * 2.03 - 9.3; a *= 0.5; } return s; }

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function heightAt(x, z) {
  // flat camp pad, gently draining toward the north-east
  let h = 0.04 * (fbmJ(x * 0.08, z * 0.08, 3) - 0.5) + (x + z) * -0.0015;
  // outside the palisade the land rolls
  const ox = Math.max(0, Math.abs(x) - 95), oz = Math.max(0, Math.abs(z) - 75);
  let out = smooth(0, 90, Math.hypot(ox, oz));
  // the east road stays level all the way out
  out *= 1 - Math.exp(-(z * z) / 300) * smooth(60, 120, x) * (1 - smooth(260, 360, x));
  h += out * (fbmJ(x * 0.012, z * 0.012, 4) - 0.3) * 16;
  // loess terraces rising south toward Lishan
  const s = smooth(80, 420, z);
  h += s * s * 120 + s * (fbmJ(x * 0.02, z * 0.02, 4) - 0.5) * 30;
  // a gully south of the postern: the escape runs down it
  const gx = x - (-58 - (z - 60) * 0.3);
  if (z > 50 && z < 260) h -= 4.5 * Math.exp(-(gx * gx) / 120) * smooth(50, 90, z) * (1 - smooth(200, 260, z));
  // terraces to the north fall away toward the Wei
  h -= smooth(90, 400, -z) * 18;
  return h;
}

// --------------------------------------------------------------- layout mask (paths, footprints)
// R: trampled path, G: under a roof (dry), B: grass amount, A: inside the camp
const MASK_SIZE = 1024, MASK_EXTENT = 340; // metres covered, centred on the origin (x -170..170, z -170..170)
function buildMask() {
  const c = document.createElement('canvas');
  c.width = c.height = MASK_SIZE;
  const g = c.getContext('2d');
  const k = MASK_SIZE / MASK_EXTENT;
  const X = (x) => (x + MASK_EXTENT / 2) * k, Z = (z) => (z + MASK_EXTENT / 2) * k;
  g.fillStyle = 'rgb(0,0,255)';
  g.fillRect(0, 0, MASK_SIZE, MASK_SIZE);
  // camp: little grass, all trodden earth
  g.filter = 'blur(14px)';
  g.fillStyle = 'rgb(40,0,0)';
  g.fillRect(X(CAMP.x0 - 6), Z(CAMP.z0 - 6), (CAMP.x1 - CAMP.x0 + 12) * k, (CAMP.z1 - CAMP.z0 + 12) * k);
  g.filter = 'blur(6px)';
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = 'rgb(200,0,0)';
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const p of PATHS) {
    g.lineWidth = p.w * k;
    g.beginPath();
    p.pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
    g.stroke();
  }
  // plaza and tent compound: heavily trodden
  g.fillStyle = 'rgb(120,0,0)';
  g.fillRect(X(-16), Z(-13), 38 * k, 26 * k);
  g.fillRect(X(INNER.x0), Z(INNER.z0), (INNER.x1 - INNER.x0) * k, (INNER.z1 - INNER.z0) * k);
  // dry under roofs
  g.globalCompositeOperation = 'source-over';
  g.filter = 'blur(2px)';
  g.fillStyle = 'rgba(0,255,0,1)';
  const gt = GREAT_TENT;
  g.fillRect(X(gt.x - gt.w / 2), Z(gt.z - gt.d / 2), gt.w * k, gt.d * k);
  for (const t of TENTS) {
    g.save(); g.translate(X(t.x), Z(t.z)); g.rotate(t.rot);
    g.fillRect(-t.w / 2 * k, -t.d / 2 * k, t.w * k, t.d * k);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  return tex;
}

// --------------------------------------------------------------- ground shader
const GROUND_PARS = /* glsl */`
uniform sampler2D tMask;
uniform float uMaskExtent;
uniform float uWet;
uniform float uRain;
uniform float uTime;
varying vec3 vGWorld;
${NOISE}
float ridged( vec2 p ) { return 1.0 - abs( vnoise( p ) * 2.0 - 1.0 ); }
// ground height detail (metres) used for normals and puddle pooling
float gHeight( vec2 p, float path ) {
  float h = fbm4( p * 0.6 ) * 0.10 + fbm4( p * 3.1 ) * 0.025 + vnoise( p * 14.0 ) * 0.006;
  // ruts along the paths: parallel wheel tracks and boot prints
  float ruts = ridged( vec2( p.x * 0.05, p.y * 1.4 ) + fbm4( p * 0.3 ) * 0.8 );
  float prints = smoothstep( 0.55, 0.85, vnoise( p * 5.3 ) ) * 0.02;
  h -= path * ( ruts * 0.05 + prints );
  return h;
}
// one sparse layer of rain rings: each cell gets a new drop every cycle, crest fades as it grows
vec2 rainRings( vec2 p, float t ) {
  vec2 acc = vec2( 0.0 );
  for ( int L = 0; L < 2; L++ ) {
    vec2 q = p * ( L == 0 ? 3.0 : 4.7 ) + float( L ) * 7.31;
    vec2 cell = floor( q );
    for ( int j = -1; j <= 1; j++ ) for ( int i = -1; i <= 1; i++ ) {
      vec2 c = cell + vec2( i, j );
      float rnd = hash12( c );
      float period = 0.9 + rnd * 0.6;
      float ph = fract( t / period + rnd * 7.0 );
      vec2 ctr = c + vec2( hash12( c + 3.7 ), hash12( c + 9.1 ) );
      vec2 dv = q - ctr;
      float r = length( dv );
      float rad = ph * 0.9;
      float x = ( r - rad ) * 18.0;
      float crest = exp( -x * x ) * ( 1.0 - ph ) * ( 1.0 - ph );
      acc += ( r > 1e-4 ? dv / r : vec2( 0.0 ) ) * cos( x * 2.0 ) * crest;
    }
  }
  return acc * 0.35;
}
`;

export function createGround() {
  const size = 1600, seg = 400;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  // concentrate resolution near the camp: remap with a soft power curve
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), z = pos.getZ(i);
    const r = Math.hypot(x, z) / (size / 2), k = r > 0 ? Math.pow(r, 1.7) / r : 0;
    x *= k; z *= k;
    pos.setXYZ(i, x, heightAt(x, z), z);
  }
  geo.computeVertexNormals();

  const mask = buildMask();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, G);
    shader.uniforms.tMask = { value: mask };
    shader.uniforms.uMaskExtent = { value: MASK_EXTENT };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGWorld;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvGWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GROUND_PARS)
      .replace('#include <map_fragment>', /* glsl */`
  vec2 wp = vGWorld.xz;
  vec4 mk = texture2D( tMask, wp / uMaskExtent + 0.5 );
  float path = clamp( mk.r * 1.4, 0.0, 1.0 );
  float roof = mk.g;
  float grassAmt = mk.b * smoothstep( 0.2, 0.7, fbm4( wp * 0.08 ) + 0.25 );
  float wet = uWet * ( 1.0 - roof );

  float hC = gHeight( wp, path );
  float e = 0.03;
  float hX = gHeight( wp + vec2( e, 0.0 ), path );
  float hZ = gHeight( wp + vec2( 0.0, e ), path );
  vec3 nDetail = normalize( vec3( -( hX - hC ) / e, 1.0, -( hZ - hC ) / e ) );

  // loess: pale ochre when dry, deep umber when soaked; trampled paths darker and churned
  float n1 = fbm4( wp * 0.35 ), n2 = vnoise( wp * 7.0 ), n3 = fbm4( wp * 1.7 + 4.0 );
  vec3 dryEarth = mix( vec3( 0.42, 0.33, 0.22 ), vec3( 0.50, 0.41, 0.28 ), n1 );
  vec3 churned = mix( vec3( 0.20, 0.15, 0.10 ), vec3( 0.28, 0.21, 0.14 ), n3 );
  vec3 alb = mix( dryEarth, churned, smoothstep( 0.1, 0.7, path + ( n3 - 0.5 ) * 0.4 ) );
  // straw and chaff litter in the camp
  float straw = smoothstep( 0.78, 0.9, vnoise( vec2( wp.x * 9.0 + wp.y * 3.0, wp.y * 2.0 ) ) ) * ( 1.0 - path * 0.6 ) * ( 1.0 - mk.b * 0.6 );
  alb = mix( alb, vec3( 0.55, 0.45, 0.26 ), straw * 0.6 );
  // dead winter grass
  vec3 grass = mix( vec3( 0.36, 0.30, 0.17 ), vec3( 0.45, 0.38, 0.22 ), n2 );
  alb = mix( alb, grass, grassAmt * 0.85 );
  // pebbles
  float peb = smoothstep( 0.82, 0.9, vnoise( wp * 11.0 ) );
  alb = mix( alb, vec3( 0.40, 0.38, 0.35 ), peb * 0.5 * ( 1.0 - grassAmt ) );
  alb *= 0.9 + 0.2 * n2;

  // puddles pool in the low spots of the ruts and churned ground
  float pool = smoothstep( 0.0, 0.06, -hC + 0.02 * path + ( fbm4( wp * 0.18 ) - 0.5 ) * 0.10 + 0.012 );
  float puddle = smoothstep( 0.35, 0.65, pool ) * smoothstep( 0.2, 0.6, path + 0.15 ) * wet;
  float damp = wet * ( 0.65 + 0.35 * path );

  alb *= mix( 1.0, 0.5, damp );          // soaked earth is dark
  alb = mix( alb, alb * 0.55 + vec3( 0.02, 0.018, 0.015 ), puddle );  // shallow rim shows the wet bed, deeper goes murky
  diffuseColor.rgb = alb;
  float gRough = mix( 0.95, 0.55, damp * ( 1.0 - grassAmt * 0.7 ) );
  gRough = mix( gRough, 0.03, puddle );
  float gPuddle = puddle;
  vec3 gNormalW = normalize( mix( nDetail, vec3( 0.0, 1.0, 0.0 ), puddle ) );
  // rain rings on standing water
  vec2 rings = rainRings( wp, uTime ) * uRain * puddle;
  // fine splash pitting on wet mud
  float pit = ( vnoise( wp * 38.0 + floor( uTime * 8.0 ) * 1.7 ) - 0.5 ) * 0.25 * uRain * damp * ( 1.0 - puddle );
  gNormalW = normalize( gNormalW + vec3( rings.x + pit, 0.0, rings.y + pit ) );
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', /* glsl */`
  normal = normalize( ( viewMatrix * vec4( gNormalW, 0.0 ) ).xyz );
`);
  };
  mat.customProgramCacheKey = () => 'ground-v1';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  return mesh;
}

// Distant ranges: Lishan to the south, low loess ridges round the rest of the horizon.
// Lit by the same sky and fog, so they melt into the haze.
export function createRanges() {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x24404a, roughness: 1 });
  const ring = (radius, height, rough, seed, arc0, arc1, seg = 220) => {
    const pts = [];
    const geo = new THREE.BufferGeometry();
    const verts = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const a = arc0 + (arc1 - arc0) * (i / seg);
      const x = Math.cos(a), z = Math.sin(a);
      const n = fbmJ(i * rough * 0.05 + seed, seed * 3.1, 5);
      const env = Math.pow(Math.sin(Math.PI * (i / seg)), 0.6);
      const h = height * (0.25 + 1.2 * Math.pow(n, 1.6)) * env;
      const r = radius * (0.95 + 0.1 * fbmJ(i * 0.02, seed));
      verts.push(x * r, -20, z * r, x * r, h, z * r, x * (r + 300), h * 0.6, z * (r + 300));
      pts.push(h);
    }
    for (let i = 0; i < seg; i++) {
      const a = i * 3, b = (i + 1) * 3;
      idx.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    group.add(m);
  };
  // Lishan: a long, high ridge in the south (+z)
  ring(1500, 420, 1.3, 2.0, Math.PI * 0.18, Math.PI * 0.86);
  ring(2300, 520, 0.9, 5.0, Math.PI * 0.1, Math.PI * 0.95);
  // Stagger the western silhouettes like successive washes. The same height
  // fog fills the valleys, so the ridges move naturally as the camera turns.
  ring(2100, 535, 1.15, 3.7, Math.PI * 0.55, Math.PI * 1.57, 540);
  ring(1200, 205, 1.6, 11.2, Math.PI * 0.6, Math.PI * 1.46, 410);
  // low ridges elsewhere
  ring(1900, 90, 2.0, 9.0, Math.PI * 0.86, Math.PI * 2.18);
  return group;
}
