import * as THREE from 'three';

// Three atmospheric domain-warped 7-octave ridged alpine mountain rings
export function buildScenicMountains() {
  const mGroup = new THREE.Group();
  const mountainMats = [];

  const hash2 = (x, z) => {
    const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const vnoise = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  };
  const ridgedFbm = (x, z, oct = 7) => {
    const wx = x + (vnoise(x * 0.65 + 4.1, z * 0.65 - 2.3) - 0.5) * 1.4;
    const wz = z + (vnoise(x * 0.65 - 1.7, z * 0.65 + 5.9) - 0.5) * 1.4;
    let val = 0, amp = 0.52, freq = 1, weight = 1;
    for (let i = 0; i < oct; i++) {
      let n = 1.0 - Math.abs(vnoise(wx * freq, wz * freq) * 2.0 - 1.0);
      n *= n * weight;
      weight = Math.min(1, Math.max(0.25, n * 1.8));
      val += n * amp;
      freq *= 2.12;
      amp *= 0.49;
    }
    return val;
  };

  const layers = [
    { r: 108, width: 34, segsA: 260, segsR: 16, amp: 15, freq: 0.045, seed: 2.3, forest: 0x162033, rock: 0x222f47, snow: 0x4b5f80, snowTh: 0.85, flat: false },
    { r: 146, width: 52, segsA: 360, segsR: 24, amp: 32, freq: 0.04, seed: 13.7, forest: 0x1b263d, rock: 0x2f3f5c, snow: 0xc2d2ea, snowTh: 0.56, flat: true },
    { r: 188, width: 56, segsA: 280, segsR: 16, amp: 38, freq: 0.032, seed: 29.4, forest: 0x2a3554, rock: 0x435175, snow: 0xb7c7e2, snowTh: 0.62, flat: false },
  ];

  for (const L of layers) {
    const verts = [], cols = [], indices = [], heights = [];
    const cF = new THREE.Color(L.forest), cR = new THREE.Color(L.rock), cS = new THREE.Color(L.snow), tmp = new THREE.Color();
    for (let ia = 0; ia <= L.segsA; ia++) {
      const a = (ia / L.segsA) * Math.PI * 2;
      const passMask = 0.55 + 0.45 * Math.sin(a * 3 + L.seed * 0.4) * Math.cos(a * 2 - 0.5);
      for (let ir = 0; ir <= L.segsR; ir++) {
        const v = ir / L.segsR, rad = L.r + (v - 0.5) * L.width;
        const wx = Math.cos(a) * rad, wz = Math.sin(a) * rad;
        const env = Math.pow(Math.max(0, 1 - Math.abs(v * 2 - 1)), 1.05);
        const y = Math.max(-2.5, Math.pow(ridgedFbm(wx * L.freq + L.seed, wz * L.freq - L.seed * 0.7), 1.08) * L.amp * env * (0.68 + passMask * 0.52) - 2.0);
        verts.push(wx, y, wz); heights.push(y);
      }
    }
    const stride = L.segsR + 1;
    for (let ia = 0; ia < L.segsA; ia++) for (let ir = 0; ir < L.segsR; ir++) {
      const a0 = ia * stride + ir;
      indices.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const norms = geo.attributes.normal;
    for (let i = 0; i < heights.length; i++) {
      const hNorm = Math.min(1, Math.max(0, heights[i] / (L.amp * 0.74)));
      const flat = Math.max(0, norms.getY(i));
      const eff = hNorm + Math.sin(heights[i] * 1.45) * 0.035;
      if (eff < 0.36) tmp.lerpColors(cF, cR, eff / 0.36);
      else tmp.lerpColors(cR, cS, Math.min(1, Math.max(0, (eff - L.snowTh) * 3.8 + (flat - 0.72) * 1.4)) * Math.min(1, Math.max(0, (eff - 0.42) * 3.2)));
      cols.push(tmp.r, tmp.g, tmp.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.96, metalness: 0.02, flatShading: L.flat });
    mountainMats.push(mat);
    mGroup.add(new THREE.Mesh(geo, mat));
  }
  return { group: mGroup, mats: mountainMats };
}

// GPU InstancedMesh forest builder — renders dozens of refined multi-tier trees in 4 draw calls!
export function buildInstancedForest(group, transforms, mats, rng) {
  if (!transforms.length) return;
  const dummy = new THREE.Object3D();
  const pines = [], oaks = [];
  for (const t of transforms) {
    if (rng() > 0.42) pines.push(t);
    else oaks.push(t);
  }

  // Shared AO ground contact shadows under ALL trees in 1 single InstancedMesh!
  const aoGeo = new THREE.PlaneGeometry(2.1, 2.1);
  aoGeo.rotateX(-Math.PI / 2);
  const aoInst = new THREE.InstancedMesh(aoGeo, mats.aoDecal, transforms.length);
  transforms.forEach((tr, i) => {
    dummy.position.set(tr.x, tr.y + 0.02, tr.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(tr.scale);
    dummy.updateMatrix();
    aoInst.setMatrixAt(i, dummy.matrix);
  });
  aoInst.instanceMatrix.needsUpdate = true;
  group.add(aoInst);

  // Pine trunks & 3 tiered needle whorls (single instanced draw call per tier)
  if (pines.length) {
    const trunkGeo = new THREE.CylinderGeometry(0.045, 0.11, 1.0, 6);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.wood, pines.length);
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e332a, roughness: 0.94 });
    const t0Geo = new THREE.ConeGeometry(0.62, 0.95, 7);
    const t1Geo = new THREE.ConeGeometry(0.46, 0.85, 7);
    const t2Geo = new THREE.ConeGeometry(0.3, 0.72, 7);
    const w0 = new THREE.InstancedMesh(t0Geo, pineMat, pines.length);
    const w1 = new THREE.InstancedMesh(t1Geo, pineMat, pines.length);
    const w2 = new THREE.InstancedMesh(t2Geo, pineMat, pines.length);
    w0.castShadow = w1.castShadow = w2.castShadow = true;

    pines.forEach((tr, i) => {
      const s = tr.scale;
      dummy.position.set(tr.x, tr.y + 0.5 * s, tr.z);
      dummy.rotation.set(0, rng() * Math.PI, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.y = tr.y + 1.0 * s; dummy.updateMatrix(); w0.setMatrixAt(i, dummy.matrix);
      dummy.position.y = tr.y + 1.52 * s; dummy.rotation.y += 0.6; dummy.updateMatrix(); w1.setMatrixAt(i, dummy.matrix);
      dummy.position.y = tr.y + 1.98 * s; dummy.rotation.y += 0.6; dummy.updateMatrix(); w2.setMatrixAt(i, dummy.matrix);
    });
    group.add(trunkInst, w0, w1, w2);
  }

  // Oak / Linden clustered canopies (per-instance green & muted russet autumn tint!)
  if (oaks.length) {
    const trunkGeo = new THREE.CylinderGeometry(0.055, 0.12, 1.05, 6);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.wood, oaks.length);
    const canopyGeo = new THREE.DodecahedronGeometry(0.55, 1);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
    const cInst = new THREE.InstancedMesh(canopyGeo, canopyMat, oaks.length);
    cInst.castShadow = true;
    const palette = [0x243d31, 0x2c4a39, 0x5c372c, 0x6b452d, 0x384d3a];
    const tmpCol = new THREE.Color();

    oaks.forEach((tr, i) => {
      const s = tr.scale;
      dummy.position.set(tr.x, tr.y + 0.52 * s, tr.z);
      dummy.rotation.set(0, rng() * Math.PI, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.y = tr.y + 1.25 * s;
      dummy.scale.set(s * 1.18, s * 0.78, s * 1.12);
      dummy.updateMatrix();
      cInst.setMatrixAt(i, dummy.matrix);
      tmpCol.setHex(palette[Math.floor(rng() * palette.length)]);
      cInst.setColorAt(i, tmpCol);
    });
    cInst.instanceColor.needsUpdate = true;
    group.add(trunkInst, cInst);
  }
}

