import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GothicMusicEngine } from './music.js';

// ---------------------------------------------------------------------------
// Seeded PRNG for deterministic, atmospheric layouts
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function fmtDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function daysBetween(a, b) {
  return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000) + 1;
}

// ---------------------------------------------------------------------------
// State & Audio Engine
// ---------------------------------------------------------------------------
const state = {
  data: window.INITIAL_GITHUB_DATA,
  mode: 'manhattan', // 'manhattan' | 'individual' | 'calendar'
  year: 'all',
  time: 'night', // Default: Gothic Moonlit Night
  showLabels: true,
  autoOrbit: true,
  selected: null,
};

const music = new GothicMusicEngine();

const canvas = document.getElementById('city-canvas');
const labelsLayer = document.getElementById('labels-layer');
const tooltipEl = document.getElementById('tooltip');
const toastEl = document.getElementById('toast');
const inspectorCard = document.getElementById('inspector-card');

// ---------------------------------------------------------------------------
// Renderer, Scene, Camera, Controls
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0c1020, 0.0068);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 500);
camera.position.set(44, 32, 58);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 12;
controls.maxDistance = 175;
controls.autoRotate = state.autoOrbit;
controls.autoRotateSpeed = 0.4;
controls.target.set(0, 4.0, 0);

let camTween = null;
function setCameraPreset(preset, instant = false) {
  const isCal = state.mode === 'calendar';
  const presets = {
    aerial: isCal
      ? { pos: [0, 44, 62], target: [0, 1.2, 0] }
      : { pos: [44, 32, 58], target: [0, 4.0, 0] },
    skyline: isCal
      ? { pos: [40, 15, 22], target: [12, 5.5, 0] }
      : { pos: [-30, 11.5, 36], target: [-6, 9.5, 1] },
    park: isCal
      ? { pos: [-14, 14, 24], target: [-4, 1.5, 0] }
      : { pos: [14, 9.5, 22], target: [5, 2.2, -3] },
    lake: isCal
      ? { pos: [-34, 9.5, 16], target: [-18, 1.2, 0] }
      : { pos: [24, 6.2, 18], target: [7, 1.6, -5] },
    bridge: isCal
      ? { pos: [44, 18, -32], target: [0, 2.5, 0] }
      : { pos: [46, 11, 20], target: [12, 4.8, 3] },
  };
  const p = presets[preset] || presets.aerial;
  if (instant) {
    camera.position.set(...p.pos);
    controls.target.set(...p.target);
    camTween = null;
    controls.update();
  } else {
    camTween = {
      startPos: camera.position.clone(),
      endPos: new THREE.Vector3(...p.pos),
      startTarget: controls.target.clone(),
      endTarget: new THREE.Vector3(...p.target),
      t: 0,
    };
  }
}

controls.addEventListener('start', () => {
  camTween = null;
});

// ---------------------------------------------------------------------------
// Lighting, Gothic Sky Dome, Moon Halo, Stars & Gentle Night Rain
// ---------------------------------------------------------------------------
const hemiLight = new THREE.HemisphereLight(0x6e85b8, 0x161421, 0.72);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xb8cbf5, 1.45);
sunLight.position.set(-48, 42, -36);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 190;
const d = 58;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// Warm amber cathedral under-glow rim light
const rimLight = new THREE.DirectionalLight(0xe69850, 0.58);
rimLight.position.set(48, 18, 42);
scene.add(rimLight);

const skyGeo = new THREE.SphereGeometry(260, 32, 20);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTop: { value: new THREE.Color(0x04050c) },
    uMid: { value: new THREE.Color(0x111528) },
    uBottom: { value: new THREE.Color(0x28273e) },
  },
  vertexShader: `
    varying vec3 vPos;
    void main() {
      vPos = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 uTop;
    uniform vec3 uMid;
    uniform vec3 uBottom;
    varying vec3 vPos;
    void main() {
      float h = clamp(vPos.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 col = mix(uBottom, uMid, smoothstep(0.44, 0.62, h));
      col = mix(col, uTop, smoothstep(0.60, 0.92, h));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

// Full Moon + soft glowing atmospheric halo
const orbMesh = new THREE.Mesh(
  new THREE.SphereGeometry(11, 28, 28),
  new THREE.MeshBasicMaterial({ color: 0xf4ecd8, fog: false })
);
orbMesh.position.set(-108, 68, -125);
scene.add(orbMesh);

const haloGeo = new THREE.PlaneGeometry(54, 54);
const haloCanvas = document.createElement('canvas');
haloCanvas.width = 256;
haloCanvas.height = 256;
const hctx = haloCanvas.getContext('2d');
const hGrad = hctx.createRadialGradient(128, 128, 18, 128, 128, 124);
hGrad.addColorStop(0, 'rgba(244, 232, 200, 0.45)');
hGrad.addColorStop(0.45, 'rgba(162, 178, 224, 0.14)');
hGrad.addColorStop(1, 'rgba(16, 20, 40, 0)');
hctx.fillStyle = hGrad;
hctx.fillRect(0, 0, 256, 256);
const haloTex = new THREE.CanvasTexture(haloCanvas);
const haloMat = new THREE.MeshBasicMaterial({
  map: haloTex,
  transparent: true,
  opacity: 0.9,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  fog: false,
});
const haloMesh = new THREE.Mesh(haloGeo, haloMat);
haloMesh.position.copy(orbMesh.position);
scene.add(haloMesh);

// Starfield
const starCount = 900;
const starPositions = new Float32Array(starCount * 3);
const starRng = mulberry32(666);
for (let i = 0; i < starCount; i++) {
  const theta = starRng() * Math.PI * 2;
  const phi = Math.acos(starRng() * 0.82 + 0.14);
  const r = 212 + starRng() * 24;
  starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  starPositions[i * 3 + 1] = r * Math.cos(phi);
  starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
const starMat = new THREE.PointsMaterial({
  color: 0xe6ecff,
  size: 1.0,
  transparent: true,
  opacity: 0.9,
  fog: false,
});
scene.add(new THREE.Points(starGeo, starMat));

// Subtle falling Gothic rain streaks
const rainCount = 520;
const rainPositions = new Float32Array(rainCount * 6);
const rainRng = mulberry32(1313);
for (let i = 0; i < rainCount; i++) {
  const rx = (rainRng() - 0.5) * 120;
  const ry = rainRng() * 52;
  const rz = (rainRng() - 0.5) * 90;
  rainPositions[i * 6] = rx;
  rainPositions[i * 6 + 1] = ry;
  rainPositions[i * 6 + 2] = rz;
  rainPositions[i * 6 + 3] = rx - 0.15;
  rainPositions[i * 6 + 4] = ry - 1.5;
  rainPositions[i * 6 + 5] = rz;
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
const rainMat = new THREE.LineBasicMaterial({
  color: 0x9bb2d8,
  transparent: true,
  opacity: 0.2,
});
const rainLines = new THREE.LineSegments(rainGeo, rainMat);
scene.add(rainLines);

// ---------------------------------------------------------------------------
// Procedural Gothic Textures (Pointed Lancet Windows & Stained Glass!)
// ---------------------------------------------------------------------------
function makeGothicFacadeTextures(opts) {
  const {
    wall = '#2b2c36',
    stoneTrim = '#3d3e4b',
    windowDark = '#10131e',
    windowLit = '#ffca7a',
    stainedAlt = '#b8424d',
    cols = 6,
    rows = 14,
    litChance = 0.42,
    seed = 1,
    stainedChance = 0.16,
  } = opts;
  const w = 256;
  const h = 512;
  const cDay = document.createElement('canvas');
  cDay.width = w;
  cDay.height = h;
  const ctx = cDay.getContext('2d');

  const cEm = document.createElement('canvas');
  cEm.width = w;
  cEm.height = h;
  const ectx = cEm.getContext('2d');

  const rng = mulberry32(seed);
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // Subtle weathered stone ashlar masonry blocks
  for (let y = 0; y < h; y += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, y, w, 1.5);
    const offset = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = offset; x < w; x += 32) {
      ctx.fillRect(x, y, 1.2, 16);
    }
  }
  // Softer soot gradient toward base
  const soot = ctx.createLinearGradient(0, 0, 0, h);
  soot.addColorStop(0, 'rgba(255,255,255,0.04)');
  soot.addColorStop(0.7, 'rgba(0,0,0,0)');
  soot.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = soot;
  ctx.fillRect(0, 0, w, h);

  const cellW = w / cols;
  const cellH = h / rows;

  // Vertical Gothic stone ribs between lancets
  ctx.fillStyle = stoneTrim;
  for (let c = 0; c < cols; c++) {
    ctx.fillRect(c * cellW, 0, 4, h);
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = c * cellW + cellW / 2;
      const ww = cellW * 0.56;
      const wh = cellH * 0.68;
      const topY = r * cellH + cellH * 0.16;
      const botY = topY + wh;
      const archY = topY + wh * 0.32;

      const isLit = rng() < litChance;
      const isStained = rng() < stainedChance;

      const drawLancet = (target) => {
        target.beginPath();
        target.moveTo(cx - ww / 2, botY);
        target.lineTo(cx - ww / 2, archY);
        target.quadraticCurveTo(cx - ww / 2, topY + 2, cx, topY);
        target.quadraticCurveTo(cx + ww / 2, topY + 2, cx + ww / 2, archY);
        target.lineTo(cx + ww / 2, botY);
        target.closePath();
      };

      drawLancet(ctx);
      ctx.fillStyle = isLit ? '#40343e' : windowDark;
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 200, 170, 0.14)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (isLit) {
        drawLancet(ectx);
        const col = isStained ? stainedAlt : rng() < 0.8 ? windowLit : '#9ac0ff';
        ectx.fillStyle = col;
        ectx.globalAlpha = 0.62 + rng() * 0.36;
        ectx.fill();
        ectx.globalAlpha = 1;
        // Central stone mullion cross inside glowing lancet
        ectx.fillStyle = '#000000';
        ectx.fillRect(cx - 0.8, topY + 4, 1.6, wh - 4);
      }
    }
  }

  const map = new THREE.CanvasTexture(cDay);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(cEm);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  return { map, emissiveMap };
}

function makeRoseWindowTexture(primary = '#d84a56', accent = '#f7c86b') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0e0f17';
  ctx.fillRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 114);
  grad.addColorStop(0, accent);
  grad.addColorStop(0.45, primary);
  grad.addColorStop(0.82, '#3d4c9c');
  grad.addColorStop(1, '#12131d');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 110, 0, Math.PI * 2);
  ctx.fill();

  // Tracery spokes
  ctx.strokeStyle = '#14151e';
  ctx.lineWidth = 7;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112);
    ctx.stroke();
  }
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeClockfaceTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#15151e';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#f8d58c';
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1d1b24';
  ctx.lineWidth = 6;
  ctx.stroke();
  // Tick marks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40);
    ctx.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Clock hands at midnight-ish (11:55 gothic drama!)
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 24);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(48, 34);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCobbleRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1c1e26';
  ctx.fillRect(0, 0, 256, 256);

  const rng = mulberry32(77);
  for (let y = 0; y < 256; y += 10) {
    for (let x = 0; x < 256; x += 14) {
      const v = 26 + Math.floor(rng() * 18);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 7})`;
      ctx.fillRect(x + ((y / 10) % 2) * 5, y, 11, 8);
    }
  }
  // Aged brass lane dashes
  ctx.fillStyle = 'rgba(202, 162, 92, 0.55)';
  for (let y = 10; y < 256; y += 40) {
    ctx.fillRect(126, y, 4, 18);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeTwilightGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#253c2f';
  ctx.fillRect(0, 0, 256, 256);
  const rng = mulberry32(99);
  for (let i = 0; i < 1800; i++) {
    const l = rng() > 0.5 ? 'rgba(64,102,76,0.34)' : 'rgba(22,38,30,0.38)';
    ctx.fillStyle = l;
    const r = 1 + rng() * 4;
    ctx.fillRect(rng() * 256, rng() * 256, r, r);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

const roadTex = makeCobbleRoadTexture();
const grassTex = makeTwilightGrassTexture();
const roseTexRuby = makeRoseWindowTexture('#cc3b4e', '#f5c66c');
const roseTexTeal = makeRoseWindowTexture('#2d9d8f', '#d8f3dc');
const clockTex = makeClockfaceTexture();

const facadeCache = new Map();
function getFacadeMaterial(style, seed) {
  const key = `${style}-${seed % 6}`;
  if (facadeCache.has(key)) return facadeCache.get(key);

  const palettes = {
    deco: {
      wall: '#343542',
      stoneTrim: '#4c4c5d',
      windowLit: '#ffca74',
      stainedAlt: '#cc3b4e',
      cols: 6,
      rows: 16,
      litChance: 0.44,
      stainedChance: 0.2,
      roughness: 0.72,
      metalness: 0.14,
    },
    chrysler: {
      wall: '#474754',
      stoneTrim: '#666370',
      windowLit: '#ffdc9c',
      stainedAlt: '#5e7ce2',
      cols: 6,
      rows: 14,
      litChance: 0.46,
      stainedChance: 0.14,
      roughness: 0.58,
      metalness: 0.28,
    },
    emerald: {
      wall: '#203235',
      stoneTrim: '#355452',
      windowLit: '#a8f0da',
      stainedAlt: '#3da88e',
      cols: 7,
      rows: 15,
      litChance: 0.42,
      stainedChance: 0.24,
      roughness: 0.45,
      metalness: 0.36,
    },
    glass: {
      wall: '#262b3b',
      stoneTrim: '#3c435a',
      windowLit: '#ffd89a',
      stainedAlt: '#5c82d6',
      cols: 7,
      rows: 14,
      litChance: 0.4,
      stainedChance: 0.16,
      roughness: 0.42,
      metalness: 0.38,
    },
    copper: {
      wall: '#473634',
      stoneTrim: '#695149',
      windowLit: '#ffd085',
      stainedAlt: '#c45a46',
      cols: 5,
      rows: 10,
      litChance: 0.48,
      stainedChance: 0.15,
      roughness: 0.74,
      metalness: 0.16,
    },
    brick: {
      wall: '#4d2b2b',
      stoneTrim: '#3a2224',
      windowLit: '#ffca78',
      stainedAlt: '#b8424d',
      cols: 4,
      rows: 6,
      litChance: 0.55,
      stainedChance: 0.1,
      roughness: 0.86,
      metalness: 0.06,
    },
    sandstone: {
      wall: '#6e6457',
      stoneTrim: '#8b7e6d',
      windowLit: '#ffe0a3',
      stainedAlt: '#4f9a92',
      cols: 5,
      rows: 4,
      litChance: 0.52,
      stainedChance: 0.32,
      roughness: 0.8,
      metalness: 0.06,
    },
  };
  const cfg = palettes[style] || palettes.glass;
  const tex = makeGothicFacadeTextures({ ...cfg, seed });
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tex.emissiveMap,
    emissiveIntensity: 1.05,
    roughness: cfg.roughness,
    metalness: cfg.metalness,
  });
  facadeCache.set(key, mat);
  return mat;
}

