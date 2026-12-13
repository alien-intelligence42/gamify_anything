// Fire, smoke, embers, rain and splashes — all instanced and animated on the GPU from time,
// so the CPU only moves the light pool to the fires nearest the camera.
import * as THREE from 'three';
import { G } from '../render/hooks.js';
import { NOISE } from '../render/sky.js';
import { GREAT_TENT as GT } from './layout.js';
import { heightAt } from './terrain.js';

const BILLBOARD = /* glsl */`
vec3 camRight() { return vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ); }
vec3 camUp() { return vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ); }
`;

// Test world positions, not whether the camera is indoors: the doorway must still
// show outdoor rain. The conservative ridge bound also catches whole streaks at
// the roof edge; fragment rejection stops partly overlapping quads leaking in.
const SHELTER = /* glsl */`
float rainShelter( vec3 p ) {
  vec2 q = p.xz - vec2( ${GT.x.toFixed(3)}, ${GT.z.toFixed(3)} );
  if ( abs( q.x ) < ${(GT.w / 2 + 0.65).toFixed(3)} &&
       abs( q.y ) < ${(GT.d / 2 + 0.65).toFixed(3)} && p.y < ${(GT.ridge + 0.45).toFixed(3)} ) return 1.0;
  float awning = ( q.x - ${(GT.w / 2).toFixed(3)} ) / 4.5;
  float roof = ${(GT.eave + 0.65).toFixed(3)} - clamp( awning, 0.0, 1.0 ) * 0.9;
  if ( awning > -0.025 && awning < 1.025 && abs( q.y ) < 4.65 && p.y < roof ) return 1.0;
  return 0.0;
}
`;

