import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ensureAOUVs } from '../graphics/pbrTextures.js';

/**
 * 3D Gangnam World Builder
 * Reconstructs:
 *  - All 1,325 real roads from gangnam_map.json with PBR Asphalt, Sidewalks, Blue Bus Lanes & Markings
 *  - All 168 Parks (including Seonjeongneung Royal Forest & Hakdong Park)
 *  - Dense 3D Gangnam City Blocks & Skyscrapers (collision-checked against 2D road occupancy grid)
 *  - Image 1 Hero Streetscapes: Gangnam Brew Cafe & 11 other 3D Pickup Stores (with 2-slot pickup bays),
 *    Seoul Subway Glass-Canopy Entrances, Yellow Tactile Paving Blocks, Cantilevered 3-Lamp Traffic Lights,
 *    Zebra Crosswalks, Guardrails, Cherry Blossom & Ginkgo Trees, Moving Cars/Seoul Taxis,
 *    4 Wireless Charging Hubs, 3D Thermal Heatmap Overlay, and Heavy Rain Particle System.
 */

function makeSignTexture(bgHex, borderHex, title, subtitle = '', badgeText = '', badgeBg = '#00a84d') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);

  let textStartX = 256;
  ctx.textAlign = 'center';

  if (badgeText) {
    ctx.fillStyle = badgeBg;
    ctx.beginPath();
    ctx.roundRect(24, 34, 92, 92, 18);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.fillText(badgeText, 70, 94);
    ctx.textAlign = 'left';
    textStartX = 136;
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText(title, textStartX, subtitle ? 82 : 96);

  if (subtitle) {
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '600 24px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.fillText(subtitle, textStartX, 124);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a merged 3D ribbon BufferGeometry from an array of polylines with world-space tiled UVs + uv1 for AO!
 */
function buildRoadRibbonGeometry(polylines, halfWidth, yHeight, uvTileScale = 0.08) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vertOffset = 0;

  for (const pts of polylines) {
    if (pts.length < 2) continue;
    let distAccum = 0;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i > 0) {
        distAccum += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      }

      // Compute smooth miter tangent at vertex i
      let tx = 0;
      let tz = 0;
      if (i < pts.length - 1) {
        const dx = pts[i + 1][0] - p[0];
        const dz = pts[i + 1][1] - p[1];
        const l = Math.hypot(dx, dz) || 1;
        tx += dx / l;
        tz += dz / l;
      }
      if (i > 0) {
        const dx = p[0] - pts[i - 1][0];
        const dz = p[1] - pts[i - 1][1];
        const l = Math.hypot(dx, dz) || 1;
        tx += dx / l;
        tz += dz / l;
      }
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;

      const nx = -tz;
      const nz = tx;

      const lx = p[0] - nx * halfWidth;
      const lz = p[1] - nz * halfWidth;
      const rx = p[0] + nx * halfWidth;
      const rz = p[1] + nz * halfWidth;

      positions.push(lx, yHeight, lz, rx, yHeight, rz);
      normals.push(0, 1, 0, 0, 1, 0);

      const u0 = 0;
      const u1 = halfWidth * 2 * uvTileScale;
      const vCoord = distAccum * uvTileScale;
      uvs.push(u0, vCoord, u1, vCoord);

      if (i < pts.length - 1) {
        const a = vertOffset + i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        // Counter-clockwise winding when viewed from +Y so roads face upward!
        indices.push(a, b, c, b, d, c);
      }
    }
    vertOffset += pts.length * 2;
  }

  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return ensureAOUVs(geo);
}

/**
 * Spatial 2D Occupancy Grid so procedural buildings, stores, and trees never overlap ANY road or park
 */
function createOccupancyGrid(width, height, cellSize = 4.5) {
  const cols = Math.ceil(width / cellSize) + 20;
  const rows = Math.ceil(height / cellSize) + 20;
  const halfW = (cols * cellSize) / 2;
  const halfH = (rows * cellSize) / 2;
  const grid = new Uint8Array(cols * rows); // 0 = free, 1 = road/sidewalk, 2 = park/reserved

  function toCell(x, z) {
    const cx = Math.floor((x + halfW) / cellSize);
    const cz = Math.floor((z + halfH) / cellSize);
    return [cx, cz];
  }

  function markCircle(x, z, radius, val = 1) {
    const rCells = Math.ceil(radius / cellSize);
    const [cx, cz] = toCell(x, z);
    const r2 = radius * radius;
    for (let dz = -rCells; dz <= rCells; dz++) {
      const nz = cz + dz;
      if (nz < 0 || nz >= rows) continue;
      for (let dx = -rCells; dx <= rCells; dx++) {
        const nx = cx + dx;
        if (nx < 0 || nx >= cols) continue;
        const wx = (nx + 0.5) * cellSize - halfW;
        const wz = (nz + 0.5) * cellSize - halfH;
        if ((wx - x) * (wx - x) + (wz - z) * (wz - z) <= r2) {
          grid[nz * cols + nx] = Math.max(grid[nz * cols + nx], val);
        }
      }
    }
  }

  function markSegment(x0, z0, x1, z1, radius, val = 1) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(len / (cellSize * 0.6)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      markCircle(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, radius, val);
    }
  }

  function isAreaFree(x, z, radius) {
    const rCells = Math.ceil(radius / cellSize);
    const [cx, cz] = toCell(x, z);
    for (let dz = -rCells; dz <= rCells; dz++) {
      const nz = cz + dz;
      if (nz < 0 || nz >= rows) return false;
      for (let dx = -rCells; dx <= rCells; dx++) {
        const nx = cx + dx;
        if (nx < 0 || nx >= cols) return false;
        if (grid[nz * cols + nx] !== 0) return false;
      }
    }
    return true;
  }

  return { markCircle, markSegment, isAreaFree };
}