const nightGlowMaterials = [];
const lampLightMaterials = [];
const beaconMeshes = [];

// ---------------------------------------------------------------------------
// Rippling Obsidian Rivers
// ---------------------------------------------------------------------------
const oceanGeo = new THREE.PlaneGeometry(420, 420, 64, 64);
oceanGeo.rotateX(-Math.PI / 2);
const oceanMat = new THREE.MeshStandardMaterial({
  color: 0x0e192b,
  roughness: 0.16,
  metalness: 0.65,
});
const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
oceanMesh.receiveShadow = true;
scene.add(oceanMesh);

// Dynamic city container
let cityGroup = new THREE.Group();
scene.add(cityGroup);

let interactiveTargets = [];
let animatedBoats = [];
let animatedCars = [];
let animatedTrees = [];
let animatedClouds = [];
let animatedBats = [];
let lakeMistMeshes = [];
let lakeWaterMeshes = [];
let fountainRings = [];
let landmarkPins = [];

// Shared Gothic materials
const grassMat = new THREE.MeshStandardMaterial({
  map: grassTex,
  color: 0x4b7059,
  roughness: 0.94,
});
const pathMat = new THREE.MeshStandardMaterial({
  color: 0x5c585c,
  roughness: 0.92,
});
const limestoneMat = new THREE.MeshStandardMaterial({
  color: 0x5a5864,
  roughness: 0.84,
});
const obsidianStoneMat = new THREE.MeshStandardMaterial({
  color: 0x22232f,
  roughness: 0.72,
  metalness: 0.25,
});
const graniteBaseMat = new THREE.MeshStandardMaterial({
  color: 0x2b2c36,
  roughness: 0.94,
});
const ironMat = new THREE.MeshStandardMaterial({
  color: 0x1b1d26,
  roughness: 0.45,
  metalness: 0.82,
});
const verdigrisMat = new THREE.MeshStandardMaterial({
  color: 0x356960,
  roughness: 0.48,
  metalness: 0.52,
});
const slateRoofMat = new THREE.MeshStandardMaterial({
  color: 0x1c1f2b,
  roughness: 0.58,
  metalness: 0.3,
});
const woodMat = new THREE.MeshStandardMaterial({
  color: 0x3f2d22,
  roughness: 0.92,
});
const roadMat = new THREE.MeshStandardMaterial({
  map: roadTex,
  roughness: 0.75,
  metalness: 0.15,
});

function clearCity() {
  scene.remove(cityGroup);
  cityGroup = new THREE.Group();
  scene.add(cityGroup);

  interactiveTargets = [];
  animatedBoats = [];
  animatedCars = [];
  animatedTrees = [];
  animatedClouds = [];
  animatedBats = [];
  lakeMistMeshes = [];
  lakeWaterMeshes = [];
  fountainRings = [];
  beaconMeshes.length = 0;
  lampLightMaterials.length = 0;
  landmarkPins = [];
  labelsLayer.innerHTML = '';
  state.selected = null;
  inspectorCard.classList.add('hidden');
}

function registerInteractive(obj, meta) {
  obj.traverse((child) => {
    if (child.isMesh) child.userData.meta = meta;
  });
  interactiveTargets.push(obj);
}

function addLabelPin(worldPos, label, badgeText, meta, extraClass = '') {
  const el = document.createElement('div');
  el.className = `landmark-label ${extraClass}`;
  el.innerHTML = `${label}<span class="lbl-count">${badgeText}</span>`;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    selectItem(meta);
  });
  labelsLayer.appendChild(el);
  landmarkPins.push({ el, pos: worldPos.clone(), meta });
}

// ---------------------------------------------------------------------------
// Gothic Architectural Details
// ---------------------------------------------------------------------------
function addCornerPinnacles(g, xSpread, y, zSpread, h = 1.8, mat = limestoneMat) {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, h * 0.45, 0.42), mat);
      base.position.set(sx * xSpread, y + h * 0.22, sz * zSpread);
      base.castShadow = true;
      g.add(base);
      const needle = new THREE.Mesh(new THREE.ConeGeometry(0.28, h * 0.75, 4), slateRoofMat);
      needle.position.set(sx * xSpread, y + h * 0.45 + h * 0.36, sz * zSpread);
      needle.rotation.y = Math.PI / 4;
      needle.castShadow = true;
      g.add(needle);
    }
  }
}

function addFlyingButtresses(g, halfW, baseY, topY, mat = limestoneMat) {
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const armGroup = new THREE.Group();
    armGroup.rotation.y = angle;
    for (const offset of [-halfW * 0.48, halfW * 0.48]) {
      // Outer pier
      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, topY - baseY, 0.5),
        mat
      );
      pier.position.set(offset, (topY + baseY) / 2, halfW + 0.65);
      pier.castShadow = true;
      armGroup.add(pier);
      // Pinnacle atop outer pier
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.35, 4), slateRoofMat);
      pin.position.set(offset, topY + 0.65, halfW + 0.65);
      pin.rotation.y = Math.PI / 4;
      armGroup.add(pin);
      // Angled flying arch rib connecting pier to tower wall
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 1.15), mat);
      rib.position.set(offset, topY - 0.6, halfW + 0.22);
      rib.rotation.x = 0.42;
      armGroup.add(rib);
    }
    g.add(armGroup);
  }
}

function addRoseWindowDisc(g, y, dist, radius = 0.72, tex = roseTexRuby) {
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  lampLightMaterials.push(mat);
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mat);
    const a = (i * Math.PI) / 2;
    w.position.set(Math.sin(a) * dist, y, Math.cos(a) * dist);
    w.rotation.y = a;
    g.add(w);
  }
}

function addClockface(g, y, dist, radius = 0.62) {
  const mat = new THREE.MeshBasicMaterial({ map: clockTex });
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mat);
    const a = (i * Math.PI) / 2;
    c.position.set(Math.sin(a) * dist, y, Math.cos(a) * dist);
    c.rotation.y = a;
    g.add(c);
  }
}

function addRooftopWaterTower(group, x, y, z, scale = 1) {
  const wt = new THREE.Group();
  wt.position.set(x, y, z);
  wt.scale.setScalar(scale);
  const legGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.65, 5);
  for (const [lx, lz] of [
    [-0.18, -0.18],
    [0.18, -0.18],
    [-0.18, 0.18],
    [0.18, 0.18],
  ]) {
    const leg = new THREE.Mesh(legGeo, ironMat);
    leg.position.set(lx, 0.32, lz);
    wt.add(leg);
  }
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.52, 10), woodMat);
  barrel.position.y = 0.85;
  barrel.castShadow = true;
  wt.add(barrel);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.35, 10), ironMat);
  roof.position.y = 1.28;
  wt.add(roof);
  group.add(wt);
}

function addSpireBeacon(group, x, y, z) {
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xff3b30 })
  );
  orb.position.set(x, y, z);
  group.add(orb);
  beaconMeshes.push(orb);
}

