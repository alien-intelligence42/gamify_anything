// Procedural dusk sky over Hongmen: a heavy winter storm deck that breaks open above the
// western horizon, the low sun burning through the ragged gap and setting the cloud
// underside on fire. The same shader is captured into a PMREM cube for image-based lighting,
// so every surface is lit by exactly the sky you see.
import * as THREE from 'three';
import { G } from './hooks.js';

export const NOISE = /* glsl */`
float hash12( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
float hash13( vec3 p3 ) { p3 = fract( p3 * 0.1031 ); p3 += dot( p3, p3.zyx + 31.32 ); return fract( ( p3.x + p3.y ) * p3.z ); }
float vnoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash12( i ), hash12( i + vec2( 1, 0 ) ), u.x ), mix( hash12( i + vec2( 0, 1 ) ), hash12( i + vec2( 1, 1 ) ), u.x ), u.y );
}
float vnoise3( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); vec3 u = f * f * ( 3.0 - 2.0 * f );
  float a = mix( mix( hash13( i ), hash13( i + vec3( 1, 0, 0 ) ), u.x ), mix( hash13( i + vec3( 0, 1, 0 ) ), hash13( i + vec3( 1, 1, 0 ) ), u.x ), u.y );
  float b = mix( mix( hash13( i + vec3( 0, 0, 1 ) ), hash13( i + vec3( 1, 0, 1 ) ), u.x ), mix( hash13( i + vec3( 0, 1, 1 ) ), hash13( i + vec3( 1, 1, 1 ) ), u.x ), u.y );
  return mix( a, b, u.z );
}
float fbm( vec2 p ) { float a = 0.5, s = 0.0; mat2 r = mat2( 0.8, 0.6, -0.6, 0.8 ); for ( int i = 0; i < 6; i++ ) { s += a * vnoise( p ); p = r * p * 2.03 + 11.7; a *= 0.5; } return s; }
float fbm4( vec2 p ) { float a = 0.5, s = 0.0; mat2 r = mat2( 0.8, 0.6, -0.6, 0.8 ); for ( int i = 0; i < 4; i++ ) { s += a * vnoise( p ); p = r * p * 2.03 + 11.7; a *= 0.5; } return s; }
`;