export function buildGangnamWorld(scene, mapData, roadGraph, pbr) {
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const mapW = mapData.bounds.width || 4600;
  const mapH = mapData.bounds.height || 3000;
  const occupancy = createOccupancyGrid(mapW + 400, mapH + 400, 4.5);
  // Strict asphalt-only occupancy grid (car lanes only, excludes sidewalks) so subway exits NEVER touch road asphalt!
  const asphaltOccupancy = createOccupancyGrid(mapW + 400, mapH + 400, 2.5);

  // 1. Base Urban Block Ground Plane (Clean bright white pedestrian walkway base across Gangnam)
  const groundGeo = ensureAOUVs(new THREE.PlaneGeometry(mapW + 900, mapH + 900));
  groundGeo.rotateX(-Math.PI / 2);
  // Tile UVs in world meters so stone pavers look natural up close!
  const gUv = groundGeo.attributes.uv;
  for (let i = 0; i < gUv.count; i++) {
    gUv.setXY(i, gUv.getX(i) * ((mapW + 900) / 5.5), gUv.getY(i) * ((mapH + 900) / 5.5));
  }
  const baseGroundMat = pbr.materials.sidewalk.clone();
  baseGroundMat.color.setHex(0xc9c4bc);
  pbr.registerMat(baseGroundMat, 1.25, 1.3, 0.88);
  const groundMesh = new THREE.Mesh(groundGeo, baseGroundMat);
  groundMesh.position.y = 0.0;
  groundMesh.receiveShadow = true;
  groundMesh.renderOrder = 0;
  worldGroup.add(groundMesh);

  // 2. Parks & Royal Forests (선정릉, 학동공원, etc. — 168 real polygons)
  const parkGeos = [];
  for (const park of mapData.parks) {
    if (park.pts.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(park.pts[0][0], -park.pts[0][1]);
    let cx = 0;
    let cz = 0;
    for (let i = 1; i < park.pts.length; i++) {
      shape.lineTo(park.pts[i][0], -park.pts[i][1]);
      occupancy.markSegment(park.pts[i - 1][0], park.pts[i - 1][1], park.pts[i][0], park.pts[i][1], 9, 2);
      cx += park.pts[i][0];
      cz += park.pts[i][1];
    }
    cx /= park.pts.length;
    cz /= park.pts.length;
    occupancy.markCircle(cx, cz, 16, 2);
    try {
      const sGeo = new THREE.ShapeGeometry(shape);
      sGeo.rotateX(-Math.PI / 2);
      // Scale UVs for grass PBR tiling
      const uv = sGeo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * 0.08, uv.getY(i) * 0.08);
      }
      parkGeos.push(sGeo);
    } catch (_) {
      // Ignore degenerate self-intersecting OSM polygon
    }
  }
  if (parkGeos.length > 0) {
    const mergedParks = ensureAOUVs(mergeGeometries(parkGeos, false));
    pbr.materials.parkGrass.polygonOffset = true;
    pbr.materials.parkGrass.polygonOffsetFactor = -1;
    pbr.materials.parkGrass.polygonOffsetUnits = -1;
    const parkMesh = new THREE.Mesh(mergedParks, pbr.materials.parkGrass);
    parkMesh.position.y = 0.08;
    parkMesh.receiveShadow = true;
    parkMesh.renderOrder = 1;
    worldGroup.add(parkMesh);
  }

  // 3. All 1,325 Real Gangnam Roads + Sidewalks + Blue Bus Lanes + Road Markings!
  const buckets = {
    highway: [],
    boulevard: [],
    avenue: [],
    street: [],
    local: [],
    busLaneRoads: [],
  };

  for (const r of mapData.roads) {
    const kind = r.kind;
    if (kind === 'highway' || kind === 'highway_link') {
      buckets.highway.push(r.pts);
      for (let i = 1; i < r.pts.length; i++) {
        occupancy.markSegment(r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1], 18, 1);
        asphaltOccupancy.markSegment(r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1], 12.2, 1);
      }
    } else if (kind === 'boulevard') {
      buckets.boulevard.push(r.pts);
      if (r.name.includes('강남대로') || r.name.includes('테헤란로') || r.name.includes('서초대로')) {
        buckets.busLaneRoads.push(r.pts);
      }
      for (let i = 1; i < r.pts.length; i++) {
        occupancy.markSegment(r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1], 15.5, 1);
        asphaltOccupancy.markSegment(r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1], 10.2, 1);
      }
    } else if (kind === 'avenue' || kind === 'secondary') {
      buckets.avenue.push(r.pts);
      for (let i = 1; i < r.pts.length; i++) {
        occupancy.markSegment(r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1], 11.5, 1);
        asphaltOccupancy.markSegment(r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1], 7.4, 1);
      }
    } else if (kind === 'street') {
      buckets.street.push(r.pts);
      for (let i = 1; i < r.pts.length; i++) {
        occupancy.markSegment(r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1], 8.5, 1);
        asphaltOccupancy.markSegment(r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1], 5.4, 1);
      }
    } else {
      buckets.local.push(r.pts);
      for (let i = 1; i < r.pts.length; i++) {
        occupancy.markSegment(r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1], 6.2, 1);
        asphaltOccupancy.markSegment(r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1], 3.8, 1);
      }
    }
  }

  // Configure clean polygonOffset on white walkway paths & dark major asphalt to eliminate Z-fighting at all zoom altitudes
  pbr.materials.whitePath.polygonOffset = true;
  pbr.materials.whitePath.polygonOffsetFactor = -2;
  pbr.materials.whitePath.polygonOffsetUnits = -2;
  pbr.materials.asphaltMajor.polygonOffset = true;
  pbr.materials.asphaltMajor.polygonOffsetFactor = -6;
  pbr.materials.asphaltMajor.polygonOffsetUnits = -6;

  // Clean White Pedestrian Sidewalk Strips along Boulevards & Avenues (flanking dark asphalt major roads)
  const blvdSidewalkGeo = buildRoadRibbonGeometry(buckets.boulevard, 13.0, 0.14, 0.16);
  if (blvdSidewalkGeo) {
    const m = new THREE.Mesh(blvdSidewalkGeo, pbr.materials.whitePath);
    m.receiveShadow = true;
    m.renderOrder = 2;
    worldGroup.add(m);
  }
  const aveSidewalkGeo = buildRoadRibbonGeometry(buckets.avenue, 9.4, 0.13, 0.16);
  if (aveSidewalkGeo) {
    const m = new THREE.Mesh(aveSidewalkGeo, pbr.materials.whitePath);
    m.receiveShadow = true;
    m.renderOrder = 2;
    worldGroup.add(m);
  }

  // Local 1,004 Gangnam block streets & neighborhood paths rendered as clean White Paths!
  const localGeo = buildRoadRibbonGeometry(buckets.local, 3.6, 0.18, 0.14);
  if (localGeo) {
    const m = new THREE.Mesh(localGeo, pbr.materials.whitePath);
    m.receiveShadow = true;
    m.renderOrder = 3;
    worldGroup.add(m);
  }
  const streetGeo = buildRoadRibbonGeometry(buckets.street, 5.1, 0.20, 0.13);
  if (streetGeo) {
    const m = new THREE.Mesh(streetGeo, pbr.materials.whitePath);
    m.receiveShadow = true;
    m.renderOrder = 4;
    worldGroup.add(m);
  }
  const avenueGeo = buildRoadRibbonGeometry(buckets.avenue, 6.6, 0.25, 0.12);
  if (avenueGeo) {
    const m = new THREE.Mesh(avenueGeo, pbr.materials.asphaltMajor);
    m.receiveShadow = true;
    m.renderOrder = 5;
    worldGroup.add(m);
  }
  const boulevardGeo = buildRoadRibbonGeometry(buckets.boulevard, 9.4, 0.28, 0.11);
  if (boulevardGeo) {
    const m = new THREE.Mesh(boulevardGeo, pbr.materials.asphaltMajor);
    m.receiveShadow = true;
    m.renderOrder = 6;
    worldGroup.add(m);
  }
  const highwayGeo = buildRoadRibbonGeometry(buckets.highway, 11.5, 0.34, 0.1);
  if (highwayGeo) {
    const m = new THREE.Mesh(highwayGeo, pbr.materials.asphaltMajor);
    m.receiveShadow = true;
    m.renderOrder = 7;
    worldGroup.add(m);
  }

  // Crisp Road Lane Markings: Blue Median Bus-Only Lanes, Yellow Center Lines, White Dashed Lane Dividers
  const blueBusMat = new THREE.MeshStandardMaterial({
    color: 0x3b88db,
    roughness: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -8,
  });
  const yellowLineMat = new THREE.MeshStandardMaterial({
    color: 0xd9a830,
    roughness: 0.6,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -8,
  });
  const whiteLineMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6fa,
    roughness: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -10,
    polygonOffsetUnits: -10,
  });

  // Procedural dashed white lane divider texture for big boulevards
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 64;
  dashCanvas.height = 128;
  const dCtx = dashCanvas.getContext('2d');
  dCtx.clearRect(0, 0, 64, 128);
  dCtx.fillStyle = '#f1f5f9';
  dCtx.fillRect(24, 10, 16, 68);
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.wrapS = THREE.RepeatWrapping;
  dashTex.wrapT = THREE.RepeatWrapping;
  const dashedLaneMat = new THREE.MeshStandardMaterial({
    map: dashTex,
    transparent: true,
    roughness: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  // Offset polylines laterally helper for multi-lane boulevard markings
  function offsetPolylines(lines, lateralDist) {
    return lines.map((pts) =>
      pts.map((p, i) => {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        let dx = next[0] - prev[0];
        let dz = next[1] - prev[1];
        const len = Math.hypot(dx, dz) || 1;
        dx /= len;
        dz /= len;
        const nx = -dz;
        const nz = dx;
        return [p[0] + nx * lateralDist, p[1] + nz * lateralDist];
      })
    );
  }

  const blueBusGeo = buildRoadRibbonGeometry(offsetPolylines(buckets.busLaneRoads, 1.9), 0.28, 0.315, 0.1);
  if (blueBusGeo) {
    const m = new THREE.Mesh(blueBusGeo, blueBusMat);
    m.renderOrder = 8;
    worldGroup.add(m);
  }

  const blvdCenterGeo = buildRoadRibbonGeometry(buckets.boulevard, 0.22, 0.31, 0.1);
  if (blvdCenterGeo) {
    const m = new THREE.Mesh(blvdCenterGeo, yellowLineMat);
    m.renderOrder = 8;
    worldGroup.add(m);
  }

  for (const laneOff of [-4.6, 4.6]) {
    const dashedGeo = buildRoadRibbonGeometry(offsetPolylines(buckets.boulevard, laneOff), 0.22, 0.312, 0.08);
    if (dashedGeo) {
      const m = new THREE.Mesh(dashedGeo, dashedLaneMat);
      m.renderOrder = 8;
      worldGroup.add(m);
    }
  }

  const aveCenterGeo = buildRoadRibbonGeometry(buckets.avenue, 0.18, 0.28, 0.1);
  if (aveCenterGeo) {
    const m = new THREE.Mesh(aveCenterGeo, yellowLineMat);
    m.renderOrder = 8;
    worldGroup.add(m);
  }

  const hwyCenterGeo = buildRoadRibbonGeometry(buckets.highway, 0.48, 0.37, 0.1);
  if (hwyCenterGeo) {
    const m = new THREE.Mesh(hwyCenterGeo, yellowLineMat);
    m.renderOrder = 8;
    worldGroup.add(m);
  }

  // Build centimeter-accurate spatially-bucketed major car asphalt checker matching the EXACT rendered road ribbon widths!
  const ASPHALT_CELL = 50;
  const asphaltBuckets = new Map();
  const majorAsphaltRoads = [];
  for (const r of mapData.roads) {
    let hw = 0;
    if (r.kind === 'highway' || r.kind === 'highway_link') hw = 11.5;
    else if (r.kind === 'boulevard') hw = 9.4;
    else if (r.kind === 'avenue' || r.kind === 'secondary') hw = 6.6;
    else continue;
    majorAsphaltRoads.push(r);
    for (let i = 1; i < r.pts.length; i++) {
      const x0 = r.pts[i - 1][0];
      const z0 = r.pts[i - 1][1];
      const x1 = r.pts[i][0];
      const z1 = r.pts[i][1];
      const seg = [x0, z0, x1, z1, hw];
      const minX = Math.floor((Math.min(x0, x1) - hw - 4) / ASPHALT_CELL);
      const maxX = Math.floor((Math.max(x0, x1) + hw + 4) / ASPHALT_CELL);
      const minZ = Math.floor((Math.min(z0, z1) - hw - 4) / ASPHALT_CELL);
      const maxZ = Math.floor((Math.max(z0, z1) + hw + 4) / ASPHALT_CELL);
      for (let cz = minZ; cz <= maxZ; cz++) {
        for (let cx = minX; cx <= maxX; cx++) {
          const k = `${cx},${cz}`;
          let arr = asphaltBuckets.get(k);
          if (!arr) {
            arr = [];
            asphaltBuckets.set(k, arr);
          }
          arr.push(seg);
        }
      }
    }
  }

  function isExactCarAsphalt(wx, wz, pad = 0.0) {
    const k = `${Math.floor(wx / ASPHALT_CELL)},${Math.floor(wz / ASPHALT_CELL)}`;
    const arr = asphaltBuckets.get(k);
    if (!arr) return false;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      const dx = s[2] - s[0];
      const dz = s[3] - s[1];
      const l2 = dx * dx + dz * dz || 1;
      let t = ((wx - s[0]) * dx + (wz - s[1]) * dz) / l2;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const dist = Math.hypot(wx - (s[0] + t * dx), wz - (s[1] + t * dz));
      if (dist < s[4] + pad) return true;
    }
    return false;
  }

  roadGraph.setAsphaltChecker((x, z, rad = 0) => !isExactCarAsphalt(x, z, rad));

  // 4. Reserve Hero Corner Plazas for 32 Detailed 3D Pickup Stores across Gangnam!
  const aBase = roadGraph.GANGNAM_AXIS_RAD;
  const storeConfigs = [
    // 강남역 사거리 & 주변 밀집 상권 (8개)
    { id: 'store_1', name: '☕ 강남 브루 카페', sub: 'GANGNAM BREW ROASTERS', badge: '☕', color: '#1b513b', awning: 0x22684b, targetX: -838, targetZ: 626, angle: aBase + Math.PI / 2, isHeroCorner: true },
    { id: 'store_2', name: '🍩 노티드 도넛 강남', sub: 'CAFE KNOTTED DONUTS', badge: '🍩', color: '#7a2e52', awning: 0xc24b83, targetX: -765, targetZ: 612, angle: aBase },
    { id: 'store_3', name: '🍔 파이브가이즈 강남', sub: 'HANDCRAFTED BURGERS', badge: '🍔', color: '#8a1c1c', awning: 0xc42828, targetX: -948, targetZ: 628, angle: aBase + Math.PI / 2 },
    { id: 'store_4', name: '🧋 공차 강남11번출구', sub: 'PREMIUM BUBBLE TEA', badge: '🧋', color: '#5c1f2e', awning: 0x9c2f48, targetX: -862, targetZ: 558, angle: aBase },
    { id: 'store_5', name: '🍗 교촌치킨 강남역점', sub: 'SEOUL CRISPY CHICKEN', badge: '🍗', color: '#593318', awning: 0xa35520, targetX: -762, targetZ: 742, angle: aBase },
    { id: 'store_6', name: '🥩 서초 한우 덮밥하우스', sub: 'KOREAN BEEF DINING', badge: '🥩', color: '#3d1e24', awning: 0x752f3d, targetX: -810, targetZ: 815, angle: aBase },
    { id: 'store_7', name: '🥟 딘타이펑 강남점', sub: 'TAIWANESE DUMPLINGS', badge: '🥟', color: '#6b271a', awning: 0xa63c28, targetX: -955, targetZ: 762, angle: aBase },
    { id: 'store_8', name: '☕ 스타벅스 강남R점', sub: 'RESERVE ROASTERY', badge: '☕', color: '#143d2b', awning: 0x1e6143, targetX: -712, targetZ: 668, angle: aBase },

    // 역삼역 · GS타워 · 테헤란로 상권 (6개)
    { id: 'store_9', name: '🥗 역삼 그린보울', sub: 'FRESH POKE & SALAD', badge: '🥗', color: '#1f4e3d', awning: 0x358856, targetX: -15, targetZ: 332, angle: aBase },
    { id: 'store_10', name: '🍜 역삼 미슐랭 라멘', sub: 'TONKOTSU RAMEN LAB', badge: '🍜', color: '#422014', awning: 0x803d22, targetX: -145, targetZ: 385, angle: aBase },
    { id: 'store_11', name: '🍣 스시로 테헤란로', sub: 'FRESH SUSHI EXPRESS', badge: '🍣', color: '#1c334a', awning: 0x2b5580, targetX: 112, targetZ: 288, angle: aBase },
    { id: 'store_12', name: '🥘 본죽 역삼센터점', sub: 'WELLNESS PORRIDGE', badge: '🥘', color: '#2b472b', awning: 0x457345, targetX: -110, targetZ: 485, angle: aBase },
    { id: 'store_13', name: '🍕 역삼 화덕피자 팩토리', sub: 'ARTISAN PIZZA BAR', badge: '🍕', color: '#632020', awning: 0xa63232, targetX: 165, targetZ: 435, angle: aBase },
    { id: 'store_14', name: '☕ 블루보틀 역삼', sub: 'SPECIALTY COFFEE', badge: '☕', color: '#174863', awning: 0x23739e, targetX: -395, targetZ: 472, angle: aBase },

    // 신논현역 · 논현역 · 신사역 · 학동역 상권 (6개)
    { id: 'store_15', name: '🍔 쉐이크버거 신논현', sub: 'ARTISAN SMASH BURGER', badge: '🍔', color: '#243c2c', awning: 0x2d7a47, targetX: -1095, targetZ: -75, angle: aBase },
    { id: 'store_16', name: '🍕 도미노피자 신논현', sub: 'EXPRESS HOT PIZZA', badge: '🍕', color: '#16355c', awning: 0x225596, targetX: -1012, targetZ: 195, angle: aBase },
    { id: 'store_17', name: '🍗 논현 크리스피 치킨', sub: 'SEOUL FRIED CHICKEN', badge: '🍗', color: '#593318', awning: 0xa35520, targetX: -1374, targetZ: -808, angle: aBase },
    { id: 'store_18', name: '🍙 김가네 논현본점', sub: 'KOREAN KIMBAP BAR', badge: '🍙', color: '#6b3e14', awning: 0xb36822, targetX: -1265, targetZ: -445, angle: aBase },
    { id: 'store_19', name: '🌮 학동 멕시칸 타코바', sub: 'TAQUERIA & BOWLS', badge: '🌮', color: '#4d3a19', awning: 0x8f6b24, targetX: -562, targetZ: -1122, angle: aBase },
    { id: 'store_20', name: '🍰 신사 가로수 디저트랩', sub: 'PATISSERIE & COFFEE', badge: '🍰', color: '#283d47', awning: 0x3f697d, targetX: -1535, targetZ: -1302, angle: aBase },

    // 언주역 · 선정릉역 · 선릉역 상권 (6개)
    { id: 'store_21', name: '🍕 언주 화덕피자 랩', sub: 'NAPOLI WOOD-FIRED', badge: '🍕', color: '#5c2222', awning: 0x993333, targetX: -286, targetZ: -385, angle: aBase },
    { id: 'store_22', name: '🥗 샐러디 언주차병원', sub: 'DAILY GREEN SALAD', badge: '🥗', color: '#1d4d32', awning: 0x2e8052, targetX: -485, targetZ: -265, angle: aBase },
    { id: 'store_23', name: '🍱 선정릉 한상 도시락', sub: 'ROYAL BENTO KITCHEN', badge: '🍱', color: '#2c3e2e', awning: 0x456b49, targetX: 595, targetZ: -714, angle: aBase },
    { id: 'store_24', name: '🍣 선릉 스시 오마카세', sub: 'PREMIUM SUSHI BAR', badge: '🍣', color: '#1f2d42', awning: 0x2b456b, targetX: 1044, targetZ: -72, angle: aBase },
    { id: 'store_25', name: '🥐 파리바게뜨 선릉역', sub: 'FRESH BAKERY CAFE', badge: '🥐', color: '#182b57', awning: 0x284894, targetX: 895, targetZ: 75, angle: aBase },
    { id: 'store_26', name: '🍖 선릉 직화 삼겹도시락', sub: 'K-BBQ BENTO BOX', badge: '🍖', color: '#542318', awning: 0x913b27, targetX: 1125, targetZ: 215, angle: aBase },

    // 삼성·코엑스·봉은사역 · 한티역·대치동 상권 (6개)
    { id: 'store_27', name: '🥐 코엑스 아티장 베이커리', sub: 'FRENCH BOULANGERIE', badge: '🥐', color: '#4a3222', awning: 0x7c4d2b, targetX: 1972, targetZ: -1075, angle: aBase },
    { id: 'store_28', name: '🌮 온더보더 삼성코엑스', sub: 'TEX-MEX GRILL', badge: '🌮', color: '#612714', awning: 0xa64322, targetX: 1795, targetZ: -765, angle: aBase },
    { id: 'store_29', name: '🍰 투썸플레이스 포스코', sub: 'A TWOSOME DESSERT', badge: '🍰', color: '#4a1722', awning: 0x82263a, targetX: 1565, targetZ: -265, angle: aBase },
    { id: 'store_30', name: '🧋 대치 학원가 버블티', sub: 'BROWN SUGAR MILK TEA', badge: '🧋', color: '#3e2b4d', awning: 0x674382, targetX: 1392, targetZ: 842, angle: aBase },
    { id: 'store_31', name: '🍦 배스킨라빈스 한티역', sub: 'ICE CREAM DESSERT', badge: '🍦', color: '#6b2251', awning: 0xb53a8a, targetX: 1245, targetZ: 715, angle: aBase },
    { id: 'store_32', name: '🍜 대치동 얼큰 칼국수', sub: 'HANDMADE NOODLES', badge: '🍜', color: '#3d3320', awning: 0x735e38, targetX: 1625, targetZ: 545, angle: aBase },
  ];

  // Nudge EVERY store (including hero corner store_1) so its building & patio sit 100% clear of all white paths and asphalt roads!
  const stores = [];
  for (const cfg of storeConfigs) {
    let bx = cfg.targetX;
    let bz = cfg.targetZ;
    if (!occupancy.isAreaFree(bx, bz, 9.2)) {
      let found = false;
      for (let r = 4; r <= 90 && !found; r += 4) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
          const tx = cfg.targetX + Math.cos(a) * r;
          const tz = cfg.targetZ + Math.sin(a) * r;
          if (occupancy.isAreaFree(tx, tz, 9.2)) {
            bx = tx;
            bz = tz;
            found = true;
            break;
          }
        }
      }
    }
    occupancy.markCircle(bx, bz, 15, 2);

    const forwardX = Math.sin(cfg.angle);
    const forwardZ = Math.cos(cfg.angle);
    const rightX = Math.cos(cfg.angle);
    const rightZ = -Math.sin(cfg.angle);

    // 2 Physical Pickup Bays right on the sidewalk patio in front of the store + 4 Queue Waiting Slots!
    const baySlots = [
      { x: bx + forwardX * 8.6 - rightX * 1.9, z: bz + forwardZ * 8.6 - rightZ * 1.9, occupant: null },
      { x: bx + forwardX * 8.6 + rightX * 1.9, z: bz + forwardZ * 8.6 + rightZ * 1.9, occupant: null },
    ];
    const queueSlots = [0, 1, 2, 3, 4].map((qi) => ({
      x: bx + forwardX * (11.6 + qi * 2.4) + rightX * ((qi % 2 === 0 ? -1 : 1) * 1.3),
      z: bz + forwardZ * (11.6 + qi * 2.4) + rightZ * ((qi % 2 === 0 ? -1 : 1) * 1.3),
    }));

    const roadNode = roadGraph.findNearestNode(bx + forwardX * 10, bz + forwardZ * 10, Infinity, true);

    const storeObj = buildHeroStore3D(cfg, bx, bz, pbr);
    worldGroup.add(storeObj.group);

    stores.push({
      ...cfg,
      x: bx,
      z: bz,
      nodeId: roadNode.id,
      baySlots,
      queueSlots,
      waitingQueue: [], // robot ids waiting for a free bay
      orderCount: 0,
      meshInfo: storeObj,
    });
  }

  // Reserve & Build 4 Autonomous Robot Wireless Charging Stations (⚡ G-ARC 충전 허브)
  const chargerTargets = [
    { id: 'chg_1', name: '⚡ 강남·역삼 충전스테이션', x: -455, z: 515 },
    { id: 'chg_2', name: '⚡ 논현·신논현 충전스테이션', x: -1245, z: -410 },
    { id: 'chg_3', name: '⚡ 선릉·선정릉 충전스테이션', x: 785, z: -345 },
    { id: 'chg_4', name: '⚡ 삼성·대치 충전스테이션', x: 1645, z: -115 },
  ];

  const chargers = [];
  for (const ct of chargerTargets) {
    let cx = ct.x;
    let cz = ct.z;
    for (let r = 0; r <= 55; r += 7) {
      let ok = false;
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
        const tx = ct.x + Math.cos(a) * r;
        const tz = ct.z + Math.sin(a) * r;
        if (occupancy.isAreaFree(tx, tz, 8)) {
          cx = tx;
          cz = tz;
          ok = true;
          break;
        }
      }
      if (ok) break;
    }
    occupancy.markCircle(cx, cz, 15, 2);
    const node = roadGraph.findNearestNode(cx, cz, Infinity, true);
    const chg3D = buildChargingHub3D(ct.name, cx, cz, pbr);
    worldGroup.add(chg3D.group);
    chargers.push({
      ...ct,
      x: cx,
      z: cz,
      nodeId: node.id,
      pads: chg3D.pads,
    });
  }

  // 5. Signalized Intersections & Mid-Block Straight Crosswalks (Built BEFORE subway exits so no exit ever overlaps a crosswalk!):
  //    Every single crosswalk stripe & green/red robot LED strip is strictly masked to exact rendered car asphalt (`isCarAsphalt`) + curb-to-curb checked!
  const isCarAsphalt = (wx, wz) => isExactCarAsphalt(wx, wz, 0.0);
  const crosswalkZones = [];
  const signalVisuals = [];
  for (let si = 0; si < roadGraph.signals.length; si++) {
    const sig = roadGraph.signals[si];
    const isMajorSubwayCross = si < 12;
    const vis = buildSignalizedIntersection3D(
      sig,
      roadGraph.GANGNAM_AXIS_RAD,
      pbr,
      whiteLineMat,
      isCarAsphalt,
      isMajorSubwayCross,
      crosswalkZones
    );
    worldGroup.add(vis.group);
    signalVisuals.push(vis);
  }

  // 5.5 Place clean straight mid-block crosswalks (일자 횡단보도) + overhead Vehicle Traffic Signals every 2, 3, or 4 blocks along big roads!
  const midblockVisuals = buildMidblockStraightCrosswalks3D(
    worldGroup,
    buckets.boulevard,
    buckets.avenue,
    roadGraph,
    isCarAsphalt,
    pbr,
    whiteLineMat,
    crosswalkZones
  );
  for (const mv of midblockVisuals) signalVisuals.push(mv);

  // Mark all crosswalk zones in occupancy so no subway exit or shop ever spawns on/near a crosswalk!
  for (const cw of crosswalkZones) {
    const steps = 5;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      occupancy.markCircle(cw.ax + (cw.bx - cw.ax) * t, cw.az + (cw.bz - cw.az) * t, 6.5, 2);
    }
  }

  // 6. Build ALL Real Seoul Subway Glass-Canopy Entrances (137 real OSM exits: 강남역 1~12번출구, 역삼역, 선릉역, 신논현역 등!)
  // Strictly checked against BOTH `asphaltOccupancy` AND `crosswalkZones` so NO subway exit EVER touches a road or crosswalk!
  const lineColors = {
    강남역: '#00a84d',
    역삼역: '#00a84d',
    선릉역: '#00a84d',
    삼성역: '#00a84d',
    교대역: '#00a84d',
    신논현역: '#d4003b',
    신사역: '#d4003b',
    논현역: '#5d6528',
    학동역: '#5d6528',
    강남구청역: '#5d6528',
    언주역: '#bdb092',
    삼성중앙역: '#bdb092',
    봉은사역: '#bdb092',
    사평역: '#bdb092',
    반포역: '#5d6528',
    선정릉역: '#f5a200',
    한티역: '#f5a200',
    도곡역: '#f5a200',
    대치역: '#ef7c1c',
  };

  function isNearAnyCrosswalk(x, z, minD = 7.5) {
    for (const cw of crosswalkZones) {
      const vx = cw.bx - cw.ax;
      const vz = cw.bz - cw.az;
      const l2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - cw.ax) * vx + (z - cw.az) * vz) / l2));
      const px = cw.ax + vx * t;
      const pz = cw.az + vz * t;
      if (Math.hypot(x - px, z - pz) < minD) return true;
    }
    return false;
  }

  // Enforce strict anti-jaywalking: block all non-crosswalk asphalt crossings, build white sidewalk graph along all boulevards/avenues,
  // and inject exact A <-> B rendered crosswalk edges!
  roadGraph.applyCrosswalkEnforcement(isExactCarAsphalt, crosswalkZones, majorAsphaltRoads);

  // Re-attach EVERY store (including Five Guys Gangnam!) & charging station directly to a SAME-SIDE non-asphalt dock node in the legal component!
  for (const st of stores) {
    // Ensure queueSlots[0] itself sits safely off asphalt
    let q0 = st.queueSlots[0];
    if (isExactCarAsphalt(q0.x, q0.z, 0.4)) {
      q0 = { x: st.x, z: st.z };
      st.queueSlots[0] = q0;
    }
    const dockNode = roadGraph.attachLegalDockNode(`store_dock_${st.id}`, q0.x, q0.z);
    st.nodeId = dockNode.id;
  }
  for (const ch of chargers) {
    const pad0 = ch.pads[0] || { x: ch.x, z: ch.z };
    const dockNode = roadGraph.attachLegalDockNode(`chg_dock_${ch.id}`, pad0.x, pad0.z);
    ch.nodeId = dockNode.id;
  }

  const subwayStationsToRender = [];
  const rawExits = mapData.subwayExits || [];

  for (const ex of rawExits) {
    if (Math.abs(ex.x) > mapW * 0.49 || Math.abs(ex.z) > mapH * 0.49) continue;
    let exX = ex.x;
    let exZ = ex.z;

    if (!asphaltOccupancy.isAreaFree(exX, exZ, 4.2) || isNearAnyCrosswalk(exX, exZ, 8.0)) {
      let moved = false;
      for (let r = 3.5; r <= 34 && !moved; r += 2.5) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
          const tx = ex.x + Math.cos(a) * r;
          const tz = ex.z + Math.sin(a) * r;
          if (asphaltOccupancy.isAreaFree(tx, tz, 4.2) && !isNearAnyCrosswalk(tx, tz, 8.0)) {
            exX = tx;
            exZ = tz;
            moved = true;
            break;
          }
        }
      }
      if (!moved) continue;
    }

    const tooClose = subwayStationsToRender.some((o) => Math.hypot(o.x - exX, o.z - exZ) < 9.5);
    if (tooClose) continue;

    occupancy.markCircle(exX, exZ, 7.5, 2);
    const stObj = {
      name: ex.station,
      exit: ex.exit || '1',
      label: `${ex.station} ${ex.exit || '1'}번출구`,
      lineColor: lineColors[ex.station] || '#00a84d',
      x: exX,
      z: exZ,
      angle: roadGraph.GANGNAM_AXIS_RAD + (ex.station === '강남역' ? Math.PI / 2 : 0),
    };
    subwayStationsToRender.push(stObj);
    const subGroup = buildSubwayCanopyEntrance3D(stObj, pbr);
    worldGroup.add(subGroup);
  }

  // 7. Gangnam Hero Corner Extra Streetscape (Image 1 fidelity: Cherry Blossom 벚꽃 & Ginkgo 은행나무 trees, guardrails, backdrop retail towers)
  buildGangnamStationHeroCornerProps(worldGroup, roadGraph.GANGNAM_AXIS_RAD, pbr, occupancy);

  // 7.5 Populate empty white-street neighborhood block corners across Gangnam with 70+ diverse 3D shops & cafes!
  buildNeighborhoodStores3D(worldGroup, mapData, occupancy, roadGraph, pbr);

  // 8. Dense 3D Gangnam City Skyline & Block Buildings across ALL 4.6km x 3.0km (using high-FPS InstancedMesh + Contact AO)
  buildCityBuildingsAndTreesInstanced(worldGroup, mapW, mapH, occupancy, roadGraph, pbr);

  // 9. Moving 3D Gangnam Traffic (Off-Map Boundary Spawning + Strict Stop-Line Braking before Crosswalks!)
  const trafficSystem = createTrafficVehiclesSystem(worldGroup, mapData, roadGraph, crosswalkZones);

  // 10. 3D Thermal Bottleneck & Order Hotspot Heatmap Overlay (Concept ② PM Analytics Toggle!)
  const heatmapSystem = createHeatmap3DOverlay(worldGroup, stores, roadGraph.signals);

  // 11. Heavy Rain 3D Particle System (Chaos Mode `🌧️ 갑작스러운 폭우`)
  const rainSystem = createRainParticleSystem(scene);

  function update(dt, simTime, cameraTarget, isRaining, showHeatmap, robotsList = [], pedestriansList = []) {
    // Update live 3D Traffic Signal Red/Yellow/Green Emissive Lamps
    for (const sv of signalVisuals) {
      const st = roadGraph.getSignalState(sv.signal, simTime);
      sv.updateLights(st);
    }
    // Update moving Seoul taxis, buses & cars (yielding cleanly to ALL red lights, robots AND pedestrians!)
    trafficSystem.update(dt, simTime, robotsList, pedestriansList);
    // Animate charging pad glow & store bay indicators
    for (const s of stores) {
      s.meshInfo.updateBays(simTime, s.baySlots, s.waitingQueue.length);
    }
    // Update heatmap pulse if active
    heatmapSystem.update(simTime, showHeatmap, stores, roadGraph.signals);
    // Update rain particles around camera target
    rainSystem.update(dt, cameraTarget, isRaining);
  }

  return {
    worldGroup,
    stores,
    chargers,
    subwayStations: subwayStationsToRender,
    vehicles: trafficSystem.vehicles,
    crosswalkZones,
    isExactCarAsphalt,
    heatmapSystem,
    update,
  };
}

