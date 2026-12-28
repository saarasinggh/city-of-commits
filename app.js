import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GothicMusicEngine } from './music.js';
import {
  mulberry32, hashStr, fmtDate, getYears, getFilteredContributions,
  findReposForDate, findQuietStretches, fetchGitHubProfile,
} from './github.js';
import { createProceduralTextures, createSharedMaterials } from './textures.js';
import { createRhineWater } from './water.js';
import { buildScenicMountains, buildInstancedForest, buildInstancedBollards, buildWhiteBird } from './nature.js';
import { buildGothicBuilding, buildTownhouse, buildRhineCruiser, buildHohenzollernBridge, buildParkLamp } from './buildings.js';

// ---------------------------------------------------------------------------
// State & Audio Engine (Sample-Accurate Lookahead Scheduler!)
// ---------------------------------------------------------------------------
const state = {
  data: window.INITIAL_GITHUB_DATA,
  mode: 'manhattan',
  year: 'all',
  time: 'night',
  showLabels: false,
  autoOrbit: true,
  selected: null,
};

const music = new GothicMusicEngine();
music.setVolume(0.5);

const canvas = document.getElementById('city-canvas');
const labelsLayer = document.getElementById('labels-layer');
const tooltipEl = document.getElementById('tooltip');
const toastEl = document.getElementById('toast');
const inspectorCard = document.getElementById('inspector-card');

// Sync initial Labels button state
document.getElementById('btn-labels')?.classList.toggle('active', state.showLabels);
labelsLayer.style.display = state.showLabels ? 'block' : 'none';

// ---------------------------------------------------------------------------
// Renderer, Scene, Camera & Context-Loss Safety
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.24;
renderer.localClippingEnabled = true;

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  showToast('WebGL context paused — restoring…', 4000);
});
canvas.addEventListener('webglcontextrestored', () => {
  rebuildCity();
  showToast('3D scene restored');
});

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1b2747, 0.0044);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.5, 520);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.485;
controls.minDistance = 12;
controls.maxDistance = 175;
controls.autoRotate = state.autoOrbit;
controls.autoRotateSpeed = 0.26;

let camTween = null;
function addBirds(){for (let i = 0; i < 6; i++) {
    buildWhiteBird(cityGroup, animatedWhiteBirds, 8 + (i % 3) * 6, 25 + (i % 3) * 4.2, -14 + Math.floor(i / 3) * 7, 30 + (i % 3) * 6, 18 + (i % 2) * 5, i * 1.05, 0.16 + (i % 3) * 0.03, 0.66 + (i % 2) * 0.14);
  }}
function setCameraPreset(preset, instant = false) {
  const isCal = state.mode === 'calendar';
  const presets = {
    aerial: isCal ? { pos: [0, 38, 60], target: [0, 2, 0] } : { pos: [22, 19, 76], target: [4, 7.6, -1] },
    skyline: isCal ? { pos: [38, 14, 24], target: [10, 5, 0] } : { pos: [-16, 12.5, 34], target: [-10, 12, -1] },
    park: isCal ? { pos: [-14, 14, 24], target: [-4, 2, 0] } : { pos: [16, 11, 28], target: [9, 2.2, -1] },
    lake: isCal ? { pos: [-34, 9.5, 16], target: [-18, 1.5, 0] } : { pos: [24, 6.8, 22], target: [10, 2.2, -4] },
    bridge: isCal ? { pos: [44, 16, -28], target: [0, 3, 0] } : { pos: [48, 11, 29], target: [26, 4.5, 1] },
  };
  const p = presets[preset] || presets.aerial;
  if (instant) {
    camera.position.set(...p.pos); controls.target.set(...p.target); camTween = null; controls.update();
  } else {
    camTween = { startPos: camera.position.clone(), endPos: new THREE.Vector3(...p.pos), startTarget: controls.target.clone(), endTarget: new THREE.Vector3(...p.target), t: 0 };
  }
}
controls.addEventListener('start', () => (camTween = null));

// ---------------------------------------------------------------------------
// Textures, Shared PBR Materials, Sky, Moon, Milky Way, Mountains & Water
// ---------------------------------------------------------------------------
const tex = createProceduralTextures();
const mats = createSharedMaterials(tex);

// 3-point nocturnal lighting calibrated for obsidian-limestone relief
const hemiLight = new THREE.HemisphereLight(0x6c88bd, 0x222030, 0.94);
scene.add(hemiLight);
const keyLight = new THREE.DirectionalLight(0xc8daf7, 1.52);
keyLight.position.set(-40, 48, 38);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 5; keyLight.shadow.camera.far = 200;
keyLight.shadow.camera.left = keyLight.shadow.camera.bottom = -62;
keyLight.shadow.camera.right = keyLight.shadow.camera.top = 62;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);
const warmBounce = new THREE.DirectionalLight(0xd9b384, 0.7);
warmBounce.position.set(42, 18, 36);
scene.add(warmBounce);
const rimLight = new THREE.DirectionalLight(0x7ca2e8, 1.15);
rimLight.position.set(-20, 26, -55);
scene.add(rimLight);

// Twilight sky dome
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: {
    uTop: { value: new THREE.Color(0x0c1630) },
    uMid: { value: new THREE.Color(0x1f3360) },
    uHorizon: { value: new THREE.Color(0x524c6e) },
    uGlow: { value: new THREE.Color(0xc98a6b) },
  },
  vertexShader: `varying vec3 vPos; void main(){ vPos = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 uTop, uMid, uHorizon, uGlow; varying vec3 vPos; void main(){ float y = clamp(vPos.y, -0.2, 1.0); vec3 col = mix(uGlow, uHorizon, smoothstep(0.0, 0.14, y)); col = mix(col, uMid, smoothstep(0.12, 0.42, y)); col = mix(col, uTop, smoothstep(0.38, 0.88, y)); gl_FragColor = vec4(col, 1.0); }`,
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), skyMat));