const skyFrag = /* glsl */`
uniform vec3 uSunDir;
uniform vec3 uSunCol;      // radiance of the sun disc region (HDR)
uniform vec3 uDeck;        // storm deck base colour
uniform vec3 uFogCol;
uniform vec3 uFogSunCol;
uniform float uTime;
uniform float uGap;        // how wide the western gap is
uniform float uFlash;      // sheet lightning inside the deck
uniform float uDisc;       // 0 for the environment capture (the sun light handles the disc)
varying vec3 vDir;
${NOISE}

vec3 skyColor( vec3 d ) {
  vec3 s = uSunDir;
  float mu = clamp(dot( d, s ), -1.0, 1.0);
  float h = d.y;

  // clear air seen through the gap: pale gold at the horizon, cooling to green-teal higher up
  float hh = max( h, 0.0 );
  vec3 clear = mix( vec3( 1.25, 0.72, 0.36 ), vec3( 0.17, 0.37, 0.57 ), smoothstep( 0.0, 0.28, hh ) );
  float az = dot( normalize( d.xz + 1e-5 ), normalize( s.xz ) );
  clear *= 0.55 + 0.45 * smoothstep( -0.2, 1.0, az );
  // aureole: mie glow round the sun
  float g = 0.78;
  float mie = ( 1.0 - g * g ) / pow( 1.0 + g * g - 2.0 * g * mu, 1.5 );
  clear += uSunCol * ( 0.010 * mie + 0.25 * pow( max( mu, 0.0 ), 180.0 ) );

  vec3 col = clear;
  if ( h > -0.02 ) {
    // project onto the deck; rolls of cloud run roughly north-south across the wind
    float hp = max( h, 0.0 ) + 0.035;
    vec2 p = d.xz / hp;
    vec2 wind = vec2( 0.012, 0.004 ) * uTime;
    vec2 q = p * 0.42 + wind;
    vec2 warp = vec2( fbm4( q * 0.7 + 3.1 ), fbm4( q * 0.7 + 8.3 ) );
    float n = fbm( q + warp * 1.6 + vec2( 0.0, sin( q.x * 0.6 ) * 0.4 ) );
    float detail = fbm4( q * 4.0 - wind * 6.0 );

    // the deck ends above the western horizon: open toward the sun, almost to the ground elsewhere
    float towardSun = smoothstep( -0.1, 1.0, az );
    float gapEdge = mix( 0.015, 0.11 * uGap, pow( towardSun, 2.4 ) );
    gapEdge += ( n - 0.5 ) * 0.09 * towardSun;          // ragged hole
    float inGap = 1.0 - smoothstep( gapEdge - 0.035, gapEdge + 0.01, h );
    // the sun always burns through
    inGap = max( inGap, smoothstep( 0.9975, 0.99995, mu ) * 0.9 );

    float density = smoothstep( 0.30, 0.62, n + detail * 0.22 );
    float coverage = clamp( density * ( 1.0 - inGap ) + ( 1.0 - inGap ) * 0.55, 0.0, 1.0 );
    // thin scud drifting low in the gap, catches fire
    float scud = smoothstep( 0.52, 0.75, fbm4( vec2( d.x * 9.0 / hp * 0.1, h * 60.0 ) + wind * 3.0 ) ) * inGap * smoothstep( 0.0, 0.02, h ) * ( 1.0 - smoothstep( 0.04, 0.1, h ) );

    // lighting of the underside: slate, darker where thick, the gap edge burning orange
    float thick = clamp( n * 1.25 + detail * 0.3, 0.0, 1.0 );
    vec3 deck = uDeck * mix( 1.25, 0.55, thick );
    // relief: density gradient toward the sun = self-shadowing of the underside rolls
    float nS = fbm4( q + warp * 1.6 + normalize( s.xz ) * 0.05 );
    float relief = clamp( ( n - nS ) * 8.0 + 0.5, 0.0, 1.0 );
    deck *= 0.75 + 0.5 * relief;
    // warm light raking the underside from the gap, strongest near the sun and near the deck edge
    float edgeProx = exp( -max( h - gapEdge, 0.0 ) * 9.0 );
    float rake = pow( max( mu * 0.5 + 0.5, 0.0 ), 5.0 ) * edgeProx;
    deck += uSunCol * 0.009 * rake * ( 0.4 + 0.6 * relief ) * ( 1.2 - thick );
    // burning rim where the cloud thins at the edge of the gap
    float rim = smoothstep( 0.0, 0.03, h - gapEdge + 0.03 ) * ( 1.0 - smoothstep( 0.0, 0.05, h - gapEdge ) );
    deck += uSunCol * 0.05 * rim * pow( max( mu * 0.5 + 0.5, 0.0 ), 10.0 ) * ( 1.0 - thick * 0.6 );
    // sheet lightning inside the deck
    deck += vec3( 0.7, 0.75, 0.9 ) * uFlash * ( 0.5 + thick ) * smoothstep( 0.05, 0.4, h );
    col = mix( clear, deck, coverage );
    col = mix( col, uSunCol * 0.03 * ( 0.3 + pow( max( mu, 0.0 ), 6.0 ) ) + vec3( 0.18, 0.12, 0.1 ), scud * 0.8 );

    // aerial perspective: far cloud melts into the horizon colour of that direction
    float mu6 = 0.55 * pow( max( mu, 0.0 ), 6.0 ) + 0.45 * pow( max( mu, 0.0 ), 48.0 );
    vec3 horizon = mix( uFogCol, uFogSunCol, mu6 );
    col = mix( horizon, col, smoothstep( 0.0, 0.16, h ) * 0.85 + 0.15 * smoothstep( 0.0, 0.04, h ) );
  }
  if ( h < 0.0 ) {
    float mu6 = 0.55 * pow( max( mu, 0.0 ), 6.0 ) + 0.45 * pow( max( mu, 0.0 ), 48.0 );
    vec3 below = mix( uFogCol, uFogSunCol, mu6 ) * mix( 1.0, 0.45, smoothstep( 0.0, -0.25, h ) );
    col = mix( col, below, smoothstep( 0.0, -0.02, h ) );
  }
  // the disc itself
  col += uDisc * uSunCol * smoothstep( 0.99985, 0.99993, mu ) * 6.0;
  return col;
}

void main() {
  vec3 d = normalize( vDir );
  vec3 c = skyColor( d );
  gl_FragColor = vec4( c, 1.0 );
}
`;

const skyVert = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1.0 );
  gl_Position = p.xyww;
}
`;

export class Sky {
  constructor() {
    this.uniforms = {
      uSunDir: G.uSunDir,
      uFogCol: G.uFogCol,
      uFogSunCol: G.uFogSunCol,
      uTime: G.uTime,
      uSunCol: { value: new THREE.Color(28, 13, 5.5) },
      uDeck: { value: new THREE.Color(0.105, 0.112, 0.125) },
      uGap: { value: 1 },
      uFlash: { value: 0 },
      uDisc: { value: 1 },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.name = 'sky';
  }

  // Bake the sky into a prefiltered environment map for IBL.
  capture(renderer, pmrem) {
    const scene = new THREE.Scene();
    const mat = this.material.clone();
    mat.uniforms = { ...this.uniforms, uDisc: { value: 0 } };
    mat.depthTest = false;
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), mat);
    m.scale.setScalar(10);
    scene.add(m);
    const rt = pmrem.fromScene(scene, 0, 0.1, 100, { size: 256 });
    m.geometry.dispose();
    mat.dispose();
    return rt;
  }
}
