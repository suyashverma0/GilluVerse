import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { upgradeGLBMaterial } from './map_textures.js';
import { CAMPUS_BOUNDS } from './campus_foliage.js';

export const CAMPUS_GLB_URL = './SRMU_3D_Campus/Exports/GLB/SRMU_Campus_With_Gillu.glb';

// Exact landmark coordinates verified directly from SRMU_Campus_With_Gillu.glb
export const CAMPUS_LANDMARKS = [
  { id: 'gate', name: 'SRMU Main Gate', x: 77.4, z: 204.8, radius: 14 },
  { id: 'gillu', name: 'Gillu Mascot Plaza', x: 64.9, z: 162.9, radius: 12 },
  { id: 'admin', name: 'Administrative Block', x: 35.0, z: 168.0, radius: 22 },
  { id: 'grey_b', name: 'Academic Block B', x: -34.0, z: 68.0, radius: 26 },
  { id: 'legal', name: 'Institute of Legal Studies', x: 33.0, z: 29.0, radius: 22 },
  { id: 'kiosk', name: 'Nescafé Campus Kiosk', x: 52.4, z: 31.2, radius: 8 },
  { id: 'gargi', name: 'Gargi Girls Hostel', x: -185.0, z: -280.0, radius: 34 },
];

// Spatial hash grid for ultra-fast 2D wall-segment collision detection
class WallSpatialGrid {
  constructor(cellSize = 6.0) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.circles = [];
    this.dynamicSegments = [];
    this.segmentCount = 0;
  }

  addDynamicSegment(segObj) {
    this.dynamicSegments.push(segObj);
  }

  _key(cx, cz) {
    return `${cx},${cz}`;
  }

  addSegment(x1, z1, x2, z2) {
    const minCX = Math.floor(Math.min(x1, x2) / this.cellSize);
    const maxCX = Math.floor(Math.max(x1, x2) / this.cellSize);
    const minCZ = Math.floor(Math.min(z1, z2) / this.cellSize);
    const maxCZ = Math.floor(Math.max(z1, z2) / this.cellSize);
    const seg = [x1, z1, x2, z2];
    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const k = this._key(cx, cz);
        let list = this.cells.get(k);
        if (!list) {
          list = [];
          this.cells.set(k, list);
        }
        list.push(seg);
      }
    }
    this.segmentCount++;
  }

  addCircle(x, z, radius) {
    this.circles.push({ x, z, r: radius });
  }

  _distSqPointToSeg(px, pz, x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1e-8) return (px - x1) * (px - x1) + (pz - z1) * (pz - z1);
    let t = ((px - x1) * dx + (pz - z1) * dz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = x1 + t * dx;
    const cz = z1 + t * dz;
    return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
  }

  collides(x, z, radius = 0.52) {
    // Check dynamic barriers (e.g. automatic Main Gate doors when closed)
    const rSq = radius * radius;
    for (const d of this.dynamicSegments) {
      if (!d.active) continue;
      if (this._distSqPointToSeg(x, z, d.x1, d.z1, d.x2, d.z2) < rSq) return true;
    }

    // Check circular colliders (e.g. Gillu pedestal striped kerb ring)
    for (const c of this.circles) {
      const dx = x - c.x;
      const dz = z - c.z;
      const rr = c.r + radius;
      if (dx * dx + dz * dz < rr * rr) return true;
    }

    const minCX = Math.floor((x - radius) / this.cellSize);
    const maxCX = Math.floor((x + radius) / this.cellSize);
    const minCZ = Math.floor((z - radius) / this.cellSize);
    const maxCZ = Math.floor((z + radius) / this.cellSize);

    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const list = this.cells.get(this._key(cx, cz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (this._distSqPointToSeg(x, z, s[0], s[1], s[2], s[3]) < rSq) {
            return true;
          }
        }
      }
    }
    return false;
  }
}

// Meshes that should NOT generate solid player wall colliders
const NON_SOLID_PREFIXES = [
  'Ground',
  'Road_Corrections',
  'Admin_Forecourt',
  'Parking_Entrance',
  'Basketball_Court',
  'Tennis_Court',
  'Tennis_Line',
  'Tennis_Surround',
  'Volleyball_Court',
  'Gardens_S2',
  'Stage',
  'Emblem_SRMU',
  'Sign_',
  'Canopy_',
  'Fin_',
  'Tower_Louvre',
  'Gillu_Mascot', // protected by pedestal circular collider
  'Landscaping_Improvements',
  'Admin_Plant',
  'S3_shrub',
  'tall',
  'round',
  'shrub',
  'palm',
  'hedge',
  'tree',
  'bush',
  'small',
];