// Textured shiny lunar mare Full Moon + luminous atmospheric pearl halo
const orbMesh = new THREE.Mesh(
  new THREE.SphereGeometry(9.6, 48, 48),
  new THREE.MeshBasicMaterial({ map: tex.moon, color: 0xfffaf0, fog: false })
);
orbMesh.position.set(-72, 49, -145); orbMesh.rotation.y = 0.2;
scene.add(orbMesh);
const haloMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(58, 58),
  new THREE.MeshBasicMaterial({ map: tex.halo, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
);
haloMesh.position.copy(orbMesh.position);
scene.add(haloMesh);

// Pinpoint temperature-varied starfield
const starCount = 1200, starPos = new Float32Array(starCount * 3), starCol = new Float32Array(starCount * 3);
const sr = mulberry32(808);
for (let i = 0; i < starCount; i++) {
  const th = sr() * Math.PI * 2, ph = Math.acos(sr() * 0.78 + 0.18), r = 225 + sr() * 20;
  starPos[i * 3] = r * Math.sin(ph) * Math.cos(th); starPos[i * 3 + 1] = r * Math.cos(ph); starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  const t = sr();
  if (t < 0.35) { starCol[i * 3] = 0.78; starCol[i * 3 + 1] = 0.87; starCol[i * 3 + 2] = 1.0; }
  else if (t < 0.82) { starCol[i * 3] = starCol[i * 3 + 1] = 0.96; starCol[i * 3 + 2] = 1.0; }
  else { starCol[i * 3] = 1.0; starCol[i * 3 + 1] = 0.88; starCol[i * 3 + 2] = 0.72; }
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
const starMat = new THREE.PointsMaterial({ map: tex.starDot, vertexColors: true, size: 0.62, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
scene.add(new THREE.Points(starGeo, starMat));

// Streak-free velvety Milky Way dome
const milkyWayMat = new THREE.MeshBasicMaterial({ map: tex.milkyWay, transparent: true, opacity: 0.72, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
const milkyWayMesh = new THREE.Mesh(new THREE.SphereGeometry(265, 48, 28), milkyWayMat);
milkyWayMesh.rotation.set(0.32, 0.2, 0.42);
scene.add(milkyWayMesh);

// 3-layer realistic ridged alpine mountains
const { group: mountainsGroup, mats: mountainMats } = buildScenicMountains();
scene.add(mountainsGroup);

// REAL-TIME PLANAR INVERTED REFLECTION RHINE WATER!
const rhineWater = createRhineWater(tex.waterNormal);
scene.add(rhineWater.mesh);

// ---------------------------------------------------------------------------
// Dynamic City Container + Proper Recursive GPU Disposal!
// ---------------------------------------------------------------------------
let cityGroup = new THREE.Group();
scene.add(cityGroup);

let nightGlowMaterials = [];
const sharedMatSet = new Set(Object.values(mats));
let interactiveTargets = [], animatedBoats = [], animatedTrains = [], animatedWhiteBirds = [], lakeMistMeshes = [], lakeWaterMeshes = [], beaconMeshes = [], lampLightMaterials = [], landmarkPins = [];

function disposeObjectTree(root) {
  const disposedGeo = new Set(); // avoids deleting the same shape twice
  root.traverse((obj) => {
    if (obj.geometry && !disposedGeo.has(obj.geometry)) {
      disposedGeo.add(obj.geometry);
      obj.geometry.dispose();
    }
    if (obj.material) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        if (!sharedMatSet.has(m)) m.dispose();
      }
    }
  });
}

function clearCity() {
  disposeObjectTree(cityGroup);
  nightGlowMaterials = [];
  scene.remove(cityGroup);
  cityGroup = new THREE.Group();
  scene.add(cityGroup);
  interactiveTargets = []; animatedBoats = []; animatedTrains = [];
  animatedWhiteBirds = []; lakeMistMeshes = []; lakeWaterMeshes = [];
  beaconMeshes = []; lampLightMaterials = []; landmarkPins = [];
  labelsLayer.innerHTML = '';
  state.selected = null;
  inspectorCard.classList.add('hidden');
}

function registerInteractive(obj, meta) {
  obj.traverse((c) => { if (c.isMesh) c.userData.meta = meta; });
  interactiveTargets.push(obj);
}

function addLabelPin(pos, label, badgeText, meta, extraClass = '') {
  const el = document.createElement('div');
  el.className = `landmark-label ${extraClass}`;
  el.innerHTML = `${label}<span class="lbl-count">${badgeText}</span>`;
  el.addEventListener('click', (e) => { e.stopPropagation(); selectItem(meta); });
  labelsLayer.appendChild(el);
  landmarkPins.push({ el, pos: pos.clone(), meta });
}

// ---------------------------------------------------------------------------
// Island & Lake Builders
// ---------------------------------------------------------------------------
function makeRhineBankShape(rx, rz, lobes = 0.06) {
  const s = new THREE.Shape();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const w = 1 + lobes * Math.sin(a * 2 + 0.5) + lobes * 0.65 * Math.cos(a * 3 - 0.8);
    if (i === 0) s.moveTo(Math.cos(a) * rx * w, Math.sin(a) * rz * w);
    else s.lineTo(Math.cos(a) * rx * w, Math.sin(a) * rz * w);
  }
  return s;
}

function buildRoundedIsland(rx, rz) {
  const lGeo = new THREE.ExtrudeGeometry(makeRhineBankShape(rx + 1.1, rz + 1.1), { depth: 1.5, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.28, bevelSegments: 2 });
  lGeo.rotateX(-Math.PI / 2);
  const lower = new THREE.Mesh(lGeo, mats.warmSandstone); lower.position.y = -1.35; lower.receiveShadow = true; cityGroup.add(lower);

  const bGeo = new THREE.ExtrudeGeometry(makeRhineBankShape(rx, rz), { depth: 2.35, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.34, bevelSegments: 2 });
  bGeo.rotateX(-Math.PI / 2);
  const bank = new THREE.Mesh(bGeo, mats.embankment); bank.position.y = -1.6; bank.receiveShadow = true; cityGroup.add(bank);

  const pGeo = new THREE.ExtrudeGeometry(makeRhineBankShape(rx - 0.7, rz - 0.7), { depth: 0.14, bevelEnabled: false });
  pGeo.rotateX(-Math.PI / 2);
  const plaza = new THREE.Mesh(pGeo, mats.cobble); plaza.position.y = 0.82; plaza.receiveShadow = true; cityGroup.add(plaza);

  const bollards = [];
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    const w = 1 + 0.06 * Math.sin(a * 2 + 0.5) + 0.039 * Math.cos(a * 3 - 0.8);
    const px = Math.cos(a) * (rx - 0.38) * w, pz = -Math.sin(a) * (rz - 0.38) * w;
    if (px > rx * 0.75 && Math.abs(pz - 1.5) < 3.6) continue;
    bollards.push({ x: px, y: 1.15, z: pz });
    if (i % 5 === 0) cityGroup.add(buildParkLamp(px * 0.96, 0.96, pz * 0.96, mats, lampLightMaterials));
  }
  buildInstancedBollards(cityGroup, bollards, mats.limestone);

  const parkGeo = new THREE.ExtrudeGeometry(makeRhineBankShape(rx * 0.46, rz * 0.82, 0.09), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.18, bevelSegments: 1 });
  parkGeo.rotateX(-Math.PI / 2);
  const park = new THREE.Mesh(parkGeo, mats.grass); park.position.set(rx * 0.36, 0.94, 0); park.receiveShadow = true; cityGroup.add(park);
  return park;
}

function buildShapedLake({ x, z, rx, rz, y = 0.98, label, meta, hasBridge = false }) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const mk = (ex) => {
    const s = new THREE.Shape();
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2, w = 1 + 0.09 * Math.sin(a * 3) + 0.04 * Math.cos(a * 5);
      if (i === 0) s.moveTo(Math.cos(a) * (rx + ex) * w, Math.sin(a) * (rz + ex) * w);
      else s.lineTo(Math.cos(a) * (rx + ex) * w, Math.sin(a) * (rz + ex) * w);
    }
    return s;
  };
  const rimGeo = new THREE.ExtrudeGeometry(mk(0.45), { depth: 0.12, bevelEnabled: false }); rimGeo.rotateX(-Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, mats.limestone); rim.position.y = -0.02; rim.receiveShadow = true; g.add(rim);
  const wGeo = new THREE.ShapeGeometry(mk(0), 16); wGeo.rotateX(-Math.PI / 2);
  const wMat = new THREE.MeshStandardMaterial({ color: 0x224b78, roughness: 0.14, metalness: 0.65, emissive: 0x102844, emissiveIntensity: 0.32 });
  const water = new THREE.Mesh(wGeo, wMat); water.position.y = 0.12; g.add(water); lakeWaterMeshes.push(water);
  const mist = new THREE.Mesh(wGeo, new THREE.MeshBasicMaterial({ color: 0xc2d8fa, transparent: true, opacity: 0.1, depthWrite: false }));
  mist.position.y = 0.34; mist.scale.set(0.84, 1, 0.84); g.add(mist); lakeMistMeshes.push({ obj: mist, baseY: 0.34, phase: x + z });
  if (hasBridge) {
    const sp = rx * 1.9;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-sp * 0.5, 0.14, 0), new THREE.Vector3(-sp * 0.22, 0.72, 0),
      new THREE.Vector3(0, 0.96, 0), new THREE.Vector3(sp * 0.22, 0.72, 0), new THREE.Vector3(sp * 0.5, 0.14, 0),
    ]);
    const dk = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.24, 6, false), mats.limestone);
    dk.scale.set(1, 0.45, 2.2); dk.rotation.y = Math.PI * 0.2; dk.castShadow = true; g.add(dk);
  }
  cityGroup.add(g);
  if (meta) registerInteractive(g, meta);
  if (label && meta) addLabelPin(new THREE.Vector3(x, y + 1.5, z), label.text, label.badge, meta, 'is-lake');
}