function buildSkyscraper({ height, width = 3.2, depth = 3.2, style = 'glass', seed = 1 }) {
  const g = new THREE.Group();
  const mat = getFacadeMaterial(style, seed);
  if (!nightGlowMaterials.includes(mat)) nightGlowMaterials.push(mat);

  const cast = (m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  if (style === 'deco') {
    // Obsidian Cathedral Spire (Woolworth / Gothic Gotham Citadel)
    const h1 = height * 0.2;
    const h2 = height * 0.52;
    const h3 = height * 0.2;

    const podium = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.18, h1, depth * 1.18), mat));
    podium.position.y = h1 / 2;
    g.add(podium);

    const band1 = new THREE.Mesh(new THREE.BoxGeometry(width * 1.24, 0.3, depth * 1.24), limestoneMat);
    band1.position.y = h1;
    g.add(band1);

    const shaft = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, h2, depth * 0.88), mat));
    shaft.position.y = h1 + h2 / 2;
    g.add(shaft);

    // Flying buttresses soaring along the cathedral shaft!
    addFlyingButtresses(g, width * 0.44, h1, h1 + h2 * 0.65, limestoneMat);

    // Glowing stained-glass rose window high on the facade
    addRoseWindowDisc(g, h1 + h2 * 0.78, width * 0.445, Math.min(0.82, width * 0.22), roseTexRuby);

    const belfry = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 0.66, h3, depth * 0.66), obsidianStoneMat));
    belfry.position.y = h1 + h2 + h3 / 2;
    g.add(belfry);

    // Warm glowing lantern belfry glow
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffd280,
      emissive: 0xffa63d,
      emissiveIntensity: 1.15,
      roughness: 0.3,
    });
    lampLightMaterials.push(lanternMat);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(width * 0.5, h3 * 0.46, depth * 0.5), lanternMat);
    lantern.position.y = h1 + h2 + h3 * 0.52;
    g.add(lantern);

    // Corner pinnacles surrounding base of main spire
    addCornerPinnacles(g, width * 0.45, h1 + h2, depth * 0.45, 2.5, limestoneMat);
    addCornerPinnacles(g, width * 0.32, h1 + h2 + h3, depth * 0.32, 1.9, limestoneMat);

    // Dramatic steep octagonal cathedral spire
    const spireH = Math.max(4.5, height * 0.34);
    const spire = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.34, spireH, 8), slateRoofMat));
    spire.position.y = h1 + h2 + h3 + spireH / 2;
    g.add(spire);

    // Iron finial & blinking crimson beacon
    const tipY = h1 + h2 + h3 + spireH;
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 2.2, 6), ironMat);
    finial.position.y = tipY + 1.05;
    g.add(finial);
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.09), ironMat);
    crossBar.position.y = tipY + 1.55;
    g.add(crossBar);
    addSpireBeacon(g, 0, tipY + 2.2, 0);
  } else if (style === 'chrysler') {
    // Neo-Gothic Belfry Tower with pointed arched radial crown
    const h1 = height * 0.22;
    const h2 = height * 0.58;
    const base = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.1, h1, depth * 1.1), mat));
    base.position.y = h1 / 2;
    g.add(base);

    const shaft = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, h2, depth * 0.88), mat));
    shaft.position.y = h1 + h2 / 2;
    g.add(shaft);

    addClockface(g, h1 + h2 * 0.82, width * 0.45, Math.min(0.62, width * 0.19));
    addCornerPinnacles(g, width * 0.42, h1 + h2, depth * 0.42, 2.1, limestoneMat);

    // Tiered Gothic stone crown + pointed roof
    const yCrown = h1 + h2;
    const c1 = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, height * 0.14, depth * 0.72), obsidianStoneMat));
    c1.position.y = yCrown + height * 0.07;
    g.add(c1);

    const glowBandMat = new THREE.MeshStandardMaterial({
      color: 0xffd796,
      emissive: 0xffb347,
      emissiveIntensity: 0.9,
    });
    lampLightMaterials.push(glowBandMat);
    const band = new THREE.Mesh(new THREE.BoxGeometry(width * 0.74, 0.2, depth * 0.74), glowBandMat);
    band.position.y = yCrown + height * 0.11;
    g.add(band);

    const roofH = Math.max(2.8, height * 0.28);
    const roof = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.42, roofH, 4), slateRoofMat));
    roof.position.y = yCrown + height * 0.14 + roofH / 2;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);

    addSpireBeacon(g, 0, yCrown + height * 0.14 + roofH + 0.12, 0);
  } else if (style === 'emerald') {
    // Verdigris Cathedral High-Rise
    const body = cast(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat));
    body.position.y = height / 2;
    g.add(body);

    addRoseWindowDisc(g, height * 0.76, width * 0.51, Math.min(0.62, width * 0.19), roseTexTeal);
    addCornerPinnacles(g, width * 0.44, height, depth * 0.44, 1.8, verdigrisMat);

    const spireH = Math.max(2.6, height * 0.3);
    const roof = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.62, spireH, 4), verdigrisMat));
    roof.position.y = height + spireH / 2;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
    addSpireBeacon(g, 0, height + spireH + 0.14, 0);
  } else if (style === 'copper') {
    // Clocktower Hall with pitched dark slate hip roof
    const shaft = cast(new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.88, depth), mat));
    shaft.position.y = (height * 0.88) / 2;
    g.add(shaft);

    addClockface(g, height * 0.72, width * 0.51, Math.min(0.58, width * 0.2));
    addCornerPinnacles(g, width * 0.45, height * 0.88, depth * 0.45, 1.5, limestoneMat);

    const roof = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.72, height * 0.34, 4), slateRoofMat));
    roof.position.y = height * 0.88 + height * 0.17;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);

    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 1.3, 6), ironMat);
    finial.position.y = height * 0.88 + height * 0.34 + 0.55;
    g.add(finial);
    addSpireBeacon(g, 0, height * 0.88 + height * 0.34 + 1.2, 0);
  } else if (style === 'sandstone') {
    // Founding Chapel Rotunda
    const plinth = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.26, 0.55, depth * 1.26), limestoneMat));
    plinth.position.y = 0.275;
    g.add(plinth);

    const body = cast(new THREE.Mesh(new THREE.CylinderGeometry(width * 0.5, width * 0.55, height * 0.72, 16), mat));
    body.position.y = 0.55 + (height * 0.72) / 2;
    g.add(body);

    const ring = cast(new THREE.Mesh(new THREE.CylinderGeometry(width * 0.57, width * 0.57, 0.25, 16), limestoneMat));
    ring.position.y = 0.55 + height * 0.72;
    g.add(ring);

    const dome = cast(
      new THREE.Mesh(
        new THREE.SphereGeometry(width * 0.48, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        verdigrisMat
      )
    );
    dome.position.y = 0.55 + height * 0.72 + 0.08;
    g.add(dome);

    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 1.2, 6), ironMat);
    finial.position.y = 0.55 + height * 0.72 + width * 0.48 + 0.58;
    g.add(finial);
  } else if (style === 'glass') {
    // Neo-Gothic Slate Monolith with recessed pointed crown
    const body = cast(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat));
    body.position.y = height / 2;
    g.add(body);
    addCornerPinnacles(g, width * 0.44, height, depth * 0.44, 1.6, obsidianStoneMat);
    const crown = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.5, Math.max(1.8, height * 0.24), 4), slateRoofMat));
    crown.position.y = height + Math.max(1.8, height * 0.24) / 2;
    crown.rotation.y = Math.PI / 4;
    g.add(crown);
    if (height > 6) addSpireBeacon(g, 0, height + Math.max(1.8, height * 0.24) + 0.14, 0);
  } else {
    // Gramercy Gothic Brownstone with steep gable & water tower
    const body = cast(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat));
    body.position.y = height / 2;
    g.add(body);

    const cornice = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.08, 0.24, depth * 1.08), obsidianStoneMat));
    cornice.position.y = height;
    g.add(cornice);

    const gable = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.65, 1.3, 4), slateRoofMat));
    gable.position.set(-width * 0.12, height + 0.68, 0);
    gable.rotation.y = Math.PI / 4;
    g.add(gable);

    addRooftopWaterTower(g, width * 0.25, height + 0.15, -depth * 0.2, 0.9);
  }

  return g;
}

// ---------------------------------------------------------------------------
// Gothic Park, Twisted Trees, Wrought-Iron Lamps, Obsidian Lakes, Bats & Boats
// ---------------------------------------------------------------------------
function buildTree(rng, scale = 1, crimson = false) {
  const g = new THREE.Group();
  const trunkH = (0.65 + rng() * 0.4) * scale;
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x262022, roughness: 0.95 });
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05 * scale, 0.1 * scale, trunkH, 5),
    trunkMat
  );
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  g.add(trunk);

  const moodyColors = [0x1c3128, 0x253d32, 0x162620, 0x2c4239];
  const autumnColors = [0x6e2528, 0x873428, 0x99582a, 0x3b2d30];
  const palette = crimson ? autumnColors : moodyColors;
  const fMat = new THREE.MeshStandardMaterial({
    color: palette[Math.floor(rng() * palette.length)],
    roughness: 0.92,
  });

  if (rng() > 0.36) {
    // Tall slender Gothic cypress / gothic pine
    const pine = new THREE.Mesh(new THREE.ConeGeometry(0.36 * scale, 1.75 * scale, 6), fMat);
    pine.position.y = trunkH + 0.72 * scale;
    pine.castShadow = true;
    g.add(pine);
  } else {
    // Moody twisted oak
    const crown = new THREE.Mesh(
      new THREE.IcosahedronGeometry((0.46 + rng() * 0.16) * scale, 0),
      fMat
    );
    crown.position.y = trunkH + 0.28 * scale;
    crown.castShadow = true;
    g.add(crown);
    if (rng() > 0.5) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 * scale, 0), fMat);
      puff.position.set(0.24 * scale, trunkH + 0.16 * scale, 0.16 * scale);
      g.add(puff);
    }
  }
  animatedTrees.push({ obj: g, phase: rng() * Math.PI * 2, speed: 0.75 + rng() * 0.55 });
  return g;
}

function buildParkLamp(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.055, 1.25, 6), ironMat);
  pole.position.y = 0.625;
  g.add(pole);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd07a });
  lampLightMaterials.push(bulbMat);
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), bulbMat);
  lantern.position.y = 1.32;
  g.add(lantern);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.12, 4), ironMat);
  cap.position.y = 1.44;
  cap.rotation.y = Math.PI / 4;
  g.add(cap);
  return g;
}

