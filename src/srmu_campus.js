import * as THREE from 'three';
import { createSignTexture } from './textures.js';
import { createVehicle } from './city_approach.js';
import { SRMU_GEO } from './srmu_geo_data.js';
import { buildRoadRibbon } from './road_builder.js';

/**
 * Reconstructs SRMU Lucknow (Hadauri, Tindola, MDR88C) combining:
 * 1. VERIFIED OpenStreetMap geometry (ODbL 1.0): 25 internal service roads, exact gate nodes, Ø18.54m roundabout.
 * 2. VERIFIED Visual Architecture from Official Video Frames (vs_TEm1_XS8 & g_ZnDDyLUTE):
 *    - Iconic V-shaped concrete Main Gate portal + stacked-stone pier + dark monolith + raised metallic lettering
 *    - Curved terracotta-red mosaic wall with black plinth & 3-line chrome lettering
 *    - Dark-brown vertical-slat steel gates & front parking forecourt (2-wheelers left, cars right)
 *    - Circular stepped lawn plaza & 2-storey cream Admin/Reception building with tall portico pillars
 *    - Real visible block palettes: White/Yellow Pharmacy, Blue-Grey B.Tech, White/Pastel-Green, Beige + Dual Solar Arrays
 * 3. APPROXIMATED Footprints where exact B1–B5 labels / OSM building polygons are unavailable.
 */