// ---------------------------------------------------------------------------
// Data-Driven Scene Modes (Cologne Altstadt / 1-to-1 Spires / Calendar)
// ---------------------------------------------------------------------------
const buildCtx = () => ({ mats, tex, nightGlowMaterials, beaconMeshes, lampLightMaterials, animatedTrains });

function towerStyleFor(idx, count, repos, dateStr) {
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
    const map = { '2026-08-30': 'Kölner Dom Cathedral', '2026-07-03': 'St. Martin Belfry', '2026-07-22': 'Verdigris Abbey', '2026-11-20': 'Rathaus Clocktower', '2026-07-13': 'Altstadt Gable House', '2024-04-14': 'Rhine Founding Chapel' };
    if (map[dateStr]) return map[dateStr];
  }
  if (repos.length === 1) return repos[0].name.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) + (count >= 5 ? ' Cathedral' : ' Spire');
  return idx === 0 ? 'Kölner Dom Cathedral' : `Spire of ${fmtDate(dateStr)}`;
}

function buildCologneCity() {
  const contribs = getFilteredContributions(state.data, state.year);
  const active = contribs.filter((c) => c.count > 0).sort((a, b) => b.count - a.count || a.date.localeCompare(b.date));
  const total = contribs.reduce((s, c) => s + c.count, 0);
  const stretches = findQuietStretches(contribs);
  const rng = mulberry32(hashStr(state.data.user.login + state.year + 'cologne-v2'));
  const ctx = buildCtx();

  const rx = active.length > 35 ? 36 : 31, rz = active.length > 35 ? 23 : 19;
  const parkTurf = buildRoundedIsland(rx, rz);

  // Miniature Rhenish townhouses flanking Kölner Dom
  [[-20.5, 10.2, 0.2], [-14.8, 11.4, -0.15], [-4.8, 10.6, 0.12], [-21.5, -9.5, 0.08], [-5.5, -10.5, -0.18]].forEach(([x, z, rot], i) => {
    cityGroup.add(buildTownhouse(x, z, rot, 1.9 + (i % 3) * 0.55, mats, i % 2 === 0));
  });

  // Soft shoreline river mist
  const rmMat = new THREE.SpriteMaterial({ map: tex.riverMist, transparent: true, opacity: 0.12, depthWrite: false });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, sp = new THREE.Sprite(rmMat);
    sp.position.set(Math.cos(a) * (rx + 4.5), 1.05 + (i % 3) * 0.45, Math.sin(a) * (rz + 4.5));
    sp.scale.set(22, 5.5, 1); cityGroup.add(sp);
  }

  // Lakes mapped to quiet stretches
  const lakeSpecs = [
    { x: 10.5, z: -5.2, rx: 5.4, rz: 3.8, hasBridge: true, title: 'Aachener Weiher' },
    { x: 12.2, z: 6.2, rx: 4.3, rz: 2.8, hasBridge: false, title: 'Flora Pond' },
    { x: 3.2, z: -7.8, rx: 2.8, rz: 2.0, hasBridge: false, title: 'Decksteiner Weiher' },
  ];
  lakeSpecs.forEach((s, i) => {
    const st = stretches[i];
    const meta = {
      type: 'lake', badge: 'LAKE · QUIET STRETCH', title: s.title,
      meta: st ? `${fmtDate(st.start)} – ${fmtDate(st.end)} · ${st.days} calm days` : '0 public commits',
      body: st ? `Calm sapphire waters reflecting a ${st.days}-day quiet stretch between builds.` : 'Still waters along the Rhine.',
      tags: st ? [`${st.days} days`, '0 public commits'] : ['Waterway'],
    };
    buildShapedLake({ ...s, meta, label: i < 2 ? { text: s.title, badge: st ? `${st.days}d` : 'lake' } : null });
  });

  // GPU-instanced Rheinpark forest!
  const avoidLake = (tx, tz) => lakeSpecs.some((s) => Math.hypot((tx - s.x) / (s.rx + 1.5), (tz - s.z) / (s.rz + 1.5)) < 1);
  const forestTransforms = [];
  for (let i = 0; i < 260 && forestTransforms.length < 64; i++) {
    const a = rng() * Math.PI * 2, rad = Math.sqrt(rng());
    const tx = rx * 0.36 + Math.cos(a) * rx * 0.4 * rad, tz = Math.sin(a) * rz * 0.72 * rad;
    if (!avoidLake(tx, tz)) forestTransforms.push({ x: tx, y: 1.0, z: tz, scale: 0.85 + rng() * 0.48 });
  }
  buildInstancedForest(cityGroup, forestTransforms, mats, rng);
  for (const [lx, lz] of [[3, 9], [8, 11], [15, 11], [-2, 12], [-10, 12], [-18, 11]]) {
    cityGroup.add(buildParkLamp(lx, 0.96, lz, mats, lampLightMaterials));
  }
  registerInteractive(parkTurf, {
    type: 'park', badge: 'RHEINPARK · QUIET DAYS', title: 'Rheinpark Promenade',
    meta: `${contribs.filter((c) => c.count === 0).length} quiet calendar days`,
    body: 'GPU-instanced spruce and oak groves, gas lanterns, and sapphire ponds.',
    tags: [`${forestTransforms.length} trees`],
  });

  // Commit Gothic Spires
  const maxC = Math.max(1, ...active.map((d) => d.count));
  const slots = [
    { x: -11.5, z: 0.6, w: 4.5, d: 4.5 }, { x: -2.0, z: -4.2, w: 3.4, d: 3.4 }, { x: -20.8, z: -3.2, w: 3.4, d: 3.4 },
    { x: -19.2, z: 6.2, w: 3.1, d: 3.1 }, { x: -4.8, z: 8.6, w: 2.7, d: 2.7 }, { x: -14.2, z: -9.8, w: 2.9, d: 2.9 },
    { x: -25.2, z: 4.8, w: 2.6, d: 2.6 }, { x: -25.4, z: -7.2, w: 2.6, d: 2.6 }, { x: -6.2, z: -11.2, w: 2.6, d: 2.6 },
  ];
  const placed = Math.min(active.length, 140);
  active.slice(0, placed).forEach((day, idx) => {
    const repos = findReposForDate(state.data, day.date);
    const style = towerStyleFor(idx, day.count, repos, day.date);
    let h = active.length <= 12 ? 3.8 + Math.pow(day.count / maxC, 0.85) * 19.5 : 3.0 + Math.pow(day.count / maxC, 0.78) * 19;
    if (active.length <= 12 && day.count === 1) h = style === 'sandstone' ? 3.4 : 4.6;
    const sl = idx < slots.length ? slots[idx] : { x: -27 + ((idx - slots.length) % 6) * 4.2, z: -12 + Math.floor((idx - slots.length) / 6) * 4.2, w: 2.4, d: 2.4 };
    const tower = buildGothicBuilding({ height: h, width: sl.w, depth: sl.d, style, seed: hashStr(day.date) }, ctx);
    tower.position.set(sl.x, 0.96, sl.z); cityGroup.add(tower);
    const name = landmarkNameFor(day.date, repos, idx, day.count);
    const meta = {
      type: 'tower', badge: `${style === 'deco' ? 'CATHEDRAL' : 'SPIRE'} · ${day.count} ${day.count === 1 ? 'COMMIT' : 'COMMITS'}`,
      title: name, meta: `${fmtDate(day.date)} · ${day.count} public ${day.count === 1 ? 'contribution' : 'contributions'}`,
      body: repos.length ? `Built around ${repos.map((r) => r.name).join(', ')}.` : `Contributions logged on ${fmtDate(day.date)}.`,
      tags: repos.map((r) => ({ label: r.name, url: r.html_url })),
    };
    registerInteractive(tower, meta);
    if (idx < 6) addLabelPin(new THREE.Vector3(sl.x, style === 'deco' ? h + 9.2 : style === 'chrysler' ? h + 5.8 : h + 3.6, sl.z), name, `${day.count}`, meta);
  });

  // Anchored Hohenzollern Bridge + Deutz Mainland Bank + Sleek Express Train
  buildHohenzollernBridge(cityGroup, rx - 4, rx + 19, 1.5, 2.75, ctx, rng);

  // Cohesive modern illuminated Rhine River Cruisers (replaces anachronistic galleons!)
  buildRhineCruiser(cityGroup, animatedBoats, rx + 6, rz + 10, 0.55, 0.058, 1.08);
  buildRhineCruiser(cityGroup, animatedBoats, rx + 12, rz + 15, 2.45, -0.048, 0.92);

  // Subtle flock of 6 smaller, higher curved-wing birds so Kölner Dom & Moon stay focal
  addBirds();
  updateStatsUI({ commits: total, towers: placed, towersLabel: 'Spires', parks: 6, lakes: lakeSpecs.length, legendTower: 'Active commit days' });
}