function buildShapedLake({ x, z, rx, rz, y = 0.72, rot = 0, label, meta, hasBridge = false }) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rot;

  const rimShape = new THREE.Shape();
  const segs = 32;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const wobble = 1 + 0.08 * Math.sin(a * 3) + 0.04 * Math.cos(a * 5);
    const px = Math.cos(a) * (rx + 0.42) * wobble;
    const pz = Math.sin(a) * (rz + 0.42) * wobble;
    if (i === 0) rimShape.moveTo(px, pz);
    else rimShape.lineTo(px, pz);
  }
  const rimGeo = new THREE.ExtrudeGeometry(rimShape, { depth: 0.1, bevelEnabled: false });
  rimGeo.rotateX(-Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, obsidianStoneMat);
  rim.position.y = -0.02;
  rim.receiveShadow = true;
  g.add(rim);

  const lakeShape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const wobble = 1 + 0.08 * Math.sin(a * 3) + 0.04 * Math.cos(a * 5);
    const px = Math.cos(a) * rx * wobble;
    const pz = Math.sin(a) * rz * wobble;
    if (i === 0) lakeShape.moveTo(px, pz);
    else lakeShape.lineTo(px, pz);
  }
  const wGeo = new THREE.ShapeGeometry(lakeShape, 16);
  wGeo.rotateX(-Math.PI / 2);
  const wMat = new THREE.MeshStandardMaterial({
    color: 0x162a42,
    roughness: 0.12,
    metalness: 0.72,
    emissive: 0x10223b,
    emissiveIntensity: 0.4,
  });
  const water = new THREE.Mesh(wGeo, wMat);
  water.position.y = 0.095;
  water.receiveShadow = true;
  g.add(water);
  lakeWaterMeshes.push(water);

  // Soft ghostly mist sheet skimming just over the lake surface
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xaabbe0,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
  });
  const mist = new THREE.Mesh(wGeo, mistMat);
  mist.position.y = 0.36;
  mist.scale.set(0.86, 1, 0.86);
  g.add(mist);
  lakeMistMeshes.push({ obj: mist, baseY: 0.36, phase: x * 0.5 + z });

  // Wrought-iron Bow Bridge
  if (hasBridge) {
    const bridge = new THREE.Group();
    const span = rx * 1.9;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-span * 0.5, 0.12, 0),
      new THREE.Vector3(-span * 0.22, 0.72, 0),
      new THREE.Vector3(0, 0.96, 0),
      new THREE.Vector3(span * 0.22, 0.72, 0),
      new THREE.Vector3(span * 0.5, 0.12, 0),
    ]);
    const deck = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.24, 6, false), obsidianStoneMat);
    deck.scale.set(1, 0.45, 2.2);
    deck.castShadow = true;
    bridge.add(deck);
    for (const side of [-0.46, 0.46]) {
      const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.05, 5, false), ironMat);
      rail.position.set(0, 0.24, side);
      bridge.add(rail);
    }
    bridge.rotation.y = Math.PI * 0.22;
    g.add(bridge);
  }

  cityGroup.add(g);
  if (meta) registerInteractive(g, meta);
  if (label && meta) {
    addLabelPin(new THREE.Vector3(x, y + 1.35, z), label.text, label.badge, meta, 'is-lake');
  }
  return g;
}

function buildSuspensionBridge(startX, endX, z, deckY = 2.6) {
  const g = new THREE.Group();
  const len = endX - startX;
  const midX = (startX + endX) / 2;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.34, 3.2), roadMat);
  deck.position.set(midX, deckY, z);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  // Twin Gothic limestone towers with pointed spires & amber lanterns
  const towerXs = [startX + len * 0.24, endX - len * 0.24];
  const towerH = 10.0;
  for (const tx of towerXs) {
    for (const pz of [-1.25, 0, 1.25]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.95, towerH, 0.58), limestoneMat);
      pier.position.set(tx, towerH / 2 - 0.5, z + pz);
      pier.castShadow = true;
      g.add(pier);
      // Mini Gothic pinnacle on top of each pier
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.6, 4), slateRoofMat);
      sp.position.set(tx, towerH + 0.3, z + pz);
      sp.rotation.y = Math.PI / 4;
      g.add(sp);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.85, 3.3), obsidianStoneMat);
    cap.position.set(tx, towerH - 0.8, z);
    g.add(cap);
    const midBeam = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.72, 3.2), limestoneMat);
    midBeam.position.set(tx, deckY + 3.0, z);
    g.add(midBeam);
    const lMat = new THREE.MeshBasicMaterial({ color: 0xffc970 });
    lampLightMaterials.push(lMat);
    const lOrb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), lMat);
    lOrb.position.set(tx, towerH - 0.1, z);
    g.add(lOrb);
  }

  // Sweeping iron cables lined with faint amber fairy lanterns
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x3b3d4a, metalness: 0.72, roughness: 0.42 });
  const glowDotMat = new THREE.MeshBasicMaterial({ color: 0xffcf7a });
  lampLightMaterials.push(glowDotMat);
  for (const sz of [-1.42, 1.42]) {
    const pts = [
      new THREE.Vector3(startX, deckY + 0.3, z + sz),
      new THREE.Vector3(towerXs[0], towerH - 0.9, z + sz),
      new THREE.Vector3(midX, deckY + 1.05, z + sz),
      new THREE.Vector3(towerXs[1], towerH - 0.9, z + sz),
      new THREE.Vector3(endX, deckY + 0.3, z + sz),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.09, 6, false), cableMat));

    for (let i = 2; i <= 22; i += 2) {
      const pt = curve.getPoint(i / 24);
      const rodH = pt.y - deckY;
      if (rodH > 0.3) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, rodH, 4), ironMat);
        rod.position.set(pt.x, deckY + rodH / 2, pt.z);
        g.add(rod);
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), glowDotMat);
        bead.position.set(pt.x, pt.y, pt.z);
        g.add(bead);
      }
    }
  }

  const rampL = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.32, 3.2), roadMat);
  rampL.position.set(startX - 2.3, 1.62, z);
  rampL.rotation.z = 0.34;
  g.add(rampL);

  const brooklynPier = new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.9, 9.5), graniteBaseMat);
  brooklynPier.position.set(endX + 3.4, 0.1, z);
  brooklynPier.receiveShadow = true;
  g.add(brooklynPier);
  const bGrass = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.18, 8.9), grassMat);
  bGrass.position.set(endX + 3.4, 1.05, z);
  g.add(bGrass);
  const brng = mulberry32(512);
  for (let i = 0; i < 6; i++) {
    const t = buildTree(brng, 0.9, i % 2 === 0);
    t.position.set(endX + 1.5 + brng() * 4.5, 1.14, z - 3.2 + brng() * 6.4);
    g.add(t);
  }
  cityGroup.add(g);
}

function buildYellowCab(axis, fixedCoord, minC, maxC, speed, y = 0.82) {
  const g = new THREE.Group();
  // Vintage Gotham brass-and-obsidian cab
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.24, 1.02),
    new THREE.MeshStandardMaterial({ color: 0xb8862b, roughness: 0.45, metalness: 0.35 })
  );
  body.position.y = 0.16;
  g.add(body);
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.2, 0.56),
    new THREE.MeshStandardMaterial({ color: 0x1e1d26, roughness: 0.4 })
  );
  cabin.position.set(0, 0.34, -0.05);
  g.add(cabin);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xffe8a8 });
  for (const hx of [-0.18, 0.18]) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), headMat);
    h.position.set(hx, 0.16, 0.53);
    g.add(h);
  }
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xd93838 });
  for (const tx of [-0.18, 0.18]) {
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), tailMat);
    tl.position.set(tx, 0.16, -0.53);
    g.add(tl);
  }
  if (axis === 'x') {
    g.rotation.y = speed > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.position.set(minC + Math.random() * (maxC - minC), y, fixedCoord);
  } else {
    g.rotation.y = speed > 0 ? 0 : Math.PI;
    g.position.set(fixedCoord, y, minC + Math.random() * (maxC - minC));
  }
  cityGroup.add(g);
  animatedCars.push({ obj: g, axis, minC, maxC, speed });
}

function buildSailboat(radiusX, radiusZ, phase, speed, color = 0xc9c2b8) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.24, 1.45),
    new THREE.MeshStandardMaterial({ color: 0x261d1f, roughness: 0.7 })
  );
  hull.position.y = 0.09;
  g.add(hull);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.55, 5), ironMat);
  mast.position.y = 0.92;
  g.add(mast);
  const sail = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 1.32, 3),
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide })
  );
  sail.scale.set(0.18, 1, 1);
  sail.position.set(0, 0.98, 0.2);
  g.add(sail);
  // Warm bow lantern glowing on the dark river
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xffd07a })
  );
  lantern.position.set(0, 0.35, 0.68);
  g.add(lantern);

  cityGroup.add(g);
  animatedBoats.push({ obj: g, rx: radiusX, rz: radiusZ, phase, speed });
}

function buildBat(centerX, centerY, centerZ, radius, phase, speed) {
  const g = new THREE.Group();
  const batMat = new THREE.MeshBasicMaterial({ color: 0x0a0b12, side: THREE.DoubleSide });
  const leftWing = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.24), batMat);
  leftWing.position.x = -0.26;
  const rightWing = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.24), batMat);
  rightWing.position.x = 0.26;
  g.add(leftWing, rightWing);
  cityGroup.add(g);
  animatedBats.push({ obj: g, leftWing, rightWing, centerX, centerY, centerZ, radius, phase, speed });
}

function buildCloud(rng, x, y, z) {
  const g = new THREE.Group();
  const cMat = new THREE.MeshStandardMaterial({
    color: 0x454a66,
    roughness: 1,
    transparent: true,
    opacity: 0.42,
  });
  const puffs = 3 + Math.floor(rng() * 3);
  for (let i = 0; i < puffs; i++) {
    const r = 1.9 + rng() * 1.9;
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cMat);
    puff.scale.set(1.5, 0.52, 1.0);
    puff.position.set((i - puffs / 2) * 2.4, rng() * 0.6, (rng() - 0.5) * 1.4);
    g.add(puff);
  }
  g.position.set(x, y, z);
  cityGroup.add(g);
  animatedClouds.push({ obj: g, speed: 0.55 + rng() * 0.55, startX: -76, endX: 76 });
}

