import * as THREE from 'three';
import { getFacadeMaterial } from './textures.js';
import { buildInstancedForest } from './nature.js';

export function addAOContactDecal(group, x, y, z, rx, rz, aoMat) {
  const g = new THREE.PlaneGeometry(rx, rz);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, aoMat);
  m.position.set(x, y + 0.015, z);
  group.add(m);
}

export function buildParkLamp(x, y, z, mats, lampLightMaterials) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.055, 1.35, 6), mats.iron);
  pole.position.y = 0.675; g.add(pole);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });
  lampLightMaterials.push(bulbMat);
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), bulbMat);
  lantern.position.y = 1.42; g.add(lantern);
  return g;
}

function addCornerPinnacles(g, xs, y, zs, h, mat) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.44, h * 0.45, 0.44), mat);
    b.position.set(sx * xs, y + h * 0.22, sz * zs); b.castShadow = true; g.add(b);
    const n = new THREE.Mesh(new THREE.ConeGeometry(0.3, h * 0.78, 4), mat);
    n.position.set(sx * xs, y + h * 0.45 + h * 0.38, sz * zs); n.rotation.y = Math.PI / 4; n.castShadow = true; g.add(n);
  }
}

function addOpenworkSpire(g, x, baseY, radius, spireH, stoneMat, glowMat, ironMat) {
  const sp = new THREE.Group(); sp.position.set(x, baseY, 0);
  const core = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.42, spireH * 0.66, 8), glowMat);
  core.position.y = spireH * 0.34; sp.add(core);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.125, spireH * 1.03, 5), stoneMat);
    rib.position.set(Math.cos(a) * radius * 0.5, spireH * 0.5, Math.sin(a) * radius * 0.5);
    rib.lookAt(0, spireH * 1.04, 0); rib.rotateX(Math.PI / 2); rib.castShadow = true; sp.add(rib);
  }
  for (const frac of [0.16, 0.36, 0.56, 0.74]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * (1 - frac * 0.9), 0.06, 6, 8), stoneMat);
    ring.rotation.set(Math.PI / 2, 0, Math.PI / 8); ring.position.y = spireH * frac; sp.add(ring);
  }
  const needle = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.24, spireH * 0.28, 8), stoneMat);
  needle.position.y = spireH * 0.96; sp.add(needle);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 1.9, 6), ironMat);
  mast.position.y = spireH + 0.9; sp.add(mast);
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.085, 0.085), ironMat);
  cross.position.y = spireH + 1.32; sp.add(cross);
  g.add(sp);
}

function addSteppedGable(g, width, baseY, zPos, steps, stepH, mat) {
  for (let i = 0; i < steps; i++) {
    const w = width * (1 - i * (0.78 / steps));
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, stepH, 0.28), mat);
    b.position.set(0, baseY + i * stepH + stepH / 2, zPos); b.castShadow = true; g.add(b);
  }
}

function addSpireBeacon(g, x, y, z, beaconMeshes) {
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), new THREE.MeshBasicMaterial({ color: 0xff5a4f }));
  orb.position.set(x, y, z); g.add(orb); beaconMeshes.push(orb);
}

function addRoseWindow(g, y, dist, radius, tex, frameMat) {
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const w = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mat);
    w.position.set(Math.sin(a) * dist, y, Math.cos(a) * dist); w.rotation.y = a; g.add(w);
    const fr = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.05, 0.065, 6, 20), frameMat);
    fr.position.set(Math.sin(a) * (dist + 0.03), y, Math.cos(a) * (dist + 0.03)); fr.rotation.y = a; g.add(fr);
  }
}

function addClockface(g, y, dist, radius, clockTex) {
  const mat = new THREE.MeshBasicMaterial({ map: clockTex });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const c = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mat);
    c.position.set(Math.sin(a) * dist, y, Math.cos(a) * dist); c.rotation.y = a; g.add(c);
  }
}

