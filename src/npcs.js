import * as THREE from 'three';
import { createCharacterMesh } from './player.js';
import { samplePolyline } from './road_builder.js';

const SHIRT_COLORS = [0xc0392b, 0x0e7490, 0xd97706, 0x4f46e5, 0xbe185d, 0x0f766e, 0xea580c, 0x334155];
const PANTS_COLORS = [0x1e3a5f, 0x263238, 0x374151, 0x475569, 0x5c4b37];
const SKIN_TONES = [0xd89f74, 0xc98b60, 0xe1ae86, 0xb87a52, 0xd1936a];
const HAIR_COLORS = [0x181310, 0x2a1d15, 0x111113, 0x342318];
const SHIRT_STYLES = ['polo', 'stripe', 'solid'];

export class StudentSimulation {
  constructor(scene) {
    this.scene = scene;
    this.walkers = [];
    this.hangouts = [];
    this.namedNPCs = {};

    this._spawnWalkingStudents();
    this._spawnGroupStudents();
    this._spawnNamedMissionNPCs();
  }

  _spawnWalkingStudents() {
    // Verified open road lanes inside SRMU_Campus_With_Gillu.glb
    const routes = [
      // East lane of entrance avenue past Gillu platform toward Legal Studies
      [
        [77.8, 200.0],
        [72.0, 178.0],
        [69.6, 162.5],
        [66.0, 140.0],
        [59.0, 112.0],
        [49.0, 78.0],
      ],
      // West lane of entrance avenue past Gillu platform
      [
        [75.8, 198.0],
        [66.2, 175.0],
        [60.0, 162.5],
        [56.5, 140.0],
        [48.0, 110.0],
      ],
      // Central road past Admin Forecourt
      [
        [58.0, 168.0],
        [46.0, 164.0],
        [42.0, 156.0],
        [48.0, 148.0],
      ],
      // Road outside Institute of Legal Studies toward Nescafé Kiosk
      [
        [24.0, 39.0],
        [36.0, 38.0],
        [48.0, 36.0],
        [54.0, 33.0],
      ],
    ];

    for (let i = 0; i < 14; i++) {
      const pts = routes[i % routes.length];
      const color = SHIRT_COLORS[i % SHIRT_COLORS.length];
      const pants = PANTS_COLORS[i % PANTS_COLORS.length];
      const rig = createCharacterMesh(color, pants, i % 3 !== 0, {
        skinColor: SKIN_TONES[i % SKIN_TONES.length],
        hairColor: HAIR_COLORS[i % HAIR_COLORS.length],
        shirtStyle: SHIRT_STYLES[i % SHIRT_STYLES.length],
        hasBeard: i % 4 === 0,
        seed: 200 + i * 17,
      });
      const t = (i * 0.23) % 1;
      const s = samplePolyline(pts, t);
      rig.root.position.set(s.x, 0, s.z);
      this.scene.add(rig.root);

      this.walkers.push({
        rig,
        pts,
        t,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 0.035 + (i % 4) * 0.008,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  _spawnGroupStudents() {
    // Student hangout groups in open paved areas of SRMU_Campus_With_Gillu.glb
    const clusters = [
      { cx: 68.5, cz: 170.5, count: 3 },  // Gillu Mascot Plaza
      { cx: 43.0, cz: 168.5, count: 3 },  // Admin Forecourt
      { cx: 52.0, cz: 34.0, count: 3 },   // Nescafé Campus Kiosk
      { cx: 28.0, cz: 40.0, count: 3 },   // Institute of Legal Studies Plaza
    ];

    let idx = 0;
    for (const cl of clusters) {
      for (let i = 0; i < cl.count; i++) {
        const ang = (i / cl.count) * Math.PI * 2;
        const rig = createCharacterMesh(
          SHIRT_COLORS[(idx + 2) % SHIRT_COLORS.length],
          PANTS_COLORS[idx % PANTS_COLORS.length],
          i % 2 === 0,
          {
            skinColor: SKIN_TONES[idx % SKIN_TONES.length],
            hairColor: HAIR_COLORS[idx % HAIR_COLORS.length],
            shirtStyle: SHIRT_STYLES[(idx + 1) % SHIRT_STYLES.length],
            seed: 500 + idx * 13,
          }
        );
        rig.root.position.set(cl.cx + Math.cos(ang) * 1.4, 0, cl.cz + Math.sin(ang) * 1.4);
        rig.root.rotation.y = Math.atan2(-Math.cos(ang), -Math.sin(ang));
        this.scene.add(rig.root);
        this.hangouts.push({ rig, phase: Math.random() * Math.PI * 2 });
        idx++;
      }
    }
  }

  _spawnNamedMissionNPCs() {
    // Friend: Aarav (standing beside the Gillu mascot statue on the plaza)
    const aarav = createCharacterMesh(0x16a34a, 0x1e3a5f, true, {
      skinColor: 0xd49468,
      hairColor: 0x1b1512,
      shirtStyle: 'polo',
      hasBeard: true,
      bagColor: 0x1f2937,
      seed: 901,
    });
    aarav.root.position.set(68.4, 0, 166.5);
    aarav.root.rotation.y = -0.35;
    this.scene.add(aarav.root);
    this._addBeacon(aarav.root, 0x22c55e);
    this.namedNPCs.aarav = aarav;

    // Lost Fresher: Riya (just inside the SRMU Main Gate)
    const riya = createCharacterMesh(0xdb2777, 0x334155, true, {
      skinColor: 0xe2ae87,
      hairColor: 0x1a1310,
      shirtStyle: 'stripe',
      hasBeard: false,
      bagColor: 0x3f1d2e,
      shoeAccent: '#ec4899',
      seed: 902,
    });
    riya.root.position.set(73.2, 0, 194.2);
    riya.root.rotation.y = 0.25;
    this.scene.add(riya.root);
    this._addBeacon(riya.root, 0xf59e0b);
    this.namedNPCs.riya = riya;

    // Nescafé Kiosk Counter Vendor
    const vendor = createCharacterMesh(0xd97706, 0x292524, false, {
      skinColor: 0xc88a5e,
      hairColor: 0x141110,
      shirtStyle: 'polo',
      hasBeard: true,
      seed: 903,
    });
    vendor.root.position.set(52.4, 0, 31.8);
    vendor.root.rotation.y = 0;
    this.scene.add(vendor.root);
    this.namedNPCs.vendor = vendor;
  }

  _addBeacon(parent, color) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 20),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    parent.add(ring);
  }

  update(dt, elapsed, followPlayerPos = null, riyaFollowing = false) {
    for (const w of this.walkers) {
      w.t += w.dir * w.speed * dt;
      if (w.t >= 1) { w.t = 1; w.dir = -1; }
      if (w.t <= 0) { w.t = 0; w.dir = 1; }
      const s = samplePolyline(w.pts, w.t);
      w.rig.root.position.set(s.x, 0, s.z);
      w.rig.root.rotation.y = w.dir > 0 ? s.angle : s.angle + Math.PI;
      w.phase += dt * 7.5;
      const sw = Math.sin(w.phase) * 0.52;
      w.rig.leftLeg.rotation.x = sw;
      w.rig.rightLeg.rotation.x = -sw;
      w.rig.leftArm.rotation.x = -sw * 0.7;
      w.rig.rightArm.rotation.x = sw * 0.7;
    }

    for (const h of this.hangouts) {
      h.rig.rightArm.rotation.x = -0.35 + Math.sin(elapsed * 2.4 + h.phase) * 0.2;
    }

    if (riyaFollowing && followPlayerPos) {
      const riya = this.namedNPCs.riya;
      const target = new THREE.Vector3(followPlayerPos.x + 1.4, 0, followPlayerPos.z + 1.2);
      const delta = new THREE.Vector3().subVectors(target, riya.root.position);
      const d = delta.length();
      if (d > 1.2) {
        delta.normalize();
        riya.root.position.addScaledVector(delta, 5.6 * dt);
        riya.root.rotation.y = Math.atan2(delta.x, delta.z);
        const sw = Math.sin(elapsed * 9) * 0.5;
        riya.leftLeg.rotation.x = sw;
        riya.rightLeg.rotation.x = -sw;
      }
    }
  }
}