function buildBethesdaFountain(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.64, 0.28, 20), obsidianStoneMat);
  basin.position.y = 0.14;
  g.add(basin);
  const pool = new THREE.Mesh(
    new THREE.CylinderGeometry(1.28, 1.28, 0.12, 20),
    new THREE.MeshStandardMaterial({ color: 0x1e3852, roughness: 0.15, metalness: 0.65 })
  );
  pool.position.y = 0.23;
  g.add(pool);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 1.15, 10), limestoneMat);
  pedestal.position.y = 0.72;
  g.add(pedestal);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.22, 0.18, 12), limestoneMat);
  bowl.position.y = 0.92;
  g.add(bowl);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.035, 6, 18),
    new THREE.MeshBasicMaterial({ color: 0xb7cff2, transparent: true, opacity: 0.6 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.29;
  g.add(ring);
  fountainRings.push(ring);
  cityGroup.add(g);
}

// ---------------------------------------------------------------------------
// Data Helpers
// ---------------------------------------------------------------------------
function getYears() {
  const ys = new Set();
  for (const c of state.data.contributions || []) ys.add(c.date.slice(0, 4));
  return Array.from(ys).sort().reverse();
}

function getFilteredContributions() {
  const all = state.data.contributions || [];
  if (state.year === 'all') return all;
  return all.filter((c) => c.date.startsWith(state.year));
}

function findReposForDate(dateStr) {
  const repos = state.data.repos || [];
  const matches = repos.filter(
    (r) => r.created_at?.slice(0, 10) === dateStr || r.pushed_at?.slice(0, 10) === dateStr
  );
  if (matches.length) return matches;
  const target = new Date(dateStr + 'T00:00:00Z').getTime();
  return repos.filter((r) => {
    const c = r.created_at ? new Date(r.created_at).getTime() : 0;
    const p = r.pushed_at ? new Date(r.pushed_at).getTime() : 0;
    return (c && Math.abs(c - target) <= 3 * 86400000) || (p && Math.abs(p - target) <= 3 * 86400000);
  });
}

function findQuietStretches(contribs) {
  const sorted = [...contribs].sort((a, b) => a.date.localeCompare(b.date));
  const stretches = [];
  let start = null;
  let prev = null;
  for (const d of sorted) {
    if (d.count === 0) {
      if (!start) start = d.date;
      prev = d.date;
    } else if (start) {
      const len = daysBetween(start, prev);
      if (len >= 5) stretches.push({ start, end: prev, days: len });
      start = null;
      prev = null;
    }
  }
  if (start) {
    const len = daysBetween(start, prev);
    if (len >= 5) stretches.push({ start, end: prev, days: len });
  }
  return stretches.sort((a, b) => b.days - a.days);
}

function towerStyleForRank(idx, count, repos, dateStr) {
  if (state.data.user.login === 'saarasinggh' && dateStr === '2024-04-14') return 'sandstone';
  if (idx === 0 && count >= 3) return 'deco';
  if (repos.some((r) => /decarbon|green|eco|climate/i.test(r.name))) return 'emerald';
  if (repos.some((r) => /warehouse|sql|data/i.test(r.name))) return 'copper';
  if (idx === 1 && count >= 2) return 'chrysler';
  if (count === 1) return idx % 2 === 0 ? 'brick' : 'sandstone';
  const cycle = ['glass', 'chrysler', 'copper', 'emerald'];
  return cycle[idx % cycle.length];
}

function landmarkNameFor(dateStr, repos, idx, count) {
  if (state.data.user.login === 'saarasinggh') {
    const custom = {
      '2026-08-30': 'Peak Commit Cathedral',
      '2026-07-03': 'Customer Value Belfry',
      '2026-07-22': 'Verdigris Plaza',
      '2026-11-20': 'Warehouse Clocktower',
      '2026-07-13': 'Retention Brownstone',
      '2024-04-14': 'Founding Chapel',
    };
    if (custom[dateStr]) return custom[dateStr];
  }
  if (repos.length === 1) {
    return (
      repos[0].name
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase()) + (count >= 5 ? ' Cathedral' : ' Spire')
    );
  }
  if (idx === 0) return 'Grand Commit Cathedral';
  return `Spire of ${fmtDate(dateStr)}`;
}

// ---------------------------------------------------------------------------
// Mode 1: Gothic Manhattan Island (Default)
// ---------------------------------------------------------------------------
function buildManhattanCity() {
  const contribs = getFilteredContributions();
  const activeDays = contribs
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count || a.date.localeCompare(b.date));
  const totalCommits = contribs.reduce((s, c) => s + c.count, 0);
  const quietStretches = findQuietStretches(contribs);
  const rng = mulberry32(hashStr(state.data.user.login + state.year + 'gothic'));

  const islandW = activeDays.length > 35 ? 74 : 62;
  const islandD = activeDays.length > 35 ? 46 : 38;

  const base = new THREE.Mesh(new THREE.BoxGeometry(islandW, 2.3, islandD), graniteBaseMat);
  base.position.y = -0.5;
  base.receiveShadow = true;
  cityGroup.add(base);

  const esplanade = new THREE.Mesh(new THREE.BoxGeometry(islandW - 0.6, 0.12, islandD - 0.6), pathMat);
  esplanade.position.y = 0.68;
  esplanade.receiveShadow = true;
  cityGroup.add(esplanade);

  // Cobblestone avenues
  for (const ax of [-23, -13.5, -4, 16.5]) {
    const road = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.04, islandD - 2.6), roadMat);
    road.position.set(ax, 0.74, 0);
    road.receiveShadow = true;
    cityGroup.add(road);
  }
  for (const sz of [-11.5, 0, 11.5]) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(islandW - 2.6, 0.04, 2.0), roadMat);
    st.position.set(0, 0.745, sz);
    st.receiveShadow = true;
    cityGroup.add(st);
  }

  // Twilight Central Park
  const parkX = 9.5;
  const parkZ = -1;
  const parkW = activeDays.length === 0 ? 48 : 26;
  const parkD = activeDays.length === 0 ? 30 : 28;
  const actualParkX = activeDays.length === 0 ? 0 : parkX;

  const parkTurf = new THREE.Mesh(new THREE.BoxGeometry(parkW, 0.1, parkD), grassMat);
  parkTurf.position.set(actualParkX, 0.75, parkZ);
  parkTurf.receiveShadow = true;
  cityGroup.add(parkTurf);

  const mainPath = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.03, parkD - 2), pathMat);
  mainPath.position.set(actualParkX - 4.2, 0.81, parkZ);
  cityGroup.add(mainPath);
  const crossPath = new THREE.Mesh(new THREE.BoxGeometry(parkW - 2, 0.03, 0.95), pathMat);
  crossPath.position.set(actualParkX, 0.812, 3.2);
  cityGroup.add(crossPath);

  buildBethesdaFountain(actualParkX - 4.2, 0.8, 3.2);

  // Obsidian Lakes mapped to longest quiet stretches
  const lakeSpecs = [
    {
      x: actualParkX + 3.2,
      z: -6.4,
      rx: activeDays.length === 0 ? 9.5 : 5.6,
      rz: activeDays.length === 0 ? 5.2 : 3.9,
      hasBridge: true,
      defaultTitle: 'Onassis Reservoir',
    },
    {
      x: actualParkX + 2.6,
      z: 7.4,
      rx: activeDays.length === 0 ? 7.2 : 4.2,
      rz: activeDays.length === 0 ? 3.8 : 2.7,
      hasBridge: false,
      defaultTitle: 'Raven Mirror Lake',
    },
    {
      x: actualParkX - 7.8,
      z: -8.6,
      rx: activeDays.length === 0 ? 5.2 : 2.8,
      rz: activeDays.length === 0 ? 3.4 : 2.1,
      hasBridge: false,
      defaultTitle: 'Harlem Meer',
    },
  ];

  lakeSpecs.forEach((spec, idx) => {
    const stretch = quietStretches[idx];
    const meta = {
      type: 'lake',
      badge: 'LAKE · QUIET STRETCH',
      title: spec.defaultTitle,
      meta: stretch
        ? `${fmtDate(stretch.start)} – ${fmtDate(stretch.end)} · ${stretch.days} calm nights`
        : 'Moonlit waters · 0 commits',
      body: stretch
        ? `A misty obsidian lake reflecting a ${stretch.days}-day zero-commit stretch between builds.`
        : 'Still, misty waters reflecting the spires.',
      tags: stretch ? [`${stretch.days} days`, '0 public commits'] : ['Waterway'],
    };
    buildShapedLake({
      x: spec.x,
      z: spec.z,
      rx: spec.rx,
      rz: spec.rz,
      y: 0.78,
      hasBridge: spec.hasBridge,
      meta,
      label: idx < 2 ? { text: spec.defaultTitle, badge: stretch ? `${stretch.days}d` : 'lake' } : null,
    });
  });

  const avoidLake = (tx, tz) =>
    lakeSpecs.some((s) => {
      const dx = (tx - s.x) / (s.rx + 1.4);
      const dz = (tz - s.z) / (s.rz + 1.4);
      return dx * dx + dz * dz < 1;
    });

  let treeCount = 0;
  const targetTrees = activeDays.length === 0 ? 110 : 62;
  let attempts = 0;
  while (treeCount < targetTrees && attempts < 450) {
    attempts++;
    const tx = actualParkX - parkW / 2 + 1.5 + rng() * (parkW - 3);
    const tz = parkZ - parkD / 2 + 1.5 + rng() * (parkD - 3);
    if (avoidLake(tx, tz)) continue;
    if (Math.hypot(tx - (actualParkX - 4.2), tz - 3.2) < 2.2) continue;
    if (Math.abs(tx - (actualParkX - 4.2)) < 0.9 || Math.abs(tz - 3.2) < 0.9) continue;
    const t = buildTree(rng, 0.85 + rng() * 0.45, rng() < 0.25);
    t.position.set(tx, 0.8, tz);
    cityGroup.add(t);
    treeCount++;
  }

  for (const lz of [-9, -3, 8.5]) {
    cityGroup.add(buildParkLamp(actualParkX - 5.1, 0.8, lz));
  }
  registerInteractive(parkTurf, {
    type: 'park',
    badge: 'TWILIGHT PARK · QUIET DAYS',
    title: activeDays.length === 0 ? 'Moonlit Park Sanctuary' : 'Central Park Commons',
    meta: `${contribs.filter((c) => c.count === 0).length} quiet calendar days`,
    body:
      activeDays.length === 0
        ? `No public commits in ${state.year} yet — all of Gotham bloomed into a misty twilight forest waiting for your next spire.`
        : 'Dark cypress groves, wrought-iron gas lanterns, and Bethesda Fountain representing your resting days.',
    tags: [`${treeCount} trees`, `${contribs.filter((c) => c.count === 0).length} zero days`],
  });

  // Pocket Parks
  const pocketParks = [
    { x: -18.5, z: 14.5, w: 6.5, d: 4.5, name: 'Battery Square' },
    { x: -18.5, z: -14.2, w: 6.5, d: 4.6, name: 'Riverside Cloister' },
    { x: -8.6, z: -14.2, w: 7.4, d: 4.6, name: 'Bryant Courtyard' },
    { x: 26, z: -11.5, w: 5.5, d: 7, name: 'East River Green' },
    { x: 26, z: 11.5, w: 5.5, d: 7, name: 'Lantern Grove' },
  ];
  for (const pp of pocketParks) {
    const turf = new THREE.Mesh(new THREE.BoxGeometry(pp.w, 0.08, pp.d), grassMat);
    turf.position.set(pp.x, 0.76, pp.z);
    turf.receiveShadow = true;
    cityGroup.add(turf);
    for (let i = 0; i < 6; i++) {
      const t = buildTree(rng, 0.72 + rng() * 0.3, i % 3 === 0);
      t.position.set(
        pp.x - pp.w / 2 + 1 + rng() * (pp.w - 2),
        0.8,
        pp.z - pp.d / 2 + 1 + rng() * (pp.d - 2)
      );
      cityGroup.add(t);
    }
    registerInteractive(turf, {
      type: 'park',
      badge: 'POCKET PARK',
      title: pp.name,
      meta: 'Quiet week buffer',
      body: 'Moody evergreen courtyards softening the cobblestone avenues between your spires.',
      tags: ['Park'],
    });
  }

  // Cathedral Skyscrapers from real active commit days
  const maxCount = Math.max(1, ...activeDays.map((d) => d.count));
  const curatedSlots = [
    { x: -17.5, z: -5.5, w: 4.3, d: 4.3 },
    { x: -8.8, z: -5.2, w: 3.6, d: 3.6 },
    { x: -17.8, z: 5.8, w: 3.6, d: 3.6 },
    { x: -8.8, z: 5.6, w: 3.2, d: 3.2 },
    { x: -10.8, z: 13.8, w: 2.7, d: 2.7 },
    { x: -26.2, z: 6.2, w: 2.8, d: 2.8 },
    { x: -26.2, z: -5.5, w: 3.1, d: 3.1 },
    { x: -26.2, z: -13.5, w: 2.6, d: 2.6 },
    { x: -26.2, z: 13.6, w: 2.5, d: 2.5 },
  ];

  const placedCount = Math.min(activeDays.length, 140);
  const gridCols = Math.ceil(Math.sqrt(Math.max(1, placedCount - 9)));

  activeDays.slice(0, placedCount).forEach((day, idx) => {
    const repos = findReposForDate(day.date);
    const style = towerStyleForRank(idx, day.count, repos, day.date);
    const ratio = day.count / maxCount;
    let h = activeDays.length <= 12 ? 3.4 + Math.pow(ratio, 0.85) * 19.5 : 2.8 + Math.pow(ratio, 0.78) * 19;
    if (activeDays.length <= 12 && day.count === 1) h = style === 'sandstone' ? 3.2 : 4.4;

    let slot;
    if (idx < curatedSlots.length) {
      slot = curatedSlots[idx];
    } else {
      const k = idx - curatedSlots.length;
      const col = k % Math.max(4, gridCols);
      const row = Math.floor(k / Math.max(4, gridCols));
      slot = { x: -31 + col * 3.8, z: -16 + row * 3.8, w: 2.4, d: 2.4 };
    }

    const pad = new THREE.Mesh(new THREE.BoxGeometry(slot.w + 1.5, 0.14, slot.d + 1.5), obsidianStoneMat);
    pad.position.set(slot.x, 0.75, slot.z);
    pad.receiveShadow = true;
    cityGroup.add(pad);

    const tower = buildSkyscraper({ height: h, width: slot.w, depth: slot.d, style, seed: hashStr(day.date) });
    tower.position.set(slot.x, 0.82, slot.z);
    cityGroup.add(tower);

    // Street-level gas lantern beside hero spires
    if (idx < 6) {
      cityGroup.add(buildParkLamp(slot.x + slot.w * 0.65, 0.82, slot.z + slot.d * 0.65));
    }

    // Add gentle circling bats around the tallest Cathedral Spire!
    if (idx === 0 && h > 9) {
      for (let bi = 0; bi < 6; bi++) {
        buildBat(slot.x, h + 3.5 + bi * 0.8, slot.z, 4.6 + bi * 0.55, bi * 1.1, 0.75 + bi * 0.08);
      }
    }

    const name = landmarkNameFor(day.date, repos, idx, day.count);
    const meta = {
      type: 'tower',
      badge: `${style === 'deco' ? 'CATHEDRAL' : 'SPIRE'} · ${day.count} ${day.count === 1 ? 'COMMIT' : 'COMMITS'}`,
      title: name,
      meta: `${fmtDate(day.date)} · ${day.count} public ${day.count === 1 ? 'contribution' : 'contributions'}`,
      body: repos.length
        ? `Built around ${repos.map((r) => r.name).join(', ')}. Spire height scales directly with commits logged on this day.`
        : `Public GitHub contributions logged on ${fmtDate(day.date)}.`,
      tags: repos.map((r) => ({ label: r.name, url: r.html_url })),
    };
    registerInteractive(tower, meta);

    if (idx < 8) {
      const topY = style === 'deco' ? h + 7.2 : style === 'chrysler' ? h + 5.2 : h + 3.2;
      addLabelPin(new THREE.Vector3(slot.x, topY, slot.z), name, `${day.count}`, meta);
    }
  });

  buildSuspensionBridge(islandW / 2 - 1.2, islandW / 2 + 16.5, 0, 2.7);

  for (const pz of [-9, 4]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 2.8), woodMat);
    pier.position.set(-islandW / 2 - 3.2, 0.55, pz);
    pier.receiveShadow = true;
    cityGroup.add(pier);
  }

  // Vintage obsidian-brass cabs
  buildYellowCab('z', -13.5, -16, 16, 4.1);
  buildYellowCab('z', -4, -16, 16, -3.4);
  buildYellowCab('x', 0, -28, 28, 4.6);
  buildYellowCab('x', 11.5, -28, 28, -3.9);
  buildYellowCab('x', 0, islandW / 2 + 1, islandW / 2 + 14, 3.6, 2.9);

  // Lantern-lit riverboats
  buildSailboat(42, 26, 0.2, 0.1, 0xc8c0b4);
  buildSailboat(48, 30, 2.4, -0.085, 0xb8aa9e);
  buildSailboat(39, 32, 4.1, 0.12, 0x9faabd);

  for (let i = 0; i < 7; i++) {
    buildCloud(rng, -58 + i * 22, 31 + rng() * 9, -28 + rng() * 52);
  }

  updateStatsUI({
    commits: totalCommits,
    towers: placedCount,
    towersLabel: 'Spires',
    parks: pocketParks.length + 1,
    lakes: lakeSpecs.length,
    legendTower: 'Active commit days (height = commits)',
  });
}