function isSolidColliderMesh(name) {
  if (!name) return false;
  for (const p of NON_SOLID_PREFIXES) {
    if (name.startsWith(p)) return false;
  }
  return (
    name.startsWith('BLD_') ||
    name.startsWith('MASSING_') ||
    name.startsWith('Missing_Buildings') ||
    name.startsWith('Boundary_Walls') ||
    name.startsWith('Gillu_Platform') ||
    name.startsWith('Cabin_') ||
    name.startsWith('Wall_') ||
    name.startsWith('Main_Bar') ||
    name.startsWith('Main_Rail') ||
    name.startsWith('East_Bar') ||
    name.startsWith('East_Rail') ||
    name.startsWith('East2_Bar') ||
    name.startsWith('East2_Rail') ||
    name.startsWith('Gate_Post') ||
    name.startsWith('Props_Kiosk') ||
    name.startsWith('Entrance_Improvements') ||
    name.startsWith('Tower_Black')
  );
}

function shouldCastShadow(name) {
  if (!name) return false;
  if (
    name.startsWith('Ground') ||
    name.startsWith('Road_') ||
    name.startsWith('Admin_Forecourt') ||
    name.startsWith('Parking_') ||
    name.startsWith('Basketball_') ||
    name.startsWith('Tennis_Court') ||
    name.startsWith('Tennis_Line') ||
    name.startsWith('Tennis_Surround') ||
    name.startsWith('Volleyball_') ||
    name.startsWith('Gardens_') ||
    name.startsWith('Admin_Plant') ||
    name.startsWith('S3_shrub') ||
    name.startsWith('Sign_') ||
    name.startsWith('Main_Bar') ||
    name.startsWith('East_Bar') ||
    name.startsWith('East2_Bar')
  ) {
    return false;
  }
  return true;
}

