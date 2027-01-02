import * as THREE from 'three';

/**
 * Procedural PBR Texture & Material Engine
 * Synthesizes tileable Albedo (Procedural Noise), Tangent-Space Normal Maps,
 * Roughness Maps, and Ambient Occlusion (AO) Maps completely procedurally.
 */

function fract(x) {
  return x - Math.floor(x);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

// Tileable 2D lattice hash (wraps cleanly at period `period`)
function hash2(ix, iy, period, seed = 0) {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  const n = Math.sin(px * 127.1 + py * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

// Tileable 2D Value Noise on [0, 1) x [0, 1) with integer frequency `freq`
export function tileableNoise2D(u, v, freq, seed = 0) {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);

  const a = hash2(ix, iy, freq, seed);
  const b = hash2(ix + 1, iy, freq, seed);
  const c = hash2(ix, iy + 1, freq, seed);
  const d = hash2(ix + 1, iy + 1, freq, seed);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

// Multi-octave tileable FBM (Fractal Brownian Motion)
export function tileableFBM(u, v, baseFreq = 4, octaves = 5, seed = 0, gain = 0.5) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileableNoise2D(u, v, freq, seed + i * 19);
    norm += amp;
    amp *= gain;
    freq *= 2;
  }
  return sum / norm;
}

// Tileable 2D Worley (Cellular) Noise for aggregate pores & cracks
export function tileableWorley(u, v, freq = 8, seed = 7) {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let minD1 = 99.0;
  let minD2 = 99.0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const px = cx + hash2(cx, cy, freq, seed);
      const py = cy + hash2(cx, cy, freq, seed + 53);
      const dist = Math.hypot(x - px, y - py);
      if (dist < minD1) {
        minD2 = minD1;
        minD1 = dist;
      } else if (dist < minD2) {
        minD2 = dist;
      }
    }
  }
  return { f1: clamp01(minD1), edge: clamp01(minD2 - minD1) };
}

