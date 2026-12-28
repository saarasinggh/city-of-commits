import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GothicMusicEngine } from './music.js';

// ---------------------------------------------------------------------------
// Deterministic PRNG & Helpers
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
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function daysBetween(a, b) {
  return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000) + 1;
}

// ---------------------------------------------------------------------------
// State & Gothic Music Engine
// ---------------------------------------------------------------------------
const state = {
  data: window.INITIAL_GITHUB_DATA,
  mode: 'manhattan', // 'manhattan' (Cologne) | 'individual' | 'calendar'
  year: 'all',
  time: 'night', // Cologne Blue Hour Illuminated (rich sapphire + champagne gold!)
  showLabels: false, // Clean unobstructed postcard view by default (toggleable!)
  autoOrbit: true,
  selected: null,
};

const music = new GothicMusicEngine();

const canvas = document.getElementById('city-canvas');
const labelsLayer = document.getElementById('labels-layer');
const tooltipEl = document.getElementById('tooltip');
const toastEl = document.getElementById('toast');
const inspectorCard = document.getElementById('inspector-card');

// Sync Labels button initial state with clean default
const lblBtnInit = document.getElementById('btn-labels');
if (lblBtnInit) lblBtnInit.classList.toggle('active', state.showLabels);
labelsLayer.style.display = state.showLabels ? 'block' : 'none';

// ---------------------------------------------------------------------------
// Renderer, Scene, Camera, Controls
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1b2747, 0.0046);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.5, 520);
camera.position.set(16, 20, 62);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.485;
controls.minDistance = 12;
controls.maxDistance = 175;
controls.autoRotate = state.autoOrbit;
controls.autoRotateSpeed = 0.28;
controls.target.set(-2, 7.5, 0);

let camTween = null;
function setCameraPreset(preset, instant = false) {
  const isCal = state.mode === 'calendar';
  const presets = {
    // Classic Cologne Blue-Hour Postcard framing: full Kölner Dom + Hohenzollern Bridge + Rhine reflections!
    aerial: isCal
      ? { pos: [0, 38, 60], target: [0, 2, 0] }
      : { pos: [20, 21, 74], target: [2, 8.2, -1] },
    skyline: isCal
      ? { pos: [38, 14, 24], target: [10, 5, 0] }
      : { pos: [-16, 12.5, 34], target: [-10, 12.5, -2] },
    park: isCal
      ? { pos: [-14, 14, 24], target: [-4, 2, 0] }
      : { pos: [16, 11, 28], target: [9, 2.2, -1] },
    lake: isCal
      ? { pos: [-34, 9.5, 16], target: [-18, 1.5, 0] }
      : { pos: [24, 6.8, 22], target: [10, 2.2, -4] },
    bridge: isCal
      ? { pos: [44, 16, -28], target: [0, 3, 0] }
      : { pos: [46, 10.5, 28], target: [22, 4.8, 1] },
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
controls.addEventListener('start', () => (camTween = null));

// ---------------------------------------------------------------------------
// Rich Blue-Hour Lighting & Sky Dome (NO Pitch-Black Crush!)
// ---------------------------------------------------------------------------
const hemiLight = new THREE.HemisphereLight(0x8fb2f0, 0x3b3342, 1.15);
scene.add(hemiLight);

// Crisp cool moonlight key light casting delicate architectural shadows
const keyLight = new THREE.DirectionalLight(0xd9e6ff, 1.65);
keyLight.position.set(-40, 48, 38);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 5;
keyLight.shadow.camera.far = 200;
const shD = 62;
keyLight.shadow.camera.left = -shD;
keyLight.shadow.camera.right = shD;
keyLight.shadow.camera.top = shD;
keyLight.shadow.camera.bottom = -shD;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

// Warm champagne-gold horizon bounce lighting up the Cathedral stonework!
const warmBounce = new THREE.DirectionalLight(0xffcb8c, 1.2);
warmBounce.position.set(42, 18, 36);
scene.add(warmBounce);

// Dramatic back rim light separating lacy twin spires from the sapphire sky!
const rimLight = new THREE.DirectionalLight(0x7ca6f5, 0.9);
rimLight.position.set(-20, 26, -55);
scene.add(rimLight);

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTop: { value: new THREE.Color(0x0c1630) },
    uMid: { value: new THREE.Color(0x1f3360) },
    uHorizon: { value: new THREE.Color(0x524c6e) },
    uGlow: { value: new THREE.Color(0xc98a6b) },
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
    uniform vec3 uHorizon;
    uniform vec3 uGlow;
    varying vec3 vPos;
    void main() {
      float y = clamp(vPos.y, -0.2, 1.0);
      vec3 col = mix(uGlow, uHorizon, smoothstep(0.0, 0.14, y));
      col = mix(col, uMid, smoothstep(0.12, 0.42, y));
      col = mix(col, uTop, smoothstep(0.38, 0.88, y));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), skyMat));

// Soft Luminous Moon positioned gracefully in the upper-left sky above the Cathedral
const orbMesh = new THREE.Mesh(
  new THREE.SphereGeometry(8.5, 28, 28),
  new THREE.MeshBasicMaterial({ color: 0xfff3d9, fog: false })
);
orbMesh.position.set(-72, 48, -145);
scene.add(orbMesh);

const haloCanvas = document.createElement('canvas');
haloCanvas.width = 256;
haloCanvas.height = 256;
const hctx = haloCanvas.getContext('2d');
const hGrad = hctx.createRadialGradient(128, 128, 12, 128, 128, 126);
hGrad.addColorStop(0, 'rgba(255, 240, 206, 0.55)');
hGrad.addColorStop(0.38, 'rgba(164, 194, 245, 0.2)');
hGrad.addColorStop(1, 'rgba(20, 32, 64, 0)');
hctx.fillStyle = hGrad;
hctx.fillRect(0, 0, 256, 256);
const haloMat = new THREE.MeshBasicMaterial({
  map: new THREE.CanvasTexture(haloCanvas),
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  fog: false,
});
const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), haloMat);
haloMesh.position.copy(orbMesh.position);
scene.add(haloMesh);

