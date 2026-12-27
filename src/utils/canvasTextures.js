import * as THREE from 'three';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Classic Architectural Storefront Signboard Texture (framed like '강남 브루 카페' in reference!)
 */
export function createStoreSignTexture(title, subtitle, bgColor, textColor, icon = '') {
  const c = makeCanvas(512, 176);
  const ctx = c.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle architectural stone/metal texture grain on sign panel
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect((i * 73) % 512, (i * 41) % 176, 3, 2);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.48)';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, c.width - 36, c.height - 36);

  ctx.fillStyle = textColor;
  ctx.font = 'bold 44px "Pretendard", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${icon ? icon + ' ' : ''}${title}`, c.width / 2, 72);

  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  ctx.font = '600 20px "Pretendard", "Segoe UI", sans-serif';
  ctx.fillText(subtitle, c.width / 2, 126);

  return finalizeTexture(c);
}

/**
 * Limestone / Travertine Store Wall Cladding Texture + Bump Map
 */
let _limestoneCache = null;
export function createLimestoneWallTextures() {
  if (_limestoneCache) return _limestoneCache;
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const b = makeCanvas(256, 256);
  const bCtx = b.getContext('2d');

  ctx.fillStyle = '#e8e0d2';
  ctx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, 256, 256);

  const rows = 6;
  const cols = 3;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + off;
      const y = r * rh;
      const v = 226 + ((r * 7 + col * 5) % 14);
      ctx.fillStyle = `rgb(${v}, ${v - 7}, ${v - 18})`;
      ctx.fillRect(x + 1.5, y + 1.5, cw - 3, rh - 3);

      bCtx.fillStyle = '#ededed';
      bCtx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
    }
  }
  for (let i = 0; i < 1800; i++) {
    const px = (i * 67) % 256;
    const py = (i * 131) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90,78,65,0.06)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(px, py, 2, 2);
  }

  _limestoneCache = {
    map: finalizeTexture(c, { repeatX: 2, repeatY: 2 }),
    bumpMap: finalizeTexture(b, { repeatX: 2, repeatY: 2, srgb: false }),
  };
  return _limestoneCache;
}

/**
 * Seoul Metro Station Exit Signboard (2호선 강남역 / 역삼역 / 9호선 신논현·언주 / 신분당선)
 */
export function createSubwaySignTexture(exitNum, line, stationName = '강남역', stationEn = 'Gangnam Station') {
  const c = makeCanvas(512, 160);
  const ctx = c.getContext('2d');
  const isLine2 = line === '2호선';
  const isLine9 = line === '9호선';
  const lineColor = isLine2 ? '#2db44c' : isLine9 ? '#c9a13b' : '#d62839';
  const lineText = isLine2 ? '2' : isLine9 ? '9' : '신분당';

  ctx.fillStyle = '#171c22';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = lineColor;
  ctx.fillRect(0, 0, c.width, 15);
  ctx.fillRect(0, c.height - 11, c.width, 11);

  ctx.beginPath();
  ctx.arc(74, 82, 34, 0, Math.PI * 2);
  ctx.fillStyle = lineColor;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = (isLine2 || isLine9)
    ? 'bold 40px "Pretendard", "Segoe UI", sans-serif'
    : 'bold 20px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lineText, 74, 84);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText(stationName, 126, 68);

  ctx.fillStyle = '#b9c4d0';
  ctx.font = '600 19px "Segoe UI", sans-serif';
  ctx.fillText(stationEn, 128, 110);

  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.roundRect(354, 34, 134, 92, 12);
  ctx.fill();

  ctx.fillStyle = '#192028';
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px "Pretendard", "Segoe UI", sans-serif';
  ctx.fillText(exitNum, 421, 70);
  ctx.font = 'bold 19px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText('번 출구', 421, 108);

  return finalizeTexture(c);
}

/**
 * Honed Dark Granite Stone Tile Texture + Bump Map (for subway bases & podium piers)
 */