export function buildSRMUCampus(scene, textures, atmosphere) {
  const verifiedGroup = new THREE.Group();
  const approxBuildingsGroup = new THREE.Group();
  scene.add(verifiedGroup);
  scene.add(approxBuildingsGroup);

  const colliders = [];
  const buildings = [];
  const nightWindows = [];
  const campusLampLights = [];

  // Base terrain plane
  const grassMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    roughness: 0.92,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 1000), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-60, 0, -180);
  ground.receiveShadow = true;
  verifiedGroup.add(ground);

  // 1. VERIFIED: All 25 internal SRMU campus service roads from OSM
  const serviceRoadMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.85,
    metalness: 0.04,
  });
  atmosphere.registerWetRoadMaterial(serviceRoadMat, 0.85);

  const redCurbMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.8 });

  for (const way of SRMU_GEO.service_roads) {
    const isOneWay = way.tags.oneway === 'yes';
    const width = isOneWay ? 5.2 : 6.0;
    const mesh = buildRoadRibbon(way.points, width, 0.032, serviceRoadMat, 0.14);
    if (mesh) verifiedGroup.add(mesh);

    // Real red-painted campus curbs observed in g_ZnDDyLUTE_3.jpg
    const curb = buildRoadRibbon(way.points, width + 0.35, 0.024, redCurbMat, 0.14);
    if (curb) verifiedGroup.add(curb);
  }

  // 2. VERIFIED: Central Roundabout (way 1362556683, Ø18.54m)
  const [rbX, rbZ] = SRMU_GEO.roundabout.center;
  const rbIsland = new THREE.Mesh(
    new THREE.CylinderGeometry(6.2, 6.6, 0.35, 28),
    new THREE.MeshStandardMaterial({ color: 0x3b7a35, roughness: 0.9 })
  );
  rbIsland.position.set(rbX, 0.18, rbZ);
  rbIsland.receiveShadow = true;
  verifiedGroup.add(rbIsland);

  const rbCurb = new THREE.Mesh(
    new THREE.TorusGeometry(6.4, 0.25, 8, 32),
    redCurbMat
  );
  rbCurb.rotation.x = Math.PI / 2;
  rbCurb.position.set(rbX, 0.22, rbZ);
  verifiedGroup.add(rbCurb);

  // 3. VERIFIED MAIN ENTRANCE GATE (g_ZnDDyLUTE_maxres.jpg + vs_TEm1_XS8_1.jpg + OSM gate nodes)
  const [gx, gz] = SRMU_GEO.gate.center;
  const gSpan = SRMU_GEO.gate.span_m; // 13.39m
  const gAngle = SRMU_GEO.gate.angle_rad; // -24.9°

  const gateGroup = new THREE.Group();
  gateGroup.position.set(gx, 0, gz);
  gateGroup.rotation.y = -gAngle;

  const creamConcrete = new THREE.MeshStandardMaterial({
    map: textures.wall,
    color: 0xd9cfc2,
    roughness: 0.78,
  });
  const stonePierMat = new THREE.MeshStandardMaterial({
    map: textures.stackedStone,
    roughness: 0.85,
  });
  const darkMonolithMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.55 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x3b2316, metalness: 0.65, roughness: 0.4 });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.16,
  });

  // Tall dark-charcoal backing monolith behind central V-pier
  const monolith = new THREE.Mesh(new THREE.BoxGeometry(5.6, 8.6, 1.4), darkMonolithMat);
  monolith.position.set(0, 4.3, -1.0);
  monolith.castShadow = true;
  gateGroup.add(monolith);

  // Stacked-stone inner central pier
  const centerPier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 6.2, 1.6), stonePierMat);
  centerPier.position.set(0, 3.1, 0);
  centerPier.castShadow = true;
  gateGroup.add(centerPier);

  // Iconic V-shaped angled beige concrete portal arms (seen in g_ZnDDyLUTE_maxres.jpg)
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.45, 7.6, 1.7), creamConcrete);
    arm.position.set(side * 2.5, 3.4, 0.25);
    arm.rotation.z = -side * 0.44;
    arm.castShadow = true;
    gateGroup.add(arm);

    // Outer supporting pillar
    const outerP = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6.6, 2.0), creamConcrete);
    outerP.position.set(side * (gSpan * 0.5 + 2.4), 3.3, 0);
    outerP.castShadow = true;
    gateGroup.add(outerP);
  }

  // Wide horizontal concrete fascia beam
  const beamW = gSpan + 9.2;
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(beamW, 1.15, 2.1), creamConcrete);
  topBeam.position.set(0, 6.85, 0.2);
  topBeam.castShadow = true;
  gateGroup.add(topBeam);

  // Raised 3D-style metallic silver lettering sitting DIRECTLY ON TOP of the beam
  const lettersCanvas = document.createElement('canvas');
  lettersCanvas.width = 1024;
  lettersCanvas.height = 128;
  const lCtx = lettersCanvas.getContext('2d');
  lCtx.clearRect(0, 0, 1024, 128);
  lCtx.fillStyle = '#e5e7eb';
  lCtx.strokeStyle = '#334155';
  lCtx.lineWidth = 4;
  lCtx.textAlign = 'center';
  lCtx.textBaseline = 'middle';
  lCtx.font = 'bold 54px "Segoe UI", sans-serif';
  lCtx.strokeText('SHRI RAMSWAROOP MEMORIAL UNIVERSITY', 512, 68, 990);
  lCtx.fillText('SHRI RAMSWAROOP MEMORIAL UNIVERSITY', 512, 68, 990);
  const lettersTex = new THREE.CanvasTexture(lettersCanvas);
  lettersTex.colorSpace = THREE.SRGBColorSpace;
  const lettersPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(beamW - 1.0, 1.55),
    new THREE.MeshStandardMaterial({
      map: lettersTex,
      transparent: true,
      alphaTest: 0.2,
      metalness: 0.85,
      roughness: 0.22,
      side: THREE.DoubleSide,
    })
  );
  lettersPlane.position.set(0, 8.1, 0.95);
  gateGroup.add(lettersPlane);

  // Dark-brown vertical-slat iron/steel main gates (from g_ZnDDyLUTE_1.jpg)
  for (const side of [-1, 1]) {
    const gateFrame = new THREE.Group();
    gateFrame.position.set(side * (gSpan * 0.28 + 1.0), 0, -0.1);
    for (let sx = -2.4; sx <= 2.4; sx += 0.48) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.8, 0.08), darkSteelMat);
      slat.position.set(sx, 1.4, 0);
      gateFrame.add(slat);
    }
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.14, 0.12), darkSteelMat);
    railTop.position.set(0, 2.75, 0);
    gateFrame.add(railTop);
    if (side === -1) gateFrame.rotation.y = 0.85; // entry gate open
    gateGroup.add(gateFrame);
  }

  // Front Forecourt Parking Plaza (seen in vs_TEm1_XS8_1.jpg)
  const forecourt = new THREE.Mesh(
    new THREE.BoxGeometry(42, 0.08, 16),
    new THREE.MeshStandardMaterial({ map: textures.pavement, roughness: 0.85 })
  );
  forecourt.position.set(0, 0.04, 9.5);
  forecourt.receiveShadow = true;
  gateGroup.add(forecourt);

  // Parked cars (right side of forecourt) & scooters/bikes silhouette (left side)
  const carCols = [0x0f172a, 0xe2e8f0, 0x334155, 0xb91c1c];
  for (let i = 0; i < 4; i++) {
    const c = createVehicle(carCols[i], 6 + i * 3.4, 11.5, Math.PI / 2);
    c.mesh.scale.setScalar(0.88);
    gateGroup.add(c.mesh);
  }

  // Flanking white curved low boundary wing walls (vs_TEm1_XS8_1.jpg)
  const whiteWallMat = new THREE.MeshStandardMaterial({ map: textures.wall, color: 0xf4f2ed, roughness: 0.8 });
  for (const [wx, ww] of [[-46, 68], [46, 68]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.2, 0.5), whiteWallMat);
    wall.position.set(wx, 1.1, 0);
    wall.castShadow = true;
    gateGroup.add(wall);
  }

  // Curved Terracotta-Red Mosaic Signage Wall (vs_TEm1_XS8_maxres.jpg) inside entry plaza right
  const redWallGeo = new THREE.CylinderGeometry(16, 16, 4.2, 24, 1, true, -0.45, 0.9);
  const redWallMat = new THREE.MeshStandardMaterial({
    map: textures.redMosaic,
    roughness: 0.35,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const redWall = new THREE.Mesh(redWallGeo, redWallMat);
  redWall.position.set(16, 2.1, -18);
  redWall.rotation.y = Math.PI * 0.25;
  gateGroup.add(redWall);

  // Black granite base plinth on red wall
  const redPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(16.05, 16.05, 0.38, 24, 1, true, -0.45, 0.9),
    darkMonolithMat
  );
  redPlinth.position.set(16, 0.19, -18);
  redPlinth.rotation.y = Math.PI * 0.25;
  gateGroup.add(redPlinth);

  // Stacked 3-line chrome lettering on curved red mosaic wall
  const redSignCanvas = document.createElement('canvas');
  redSignCanvas.width = 1024;
  redSignCanvas.height = 384;
  const rsCtx = redSignCanvas.getContext('2d');
  rsCtx.clearRect(0, 0, 1024, 384);
  rsCtx.fillStyle = '#f1f5f9';
  rsCtx.strokeStyle = '#475569';
  rsCtx.lineWidth = 5;
  rsCtx.font = 'bold 82px "Segoe UI", sans-serif';
  rsCtx.textAlign = 'left';
  rsCtx.strokeText('SHRI', 80, 105);
  rsCtx.fillText('SHRI', 80, 105);
  rsCtx.strokeText('RAMSWAROOP', 80, 200);
  rsCtx.fillText('RAMSWAROOP', 80, 200);
  rsCtx.strokeText('MEMORIAL UNIVERSITY', 80, 295, 880);
  rsCtx.fillText('MEMORIAL UNIVERSITY', 80, 295, 880);
  const redSignTex = new THREE.CanvasTexture(redSignCanvas);
  redSignTex.colorSpace = THREE.SRGBColorSpace;
  const redLetters = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 4.1),
    new THREE.MeshStandardMaterial({
      map: redSignTex,
      transparent: true,
      alphaTest: 0.2,
      metalness: 0.92,
      roughness: 0.14,
      side: THREE.DoubleSide,
    })
  );
  redLetters.position.set(22.5, 2.2, -5.2);
  redLetters.rotation.y = -0.35;
  gateGroup.add(redLetters);

  verifiedGroup.add(gateGroup);
  buildings.push({ id: 'gate', name: 'SRMU Main Gate (Video + OSM)', x: gx, z: gz, radius: 18, verified: true });
  buildings.push({ id: 'roundabout', name: 'Central Roundabout (OSM)', x: rbX, z: rbZ, radius: 14, verified: true });

  // 4. Streetlamps along Main Divided Avenue (verified ways 1362556681 / 1362556682)
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
  const mainAve = SRMU_GEO.service_roads.find((w) => w.id === 1362556681)?.points || [];
  for (let i = 1; i < mainAve.length; i += 2) {
    const [px, pz] = mainAve[i];
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.8, 8), lampPoleMat);
    pole.position.set(px - 4.0, 2.4, pz);
    pole.castShadow = true;
    verifiedGroup.add(pole);

    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfff3d1, emissive: 0xffcf75, emissiveIntensity: 0.2 })
    );
    globe.position.set(px - 4.0, 4.9, pz);
    verifiedGroup.add(globe);

    if (i < 9) {
      const pt = new THREE.PointLight(0xffcf75, 0, 18, 1.5);
      pt.position.set(px - 4.0, 4.7, pz);
      verifiedGroup.add(pt);
      campusLampLights.push(pt);
    }
  }

  // 5. CAMPUS BUILDINGS (Using REAL visible colors/styles from official videos!)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e3a5f,
    metalness: 0.25,
    roughness: 0.08,
    clearcoat: 1.0,
    emissive: 0xffd28a,
    emissiveIntensity: 0.05,
  });
  nightWindows.push(glassMat);

  // 5a. 2-Storey Cream Admin / Reception Building + Circular Stepped Plaza (vs_TEm1_XS8_1.jpg & 2.jpg)
  const adminGroup = new THREE.Group();
  adminGroup.position.set(-14, 0, 20);
  adminGroup.rotation.y = 0.42;

  const adminMat = new THREE.MeshStandardMaterial({ map: textures.wall, color: 0xe6dcc8, roughness: 0.78 });
  const adminMain = new THREE.Mesh(new THREE.BoxGeometry(24, 8.2, 13), adminMat);
  adminMain.position.set(0, 4.1, 0);
  adminMain.castShadow = true;
  adminMain.receiveShadow = true;
  adminGroup.add(adminMain);

  // Tall thick rectangular cream portico pillars & flat overhang fascia
  const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.6, 8.5), adminMat);
  porticoRoof.position.set(14.0, 7.2, 0.5);
  porticoRoof.castShadow = true;
  adminGroup.add(porticoRoof);

  for (let i = 0; i < 3; i++) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.4, 1.1), adminMat);
    col.position.set(18.8, 3.2, -2.8 + i * 3.3);
    col.castShadow = true;
    adminGroup.add(col);
  }

  // Circular stepped lawn plaza right in front of Admin (vs_TEm1_XS8_1.jpg)
  for (let r = 0; r < 3; r++) {
    const step = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5 - r * 1.4, 8.8 - r * 1.4, 0.35, 28),
      new THREE.MeshStandardMaterial({ color: r % 2 === 0 ? 0x3b7a35 : 0xd6d3cb, roughness: 0.88 })
    );
    step.position.set(10, 0.18 + r * 0.25, 14);
    adminGroup.add(step);
  }
  approxBuildingsGroup.add(adminGroup);
  buildings.push({ id: 'b4', name: 'Admin & Reception Block (Video Ref)', x: -14, z: 20, radius: 16, verified: true });

  // Helper for multi-storey blocks styled from verified video frames
  function addStyledBlock(id, name, sub, x, z, w, h, d, bodyHex, accentHex, opts = {}) {
    const bGroup = new THREE.Group();
    bGroup.position.set(x, 0, z);
    bGroup.rotation.y = opts.rotY || 0;

    const wallMat = new THREE.MeshStandardMaterial({ map: textures.wall, color: bodyHex, roughness: 0.8 });
    const accMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.6 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    bGroup.add(body);

    // Architectural vertical accent stripe bays (Pharmacy yellow / Green block / Blue stairwell)
    if (opts.stripe === 'vertical') {
      for (let sx = -w * 0.3; sx <= w * 0.3; sx += w * 0.3) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h - 1.2, d + 0.16), accMat);
        band.position.set(sx, h / 2, 0);
        bGroup.add(band);
      }
    } else if (opts.stripe === 'core') {
      const core = new THREE.Mesh(new THREE.BoxGeometry(5.2, h + 1.8, d + 1.4), accMat);
      core.position.set(-w * 0.18, (h + 1.8) / 2, 0.4);
      core.castShadow = true;
      bGroup.add(core);
    }

    // Dual rooftop angled blue solar panel arrays (EXACTLY seen in vs_TEm1_XS8_3.jpg!)
    if (opts.solar) {
      const solMat = new THREE.MeshStandardMaterial({
        map: textures.solarPanel,
        metalness: 0.72,
        roughness: 0.22,
      });
      for (const sz of [-d * 0.22, d * 0.22]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.2, 4.2), solMat);
        panel.position.set(0, h + 0.9, sz);
        panel.rotation.x = 0.28;
        bGroup.add(panel);
      }
    }

    // Window grid
    const floors = Math.floor(h / 3.6);
    const cols = Math.max(3, Math.floor(w / 4.4));
    for (let fl = 0; fl < floors; fl++) {
      for (let c = 0; c < cols; c++) {
        const wx = -w / 2 + 2.4 + c * ((w - 4.8) / Math.max(1, cols - 1));
        const wy = 2.2 + fl * 3.4;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.55), glassMat);
        win.position.set(wx, wy, d / 2 + 0.09);
        bGroup.add(win);
      }
    }

    // Subtle amber wireframe outline indicating unverified exact footprint/label
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.5, h + 0.5, d + 0.5)),
      new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.45 })
    );
    outline.position.y = h / 2;
    bGroup.add(outline);

    // Block label signboard
    const signTex = createSignTexture(name, sub, '#0f294a', '#ffffff', '#fbbf24');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(w - 2, 10.5), 1.35, 0.22),
      new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.16 })
    );
    sign.position.set(0, 4.8, d / 2 + 0.24);
    bGroup.add(sign);

    approxBuildingsGroup.add(bGroup);
    buildings.push({ id, name: `${name} (Approx. Label/Footprint)`, x, z, radius: Math.max(w, d) * 0.62, verified: false });
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }

  // Real visible block facade styles from vs_TEm1_XS8_2.jpg, 3.jpg & g_ZnDDyLUTE_maxres.jpg!
  addStyledBlock('b1', 'WHITE & BLUE BLOCK (B1?)', 'Core Stairwell · Video Ref vs_TEm1_XS8_3', -32, -26, 26, 21.0, 14, 0xf1f5f9, 0x3b82f6, { stripe: 'core' });
  addStyledBlock('b2', 'BEIGE SOLAR BLOCK (B2?)', 'Dual Rooftop Solar · vs_TEm1_XS8_3', 58, -42, 26, 20.5, 14, 0xe8d9be, 0x9c8260, { solar: true });
  addStyledBlock('b3', 'PHARMACY (WHITE/YELLOW)', 'Ref: g_ZnDDyLUTE_maxres.jpg', -82, -88, 24, 17.5, 13, 0xfafaf9, 0xf59e0b, { stripe: 'vertical' });
  addStyledBlock('library', 'PASTEL-GREEN BLOCK', 'Ref: vs_TEm1_XS8_2.jpg', -18, -68, 28, 19.0, 14, 0xeef2f1, 0x86c99a, { stripe: 'vertical' });
  addStyledBlock('b5', 'B.TECH (BLUE-GREY)', 'Ref: g_ZnDDyLUTE_maxres.jpg', -145, -148, 24, 21.5, 13, 0xb6c0d1, 0x8290a8, { stripe: 'core' });
  addStyledBlock('canteen', 'CAMPUS CANTEEN', 'Approx. Footprint — Needs Photo', 14, -26, 16, 5.2, 11, 0xf4efe6, 0x991b1b);
  addStyledBlock('hostel_b', 'BOYS HOSTEL', 'Approx. Footprint — Needs Photo', -122, -320, 32, 15.0, 14, 0xebe6dc, 0x475569);
  addStyledBlock('hostel_g', 'GIRLS HOSTEL', 'Approx. Footprint — Needs Photo', -218, -338, 30, 15.0, 14, 0xf4efe6, 0x9d174d);

  // Sports Ground (approx. location)
  const court = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.08, 18),
    new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.78 })
  );
  court.position.set(-18, 0.04, -278);
  approxBuildingsGroup.add(court);
  buildings.push({ id: 'sports', name: 'Sports Ground (Approx.)', x: -18, z: -278, radius: 18, verified: false });

  atmosphere.registerNightHook((nightFactor) => {
    for (const w of nightWindows) w.emissiveIntensity = 0.05 + nightFactor * 0.65;
    for (const l of campusLampLights) l.intensity = nightFactor * 12.0;
  });

  return {
    colliders,
    buildings,
    setShowApproxBuildings(show) {
      approxBuildingsGroup.visible = show;
    },
  };
}