export function loadSRMUCampusGLB(scene, renderer, atmosphere, onProgress) {
  renderer.localClippingEnabled = true;
  // Vertical clip planes strictly cropping oversized Ground & outer highway to SRMU Campus Boundary Wall
  const campusClipPlanes = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), -CAMPUS_BOUNDS.minX),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), CAMPUS_BOUNDS.maxX),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), -CAMPUS_BOUNDS.minZ),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), CAMPUS_BOUNDS.maxZ),
  ];

  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    loader.load(
      CAMPUS_GLB_URL,
      (gltf) => {
        const root = gltf.scene;
        root.name = 'SRMU_Campus_With_Gillu';
        // Preserve exact original scale, rotation and world position!
        root.position.set(0, 0, 0);
        root.rotation.set(0, 0, 0);
        root.scale.set(1, 1, 1);
        scene.add(root);
        root.updateMatrixWorld(true);

        const wallGrid = new WallSpatialGrid(6.0);
        const massingObjects = [];
        const buildingFootprints = []; // for cached minimap rendering
        const roadSamples = [];        // for cached minimap road rendering
        const blackGateParts = [];     // Main_Bar_* and Main_Rail_* (actual black iron gate!)
        const upgradedMats = new Set();
        const wetMats = new Set();

        const vA = new THREE.Vector3();
        const vB = new THREE.Vector3();
        const vC = new THREE.Vector3();
        const e1 = new THREE.Vector3();
        const e2 = new THREE.Vector3();
        const nrm = new THREE.Vector3();

        const box = new THREE.Box3();
        let meshCount = 0;

        root.traverse((obj) => {
          if (!obj.isMesh) return;
          meshCount++;
          const nm = obj.name || '';
          const parentNm = obj.parent?.name || '';
          const keyName = nm || parentNm;

          // Shadows: crisp on buildings, gate, Gillu statue, platform, trees; skip flat terrain/tiny bars
          obj.castShadow = shouldCastShadow(keyName);
          obj.receiveShadow = true;

          // Track massing blocks for HUD toggle
          if (keyName.startsWith('MASSING_')) {
            massingObjects.push(obj);
          }

          // Collect actual black iron gate bars & rails at Main Gate so they slide open automatically!
          const isBlackMainGate = keyName.startsWith('Main_Bar') || keyName.startsWith('Main_Rail');
          if (isBlackMainGate) {
            blackGateParts.push(obj);
          }

          // Upgrade textures & flat untextured materials in memory (never touches the GLB on disk!)
          const isClippedBase = keyName.startsWith('Ground') || keyName.startsWith('Road_Corrections');
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          const nextMats = mats.map((origMat) => {
            if (!origMat) return origMat;
            let m = origMat;
            if (isClippedBase && !m.userData._campusClipped) {
              m = m.clone();
              m.clippingPlanes = campusClipPlanes;
              m.clipShadows = true;
              m.userData._campusClipped = true;
            }
            if (!upgradedMats.has(m.uuid)) {
              upgradedMats.add(m.uuid);
              upgradeGLBMaterial(m, maxAniso);

              // Ensure banners & thin architectural details render cleanly from both sides
              const mn = (m.name || '').toLowerCase();
              if (mn.includes('banner') || mn.includes('leaf') || mn.includes('foliage') || mn.includes('gillu_')) {
                m.side = THREE.DoubleSide;
              }

              // Keep crisp reflection balance under ACES tone mapping
              if (m.envMapIntensity !== undefined) {
                m.envMapIntensity = mn.includes('glass') ? 1.75 : mn.includes('solar') ? 1.65 : mn.includes('steel') ? 1.25 : 0.72;
              }

              // Register road & paver materials for Rain Mode wet reflections
              if (!wetMats.has(m.uuid) && (mn.includes('asphalt') || mn.includes('paver'))) {
                wetMats.add(m.uuid);
                atmosphere.registerWetRoadMaterial(m, m.roughness ?? 0.85);
              }
            }
            return m;
          });
          obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];

          // Extract building footprints for minimap
          if (
            keyName.startsWith('BLD_') ||
            keyName.startsWith('MASSING_') ||
            keyName.startsWith('Missing_Buildings') ||
            keyName.startsWith('Props_Kiosk')
          ) {
            if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
            box.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
            if (box.max.y > 2.5 && box.max.x - box.min.x > 2 && box.max.z - box.min.z > 2) {
              buildingFootprints.push({
                minX: box.min.x,
                maxX: box.max.x,
                minZ: box.min.z,
                maxZ: box.max.z,
                isMassing: keyName.startsWith('MASSING_'),
              });
            }
          }

          // Sample road vertices for minimap road overlay
          if (keyName.startsWith('Road_Corrections_S2_asphalt') || keyName.startsWith('Road_Corrections_S2_paver')) {
            const pos = obj.geometry.attributes.position;
            const idx = obj.geometry.index;
            if (pos && idx) {
              const step = Math.max(1, Math.floor(idx.count / 3 / 1800)) * 3;
              for (let i = 0; i < idx.count; i += step) {
                vA.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(obj.matrixWorld);
                vB.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(obj.matrixWorld);
                vC.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(obj.matrixWorld);
                roadSamples.push({
                  x: (vA.x + vB.x + vC.x) / 3,
                  z: (vA.z + vB.z + vC.z) / 3,
                  isPaver: keyName.includes('paver'),
                });
              }
            }
          }

          // Build exact 2D wall-segment colliders for solid vertical walls at player height (y in 0.35..1.95 m)
          if (!isBlackMainGate && isSolidColliderMesh(keyName) && obj.geometry) {
            // Skip glass/window/solar/roof-only sub-meshes for speed while keeping walls solid
            if (keyName.includes('roof_concrete') || keyName.includes('solar_panel')) return;

            const pos = obj.geometry.attributes.position;
            if (!pos) return;
            const idx = obj.geometry.index;
            const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
            const mw = obj.matrixWorld;

            for (let t = 0; t < triCount; t++) {
              const i0 = idx ? idx.getX(t * 3) : t * 3;
              const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
              const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

              vA.fromBufferAttribute(pos, i0).applyMatrix4(mw);
              vB.fromBufferAttribute(pos, i1).applyMatrix4(mw);
              vC.fromBufferAttribute(pos, i2).applyMatrix4(mw);

              // Reject triangles completely above head or below knee
              const minY = Math.min(vA.y, vB.y, vC.y);
              const maxY = Math.max(vA.y, vB.y, vC.y);
              if (maxY < 0.35 || minY > 1.95) continue;

              // Only vertical/steep wall surfaces
              e1.subVectors(vB, vA);
              e2.subVectors(vC, vA);
              nrm.crossVectors(e1, e2);
              const len = nrm.length();
              if (len < 1e-4) continue;
              if (Math.abs(nrm.y / len) > 0.72) continue;

              // Slice triangle against player chest plane y = 1.1m (fallback to longest horizontal edge)
              const h = 1.1;
              const hits = [];
              const verts = [vA, vB, vC];
              for (let k = 0; k < 3; k++) {
                const p1 = verts[k];
                const p2 = verts[(k + 1) % 3];
                if ((p1.y <= h && p2.y >= h) || (p2.y <= h && p1.y >= h)) {
                  const dy = p2.y - p1.y;
                  if (Math.abs(dy) > 1e-5) {
                    const s = (h - p1.y) / dy;
                    hits.push([p1.x + (p2.x - p1.x) * s, p1.z + (p2.z - p1.z) * s]);
                  }
                }
              }
              if (hits.length >= 2) {
                const dx = hits[1][0] - hits[0][0];
                const dz = hits[1][1] - hits[0][1];
                if (dx * dx + dz * dz > 0.0004) {
                  wallGrid.addSegment(hits[0][0], hits[0][1], hits[1][0], hits[1][1]);
                }
              }
            }
          }
        });

        // Explicit circular collider for the Gillu striped kerb ring (r = 2.18 m)
        const mountObj = root.getObjectByName('GILLU_STATUE_MOUNT');
        const gilluWorldPos = new THREE.Vector3(64.9006, 1.93, 162.9251);
        if (mountObj) {
          mountObj.getWorldPosition(gilluWorldPos);
        }
        wallGrid.addCircle(gilluWorldPos.x, gilluWorldPos.z, 2.18);

        // Rear banner pole circular collider behind Gillu
        wallGrid.addCircle(63.8, 158.8, 0.35);

        // Prepare sliding transform for the GLB's black iron gate (Main_Bar_* & Main_Rail_*)
        const blackGateSlideItems = blackGateParts.map((obj) => {
          const origWorld = new THREE.Vector3();
          obj.getWorldPosition(origWorld);
          const openWorld = origWorld.clone().add(new THREE.Vector3(-4.8 * 0.938, 0, 4.8 * 0.347));
          const origLocal = obj.position.clone();
          const openLocal = obj.parent ? obj.parent.worldToLocal(openWorld.clone()) : openWorld.clone();
          return { obj, origLocal, openLocal };
        });
        const blackGateDynamicSeg = {
          active: true,
          x1: 64.69,
          z1: 209.05,
          x2: 75.29,
          z2: 205.13,
        };
        wallGrid.addDynamicSegment(blackGateDynamicSeg);
        let blackGateOpen = 0;

        // Subtle warm architectural accent lights for Night/Sunset mode (so Main Gate & Gillu always shine!)
        const nightLights = [];
        const addAccentLight = (x, y, z, color, intensity, distance) => {
          const pl = new THREE.PointLight(color, 0, distance, 1.6);
          pl.position.set(x, y, z);
          scene.add(pl);
          nightLights.push({ light: pl, maxIntensity: intensity });
        };
        // Main Gate canopy & emblem lights
        addAccentLight(77.4, 7.6, 209.5, 0xffe4b5, 42, 34);
        addAccentLight(77.4, 5.2, 202.0, 0xffe4b5, 28, 28);
        // Gillu mascot spotlight pair so the statue stands out warmly at sunset & night
        addAccentLight(65.9, 6.2, 166.8, 0xfff3d6, 38, 26);
        addAccentLight(63.6, 4.5, 165.4, 0xbadcff, 16, 20);
        // Curved SRMU red name wall wash
        addAccentLight(44.5, 4.5, 211.0, 0xffd2a1, 30, 30);
        // Admin Forecourt & Institute of Legal Studies entrance lamps
        addAccentLight(36.0, 6.0, 168.0, 0xffe4b5, 34, 34);
        addAccentLight(31.0, 6.5, 34.0, 0xffe4b5, 34, 34);
        addAccentLight(52.4, 4.0, 31.5, 0xffcf88, 22, 20);

        atmosphere.registerNightHook((nightFactor) => {
          const k = Math.max(nightFactor, 0.0);
          for (const item of nightLights) {
            item.light.intensity = item.maxIntensity * k;
          }
        });

        console.info(
          `[GLBCampus] Loaded ${meshCount} meshes, ${wallGrid.segmentCount} wall collider segments, ` +
          `${buildingFootprints.length} minimap footprints, Gillu at (${gilluWorldPos.x.toFixed(1)}, ${gilluWorldPos.y.toFixed(2)}, ${gilluWorldPos.z.toFixed(1)})`
        );

        resolve({
          root,
          wallGrid,
          landmarks: CAMPUS_LANDMARKS,
          buildingFootprints,
          roadSamples,
          gilluPos: gilluWorldPos,
          setShowApproxBuildings(show) {
            for (const o of massingObjects) o.visible = show;
          },
          updateBlackGate(dt, playerPos) {
            // Slide the GLB's black iron boundary gate open sideways when near the Main Gate!
            const dCenter = Math.hypot(playerPos.x - 73.5, playerPos.z - 206.0);
            const target = dCenter < 14.0 ? 1.0 : 0.0;
            blackGateOpen += (target - blackGateOpen) * Math.min(1, dt * 4.2);
            if (Math.abs(target - blackGateOpen) < 0.005) blackGateOpen = target;
            for (const item of blackGateSlideItems) {
              item.obj.position.lerpVectors(item.origLocal, item.openLocal, blackGateOpen);
            }
            blackGateDynamicSeg.active = blackGateOpen < 0.35;
          },
        });
      },
      (evt) => {
        if (onProgress && evt.total > 0) {
          onProgress(evt.loaded / evt.total);
        }
      },
      (err) => reject(err)
    );
  });
}