function buildCologneCathedral(height, width, depth, mat, ctx) {
  const { mats, tex, beaconMeshes, lampLightMaterials } = ctx;
  const g = new THREE.Group();
  const cast = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
  const warmGlow = new THREE.MeshStandardMaterial({ color: 0xffe0a3, emissive: 0xffb357, emissiveIntensity: 0.95, roughness: 0.3 });
  lampLightMaterials.push(warmGlow);

  addAOContactDecal(g, 0, 0, -depth * 0.32, width * 2.3, depth * 2.9, mats.aoDecal);

  // Restrained architectural uplights bathing the cathedral
  // const fl = new THREE.PointLight(0xdcc5a0, 18, 34, 1.6); fl.position.set(0, 8.5, depth * 1.45); g.add(fl);
  // const fb = new THREE.PointLight(0x88aae6, 16, 30, 1.6); fb.position.set(0, 10, -depth * 1.6); g.add(fb);

  const plinth = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.72, 0.7, depth * 2.25), mats.warmSandstone));
  plinth.position.set(0, 0.35, -depth * 0.32); g.add(plinth);

  const naveH = height * 0.44, naveW = width * 0.92, naveLen = depth * 1.9;
  const nave = cast(new THREE.Mesh(new THREE.BoxGeometry(naveW, naveH, naveLen), mat));
  nave.position.set(0, 0.7 + naveH / 2, -depth * 0.32); g.add(nave);

  const roofH = naveH * 0.38;
  const naveRoof = cast(new THREE.Mesh(new THREE.CylinderGeometry(0, naveW * 0.72, roofH, 4), mats.darkSlate));
  naveRoof.scale.set(1, 1, naveLen / (naveW * 1.02)); naveRoof.rotation.y = Math.PI / 4;
  naveRoof.position.set(0, 0.7 + naveH + roofH * 0.44, -depth * 0.32); g.add(naveRoof);

  // Iron ridge cresting spikes along nave roof peak
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, naveLen * 0.85), mats.iron);
  crest.position.set(0, 0.7 + naveH + roofH * 0.94, -depth * 0.32); g.add(crest);
  for (let i = -3; i <= 3; i++) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 4), mats.iron);
    fin.position.set(0, 0.7 + naveH + roofH * 0.94 + 0.22, -depth * 0.32 + i * (naveLen * 0.11)); g.add(fin);
  }

  // Transept arms + apse
  const tranW = width * 1.56, tranD = depth * 0.65;
  const transept = cast(new THREE.Mesh(new THREE.BoxGeometry(tranW, naveH * 0.96, tranD), mat));
  transept.position.set(0, 0.7 + naveH * 0.48, -depth * 0.38); g.add(transept);
  for (const sx of [-1, 1]) {
    const gbl = cast(new THREE.Mesh(new THREE.ConeGeometry(tranD * 0.66, roofH * 0.88, 4), mats.darkSlate));
    gbl.rotation.y = Math.PI / 4; gbl.position.set(sx * tranW * 0.33, 0.7 + naveH + roofH * 0.26, -depth * 0.38); g.add(gbl);
    const rw = new THREE.Mesh(new THREE.CircleGeometry(0.68, 20), new THREE.MeshBasicMaterial({ map: tex.roseGold }));
    rw.position.set(sx * tranW * 0.506, 0.7 + naveH * 0.66, -depth * 0.38); rw.rotation.y = sx * Math.PI / 2; g.add(rw);
  }
  const apse = cast(new THREE.Mesh(new THREE.CylinderGeometry(naveW * 0.46, naveW * 0.5, naveH * 0.9, 8), mat));
  apse.position.set(0, 0.7 + naveH * 0.45, -depth * 1.28); g.add(apse);
  const apseRoof = cast(new THREE.Mesh(new THREE.ConeGeometry(naveW * 0.5, roofH * 0.95, 8), mats.darkSlate));
  apseRoof.position.set(0, 0.7 + naveH * 0.9 + roofH * 0.46, -depth * 1.28); g.add(apseRoof);

  // Double-tier flying buttresses
  for (const bz of [-depth * 0.05, -depth * 0.68, -depth * 1.05]) for (const sx of [-1, 1]) {
    const ox = sx * (naveW * 0.5 + 0.78);
    const pier = cast(new THREE.Mesh(new THREE.BoxGeometry(0.38, naveH * 0.96, 0.38), mats.limestone));
    pier.position.set(ox, 0.7 + naveH * 0.48, bz); g.add(pier);
    const pin = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.5, 4), mats.limestone);
    pin.position.set(ox, 0.7 + naveH * 0.96 + 0.72, bz); pin.rotation.y = Math.PI / 4; g.add(pin);
    for (const fh of [0.58, 0.86]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.24), mats.limestone);
      rib.position.set(sx * (naveW * 0.5 + 0.34), 0.7 + naveH * fh, bz); rib.rotation.z = sx * -0.44; g.add(rib);
    }
  }

  const flecheH = height * 0.34;
  const fleche = cast(new THREE.Mesh(new THREE.ConeGeometry(0.36, flecheH, 8), mats.verdigris));
  fleche.position.set(0, 0.7 + naveH + roofH * 0.78 + flecheH / 2, -depth * 0.38); g.add(fleche);

  // Iconic twin openwork West facade towers
  const westZ = depth * 0.48, towerW = width * 0.48, towerBaseH = height * 0.64, spireH = Math.max(6.8, height * 0.5);
  const centerBay = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 0.56, naveH, depth * 0.48), mat));
  centerBay.position.set(0, 0.7 + naveH * 0.5, westZ); g.add(centerBay);
  const westRose = new THREE.Mesh(new THREE.CircleGeometry(Math.min(0.92, width * 0.22), 24), new THREE.MeshBasicMaterial({ map: tex.roseGold }));
  westRose.position.set(0, 0.7 + naveH * 0.66, westZ + depth * 0.246); g.add(westRose);
  const rFrame = new THREE.Mesh(new THREE.TorusGeometry(Math.min(0.96, width * 0.228), 0.085, 8, 28), mats.limestone);
  rFrame.position.set(0, 0.7 + naveH * 0.66, westZ + depth * 0.254); g.add(rFrame);
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.95), warmGlow);
  portal.position.set(0, 1.65, westZ + depth * 0.247); g.add(portal);
  const wimberg = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.75, 3), mats.limestone);
  wimberg.position.set(0, 2.95, westZ + depth * 0.26); g.add(wimberg);

  for (const sx of [-1, 1]) {
    const tg = new THREE.Group(); tg.position.set(sx * width * 0.48, 0.7, westZ);
    const lower = cast(new THREE.Mesh(new THREE.BoxGeometry(towerW, towerBaseH * 0.62, towerW), mat));
    lower.position.y = towerBaseH * 0.31; tg.add(lower);
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(towerW * 1.14, 0.28, towerW * 1.14), mats.limestone);
    ledge.position.y = towerBaseH * 0.62; tg.add(ledge);
    const bH = towerBaseH * 0.38;
    const belfry = cast(new THREE.Mesh(new THREE.BoxGeometry(towerW * 0.88, bH, towerW * 0.88), mats.warmSandstone));
    belfry.position.y = towerBaseH * 0.62 + bH / 2; tg.add(belfry);
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(towerW * 0.34, bH * 0.6, towerW * 0.92), warmGlow);
    s1.position.y = towerBaseH * 0.62 + bH * 0.5; tg.add(s1);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(towerW * 0.92, bH * 0.6, towerW * 0.34), warmGlow);
    s2.position.y = towerBaseH * 0.62 + bH * 0.5; tg.add(s2);
    const sg = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.25, 3), mats.limestone);
    sg.position.set(0, 2.0, towerW * 0.54); tg.add(sg);
    addCornerPinnacles(tg, towerW * 0.44, towerBaseH, towerW * 0.44, 2.9, mats.limestone);
    addCornerPinnacles(tg, towerW * 0.52, towerBaseH * 0.62, towerW * 0.52, 2.2, mats.limestone);
    addOpenworkSpire(tg, 0, towerBaseH, towerW * 0.48, spireH, mats.limestone, warmGlow, mats.iron);
    addSpireBeacon(tg, 0, towerBaseH + spireH + 1.9, 0, beaconMeshes);
    g.add(tg);
  }
  return g;
}