// Instanced stone quay bollards around island perimeter (1 draw call!)
export function buildInstancedBollards(group, positions, mat) {
  if (!positions.length) return;
  const geo = new THREE.CylinderGeometry(0.11, 0.14, 0.44, 6);
  const inst = new THREE.InstancedMesh(geo, mat, positions.length);
  const dummy = new THREE.Object3D();
  positions.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  group.add(inst);
}

// Majestic articulated snowy-white birds (swans / doves)
export function buildWhiteBird(group, animatedWhiteBirds, cx, cy, cz, rx, rz, phase, speed, scale = 1) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff, emissive: 0xc2d8ff, emissiveIntensity: 0.28, roughness: 0.45, side: THREE.DoubleSide,
  });
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.24 * scale, 10, 8), mat);
  torso.scale.set(0.85, 0.68, 2.15); g.add(torso);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.14 * scale, 0.58 * scale, 6), mat);
  neck.rotation.x = Math.PI / 2 - 0.12; neck.position.set(0, 0.06 * scale, 0.6 * scale); g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12 * scale, 8, 6), mat);
  head.position.set(0, 0.11 * scale, 0.9 * scale); g.add(head);

  const ts = new THREE.Shape();
  ts.moveTo(0, 0); ts.lineTo(-0.34 * scale, -0.58 * scale); ts.lineTo(0, -0.45 * scale); ts.lineTo(0.34 * scale, -0.58 * scale); ts.closePath();
  const tg = new THREE.ShapeGeometry(ts); tg.rotateX(Math.PI / 2);
  const tail = new THREE.Mesh(tg, mat); tail.position.set(0, 0.02 * scale, -0.42 * scale); g.add(tail);

  const seg = (wLen, rC, tC) => {
    const s = new THREE.Shape();
    s.moveTo(0, rC * 0.5); s.quadraticCurveTo(wLen * 0.55, rC * 0.65, wLen, tC * 0.2);
    s.lineTo(wLen, -tC * 0.8); s.quadraticCurveTo(wLen * 0.5, -rC * 0.5, 0, -rC * 0.5); s.closePath();
    const wg = new THREE.ShapeGeometry(s); wg.rotateX(-Math.PI / 2); return wg;
  };
  const ig = seg(1.05 * scale, 0.62 * scale, 0.44 * scale), og = seg(1.15 * scale, 0.44 * scale, 0.12 * scale);
  const lI = new THREE.Group(), lO = new THREE.Group(), rI = new THREE.Group(), rO = new THREE.Group();
  rO.position.x = 1.0 * scale; rO.add(new THREE.Mesh(og, mat)); rI.add(new THREE.Mesh(ig, mat), rO);
  const lw1 = new THREE.Mesh(ig, mat); lw1.scale.x = -1;
  const lw2 = new THREE.Mesh(og, mat); lw2.scale.x = -1;
  lO.position.x = -1.0 * scale; lO.add(lw2); lI.add(lw1, lO);
  g.add(lI, rI);
  group.add(g);
  animatedWhiteBirds.push({ obj: g, lInner: lI, lOuter: lO, rInner: rI, rOuter: rO, cx, cy, cz, rx, rz, phase, speed });
}