let _darkGraniteCache = null;
export function createDarkGraniteTextures() {
  if (_darkGraniteCache) return _darkGraniteCache;
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const b = makeCanvas(256, 256);
  const bCtx = b.getContext('2d');

  ctx.fillStyle = '#363b42';
  ctx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = '#777777';
  bCtx.fillRect(0, 0, 256, 256);

  const rh = 64;
  const cw = 128;
  for (let r = 0; r < 4; r++) {
    const off = (r % 2) * 64;
    for (let col = -1; col <= 2; col++) {
      const x = col * cw + off;
      const y = r * rh;
      const v = 56 + ((r * 9 + col * 5) % 12);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 9})`;
      ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      bCtx.fillStyle = '#dedede';
      bCtx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
    }
  }
  for (let i = 0; i < 2400; i++) {
    const v = 42 + (i % 38);
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 6},0.28)`;
    ctx.fillRect((i * 83) % 256, (i * 149) % 256, 2, 2);
  }
  _darkGraniteCache = {
    map: finalizeTexture(c, { repeatX: 2, repeatY: 1 }),
    bumpMap: finalizeTexture(b, { repeatX: 2, repeatY: 1, srgb: false }),
  };
  return _darkGraniteCache;
}

/**
 * Ribbed Metallic Escalator Step Tread Texture
 */
let _escalatorTex = null;
export function createEscalatorTreadTexture() {
  if (_escalatorTex) return _escalatorTex;
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d333b';
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = '#474f59';
    ctx.fillRect(0, y, 128, 10);
    ctx.fillStyle = '#f0c438'; // yellow safety demarcation border on escalator treads!
    ctx.fillRect(3, y, 4, 10);
    ctx.fillRect(121, y, 4, 10);
    ctx.fillStyle = '#181c22';
    ctx.fillRect(0, y + 10, 128, 6);
  }
  for (let x = 10; x < 118; x += 6) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x, 0, 2, 256);
  }
  _escalatorTex = finalizeTexture(c, { repeatX: 1, repeatY: 3 });
  return _escalatorTex;
}

/**
 * Photoreal Korean Commercial & Office Building Facade (matching Image 1 & Image 3!)
 * Stone tile grid + bump mortar lines + recessed green-tinted windows + upper-floor Korean clinic/office signs!
 */