// ---------------------------------------------------------------------------
// Mode 2: 1-to-1 Gothic Towers
// ---------------------------------------------------------------------------
function buildIndividualTowersCity() {
  const contribs = getFilteredContributions();
  const activeDays = contribs.filter((c) => c.count > 0).sort((a, b) => a.date.localeCompare(b.date));
  const totalCommits = contribs.reduce((s, c) => s + c.count, 0);
  const quietStretches = findQuietStretches(contribs);
  const rng = mulberry32(hashStr(state.data.user.login + state.year + 'individual-goth'));

  const units = [];
  const cap = 400;
  for (const d of activeDays) {
    const repos = findReposForDate(d.date);
    for (let k = 0; k < d.count; k++) {
      if (units.length >= cap) break;
      units.push({ date: d.date, totalOnDay: d.count, indexOnDay: k + 1, repos });
    }
  }

  const cols = Math.max(4, Math.ceil(Math.sqrt(Math.max(1, units.length) * 1.4)));
  const rows = Math.max(3, Math.ceil(Math.max(1, units.length) / cols));
  const cell = 4.7;
  const distW = Math.max(24, cols * cell + 8);
  const distD = Math.max(22, rows * cell + 8);
  const islandW = distW + 22;
  const islandD = Math.max(distD, 28);

  const base = new THREE.Mesh(new THREE.BoxGeometry(islandW, 2.3, islandD), graniteBaseMat);
  base.position.y = -0.5;
  base.receiveShadow = true;
  cityGroup.add(base);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(islandW - 0.6, 0.12, islandD - 0.6), pathMat);
  apron.position.y = 0.68;
  apron.receiveShadow = true;
  cityGroup.add(apron);

  const parkX = islandW / 2 - 11;
  const parkTurf = new THREE.Mesh(new THREE.BoxGeometry(19, 0.1, islandD - 3), grassMat);
  parkTurf.position.set(parkX, 0.75, 0);
  parkTurf.receiveShadow = true;
  cityGroup.add(parkTurf);

  const st0 = quietStretches[0];
  buildShapedLake({
    x: parkX,
    z: -3,
    rx: 5.5,
    rz: 4.5,
    y: 0.78,
    hasBridge: true,
    label: { text: 'Raven Lake', badge: `${units.length} spires` },
    meta: {
      type: 'lake',
      badge: 'LAKE · QUIET STRETCH',
      title: 'Raven Mirror Lake',
      meta: st0 ? `${fmtDate(st0.start)} – ${fmtDate(st0.end)} · ${st0.days} days` : '0 commits',
      body: 'Every single Gothic tower to the west stands for 1 individual commit.',
      tags: [`${units.length} spires`, '1:1 scale'],
    },
  });

  for (let i = 0; i < 42; i++) {
    const tx = parkX - 8 + rng() * 16;
    const tz = -islandD / 2 + 2.5 + rng() * (islandD - 5);
    if (Math.hypot((tx - parkX) / 6.8, (tz + 3) / 5.8) < 1) continue;
    const t = buildTree(rng, 0.8 + rng() * 0.4, rng() < 0.25);
    t.position.set(tx, 0.8, tz);
    cityGroup.add(t);
  }

  const startX = -islandW / 2 + 6;
  const startZ = -((rows - 1) * cell) / 2;
  const styleCycle = ['deco', 'glass', 'chrysler', 'emerald', 'copper', 'brick', 'sandstone'];

  units.forEach((u, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const x = startX + c * cell;
    const z = startZ + r * cell;
    const style = styleCycle[(i + hashStr(u.date)) % styleCycle.length];
    const h = 4.2 + u.totalOnDay * 0.85 + rng() * 4.5;
    const w = 2.45 + rng() * 0.42;

    const tower = buildSkyscraper({ height: h, width: w, depth: w, style, seed: i + 11 });
    tower.position.set(x, 0.74, z);
    cityGroup.add(tower);

    registerInteractive(tower, {
      type: 'tower',
      badge: `COMMIT #${i + 1} OF ${totalCommits}`,
      title: `Spire #${i + 1}`,
      meta: `${fmtDate(u.date)} · ${u.indexOnDay}/${u.totalOnDay} on this day`,
      body: u.repos.length
        ? `Repo: ${u.repos.map((rp) => rp.name).join(', ')}. 1 tower = 1 commit.`
        : `Individual contribution on ${fmtDate(u.date)}.`,
      tags: u.repos.map((rp) => ({ label: rp.name, url: rp.html_url })),
    });
  });

  if (units.length > 0) {
    addLabelPin(
      new THREE.Vector3(startX + (distW - 8) * 0.35, 17, 0),
      `${units.length} Gothic Spires`,
      '1 = 1 commit',
      {
        type: 'tower',
        badge: '1:1 SCALE',
        title: `${units.length} Commit Spires`,
        meta: `${totalCommits} total commits`,
        body: `Literally every public commit from @${state.data.user.login} stands as its own Gothic tower.`,
        tags: [`@${state.data.user.login}`],
      }
    );
  }

  buildSailboat(islandW / 2 + 12, islandD / 2 + 12, 0.6, 0.11);
  for (let i = 0; i < 6; i++) buildCloud(rng, -50 + i * 24, 30 + rng() * 8, -20 + rng() * 40);

  updateStatsUI({
    commits: totalCommits,
    towers: units.length,
    towersLabel: 'Spires',
    parks: 1,
    lakes: 1,
    legendTower: 'Literally 1 spire per commit',
  });
}

