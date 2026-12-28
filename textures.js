import * as THREE from 'three';
import { mulberry32 } from './github.js';

// Shared PBR stone, slate, iron, cobble & foliage materials
export function createSharedMaterials(tex) {
  return {
    limestone: new THREE.MeshStandardMaterial({ color: 0x626370, roughness: 0.78, metalness: 0.14 }),
    warmSandstone: new THREE.MeshStandardMaterial({ color: 0x4b4a56, roughness: 0.82, metalness: 0.12 }),
    darkSlate: new THREE.MeshStandardMaterial({ color: 0x1e2432, roughness: 0.48, metalness: 0.38 }),
    embankment: new THREE.MeshStandardMaterial({ color: 0x3b3d4a, roughness: 0.88 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x1e232e, roughness: 0.38, metalness: 0.82 }),
    verdigris: new THREE.MeshStandardMaterial({ color: 0x335d58, roughness: 0.45, metalness: 0.5 }),
    cobble: new THREE.MeshStandardMaterial({ map: tex.cobble, color: 0x63636e, roughness: 0.84 }),
    grass: new THREE.MeshStandardMaterial({ map: tex.meadow, color: 0x41664d, roughness: 0.92 }),
    path: new THREE.MeshStandardMaterial({ color: 0x6d696d, roughness: 0.9 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x3b2c24, roughness: 0.9 }),
    aoDecal: new THREE.MeshBasicMaterial({ map: tex.aoContact, transparent: true, depthWrite: false }),
  };
}

export function createProceduralTextures() {
  return {
    cobble: makeCobbleTexture(),
    meadow: makeMeadowTexture(),
    roseGold: makeRoseWindowTexture('#d98d4a', '#fff1c9'),
    roseTeal: makeRoseWindowTexture('#4f9e95', '#e8fbf5'),
    clock: makeClockfaceTexture(),
    moon: makeMoonTexture(),
    milkyWay: makeMilkyWayTexture(),
    waterNormal: makeWaterNormalTexture(),
    starDot: makeStarDotTexture(),
    aoContact: makeAOContactTexture(),
    riverMist: makeRiverMistTexture(),
    halo: makeHaloTexture(),
  };
}

const facadeCache = new Map();
export function getFacadeMaterial(style, seed, nightGlowMaterials) {
  const key = `${style}-${seed % 4}`;
  if (facadeCache.has(key)) return facadeCache.get(key);
  const palettes = {
    deco: { wall: '#3e3f4d', rib: '#616273', windowLit: '#f0cfa0', stainedTint: '#9c7852', cols: 6, rows: 14, litChance: 0.22, stainedChance: 0.12 },
    chrysler: { wall: '#464857', rib: '#6c6f82', windowLit: '#ebd0a2', stainedTint: '#a38258', cols: 6, rows: 12, litChance: 0.24, stainedChance: 0.1 },
    emerald: { wall: '#304042', rib: '#4f6968', windowLit: '#d8e3cf', stainedTint: '#4f998c', cols: 6, rows: 13, litChance: 0.24, stainedChance: 0.14 },
    glass: { wall: '#353a4a', rib: '#565d73', windowLit: '#ebd2a6', stainedTint: '#8e7758', cols: 6, rows: 12, litChance: 0.22, stainedChance: 0.08 },
    copper: { wall: '#4a3d3c', rib: '#6f5c58', windowLit: '#f0cea0', stainedTint: '#9e6c54', cols: 5, rows: 10, litChance: 0.28, stainedChance: 0.1 },
    brick: { wall: '#502e30', rib: '#785754', windowLit: '#f2d2a2', stainedTint: '#a6714d', cols: 4, rows: 6, litChance: 0.34, stainedChance: 0.08 },
    sandstone: { wall: '#57535c', rib: '#7d7782', windowLit: '#f2d8ac', stainedTint: '#54968c', cols: 5, rows: 4, litChance: 0.34, stainedChance: 0.2 },
  };
  const cfg = palettes[style] || palettes.deco;
  const { map, emissiveMap } = makeStoneFacadeTextures({ ...cfg, seed });
  const mat = new THREE.MeshStandardMaterial({
    map, emissive: new THREE.Color(0xffffff), emissiveMap,
    emissiveIntensity: 0.56, roughness: 0.72, metalness: 0.2,
  });
  facadeCache.set(key, mat);
  nightGlowMaterials.push(mat);
  return mat;
}