/**
 * Builds a high-detail 3D Pickup Store inspired directly by "☕ 강남 브루 카페" in Image 1
 */
function buildHeroStore3D(cfg, x, z, pbr) {
  const group = new THREE.Group();
  group.position.set(x, 0.06, z);
  group.rotation.y = cfg.angle;

  // Soft Ground Contact Ambient Occlusion skirt under building
  const aoPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(18.5, 16.5),
    new THREE.MeshBasicMaterial({
      map: pbr.textures.contactAOTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    })
  );
  aoPlane.rotation.x = -Math.PI / 2;
  aoPlane.position.y = 0.02;
  group.add(aoPlane);

  // Stone Plaza Patio Base
  const patioGeo = ensureAOUVs(new THREE.BoxGeometry(15.5, 0.16, 17.5));
  const patio = new THREE.Mesh(patioGeo, pbr.materials.sidewalk);
  patio.position.set(0, 0.08, 2.2);
  patio.receiveShadow = true;
  group.add(patio);

  // Main Cafe/Store Building Volume (Travertine Stone PBR Facade)
  const bodyGeo = ensureAOUVs(new THREE.BoxGeometry(11.6, 6.8, 9.6));
  const body = new THREE.Mesh(bodyGeo, pbr.materials.stoneBuilding);
  body.position.set(0, 3.45, -1.2);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Dark Parapet Roof Cornice + Rooftop HVAC Units (just like Image 1!)
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.7, metalness: 0.2 });
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(12.1, 0.45, 10.1), trimMat);
  cornice.position.set(0, 6.95, -1.2);
  cornice.castShadow = true;
  group.add(cornice);

  const roofRecess = new THREE.Mesh(
    new THREE.BoxGeometry(11.0, 0.2, 9.0),
    new THREE.MeshStandardMaterial({ color: 0x74767a, roughness: 0.85 })
  );
  roofRecess.position.set(0, 7.1, -1.2);
  group.add(roofRecess);

  const hvacMat = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, roughness: 0.55, metalness: 0.3 });
  for (let hi = -1; hi <= 1; hi++) {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.9), hvacMat);
    hvac.position.set(hi * 1.6, 7.55, -2.0);
    hvac.castShadow = true;
    group.add(hvac);
  }

  // Warm Glowing Cafe Glass Storefront Windows (Front & Side)
  const glassWarmMat = new THREE.MeshStandardMaterial({
    color: 0xffd599,
    emissive: 0xffa94d,
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.1,
  });
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.4, 0.25), glassWarmMat);
  frontGlass.position.set(0, 1.9, 3.55);
  group.add(frontGlass);

  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.4, 6.8), glassWarmMat);
  sideGlass.position.set(-5.72, 1.9, -1.0);
  group.add(sideGlass);

  // Dark Mullion Frames on Storefront
  for (let mx = -3.6; mx <= 3.6; mx += 1.8) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.5, 0.32), trimMat);
    mullion.position.set(mx, 1.9, 3.58);
    group.add(mullion);
  }

  // Signboard ("☕ 강남 브루 카페" etc.)
  const signTex = makeSignTexture(cfg.color, '#d8e4dc', cfg.name, cfg.sub);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 1.85, 0.35),
    [
      trimMat,
      trimMat,
      trimMat,
      trimMat,
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }),
      trimMat,
    ]
  );
  signBoard.position.set(0, 5.15, 3.68);
  signBoard.castShadow = true;
  group.add(signBoard);

  // Sloped Fabric Awning over Storefront (matching Image 1's green awning!)
  const awningMat = new THREE.MeshStandardMaterial({ color: cfg.awning, roughness: 0.82 });
  const awning = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.18, 2.2), awningMat);
  awning.position.set(0, 3.72, 4.45);
  awning.rotation.x = 0.26;
  awning.castShadow = true;
  group.add(awning);

  // Outdoor Wooden Planter Boxes with Lush Green Shrubs around Patio (just like Image 1!)
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5032, roughness: 0.82 });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x3f6e36, roughness: 0.88 });
  const planterCoords = [
    [-4.6, 6.2],
    [4.6, 6.2],
    [-5.8, 3.2],
    [5.8, 3.2],
  ];
  for (const [px, pz] of planterCoords) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 0.85), woodMat);
    box.position.set(px, 0.45, pz);
    box.castShadow = true;
    group.add(box);
    const bush = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 0.72), bushMat);
    bush.position.set(px, 0.92, pz);
    bush.castShadow = true;
    group.add(bush);
  }

  // 2 Glowing Pickup Docking Bay Pads out front (Slot #1 & Slot #2)
  const bayMeshes = [];
  for (const bxOffset of [-1.9, 1.9]) {
    const ringGeo = new THREE.RingGeometry(0.78, 1.02, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22e58a,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(bxOffset, 0.19, 8.6);
    group.add(ring);
    bayMeshes.push(ringMat);
  }

  function updateBays(simTime, baySlots, queueLen) {
    const pulse = 0.62 + 0.25 * Math.sin(simTime * 4.5);
    baySlots.forEach((slot, idx) => {
      const mat = bayMeshes[idx];
      if (!mat) return;
      if (slot.occupant) {
        mat.color.setHex(queueLen > 0 ? 0xff9f1c : 0xffbe0b);
        mat.opacity = 0.92;
      } else {
        mat.color.setHex(0x1ee68a);
        mat.opacity = pulse;
      }
    });
  }

  return { group, updateBays };
}