// ---------------------------------------------------------------------------
// Mode 3: Full 53×7 Calendar Grid Island
// ---------------------------------------------------------------------------
function buildCalendarCity() {
  const yearToShow = state.year === 'all' ? getYears()[0] : state.year;
  const contribs = (state.data.contributions || [])
    .filter((c) => c.date.startsWith(yearToShow))
    .sort((a, b) => a.date.localeCompare(b.date));
  const totalCommits = contribs.reduce((s, c) => s + c.count, 0);
  const maxCount = Math.max(1, ...contribs.map((c) => c.count));
  const rng = mulberry32(hashStr(state.data.user.login + yearToShow + 'cal-goth'));

  const cell = 1.65;
  const weeks = Math.ceil(contribs.length / 7) || 53;
  const islandW = weeks * cell + 5;
  const islandD = 7 * cell + 5;

  const base = new THREE.Mesh(new THREE.BoxGeometry(islandW, 2.2, islandD), graniteBaseMat);
  base.position.y = -0.5;
  base.receiveShadow = true;
  cityGroup.add(base);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(islandW - 0.6, 0.12, islandD - 0.6), pathMat);
  deck.position.y = 0.68;
  deck.receiveShadow = true;
  cityGroup.add(deck);

  const lakeMat = new THREE.MeshStandardMaterial({
    color: 0x162a42,
    roughness: 0.14,
    metalness: 0.68,
    emissive: 0x0f2036,
    emissiveIntensity: 0.35,
  });

  const activeIdx = contribs.map((c, i) => (c.count > 0 ? i : -1)).filter((i) => i >= 0);
  let towers = 0;
  let parks = 0;
  let lakes = 0;
  const startX = -((weeks - 1) * cell) / 2;
  const startZ = -3 * cell;

  contribs.forEach((day, i) => {
    const w = Math.floor(i / 7);
    const d = i % 7;
    const x = startX + w * cell;
    const z = startZ + d * cell;

    if (day.count > 0) {
      towers++;
      const repos = findReposForDate(day.date);
      const h = 2.8 + (day.count / maxCount) * 18.5;
      const style = day.count === maxCount ? 'deco' : day.count >= 3 ? 'emerald' : 'glass';
      const tower = buildSkyscraper({ height: h, width: 1.28, depth: 1.28, style, seed: hashStr(day.date) });
      tower.position.set(x, 0.75, z);
      cityGroup.add(tower);

      const meta = {
        type: 'tower',
        badge: `${day.count} ${day.count === 1 ? 'COMMIT' : 'COMMITS'}`,
        title: fmtDate(day.date),
        meta: `Week ${w + 1} · ${day.count} public commits`,
        body: repos.length ? `Repos: ${repos.map((r) => r.name).join(', ')}` : `Active day in ${yearToShow}.`,
        tags: repos.map((r) => ({ label: r.name, url: r.html_url })),
      };
      registerInteractive(tower, meta);
      if (day.count === maxCount || (activeIdx.length <= 8 && towers <= 6)) {
        addLabelPin(
          new THREE.Vector3(x, h + 4.0, z),
          fmtDate(day.date).replace(`, ${yearToShow}`, ''),
          `${day.count}`,
          meta
        );
      }
    } else {
      let nearest = 999;
      for (const ai of activeIdx) nearest = Math.min(nearest, Math.abs(i - ai));
      const isPark = activeIdx.length === 0 ? (w + d) % 3 !== 0 : nearest <= 24 || d === 0 || d === 6;
      if (isPark) {
        parks++;
        const tile = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 1.52), grassMat);
        tile.position.set(x, 0.76, z);
        tile.receiveShadow = true;
        cityGroup.add(tile);
        if (rng() < 0.62) {
          const t = buildTree(rng, 0.55 + rng() * 0.25, rng() < 0.24);
          t.position.set(x + (rng() - 0.5) * 0.5, 0.8, z + (rng() - 0.5) * 0.5);
          cityGroup.add(t);
        }
      } else {
        lakes++;
        const water = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.06, 1.58), lakeMat);
        water.position.set(x, 0.73, z);
        water.receiveShadow = true;
        cityGroup.add(water);
        lakeWaterMeshes.push(water);
      }
    }
  });

  buildSailboat(islandW / 2 + 8, islandD / 2 + 12, 0.5, 0.1);
  for (let i = 0; i < 6; i++) buildCloud(rng, -55 + i * 24, 28 + rng() * 9, -15 + rng() * 30);

  updateStatsUI({
    commits: totalCommits,
    towers,
    towersLabel: 'Spire Days',
    parks,
    lakes,
    legendTower: `${yearToShow} Gothic calendar spires`,
  });
}

// ---------------------------------------------------------------------------
// Rebuild Orchestrator & Gothic Atmosphere Modes
// ---------------------------------------------------------------------------
function rebuildCity() {
  clearCity();
  if (state.mode === 'manhattan') buildManhattanCity();
  else if (state.mode === 'individual') buildIndividualTowersCity();
  else buildCalendarCity();
  applyAtmosphere(state.time);
  setCameraPreset('aerial', true);
}

function applyAtmosphere(mode) {
  state.time = mode;
  document.body.className = `theme-${mode}`;

  if (mode === 'day') {
    // Overcast Gothic Fog Day
    skyMat.uniforms.uTop.value.set(0x3a4354);
    skyMat.uniforms.uMid.value.set(0x6b7485);
    skyMat.uniforms.uBottom.value.set(0xa4aab8);
    scene.fog.color.set(0x8890a0);
    scene.fog.density = 0.0072;
    hemiLight.color.set(0xdde3ed);
    hemiLight.groundColor.set(0x383e4a);
    hemiLight.intensity = 1.1;
    sunLight.color.set(0xebe6de);
    sunLight.intensity = 1.65;
    sunLight.position.set(42, 62, 34);
    rimLight.color.set(0x9fb0cc);
    rimLight.intensity = 0.45;
    oceanMat.color.set(0x283645);
    orbMesh.material.color.set(0xd8dde6);
    orbMesh.position.set(110, 115, -100);
    haloMesh.visible = false;
    starMat.opacity = 0;
    rainMat.opacity = 0.14;
    renderer.toneMappingExposure = 1.05;
    nightGlowMaterials.forEach((m) => (m.emissiveIntensity = 0.35));
  } else if (mode === 'golden') {
    // Blood-Crimson Gothic Dusk
    skyMat.uniforms.uTop.value.set(0x160c1a);
    skyMat.uniforms.uMid.value.set(0x612636);
    skyMat.uniforms.uBottom.value.set(0xc9654b);
    scene.fog.color.set(0x47232c);
    scene.fog.density = 0.0066;
    hemiLight.color.set(0xe89c86);
    hemiLight.groundColor.set(0x1c121b);
    hemiLight.intensity = 0.85;
    sunLight.color.set(0xf59268);
    sunLight.intensity = 2.05;
    sunLight.position.set(-54, 28, -42);
    rimLight.color.set(0x6c66a6);
    rimLight.intensity = 0.65;
    oceanMat.color.set(0x1f192b);
    orbMesh.material.color.set(0xffa775);
    orbMesh.position.set(-125, 44, -120);
    haloMesh.position.copy(orbMesh.position);
    haloMesh.visible = true;
    haloMat.opacity = 0.68;
    starMat.opacity = 0.28;
    rainMat.opacity = 0.16;
    renderer.toneMappingExposure = 1.1;
    nightGlowMaterials.forEach((m) => (m.emissiveIntensity = 0.88));
  } else {
    // Moonlight Gothic Night (Default!)
    skyMat.uniforms.uTop.value.set(0x04050c);
    skyMat.uniforms.uMid.value.set(0x111528);
    skyMat.uniforms.uBottom.value.set(0x28273e);
    scene.fog.color.set(0x0f1324);
    scene.fog.density = 0.0068;
    hemiLight.color.set(0x738cc4);
    hemiLight.groundColor.set(0x141220);
    hemiLight.intensity = 0.72;
    sunLight.color.set(0xc5d5ff);
    sunLight.intensity = 1.5;
    sunLight.position.set(-46, 44, -36);
    rimLight.color.set(0xe69850);
    rimLight.intensity = 0.58;
    oceanMat.color.set(0x0d1728);
    orbMesh.material.color.set(0xf4ecd8);
    orbMesh.position.set(-108, 68, -125);
    haloMesh.position.copy(orbMesh.position);
    haloMesh.visible = true;
    haloMat.opacity = 0.92;
    starMat.opacity = 0.92;
    rainMat.opacity = 0.22;
    renderer.toneMappingExposure = 1.15;
    nightGlowMaterials.forEach((m) => (m.emissiveIntensity = 1.18));
  }
}

// ---------------------------------------------------------------------------
// UI Sync & Live GitHub Fetcher
// ---------------------------------------------------------------------------
function updateStatsUI({ commits, towers, towersLabel, parks, lakes, legendTower }) {
  document.getElementById('stat-commits').textContent = commits.toLocaleString();
  document.getElementById('stat-towers').textContent = towers.toLocaleString();
  document.getElementById('stat-towers-label').textContent = towersLabel;
  document.getElementById('stat-parks').textContent = parks.toLocaleString();
  document.getElementById('stat-lakes').textContent = lakes.toLocaleString();
  document.getElementById('legend-tower-desc').textContent = legendTower;

  const u = state.data.user;
  document.getElementById('profile-link').textContent = `@${u.login}`;
  document.getElementById('profile-link').href = u.html_url || `https://github.com/${u.login}`;
  document.getElementById('profile-name').textContent = u.name || `${u.public_repos ?? 0} repos`;
  document.title = `Gothic NYC Commit City — ${u.login}`;

  const contribs = getFilteredContributions();
  const peak = contribs.reduce((best, c) => (c.count > best.count ? c : best), { count: 0, date: '' });
  document.getElementById('data-note').textContent =
    peak.count > 0
      ? `Public GitHub contributions · Peak: ${peak.count} (${fmtDate(peak.date)})`
      : `Public GitHub contributions · 0 commits in ${state.year}`;
}

function rebuildYearButtons() {
  const wrap = document.getElementById('year-toggle');
  wrap.innerHTML = '';
  const years = getYears().slice(0, 3);
  const options = ['all', ...years];
  if (!options.includes(state.year)) state.year = 'all';
  for (const opt of options) {
    const btn = document.createElement('button');
    btn.dataset.year = opt;
    btn.textContent = opt === 'all' ? 'All' : opt;
    if (opt === state.year) btn.classList.add('active');
    btn.addEventListener('click', () => {
      state.year = opt;
      wrap.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
      rebuildCity();
    });
    wrap.appendChild(btn);
  }
}

function selectItem(meta) {
  state.selected = meta;
  if (!meta) {
    inspectorCard.classList.add('hidden');
    return;
  }
  const badgeEl = document.getElementById('inspector-badge');
  badgeEl.textContent = meta.badge;
  badgeEl.className = `inspector-badge ${meta.type === 'park' ? 'park' : meta.type === 'lake' ? 'lake' : ''}`;
  document.getElementById('inspector-title').textContent = meta.title;
  document.getElementById('inspector-meta').textContent = meta.meta;
  document.getElementById('inspector-body').textContent = meta.body;

  const tagsEl = document.getElementById('inspector-tags');
  tagsEl.innerHTML = '';
  for (const tag of meta.tags || []) {
    if (typeof tag === 'string') {
      const s = document.createElement('span');
      s.textContent = tag;
      tagsEl.appendChild(s);
    } else {
      const a = document.createElement('a');
      a.textContent = tag.label;
      a.href = tag.url;
      a.target = '_blank';
      a.rel = 'noopener';
      tagsEl.appendChild(a);
    }
  }
  inspectorCard.classList.remove('hidden');
}