function buildIndividualCity() {
  const contribs = getFilteredContributions(state.data, state.year);
  const active = contribs.filter((c) => c.count > 0).sort((a, b) => a.date.localeCompare(b.date));
  const total = contribs.reduce((s, c) => s + c.count, 0);
  const stretches = findQuietStretches(contribs);
  const rng = mulberry32(hashStr(state.data.user.login + state.year + 'ind-v2'));
  const ctx = buildCtx();
  const units = [];
  for (const d of active) {
    const repos = findReposForDate(state.data, d.date);
    for (let k = 0; k < d.count && units.length < 400; k++) units.push({ date: d.date, totalOnDay: d.count, indexOnDay: k + 1, repos });
  }
  buildRoundedIsland(32, 20);
  const st0 = stretches[0];
  buildShapedLake({
    x: 13, z: -2, rx: 5.8, rz: 4.5, hasBridge: true, label: { text: 'Aachener Weiher', badge: `${units.length} spires` },
    meta: { type: 'lake', badge: 'LAKE · QUIET STRETCH', title: 'Aachener Weiher', meta: st0 ? `${fmtDate(st0.start)} – ${fmtDate(st0.end)} · ${st0.days} days` : '0 commits', body: 'Every spire stands for 1 individual commit.', tags: [`${units.length} spires`] },
  });
  const trs = [];
  for (let i = 0; i < 42; i++) {
    const tx = 6 + rng() * 16, tz = -12 + rng() * 24;
    if (Math.hypot((tx - 13) / 7, (tz + 2) / 5.8) >= 1) trs.push({ x: tx, y: 1.0, z: tz, scale: 0.8 + rng() * 0.4 });
  }
  buildInstancedForest(cityGroup, trs, mats, rng);
  const cols = Math.max(4, Math.ceil(Math.sqrt(Math.max(1, units.length) * 1.25)));
  const rows = Math.max(3, Math.ceil(Math.max(1, units.length) / cols));
  const styles = ['deco', 'chrysler', 'emerald', 'copper', 'glass', 'brick', 'sandstone'];
  units.forEach((u, i) => {
    const t = buildGothicBuilding({ height: 4.4 + u.totalOnDay * 0.7 + rng() * 3.8, width: 2.3, depth: 2.3, style: styles[(i + 1) % styles.length], seed: i + 3 }, ctx);
    t.position.set(-22 + (i % cols) * 4.3, 0.96, -((rows - 1) * 4.3) / 2 + Math.floor(i / cols) * 4.3);
    cityGroup.add(t);
    registerInteractive(t, { type: 'tower', badge: `COMMIT #${i + 1} OF ${total}`, title: `Spire #${i + 1}`, meta: `${fmtDate(u.date)} · ${u.indexOnDay}/${u.totalOnDay}`, body: u.repos.length ? `Repo: ${u.repos.map((r) => r.name).join(', ')}` : 'Public commit.', tags: u.repos.map((r) => ({ label: r.name, url: r.html_url })) });
  });
  addBirds();
  updateStatsUI({ commits: total, towers: units.length, towersLabel: 'Spires', parks: 1, lakes: 1, legendTower: '1 spire per commit' });
}

