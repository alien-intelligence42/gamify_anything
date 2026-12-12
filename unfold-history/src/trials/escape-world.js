import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const COLORS = [0x202831, 0x278bda, 0xe45850, 0x3eaa72, 0xe9c94b, 0x929da6, 0xc65c9b, 0xe38b43, 0x66ccd7, 0x923b50];
const COLOR_NAMES = ['黑', '蓝', '红', '绿', '黄', '灰', '品红', '橙', '青', '栗红'];
const PLAYER_HEIGHT = 1.65;
const REACH = 3.2;
const TAU = Math.PI * 2;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** The host owns puzzle rules, keyboard/pointer events, and the animation loop. */
export function createEscapeWorld(canvas, { quality = 'high', onInteract = () => {} } = {}) {
  const high = quality !== 'fast';
  const resources = { geometries: new Set(), materials: new Set(), textures: new Set() };
  const occluders = [];
  const targets = new Map();
  const motionQuery = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery?.matches ?? false;
  let disposed = false, active = false, focused = null;
  let elapsed = 0, playTime = 0, bridgeAmount = 0, doorAmount = 0, waveTime = 0;
  let bridgeReady = false, hitCycle = -1, impact = 0;
  let yaw = 0, pitch = 0, moveX = 0, moveZ = 0, walking = 0;
  let width = 1, height = 1;
  let state = { phase: '', fuse: 'floor', digits: [0, 0], bridge: false, arcGrid: Array.from({ length: 3 }, () => [0, 0, 0]), arcInput: [], arcTrain: [], arcSolved: false, terminal: false, door: false, alarm: 0, ending: false, ink: null, clue: null };
  const position = new THREE.Vector3(0, PLAYER_HEIGHT, 8);
  const raycaster = new THREE.Raycaster();
  raycaster.far = REACH;
  const pointer = new THREE.Vector2();
  const scratch = new THREE.Vector3();
  const scratch2 = new THREE.Vector3();
  const lookQuaternion = new THREE.Quaternion();
  const lookMatrix = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: high, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x0a151e);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a151e);
  // No global fog chunks: the older Hongmen world customizes those globally.
  const camera = new THREE.PerspectiveCamera(68, 1, 0.06, 180);
  camera.rotation.order = 'YXZ';
  camera.position.copy(position);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.06);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.34;
  room.dispose(); pmrem.dispose();

  const geometry = value => { resources.geometries.add(value); return value; };
  const material = props => {
    const value = new THREE.MeshStandardMaterial(props);
    resources.materials.add(value); return value;
  };
  const basic = props => {
    const value = new THREE.MeshBasicMaterial(props);
    resources.materials.add(value); return value;
  };
  const mesh = (shape, surface, parent = scene, xyz = [0, 0, 0], raycast = true) => {
    const value = new THREE.Mesh(shape, surface);
    value.position.set(...xyz); value.castShadow = true; value.receiveShadow = true;
    parent.add(value); if (raycast) occluders.push(value); return value;
  };
  const boxCache = new Map();
  const box = (w, h, d, surface, parent = scene, xyz = [0, 0, 0], radius = 0.025, raycast = true) => {
    const key = [w, h, d, radius].join('/');
    if (!boxCache.has(key)) boxCache.set(key, geometry(new RoundedBoxGeometry(w, h, d, high ? 2 : 1, radius)));
    return mesh(boxCache.get(key), surface, parent, xyz, raycast);
  };
  const cylinder = (radius, length, surface, parent = scene, xyz = [0, 0, 0], segments = 24) =>
    mesh(geometry(new THREE.CylinderGeometry(radius, radius, length, segments)), surface, parent, xyz);
  const ring = (radius, thickness, surface, parent, xyz) =>
    mesh(geometry(new THREE.TorusGeometry(radius, thickness, 8, 40)), surface, parent, xyz);
  const group = (xyz, parent = scene) => { const value = new THREE.Group(); value.position.set(...xyz); parent.add(value); return value; };
  const target = (node, id, label, enabled = () => true) => {
    node.userData.interaction = id;
    targets.set(id, { node, label, enabled });
    return node;
  };
  const planeGeometry = geometry(new THREE.PlaneGeometry(1, 1));
  function display(w, h, parent, xyz, { pixels = 768, background = '#172328', light = false } = {}) {
    const source = document.createElement('canvas'); source.width = pixels; source.height = Math.max(64, Math.round(pixels * h / w));
    const context = source.getContext('2d');
    const texture = new THREE.CanvasTexture(source); texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    resources.textures.add(texture);
    const surface = light ? basic({ map: texture, toneMapped: false }) : material({ map: texture, roughness: 0.7, metalness: 0 });
    const node = mesh(planeGeometry, surface, parent, xyz); node.scale.set(w, h, 1); node.castShadow = false;
    const redraw = draw => { context.fillStyle = background; context.fillRect(0, 0, source.width, source.height); draw(context, source.width, source.height); texture.needsUpdate = true; };
    return { node, redraw, canvas: source };
  }
  function sign(text, w, h, parent, xyz, color = '#d1ddda', background = '#172328') {
    const result = display(w, h, parent, xyz, { pixels: 768, background });
    result.redraw((ctx, cw, ch) => { ctx.fillStyle = color; ctx.font = `600 ${Math.floor(ch * 0.48)}px "PingFang SC",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, cw / 2, ch * 0.53, cw * 0.91); });
    return result.node;
  }

  // Fine continuous aggregate, stains, and brushed wear, never pixelated textures.
  let randomSeed = 3189;
  const random = () => { randomSeed = (Math.imul(randomSeed, 1664525) + 1013904223) >>> 0; return randomSeed / 4294967296; };
  const textureCanvas = document.createElement('canvas'); textureCanvas.width = textureCanvas.height = 512;
  const textureContext = textureCanvas.getContext('2d');
  textureContext.fillStyle = '#8e9795'; textureContext.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 120; i++) {
    const x = random() * 512, y = random() * 512, size = 10 + random() * 110;
    const gradient = textureContext.createRadialGradient(x, y, 0, x, y, size);
    gradient.addColorStop(0, i % 3 ? '#162c3913' : '#d1c0a316'); gradient.addColorStop(1, '#ffffff00');
    textureContext.fillStyle = gradient; textureContext.fillRect(x - size, y - size, size * 2, size * 2);
  }
  for (let i = 0; i < 12000; i++) {
    textureContext.fillStyle = i % 2 ? '#ffffff08' : '#071d2c0a';
    textureContext.fillRect(random() * 512, random() * 512, 0.5 + random() * 1.5, 0.5 + random() * 1.5);
  }
  const aggregate = new THREE.CanvasTexture(textureCanvas); aggregate.colorSpace = THREE.SRGBColorSpace;
  aggregate.wrapS = aggregate.wrapT = THREE.RepeatWrapping; aggregate.repeat.set(2, 2); resources.textures.add(aggregate);
  const concrete = material({ color: 0x89938d, map: aggregate, bumpMap: aggregate, bumpScale: 0.025, roughness: 0.8 });
  const darkConcrete = material({ color: 0x45565a, map: aggregate, roughness: 0.67, metalness: 0.04 });
  const steel = material({ color: 0x344953, roughness: 0.39, metalness: 0.85 });
  const wornSteel = material({ color: 0x728082, map: aggregate, roughness: 0.43, metalness: 0.72 });
  const black = material({ color: 0x111d24, roughness: 0.62, metalness: 0.22 });
  const rubber = material({ color: 0x131a1e, roughness: 0.94, metalness: 0 });
  const brass = material({ color: 0x9c7542, roughness: 0.37, metalness: 0.79 });
  const yellow = material({ color: 0xe8b544, roughness: 0.56, metalness: 0.25 });
  const ivory = material({ color: 0xd9dbcf, roughness: 0.4, metalness: 0.05 });
  const orange = material({ color: 0xcc6b32, roughness: 0.62, metalness: 0.3 });
  const glass = material({ color: 0x7da9b4, transparent: true, opacity: 0.18, metalness: 0.45, roughness: 0.14, side: THREE.DoubleSide, depthWrite: false });
  const lampAmber = material({ color: 0xffc98b, emissive: 0xffb96a, emissiveIntensity: 2.2, roughness: 0.4 });
  const lampRed = material({ color: 0xef6647, emissive: 0xf03a25, emissiveIntensity: 0.5, roughness: 0.3 });
  const lampGreen = material({ color: 0x99e0c6, emissive: 0x63cdb1, emissiveIntensity: 0.3, roughness: 0.35 });
  const lampBlue = material({ color: 0xa4e1e5, emissive: 0x67d2df, emissiveIntensity: 1, roughness: 0.3 });

  const moon = new THREE.DirectionalLight(0x91bad0, 1.25); moon.position.set(-8, 16, -16); scene.add(moon);
  scene.add(new THREE.HemisphereLight(0x9cb7c7, 0x1a292c, 1.05));
  const key = new THREE.SpotLight(0xffd4a1, 115, 20, 0.95, 0.65, 1.5);
  key.position.set(-2.9, 4.2, 5.3); key.target.position.set(0, 0.6, 2.3); key.castShadow = true;
  key.shadow.mapSize.set(high ? 1024 : 512, high ? 1024 : 512); key.shadow.normalBias = 0.035; key.shadow.bias = -0.0003;
  scene.add(key, key.target);
  const controlLight = new THREE.PointLight(0xb7dbe1, 25, 11, 1.6); controlLight.position.set(-0.3, 3.7, -9.5); scene.add(controlLight);
  const deskLight = new THREE.PointLight(0xffbb73, 8, 5, 1.5); deskLight.position.set(3.5, 2.4, -10.6); scene.add(deskLight);
  const exitLight = new THREE.PointLight(0x8fe7ca, 4, 7, 1.5); exitLight.position.set(0, 2.4, -16.5); scene.add(exitLight);
  const lightning = new THREE.DirectionalLight(0xb6dbff, 0); lightning.position.set(-20, 18, -20); scene.add(lightning);

  // Two enclosed working rooms, connected only by a five-metre exposed bridge.
  box(9.4, 0.45, 9.8, darkConcrete, scene, [0, -0.25, 4.65], 0.06);
  box(9.4, 0.45, 10.2, darkConcrete, scene, [0, -0.25, -10.05], 0.06);
  box(9.4, 0.3, 9.6, darkConcrete, scene, [0, 4.65, 4.7], 0.04);
  box(9.4, 0.3, 10.1, darkConcrete, scene, [0, 4.65, -10.05], 0.04);
  box(9.4, 4.8, 0.3, concrete, scene, [0, 2.25, 9.45], 0.04);
  for (const [center, length] of [[4.65, 9.6], [-10.05, 10]]) {
    for (const side of [-1, 1]) {
      box(0.3, 1.1, length, concrete, scene, [side * 4.55, 0.53, center], 0.035);
      box(0.3, 1.05, length, concrete, scene, [side * 4.55, 4.02, center], 0.035);
      box(0.035, 2.4, length - 0.3, glass, scene, [side * 4.53, 2.25, center], 0.005);
      for (let j = 0; j <= 4; j++) box(0.38, 4.5, 0.14, steel, scene, [side * 4.5, 2.24, center - length / 2 + j * length / 4], 0.02);
      box(0.38, 0.1, length, steel, scene, [side * 4.5, 2.45, center], 0.01);
    }
    for (let j = -3; j <= 3; j++) box(8.7, 0.008, 0.018, steel, scene, [0, -0.018, center + j * 1.2], 0.002);
    for (const x of [-3, 0, 3]) box(0.17, 0.22, length, steel, scene, [x, 4.35, center], 0.02);
  }
  for (const z of [0.03, -5.05]) {
    for (const side of [-1, 1]) {
      box(3.25, 4.6, 0.3, concrete, scene, [side * 3, 2.25, z], 0.04);
      box(0.16, 3.25, 0.38, yellow, scene, [side * 1.38, 1.6, z], 0.02);
    }
    box(2.8, 1.35, 0.35, concrete, scene, [0, 3.9, z], 0.035);
    box(2.65, 0.12, 0.45, steel, scene, [0, 3.2, z], 0.02);
  }
  sign('外桥  /  CROSSING', 2.25, 0.32, scene, [0, 3.65, 0.2], '#e7c78d');
  sign('控制区  /  RELAY', 2.2, 0.32, scene, [0, 3.65, -4.86], '#bde5e3');
  for (const [x, z] of [[-3.8, 5.6], [3.8, 2], [-3.8, -8], [3.8, -12]]) {
    const fixture = group([x, 3.35, z]);
    box(0.42, 0.23, 0.17, steel, fixture, [0, 0, 0]);
    box(0.3, 0.11, 0.07, lampAmber, fixture, [0, -0.03, 0.12], 0.025);
  }
  for (let i = 0; i < 5; i++) {
    const cable = cylinder(0.025, 8.7, rubber, scene, [-3.95 + i * 0.065, 4.12, 4.4], 8);
    cable.rotation.x = Math.PI / 2;
  }
  // Weathered services add recognizable scale without decorative display plinths.
  for (const x of [-4.1, 4.1]) {
    cylinder(0.075, 4.1, wornSteel, scene, [x, 2.05, 8.8]);
    const valve = ring(0.18, 0.025, orange, scene, [x, 1.2, 8.68]);
    for (const angle of [0, Math.PI / 2]) { const bar = box(0.33, 0.025, 0.025, orange, valve); bar.rotation.z = angle; }
  }
  box(1.35, 2.2, 0.55, steel, scene, [3.55, 1.1, 8.8], 0.045);
  for (let i = 0; i < 8; i++) box(0.86, 0.028, 0.025, black, scene, [3.55, 1.2 + i * 0.085, 9.09], 0.005);

  // Bench and loose replaceable fuse.
  const bench = group([-2.2, 0, 5.5]);
  box(2.5, 0.13, 1.02, wornSteel, bench, [0, 0.88, 0], 0.045);
  for (const x of [-1.08, 1.08]) for (const z of [-0.37, 0.37]) box(0.1, 0.84, 0.1, steel, bench, [x, 0.42, z], 0.018);
  box(1.95, 0.06, 0.72, steel, bench, [0, 0.26, 0]);
  box(0.62, 0.22, 0.45, orange, bench, [-0.75, 1.05, -0.12], 0.035);
  const fuse = target(group([0.2, 1.12, 0.14], bench), 'fuse', '拿起备用保险丝', () => state.fuse === 'floor');
  const fuseBody = cylinder(0.105, 0.46, ivory, fuse); fuseBody.rotation.z = Math.PI / 2;
  for (const x of [-0.24, 0.24]) { const cap = cylinder(0.11, 0.12, brass, fuse, [x, 0, 0]); cap.rotation.z = Math.PI / 2; }
  sign('FUSE · 40A', 0.35, 0.095, fuse, [0, 0, 0.107], '#20343a', '#d9dbcf');
  sign('应急备件', 1.6, 0.23, bench, [0, 0.68, 0.528], '#e1d4ad');
  const fuseGlow = new THREE.PointLight(0xffcf83, 2.5, 2.2, 1.6); fuseGlow.position.set(-2.0, 1.6, 5.6); scene.add(fuseGlow);

  // Supply breaker: ceramic socket, contacts, conduit, and a power indicator.
  const socketCabinet = group([-2.8, 1.5, 1.3]);
  box(1.12, 1.82, 0.58, steel, socketCabinet, [0, 0, -0.12], 0.055);
  box(1.01, 1.66, 0.065, wornSteel, socketCabinet, [0, 0, 0.21], 0.035);
  const socket = target(group([0, 0.06, 0.28], socketCabinet), 'socket', () => state.fuse === 'installed' ? '供电已恢复' : '装入保险丝');
  box(0.67, 0.53, 0.08, black, socket);
  for (const x of [-0.24, 0.24]) box(0.14, 0.32, 0.15, ivory, socket, [x, 0, 0.06], 0.025);
  const installedFuse = group([0, 0, 0.13], socket);
  const installedBody = cylinder(0.08, 0.38, ivory, installedFuse); installedBody.rotation.z = Math.PI / 2;
  for (const x of [-0.21, 0.21]) { const cap = cylinder(0.09, 0.1, brass, installedFuse, [x, 0, 0]); cap.rotation.z = Math.PI / 2; }
  installedFuse.visible = false;
  const powerLamp = cylinder(0.065, 0.05, lampRed, socketCabinet, [0.34, 0.57, 0.27]); powerLamp.rotation.x = Math.PI / 2;
  sign('01  应急供电', 0.89, 0.19, socketCabinet, [0, 0.69, 0.26]);
  sign('隔离  /  FUSE', 0.85, 0.18, socketCabinet, [0, -0.57, 0.26]);
  for (const x of [-0.35, 0.35]) cylinder(0.045, 1.2, rubber, socketCabinet, [x, -1.3, -0.18], 10);

  // A physical ballast control cabinet; numbers are thumbwheels, not a form.
  const ballast = group([2.4, 1.55, 1.3]);
  box(1.76, 2.2, 0.7, steel, ballast, [0, -0.18, -0.14], 0.07);
  box(1.61, 1.99, 0.065, wornSteel, ballast, [0, -0.16, 0.24], 0.05);
  sign('02  外桥配平', 1.4, 0.22, ballast, [0, 0.67, 0.282]);
  const wheelDisplays = [];
  for (let i = 0; i < 2; i++) {
    const wheel = target(group([(i - 0.5) * 0.66, 0.14, 0.34], ballast), i ? 'wheel-ones' : 'wheel-tens', i ? '调整个位' : '调整十位');
    const dial = cylinder(0.265, 0.16, black, wheel); dial.rotation.x = Math.PI / 2;
    ring(0.235, 0.024, brass, wheel, [0, 0, 0.09]);
    const number = display(0.31, 0.33, wheel, [0, 0, 0.098], { pixels: 256, background: '#10191d', light: true });
    wheelDisplays.push(number);
    sign(i ? '个位' : '十位', 0.34, 0.1, ballast, [(i - 0.5) * 0.66, -0.24, 0.28], '#c6d3cf');
  }
  const launch = target(group([0, -0.63, 0.34], ballast), 'launch', '启动配平 / 展开外桥');
  box(0.8, 0.32, 0.1, yellow, launch, [0, 0, 0], 0.05);
  sign('确认配平', 0.69, 0.18, launch, [0, 0, 0.057], '#20292a', '#dcb045');
  const bridgeStatus = display(1.18, 0.18, ballast, [0, -0.99, 0.28], { pixels: 512, background: '#132126', light: true });
  const ledger = target(group([1.06, 0.02, 0.2], ballast), 'ledger', '阅读配平记录');
  box(0.75, 1.09, 0.05, brass, ledger, [0, 0, 0], 0.035);
  const ledgerPage = display(0.69, 0.97, ledger, [0, -0.02, 0.032], { pixels: 768, background: '#d8d2bd' });
  box(0.24, 0.06, 0.05, steel, ledger, [0, 0.5, 0.045], 0.01);

  // Segmented telescopic bridge. Physics opens only when deployment is finished.
  const bridge = group([0, 0, 0]);
  for (let i = 0; i < 6; i++) {
    box(2.45, 0.18, 0.88, wornSteel, bridge, [0, -0.06, -0.44 - i * 0.87], 0.018);
    for (let j = -3; j <= 3; j++) box(0.025, 0.012, 0.74, black, bridge, [j * 0.3, 0.038, -0.44 - i * 0.87], 0.003);
    for (const side of [-1, 1]) {
      box(0.09, 1.12, 0.09, steel, bridge, [side * 1.18, 0.57, -0.1 - i * 0.87], 0.016);
      box(0.11, 0.06, 0.89, yellow, bridge, [side * 1.18, 1.1, -0.44 - i * 0.87], 0.02);
    }
  }
  bridge.scale.z = 0.015;
  const crossingLamps = [];
  for (const z of [0.25, -5.25]) for (const x of [-1.18, 1.18]) {
    box(0.24, 0.17, 0.23, steel, scene, [x, 0.1, z], 0.04);
    const lamp = box(0.13, 0.04, 0.15, lampRed, scene, [x, 0.2, z], 0.02); crossingLamps.push(lamp);
  }
  for (const z of [0.2, -5.2]) for (let i = -5; i <= 5; i++) {
    const stripe = box(0.12, 0.006, 0.24, i % 2 ? yellow : black, scene, [i * 0.22, 0.011, z], 0.002); stripe.rotation.y = 0.45;
  }

  // ARC diagnostic wall. Training and test input are read-only; nine output keys are physical.
  const arc = group([-2.1, 2.02, -10.7]);
  box(3.42, 2.76, 0.23, steel, arc, [0, 0, -0.06], 0.065);
  box(3.22, 2.55, 0.035, black, arc, [0, 0, 0.075], 0.035);
  sign('03  信号译码  /  PATTERN RELAY', 2.98, 0.19, arc, [0, 1.12, 0.105], '#bfdfdf');
  const trainingDisplay = display(3.02, 0.7, arc, [0, 0.65, 0.105], { pixels: 1536, background: '#18282d', light: true });
  sign('接收信号', 0.8, 0.12, arc, [-0.9, 0.12, 0.11], '#b4c9c8');
  sign('校准输出', 0.91, 0.12, arc, [0.61, 0.12, 0.11], '#e6ce98');
  const inputDisplay = display(0.75, 0.75, arc, [-0.9, -0.35, 0.112], { pixels: 384, background: '#101a21', light: true });
  const arcKeyMaterials = [], arcKeyDisplays = [];
  for (let i = 0; i < 9; i++) {
    const keyGroup = target(group([0.31 + (i % 3) * 0.3, -0.05 - Math.floor(i / 3) * 0.3, 0.15], arc), `arc-${i}`, `调整第 ${Math.floor(i / 3) + 1} 行第 ${i % 3 + 1} 列`);
    const surface = material({ color: COLORS[0], roughness: 0.32, metalness: 0.15, emissive: COLORS[0], emissiveIntensity: 0.09 }); arcKeyMaterials.push(surface);
    box(0.267, 0.267, 0.085, surface, keyGroup, [0, 0, 0], 0.035);
    arcKeyDisplays.push(display(0.19, 0.18, keyGroup, [0, 0, 0.049], { pixels: 128, background: '#202831', light: true }));
  }
  const inkLamps = [];
  for (let i = 0; i < 10; i++) {
    const ink = target(group([-1.35 + i * 0.3, -0.97, 0.15], arc), `ink-${i}`, `选择${COLOR_NAMES[i]}色 ${i}`);
    const surface = material({ color: COLORS[i], roughness: 0.35, metalness: 0.12, emissive: COLORS[i], emissiveIntensity: 0 }); inkLamps.push(surface);
    box(0.24, 0.21, 0.07, surface, ink, [0, 0, 0], 0.026);
    sign(String(i), 0.1, 0.105, ink, [0, -0.01, 0.041], '#f3f1e4', `#${COLORS[i].toString(16).padStart(6, '0')}`);
  }
  const arcCheck = target(group([1.31, -0.39, 0.15], arc), 'arc-check', '验证信号规律');
  box(0.27, 0.54, 0.08, brass, arcCheck, [0, 0, 0], 0.035);
  sign('校验', 0.23, 0.17, arcCheck, [0, 0, 0.047], '#f2dfb6', '#68543b');
  const arcStatus = display(1.9, 0.13, arc, [0, -1.21, 0.11], { pixels: 768, background: '#122025', light: true });
  for (const x of [-1.5, 1.5]) cylinder(0.035, 1.0, rubber, arc, [x, -1.78, -0.14], 8);

  // An actual computer on a bolted steel workbench.
  const terminal = target(group([2.8, 0, -11.1]), 'terminal', '操作中继终端');
  box(2.0, 0.12, 1.05, wornSteel, terminal, [0, 0.89, 0], 0.045);
  for (const x of [-0.85, 0.85]) for (const z of [-0.4, 0.4]) box(0.1, 0.85, 0.1, steel, terminal, [x, 0.42, z], 0.015);
  box(0.4, 0.06, 0.28, steel, terminal, [0, 0.99, -0.1]);
  box(0.11, 0.4, 0.11, steel, terminal, [0, 1.17, -0.2]);
  box(1.26, 0.87, 0.17, black, terminal, [0, 1.65, -0.17], 0.055);
  const terminalDisplay = display(1.12, 0.7, terminal, [0, 1.65, -0.076], { pixels: 768, background: '#061c20', light: true });
  box(0.9, 0.045, 0.3, black, terminal, [-0.13, 0.98, 0.29], 0.026);
  for (let row = 0; row < 3; row++) for (let col = 0; col < 10; col++) box(0.063, 0.012, 0.052, wornSteel, terminal, [-0.47 + col * 0.076, 1.009, 0.2 + row * 0.075], 0.006);
  const mouse = mesh(geometry(new THREE.SphereGeometry(1, 16, 10)), black, terminal, [0.63, 1, 0.28]); mouse.scale.set(0.09, 0.045, 0.15);
  sign('04  控制终端', 1.4, 0.21, terminal, [0, 0.72, 0.548], '#b6d3d0');
  const deskLamp = cylinder(0.11, 0.12, lampAmber, terminal, [0.76, 1.8, -0.2]);
  box(0.025, 0.78, 0.025, brass, terminal, [0.76, 1.38, -0.2]);
  deskLamp.rotation.z = -0.3;

  // Exit is solid until the host unlocks it and both leaves have slid open.
  for (const side of [-1, 1]) box(3.25, 4.6, 0.35, concrete, scene, [side * 3, 2.25, -15.03], 0.04);
  box(2.9, 1.3, 0.4, concrete, scene, [0, 3.9, -15.03], 0.04);
  const exitFrame = target(group([0, 0, -14.84]), 'exit', () => state.door ? '走向撤离码头' : '撤离门：等待授权');
  for (const side of [-1, 1]) box(0.17, 3.3, 0.34, steel, exitFrame, [side * 1.35, 1.6, 0]);
  box(2.85, 0.19, 0.36, steel, exitFrame, [0, 3.23, 0]);
  const doorLeaves = [-1, 1].map(side => {
    const leaf = group([side * 0.64, 0, 0], exitFrame);
    box(1.27, 3.15, 0.16, steel, leaf, [0, 1.56, 0], 0.025);
    box(0.79, 0.48, 0.17, glass, leaf, [0, 2.17, 0.02], 0.015);
    box(0.055, 0.6, 0.1, wornSteel, leaf, [-side * 0.46, 1.51, 0.12], 0.02);
    return { leaf, side };
  });
  sign('05  撤离码头  /  EXIT', 2.3, 0.3, scene, [0, 3.66, -14.8], '#d2e9d6');
  const exitIndicator = box(1.2, 0.055, 0.05, lampRed, scene, [0, 3.18, -14.62], 0.015);
  box(2.9, 0.3, 6, wornSteel, scene, [0, -0.16, -18.05], 0.025);
  for (const side of [-1, 1]) {
    for (const z of [-15.4, -17, -18.6, -20.6]) cylinder(0.035, 1.1, steel, scene, [side * 1.32, 0.55, z], 12);
    box(0.065, 0.065, 5.6, wornSteel, scene, [side * 1.32, 1.1, -18], 0.015);
  }
  box(2.6, 0.4, 1.5, orange, scene, [0, -0.15, -21.1], 0.17);
  box(1.6, 0.42, 0.85, ivory, scene, [0, 0.2, -21.3], 0.14);
  cylinder(0.055, 2.2, steel, scene, [0, 1.4, -20.5]);
  const beacon = mesh(geometry(new THREE.SphereGeometry(0.13, 12, 8)), lampGreen, scene, [0, 2.55, -20.5]);

  // Open sea, slow storm clouds, rain and a directional wave crossing the bridge.
  const seaGeometry = geometry(new THREE.PlaneGeometry(150, 150, high ? 90 : 45, high ? 90 : 45));
  const seaMaterial = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, flash: { value: 0 } },
    vertexShader: `uniform float time; varying vec3 world; varying vec3 n; void main(){vec3 p=position;float a=p.x*.26+time*.9;float b=p.y*.19-time*.63;p.z=sin(a)*.24+sin(b)*.3+sin(p.x*.69+p.y*.37+time*1.4)*.08;n=normalize(vec3(-cos(a)*.0624,-cos(b)*.057,1.));vec4 w=modelMatrix*vec4(p,1.);world=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float time;uniform float flash;varying vec3 world;varying vec3 n;void main(){vec3 normal=normalize(vec3(n.x,n.z,-n.y));vec3 eye=normalize(cameraPosition-world);float fresnel=pow(1.-max(dot(normal,eye),0.),3.);float spec=pow(max(dot(reflect(normalize(vec3(.3,-.7,.5)),normal),eye),0.),70.);float ripple=sin(world.x*.85+world.z*.4+time)*sin(world.z*.52-time*.7);vec3 col=mix(vec3(.012,.043,.06),vec3(.12,.20,.24),fresnel)+spec*.22+ripple*.008+flash*.15;gl_FragColor=vec4(col,1.);}`,
  }); resources.materials.add(seaMaterial);
  const sea = mesh(seaGeometry, seaMaterial, scene, [0, -2.8, -5], false); sea.rotation.x = -Math.PI / 2; sea.castShadow = sea.receiveShadow = false;
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { time: { value: 0 }, flash: { value: 0 } },
    vertexShader: 'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 direction;uniform float time;uniform float flash;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}void main(){vec3 d=normalize(direction);vec2 uv=d.xz/(abs(d.y)+.38)*2.;uv.x+=time*.008;float cloud=noise(uv)*.55+noise(uv*2.1)*.28+noise(uv*4.2)*.17;vec3 c=mix(vec3(.025,.06,.09),vec3(.14,.20,.23),cloud);c=mix(c,vec3(.035,.08,.11),smoothstep(.1,-.4,d.y));c+=flash*.25;gl_FragColor=vec4(c,1.);}`,
  }); resources.materials.add(skyMaterial);
  const sky = mesh(geometry(new THREE.SphereGeometry(90, 28, 16)), skyMaterial, scene, [0, 0, 0], false); sky.castShadow = sky.receiveShadow = false;
  const rainCount = high ? 480 : 180, rainPositions = new Float32Array(rainCount * 6);
  const rainSeeds = Array.from({ length: rainCount }, () => [random() * 25 - 12.5, random() * 12, random() * 40 - 22]);
  const rainGeometry = geometry(new THREE.BufferGeometry()); rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMaterial = new THREE.LineBasicMaterial({ color: 0xc3dde3, transparent: true, opacity: 0.23, depthWrite: false }); resources.materials.add(rainMaterial);
  const rain = new THREE.LineSegments(rainGeometry, rainMaterial); rain.frustumCulled = false; scene.add(rain);
  const spray = group([0, 0, -2.5]);
  const sprayMaterial = basic({ color: 0xb9e4e5, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) { const sheet = mesh(planeGeometry, sprayMaterial, spray, [i * 0.45 - 1.8, 0.9, 0], false); sheet.scale.set(0.7, 2.4 + random()); sheet.rotation.y = 0.5; sheet.castShadow = false; }
  spray.visible = false;
  // Offshore antenna silhouettes make the room read as a working relay station.
  for (const x of [-9, 11]) {
    cylinder(0.14, 11, steel, scene, [x, 2.5, -12], 12);
    for (let y = 1; y < 8; y += 1.6) box(2.2, 0.055, 0.055, steel, scene, [x, y, -12]);
    mesh(geometry(new THREE.SphereGeometry(0.09, 10, 6)), lampRed, scene, [x, 8.1, -12]);
  }

  const obstacles = [
    [-3.59, -0.81, 4.88, 6.12], // bench
    [-3.48, -2.12, 0.82, 1.77], // fuse cabinet
    [1.39, 3.46, 0.77, 1.91], // ballast cabinet
    [-3.95, -0.25, -11.08, -10.36], // ARC wall
    [1.66, 3.94, -11.8, -10.4], // terminal desk
    [2.68, 4.2, 8.38, 9.2], // service locker
  ];
  const focusViews = {
    ballast: { point: new THREE.Vector3(2.4, 1.55, 1.3), camera: new THREE.Vector3(2.65, 1.65, 3.7) },
    // The outer palette keys must be inside the same 3.2 m reach as the centre.
    arc: { point: new THREE.Vector3(-2.1, 1.97, -10.7), camera: new THREE.Vector3(-2.1, 1.97, -7.95) },
    terminal: { point: new THREE.Vector3(2.8, 1.45, -11.1), camera: new THREE.Vector3(2.8, 1.65, -8.85) },
  };

  function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    let line = '';
    for (const char of String(text)) {
      if (char === '\n' || ctx.measureText(line + char).width > maxWidth) { ctx.fillText(line, x, y); y += lineHeight; line = char === '\n' ? '' : char; }
      else line += char;
    }
    if (line) { ctx.fillText(line, x, y); y += lineHeight; }
    return y;
  }
  function drawGrid(ctx, grid, x, y, size) {
    if (!Array.isArray(grid) || !grid.length || !Array.isArray(grid[0]) || !grid[0].length) return;
    const cell = size / Math.max(grid.length, grid[0].length);
    const ox = x + (size - grid[0].length * cell) / 2, oy = y + (size - grid.length * cell) / 2;
    for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[r].length; c++) {
      ctx.fillStyle = `#${COLORS[clamp(Number(grid[r][c]) || 0, 0, 9)].toString(16).padStart(6, '0')}`;
      ctx.fillRect(ox + c * cell + 2, oy + r * cell + 2, cell - 4, cell - 4);
      ctx.strokeStyle = '#e0eef044'; ctx.lineWidth = 1; ctx.strokeRect(ox + c * cell + 2.5, oy + r * cell + 2.5, cell - 5, cell - 5);
    }
  }
  function updateDisplays() {
    for (let i = 0; i < 2; i++) wheelDisplays[i].redraw((ctx, cw, ch) => {
      ctx.font = `500 ${Math.floor(ch * 0.8)}px ui-monospace,monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = state.fuse === 'installed' ? '#f0d19e' : '#8d9a95'; ctx.fillText(String(state.digits?.[i] ?? 0), cw / 2, ch * 0.55);
    });
    bridgeStatus.redraw((ctx, cw, ch) => { ctx.fillStyle = state.bridge ? '#a9e5c4' : '#c7a77a'; ctx.font = `500 ${Math.floor(ch * 0.55)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(state.bridge ? '配平完成 · 外桥展开' : state.fuse === 'installed' ? '液压就绪 · 等待配平' : '离线 · 检查应急供电', cw / 2, ch / 2, cw * 0.94); });
    ledgerPage.redraw((ctx, cw, ch) => {
      ctx.fillStyle = '#28383b'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.font = `600 ${Math.floor(cw * 0.065)}px "PingFang SC",sans-serif`;
      let y = wrapText(ctx, state.clue?.title || '外桥配平记录', cw * 0.08, ch * 0.08, cw * 0.84, cw * 0.085);
      ctx.strokeStyle = '#697068'; ctx.beginPath(); ctx.moveTo(cw * 0.08, y + 18); ctx.lineTo(cw * 0.92, y + 18); ctx.stroke();
      y += 42; ctx.font = `${Math.floor(cw * 0.045)}px "PingFang SC",sans-serif`;
      const lines = state.clue?.lines;
      for (const line of (Array.isArray(lines) ? lines : [lines || '按记录计算配平数值。\n旋转十位与个位后，确认配平。'])) y = wrapText(ctx, line, cw * 0.08, y, cw * 0.84, cw * 0.067) + 12;
      if (state.clue?.unit) { ctx.font = `${Math.floor(cw * 0.04)}px sans-serif`; ctx.fillText(`记录单位：${state.clue.unit}`, cw * 0.08, ch * 0.89, cw * 0.84); }
    });
    trainingDisplay.redraw((ctx, cw, ch) => {
      const examples = (Array.isArray(state.arcTrain) ? state.arcTrain : []).slice(0, 4);
      if (!examples.length) return;
      const slot = cw / examples.length, size = Math.min(ch * 0.7, slot * 0.37);
      for (let i = 0; i < examples.length; i++) {
        const x = slot * i; ctx.fillStyle = '#b6d0cf'; ctx.font = `500 ${Math.floor(ch * 0.1)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(`已解信号 ${i + 1}`, x + slot / 2, ch * 0.15);
        drawGrid(ctx, examples[i].input, x + slot * 0.055, ch * 0.23, size);
        drawGrid(ctx, examples[i].output, x + slot - size - slot * 0.055, ch * 0.23, size);
        ctx.font = `${Math.floor(ch * 0.17)}px sans-serif`; ctx.fillText('→', x + slot / 2, ch * 0.66);
      }
    });
    inputDisplay.redraw((ctx, cw) => drawGrid(ctx, state.arcInput, 0, 0, cw));
    for (let i = 0; i < 9; i++) {
      const value = Array.isArray(state.arcGrid?.[0]) ? state.arcGrid[Math.floor(i / 3)]?.[i % 3] : state.arcGrid?.[i];
      const digit = clamp(Number(value) || 0, 0, 9), color = COLORS[digit]; arcKeyMaterials[i].color.setHex(color); arcKeyMaterials[i].emissive.setHex(color);
      arcKeyMaterials[i].emissiveIntensity = state.arcSolved ? 0.35 : 0.09;
      arcKeyDisplays[i].redraw((ctx, cw, ch) => {
        ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`; ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = '#f3f2e9'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `500 ${Math.floor(ch * 0.56)}px ui-monospace,monospace`;
        ctx.shadowColor = '#07151c'; ctx.shadowBlur = 3; ctx.fillText(String(digit), cw / 2, ch * 0.53); ctx.shadowBlur = 0;
      });
    }
    for (let i = 0; i < 10; i++) inkLamps[i].emissiveIntensity = state.ink === i ? 0.7 : 0;
    arcStatus.redraw((ctx, cw, ch) => { ctx.fillStyle = state.arcSolved ? '#a9e5c4' : '#b5c9c8'; ctx.font = `${Math.floor(ch * 0.62)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(state.arcSolved ? '信号已恢复 · 终端连通' : '观察示例 → 选色 → 调整输出 → 校验', cw / 2, ch / 2, cw * 0.96); });
    terminalDisplay.redraw((ctx, cw, ch) => {
      ctx.fillStyle = state.arcSolved ? '#9cdec7' : '#809b9e'; ctx.font = `500 ${Math.floor(cw * 0.046)}px ui-monospace,monospace`; ctx.textAlign = 'left';
      const lines = state.door ? ['RELAY / AUTHORIZED', '', '远端撤离协议已签收', 'EXIT CONTROL: READY', '', '授权已保存。前往撤离门。'] : state.arcSolved ? ['RELAY / CONNECTED', '', '中继链路已恢复', 'DESKTOP SESSION: READY', '', '点击终端，完成撤离操作。'] : ['RELAY / OFFLINE', '', '错误：接收信号不一致', 'WAITING FOR CALIBRATION', '', '请先校准左侧信号译码板。'];
      lines.forEach((line, i) => ctx.fillText(line, cw * 0.075, ch * 0.15 + i * ch * 0.135, cw * 0.85));
    });
  }

  function setState(next = {}) {
    if (disposed) return;
    state = { ...state, ...next };
    fuse.visible = state.fuse === 'floor'; installedFuse.visible = state.fuse === 'installed';
    fuseGlow.intensity = state.fuse === 'floor' ? 2.5 : 0;
    powerLamp.material = state.fuse === 'installed' ? lampGreen : lampRed;
    exitIndicator.material = state.door ? lampGreen : lampRed;
    updateDisplays();
  }
  function getHazard() {
    if (!bridgeReady || state.ending) return { warning: false, active: false, until: 0 };
    const t = waveTime % 12;
    return { warning: t >= 8.5 && t < 10.5, active: t >= 10.5, until: t < 8.5 ? 8.5 - t : t < 10.5 ? 10.5 - t : 12 - t };
  }
  function canStand(x, z) {
    const supply = Math.abs(x) <= 4.17 && z >= 0.25 && z <= 9.05;
    const control = Math.abs(x) <= 4.17 && z >= -14.57 && z <= -5.32;
    const connection = bridgeReady && Math.abs(x) <= 0.94 && z >= -5.4 && z <= 0.32;
    const exit = doorAmount > 0.96 && Math.abs(x) <= 1.02 && z <= -14.5 && z >= -20;
    if (!(supply || control || connection || exit)) return false;
    return !obstacles.some(([left, right, back, front]) => x > left - 0.18 && x < right + 0.18 && z > back - 0.18 && z < front + 0.18);
  }
  function movePlayer(dt) {
    if (!active || focused || state.ending) { walking = 0; return; }
    const magnitude = Math.hypot(moveX, moveZ);
    walking = Math.min(1, magnitude);
    if (!magnitude) return;
    const speed = Math.min(1.6, Math.max(Math.abs(moveX), Math.abs(moveZ)));
    const scale = speed / magnitude * 2.35 * dt;
    const dx = (Math.cos(yaw) * moveX - Math.sin(yaw) * moveZ) * scale;
    const dz = (-Math.sin(yaw) * moveX - Math.cos(yaw) * moveZ) * scale;
    // Small bounded steps prevent a long frame from tunnelling past door/cabinet edges.
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.06));
    for (let i = 0; i < steps; i++) {
      if (canStand(position.x + dx / steps, position.z)) position.x += dx / steps;
      if (canStand(position.x, position.z + dz / steps)) position.z += dz / steps;
    }
  }
  function setMove(x, z) {
    moveX = Number.isFinite(x) ? clamp(x, -1.6, 1.6) : 0;
    moveZ = Number.isFinite(z) ? clamp(z, -1.6, 1.6) : 0;
  }
  function look(dx, dy) {
    if (disposed || !active || focused) return;
    if (Number.isFinite(dx)) yaw -= dx * 0.003;
    if (Number.isFinite(dy)) pitch = clamp(pitch - dy * 0.003, -1.15, 1.15);
  }
  function setActive(value) {
    if (disposed) return;
    active = Boolean(value);
    if (!active) moveX = moveZ = 0;
  }
  function focus(id) {
    if (disposed || !active || !focusViews[id]) return false;
    const view = focusViews[id];
    if (position.distanceTo(view.point) > REACH) return false;
    focused = id; moveX = moveZ = 0; return true;
  }
  function unfocus() { focused = null; }
  function nodeVisible(node) {
    while (node) { if (!node.visible) return false; node = node.parent; }
    return true;
  }
  function rayTarget(x, y) {
    if (disposed || !active || state.ending) return null;
    pointer.set(x, y); scene.updateMatrixWorld(true); camera.updateMatrixWorld(); raycaster.setFromCamera(pointer, camera);
    for (const hit of raycaster.intersectObjects(occluders, false)) {
      if (!nodeVisible(hit.object)) continue;
      let node = hit.object;
      while (node && !node.userData.interaction) node = node.parent;
      if (!node) return null; // A real wall/opaque object blocks interaction with what is behind it.
      const entry = targets.get(node.userData.interaction);
      if (!entry || !entry.enabled()) return null;
      return { id: node.userData.interaction, label: typeof entry.label === 'function' ? entry.label() : entry.label };
    }
    return null;
  }
  function getTarget() { return rayTarget(0, 0); }
  function interact() { const hit = getTarget(); if (hit) onInteract(hit.id); return hit; }
  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY) || !rect.width || !rect.height || clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    return rayTarget((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2);
  }
  function project(id) {
    if (disposed) return null;
    const entry = targets.get(id); if (!entry || !entry.enabled() || !nodeVisible(entry.node)) return null;
    scene.updateMatrixWorld(true); camera.updateMatrixWorld();
    // Group origins are deliberately placed on their usable surfaces.
    entry.node.getWorldPosition(scratch);
    if (id === 'terminal') scratch.y += 1.65;
    if (id === 'exit') scratch.y += 1.55;
    const distance = scratch.distanceTo(camera.position);
    scratch2.copy(scratch).project(camera);
    const rect = canvas.getBoundingClientRect();
    return { id, x: rect.left + (scratch2.x + 1) * rect.width / 2, y: rect.top + (1 - scratch2.y) * rect.height / 2, distance, visible: scratch2.z >= -1 && scratch2.z <= 1 && Math.abs(scratch2.x) <= 1 && Math.abs(scratch2.y) <= 1, reachable: distance <= REACH };
  }
  function getPosition() { return { x: position.x, y: position.y, z: position.z, yaw, pitch }; }
  function resize() {
    if (disposed) return;
    const rect = canvas.getBoundingClientRect(); width = Math.max(1, Math.round(rect.width || canvas.clientWidth || 1280)); height = Math.max(1, Math.round(rect.height || canvas.clientHeight || 800));
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, high ? 1.5 : 1)); renderer.setSize(width, height, false);
    camera.aspect = width / height; camera.updateProjectionMatrix();
  }
  function render(dt = 1 / 60) {
    if (disposed) return;
    const delta = clamp(Number(dt) || 0, 0, 0.05); elapsed += delta;
    if (active) playTime += delta;
    const previousReady = bridgeReady;
    const machineDelta = active ? delta : 0;
    bridgeAmount = clamp(bridgeAmount + (state.bridge ? machineDelta / 2.8 : -machineDelta / 2), 0, 1);
    bridge.scale.z = Math.max(0.015, bridgeAmount); bridgeReady = bridgeAmount >= 0.995;
    if (bridgeReady && !previousReady) { waveTime = 0; hitCycle = -1; }
    if (bridgeReady && active && !state.ending) waveTime += delta;
    doorAmount = clamp(doorAmount + (state.door ? machineDelta / 1.4 : -machineDelta / 1.4), 0, 1);
    for (const { leaf, side } of doorLeaves) leaf.position.x = side * (0.64 + doorAmount * 1.28);
    movePlayer(delta);
    const hazard = getHazard();
    if (hazard.active && position.z < 0.2 && position.z > -5.15 && Math.abs(position.x) < 1.2) {
      position.set(0, PLAYER_HEIGHT, 1.2); focused = null; impact = 1; yaw = pitch = 0;
      const cycle = Math.floor(waveTime / 12);
      if (hitCycle !== cycle) { hitCycle = cycle; onInteract('wave-hit'); }
    }
    impact = Math.max(0, impact - delta * 1.9);
    for (const lamp of crossingLamps) lamp.material = !bridgeReady || hazard.active || hazard.warning ? lampRed : lampGreen;
    lampRed.emissiveIntensity = hazard.warning ? (reducedMotion ? 1.5 : Math.sin(elapsed * 10) > 0 ? 2.5 : 0.4) : 0.8 + (Number(state.alarm) || 0) * 0.3;
    lampGreen.emissiveIntensity = 1.2;
    exitLight.intensity = state.door ? 11 : 3;
    if (focused) {
      const view = focusViews[focused];
      camera.position.lerp(view.camera, reducedMotion ? 1 : 1 - Math.exp(-delta * 9));
      lookMatrix.lookAt(camera.position, view.point, up); lookQuaternion.setFromRotationMatrix(lookMatrix); camera.quaternion.slerp(lookQuaternion, reducedMotion ? 1 : 1 - Math.exp(-delta * 11));
    } else {
      camera.position.copy(position);
      const bob = reducedMotion || !active ? 0 : Math.sin(playTime * 9) * 0.018 * walking;
      camera.position.y += bob;
      camera.rotation.set(pitch + (reducedMotion ? 0 : Math.sin(elapsed * 28) * impact * 0.025), yaw, reducedMotion ? 0 : Math.sin(elapsed * 23) * impact * 0.018, 'YXZ');
    }
    // Fit the full 3.42 m cabinet with a little margin, including in portrait.
    const targetFov = focused === 'arc'
      ? Math.max(68, 2 * THREE.MathUtils.radToDeg(Math.atan(1.78 / (2.6 * camera.aspect))))
      : focused ? (camera.aspect < 0.8 ? 90 : 62) : 68;
    if (Math.abs(camera.fov - targetFov) > 0.01) { camera.fov += (targetFov - camera.fov) * (reducedMotion ? 1 : 1 - Math.exp(-delta * 10)); camera.updateProjectionMatrix(); }
    const flashPhase = elapsed % 19;
    const flash = reducedMotion ? 0 : flashPhase > 15.9 && flashPhase < 16.16 ? Math.max(0, Math.sin((flashPhase - 15.9) * 45)) * 0.75 : 0;
    lightning.intensity = flash * 1.7; seaMaterial.uniforms.time.value = elapsed; seaMaterial.uniforms.flash.value = flash; skyMaterial.uniforms.time.value = elapsed; skyMaterial.uniforms.flash.value = flash;
    for (let i = 0; i < rainCount; i++) {
      const [x, y, z] = rainSeeds[i], yy = (y - elapsed * (reducedMotion ? 3 : 7)) % 12;
      const py = yy < 0 ? yy + 12 : yy;
      const inside = Math.abs(x) < 4.8 && ((z > 0 && z < 9.6) || (z < -5 && z > -15.2));
      const floor = inside ? 5 : -2;
      const a = i * 6;
      rainPositions[a] = x; rainPositions[a + 1] = floor + py; rainPositions[a + 2] = z;
      rainPositions[a + 3] = x + 0.07; rainPositions[a + 4] = floor + py - 0.34; rainPositions[a + 5] = z + 0.05;
    }
    rainGeometry.attributes.position.needsUpdate = true;
    spray.visible = hazard.active;
    if (hazard.active) {
      const t = (waveTime % 12 - 10.5) / 1.5;
      spray.position.x = -5 + t * 10; sprayMaterial.opacity = Math.sin(t * Math.PI) * 0.23;
    }
    beacon.scale.setScalar(1 + (reducedMotion ? 0 : Math.sin(elapsed * 2) * 0.05));
    renderer.render(scene, camera);
  }
  const onMotionChange = event => { reducedMotion = event.matches; };
  motionQuery?.addEventListener?.('change', onMotionChange);
  function dispose() {
    if (disposed) return;
    disposed = true; active = false;
    motionQuery?.removeEventListener?.('change', onMotionChange);
    scene.environment = null; scene.clear(); targets.clear(); occluders.length = 0;
    for (const value of resources.geometries) value.dispose();
    for (const value of resources.materials) value.dispose();
    for (const value of resources.textures) value.dispose();
    // Restart reuses this canvas immediately. Losing its context would also
    // disable the next voyage's renderer before it can draw the first frame.
    key.shadow.dispose(); environment.dispose(); renderer.dispose();
  }
  resize(); setState({});
  return { setState, setMove, look, setActive, focus, unfocus, getTarget, interact, pick, project, getPosition, getHazard, render, resize, dispose };
}
