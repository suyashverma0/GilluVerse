import * as THREE from 'three';
import { SRMU_GEO } from './srmu_geo_data.js';
import { distToPolyline, samplePolyline } from './road_builder.js';

export class VegetationSystem {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.windUniforms = { uTime: { value: 0 } };
    this.group = new THREE.Group();
    scene.add(this.group);

    this.trunkMat = new THREE.MeshStandardMaterial({
      map: textures.bark,
      roughness: 0.92,
      metalness: 0.0,
    });

    this.leafMat = new THREE.MeshStandardMaterial({
      map: textures.leafCluster,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.0,
    });
    this._applyWindShader(this.leafMat, 0.28);

    this.grassMat = new THREE.MeshStandardMaterial({
      color: 0x3f7a32,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    this._applyWindShader(this.grassMat, 0.16);

    this.allRoads = [
      ...SRMU_GEO.mdr88c.map((w) => ({ pts: w.points, pad: 8.0 })),
      ...SRMU_GEO.service_roads.map((w) => ({ pts: w.points, pad: 5.5 })),
      ...SRMU_GEO.surrounding_roads.map((w) => ({ pts: w.points, pad: 5.0 })),
    ];
  }

  _isClearOfRoads(x, z) {
    for (const r of this.allRoads) {
      if (distToPolyline(x, z, r.pts) < r.pad) return false;
    }
    return true;
  }

  _applyWindShader(material, strength) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.windUniforms.uTime;
      shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float sway = sin(uTime * 1.9 + position.x * 0.7 + position.z * 0.6) * ${strength.toFixed(2)};
        transformed.x += sway * max(0.0, position.y * 0.25);
        transformed.z += cos(uTime * 1.5 + position.z * 0.8) * ${(strength * 0.6).toFixed(2)} * max(0.0, position.y * 0.25);
        `
      );
    };
  }

  addTree(x, z, type = 'neem', scale = 1.0) {
    if (!this._isClearOfRoads(x, z)) return;
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);

    const trunkH = type === 'ashoka' ? 5.2 : type === 'palm' ? 7.0 : 4.2;
    const trunkR = type === 'ashoka' ? 0.22 : 0.34;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(trunkR * 0.65, trunkR, trunkH, 8),
      this.trunkMat
    );
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const cardGeo = new THREE.PlaneGeometry(2.6, 2.6);
    if (type === 'ashoka') {
      for (let i = 0; i < 12; i++) {
        const y = 2.2 + i * 0.44;
        const r = Math.max(0.4, 1.8 - i * 0.12);
        for (let a = 0; a < 2; a++) {
          const ang = (a / 2) * Math.PI * 2 + i * 0.85;
          const card = new THREE.Mesh(cardGeo, this.leafMat);
          card.position.set(Math.cos(ang) * r * 0.42, y, Math.sin(ang) * r * 0.42);
          card.rotation.set(0.2, ang, 0.1);
          card.scale.setScalar(r * 0.6);
          card.castShadow = true;
          tree.add(card);
        }
      }
    } else {
      for (let b = 0; b < 3; b++) {
        const ang = (b / 3) * Math.PI * 2 + 0.4;
        const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 2.3, 6), this.trunkMat);
        limb.position.set(Math.cos(ang) * 0.65, trunkH - 0.3, Math.sin(ang) * 0.65);
        limb.rotation.z = -Math.cos(ang) * 0.6;
        limb.rotation.x = Math.sin(ang) * 0.6;
        tree.add(limb);
      }
      for (let i = 0; i < 18; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / 18);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const rad = 1.9 + (i % 3) * 0.5;
        const card = new THREE.Mesh(cardGeo, this.leafMat);
        card.position.set(
          Math.sin(phi) * Math.cos(theta) * rad,
          trunkH + 0.7 + Math.cos(phi) * rad * 0.65,
          Math.sin(phi) * Math.sin(theta) * rad
        );
        card.rotation.set(i * 0.5, i * 1.1, 0.3);
        card.scale.setScalar(0.95 + (i % 3) * 0.18);
        card.castShadow = true;
        tree.add(card);
      }
    }
    this.group.add(tree);
  }

  addGrassField(zones) {
    const bladeGeo = new THREE.PlaneGeometry(0.16, 0.5);
    bladeGeo.translate(0, 0.25, 0);
    let total = 0;
    for (const z of zones) total += z.count;
    const inst = new THREE.InstancedMesh(bladeGeo, this.grassMat, total);
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let idx = 0;

    for (const z of zones) {
      for (let i = 0; i < z.count; i++) {
        const gx = z.x + (Math.random() - 0.5) * z.w;
        const gz = z.z + (Math.random() - 0.5) * z.d;
        dummy.position.set(gx, 0, gz);
        dummy.rotation.y = Math.random() * Math.PI;
        dummy.scale.set(0.8 + Math.random() * 0.6, 0.7 + Math.random() * 0.8, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        color.setHSL(0.27 + (Math.random() - 0.5) * 0.05, 0.48, 0.26 + Math.random() * 0.14);
        inst.setColorAt(idx, color);
        idx++;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.group.add(inst);
  }

  populateWorld() {
    // Avenue trees along real MDR88C (automatically skipped if overlapping any road!)
    const mdr = SRMU_GEO.mdr88c[0]?.points || [];
    if (mdr.length >= 2) {
      for (let u = 0.2; u <= 0.8; u += 0.06) {
        const s = samplePolyline(mdr, u);
        const nx = Math.cos(s.angle);
        const nz = -Math.sin(s.angle);
        this.addTree(s.x + nx * 11, s.z + nz * 11, 'neem', 1.05);
        this.addTree(s.x - nx * 11, s.z - nz * 11, 'ashoka', 0.95);
      }
    }

    // Scenic Neem/Ashoka trees along real SRMU campus lawn margins
    const campusTrees = [
      [22, 12, 'ashoka', 1.0],
      [18, 28, 'neem', 1.1],
      [62, -16, 'neem', 1.15],
      [-10, 42, 'neem', 1.15],
      [-45, -4, 'neem', 1.2],
      [-64, -18, 'neem', 1.15],
      [-10, -45, 'ashoka', 1.05],
      [42, -92, 'neem', 1.1],
      [-55, -180, 'neem', 1.2],
      [-120, -210, 'neem', 1.2],
      [15, -200, 'neem', 1.15],
      [-80, -300, 'neem', 1.2],
      [-180, -280, 'neem', 1.15],
    ];
    for (const [x, z, t, s] of campusTrees) {
      this.addTree(x, z, t, s);
    }

    // Natural grass around central roundabout & gate lawns
    this.addGrassField([
      { x: 18, z: 22, w: 20, d: 20, count: 650 },
      { x: -12, z: -45, w: 30, d: 25, count: 700 },
      { x: 48, z: -18, w: 24, d: 20, count: 600 },
      { x: -46, z: 4, w: 26, d: 22, count: 650 },
    ]);
  }

  update(elapsed) {
    this.windUniforms.uTime.value = elapsed;
  }
}