function makeRGBAFromRGB(rgbFloat, size, isSRGB, anisotropy) {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0, j = 0; i < size * size * 3; i += 3, j += 4) {
    data[j] = Math.round(clamp01(rgbFloat[i]) * 255);
    data[j + 1] = Math.round(clamp01(rgbFloat[i + 1]) * 255);
    data[j + 2] = Math.round(clamp01(rgbFloat[i + 2]) * 255);
    data[j + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeScalarTexture(scalarFloat, size, anisotropy) {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0, j = 0; i < size * size; i++, j += 4) {
    const v = Math.round(clamp01(scalarFloat[i]) * 255);
    data[j] = v;     // Red used by aoMap
    data[j + 1] = v; // Green used by roughnessMap
    data[j + 2] = v; // Blue used by metalnessMap
    data[j + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeNormalTexture(heightFloat, size, strength, anisotropy) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      // Sobel 3x3 filter with seamless wrap
      const tl = heightFloat[ym * size + xm];
      const t = heightFloat[ym * size + x];
      const tr = heightFloat[ym * size + xp];
      const l = heightFloat[y * size + xm];
      const r = heightFloat[y * size + xp];
      const bl = heightFloat[yp * size + xm];
      const b = heightFloat[yp * size + x];
      const br = heightFloat[yp * size + xp];

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1. Weathered Seoul Boulevard Asphalt PBR Set
 */
function buildAsphaltSet(size, anisotropy) {
  const albedo = new Float32Array(size * size * 3);
  const height = new Float32Array(size * size);
  const dryRough = new Float32Array(size * size);
  const puddleMask = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;

      const macro = tileableFBM(u, v, 3, 4, 11, 0.55);
      const grain = tileableFBM(u, v, 24, 3, 37, 0.6);
      const fineSpeck = hash2(x, y, size, 91);
      const worley = tileableWorley(u, v, 10, 23);

      // Subtle micro-crack veins along Worley cell boundaries
      const crack = 1.0 - smoothstep(0.0, 0.065, worley.edge);
      // Longitudinal tire wear bands
      const tireWear = 0.5 + 0.5 * Math.cos(u * Math.PI * 4.0 + macro * 1.2);

      // Base warm charcoal asphalt tone matching Image 1
      let base = 0.24 + (macro - 0.5) * 0.07 + (grain - 0.5) * 0.08 + (fineSpeck - 0.5) * 0.05;
      base += tireWear * 0.025;
      base *= 1.0 - crack * 0.38;

      albedo[idx * 3] = base * 1.02;
      albedo[idx * 3 + 1] = base * 1.0;
      albedo[idx * 3 + 2] = base * 0.98;

      height[idx] = grain * 0.55 + fineSpeck * 0.25 + macro * 0.2 - crack * 0.65;
      dryRough[idx] = clamp01(0.86 - tireWear * 0.16 - (grain - 0.5) * 0.12 + crack * 0.1);
      puddleMask[idx] = macro; // Low macro basins collect rainwater puddles!
      ao[idx] = clamp01(0.96 - crack * 0.52 - (1.0 - grain) * 0.16);
    }
  }

  const roughnessTex = makeScalarTexture(dryRough, size, anisotropy);

  return {
    map: makeRGBAFromRGB(albedo, size, true, anisotropy),
    normalMap: makeNormalTexture(height, size, 2.4, anisotropy),
    roughnessMap: roughnessTex,
    aoMap: makeScalarTexture(ao, size, anisotropy),
    dryRough,
    puddleMask,
    size,
  };
}

/**
 * 2. Gangnam Granite Paver Sidewalk PBR Set (matching Image 1 multi-tone stone tiles)
 */
function buildSidewalkSet(size, anisotropy) {
  const albedo = new Float32Array(size * size * 3);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  const tilesX = 6;
  const tilesY = 6;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;

      const ty = Math.floor(v * tilesY);
      // Running-bond half-tile offset every alternate row
      const rowOffset = (ty % 2) * 0.5;
      const su = u * tilesX + rowOffset;
      const sv = v * tilesY;
      const tx = Math.floor(su);

      const fu = fract(su);
      const fv = fract(sv);

      // Mortar joint proximity
      const edgeDist = Math.min(fu, 1 - fu, fv, 1 - fv);
      const mortar = 1.0 - smoothstep(0.018, 0.055, edgeDist);

      const tileTone = hash2(tx, ty, tilesX * 2, 105);
      const warmTint = hash2(tx + 7, ty + 3, tilesX * 2, 211);
      const stoneGrain = tileableFBM(u, v, 20, 4, 61, 0.55);
      const speckle = hash2(x, y, size, 131);

      // Original warm beige-gray + cool granite paver variation (Image 2 reference!)
      let r = 0.56 + (tileTone - 0.5) * 0.11 + warmTint * 0.045 + (stoneGrain - 0.5) * 0.07 + (speckle - 0.5) * 0.04;
      let g = 0.54 + (tileTone - 0.5) * 0.105 + warmTint * 0.025 + (stoneGrain - 0.5) * 0.07 + (speckle - 0.5) * 0.04;
      let b = 0.50 + (tileTone - 0.5) * 0.095 - warmTint * 0.015 + (stoneGrain - 0.5) * 0.07 + (speckle - 0.5) * 0.04;

      // Darken inside mortar joints for crisp 3D tile relief
      r = lerp(r, 0.27, mortar * 0.85);
      g = lerp(g, 0.26, mortar * 0.85);
      b = lerp(b, 0.25, mortar * 0.85);

      albedo[idx * 3] = r;
      albedo[idx * 3 + 1] = g;
      albedo[idx * 3 + 2] = b;

      height[idx] = (1.0 - mortar) * 0.78 + stoneGrain * 0.18 + speckle * 0.06;
      rough[idx] = clamp01(lerp(0.64 + (1.0 - tileTone) * 0.12 - stoneGrain * 0.08, 0.96, mortar));
      ao[idx] = clamp01(1.0 - mortar * 0.58 - (1.0 - stoneGrain) * 0.1);
    }
  }

  return {
    map: makeRGBAFromRGB(albedo, size, true, anisotropy),
    normalMap: makeNormalTexture(height, size, 3.0, anisotropy),
    roughnessMap: makeScalarTexture(rough, size, anisotropy),
    aoMap: makeScalarTexture(ao, size, anisotropy),
  };
}

