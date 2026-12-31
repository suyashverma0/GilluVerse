import * as THREE from 'three';
import { createSignTexture } from './textures.js';
import { SRMU_GEO } from './srmu_geo_data.js';
import { buildRoadRibbon, samplePolyline } from './road_builder.js';

/**
 * Builds the REAL Lucknow-Deva Road (MDR88C) and surrounding Hadauri/Tindola
 * road network directly from verified OpenStreetMap polylines (ODbL 1.0).
 */
export function buildCityApproach(scene, textures, atmosphere) {
  const group = new THREE.Group();
  scene.add(group);

  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.85,
    metalness: 0.04,
  });
  atmosphere.registerWetRoadMaterial(roadMat, 0.85);

  const secondaryMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughness: 0.9,
    metalness: 0.02,
    color: 0xc8ccd2,
  });

  // 1. Real MDR88C (Lucknow-Deva Road, 2 lanes, ~10m wide)
  const mainTrack = SRMU_GEO.mdr88c[0]?.points || [];
  for (const way of SRMU_GEO.mdr88c) {
    const m = buildRoadRibbon(way.points, 10.2, 0.03, roadMat, 0.09);
    if (m) group.add(m);

    // Subtle yellow center divider line along MDR88C
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
    const centerLine = buildRoadRibbon(way.points, 0.18, 0.045, lineMat, 0.2);
    if (centerLine) group.add(centerLine);
  }

  // 2. Real surrounding Tindola / Hadauri unclassified & tertiary roads
  for (const way of SRMU_GEO.surrounding_roads) {
    const w = way.tags.highway === 'tertiary' ? 7.0 : 5.2;
    const m = buildRoadRibbon(way.points, w, 0.02, secondaryMat, 0.1);
    if (m) group.add(m);
  }

  // 3. Streetlights & Electric Poles with sagging wires along MDR88C near SRMU Gate
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.35 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1e293b });
  const lampBulbs = [];
  const lampLights = [];
  const polePoints = [];

  if (mainTrack.length >= 2) {
    for (let u = 0.22; u <= 0.78; u += 0.055) {
      const s = samplePolyline(mainTrack, u);
      // Offset 6.5m to the SE (outside) edge of MDR88C
      const nx = Math.cos(s.angle);
      const nz = -Math.sin(s.angle);
      const px = s.x + nx * 6.5;
      const pz = s.z + nz * 6.5;
      polePoints.push(new THREE.Vector3(px, 6.2, pz));

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.4, 8), poleMat);
      pole.position.set(px, 3.2, pz);
      pole.castShadow = true;
      group.add(pole);

      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfff3d1,
        emissive: 0xffd27d,
        emissiveIntensity: 0.1,
      });
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.25), bulbMat);
      bulb.position.set(px - nx * 1.1, 6.1, pz - nz * 1.1);
      group.add(bulb);
      lampBulbs.push(bulbMat);

      if (Math.hypot(px - 45, pz - 24) < 90) {
        const pt = new THREE.PointLight(0xffcf75, 0, 26, 1.5);
        pt.position.set(px - nx * 1.2, 5.8, pz - nz * 1.2);
        group.add(pt);
        lampLights.push(pt);
      }
    }

    for (let i = 0; i < polePoints.length - 1; i++) {
      const a = polePoints[i];
      const b = polePoints[i + 1];
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= 0.7;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(10)), wireMat));
    }
  }

  // 4. Verified Milestone / Road Sign along MDR88C facing SRMU gate
  const signPost = new THREE.Group();
  signPost.position.set(66, 0, 44);
  signPost.rotation.y = Math.atan2(-20, -24);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 1.4, 0.2),
    new THREE.MeshStandardMaterial({
      map: createSignTexture('LUCKNOW – DEVA RD (MDR88C)', 'SRMU MAIN GATE AHEAD · HADAURI', '#065f46', '#ffffff', '#fde047'),
      roughness: 0.35,
    })
  );
  signBoard.position.y = 3.1;
  signPost.add(signBoard);
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 8), poleMat);
  postL.position.set(-1.6, 1.6, 0);
  const postR = postL.clone();
  postR.position.x = 1.6;
  signPost.add(postL, postR);
  group.add(signPost);

  // 5. Moving vehicles travelling accurately along the real MDR88C polyline
  const vehicles = [];
  if (mainTrack.length >= 2) {
    const specs = [
      { color: 0x1d4ed8, t: 0.15, speed: 0.018, lane: 2.3 },
      { color: 0xdc2626, t: 0.72, speed: -0.02, lane: -2.3 },
      { color: 0xe2e8f0, t: 0.45, speed: 0.015, lane: 2.3 },
    ];
    for (const sp of specs) {
      const car = createVehicle(sp.color, 0, 0, 0);
      group.add(car.mesh);
      vehicles.push({ ...sp, mesh: car.mesh });
    }
  }

  atmosphere.registerNightHook((nightFactor) => {
    for (const b of lampBulbs) b.emissiveIntensity = 0.15 + nightFactor * 2.4;
    for (const l of lampLights) l.intensity = nightFactor * 18.0;
  });

  return {
    update(dt) {
      for (const v of vehicles) {
        v.t += v.speed * dt;
        if (v.t > 1) v.t = 0;
        if (v.t < 0) v.t = 1;
        const s = samplePolyline(mainTrack, v.t);
        const nx = Math.cos(s.angle);
        const nz = -Math.sin(s.angle);
        v.mesh.position.set(s.x + nx * v.lane, 0, s.z + nz * v.lane);
        v.mesh.rotation.y = v.speed >= 0 ? s.angle - Math.PI / 2 : s.angle + Math.PI / 2;
      }
    },
  };
}

export function createVehicle(colorHex, x, z, rotY = 0) {
  const car = new THREE.Group();
  car.position.set(x, 0, z);
  car.rotation.y = rotY;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.85,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const cabinGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.2,
    roughness: 0.05,
    clearcoat: 1.0,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.72, 1.85), paintMat);
  body.position.y = 0.62;
  body.castShadow = true;
  car.add(body);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.62, 1.6), cabinGlassMat);
  cabin.position.set(-0.2, 1.25, 0);
  cabin.castShadow = true;
  car.add(cabin);

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14);
  wheelGeo.rotateX(Math.PI / 2);
  for (const [wx, wz] of [[-1.3, 0.92], [1.3, 0.92], [-1.3, -0.92], [1.3, -0.92]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.34, wz);
    w.castShadow = true;
    car.add(w);
  }

  return { mesh: car };
}
