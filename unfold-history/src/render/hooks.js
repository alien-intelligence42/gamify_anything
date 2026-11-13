// Global shader hooks shared by every built-in material:
//  · exponential height fog with aerial perspective and warm in-scatter toward the sun
//  · rain wetness: darker albedo, glossier up-facing surfaces, streaks on verticals
// All materials read the same uniform objects (G), so one write per frame updates the whole world.
import * as THREE from 'three';

export const G = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(-0.9, 0.08, 0.2).normalize() },
  uFogCol: { value: new THREE.Color(0.2, 0.2, 0.22) },     // ambient fog (away from the sun)
  uFogSunCol: { value: new THREE.Color(1.0, 0.6, 0.3) },   // fog colour looking into the sun
  uFogDensity: { value: 0.0065 },
  uFogFalloff: { value: 0.11 },
  uFogBase: { value: 0 },
  uWet: { value: 0.8 },           // 0 dry .. 1 soaked
  uRain: { value: 1 },            // rain intensity, drives streaks and ripples
  uInterior: { value: 0 },        // 1 while the camera is inside the great tent
};

const fogParsVertex = /* glsl */`
#ifdef USE_FOG
varying vec3 vFogWorld;
#endif
`;
const fogVertex = /* glsl */`
#ifdef USE_FOG
{
  vec4 fwp = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
  fwp = batchingMatrix * fwp;
  #endif
  #ifdef USE_INSTANCING
  fwp = instanceMatrix * fwp;
  #endif
  vFogWorld = ( modelMatrix * fwp ).xyz;
}
#endif
`;
export const FOG_FUNC = /* glsl */`
uniform vec3 uSunDir;
uniform vec3 uFogCol;
uniform vec3 uFogSunCol;
uniform float uFogDensity;
uniform float uFogFalloff;
uniform float uFogBase;
// returns (in-scatter colour, transmittance)
vec4 heightFog( vec3 ro, vec3 p ) {
  vec3 rd = p - ro;
  float dist = length( rd );
  float b = max( uFogFalloff, 1e-4 );
  float h0 = max( ro.y - uFogBase, -2.0 );
  float dy = rd.y;
  float k = abs( dy ) < 1e-3 ? 1.0 : ( 1.0 - exp( -b * dy ) ) / ( b * dy );
  float optical = uFogDensity * exp( -b * h0 ) * k * dist;
  float trans = exp( -optical );
  vec3 dir = rd / max( dist, 1e-4 );
  float mu = max( dot( dir, uSunDir ), 0.0 );
  float sunAmt = 0.55 * pow( mu, 6.0 ) + 0.45 * pow( mu, 48.0 );
  vec3 col = mix( uFogCol, uFogSunCol, sunAmt );
  return vec4( col, trans );
}
`;
const fogParsFragment = /* glsl */`
#ifdef USE_FOG
varying vec3 vFogWorld;
${FOG_FUNC}
#endif
`;
const fogFragment = /* glsl */`
#ifdef USE_FOG
{
  vec4 hf = heightFog( cameraPosition, vFogWorld );
  gl_FragColor.rgb = mix( hf.rgb, gl_FragColor.rgb, hf.a );
}
#endif
`;

THREE.ShaderChunk.fog_pars_vertex = fogParsVertex;
THREE.ShaderChunk.fog_vertex = fogVertex;
THREE.ShaderChunk.fog_pars_fragment = fogParsFragment;
THREE.ShaderChunk.fog_fragment = fogFragment;

// ---------------------------------------------------------------- wetness
// porosity: 0 = sealed (lacquer, bronze: just a water film), 1 = cloth / earth (darkens a lot)
const wetPars = /* glsl */`
uniform float uWet;
uniform float uTime;
uniform float uInterior;
varying vec3 vWetWorldPos;
varying vec3 vWetWorldNormal;
float wetHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float wetNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( wetHash( i ), wetHash( i + vec2( 1, 0 ) ), f.x ), mix( wetHash( i + vec2( 0, 1 ) ), wetHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
`;

export function patchWet(material, { porosity = 0.6, cover = 0 } = {}) {
  // cover: 1 for things under a roof (tent interior), they stay dry
  material.userData.wet = { porosity, cover };
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    Object.assign(shader.uniforms, G);
    if (prev) prev.call(material, shader, renderer);
    shader.uniforms.uWetPorosity = { value: porosity };
    shader.uniforms.uWetCover = { value: cover };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWetWorldPos;\nvarying vec3 vWetWorldNormal;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
{
  vec4 wwp = vec4( transformed, 1.0 );
  vec3 wn = objectNormal;
  #ifdef USE_INSTANCING
  wwp = instanceMatrix * wwp; wn = mat3( instanceMatrix ) * wn;
  #endif
  vWetWorldPos = ( modelMatrix * wwp ).xyz;
  vWetWorldNormal = normalize( mat3( modelMatrix ) * wn );
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${wetPars}\nuniform float uWetPorosity;\nuniform float uWetCover;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{
  float up = clamp( vWetWorldNormal.y, -1.0, 1.0 );
  float exposure = ( 1.0 - uWetCover ) * uWet;
  // vertical faces: rain-washed streaks; up faces: soaked; undersides stay drier
  float streak = wetNoise( vec2( vWetWorldPos.x * 3.0 + vWetWorldPos.z * 3.0, vWetWorldPos.y * 0.35 ) );
  float vert = smoothstep( 0.25, 0.85, streak ) * 0.75 + 0.25;
  float w = exposure * mix( vert, 1.0, smoothstep( 0.2, 0.75, up ) ) * smoothstep( -0.6, 0.0, up );
  // damp band where things meet the ground
  w = max( w, exposure * ( 1.0 - smoothstep( 0.0, 0.35, vWetWorldPos.y ) ) );
  diffuseColor.rgb *= mix( 1.0, mix( 0.82, 0.45, uWetPorosity ), w );
  roughnessFactor = mix( roughnessFactor, mix( 0.12, 0.38, uWetPorosity ), w * ( 0.55 + 0.45 * smoothstep( 0.3, 0.9, up ) ) );
}`);
  };
  const key = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => (key ? key() : '') + `wet${porosity}:${cover}`;
  return material;
}

// Every built-in material gets the shared uniforms (fog, time...).
THREE.Material.prototype.onBeforeCompile = function (shader) {
  Object.assign(shader.uniforms, G);
};

export function injectGlobals(shader) {
  Object.assign(shader.uniforms, G);
}