export function createBuildingFacadeTextures(tintHex, cols = 6, rows = 14) {
  const W = 512;
  const H = 1024;
  const dayCanvas = makeCanvas(W, H);
  const dCtx = dayCanvas.getContext('2d');

  const emitCanvas = makeCanvas(W, H);
  const eCtx = emitCanvas.getContext('2d');

  const bumpCanvas = makeCanvas(W, H);
  const bCtx = bumpCanvas.getContext('2d');

  // Stone tile cladding base
  dCtx.fillStyle = '#c9c2b8';
  dCtx.fillRect(0, 0, W, H);
  dCtx.fillStyle = tintHex;
  dCtx.globalAlpha = 0.26;
  dCtx.fillRect(0, 0, W, H);
  dCtx.globalAlpha = 1.0;

  bCtx.fillStyle = '#d8d8d8';
  bCtx.fillRect(0, 0, W, H);

  // Crisp stone cladding tile joints across entire facade (just like Image 1!)
  dCtx.strokeStyle = 'rgba(55, 52, 48, 0.26)';
  dCtx.lineWidth = 1.5;
  bCtx.strokeStyle = '#7a7a7a';
  bCtx.lineWidth = 2;
  const tileX = W / (cols * 2);
  const tileY = H / (rows * 2);
  for (let gx = 0; gx <= W; gx += tileX) {
    dCtx.beginPath(); dCtx.moveTo(gx, 0); dCtx.lineTo(gx, H); dCtx.stroke();
    bCtx.beginPath(); bCtx.moveTo(gx, 0); bCtx.lineTo(gx, H); bCtx.stroke();
  }
  for (let gy = 0; gy <= H; gy += tileY) {
    dCtx.beginPath(); dCtx.moveTo(0, gy); dCtx.lineTo(W, gy); dCtx.stroke();
    bCtx.beginPath(); bCtx.moveTo(0, gy); bCtx.lineTo(W, gy); bCtx.stroke();
  }

  // Stone grain noise
  for (let i = 0; i < 4500; i++) {
    const px = (i * 97) % W;
    const py = (i * 193) % H;
    dCtx.fillStyle = i % 2 === 0 ? 'rgba(60,55,50,0.06)' : 'rgba(255,255,255,0.07)';
    dCtx.fillRect(px, py, 2, 2);
  }

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, W, H);

  const cellW = W / cols;
  const cellH = H / rows;

  for (let r = 0; r < rows; r++) {
    // Deep cornice shadow line per floor
    dCtx.fillStyle = 'rgba(28, 34, 42, 0.24)';
    dCtx.fillRect(0, r * cellH, W, 4);

    for (let c = 0; c < cols; c++) {
      const padX = 11;
      const padTop = 12;
      const padBot = 16;
      const x = c * cellW + padX;
      const y = r * cellH + padTop;
      const w = cellW - padX * 2;
      const h = cellH - padTop - padBot;

      // Recessed window reveal shadow (top & left dark stone sill)
      dCtx.fillStyle = 'rgba(25, 30, 36, 0.48)';
      dCtx.fillRect(x - 4, y - 4, w + 8, h + 8);
      bCtx.fillStyle = '#404040';
      bCtx.fillRect(x - 4, y - 4, w + 8, h + 8);

      // Anodized dark aluminum sash
      dCtx.fillStyle = '#262e36';
      dCtx.fillRect(x - 2, y - 2, w + 4, h + 4);

      // Deep realistic green-blue architectural glass + interior blinds/ceiling lights (Image 1 style!)
      const hash = (r * 17 + c * 31 + cols * 7) % 19;
      const grad = dCtx.createLinearGradient(x, y, x + w * 0.35, y + h);
      if (hash < 6) {
        grad.addColorStop(0, '#5a7878');
        grad.addColorStop(0.5, '#3b5458');
        grad.addColorStop(1, '#26393d');
      } else if (hash < 12) {
        grad.addColorStop(0, '#6e8c92');
        grad.addColorStop(0.55, '#466169');
        grad.addColorStop(1, '#2c4047');
      } else {
        // Warm cream office blinds pulled halfway down
        grad.addColorStop(0, '#cfc8b8');
        grad.addColorStop(0.44, '#a69f90');
        grad.addColorStop(0.47, '#3c5459');
        grad.addColorStop(1, '#25373b');
      }
      dCtx.fillStyle = grad;
      dCtx.fillRect(x, y, w, h);

      // Inner 2x2 aluminum casement crossbars
      dCtx.fillStyle = '#232a30';
      dCtx.fillRect(x + w * 0.5 - 1.5, y, 3, h);
      dCtx.fillRect(x, y + h * 0.65, w, 2.5);

      // Warm night office interior glow
      const lit = ((r * 7 + c * 13 + cols * 3) % 11) < 6;
      if (lit) {
        const warmChoices = ['#ffe3ab', '#ffd58c', '#d8f0ff', '#fff1cc'];
        eCtx.fillStyle = warmChoices[(r + c) % warmChoices.length];
        eCtx.fillRect(x + 2, y + 2, w - 4, h - 4);
        // Re-draw dark mullion cross over emissive so lit windows still show window panes at night!
        eCtx.fillStyle = '#000000';
        eCtx.fillRect(x + w * 0.5 - 1.5, y, 3, h);
        eCtx.fillRect(x, y + h * 0.65, w, 2.5);
      }
    }
  }

  // Authentic Korean Commercial Upper-Floor Signs mounted on spandrels (Image 1 & Image 3!)
  const clinicSigns = [
    { row: rows - 1, text: '✚ 연세성모내과의원', badge: '#2b7de9' },
    { row: rows - 2, text: '🦷 강남바른치과의원', badge: '#20b584' },
    { row: rows - 3, text: '세무회계 · 법무사사무소', badge: '#d9822b' },
  ];
  for (const cs of clinicSigns) {
    if (cs.row < 1) continue;
    const sy = cs.row * cellH - 13;
    const sw = W * 0.62;
    const sx = (W - sw) / 2;

    dCtx.fillStyle = 'rgba(26, 31, 38, 0.88)';
    dCtx.beginPath();
    dCtx.roundRect(sx, sy, sw, 22, 4);
    dCtx.fill();

    dCtx.fillStyle = cs.badge;
    dCtx.beginPath();
    dCtx.arc(sx + 16, sy + 11, 6, 0, Math.PI * 2);
    dCtx.fill();

    dCtx.fillStyle = '#ffffff';
    dCtx.font = 'bold 14px "Pretendard", "Malgun Gothic", sans-serif';
    dCtx.textAlign = 'center';
    dCtx.textBaseline = 'middle';
    dCtx.fillText(cs.text, W / 2 + 8, sy + 11.5);

    // Glows crisply at night too!
    eCtx.fillStyle = '#fff8e8';
    eCtx.font = 'bold 14px "Pretendard", "Malgun Gothic", sans-serif';
    eCtx.textAlign = 'center';
    eCtx.textBaseline = 'middle';
    eCtx.fillText(cs.text, W / 2 + 8, sy + 11.5);
  }

  return {
    map: finalizeTexture(dayCanvas),
    emissiveMap: finalizeTexture(emitCanvas),
    bumpMap: finalizeTexture(bumpCanvas, { srgb: false }),
  };
}