// Subtle stars in the upper twilight sky
const starCount = 720;
const starPositions = new Float32Array(starCount * 3);
const starRng = mulberry32(808);
for (let i = 0; i < starCount; i++) {
  const th = starRng() * Math.PI * 2;
  const ph = Math.acos(starRng() * 0.72 + 0.24);
  const r = 225 + starRng() * 20;
  starPositions[i * 3] = r * Math.sin(ph) * Math.cos(th);
  starPositions[i * 3 + 1] = r * Math.cos(ph);
  starPositions[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
const starMat = new THREE.PointsMaterial({ color: 0xecf2ff, size: 0.9, transparent: true, opacity: 0.75, fog: false });
scene.add(new THREE.Points(starGeo, starMat));

// Gentle atmospheric golden mist motes / rain shimmer (much subtler than harsh white streaks!)
const moteCount = 340;
const motePositions = new Float32Array(moteCount * 3);
const moteRng = mulberry32(1313);
for (let i = 0; i < moteCount; i++) {
  motePositions[i * 3] = (moteRng() - 0.5) * 95;
  motePositions[i * 3 + 1] = 1 + moteRng() * 38;
  motePositions[i * 3 + 2] = (moteRng() - 0.5) * 70;
}
const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
const moteMat = new THREE.PointsMaterial({
  color: 0xf4dca8,
  size: 0.18,
  transparent: true,
  opacity: 0.45,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
scene.add(new THREE.Points(moteGeo, moteMat));

// ---------------------------------------------------------------------------
// Refined European Stonework & Warm Architectural Textures (NO Cartoon Neon!)
// ---------------------------------------------------------------------------
function makeStoneFacadeTextures(opts) {
  const {
    wall = '#8f8474',
    rib = '#a89c8a',
    mortar = 'rgba(32,26,22,0.22)',
    windowDark = '#242a3a',
    windowLit = '#f4d299',
    stainedTint = '#b88a55',
    cols = 6,
    rows = 14,
    litChance = 0.28,
    stainedChance = 0.12,
    seed = 1,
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

  // Subtle carved ashlar stone courses with gentle tonal variation
  for (let y = 0; y < h; y += 16) {
    const off = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < w + 16; x += 32) {
      const shade = rng() > 0.5 ? 'rgba(255,244,226,0.045)' : 'rgba(20,18,16,0.06)';
      ctx.fillStyle = shade;
      ctx.fillRect(x + off, y, 31, 15);
    }
    ctx.fillStyle = mortar;
    ctx.fillRect(0, y, w, 1.2);
  }

  // Soft uplight gradient (warm sandstone glow toward base fading gently upward)
  const patina = ctx.createLinearGradient(0, 0, 0, h);
  patina.addColorStop(0, 'rgba(18, 22, 34, 0.28)');
  patina.addColorStop(0.45, 'rgba(255, 224, 175, 0.04)');
  patina.addColorStop(1, 'rgba(255, 200, 128, 0.16)');
  ctx.fillStyle = patina;
  ctx.fillRect(0, 0, w, h);

  const cellW = w / cols;
  const cellH = h / rows;

  // Slender vertical stone pilasters/ribs
  ctx.fillStyle = rib;
  for (let c = 0; c <= cols; c++) {
    ctx.fillRect(c * cellW - 2.5, 0, 5, h);
  }

  // Delicate pointed Gothic lancet arcades
  for (let r = 0; r < rows; r++) {
    // Horizontal stringcourse molding every 3 floors
    if (r > 0 && r % 3 === 0) {
      ctx.fillStyle = rib;
      ctx.fillRect(0, r * cellH - 2, w, 3.5);
    }
    for (let c = 0; c < cols; c++) {
      const cx = c * cellW + cellW / 2;
      const ww = cellW * 0.48;
      const wh = cellH * 0.66;
      const topY = r * cellH + cellH * 0.18;
      const botY = topY + wh;
      const archY = topY + wh * 0.34;

      const isLit = rng() < litChance;
      const isStained = rng() < stainedChance;

      const drawLancet = (t) => {
        t.beginPath();
        t.moveTo(cx - ww / 2, botY);
        t.lineTo(cx - ww / 2, archY);
        t.quadraticCurveTo(cx - ww / 2, topY + 2, cx, topY);
        t.quadraticCurveTo(cx + ww / 2, topY + 2, cx + ww / 2, archY);
        t.lineTo(cx + ww / 2, botY);
        t.closePath();
      };

      // Stone hood mold arch recess
      drawLancet(ctx);
      ctx.fillStyle = isLit ? '#4e4236' : windowDark;
      ctx.fill();
      ctx.strokeStyle = 'rgba(230, 210, 178, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Central tracery mullion inside window
      ctx.fillStyle = rib;
      ctx.fillRect(cx - 0.9, topY + 4, 1.8, wh - 4);

      if (isLit) {
        drawLancet(ectx);
        ectx.fillStyle = isStained ? stainedTint : windowLit;
        ectx.globalAlpha = 0.55 + rng() * 0.35;
        ectx.fill();
        ectx.globalAlpha = 1;
        ectx.fillStyle = '#000000';
        ectx.fillRect(cx - 1.1, topY + 3, 2.2, wh - 3);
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

function makeRoseWindowTexture(primary = '#d48d4e', accent = '#fff0c4') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#25211e';
  ctx.fillRect(0, 0, 256, 256);

  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 112);
  grad.addColorStop(0, accent);
  grad.addColorStop(0.45, primary);
  grad.addColorStop(0.82, '#5a3d42');
  grad.addColorStop(1, '#221e20');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#3d3630';
  ctx.lineWidth = 7;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
    ctx.stroke();
  }
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 60, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 128, 106, 0, Math.PI * 2);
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
  ctx.fillStyle = '#232124';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#f6dfb0';
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2c2724';
  ctx.lineWidth = 6;
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40);
    ctx.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64, 26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(48, 36); ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCobbleTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4e4b52';
  ctx.fillRect(0, 0, 256, 256);
  const rng = mulberry32(42);
  for (let y = 0; y < 256; y += 12) {
    const off = (y / 12) % 2 === 0 ? 0 : 8;
    for (let x = -8; x < 264; x += 16) {
      const v = 72 + Math.floor(rng() * 26);
      ctx.fillStyle = `rgb(${v + 4},${v + 1},${v})`;
      ctx.fillRect(x + off + 1, y + 1, 14, 10);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 4);
  return tex;
}

function makeMeadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#385c45';
  ctx.fillRect(0, 0, 256, 256);
  const rng = mulberry32(101);
  for (let i = 0; i < 2000; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(92,138,88,0.28)' : 'rgba(34,62,48,0.32)';
    const s = 1 + rng() * 4;
    ctx.fillRect(rng() * 256, rng() * 256, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

const cobbleTex = makeCobbleTexture();
const meadowTex = makeMeadowTexture();
const roseTexGold = makeRoseWindowTexture('#d98d4a', '#fff1c9');
const roseTexTeal = makeRoseWindowTexture('#4f9e95', '#e8fbf5');
const clockTex = makeClockfaceTexture();

// Shared warm architectural Cologne materials (SO bright, carved & readable!)
const limestoneMat = new THREE.MeshStandardMaterial({ color: 0xb2a38d, roughness: 0.78, metalness: 0.08 });
const warmSandstoneMat = new THREE.MeshStandardMaterial({ color: 0x9c8b73, roughness: 0.8, metalness: 0.06 });
const darkSlateMat = new THREE.MeshStandardMaterial({ color: 0x353d4e, roughness: 0.52, metalness: 0.32 });
const embankmentMat = new THREE.MeshStandardMaterial({ color: 0x6c655c, roughness: 0.88 });
const ironMat = new THREE.MeshStandardMaterial({ color: 0x343c49, roughness: 0.42, metalness: 0.76 });
const verdigrisMat = new THREE.MeshStandardMaterial({ color: 0x528f82, roughness: 0.44, metalness: 0.48 });
const cobbleMat = new THREE.MeshStandardMaterial({ map: cobbleTex, color: 0x9c9690, roughness: 0.85 });
const grassMat = new THREE.MeshStandardMaterial({ map: meadowTex, color: 0x6e9d72, roughness: 0.92 });
const pathMat = new THREE.MeshStandardMaterial({ color: 0xb8a88d, roughness: 0.9 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x5e4230, roughness: 0.9 });

const facadeCache = new Map();
function getFacadeMaterial(style, seed) {
  const key = `${style}-${seed % 4}`;
  if (facadeCache.has(key)) return facadeCache.get(key);

  const palettes = {
    // Floodlit warm champagne trachyte for Kölner Dom!
    deco: { wall: '#8e816e', rib: '#b8a88e', windowLit: '#ffdfa0', stainedTint: '#d89b5a', cols: 6, rows: 14, litChance: 0.24, stainedChance: 0.14 },
    // Pale warm Rhenish limestone for St. Martin Belfry
    chrysler: { wall: '#9a8e7c', rib: '#bfb29c', windowLit: '#ffe6b5', stainedTint: '#d8aa6a', cols: 6, rows: 12, litChance: 0.26, stainedChance: 0.1 },
    // Weathered stone + verdigris accents for Abbey
    emerald: { wall: '#667572', rib: '#8da19b', windowLit: '#f2e8c4', stainedTint: '#6cb8a6', cols: 6, rows: 13, litChance: 0.26, stainedChance: 0.16 },
    // Warm slate-stone belfry
    glass: { wall: '#737682', rib: '#9aa0ad', windowLit: '#ffe4ae', stainedTint: '#cfa36e', cols: 6, rows: 12, litChance: 0.24, stainedChance: 0.08 },
    // Warm sandstone Rathaus Clocktower
    copper: { wall: '#8f7261', rib: '#b59985', windowLit: '#ffe0a3', stainedTint: '#cf8255', cols: 5, rows: 10, litChance: 0.3, stainedChance: 0.1 },
    // Rhineland warm terracotta brick gable house
    brick: { wall: '#8c5548', rib: '#b58d75', windowLit: '#ffe3a8', stainedTint: '#d48d56', cols: 4, rows: 6, litChance: 0.38, stainedChance: 0.08 },
    // Honey sandstone Rhine chapel
    sandstone: { wall: '#a8967c', rib: '#c8b69b', windowLit: '#ffebc2', stainedTint: '#6ab3a6', cols: 5, rows: 4, litChance: 0.36, stainedChance: 0.24 },
  };
  const cfg = palettes[style] || palettes.deco;
  const tex = makeStoneFacadeTextures({ ...cfg, seed });
  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tex.emissiveMap,
    emissiveIntensity: 0.58,
    roughness: 0.74,
    metalness: 0.12,
  });
  facadeCache.set(key, mat);
  return mat;
}

const nightGlowMaterials = [];
const lampLightMaterials = [];
const beaconMeshes = [];

// ---------------------------------------------------------------------------
// Deep Sapphire Rippling Rhine River
// ---------------------------------------------------------------------------
const oceanGeo = new THREE.PlaneGeometry(420, 420, 64, 64);
oceanGeo.rotateX(-Math.PI / 2);
const oceanMat = new THREE.MeshStandardMaterial({
  color: 0x1d3559,
  roughness: 0.36,
  metalness: 0.45,
});
scene.add(new THREE.Mesh(oceanGeo, oceanMat));

// City container & animation registries
let cityGroup = new THREE.Group();
scene.add(cityGroup);

let interactiveTargets = [];
let animatedBoats = [];
let animatedTrains = [];
let animatedTrees = [];
let animatedBats = [];
let lakeMistMeshes = [];
let lakeWaterMeshes = [];
let landmarkPins = [];

function clearCity() {
  scene.remove(cityGroup);
  cityGroup = new THREE.Group();
  scene.add(cityGroup);

  interactiveTargets = [];
  animatedBoats = [];
  animatedTrains = [];
  animatedTrees = [];
  animatedBats = [];
  lakeMistMeshes = [];
  lakeWaterMeshes = [];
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
// Organic Rounded Rhine Riverbank Shape (NO harsh Manhattan box!)
// ---------------------------------------------------------------------------
function makeRhineBankShape(rx, rz, lobes = 0.08) {
  const shape = new THREE.Shape();
  const segs = 48;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const wave = 1 + lobes * Math.sin(a * 2 + 0.5) + (lobes * 0.65) * Math.cos(a * 3 - 0.8);
    const x = Math.cos(a) * rx * wave;
    const y = Math.sin(a) * rz * wave;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  return shape;
}

function buildRoundedIsland(rx, rz) {
  const shape = makeRhineBankShape(rx, rz, 0.06);
  const bankGeo = new THREE.ExtrudeGeometry(shape, { depth: 2.3, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.45, bevelSegments: 2 });
  bankGeo.rotateX(-Math.PI / 2);
  const bank = new THREE.Mesh(bankGeo, embankmentMat);
  bank.position.y = -1.6;
  bank.receiveShadow = true;
  cityGroup.add(bank);

  const plazaShape = makeRhineBankShape(rx - 0.8, rz - 0.8, 0.06);
  const plazaGeo = new THREE.ExtrudeGeometry(plazaShape, { depth: 0.14, bevelEnabled: false });
  plazaGeo.rotateX(-Math.PI / 2);
  const plaza = new THREE.Mesh(plazaGeo, cobbleMat);
  plaza.position.y = 0.82;
  plaza.receiveShadow = true;
  cityGroup.add(plaza);

  // Subtle curved riverside grass embankment on the East side (Rheinpark!)
  const parkShape = makeRhineBankShape(rx * 0.46, rz * 0.82, 0.09);
  const pGeo = new THREE.ExtrudeGeometry(parkShape, { depth: 0.1, bevelEnabled: false });
  pGeo.rotateX(-Math.PI / 2);
  const park = new THREE.Mesh(pGeo, grassMat);
  park.position.set(rx * 0.36, 0.94, 0);
  park.receiveShadow = true;
  cityGroup.add(park);
  return park;
}

// ---------------------------------------------------------------------------
// High-Craft Cologne Gothic Architecture Builders
// ---------------------------------------------------------------------------
function addCornerPinnacles(g, xSpread, y, zSpread, h = 2.0, mat = limestoneMat) {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.44, h * 0.45, 0.44), mat);
      base.position.set(sx * xSpread, y + h * 0.22, sz * zSpread);
      base.castShadow = true;
      g.add(base);
      const needle = new THREE.Mesh(new THREE.ConeGeometry(0.3, h * 0.78, 4), mat);
      needle.position.set(sx * xSpread, y + h * 0.45 + h * 0.38, sz * zSpread);
      needle.rotation.y = Math.PI / 4;
      needle.castShadow = true;
      g.add(needle);
    }
  }
}

function addFlyingButtresses(g, halfW, baseY, topY, mat = limestoneMat) {
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.y = (i * Math.PI) / 2;
    for (const off of [-halfW * 0.45, halfW * 0.45]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.4, topY - baseY, 0.48), mat);
      pier.position.set(off, (topY + baseY) / 2, halfW + 0.65);
      pier.castShadow = true;
      arm.add(pier);
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.45, 4), mat);
      pin.position.set(off, topY + 0.7, halfW + 0.65);
      pin.rotation.y = Math.PI / 4;
      arm.add(pin);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 1.15), mat);
      rib.position.set(off, topY - 0.5, halfW + 0.24);
      rib.rotation.x = 0.42;
      arm.add(rib);
    }
    g.add(arm);
  }
}

