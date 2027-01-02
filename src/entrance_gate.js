import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function createStonePierTexture() {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#6c5a4a';
  ctx.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 24) {
    let x = (y % 48 === 0) ? 0 : -24;
    while (x < 256) {
      const w = 44 + ((x * 7 + y * 3) % 36);
      const s = 92 + ((x * 11 + y * 5) % 44);
      ctx.fillStyle = `rgb(${s + 14},${s + 4},${s - 8})`;
      ctx.fillRect(x + 2, y + 2, w - 4, 20);
      x += w;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function createBarrierStripeTexture() {
  const [c, ctx] = makeCanvas(256, 32);
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? '#dc2626' : '#f8fafc';
    ctx.fillRect(x, 0, 32, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMedallionTexture() {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f3d160';
  ctx.font = 'bold 28px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SRMU', 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Completes the SRMU Main Gate with missing hinge piers, right canopy support column,
 * east perimeter extension fence, lighting, boom barrier, and automatic double
 * wrought-iron swing gates that open smoothly when the player approaches.
 */
export function buildAnimatedEntranceGate(scene, wallGrid, atmosphere, toastFn = null) {
  // Exact world coordinates measured from SRMU_Campus_With_Gillu.glb
  const leftHinge = new THREE.Vector2(75.22, 205.18);
  const rightHinge = new THREE.Vector2(79.55, 203.65);
  const dx = rightHinge.x - leftHinge.x;
  const dz = rightHinge.y - leftHinge.y;
  const openingWidth = Math.hypot(dx, dz); // ~4.59 m
  const leafWidth = openingWidth / 2 - 0.04;
  const gateAngleY = -Math.atan2(dz, dx); // aligns local +X from leftHinge -> rightHinge
  const centerX = (leftHinge.x + rightHinge.x) / 2;
  const centerZ = (leftHinge.y + rightHinge.y) / 2;

  const group = new THREE.Group();
  group.name = 'SRMU_Animated_Entrance_Gate';

  const stoneMat = new THREE.MeshStandardMaterial({
    map: createStonePierTexture(),
    roughness: 0.85,
    metalness: 0.04,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e2128,
    roughness: 0.42,
    metalness: 0.78,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.28,
    metalness: 0.85,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x2c3038,
    roughness: 0.36,
    metalness: 0.82,
  });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x8f3428, roughness: 0.65 });
  const barrierMat = new THREE.MeshStandardMaterial({
    map: createBarrierStripeTexture(),
    roughness: 0.45,
  });
  const medallionMat = new THREE.MeshStandardMaterial({
    map: createMedallionTexture(),
    roughness: 0.35,
    metalness: 0.65,
  });

  // Status indicator light (red = closed, green = opening/open)
  const statusMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });

  // 1. Complete missing left & right stone hinge piers (right pier also supports Canopy_Right!)
  const addPier = (x, z, h, isRight) => {
    const pier = new THREE.Group();
    pier.position.set(x, 0, z);
    pier.rotation.y = gateAngleY;

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.55, 0.92), darkMetalMat);
    base.position.y = 0.275;
    base.castShadow = true;
    base.receiveShadow = true;
    pier.add(base);

    const col = new THREE.Mesh(new THREE.BoxGeometry(0.76, h, 0.76), stoneMat);
    col.position.y = h / 2;
    col.castShadow = true;
    col.receiveShadow = true;
    pier.add(col);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.96), capMat);
    cap.position.y = h + 0.11;
    cap.castShadow = true;
    pier.add(cap);

    // Subtle status beacon on top front face
    if (isRight) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.14), statusMat);
      lamp.position.set(0, 2.95, 0.42);
      pier.add(lamp);
    }

    group.add(pier);
    if (wallGrid) wallGrid.addCircle(x, z, 0.46);
  };

  addPier(leftHinge.x, leftHinge.y, 4.45, false);
  addPier(rightHinge.x, rightHinge.y, 4.55, true);

  // Small protective bollards flanking outer road approach
  for (const [bx, bz] of [[75.9, 206.8], [80.3, 205.2]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.85, 10), darkMetalMat);
    b.position.set(bx, 0.425, bz);
    b.castShadow = true;
    group.add(b);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.14, 10), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.4 }));
    band.position.set(bx, 0.68, bz);
    group.add(band);
  }

  // Overhead canopy warm glow bar lighting the gate archway
  const canopyGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff3cf,
    emissive: 0xffd580,
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });
  const glowBar = new THREE.Mesh(new THREE.BoxGeometry(openingWidth + 1.2, 0.10, 0.22), canopyGlowMat);
  glowBar.position.set(centerX, 4.42, centerZ);
  glowBar.rotation.y = gateAngleY;
  group.add(glowBar);

  if (atmosphere) {
    atmosphere.registerNightHook((nightFactor) => {
      canopyGlowMat.emissiveIntensity = 0.25 + nightFactor * 2.2;
    });
  }

  // 2. Build one wrought-iron decorative gate leaf extending from local x=0 to x=dir*leafWidth
  const buildGateLeaf = (dir) => {
    const leaf = new THREE.Group();
    const h = 2.52;
    const midX = (dir * leafWidth) / 2;

    // Outer box frame
    const stileA = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.09), ironMat);
    stileA.position.set(dir * 0.05, h / 2 + 0.08, 0);
    stileA.castShadow = true;
    leaf.add(stileA);

    const stileB = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.09), ironMat);
    stileB.position.set(dir * (leafWidth - 0.05), h / 2 + 0.08, 0);
    stileB.castShadow = true;
    leaf.add(stileB);

    for (const ry of [0.22, 0.88, 1.95, h - 0.02]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(leafWidth, 0.085, 0.075), ironMat);
      rail.position.set(midX, ry, 0);
      rail.castShadow = true;
      leaf.add(rail);
    }

    // Solid dark sheet lower kick plate
    const kick = new THREE.Mesh(new THREE.BoxGeometry(leafWidth - 0.08, 0.62, 0.04), ironMat);
    kick.position.set(midX, 0.55, 0);
    kick.castShadow = true;
    kick.receiveShadow = true;
    leaf.add(kick);

    // Vertical wrought-iron bars with golden spear finials
    const barCount = 9;
    for (let i = 1; i < barCount; i++) {
      const bx = dir * (i / barCount) * leafWidth;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, h - 0.14, 6), ironMat);
      bar.position.set(bx, h / 2 + 0.1, 0);
      bar.castShadow = true;
      leaf.add(bar);

      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.18, 6), goldMat);
      spear.position.set(bx, h + 0.16, 0);
      leaf.add(spear);
    }

    // Gold decorative SRMU medallion centered on leaf
    const med = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 18), medallionMat);
    med.rotation.x = Math.PI / 2;
    med.position.set(midX, 1.48, 0);
    leaf.add(med);

    // Small ground wheel near swinging edge
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), darkMetalMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(dir * (leafWidth - 0.22), 0.09, 0);
    leaf.add(wheel);

    return leaf;
  };

  // Hinged double doors aligned strictly along the gate line
  const leftPivot = new THREE.Group();
  leftPivot.position.set(leftHinge.x, 0, leftHinge.y);
  leftPivot.rotation.y = gateAngleY;
  leftPivot.add(buildGateLeaf(1));
  group.add(leftPivot);

  const rightPivot = new THREE.Group();
  rightPivot.position.set(rightHinge.x, 0, rightHinge.y);
  rightPivot.rotation.y = gateAngleY;
  rightPivot.add(buildGateLeaf(-1));
  group.add(rightPivot);

  // 3. Automatic striped security boom barrier right inside the right pier
  const boomBase = new THREE.Group();
  boomBase.position.set(rightHinge.x + 0.35, 0, rightHinge.y + 1.05);
  boomBase.rotation.y = gateAngleY;
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.05, 0.36), new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.3 }));
  housing.position.y = 0.525;
  housing.castShadow = true;
  boomBase.add(housing);

  const boomPivot = new THREE.Group();
  boomPivot.position.set(-0.08, 0.92, 0);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(openingWidth - 0.35, 0.09, 0.07), barrierMat);
  arm.position.set(-(openingWidth - 0.35) / 2, 0, 0);
  arm.castShadow = true;
  boomPivot.add(arm);
  boomBase.add(boomPivot);
  group.add(boomBase);

  // 4. Complete unfinished East fence gap between GLB East2_Rail end (95.7, 200.2) and East boundary wall (128, 189)
  const fx1 = 95.6, fz1 = 199.0;
  const fx2 = 128.0, fz2 = 188.0;
  const fLen = Math.hypot(fx2 - fx1, fz2 - fz1);
  const fence = new THREE.Group();
  fence.position.set((fx1 + fx2) / 2, 0, (fz1 + fz2) / 2);
  fence.rotation.y = -Math.atan2(fz2 - fz1, fx2 - fx1);

  const fBase = new THREE.Mesh(new THREE.BoxGeometry(fLen, 0.95, 0.42), stoneMat);
  fBase.position.y = 0.475;
  fBase.castShadow = true;
  fBase.receiveShadow = true;
  fence.add(fBase);
  for (const ry of [1.1, 2.45]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(fLen, 0.08, 0.08), ironMat);
    r.position.y = ry;
    fence.add(r);
  }
  const fBars = Math.floor(fLen / 0.55);
  for (let i = 0; i <= fBars; i++) {
    const bx = -fLen / 2 + (i / fBars) * fLen;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.5, 5), ironMat);
    b.position.set(bx, 1.78, 0);
    fence.add(b);
  }
  group.add(fence);
  if (wallGrid) wallGrid.addSegment(fx1, fz1, fx2, fz2);

  scene.add(group);

  // 5. Dynamic gate state & collider hook (blocks when closed, opens automatically when player approaches!)
  let openAmount = 0.0; // 0 = closed, 1 = fully open inward
  let welcomedOnce = false;
  let wasOpen = false;
  const maxSwing = Math.PI * 0.52; // ~94° smoothly inward into SRMU

  const dynamicGateSeg = {
    active: true,
    x1: leftHinge.x,
    z1: leftHinge.y,
    x2: rightHinge.x,
    z2: rightHinge.y,
  };
  if (wallGrid && typeof wallGrid.addDynamicSegment === 'function') {
    wallGrid.addDynamicSegment(dynamicGateSeg);
  }

  return {
    group,
    getOpenAmount: () => openAmount,
    isOpen: () => openAmount > 0.55,
    update(dt, playerPos) {
      const dist = Math.hypot(playerPos.x - centerX, playerPos.z - centerZ);
      const shouldOpen = dist < 13.5;
      const target = shouldOpen ? 1.0 : 0.0;

      openAmount += (target - openAmount) * Math.min(1, dt * 4.5);
      if (Math.abs(target - openAmount) < 0.005) openAmount = target;

      // Both iron doors swing smoothly INWARD (-Z, toward Gillu statue!)
      leftPivot.rotation.y = gateAngleY + openAmount * maxSwing;
      rightPivot.rotation.y = gateAngleY - openAmount * maxSwing;

      // Security boom barrier lifts smoothly straight up
      boomPivot.rotation.z = -openAmount * (Math.PI * 0.45);

      // Unlock collision promptly once doors begin swinging wide so player enters seamlessly
      const passable = openAmount > 0.35;
      dynamicGateSeg.active = !passable;

      if (shouldOpen) {
        statusMat.color.setHex(0x22c55e);
        statusMat.emissive.setHex(0x22c55e);
      } else {
        statusMat.color.setHex(0xef4444);
        statusMat.emissive.setHex(0xef4444);
      }

      if (shouldOpen && !wasOpen && !welcomedOnce && dist < 11.5) {
        welcomedOnce = true;
        if (toastFn) toastFn('Main Gate Opening — Welcome to SRMU!');
      }
      wasOpen = shouldOpen;
    },
  };
}
