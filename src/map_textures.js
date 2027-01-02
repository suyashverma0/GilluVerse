import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function toTex(canvas, isColor = true, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

function buildNoiseTex(baseRgb, amp, grainAmp, size = 256, seed = 11, repeat = 1, mode = 'plaster') {
  const rand = seededRand(seed);
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);

  const img = ctx.createImageData(size, size);
  const bimg = bctx.createImageData(size, size);
  const rimg = rctx.createImageData(size, size);

  // Coarse tileable noise grid
  const cells = mode === 'foliage' ? 16 : 8;
  const grid = new Float32Array(cells * cells);
  for (let i = 0; i < grid.length; i++) grid[i] = rand() - 0.5;

  const sampleCoarse = (u, v) => {
    const gx = u * cells;
    const gy = v * cells;
    const x0 = Math.floor(gx) % cells;
    const y0 = Math.floor(gy) % cells;
    const x1 = (x0 + 1) % cells;
    const y1 = (y0 + 1) % cells;
    const fx = gx - Math.floor(gx);
    const fy = gy - Math.floor(gy);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = grid[y0 * cells + x0] * (1 - sx) + grid[y0 * cells + x1] * sx;
    const b = grid[y1 * cells + x0] * (1 - sx) + grid[y1 * cells + x1] * sx;
    return a * (1 - sy) + b * sy;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const u = x / size;
      const v = y / size;
      let n = sampleCoarse(u, v) * amp;
      let g = (rand() - 0.5) * grainAmp;
      let h = n * 1.4 + g * 1.6;
      let rMod = 0;

      if (mode === 'corrugated') {
        const rib = Math.sin(u * Math.PI * 2 * 10);
        n += rib * 12;
        h += rib * 50;
      } else if (mode === 'slats') {
        const slat = (x % 16) < 3 ? -18 : 6;
        n += slat;
        h += slat * 2.2;
      } else if (mode === 'brushed') {
        const streak = (rand() - 0.5) * 14 + Math.sin(v * Math.PI * 2 * 36) * 4;
        n = streak;
        h = streak * 2;
      } else if (mode === 'soil') {
        if (rand() > 0.985) {
          n += 36;
          h += 38;
        }
      } else if (mode === 'foliage') {
        const dot = Math.sin(u * Math.PI * 2 * 12) * Math.cos(v * Math.PI * 2 * 12);
        n += dot * 16;
        h += dot * 28;
      } else if (mode === 'terracotta') {
        const ring = Math.sin(v * Math.PI * 2 * 4) * 5;
        n += ring;
        h += ring * 2;
      } else if (mode === 'grass') {
        rMod = (rand() - 0.5) * 20;
      }

      img.data[idx] = Math.max(0, Math.min(255, baseRgb[0] + n + g));
      img.data[idx + 1] = Math.max(0, Math.min(255, baseRgb[1] + n + g + rMod * 0.5));
      img.data[idx + 2] = Math.max(0, Math.min(255, baseRgb[2] + n + g));
      img.data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, 128 + h));
      bimg.data[idx] = bimg.data[idx + 1] = bimg.data[idx + 2] = bv;
      bimg.data[idx + 3] = 255;

      const rv = Math.max(30, Math.min(250, 175 + n * 1.4 + g * 1.1));
      rimg.data[idx] = rimg.data[idx + 1] = rimg.data[idx + 2] = rv;
      rimg.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  return {
    map: toTex(c, true, repeat, repeat),
    bumpMap: toTex(bc, false, repeat, repeat),
    roughnessMap: toTex(rc, false, repeat, repeat),
  };
}

function buildSolarTexture() {
  const [c, ctx] = makeCanvas(256, 256);
  const [bc, bctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#0d2654';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = 'rgb(120,120,120)';
  bctx.fillRect(0, 0, 256, 256);

  // Fine photovoltaic silicon cell lines
  ctx.strokeStyle = 'rgba(180,205,235,0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  // Major panel frames
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  bctx.strokeStyle = 'rgb(220,220,220)';
  bctx.lineWidth = 4;
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 128) {
      ctx.strokeRect(x + 2, y + 2, 124, 60);
      bctx.strokeRect(x + 2, y + 2, 124, 60);
    }
  }
  return { map: toTex(c, true, 1, 1), bumpMap: toTex(bc, false, 1, 1) };
}

function buildWindowGlassTexture() {
  const [c, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#2a4562');
  grad.addColorStop(0.45, '#193048');
  grad.addColorStop(0.5, '#3b5f80');
  grad.addColorStop(1, '#122234');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle interior blinds hint
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 256; y += 18) {
    ctx.fillRect(0, y, 256, 4);
  }
  return toTex(c, true, 1, 1);
}

