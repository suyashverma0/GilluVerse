import * as THREE from 'three';

export function createCharacterMesh(shirtColor = 0x2563eb, pantsColor = 0x1e293b, hasBag = true) {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b72, roughness: 0.7 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.26), shirtMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  root.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), skinMat);
  head.position.y = 1.64;
  head.castShadow = true;
  root.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.y = 1.66;
  root.add(hair);

  if (hasBag) {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.44, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
    );
    bag.position.set(0, 1.16, -0.2);
    bag.castShadow = true;
    root.add(bag);
  }

  const armGeo = new THREE.BoxGeometry(0.13, 0.52, 0.13);
  armGeo.translate(0, -0.22, 0);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.31, 1.4, 0);
  leftArm.castShadow = true;
  root.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.31, 1.4, 0);
  rightArm.castShadow = true;
  root.add(rightArm);

  const legGeo = new THREE.BoxGeometry(0.17, 0.78, 0.18);
  legGeo.translate(0, -0.39, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.12, 0.82, 0);
  leftLeg.castShadow = true;
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.12, 0.82, 0);
  rightLeg.castShadow = true;
  root.add(rightLeg);

  return { root, leftArm, rightArm, leftLeg, rightLeg };
}

const CAM_PRESETS = {
  close: { dist: 3.6, height: 1.9, pitch: 0.12 },
  third: { dist: 8.5, height: 3.2, pitch: 0.22 },
  wide: { dist: 28.0, height: 14.0, pitch: 0.42 },
};

export class PlayerController {
  constructor(scene, camera, wallGrid) {
    this.camera = camera;
    this.wallGrid = wallGrid;
    this.rig = createCharacterMesh(0x0284c7, 0x1e293b, true);
    // Start outside the SRMU Main Gate (77.4, 204.8) looking straight through the archway toward Gillu (64.9, 162.9)!
    this.rig.root.position.set(81.6, 0, 222.0);
    this.yaw = Math.atan2(77.4 - 81.6, 204.8 - 222.0);
    this.rig.root.rotation.y = this.yaw;
    scene.add(this.rig.root);

    this.keys = {};
    this.pitch = 0.18;
    this.camMode = 'third';
    this.currentDist = CAM_PRESETS.third.dist;
    this.customDistOffset = 0;
    this.walkPhase = 0;
    this.isDragging = false;

    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
    window.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'CANVAS') this.isDragging = true;
    });
    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.isDragging) return;
      this.yaw -= e.movementX * 0.005;
      this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * 0.004, -0.08, 0.92);
    });
    window.addEventListener('wheel', (e) => {
      if (e.target.tagName !== 'CANVAS') return;
      this.customDistOffset = THREE.MathUtils.clamp(this.customDistOffset + e.deltaY * 0.015, -2.5, 42.0);
    }, { passive: true });
  }

  setCameraMode(mode) {
    if (!CAM_PRESETS[mode]) return;
    this.camMode = mode;
    this.pitch = CAM_PRESETS[mode].pitch;
    this.customDistOffset = 0;
  }

  get position() {
    return this.rig.root.position;
  }

  _canMoveTo(nx, nz) {
    // Real SRMU_Campus_With_Gillu.glb walkable bounds
    if (nx < -260 || nx > 195 || nz < -395 || nz > 270) return false;
    if (this.wallGrid && typeof this.wallGrid.collides === 'function') {
      return !this.wallGrid.collides(nx, nz, 0.52);
    }
    if (Array.isArray(this.wallGrid)) {
      const pad = 0.55;
      for (const c of this.wallGrid) {
        if (nx > c.minX - pad && nx < c.maxX + pad && nz > c.minZ - pad && nz < c.maxZ + pad) {
          return false;
        }
      }
    }
    return true;
  }

  update(dt) {
    let f = 0;
    let s = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) f += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) f -= 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) s -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) s += 1;

    const moving = f !== 0 || s !== 0;
    const speed = this.keys['ShiftLeft'] || this.keys['ShiftRight'] ? 11.5 : 6.2;

    if (moving) {
      const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const moveDir = new THREE.Vector3()
        .addScaledVector(forward, f)
        .addScaledVector(right, -s)
        .normalize();

      const nx = this.rig.root.position.x + moveDir.x * speed * dt;
      const nz = this.rig.root.position.z + moveDir.z * speed * dt;

      if (this._canMoveTo(nx, this.rig.root.position.z)) this.rig.root.position.x = nx;
      if (this._canMoveTo(this.rig.root.position.x, nz)) this.rig.root.position.z = nz;

      const targetRot = Math.atan2(moveDir.x, moveDir.z);
      this.rig.root.rotation.y = targetRot;

      this.walkPhase += dt * (speed * 1.6);
      const swing = Math.sin(this.walkPhase) * 0.6;
      this.rig.leftLeg.rotation.x = swing;
      this.rig.rightLeg.rotation.x = -swing;
      this.rig.leftArm.rotation.x = -swing * 0.8;
      this.rig.rightArm.rotation.x = swing * 0.8;
    } else {
      this.rig.leftLeg.rotation.x *= 0.85;
      this.rig.rightLeg.rotation.x *= 0.85;
      this.rig.leftArm.rotation.x *= 0.85;
      this.rig.rightArm.rotation.x *= 0.85;
    }

    // Smooth camera orbit positioning (supports scroll-wheel zoom)
    const preset = CAM_PRESETS[this.camMode];
    const targetDist = Math.max(2.6, preset.dist + this.customDistOffset);
    this.currentDist = THREE.MathUtils.lerp(this.currentDist, targetDist, 0.12);

    const lookTarget = new THREE.Vector3(
      this.rig.root.position.x,
      this.rig.root.position.y + 1.65,
      this.rig.root.position.z
    );
    const camOffset = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch) * this.currentDist,
      Math.sin(this.pitch) * this.currentDist + preset.height * 0.35,
      -Math.cos(this.yaw) * Math.cos(this.pitch) * this.currentDist
    );
    this.camera.position.copy(lookTarget).add(camOffset);
    if (this.camera.position.y < 0.7) this.camera.position.y = 0.7;
    this.camera.lookAt(lookTarget);
  }
}