function buildCalendarCity() {
  const yr = state.year === 'all' ? getYears(state.data)[0] : state.year;
  const contribs = (state.data.contributions || []).filter((c) => c.date.startsWith(yr)).sort((a, b) => a.date.localeCompare(b.date));
  const total = contribs.reduce((s, c) => s + c.count, 0), maxC = Math.max(1, ...contribs.map((c) => c.count));
  const rng = mulberry32(hashStr(state.data.user.login + yr + 'cal-v2'));
  const ctx = buildCtx();
  const cell = 1.65, weeks = Math.ceil(contribs.length / 7) || 53;
  const base = new THREE.Mesh(new THREE.BoxGeometry(weeks * cell + 5, 2.2, 7 * cell + 5), mats.embankment);
  base.position.y = -0.5; base.receiveShadow = true; cityGroup.add(base);
  const lm = new THREE.MeshStandardMaterial({ color: 0x224b78, roughness: 0.14, metalness: 0.62, emissive: 0x102844, emissiveIntensity: 0.3 });
  const aIdx = contribs.map((c, i) => (c.count > 0 ? i : -1)).filter((i) => i >= 0);
  const trs = [];
  let towers = 0, parks = 0, lakes = 0;
  const parkTileGeo = new THREE.BoxGeometry(1.52, 0.08, 1.52);
  const lakeTileGeo = new THREE.BoxGeometry(1.58, 0.06, 1.58);
  contribs.forEach((day, i) => {
    const w = Math.floor(i / 7), d = i % 7, x = -((weeks - 1) * cell) / 2 + w * cell, z = -3 * cell + d * cell;
    if (day.count > 0) {
      towers++;
      const t = buildGothicBuilding({ height: 3.0 + (day.count / maxC) * 18.5, width: 1.28, depth: 1.28, style: day.count === maxC ? 'deco' : day.count >= 3 ? 'emerald' : 'chrysler', seed: hashStr(day.date) }, ctx);
      t.position.set(x, 0.7, z); cityGroup.add(t);
      const repos = findReposForDate(state.data, day.date);
      registerInteractive(t, { type: 'tower', badge: `${day.count} COMMITS`, title: fmtDate(day.date), meta: `Week ${w + 1} · ${day.count} public commits`, body: repos.length ? `Repos: ${repos.map((r) => r.name).join(', ')}` : `Active day in ${yr}.`, tags: repos.map((r) => ({ label: r.name, url: r.html_url })) });
    } else {
      let nearest = 999; for (const ai of aIdx) nearest = Math.min(nearest, Math.abs(i - ai));
      if (aIdx.length === 0 ? (w + d) % 3 !== 0 : nearest <= 24 || d === 0 || d === 6) {
        parks++; const tile = new THREE.Mesh(parkTileGeo, mats.grass); tile.position.set(x, 0.66, z); cityGroup.add(tile);
        if (rng() < 0.55) trs.push({ x, y: 0.7, z, scale: 0.5 + rng() * 0.22 });
      } else {
        lakes++; const wt = new THREE.Mesh(lakeTileGeo, lm); wt.position.set(x, 0.63, z); cityGroup.add(wt); lakeWaterMeshes.push(wt);
      }
    }
  });
  buildInstancedForest(cityGroup, trs, mats, rng);
  addBirds();
  updateStatsUI({ commits: total, towers, towersLabel: 'Spire Days', parks, lakes, legendTower: `${yr} calendar` });
}

function rebuildCity() {
  clearCity();
  if (state.mode === 'manhattan') buildCologneCity();
  else if (state.mode === 'individual') buildIndividualCity();
  else buildCalendarCity();
  applyAtmosphere(state.time);
  setCameraPreset('aerial', true);
}