// ------------------------------------------------------------------ fire
function fireMesh(fires) {
  const n = fires.length * 3;
  const geo = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1);
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  geo.setAttribute('uv', q.attributes.uv);
  const a = new Float32Array(n * 4), b = new Float32Array(n * 2);
  fires.forEach((f, i) => {
    for (let k = 0; k < 3; k++) {
      const j = i * 3 + k;
      a.set([f.pos.x, f.pos.y, f.pos.z, f.size * (1 - k * 0.18)], j * 4);
      b.set([Math.random() * 100, k], j * 2);
    }
  });
  geo.setAttribute('aFire', new THREE.InstancedBufferAttribute(a, 4));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(b, 2));
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uFade: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec4 aFire; attribute vec2 aSeed;
      uniform float uTime;
      varying vec2 vUv; varying float vSeed; varying float vLayer;
      ${BILLBOARD}
      void main() {
        vUv = uv; vSeed = aSeed.x; vLayer = aSeed.y;
        float s = aFire.w;
        vec3 c = aFire.xyz + vec3( 0.0, s * 0.62, 0.0 );
        vec3 right = normalize( vec3( camRight().x, 0.0, camRight().z ) );
        float sway = sin( uTime * 2.3 + aSeed.x ) * 0.12 * s;
        float pulse = 0.93 + 0.07 * sin( uTime * 7.2 + aSeed.x ) + 0.04 * sin( uTime * 11.9 + aSeed.x * 0.7 );
        vec3 p = c + right * ( position.x * s * 1.08 + sway * pow( position.y + 0.5, 1.5 ) ) + vec3( 0.0, 1.0, 0.0 ) * position.y * s * 1.55 * pulse;
        // push the inner layers slightly toward the camera
        p += normalize( cameraPosition - c ) * aSeed.y * 0.04 * s;
        gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uFade;
      varying vec2 vUv; varying float vSeed; varying float vLayer;
      ${NOISE}
      void main() {
        vec2 uv = vUv;
        float t = uTime * ( 1.5 + vLayer * 0.21 );
        float n = fbm4( vec2( uv.x * 4.5 + vSeed, uv.y * 4.0 - t * 2.1 ) );
        float n2 = vnoise( vec2( uv.x * 10.0 - vSeed, uv.y * 7.0 - t * 3.8 ) );
        // A curling, broken flame edge and several moving tongues replace the
        // old straight-sided cone. Lower emission preserves orange variation.
        float curl = sin( uv.y * 8.5 - t * 2.0 + vSeed ) * uv.y * 0.075;
        float centre = 0.5 + curl + ( n - 0.5 ) * uv.y * 0.28;
        float w = ( 0.26 * pow( max( 1.0 - uv.y, 0.0 ), 0.7 ) + 0.012 ) * ( 0.7 + n * 0.5 );
        float edge = abs( uv.x - centre ) + ( n2 - 0.45 ) * ( 0.04 + uv.y * 0.1 );
        float body = 1.0 - smoothstep( w * 0.35, w, edge );
        float tongue = vnoise( vec2( uv.x * 12.0 + vSeed, -t * 2.5 ) );
        float tip = 0.54 + tongue * 0.4;
        body *= smoothstep( 0.0, 0.08, uv.y ) * ( 1.0 - smoothstep( tip - 0.15, tip, uv.y ) );
        float core = ( 1.0 - smoothstep( 0.06, 0.17, abs( uv.x - centre ) ) ) * ( 1.0 - smoothstep( 0.2, 0.55, uv.y ) );
        vec3 col = mix( vec3( 1.55, 0.23, 0.025 ), vec3( 4.1, 1.65, 0.35 ), core ) * body;
        col *= ( 1.0 - vLayer * 0.32 ) * ( 0.82 + n2 * 0.3 ) * uFade;
        gl_FragColor = vec4( col, 1.0 );
        if ( body < 0.01 ) discard;
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 10;
  return m;
}

// ------------------------------------------------------------------ smoke + embers rising from each fire
function riseMesh(fires, { perFire, kind }) {
  const n = fires.length * perFire;
  const geo = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1);
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  geo.setAttribute('uv', q.attributes.uv);
  const a = new Float32Array(n * 4), s = new Float32Array(n * 4);
  let j = 0;
  for (const f of fires) for (let k = 0; k < perFire; k++, j++) {
    a.set([f.pos.x, f.pos.y + f.size * 0.6, f.pos.z, f.size], j * 4);
    s.set([Math.random(), Math.random(), Math.random(), Math.random()], j * 4);
  }
  geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(a, 4));
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(s, 4));
  geo.instanceCount = n;
  const smoke = kind === 'smoke';
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uSunDir: G.uSunDir, uFogSunCol: G.uFogSunCol, uFogCol: G.uFogCol },
    vertexShader: /* glsl */`
      attribute vec4 aBase; attribute vec4 aRnd;
      uniform float uTime;
      varying vec2 vUv; varying float vAge; varying float vR; varying vec3 vW;
      ${BILLBOARD}
      void main() {
        vUv = uv; vR = aRnd.z;
        float life = ${smoke ? '7.0' : '2.2'} + aRnd.x * ${smoke ? '4.0' : '1.5'};
        float age = fract( uTime / life + aRnd.y );
        vAge = age;
        vec3 wind = vec3( 1.2, 0.0, -0.45 );
        vec3 p = aBase.xyz;
        ${smoke
        ? 'p += vec3( 0.0, age * 7.5, 0.0 ) + wind * age * age * 5.0 + vec3( sin( aRnd.w * 6.28 + age * 3.0 ), 0.0, cos( aRnd.z * 6.28 + age * 2.0 ) ) * age * 0.8;'
        : 'p += vec3( ( aRnd.z - 0.5 ) * 0.6 * aBase.w, age * ( 3.0 + aRnd.w * 4.0 ), ( aRnd.w - 0.5 ) * 0.6 * aBase.w ) + wind * age * 1.5 + vec3( sin( uTime * 7.0 + aRnd.x * 40.0 ), 0.0, cos( uTime * 6.0 + aRnd.y * 40.0 ) ) * 0.12 * age;'}
        float size = ${smoke ? 'aBase.w * ( 0.8 + age * 3.5 )' : '0.035 * ( 1.0 - age )'};
        vW = p;
        vec3 v = p + camRight() * position.x * size + camUp() * position.y * size${smoke ? '' : ' * 2.2'};
        gl_Position = projectionMatrix * viewMatrix * vec4( v, 1.0 );
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSunDir; uniform vec3 uFogSunCol; uniform vec3 uFogCol; uniform float uTime;
      varying vec2 vUv; varying float vAge; varying float vR; varying vec3 vW;
      ${NOISE}
      void main() {
        vec2 c = vUv - 0.5;
        float r = length( c ) * 2.0;
        ${smoke
        ? `float puff = smoothstep( 1.0, 0.2, r + ( fbm4( vUv * 3.0 + vR * 10.0 + vAge * 2.0 ) - 0.5 ) * 0.8 );
           float a = puff * smoothstep( 0.0, 0.12, vAge ) * ( 1.0 - vAge ) * 0.32;
           vec3 dir = normalize( vW - cameraPosition );
           float fwd = pow( max( dot( dir, uSunDir ), 0.0 ), 6.0 );
           vec3 col = uFogCol * 0.6 + uFogSunCol * fwd * 0.6 + vec3( 0.5, 0.18, 0.05 ) * smoothstep( 0.3, 0.0, vAge ) * 0.8;
           gl_FragColor = vec4( col, a );`
        : `float a = smoothstep( 1.0, 0.0, r );
           vec3 col = vec3( 10.0, 3.2, 0.8 ) * ( 1.0 - vAge ) * ( 0.6 + 0.4 * sin( uTime * 30.0 + vR * 50.0 ) );
           gl_FragColor = vec4( col * a, 1.0 );`}
      }`,
    transparent: true,
    blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = smoke ? 11 : 12;
  return m;
}