/**
 * 3. Korean Yellow Tactile Paving Block (점자블록) PBR Set
 */
function buildTactileSet(size, anisotropy) {
  const albedo = new Float32Array(size * size * 3);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  const tiles = 2;
  const bumpsPerTile = 5;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;

      const fu = fract(u * tiles);
      const fv = fract(v * tiles);
      const seam = 1.0 - smoothstep(0.015, 0.045, Math.min(fu, 1 - fu, fv, 1 - fv));

      const bu = fract(fu * bumpsPerTile) - 0.5;
      const bv = fract(fv * bumpsPerTile) - 0.5;
      const rDist = Math.hypot(bu, bv);

      // Raised hemispherical tactile dome
      const dome = rDist < 0.30 ? Math.sqrt(Math.max(0, 1.0 - (rDist / 0.30) ** 2)) : 0.0;
      const collarAO = smoothstep(0.24, 0.36, rDist) * (1.0 - smoothstep(0.30, 0.44, rDist));
      const wear = tileableFBM(u, v, 8, 3, 77);

      let r = 0.86 - wear * 0.07;
      let g = 0.68 - wear * 0.07;
      let b = 0.16 + wear * 0.03;

      r = lerp(r, 0.38, seam * 0.8);
      g = lerp(g, 0.32, seam * 0.8);
      b = lerp(b, 0.12, seam * 0.8);

      albedo[idx * 3] = r + dome * 0.05;
      albedo[idx * 3 + 1] = g + dome * 0.04;
      albedo[idx * 3 + 2] = b;

      height[idx] = (1.0 - seam) * (0.35 + dome * 0.65);
      rough[idx] = clamp01(lerp(0.42 + wear * 0.18 - dome * 0.08, 0.92, seam));
      ao[idx] = clamp01(1.0 - seam * 0.55 - collarAO * 0.35);
    }
  }

  return {
    map: makeRGBAFromRGB(albedo, size, true, anisotropy),
    normalMap: makeNormalTexture(height, size, 3.4, anisotropy),
    roughnessMap: makeScalarTexture(rough, size, anisotropy),
    aoMap: makeScalarTexture(ao, size, anisotropy),
  };
}

/**
 * 4. High-Rise Office Curtain Wall Glass & Mullion Facade PBR Set
 */
function buildGlassFacadeSet(size, anisotropy) {
  const albedo = new Float32Array(size * size * 3);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  const cols = 4;
  const rows = 4;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;

      const cx = Math.floor(u * cols);
      const cy = Math.floor(v * rows);
      const fu = fract(u * cols);
      const fv = fract(v * rows);

      const isMullionX = fu < 0.08 || fu > 0.92;
      const isSpandrelY = fv < 0.22 || fv > 0.93;
      const isFrame = isMullionX || isSpandrelY;

      const roomLit = hash2(cx, cy, cols * 2, 303);
      const noise = tileableFBM(u, v, 12, 3, 141);

      if (isFrame) {
        const frameTone = 0.26 + noise * 0.06;
        albedo[idx * 3] = frameTone;
        albedo[idx * 3 + 1] = frameTone * 1.02;
        albedo[idx * 3 + 2] = frameTone * 1.05;
        height[idx] = 0.85 + noise * 0.1;
        rough[idx] = 0.62 + noise * 0.12;
        ao[idx] = 0.88;
      } else {
        // Architectural reflective glass with subtle interior warmth variation
        const warm = roomLit > 0.68 ? (roomLit - 0.68) * 0.9 : 0.0;
        albedo[idx * 3] = 0.16 + warm * 0.35;
        albedo[idx * 3 + 1] = 0.23 + warm * 0.26;
        albedo[idx * 3 + 2] = 0.30 + warm * 0.10;
        height[idx] = 0.20;
        rough[idx] = 0.11 + noise * 0.05;
        // Window corner recess AO
        const frameDist = Math.min(fu - 0.08, 0.92 - fu, fv - 0.22, 0.93 - fv);
        ao[idx] = clamp01(0.62 + smoothstep(0.0, 0.14, frameDist) * 0.38);
      }
    }
  }

  return {
    map: makeRGBAFromRGB(albedo, size, true, anisotropy),
    normalMap: makeNormalTexture(height, size, 2.8, anisotropy),
    roughnessMap: makeScalarTexture(rough, size, anisotropy),
    aoMap: makeScalarTexture(ao, size, anisotropy),
  };
}