// ---------------------------------------------------------------------------
// Atmosphere Themes
// ---------------------------------------------------------------------------
function applyAtmosphere(mode) {
  state.time = mode;
  document.body.className = `theme-${mode}`;
  rhineWater.setMood(mode);
  if (mode === 'day') {
    skyMat.uniforms.uTop.value.set(0x4a6fa8); skyMat.uniforms.uMid.value.set(0x8aa8d1); skyMat.uniforms.uHorizon.value.set(0xc9d7e8); skyMat.uniforms.uGlow.value.set(0xece2d2);
    scene.fog.color.set(0xc4d0e0); scene.fog.density = 0.004;
    hemiLight.color.set(0xffffff); hemiLight.groundColor.set(0x6b707c); hemiLight.intensity = 1.25;
    keyLight.color.set(0xfff5e4); keyLight.intensity = 2.0; warmBounce.intensity = 0.55;
    haloMesh.visible = false; starMat.opacity = 0; milkyWayMat.opacity = 0; renderer.toneMappingExposure = 1.08;
    nightGlowMaterials.forEach((m) => (m.emissiveIntensity = 0.16));
    if (mountainMats[0]) mountainMats[0].color.set(0xc6d4e8);
    if (mountainMats[1]) mountainMats[1].color.set(0xe4edf7);
    if (mountainMats[2]) mountainMats[2].color.set(0xeaf1fa);
  } else if (mode === 'golden') {
    skyMat.uniforms.uTop.value.set(0x281938); skyMat.uniforms.uMid.value.set(0x6e324a); skyMat.uniforms.uHorizon.value.set(0xc46752); skyMat.uniforms.uGlow.value.set(0xf5b173);
    scene.fog.color.set(0x693a4a); scene.fog.density = 0.0046;
    hemiLight.color.set(0xffbfa0); hemiLight.groundColor.set(0x382633); hemiLight.intensity = 1.05;
    keyLight.color.set(0xffd09c); keyLight.intensity = 1.95; warmBounce.color.set(0xff9e66); warmBounce.intensity = 1.1;
    haloMesh.visible = true; starMat.opacity = 0.25; milkyWayMat.opacity = 0.26; renderer.toneMappingExposure = 1.18;
    nightGlowMaterials.forEach((m) => (m.emissiveIntensity = 0.5));
    if (mountainMats[0]) mountainMats[0].color.set(0xc99ab0);
    if (mountainMats[1]) mountainMats[1].color.set(0xe2b6c2);
    if (mountainMats[2]) mountainMats[2].color.set(0xd99fa6);
  } else {
    skyMat.uniforms.uTop.value.set(0x0c1630); skyMat.uniforms.uMid.value.set(0x1f3360); skyMat.uniforms.uHorizon.value.set(0x524c6e); skyMat.uniforms.uGlow.value.set(0xc98a6b);
    scene.fog.color.set(0x1d2848); scene.fog.density = 0.0044;
    hemiLight.color.set(0x6c88bd); hemiLight.groundColor.set(0x222030); hemiLight.intensity = 0.94;
    keyLight.color.set(0xc8daf7); keyLight.intensity = 1.52; warmBounce.color.set(0xd9b384); warmBounce.intensity = 0.7;
    haloMesh.visible = true; starMat.opacity = 0.92; milkyWayMat.opacity = 0.72; renderer.toneMappingExposure = 1.24;
    nightGlowMaterials.forEach((m) => (m.emissiveIntensity = 0.58));
    if (mountainMats[0]) mountainMats[0].color.set(0xd5e2f7);
    if (mountainMats[1]) mountainMats[1].color.set(0xeef3ff);
    if (mountainMats[2]) mountainMats[2].color.set(0xc7d6f2);
  }
}

// ---------------------------------------------------------------------------
// UI Helpers, Live Sync & Controls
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
  document.title = `City of Commits — ${u.login}`;
  const peak = getFilteredContributions(state.data, state.year).reduce((b, c) => (c.count > b.count ? c : b), { count: 0, date: '' });
  document.getElementById('data-note').textContent = peak.count > 0 ? `Live public commits · Peak: ${peak.count} (${fmtDate(peak.date)})` : `Live public commits · 0 in ${state.year}`;
}

function rebuildYearButtons() {
  const wrap = document.getElementById('year-toggle'); wrap.innerHTML = '';
  const options = ['all', ...getYears(state.data).slice(0, 3)];
  if (!options.includes(state.year)) state.year = 'all';
  for (const opt of options) {
    const btn = document.createElement('button');
    btn.dataset.year = opt; btn.textContent = opt === 'all' ? 'All' : opt;
    if (opt === state.year) btn.classList.add('active');
    btn.addEventListener('click', () => { state.year = opt; wrap.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn)); rebuildCity(); });
    wrap.appendChild(btn);
  }
}

function selectItem(meta) {
  state.selected = meta;
  if (!meta) return inspectorCard.classList.add('hidden');
  const b = document.getElementById('inspector-badge');
  b.textContent = meta.badge; b.className = `inspector-badge ${meta.type === 'park' ? 'park' : meta.type === 'lake' ? 'lake' : ''}`;
  document.getElementById('inspector-title').textContent = meta.title;
  document.getElementById('inspector-meta').textContent = meta.meta;
  document.getElementById('inspector-body').textContent = meta.body;
  const tagsEl = document.getElementById('inspector-tags'); tagsEl.innerHTML = '';
  for (const t of meta.tags || []) {
    const el = typeof t === 'string' ? document.createElement('span') : document.createElement('a');
    el.textContent = typeof t === 'string' ? t : t.label;
    if (typeof t !== 'string') { el.href = t.url; el.target = '_blank'; el.rel = 'noopener'; }
    tagsEl.appendChild(el);
  }
  inspectorCard.classList.remove('hidden');
}

function showToast(msg, ms = 3000) {
  toastEl.textContent = msg; toastEl.classList.remove('hidden');
  clearTimeout(showToast._t); showToast._t = setTimeout(() => toastEl.classList.add('hidden'), ms);
}

async function loadUser(username, silent = false) {
  const clean = username.trim().replace(/^@/, ''); if (!clean) return;
  const btn = document.getElementById('load-btn');
  if (!silent) { btn.disabled = true; btn.textContent = '…'; }
  try {
    const prevSum = (state.data.contributions || []).reduce((s, c) => s + (c.count || 0), 0);
    const prevRepos = (state.data.repos || []).length;
    const nextData = await fetchGitHubProfile(clean);
    const nextSum = nextData.contributions.reduce((s, c) => s + (c.count || 0), 0);
    if (silent && clean.toLowerCase() === state.data.user.login.toLowerCase() && nextSum === prevSum && nextData.repos.length === prevRepos) return;
    state.data = nextData; if (!silent) state.year = 'all';
    rebuildYearButtons(); rebuildCity();
    showToast(silent ? `Synced live: ${nextSum} commits for @${nextData.user.login}` : `Built Cologne spires for @${nextData.user.login}`);
  } catch (err) {
    if (!silent) showToast(err.message || 'Unable to load GitHub profile');
  } finally {
    if (!silent) { btn.disabled = false; btn.textContent = 'Load'; }
  }
}