/**
 * Ground-floor Retail Shopfront Band Texture for Office Podiums (matching Image 1: 약국 + CONVENIENCE 편의점!)
 */
export function createRetailPodiumTexture(brandA = '약국 · PHARMACY', brandB = 'CONVENIENCE · 편의점') {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');

  // Stone granite column framing
  ctx.fillStyle = '#beb7ac';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#333840';
  ctx.fillRect(8, 12, 496, 244);

  const shops = [
    { x: 16, w: 232, label: brandA, signColor: '#252b33', cross: true, stripe: '#e03e3e', glow: '#fff1cf' },
    { x: 264, w: 232, label: brandB, signColor: '#1e6b5c', cross: false, stripe: '#29b88d', glow: '#eaf7ff' },
  ];

  for (const s of shops) {
    // Fascia sign board
    ctx.fillStyle = s.signColor;
    ctx.fillRect(s.x, 18, s.w, 50);
    ctx.fillStyle = s.stripe;
    ctx.fillRect(s.x, 63, s.w, 6);

    if (s.cross) {
      // Glowing red pharmacy cross!
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(s.x + 16, 36, 22, 8);
      ctx.fillRect(s.x + 23, 29, 8, 22);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.label, s.x + s.w / 2 + (s.cross ? 12 : 0), 42);

    // Bright stocked retail interior visible through glass!
    const g = ctx.createLinearGradient(0, 74, 0, 248);
    g.addColorStop(0, s.glow);
    g.addColorStop(0.7, '#d8c5a8');
    g.addColorStop(1, '#7d6e5d');
    ctx.fillStyle = g;
    ctx.fillRect(s.x + 6, 74, s.w - 12, 174);

    // Colorful stocked shelves & product rows inside window!
    const shelfColors = ['#e05646', '#3b82f6', '#f59e0b', '#10b981', '#ec4899'];
    for (let sy = 115; sy <= 215; sy += 32) {
      ctx.fillStyle = '#5c4f42';
      ctx.fillRect(s.x + 16, sy, s.w - 32, 4);
      for (let px = s.x + 20; px < s.x + s.w - 28; px += 14) {
        ctx.fillStyle = shelfColors[(px + sy) % shelfColors.length];
        ctx.fillRect(px, sy - 14, 10, 14);
      }
    }

    // Aluminum storefront window mullions + kickplate
    ctx.strokeStyle = '#20252b';
    ctx.lineWidth = 6;
    ctx.strokeRect(s.x + 6, 74, s.w - 12, 174);
    ctx.beginPath();
    ctx.moveTo(s.x + s.w * 0.34, 74);
    ctx.lineTo(s.x + s.w * 0.34, 248);
    ctx.moveTo(s.x + s.w * 0.67, 74);
    ctx.lineTo(s.x + s.w * 0.67, 248);
    ctx.stroke();
  }

  return finalizeTexture(c, { repeatX: 2, repeatY: 1 });
}

/**
 * Dense Botanical Leaf & Cherry Blossom Canopy Texture + Bump Map (for realistic rich trees!)
 */