/**
 * Builds Seoul Subway Glass-Canopy Entrance modeled directly after Image 1's "강남역" exit!
 */
function buildSubwayCanopyEntrance3D(st, pbr) {
  const group = new THREE.Group();
  group.position.set(st.x, 0.06, st.z);
  group.rotation.y = st.angle;

  const darkGranite = new THREE.MeshStandardMaterial({
    color: 0x282b30,
    roughness: 0.48,
    metalness: 0.25,
  });
  const glassCanopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ad0dc,
    roughness: 0.12,
    metalness: 0.1,
    transmission: 0.58,
    transparent: true,
    opacity: 0.76,
  });

  // Contact AO under subway entrance
  const ao = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 11.2),
    new THREE.MeshBasicMaterial({
      map: pbr.textures.contactAOTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    })
  );
  ao.rotation.x = -Math.PI / 2;
  ao.position.y = 0.03;
  group.add(ao);

  // Yellow Tactile Paving Strip in front of Subway Entrance + Perimeter
  const tactileFront = new THREE.Mesh(
    ensureAOUVs(new THREE.BoxGeometry(5.2, 0.06, 1.4)),
    pbr.materials.tactileYellow
  );
  tactileFront.position.set(0, 0.13, 4.3);
  tactileFront.receiveShadow = true;
  group.add(tactileFront);

  // Side Low Granite Parapet Walls (Left, Right, Back)
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, 7.2), darkGranite);
  leftWall.position.set(-2.2, 0.5, 0);
  leftWall.castShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, 7.2), darkGranite);
  rightWall.position.set(2.2, 0.5, 0);
  rightWall.castShadow = true;
  group.add(rightWall);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.82, 0.85, 0.42), darkGranite);
  backWall.position.set(0, 0.5, -3.4);
  backWall.castShadow = true;
  group.add(backWall);

  // Descending Stairwell Visual inside Canopy
  const stepMat = new THREE.MeshStandardMaterial({ color: 0x52555c, roughness: 0.75 });
  for (let si = 0; si < 6; si++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.2, 0.9), stepMat);
    step.position.set(0, 0.35 - si * 0.06, 2.5 - si * 0.9);
    group.add(step);
  }

  // 6 Structural Pillars + Side Glass Panels + Gridded Glass Roof Canopy
  for (const px of [-2.15, 2.15]) {
    for (const pz of [-3.2, 0, 3.2]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.95, 0.26), darkGranite);
      pillar.position.set(px, 1.55, pz);
      pillar.castShadow = true;
      group.add(pillar);
    }
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 6.4), glassCanopyMat);
    sideGlass.position.set(px, 1.82, 0);
    group.add(sideGlass);
  }

  const roofGlass = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 7.0), glassCanopyMat);
  roofGlass.position.set(0, 3.02, 0);
  group.add(roofGlass);

  // Roof Mullion Grid Bars (matching Image 1's 3x4 glass skylight grid!)
  for (let gx = -2.2; gx <= 2.25; gx += 1.46) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 7.1), darkGranite);
    bar.position.set(gx, 3.05, 0);
    group.add(bar);
  }
  for (let gz = -3.3; gz <= 3.35; gz += 1.65) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.18, 0.12), darkGranite);
    bar.position.set(0, 3.05, gz);
    group.add(bar);
  }

  // Front Subway Sign Banner ("강남역 11" with Seoul Metro Line Badge & Yellow Exit Number!)
  const signTex = makeSignTexture('#161b20', st.lineColor, st.name, `출구 EXIT ${st.exit}`, st.exit, '#f2c900');
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color(st.lineColor),
    emissiveIntensity: 0.22,
    roughness: 0.35,
  });
  const headerBanner = new THREE.Mesh(
    new THREE.BoxGeometry(4.75, 0.78, 0.32),
    [darkGranite, darkGranite, darkGranite, darkGranite, signMat, darkGranite]
  );
  headerBanner.position.set(0, 2.75, 3.42);
  group.add(headerBanner);

  // Bright Line Accent Wing Trim on right side (just like Image 1's bright green Line 2 accent!)
  const accentWing = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.86, 1.35),
    new THREE.MeshStandardMaterial({
      color: st.lineColor,
      emissive: st.lineColor,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    })
  );
  accentWing.position.set(2.3, 2.76, 2.9);
  group.add(accentWing);

  return group;
}

/**
 * Builds 3D Wireless Robot Charging Station Hub
 */
function buildChargingHub3D(name, x, z, pbr) {
  const group = new THREE.Group();
  group.position.set(x, 0.06, z);

  const platform = new THREE.Mesh(
    ensureAOUVs(new THREE.BoxGeometry(11.5, 0.2, 8.5)),
    pbr.materials.sidewalk
  );
  platform.position.y = 0.1;
  platform.receiveShadow = true;
  group.add(platform);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4, metalness: 0.6 });
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(10.6, 0.22, 5.4),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.7 })
  );
  canopy.position.set(0, 3.5, -1.0);
  canopy.castShadow = true;
  group.add(canopy);

  for (const px of [-4.6, 4.6]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.5, 12), frameMat);
    post.position.set(px, 1.75, -2.6);
    post.castShadow = true;
    group.add(post);
  }

  const signTex = makeSignTexture('#0c2738', '#00e5ff', name, 'WIRELESS FAST CHARGING HUB', '⚡', '#00b4d8');
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 1.1, 0.25),
    new THREE.MeshStandardMaterial({ map: signTex, emissive: 0x005f73, emissiveIntensity: 0.35 })
  );
  sign.position.set(0, 4.15, -0.9);
  group.add(sign);

  const pads = [];
  for (let i = -1; i <= 1; i++) {
    const px = i * 3.1;
    const padDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.08, 24),
      new THREE.MeshStandardMaterial({
        color: 0x00f5d4,
        emissive: 0x00bbf9,
        emissiveIntensity: 0.85,
        roughness: 0.3,
      })
    );
    padDisc.position.set(px, 0.24, 0.4);
    group.add(padDisc);
    pads.push({ x: x + px, z: z + 0.4 });
  }

  return { group, pads };
}

/**
 * Builds a Signalized Intersection: Zebra Crosswalks, Stop Lines, Tactile Yellow Curbs & Cantilevered 3-Light Signals!
 */
