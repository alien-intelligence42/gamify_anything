// GPU texture generator: each material is a small GLSL function evaluated once into tileable
// render targets with mipmaps (albedo · ao/roughness/height · normal). Generated at load in
// milliseconds, no image files, no aliasing at distance.
import * as THREE from 'three';

const LIB = /* glsl */`
float hash12( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
vec2 hash22( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.xx + p3.yz ) * p3.zy ); }
// periodic value noise: per = lattice period (integer)
float pn( vec2 p, vec2 per ) {
  vec2 i = floor( p ), f = fract( p ); vec2 u = f * f * ( 3.0 - 2.0 * f );
  float a = hash12( mod( i, per ) ), b = hash12( mod( i + vec2( 1, 0 ), per ) );
  float c = hash12( mod( i + vec2( 0, 1 ), per ) ), d = hash12( mod( i + vec2( 1, 1 ), per ) );
  return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y );
}
float pfbm( vec2 uv, vec2 per, int oct ) {
  float s = 0.0, a = 0.5;
  vec2 p = uv * per;
  for ( int i = 0; i < 8; i++ ) { if ( i >= oct ) break; s += a * pn( p, per ); p *= 2.0; per *= 2.0; a *= 0.5; }
  return s / ( 1.0 - pow( 0.5, float( oct ) ) );
}
// periodic voronoi: x = F1, y = F2, z = cell id random
vec3 pvor( vec2 uv, vec2 per ) {
  vec2 p = uv * per; vec2 i = floor( p ), f = fract( p );
  float f1 = 8.0, f2 = 8.0; float id = 0.0;
  for ( int y = -1; y <= 1; y++ ) for ( int x = -1; x <= 1; x++ ) {
    vec2 g = vec2( x, y ); vec2 c = mod( i + g, per );
    vec2 o = hash22( c ); float d = length( g + o - f );
    if ( d < f1 ) { f2 = f1; f1 = d; id = hash12( c + 7.7 ); } else if ( d < f2 ) f2 = d;
  }
  return vec3( f1, f2, id );
}
vec3 toSRGB( vec3 c ) { c = clamp( c, 0.0, 1.0 ); return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) ); }
`;

const VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

let quad, qScene, qCam;
function draw(renderer, mat, target) {
  if (!quad) {
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    quad.frustumCulled = false;
    qScene = new THREE.Scene(); qScene.add(quad);
    qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  quad.material = mat;
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(qScene, qCam);
  renderer.setRenderTarget(prev);
}

function target(size, srgb) {
  const t = new THREE.WebGLRenderTarget(size, size, {
    type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8,
  });
  t.texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

/**
 * body: GLSL defining `void surface( vec2 uv, out vec3 albedo, out float rough, out float height, out float ao )`
 * albedo is linear. Returns { map, orm, normalMap } textures.
 */
export function generate(renderer, body, { size = 1024, normalScale = 1 } = {}) {
  const common = LIB + body;
  const albedoT = target(size, true), ormT = target(size, false), nrmT = target(size, false);
  const m1 = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: common + `varying vec2 vUv; void main(){ vec3 a; float r, h, o; surface( vUv, a, r, h, o ); gl_FragColor = vec4( clamp( a, 0.0, 1.0 ), 1.0 ); }`,
    depthTest: false, depthWrite: false,
  });
  const m2 = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: common + `varying vec2 vUv; void main(){ vec3 a; float r, h, o; surface( vUv, a, r, h, o ); gl_FragColor = vec4( o, r, h, 1.0 ); }`,
    depthTest: false, depthWrite: false,
  });
  const m3 = new THREE.ShaderMaterial({
    vertexShader: VERT,
    uniforms: { tH: { value: ormT.texture }, uTexel: { value: 1 / size }, uScale: { value: normalScale * size / 256 } },
    fragmentShader: /* glsl */`
      uniform sampler2D tH; uniform float uTexel; uniform float uScale; varying vec2 vUv;
      float H( vec2 o ) { return texture2D( tH, fract( vUv + o * uTexel ) ).b; }
      void main() {
        float l = H( vec2( -1, 0 ) ), r = H( vec2( 1, 0 ) ), d = H( vec2( 0, -1 ) ), u = H( vec2( 0, 1 ) );
        vec3 n = normalize( vec3( ( l - r ) * uScale, ( d - u ) * uScale, 1.0 ) );
        gl_FragColor = vec4( n * 0.5 + 0.5, 1.0 );
      }`,
    depthTest: false, depthWrite: false,
  });
  ormT.texture.generateMipmaps = false; // sampled exactly for the normal pass first
  ormT.texture.minFilter = THREE.NearestFilter;
  draw(renderer, m1, albedoT);
  draw(renderer, m2, ormT);
  draw(renderer, m3, nrmT);
  // now let the orm map mip like the others
  const orm2 = target(size, false);
  const copy = new THREE.ShaderMaterial({ vertexShader: VERT, uniforms: { t: { value: ormT.texture } }, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D( t, vUv ); }', depthTest: false, depthWrite: false });
  draw(renderer, copy, orm2);
  ormT.dispose();
  [m1, m2, m3, copy].forEach((m) => m.dispose());
  return { map: albedoT.texture, orm: orm2.texture, normalMap: nrmT.texture };
}