const _foliageCache = new Map();
export function createFoliageTextures(variant = 'green') {
  if (_foliageCache.has(variant)) return _foliageCache.get(variant);

  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const b = makeCanvas(256, 256);
  const bCtx = b.getContext('2d');

  const palettes = {
    cherry: ['#e6aebc', '#f5ced8', '#fae5eb', '#ffffff', '#d48fa1'],
    autumn: ['#9e5824', '#c97a2b', '#e09b38', '#f0be4d', '#7d441b'],
    ginkgo: ['#6d822a', '#8ca336', '#aaba43', '#c7cf51', '#51631d'],
    green: ['#365928', '#4c7535', '#649144', '#7eab55', '#29451e'],
  };
  const pal = palettes[variant] || palettes.green;

  ctx.fillStyle = pal[0];
  ctx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, 256, 256);

  // Paint 1,400 layered individual leaves / blossom clusters with directional highlight!
  for (let i = 0; i < 1400; i++) {
    const x = (i * 89 + (i % 13) * 17) % 256;
    const y = (i * 149 + (i % 17) * 23) % 256;
    const rx = 5 + (i % 6);
    const ry = 3 + (i % 4);
    const rot = (i * 0.67) % Math.PI;
    const col = pal[(i * 3) % pal.length];
    const bumpVal = 110 + ((i * 29) % 140);

    // Wrap around edges seamlessly
    for (const ox of [0, -256, 256]) {
      for (const oy of [0, -256, 256]) {
        if (x + ox < -15 || x + ox > 271 || y + oy < -15 || y + oy > 271) continue;
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(rot);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        bCtx.save();
        bCtx.translate(x + ox, y + oy);
        bCtx.rotate(rot);
        bCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
        bCtx.beginPath();
        bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        bCtx.fill();
        bCtx.restore();
      }
    }
  }

  const res = {
    map: finalizeTexture(c, { repeatX: 2, repeatY: 2 }),
    bumpMap: finalizeTexture(b, { repeatX: 2, repeatY: 2, srgb: false }),
  };
  _foliageCache.set(variant, res);
  return res;
}

/**
 * Furrowed Natural Tree Bark Texture + Bump Map
 */
let _barkCache = null;
export function createBarkTextures() {
  if (_barkCache) return _barkCache;
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');
  const b = makeCanvas(128, 256);
  const bCtx = b.getContext('2d');

  ctx.fillStyle = '#5a4738';
  ctx.fillRect(0, 0, 128, 256);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 420; i++) {
    const x = (i * 37) % 128;
    const y = (i * 71) % 256;
    const h = 16 + (i % 28);
    const dark = i % 3 === 0;
    ctx.fillStyle = dark ? '#3b2d23' : i % 3 === 1 ? '#6e5846' : '#4d3c2f';
    ctx.fillRect(x, y, 3, h);
    bCtx.fillStyle = dark ? '#383838' : '#d2d2d2';
    bCtx.fillRect(x, y, 3, h);
  }

  _barkCache = {
    map: finalizeTexture(c, { repeatX: 2, repeatY: 2 }),
    bumpMap: finalizeTexture(b, { repeatX: 2, repeatY: 2, srgb: false }),
  };
  return _barkCache;
}

/**
 * Detailed 5-Spoke Alloy Car Wheel & Rubber Tire Texture
 */
let _wheelRimTex = null;
export function createAlloyWheelTexture() {
  if (_wheelRimTex) return _wheelRimTex;
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');

  // Tire sidewall
  ctx.fillStyle = '#1c2026';
  ctx.fillRect(0, 0, 128, 128);

  // Outer alloy rim lip
  ctx.beginPath();
  ctx.arc(64, 64, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#252a32';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#cfd6e0';
  ctx.stroke();

  // Inner brake disc
  ctx.beginPath();
  ctx.arc(64, 64, 28, 0, Math.PI * 2);
  ctx.fillStyle = '#525862';
  ctx.fill();

  // 5 Twin Metallic Alloy Spokes!
  ctx.strokeStyle = '#dde3ec';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a - 0.12) * 10, 64 + Math.sin(a - 0.12) * 10);
    ctx.lineTo(64 + Math.cos(a - 0.08) * 40, 64 + Math.sin(a - 0.08) * 40);
    ctx.stroke();
  }

  // Center hub cap & lug bolts
  ctx.beginPath();
  ctx.arc(64, 64, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#aeb6c2';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(64, 64, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#2d333d';
  ctx.fill();

  _wheelRimTex = finalizeTexture(c);
  return _wheelRimTex;
}

/**
 * Seoul City Bus Side Window & Warm Lit Passenger Cabin Texture (day + night glow like Image 3!)
 */