function addOpenworkSpire(group, x, baseY, radius, spireH, stoneMat, glowMat) {
  const sp = new THREE.Group();
  sp.position.set(x, baseY, 0);

  // Subtle glowing amber lantern core shining through Cologne's lacy spire ribs
  const core = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.42, spireH * 0.66, 8), glowMat);
  core.position.y = spireH * 0.34;
  sp.add(core);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.125, spireH * 1.03, 5), stoneMat);
    const midR = radius * 0.5;
    rib.position.set(Math.cos(a) * midR, spireH * 0.5, Math.sin(a) * midR);
    rib.lookAt(0, spireH * 1.04, 0);
    rib.rotateX(Math.PI / 2);
    rib.castShadow = true;
    sp.add(rib);
  }

  for (const frac of [0.16, 0.36, 0.56, 0.74]) {
    const rr = radius * (1 - frac * 0.9);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.06, 6, 8), stoneMat);
    ring.rotation.x = Math.PI / 2;
    ring.rotation.z = Math.PI / 8;
    ring.position.y = spireH * frac;
    sp.add(ring);
  }

  const needle = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.24, spireH * 0.28, 8), stoneMat);
  needle.position.y = spireH * 0.96;
  sp.add(needle);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 1.9, 6), ironMat);
  mast.position.y = spireH + 0.9;
  sp.add(mast);
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.085, 0.085), ironMat);
  cross.position.y = spireH + 1.32;
  sp.add(cross);

  group.add(sp);
}

function addSteppedGable(g, width, baseY, zPos, steps = 5, stepH = 0.38, mat = limestoneMat) {
  for (let i = 0; i < steps; i++) {
    const w = width * (1 - i * (0.78 / steps));
    const block = new THREE.Mesh(new THREE.BoxGeometry(w, stepH, 0.28), mat);
    block.position.set(0, baseY + i * stepH + stepH / 2, zPos);
    block.castShadow = true;
    g.add(block);
  }
}

function addRoseWindowDisc(g, y, dist, radius = 0.7, tex = roseTexGold) {
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mat);
    const a = (i * Math.PI) / 2;
    w.position.set(Math.sin(a) * dist, y, Math.cos(a) * dist);
    w.rotation.y = a;
    g.add(w);
  }
}

function addClockface(g, y, dist, radius = 0.6) {
  const mat = new THREE.MeshBasicMaterial({ map: clockTex });
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mat);
    const a = (i * Math.PI) / 2;
    c.position.set(Math.sin(a) * dist, y, Math.cos(a) * dist);
    c.rotation.y = a;
    g.add(c);
  }
}

function addSpireBeacon(group, x, y, z) {
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), new THREE.MeshBasicMaterial({ color: 0xff5a4f }));
  orb.position.set(x, y, z);
  group.add(orb);
  beaconMeshes.push(orb);
}

// THE STAR: Floodlit Kölner Dom (Cologne Cathedral) facing straight out over the Rhine!
function buildCologneCathedral(height, width, depth, mat) {
  const g = new THREE.Group();
  const cast = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe0a3,
    emissive: 0xffb357,
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });
  lampLightMaterials.push(warmGlowMat);

  // Subtle warm architectural uplight bathing the entire cathedral in champagne gold!
  const floodLight = new THREE.PointLight(0xffcb80, 38, 36, 1.5);
  floodLight.position.set(0, 8.5, depth * 1.4);
  g.add(floodLight);
  const floodBack = new THREE.PointLight(0xffc375, 22, 28, 1.6);
  floodBack.position.set(0, 7.5, -depth * 1.5);
  g.add(floodBack);

  const plinth = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.72, 0.7, depth * 2.25), warmSandstoneMat));
  plinth.position.set(0, 0.35, -depth * 0.32);
  g.add(plinth);

  const naveH = height * 0.44;
  const naveW = width * 0.92;
  const naveLen = depth * 1.9;

  const nave = cast(new THREE.Mesh(new THREE.BoxGeometry(naveW, naveH, naveLen), mat));
  nave.position.set(0, 0.7 + naveH / 2, -depth * 0.32);
  g.add(nave);

  const roofH = naveH * 0.38;
  const naveRoof = cast(new THREE.Mesh(new THREE.CylinderGeometry(0, naveW * 0.72, roofH, 4), darkSlateMat));
  naveRoof.scale.set(1, 1, naveLen / (naveW * 1.02));
  naveRoof.rotation.y = Math.PI / 4;
  naveRoof.position.set(0, 0.7 + naveH + roofH * 0.44, -depth * 0.32);
  g.add(naveRoof);

  // Transept arms with carved rose windows
  const tranW = width * 1.56;
  const tranD = depth * 0.65;
  const transept = cast(new THREE.Mesh(new THREE.BoxGeometry(tranW, naveH * 0.96, tranD), mat));
  transept.position.set(0, 0.7 + naveH * 0.48, -depth * 0.38);
  g.add(transept);
  for (const sx of [-1, 1]) {
    const gbl = cast(new THREE.Mesh(new THREE.ConeGeometry(tranD * 0.66, roofH * 0.88, 4), darkSlateMat));
    gbl.rotation.y = Math.PI / 4;
    gbl.position.set(sx * (tranW * 0.33), 0.7 + naveH + roofH * 0.26, -depth * 0.38);
    g.add(gbl);
    const rw = new THREE.Mesh(new THREE.CircleGeometry(0.68, 20), new THREE.MeshBasicMaterial({ map: roseTexGold }));
    rw.position.set(sx * (tranW * 0.506), 0.7 + naveH * 0.66, -depth * 0.38);
    rw.rotation.y = sx * Math.PI / 2;
    g.add(rw);
  }

  // Eastern polygonal choir apse
  const apse = cast(new THREE.Mesh(new THREE.CylinderGeometry(naveW * 0.46, naveW * 0.5, naveH * 0.9, 8), mat));
  apse.position.set(0, 0.7 + naveH * 0.45, -depth * 1.28);
  g.add(apse);
  const apseRoof = cast(new THREE.Mesh(new THREE.ConeGeometry(naveW * 0.5, roofH * 0.95, 8), darkSlateMat));
  apseRoof.position.set(0, 0.7 + naveH * 0.9 + roofH * 0.46, -depth * 1.28);
  g.add(apseRoof);

  // Double-tier flying buttresses flanking the nave
  for (const bz of [-depth * 0.05, -depth * 0.68, -depth * 1.05]) {
    for (const sx of [-1, 1]) {
      const ox = sx * (naveW * 0.5 + 0.78);
      const pier = cast(new THREE.Mesh(new THREE.BoxGeometry(0.38, naveH * 0.96, 0.38), limestoneMat));
      pier.position.set(ox, 0.7 + naveH * 0.48, bz);
      g.add(pier);
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.5, 4), limestoneMat);
      pin.position.set(ox, 0.7 + naveH * 0.96 + 0.72, bz);
      pin.rotation.y = Math.PI / 4;
      g.add(pin);
      for (const fh of [0.58, 0.86]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.24), limestoneMat);
        rib.position.set(sx * (naveW * 0.5 + 0.34), 0.7 + naveH * fh, bz);
        rib.rotation.z = sx * -0.44;
        g.add(rib);
      }
    }
  }

  // Slender verdigris crossing flèche
  const flecheH = height * 0.34;
  const fleche = cast(new THREE.Mesh(new THREE.ConeGeometry(0.36, flecheH, 8), verdigrisMat));
  fleche.position.set(0, 0.7 + naveH + roofH * 0.78 + flecheH / 2, -depth * 0.38);
  g.add(fleche);

  // ---- Iconic Twin Openwork West Towers facing the camera! ----
  const westZ = depth * 0.48;
  const towerW = width * 0.48;
  const towerBaseH = height * 0.64;
  const towerSep = width * 0.48;
  const spireH = Math.max(6.8, height * 0.5);

  const centerBay = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 0.56, naveH, depth * 0.48), mat));
  centerBay.position.set(0, 0.7 + naveH * 0.5, westZ);
  g.add(centerBay);

  const westRose = new THREE.Mesh(new THREE.CircleGeometry(Math.min(0.92, width * 0.22), 24), new THREE.MeshBasicMaterial({ map: roseTexGold }));
  westRose.position.set(0, 0.7 + naveH * 0.66, westZ + depth * 0.246);
  g.add(westRose);

  const portalGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.95), warmGlowMat);
  portalGlow.position.set(0, 1.65, westZ + depth * 0.247);
  g.add(portalGlow);
  const wimberg = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.75, 3), limestoneMat);
  wimberg.position.set(0, 2.95, westZ + depth * 0.26);
  g.add(wimberg);

  for (const sx of [-1, 1]) {
    const tGroup = new THREE.Group();
    tGroup.position.set(sx * towerSep, 0.7, westZ);

    const lower = cast(new THREE.Mesh(new THREE.BoxGeometry(towerW, towerBaseH * 0.62, towerW), mat));
    lower.position.y = towerBaseH * 0.31;
    tGroup.add(lower);

    const ledge = new THREE.Mesh(new THREE.BoxGeometry(towerW * 1.14, 0.28, towerW * 1.14), limestoneMat);
    ledge.position.y = towerBaseH * 0.62;
    tGroup.add(ledge);

    const belfryH = towerBaseH * 0.38;
    const belfry = cast(new THREE.Mesh(new THREE.BoxGeometry(towerW * 0.88, belfryH, towerW * 0.88), warmSandstoneMat));
    belfry.position.y = towerBaseH * 0.62 + belfryH / 2;
    tGroup.add(belfry);

    const slit = new THREE.Mesh(new THREE.BoxGeometry(towerW * 0.34, belfryH * 0.6, towerW * 0.92), warmGlowMat);
    slit.position.y = towerBaseH * 0.62 + belfryH * 0.5;
    tGroup.add(slit);
    const slit2 = new THREE.Mesh(new THREE.BoxGeometry(towerW * 0.92, belfryH * 0.6, towerW * 0.34), warmGlowMat);
    slit2.position.y = towerBaseH * 0.62 + belfryH * 0.5;
    tGroup.add(slit2);

    const sg = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.25, 3), limestoneMat);
    sg.position.set(0, 2.0, towerW * 0.54);
    tGroup.add(sg);

    addCornerPinnacles(tGroup, towerW * 0.44, towerBaseH, towerW * 0.44, 2.9, limestoneMat);
    addCornerPinnacles(tGroup, towerW * 0.52, towerBaseH * 0.62, towerW * 0.52, 2.2, limestoneMat);

    addOpenworkSpire(tGroup, 0, towerBaseH, towerW * 0.48, spireH, limestoneMat, warmGlowMat);
    addSpireBeacon(tGroup, 0, towerBaseH + spireH + 1.9, 0);

    g.add(tGroup);
  }
  return g;
}