function buildSignalizedIntersection3D(sig, axisRad, pbr, whiteLineMat, isCarAsphalt, drawFourWay, crosswalkZones) {
  const group = new THREE.Group();
  group.position.set(sig.x, 0.30, sig.z);
  group.rotation.y = -axisRad;

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x34383e, roughness: 0.45, metalness: 0.65 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.55 });

  const r = sig.armR || (sig.isHero ? 22.5 : 14.5);

  // Dynamic Smart-City Ground LED Strip Materials (Axis A & Axis B switch live between Emerald Green & Signal Red!)
  const robotLaneMatA = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x10b981,
    emissiveIntensity: 0.45,
    roughness: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -9,
    polygonOffsetUnits: -9,
  });
  const robotLaneMatB = robotLaneMatA.clone();

  const cosR = Math.cos(-axisRad);
  const sinR = Math.sin(-axisRad);
  const toWorldXZ = (lx, lz) => [
    sig.x + lx * cosR + lz * sinR,
    sig.z - lx * sinR + lz * cosR,
  ];

  // Unified Asphalt-Masked + Curb-to-Curb Validated Crosswalk Arm Builder!
  // Guarantees ZERO stripes or green lanes EVER spill onto stone plazas, medians, or sidewalks!
  function tryBuildAsphaltCrosswalkArm(armX, armZ, armRot, axis, dirSign) {
    const stripePitch = 1.45;
    const stripeLen = drawFourWay ? 4.8 : 4.4;
    const maxSweep = 28.0;

    const validSlots = [];
    for (let off = -maxSweep; off <= maxSweep; off += stripePitch) {
      if (drawFourWay && Math.abs(off) > r - 2.6) continue;
      const lx = axis === 'Z' ? armX : off;
      const lz = axis === 'Z' ? off : armZ;
      const [wx, wz] = toWorldXZ(lx, lz);
      if (isCarAsphalt(wx, wz)) validSlots.push(off);
    }
    if (validSlots.length < 4) return false;

    const firstOff = validSlots[0];
    const lastOff = validSlots[validSlots.length - 1];
    if (!drawFourWay) {
      const [sOutX, sOutZ] = toWorldXZ(axis === 'Z' ? armX : firstOff - 3.5, axis === 'Z' ? firstOff - 3.5 : armZ);
      const [eOutX, eOutZ] = toWorldXZ(axis === 'Z' ? armX : lastOff + 3.5, axis === 'Z' ? lastOff + 3.5 : armZ);
      if (isCarAsphalt(sOutX, sOutZ) || isCarAsphalt(eOutX, eOutZ)) return false;
    }

    const cwGroup = new THREE.Group();
    cwGroup.position.set(armX, 0.06, armZ);
    cwGroup.rotation.y = armRot;

    for (const sz of validSlots) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(stripeLen, 0.7), whiteLineMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(0, 0, sz);
      stripe.renderOrder = 9;
      cwGroup.add(stripe);
    }

    const spans = [];
    let sStart = validSlots[0];
    let prev = validSlots[0];
    for (let k = 1; k < validSlots.length; k++) {
      if (validSlots[k] - prev > stripePitch * 1.6) {
        spans.push([sStart, prev]);
        sStart = validSlots[k];
      }
      prev = validSlots[k];
    }
    spans.push([sStart, prev]);

    const innerOff = -dirSign * (stripeLen * 0.5 + 1.1);
    const stopOff = dirSign * (stripeLen * 0.5 + 1.55);
    for (const [s0, s1] of spans) {
      const spanLen = s1 - s0 + 0.8;
      if (spanLen < 3.5) continue;
      const spanMid = (s0 + s1) * 0.5;

      const stripMat = axis === 'X' ? robotLaneMatA : robotLaneMatB;
      const greenStrip = new THREE.Mesh(new THREE.PlaneGeometry(1.55, spanLen), stripMat);
      greenStrip.rotation.x = -Math.PI / 2;
      greenStrip.position.set(innerOff, 0, spanMid);
      greenStrip.renderOrder = 9;
      cwGroup.add(greenStrip);

      const stopLine = new THREE.Mesh(new THREE.PlaneGeometry(0.62, spanLen * 0.92), whiteLineMat);
      stopLine.rotation.x = -Math.PI / 2;
      stopLine.position.set(stopOff, 0, spanMid);
      stopLine.renderOrder = 9;
      cwGroup.add(stopLine);
    }

    for (const curbZ of [firstOff - 1.0, lastOff + 1.0]) {
      const tac = new THREE.Mesh(
        ensureAOUVs(new THREE.BoxGeometry(stripeLen * 0.72, 0.05, 0.85)),
        pbr.materials.tactileYellow
      );
      tac.position.set(0, 0.025, curbZ);
      cwGroup.add(tac);
    }

    group.add(cwGroup);

    const midOff = (firstOff + lastOff) * 0.5;
    const [cx, cz] = toWorldXZ(axis === 'Z' ? armX : midOff, axis === 'Z' ? midOff : armZ);
    const [ax, az] = toWorldXZ(axis === 'Z' ? armX : firstOff - 0.8, axis === 'Z' ? firstOff - 0.8 : armZ);
    const [bx, bz] = toWorldXZ(axis === 'Z' ? armX : lastOff + 0.8, axis === 'Z' ? lastOff + 0.8 : armZ);
    crosswalkZones.push({
      signal: sig,
      isAxisA: axis === 'X',
      cx,
      cz,
      halfSpan: Math.max(8, (lastOff - firstOff) * 0.5 + 2.5),
      ax,
      az,
      bx,
      bz,
    });
    return true;
  }

  if (drawFourWay) {
    const arms = [
      { x: r, z: 0, rot: 0, axis: 'Z', dirSign: 1 },
      { x: -r, z: 0, rot: 0, axis: 'Z', dirSign: -1 },
      { x: 0, z: r, rot: Math.PI / 2, axis: 'X', dirSign: 1 },
      { x: 0, z: -r, rot: Math.PI / 2, axis: 'X', dirSign: -1 },
    ];
    for (const arm of arms) {
      tryBuildAsphaltCrosswalkArm(arm.x, arm.z, arm.rot, arm.axis, arm.dirSign);
    }
  } else {
    if (!tryBuildAsphaltCrosswalkArm(0, 0, 0, 'Z', 1)) {
      tryBuildAsphaltCrosswalkArm(0, 0, Math.PI / 2, 'X', 1);
    }
  }

  // Full 4-Corner Cantilevered Vehicle Traffic Signals on Major 4-way Crossroads, 2-Corner on secondary crossings (cuts 1,200+ draw calls!)
  const lampsA = { red: [], yellow: [], green: [], pedRed: [], pedGreen: [] };
  const lampsB = { red: [], yellow: [], green: [], pedRed: [], pedGreen: [] };

  const corners = drawFourWay
    ? [
        { x: r + 2.2, z: -(r + 2.2), armRot: 0, bucket: lampsA },
        { x: -(r + 2.2), z: r + 2.2, armRot: Math.PI, bucket: lampsA },
        { x: r + 2.2, z: r + 2.2, armRot: -Math.PI / 2, bucket: lampsB },
        { x: -(r + 2.2), z: -(r + 2.2), armRot: Math.PI / 2, bucket: lampsB },
      ]
    : [
        { x: r + 1.8, z: -(r + 1.8), armRot: 0, bucket: lampsA },
        { x: -(r + 1.8), z: r + 1.8, armRot: Math.PI, bucket: lampsB },
      ];

  for (const c of corners) {
    const poleGroup = new THREE.Group();
    poleGroup.position.set(c.x, 0, c.z);
    poleGroup.rotation.y = c.armRot;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 6.4, 8), poleMat);
    pole.position.y = 3.2;
    poleGroup.add(pole);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6), poleMat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, 6.0, 3.0);
    poleGroup.add(arm);

    const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.58, 1.85), housingMat);
    headBox.position.set(0.24, 5.78, 4.6);
    poleGroup.add(headBox);

    const makeLamp = (zOff) => {
      const mat = new THREE.MeshBasicMaterial({ color: 0x222222 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), mat);
      bulb.position.set(0.52, 5.78, 4.6 + zOff);
      poleGroup.add(bulb);
      return mat;
    };

    c.bucket.red.push(makeLamp(-0.56));
    c.bucket.yellow.push(makeLamp(0));
    c.bucket.green.push(makeLamp(0.56));

    const pedBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.82, 0.38), housingMat);
    pedBox.position.set(0, 2.7, 0.26);
    poleGroup.add(pedBox);

    const pedR = new THREE.MeshBasicMaterial({ color: 0x331111 });
    const pedG = new THREE.MeshBasicMaterial({ color: 0x113311 });
    const prMesh = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), pedR);
    prMesh.position.set(0.18, 2.88, 0.26);
    const pgMesh = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), pedG);
    pgMesh.position.set(0.18, 2.52, 0.26);
    poleGroup.add(prMesh, pgMesh);
    c.bucket.pedRed.push(pedR);
    c.bucket.pedGreen.push(pedG);

    group.add(poleGroup);
  }

  function applyBucket(bucket, vehState, pedState) {
    const rCol = vehState === 'RED' ? 0xff2a2a : 0x2a1111;
    const yCol = vehState === 'YELLOW' ? 0xffbe0b : 0x2a220c;
    const gCol = vehState === 'GREEN' ? 0x00f57a : 0x0d291a;
    for (const m of bucket.red) m.color.setHex(rCol);
    for (const m of bucket.yellow) m.color.setHex(yCol);
    for (const m of bucket.green) m.color.setHex(gCol);

    const prCol = pedState === 'RED' ? 0xff2a2a : 0x261010;
    const pgCol = pedState === 'GREEN' ? 0x00f59b : 0x0d261b;
    for (const m of bucket.pedRed) m.color.setHex(prCol);
    for (const m of bucket.pedGreen) m.color.setHex(pgCol);
  }

  function updateLights(state) {
    applyBucket(lampsA, state.axisA, state.pedA);
    applyBucket(lampsB, state.axisB, state.pedB);
    // Sync Smart Ground LED Crosswalk Strips live with pedestrian signal (Green when GO, Red when STOP!)
    const aGreen = state.pedA === 'GREEN';
    robotLaneMatA.color.setHex(aGreen ? 0x22c55e : 0xff3b4e);
    robotLaneMatA.emissive.setHex(aGreen ? 0x10b981 : 0xdc2626);
    const bGreen = state.pedB === 'GREEN';
    robotLaneMatB.color.setHex(bGreen ? 0x22c55e : 0xff3b4e);
    robotLaneMatB.emissive.setHex(bGreen ? 0x10b981 : 0xdc2626);
  }

  return { signal: sig, group, updateLights };
}

/**
 * Places clean straight perpendicular crosswalks (일자 횡단보도) randomly every 2, 3, or 4 city blocks
 * (~170m, 255m, 340m) along Gangnam's major boulevards and avenues, complete with green robot lane,
 * stop lines, yellow tactile curb pads, pedestrian poles, and crossing pedestrians!
 */