function buildBannerTexture(isTeal) {
  const [c, ctx] = makeCanvas(256, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (isTeal) {
    grad.addColorStop(0, '#135c62');
    grad.addColorStop(1, '#1d8a8e');
  } else {
    grad.addColorStop(0, '#142d6e');
    grad.addColorStop(1, '#2650ad');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle fabric weave grain
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < 512; y += 4) ctx.fillRect(0, y, 256, 1);

  // Diagonal architectural accent stripes
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(0, 390);
  ctx.lineTo(256, 290);
  ctx.lineTo(256, 330);
  ctx.lineTo(0, 430);
  ctx.closePath();
  ctx.fill();

  // Crisp gold border + university motif
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 492);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px "Segoe UI", sans-serif';
  ctx.fillText('SRMU', 128, 128);

  ctx.fillStyle = '#fcd34d';
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.fillText(isTeal ? 'INNOVATION' : 'EXCELLENCE', 128, 178);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  ctx.fillText(isTeal ? 'ENGINEERING' : 'LEADERSHIP', 128, 224);

  // Minimal geometric sun/crest emblem
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 355, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 355, 16, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '600 16px "Segoe UI", sans-serif';
  ctx.fillText('LUCKNOW · DEVA RD', 128, 456);

  return toTex(c, true, 1, 1);
}

/**
 * Generates a rich tiled campus grass & meadow texture for the outer horizon skirt
 * so the world never ends in a flat solid color plane.
 */
export function createHorizonGrassTexture() {
  return buildNoiseTex([78, 108, 56], 28, 24, 512, 888, 64, 'grass');
}

/**
 * Upgrades flat untextured materials inside the loaded GLB IN MEMORY ONLY
 * (never writes or modifies the original GLB file on disk).
 */
