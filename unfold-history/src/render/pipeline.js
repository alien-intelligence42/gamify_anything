// Frame pipeline (all HDR, linear):
//   scene (MSAA, half-float, depth texture)
//   → GTAO (ambient occlusion map only; applied in the composite, faded on lit pixels)
//   → volumetric sun: half-res march through the sun's cascaded shadow map, so light shafts
//     fall between tents outside and through the door and roof gaps of the great tent
//   → bloom (progressive mip chain)
//   → composite: filmic curve, split tone, vignette, chromatic fringe, grain, letterbox
import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { G, FOG_FUNC } from './hooks.js';

const FULLSCREEN_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

function pass(fragmentShader, uniforms, defines = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader,
    uniforms,
    defines,
    depthTest: false,
    depthWrite: false,
  });
}

const RECON = /* glsl */`
uniform sampler2D tDepth;
uniform mat4 uProjInv;
uniform mat4 uViewInv;
vec3 worldFromDepth( vec2 uv, float d ) {
  vec4 ndc = vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 );
  vec4 v = uProjInv * ndc; v /= v.w;
  return ( uViewInv * v ).xyz;
}
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
`;

const VOL_FRAG = /* glsl */`
precision highp float;
precision highp sampler2DShadow;
varying vec2 vUv;
${RECON}
${FOG_FUNC}
uniform sampler2DShadow tShadow;
uniform mat4 uShadowM0;
uniform mat4 uShadowM1;
uniform vec4 uCascade0;
uniform vec4 uCascade1;
uniform mat4 uView;
uniform vec3 uSunRad;
uniform float uFrame;
uniform float uInterior;
uniform float uStrength;
uniform float uMaxDist;

float sunVis( vec3 p ) {
  float vd = -( uView * vec4( p, 1.0 ) ).z;
  vec4 sc = vd < uCascade0.y ? uShadowM0 * vec4( p, 1.0 ) : uShadowM1 * vec4( p, 1.0 );
  sc.xyz /= sc.w;
  if ( sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0 ) return 1.0;
  return texture( tShadow, vec3( sc.xy, sc.z - 0.0008 ) );
}

void main() {
  float d = texture( tDepth, vUv ).r;
  vec3 ro = ( uViewInv * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  vec3 p = worldFromDepth( vUv, d );
  vec3 rd = p - ro;
  float dist = length( rd );
  vec3 dir = rd / dist;
  float L = min( dist, uMaxDist );
  const int N = 28;
  // more samples near the eye: shafts between nearby tents read strongest
  float jitter = fract( ign( gl_FragCoord.xy ) + uFrame * 0.618034 );
  float mu = dot( dir, uSunDir );
  float g = 0.55;
  float phase = 0.6 * ( 1.0 - g * g ) / pow( 1.0 + g * g - 2.0 * g * mu, 1.5 ) + 0.4;
  vec3 acc = vec3( 0.0 );
  float trans = 1.0;
  float prevT = 0.0;
  for ( int i = 0; i < N; i++ ) {
    float s = ( float( i ) + jitter ) / float( N );
    float t = L * s * s;
    float dt = t - prevT; prevT = t;
    vec3 q = ro + dir * t;
    float dens = uFogDensity * exp( -uFogFalloff * max( q.y - uFogBase, -2.0 ) );
    dens *= mix( 1.0, 2.5, uInterior );
    float vis = sunVis( q );
    acc += trans * dens * vis * dt;
    trans *= exp( -dens * dt );
  }
  gl_FragColor = vec4( uSunRad * phase * acc * uStrength, 1.0 );
}
`;

