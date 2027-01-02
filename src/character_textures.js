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

function toTex(canvas, isColor = true, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

/**
 * Natural human skin texture with warm pore grain and subtle bump map.
 */
export function createSkinTexture(baseHex = 0xd69a70, seed = 101) {
  const rand = seededRand(seed);
  const [r, g, b] = hexToRgb(baseHex);
  const [c, ctx] = makeCanvas(256, 256);
  const [bc, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, 256, 256);

  // Soft tonal variation & fine skin pores
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const d = Math.floor((rand() - 0.5) * 18);
    ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, r + d))},${Math.max(0, Math.min(255, g + d))},${Math.max(0, Math.min(255, b + d))},0.35)`;
    ctx.fillRect(x, y, 2, 2);
    const bv = 112 + Math.floor(rand() * 32);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  return { map: toTex(c, true), bumpMap: toTex(bc, false) };
}

/**
 * Expressive natural face CanvasTexture mapped onto the front of the head sphere.
 * UV convention on Three.js SphereGeometry:
 *   phiStart = -PI/2 -> front (+Z) sits squarely at u = 0.5!
 */
export function createFaceTexture(skinHex = 0xd69a70, irisHex = '#2c1e14', lipHex = '#a85a50', hasBeard = false, seed = 202) {
  const rand = seededRand(seed);
  const [r, g, b] = hexToRgb(skinHex);
  const [c, ctx] = makeCanvas(512, 256);

  // Base warm skin fill
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle skin grain
  for (let i = 0; i < 5500; i++) {
    const x = rand() * 512;
    const y = rand() * 256;
    const d = Math.floor((rand() - 0.5) * 14);
    ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, r + d))},${Math.max(0, Math.min(255, g + d))},${Math.max(0, Math.min(255, b + d))},0.28)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Face center at u = 0.5 (x = 256), eye line slightly above equator (y = 118)
  const cx = 256;

  // Warm soft blush on cheeks
  for (const sx of [-36, 36]) {
    const grad = ctx.createRadialGradient(cx + sx, 146, 2, cx + sx, 146, 24);
    grad.addColorStop(0, 'rgba(205, 92, 82, 0.24)');
    grad.addColorStop(1, 'rgba(205, 92, 82, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx + sx, 146, 24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft brow bone & forehead shading
  const fhGrad = ctx.createLinearGradient(0, 60, 0, 128);
  fhGrad.addColorStop(0, 'rgba(40,22,12,0.16)');
  fhGrad.addColorStop(1, 'rgba(40,22,12,0.0)');
  ctx.fillStyle = fhGrad;
  ctx.fillRect(190, 60, 132, 68);

  // Eyes (left & right)
  for (const dir of [-1, 1]) {
    const ex = cx + dir * 27;
    const ey = 122;

    // Soft eyelid crease shadow
    ctx.strokeStyle = 'rgba(72, 38, 22, 0.48)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 2, 14, 10, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // White sclera
    ctx.fillStyle = '#f5f2ee';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 12.5, 8.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris
    ctx.fillStyle = irisHex;
    ctx.beginPath();
    ctx.arc(ex, ey, 6.4, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#0d0b0c';
    ctx.beginPath();
    ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Crisp catchlight
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(ex - 2.3, ey - 2.4, 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash line
    ctx.strokeStyle = '#1b1411';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 13.0, 8.4, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    // Natural dark eyebrow
    ctx.strokeStyle = '#1e1612';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - dir * 13, ey - 17);
    ctx.quadraticCurveTo(ex, ey - 22, ex + dir * 15, ey - 15);
    ctx.stroke();
  }

  // Subtle nose bridge & nostril shading
  const noseGrad = ctx.createLinearGradient(cx - 10, 124, cx + 10, 124);
  noseGrad.addColorStop(0, 'rgba(70,38,20,0.0)');
  noseGrad.addColorStop(0.5, 'rgba(255,232,210,0.22)');
  noseGrad.addColorStop(1, 'rgba(70,38,20,0.0)');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(cx - 10, 122, 20, 34);
  ctx.fillStyle = 'rgba(75,40,22,0.34)';
  ctx.beginPath();
  ctx.ellipse(cx - 5, 154, 4, 2.2, 0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + 5, 154, 4, 2.2, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Optional subtle short stubble beard for some male students
  if (hasBeard) {
    ctx.fillStyle = 'rgba(28, 22, 18, 0.28)';
    for (let i = 0; i < 650; i++) {
      const x = cx + (rand() - 0.5) * 86;
      const y = 160 + rand() * 52;
      ctx.fillRect(x, y, 1.5, 2.2);
    }
  }

  // Natural warm smile
  ctx.strokeStyle = lipHex;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 17, 174);
  ctx.quadraticCurveTo(cx, 184, cx + 17, 174);
  ctx.stroke();
  // Soft inner smile line
  ctx.strokeStyle = 'rgba(75, 28, 24, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx - 14, 174.5);
  ctx.quadraticCurveTo(cx, 181, cx + 14, 174.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Natural directional hair strand texture + bump map.
 */
export function createHairTexture(baseHex = 0x1b1613, seed = 303) {
  const rand = seededRand(seed);
  const [r, g, b] = hexToRgb(baseHex);
  const [c, ctx] = makeCanvas(256, 256);
  const [bc, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = 'rgb(110,110,110)';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 950; i++) {
    const x = rand() * 256;
    const w = 1 + rand() * 2;
    const shade = Math.floor((rand() - 0.35) * 32);
    ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, r + shade))},${Math.max(0, Math.min(255, g + shade))},${Math.max(0, Math.min(255, b + shade))},0.75)`;
    ctx.fillRect(x, 0, w, 256);
    const bv = 90 + Math.floor(rand() * 90);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, 0, w, 256);
  }

  return { map: toTex(c, true, 2, 1), bumpMap: toTex(bc, false, 2, 1) };
}

