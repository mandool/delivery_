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
 * Korean Storefront Signboard Texture
 */
export function createStoreSignTexture(title, subtitle, bgColor, textColor, icon = '') {
  const c = makeCanvas(512, 160);
  const ctx = c.getContext('2d');

  // Background rounded card
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle warm border
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

  // Main Korean title
  ctx.fillStyle = textColor;
  ctx.font = 'bold 46px "Pretendard", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${icon ? icon + ' ' : ''}${title}`, c.width / 2, 66);

  // Subtitle
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '600 22px "Pretendard", "Segoe UI", sans-serif';
  ctx.fillText(subtitle, c.width / 2, 118);

  return finalizeTexture(c);
}

/**
 * Seoul Metro Station Exit Signboard (2호선 강남역 / 역삼역 / 신분당선)
 */
export function createSubwaySignTexture(exitNum, line, stationName = '강남역', stationEn = 'Gangnam Station') {
  const c = makeCanvas(512, 160);
  const ctx = c.getContext('2d');
  const isLine2 = line === '2호선';
  const isLine9 = line === '9호선';
  const lineColor = isLine2 ? '#2db44c' : isLine9 ? '#c9a13b' : '#d62839';
  const lineText = isLine2 ? '2' : isLine9 ? '9' : '신분당';

  // Dark charcoal header board
  ctx.fillStyle = '#1f262e';
  ctx.fillRect(0, 0, c.width, c.height);

  // Colored Seoul Metro top/bottom accent bar
  ctx.fillStyle = lineColor;
  ctx.fillRect(0, 0, c.width, 18);
  ctx.fillRect(0, c.height - 14, c.width, 14);

  // Line badge circle
  ctx.beginPath();
  ctx.arc(76, 82, 36, 0, Math.PI * 2);
  ctx.fillStyle = lineColor;
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = (isLine2 || isLine9)
    ? 'bold 42px "Pretendard", "Segoe UI", sans-serif'
    : 'bold 21px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lineText, 76, 84);

  // Station name
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText(stationName, 132, 68);

  ctx.fillStyle = '#aeb9c7';
  ctx.font = '600 20px "Segoe UI", sans-serif';
  ctx.fillText(stationEn, 134, 110);

  // Yellow Exit Badge on right
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.roundRect(352, 34, 134, 92, 14);
  ctx.fill();

  ctx.fillStyle = '#192028';
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px "Pretendard", "Segoe UI", sans-serif';
  ctx.fillText(exitNum, 419, 70);
  ctx.font = 'bold 20px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText('번 출구', 419, 108);

  return finalizeTexture(c);
}

/**
 * Gangnam Iconic Glass Skyscraper Facade Texture (Day & Emissive Night)
 */
export function createBuildingFacadeTextures(tintHex, cols = 6, rows = 14) {
  const dayCanvas = makeCanvas(256, 512);
  const dCtx = dayCanvas.getContext('2d');

  const emitCanvas = makeCanvas(256, 512);
  const eCtx = emitCanvas.getContext('2d');

  // Base mullion color
  dCtx.fillStyle = tintHex;
  dCtx.fillRect(0, 0, 256, 512);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 256, 512);

  const padX = 8;
  const padY = 6;
  const cellW = 256 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cellW + padX * 0.5;
      const y = r * cellH + padY * 0.5;
      const w = cellW - padX;
      const h = cellH - padY;

      // Subtle glass reflection gradient
      const grad = dCtx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, 'rgba(218, 240, 255, 0.72)');
      grad.addColorStop(0.55, 'rgba(130, 175, 210, 0.55)');
      grad.addColorStop(1, 'rgba(92, 128, 165, 0.62)');
      dCtx.fillStyle = grad;
      dCtx.fillRect(x, y, w, h);

      // Warm night interior glow for ~55% of windows
      const lit = ((r * 7 + c * 13 + cols * 3) % 11) < 6;
      if (lit) {
        const warmChoices = ['#ffe2a8', '#ffd58f', '#d9f0ff', '#fff0c7'];
        eCtx.fillStyle = warmChoices[(r + c) % warmChoices.length];
        eCtx.fillRect(x + 1, y + 1, w - 2, h - 2);
      }
    }
  }

  return {
    map: finalizeTexture(dayCanvas),
    emissiveMap: finalizeTexture(emitCanvas),
  };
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

  // Decorative soft bokeh circles
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.arc(92, 70, 56, 0, Math.PI * 2);
  ctx.arc(430, 195, 78, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText(headline, 256, 108);

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '600 28px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText(subline, 256, 174);

  return finalizeTexture(c);
}

/**
 * Korean Sidewalk Tile Texture (clean warm Seoul stone pavers)
 */
export function createSidewalkTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e5dfd3';
  ctx.fillRect(0, 0, 256, 256);

  const tiles = 4;
  const s = 256 / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const shade = ((x + y) % 2 === 0) ? '#ece6da' : '#dfd8ca';
      ctx.fillStyle = shade;
      ctx.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
    }
  }

  return finalizeTexture(c, { repeatX: 14, repeatY: 14 });
}

/**
 * Seoul Asphalt Road Grain Texture
 */
export function createAsphaltTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3b4049';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 50 + (i % 24);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeTexture(c, { repeatX: 12, repeatY: 12 });
}

/**
 * Pedestrian Signal Icon Texture (Red standing / Green walking / Off)
 */
export function createPedSignalTexture(state) {
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');

  // Housing face
  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, 128, 256);

  // Top lamp box (RED STOP)
  ctx.fillStyle = '#242933';
  ctx.beginPath();
  ctx.roundRect(14, 14, 100, 104, 12);
  ctx.fill();

  // Bottom lamp box (GREEN WALK)
  ctx.beginPath();
  ctx.roundRect(14, 138, 100, 104, 12);
  ctx.fill();

  // Draw standing figure (top)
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

  // Draw walking figure (bottom)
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
  // Stride legs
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

  // Authentic Korean green road-sign color
  ctx.fillStyle = '#0f6e49';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

  // Center divider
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