/**
 * 5. Architectural Travertine / Precast Stone Facade PBR Set (Cafe & Mid-rise buildings)
 */
function buildStoneFacadeSet(size, anisotropy) {
  const albedo = new Float32Array(size * size * 3);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  const panelsX = 4;
  const panelsY = 6;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;

      const px = Math.floor(u * panelsX);
      const py = Math.floor(v * panelsY);
      const fu = fract(u * panelsX);
      const fv = fract(v * panelsY);

      const groove = 1.0 - smoothstep(0.015, 0.045, Math.min(fu, 1 - fu, fv, 1 - fv));
      const travertine = tileableFBM(u * 1.5, v * 0.5, 10, 4, 181);
      const panelVar = hash2(px, py, panelsX * 2, 199);

      let base = 0.68 + (panelVar - 0.5) * 0.06 + (travertine - 0.5) * 0.09;
      base = lerp(base, 0.36, groove * 0.75);

      albedo[idx * 3] = base * 1.03;
      albedo[idx * 3 + 1] = base * 0.99;
      albedo[idx * 3 + 2] = base * 0.93;

      height[idx] = (1.0 - groove) * 0.75 + travertine * 0.25;
      rough[idx] = clamp01(0.72 + (1.0 - travertine) * 0.16 + groove * 0.12);
      ao[idx] = clamp01(1.0 - groove * 0.5 - (1.0 - travertine) * 0.12);
    }
  }

  return {
    map: makeRGBAFromRGB(albedo, size, true, anisotropy),
    normalMap: makeNormalTexture(height, size, 2.2, anisotropy),
    roughnessMap: makeScalarTexture(rough, size, anisotropy),
    aoMap: makeScalarTexture(ao, size, anisotropy),
  };
}

/**
 * 6. Park & Seonjeongneung Royal Forest Turf PBR Set
 */
function buildParkGrassSet(size, anisotropy) {
  const albedo = new Float32Array(size * size * 3);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const ao = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;

      const patch = tileableFBM(u, v, 4, 4, 251);
      const blades = tileableFBM(u, v, 28, 3, 277);
      const speck = hash2(x, y, size, 293);

      albedo[idx * 3] = 0.24 + patch * 0.12 + blades * 0.06;
      albedo[idx * 3 + 1] = 0.44 + patch * 0.16 + blades * 0.09 + speck * 0.03;
      albedo[idx * 3 + 2] = 0.19 + patch * 0.07 + blades * 0.04;

      height[idx] = blades * 0.65 + speck * 0.35;
      rough[idx] = clamp01(0.84 - blades * 0.14);
      ao[idx] = clamp01(0.75 + blades * 0.25);
    }
  }

  return {
    map: makeRGBAFromRGB(albedo, size, true, anisotropy),
    normalMap: makeNormalTexture(height, size, 2.2, anisotropy),
    roughnessMap: makeScalarTexture(rough, size, anisotropy),
    aoMap: makeScalarTexture(ao, size, anisotropy),
  };
}

/**
 * 7. Micro-surface Normal & Roughness Set for deliverybot2.glb shell & props
 */
function buildMicroShellSet(size, anisotropy) {
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const micro = tileableFBM(u, v, 16, 3, 401);
      const fine = hash2(x, y, size, 419);
      height[idx] = micro * 0.6 + fine * 0.4;
      rough[idx] = clamp01(0.45 + micro * 0.22);
    }
  }
  return {
    normalMap: makeNormalTexture(height, size, 0.8, anisotropy),
    roughnessMap: makeScalarTexture(rough, size, anisotropy),
  };
}

/**
 * Ensures any BufferGeometry has `uv1` (or `uv2` fallback) copied from `uv`
 * so Three.js `aoMap` renders true surface Ambient Occlusion.
 */
export function ensureAOUVs(geometry) {
  if (geometry && geometry.attributes.uv && !geometry.attributes.uv1) {
    geometry.setAttribute('uv1', geometry.attributes.uv);
  }
  return geometry;
}