const BLUR_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform sampler2D tDepth;
uniform vec2 uDir;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
float lin( float d ) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / ( uFar + uNear - z * ( uFar - uNear ) ); }
void main() {
  float d0 = lin( texture( tDepth, vUv ).r );
  vec3 sum = vec3( 0.0 ); float wsum = 0.0;
  for ( int i = -4; i <= 4; i++ ) {
    vec2 uv = vUv + uDir * uTexel * float( i ) * 1.5;
    float di = lin( texture( tDepth, uv ).r );
    float w = exp( -float( i * i ) / 10.0 ) * exp( -abs( di - d0 ) / ( 0.08 * d0 + 0.2 ) );
    sum += texture( tSrc, uv ).rgb * w; wsum += w;
  }
  gl_FragColor = vec4( sum / wsum, 1.0 );
}
`;

const DOWN_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uFirst;
vec3 s( vec2 o ) { return texture( tSrc, vUv + o * uTexel ).rgb; }
float karis( vec3 c ) { return 1.0 / ( 1.0 + dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) * 0.25 ); }
void main() {
  vec3 a = s( vec2( -1, -1 ) ), b = s( vec2( 1, -1 ) ), c = s( vec2( -1, 1 ) ), d = s( vec2( 1, 1 ) ), e = s( vec2( 0 ) );
  if ( uFirst > 0.5 ) {
    float wa = karis( a ), wb = karis( b ), wc = karis( c ), wd = karis( d ), we = karis( e ) * 2.0;
    gl_FragColor = vec4( ( a * wa + b * wb + c * wc + d * wd + e * we ) / ( wa + wb + wc + wd + we ), 1.0 );
  } else {
    gl_FragColor = vec4( ( a + b + c + d ) * 0.125 + e * 0.5, 1.0 );
  }
}
`;
const UP_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
void main() {
  vec3 c = vec3( 0.0 );
  c += texture( tSrc, vUv + vec2( -1, -1 ) * uTexel ).rgb;
  c += texture( tSrc, vUv + vec2( 1, -1 ) * uTexel ).rgb * 1.0;
  c += texture( tSrc, vUv + vec2( -1, 1 ) * uTexel ).rgb;
  c += texture( tSrc, vUv + vec2( 1, 1 ) * uTexel ).rgb;
  c += texture( tSrc, vUv + vec2( 0, -1 ) * uTexel ).rgb * 2.0;
  c += texture( tSrc, vUv + vec2( 0, 1 ) * uTexel ).rgb * 2.0;
  c += texture( tSrc, vUv + vec2( -1, 0 ) * uTexel ).rgb * 2.0;
  c += texture( tSrc, vUv + vec2( 1, 0 ) * uTexel ).rgb * 2.0;
  c += texture( tSrc, vUv ).rgb * 4.0;
  gl_FragColor = vec4( c / 16.0, 1.0 );
}
`;

const COMPOSITE_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tAO;
uniform sampler2D tVol;
uniform sampler2D tBloom;
uniform sampler2D tDepth;
uniform float uUseAO;
uniform float uExposure;
uniform float uBloom;
uniform float uSat;
uniform float uVignette;
uniform float uHurt;
uniform float uLetterbox;
uniform float uGrain;
uniform float uTime;
uniform vec2 uRes;
uniform float uNear;
uniform float uFocus;
uniform vec2 uSunUv;
uniform float uSunOnScreen;
uniform vec3 uSunTint;

vec3 acesHill( vec3 v ) {
  const mat3 i = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 );
  const mat3 o = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 );
  v = i * v;
  vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
  vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
  return clamp( o * ( a / b ), 0.0, 1.0 );
}
vec3 agxCurve( vec3 x ) {
  vec3 x2 = x * x, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 agx( vec3 c ) {
  const mat3 inM = mat3( 0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104 );
  const mat3 outM = mat3( 1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116 );
  c = inM * max( c, 1e-10 );
  c = clamp( log2( c ), -12.47393, 4.026069 );
  c = ( c + 12.47393 ) / 16.5;
  c = agxCurve( c );
  c = outM * c;
  return pow( max( c, 0.0 ), vec3( 2.2 ) );
}
float luma( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
vec3 toSRGB( vec3 c ) { return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) ); }

// Draw on the far side of a silhouette so narrow features keep their colour.
// Perspective depth is affine across a plane. The second difference therefore
// rejects flat receding ground, even at a grazing angle.
float inkLine(vec2 uv) {
  vec2 px = clamp(uRes.y / 565.0, 1.0, 2.75) / uRes;
  float d = texture(tDepth, uv).r;
  float dx = 2.0*d - texture(tDepth, uv+vec2(px.x,0)).r - texture(tDepth, uv-vec2(px.x,0)).r;
  float dy = 2.0*d - texture(tDepth, uv+vec2(0,px.y)).r - texture(tDepth, uv-vec2(0,px.y)).r;
  float stroke = max(dx,dy);
  float threshold = max(uNear / 1600.0, (1.0-d) * 0.028);
  return smoothstep(threshold, 3.0*threshold, stroke) * smoothstep(uNear/75.0, uNear/16.0, 1.0-d+stroke);
}

// On dialogue shots only, wash out the distant scenery without pulling the
// speaker's silhouette into it. The same depth test also softens distant ink.
float defocus(vec2 uv) {
  return 1.0 - smoothstep(0.36,0.94,(1.0-texture(tDepth,uv).r)*uFocus/uNear);
}

void main() {
  vec2 uv = vUv;
  vec2 cc = uv - 0.5;
  float r2 = dot( cc, cc );
  // radial chromatic aberration (tiny; grows when hurt)
  float ca = uHurt * 0.004 * r2 * 4.0;
  vec3 col;
  col.r = texture( tScene, uv - cc * ca ).r;
  col.g = texture( tScene, uv ).g;
  col.b = texture( tScene, uv + cc * ca ).b;
  float wash = uFocus > 0.0 ? defocus(uv) : 0.0;
  if (wash > 0.01) {
    vec2 delta = vec2(uRes.y / uRes.x, 1.0) * 0.0042 * wash;
    float weight = 1.0;
    for(int i=0; i<10; i++) {
      float a = float(i)*2.4;
      vec2 p = uv + delta * vec2(cos(a),sin(a)) * sqrt((float(i)+0.5)*0.1);
      float w = defocus(p);
      col += texture(tScene,p).rgb * w;
      weight += w;
    }
    col /= weight;
  }

  // occlusion belongs to ambient light: fade it out on brightly lit pixels
  if ( uUseAO > 0.5 ) {
    float ao = texture( tAO, uv ).r;
    float lit = smoothstep( 0.6, 3.0, luma( col ) );
    col *= mix( ao, 1.0, lit * 0.7 );
  }
  col += texture( tVol, uv ).rgb;
  vec3 bloom = texture( tBloom, uv ).rgb;
  col = mix( col, bloom, uBloom );

  // veiling glare toward the sun when it is in frame
  if ( uSunOnScreen > 0.0 ) {
    vec2 sd = ( uv - uSunUv ) * vec2( uRes.x / uRes.y, 1.0 );
    float sr = length( sd );
    col += uSunTint * uSunOnScreen * ( 0.05 / ( 1.0 + sr * 18.0 ) + 0.02 * exp( -sr * 3.0 ) );
    // ghost along the sun -> centre axis
    vec2 gp = 0.5 - ( uSunUv - 0.5 ) * 0.6;
    float gh = smoothstep( 0.06, 0.0, length( ( uv - gp ) * vec2( uRes.x / uRes.y, 1.0 ) ) );
    col += uSunTint * uSunOnScreen * gh * 0.012 * vec3( 0.6, 0.9, 1.0 );
  }

  col *= uExposure;
  // filmic: ACES (Hill) for punch and burning oranges, pulled toward AgX so highlights roll to white
  vec3 m = mix( acesHill( col ), agx( col ), 0.4 );

  // split tone: teal shadows, warm highlights
  float l = luma( m );
  vec3 shadowTint = vec3( 0.86, 1.0, 1.04 );
  vec3 highTint = vec3( 1.06, 1.0, 0.9 );
  m *= mix( shadowTint, highTint, smoothstep( 0.05, 0.6, l ) );
  // Blue-black ink, warm paper and restrained mid-tone washes.
  m = pow(max(m, 0.0), vec3(1.09,1.04,1.0));
  m += vec3(0.0025,0.007,0.013) * (1.0 - smoothstep(0.0,0.32,l));
  // saturation (gameplay driven)
  m = mix( vec3( luma( m ) ), m, uSat );
  // Pool blue and grey in the distant washes, preserving cinnabar and lamp light.
  float cool = 1.0 - smoothstep(0.01, 0.14, m.r - m.b);
  float mist = (1.0 - smoothstep(0.0, uNear / 18.0, 1.0-texture(tDepth,uv).r)) * cool;
  m = mix(m, vec3(0.19,0.28,0.35), 0.27 * mist * smoothstep(0.018,0.19,l));
  m = mix(m, vec3(0.001,0.003,0.006), inkLine(uv) * 0.93 * (1.0-wash));
  // vignette
  float vig = 1.0 - smoothstep( 0.25, 0.95, r2 * ( 1.6 + uVignette ) );
  m *= mix( 1.0, vig, 0.55 + uHurt * 0.3 );
  m = mix( m, m * vec3( 1.2, 0.55, 0.5 ), uHurt * smoothstep( 0.1, 0.6, r2 ) * 0.7 );

  vec3 s = toSRGB( clamp( m, 0.0, 1.0 ) );
  // The printed page has tinted fibres, with less pigment in the highlights.
  vec2 paper = floor(uv * uRes);
  float gr = hash(paper) - 0.5;
  float fibre = hash(floor(paper * vec2(0.22,0.61))) - 0.5;
  vec3 ink = vec3(0.029,0.046,0.062), parchment = vec3(1.0,0.93,0.861);
  s = ink + s * (parchment - ink);
  s += (gr * 1.5 + fibre * 0.67) * uGrain * (0.68 + 0.65 * luma(s));
  // dither against banding in sky gradients
  s += ( hash( uv * uRes + 3.1 ) - 0.5 ) / 255.0;
  // Fade to ink under subtitles, keeping the speaker's upper body in view.
  float framing = max(1.0-smoothstep(0.02,0.25,uv.y), smoothstep(0.83,1.0,uv.y)*0.65);
  s = mix(s,vec3(0.013,0.028,0.047),framing*uLetterbox*0.94);
  gl_FragColor = vec4( s, 1.0 );
}
`;