function buildSkyscraper({ height, width = 3.2, depth = 3.2, style = 'glass', seed = 1 }) {
  const g = new THREE.Group();
  const mat = getFacadeMaterial(style, seed);
  if (!nightGlowMaterials.includes(mat)) nightGlowMaterials.push(mat);
  const cast = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

  if (style === 'deco') {
    return buildCologneCathedral(height, width, depth, mat);
  } else if (style === 'chrysler') {
    // Great St. Martin Rhenish Crossing Tower
    const baseH = height * 0.28;
    const midH = height * 0.56;
    const base = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.12, baseH, depth * 1.12), mat));
    base.position.y = baseH / 2;
    g.add(base);
    const lantern = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 0.9, midH, depth * 0.9), mat));
    lantern.position.y = baseH + midH / 2;
    g.add(lantern);
    addClockface(g, baseH + midH * 0.78, width * 0.46, Math.min(0.62, width * 0.19));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const tur = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, midH * 1.12, 10), limestoneMat));
        tur.position.set(sx * width * 0.46, baseH + midH * 0.56, sz * depth * 0.46);
        g.add(tur);
        const cap = cast(new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.5, 10), darkSlateMat));
        cap.position.set(sx * width * 0.46, baseH + midH * 1.12 + 1.25, sz * depth * 0.46);
        g.add(cap);
      }
    }
    const spH = Math.max(3.6, height * 0.38);
    const sp = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.54, spH, 4), darkSlateMat));
    sp.position.y = baseH + midH + spH / 2;
    sp.rotation.y = Math.PI / 4;
    g.add(sp);
    addSpireBeacon(g, 0, baseH + midH + spH + 0.14, 0);
  } else if (style === 'emerald') {
    const body = cast(new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.9, depth), mat));
    body.position.y = (height * 0.9) / 2;
    g.add(body);
    addFlyingButtresses(g, width * 0.5, 0.8, height * 0.62, limestoneMat);
    addRoseWindowDisc(g, height * 0.72, width * 0.51, Math.min(0.62, width * 0.19), roseTexTeal);
    addCornerPinnacles(g, width * 0.44, height * 0.9, depth * 0.44, 2.0, verdigrisMat);
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xc2f5e6, emissive: 0x3eb89f, emissiveIntensity: 0.75 });
    lampLightMaterials.push(glowMat);
    const spH = Math.max(3.4, height * 0.38);
    addOpenworkSpire(g, 0, height * 0.9, width * 0.44, spH, verdigrisMat, glowMat);
    addSpireBeacon(g, 0, height * 0.9 + spH + 1.85, 0);
  } else if (style === 'copper') {
    const bodyH = height * 0.85;
    const shaft = cast(new THREE.Mesh(new THREE.BoxGeometry(width, bodyH, depth), mat));
    shaft.position.y = bodyH / 2;
    g.add(shaft);
    addClockface(g, bodyH * 0.74, width * 0.51, Math.min(0.58, width * 0.2));
    addSteppedGable(g, width * 0.98, bodyH, depth * 0.42, 5, 0.38, limestoneMat);
    addSteppedGable(g, width * 0.98, bodyH, -depth * 0.42, 5, 0.38, limestoneMat);
    const turret = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, bodyH * 1.15, 10), limestoneMat));
    turret.position.set(width * 0.54, (bodyH * 1.15) / 2, depth * 0.42);
    g.add(turret);
    const tCap = cast(new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.9, 10), verdigrisMat));
    tCap.position.set(width * 0.54, bodyH * 1.15 + 0.95, depth * 0.42);
    g.add(tCap);
    const roof = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.68, height * 0.34, 4), darkSlateMat));
    roof.position.y = bodyH + height * 0.17;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
  } else if (style === 'sandstone') {
    const plinth = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.28, 0.55, depth * 1.28), limestoneMat));
    plinth.position.y = 0.275;
    g.add(plinth);
    const body = cast(new THREE.Mesh(new THREE.CylinderGeometry(width * 0.5, width * 0.55, height * 0.72, 12), mat));
    body.position.y = 0.55 + (height * 0.72) / 2;
    g.add(body);
    const ring = cast(new THREE.Mesh(new THREE.CylinderGeometry(width * 0.57, width * 0.57, 0.25, 12), limestoneMat));
    ring.position.y = 0.55 + height * 0.72;
    g.add(ring);
    const dome = cast(new THREE.Mesh(new THREE.SphereGeometry(width * 0.48, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), verdigrisMat));
    dome.position.y = 0.55 + height * 0.72 + 0.08;
    g.add(dome);
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.75, 8), limestoneMat);
    cupola.position.y = 0.55 + height * 0.72 + width * 0.48 + 0.32;
    g.add(cupola);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 8), ironMat);
    finial.position.y = 0.55 + height * 0.72 + width * 0.48 + 1.05;
    g.add(finial);
  } else if (style === 'glass') {
    const body = cast(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat));
    body.position.y = height / 2;
    g.add(body);
    addCornerPinnacles(g, width * 0.44, height, depth * 0.44, 1.8, limestoneMat);
    const crown = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.52, Math.max(2.1, height * 0.28), 4), darkSlateMat));
    crown.position.y = height + Math.max(2.1, height * 0.28) / 2;
    crown.rotation.y = Math.PI / 4;
    g.add(crown);
    if (height > 6) addSpireBeacon(g, 0, height + Math.max(2.1, height * 0.28) + 0.14, 0);
  } else {
    const body = cast(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat));
    body.position.y = height / 2;
    g.add(body);
    const cornice = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.08, 0.22, depth * 1.08), limestoneMat));
    cornice.position.y = height;
    g.add(cornice);
    addSteppedGable(g, width * 0.96, height + 0.1, depth * 0.42, 4, 0.34, limestoneMat);
    addSteppedGable(g, width * 0.96, height + 0.1, -depth * 0.42, 4, 0.34, limestoneMat);
    const roof = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.62, 1.5, 4), darkSlateMat));
    roof.position.y = height + 0.78;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Trees, Gas Lamps, Lakes, Hohenzollern Bridge, Train & Riverboats
// ---------------------------------------------------------------------------
function buildTree(rng, scale = 1, autumn = false) {
  const g = new THREE.Group();
  const trunkH = (0.65 + rng() * 0.35) * scale;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * scale, 0.1 * scale, trunkH, 5), woodMat);
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  g.add(trunk);

  const greens = [0x3d6b4d, 0x4b7f56, 0x2f5a40, 0x56875c];
  const golds = [0xa87139, 0x994932, 0xc49445, 0x6c7d45];
  const pal = autumn ? golds : greens;
  const fMat = new THREE.MeshStandardMaterial({ color: pal[Math.floor(rng() * pal.length)], roughness: 0.9 });

  if (rng() > 0.38) {
    const pine = new THREE.Mesh(new THREE.ConeGeometry(0.4 * scale, 1.75 * scale, 6), fMat);
    pine.position.y = trunkH + 0.72 * scale;
    pine.castShadow = true;
    g.add(pine);
  } else {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry((0.48 + rng() * 0.16) * scale, 0), fMat);
    crown.position.y = trunkH + 0.28 * scale;
    crown.castShadow = true;
    g.add(crown);
    if (rng() > 0.5) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32 * scale, 0), fMat);
      puff.position.set(0.24 * scale, trunkH + 0.16 * scale, 0.15 * scale);
      g.add(puff);
    }
  }
  animatedTrees.push({ obj: g, phase: rng() * Math.PI * 2, speed: 0.7 + rng() * 0.5 });
  return g;
}