export function createPBRSystem(renderer) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);

  const asphalt = buildAsphaltSet(256, maxAniso);
  const sidewalk = buildSidewalkSet(256, maxAniso);
  const tactile = buildTactileSet(128, maxAniso);
  const glassFacade = buildGlassFacadeSet(256, maxAniso);
  const stoneFacade = buildStoneFacadeSet(256, maxAniso);
  const parkGrass = buildParkGrassSet(256, maxAniso);
  const microShell = buildMicroShellSet(128, maxAniso);

  const trackedMaterials = [];
  const registerMat = (mat, baseNormal = 1.0, baseAO = 1.0, baseRough = 1.0) => {
    trackedMaterials.push({
      mat,
      baseNormal,
      baseAO,
      baseRough,
      origMap: mat.map,
      origNormal: mat.normalMap,
      origRoughMap: mat.roughnessMap,
      origAOMap: mat.aoMap,
    });
    return mat;
  };

  const materials = {
    asphaltMajor: registerMat(
      new THREE.MeshStandardMaterial({
        map: asphalt.map,
        normalMap: asphalt.normalMap,
        normalScale: new THREE.Vector2(1.35, 1.35),
        roughnessMap: asphalt.roughnessMap,
        roughness: 0.92,
        metalness: 0.05,
        aoMap: asphalt.aoMap,
        aoMapIntensity: 1.25,
        envMapIntensity: 0.9,
      }),
      1.35,
      1.25,
      0.92
    ),
    asphaltLocal: registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8d6d2,
        map: asphalt.map,
        normalMap: asphalt.normalMap,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: asphalt.roughnessMap,
        roughness: 0.95,
        metalness: 0.04,
        aoMap: asphalt.aoMap,
        aoMapIntensity: 1.15,
        envMapIntensity: 0.75,
      }),
      1.15,
      1.15,
      0.95
    ),
    sidewalk: registerMat(
      new THREE.MeshStandardMaterial({
        map: sidewalk.map,
        normalMap: sidewalk.normalMap,
        normalScale: new THREE.Vector2(1.3, 1.3),
        roughnessMap: sidewalk.roughnessMap,
        roughness: 0.88,
        metalness: 0.04,
        aoMap: sidewalk.aoMap,
        aoMapIntensity: 1.3,
        envMapIntensity: 0.85,
      }),
      1.3,
      1.3,
      0.88
    ),
    whitePath: registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4f6f9,
        normalMap: sidewalk.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: sidewalk.roughnessMap,
        roughness: 0.78,
        metalness: 0.02,
        aoMap: sidewalk.aoMap,
        aoMapIntensity: 0.45,
        envMapIntensity: 0.8,
      }),
      0.55,
      0.45,
      0.78
    ),
    tactileYellow: registerMat(
      new THREE.MeshStandardMaterial({
        map: tactile.map,
        normalMap: tactile.normalMap,
        normalScale: new THREE.Vector2(1.5, 1.5),
        roughnessMap: tactile.roughnessMap,
        roughness: 0.65,
        metalness: 0.05,
        aoMap: tactile.aoMap,
        aoMapIntensity: 1.25,
      }),
      1.5,
      1.25,
      0.65
    ),
    glassTower: registerMat(
      new THREE.MeshStandardMaterial({
        map: glassFacade.map,
        normalMap: glassFacade.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: glassFacade.roughnessMap,
        roughness: 0.55,
        metalness: 0.42,
        aoMap: glassFacade.aoMap,
        aoMapIntensity: 1.2,
        envMapIntensity: 1.45,
      }),
      1.1,
      1.2,
      0.55
    ),
    stoneBuilding: registerMat(
      new THREE.MeshStandardMaterial({
        map: stoneFacade.map,
        normalMap: stoneFacade.normalMap,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughnessMap: stoneFacade.roughnessMap,
        roughness: 0.85,
        metalness: 0.06,
        aoMap: stoneFacade.aoMap,
        aoMapIntensity: 1.25,
        envMapIntensity: 0.85,
      }),
      1.2,
      1.25,
      0.85
    ),
    parkGrass: registerMat(
      new THREE.MeshStandardMaterial({
        map: parkGrass.map,
        normalMap: parkGrass.normalMap,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: parkGrass.roughnessMap,
        roughness: 0.92,
        metalness: 0.02,
        aoMap: parkGrass.aoMap,
        aoMapIntensity: 1.2,
      }),
      1.15,
      1.2,
      0.92
    ),
  };

  const state = {
    pbrEnabled: true,
    normalScale: 1.35,
    aoIntensity: 1.25,
    wetness: 0.0,
  };

  function updateWetness(wetness) {
    state.wetness = clamp01(wetness);
    const { size, dryRough, puddleMask, roughnessMap } = asphalt;
    const data = roughnessMap.image.data;
    for (let i = 0, j = 0; i < size * size; i++, j += 4) {
      // Low FBM basins become mirror-like rainwater puddles when wet!
      const isPuddle = smoothstep(0.56, 0.36, puddleMask[i]);
      const wetRough = lerp(dryRough[i] * 0.55, 0.09, isPuddle);
      const finalR = lerp(dryRough[i], wetRough, state.wetness);
      const v = Math.round(clamp01(finalR) * 255);
      data[j] = v;
      data[j + 1] = v;
      data[j + 2] = v;
    }
    roughnessMap.needsUpdate = true;
    materials.asphaltMajor.envMapIntensity = lerp(0.9, 2.2, state.wetness);
    materials.asphaltLocal.envMapIntensity = lerp(0.75, 1.85, state.wetness);
    materials.sidewalk.roughness = lerp(0.88, 0.42, state.wetness);
    materials.sidewalk.envMapIntensity = lerp(0.85, 1.75, state.wetness);
  }

  function applySettings({ pbrEnabled, normalScale, aoIntensity, wetness }) {
    if (typeof pbrEnabled === 'boolean' && pbrEnabled !== state.pbrEnabled) {
      state.pbrEnabled = pbrEnabled;
      for (const item of trackedMaterials) {
        item.mat.map = pbrEnabled ? item.origMap : null;
        item.mat.normalMap = pbrEnabled ? item.origNormal : null;
        item.mat.roughnessMap = pbrEnabled ? item.origRoughMap : null;
        item.mat.aoMap = pbrEnabled ? item.origAOMap : null;
        if (!pbrEnabled) {
          item.mat.color.setHex(
            item.mat === materials.asphaltMajor || item.mat === materials.asphaltLocal
              ? 0x3b3d42
              : item.mat === materials.parkGrass
              ? 0x4d7c3f
              : item.mat === materials.tactileYellow
              ? 0xdcb028
              : 0x8d8b86
          );
        } else if (item.mat !== materials.asphaltLocal) {
          item.mat.color.setHex(0xffffff);
        } else {
          item.mat.color.setHex(0xd8d6d2);
        }
        item.mat.needsUpdate = true;
      }
    }
    if (typeof normalScale === 'number') {
      state.normalScale = normalScale;
      const ratio = normalScale / 1.35;
      for (const item of trackedMaterials) {
        const s = item.baseNormal * ratio;
        item.mat.normalScale.set(s, s);
      }
    }
    if (typeof aoIntensity === 'number') {
      state.aoIntensity = aoIntensity;
      const ratio = aoIntensity / 1.25;
      for (const item of trackedMaterials) {
        item.mat.aoMapIntensity = item.baseAO * ratio;
      }
    }
    if (typeof wetness === 'number' && Math.abs(wetness - state.wetness) > 0.005) {
      updateWetness(wetness);
    }
  }

  // Reusable Ground Contact Ambient Occlusion radial soft shadow texture
  const contactAOCanvas = document.createElement('canvas');
  contactAOCanvas.width = 128;
  contactAOCanvas.height = 128;
  const ctx = contactAOCanvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(8, 10, 14, 0.62)');
  grad.addColorStop(0.55, 'rgba(8, 10, 14, 0.28)');
  grad.addColorStop(1.0, 'rgba(8, 10, 14, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const contactAOTexture = new THREE.CanvasTexture(contactAOCanvas);

  return {
    textures: { asphalt, sidewalk, tactile, glassFacade, stoneFacade, parkGrass, microShell, contactAOTexture },
    materials,
    registerMat,
    applySettings,
    updateWetness,
    state,
  };
}