export function buildGothicBuilding({ height, width = 3.2, depth = 3.2, style = 'glass', seed = 1 }, ctx) {
  const { mats, tex, nightGlowMaterials, beaconMeshes, lampLightMaterials } = ctx;
  const mat = getFacadeMaterial(style, seed, nightGlowMaterials);
  if (style === 'deco') return buildCologneCathedral(height, width, depth, mat, ctx);

  const g = new THREE.Group();
  const cast = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
  addAOContactDecal(g, 0, 0, 0, width * 1.9, depth * 1.9, mats.aoDecal);

  if (style === 'chrysler') {
    const bH = height * 0.28, mH = height * 0.56;
    const base = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.12, bH, depth * 1.12), mat));
    base.position.y = bH / 2; g.add(base);
    const lantern = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 0.9, mH, depth * 0.9), mat));
    lantern.position.y = bH + mH / 2; g.add(lantern);
    addClockface(g, bH + mH * 0.78, width * 0.46, Math.min(0.62, width * 0.19), tex.clock);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const tur = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, mH * 1.12, 10), mats.limestone));
      tur.position.set(sx * width * 0.46, bH + mH * 0.56, sz * depth * 0.46); g.add(tur);
      const cap = cast(new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.5, 10), mats.darkSlate));
      cap.position.set(sx * width * 0.46, bH + mH * 1.12 + 1.25, sz * depth * 0.46); g.add(cap);
    }
    const spH = Math.max(3.6, height * 0.38);
    const sp = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.54, spH, 4), mats.darkSlate));
    sp.position.y = bH + mH + spH / 2; sp.rotation.y = Math.PI / 4; g.add(sp);
    addSpireBeacon(g, 0, bH + mH + spH + 0.14, 0, beaconMeshes);
  } else if (style === 'emerald') {
    const body = cast(new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.9, depth), mat));
    body.position.y = height * 0.45; g.add(body);
    addRoseWindow(g, height * 0.72, width * 0.51, Math.min(0.62, width * 0.19), tex.roseTeal, mats.limestone);
    addCornerPinnacles(g, width * 0.44, height * 0.9, depth * 0.44, 2.0, mats.verdigris);
    const gm = new THREE.MeshStandardMaterial({ color: 0xc2f5e6, emissive: 0x3eb89f, emissiveIntensity: 0.75 });
    lampLightMaterials.push(gm);
    const spH = Math.max(3.4, height * 0.38);
    addOpenworkSpire(g, 0, height * 0.9, width * 0.44, spH, mats.verdigris, gm, mats.iron);
    addSpireBeacon(g, 0, height * 0.9 + spH + 1.85, 0, beaconMeshes);
  } else if (style === 'copper') {
    const bH = height * 0.85;
    const shaft = cast(new THREE.Mesh(new THREE.BoxGeometry(width, bH, depth), mat));
    shaft.position.y = bH / 2; g.add(shaft);
    addClockface(g, bH * 0.74, width * 0.51, Math.min(0.58, width * 0.2), tex.clock);
    addSteppedGable(g, width * 0.98, bH, depth * 0.42, 5, 0.38, mats.limestone);
    addSteppedGable(g, width * 0.98, bH, -depth * 0.42, 5, 0.38, mats.limestone);
    const tur = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, bH * 1.15, 10), mats.limestone));
    tur.position.set(width * 0.54, bH * 0.575, depth * 0.42); g.add(tur);
    const tc = cast(new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.9, 10), mats.verdigris));
    tc.position.set(width * 0.54, bH * 1.15 + 0.95, depth * 0.42); g.add(tc);
    const roof = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.68, height * 0.34, 4), mats.darkSlate));
    roof.position.y = bH + height * 0.17; roof.rotation.y = Math.PI / 4; g.add(roof);
  } else if (style === 'sandstone') {
    const pl = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.28, 0.55, depth * 1.28), mats.limestone));
    pl.position.y = 0.275; g.add(pl);
    const body = cast(new THREE.Mesh(new THREE.CylinderGeometry(width * 0.5, width * 0.55, height * 0.72, 12), mat));
    body.position.y = 0.55 + height * 0.36; g.add(body);
    const ring = cast(new THREE.Mesh(new THREE.CylinderGeometry(width * 0.57, width * 0.57, 0.25, 12), mats.limestone));
    ring.position.y = 0.55 + height * 0.72; g.add(ring);
    const dome = cast(new THREE.Mesh(new THREE.SphereGeometry(width * 0.48, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.verdigris));
    dome.position.y = 0.55 + height * 0.72 + 0.08; g.add(dome);
    const cup = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.75, 8), mats.limestone));
    cup.position.y = 0.55 + height * 0.72 + width * 0.48 + 0.32; g.add(cup);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 8), mats.iron);
    fin.position.y = 0.55 + height * 0.72 + width * 0.48 + 1.05; g.add(fin);
  } else if (style === 'glass') {
    const body = cast(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat));
    body.position.y = height / 2; g.add(body);
    addCornerPinnacles(g, width * 0.44, height, depth * 0.44, 1.8, mats.limestone);
    const crown = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.52, Math.max(2.1, height * 0.28), 4), mats.darkSlate));
    crown.position.y = height + Math.max(2.1, height * 0.28) / 2; crown.rotation.y = Math.PI / 4; g.add(crown);
    if (height > 6) addSpireBeacon(g, 0, height + Math.max(2.1, height * 0.28) + 0.14, 0, beaconMeshes);
  } else {
    const body = cast(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat));
    body.position.y = height / 2; g.add(body);
    const cornice = cast(new THREE.Mesh(new THREE.BoxGeometry(width * 1.08, 0.22, depth * 1.08), mats.limestone));
    cornice.position.y = height; g.add(cornice);
    addSteppedGable(g, width * 0.96, height + 0.1, depth * 0.42, 4, 0.34, mats.limestone);
    addSteppedGable(g, width * 0.96, height + 0.1, -depth * 0.42, 4, 0.34, mats.limestone);
    const roof = cast(new THREE.Mesh(new THREE.ConeGeometry(width * 0.62, 1.5, 4), mats.darkSlate));
    roof.position.y = height + 0.78; roof.rotation.y = Math.PI / 4; g.add(roof);
  }
  return g;
}