function buildParkLamp(x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.055, 1.35, 6), ironMat);
  pole.position.y = 0.675;
  g.add(pole);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });
  lampLightMaterials.push(bulbMat);
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), bulbMat);
  lantern.position.y = 1.42;
  g.add(lantern);
  return g;
}

function buildShapedLake({ x, z, rx, rz, y = 0.96, label, meta, hasBridge = false }) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const buildShape = (extra = 0) => {
    const s = new THREE.Shape();
    const segs = 32;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const w = 1 + 0.09 * Math.sin(a * 3) + 0.04 * Math.cos(a * 5);
      const px = Math.cos(a) * (rx + extra) * w;
      const pz = Math.sin(a) * (rz + extra) * w;
      if (i === 0) s.moveTo(px, pz);
      else s.lineTo(px, pz);
    }
    return s;
  };

  const rimGeo = new THREE.ExtrudeGeometry(buildShape(0.45), { depth: 0.12, bevelEnabled: false });
  rimGeo.rotateX(-Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, limestoneMat);
  rim.position.y = -0.02;
  rim.receiveShadow = true;
  g.add(rim);

  const wGeo = new THREE.ShapeGeometry(buildShape(0), 16);
  wGeo.rotateX(-Math.PI / 2);
  const wMat = new THREE.MeshStandardMaterial({
    color: 0x2f689e,
    roughness: 0.14,
    metalness: 0.6,
    emissive: 0x16385e,
    emissiveIntensity: 0.35,
  });
  const water = new THREE.Mesh(wGeo, wMat);
  water.position.y = 0.12;
  water.receiveShadow = true;
  g.add(water);
  lakeWaterMeshes.push(water);

  const mistMat = new THREE.MeshBasicMaterial({ color: 0xc2d8fa, transparent: true, opacity: 0.11, depthWrite: false });
  const mist = new THREE.Mesh(wGeo, mistMat);
  mist.position.y = 0.34;
  mist.scale.set(0.84, 1, 0.84);
  g.add(mist);
  lakeMistMeshes.push({ obj: mist, baseY: 0.34, phase: x * 0.5 + z });

  if (hasBridge) {
    const span = rx * 1.9;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-span * 0.5, 0.14, 0),
      new THREE.Vector3(-span * 0.22, 0.72, 0),
      new THREE.Vector3(0, 0.96, 0),
      new THREE.Vector3(span * 0.22, 0.72, 0),
      new THREE.Vector3(span * 0.5, 0.14, 0),
    ]);
    const deck = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.24, 6, false), limestoneMat);
    deck.scale.set(1, 0.45, 2.2);
    deck.castShadow = true;
    deck.rotation.y = Math.PI * 0.2;
    g.add(deck);
  }

  cityGroup.add(g);
  if (meta) registerInteractive(g, meta);
  if (label && meta) addLabelPin(new THREE.Vector3(x, y + 1.5, z), label.text, label.badge, meta, 'is-lake');
}

function buildHohenzollernBridge(startX, endX, z, deckY = 2.65) {
  const g = new THREE.Group();
  const len = endX - startX;
  const midX = (startX + endX) / 2;

  // Warm illuminated steel bridge glow light
  const bridgeGlow = new THREE.PointLight(0xffcb80, 22, 32, 1.5);
  bridgeGlow.position.set(midX, deckY + 4, z + 4);
  g.add(bridgeGlow);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.46, 4.0), cobbleMat);
  deck.position.set(midX, deckY, z);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  const spanLen = len / 3;
  for (let i = 1; i <= 2; i++) {
    const px = startX + i * spanLen;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.25, deckY + 1.4, 4.8), warmSandstoneMat);
    pier.position.set(px, deckY / 2 - 0.35, z);
    pier.castShadow = true;
    g.add(pier);
  }

  const steelArchMat = new THREE.MeshStandardMaterial({ color: 0x717d8e, metalness: 0.72, roughness: 0.34 });
  const glowDotMat = new THREE.MeshBasicMaterial({ color: 0xffdf99 });
  lampLightMaterials.push(glowDotMat);

  for (let i = 0; i < 3; i++) {
    const ax0 = startX + i * spanLen;
    const axMid = ax0 + spanLen * 0.5;
    const ax1 = ax0 + spanLen;
    const archH = 4.6;
    for (const sz of [-1.82, 1.82]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ax0, deckY + 0.16, z + sz),
        new THREE.Vector3(ax0 + spanLen * 0.22, deckY + archH * 0.74, z + sz),
        new THREE.Vector3(axMid, deckY + archH, z + sz),
        new THREE.Vector3(ax0 + spanLen * 0.78, deckY + archH * 0.74, z + sz),
        new THREE.Vector3(ax1, deckY + 0.16, z + sz),
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.16, 6, false), steelArchMat));
      for (let s = 1; s <= 5; s++) {
        const pt = curve.getPoint(s / 6);
        const h = pt.y - deckY;
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, h, 4), steelArchMat);
        rod.position.set(pt.x, deckY + h / 2, pt.z);
        g.add(rod);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), glowDotMat);
        lamp.position.set(pt.x, deckY + 0.55, pt.z);
        g.add(lamp);
      }
    }
  }

  // Twin neo-Gothic bridge gatehouse towers
  for (const gx of [startX + 0.3, endX - 0.3]) {
    for (const gz of [-1.85, 1.85]) {
      const gt = new THREE.Mesh(new THREE.BoxGeometry(1.05, 6.4, 0.92), limestoneMat);
      gt.position.set(gx, deckY + 2.9, z + gz);
      gt.castShadow = true;
      g.add(gt);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.0, 4), darkSlateMat);
      sp.position.set(gx, deckY + 7.1, z + gz);
      sp.rotation.y = Math.PI / 4;
      g.add(sp);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.68, 4.5), warmSandstoneMat);
    lintel.position.set(gx, deckY + 5.0, z);
    g.add(lintel);
  }

  // Illuminated night train gliding smoothly across the Hohenzollern Bridge!
  const train = new THREE.Group();
  const trainMat = new THREE.MeshStandardMaterial({ color: 0xe6eaf2, roughness: 0.35, metalness: 0.4 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
  for (let c = 0; c < 3; c++) {
    const car = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.68, 0.72), trainMat);
    car.position.set((c - 1) * 2.85, 0.42, 0);
    train.add(car);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, 0.75), winMat);
    strip.position.set((c - 1) * 2.85, 0.48, 0);
    train.add(strip);
  }
  train.position.set(midX, deckY + 0.25, z);
  g.add(train);
  animatedTrains.push({ obj: train, minX: startX + 3.5, maxX: endX - 3.5, speed: 3.4 });

  // Landscaped Deutz right-bank quay
  const rightBank = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.6, 2.3, 24), embankmentMat);
  rightBank.position.set(endX + 4.8, -0.35, z);
  rightBank.receiveShadow = true;
  g.add(rightBank);
  const rbGrass = new THREE.Mesh(new THREE.CylinderGeometry(6.3, 6.3, 0.14, 24), grassMat);
  rbGrass.position.set(endX + 4.8, 0.85, z);
  g.add(rbGrass);
  const brng = mulberry32(512);
  for (let i = 0; i < 8; i++) {
    const t = buildTree(brng, 0.9, i % 2 === 0);
    const a = (i / 8) * Math.PI * 2;
    t.position.set(endX + 4.8 + Math.cos(a) * 3.4, 0.92, z + Math.sin(a) * 3.4);
    g.add(t);
  }

  cityGroup.add(g);
}

function buildSailboat(radiusX, radiusZ, phase, speed) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 1.7), new THREE.MeshStandardMaterial({ color: 0x3b2d26, roughness: 0.7 }));
  hull.position.y = 0.1;
  g.add(hull);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.65, 5), ironMat);
  mast.position.y = 0.95;
  g.add(mast);
  const sail = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.38, 3), new THREE.MeshStandardMaterial({ color: 0xefe5d4, roughness: 0.85, side: THREE.DoubleSide }));
  sail.scale.set(0.18, 1, 1);
  sail.position.set(0, 1.0, 0.22);
  g.add(sail);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd888 }));
  lantern.position.set(0, 0.42, 0.78);
  g.add(lantern);
  cityGroup.add(g);
  animatedBoats.push({ obj: g, rx: radiusX, rz: radiusZ, phase, speed });
}