export function upgradeGLBMaterial(m, maxAniso = 8) {
  if (!m) return;
  const mn = (m.name || '').toLowerCase();

  // Keep existing embedded textures crisp
  if (m.map) m.map.anisotropy = maxAniso;
  if (m.normalMap) m.normalMap.anisotropy = maxAniso;

  const setPBR = (bundle, rough = 0.78, metal = 0.0, bumpScale = 0.05) => {
    if (!m.map && bundle.map) {
      m.map = bundle.map;
      m.color.setRGB(1, 1, 1);
    }
    if (!m.normalMap && !m.bumpMap && bundle.bumpMap) {
      m.bumpMap = bundle.bumpMap;
      m.bumpScale = bumpScale;
    }
    if (!m.roughnessMap && bundle.roughnessMap) {
      m.roughnessMap = bundle.roughnessMap;
    }
    m.roughness = rough;
    m.metalness = metal;
    m.needsUpdate = true;
  };

  // Already textured materials: add subtle roughness/depth polish
  if (mn === 's2_grass') {
    m.roughness = 0.94;
    if (m.normalScale) m.normalScale.set(1.25, 1.25);
    return;
  }
  if (mn.includes('plaster_') || mn === 's2_concrete' || mn === 's2_roof_concrete' || mn === 's2_stone_cladding') {
    if (m.normalScale) m.normalScale.set(1.15, 1.15);
    m.roughness = 0.86;
    return;
  }
  if (mn === 's2_asphalt' || mn.includes('paver')) {
    if (m.normalScale) m.normalScale.set(1.3, 1.3);
    return;
  }
  if (mn === 's2_bark') {
    if (m.normalScale) m.normalScale.set(1.5, 1.5);
    return;
  }
  if (mn === 's2_granite') {
    m.roughness = 0.24;
    m.metalness = 0.08;
    return;
  }
  if (mn === 'gillu_fur_darkbrown' || mn === 'gillu_fur_creamwhite' || mn === 'gillu_tail_innergrey') {
    const b = buildNoiseTex([128, 128, 128], 10, 14, 128, mn.length * 19, 3, 'plaster');
    m.bumpMap = b.bumpMap;
    m.bumpScale = 0.018;
    m.needsUpdate = true;
    return;
  }
  if (mn === 'gillu_jacket_charcoal') {
    const b = buildNoiseTex([40, 38, 40], 8, 12, 128, 71, 2, 'plaster');
    m.bumpMap = b.bumpMap;
    m.bumpScale = 0.025;
    m.needsUpdate = true;
    return;
  }

  // Only upgrade flat untextured campus materials below
  if (m.map) return;

  if (mn === 's2_beige_paint') {
    setPBR(buildNoiseTex([208, 190, 165], 22, 14, 256, 12, 2, 'plaster'), 0.84, 0.0, 0.05);
  } else if (mn === 's2_teal_paint') {
    setPBR(buildNoiseTex([30, 132, 126], 20, 12, 256, 13, 2, 'plaster'), 0.56, 0.04, 0.04);
  } else if (mn === 's2_letter_white') {
    setPBR(buildNoiseTex([235, 234, 228], 12, 8, 128, 14, 1, 'plaster'), 0.52, 0.0, 0.02);
  } else if (mn === 's2_dry_ground') {
    setPBR(buildNoiseTex([120, 96, 68], 34, 26, 256, 15, 3, 'soil'), 0.94, 0.0, 0.09);
  } else if (mn === 's2_terracotta') {
    setPBR(buildNoiseTex([176, 74, 48], 24, 16, 256, 16, 1, 'terracotta'), 0.78, 0.0, 0.06);
  } else if (mn === 's2_platform_black') {
    setPBR(buildNoiseTex([38, 39, 43], 18, 10, 256, 17, 2, 'slats'), 0.48, 0.25, 0.08);
  } else if (mn === 's2_steel') {
    setPBR(buildNoiseTex([185, 192, 200], 14, 12, 256, 18, 2, 'brushed'), 0.34, 0.86, 0.04);
  } else if (mn === 's2_iron') {
    setPBR(buildNoiseTex([46, 48, 54], 14, 12, 256, 19, 2, 'brushed'), 0.44, 0.72, 0.04);
  } else if (mn === 's2_window_frame') {
    setPBR(buildNoiseTex([68, 50, 42], 12, 10, 128, 20, 2, 'brushed'), 0.46, 0.38, 0.03);
  } else if (mn === 's2_green_roof_sheet') {
    setPBR(buildNoiseTex([46, 104, 84], 18, 10, 256, 21, 3, 'corrugated'), 0.42, 0.42, 0.12);
  } else if (mn === 's2_solar_panel') {
    const s = buildSolarTexture();
    m.map = s.map;
    m.bumpMap = s.bumpMap;
    m.bumpScale = 0.06;
    m.color.setRGB(1, 1, 1);
    m.roughness = 0.18;
    m.metalness = 0.58;
    m.envMapIntensity = 1.65;
    m.needsUpdate = true;
  } else if (mn === 's2_glass') {
    m.map = buildWindowGlassTexture();
    m.color.setRGB(1, 1, 1);
    m.roughness = 0.07;
    m.metalness = 0.45;
    m.envMapIntensity = 1.8;
    m.needsUpdate = true;
  } else if (mn === 's2_leaf_light') {
    setPBR(buildNoiseTex([88, 146, 52], 32, 22, 256, 22, 2, 'foliage'), 0.76, 0.0, 0.11);
  } else if (mn === 's2_leaf_dark') {
    setPBR(buildNoiseTex([46, 92, 36], 28, 20, 256, 23, 2, 'foliage'), 0.80, 0.0, 0.11);
  } else if (mn === 's2_flowers') {
    setPBR(buildNoiseTex([192, 48, 86], 42, 26, 128, 24, 2, 'foliage'), 0.68, 0.0, 0.08);
  } else if (mn === 's2_banner_teal') {
    m.map = buildBannerTexture(true);
    m.color.setRGB(1, 1, 1);
    m.roughness = 0.58;
    m.side = THREE.DoubleSide;
    m.needsUpdate = true;
  } else if (mn === 's2_banner_blue') {
    m.map = buildBannerTexture(false);
    m.color.setRGB(1, 1, 1);
    m.roughness = 0.58;
    m.side = THREE.DoubleSide;
    m.needsUpdate = true;
  } else if (mn === 's2_kerb_black') {
    setPBR(buildNoiseTex([42, 42, 44], 18, 16, 128, 25, 2, 'plaster'), 0.82, 0.0, 0.06);
  } else if (mn === 's2_kerb_yellow') {
    setPBR(buildNoiseTex([224, 174, 34], 22, 16, 128, 26, 2, 'plaster'), 0.78, 0.0, 0.06);
  } else if (mn === 's2_road_paint') {
    setPBR(buildNoiseTex([228, 226, 214], 14, 14, 128, 27, 2, 'plaster'), 0.72, 0.0, 0.04);
  } else if (mn === 's2_kiosk_red') {
    setPBR(buildNoiseTex([168, 30, 32], 18, 12, 128, 28, 1, 'plaster'), 0.45, 0.1, 0.03);
  } else if (mn === 's2_kiosk_pink') {
    setPBR(buildNoiseTex([208, 62, 102], 18, 12, 128, 29, 1, 'plaster'), 0.45, 0.1, 0.03);
  } else if (mn === 's2_kiosk_yellow') {
    setPBR(buildNoiseTex([232, 180, 42], 18, 12, 128, 30, 1, 'plaster'), 0.5, 0.05, 0.03);
  }
}