function buildMidblockStraightCrosswalks3D(
  worldGroup,
  boulevards,
  avenues,
  roadGraph,
  isCarAsphalt,
  pbr,
  whiteLineMat,
  crosswalkZones
) {
  // Dynamic Smart-City Ground LED Strip Materials (Axis A & Axis B switch live between Emerald Green & Signal Red!)
  const robotLaneMatA = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x10b981,
    emissiveIntensity: 0.45,
    roughness: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -9,
    polygonOffsetUnits: -9,
  });
  const robotLaneMatB = robotLaneMatA.clone();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x34383e, roughness: 0.45, metalness: 0.65 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.55 });
  const midblockVisuals = [];
  const axisCos = Math.cos(roadGraph.GANGNAM_AXIS_RAD);
  const axisSin = Math.sin(roadGraph.GANGNAM_AXIS_RAD);

  // Deterministic PRNG for consistent 2 / 3 / 4 block spacing
  let seed = 48271;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const nextBlockSpacing = () => (2 + Math.floor(rand() * 3)) * 82; // 2블록(164m), 3블록(246m), 4블록(328m) 랜덤!

  const placedCenters = [];
  const majorSignals = roadGraph.signals.slice(0, 12);
  const allMajorLines = [...boulevards, ...avenues];

  for (const pts of allMajorLines) {
    if (pts.length < 2) continue;
    let distSinceLast = rand() * 80;
    let targetSpacing = nextBlockSpacing();

    for (let i = 1; i < pts.length; i++) {
      const x0 = pts[i - 1][0];
      const z0 = pts[i - 1][1];
      const x1 = pts[i][0];
      const z1 = pts[i][1];
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      if (segLen < 8) continue;

      const ux = (x1 - x0) / segLen;
      const uz = (z1 - z0) / segLen;
      const px = -uz; // Perpendicular across road width
      const pz = ux;

      let walked = 0;
      while (distSinceLast + (segLen - walked) >= targetSpacing) {
        const stepInSeg = targetSpacing - distSinceLast;
        walked += stepInSeg;
        distSinceLast = 0;
        targetSpacing = nextBlockSpacing();

        const mx = x0 + ux * walked;
        const mz = z0 + uz * walked;

        // Keep clear of the 12 major subway 4-way intersections & other mid-block crosswalks
        if (Math.abs(mx) > 2050 || Math.abs(mz) > 1300) continue;
        if (majorSignals.some((s) => Math.hypot(s.x - mx, s.z - mz) < 62)) continue;
        if (placedCenters.some((c) => Math.hypot(c.x - mx, c.z - mz) < 115)) continue;

        // Sweep straight across the big road perpendicular to traffic, keeping only real asphalt slots
        const stripePitch = 1.45;
        const validSlots = [];
        for (let off = -28; off <= 28; off += stripePitch) {
          const wx = mx + px * off;
          const wz = mz + pz * off;
          if (isCarAsphalt(wx, wz)) {
            validSlots.push(off);
          }
        }
        if (validSlots.length < 6) continue;

        // Verify clean curb-to-curb endpoints (not running along an intersecting road!)
        const firstOff = validSlots[0];
        const lastOff = validSlots[validSlots.length - 1];
        if (
          isCarAsphalt(mx + px * (firstOff - 3.5), mz + pz * (firstOff - 3.5)) ||
          isCarAsphalt(mx + px * (lastOff + 3.5), mz + pz * (lastOff + 3.5))
        ) {
          continue;
        }

        placedCenters.push({ x: mx, z: mz });

        // Build clean straight crosswalk group oriented along road tangent
        const cwGroup = new THREE.Group();
        cwGroup.position.set(mx, 0.36, mz);
        cwGroup.rotation.y = Math.atan2(ux, uz); // Local +Z = road direction, Local +X = across road width

        const stripeLen = 4.4;
        for (const off of validSlots) {
          // Since local +X = (uz, -ux) = -p, map `off` along -localX so world position matches (mx + px*off, mz + pz*off)
          const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.7, stripeLen), whiteLineMat);
          stripe.rotation.x = -Math.PI / 2;
          stripe.position.set(-off, 0, 0);
          stripe.renderOrder = 9;
          cwGroup.add(stripe);
        }

        // Parallel green robot/bike crossing strip + white stop lines per carriageway span
        const spans = [];
        let sStart = validSlots[0];
        let prev = validSlots[0];
        for (let k = 1; k < validSlots.length; k++) {
          if (validSlots[k] - prev > stripePitch * 1.6) {
            spans.push([sStart, prev]);
            sStart = validSlots[k];
          }
          prev = validSlots[k];
        }
        spans.push([sStart, prev]);

        // Dedicated live-switching Ground LED Strip material for this mid-block crosswalk
        const localStripMat = new THREE.MeshStandardMaterial({
          color: 0x22c55e,
          emissive: 0x10b981,
          emissiveIntensity: 0.45,
          roughness: 0.55,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -9,
          polygonOffsetUnits: -9,
        });

        for (const [s0, s1] of spans) {
          const spanLen = s1 - s0 + 0.8;
          if (spanLen < 4.0) continue;
          const spanMid = (s0 + s1) * 0.5;

          const greenStrip = new THREE.Mesh(new THREE.PlaneGeometry(spanLen, 1.5), localStripMat);
          greenStrip.rotation.x = -Math.PI / 2;
          greenStrip.position.set(-spanMid, 0, stripeLen * 0.5 + 0.95);
          greenStrip.renderOrder = 9;
          cwGroup.add(greenStrip);

          for (const side of [-1, 1]) {
            const stop = new THREE.Mesh(new THREE.PlaneGeometry(spanLen * 0.92, 0.55), whiteLineMat);
            stop.rotation.x = -Math.PI / 2;
            stop.position.set(-spanMid, 0, side * (stripeLen * 0.5 + (side > 0 ? 2.5 : 1.3)));
            stop.renderOrder = 9;
            cwGroup.add(stop);
          }
        }

        // Find controlling signal controller for live Vehicle + Pedestrian traffic lights
        let nearestSig = roadGraph.signals[0];
        let bestD = Infinity;
        for (const s of roadGraph.signals) {
          const d = Math.hypot(s.x - mx, s.z - mz);
          if (d < bestD) {
            bestD = d;
            nearestSig = s;
          }
        }
        const roadIsAxisA = Math.abs(ux * axisCos + uz * axisSin) >= 0.707;

        // Yellow tactile waiting pads & FULL Overhead Cantilevered 3-Color Vehicle Traffic Signals (🔴🟡🟢) on BOTH sides of the road!
        const vehReds = [];
        const vehYellows = [];
        const vehGreens = [];
        const pedReds = [];
        const pedGreens = [];

        [
          { curbOff: firstOff - 1.3, zSide: -stripeLen * 0.65, armDir: 1 },
          { curbOff: lastOff + 1.3, zSide: stripeLen * 0.65, armDir: -1 },
        ].forEach((sideCfg) => {
          const tac = new THREE.Mesh(
            ensureAOUVs(new THREE.BoxGeometry(0.85, 0.05, stripeLen * 0.72)),
            pbr.materials.tactileYellow
          );
          tac.position.set(-sideCfg.curbOff, 0.025, 0);
          cwGroup.add(tac);

          const pGroup = new THREE.Group();
          pGroup.position.set(-sideCfg.curbOff, 0, sideCfg.zSide);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 6.2, 10), poleMat);
          pole.position.y = 3.1;
          pole.castShadow = true;
          pGroup.add(pole);

          // Cantilever arm extending over the car lanes
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 5.2, 8), poleMat);
          arm.rotation.z = Math.PI / 2;
          arm.position.set(sideCfg.armDir * 2.5, 5.85, 0);
          pGroup.add(arm);

          const headBox = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.54, 0.56), housingMat);
          headBox.position.set(sideCfg.armDir * 3.8, 5.65, 0);
          pGroup.add(headBox);

          const addBulb = (xRel) => {
            const mat = new THREE.MeshBasicMaterial({ color: 0x222222 });
            const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), mat);
            b1.position.set(sideCfg.armDir * 3.8 + xRel, 5.65, 0.3);
            const b2 = b1.clone();
            b2.position.z = -0.3;
            pGroup.add(b1, b2);
            return mat;
          };
          vehReds.push(addBulb(-0.52));
          vehYellows.push(addBulb(0));
          vehGreens.push(addBulb(0.52));

          const pr = new THREE.MeshBasicMaterial({ color: 0x221111 });
          const pg = new THREE.MeshBasicMaterial({ color: 0x112211 });
          const pedBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.76, 0.36), housingMat);
          pedBox.position.set(sideCfg.armDir * 0.25, 2.6, 0);
          const prM = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), pr);
          prM.position.set(sideCfg.armDir * 0.44, 2.78, 0);
          const pgM = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), pg);
          pgM.position.set(sideCfg.armDir * 0.44, 2.42, 0);
          pGroup.add(pedBox, prM, pgM);
          pedReds.push(pr);
          pedGreens.push(pg);

          cwGroup.add(pGroup);
        });

        worldGroup.add(cwGroup);

        midblockVisuals.push({
          signal: nearestSig,
          updateLights(st) {
            const vState = roadIsAxisA ? st.axisA : st.axisB;
            const pState = roadIsAxisA ? (st.axisB === 'GREEN' ? 'GREEN' : 'RED') : (st.axisA === 'GREEN' ? 'GREEN' : 'RED');
            for (const m of vehReds) m.color.setHex(vState === 'RED' ? 0xff2a2a : 0x2a1111);
            for (const m of vehYellows) m.color.setHex(vState === 'YELLOW' ? 0xffbe0b : 0x2a220c);
            for (const m of vehGreens) m.color.setHex(vState === 'GREEN' ? 0x00f57a : 0x0d291a);
            for (const m of pedReds) m.color.setHex(pState === 'RED' ? 0xff2a2a : 0x261010);
            for (const m of pedGreens) m.color.setHex(pState === 'GREEN' ? 0x00f59b : 0x0d261b);
            // Sync Ground LED Strip live with pedestrian signal!
            const isGo = pState === 'GREEN';
            localStripMat.color.setHex(isGo ? 0x22c55e : 0xff3b4e);
            localStripMat.emissive.setHex(isGo ? 0x10b981 : 0xdc2626);
          },
        });

        const midOff = (firstOff + lastOff) * 0.5;
        crosswalkZones.push({
          signal: nearestSig,
          isAxisA: !roadIsAxisA,
          cx: mx + px * midOff,
          cz: mz + pz * midOff,
          halfSpan: Math.max(8, (lastOff - firstOff) * 0.5 + 2.5),
          ax: mx + px * (firstOff - 0.8),
          az: mz + pz * (firstOff - 0.8),
          bx: mx + px * (lastOff + 0.8),
          bz: mz + pz * (lastOff + 0.8),
        });
      }
      distSinceLast += segLen - walked;
    }
  }
  return midblockVisuals;
}

/**
 * Populates empty street corners along Gangnam's white neighborhood block paths with 70+ diverse 3D shops,
 * cafes, bakeries, convenience stores, flower shops, pharmacies, and restaurants!
 */
function buildNeighborhoodStores3D(worldGroup, mapData, occupancy, roadGraph, pbr) {
  const shopCatalog = [
    { name: '☕ 로컬 로스터리', sub: 'SPECIALTY COFFEE', color: '#1b513b', awning: 0x267354 },
    { name: '🏪 GS25 편의점', sub: '24H CONVENIENCE', color: '#0c4a6e', awning: 0x0284c7 },
    { name: '🥖 아티장 베이커리', sub: 'FRESH BREAD', color: '#5c3a21', awning: 0x9c6238 },
    { name: '🍜 하카타 라멘', sub: 'JAPANESE RAMEN', color: '#5e1f1f', awning: 0xa63232 },
    { name: '🌸 블룸 플라워샵', sub: 'FLOWER BOUTIQUE', color: '#6b294c', awning: 0xb84883 },
    { name: '💊 강남 온누리약국', sub: 'PHARMACY', color: '#14532d', awning: 0x16a34a },
    { name: '🍕 화덕피자 키친', sub: 'WOOD-FIRED PIZZA', color: '#7c2d12', awning: 0xc2410c },
    { name: '🧋 브라운슈가 티', sub: 'MILK TEA BAR', color: '#3b2459', awning: 0x6d42a3 },
    { name: '🍣 스시 다이닝', sub: 'SUSHI & ROLL', color: '#1e293b', awning: 0x334155 },
    { name: '📚 북카페 라운지', sub: 'BOOKS & COFFEE', color: '#3f3f46', awning: 0x71717a },
    { name: '🍗 크런치 치킨펍', sub: 'CRAFT BEER & CHICKEN', color: '#713f12', awning: 0xca8a04 },
    { name: '🍰 젤라또 디저트', sub: 'ITALIAN GELATO', color: '#701a75', awning: 0xc026d3 },
  ];

  // Build reusable textures once per catalog brand (super fast startup!)
  const brandMats = shopCatalog.map((b) => ({
    ...b,
    signMat: new THREE.MeshStandardMaterial({
      map: makeSignTexture(b.color, '#e2e8f0', b.name, b.sub),
      roughness: 0.45,
    }),
    awningMat: new THREE.MeshStandardMaterial({ color: b.awning, roughness: 0.8 }),
  }));

  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.65 });
  const warmGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffd599,
    emissive: 0xffa94d,
    emissiveIntensity: 0.72,
    roughness: 0.18,
  });

  const placed = [];
  const baseAngle = -roadGraph.GANGNAM_AXIS_RAD;
  const localNodes = roadGraph.nodeList.filter(
    (n) =>
      n.adj.length >= 2 &&
      (n.kinds.has('local') || n.kinds.has('street')) &&
      !n.kinds.has('boulevard') &&
      Math.abs(n.x) < 2050 &&
      Math.abs(n.z) < 1280
  );

  // Sample evenly across Gangnam's neighborhood blocks & place cozy 3D shops on empty corners!
  for (let i = 0; i < localNodes.length && placed.length < 75; i += 7) {
    const nd = localNodes[i];
    // Try 4 corner offsets around this white-street node
    for (let c = 0; c < 4; c++) {
      const ang = baseAngle + (c * Math.PI) / 2 + Math.PI / 4;
      const sx = nd.x + Math.cos(ang) * 11.5;
      const sz = nd.z + Math.sin(ang) * 11.5;
      if (!occupancy.isAreaFree(sx, sz, 7.2)) continue;
      if (placed.some((p) => (p.x - sx) * (p.x - sx) + (p.z - sz) * (p.z - sz) < 2800)) continue;

      occupancy.markCircle(sx, sz, 9.5, 2);
      const brand = brandMats[placed.length % brandMats.length];

      const g = new THREE.Group();
      g.position.set(sx, 0.08, sz);
      g.rotation.y = Math.atan2(nd.x - sx, nd.z - sz);

      // Cozy 2-story neighborhood shop volume
      const body = new THREE.Mesh(ensureAOUVs(new THREE.BoxGeometry(8.6, 5.4, 7.4)), pbr.materials.stoneBuilding);
      body.position.y = 2.7;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.35, 7.8), trimMat);
      roof.position.y = 5.5;
      g.add(roof);

      const win = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.5, 0.2), warmGlassMat);
      win.position.set(0, 1.45, 3.68);
      g.add(win);

      const sign = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.35, 0.28), [
        trimMat, trimMat, trimMat, trimMat, brand.signMat, trimMat,
      ]);
      sign.position.set(0, 4.15, 3.74);
      g.add(sign);

      const awning = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.16, 1.65), brand.awningMat);
      awning.position.set(0, 2.95, 4.35);
      awning.rotation.x = 0.28;
      awning.castShadow = true;
      g.add(awning);

      worldGroup.add(g);
      placed.push({ x: sx, z: sz });
      break;
    }
  }
}

/**
 * Adds Image 1 Hero Streetscape Details around Gangnam Station NE Corner:
 * Cherry Blossom Trees (벚꽃), Golden-Green Ginkgo Trees (은행나무), Sidewalk Guardrails, Streetlights, and Backdrop Retail Office Towers!
 */