function buildBat(cx, cy, cz, radius, phase, speed) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: 0x0e101c, side: THREE.DoubleSide });
  const l = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.24), m);
  l.position.x = -0.28;
  const r = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.24), m);
  r.position.x = 0.28;
  g.add(l, r);
  cityGroup.add(g);
  animatedBats.push({ obj: g, leftWing: l, rightWing: r, cx, cy, cz, radius, phase, speed });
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
  const matches = repos.filter((r) => r.created_at?.slice(0, 10) === dateStr || r.pushed_at?.slice(0, 10) === dateStr);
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
  let start = null, prev = null;
  for (const d of sorted) {
    if (d.count === 0) {
      if (!start) start = d.date;
      prev = d.date;
    } else if (start) {
      const len = daysBetween(start, prev);
      if (len >= 5) stretches.push({ start, end: prev, days: len });
      start = null; prev = null;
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
  return ['glass', 'chrysler', 'copper', 'emerald'][idx % 4];
}

function landmarkNameFor(dateStr, repos, idx, count) {
  if (state.data.user.login === 'saarasinggh') {
    const custom = {
      '2026-08-30': 'Kölner Dom Cathedral',
      '2026-07-03': 'St. Martin Belfry',
      '2026-07-22': 'Verdigris Abbey',
      '2026-11-20': 'Rathaus Clocktower',
      '2026-07-13': 'Altstadt Gable House',
      '2024-04-14': 'Rhine Founding Chapel',
    };
    if (custom[dateStr]) return custom[dateStr];
  }
  if (repos.length === 1) {
    return repos[0].name.replace(/[-_]/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()) + (count >= 5 ? ' Cathedral' : ' Spire');
  }
  if (idx === 0) return 'Kölner Dom Cathedral';
  return `Spire of ${fmtDate(dateStr)}`;
}

// ---------------------------------------------------------------------------
// Mode 1: Cologne Altstadt & Rhine Riverbank (Default)
// ---------------------------------------------------------------------------
function buildManhattanCity() {
  const contribs = getFilteredContributions();
  const activeDays = contribs.filter((c) => c.count > 0).sort((a, b) => b.count - a.count || a.date.localeCompare(b.date));
  const totalCommits = contribs.reduce((s, c) => s + c.count, 0);
  const quietStretches = findQuietStretches(contribs);
  const rng = mulberry32(hashStr(state.data.user.login + state.year + 'cologne'));

  const rx = activeDays.length > 35 ? 36 : 31;
  const rz = activeDays.length > 35 ? 23 : 19;
  const parkTurf = buildRoundedIsland(rx, rz);

  // Subtle decorative Altstadt low gabled cottages framing the base of the Cathedral district
  const cottagePositions = [
    [-20, 10], [-14.5, 11.5], [-4.5, 10.5], [-21.5, -9.5], [-5.5, -10.5],
  ];
  for (let i = 0; i < cottagePositions.length; i++) {
    const [cx, cz] = cottagePositions[i];
    const ch = 1.6 + (i % 3) * 0.6;
    const house = new THREE.Mesh(new THREE.BoxGeometry(2.4, ch, 2.0), i % 2 === 0 ? warmSandstoneMat : limestoneMat);
    house.position.set(cx, 0.96 + ch / 2, cz);
    house.castShadow = true;
    house.receiveShadow = true;
    cityGroup.add(house);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.35, 4), darkSlateMat);
    roof.position.set(cx, 0.96 + ch + 0.65, cz);
    roof.rotation.y = Math.PI / 4;
    cityGroup.add(roof);
  }

  // Rhine Lakes inside Rheinpark (mapped to longest zero-commit stretches!)
  const lakeSpecs = [
    { x: 10.5, z: -5.2, rx: 5.4, rz: 3.8, hasBridge: true, title: 'Aachener Weiher' },
    { x: 12.2, z: 6.2, rx: 4.3, rz: 2.8, hasBridge: false, title: 'Flora Pond' },
    { x: 3.2, z: -7.8, rx: 2.8, rz: 2.0, hasBridge: false, title: 'Decksteiner Weiher' },
  ];
  lakeSpecs.forEach((spec, idx) => {
    const stretch = quietStretches[idx];
    const meta = {
      type: 'lake',
      badge: 'LAKE · QUIET STRETCH',
      title: spec.title,
      meta: stretch ? `${fmtDate(stretch.start)} – ${fmtDate(stretch.end)} · ${stretch.days} calm days` : '0 public commits',
      body: stretch ? `A calm sapphire pond reflecting a ${stretch.days}-day quiet stretch between builds.` : 'Still waters along the Rhine.',
      tags: stretch ? [`${stretch.days} days`, '0 public commits'] : ['Waterway'],
    };
    buildShapedLake({
      x: spec.x, z: spec.z, rx: spec.rx, rz: spec.rz, y: 0.98, hasBridge: spec.hasBridge,
      meta, label: idx < 2 ? { text: spec.title, badge: stretch ? `${stretch.days}d` : 'lake' } : null,
    });
  });

  // Lush Rheinpark trees & warm promenade gaslamps
  const avoidLake = (tx, tz) => lakeSpecs.some((s) => Math.hypot((tx - s.x) / (s.rx + 1.5), (tz - s.z) / (s.rz + 1.5)) < 1);
  let treeCount = 0;
  for (let i = 0; i < 240 && treeCount < 60; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng());
    const tx = rx * 0.36 + Math.cos(a) * rx * 0.4 * rad;
    const tz = Math.sin(a) * rz * 0.72 * rad;
    if (avoidLake(tx, tz)) continue;
    const t = buildTree(rng, 0.85 + rng() * 0.48, rng() < 0.28);
    t.position.set(tx, 1.0, tz);
    cityGroup.add(t);
    treeCount++;
  }
  for (const [lx, lz] of [[3, 9], [8, 11], [15, 11], [-2, 12], [-10, 12], [-18, 11], [2, -1]]) {
    cityGroup.add(buildParkLamp(lx, 0.96, lz));
  }

  registerInteractive(parkTurf, {
    type: 'park',
    badge: 'RHEINPARK · QUIET DAYS',
    title: 'Rheinpark Promenade',
    meta: `${contribs.filter((c) => c.count === 0).length} quiet calendar days`,
    body: 'Tree-lined riverside lawns, lanterns, and sapphire ponds celebrating the calm stretches between commits.',
    tags: [`${treeCount} trees`],
  });

  // Active Commit Gothic Spires — Hero Kölner Dom framed front-and-center!
  const maxCount = Math.max(1, ...activeDays.map((d) => d.count));
  const heroSlots = [
    { x: -11.5, z: 0.6, w: 4.5, d: 4.5 },  // Hero Kölner Dom — clear unobstructed view of twin towers & west rose window!
    { x: -2.0, z: -4.2, w: 3.4, d: 3.4 },  // St. Martin Belfry (flanking right)
    { x: -20.8, z: -3.2, w: 3.4, d: 3.4 }, // Verdigris Abbey (flanking left)
    { x: -19.2, z: 6.2, w: 3.1, d: 3.1 },  // Rathaus Clocktower
    { x: -4.8, z: 8.6, w: 2.7, d: 2.7 },   // Altstadt Gable House
    { x: -14.2, z: -9.8, w: 2.9, d: 2.9 }, // Moved behind Cathedral so portal & rose window shine unobstructed!
    { x: -25.2, z: 4.8, w: 2.6, d: 2.6 },
    { x: -25.4, z: -7.2, w: 2.6, d: 2.6 },
    { x: -6.2, z: -11.2, w: 2.6, d: 2.6 },
  ];

  const placedCount = Math.min(activeDays.length, 140);
  activeDays.slice(0, placedCount).forEach((day, idx) => {
    const repos = findReposForDate(day.date);
    const style = towerStyleForRank(idx, day.count, repos, day.date);
    const ratio = day.count / maxCount;
    let h = activeDays.length <= 12 ? 3.8 + Math.pow(ratio, 0.85) * 19.5 : 3.0 + Math.pow(ratio, 0.78) * 19;
    if (activeDays.length <= 12 && day.count === 1) h = style === 'sandstone' ? 3.4 : 4.6;

    const slot = idx < heroSlots.length
      ? heroSlots[idx]
      : {
          x: -27 + ((idx - heroSlots.length) % 6) * 4.2,
          z: -12 + Math.floor((idx - heroSlots.length) / 6) * 4.2,
          w: 2.4, d: 2.4,
        };

    const tower = buildSkyscraper({ height: h, width: slot.w, depth: slot.d, style, seed: hashStr(day.date) });
    tower.position.set(slot.x, 0.96, slot.z);
    cityGroup.add(tower);

    if (idx === 0 && h > 9) {
      for (let bi = 0; bi < 6; bi++) {
        buildBat(slot.x, h + 7.5 + bi * 0.75, slot.z, 5.6 + bi * 0.5, bi * 1.05, 0.68 + bi * 0.08);
      }
    }

    const name = landmarkNameFor(day.date, repos, idx, day.count);
    const meta = {
      type: 'tower',
      badge: `${style === 'deco' ? 'CATHEDRAL' : 'SPIRE'} · ${day.count} ${day.count === 1 ? 'COMMIT' : 'COMMITS'}`,
      title: name,
      meta: `${fmtDate(day.date)} · ${day.count} public ${day.count === 1 ? 'contribution' : 'contributions'}`,
      body: repos.length
        ? `Built around ${repos.map((r) => r.name).join(', ')}. Spire height scales with commits on this day.`
        : `Public GitHub contributions logged on ${fmtDate(day.date)}.`,
      tags: repos.map((r) => ({ label: r.name, url: r.html_url })),
    };
    registerInteractive(tower, meta);
    if (idx < 6) {
      const topY = style === 'deco' ? h + 9.2 : style === 'chrysler' ? h + 5.8 : h + 3.6;
      addLabelPin(new THREE.Vector3(slot.x, topY, slot.z), name, `${day.count}`, meta);
    }
  });

  // Iconic Cologne Hohenzollern Bridge spanning east across the Rhine!
  buildHohenzollernBridge(rx - 4, rx + 19, 1.5, 2.75);

  // River cruisers / sailboats with warm bow lanterns
  buildSailboat(rx + 18, rz + 12, 0.35, 0.085);
  buildSailboat(rx + 23, rz + 17, 2.9, -0.075);

  updateStatsUI({
    commits: totalCommits,
    towers: placedCount,
    towersLabel: 'Spires',
    parks: 6,
    lakes: lakeSpecs.length,
    legendTower: 'Active commit days (height = commits)',
  });
}