// ------------------------------------------------------------------ the material library
export const SURFACES = {
  // undyed hemp canvas for soldiers' tents; v runs up the wall (grime at the bottom)
  canvas: /* glsl */`
void surface( vec2 uv, out vec3 albedo, out float rough, out float height, out float ao ) {
  vec2 w = uv * 160.0;
  float warp = 0.5 + 0.5 * sin( w.x * 6.2831853 ), weft = 0.5 + 0.5 * sin( w.y * 6.2831853 );
  float checker = step( 0.5, fract( floor( w.x ) * 0.5 + floor( w.y ) * 0.5 ) );
  float weave = mix( warp, weft, checker );
  float slub = pfbm( vec2( uv.x * 4.0, uv.y * 0.25 ), vec2( 32.0, 4.0 ), 3 );
  float stains = pfbm( uv, vec2( 6.0 ), 5 );
  float patchM = step( 0.86, pvor( uv, vec2( 5.0 ) ).z ) * step( pvor( uv, vec2( 5.0 ) ).x, 0.42 );
  vec3 base = mix( vec3( 0.44, 0.39, 0.30 ), vec3( 0.55, 0.49, 0.38 ), slub );
  base = mix( base, base * vec3( 0.78, 0.74, 0.70 ), smoothstep( 0.45, 0.75, stains ) );
  base = mix( base, vec3( 0.36, 0.31, 0.24 ), patchM * 0.8 );
  albedo = base * ( 0.86 + 0.14 * weave );
  rough = 0.86 + 0.08 * weave;
  height = weave * 0.35 + slub * 0.2 + patchM * 0.15;
  ao = 0.85 + 0.15 * weave;
}`,
  // the great tent: heavy dyed felt-and-canvas, near black with a red cast
  darkcloth: /* glsl */`
void surface( vec2 uv, out vec3 albedo, out float rough, out float height, out float ao ) {
  vec2 w = uv * 200.0;
  float weave = mix( 0.5 + 0.5 * sin( w.x * 6.2831853 ), 0.5 + 0.5 * sin( w.y * 6.2831853 ), step( 0.5, fract( floor( w.x ) * 0.5 + floor( w.y ) * 0.5 ) ) );
  float fade = pfbm( uv, vec2( 5.0 ), 5 );
  float felt = pfbm( uv, vec2( 48.0 ), 4 );
  vec3 base = mix( vec3( 0.075, 0.045, 0.038 ), vec3( 0.16, 0.085, 0.06 ), smoothstep( 0.3, 0.8, fade ) );
  albedo = base * ( 0.85 + 0.25 * felt ) * ( 0.9 + 0.1 * weave );
  rough = 0.8 + 0.1 * felt;
  height = weave * 0.3 + felt * 0.4;
  ao = 1.0;
}`,
  // split logs with bark, for the palisade (u around, v along)
  bark: /* glsl */`
void surface( vec2 uv, out vec3 albedo, out float rough, out float height, out float ao ) {
  vec2 p = vec2( uv.x * 8.0, uv.y * 2.0 );
  float ridges = pfbm( vec2( uv.x * 1.0, uv.y * 0.12 ), vec2( 24.0, 3.0 ), 4 );
  float cracks = pvor( vec2( uv.x, uv.y * 0.25 ), vec2( 18.0, 6.0 ) ).x;
  float plates = smoothstep( 0.05, 0.3, cracks );
  float moss = smoothstep( 0.6, 0.8, pfbm( uv, vec2( 4.0, 8.0 ), 4 ) );
  vec3 base = mix( vec3( 0.13, 0.10, 0.08 ), vec3( 0.30, 0.25, 0.20 ), ridges * plates );
  base = mix( base, vec3( 0.16, 0.17, 0.10 ), moss * 0.5 );
  albedo = base;
  rough = 0.92;
  height = plates * 0.6 + ridges * 0.4;
  ao = 0.6 + 0.4 * plates;
}`,
  // adzed timber: posts, planks, cart beds, tables underneath the lacquer
  timber: /* glsl */`
void surface( vec2 uv, out vec3 albedo, out float rough, out float height, out float ao ) {
  float n = pfbm( vec2( uv.x * 2.0, uv.y * 0.25 ), vec2( 16.0, 2.0 ), 5 );
  float rings = sin( ( uv.x * 40.0 + n * 6.0 ) * 6.2831853 ) * 0.5 + 0.5;
  float grain = pfbm( vec2( uv.x * 1.0, uv.y * 0.05 ), vec2( 128.0, 2.0 ), 3 );
  float adze = pn( vec2( uv.x * 6.0, uv.y * 24.0 ), vec2( 6.0, 24.0 ) );
  float weather = pfbm( uv, vec2( 3.0 ), 4 );
  vec3 base = mix( vec3( 0.25, 0.17, 0.11 ), vec3( 0.42, 0.31, 0.21 ), rings * 0.5 + grain * 0.5 );
  base = mix( base, vec3( 0.36, 0.34, 0.31 ), smoothstep( 0.55, 0.8, weather ) * 0.6 );  // silvered
  albedo = base * ( 0.9 + 0.1 * adze );
  rough = 0.78 + 0.1 * grain;
  height = grain * 0.4 + adze * 0.4 + rings * 0.2;
  ao = 1.0;
}`,
  // woven reed mat (xi) on which the feast sits
  mat: /* glsl */`
void surface( vec2 uv, out vec3 albedo, out float rough, out float height, out float ao ) {
  vec2 w = uv * vec2( 48.0, 48.0 );
  vec2 c = floor( w ); vec2 f = fract( w );
  float dir = mod( c.x + c.y, 2.0 );
  float strand = dir > 0.5 ? sin( f.x * 3.14159 ) : sin( f.y * 3.14159 );
  float n = pn( uv * 64.0, vec2( 64.0 ) );
  vec3 base = mix( vec3( 0.42, 0.33, 0.18 ), vec3( 0.58, 0.47, 0.28 ), n );
  base *= mix( 0.85, 1.0, dir );
  float border = smoothstep( 0.04, 0.03, min( min( uv.x, 1.0 - uv.x ), min( uv.y, 1.0 - uv.y ) ) );
  base = mix( base, vec3( 0.06, 0.04, 0.035 ), border );
  albedo = base * ( 0.75 + 0.25 * strand );
  rough = 0.7;
  height = strand;
  ao = 0.7 + 0.3 * strand;
}`,
  // lamellar armour: rows of small lacquered leather/iron plates laced with cord (u across, v up)
  lamellar: /* glsl */`
void surface( vec2 uv, out vec3 albedo, out float rough, out float height, out float ao ) {
  vec2 g = vec2( uv.x * 24.0, uv.y * 10.0 );
  float row = floor( g.y );
  g.x += mod( row, 2.0 ) * 0.5;
  vec2 f = fract( g );
  vec2 c = floor( g );
  float plate = smoothstep( 0.0, 0.08, f.x ) * smoothstep( 1.0, 0.92, f.x ) * smoothstep( 0.0, 0.06, f.y );
  float dome = sin( f.x * 3.14159 ) * 0.5 + f.y * 0.5;
  float lace = step( abs( f.x - 0.5 ), 0.06 ) * step( 0.78, f.y ) * step( f.y, 0.92 );
  float r = hash12( mod( c, vec2( 24.0, 10.0 ) ) );
  float wear = pfbm( uv, vec2( 8.0 ), 4 );
  vec3 lac = mix( vec3( 0.03, 0.025, 0.022 ), vec3( 0.07, 0.05, 0.04 ), r );
  vec3 edge = vec3( 0.32, 0.22, 0.14 );
  vec3 base = mix( lac, edge, ( 1.0 - plate ) * 0.4 + smoothstep( 0.6, 0.85, wear ) * dome * 0.3 );
  base = mix( base, vec3( 0.42, 0.10, 0.06 ), lace );
  albedo = base;
  rough = mix( 0.28, 0.6, smoothstep( 0.5, 0.9, wear ) ) + lace * 0.3;
  height = plate * dome * 0.8 + lace * 0.3;
  ao = mix( 0.45, 1.0, plate );
}`,
  // cast bronze with green-brown patina
  bronze: /* glsl */`
void surface( vec2 uv, out vec3 albedo, out float rough, out float height, out float ao ) {
  float n = pfbm( uv, vec2( 6.0 ), 6 );
  float pits = smoothstep( 0.7, 0.9, pn( uv * 90.0, vec2( 90.0 ) ) );
  float pat = smoothstep( 0.45, 0.7, n );
  albedo = mix( vec3( 0.55, 0.38, 0.18 ), vec3( 0.18, 0.30, 0.22 ), pat );
  rough = mix( 0.32, 0.75, pat );
  height = n * 0.5 - pits * 0.2;
  ao = 1.0 - pits * 0.3;
}`,
  // robe cloth: plain-weave silk/hemp; the tint is multiplied in by the material colour
  robe: /* glsl */`
void surface( vec2 uv, out vec3 albedo, out float rough, out float height, out float ao ) {
  vec2 w = uv * 260.0;
  float weave = mix( 0.5 + 0.5 * sin( w.x * 6.2831853 ), 0.5 + 0.5 * sin( w.y * 6.2831853 ), step( 0.5, fract( floor( w.x ) * 0.5 + floor( w.y ) * 0.5 ) ) );
  float n = pfbm( uv, vec2( 8.0 ), 4 );
  albedo = vec3( 0.86 + 0.14 * n ) * ( 0.9 + 0.1 * weave );
  rough = 0.75 + 0.1 * weave;
  height = weave * 0.5 + n * 0.2;
  ao = 1.0;
}`,
  // packed earth wall (rammed loess) — used for the drum stand base and hearths
  rammed: /* glsl */`
void surface( vec2 uv, out vec3 albedo, out float rough, out float height, out float ao ) {
  float layers = sin( uv.y * 6.2831853 * 12.0 + pfbm( uv, vec2( 4.0 ), 3 ) * 3.0 ) * 0.5 + 0.5;
  float n = pfbm( uv, vec2( 12.0 ), 5 );
  albedo = mix( vec3( 0.38, 0.30, 0.21 ), vec3( 0.50, 0.41, 0.29 ), n ) * ( 0.85 + 0.15 * layers );
  rough = 0.95;
  height = n * 0.6 + layers * 0.3;
  ao = 0.8 + 0.2 * layers;
}`,
};

const cache = new Map();
export function surface(renderer, name, opts) {
  if (!cache.has(name)) cache.set(name, generate(renderer, SURFACES[name], opts));
  return cache.get(name);
}
