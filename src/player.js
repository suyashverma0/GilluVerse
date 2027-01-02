import * as THREE from 'three';
import { CAMPUS_BOUNDS } from './campus_foliage.js';
import {
  createSkinTexture,
  createFaceTexture,
  createHairTexture,
  createFabricTexture,
  createDenimTexture,
  createBackpackTexture,
  createShoeTexture,
} from './character_textures.js';

// Cache shared skin/shoe/hair textures across identical presets so NPCs spawn fast
const _texCache = new Map();
function cached(key, fn) {
  if (!_texCache.has(key)) _texCache.set(key, fn());
  return _texCache.get(key);
}

/**
 * Builds a textured, sculpted human character with realistic skin, face, hair,
 * cotton shirt/polo, denim/chino trousers, belt, sneakers, and ripstop backpack.
 */
export function createCharacterMesh(shirtColor = 0x2563eb, pantsColor = 0x1e293b, hasBag = true, opts = {}) {
  const root = new THREE.Group();
  const skinHex = opts.skinColor ?? 0xd5966a;
  const hairHex = opts.hairColor ?? 0x1b1512;
  const style = opts.shirtStyle ?? 'polo';
  const hasBeard = opts.hasBeard ?? false;
  const seed = opts.seed ?? ((shirtColor ^ pantsColor) & 0xffff);
  const shoeAccent = opts.shoeAccent ?? ('#' + new THREE.Color(shirtColor).getHexString());

  const skinTex = cached(`skin_${skinHex}`, () => createSkinTexture(skinHex, 101));
  const faceTex = cached(`face_${skinHex}_${hasBeard ? 1 : 0}`, () =>
    createFaceTexture(skinHex, opts.irisColor ?? '#2c1e14', opts.lipColor ?? '#a4574f', hasBeard, 202 + (hasBeard ? 7 : 0))
  );
  const hairTex = cached(`hair_${hairHex}`, () => createHairTexture(hairHex, 303));
  const shirtTex = cached(`shirt_${shirtColor}_${style}`, () => createFabricTexture(shirtColor, style, seed + 11));
  const pantsTex = cached(`pants_${pantsColor}`, () => createDenimTexture(pantsColor, seed + 29));
  const bagTex = cached(`bag_${opts.bagColor ?? 0x1b2432}`, () => createBackpackTexture(opts.bagColor ?? 0x1b2432));
  const shoeTex = cached(`shoe_${shoeAccent}`, () => createShoeTexture(shoeAccent));

  const skinMat = new THREE.MeshStandardMaterial({
    map: skinTex.map,
    bumpMap: skinTex.bumpMap,
    bumpScale: 0.004,
    roughness: 0.62,
    metalness: 0.0,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    bumpMap: skinTex.bumpMap,
    bumpScale: 0.003,
    roughness: 0.58,
    metalness: 0.0,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    map: shirtTex.map,
    bumpMap: shirtTex.bumpMap,
    bumpScale: 0.012,
    roughness: 0.84,
    metalness: 0.0,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    map: pantsTex.map,
    bumpMap: pantsTex.bumpMap,
    bumpScale: 0.016,
    roughness: 0.88,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    map: hairTex.map,
    bumpMap: hairTex.bumpMap,
    bumpScale: 0.018,
    roughness: 0.68,
    metalness: 0.06,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    map: shoeTex,
    roughness: 0.68,
    metalness: 0.02,
  });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x2a1f18, roughness: 0.5, metalness: 0.1 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });

  // Torso (rounded tapered capsule/cylinder profile instead of a sharp cube!)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.18, 0.56, 18), shirtMat);
  torso.scale.set(1.08, 1.0, 0.68);
  torso.position.y = 1.15;
  torso.castShadow = true;
  torso.receiveShadow = true;
  root.add(torso);

  // Rounded chest/shoulder yoke
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.26, 8, 16), shirtMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.scale.set(1.0, 1.0, 0.98);
  shoulders.position.set(0, 1.37, 0);
  shoulders.castShadow = true;
  root.add(shoulders);

  // Collar rim around neck
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 18), shirtMat);
  collar.rotation.x = Math.PI / 2 + 0.12;
  collar.position.set(0, 1.445, 0.005);
  root.add(collar);

  // Waist belt & metallic buckle
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.178, 0.13, 18), pantsMat);
  pelvis.scale.set(1.05, 1.0, 0.68);
  pelvis.position.y = 0.835;
  pelvis.castShadow = true;
  root.add(pelvis);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.189, 0.189, 0.04, 18), beltMat);
  belt.scale.set(1.05, 1.0, 0.70);
  belt.position.y = 0.88;
  root.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.042, 0.018), buckleMat);
  buckle.position.set(0, 0.88, 0.132);
  root.add(buckle);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.13, 12), skinMat);
  neck.position.set(0, 1.485, 0);
  neck.castShadow = true;
  root.add(neck);

  // Head group (for natural subtle animation)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.655, 0);
  root.add(headGroup);

  // Rotate phiStart by -PI/2 so the painted face UV (u=0.5) faces exact +Z forward!
  const headGeo = new THREE.SphereGeometry(0.145, 24, 20, -Math.PI / 2, Math.PI * 2);
  const head = new THREE.Mesh(headGeo, faceMat);
  head.scale.set(0.95, 1.08, 1.0);
  head.castShadow = true;
  headGroup.add(head);

  // Sculpted ears
  for (const sgn of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), skinMat);
    ear.scale.set(0.45, 1.0, 0.8);
    ear.position.set(sgn * 0.138, -0.01, -0.005);
    headGroup.add(ear);
  }

  // Subtle sculpted nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), skinMat);
  nose.scale.set(0.75, 0.9, 1.15);
  nose.position.set(0, -0.012, 0.145);
  headGroup.add(nose);

  // Styled multi-part hair cap (crown + back + slight front sweep)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.152, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.scale.set(0.99, 1.08, 1.03);
  hairCap.position.set(0, 0.022, -0.014);
  hairCap.rotation.x = -0.22;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12), hairMat);
  hairBack.scale.set(0.94, 0.88, 0.72);
  hairBack.position.set(0, -0.02, -0.068);
  headGroup.add(hairBack);

  const hairTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.12, 6, 12), hairMat);
  hairTop.rotation.z = Math.PI / 2 - 0.18;
  hairTop.rotation.x = 0.25;
  hairTop.position.set(0.01, 0.138, 0.055);
  headGroup.add(hairTop);

  // Backpack with straps, front pocket & ripstop texture
  if (hasBag) {
    const bagMat = new THREE.MeshStandardMaterial({ map: bagTex, roughness: 0.76, metalness: 0.05 });
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.13), bagMat);
    bag.position.set(0, 1.18, -0.175);
    bag.castShadow = true;
    root.add(bag);

    const bagTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.15, 6, 12), bagMat);
    bagTop.rotation.z = Math.PI / 2;
    bagTop.position.set(0, 1.36, -0.172);
    root.add(bagTop);

    // Shoulder straps wrapping cleanly over front shoulders
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
    for (const sgn of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.42, 0.025), strapMat);
      strap.position.set(sgn * 0.125, 1.24, 0.115);
      strap.rotation.x = -0.16;
      root.add(strap);
      const topStrap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.028, 0.22), strapMat);
      topStrap.position.set(sgn * 0.125, 1.43, -0.02);
      root.add(topStrap);
    }
  }

  // Arms: short sleeve + forearm skin + rounded hand + optional wristwatch
  const makeArm = (sgn) => {
    const arm = new THREE.Group();
    arm.position.set(sgn * 0.255, 1.375, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.22, 12), shirtMat);
    sleeve.position.y = -0.10;
    sleeve.castShadow = true;
    arm.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.039, 0.30, 12), skinMat);
    forearm.position.y = -0.34;
    forearm.castShadow = true;
    arm.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), skinMat);
    hand.scale.set(0.85, 1.15, 0.95);
    hand.position.y = -0.505;
    hand.castShadow = true;
    arm.add(hand);

    if (sgn < 0) {
      // Subtle wristwatch on left wrist
      const watch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.044, 0.022, 12),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.7 })
      );
      watch.position.y = -0.455;
      arm.add(watch);
    }
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  root.add(leftArm, rightArm);

  // Legs: tapered denim jeans + textured sneakers planted solidly at y = 0.0!
  const makeLeg = (sgn) => {
    const leg = new THREE.Group();
    leg.position.set(sgn * 0.105, 0.80, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.38, 14), pantsMat);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    leg.add(thigh);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.056, 0.34, 14), pantsMat);
    calf.position.y = -0.53;
    calf.castShadow = true;
    calf.receiveShadow = true;
    leg.add(calf);

    // Cuff hem at ankle
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.058, 0.032, 14), pantsMat);
    cuff.position.y = -0.695;
    leg.add(cuff);

    // Detailed sneaker (sole sits cleanly at world y = 0.0!)
    const shoeBody = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.082, 0.235), shoeMat);
    shoeBody.position.set(0, -0.758, 0.042);
    shoeBody.castShadow = true;
    shoeBody.receiveShadow = true;
    leg.add(shoeBody);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.054, 12, 8), shoeMat);
    toeCap.scale.set(0.98, 0.72, 1.0);
    toeCap.position.set(0, -0.76, 0.155);
    leg.add(toeCap);

    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg, rightLeg);

  return { root, headGroup, leftArm, rightArm, leftLeg, rightLeg };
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
    this.rig = createCharacterMesh(0x0284c7, 0x1e3a5f, true, {
      skinColor: 0xd69668,
      hairColor: 0x191412,
      shirtStyle: 'polo',
      hasBeard: true,
      bagColor: 0x182230,
      shoeAccent: '#0284c7',
      seed: 1001,
    });
    // Start outside the SRMU Main Gate (77.4, 204.8) looking straight through the archway toward Gillu (64.9, 162.9)!
    this.rig.root.position.set(81.6, 0, 222.0);
    this.yaw = Math.atan2(77.4 - 81.6, 204.8 - 222.0);
    this.rig.root.rotation.y = this.yaw;
    scene.add(this.rig.root);

    this.keys = {};
    this.pitch = 0.18;
    this.camMode = 'third';
    this.currentDist = CAM_PRESETS.third.dist;
    this.targetDist = CAM_PRESETS.third.dist;
    this.walkPhase = 0;
    this.isDragging = false;
    this.isPointerLocked = false;
    this.lastMouseX = null;
    this.lastMouseY = null;

    const canvas = document.querySelector('#canvas-container canvas');
    const lookSensitivity = 0.0042;
    const dragSensitivity = 0.0052;

    const applyLookDelta = (dx, dy, sens) => {
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
      // Moving mouse right (dx > 0) pans camera right; moving left (dx < 0) pans left
      this.yaw -= dx * sens;
      // Moving mouse down raises pitch (looks downward); moving up looks upward
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * sens * 0.8, -0.10, 0.98);
    };

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
    window.addEventListener('blur', () => {
      this.keys = {};
      this.isDragging = false;
    });

    // Pointer lock tracking for true 360° game camera control
    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === canvas;
      this.lastMouseX = null;
      this.lastMouseY = null;
    });

    // Click canvas to lock mouse for seamless 360° look (Esc unlocks); drag also works anytime
    if (canvas) {
      canvas.addEventListener('click', () => {
        if (!this.isPointerLocked && canvas.requestPointerLock) {
          canvas.requestPointerLock();
        }
      });
      canvas.addEventListener('mousedown', (e) => {
        if (e.button === 0 || e.button === 2) {
          this.isDragging = true;
          this.lastMouseX = e.clientX;
          this.lastMouseY = e.clientY;
        }
      });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });

    // Smooth camera pan on ANY mouse movement over the canvas (works locked, dragged, or hovering!)
    window.addEventListener('mousemove', (e) => {
      const overCanvas = this.isPointerLocked || this.isDragging || (canvas && e.target === canvas);
      if (!overCanvas) {
        this.lastMouseX = null;
        this.lastMouseY = null;
        return;
      }

      let dx = e.movementX;
      let dy = e.movementY;
      // Fallback for browsers/trackpads that send zero movementX/Y outside pointer lock
      if (!this.isPointerLocked && (dx === 0 && dy === 0) && this.lastMouseX !== null) {
        dx = e.clientX - this.lastMouseX;
        dy = e.clientY - this.lastMouseY;
      }
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;

      // Ignore huge jump spikes when entering canvas
      if (Math.abs(dx) > 120 || Math.abs(dy) > 120) return;

      const sens = this.isPointerLocked ? lookSensitivity : this.isDragging ? dragSensitivity : lookSensitivity * 0.72;
      applyLookDelta(dx, dy, sens);
    });

    // Scroll wheel forward (deltaY < 0) = zoom IN; backward (deltaY > 0) = zoom OUT
    window.addEventListener('wheel', (e) => {
      e.preventDefault();
      const step = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 140) * Math.max(0.016, this.targetDist * 0.0020);
      this.targetDist = THREE.MathUtils.clamp(this.targetDist + step, 1.8, 65.0);
    }, { passive: false });
  }

  setCameraMode(mode) {
    if (!CAM_PRESETS[mode]) return;
    this.camMode = mode;
    this.pitch = CAM_PRESETS[mode].pitch;
    this.targetDist = CAM_PRESETS[mode].dist;
  }

  get position() {
    return this.rig.root.position;
  }

  _canMoveTo(nx, nz) {
    // Strictly enclosed inside SRMU University campus perimeter wall
    const wallPad = 1.1;
    if (
      nx < CAMPUS_BOUNDS.minX + wallPad ||
      nx > CAMPUS_BOUNDS.maxX - wallPad ||
      nz < CAMPUS_BOUNDS.minZ + wallPad ||
      nz > CAMPUS_BOUNDS.maxZ - wallPad
    ) {
      return false;
    }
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
      // Camera-basis movement: W = into screen, S = back, D = screen right, A = screen left
      const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
      const moveDir = new THREE.Vector3()
        .addScaledVector(forward, f)
        .addScaledVector(right, s);
      if (moveDir.lengthSq() > 1e-6) moveDir.normalize();

      const nx = this.rig.root.position.x + moveDir.x * speed * dt;
      const nz = this.rig.root.position.z + moveDir.z * speed * dt;

      if (this._canMoveTo(nx, this.rig.root.position.z)) this.rig.root.position.x = nx;
      if (this._canMoveTo(this.rig.root.position.x, nz)) this.rig.root.position.z = nz;

      // Smooth shortest-arc character rotation toward movement direction
      const targetRot = Math.atan2(moveDir.x, moveDir.z);
      let deltaAngle = targetRot - this.rig.root.rotation.y;
      while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
      while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
      this.rig.root.rotation.y += deltaAngle * Math.min(1, dt * 12);

      this.walkPhase += dt * (speed * 1.6);
      const swing = Math.sin(this.walkPhase) * 0.6;
      this.rig.leftLeg.rotation.x = swing;
      this.rig.rightLeg.rotation.x = -swing;
      this.rig.leftArm.rotation.x = -swing * 0.8;
      this.rig.rightArm.rotation.x = swing * 0.8;
      this.rig.root.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.032;
      if (this.rig.headGroup) {
        this.rig.headGroup.rotation.x = Math.sin(this.walkPhase * 2) * 0.025;
      }
    } else {
      this.rig.leftLeg.rotation.x *= 0.85;
      this.rig.rightLeg.rotation.x *= 0.85;
      this.rig.leftArm.rotation.x *= 0.85;
      this.rig.rightArm.rotation.x *= 0.85;
      this.rig.root.position.y = 0;
      if (this.rig.headGroup) {
        this.rig.headGroup.rotation.x *= 0.85;
      }
      // When idle, gently align character facing toward camera view yaw so panning feels connected
      let idleDelta = this.yaw - this.rig.root.rotation.y;
      while (idleDelta > Math.PI) idleDelta -= Math.PI * 2;
      while (idleDelta < -Math.PI) idleDelta += Math.PI * 2;
      this.rig.root.rotation.y += idleDelta * Math.min(1, dt * 4.5);
    }

    // Crisp camera orbit & scroll-wheel zoom
    const preset = CAM_PRESETS[this.camMode];
    this.currentDist = THREE.MathUtils.lerp(this.currentDist, this.targetDist, 0.22);

    const lookTarget = new THREE.Vector3(
      this.rig.root.position.x,
      this.rig.root.position.y + 1.65,
      this.rig.root.position.z
    );
    const camOffset = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch) * this.currentDist,
      Math.sin(this.pitch) * this.currentDist + preset.height * 0.30,
      -Math.cos(this.yaw) * Math.cos(this.pitch) * this.currentDist
    );
    this.camera.position.copy(lookTarget).add(camOffset);
    if (this.camera.position.y < 0.7) this.camera.position.y = 0.7;
    this.camera.lookAt(lookTarget);
  }
}
