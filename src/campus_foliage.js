import * as THREE from 'three';

export const CAMPUS_BOUNDS = {
  minX: -248,
  maxX: 128,
  minZ: -382,
  maxZ: 235,
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildBarkTextures() {
  const rand = seededRand(611);
  const [c, ctx] = makeCanvas(256, 512);
  const [bc, bctx] = makeCanvas(256, 512);

  ctx.fillStyle = '#5a402e';
  ctx.fillRect(0, 0, 256, 512);
  bctx.fillStyle = 'rgb(120,120,120)';
  bctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 650; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const w = 2 + rand() * 5;
    const h = 24 + rand() * 54;
    const dark = rand() > 0.35;
    ctx.fillStyle = dark ? `rgba(54,36,24,${0.45 + rand() * 0.4})` : `rgba(116,90,64,${0.35 + rand() * 0.35})`;
    ctx.fillRect(x, y, w, h);
    bctx.fillStyle = dark ? 'rgb(65,65,65)' : 'rgb(195,195,195)';
    bctx.fillRect(x, y, w, h);
  }
  // Subtle mossy lichen flecks near base
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(92,118,62,${0.25 + rand() * 0.3})`;
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 512, 3 + rand() * 7, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

function buildLeafCardTexture(palette, withFlowers = null, seed = 701) {
  const rand = seededRand(seed);
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  // Draw dense organic overlapping leaves radiating from center
  for (let i = 0; i < 82; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.65) * 92;
    const cx = 128 + Math.cos(ang) * dist;
    const cy = 128 + Math.sin(ang) * dist;
    const leafAng = ang + (rand() - 0.5) * 1.1;
    const rx = 18 + rand() * 14;
    const ry = 8 + rand() * 6;
    const col = palette[Math.floor(rand() * palette.length)];

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(leafAng);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Leaf midrib vein
    ctx.strokeStyle = 'rgba(205,235,140,0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.85, 0);
    ctx.lineTo(rx * 0.85, 0);
    ctx.stroke();
    ctx.restore();
  }

  if (withFlowers) {
    for (let i = 0; i < 24; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = rand() * 82;
      const fx = 128 + Math.cos(ang) * dist;
      const fy = 128 + Math.sin(ang) * dist;
      const fcol = withFlowers[Math.floor(rand() * withFlowers.length)];
      ctx.fillStyle = fcol;
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2 + rand() * 0.4;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(pa) * 5, fy + Math.sin(pa) * 5, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function buildPalmFrondTexture() {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.clearRect(0, 0, 256, 512);

  // Central rachis stem
  ctx.strokeStyle = '#5c7c32';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(128, 504);
  ctx.quadraticCurveTo(128, 256, 128, 12);
  ctx.stroke();

  // Feathered palm leaflets on both sides
  for (let y = 40; y < 485; y += 16) {
    const t = (y - 40) / 445;
    const span = Math.sin(t * Math.PI) * 114 + 14;
    for (const dir of [-1, 1]) {
      ctx.fillStyle = (y % 32 === 0) ? '#3f7d2b' : '#2f6522';
      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(128 + dir * span * 0.55, y - 14, 128 + dir * span, y + 18);
      ctx.quadraticCurveTo(128 + dir * span * 0.55, y + 2, 128, y + 9);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function buildWallTextures() {
  const rand = seededRand(819);
  const [c, ctx] = makeCanvas(512, 256);
  const [bc, bctx] = makeCanvas(512, 256);

  // Warm cream campus perimeter stucco wall
  ctx.fillStyle = '#ddd3c0';
  ctx.fillRect(0, 0, 512, 256);
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 6500; i++) {
    const x = rand() * 512;
    const y = rand() * 256;
    const d = Math.floor((rand() - 0.5) * 26);
    ctx.fillStyle = `rgba(${210 + d},${198 + d},${178 + d},0.45)`;
    ctx.fillRect(x, y, 3, 3);
    const bv = 110 + Math.floor(rand() * 36);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 3, 3);
  }
  // Subtle lower weathering / moisture band
  const g = ctx.createLinearGradient(0, 170, 0, 256);
  g.addColorStop(0, 'rgba(92,80,62,0)');
  g.addColorStop(1, 'rgba(92,80,62,0.34)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 170, 512, 86);

  // Decorative recessed panel lines matching university wall style
  ctx.strokeStyle = 'rgba(120,104,84,0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 28, 476, 178);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

function buildPlanterTexture() {
  const rand = seededRand(923);
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#b45333';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1200; i++) {
    const d = Math.floor((rand() - 0.5) * 28);
    ctx.fillStyle = `rgba(${176 + d},${82 + d},${48 + d},0.5)`;
    ctx.fillRect(rand() * 128, rand() * 128, 2, 2);
  }
  ctx.fillStyle = 'rgba(92,38,22,0.35)';
  ctx.fillRect(0, 0, 128, 14);
  ctx.fillRect(0, 108, 128, 20);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Closes off the campus strictly to SRMU University bounds with a textured perimeter wall,
 * pillars, coping, and iron top rail, and adds solid wall collision.
 */
export function buildCampusPerimeterWall(scene, wallGrid) {
  const { minX, maxX, minZ, maxZ } = CAMPUS_BOUNDS;
  const group = new THREE.Group();
  group.name = 'SRMU_Campus_Perimeter_Wall';

  const wallTex = buildWallTextures();
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.08,
    roughness: 0.88,
    metalness: 0.0,
  });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x6f685f, roughness: 0.92 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x8f3428, roughness: 0.72 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.45, metalness: 0.75 });

  const wallH = 3.2;
  const thick = 0.65;

  const addWallSpan = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.5) return;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const ang = Math.atan2(x2 - x1, z2 - z1);

    const span = new THREE.Group();
    span.position.set(cx, 0, cz);
    span.rotation.y = ang;

    // Cloned repeating texture proportional to span length
    const wMat = wallMat.clone();
    wMat.map = wallTex.map.clone();
    wMat.map.repeat.set(Math.max(1, Math.round(len / 8)), 1);
    wMat.map.needsUpdate = true;
    wMat.bumpMap = wallTex.bumpMap.clone();
    wMat.bumpMap.repeat.set(Math.max(1, Math.round(len / 8)), 1);
    wMat.bumpMap.needsUpdate = true;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(thick + 0.2, 0.7, len), plinthMat);
    plinth.position.y = 0.35;
    plinth.receiveShadow = true;
    span.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(thick, wallH - 0.7, len), wMat);
    body.position.y = 0.7 + (wallH - 0.7) / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    span.add(body);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(thick + 0.28, 0.22, len), capMat);
    cap.position.y = wallH + 0.11;
    cap.castShadow = true;
    span.add(cap);

    // Decorative top iron railing bar
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), railMat);
    rail.position.y = wallH + 0.95;
    span.add(rail);
    const railLow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, len), railMat);
    railLow.position.y = wallH + 0.55;
    span.add(railLow);

    // Pillars spaced every ~20 m
    const pillarCount = Math.max(2, Math.floor(len / 20) + 1);
    for (let i = 0; i < pillarCount; i++) {
      const t = i / (pillarCount - 1) - 0.5;
      const pil = new THREE.Mesh(new THREE.BoxGeometry(thick + 0.42, wallH + 1.15, 0.95), plinthMat);
      pil.position.set(0, (wallH + 1.15) / 2, t * len);
      pil.castShadow = true;
      pil.receiveShadow = true;
      span.add(pil);

      const pCap = new THREE.Mesh(new THREE.BoxGeometry(thick + 0.58, 0.2, 1.12), capMat);
      pCap.position.set(0, wallH + 1.22, t * len);
      span.add(pCap);
    }

    group.add(span);
    if (wallGrid) wallGrid.addSegment(x1, z1, x2, z2);
  };

  // Enclose all 4 sides cleanly around SRMU University
  addWallSpan(minX, minZ, maxX, minZ); // North
  addWallSpan(maxX, minZ, maxX, maxZ); // East
  addWallSpan(maxX, maxZ, minX, maxZ); // South (outer edge of Main Gate entrance road)
  addWallSpan(minX, maxZ, minX, minZ); // West

  scene.add(group);
  return group;
}

/**
 * Adds lush textured shade trees, Ashoka avenue trees, royal palms, flowering shrubs,
 * and terracotta planters strictly inside the SRMU campus, avoiding buildings, roads,
 * courts, and the Gillu mascot sightline.
 */
export function populateCampusFoliage(scene, campus) {
  const rand = seededRand(2027);
  const root = new THREE.Group();
  root.name = 'SRMU_Enhanced_Foliage';

  const barkTex = buildBarkTextures();
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex.map,
    bumpMap: barkTex.bumpMap,
    bumpScale: 0.08,
    roughness: 0.92,
  });

  const leafLushMat = new THREE.MeshStandardMaterial({
    map: buildLeafCardTexture(['#2d6a22', '#3a7e2c', '#4c9436', '#24581c', '#5ca33f'], null, 701),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.78,
  });
  const leafDarkMat = new THREE.MeshStandardMaterial({
    map: buildLeafCardTexture(['#1e4d1a', '#296023', '#35742c', '#193f16'], null, 702),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.82,
  });
  const flowerPinkMat = new THREE.MeshStandardMaterial({
    map: buildLeafCardTexture(['#265c20', '#347429', '#1f4e1a'], ['#ec4899', '#db2777', '#f472b6'], 703),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.74,
  });
  const flowerMarigoldMat = new THREE.MeshStandardMaterial({
    map: buildLeafCardTexture(['#2c6422', '#3c7a2d', '#24521c'], ['#f97316', '#f59e0b', '#fbbf24'], 704),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.74,
  });
  const palmFrondMat = new THREE.MeshStandardMaterial({
    map: buildPalmFrondTexture(),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.68,
  });
  const planterMat = new THREE.MeshStandardMaterial({
    map: buildPlanterTexture(),
    roughness: 0.82,
  });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b3624, roughness: 0.96 });

  const swayCrowns = [];

  // Shared geometries for fast rendering
  const cardGeo = new THREE.PlaneGeometry(1, 1);
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 1, 8);
  trunkGeo.translate(0, 0.5, 0);
  const palmTrunkGeo = new THREE.CylinderGeometry(0.14, 0.28, 1, 9);
  palmTrunkGeo.translate(0, 0.5, 0);
  const frondGeo = new THREE.PlaneGeometry(1.15, 3.3, 1, 5);
  frondGeo.translate(0, 1.55, 0);
  // Natural downward arch along each palm frond
  const fp = frondGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const y = fp.getY(i);
    const t = Math.max(0, y / 3.2);
    fp.setZ(i, -t * t * 1.15);
  }
  frondGeo.computeVertexNormals();

  // Build collision/clearance lookup so nothing spawns on roads, buildings, courts, or Gillu sightline
  const footprints = campus.buildingFootprints || [];
  const roadSamples = campus.roadSamples || [];
  const blockedRects = [
    // Sports courts
    { minX: -84, maxX: -54, minZ: 4, maxZ: 39 },      // Basketball
    { minX: 74, maxX: 116, minZ: -35, maxZ: 8 },      // Tennis
    { minX: -72, maxX: -46, minZ: 110, maxZ: 138 },   // Volleyball
    // Stage & forecourts
    { minX: 78, maxX: 110, minZ: 131, maxZ: 155 },    // Stage
    { minX: 25, maxX: 64, minZ: 152, maxZ: 190 },     // Admin Forecourt
    // Main Gate & sightline corridor directly to Gillu
    { minX: 60, maxX: 88, minZ: 156, maxZ: 230 },
    // Curved entrance wall / plaza
    { minX: 14, maxX: 62, minZ: 192, maxZ: 232 },
  ];

  const isSpotClear = (x, z, pad = 2.6) => {
    if (x < CAMPUS_BOUNDS.minX + 3.5 || x > CAMPUS_BOUNDS.maxX - 3.5) return false;
    if (z < CAMPUS_BOUNDS.minZ + 3.5 || z > CAMPUS_BOUNDS.maxZ - 3.5) return false;
    for (const r of blockedRects) {
      if (x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad) return false;
    }
    for (const fp of footprints) {
      if (x > fp.minX - pad && x < fp.maxX + pad && z > fp.minZ - pad && z < fp.maxZ + pad) return false;
    }
    // Avoid Gillu plaza & legal studies entrance
    if (Math.hypot(x - 64.9, z - 162.9) < 8.5) return false;
    if (Math.hypot(x - 33.0, z - 36.0) < 11.0) return false;
    if (Math.hypot(x - 52.4, z - 31.8) < 6.0) return false;
    // Stay off sampled road & paver triangles
    const roadPadSq = (pad + 1.8) * (pad + 1.8);
    for (let i = 0; i < roadSamples.length; i += 2) {
      const rs = roadSamples[i];
      const dx = x - rs.x;
      const dz = z - rs.z;
      if (dx * dx + dz * dz < roadPadSq) return false;
    }
    return true;
  };

  const addLeafCluster = (parent, x, y, z, scale, mat) => {
    for (let k = 0; k < 3; k++) {
      const p = new THREE.Mesh(cardGeo, mat);
      p.position.set(x, y, z);
      p.scale.set(scale, scale, 1);
      p.rotation.set(
        (rand() - 0.5) * 0.45,
        (k * Math.PI) / 3 + rand() * 0.35,
        (rand() - 0.5) * 0.28
      );
      p.castShadow = true;
      p.receiveShadow = true;
      parent.add(p);
    }
  };

  const addShadeTree = (x, z, scale = 1.0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const h = (5.2 + rand() * 2.2) * scale;

    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.scale.set(scale * 1.1, h * 0.62, scale * 1.1);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    const crown = new THREE.Group();
    crown.position.y = h * 0.62;
    const mat = rand() > 0.35 ? leafLushMat : leafDarkMat;
    addLeafCluster(crown, 0, h * 0.25, 0, 4.6 * scale, mat);
    addLeafCluster(crown, 1.3 * scale, h * 0.08, 0.7 * scale, 3.4 * scale, mat);
    addLeafCluster(crown, -1.2 * scale, h * 0.12, -0.8 * scale, 3.5 * scale, leafDarkMat);
    addLeafCluster(crown, 0.2 * scale, h * 0.48, -0.3 * scale, 3.2 * scale, leafLushMat);
    g.add(crown);
    swayCrowns.push({ obj: crown, phase: rand() * Math.PI * 2, amp: 0.025 });
    root.add(g);
  };

  const addAshokaTree = (x, z, scale = 1.0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const h = (7.2 + rand() * 1.8) * scale;
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.scale.set(scale * 0.62, h * 0.9, scale * 0.62);
    trunk.castShadow = true;
    g.add(trunk);

    const crown = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const w = (2.6 - t * 1.35) * scale;
      addLeafCluster(crown, 0, h * (0.3 + t * 0.66), 0, w, i % 2 === 0 ? leafDarkMat : leafLushMat);
    }
    g.add(crown);
    swayCrowns.push({ obj: crown, phase: rand() * Math.PI * 2, amp: 0.018 });
    root.add(g);
  };

  const addPalmTree = (x, z, scale = 1.0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const h = (6.8 + rand() * 2.2) * scale;
    const trunk = new THREE.Mesh(palmTrunkGeo, barkMat);
    trunk.scale.set(scale, h, scale);
    trunk.rotation.z = (rand() - 0.5) * 0.09;
    trunk.castShadow = true;
    g.add(trunk);

    const crown = new THREE.Group();
    crown.position.set(Math.sin(trunk.rotation.z) * -h, h, 0);
    const fronds = 10;
    for (let i = 0; i < fronds; i++) {
      const f = new THREE.Mesh(frondGeo, palmFrondMat);
      const yaw = (i / fronds) * Math.PI * 2 + rand() * 0.2;
      f.rotation.order = 'YXZ';
      f.rotation.y = yaw;
      f.rotation.x = 0.72 + (i % 2) * 0.32 + rand() * 0.15;
      f.scale.setScalar(scale * (0.9 + rand() * 0.22));
      f.castShadow = true;
      crown.add(f);
    }
    g.add(crown);
    swayCrowns.push({ obj: crown, phase: rand() * Math.PI * 2, amp: 0.04 });
    root.add(g);
  };

  const addShrub = (x, z, scale = 1.0, kind = 'auto') => {
    const mat =
      kind === 'pink' ? flowerPinkMat :
      kind === 'marigold' ? flowerMarigoldMat :
      kind === 'green' ? leafLushMat :
      [leafLushMat, flowerPinkMat, flowerMarigoldMat, leafDarkMat][Math.floor(rand() * 4)];
    const g = new THREE.Group();
    g.position.set(x, scale * 0.62, z);
    addLeafCluster(g, 0, 0, 0, scale * 1.45, mat);
    swayCrowns.push({ obj: g, phase: rand() * Math.PI * 2, amp: 0.015 });
    root.add(g);
  };

  const addPlanter = (x, z, kind = 'marigold') => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.31, 0.62, 12), planterMat);
    pot.position.y = 0.31;
    pot.castShadow = true;
    pot.receiveShadow = true;
    g.add(pot);
    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.39, 12), soilMat);
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 0.61;
    g.add(soil);
    addLeafCluster(g, 0, 0.96, 0, 0.95, kind === 'pink' ? flowerPinkMat : flowerMarigoldMat);
    root.add(g);
  };

  // 1. Hand-placed entrance palms, ashokas & flowering planters framing Main Gate -> Gillu (clear sightline!)
  const avenueCoords = [
    [88, 194, 'palm'], [85, 182, 'palm'], [82, 170, 'palm'], [78, 158, 'palm'],
    [54, 184, 'palm'], [50, 172, 'palm'], [48, 160, 'palm'],
    [89, 214, 'ashoka'], [62, 218, 'ashoka'],
  ];
  for (const [x, z, type] of avenueCoords) {
    if (type === 'palm') addPalmTree(x, z, 0.98 + rand() * 0.2);
    else addAshokaTree(x, z, 1.0);
  }

  // Terracotta flowering planters framing Gillu Plaza, Legal Studies, Admin Forecourt & Nescafé Kiosk
  const planters = [
    [61.2, 166.8, 'marigold'], [68.8, 168.0, 'pink'], [69.5, 160.2, 'marigold'],
    [71.8, 198.0, 'marigold'], [82.0, 196.0, 'pink'],
    [40.0, 176.0, 'marigold'], [34.0, 174.0, 'pink'],
    [27.5, 36.8, 'marigold'], [39.0, 36.8, 'pink'],
    [49.8, 32.8, 'marigold'], [55.2, 32.8, 'pink'],
  ];
  for (const [x, z, k] of planters) addPlanter(x, z, k);

  // 2. Dense textured boundary treeline lining all 4 perimeter walls (strictly inside SRMU!)
  for (let x = CAMPUS_BOUNDS.minX + 8; x <= CAMPUS_BOUNDS.maxX - 8; x += 15) {
    for (const z of [CAMPUS_BOUNDS.minZ + 5.5, CAMPUS_BOUNDS.maxZ - 5.5]) {
      if (z > 220 && x > 62 && x < 92) continue; // Keep Main Gate approach open!
      const jx = x + (rand() - 0.5) * 4;
      const jz = z + (rand() - 0.5) * 2.5;
      if (isSpotClear(jx, jz, 1.4)) {
        if (rand() > 0.35) addShadeTree(jx, jz, 1.05 + rand() * 0.38);
        else addAshokaTree(jx, jz, 1.0 + rand() * 0.3);
        addShrub(jx + (rand() - 0.5) * 4.5, jz + (rand() - 0.5) * 3.0, 1.2 + rand() * 0.5);
      }
    }
  }
  for (let z = CAMPUS_BOUNDS.minZ + 14; z <= CAMPUS_BOUNDS.maxZ - 14; z += 15) {
    for (const x of [CAMPUS_BOUNDS.minX + 5.5, CAMPUS_BOUNDS.maxX - 5.5]) {
      const jx = x + (rand() - 0.5) * 2.5;
      const jz = z + (rand() - 0.5) * 4;
      if (isSpotClear(jx, jz, 1.4)) {
        if (rand() > 0.3) addShadeTree(jx, jz, 1.05 + rand() * 0.38);
        else addPalmTree(jx, jz, 0.95 + rand() * 0.25);
        addShrub(jx + (rand() - 0.5) * 3.5, jz + (rand() - 0.5) * 4.5, 1.2 + rand() * 0.5);
      }
    }
  }

  // 3. Lush campus lawn groves, palm clusters & flowering shrubs across interior open spaces
  let treesAdded = 0;
  for (let i = 0; i < 650 && treesAdded < 115; i++) {
    const x = CAMPUS_BOUNDS.minX + 12 + rand() * (CAMPUS_BOUNDS.maxX - CAMPUS_BOUNDS.minX - 24);
    const z = CAMPUS_BOUNDS.minZ + 12 + rand() * (CAMPUS_BOUNDS.maxZ - CAMPUS_BOUNDS.minZ - 24);
    if (!isSpotClear(x, z, 3.8)) continue;
    const roll = rand();
    if (roll < 0.52) addShadeTree(x, z, 0.9 + rand() * 0.5);
    else if (roll < 0.78) addAshokaTree(x, z, 0.88 + rand() * 0.38);
    else addPalmTree(x, z, 0.88 + rand() * 0.32);
    treesAdded++;
    // Companion flowering shrub around base of shade trees
    if (rand() > 0.35) {
      addShrub(x + (rand() - 0.5) * 4.2, z + (rand() - 0.5) * 4.2, 0.95 + rand() * 0.45);
    }
  }

  let shrubsAdded = 0;
  for (let i = 0; i < 600 && shrubsAdded < 140; i++) {
    const x = CAMPUS_BOUNDS.minX + 10 + rand() * (CAMPUS_BOUNDS.maxX - CAMPUS_BOUNDS.minX - 20);
    const z = CAMPUS_BOUNDS.minZ + 10 + rand() * (CAMPUS_BOUNDS.maxZ - CAMPUS_BOUNDS.minZ - 20);
    if (!isSpotClear(x, z, 2.2)) continue;
    addShrub(x, z, 0.85 + rand() * 0.55);
    shrubsAdded++;
  }

  scene.add(root);
  console.info(`[CampusFoliage] Added ${treesAdded} lawn trees/palms + perimeter treeline + ${shrubsAdded} flowering shrubs + ${planters.length} planters`);

  return {
    root,
    update(elapsed) {
      for (let i = 0; i < swayCrowns.length; i++) {
        const s = swayCrowns[i];
        s.obj.rotation.z = Math.sin(elapsed * 1.15 + s.phase) * s.amp;
      }
    },
  };
}