function buildGangnamStationHeroCornerProps(worldGroup, axisRad, pbr, occupancy) {
  const cornerGroup = new THREE.Group();
  worldGroup.add(cornerGroup);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x543d2b, roughness: 0.9 });
  const cherryMat = new THREE.MeshStandardMaterial({ color: 0xf4c2d7, roughness: 0.82 });
  const cherryHighlightMat = new THREE.MeshStandardMaterial({ color: 0xfce1ec, roughness: 0.78 });
  const ginkgoMat = new THREE.MeshStandardMaterial({ color: 0x8ea832, roughness: 0.82 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.4, metalness: 0.7 });

  function addDetailedTree(tx, tz, isCherry = true, scale = 1.0) {
    const tg = new THREE.Group();
    tg.position.set(tx, 0.1, tz);

    // Tree Grate on Sidewalk
    const grate = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.08, 1.7),
      new THREE.MeshStandardMaterial({ color: 0x3f3a34, roughness: 0.9 })
    );
    tg.add(grate);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.24 * scale, 2.8 * scale, 8), trunkMat);
    trunk.position.y = 1.4 * scale;
    trunk.castShadow = true;
    tg.add(trunk);

    const mat1 = isCherry ? cherryMat : ginkgoMat;
    const mat2 = isCherry ? cherryHighlightMat : ginkgoMat;
    const puffs = [
      [0, 3.3, 0, 1.65],
      [0.85, 2.95, 0.55, 1.15],
      [-0.85, 3.0, -0.45, 1.2],
      [0.35, 3.85, -0.55, 1.1],
      [-0.45, 3.65, 0.75, 1.05],
    ];
    puffs.forEach(([px, py, pz, pr], idx) => {
      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(pr * scale, 1),
        idx % 2 === 0 ? mat1 : mat2
      );
      crown.position.set(px * scale, py * scale, pz * scale);
      crown.castShadow = true;
      tg.add(crown);
    });
    cornerGroup.add(tg);
  }

  // Place Cherry Blossom & Ginkgo Street Trees framing 강남 브루 카페 & 강남역 11번출구 (just like Image 1!)
  const heroTrees = [
    [-848.5, 641.0, false, 1.05], // Ginkgo near curb
    [-843.0, 629.5, true, 1.15],  // Pink Cherry Blossom along Gangnam-daero curb
    [-830.5, 634.0, true, 1.12],  // Pink Cherry Blossom behind cafe plaza
    [-855.5, 626.0, true, 1.08],  // Pink Cherry Blossom west side
    [-824.0, 648.0, false, 1.1],  // Ginkgo along Teheran-ro curb
    [-812.0, 643.5, true, 1.1],
  ];
  for (const [tx, tz, isCherry, sc] of heroTrees) {
    if (occupancy.isAreaFree(tx, tz, 2.2)) {
      addDetailedTree(tx, tz, isCherry, sc);
    }
  }

  // (Corner guardrails removed so pedestrian walkways and crosswalk approaches are 100% obstacle-free!)

  // Tall Multi-Story Gangnam Commercial Office Backdrop Buildings behind 강남 브루 카페 — nudged strictly inside road-free block interior!
  const backdropPositions = [
    { x: -820, z: 608, w: 20, h: 32, d: 16, name: 'GT TOWER EAST' },
    { x: -848, z: 598, w: 18, h: 28, d: 15, name: 'GANGNAM SQUARE' },
  ];
  for (const bp of backdropPositions) {
    const reqRad = Math.hypot(bp.w, bp.d) * 0.52 + 2.0;
    let bx = bp.x;
    let bz = bp.z;
    if (!occupancy.isAreaFree(bx, bz, reqRad)) {
      let placed = false;
      for (let r = 5; r <= 85 && !placed; r += 4) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
          const tx = bp.x + Math.cos(a) * r;
          const tz = bp.z + Math.sin(a) * r;
          if (occupancy.isAreaFree(tx, tz, reqRad)) {
            bx = tx;
            bz = tz;
            placed = true;
            break;
          }
        }
      }
      if (!placed) continue;
    }
    occupancy.markCircle(bx, bz, reqRad, 2);
    const bGeo = ensureAOUVs(new THREE.BoxGeometry(bp.w, bp.h, bp.d));
    const bUv = bGeo.attributes.uv;
    for (let i = 0; i < bUv.count; i++) {
      bUv.setXY(i, bUv.getX(i) * 3, bUv.getY(i) * 5);
    }
    const tower = new THREE.Mesh(bGeo, pbr.materials.glassTower);
    tower.position.set(bx, bp.h / 2, bz);
    tower.rotation.y = -axisRad;
    tower.castShadow = true;
    tower.receiveShadow = true;
    cornerGroup.add(tower);
  }
}

/**
 * Populates all real city blocks across the 4.6km x 3.0km Gangnam map with 3D Towers,
 * Mid-rise Commercial/Residential Buildings, and Street/Park Trees using ultra-fast InstancedMeshes!
 */
