import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const SKY_VERT = `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uNightFactor;
  uniform float uTime;
  varying vec3 vWorldPos;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y, 0.0, 1.0);
    vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));

    // Mie sun scattering & disk
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sunDot, 12.0) * 0.42;
    col += uSunColor * smoothstep(0.9985, 0.9996, sunDot) * 2.2;

    // Subtle procedural stars at night
    if (uNightFactor > 0.05 && dir.y > 0.05) {
      vec3 starGrid = floor(dir * 260.0);
      float n = hash(starGrid);
      if (n > 0.9965) {
        float twinkle = 0.65 + 0.35 * sin(uTime * 2.5 + n * 100.0);
        col += vec3(0.85, 0.92, 1.0) * uNightFactor * twinkle * smoothstep(0.05, 0.35, dir.y);
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const TIME_PRESETS = {
  daylight: {
    label: 'Daylight · 10:15 AM',
    sunPos: new THREE.Vector3(95, 130, 75),
    sunColor: new THREE.Color(0xfff5e4),
    sunIntensity: 3.1,
    shadowRadius: 2.2,
    hemiSky: new THREE.Color(0x9bd0ff),
    hemiGround: new THREE.Color(0x4b463c),
    hemiIntensity: 1.05,
    skyTop: new THREE.Color(0x2867b2),
    skyHorizon: new THREE.Color(0xb9dcff),
    fogColor: new THREE.Color(0xb8d8f5),
    fogDensity: 0.0011,
    nightFactor: 0.0,
    exposure: 1.0,
    bloomStrength: 0.16,
  },
  sunset: {
    label: 'Sunset · 05:55 PM',
    sunPos: new THREE.Vector3(-140, 26, 65),
    sunColor: new THREE.Color(0xff8c42),
    sunIntensity: 2.6,
    shadowRadius: 4.5,
    hemiSky: new THREE.Color(0xffa970),
    hemiGround: new THREE.Color(0x2b2233),
    hemiIntensity: 0.8,
    skyTop: new THREE.Color(0x263462),
    skyHorizon: new THREE.Color(0xf98852),
    fogColor: new THREE.Color(0xd97d54),
    fogDensity: 0.0022,
    nightFactor: 0.2,
    exposure: 1.06,
    bloomStrength: 0.36,
  },
  night: {
    label: 'Night · 09:30 PM',
    sunPos: new THREE.Vector3(-60, 110, -80),
    sunColor: new THREE.Color(0x7ca2d6),
    sunIntensity: 0.65,
    shadowRadius: 3.5,
    hemiSky: new THREE.Color(0x243b66),
    hemiGround: new THREE.Color(0x0f1622),
    hemiIntensity: 0.62,
    skyTop: new THREE.Color(0x060b18),
    skyHorizon: new THREE.Color(0x16243d),
    fogColor: new THREE.Color(0x101a2e),
    fogDensity: 0.0026,
    nightFactor: 1.0,
    exposure: 1.12,
    bloomStrength: 0.52,
  },
};

export class AtmosphereSystem {
  constructor(scene, renderer, camera) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.currentMode = 'daylight';
    this.isRaining = false;
    this.nightHooks = [];
    this.wetRoadMaterials = [];
    this.envTargets = [];

    // Renderer tone mapping & soft shadows
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    // Sky Dome
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x2867b2) },
      uHorizonColor: { value: new THREE.Color(0xb9dcff) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4) },
      uSunColor: { value: new THREE.Color(0xfff5e4) },
      uNightFactor: { value: 0.0 },
      uTime: { value: 0.0 },
    };
    const skyGeo = new THREE.SphereGeometry(950, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    scene.add(this.skyMesh);

    // Volumetric-style Fog (light haze so the full campus reads clearly)
    this.fog = new THREE.FogExp2(0xb8d8f5, 0.0011);
    scene.fog = this.fog;

    // Primary Sun / Moon Directional Light
    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 2.8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 120;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.04;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Indirect Bounce Hemisphere Light
    this.hemiLight = new THREE.HemisphereLight(0x9bd0ff, 0x4b463c, 1.05);
    scene.add(this.hemiLight);

    // Drifting Clouds
    this.clouds = this._createClouds();
    scene.add(this.clouds);

    // Rain Particle System
    this.rain = this._createRain();
    this.rain.visible = false;
    scene.add(this.rain);

    // Post-processing Composer
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.25,
      0.55,
      0.88
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // PMREM Environment for PBR metallic & glass reflections
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();

    this.setTimeOfDay('daylight');
  }

  _createClouds() {
    const group = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.cloudMat = cloudMat;

    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    for (let i = 0; i < 24; i++) {
      const cluster = new THREE.Group();
      const puffs = 3 + (i % 4);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        const s = 9 + ((i * 7 + p * 3) % 10);
        m.scale.set(s * 1.6, s * 0.52, s * 1.1);
        m.position.set((p - 1.5) * 10, ((p % 2) - 0.5) * 2.5, ((p * 5) % 6) - 3);
        cluster.add(m);
      }
      cluster.position.set(
        ((i * 53) % 440) - 220,
        92 + ((i * 19) % 28),
        ((i * 89) % 440) - 220
      );
      group.add(cluster);
    }
    return group;
  }

  _createRain() {
    const count = 4200;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = Math.random() * 55;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xcbe4ff,
      size: 0.22,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }

  registerNightHook(fn) {
    this.nightHooks.push(fn);
  }

  registerWetRoadMaterial(mat, baseRoughness = 0.85) {
    this.wetRoadMaterials.push({ mat, baseRoughness });
  }

  setTimeOfDay(mode) {
    const p = TIME_PRESETS[mode] || TIME_PRESETS.daylight;
    this.currentMode = mode;

    this.skyUniforms.uTopColor.value.copy(p.skyTop);
    this.skyUniforms.uHorizonColor.value.copy(p.skyHorizon);
    this.skyUniforms.uSunDir.value.copy(p.sunPos).normalize();
    this.skyUniforms.uSunColor.value.copy(p.sunColor);
    this.skyUniforms.uNightFactor.value = p.nightFactor;

    this.sunLight.position.copy(p.sunPos);
    this.sunLight.color.copy(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.sunLight.shadow.radius = p.shadowRadius;

    this.hemiLight.color.copy(p.hemiSky);
    this.hemiLight.groundColor.copy(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;

    this.fog.color.copy(p.fogColor);
    this.fog.density = this.isRaining ? p.fogDensity * 1.45 : p.fogDensity;

    this.cloudMat.color.copy(mode === 'sunset' ? new THREE.Color(0xffb48a) : mode === 'night' ? new THREE.Color(0x28354a) : new THREE.Color(0xffffff));
    this.cloudMat.opacity = mode === 'night' ? 0.35 : 0.78;

    this.renderer.toneMappingExposure = p.exposure;
    this.bloomPass.strength = p.bloomStrength;

    for (const hook of this.nightHooks) {
      hook(p.nightFactor, mode);
    }

    // Update IBL environment map from sky dome
    const envScene = new THREE.Scene();
    const envSky = this.skyMesh.clone();
    envScene.add(envSky);
    const rt = this.pmrem.fromScene(envScene, 0.04);
    if (this.scene.environment) this.scene.environment.dispose();
    this.scene.environment = rt.texture;
  }

  setRain(enabled) {
    this.isRaining = enabled;
    this.rain.visible = enabled;
    const p = TIME_PRESETS[this.currentMode];
    this.fog.density = enabled ? p.fogDensity * 1.45 : p.fogDensity;

    // Wet road reflections: glossy asphalt when raining
    for (const item of this.wetRoadMaterials) {
      item.mat.roughness = enabled ? 0.14 : item.baseRoughness;
      item.mat.metalness = enabled ? 0.25 : 0.04;
      item.mat.envMapIntensity = enabled ? 1.85 : 0.7;
      item.mat.needsUpdate = true;
    }
  }

  update(dt, elapsed, playerPos) {
    this.skyUniforms.uTime.value = elapsed;
    this.skyMesh.position.copy(playerPos);

    // Keep shadow frustum centered near player for crisp shadows everywhere
    this.sunLight.target.position.set(playerPos.x, 0, playerPos.z);
    const p = TIME_PRESETS[this.currentMode];
    this.sunLight.position.set(
      playerPos.x + p.sunPos.x,
      p.sunPos.y,
      playerPos.z + p.sunPos.z
    );

    // Drift clouds gently
    for (const c of this.clouds.children) {
      c.position.x += dt * 1.8;
      if (c.position.x > 240) c.position.x = -240;
    }

    // Animate rain around player
    if (this.isRaining) {
      this.rain.position.set(playerPos.x, 0, playerPos.z);
      const posAttr = this.rain.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= dt * 36.0;
        if (arr[i] < 0) arr[i] = 55;
      }
      posAttr.needsUpdate = true;
    }
  }

  resize(w, h) {
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  render() {
    this.composer.render();
  }
}