export function buildTownhouse(cx, cz, rot, ch, mats, useWarm) {
  const th = new THREE.Group();
  th.position.set(cx, 0.96, cz); th.rotation.y = rot;
  addAOContactDecal(th, 0, 0, 0, 3.8, 3.4, mats.aoDecal);

  const w = 2.4, d = 2.05;
  const wallMat = useWarm ? mats.warmSandstone : mats.limestone;

  // Stone plinth foundation + main facade
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.28, d + 0.14), mats.embankment);
  plinth.position.y = 0.14; plinth.castShadow = plinth.receiveShadow = true; th.add(plinth);
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, ch, d), wallMat);
  body.position.y = ch / 2; body.castShadow = body.receiveShadow = true; th.add(body);

  // Mid-story belt course & moulded eaves cornice
  const belt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.09, d + 0.1), mats.limestone);
  belt.position.y = ch * 0.52; th.add(belt);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.14, d + 0.22), mats.limestone);
  cornice.position.y = ch + 0.04; cornice.castShadow = true; th.add(cornice);

  // Recessed warm doorway + stone lintel hood
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.58), mats.iron);
  door.position.set(0, 0.42, d / 2 + 0.012); th.add(door);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.16), mats.limestone);
  hood.position.set(0, 0.74, d / 2 + 0.06); th.add(hood);

  // Framed candlelit windows with stone sills & lintels (front + back)
  const wm = new THREE.MeshBasicMaterial({ color: 0xffdea0 });
  for (const side of [1, -1]) {
    const fz = side * (d / 2 + 0.012);
    for (const wx of [-0.72, 0, 0.72]) {
      const hasGround = !(side === 1 && wx === 0);
      if (hasGround) {
        const gWin = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.4), wm);
        gWin.position.set(wx, ch * 0.34, fz); if (side < 0) gWin.rotation.y = Math.PI; th.add(gWin);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.1), mats.limestone);
        sill.position.set(wx, ch * 0.34 - 0.22, fz + side * 0.02); th.add(sill);
      }
      const uWin = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.34), wm);
      uWin.position.set(wx, ch * 0.74, fz); if (side < 0) uWin.rotation.y = Math.PI; th.add(uWin);
      const uSill = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.1), mats.limestone);
      uSill.position.set(wx, ch * 0.74 - 0.19, fz + side * 0.02); th.add(uSill);
    }
  }

  // True pitched Rhenish gable slate roof
  const roofH = 1.48;
  const gShape = new THREE.Shape();
  gShape.moveTo(-w * 0.54, 0); gShape.lineTo(w * 0.54, 0); gShape.lineTo(0, roofH); gShape.closePath();
  const rGeo = new THREE.ExtrudeGeometry(gShape, { depth: d * 1.08, bevelEnabled: false });
  rGeo.translate(0, 0, -d * 0.54);
  const roof = new THREE.Mesh(rGeo, mats.darkSlate);
  roof.position.y = ch + 0.09; roof.castShadow = roof.receiveShadow = true; th.add(roof);

  // Stone ridge cap
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, d * 1.1), mats.limestone);
  ridge.position.y = ch + roofH + 0.08; th.add(ridge);

  // Projecting pitched dormer window on both slopes
  for (const sx of [-1, 1]) {
    const dorm = new THREE.Group();
    dorm.position.set(sx * 0.52, ch + 0.56, 0.05);
    const db = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.42), wallMat);
    dorm.add(db);
    const dr = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.28, 4), mats.darkSlate);
    dr.position.y = 0.34; dr.rotation.y = Math.PI / 4; dorm.add(dr);
    const dw = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.24), wm);
    dw.position.set(sx * 0.236, 0.02, 0); dw.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2; dorm.add(dw);
    th.add(dorm);
  }

  // Tall sandstone chimney with moulded cap
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.05, 0.28), mats.warmSandstone);
  chim.position.set(0.62, ch + 1.18, -0.45); chim.castShadow = true; th.add(chim);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.38), mats.limestone);
  cap.position.set(0.62, ch + 1.72, -0.45); th.add(cap);
  return th;
}