// ---------------------------------------------------------------------------
// Mode 2: 1-to-1 Gothic Spires
// ---------------------------------------------------------------------------
function buildIndividualTowersCity() {
  const contribs = getFilteredContributions();
  const activeDays = contribs.filter((c) => c.count > 0).sort((a, b) => a.date.localeCompare(b.date));
  const totalCommits = contribs.reduce((s, c) => s + c.count, 0);
  const quietStretches = findQuietStretches(contribs);
  const rng = mulberry32(hashStr(state.data.user.login + state.year + 'ind-cologne'));

  const units = [];
  for (const d of activeDays) {
    const repos = findReposForDate(d.date);
    for (let k = 0; k < d.count && units.length < 400; k++) {
      units.push({ date: d.date, totalOnDay: d.count, indexOnDay: k + 1, repos });
    }
  }

  buildRoundedIsland(32, 20);
  const st0 = quietStretches[0];
  buildShapedLake({
    x: 13, z: -2, rx: 5.8, rz: 4.5, y: 0.98, hasBridge: true,
    label: { text: 'Aachener Weiher', badge: `${units.length} spires` },
    meta: {
      type: 'lake', badge: 'LAKE · QUIET STRETCH', title: 'Aachener Weiher',
      meta: st0 ? `${fmtDate(st0.start)} – ${fmtDate(st0.end)} · ${st0.days} days` : '0 commits',
      body: 'Every Gothic spire to the west stands for literally 1 public commit.',
      tags: [`${units.length} spires`],
    },
  });
  for (let i = 0; i < 42; i++) {
    const tx = 6 + rng() * 16;
    const tz = -12 + rng() * 24;
    if (Math.hypot((tx - 13) / 7, (tz + 2) / 5.8) < 1) continue;
    const t = buildTree(rng, 0.8 + rng() * 0.4, rng() < 0.25);
    t.position.set(tx, 1.0, tz);
    cityGroup.add(t);
  }

  const cols = Math.max(4, Math.ceil(Math.sqrt(Math.max(1, units.length) * 1.25)));
  const rows = Math.max(3, Math.ceil(Math.max(1, units.length) / cols));
  const cell = 4.3;
  const styles = ['deco', 'chrysler', 'emerald', 'copper', 'glass', 'brick', 'sandstone'];
  units.forEach((u, i) => {
    const x = -22 + (i % cols) * cell;
    const z = -((rows - 1) * cell) / 2 + Math.floor(i / cols) * cell;
    const h = 4.4 + u.totalOnDay * 0.7 + rng() * 3.8;
    const t = buildSkyscraper({ height: h, width: 2.3, depth: 2.3, style: styles[(i + 1) % styles.length], seed: i + 3 });
    t.position.set(x, 0.96, z);
    cityGroup.add(t);
    registerInteractive(t, {
      type: 'tower', badge: `COMMIT #${i + 1} OF ${totalCommits}`, title: `Spire #${i + 1}`,
      meta: `${fmtDate(u.date)} · ${u.indexOnDay}/${u.totalOnDay}`,
      body: u.repos.length ? `Repo: ${u.repos.map((r) => r.name).join(', ')}` : 'Public commit.',
      tags: u.repos.map((r) => ({ label: r.name, url: r.html_url })),
    });
  });

  updateStatsUI({ commits: totalCommits, towers: units.length, towersLabel: 'Spires', parks: 1, lakes: 1, legendTower: 'Literally 1 spire per commit' });
}

// ---------------------------------------------------------------------------
// Mode 3: Full 53×7 Calendar Grid Island
// ---------------------------------------------------------------------------
function buildCalendarCity() {
  const yearToShow = state.year === 'all' ? getYears()[0] : state.year;
  const contribs = (state.data.contributions || []).filter((c) => c.date.startsWith(yearToShow)).sort((a, b) => a.date.localeCompare(b.date));
  const totalCommits = contribs.reduce((s, c) => s + c.count, 0);
  const maxCount = Math.max(1, ...contribs.map((c) => c.count));
  const rng = mulberry32(hashStr(state.data.user.login + yearToShow + 'cal-cologne'));

  const cell = 1.65;
  const weeks = Math.ceil(contribs.length / 7) || 53;
  const base = new THREE.Mesh(new THREE.BoxGeometry(weeks * cell + 5, 2.2, 7 * cell + 5), embankmentMat);
  base.position.y = -0.5;
  base.receiveShadow = true;
  cityGroup.add(base);

  const lakeMat = new THREE.MeshStandardMaterial({ color: 0x2c6499, roughness: 0.14, metalness: 0.58, emissive: 0x16385e, emissiveIntensity: 0.3 });
  const activeIdx = contribs.map((c, i) => (c.count > 0 ? i : -1)).filter((i) => i >= 0);
  let towers = 0, parks = 0, lakes = 0;

  contribs.forEach((day, i) => {
    const w = Math.floor(i / 7), d = i % 7;
    const x = -((weeks - 1) * cell) / 2 + w * cell;
    const z = -3 * cell + d * cell;
    if (day.count > 0) {
      towers++;
      const h = 3.0 + (day.count / maxCount) * 18.5;
      const t = buildSkyscraper({ height: h, width: 1.28, depth: 1.28, style: day.count === maxCount ? 'deco' : day.count >= 3 ? 'emerald' : 'chrysler', seed: hashStr(day.date) });
      t.position.set(x, 0.7, z);
      cityGroup.add(t);
      const repos = findReposForDate(day.date);
      registerInteractive(t, {
        type: 'tower', badge: `${day.count} COMMITS`, title: fmtDate(day.date),
        meta: `Week ${w + 1} · ${day.count} public commits`,
        body: repos.length ? `Repos: ${repos.map((r) => r.name).join(', ')}` : `Active day in ${yearToShow}.`,
        tags: repos.map((r) => ({ label: r.name, url: r.html_url })),
      });
    } else {
      let nearest = 999;
      for (const ai of activeIdx) nearest = Math.min(nearest, Math.abs(i - ai));
      if (activeIdx.length === 0 ? (w + d) % 3 !== 0 : nearest <= 24 || d === 0 || d === 6) {
        parks++;
        const tile = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 1.52), grassMat);
        tile.position.set(x, 0.66, z);
        cityGroup.add(tile);
        if (rng() < 0.6) {
          const tr = buildTree(rng, 0.55 + rng() * 0.25, rng() < 0.24);
          tr.position.set(x, 0.7, z);
          cityGroup.add(tr);
        }
      } else {
        lakes++;
        const wt = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.06, 1.58), lakeMat);
        wt.position.set(x, 0.63, z);
        cityGroup.add(wt);
        lakeWaterMeshes.push(wt);
      }
    }
  });

  updateStatsUI({ commits: totalCommits, towers, towersLabel: 'Spire Days', parks, lakes, legendTower: `${yearToShow} Cologne calendar` });
}

// ---------------------------------------------------------------------------
// Rebuild & Atmosphere Themes (Cologne Blue Hour / Overcast / Crimson Dusk)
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
    skyMat.uniforms.uTop.value.set(0x4a6fa8);
    skyMat.uniforms.uMid.value.set(0x8aa8d1);
    skyMat.uniforms.uHorizon.value.set(0xc9d7e8);
    skyMat.uniforms.uGlow.value.set(0xece2d2);
    scene.fog.color.set(0xc4d0e0);
    scene.fog.density = 0.0042;
    hemiLight.color.set(0xffffff);
    hemiLight.groundColor.set(0x6b707c);
    hemiLight.intensity = 1.25;
    keyLight.color.set(0xfff5e4);
    keyLight.intensity = 2.0;
    warmBounce.intensity = 0.55;
    oceanMat.color.set(0x3a6e99);
    haloMesh.visible = false;
    starMat.opacity = 0;
    moteMat.opacity = 0.1;
    renderer.toneMappingExposure = 1.08;
    nightGlowMaterials.forEach((m) => (m.emissiveIntensity = 0.16));
  } else if (mode === 'golden') {
    skyMat.uniforms.uTop.value.set(0x281938);
    skyMat.uniforms.uMid.value.set(0x6e324a);
    skyMat.uniforms.uHorizon.value.set(0xc46752);
    skyMat.uniforms.uGlow.value.set(0xf5b173);
    scene.fog.color.set(0x693a4a);
    scene.fog.density = 0.0048;
    hemiLight.color.set(0xffbfa0);
    hemiLight.groundColor.set(0x382633);
    hemiLight.intensity = 1.05;
    keyLight.color.set(0xffd09c);
    keyLight.intensity = 1.95;
    warmBounce.color.set(0xff9e66);
    warmBounce.intensity = 1.1;
    oceanMat.color.set(0x362a48);
    orbMesh.material.color.set(0xffd2a0);
    haloMesh.visible = true;
    starMat.opacity = 0.25;
    moteMat.opacity = 0.35;
    renderer.toneMappingExposure = 1.2;
    nightGlowMaterials.forEach((m) => (m.emissiveIntensity = 0.52));
  } else {
    // Rich Cologne Blue Hour Illuminated (NOT pitch black!)
    skyMat.uniforms.uTop.value.set(0x0c1630);
    skyMat.uniforms.uMid.value.set(0x1f3360);
    skyMat.uniforms.uHorizon.value.set(0x524c6e);
    skyMat.uniforms.uGlow.value.set(0xc98a6b);
    scene.fog.color.set(0x1d2848);
    scene.fog.density = 0.0045;
    hemiLight.color.set(0x8fb2f0);
    hemiLight.groundColor.set(0x3b3342);
    hemiLight.intensity = 1.15;
    keyLight.color.set(0xd9e6ff);
    keyLight.intensity = 1.65;
    warmBounce.color.set(0xffcb8c);
    warmBounce.intensity = 1.2;
    oceanMat.color.set(0x203960);
    orbMesh.material.color.set(0xfff3d9);
    haloMesh.visible = true;
    starMat.opacity = 0.78;
    moteMat.opacity = 0.45;
    renderer.toneMappingExposure = 1.28;
    nightGlowMaterials.forEach((m) => (m.emissiveIntensity = 0.62));
  }
}