// ------------------------------------------------------------------ rain
const RAIN_BOX = new THREE.Vector3(36, 22, 36);
function rainMesh(count) {
  const geo = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1);
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  geo.setAttribute('uv', q.attributes.uv);
  const s = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) s.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(s, 4));
  geo.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: G.uTime, uSunDir: G.uSunDir, uFogSunCol: G.uFogSunCol, uFogCol: G.uFogCol, uRain: G.uRain,
      uBox: { value: RAIN_BOX }, uCam: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */`
      attribute vec4 aRnd;
      uniform float uTime; uniform vec3 uBox; uniform vec3 uCam; uniform float uRain;
      varying vec2 vUv; varying float vA; varying vec3 vDir; varying vec3 vRainWorld;
      ${SHELTER}
      void main() {
        vUv = uv;
        vec3 vel = vec3( 1.6, -9.0 - aRnd.w * 2.0, -2.5 );
        vec3 p0 = aRnd.xyz * uBox;
        vec3 p = p0 + vel * uTime;
        // wrap round the camera
        p = mod( p - uCam + uBox * 0.5, uBox ) + uCam - uBox * 0.5;
        float keep = step( aRnd.w, uRain ) * ( 1.0 - rainShelter( p ) );
        vec3 dir = normalize( vel );
        vec3 toCam = normalize( cameraPosition - p );
        vec3 side = normalize( cross( dir, toCam ) );
        float len = 0.27 + aRnd.w * 0.21;
        float w = 0.010 * ( 1.0 + length( p - cameraPosition ) * 0.04 );
        vec3 v = p + side * position.x * w * keep + dir * position.y * len * keep;
        vRainWorld = v;
        vDir = normalize( p - cameraPosition );
        vA = keep * smoothstep( 0.4, 2.5, length( p - cameraPosition ) );
        gl_Position = projectionMatrix * viewMatrix * vec4( v, 1.0 );
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSunDir; uniform vec3 uFogSunCol; uniform vec3 uFogCol;
      varying vec2 vUv; varying float vA; varying vec3 vDir; varying vec3 vRainWorld;
      ${SHELTER}
      void main() {
        if ( vA < 0.001 || rainShelter( vRainWorld ) > 0.5 || vRainWorld.y < 0.0 ) discard;
        float a = smoothstep( 0.5, 0.0, abs( vUv.x - 0.5 ) ) * smoothstep( 0.0, 0.3, vUv.y ) * smoothstep( 1.0, 0.7, vUv.y );
        // drops light up when you look toward the sun: forward scatter
        float fwd = pow( max( dot( vDir, uSunDir ), 0.0 ), 10.0 );
        vec3 col = uFogCol * 1.4 + uFogSunCol * ( 0.28 + fwd * 1.25 );
        gl_FragColor = vec4( col * a * vA * 0.30, 1.0 );
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 20;
  return m;
}

// little crowns where drops hit puddles and mud near the camera
function splashMesh(count) {
  const geo = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1);
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  geo.setAttribute('uv', q.attributes.uv);
  const s = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) s.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(s, 4));
  geo.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uCam: { value: new THREE.Vector3() }, uFogCol: G.uFogCol, uFogSunCol: G.uFogSunCol, uRain: G.uRain },
    vertexShader: /* glsl */`
      attribute vec4 aRnd;
      uniform float uTime; uniform vec3 uCam; uniform float uRain;
      varying vec2 vUv; varying float vAge; varying float vKeep;
      ${BILLBOARD}
      ${SHELTER}
      void main() {
        vUv = uv;
        float period = 0.45 + aRnd.z * 0.3;
        float cyc = floor( uTime / period + aRnd.w );
        float age = fract( uTime / period + aRnd.w );
        vAge = age;
        vec2 rnd = fract( aRnd.xy + vec2( cyc * 0.618, cyc * 0.382 ) );
        vec3 p = vec3( uCam.x + ( rnd.x - 0.5 ) * 16.0, 0.0, uCam.z + ( rnd.y - 0.5 ) * 16.0 );
        float s = 0.06 + age * 0.08;
        float keep = step( aRnd.z, uRain ) * ( 1.0 - rainShelter( p ) );
        vKeep = keep;
        vec3 v = p + camRight() * position.x * s * keep + vec3( 0.0, 1.0, 0.0 ) * ( position.y + 0.5 ) * s * 0.7 * keep;
        gl_Position = projectionMatrix * viewMatrix * vec4( v, 1.0 );
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uFogCol; uniform vec3 uFogSunCol;
      varying vec2 vUv; varying float vAge; varying float vKeep;
      void main() {
        if ( vKeep < 0.5 ) discard;
        vec2 c = vUv - vec2( 0.5, 0.0 );
        float crown = smoothstep( 0.12, 0.0, abs( length( c * vec2( 1.0, 1.6 ) ) - 0.35 - vAge * 0.1 ) ) * step( 0.02, vUv.y );
        float a = crown * ( 1.0 - vAge ) * 0.6;
        gl_FragColor = vec4( ( uFogCol + uFogSunCol * 0.3 ) * a, 1.0 );
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 19;
  return m;
}

// ------------------------------------------------------------------ public
export class Effects {
  constructor(scene, fires, { lights = 6, rain = 9000 } = {}) {
    this.fires = fires;
    this.group = new THREE.Group();
    this.group.name = 'fx';
    this.fire = fireMesh(fires);
    this.smoke = riseMesh(fires.filter((f) => f.kind === 'brazier'), { perFire: 10, kind: 'smoke' });
    this.embers = riseMesh(fires.filter((f) => f.kind !== 'lamp'), { perFire: 14, kind: 'embers' });
    this.rain = rainMesh(rain);
    this.splash = splashMesh(260);
    this.group.add(this.fire, this.smoke, this.embers, this.rain, this.splash);
    scene.add(this.group);

    this.pool = [];
    for (let i = 0; i < lights; i++) {
      const l = new THREE.PointLight(0xff8a3a, 0, 22, 2);
      l.castShadow = false;
      scene.add(l);
      this.pool.push(l);
    }
    this.flicker = fires.map(() => Math.random() * 100);

    // impact sparks: a small CPU pool drawn as additive points
    const N = 240;
    this.sp = { pos: new Float32Array(N * 3), vel: new Float32Array(N * 3), life: new Float32Array(N), next: 0, N };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.sp.pos, 3));
    g.setAttribute('aLife', new THREE.BufferAttribute(this.sp.life, 1));
    this.sparkPts = new THREE.Points(g, new THREE.ShaderMaterial({
      vertexShader: 'attribute float aLife; varying float vL; void main(){ vL = aLife; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); gl_PointSize = aLife > 0.0 ? ( 26.0 * aLife + 4.0 ) / -mv.z : 0.0; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vL; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep( 0.5, 0.0, length( c ) ); gl_FragColor = vec4( vec3( 14.0, 6.0, 1.8 ) * a * vL, 1.0 ); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.sparkPts.frustumCulled = false;
    this.group.add(this.sparkPts);

    // Wet soil has mass and reflects light; it is not an additive orange spark.
    const count = 120;
    this.soil = { pos: new Float32Array(count * 3), vel: new Float32Array(count * 3), life: new Float32Array(count), size: new Float32Array(count), floor: new Float32Array(count), next: 0, N: count };
    this.soilMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshPhysicalMaterial({
      color: 0x39281a, roughness: 0.26, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.12,
    }), count);
    this.soilMesh.name = 'impact-mud';
    this.soilMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.soilMesh.frustumCulled = false;
    this.soilMesh.receiveShadow = true;
    this.soilDummy = new THREE.Object3D();
    this.soilDummy.scale.setScalar(0);
    this.soilDummy.updateMatrix();
    for (let i = 0; i < count; i++) this.soilMesh.setMatrixAt(i, this.soilDummy.matrix);
    this.group.add(this.soilMesh);
  }

  mud(at, strength = 1, direction = null) {
    const s = this.soil, k = Math.max(0, Math.min(2, strength));
    const count = Math.ceil(18 * k);
    const floor = heightAt(at.x, at.z) + 0.015;
    const dx = direction?.x ?? 0, dz = direction?.z ?? 0;
    for (let j = 0; j < count; j++) {
      const i = s.next = (s.next + 1) % s.N;
      const angle = Math.random() * Math.PI * 2, speed = (0.4 + Math.random() * 2.1) * k;
      s.pos.set([at.x + Math.cos(angle) * 0.18, floor + 0.04, at.z + Math.sin(angle) * 0.18], i * 3);
      s.vel.set([Math.cos(angle) * speed + dx * k, (0.6 + Math.random() * 2.4) * Math.sqrt(k), Math.sin(angle) * speed + dz * k], i * 3);
      s.life[i] = 0.65 + Math.random() * 0.5;
      s.size[i] = 0.013 + Math.random() * 0.025;
      s.floor[i] = floor;
    }
  }

  updateMud(dt) {
    const s = this.soil, o = this.soilDummy;
    let dirty = false;
    for (let i = 0; i < s.N; i++) {
      if (s.life[i] <= 0) continue;
      dirty = true;
      const p = i * 3;
      s.life[i] = Math.max(0, s.life[i] - dt);
      s.vel[p + 1] -= 9.8 * dt;
      for (let j = 0; j < 3; j++) s.pos[p + j] += s.vel[p + j] * dt;
      if (s.pos[p + 1] <= s.floor[i]) {
        s.pos[p + 1] = s.floor[i];
        s.vel[p] *= Math.exp(-dt * 20); s.vel[p + 2] *= Math.exp(-dt * 20);
        s.vel[p + 1] = 0;
      }
      const landed = s.pos[p + 1] <= s.floor[i];
      const size = s.size[i] * Math.min(1, s.life[i] * 8);
      o.position.fromArray(s.pos, p);
      o.rotation.set(landed ? 0 : i * 2.3, i * 1.7, landed ? 0 : s.life[i] * 9);
      o.scale.set(size * (landed ? 1.8 : 1), size * (landed ? 0.2 : 1.7), size);
      o.updateMatrix();
      this.soilMesh.setMatrixAt(i, o.matrix);
    }
    if (dirty) this.soilMesh.instanceMatrix.needsUpdate = true;
  }

  sparks(at, n = 12) {
    const s = this.sp;
    for (let k = 0; k < n; k++) {
      const i = s.next = (s.next + 1) % s.N;
      s.pos.set([at.x, at.y, at.z], i * 3);
      const a = Math.random() * Math.PI * 2, u = Math.random() * 0.8 + 0.2;
      s.vel.set([Math.cos(a) * 3 * u, 1 + Math.random() * 3, Math.sin(a) * 3 * u], i * 3);
      s.life[i] = 0.5 + Math.random() * 0.5;
    }
  }

  updateSparks(dt) {
    const s = this.sp;
    for (let i = 0; i < s.N; i++) {
      if (s.life[i] <= 0) continue;
      s.life[i] = Math.max(0, s.life[i] - dt * 1.8);
      s.vel[i * 3 + 1] -= 9.8 * dt;
      s.pos[i * 3] += s.vel[i * 3] * dt; s.pos[i * 3 + 1] += s.vel[i * 3 + 1] * dt; s.pos[i * 3 + 2] += s.vel[i * 3 + 2] * dt;
    }
    this.sparkPts.geometry.attributes.position.needsUpdate = true;
    this.sparkPts.geometry.attributes.aLife.needsUpdate = true;
  }

  get hidden() { return [this.fire, this.smoke, this.embers, this.rain, this.splash, this.sparkPts, this.soilMesh]; }

  update(dt, camera, focus) {
    this.updateSparks(dt);
    this.updateMud(dt);
    this.rain.material.uniforms.uCam.value.copy(camera.position);
    this.splash.material.uniforms.uCam.value.copy(focus ?? camera.position);
    // the light pool follows the fires that matter most to this view
    const cp = focus ?? camera.position;
    const scored = this.fires.map((f, i) => ({ f, i, d: f.dim === 0 ? 1e9 : f.pos.distanceTo(cp) / (f.kind === 'brazier' ? 1.6 : f.kind === 'lamp' ? 0.9 : 1) })).filter((x) => x.d < 1e8);
    scored.sort((a, b) => a.d - b.d);
    const t = G.uTime.value;
    this.pool.forEach((l, k) => {
      const s = scored[k];
      if (!s) { l.intensity = 0; return; }
      const f = s.f;
      const ph = this.flicker[s.i] ?? s.i * 7.3;
      const fl = 0.82 + 0.1 * Math.sin(t * 9.1 + ph) + 0.06 * Math.sin(t * 23.7 + ph * 2) + 0.04 * Math.sin(t * 3.3 + ph);
      l.position.copy(f.pos).add(_off.set(0, f.kind === 'lamp' ? 0.1 : 0.35, 0));
      const base = f.kind === 'brazier' ? 55 : f.kind === 'lamp' ? 9 : 22;
      l.intensity = base * fl * (f.dim ?? 1);
      l.distance = f.kind === 'lamp' ? 9 : 24;
      l.color.setRGB(1, 0.32 + 0.06 * fl, 0.082);
    });
  }
}
const _off = new THREE.Vector3();