// Cohesive sleek modern Rhine River Cruiser (replaces anachronistic pirate galleon!)
export function buildRhineCruiser(group, animatedBoats, rx, rz, phase, speed, scale = 1) {
  const g = new THREE.Group(); g.scale.setScalar(scale);
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e2534, roughness: 0.38, metalness: 0.55 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xd9dde6, roughness: 0.42, metalness: 0.3 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffdea2 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.56, 6.2), hullMat);
  hull.position.y = 0.24; hull.castShadow = true; g.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.84, 1.75, 4), hullMat);
  bow.rotation.set(Math.PI / 2, 0, Math.PI / 4); bow.scale.set(1, 1, 0.44); bow.position.set(0, 0.28, 3.85); g.add(bow);

  // Illuminated panoramic glass lounge cabin deck
  const lounge = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.48, 4.6), deckMat);
  lounge.position.set(0, 0.72, -0.15); g.add(lounge);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.26, 4.25), winMat);
  glass.position.set(0, 0.74, -0.1); g.add(glass);

  // Upper observation sundeck + sleek radar mast + bow/stern navigation lights
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 4.1), deckMat);
  roof.position.set(0, 1.0, -0.2); g.add(roof);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.1, 6), hullMat);
  mast.position.set(0, 1.5, 0.8); g.add(mast);
  const topLight = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  topLight.position.set(0, 2.08, 0.8); g.add(topLight);

  const glow = new THREE.PointLight(0xffd699, 10, 14, 1.7);
  glow.position.set(0, 1.1, 0); g.add(glow);

  group.add(g);
  animatedBoats.push({ obj: g, rx, rz, phase, speed });
}

