// Renderer, camera, sky, sun and environment light: everything that sets the look of a frame.
import * as THREE from 'three';
import { SunLight } from 'three/examples/jsm/lights/SunLight.js';
import { G } from './hooks.js';
import { Sky } from './sky.js';
import { Pipeline } from './pipeline.js';

// The light of the evening, from the arrival (sun just above the hills) to the escape (last light).
// t: 0 arrival .. 1 dark
export function lightAt(t) {
  const elev = THREE.MathUtils.lerp(0.075, -0.035, t);
  const az = THREE.MathUtils.lerp(0.18, 0.28, t);          // sun bearing south of west
  const sunDir = new THREE.Vector3(-Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev)).normalize();
  const k = THREE.MathUtils.smoothstep(t, 0, 0.85);
  return {
    sunDir,
    sunColor: new THREE.Color().setRGB(1.0, THREE.MathUtils.lerp(0.56, 0.32, k), THREE.MathUtils.lerp(0.30, 0.14, k)),
    sunIntensity: 7.5 * (1 - THREE.MathUtils.smoothstep(t, 0.25, 0.62)),
    skySun: new THREE.Color(28, 13, 5.5).multiplyScalar(THREE.MathUtils.lerp(1, 0.05, k)),
    deck: new THREE.Color(0.105, 0.112, 0.125).multiplyScalar(THREE.MathUtils.lerp(1, 0.14, k)),
    fog: new THREE.Color(0.15, 0.155, 0.17).multiplyScalar(THREE.MathUtils.lerp(1, 0.1, k)).lerp(new THREE.Color(0.01, 0.014, 0.022), k * 0.5),
    fogSun: new THREE.Color(1.15, 0.52, 0.22).multiplyScalar(THREE.MathUtils.lerp(1, 0.08, k)),
    exposure: THREE.MathUtils.lerp(1.0, 1.5, k),
  };
}

export class Stage {
  constructor(canvas, { quality = 'high' } = {}) {
    this.quality = quality;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.5 : 1));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x000000, 0.0001); // switches the fog chunks on; values come from G
    this.camera = new THREE.PerspectiveCamera(52, canvas.clientWidth / canvas.clientHeight, 0.08, 4000);

    this.sky = new Sky();
    this.scene.add(this.sky.mesh);

    const sun = new SunLight(0xffffff, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    sun.shadow.camera.far = 140;
    sun.shadow.camera.near = 0.5;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 2;
    this.sun = sun;
    this.scene.add(sun);

    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null;
    this.envTime = -1;

    this.pipeline = new Pipeline(renderer, this.scene, this.camera, { quality });
    this.pipeline.sun = sun;
    this.pipeline.fxHidden.push(this.sky.mesh);

    this.timeOfDay = 0;
    this.applyLight(0, true);
  }

  applyLight(t, force = false) {
    this.timeOfDay = t;
    const L = lightAt(t);
    G.uSunDir.value.copy(L.sunDir);
    this.sun.position.copy(L.sunDir).multiplyScalar(100);
    this.sun.color.copy(L.sunColor);
    this.sun.intensity = L.sunIntensity;
    this.sky.uniforms.uSunCol.value.copy(L.skySun);
    this.sky.uniforms.uDeck.value.copy(L.deck);
    G.uFogCol.value.copy(L.fog);
    G.uFogSunCol.value.copy(L.fogSun);
    this.baseExposure = L.exposure;
    // re-bake the environment when the light has moved enough
    if (force || Math.abs(t - this.envTime) > 0.04) {
      this.envRT?.dispose();
      this.envRT = this.sky.capture(this.renderer, this.pmrem);
      this.scene.environment = this.envRT.texture;
      this.envTime = t;
    }
  }

  resize() {
    const c = this.renderer.domElement;
    const w = c.clientWidth, h = c.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.pipeline.resize();
  }

  setQuality(q) {
    this.quality = q;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'high' ? 1.5 : 1));
    this.sun.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.pipeline.quality = q;
    this.resize();
  }

  render(dt) {
    this.pipeline.params.exposure = this.baseExposure * (this.exposureMul ?? 1);
    this.pipeline.render(dt);
  }
}
