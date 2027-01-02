import * as THREE from 'three';
import { AtmosphereSystem, TIME_PRESETS } from './atmosphere.js';
import { loadSRMUCampusGLB } from './glb_campus.js';
import { buildCampusPerimeterWall, populateCampusFoliage } from './campus_foliage.js';
import { buildAnimatedEntranceGate } from './entrance_gate.js';
import { PlayerController } from './player.js';
import { StudentSimulation } from './npcs.js';
import { MissionSystem } from './missions.js';

const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 1600);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

const progressBar = document.getElementById('loading-progress');
const loadingStatus = document.getElementById('loading-status');
const loadingScreen = document.getElementById('loading-screen');

progressBar.style.width = '12%';
const atmosphere = new AtmosphereSystem(scene, renderer, camera);

// No endless outer surface: map is strictly enclosed to the SRMU University perimeter wall.
let foliage = null;
let entranceGate = null;

// UI bindings: Time of Day & Weather (bind immediately so HUD is always responsive)
const timeLabel = document.getElementById('time-label');
const weatherLabel = document.getElementById('weather-label');

function setTimeMode(mode) {
  atmosphere.setTimeOfDay(mode);
  timeLabel.textContent = TIME_PRESETS[mode].label;
  document.querySelectorAll('[data-tod]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tod === mode);
  });
}

document.querySelectorAll('[data-tod]').forEach((btn) => {
  btn.addEventListener('click', () => setTimeMode(btn.dataset.tod));
});

const btnRain = document.getElementById('btn-rain');
function toggleRain(forceState = null) {
  const next = forceState !== null ? forceState : !atmosphere.isRaining;
  atmosphere.setRain(next);
  btnRain.classList.toggle('active', next);
  weatherLabel.textContent = next ? 'Rain · Wet Reflections' : 'Clear Sky';
}
btnRain.addEventListener('click', () => toggleRain());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  atmosphere.resize(window.innerWidth, window.innerHeight);
});

let player = null;
let npcs = null;
let missions = null;
let campus = null;

function setCamMode(mode) {
  if (!player) return;
  player.setCameraMode(mode);
  document.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cam === mode);
  });
}
document.querySelectorAll('[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => setCamMode(btn.dataset.cam));
});

const btnApprox = document.getElementById('btn-approx');
let showApprox = true;
btnApprox.addEventListener('click', () => {
  showApprox = !showApprox;
  if (campus) campus.setShowApproxBuildings(showApprox);
  btnApprox.classList.toggle('active', showApprox);
  btnApprox.textContent = showApprox ? 'All Blocks: ON' : 'Detailed Only';
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyE' && missions) missions.handleInteract();
  if (e.code === 'Digit1') setCamMode('close');
  if (e.code === 'Digit2') setCamMode('third');
  if (e.code === 'Digit3') setCamMode('wide');
  if (e.code === 'KeyR') toggleRain();
  if (e.code === 'KeyT') {
    const order = ['daylight', 'sunset', 'night'];
    const idx = (order.indexOf(atmosphere.currentMode) + 1) % order.length;
    setTimeMode(order[idx]);
  }
});

async function init() {
  try {
    loadingStatus.textContent = 'Loading SRMU_Campus_With_Gillu.glb (33.7 MB)…';
    campus = await loadSRMUCampusGLB(scene, renderer, atmosphere, (pct) => {
      const p = Math.round(15 + pct * 70);
      progressBar.style.width = `${p}%`;
      loadingStatus.textContent = `Loading SRMU Campus & Gillu Statue… ${Math.round(pct * 100)}%`;
    });

    progressBar.style.width = '90%';
    loadingStatus.textContent = 'Building campus walls, trees, plants, NPCs & missions…';

    // Strictly close off the campus perimeter & add lush textured plants/trees inside SRMU
    buildCampusPerimeterWall(scene, campus.wallGrid);
    foliage = populateCampusFoliage(scene, campus);

    player = new PlayerController(scene, camera, campus.wallGrid);
    npcs = new StudentSimulation(scene);
    missions = new MissionSystem(campus.landmarks, npcs, {
      footprints: campus.buildingFootprints,
      roadSamples: campus.roadSamples,
      gilluPos: campus.gilluPos,
    });
    entranceGate = buildAnimatedEntranceGate(scene, campus.wallGrid, atmosphere, (msg) => missions.toast(msg));

    // Apply current time/weather hooks to newly added GLB accent lights & road materials
    atmosphere.setTimeOfDay(atmosphere.currentMode);
    if (atmosphere.isRaining) atmosphere.setRain(true);

    // Debug/verification hook for automated multi-angle testing
    window.__SRMU_DEBUG__ = {
      ready: true,
      setTime: setTimeMode,
      setCam: setCamMode,
      setRain: toggleRain,
      setCameraRaw: (x, y, z, tx, ty, tz) => {
        // One-shot cinematic override for inspection (cleared on next teleport/move if needed)
        window.__SRMU_CAM_OVERRIDE__ = { pos: [x, y, z], target: [tx, ty, tz] };
      },
      clearCameraOverride: () => {
        window.__SRMU_CAM_OVERRIDE__ = null;
      },
      teleport: (x, z, yaw = Math.PI) => {
        window.__SRMU_CAM_OVERRIDE__ = null;
        player.rig.root.position.set(x, 0, z);
        player.yaw = yaw;
        player.rig.root.rotation.y = yaw;
      },
      canMoveTo: (x, z) => player._canMoveTo(x, z),
      getState: () => ({
        location: document.getElementById('location-name').textContent,
        playerPos: [
          Number(player.position.x.toFixed(2)),
          Number(player.position.y.toFixed(2)),
          Number(player.position.z.toFixed(2)),
        ],
        yaw: Number(player.yaw.toFixed(3)),
        time: atmosphere.currentMode,
        cam: player.camMode,
        rain: atmosphere.isRaining,
        missionsDone: missions.missions.filter((m) => m.done).length,
        wallSegments: campus.wallGrid.segmentCount,
        gilluPos: [
          Number(campus.gilluPos.x.toFixed(2)),
          Number(campus.gilluPos.y.toFixed(2)),
          Number(campus.gilluPos.z.toFixed(2)),
        ],
      }),
    };

    progressBar.style.width = '100%';
    loadingStatus.textContent = 'Ready!';
    setTimeout(() => loadingScreen.classList.add('fade-out'), 300);

    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      player.update(dt);
      if (window.__SRMU_CAM_OVERRIDE__) {
        const ov = window.__SRMU_CAM_OVERRIDE__;
        camera.position.set(ov.pos[0], ov.pos[1], ov.pos[2]);
        camera.lookAt(ov.target[0], ov.target[1], ov.target[2]);
      }
      npcs.update(dt, elapsed, player.position, missions.riyaFollowing);
      if (foliage) foliage.update(elapsed);
      if (entranceGate) entranceGate.update(dt, player.position);
      if (campus && campus.updateBlackGate) campus.updateBlackGate(dt, player.position);
      missions.update(dt, player.position, player.yaw);
      atmosphere.update(dt, elapsed, player.position);

      atmosphere.render();
    }
    animate();
  } catch (err) {
    console.error('[SRMU] Failed to load campus GLB:', err);
    loadingStatus.textContent = `Error loading campus GLB: ${err?.message || err}`;
    progressBar.style.background = '#ef4444';
  }
}

init();
