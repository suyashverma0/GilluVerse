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

function finalizeTex(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates procedural PBR textures (albedo + roughness + bump) for realistic surfaces.
 */
export function createTextureLibrary() {
  const rand = seededRand(4201);

  // 1. Asphalt road with aggregate, subtle cracks, and puddle-ready roughness
  const [asphC, asphCtx] = makeCanvas(512, 512);
  const [asphRC, asphRCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#2a2d34';
  asphCtx.fillRect(0, 0, 512, 512);
  asphRCtx.fillStyle = '#d4d4d4';
  asphRCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 16000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 32 + Math.floor(rand() * 34);
    asphCtx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    asphCtx.fillRect(x, y, 2, 2);

    const rv = 175 + Math.floor(rand() * 65);
    asphRCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    asphRCtx.fillRect(x, y, 2, 2);
  }
  // Subtle surface cracks
  asphCtx.strokeStyle = 'rgba(15,17,22,0.55)';
  asphCtx.lineWidth = 1.2;
  for (let c = 0; c < 6; c++) {
    asphCtx.beginPath();
    let cx = rand() * 512;
    let cy = rand() * 512;
    asphCtx.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      cx += (rand() - 0.5) * 36;
      cy += rand() * 28;
      asphCtx.lineTo(cx, cy);
    }
    asphCtx.stroke();
  }

  // 2. Pavement / interlocking concrete tiles
  const [paveC, paveCtx] = makeCanvas(512, 512);
  const [paveBC, paveBCtx] = makeCanvas(512, 512);
  paveCtx.fillStyle = '#9aa0a6';
  paveCtx.fillRect(0, 0, 512, 512);
  paveBCtx.fillStyle = '#c8c8c8';
  paveBCtx.fillRect(0, 0, 512, 512);
  const tile = 64;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      const shade = 145 + Math.floor(rand() * 24);
      paveCtx.fillStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
      paveCtx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      paveBCtx.fillStyle = '#555555';
      paveBCtx.strokeRect(x, y, tile, tile);
    }
  }
  for (let i = 0; i < 4000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    paveCtx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)';
    paveCtx.fillRect(x, y, 2, 2);
  }

  // 3. Institutional plaster/concrete facade with subtle weathering
  const [wallC, wallCtx] = makeCanvas(512, 512);
  wallCtx.fillStyle = '#ebe6dc';
  wallCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const a = 0.02 + rand() * 0.04;
    wallCtx.fillStyle = rand() > 0.5 ? `rgba(120,110,95,${a})` : `rgba(255,255,255,${a})`;
    wallCtx.fillRect(x, y, 3, 3);
  }
  // Subtle horizontal architectural grooves
  wallCtx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 64; y < 512; y += 128) {
    wallCtx.fillRect(0, y, 512, 3);
  }

  // 4. Grass / campus lawn
  const [grassC, grassCtx] = makeCanvas(512, 512);
  grassCtx.fillStyle = '#2d5a27';
  grassCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const g = 75 + Math.floor(rand() * 65);
    const r = 30 + Math.floor(rand() * 35);
    const b = 20 + Math.floor(rand() * 25);
    grassCtx.fillStyle = `rgb(${r},${g},${b})`;
    grassCtx.fillRect(x, y, 2, 4);
  }

  // 5. Tree bark
  const [barkC, barkCtx] = makeCanvas(256, 512);
  barkCtx.fillStyle = '#4a3728';
  barkCtx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    barkCtx.fillStyle = rand() > 0.4 ? '#35261b' : '#5e4735';
    barkCtx.fillRect(x, y, 2 + rand() * 3, 18 + rand() * 30);
  }

  // 6. Leaf cluster alpha texture (detailed individual leaves)
  const [leafC, leafCtx] = makeCanvas(256, 256);
  leafCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 36; i++) {
    const cx = 40 + rand() * 176;
    const cy = 40 + rand() * 176;
    const ang = rand() * Math.PI * 2;
    const rx = 14 + rand() * 12;
    const ry = 6 + rand() * 5;
    leafCtx.save();
    leafCtx.translate(cx, cy);
    leafCtx.rotate(ang);
    const g = 105 + Math.floor(rand() * 60);
    leafCtx.fillStyle = `rgb(${35 + Math.floor(rand() * 25)},${g},${28 + Math.floor(rand() * 20)})`;
    leafCtx.beginPath();
    leafCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    leafCtx.fill();
    leafCtx.strokeStyle = 'rgba(20,50,15,0.45)';
    leafCtx.lineWidth = 1;
    leafCtx.beginPath();
    leafCtx.moveTo(-rx, 0);
    leafCtx.lineTo(rx, 0);
    leafCtx.stroke();
    leafCtx.restore();
  }
  const leafTex = new THREE.CanvasTexture(leafC);
  leafTex.colorSpace = THREE.SRGBColorSpace;

  // 7. Drainage grate texture
  const [grateC, grateCtx] = makeCanvas(128, 128);
  grateCtx.fillStyle = '#3b424c';
  grateCtx.fillRect(0, 0, 128, 128);
  grateCtx.fillStyle = '#11151c';
  for (let y = 14; y < 114; y += 14) {
    grateCtx.fillRect(14, y, 44, 7);
    grateCtx.fillRect(70, y, 44, 7);
  }
  const grateTex = new THREE.CanvasTexture(grateC);
  grateTex.colorSpace = THREE.SRGBColorSpace;

  // 8. SRMU Curved Terracotta-Red Mosaic Tile Wall (from vs_TEm1_XS8_hqdefault.jpg)
  const [redC, redCtx] = makeCanvas(512, 256);
  redCtx.fillStyle = '#9e2e20';
  redCtx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 512; x += 16) {
      const r = 152 + Math.floor((rand() - 0.5) * 28);
      const g = 46 + Math.floor((rand() - 0.5) * 14);
      const b = 33 + Math.floor((rand() - 0.5) * 12);
      redCtx.fillStyle = `rgb(${r},${g},${b})`;
      redCtx.fillRect(x + 1, y + 1, 14, 14);
      redCtx.strokeStyle = 'rgba(225,205,195,0.45)';
      redCtx.lineWidth = 1;
      redCtx.strokeRect(x + 0.5, y + 0.5, 15, 15);
    }
  }

  // 9. Stacked Stone / Slate Cladding for SRMU Main Gate central pier (from g_ZnDDyLUTE_hqdefault.jpg)
  const [stoneC, stoneCtx] = makeCanvas(256, 256);
  stoneCtx.fillStyle = '#6c5a4b';
  stoneCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    let x = (y % 32 === 0 ? 0 : -18);
    while (x < 256) {
      const sw = 28 + Math.floor(rand() * 34);
      const shade = 82 + Math.floor(rand() * 48);
      stoneCtx.fillStyle = `rgb(${shade + 16},${shade + 4},${shade - 10})`;
      stoneCtx.fillRect(x + 1, y + 1, sw - 2, 14);
      x += sw;
    }
  }

  // 10. Rooftop Solar Panel Array (from vs_TEm1_XS8_3.jpg)
  const [solC, solCtx] = makeCanvas(256, 128);
  solCtx.fillStyle = '#0f2d5e';
  solCtx.fillRect(0, 0, 256, 128);
  solCtx.strokeStyle = '#cbd5e1';
  solCtx.lineWidth = 2;
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      solCtx.strokeRect(x + 1, y + 1, 30, 30);
    }
  }

  return {
    asphalt: finalizeTex(asphC, 16, 16, true),
    asphaltRoughness: finalizeTex(asphRC, 16, 16, false),
    pavement: finalizeTex(paveC, 12, 12, true),
    pavementBump: finalizeTex(paveBC, 12, 12, false),
    wall: finalizeTex(wallC, 4, 2, true),
    grass: finalizeTex(grassC, 28, 28, true),
    bark: finalizeTex(barkC, 1, 2, true),
    leafCluster: leafTex,
    grate: grateTex,
    redMosaic: finalizeTex(redC, 3, 1, true),
    stackedStone: finalizeTex(stoneC, 2, 3, true),
    solarPanel: finalizeTex(solC, 2, 1, true),
  };
}

/**
 * Creates a crisp signboard CanvasTexture with optional glow styling.
 */
export function createSignTexture(title, subtitle = '', bg = '#0f294a', fg = '#ffffff', accent = '#f59e0b') {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 148);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px "Segoe UI", sans-serif';
  ctx.fillText(title, 256, subtitle ? 62 : 80, 470);

  if (subtitle) {
    ctx.fillStyle = accent;
    ctx.font = '600 20px "Segoe UI", sans-serif';
    ctx.fillText(subtitle, 256, 108, 470);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