/**
 * Cotton shirt / polo fabric texture with micro-weave, subtle fold shading,
 * collar placket, and optional university chest emblem.
 */
export function createFabricTexture(shirtHex = 0x0284c7, style = 'polo', seed = 404) {
  const rand = seededRand(seed);
  const [r, g, b] = hexToRgb(shirtHex);
  const [c, ctx] = makeCanvas(256, 256);
  const [bc, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, 256, 256);

  // Cotton cross-weave grain
  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(0, y, 256, 1);
    bctx.fillStyle = y % 4 === 0 ? 'rgb(142,142,142)' : 'rgb(114,114,114)';
    bctx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(x, 0, 1, 256);
  }

  // Soft vertical drapery / crease shadows
  for (let i = 0; i < 6; i++) {
    const fx = 28 + i * 38 + (rand() - 0.5) * 10;
    const grad = ctx.createLinearGradient(fx - 12, 0, fx + 12, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, i % 2 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(fx - 12, 0, 24, 256);
  }

  // Subtle hem stitch at bottom
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 242);
  ctx.lineTo(256, 242);
  ctx.stroke();
  ctx.setLineDash([]);

  if (style === 'stripe') {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, 82, 256, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, 112, 256, 8);
  } else if (style === 'polo') {
    // Collar placket & buttons
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(118, 0, 20, 68);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(128, 26, 3.2, 0, Math.PI * 2);
    ctx.arc(128, 48, 3.2, 0, Math.PI * 2);
    ctx.fill();
    // Small chest crest badge (player/campus varsity touch)
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.arc(172, 74, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f294a';
    ctx.font = 'bold 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SR', 172, 74.5);
  }

  return { map: toTex(c, true), bumpMap: toTex(bc, false) };
}

/**
 * Realistic diagonal-twill denim jeans / chino trousers texture with seam stitching.
 */
export function createDenimTexture(pantsHex = 0x1e2e4a, seed = 505) {
  const rand = seededRand(seed);
  const [r, g, b] = hexToRgb(pantsHex);
  const [c, ctx] = makeCanvas(256, 256);
  const [bc, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, 256, 256);

  // Diagonal denim twill lines
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  bctx.strokeStyle = 'rgb(152,152,152)';
  ctx.lineWidth = 1;
  bctx.lineWidth = 1;
  for (let i = -256; i < 512; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i + 256, 256);
    bctx.stroke();
  }

  // Subtle fade variation down thigh/knee
  const fade = ctx.createRadialGradient(128, 120, 12, 128, 120, 110);
  fade.addColorStop(0, 'rgba(255,255,255,0.12)');
  fade.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 256, 256);

  // Noise specks
  for (let i = 0; i < 2000; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Side double-stitching seam
  ctx.strokeStyle = 'rgba(205, 162, 92, 0.55)';
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(12, 256);
  ctx.moveTo(244, 0);
  ctx.lineTo(244, 256);
  ctx.stroke();
  ctx.setLineDash([]);

  return { map: toTex(c, true), bumpMap: toTex(bc, false) };
}

/**
 * Ripstop nylon backpack texture with pocket seams and zipper detail.
 */
export function createBackpackTexture(bagHex = 0x1e2530) {
  const [r, g, b] = hexToRgb(bagHex);
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 256, 256);

  // Ripstop grid weave
  ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 8) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }

  // Outer zipper panel & silver reflective accent strip
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(34, 128, 188, 102);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(38, 128);
  ctx.lineTo(218, 128);
  ctx.stroke();
  ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
  ctx.fillRect(58, 174, 140, 8);

  return toTex(c, true);
}

/**
 * Crisp sneaker mesh upper texture with toe guard and lace detailing.
 */
export function createShoeTexture(accentHex = '#0ea5e9') {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 256, 128);

  // Woven sneaker mesh
  ctx.fillStyle = 'rgba(30,41,59,0.08)';
  for (let y = 0; y < 96; y += 6) {
    for (let x = 0; x < 256; x += 6) {
      ctx.fillRect(x, y, 3, 3);
    }
  }
  // Colored side stripe
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 42, 256, 16);
  // White rubber midsole at bottom
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 94, 256, 24);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 118, 256, 10);

  return toTex(c, true);
}
