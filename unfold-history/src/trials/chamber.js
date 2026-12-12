import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FAMILIES = ['gsm8k', 'osworld', 'arc'];
const COLORS = { gsm8k: 0xf0bd75, osworld: 0x79d9de, arc: 0xb8a2ef };
const clamp = value => Math.max(0, Math.min(1, Number(value) || 0));

/** A decorative chamber, driven entirely by the host's frame loop and puzzle state. */
export function createTrialChamber(canvas, { quality = 'high' } = {}) {
  const detailed = quality !== 'fast';
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const motionQuery = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery?.matches ?? false;
  let disposed = false;
  let elapsed = 0;
  let celebration = 0;
  let focus = null;
  let doorAmount = 0;
  let viewportWidth = 1;
  let viewportHeight = 1;
  const progress = { gsm8k: 0, osworld: 0, arc: 0 };
  const cameraTarget = new THREE.Vector3();
  const cameraHome = new THREE.Vector3();
  const lookHome = new THREE.Vector3();
  const pickRay = new THREE.Raycaster();
  const pickPointer = new THREE.Vector2();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: detailed, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x111b22);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111b22);
  scene.fog = new THREE.Fog(0x111b22, 20, 43);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 65);

  const environment = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environmentTarget = pmrem.fromScene(environment, 0.06);
  scene.environment = environmentTarget.texture;
  scene.environmentIntensity = 0.48;
  environment.dispose();
  pmrem.dispose();

  const geometry = value => { geometries.add(value); return value; };
  const material = properties => {
    const value = new THREE.MeshStandardMaterial(properties);
    materials.add(value);
    return value;
  };
  const physical = properties => {
    const value = new THREE.MeshPhysicalMaterial(properties);
    materials.add(value);
    return value;
  };
  const mesh = (shape, surface, parent = scene, position = [0, 0, 0]) => {
    const value = new THREE.Mesh(shape, surface);
    value.position.set(...position);
    value.castShadow = true;
    value.receiveShadow = true;
    parent.add(value);
    return value;
  };
  const boxCache = new Map();
  const box = (width, height, depth, surface, parent, position, radius = 0.04) => {
    const key = `${width}/${height}/${depth}/${radius}`;
    if (!boxCache.has(key)) boxCache.set(key, geometry(new RoundedBoxGeometry(width, height, depth, detailed ? 2 : 1, radius)));
    return mesh(boxCache.get(key), surface, parent, position);
  };
  const ring = (radius, thickness, surface, parent, position, arc = Math.PI * 2) =>
    mesh(geometry(new THREE.TorusGeometry(radius, thickness, 8, detailed ? 72 : 40, arc)), surface, parent, position);
  const cylinder = (radiusTop, radiusBottom, height, surface, parent, position) =>
    mesh(geometry(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, detailed ? 64 : 32)), surface, parent, position);

  // Continuous, softly veined stone: canvas resolution does not define the visual style.
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = stoneCanvas.height = 512;
  const stoneContext = stoneCanvas.getContext('2d');
  stoneContext.fillStyle = '#a5aaa6';
  stoneContext.fillRect(0, 0, 512, 512);
  let noiseSeed = 1947;
  const random = () => {
    noiseSeed = (Math.imul(noiseSeed, 1664525) + 1013904223) >>> 0;
    return noiseSeed / 4294967296;
  };
  for (let i = 0; i < 85; i++) {
    const x = random() * 512, y = random() * 512;
    const radius = 40 + random() * 150;
    const gradient = stoneContext.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, i % 2 ? '#616c7211' : '#f1e6ce15');
    gradient.addColorStop(1, '#ffffff00');
    stoneContext.fillStyle = gradient;
    stoneContext.fillRect(0, 0, 512, 512);
  }
  for (let i = 0; i < 22; i++) {
    const y = random() * 650 - 70;
    stoneContext.beginPath();
    stoneContext.moveTo(-40, y);
    stoneContext.bezierCurveTo(140, y - 120, 240, y + 100, 560, y - 140);
    stoneContext.strokeStyle = i % 3 ? '#37495512' : '#e1d5be24';
    stoneContext.lineWidth = 0.5 + random() * 2;
    stoneContext.stroke();
  }
  const stoneTexture = new THREE.CanvasTexture(stoneCanvas);
  stoneTexture.colorSpace = THREE.SRGBColorSpace;
  stoneTexture.wrapS = stoneTexture.wrapT = THREE.RepeatWrapping;
  stoneTexture.repeat.set(2, 2);
  stoneTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  textures.add(stoneTexture);
  const stone = material({ color: 0xb3b8b3, map: stoneTexture, bumpMap: stoneTexture, bumpScale: 0.025, roughness: 0.8, metalness: 0.02 });
  const darkStone = material({ color: 0x35464a, map: stoneTexture, bumpMap: stoneTexture, bumpScale: 0.025, roughness: 0.69, metalness: 0.06 });
  const floorStone = material({ color: 0x414e50, map: stoneTexture, roughness: 0.58, metalness: 0.08 });
  const steel = material({ color: 0x53636b, roughness: 0.32, metalness: 0.86 });
  const brushedSteel = material({ color: 0x9fa9ac, roughness: 0.41, metalness: 0.85 });
  const bronze = material({ color: 0xa58a60, roughness: 0.37, metalness: 0.82 });
  const black = material({ color: 0x111c23, roughness: 0.62, metalness: 0.25 });
  const white = material({ color: 0xe3e0d4, roughness: 0.31, metalness: 0.12 });
  const seam = material({ color: 0x1a292f, roughness: 0.9 });
  const glass = physical({
    color: 0xc7eff0, metalness: 0.05, roughness: 0.13,
    transmission: detailed ? 0.58 : 0,
    transparent: true, opacity: detailed ? 0.9 : 0.34,
    thickness: 0.09, ior: 1.45, clearcoat: 1, clearcoatRoughness: 0.13,
  });

  const keyLight = new THREE.DirectionalLight(0xffe5c2, 3.2);
  keyLight.position.set(-3, 9, 5);
  keyLight.target.position.set(0, 0, -1);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(detailed ? 2048 : 1024, detailed ? 2048 : 1024);
  Object.assign(keyLight.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 0.5, far: 28 });
  keyLight.shadow.bias = -0.0003;
  keyLight.shadow.normalBias = 0.025;
  keyLight.shadow.radius = 3;
  scene.add(keyLight, keyLight.target);
  const fillLight = new THREE.DirectionalLight(0x8acbdc, 1.2);
  fillLight.position.set(7, 5, -4);
  scene.add(fillLight, new THREE.HemisphereLight(0xa5c7d3, 0x293039, 1.1));

  box(26, 0.18, 26, floorStone, scene, [0, -0.23, -2], 0.03);
  for (let index = -5; index <= 5; index++) {
    box(0.018, 0.003, 24, seam, scene, [index * 2.3, -0.137, -2], 0.001);
    box(24, 0.003, 0.018, seam, scene, [0, -0.136, index * 2.3 - 2], 0.001);
  }
  cylinder(6.4, 6.48, 0.22, darkStone, scene, [0.6, -0.025, -1.5]);
  const platformLip = ring(6.36, 0.018, bronze, scene, [0.6, 0.087, -1.5]);
  platformLip.rotation.x = -Math.PI / 2;
  const floorInlay = ring(4.55, 0.013, bronze, scene, [0.6, 0.093, -1.5]);
  floorInlay.rotation.x = -Math.PI / 2;

  // Recessed architectural wall and portal; the door leaves really move apart.
  box(14.5, 6.4, 0.65, darkStone, scene, [0.6, 3, -5.7], 0.12);
  for (const x of [-5.5, -3.1, 4.3, 6.7]) {
    box(0.32, 6, 0.34, stone, scene, [x, 2.9, -5.2], 0.045);
    box(0.025, 5.7, 0.03, bronze, scene, [x + 0.1, 2.9, -5.01], 0.005);
  }
  box(14.1, 0.16, 0.5, stone, scene, [0.6, 5.63, -5.18], 0.04);
  box(14.1, 0.07, 0.53, bronze, scene, [0.6, 5.38, -5.18], 0.02);
  box(0.55, 5.8, 6.5, darkStone, scene, [-6.7, 2.7, -2.3], 0.08);
  const portal = new THREE.Group();
  portal.position.set(0.6, 0.1, -5.12);
  scene.add(portal);
  const doorwayGlow = material({ color: 0xc1e9db, emissive: 0xa3d7c7, emissiveIntensity: 0.38, roughness: 0.8 });
  box(3.8, 4.75, 0.08, doorwayGlow, portal, [0, 2.38, 0.03], 0.06);
  for (const side of [-1, 1]) {
    box(0.34, 5.1, 0.55, stone, portal, [side * 2.13, 2.55, 0.25], 0.06);
    box(0.09, 4.75, 0.12, bronze, portal, [side * 1.94, 2.38, 0.59], 0.02);
  }
  box(4.62, 0.33, 0.62, stone, portal, [0, 4.98, 0.28], 0.06);
  box(4.4, 0.14, 1.1, stone, portal, [0, 0.07, 0.46], 0.03);
  const doorLeaves = [-1, 1].map(side => {
    const leaf = new THREE.Group();
    leaf.position.set(side * 0.94, 0, 0.26);
    portal.add(leaf);
    box(1.86, 4.62, 0.2, steel, leaf, [0, 2.4, 0.08], 0.055);
    box(1.6, 4.31, 0.07, darkStone, leaf, [0, 2.4, 0.22], 0.045);
    for (const x of [-0.7, 0.7]) box(0.026, 4.12, 0.025, bronze, leaf, [x, 2.4, 0.27], 0.005);
    for (const y of [0.7, 4.1]) box(1.4, 0.024, 0.025, bronze, leaf, [0, y, 0.27], 0.005);
    const handle = box(0.055, 0.68, 0.14, brushedSteel, leaf, [-side * 0.65, 2.24, 0.32], 0.025);
    handle.rotation.z = side * 0.06;
    return { leaf, side };
  });
  const portalLight = new THREE.PointLight(0xd8ebcd, 0, 9, 2);
  portalLight.position.set(0.6, 2.1, -4.4);
  scene.add(portalLight);

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const shadowContext = shadowCanvas.getContext('2d');
  const shadowGradient = shadowContext.createRadialGradient(64, 64, 9, 64, 64, 63);
  shadowGradient.addColorStop(0, 'rgba(0, 6, 12, 0.48)');
  shadowGradient.addColorStop(0.45, 'rgba(0, 6, 12, 0.25)');
  shadowGradient.addColorStop(1, 'rgba(0, 6, 12, 0)');
  shadowContext.fillStyle = shadowGradient;
  shadowContext.fillRect(0, 0, 128, 128);
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
  textures.add(shadowTexture);
  const contactMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  materials.add(contactMaterial);
  const contactGeometry = geometry(new THREE.PlaneGeometry(3.4, 3.4));

  const devices = {};
  const devicePositions = [[-2.3, 0.1, 0.25], [0.55, 0.1, -0.05], [3.35, 0.1, 0.3]];
  FAMILIES.forEach((family, index) => {
    const root = new THREE.Group();
    root.userData.trialFamily = family;
    root.position.set(...devicePositions[index]);
    scene.add(root);
    const contact = mesh(contactGeometry, contactMaterial, root, [0, 0.003, 0]);
    contact.rotation.x = -Math.PI / 2;
    contact.castShadow = contact.receiveShadow = false;
    cylinder(0.99, 1.11, 0.15, black, root, [0, 0.09, 0]);
    cylinder(0.95, 0.99, 0.12, bronze, root, [0, 0.2, 0]);
    cylinder(0.89, 0.95, 0.88, stone, root, [0, 0.68, 0]);
    cylinder(0.96, 0.91, 0.13, steel, root, [0, 1.18, 0]);
    cylinder(0.87, 0.87, 0.035, black, root, [0, 1.255, 0]);
    const accent = material({ color: COLORS[family], emissive: COLORS[family], emissiveIntensity: 0.3, metalness: 0.33, roughness: 0.3 });
    const baseRing = ring(0.93, 0.012, accent, root, [0, 1.18, 0]);
    baseRing.rotation.x = Math.PI / 2;
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const brace = box(0.09, 0.79, 0.035, bronze, root, [Math.sin(angle) * 0.91, 0.68, Math.cos(angle) * 0.91], 0.012);
      brace.rotation.y = angle;
    }
    const lamps = [];
    for (let part = 0; part < 3; part++) {
      const lampMaterial = material({ color: COLORS[family], emissive: COLORS[family], emissiveIntensity: 0.04, metalness: 0.2, roughness: 0.4 });
      const lamp = ring(0.98, 0.02, lampMaterial, root, [0, 0.22, 0], 0.38);
      lamp.rotation.x = Math.PI / 2;
      lamp.rotation.z = -0.66 + part * 0.48;
      lamps.push(lampMaterial);
    }
    const cap = new THREE.Group();
    cap.position.y = 1.31;
    root.add(cap);
    const halo = ring(0.66, 0.014, accent, cap, [0, 0.025, 0]);
    halo.rotation.x = Math.PI / 2;
    const light = new THREE.PointLight(COLORS[family], 2.4, 3.5, 2);
    light.position.set(0, 1.65, 0.15);
    root.add(light);
    const portalLamp = material({ color: COLORS[family], emissive: COLORS[family], emissiveIntensity: 0.08, roughness: 0.3, metalness: 0.25 });
    box(0.62, 0.055, 0.05, portalLamp, portal, [(index - 1) * 1.05, 4.97, 0.61], 0.015);
    devices[family] = { root, cap, accent, lamps, portalLamp, light, amount: 0, focusAmount: 0, animated: [] };
  });
  const pickRoots = FAMILIES.map(family => devices[family].root);

  // Mathematics: brass orbital instruments surrounding an ivory solid.
  const math = devices.gsm8k;
  cylinder(0.2, 0.32, 0.15, bronze, math.cap, [0, 0.08, 0]);
  for (const side of [-1, 1]) box(0.08, 0.9, 0.08, bronze, math.cap, [side * 0.67, 0.48, 0], 0.025);
  const orbits = new THREE.Group();
  orbits.position.y = 0.91;
  math.cap.add(orbits);
  const outerOrbit = ring(0.72, 0.035, bronze, orbits);
  outerOrbit.rotation.y = 0.25;
  const middleOrbit = ring(0.59, 0.018, math.accent, orbits);
  middleOrbit.rotation.set(1.05, 0.4, 0.2);
  const innerOrbit = ring(0.48, 0.025, brushedSteel, orbits);
  innerOrbit.rotation.set(-0.6, 0.8, 0);
  const mathCore = mesh(geometry(new THREE.IcosahedronGeometry(0.32, 0)), white, orbits);
  mathCore.rotation.set(0.32, 0.25, 0.2);
  const coreEdges = new THREE.LineSegments(geometry(new THREE.EdgesGeometry(mathCore.geometry)), new THREE.LineBasicMaterial({ color: 0xac8b57, transparent: true, opacity: 0.7 }));
  materials.add(coreEdges.material);
  mathCore.add(coreEdges);
  const beadGeometry = geometry(new THREE.SphereGeometry(0.055, 12, 8));
  for (let i = 0; i < 12; i++) {
    const theta = (i / 12) * Math.PI * 2;
    mesh(beadGeometry, bronze, outerOrbit, [Math.cos(theta) * 0.72, Math.sin(theta) * 0.72, 0]);
  }
  math.animated.push({ object: middleOrbit, axis: 'z', base: 0.2, speed: 0.12 }, { object: mathCore, axis: 'y', base: 0.25, speed: 0.16 });

  // Desktop interaction: layered glass windows held by a tangible metal stand.
  const desktop = devices.osworld;
  cylinder(0.27, 0.36, 0.08, brushedSteel, desktop.cap, [0, 0.065, 0]);
  box(0.14, 0.65, 0.12, bronze, desktop.cap, [0, 0.39, 0], 0.035);
  const screen = new THREE.Group();
  screen.position.set(0, 0.95, 0.04);
  screen.rotation.y = -0.12;
  screen.rotation.x = -0.12;
  desktop.cap.add(screen);
  box(1.39, 1.03, 0.05, glass, screen, [0.13, 0.16, -0.14], 0.055);
  box(1.4, 1.02, 0.075, steel, screen, [0, 0, 0], 0.06);
  box(1.29, 0.9, 0.015, black, screen, [0, 0, 0.046], 0.03);
  box(1.22, 0.04, 0.015, desktop.accent, screen, [0, 0.36, 0.064], 0.008);
  for (let i = 0; i < 3; i++) {
    const dot = mesh(beadGeometry, i === 0 ? desktop.accent : bronze, screen, [-0.51 + i * 0.1, 0.275, 0.065]);
    dot.scale.setScalar(0.42);
  }
  box(0.3, 0.46, 0.02, steel, screen, [-0.42, -0.05, 0.07], 0.018);
  for (let i = 0; i < 3; i++) box(0.18, 0.025, 0.015, brushedSteel, screen, [-0.42, 0.08 - i * 0.12, 0.09], 0.007);
  for (let row = 0; row < 2; row++) for (let column = 0; column < 2; column++) {
    box(0.3, 0.2, 0.035, row === column ? desktop.accent : white, screen, [-0.02 + column * 0.38, 0.07 - row * 0.28, 0.079], 0.025);
  }
  const pointerShape = new THREE.Shape();
  pointerShape.moveTo(0, 0.19);
  pointerShape.lineTo(0, -0.13);
  pointerShape.lineTo(0.08, -0.05);
  pointerShape.lineTo(0.15, -0.17);
  pointerShape.lineTo(0.21, -0.13);
  pointerShape.lineTo(0.14, -0.01);
  pointerShape.lineTo(0.25, 0);
  pointerShape.closePath();
  const pointer = mesh(geometry(new THREE.ExtrudeGeometry(pointerShape, { depth: 0.025, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.005, bevelThickness: 0.005 })), white, screen, [0.32, -0.15, 0.2]);
  pointer.rotation.z = -0.15;
  desktop.pointer = pointer;
  const keyboard = box(1.04, 0.045, 0.4, brushedSteel, desktop.cap, [0, 0.04, 0.56], 0.025);
  keyboard.rotation.x = 0.08;
  for (let i = 0; i < 3; i++) box(0.83, 0.007, 0.035, black, desktop.cap, [0, 0.072 + i * 0.005, 0.46 + i * 0.095], 0.008);

  // Inductive patterns: an upright physical arrangement of rounded ceramic symbols.
  const pattern = devices.arc;
  const board = new THREE.Group();
  board.position.set(0, 0.84, 0);
  board.rotation.set(-0.11, -0.2, 0);
  pattern.cap.add(board);
  for (const side of [-1, 1]) box(0.08, 0.49, 0.09, bronze, pattern.cap, [side * 0.5, 0.25, -0.05], 0.025);
  box(1.42, 1.42, 0.13, bronze, board, [0, 0, 0], 0.09);
  box(1.31, 1.31, 0.06, darkStone, board, [0, 0, 0.095], 0.065);
  const tokenCircle = geometry(new THREE.CylinderGeometry(0.115, 0.115, 0.065, 28));
  const tokenTriangle = geometry(new THREE.CylinderGeometry(0.135, 0.135, 0.065, 3));
  for (let row = 0; row < 3; row++) for (let column = 0; column < 3; column++) {
    const x = (column - 1) * 0.4, y = (1 - row) * 0.4;
    const tile = box(0.35, 0.35, 0.06, white, board, [x, y, 0.14], 0.035);
    const symbolType = (row + column) % 3;
    const symbolMaterial = row === 2 && column === 2 ? pattern.accent : bronze;
    if (symbolType === 0) {
      const symbol = mesh(tokenCircle, symbolMaterial, tile, [0, 0, 0.065]);
      symbol.rotation.x = Math.PI / 2;
    } else if (symbolType === 1) {
      const symbol = mesh(tokenTriangle, symbolMaterial, tile, [0, 0, 0.065]);
      symbol.rotation.x = Math.PI / 2;
      symbol.rotation.y = Math.PI;
    } else {
      const symbol = box(0.17, 0.17, 0.06, symbolMaterial, tile, [0, 0, 0.065], 0.018);
      symbol.rotation.z = Math.PI / 4;
    }
  }

  // A few restrained light strips articulate depth without a costly postprocess.
  const stripMaterial = material({ color: 0xece2c4, emissive: 0xf2dfb9, emissiveIntensity: 1.1, roughness: 0.6 });
  for (const x of [-4.3, 5.5]) {
    box(0.06, 3.5, 0.06, stripMaterial, scene, [x, 2.9, -5.04], 0.015);
    const sconce = new THREE.PointLight(0xf0d8ae, 6, 4, 2);
    sconce.position.set(x, 3.1, -4.65);
    scene.add(sconce);
  }

  // Pooled celebration glints; no timers, allocations per frame, or extra render loop.
  const sparkCount = detailed ? 28 : 12;
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkSeeds = Array.from({ length: sparkCount }, () => [random(), random(), random()]);
  const sparkGeometry = geometry(new THREE.BufferGeometry());
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  const sparkMaterial = new THREE.PointsMaterial({ color: 0xffe5b1, size: 0.026, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  materials.add(sparkMaterial);
  const sparks = new THREE.Points(sparkGeometry, sparkMaterial);
  sparks.frustumCulled = false;
  sparks.visible = false;
  scene.add(sparks);

  function resize() {
    if (disposed) return;
    const bounds = canvas.getBoundingClientRect();
    viewportWidth = Math.max(1, Math.round(bounds.width || canvas.clientWidth || globalThis.innerWidth || 1280));
    viewportHeight = Math.max(1, Math.round(bounds.height || canvas.clientHeight || globalThis.innerHeight || 800));
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, detailed ? 1.65 : 1));
    renderer.setSize(viewportWidth, viewportHeight, false);
    camera.aspect = viewportWidth / viewportHeight;
    const mobile = camera.aspect < 0.8;
    camera.fov = mobile ? 43 : 42;
    if (mobile) {
      const distance = Math.max(19, 9.2 / camera.aspect);
      cameraHome.set(5.4, 6.9, distance);
      lookHome.set(0.6, 1.8, -1.1);
    } else {
      cameraHome.set(7.7, 5.6, 11.5);
      lookHome.set(-1.2, 1.75, -1.65);
    }
    camera.position.copy(cameraHome);
    cameraTarget.copy(lookHome);
    camera.lookAt(cameraTarget);
    camera.updateProjectionMatrix();
  }

  function setFocus(family) {
    if (disposed) return;
    focus = FAMILIES.includes(family) ? family : null;
  }

  function pick(clientX, clientY) {
    if (disposed || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height || clientX < bounds.left || clientX > bounds.right || clientY < bounds.top || clientY > bounds.bottom) return null;
    pickPointer.set((clientX - bounds.left) / bounds.width * 2 - 1, 1 - (clientY - bounds.top) / bounds.height * 2);
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    pickRay.setFromCamera(pickPointer, camera);
    for (const hit of pickRay.intersectObjects(pickRoots, true)) {
      if (!hit.object.isMesh || !hit.object.visible || hit.object.material === contactMaterial) continue;
      let object = hit.object;
      while (object) {
        if (object.userData.trialFamily) return object.userData.trialFamily;
        object = object.parent;
      }
    }
    return null;
  }

  function setProgress(next = {}) {
    if (disposed) return;
    for (const family of FAMILIES) {
      if (Object.prototype.hasOwnProperty.call(next, family)) progress[family] = clamp(next[family]);
    }
  }

  function celebrate() {
    if (disposed) return;
    celebration = 1;
    sparkMaterial.color.set(focus ? COLORS[focus] : 0xffe5b1);
  }

  function render(dt = 1 / 60) {
    if (disposed) return;
    const delta = Math.max(0, Math.min(0.1, Number(dt) || 0));
    elapsed += delta;
    celebration = Math.max(0, celebration - delta * 0.62);
    const ease = 1 - Math.exp(-delta * (reducedMotion ? 18 : 5));
    const allSolved = FAMILIES.every(family => progress[family] >= 1);
    doorAmount += ((allSolved ? 1 : 0) - doorAmount) * ease * (reducedMotion ? 1 : 0.42);
    for (const { leaf, side } of doorLeaves) leaf.position.x = side * (0.94 + doorAmount * 1.87);
    doorwayGlow.emissiveIntensity = 0.38 + doorAmount * 1.2;
    portalLight.intensity = doorAmount * 14;

    for (let i = 0; i < FAMILIES.length; i++) {
      const family = FAMILIES[i];
      const device = devices[family];
      device.amount += (progress[family] - device.amount) * ease;
      device.focusAmount += ((focus === family ? 1 : 0) - device.focusAmount) * ease;
      const pulse = celebration * (focus === family || !focus ? 1 : 0.2);
      const breathe = reducedMotion ? 0 : Math.sin(elapsed * 0.8 + i * 2) * 0.04;
      device.accent.emissiveIntensity = 0.28 + device.amount * 0.6 + device.focusAmount * 0.45 + pulse * 1.05 + breathe;
      device.light.intensity = 2.2 + device.amount * 3 + device.focusAmount * 3 + pulse * 4;
      device.portalLamp.emissiveIntensity = 0.08 + device.amount * 1.6;
      for (let j = 0; j < 3; j++) device.lamps[j].emissiveIntensity = 0.04 + clamp(device.amount * 3 - j) * 1.9;
      for (const animation of device.animated) animation.object.rotation[animation.axis] = animation.base + (reducedMotion ? 0 : elapsed * animation.speed);
      if (device.pointer) device.pointer.position.y = -0.15 + (reducedMotion ? 0 : Math.sin(elapsed * 0.7) * 0.025);
    }

    // The UI owns camera transitions; focus here only adds a subtle stationary parallax.
    const focusOffset = focus && viewportWidth / viewportHeight >= 0.8 ? (FAMILIES.indexOf(focus) - 1) * 0.16 : 0;
    cameraTarget.x += (lookHome.x + focusOffset - cameraTarget.x) * ease;
    camera.lookAt(cameraTarget);
    sparks.visible = !reducedMotion && celebration > 0;
    if (sparks.visible) {
      const origin = focus ? devices[focus].root.position : devices.osworld.root.position;
      const age = 1 - celebration;
      for (let i = 0; i < sparkCount; i++) {
        const [angle, lift, spread] = sparkSeeds[i];
        const theta = angle * Math.PI * 2;
        const radius = 0.35 + age * (0.5 + spread * 0.8);
        sparkPositions[i * 3] = origin.x + Math.cos(theta) * radius;
        sparkPositions[i * 3 + 1] = 1.4 + lift * 0.9 + age * 1.6;
        sparkPositions[i * 3 + 2] = origin.z + Math.sin(theta) * radius;
      }
      sparkGeometry.attributes.position.needsUpdate = true;
      sparkMaterial.opacity = Math.min(0.7, celebration * 1.5);
    }
    renderer.render(scene, camera);
  }

  const onMotionChange = event => { reducedMotion = event.matches; };
  motionQuery?.addEventListener?.('change', onMotionChange);

  function dispose() {
    if (disposed) return;
    disposed = true;
    motionQuery?.removeEventListener?.('change', onMotionChange);
    scene.environment = null;
    scene.clear();
    for (const item of geometries) item.dispose();
    for (const item of materials) item.dispose();
    for (const item of textures) item.dispose();
    keyLight.shadow.dispose();
    environmentTarget.dispose();
    renderer.renderLists.dispose();
    renderer.dispose();
  }

  resize();
  return { setFocus, setProgress, celebrate, pick, resize, render, dispose };
}