let _busWindowCache = null;
export function createBusWindowTextures() {
  if (_busWindowCache) return _busWindowCache;
  const d = makeCanvas(512, 128);
  const dCtx = d.getContext('2d');
  const e = makeCanvas(512, 128);
  const eCtx = e.getContext('2d');

  dCtx.fillStyle = '#141a22';
  dCtx.fillRect(0, 0, 512, 128);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 128);

  const panes = 6;
  const pw = 512 / panes;
  for (let i = 0; i < panes; i++) {
    const x = i * pw + 6;
    const w = pw - 12;
    const grad = dCtx.createLinearGradient(x, 10, x, 118);
    grad.addColorStop(0, '#4f6b82');
    grad.addColorStop(0.45, '#2b3c4d');
    grad.addColorStop(1, '#3b3730');
    dCtx.fillStyle = grad;
    dCtx.fillRect(x, 10, w, 108);

    // Warm golden passenger interior visible at night (Image 3 blue bus!)
    const eGrad = eCtx.createLinearGradient(x, 10, x, 118);
    eGrad.addColorStop(0, '#ffe3a3');
    eGrad.addColorStop(1, '#c9934b');
    eCtx.fillStyle = eGrad;
    eCtx.fillRect(x + 2, 12, w - 4, 100);

    // Passenger seat headrests silhouette
    dCtx.fillStyle = '#1f2833';
    eCtx.fillStyle = '#29231e';
    dCtx.fillRect(x + 14, 76, 18, 38);
    dCtx.fillRect(x + 44, 76, 18, 38);
    eCtx.fillRect(x + 14, 76, 18, 38);
    eCtx.fillRect(x + 44, 76, 18, 38);
  }

  _busWindowCache = {
    map: finalizeTexture(d),
    emissiveMap: finalizeTexture(e),
  };
  return _busWindowCache;
}

/**
 * Gangnam LED Media Billboard Texture
 */
export function createBillboardTexture(headline, subline, gradA, gradB) {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, gradA);
  grad.addColorStop(1, gradB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 50px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText(headline, 256, 108);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '600 26px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText(subline, 256, 172);

  return finalizeTexture(c);
}

/**
 * Realistic Multi-Tone Seoul Granite Block Sidewalk Pavers Texture + Bump Map
 */
let _sidewalkCache = null;
export function createSidewalkTexture() {
  return createSidewalkTextures().map;
}

export function createSidewalkTextures() {
  if (_sidewalkCache) return _sidewalkCache;
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const b = makeCanvas(512, 512);
  const bCtx = b.getContext('2d');

  // Mortar base
  ctx.fillStyle = '#9c968c';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#484848';
  bCtx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 4;
  const cellH = 512 / rows;
  const cellW = 512 / cols;
  const tones = ['#dad4c8', '#d0cabd', '#e0dad0', '#cbc4b7', '#d6d0c4'];

  for (let r = 0; r < rows; r++) {
    const stagger = (r % 2) * (cellW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cellW + stagger;
      const y = r * cellH;
      const tone = tones[Math.abs(r * 5 + col * 3) % tones.length];
      ctx.fillStyle = tone;
      ctx.fillRect(x + 2.5, y + 2.5, cellW - 5, cellH - 5);

      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 2.5, y + 2.5, cellW - 5, 2);

      bCtx.fillStyle = '#e2e2e2';
      bCtx.fillRect(x + 3, y + 3, cellW - 6, cellH - 6);
    }
  }

  for (let i = 0; i < 3600; i++) {
    const px = (i * 97) % 512;
    const py = (i * 179) % 512;
    const dark = i % 2 === 0;
    ctx.fillStyle = dark ? 'rgba(55,50,44,0.09)' : 'rgba(255,255,255,0.11)';
    ctx.fillRect(px, py, 2, 2);
    bCtx.fillStyle = dark ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.14)';
    bCtx.fillRect(px, py, 2, 2);
  }

  _sidewalkCache = {
    map: finalizeTexture(c, { repeatX: 20, repeatY: 20 }),
    bumpMap: finalizeTexture(b, { repeatX: 20, repeatY: 20, srgb: false }),
  };
  return _sidewalkCache;
}

/**
 * Realistic Weathered Sunlit Seoul Road Asphalt Texture + Bump Map
 */
let _asphaltCache = null;
export function createAsphaltTexture() {
  return createAsphaltTextures().map;
}

export function createAsphaltTextures() {
  if (_asphaltCache) return _asphaltCache;
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const b = makeCanvas(512, 512);
  const bCtx = b.getContext('2d');

  ctx.fillStyle = '#5e636b';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, 'rgba(36,40,46,0.12)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.5, 'rgba(32,36,42,0.14)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.06)');
  grad.addColorStop(1, 'rgba(36,40,46,0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 7000; i++) {
    const x = (i * 73 + (i % 7) * 19) % 512;
    const y = (i * 137 + (i % 11) * 23) % 512;
    const v = 76 + (i % 38);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
    const bv = 95 + (i % 70);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(42, 46, 52, 0.36)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(110, 0);
  ctx.bezierCurveTo(118, 170, 102, 340, 114, 512);
  ctx.moveTo(0, 280);
  ctx.lineTo(512, 284);
  ctx.stroke();

  _asphaltCache = {
    map: finalizeTexture(c, { repeatX: 26, repeatY: 26 }),
    bumpMap: finalizeTexture(b, { repeatX: 26, repeatY: 26, srgb: false }),
  };
  return _asphaltCache;
}