function buildCityBuildingsAndTreesInstanced(worldGroup, mapW, mapH, occupancy, roadGraph, pbr) {
  const glassTowers = [];
  const stoneMidrises = [];
  const treesPink = [];
  const treesGreen = [];

  // Deterministic PRNG for consistent Gangnam urban layout
  let seed = 20270102;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const halfW = mapW * 0.485;
  const halfH = mapH * 0.485;
  const step = 30;
  const baseAngle = -roadGraph.GANGNAM_AXIS_RAD;

  // Check proximity to major boulevards (Teheran-ro, Gangnam-daero, Bongeunsa-ro, Yeongdong-daero) for high-rise skyline!
  for (let z = -halfH; z <= halfH; z += step) {
    for (let x = -halfW; x <= halfW; x += step) {
      const jx = x + (rand() - 0.5) * 12;
      const jz = z + (rand() - 0.5) * 12;

      // Distance to Teheran-ro corridor or Gangnam-daero corridor
      const nearGangnamDaero = Math.abs((jx + 1150) * 0.93 + (jz - 20) * 0.36) < 160;
      const nearTeheranRo = Math.abs((jx + 50) * -0.366 + (jz - 360) * 0.93) < 165;
      const nearCoex = Math.hypot(jx - 1950, jz + 880) < 340;
      const isHighRiseZone = nearGangnamDaero || nearTeheranRo || nearCoex;
      const wantTower = isHighRiseZone && rand() < 0.62;

      const w = wantTower ? 15 + rand() * 9 : 11 + rand() * 8;
      const d = wantTower ? 14 + rand() * 8 : 10 + rand() * 7;
      // Full diagonal half-radius check guarantees NO building corner ever pokes onto any white street or car road!
      const diagRadius = Math.hypot(w, d) * 0.52 + 1.6;

      if (occupancy.isAreaFree(jx, jz, diagRadius)) {
        occupancy.markCircle(jx, jz, diagRadius * 0.9, 2);
        if (wantTower) {
          const h = 28 + Math.pow(rand(), 1.4) * 68;
          glassTowers.push({ x: jx, z: jz, w, h, d, rot: baseAngle + (Math.floor(rand() * 2) * Math.PI) / 2 });
        } else {
          const h = 9 + Math.pow(rand(), 1.6) * 24;
          stoneMidrises.push({ x: jx, z: jz, w, h, d, rot: baseAngle + (Math.floor(rand() * 2) * Math.PI) / 2 });
        }
      } else if (rand() < 0.14 && occupancy.isAreaFree(jx, jz, 3.8)) {
        // Sidewalk / plaza pocket trees (strictly clear of all roads & white paths)
        if (rand() < 0.38) {
          treesPink.push({ x: jx, z: jz, s: 0.85 + rand() * 0.45 });
        } else {
          treesGreen.push({ x: jx, z: jz, s: 0.85 + rand() * 0.5 });
        }
      }
    }
  }

  const dummy = new THREE.Object3D();
  const colorAttr = new THREE.Color();

  // Instanced High-Rise Glass Curtain-Wall Skyscrapers
  if (glassTowers.length > 0) {
    const unitBox = ensureAOUVs(new THREE.BoxGeometry(1, 1, 1));
    const uv = unitBox.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 6);
    }
    const mesh = new THREE.InstancedMesh(unitBox, pbr.materials.glassTower, glassTowers.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    glassTowers.forEach((b, i) => {
      dummy.position.set(b.x, b.h * 0.5, b.z);
      dummy.rotation.set(0, b.rot, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const tint = 0.84 + (i % 5) * 0.04;
      colorAttr.setRGB(tint * 0.94, tint * 0.98, tint * 1.05);
      mesh.setColorAt(i, colorAttr);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    worldGroup.add(mesh);
  }

  // Instanced Mid-Rise Commercial & Apartment Blocks
  if (stoneMidrises.length > 0) {
    const unitBox = ensureAOUVs(new THREE.BoxGeometry(1, 1, 1));
    const uv = unitBox.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 3);
    }
    const mesh = new THREE.InstancedMesh(unitBox, pbr.materials.stoneBuilding, stoneMidrises.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const palette = [0xd8d2c9, 0xc7c4be, 0xdfd6c7, 0xbabec4, 0xd1c7bc];
    stoneMidrises.forEach((b, i) => {
      dummy.position.set(b.x, b.h * 0.5, b.z);
      dummy.rotation.set(0, b.rot, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      colorAttr.setHex(palette[i % palette.length]);
      mesh.setColorAt(i, colorAttr);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    worldGroup.add(mesh);
  }

  // Instanced Street & Park Trees (Cherry Blossom + Ginkgo/Pine)
  const crownGeo = new THREE.DodecahedronGeometry(1.7, 1);
  if (treesPink.length > 0) {
    const pinkMesh = new THREE.InstancedMesh(
      crownGeo,
      new THREE.MeshStandardMaterial({ color: 0xf4c4d8, roughness: 0.85 }),
      treesPink.length
    );
    treesPink.forEach((t, i) => {
      dummy.position.set(t.x, 3.1 * t.s, t.z);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      pinkMesh.setMatrixAt(i, dummy.matrix);
    });
    worldGroup.add(pinkMesh);
  }
  if (treesGreen.length > 0) {
    const greenMesh = new THREE.InstancedMesh(
      crownGeo,
      new THREE.MeshStandardMaterial({ color: 0x6f9938, roughness: 0.86 }),
      treesGreen.length
    );
    treesGreen.forEach((t, i) => {
      dummy.position.set(t.x, 3.2 * t.s, t.z);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      greenMesh.setMatrixAt(i, dummy.matrix);
    });
    worldGroup.add(greenMesh);
  }
}

/**
 * Moving 3D Gangnam Vehicles (Orange Seoul Taxis, Sedans & Blue Buses):
 *  - Stitches full border-to-border Gangnam corridors with +480m off-map entry/exit tails so cars ONLY spawn & recycle outside the visible map!
 *  - Obeys live Red/Yellow/Green Traffic Signals and stops STRICTLY BEFORE the white stop line (NEVER parked on top of a crosswalk!)
 */
function createTrafficVehiclesSystem(worldGroup, mapData, roadGraph, crosswalkZones = []) {
  const majorWays = mapData.roads.filter(
    (r) => (r.kind === 'boulevard' || r.kind === 'avenue') && r.pts.length >= 2
  );

  // Stitch fragmented OSM road ways into full border-to-border corridors across Gangnam!
  const outMap = new Map();
  for (const w of majorWays) {
    const u = w.nids[0];
    const v = w.nids[w.nids.length - 1];
    if (!outMap.has(u)) outMap.set(u, []);
    outMap.get(u).push({ pts: w.pts, end: v });
    if (!w.oneway) {
      if (!outMap.has(v)) outMap.set(v, []);
      outMap.get(v).push({ pts: [...w.pts].reverse(), end: u });
    }
  }

  const corridors = [];
  for (const [startId, edges] of outMap.entries()) {
    for (const first of edges) {
      const p0 = first.pts[0];
      if (Math.abs(p0[0]) < 1950 && Math.abs(p0[1]) < 1220) continue;
      const pts = [...first.pts];
      const visited = new Set([startId, first.end]);
      let cur = first.end;
      for (let step = 0; step < 85; step++) {
        const lastP = pts[pts.length - 1];
        const prevP = pts[pts.length - 2];
        const ux = lastP[0] - prevP[0];
        const uz = lastP[1] - prevP[1];
        const ul = Math.hypot(ux, uz) || 1;
        const cands = (outMap.get(cur) || []).filter((e) => !visited.has(e.end));
        if (cands.length === 0) break;
        let best = null;
        let bestDot = 0.45;
        for (const c of cands) {
          const np = c.pts[1];
          const dx = np[0] - lastP[0];
          const dz = np[1] - lastP[1];
          const dl = Math.hypot(dx, dz) || 1;
          const dot = (ux * dx + uz * dz) / (ul * dl);
          if (dot > bestDot) {
            bestDot = dot;
            best = c;
          }
        }
        if (!best) break;
        for (let k = 1; k < best.pts.length; k++) pts.push(best.pts[k]);
        visited.add(best.end);
        cur = best.end;
      }
      const endP = pts[pts.length - 1];
      let len = 0;
      for (let k = 1; k < pts.length; k++) {
        len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      }
      if (len > 1800 && (Math.abs(endP[0]) > 1950 || Math.abs(endP[1]) > 1220)) {
        const sDx = pts[0][0] - pts[1][0];
        const sDz = pts[0][1] - pts[1][1];
        const sL = Math.hypot(sDx, sDz) || 1;
        const prePt = [pts[0][0] + (sDx / sL) * 480, pts[0][1] + (sDz / sL) * 480];

        const n = pts.length;
        const eDx = pts[n - 1][0] - pts[n - 2][0];
        const eDz = pts[n - 1][1] - pts[n - 2][1];
        const eL = Math.hypot(eDx, eDz) || 1;
        const postPt = [pts[n - 1][0] + (eDx / eL) * 480, pts[n - 1][1] + (eDz / eL) * 480];

        corridors.push([prePt, ...pts, postPt]);
      }
    }
  }

  const fallbackRoutes = corridors.length > 0 ? corridors : majorWays.map((w) => w.pts);

  const vehicles = [];
  const vehGroup = new THREE.Group();
  worldGroup.add(vehGroup);

  const carTypes = [
    { kind: 'taxi', color: 0xf08c2e, w: 1.85, h: 1.35, l: 4.3, speed: 15.0 },
    { kind: 'sedan_silver', color: 0xd0d5dd, w: 1.88, h: 1.32, l: 4.4, speed: 16.0 },
    { kind: 'sedan_dark', color: 0x333842, w: 1.9, h: 1.36, l: 4.5, speed: 15.5 },
    { kind: 'sedan_white', color: 0xf4f5f7, w: 1.86, h: 1.34, l: 4.35, speed: 15.2 },
    { kind: 'bus', color: 0x2563eb, w: 2.45, h: 2.95, l: 9.2, speed: 12.0 },
  ];

  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.5 });
  const taxiSignMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    emissive: 0xff9f1c,
    emissiveIntensity: 0.7,
  });

  const totalCars = 68;
  for (let i = 0; i < totalCars; i++) {
    const pts = fallbackRoutes[i % fallbackRoutes.length];
    const ct = carTypes[i % carTypes.length];

    const carRoot = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: ct.color, roughness: 0.32, metalness: 0.35 });
    const lower = new THREE.Mesh(new THREE.BoxGeometry(ct.w, ct.h * 0.55, ct.l), bodyMat);
    lower.position.y = ct.h * 0.35;
    lower.castShadow = true;
    carRoot.add(lower);

    if (ct.kind === 'bus') {
      const upper = new THREE.Mesh(new THREE.BoxGeometry(ct.w * 0.96, ct.h * 0.48, ct.l * 0.96), glassMat);
      upper.position.y = ct.h * 0.8;
      carRoot.add(upper);
    } else {
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(ct.w * 0.84, ct.h * 0.46, ct.l * 0.52), glassMat);
      cabin.position.set(0, ct.h * 0.8, -0.15);
      carRoot.add(cabin);
      if (ct.kind === 'taxi') {
        const topper = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.28), taxiSignMat);
        topper.position.set(0, ct.h * 1.08, -0.1);
        carRoot.add(topper);
      }
    }

    vehGroup.add(carRoot);

    // Pre-populate vehicles evenly along the 49 border-to-border corridors (skipping crosswalk zones!)
    // so buses & taxis are IMMEDIATELY visible around Gangnam Station, Teheran-ro & all boulevards from frame 1,
    // while ALL subsequent respawns happen strictly on the +480m invisible off-map entry tails!
    let initSeg = 0;
    let initT = (i % 10) * 0.09;
    if (pts.length > 5) {
      const candSeg = 1 + Math.floor(((i * 0.6180339) % 1) * (pts.length - 3));
      const tx = pts[candSeg][0];
      const tz = pts[candSeg][1];
      const onCrosswalk = crosswalkZones.some((cw) => Math.hypot(cw.cx - tx, cw.cz - tz) < 18);
      if (!onCrosswalk) {
        initSeg = candSeg;
        initT = 0.2;
      }
    }
    const sx = pts[initSeg][0];
    const sz = pts[initSeg][1];
    carRoot.position.set(sx, 0.3, sz);
    carRoot.visible = Math.abs(sx) < 2350 && Math.abs(sz) < 1520;

    vehicles.push({
      mesh: carRoot,
      kind: ct.kind,
      radius: ct.kind === 'bus' ? 5.6 : 3.2,
      x: sx,
      z: sz,
      ux: 0,
      uz: 1,
      pts,
      segIdx: initSeg,
      t: initT,
      laneOffset: i % 2 === 0 ? 1.8 : 4.4,
      maxSpeed: ct.speed,
      curSpeed: ct.speed,
    });
  }

  const axisCos = Math.cos(roadGraph.GANGNAM_AXIS_RAD);
  const axisSin = Math.sin(roadGraph.GANGNAM_AXIS_RAD);

  function update(dt, simTime, robotsList = [], pedestriansList = []) {
    for (let vi = 0; vi < vehicles.length; vi++) {
      const v = vehicles[vi];
      const p0 = v.pts[v.segIdx];
      const p1 = v.pts[v.segIdx + 1];
      const dx = p1[0] - p0[0];
      const dz = p1[1] - p0[1];
      const segLen = Math.hypot(dx, dz) || 1;
      const ux = dx / segLen;
      const uz = dz / segLen;
      v.ux = ux;
      v.uz = uz;

      let mustStop = false;
      let insideCrosswalk = false;
      const frontHalf = v.radius;

      // 1) Check every Crosswalk Zone:
      //    - NEVER stop on top of a crosswalk (`Math.abs(fwdDist) < frontHalf + 3.8`)!
      //    - Stop STRICTLY BEFORE the white stop line (`fwdDist` between `frontHalf + 3.8` and `frontHalf + 16.5`) on RED/YELLOW!
      for (let ci = 0; ci < crosswalkZones.length; ci++) {
        const cw = crosswalkZones[ci];
        const relX = cw.cx - v.x;
        const relZ = cw.cz - v.z;
        const fwdDist = relX * ux + relZ * uz;
        if (fwdDist < -8 || fwdDist > frontHalf + 17) continue;
        const latDist = Math.abs(-relX * uz + relZ * ux);
        if (latDist > (cw.halfSpan || 14) + 3.0) continue;

        if (Math.abs(fwdDist) < frontHalf + 3.8) {
          insideCrosswalk = true;
        } else if (fwdDist >= frontHalf + 3.8 && fwdDist <= frontHalf + 16.5) {
          const st = roadGraph.getSignalState(cw.signal, simTime);
          const isCarAxisA = Math.abs(ux * axisCos + uz * axisSin) >= 0.707;
          const vehLight = isCarAxisA ? st.axisA : st.axisB;
          const pedLight = cw.isAxisA ? st.pedA : st.pedB;
          if (vehLight !== 'GREEN' || pedLight === 'GREEN') {
            mustStop = true;
            break;
          }
        }
      }

      // 2) Car-to-Car Queueing behind stopped vehicles (holds back BEFORE crosswalk so queue never stops on zebra stripes!)
      if (!mustStop && !insideCrosswalk) {
        for (let oi = 0; oi < vehicles.length; oi++) {
          if (oi === vi) continue;
          const o = vehicles[oi];
          const rx = o.x - v.x;
          const rz = o.z - v.z;
          const d = Math.hypot(rx, rz);
          const minGap = v.radius + o.radius + 3.2;
          if (d < minGap + 5.5 && o.ux * ux + o.uz * uz > 0.7) {
            const fwd = rx * ux + rz * uz;
            const lat = Math.abs(-rx * uz + rz * ux);
            if (fwd > 0 && lat < 2.1 && (d < minGap || o.curSpeed < v.curSpeed * 0.6)) {
              mustStop = true;
              break;
            }
          }
        }
      }

      // 3) Emergency Bumper Protection for Robots & Pedestrians
      const safeBuffer = insideCrosswalk ? 3.4 : 8.5;
      if (!mustStop && robotsList.length > 0) {
        for (let ri = 0; ri < robotsList.length; ri++) {
          const rb = robotsList[ri];
          const rx = rb.visual.root.position.x - v.x;
          const rz = rb.visual.root.position.z - v.z;
          const rDist = Math.hypot(rx, rz);
          if (rDist < frontHalf + safeBuffer && (rx * ux + rz * uz) / (rDist || 1) > 0.25) {
            mustStop = true;
            break;
          }
        }
      }
      if (!mustStop && pedestriansList.length > 0) {
        for (let pi = 0; pi < pedestriansList.length; pi++) {
          const ped = pedestriansList[pi];
          const px = ped.mesh.position.x - v.x;
          const pz = ped.mesh.position.z - v.z;
          const pDist = Math.hypot(px, pz);
          if (pDist < frontHalf + safeBuffer && (px * ux + pz * uz) / (pDist || 1) > 0.25) {
            mustStop = true;
            break;
          }
        }
      }

      if (insideCrosswalk && !mustStop) {
        v.curSpeed = Math.max(v.curSpeed, v.maxSpeed * 0.85);
      }

      const targetSpd = mustStop ? 0 : v.maxSpeed;
      v.curSpeed += (targetSpd - v.curSpeed) * Math.min(1, dt * (mustStop ? 15.0 : 5.5));

      v.t += (v.curSpeed * dt) / segLen;
      while (v.t >= 1.0) {
        v.t -= 1.0;
        v.segIdx++;
        if (v.segIdx >= v.pts.length - 1) {
          // Exited +480m beyond far map edge -> respawn strictly off-map at +480m entry tail!
          const nextRoute = fallbackRoutes[(vi + Math.floor(simTime)) % fallbackRoutes.length];
          v.pts = nextRoute;
          v.segIdx = 0;
          v.t = 0;
        }
      }

      const q0 = v.pts[v.segIdx];
      const q1 = v.pts[v.segIdx + 1];
      const qdx = q1[0] - q0[0];
      const qdz = q1[1] - q0[1];
      const ql = Math.hypot(qdx, qdz) || 1;
      const rx = -qdz / ql;
      const rz = qdx / ql;

      v.x = q0[0] + qdx * v.t + rx * v.laneOffset;
      v.z = q0[1] + qdz * v.t + rz * v.laneOffset;
      // Only visible once crossing smoothly onto the map from the outer perimeter!
      v.mesh.visible = Math.abs(v.x) < 2350 && Math.abs(v.z) < 1520;
      v.mesh.position.set(v.x, 0.30, v.z);
      v.mesh.rotation.y = Math.atan2(qdx, qdz);
    }
  }

  return { vehicles, update };
}

/**
 * 3D Thermal Bottleneck & Order Demand Heatmap Overlay (Concept ② PM Analytics View)
 */
function createHeatmap3DOverlay(worldGroup, stores, signals) {
  const group = new THREE.Group();
  group.visible = false;
  worldGroup.add(group);

  // Soft radial thermal gradient texture (Red core -> Orange -> Cyan rim)
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 35, 65, 0.88)');
  g.addColorStop(0.38, 'rgba(255, 145, 0, 0.62)');
  g.addColorStop(0.72, 'rgba(255, 225, 40, 0.28)');
  g.addColorStop(1.0, 'rgba(0, 220, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const heatTex = new THREE.CanvasTexture(canvas);

  const spots = [];

  for (const s of stores) {
    const mat = new THREE.MeshBasicMaterial({
      map: heatTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(115, 115), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(s.x, 0.45, s.z);
    group.add(mesh);
    spots.push({ mesh, mat, kind: 'store', ref: s });
  }

  for (const sig of signals) {
    const mat = new THREE.MeshBasicMaterial({
      map: heatTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(85, 85), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(sig.x, 0.42, sig.z);
    group.add(mesh);
    spots.push({ mesh, mat, kind: 'signal', ref: sig });
  }

  function update(simTime, enabled) {
    group.visible = enabled;
    if (!enabled) return;
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      const wave = 1.0 + 0.08 * Math.sin(simTime * 2.4 + i);
      if (sp.kind === 'store') {
        const load = 1.0 + sp.ref.waitingQueue.length * 0.45 + Math.min(1.2, sp.ref.orderCount * 0.12);
        sp.mesh.scale.setScalar(load * wave);
        sp.mat.opacity = Math.min(0.95, 0.45 + sp.ref.waitingQueue.length * 0.22 + sp.ref.orderCount * 0.05);
      } else {
        const load = 0.85 + Math.min(1.3, (sp.ref.waitCount || 0) * 0.14);
        sp.mesh.scale.setScalar(load * wave);
        sp.mat.opacity = Math.min(0.9, 0.35 + (sp.ref.waitCount || 0) * 0.08);
      }
    }
  }

  return { group, update };
}

/**
 * 3D Rain Streak Particle System for `🌧️ 갑작스러운 폭우` Chaos Mode
 */
function createRainParticleSystem(scene) {
  const count = 2400;
  const positions = new Float32Array(count * 6); // LineSegments: 2 vertices per raindrop streak
  const span = 180;

  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * span;
    const y = Math.random() * 75;
    const z = (Math.random() - 0.5) * span;
    const idx = i * 6;
    positions[idx] = x;
    positions[idx + 1] = y;
    positions[idx + 2] = z;
    positions[idx + 3] = x - 0.45;
    positions[idx + 4] = y - 2.6;
    positions[idx + 5] = z - 0.25;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xaaccff,
    transparent: true,
    opacity: 0.46,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.visible = false;
  lines.frustumCulled = false;
  scene.add(lines);

  function update(dt, focusPoint, isRaining) {
    lines.visible = isRaining;
    if (!isRaining) return;
    lines.position.set(focusPoint.x, 0, focusPoint.z);
    const arr = geo.attributes.position.array;
    const drop = dt * 62;
    for (let i = 0; i < count; i++) {
      const idx = i * 6;
      arr[idx + 1] -= drop;
      arr[idx + 4] -= drop;
      if (arr[idx + 4] < 0) {
        const ny = 68 + Math.random() * 12;
        arr[idx + 1] = ny;
        arr[idx + 4] = ny - 2.6;
      }
    }
    geo.attributes.position.needsUpdate = true;
  }

  return { update };
}