// Raycasting
const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };
canvas.addEventListener('pointerdown', (e) => { downPos = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1; pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactiveTargets, true);
  if (hits.length && hits[0].object.userData.meta) {
    const m = hits[0].object.userData.meta;
    tooltipEl.textContent = `${m.title} — ${m.meta}`;
    tooltipEl.style.left = `${e.clientX}px`; tooltipEl.style.top = `${e.clientY}px`;
    tooltipEl.classList.remove('hidden'); canvas.style.cursor = 'pointer';
  } else { tooltipEl.classList.add('hidden'); canvas.style.cursor = 'grab'; }
});
canvas.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1; pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactiveTargets, true);
  selectItem(hits.length && hits[0].object.userData.meta ? hits[0].object.userData.meta : null);
});

// UI Wiring
document.querySelectorAll('#mode-toggle button').forEach((b) => b.addEventListener('click', () => {
  state.mode = b.dataset.mode;
  document.querySelectorAll('#mode-toggle button').forEach((x) => x.classList.toggle('active', x === b));
  requestAnimationFrame(() => rebuildCity());
}));
document.querySelectorAll('#time-toggle button').forEach((b) => b.addEventListener('click', () => {
  applyAtmosphere(b.dataset.time);
  document.querySelectorAll('#time-toggle button').forEach((x) => x.classList.toggle('active', x === b));
}));
document.querySelectorAll('.camera-bar button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.camera-bar button').forEach((x) => x.classList.toggle('active', x === b));
  setCameraPreset(b.dataset.cam);
}));
document.getElementById('btn-labels').addEventListener('click', (e) => {
  state.showLabels = !state.showLabels;
  e.currentTarget.classList.toggle('active', state.showLabels);
  labelsLayer.style.display = state.showLabels ? 'block' : 'none';
});
document.getElementById('btn-orbit').addEventListener('click', (e) => {
  state.autoOrbit = !state.autoOrbit; controls.autoRotate = state.autoOrbit;
  e.currentTarget.classList.toggle('active', state.autoOrbit);
});
document.getElementById('btn-shot').addEventListener('click', () => {
  renderFrame(clock.elapsedTime, true);
  const a = document.createElement('a'); a.download = `city-of-commits-${state.data.user.login}.png`;
  a.href = renderer.domElement.toDataURL('image/png'); a.click();
  showToast('Snapshot saved');
});
document.getElementById('username-form').addEventListener('submit', (e) => {
  e.preventDefault(); loadUser(document.getElementById('username-input').value);
});

const musicBtn = document.getElementById('btn-music'), musicLabel = document.getElementById('music-btn-label');
const musicQuick = document.getElementById('btn-music-quick'), musicQuickLabel = document.getElementById('music-quick-label');
const drawerBtn = document.getElementById('btn-drawer'), drawer = document.getElementById('controls-drawer');
const syncMusic = (p) => {
  musicBtn.classList.toggle('playing', p); musicLabel.textContent = p ? 'Playing' : 'Play Music';
  musicQuick?.classList.toggle('playing', p); if (musicQuickLabel) musicQuickLabel.textContent = p ? 'Playing' : 'Music';
};
musicBtn.addEventListener('click', async () => syncMusic(await music.toggle()));
musicQuick?.addEventListener('click', async () => syncMusic(await music.toggle()));
document.getElementById('btn-birds')?.addEventListener('click', (e) => {
  const next = !music.birdsEnabled;
  music.setBirdsEnabled(next);
  e.currentTarget.classList.toggle('active', next);
  showToast(next ? 'Evening birds on' : 'Birds muted', 1800);
});
const setDrawerOpen = (open) => {
  if (!drawer || !drawerBtn) return;
  drawer.classList.toggle('is-collapsed', !open);
  drawerBtn.classList.toggle('active', open);
  drawerBtn.setAttribute('aria-expanded', String(open));
};
drawerBtn?.addEventListener('click', () => {
  setDrawerOpen(drawer.classList.contains('is-collapsed'));
});
document.addEventListener('pointerdown', (e) => {
  if (!drawer || drawer.classList.contains('is-collapsed')) return;
  if (drawer.contains(e.target) || drawerBtn?.contains(e.target)) return;
  setDrawerOpen(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && drawer && !drawer.classList.contains('is-collapsed')) setDrawerOpen(false);
});
document.querySelectorAll('#music-mood-toggle button').forEach((b) => b.addEventListener('click', async () => {
  document.querySelectorAll('#music-mood-toggle button').forEach((x) => x.classList.toggle('active', x === b));
  music.setMood(b.dataset.mood);
  if (!music.isPlaying) { await music.start(); syncMusic(true); }
}));
document.getElementById('music-volume').addEventListener('input', (e) => music.setVolume(Number(e.target.value) / 100));