export class Pipeline {
  constructor(renderer, scene, camera, { quality = 'high' } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.fxHidden = []; // objects hidden from the AO normal pass (particles, sky)
    this.frame = 0;
    this.params = { exposure: 1.0, bloom: 0.05, sat: 1.0, vignette: 0, hurt: 0, letterbox: 0, grain: 0.035, vol: 0.12 };
    this.sun = null;

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene();
    this.qScene.add(this.quad);
    this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.build();
  }

  rt(w, h, opts = {}) {
    return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, ...opts });
  }

  build() {
    const pr = this.renderer.getPixelRatio();
    const w = Math.floor(this.renderer.domElement.clientWidth * pr) || 2;
    const h = Math.floor(this.renderer.domElement.clientHeight * pr) || 2;
    this.w = w; this.h = h;
    const high = this.quality === 'high';
    this.gtao = null;

    this.depth = new THREE.DepthTexture(w, h, THREE.FloatType);
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType, samples: high ? 4 : 0, depthTexture: this.depth, depthBuffer: true,
    });

    // AO
    if (high) {
      this.gtao = new GTAOPass(this.scene, this.camera, w, h);
      this.gtao.output = GTAOPass.OUTPUT.Off;
      this.gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 12 });
      this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
      this.gtao.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    }

    // volumetrics at half res
    const hw = Math.max(1, Math.ceil(w / 2)), hh = Math.max(1, Math.ceil(h / 2));
    this.volA = this.rt(hw, hh);
    this.volB = this.rt(hw, hh);
    this.volMat = pass(VOL_FRAG, {
      tDepth: { value: this.depth },
      uProjInv: { value: new THREE.Matrix4() },
      uViewInv: { value: new THREE.Matrix4() },
      uView: { value: new THREE.Matrix4() },
      tShadow: { value: null },
      uShadowM0: { value: new THREE.Matrix4() },
      uShadowM1: { value: new THREE.Matrix4() },
      uCascade0: { value: new THREE.Vector4() },
      uCascade1: { value: new THREE.Vector4() },
      uSunRad: { value: new THREE.Color() },
      uFrame: { value: 0 },
      uStrength: { value: 1 },
      uMaxDist: { value: 90 },
      uInterior: G.uInterior,
      uSunDir: G.uSunDir, uFogCol: G.uFogCol, uFogSunCol: G.uFogSunCol,
      uFogDensity: G.uFogDensity, uFogFalloff: G.uFogFalloff, uFogBase: G.uFogBase,
    });
    this.blurMat = pass(BLUR_FRAG, {
      tSrc: { value: null }, tDepth: { value: this.depth }, uDir: { value: new THREE.Vector2() },
      uTexel: { value: new THREE.Vector2(1 / hw, 1 / hh) }, uNear: { value: 0.1 }, uFar: { value: 1000 },
    });

    // bloom chain
    this.mips = [];
    let mw = w, mh = h;
    for (let i = 0; i < 6; i++) {
      mw = Math.max(1, Math.ceil(mw / 2)); mh = Math.max(1, Math.ceil(mh / 2));
      this.mips.push(this.rt(mw, mh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
    }
    this.downMat = pass(DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.upMat = pass(UP_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.upMat.blending = THREE.AdditiveBlending;
    this.upMat.transparent = true;

    this.compMat = pass(COMPOSITE_FRAG, {
      tScene: { value: this.sceneRT.texture },
      tAO: { value: this.gtao ? this.gtao.gtaoMap : null },
      tVol: { value: this.volA.texture },
      tBloom: { value: this.mips[0].texture },
      tDepth: { value: this.depth },
      uUseAO: { value: high ? 1 : 0 },
      uExposure: { value: 1 }, uBloom: { value: 0.05 }, uSat: { value: 1 }, uVignette: { value: 0 },
      uHurt: { value: 0 }, uLetterbox: { value: 0 }, uGrain: { value: 0.035 }, uTime: G.uTime,
      uRes: { value: new THREE.Vector2(w, h) },
      uNear: { value: this.camera.near },
      uFocus: { value: 0 },
      uSunUv: { value: new THREE.Vector2() }, uSunOnScreen: { value: 0 }, uSunTint: { value: new THREE.Color(1, 0.6, 0.3) },
    });
  }

  dispose() {
    this.sceneRT.dispose(); this.depth.dispose();
    this.gtao?.dispose();
    this.volA.dispose(); this.volB.dispose();
    this.mips.forEach((m) => m.dispose());
    [this.volMat, this.blurMat, this.downMat, this.upMat, this.compMat].forEach((m) => m.dispose());
  }

  resize() {
    this.dispose();
    this.build();
  }

  setQuality(q) {
    if (q === this.quality) return;
    this.quality = q;
    this.resize();
  }

  draw(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.qScene, this.qCam);
  }

  render(dt) {
    const { renderer, scene, camera, params } = this;
    this.frame++;
    camera.updateMatrixWorld();

    renderer.setRenderTarget(this.sceneRT);
    renderer.clear();
    renderer.render(scene, camera);

    if (this.gtao) {
      for (const o of this.fxHidden) { o.userData._vis = o.visible; o.visible = false; }
      this.gtao.render(renderer, null, null);
      for (const o of this.fxHidden) o.visible = o.userData._vis;
    }

    // volumetric sun
    const vu = this.volMat.uniforms;
    const sun = this.sun;
    const useVol = params.vol > 0 && sun && sun.shadow.map;
    if (useVol) {
      vu.uProjInv.value.copy(camera.projectionMatrixInverse);
      vu.uViewInv.value.copy(camera.matrixWorld);
      vu.uView.value.copy(camera.matrixWorldInverse);
      vu.tShadow.value = sun.shadow.map.depthTexture;
      vu.uShadowM0.value.copy(sun.shadow.getMatrix(0));
      vu.uShadowM1.value.copy(sun.shadow.getMatrix(1));
      vu.uCascade0.value.copy(sun.shadow._cascadeData[0]);
      vu.uCascade1.value.copy(sun.shadow._cascadeData[1]);
      vu.uSunRad.value.copy(sun.color).multiplyScalar(sun.intensity);
      vu.uFrame.value = this.frame % 64;
      vu.uStrength.value = params.vol;
      this.draw(this.volMat, this.volA);
      const bu = this.blurMat.uniforms;
      bu.uNear.value = camera.near; bu.uFar.value = camera.far;
      bu.tSrc.value = this.volA.texture; bu.uDir.value.set(1, 0);
      this.draw(this.blurMat, this.volB);
      bu.tSrc.value = this.volB.texture; bu.uDir.value.set(0, 1);
      this.draw(this.blurMat, this.volA);
    } else {
      renderer.setRenderTarget(this.volA); renderer.setClearColor(0x000000, 1); renderer.clear();
    }

    // bloom
    const du = this.downMat.uniforms;
    let src = this.sceneRT.texture, sw = this.w, sh = this.h;
    for (let i = 0; i < this.mips.length; i++) {
      du.tSrc.value = src; du.uTexel.value.set(1 / sw, 1 / sh); du.uFirst.value = i === 0 ? 1 : 0;
      this.draw(this.downMat, this.mips[i]);
      src = this.mips[i].texture; sw = this.mips[i].width; sh = this.mips[i].height;
    }
    const uu = this.upMat.uniforms;
    renderer.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) {
      uu.tSrc.value = this.mips[i].texture; uu.uTexel.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
      this.draw(this.upMat, this.mips[i - 1]);
    }
    renderer.autoClear = true;

    // sun on screen?
    const cu = this.compMat.uniforms;
    const sp = _v.copy(G.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera);
    const facing = _v2.copy(G.uSunDir.value).dot(camera.getWorldDirection(_v3)) > 0;
    const onScreen = facing && Math.abs(sp.x) < 1.3 && Math.abs(sp.y) < 1.3;
    cu.uSunUv.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
    const target = onScreen ? (this.sunOcclusion ?? 1) : 0;
    cu.uSunOnScreen.value += (target - cu.uSunOnScreen.value) * Math.min(1, dt * 6);
    if (sun) cu.uSunTint.value.copy(sun.color).multiplyScalar(sun.intensity * 0.12);

    cu.uExposure.value = params.exposure;
    cu.uFocus.value = params.focus ?? 0;
    cu.uBloom.value = params.bloom;
    cu.uSat.value = params.sat;
    cu.uVignette.value = params.vignette;
    cu.uHurt.value = params.hurt;
    cu.uLetterbox.value = params.letterbox;
    cu.uGrain.value = params.grain;
    this.draw(this.compMat, null);
  }
}

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