// ---------------------------------------------------------------------------
// UI & Live GitHub Auto-Sync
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
  document.title = `Cologne Gothic Commit City — ${u.login}`;

  const contribs = getFilteredContributions();
  const peak = contribs.reduce((b, c) => (c.count > b.count ? c : b), { count: 0, date: '' });
  document.getElementById('data-note').textContent =
    peak.count > 0
      ? `Live public contributions · Peak: ${peak.count} (${fmtDate(peak.date)})`
      : `Live public contributions · 0 commits in ${state.year}`;
}

function rebuildYearButtons() {
  const wrap = document.getElementById('year-toggle');
  wrap.innerHTML = '';
  const options = ['all', ...getYears().slice(0, 3)];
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
  if (!meta) return inspectorCard.classList.add('hidden');
  const badgeEl = document.getElementById('inspector-badge');
  badgeEl.textContent = meta.badge;
  badgeEl.className = `inspector-badge ${meta.type === 'park' ? 'park' : meta.type === 'lake' ? 'lake' : ''}`;
  document.getElementById('inspector-title').textContent = meta.title;
  document.getElementById('inspector-meta').textContent = meta.meta;
  document.getElementById('inspector-body').textContent = meta.body;
  const tagsEl = document.getElementById('inspector-tags');
  tagsEl.innerHTML = '';
  for (const tag of meta.tags || []) {
    const el = typeof tag === 'string' ? document.createElement('span') : document.createElement('a');
    el.textContent = typeof tag === 'string' ? tag : tag.label;
    if (typeof tag !== 'string') { el.href = tag.url; el.target = '_blank'; el.rel = 'noopener'; }
    tagsEl.appendChild(el);
  }
  inspectorCard.classList.remove('hidden');
}

function showToast(msg, ms = 3000) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.add('hidden'), ms);
}

async function fetchGitHubUser(username, silent = false) {
  const clean = username.trim().replace(/^@/, '');
  if (!clean) return;
  const btn = document.getElementById('load-btn');
  if (!silent) { btn.disabled = true; btn.textContent = '…'; }
  try {
    const prevSum = (state.data.contributions || []).reduce((s, c) => s + (c.count || 0), 0);
    const prevRepos = (state.data.repos || []).length;
    const [contribRes, userRes, reposRes] = await Promise.all([
      fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(clean)}`),
      fetch(`https://api.github.com/users/${encodeURIComponent(clean)}`),
      fetch(`https://api.github.com/users/${encodeURIComponent(clean)}/repos?per_page=100&sort=updated`),
    ]);
    if (!contribRes.ok) throw new Error(`Could not find contributions for @${clean}`);
    const contribJson = await contribRes.json();
    const userJson = userRes.ok ? await userRes.json() : { login: clean, name: clean, html_url: `https://github.com/${clean}` };
    const reposJson = reposRes.ok ? await reposRes.json() : [];
    const nextSum = (contribJson.contributions || []).reduce((s, c) => s + (c.count || 0), 0);
    const nextRepos = Array.isArray(reposJson) ? reposJson.length : 0;

    if (silent && clean.toLowerCase() === state.data.user.login.toLowerCase() && nextSum === prevSum && nextRepos === prevRepos) return;

    state.data = { user: userJson, totals: contribJson.total || {}, contributions: contribJson.contributions || [], repos: Array.isArray(reposJson) ? reposJson : [] };
    if (!silent) state.year = 'all';
    rebuildYearButtons();
    rebuildCity();
    showToast(silent ? `Synced live: ${nextSum} commits for @${userJson.login}` : `Built Cologne spires for @${userJson.login}!`);
  } catch (err) {
    if (!silent) showToast(err.message || 'Unable to load GitHub profile');
  } finally {
    if (!silent) { btn.disabled = false; btn.textContent = 'Load'; }
  }
}

// Pointer picking
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };
canvas.addEventListener('pointerdown', (e) => { downPos = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactiveTargets, true);
  if (hits.length && hits[0].object.userData.meta) {
    const m = hits[0].object.userData.meta;
    tooltipEl.textContent = `${m.title} — ${m.meta}`;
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
  selectItem(hits.length && hits[0].object.userData.meta ? hits[0].object.userData.meta : null);
});

// Controls
document.querySelectorAll('#mode-toggle button').forEach((btn) => btn.addEventListener('click', () => {
  state.mode = btn.dataset.mode;
  document.querySelectorAll('#mode-toggle button').forEach((b) => b.classList.toggle('active', b === btn));
  rebuildCity();
}));
document.querySelectorAll('#time-toggle button').forEach((btn) => btn.addEventListener('click', () => {
  applyAtmosphere(btn.dataset.time);
  document.querySelectorAll('#time-toggle button').forEach((b) => b.classList.toggle('active', b === btn));
}));
document.querySelectorAll('.camera-bar button').forEach((btn) => btn.addEventListener('click', () => {
  document.querySelectorAll('.camera-bar button').forEach((b) => b.classList.toggle('active', b === btn));
  setCameraPreset(btn.dataset.cam);
}));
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
  a.download = `cologne-commit-city-${state.data.user.login}-${state.mode}.png`;
  a.href = renderer.domElement.toDataURL('image/png');
  a.click();
  showToast('Snapshot saved!');
});
document.getElementById('username-form').addEventListener('submit', (e) => {
  e.preventDefault();
  fetchGitHubUser(document.getElementById('username-input').value);
});

const musicBtn = document.getElementById('btn-music');
const musicBtnLabel = document.getElementById('music-btn-label');
music.setVolume(0.55);
musicBtn.addEventListener('click', async () => {
  const playing = await music.toggle();
  musicBtn.classList.toggle('playing', playing);
  musicBtnLabel.textContent = playing ? 'Playing' : 'Play Music';
});
document.querySelectorAll('#music-mood-toggle button').forEach((btn) => btn.addEventListener('click', async () => {
  document.querySelectorAll('#music-mood-toggle button').forEach((b) => b.classList.toggle('active', b === btn));
  music.setMood(btn.dataset.mood);
  if (!music.isPlaying) { await music.start(); musicBtn.classList.add('playing'); musicBtnLabel.textContent = 'Playing'; }
}));
document.getElementById('music-volume').addEventListener('input', (e) => music.setVolume(Number(e.target.value) / 100));

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Animation Loop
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

  haloMesh.lookAt(camera.position);

  const posAttr = oceanGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i), z = posAttr.getZ(i);
    posAttr.setY(i, Math.sin(x * 0.08 + t * 1.0) * 0.1 + Math.cos(z * 0.1 + t * 0.8) * 0.08);
  }
  posAttr.needsUpdate = true;

  // Drift golden atmospheric motes gently upward
  const mp = moteGeo.attributes.position;
  for (let i = 0; i < moteCount; i++) {
    let y = mp.getY(i) + dt * 0.45;
    if (y > 39) y = 1;
    mp.setY(i, y);
  }
  mp.needsUpdate = true;

  for (const lm of lakeMistMeshes) {
    lm.obj.position.y = lm.baseY + Math.sin(t * 0.7 + lm.phase) * 0.08;
    lm.obj.material.opacity = 0.08 + Math.sin(t * 0.55 + lm.phase) * 0.03;
  }
  for (const bat of animatedBats) {
    const a = t * bat.speed + bat.phase;
    bat.obj.position.set(bat.cx + Math.cos(a) * bat.radius, bat.cy + Math.sin(t * 2.1 + bat.phase) * 0.55, bat.cz + Math.sin(a) * bat.radius);
    bat.obj.rotation.y = -a;
    const flap = Math.sin(t * 11 + bat.phase) * 0.55;
    bat.leftWing.rotation.z = flap;
    bat.rightWing.rotation.z = -flap;
  }
  const blink = Math.sin(t * 3.2) > 0.25;
  for (const b of beaconMeshes) b.visible = blink;
  for (const tr of animatedTrees) tr.obj.rotation.z = Math.sin(t * tr.speed + tr.phase) * 0.028;

  for (const trn of animatedTrains) {
    trn.obj.position.x += trn.speed * dt;
    if (trn.obj.position.x > trn.maxX) trn.obj.position.x = trn.minX;
  }
  for (const b of animatedBoats) {
    const a = t * b.speed + b.phase;
    const x = Math.cos(a) * b.rx, z = Math.sin(a) * b.rz;
    b.obj.position.set(x, 0.06 + Math.sin(t * 2 + b.phase) * 0.04, z);
    b.obj.rotation.y = Math.atan2(-Math.sin(a) * b.rx * Math.sign(b.speed), Math.cos(a) * b.rz * Math.sign(b.speed));
  }

  controls.update();
  renderer.render(scene, camera);

  if (state.showLabels) {
    const w = window.innerWidth, h = window.innerHeight;
    for (const pin of landmarkPins) {
      projVec.copy(pin.pos).project(camera);
      if (projVec.z > 1 || projVec.z < -1) {
        pin.el.style.opacity = '0'; pin.el.style.pointerEvents = 'none';
      } else {
        const sx = (projVec.x * 0.5 + 0.5) * w, sy = (-projVec.y * 0.5 + 0.5) * h;
        const ok = sx > 60 && sx < w - 60 && sy > 50 && sy < h - 40;
        pin.el.style.left = `${sx}px`; pin.el.style.top = `${sy}px`;
        pin.el.style.opacity = ok ? '1' : '0'; pin.el.style.pointerEvents = ok ? 'auto' : 'none';
      }
    }
  }
}

rebuildYearButtons();
rebuildCity();
animate();
fetchGitHubUser(state.data.user.login, true);