// ---------------------------------------------------------------------------
// Zero-Dependency Selective Subtle Bloom Pass (half-res separable Gaussian!)
// ---------------------------------------------------------------------------
function createSelectiveBloom() {
  const mkRT = (w, h) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat,
  });
  const pr = renderer.getPixelRatio();
  const rw = Math.floor(window.innerWidth * pr), rh = Math.floor(window.innerHeight * pr);
  let sceneRT = mkRT(rw, rh);
  let bloomA = mkRT(Math.floor(rw * 0.5), Math.floor(rh * 0.5));
  let bloomB = mkRT(Math.floor(rw * 0.5), Math.floor(rh * 0.5));

  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const vShader = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  const extractMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uThreshold: { value: 0.78 }, uKnee: { value: 0.22 } },
    vertexShader: vShader,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uThreshold; uniform float uKnee; varying vec2 vUv;
      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float soft = clamp(lum - uThreshold + uKnee, 0.0, 2.0 * uKnee);
        soft = soft * soft / max(4.0 * uKnee, 0.0001);
        float contrib = max(soft, lum - uThreshold) / max(lum, 0.0001);
        gl_FragColor = vec4(col * clamp(contrib, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false, depthWrite: false,
  });

  const blurMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uRes: { value: new THREE.Vector2(bloomA.width, bloomA.height) } },
    vertexShader: vShader,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec2 uDir; uniform vec2 uRes; varying vec2 vUv;
      void main() {
        vec2 step = uDir / uRes;
        vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
        sum += texture2D(tDiffuse, vUv + step * 1.3846).rgb * 0.316216;
        sum += texture2D(tDiffuse, vUv - step * 1.3846).rgb * 0.316216;
        sum += texture2D(tDiffuse, vUv + step * 3.2308).rgb * 0.070270;
        sum += texture2D(tDiffuse, vUv - step * 3.2308).rgb * 0.070270;
        gl_FragColor = vec4(sum, 1.0);
      }
    `,
    depthTest: false, depthWrite: false,
  });

  const compositeMat = new THREE.ShaderMaterial({
    uniforms: { tScene: { value: null }, tBloom: { value: null }, uStrength: { value: 0.18 } },
    vertexShader: vShader,
    fragmentShader: `
      uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uStrength; varying vec2 vUv;
      void main() {
        vec3 base = texture2D(tScene, vUv).rgb;
        vec3 bloom = texture2D(tBloom, vUv).rgb;
        gl_FragColor = vec4(base + bloom * uStrength, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    depthTest: false, depthWrite: false,
  });

  const quad = new THREE.Mesh(quadGeo, extractMat);
  postScene.add(quad);

  return {
    render() {
      renderer.setRenderTarget(sceneRT);
      renderer.clear();
      renderer.render(scene, camera);

      quad.material = extractMat;
      extractMat.uniforms.tDiffuse.value = sceneRT.texture;
      renderer.setRenderTarget(bloomA);
      renderer.render(postScene, postCam);

      quad.material = blurMat;
      for (let i = 0; i < 2; i++) {
        blurMat.uniforms.tDiffuse.value = bloomA.texture;
        blurMat.uniforms.uDir.value.set(1.0 + i * 0.7, 0);
        renderer.setRenderTarget(bloomB);
        renderer.render(postScene, postCam);

        blurMat.uniforms.tDiffuse.value = bloomB.texture;
        blurMat.uniforms.uDir.value.set(0, 1.0 + i * 0.7);
        renderer.setRenderTarget(bloomA);
        renderer.render(postScene, postCam);
      }

      quad.material = compositeMat;
      compositeMat.uniforms.tScene.value = sceneRT.texture;
      compositeMat.uniforms.tBloom.value = bloomA.texture;
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    },
    resize() {
      const p = renderer.getPixelRatio();
      const nw = Math.max(1, Math.floor(window.innerWidth * p));
      const nh = Math.max(1, Math.floor(window.innerHeight * p));
      sceneRT.setSize(nw, nh);
      bloomA.setSize(Math.max(1, Math.floor(nw * 0.5)), Math.max(1, Math.floor(nh * 0.5)));
      bloomB.setSize(Math.max(1, Math.floor(nw * 0.5)), Math.max(1, Math.floor(nh * 0.5)));
      blurMat.uniforms.uRes.value.set(bloomA.width, bloomA.height);
    },
  };
}

const bloom = createSelectiveBloom();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  bloom.resize();
});

// ---------------------------------------------------------------------------
// Main Animation Loop (Adaptive Planar Water Reflection + Selective Bloom!)
// ---------------------------------------------------------------------------
const clock = new THREE.Clock(), projVec = new THREE.Vector3();
let frameCount = 0, avgDt = 0.016;

function renderFrame(t, forceReflection = false) {
  const skipStep = rhineWater.isMobile || avgDt > 0.045 ? 3 : avgDt > 0.03 ? 2 : 1;
  if (forceReflection || frameCount % skipStep === 0) {
    rhineWater.renderReflection(renderer, scene, camera, t);
  } else {
    rhineWater.updateTime(t);
  }
  bloom.render();
}

function animate() {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05), t = clock.elapsedTime;
  avgDt = avgDt * 0.92 + Math.min(rawDt, 0.15) * 0.08;
  frameCount++;

  if (camTween) {
    camTween.t = Math.min(1, camTween.t + dt * 1.35);
    const e = 1 - Math.pow(1 - camTween.t, 3);
    camera.position.lerpVectors(camTween.startPos, camTween.endPos, e);
    controls.target.lerpVectors(camTween.startTarget, camTween.endTarget, e);
    if (camTween.t >= 1) camTween = null;
  }

  haloMesh.lookAt(camera.position);
  for (const lm of lakeMistMeshes) { lm.obj.position.y = lm.baseY + Math.sin(t * 0.7 + lm.phase) * 0.08; lm.obj.material.opacity = 0.08 + Math.sin(t * 0.55 + lm.phase) * 0.03; }
  const blink = Math.sin(t * 3.2) > 0.25;
  for (const b of beaconMeshes) b.visible = blink;
  for (const tr of animatedTrains) { tr.obj.position.x += tr.speed * dt; if (tr.obj.position.x > tr.maxX) tr.obj.position.x = tr.minX; }
  for (const b of animatedBoats) {
    const a = t * b.speed + b.phase;
    b.obj.position.set(Math.cos(a) * b.rx, 0.04 + Math.sin(t * 1.9 + b.phase) * 0.03, Math.sin(a) * b.rz);
    b.obj.rotation.y = Math.atan2(-Math.sin(a) * b.rx * Math.sign(b.speed), Math.cos(a) * b.rz * Math.sign(b.speed));
  }
  for (const b of animatedWhiteBirds) {
    const a = t * b.speed + b.phase;
    b.obj.position.set(b.cx + Math.cos(a) * b.rx, b.cy + Math.sin(t * 1.1 + b.phase) * 1.5, b.cz + Math.sin(a) * b.rz);
    b.obj.rotation.y = Math.atan2(-Math.sin(a) * b.rx, Math.cos(a) * b.rz);
    const w1 = Math.sin(t * 3.8 + b.phase * 2.1) * 0.34, w2 = Math.sin(t * 3.8 + b.phase * 2.1 - 0.85) * 0.32;
    b.lInner.rotation.z = -w1; b.rInner.rotation.z = w1; b.lOuter.rotation.z = -w2; b.rOuter.rotation.z = w2;
  }

  controls.update();
  renderFrame(t);

  if (state.showLabels) {
    const w = window.innerWidth, h = window.innerHeight;
    for (const p of landmarkPins) {
      projVec.copy(p.pos).project(camera);
      const sx = (projVec.x * 0.5 + 0.5) * w, sy = (-projVec.y * 0.5 + 0.5) * h;
      const ok = projVec.z <= 1 && projVec.z >= -1 && sx > 60 && sx < w - 60 && sy > 50 && sy < h - 40;
      p.el.style.left = `${sx}px`; p.el.style.top = `${sy}px`;
      p.el.style.opacity = ok ? '1' : '0'; p.el.style.pointerEvents = ok ? 'auto' : 'none';
    }
  }
}

rebuildYearButtons();
rebuildCity();
animate();
loadUser(state.data.user.login, true);