function makeStoneFacadeTextures({ wall, rib, windowLit, stainedTint, cols, rows, litChance, stainedChance, seed }) {
  const w = 256, h = 512;
  const cDay = document.createElement('canvas'); cDay.width = w; cDay.height = h;
  const ctx = cDay.getContext('2d');
  const cEm = document.createElement('canvas'); cEm.width = w; cEm.height = h;
  const ectx = cEm.getContext('2d');
  const rng = mulberry32(seed);
  ctx.fillStyle = wall; ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 16) {
    const off = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < w + 16; x += 32) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,244,226,0.04)' : 'rgba(10,12,18,0.07)';
      ctx.fillRect(x + off, y, 31, 15);
    }
    ctx.fillStyle = 'rgba(12,13,20,0.34)'; ctx.fillRect(0, y, w, 1.2);
  }
  // Baked ambient occlusion darkening at building base
  const ao = ctx.createLinearGradient(0, 0, 0, h);
  ao.addColorStop(0, 'rgba(12,16,28,0.22)');
  ao.addColorStop(0.75, 'rgba(0,0,0,0)');
  ao.addColorStop(1, 'rgba(6,8,14,0.52)');
  ctx.fillStyle = ao; ctx.fillRect(0, 0, w, h);

  const cellW = w / cols, cellH = h / rows;
  ctx.fillStyle = rib;
  for (let c = 0; c <= cols; c++) ctx.fillRect(c * cellW - 2.5, 0, 5, h);

  for (let r = 0; r < rows; r++) {
    if (r > 0 && r % 3 === 0) { ctx.fillStyle = rib; ctx.fillRect(0, r * cellH - 2, w, 3.5); }
    for (let c = 0; c < cols; c++) {
      const cx = c * cellW + cellW / 2, ww = cellW * 0.48, wh = cellH * 0.66;
      const topY = r * cellH + cellH * 0.18, botY = topY + wh, archY = topY + wh * 0.34;
      const lit = rng() < litChance, stained = rng() < stainedChance;
      const lancet = (t) => {
        t.beginPath(); t.moveTo(cx - ww / 2, botY); t.lineTo(cx - ww / 2, archY);
        t.quadraticCurveTo(cx - ww / 2, topY + 2, cx, topY);
        t.quadraticCurveTo(cx + ww / 2, topY + 2, cx + ww / 2, archY);
        t.lineTo(cx + ww / 2, botY); t.closePath();
      };
      lancet(ctx); ctx.fillStyle = lit ? '#463b32' : '#121622'; ctx.fill();
      ctx.strokeStyle = 'rgba(218,200,170,0.26)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = rib; ctx.fillRect(cx - 0.9, topY + 4, 1.8, wh - 4);
      if (lit) {
        lancet(ectx); ectx.fillStyle = stained ? stainedTint : windowLit;
        ectx.globalAlpha = 0.55 + rng() * 0.35; ectx.fill(); ectx.globalAlpha = 1;
        ectx.fillStyle = '#000'; ectx.fillRect(cx - 1.1, topY + 3, 2.2, wh - 3);
      }
    }
  }
  const map = new THREE.CanvasTexture(cDay); map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const emissiveMap = new THREE.CanvasTexture(cEm); emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  return { map, emissiveMap };
}

function makeAOContactTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  g.addColorStop(0, 'rgba(4, 6, 12, 0.58)');
  g.addColorStop(0.55, 'rgba(6, 8, 16, 0.24)');
  g.addColorStop(1, 'rgba(6, 8, 16, 0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function makeStarDotTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(240,245,255,0.85)');
  g.addColorStop(0.6, 'rgba(180,205,255,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeHaloTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 14, 128, 128, 126);
  g.addColorStop(0, 'rgba(255,242,212,0.52)');
  g.addColorStop(0.4, 'rgba(164,194,245,0.18)');
  g.addColorStop(1, 'rgba(20,32,64,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function makeRiverMistTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 64, 8, 128, 64, 120);
  g.addColorStop(0, 'rgba(176,200,234,0.22)');
  g.addColorStop(0.55, 'rgba(122,148,196,0.08)');
  g.addColorStop(1, 'rgba(40,56,92,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 128);
  return new THREE.CanvasTexture(c);
}

function makeMoonTexture() {
  // Ultra-detailed 1024×1024 astrophotography Full Moon (Maria seas, Tycho rays, rim-lit craters!)
  const s = 1024, c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d'), rng = mulberry32(1969);

  // Luminous shiny pearlescent base with subtle realistic limb darkening
  const base = ctx.createRadialGradient(s * 0.44, s * 0.42, s * 0.05, s * 0.5, s * 0.5, s * 0.52);
  base.addColorStop(0.0, '#fffdf7');
  base.addColorStop(0.55, '#f0eadb');
  base.addColorStop(0.84, '#cfc9bc');
  base.addColorStop(1.0, '#8d8b89');
  ctx.fillStyle = base; ctx.fillRect(0, 0, s, s);

  // Fine regolith surface grain
  for (let i = 0; i < 6000; i++) {
    const v = rng() > 0.5 ? 'rgba(255,255,250,0.08)' : 'rgba(92,94,104,0.08)';
    ctx.fillStyle = v;
    const sz = 1 + rng() * 3.5;
    ctx.fillRect(rng() * s, rng() * s, sz, sz);
  }

  // Iconic dark basaltic Lunar Maria basins (Imbrium, Serenitatis, Tranquillitatis, Procellarum)
  const maria = [
    [0.37, 0.36, 0.16, 0.13, 0.35], [0.56, 0.34, 0.11, 0.1, -0.2],
    [0.64, 0.48, 0.12, 0.1, 0.4], [0.27, 0.5, 0.13, 0.18, -0.35],
    [0.54, 0.56, 0.09, 0.07, 0.15], [0.7, 0.34, 0.07, 0.06, 0.25],
    [0.44, 0.62, 0.11, 0.07, -0.15],
  ];
  for (const [mx, my, rx, ry, rot] of maria) {
    const g = ctx.createRadialGradient(s * mx, s * my, s * 0.01, s * mx, s * my, s * rx * 1.2);
    g.addColorStop(0.0, 'rgba(68, 72, 86, 0.56)');
    g.addColorStop(0.55, 'rgba(84, 88, 102, 0.34)');
    g.addColorStop(1.0, 'rgba(110, 112, 122, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(s * mx, s * my, s * rx, s * ry, rot, 0, Math.PI * 2); ctx.fill();
  }

  // Bright radial Tycho crater ejecta rays (southern highlands!)
  const tx = s * 0.46, ty = s * 0.78;
  ctx.save();
  ctx.globalAlpha = 0.24;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (rng() - 0.5) * 0.2;
    const len = s * (0.2 + rng() * 0.32);
    const rg = ctx.createLinearGradient(tx, ty, tx + Math.cos(a) * len, ty + Math.sin(a) * len);
    rg.addColorStop(0, 'rgba(255,253,245,0.9)');
    rg.addColorStop(1, 'rgba(255,253,245,0)');
    ctx.strokeStyle = rg;
    ctx.lineWidth = 2 + rng() * 6;
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + Math.cos(a) * len, ty + Math.sin(a) * len); ctx.stroke();
  }
  ctx.restore();

  // Multi-layered realistic shaded craters with sunlit eastern rims!
  const drawCrater = (x, y, r, strength = 1) => {
    // Inner basin shadow offset from upper-left sunlight
    const cg = ctx.createRadialGradient(x + r * 0.18, y + r * 0.18, r * 0.1, x, y, r);
    cg.addColorStop(0, `rgba(62, 64, 76, ${0.42 * strength})`);
    cg.addColorStop(0.7, `rgba(98, 100, 112, ${0.18 * strength})`);
    cg.addColorStop(1, 'rgba(110, 112, 122, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    // Sunlit outer crater rim
    ctx.strokeStyle = `rgba(255, 252, 240, ${0.48 * strength})`;
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.beginPath(); ctx.arc(x - r * 0.05, y - r * 0.05, r * 0.94, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
    // Shadowed inner crescent
    ctx.strokeStyle = `rgba(52, 54, 68, ${0.45 * strength})`;
    ctx.beginPath(); ctx.arc(x + r * 0.05, y + r * 0.05, r * 0.88, Math.PI * 0.05, Math.PI * 1.1); ctx.stroke();
  };

  drawCrater(tx, ty, 24, 1.35); // Tycho
  drawCrater(s * 0.34, s * 0.48, 22, 1.15); // Copernicus
  drawCrater(s * 0.25, s * 0.46, 15, 0.95); // Kepler
  for (let i = 0; i < 160; i++) {
    drawCrater(rng() * s, rng() * s, 3 + rng() * 19, 0.45 + rng() * 0.55);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMilkyWayTexture() {
  const w = 1536, h = 768, c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'), rng = mulberry32(9001);
  for (let i = 0; i < 160; i++) {
    const px = rng() * w, spineY = h * 0.5 + Math.sin((px / w) * Math.PI * 2) * 38;
    const py = spineY + ((rng() + rng()) / 2 - 0.5) * h * 0.3, rad = 36 + rng() * 115;
    const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
    const pick = rng();
    if (pick < 0.26) { g.addColorStop(0, 'rgba(218,186,152,0.14)'); g.addColorStop(0.55, 'rgba(130,114,148,0.06)'); }
    else if (pick < 0.65) { g.addColorStop(0, 'rgba(118,142,206,0.13)'); g.addColorStop(0.6, 'rgba(54,72,132,0.05)'); }
    else { g.addColorStop(0, 'rgba(156,132,188,0.1)'); g.addColorStop(0.6, 'rgba(48,44,88,0.04)'); }
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath();
    ctx.ellipse(px, py, rad * (1.2 + rng() * 0.6), rad * (0.65 + rng() * 0.35), (rng() - 0.5) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save(); ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 65; i++) {
    const dx = rng() * w, dy = h * 0.5 + Math.sin((dx / w) * Math.PI * 2) * 38 + (rng() - 0.5) * 42;
    const dr = 18 + rng() * 44, dg = ctx.createRadialGradient(dx, dy, 2, dx, dy, dr);
    dg.addColorStop(0, 'rgba(0,0,0,0.58)'); dg.addColorStop(0.6, 'rgba(0,0,0,0.22)'); dg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = dg; ctx.beginPath(); ctx.ellipse(dx, dy, dr * 1.8, dr * 0.72, (rng() - 0.5) * 0.9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < 7200; i++) {
    const sx = rng() * w, sy = h * 0.5 + Math.sin((sx / w) * Math.PI * 2) * 38 + ((rng() + rng() + rng()) / 3 - 0.5) * h * 0.62;
    const sz = rng() < 0.96 ? 0.5 : 0.95, alpha = 0.2 + rng() * 0.72, p = rng();
    ctx.fillStyle = p < 0.25 ? `rgba(182,212,255,${alpha})` : p < 0.8 ? `rgba(255,250,240,${alpha})` : `rgba(248,214,168,${alpha})`;
    ctx.fillRect(sx, sy, sz, sz);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWaterNormalTexture() {
  const sz = 256, c = document.createElement('canvas'); c.width = sz; c.height = sz;
  const ctx = c.getContext('2d'), img = ctx.createImageData(sz, sz), d = img.data;
  const hash = (ix, iy, p) => {
    const s = Math.sin((((ix % p) + p) % p) * 127.1 + (((iy % p) + p) % p) * 311.7 + p * 17.3) * 43758.5453;
    return s - Math.floor(s);
  };
  const tn = (u, v, p) => {
    const x = u * p, y = v * p, ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    return hash(ix, iy, p) + (hash(ix + 1, iy, p) - hash(ix, iy, p)) * ux +
      (hash(ix, iy + 1, p) - hash(ix, iy, p)) * uy +
      (hash(ix, iy, p) - hash(ix + 1, iy, p) - hash(ix, iy + 1, p) + hash(ix + 1, iy + 1, p)) * ux * uy;
  };
  const f = new Float32Array(sz * sz);
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) {
    const u = x / sz, v = y / sz;
    f[y * sz + x] = tn(u, v, 6) * 0.42 + tn(u, v, 12) * 0.28 + tn(u, v, 24) * 0.18 + tn(u, v, 48) * 0.12;
  }
  const at = (x, y) => f[(((y % sz) + sz) % sz) * sz + (((x % sz) + sz) % sz)];
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 4.2, dy = (at(x, y + 1) - at(x, y - 1)) * 7.8;
    const len = Math.hypot(dx, dy, 1), i = (y * sz + x) * 4;
    d[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
    d[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
    d[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 18);
  return tex;
}

function makeRoseWindowTexture(primary, accent) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#25211e'; ctx.fillRect(0, 0, 256, 256);
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 112);
  grad.addColorStop(0, accent); grad.addColorStop(0.45, primary); grad.addColorStop(0.82, '#5a3d42'); grad.addColorStop(1, '#221e20');
  ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(128, 128, 108, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3d3630'; ctx.lineWidth = 7;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110); ctx.stroke();
  }
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(128, 128, 60, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(128, 128, 106, 0, Math.PI * 2); ctx.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeClockfaceTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#232124'; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#f6dfb0'; ctx.beginPath(); ctx.arc(64, 64, 54, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2c2724'; ctx.lineWidth = 6; ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40);
    ctx.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64, 26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(48, 36); ctx.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCobbleTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d'), rng = mulberry32(42);
  ctx.fillStyle = '#4e4b52'; ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 12) {
    const off = (y / 12) % 2 === 0 ? 0 : 8;
    for (let x = -8; x < 264; x += 16) {
      const v = 72 + Math.floor(rng() * 26);
      ctx.fillStyle = `rgb(${v + 4},${v + 1},${v})`; ctx.fillRect(x + off + 1, y + 1, 14, 10);
    }
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(6, 4);
  return tex;
}

function makeMeadowTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d'), rng = mulberry32(101);
  ctx.fillStyle = '#385c45'; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(92,138,88,0.28)' : 'rgba(34,62,48,0.32)';
    const s = 1 + rng() * 4; ctx.fillRect(rng() * 256, rng() * 256, s, s);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 3);
  return tex;
}