export function buildHohenzollernBridge(group, startX, endX, z, deckY, ctx, rng) {
  const { mats, lampLightMaterials, animatedTrains } = ctx;
  const g = new THREE.Group();
  const len = endX - startX, midX = (startX + endX) / 2;

  const bridgeGlow = new THREE.PointLight(0xffcb80, 22, 32, 1.5);
  bridgeGlow.position.set(midX, deckY + 4, z + 4); g.add(bridgeGlow);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.46, 4.0), mats.cobble);
  deck.position.set(midX, deckY, z); deck.castShadow = deck.receiveShadow = true; g.add(deck);

  const spanLen = len / 3;
  for (let i = 1; i <= 2; i++) {
    const px = startX + i * spanLen;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.25, deckY + 1.4, 4.8), mats.warmSandstone);
    pier.position.set(px, deckY / 2 - 0.35, z); pier.castShadow = true; g.add(pier);
  }

  const steelArchMat = new THREE.MeshStandardMaterial({ color: 0x717d8e, metalness: 0.72, roughness: 0.34 });
  const glowDotMat = new THREE.MeshBasicMaterial({ color: 0xffdf99 });
  lampLightMaterials.push(glowDotMat);

  for (let i = 0; i < 3; i++) {
    const ax0 = startX + i * spanLen, axMid = ax0 + spanLen * 0.5, ax1 = ax0 + spanLen, archH = 4.6;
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
        const pt = curve.getPoint(s / 6), h = pt.y - deckY;
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, h, 4), steelArchMat);
        rod.position.set(pt.x, deckY + h / 2, pt.z); g.add(rod);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), glowDotMat);
        lamp.position.set(pt.x, deckY + 0.55, pt.z); g.add(lamp);
      }
    }
  }

  // Solid stone abutments & neo-Gothic gatehouse towers
  for (const gx of [startX + 0.3, endX - 0.3]) {
    const ab = new THREE.Mesh(new THREE.BoxGeometry(2.8, deckY + 1.8, 5.2), mats.embankment);
    ab.position.set(gx, deckY / 2 - 0.5, z); ab.castShadow = ab.receiveShadow = true; g.add(ab);
    for (const gz of [-1.85, 1.85]) {
      const gt = new THREE.Mesh(new THREE.BoxGeometry(1.05, 6.4, 0.92), mats.limestone);
      gt.position.set(gx, deckY + 2.9, z + gz); gt.castShadow = true; g.add(gt);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.0, 4), mats.darkSlate);
      sp.position.set(gx, deckY + 7.1, z + gz); sp.rotation.y = Math.PI / 4; g.add(sp);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.68, 4.5), mats.warmSandstone);
    lintel.position.set(gx, deckY + 5.0, z); g.add(lintel);
  }

  // Smooth sloped approach ramps
  const rampLen = 6.2, rampSlope = Math.atan2(deckY - 0.96, rampLen);
  const wRamp = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.44, 3.9), mats.cobble);
  wRamp.position.set(startX - rampLen / 2 + 0.3, (deckY + 0.96) / 2 - 0.05, z); wRamp.rotation.z = rampSlope; wRamp.receiveShadow = true; g.add(wRamp);
  const eRamp = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.44, 3.9), mats.cobble);
  eRamp.position.set(endX + rampLen / 2 - 0.3, (deckY + 0.96) / 2 - 0.05, z); eRamp.rotation.z = -rampSlope; eRamp.receiveShadow = true; g.add(eRamp);

  // Sleek dark-anthracite & brushed-silver European night express train
  const train = new THREE.Group();
  const tb = new THREE.MeshStandardMaterial({ color: 0x232938, roughness: 0.34, metalness: 0.62 });
  const ts = new THREE.MeshStandardMaterial({ color: 0x7c8fa8, roughness: 0.28, metalness: 0.75 });
  const win = new THREE.MeshBasicMaterial({ color: 0xffdea2 });
  for (let c = 0; c < 3; c++) {
    const cx = (c - 1) * 2.95;
    const car = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.64, 0.72), tb); car.position.set(cx, 0.42, 0); train.add(car);
    const rf = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.12, 0.64), ts); rf.position.set(cx, 0.78, 0); train.add(rf);
    const st = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.16, 0.76), win); st.position.set(cx, 0.48, 0); train.add(st);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 4), tb);
  nose.rotation.set(Math.PI / 4, 0, -Math.PI / 2); nose.position.set(4.7, 0.38, 0); train.add(nose);
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), new THREE.MeshBasicMaterial({ color: 0xfff0c8 }));
  hl.position.set(5.12, 0.38, 0); train.add(hl);
  train.position.set(midX, deckY + 0.25, z); g.add(train);
  animatedTrains.push({ obj: train, minX: startX + 3.5, maxX: endX - 3.5, speed: 3.4 });

  // Continuous anchored Deutz Mainland Bank stretching east into the foothills
  const bs = new THREE.Shape();
  bs.moveTo(0, -18); bs.quadraticCurveTo(-2.2, -9, -1.6, 0); bs.quadraticCurveTo(-2.4, 9, 0.5, 19);
  bs.lineTo(76, 38); bs.lineTo(76, -38); bs.closePath();
  const bg = new THREE.ExtrudeGeometry(bs, { depth: 2.35, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.4, bevelSegments: 2 });
  bg.rotateX(-Math.PI / 2);
  const ml = new THREE.Mesh(bg, mats.embankment); ml.position.set(endX - 0.6, -1.62, z); ml.receiveShadow = true; g.add(ml);
  const gg = new THREE.ExtrudeGeometry(bs, { depth: 0.12, bevelEnabled: false }); gg.rotateX(-Math.PI / 2);
  const mlg = new THREE.Mesh(gg, mats.grass); mlg.position.set(endX - 0.2, 0.86, z); mlg.scale.set(0.98, 1, 0.96); mlg.receiveShadow = true; g.add(mlg);
  const mlRoad = new THREE.Mesh(new THREE.BoxGeometry(58, 0.08, 4.0), mats.cobble);
  mlRoad.position.set(endX + 31, 0.96, z); mlRoad.receiveShadow = true; g.add(mlRoad);

  const treeTransforms = [];
  for (let i = 0; i < 32; i++) {
    treeTransforms.push({
      x: endX + 4.5 + rng() * 34,
      y: 0.96,
      z: z + (rng() > 0.5 ? 1 : -1) * (4.2 + rng() * 11),
      scale: 0.85 + rng() * 0.5,
    });
  }
  buildInstancedForest(g, treeTransforms, mats, rng);
  for (const lx of [endX + 6, endX + 14, endX + 22]) {
    g.add(buildParkLamp(lx, 0.96, z + 2.8, mats, lampLightMaterials));
    g.add(buildParkLamp(lx, 0.96, z - 2.8, mats, lampLightMaterials));
  }
  group.add(g);
}