function showToast(msg, ms = 3200) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.add('hidden'), ms);
}

async function fetchGitHubUser(username) {
  const clean = username.trim().replace(/^@/, '');
  if (!clean) return;
  const btn = document.getElementById('load-btn');
  btn.disabled = true;
  btn.textContent = '…';
  try {
    if (clean.toLowerCase() === 'saarasinggh' && window.INITIAL_GITHUB_DATA) {
      state.data = window.INITIAL_GITHUB_DATA;
      state.year = 'all';
      rebuildYearButtons();
      rebuildCity();
      showToast('Loaded @saarasinggh (cached exact data)');
      return;
    }
    const [contribRes, userRes, reposRes] = await Promise.all([
      fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(clean)}`),
      fetch(`https://api.github.com/users/${encodeURIComponent(clean)}`),
      fetch(`https://api.github.com/users/${encodeURIComponent(clean)}/repos?per_page=100&sort=updated`),
    ]);
    if (!contribRes.ok) throw new Error(`Could not find contributions for @${clean}`);
    const contribJson = await contribRes.json();
    const userJson = userRes.ok
      ? await userRes.json()
      : { login: clean, name: clean, html_url: `https://github.com/${clean}` };
    const reposJson = reposRes.ok ? await reposRes.json() : [];

    state.data = {
      user: userJson,
      totals: contribJson.total || {},
      contributions: contribJson.contributions || [],
      repos: Array.isArray(reposJson) ? reposJson : [],
    };
    state.year = 'all';
    rebuildYearButtons();
    rebuildCity();
    showToast(`Raised Gothic spires for @${userJson.login}!`);
  } catch (err) {
    showToast(err.message || 'Unable to load GitHub profile');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Load';
  }
}

// ---------------------------------------------------------------------------
// Pointer Picking
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactiveTargets, true);
  if (hits.length && hits[0].object.userData.meta) {
    const meta = hits[0].object.userData.meta;
    tooltipEl.textContent = `${meta.title} — ${meta.meta}`;
    tooltipEl.style.left = `${e.clientX}px`;
    tooltipEl.style.top = `${e.clientY}px`;
    tooltipEl.classList.remove('hidden');
    canvas.style.cursor = 'pointer';
  } else {
    tooltipEl.classList.add('hidden');
    canvas.style.cursor = 'grab';
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactiveTargets, true);
  if (hits.length && hits[0].object.userData.meta) selectItem(hits[0].object.userData.meta);
  else selectItem(null);
});

// ---------------------------------------------------------------------------
// Controls Wiring (Including Gothic Music Engine!)
// ---------------------------------------------------------------------------
document.querySelectorAll('#mode-toggle button').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.mode = btn.dataset.mode;
    document.querySelectorAll('#mode-toggle button').forEach((b) => b.classList.toggle('active', b === btn));
    rebuildCity();
  });
});

document.querySelectorAll('#time-toggle button').forEach((btn) => {
  btn.addEventListener('click', () => {
    applyAtmosphere(btn.dataset.time);
    document.querySelectorAll('#time-toggle button').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

document.querySelectorAll('.camera-bar button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.camera-bar button').forEach((b) => b.classList.toggle('active', b === btn));
    setCameraPreset(btn.dataset.cam);
  });
});

document.getElementById('btn-labels').addEventListener('click', (e) => {
  state.showLabels = !state.showLabels;
  e.currentTarget.classList.toggle('active', state.showLabels);
  labelsLayer.style.display = state.showLabels ? 'block' : 'none';
});

document.getElementById('btn-orbit').addEventListener('click', (e) => {
  state.autoOrbit = !state.autoOrbit;
  controls.autoRotate = state.autoOrbit;
  e.currentTarget.classList.toggle('active', state.autoOrbit);
});

document.getElementById('btn-shot').addEventListener('click', () => {
  renderer.render(scene, camera);
  const a = document.createElement('a');
  a.download = `gothic-nyc-${state.data.user.login}-${state.mode}.png`;
  a.href = renderer.domElement.toDataURL('image/png');
  a.click();
  showToast('Snapshot saved!');
});

document.getElementById('username-form').addEventListener('submit', (e) => {
  e.preventDefault();
  fetchGitHubUser(document.getElementById('username-input').value);
});

// Music UI
const musicBtn = document.getElementById('btn-music');
const musicBtnLabel = document.getElementById('music-btn-label');
music.setVolume(0.55);

musicBtn.addEventListener('click', async () => {
  const playing = await music.toggle();
  musicBtn.classList.toggle('playing', playing);
  musicBtnLabel.textContent = playing ? 'Playing' : 'Play Music';
  showToast(playing ? `Now playing: ${music.mood.toUpperCase()} score` : 'Score paused', 2200);
});

document.querySelectorAll('#music-mood-toggle button').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const mood = btn.dataset.mood;
    document.querySelectorAll('#music-mood-toggle button').forEach((b) => b.classList.toggle('active', b === btn));
    music.setMood(mood);
    if (!music.isPlaying) {
      await music.start();
      musicBtn.classList.add('playing');
      musicBtnLabel.textContent = 'Playing';
    }
    const labels = {
      organ: 'Cathedral Organ Nocturne (Dm)',
      cello: 'Midnight Cello & Music Box (Cm)',
      bells: 'Storm Rain & Clocktower Bells (Em)',
    };
    showToast(labels[mood] || mood, 2400);
  });
});

document.getElementById('music-volume').addEventListener('input', (e) => {
  music.setVolume(Number(e.target.value) / 100);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// Animation Loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
const projVec = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (camTween) {
    camTween.t = Math.min(1, camTween.t + dt * 1.35);
    const ease = 1 - Math.pow(1 - camTween.t, 3);
    camera.position.lerpVectors(camTween.startPos, camTween.endPos, ease);
    controls.target.lerpVectors(camTween.startTarget, camTween.endTarget, ease);
    if (camTween.t >= 1) camTween = null;
  }

  // Keep moon halo facing camera
  haloMesh.lookAt(camera.position);

  // Rippling dark river
  const posAttr = oceanGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, Math.sin(x * 0.09 + t * 1.1) * 0.09 + Math.cos(z * 0.11 + t * 0.85) * 0.08);
  }
  posAttr.needsUpdate = true;

  // Softly falling rain drizzle
  const rAttr = rainGeo.attributes.position;
  for (let i = 0; i < rainCount; i++) {
    let y1 = rAttr.getY(i * 2) - dt * 24;
    if (y1 < 0) y1 = 50 + (i % 7);
    const x1 = rAttr.getX(i * 2);
    const z1 = rAttr.getZ(i * 2);
    rAttr.setY(i * 2, y1);
    rAttr.setXYZ(i * 2 + 1, x1 - 0.16, y1 - 1.5, z1);
  }
  rAttr.needsUpdate = true;

  // Lake moonlight shimmer & drifting mist
  for (let i = 0; i < lakeWaterMeshes.length; i++) {
    const m = lakeWaterMeshes[i].material;
    if (m && m.emissiveIntensity !== undefined) {
      m.emissiveIntensity = 0.34 + Math.sin(t * 1.7 + i) * 0.08;
    }
  }
  for (const lm of lakeMistMeshes) {
    lm.obj.position.y = lm.baseY + Math.sin(t * 0.7 + lm.phase) * 0.09;
    lm.obj.material.opacity = 0.09 + Math.sin(t * 0.55 + lm.phase) * 0.035;
  }

  // Circling bats around the peak Cathedral spire
  for (const bat of animatedBats) {
    const a = t * bat.speed + bat.phase;
    bat.obj.position.set(
      bat.centerX + Math.cos(a) * bat.radius,
      bat.centerY + Math.sin(t * 2.1 + bat.phase) * 0.55,
      bat.centerZ + Math.sin(a) * bat.radius
    );
    bat.obj.rotation.y = -a;
    const flap = Math.sin(t * 11 + bat.phase) * 0.55;
    bat.leftWing.rotation.z = flap;
    bat.rightWing.rotation.z = -flap;
  }

  // Blinking crimson spire beacons
  const blink = Math.sin(t * 3.4) > 0.25;
  for (const b of beaconMeshes) b.visible = blink;

  // Fountain ripple rings
  for (const r of fountainRings) {
    const s = 0.65 + ((t * 0.65) % 1) * 1.85;
    r.scale.setScalar(s);
    r.material.opacity = Math.max(0, 0.65 * (1 - ((t * 0.65) % 1)));
  }

  for (const tr of animatedTrees) {
    tr.obj.rotation.z = Math.sin(t * tr.speed + tr.phase) * 0.03;
  }

  for (const c of animatedCars) {
    const prop = c.axis === 'x' ? 'x' : 'z';
    c.obj.position[prop] += c.speed * dt;
    if (c.speed > 0 && c.obj.position[prop] > c.maxC) c.obj.position[prop] = c.minC;
    if (c.speed < 0 && c.obj.position[prop] < c.minC) c.obj.position[prop] = c.maxC;
  }

  for (const b of animatedBoats) {
    const a = t * b.speed + b.phase;
    const x = Math.cos(a) * b.rx;
    const z = Math.sin(a) * b.rz;
    const dx = -Math.sin(a) * b.rx * Math.sign(b.speed);
    const dz = Math.cos(a) * b.rz * Math.sign(b.speed);
    b.obj.position.set(x, 0.05 + Math.sin(t * 2 + b.phase) * 0.04, z);
    b.obj.rotation.y = Math.atan2(dx, dz);
  }

  for (const cl of animatedClouds) {
    cl.obj.position.x += cl.speed * dt;
    if (cl.obj.position.x > cl.endX) cl.obj.position.x = cl.startX;
  }

  controls.update();
  renderer.render(scene, camera);

  if (state.showLabels) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const pin of landmarkPins) {
      projVec.copy(pin.pos).project(camera);
      if (projVec.z > 1 || projVec.z < -1) {
        pin.el.style.opacity = '0';
        pin.el.style.pointerEvents = 'none';
      } else {
        const sx = (projVec.x * 0.5 + 0.5) * w;
        const sy = (-projVec.y * 0.5 + 0.5) * h;
        const inBounds = sx > 60 && sx < w - 60 && sy > 50 && sy < h - 40;
        pin.el.style.left = `${sx}px`;
        pin.el.style.top = `${sy}px`;
        pin.el.style.opacity = inBounds ? '1' : '0';
        pin.el.style.pointerEvents = inBounds ? 'auto' : 'none';
      }
    }
  }
}

rebuildYearButtons();
rebuildCity();
animate();