/**
 * Cast-Iron Manhole Cover Texture
 */
export function createManholeTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fillStyle = '#4c4946';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#32353b';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(64, 64, 46, 0, Math.PI * 2);
  ctx.strokeStyle = '#635f5a';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.strokeStyle = '#34363c';
  ctx.lineWidth = 3;
  for (let o = -30; o <= 30; o += 15) {
    ctx.beginPath();
    ctx.moveTo(30, 64 + o);
    ctx.lineTo(98, 64 + o);
    ctx.moveTo(64 + o, 30);
    ctx.lineTo(64 + o, 98);
    ctx.stroke();
  }

  return finalizeTexture(c);
}

/**
 * Tactile Yellow Paving Block Texture (점자블록 bumps)
 */
export function createTactileTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e0b638';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = '#b88f1e';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.beginPath();
  ctx.moveTo(64, 0); ctx.lineTo(64, 128);
  ctx.moveTo(0, 64); ctx.lineTo(128, 64);
  ctx.stroke();

  for (let y = 16; y < 128; y += 22) {
    for (let x = 16; x < 128; x += 22) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#f7d45c';
      ctx.fill();
    }
  }
  return finalizeTexture(c, { repeatX: 6, repeatY: 1 });
}

/**
 * Pedestrian Signal Icon Texture (Red standing / Green walking / Off)
 */
export function createPedSignalTexture(state) {
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, 128, 256);

  ctx.fillStyle = '#242933';
  ctx.beginPath();
  ctx.roundRect(14, 14, 100, 104, 12);
  ctx.fill();

  ctx.beginPath();
  ctx.roundRect(14, 138, 100, 104, 12);
  ctx.fill();

  const redOn = state === 'red';
  ctx.fillStyle = redOn ? '#ff4d5a' : '#3a1f24';
  if (redOn) {
    ctx.shadowColor = '#ff3b4a';
    ctx.shadowBlur = 18;
  }
  ctx.beginPath();
  ctx.arc(64, 42, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(52, 56, 24, 28);
  ctx.fillRect(54, 84, 8, 24);
  ctx.fillRect(66, 84, 8, 24);
  ctx.shadowBlur = 0;

  const greenOn = state === 'green';
  ctx.fillStyle = greenOn ? '#2cf28e' : '#1b382a';
  if (greenOn) {
    ctx.shadowColor = '#25f088';
    ctx.shadowBlur = 20;
  }
  ctx.beginPath();
  ctx.arc(68, 164, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(64, 194);
  ctx.rotate(-0.18);
  ctx.fillRect(-10, -16, 20, 26);
  ctx.restore();
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.strokeStyle = greenOn ? '#2cf28e' : '#1b382a';
  ctx.beginPath();
  ctx.moveTo(62, 202);
  ctx.lineTo(46, 230);
  ctx.moveTo(68, 202);
  ctx.lineTo(84, 228);
  ctx.stroke();

  return finalizeTexture(c);
}

/**
 * Seoul Bus Destination LED Sign Texture
 */
export function createBusSignTexture(routeNum, color = '#2864c8') {
  const c = makeCanvas(256, 64);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#11161f';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = color;
  ctx.fillRect(8, 10, 74, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(routeNum, 45, 34);

  ctx.fillStyle = '#ffd86b';
  ctx.textAlign = 'left';
  ctx.font = 'bold 22px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText('강남역 · 테헤란로 · 역삼역', 94, 34);

  return finalizeTexture(c);
}

/**
 * Green Korean Road Overhead/Side Direction Signboard (← 강남역 | 역삼역 →)
 */
export function createRoadDirectionSignTexture(leftText, rightText) {
  const c = makeCanvas(512, 160);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0f6e49';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(c.width / 2 - 2, 26, 4, c.height - 52);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(leftText, c.width * 0.26, 82);
  ctx.fillText(rightText, c.width * 0.74, 82);

  return finalizeTexture(c);
}
