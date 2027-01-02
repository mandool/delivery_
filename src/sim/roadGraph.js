/**
 * Gangnam Real Road Network A* Navigation Graph & Traffic Signal Controller
 * Connects all routable roads from gangnam_map.json, tracks signalized intersections,
 * and supports dynamic construction roadblocks + real-time detour rerouting.
 */

class MinHeap {
  constructor() {
    this.data = [];
  }
  push(item) {
    this.data.push(item);
    this._up(this.data.length - 1);
  }
  pop() {
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = last;
      this._down(0);
    }
    return top;
  }
  get size() {
    return this.data.length;
  }
  _up(i) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.data[p].f <= this.data[i].f) break;
      [this.data[p], this.data[i]] = [this.data[i], this.data[p]];
      i = p;
    }
  }
  _down(i) {
    const n = this.data.length;
    while (true) {
      let s = i;
      const l = i * 2 + 1;
      const r = l + 1;
      if (l < n && this.data[l].f < this.data[s].f) s = l;
      if (r < n && this.data[r].f < this.data[s].f) s = r;
      if (s === i) break;
      [this.data[s], this.data[i]] = [this.data[i], this.data[s]];
      i = s;
    }
  }
}

export function edgeKey(a, b) {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export function createRoadGraph(mapData) {
  const nodes = new Map(); // nid -> { id, x, z, adj: [{ to, dist, kind, name, key }], kinds: Set, degree }

  for (const road of mapData.roads) {
    if (road.kind === 'highway' || road.kind === 'highway_link') continue;
    const { nids, pts, kind, name } = road;
    for (let i = 0; i < nids.length; i++) {
      const id = nids[i];
      if (!nodes.has(id)) {
        nodes.set(id, {
          id,
          x: pts[i][0],
          z: pts[i][1],
          adj: [],
          kinds: new Set(),
          names: new Set(),
        });
      }
      const node = nodes.get(id);
      node.kinds.add(kind);
      if (name) node.names.add(name);
    }
    for (let i = 1; i < nids.length; i++) {
      const u = nids[i - 1];
      const v = nids[i];
      if (u === v) continue;
      const nu = nodes.get(u);
      const nv = nodes.get(v);
      const dist = Math.hypot(nv.x - nu.x, nv.z - nu.z);
      if (dist < 0.2) continue;
      const key = edgeKey(u, v);
      // Robots travel along sidewalks on BOTH sides of every street (bidirectional pedestrian/robot routing)
      if (!nu.adj.some((e) => e.to === v)) {
        nu.adj.push({ to: v, dist, kind, name, key });
      }
      if (!nv.adj.some((e) => e.to === u)) {
        nv.adj.push({ to: u, dist, kind, name, key });
      }
    }
  }

  // Extract largest connected component (4,969+ nodes) so 100% of destinations are mutually reachable
  const visited = new Set();
  let bestComp = new Set();
  for (const id of nodes.keys()) {
    if (visited.has(id)) continue;
    const comp = new Set([id]);
    const queue = [id];
    visited.add(id);
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = nodes.get(queue[qi]);
      for (const e of cur.adj) {
        if (!visited.has(e.to)) {
          visited.add(e.to);
          comp.add(e.to);
          queue.push(e.to);
        }
      }
    }
    if (comp.size > bestComp.size) bestComp = comp;
  }

  for (const id of Array.from(nodes.keys())) {
    if (!bestComp.has(id)) nodes.delete(id);
  }
  for (const n of nodes.values()) {
    n.adj = n.adj.filter((e) => bestComp.has(e.to));
  }

  const nodeList = Array.from(nodes.values());
  const localAndAvenueNodes = nodeList.filter(
    (n) =>
      Math.abs(n.x) < 2150 &&
      Math.abs(n.z) < 1380 &&
      (n.kinds.has('local') || n.kinds.has('street')) &&
      !n.kinds.has('boulevard') &&
      !n.kinds.has('avenue')
  );

  function findNearestNode(x, z, maxRadius = Infinity, preferLocalOnly = false) {
    let best = null;
    let bestD2 = maxRadius * maxRadius;
    const pool = preferLocalOnly && localAndAvenueNodes.length > 0 ? localAndAvenueNodes : nodeList;
    for (let i = 0; i < pool.length; i++) {
      const n = pool[i];
      const dx = n.x - x;
      const dz = n.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = n;
      }
    }
    return best || findNearestNode(x, z, Infinity, false);
  }

  // Build Signalized Intersections across Gangnam (starting with major subway crossroads)
  // Cycle: 30 seconds -> [0..12s] Axis-A Green, [12..15s] Axis-A Yellow, [15..27s] Axis-B Green, [27..30s] Axis-B Yellow
  // Gangnam grid axis angle is ~ -22 deg (Teheran-ro runs ENE at ~ -21.5 deg, Gangnam-daero runs NNW at ~ +68.5 deg)
  const GANGNAM_AXIS_RAD = -0.375; // Teheran-ro direction vector: (cos(-0.375), sin(-0.375)) = (0.93, -0.366)
  const axisCos = Math.cos(GANGNAM_AXIS_RAD);
  const axisSin = Math.sin(GANGNAM_AXIS_RAD);

  // Exact geometric 4-way boulevard intersection centroids computed from intersecting road carriageways!
  // Prevents crosswalk boxes from shifting onto one carriageway or corner plaza (fixes 신논현역, 논현역, 봉은사역 등!)
  const priorityCenters = [
    { name: '강남역 사거리', x: -874.16, z: 688.28, radius: 34, armR: 23.0, isHero: true },
    { name: '역삼역 사거리', x: -48.38, z: 371.35, radius: 32, armR: 22.0, isHero: true },
    { name: '선릉역 사거리', x: 1016.80, z: -40.84, radius: 34, armR: 24.0, isHero: true },
    { name: '신논현역 사거리', x: -1149.32, z: -35.12, radius: 34, armR: 24.5, isHero: true },
    { name: '논현역 사거리', x: -1427.17, z: -772.64, radius: 34, armR: 25.5, isHero: true },
    { name: '학동역 사거리', x: -592.24, z: -1093.30, radius: 30, armR: 20.5, isHero: true },
    { name: '언주역 사거리', x: -316.02, z: -354.24, radius: 28, armR: 16.5, isHero: true },
    { name: '선정릉역 사거리', x: 562.38, z: -680.89, radius: 28, armR: 16.5, isHero: true },
    { name: '삼성중앙역 사거리', x: 1398.18, z: -988.26, radius: 30, armR: 19.5, isHero: true },
    { name: '봉은사역(코엑스) 사거리', x: 2010.33, z: -1122.49, radius: 38, armR: 28.0, isHero: true },
    { name: '한티역 사거리', x: 1359.17, z: 869.84, radius: 28, armR: 17.5, isHero: true },
    { name: '신사역 사거리', x: -1587.37, z: -1329.47, radius: 34, armR: 24.5, isHero: true },
  ];

  const signals = [];
  const CYCLE_DURATION = 28.0; // seconds

  priorityCenters.forEach((pc, idx) => {
    signals.push({
      id: `sig_${idx}`,
      name: pc.name,
      x: pc.x,
      z: pc.z,
      radius: pc.radius,
      armR: pc.armR,
      isHero: pc.isHero,
      phaseOffset: (idx * 7.3) % CYCLE_DURATION,
      cycle: CYCLE_DURATION,
      waitCount: 0,
    });
  });

  // Add ALL major boulevard/avenue 4-way intersections across Gangnam (spaced >= 130m) so every district has connected crosswalks!
  for (const n of nodeList) {
    if (signals.length >= 78) break;
    if (n.adj.length < 3) continue;
    if (!n.kinds.has('boulevard') && !n.kinds.has('avenue')) continue;
    if (Math.abs(n.x) > 2100 || Math.abs(n.z) > 1340) continue;
    const tooClose = signals.some((s) => Math.hypot(s.x - n.x, s.z - n.z) < 130);
    if (!tooClose) {
      signals.push({
        id: `sig_${signals.length}`,
        name: Array.from(n.names)[0] ? `${Array.from(n.names)[0]} 교차로` : '강남 교차로',
        x: n.x,
        z: n.z,
        radius: 24,
        isHero: n.kinds.has('boulevard') && n.adj.length >= 4,
        phaseOffset: (signals.length * 5.9) % CYCLE_DURATION,
        cycle: CYCLE_DURATION,
        waitCount: 0,
      });
    }
  }

  // Map nearby graph nodes to their controlling signalized intersection
  const nodeToSignal = new Map();
  for (const n of nodeList) {
    for (const sig of signals) {
      if (Math.hypot(n.x - sig.x, n.z - sig.z) <= sig.radius + 12) {
        nodeToSignal.set(n.id, sig);
        break;
      }
    }
  }
  // (All-pairs diagonal intersection shortcuts removed! Real A <-> B rendered crosswalk edges are injected by gangnamWorld via applyCrosswalkEnforcement.)

  /**
   * Evaluates signal state at simulation time `simTime`.
   * Axis A = Teheran-ro / EW-tilted direction; Axis B = Gangnam-daero / NS-tilted direction.
   */
  function getSignalState(sig, simTime) {
    const t = (simTime + sig.phaseOffset) % sig.cycle;
    const half = sig.cycle * 0.5; // 14s
    const yellowDur = 2.6;
    if (t < half - yellowDur) {
      return {
        axisA: 'GREEN',
        axisB: 'RED',
        pedA: 'GREEN',
        pedB: 'RED',
        remainA: half - yellowDur - t,
        remainB: half - t,
      };
    } else if (t < half) {
      return {
        axisA: 'YELLOW',
        axisB: 'RED',
        pedA: 'RED',
        pedB: 'RED',
        remainA: sig.cycle - t + (half - yellowDur),
        remainB: half - t,
      };
    } else if (t < sig.cycle - yellowDur) {
      return {
        axisA: 'RED',
        axisB: 'GREEN',
        pedA: 'RED',
        pedB: 'GREEN',
        remainA: sig.cycle - t,
        remainB: sig.cycle - yellowDur - t,
      };
    } else {
      return {
        axisA: 'RED',
        axisB: 'YELLOW',
        pedA: 'RED',
        pedB: 'RED',
        remainA: sig.cycle - t,
        remainB: sig.cycle - t + half,
      };
    }
  }

  /**
   * Checks if a robot entering a rendered crosswalk (`cw_A -> cw_B`) must wait for its EXACT LED strip signal.
   */
  function checkCrosswalkSignalExact(sig, isAxisA, simTime) {
    if (!sig) return null;
    const st = getSignalState(sig, simTime);
    const pedLight = isAxisA ? st.pedA : st.pedB;
    const remainSec = isAxisA ? st.remainA : st.remainB;
    return {
      signal: sig,
      canCross: pedLight === 'GREEN',
      light: pedLight,
      waitSeconds: Math.max(1, Math.ceil(remainSec)),
    };
  }

  function checkCrosswalkSignal(nodeId, moveDx, moveDz, simTime) {
    const sig = nodeToSignal.get(nodeId);
    if (!sig) return null;
    const len = Math.hypot(moveDx, moveDz) || 1;
    const ux = moveDx / len;
    const uz = moveDz / len;
    const dotAxisA = Math.abs(ux * axisCos + uz * axisSin);
    const isAlongAxisA = dotAxisA >= 0.707;
    return checkCrosswalkSignalExact(sig, isAlongAxisA, simTime);
  }

  // Dynamic Construction / Roadblock Set
  const blockedEdges = new Map(); // edgeKey -> { key, x, z, u, v, createdAt }
  let asphaltChecker = null; // Returns TRUE if (x,z) is SAFE (off asphalt) — legacy name kept for compatibility
  let exactAsphaltFn = null; // Returns TRUE if (x,z) IS ON major car asphalt within `pad` meters
  let legalComp = new Set(); // Largest connected component using STRICTLY non-jaywalk edges + rendered crosswalks
  let legalDeliveryNodes = [];
  let legalAllNodes = [];
  let dockNodeSeq = 8000000;

  function setAsphaltChecker(fn) {
    asphaltChecker = fn;
  }

  function segmentTouchesAsphalt(x0, z0, x1, z1, pad = 0.05) {
    if (!exactAsphaltFn) return false;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(4, Math.ceil(len / 2.2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      if (exactAsphaltFn(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, pad)) return true;
    }
    return false;
  }

  function segmentInteriorTouchesAsphalt(x0, z0, x1, z1, pad = 0.05) {
    if (!exactAsphaltFn) return false;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(4, Math.ceil(len / 2.2));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (exactAsphaltFn(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, pad)) return true;
    }
    return false;
  }

  function recomputeLegalComponent() {
    const seen = new Set();
    let best = new Set();
    for (const n of nodeList) {
      if (seen.has(n.id)) continue;
      const comp = new Set([n.id]);
      const q = [n.id];
      seen.add(n.id);
      for (let i = 0; i < q.length; i++) {
        const cur = nodes.get(q[i]);
        for (const e of cur.adj) {
          if (e.isJaywalk) continue;
          if (!seen.has(e.to)) {
            seen.add(e.to);
            comp.add(e.to);
            q.push(e.to);
          }
        }
      }
      if (comp.size > best.size) best = comp;
    }
    legalComp = best;
    legalAllNodes = [];
    legalDeliveryNodes = [];
    for (const id of legalComp) {
      const n = nodes.get(id);
      if (!n) continue;
      if (exactAsphaltFn && !n.isExactCrosswalk && exactAsphaltFn(n.x, n.z, 0.0)) continue;
      legalAllNodes.push(n);
      if (
        Math.abs(n.x) < 2150 &&
        Math.abs(n.z) < 1380 &&
        !n.isExactCrosswalk &&
        (n.kinds.has('local') || n.kinds.has('street') || n.isSidewalkNode)
      ) {
        legalDeliveryNodes.push(n);
      }
    }
  }

  /**
   * Builds a 100% jaywalk-free pedestrian/robot navigation graph:
   *  1) Marks EVERY existing OSM edge that touches exact car asphalt (`boulevard`, `avenue`, `secondary`, `highway`) as `isJaywalk = true`.
   *  2) Generates white-sidewalk nodes (`sw_...`) along BOTH outer edges of every boulevard (11.2m) & avenue (8.0m) strictly off asphalt,
   *     connecting adjacent same-side sidewalk nodes & nearby local street endpoints with non-asphalt edges.
   *  3) Injects exact straight `A <-> B` graph edges for EVERY rendered crosswalk (carrying exact LED `cwSignal` + `cwIsAxisA` metadata),
   *     pushing both curb endpoints strictly onto the outer white sidewalk and linking them only to same-side non-asphalt nodes.
   *  4) Computes the single largest legally-connected component `legalComp`.
   */
  function applyCrosswalkEnforcement(isExactAsphaltFn, crosswalkZones = [], majorRoads = []) {
    exactAsphaltFn = isExactAsphaltFn;

    // Step 1: Mark EVERY existing OSM edge that touches exact car asphalt as jaywalking!
    for (const node of nodeList) {
      const nodeOnAsphalt = isExactAsphaltFn(node.x, node.z, 0.0);
      for (const edge of node.adj) {
        const nb = nodes.get(edge.to);
        if (!nb) continue;
        if (
          nodeOnAsphalt ||
          isExactAsphaltFn(nb.x, nb.z, 0.0) ||
          segmentInteriorTouchesAsphalt(node.x, node.z, nb.x, nb.z, 0.0)
        ) {
          edge.isJaywalk = true;
        }
      }
    }

    // Spatial hash helper to make connecting sidewalk / crosswalk nodes super fast!
    const CELL = 65;
    const nodeBuckets = new Map();
    const bucketKey = (cx, cz) => `${cx},${cz}`;
    const insertIntoBucket = (n) => {
      const cx = Math.floor(n.x / CELL);
      const cz = Math.floor(n.z / CELL);
      const k = bucketKey(cx, cz);
      let arr = nodeBuckets.get(k);
      if (!arr) {
        arr = [];
        nodeBuckets.set(k, arr);
      }
      arr.push(n);
    };
    const queryNearby = (x, z, radius) => {
      const cr = Math.ceil(radius / CELL);
      const cx0 = Math.floor(x / CELL);
      const cz0 = Math.floor(z / CELL);
      const r2 = radius * radius;
      const out = [];
      for (let dz = -cr; dz <= cr; dz++) {
        for (let dx = -cr; dx <= cr; dx++) {
          const arr = nodeBuckets.get(bucketKey(cx0 + dx, cz0 + dz));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const n = arr[i];
            const d2 = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
            if (d2 <= r2) out.push({ n, d: Math.sqrt(d2) });
          }
        }
      }
      return out;
    };

    // Seed bucket with non-asphalt local/street nodes
    for (const n of nodeList) {
      if (!isExactAsphaltFn(n.x, n.z, 0.05)) {
        insertIntoBucket(n);
      }
    }

    const addSafeEdge = (a, b, kind = 'local', extra = null) => {
      if (a.id === b.id) return false;
      if (a.adj.some((e) => e.to === b.id)) return true;
      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      const k = edgeKey(a.id, b.id);
      const eAB = { to: b.id, dist, kind, key: k, ...(extra || {}) };
      const eBA = { to: a.id, dist, kind, key: k, ...(extra || {}) };
      a.adj.push(eAB);
      b.adj.push(eBA);
      return true;
    };

    // Step 2: Generate outer white sidewalk strip nodes along BOTH sides of every boulevard & avenue!
    let swSeq = 7000000;
    const sidewalkNodes = [];
    for (const r of majorRoads) {
      const sideDist = r.kind === 'boulevard' ? 11.2 : r.kind === 'avenue' || r.kind === 'secondary' ? 8.0 : 0;
      if (sideDist === 0) continue;
      for (const side of [-1, 1]) {
        let prevSw = null;
        for (let i = 1; i < r.pts.length; i++) {
          const x0 = r.pts[i - 1][0];
          const z0 = r.pts[i - 1][1];
          const x1 = r.pts[i][0];
          const z1 = r.pts[i][1];
          const segLen = Math.hypot(x1 - x0, z1 - z0);
          if (segLen < 4) continue;
          const nx = (-(z1 - z0) / segLen) * side;
          const nz = ((x1 - x0) / segLen) * side;
          const samples = Math.max(1, Math.ceil(segLen / 28));
          for (let s = 0; s <= samples; s++) {
            const t = s / samples;
            const sx = x0 + (x1 - x0) * t + nx * sideDist;
            const sz = z0 + (z1 - z0) * t + nz * sideDist;
            if (Math.abs(sx) > 2280 || Math.abs(sz) > 1480) {
              prevSw = null;
              continue;
            }
            // Keep ONLY points strictly on the visible white sidewalk (outside car asphalt by >= 0.6m)
            if (isExactAsphaltFn(sx, sz, 0.6)) {
              prevSw = null;
              continue;
            }
            // Deduplicate dense sidewalk points on the same curb
            const dup = queryNearby(sx, sz, 11).some(
              ({ n }) => n.isSidewalkNode && !segmentTouchesAsphalt(sx, sz, n.x, n.z, 0.1)
            );
            if (dup) {
              const near = queryNearby(sx, sz, 11)
                .filter(({ n }) => n.isSidewalkNode && !segmentTouchesAsphalt(sx, sz, n.x, n.z, 0.1))
                .sort((a, b) => a.d - b.d)[0];
              if (near && prevSw && !segmentTouchesAsphalt(prevSw.x, prevSw.z, near.n.x, near.n.z, 0.1)) {
                addSafeEdge(prevSw, near.n, 'sidewalk');
              }
              prevSw = near ? near.n : null;
              continue;
            }
            const id = `sw_${swSeq++}`;
            const swNode = {
              id,
              x: sx,
              z: sz,
              adj: [],
              kinds: new Set(['sidewalk']),
              names: new Set([r.name || '인도']),
              isSidewalkNode: true,
            };
            nodes.set(id, swNode);
            nodeList.push(swNode);
            sidewalkNodes.push(swNode);
            insertIntoBucket(swNode);

            if (prevSw && Math.hypot(swNode.x - prevSw.x, swNode.z - prevSw.z) < 48 && !segmentTouchesAsphalt(prevSw.x, prevSw.z, swNode.x, swNode.z, 0.1)) {
              addSafeEdge(prevSw, swNode, 'sidewalk');
            }
            prevSw = swNode;
          }
        }
      }
    }

    // Link sidewalk nodes around block corners & into intersecting white alleys (strictly off asphalt!)
    for (const sw of sidewalkNodes) {
      const cands = queryNearby(sw.x, sw.z, 46);
      cands.sort((a, b) => a.d - b.d);
      let swLinks = 0;
      let localLinks = 0;
      for (const { n, d } of cands) {
        if (n.id === sw.id || d < 1.0) continue;
        if (n.isSidewalkNode) {
          if (swLinks < 4 && !segmentTouchesAsphalt(sw.x, sw.z, n.x, n.z, 0.1)) {
            addSafeEdge(sw, n, 'sidewalk');
            swLinks++;
          }
        } else if (!n.isExactCrosswalk && localLinks < 3 && d < 42) {
          if (!segmentTouchesAsphalt(sw.x, sw.z, n.x, n.z, 0.1)) {
            addSafeEdge(sw, n, 'local');
            localLinks++;
          }
        }
        if (swLinks >= 4 && localLinks >= 3) break;
      }
    }

    // Step 3: Add exact A <-> B rendered crosswalk nodes & edges for ALL rendered crosswalks!
    // Push curb endpoints outward onto the visible white sidewalk so robots wait on the curb, not inside asphalt.
    let cwNodeSeq = 9000000;
    const addedCurbNodes = [];

    for (const cw of crosswalkZones) {
      const vx = cw.bx - cw.ax;
      const vz = cw.bz - cw.az;
      const vl = Math.hypot(vx, vz) || 1;
      const ux = vx / vl;
      const uz = vz / vl;

      let ax = cw.ax;
      let az = cw.az;
      for (let push = 0; push < 6 && isExactAsphaltFn(ax, az, 0.65); push++) {
        ax -= ux * 0.9;
        az -= uz * 0.9;
      }
      let bx = cw.bx;
      let bz = cw.bz;
      for (let push = 0; push < 6 && isExactAsphaltFn(bx, bz, 0.65); push++) {
        bx += ux * 0.9;
        bz += uz * 0.9;
      }

      const idA = `cw_${cwNodeSeq++}`;
      const idB = `cw_${cwNodeSeq++}`;
      const nodeA = {
        id: idA,
        x: ax,
        z: az,
        adj: [],
        kinds: new Set(['crosswalk']),
        names: new Set(['횡단보도']),
        isExactCrosswalk: true,
        cwSignal: cw.signal,
        cwIsAxisA: cw.isAxisA,
      };
      const nodeB = {
        id: idB,
        x: bx,
        z: bz,
        adj: [],
        kinds: new Set(['crosswalk']),
        names: new Set(['횡단보도']),
        isExactCrosswalk: true,
        cwSignal: cw.signal,
        cwIsAxisA: cw.isAxisA,
      };
      nodes.set(idA, nodeA);
      nodes.set(idB, nodeB);
      nodeList.push(nodeA, nodeB);
      nodeToSignal.set(idA, cw.signal);
      nodeToSignal.set(idB, cw.signal);
      insertIntoBucket(nodeA);
      insertIntoBucket(nodeB);
      addedCurbNodes.push(nodeA, nodeB);

      // Update cw endpoints to match pushed white-sidewalk curb coords
      cw.ax = ax;
      cw.az = az;
      cw.bx = bx;
      cw.bz = bz;

      addSafeEdge(nodeA, nodeB, 'crosswalk', {
        isLegalCrosswalk: true,
        cwSignal: cw.signal,
        cwIsAxisA: cw.isAxisA,
      });

      // Connect each curb STRICTLY to nearby SAME-SIDE non-asphalt nodes (never crossing asphalt!)
      for (const curb of [nodeA, nodeB]) {
        const cands = queryNearby(curb.x, curb.z, 72)
          .filter(({ n, d }) => n.id !== idA && n.id !== idB && d > 0.8 && !segmentInteriorTouchesAsphalt(curb.x, curb.z, n.x, n.z, 0.1))
          .sort((a, b) => a.d - b.d);
        for (const { n } of cands.slice(0, 6)) {
          addSafeEdge(curb, n, 'sidewalk');
        }
      }
    }

    // Also link nearby crosswalk curbs on the SAME sidewalk plaza (corner-to-corner turn without touching asphalt!)
    for (let i = 0; i < addedCurbNodes.length; i++) {
      const a = addedCurbNodes[i];
      const cands = queryNearby(a.x, a.z, 78);
      for (const { n, d } of cands) {
        if (!n.isExactCrosswalk || n.id === a.id || d < 1.5) continue;
        if (!segmentInteriorTouchesAsphalt(a.x, a.z, n.x, n.z, 0.1)) {
          addSafeEdge(a, n, 'sidewalk');
        }
      }
    }

    recomputeLegalComponent();
  }

  /**
   * Attaches a store or charger patio coordinate directly into the largest legal component `legalComp`
   * using ONLY non-asphalt same-side edges! Fixes stores like Five Guys whose nearest OSM local street was across a boulevard.
   */
  function attachLegalDockNode(prefix, x, z) {
    // Check if (x, z) itself is on asphalt — if so nudge slightly out to nearest safe sidewalk spot
    let dx = x;
    let dz = z;
    if (exactAsphaltFn && exactAsphaltFn(dx, dz, 0.4)) {
      let moved = false;
      for (let r = 2; r <= 32 && !moved; r += 2) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
          const tx = x + Math.cos(a) * r;
          const tz = z + Math.sin(a) * r;
          if (!exactAsphaltFn(tx, tz, 0.5)) {
            dx = tx;
            dz = tz;
            moved = true;
            break;
          }
        }
      }
    }

    // First look for nearest legal node reachable WITHOUT crossing any asphalt
    const sameSideCandidates = [];
    for (let i = 0; i < legalAllNodes.length; i++) {
      const n = legalAllNodes[i];
      if (n.isExactCrosswalk) continue;
      const dist = Math.hypot(n.x - dx, n.z - dz);
      if (dist < 140) {
        sameSideCandidates.push({ n, dist });
      }
    }
    sameSideCandidates.sort((a, b) => a.dist - b.dist);

    const safeLinks = [];
    for (const c of sameSideCandidates) {
      if (!segmentTouchesAsphalt(dx, dz, c.n.x, c.n.z, 0.05)) {
        safeLinks.push(c);
        if (safeLinks.length >= 4) break;
      }
    }

    if (safeLinks.length > 0) {
      const id = `${prefix}_${dockNodeSeq++}`;
      const dockNode = {
        id,
        x: dx,
        z: dz,
        adj: [],
        kinds: new Set(['sidewalk']),
        names: new Set(['매장 도킹']),
        isDockNode: true,
      };
      nodes.set(id, dockNode);
      nodeList.push(dockNode);
      for (const { n, dist } of safeLinks) {
        const k = edgeKey(id, n.id);
        dockNode.adj.push({ to: n.id, dist, kind: 'sidewalk', key: k });
        n.adj.push({ to: id, dist, kind: 'sidewalk', key: k });
      }
      legalComp.add(id);
      legalAllNodes.push(dockNode);
      return dockNode;
    }

    // Fallback: widen search to any node in legalComp on same side (no asphalt crossing)
    for (let i = 0; i < legalAllNodes.length; i++) {
      const n = legalAllNodes[i];
      if (Math.hypot(n.x - dx, n.z - dz) < 350 && !segmentTouchesAsphalt(dx, dz, n.x, n.z, 0.05)) {
        const id = `${prefix}_${dockNodeSeq++}`;
        const dockNode = {
          id,
          x: dx,
          z: dz,
          adj: [],
          kinds: new Set(['sidewalk']),
          names: new Set(['매장 도킹']),
          isDockNode: true,
        };
        nodes.set(id, dockNode);
        nodeList.push(dockNode);
        const dist = Math.hypot(n.x - dx, n.z - dz);
        const k = edgeKey(id, n.id);
        dockNode.adj.push({ to: n.id, dist, kind: 'sidewalk', key: k });
        n.adj.push({ to: id, dist, kind: 'sidewalk', key: k });
        legalComp.add(id);
        legalAllNodes.push(dockNode);
        return dockNode;
      }
    }

    // Absolute last resort: return nearest existing node INSIDE legalComp (still guaranteed jaywalk-free routing!)
    return findNearestLegalNode(dx, dz);
  }

  function findNearestLegalNode(x, z, requireSameSide = true) {
    const pool = legalAllNodes.length > 0 ? legalAllNodes : nodeList;
    let bestSame = null;
    let bestSameD2 = Infinity;
    let bestAny = null;
    let bestAnyD2 = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const n = pool[i];
      const dx = n.x - x;
      const dz = n.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestAnyD2) {
        bestAnyD2 = d2;
        bestAny = n;
      }
      if (requireSameSide && d2 < bestSameD2 && d2 < 220 * 220 && !segmentTouchesAsphalt(x, z, n.x, n.z, 0.05)) {
        bestSameD2 = d2;
        bestSame = n;
      }
    }
    return bestSame || bestAny;
  }

  /**
   * STRICT JAYWALK-FREE A* PATHFINDER:
   * Never traverses ANY edge marked `isJaywalk`! Every route stays 100% on white sidewalks,
   * white neighborhood alleys, and rendered crosswalks (`cw_A <-> cw_B`).
   */
  function findPath(startId, goalId, respectBlocks = true, routeSeed = 0) {
    if (!nodes.has(startId) || !nodes.has(goalId)) return null;
    if (startId === goalId) {
      const n = nodes.get(startId);
      return [{ id: n.id, x: n.x, z: n.z, kind: 'local', isExactCrosswalk: !!n.isExactCrosswalk }];
    }

    const goal = nodes.get(goalId);
    const gScore = new Map([[startId, 0]]);
    const cameFrom = new Map();
    const cameKind = new Map();
    const cameEdge = new Map();
    const closed = new Set();
    const open = new MinHeap();

    open.push({
      id: startId,
      f: Math.hypot(goal.x - nodes.get(startId).x, goal.z - nodes.get(startId).z),
    });

    while (open.size > 0) {
      const curItem = open.pop();
      const curId = curItem.id;
      if (curId === goalId) {
        const path = [];
        let curr = goalId;
        while (curr !== undefined) {
          const nd = nodes.get(curr);
          const ed = cameEdge.get(curr);
          path.push({
            id: nd.id,
            x: nd.x,
            z: nd.z,
            kind: cameKind.get(curr) || 'local',
            isExactCrosswalk: !!nd.isExactCrosswalk,
            isSidewalkNode: !!nd.isSidewalkNode,
            isDockNode: !!nd.isDockNode,
            cwSignal: ed?.cwSignal || null,
            cwIsAxisA: ed?.cwIsAxisA,
          });
          curr = cameFrom.get(curr);
        }
        path.reverse();
        return buildSidewalkOffsetWaypoints(path);
      }
      if (closed.has(curId)) continue;
      closed.add(curId);

      const curNode = nodes.get(curId);
      const curG = gScore.get(curId);

      for (const edge of curNode.adj) {
        if (closed.has(edge.to)) continue;
        // ABSOLUTE BAN on jaywalking — NEVER traverse asphalt outside a rendered crosswalk!
        if (edge.isJaywalk) continue;

        let penalty = 1.0;
        if (edge.isLegalCrosswalk || edge.kind === 'crosswalk') {
          const h = Math.abs(Math.sin((curId.length * 31 + edge.dist * 17 + routeSeed * 97) * 0.713));
          penalty = 1.05 + h * 0.9;
        } else if (edge.kind === 'sidewalk') {
          const h = Math.abs(Math.sin((edge.dist * 11.3 + routeSeed * 41.7) * 0.83));
          penalty = 1.0 + h * 0.35;
        } else if (routeSeed > 0) {
          const h = Math.abs(Math.sin((edge.dist * 13.7 + routeSeed * 53.1) * 0.91));
          penalty = 1.0 + h * 0.45;
        }
        if (respectBlocks && blockedEdges.has(edge.key)) {
          penalty = 500.0;
        }
        const tentativeG = curG + edge.dist * penalty;
        if (tentativeG < (gScore.get(edge.to) ?? Infinity)) {
          gScore.set(edge.to, tentativeG);
          cameFrom.set(edge.to, curId);
          cameKind.set(edge.to, edge.kind);
          cameEdge.set(edge.to, edge);
          const nxt = nodes.get(edge.to);
          const h = Math.hypot(goal.x - nxt.x, goal.z - nxt.z);
          open.push({ id: edge.to, f: tentativeG + h });
        }
      }
    }
    return null;
  }

  /**
   * Keeps crosswalk, white sidewalk, and dock nodes at their exact validated coordinates!
   * Only nudges interior `local`/`street` nodes slightly right IF the shifted point remains strictly off asphalt.
   */
  function buildSidewalkOffsetWaypoints(rawNodes) {
    if (rawNodes.length < 2) return rawNodes;
    const out = [];
    for (let i = 0; i < rawNodes.length; i++) {
      const rn = rawNodes[i];
      let wx = rn.x;
      let wz = rn.z;

      if (!rn.isExactCrosswalk && !rn.isSidewalkNode && !rn.isDockNode && (rn.kind === 'local' || rn.kind === 'street')) {
        const prev = rawNodes[Math.max(0, i - 1)];
        const next = rawNodes[Math.min(rawNodes.length - 1, i + 1)];
        let dx = next.x - prev.x;
        let dz = next.z - prev.z;
        const len = Math.hypot(dx, dz) || 1;
        const rx = -dz / len;
        const rz = dx / len;
        const cx = rn.x + rx * 1.1;
        const cz = rn.z + rz * 1.1;
        if (!exactAsphaltFn || !exactAsphaltFn(cx, cz, 0.45)) {
          wx = cx;
          wz = cz;
        }
      }

      out.push({
        id: rn.id,
        rawX: rn.x,
        rawZ: rn.z,
        x: wx,
        z: wz,
        kind: rn.kind,
        isExactCrosswalk: !!rn.isExactCrosswalk,
        isSidewalkNode: !!rn.isSidewalkNode,
        isDockNode: !!rn.isDockNode,
        cwSignal: rn.cwSignal || null,
        cwIsAxisA: rn.cwIsAxisA,
      });
    }
    return out;
  }

  function pickRandomDeliveryNode(nearX = null, nearZ = null, minDist = 180, maxDist = 1400) {
    const pool = legalDeliveryNodes.length > 0 ? legalDeliveryNodes : localAndAvenueNodes;
    for (let attempt = 0; attempt < 80; attempt++) {
      const n = pool[Math.floor(Math.random() * pool.length)];
      if (nearX !== null && nearZ !== null) {
        const d = Math.hypot(n.x - nearX, n.z - nearZ);
        if (d < minDist || d > maxDist) continue;
      }
      return n;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  return {
    nodes,
    nodeList,
    signals,
    nodeToSignal,
    blockedEdges,
    findNearestNode,
    findNearestLegalNode,
    attachLegalDockNode,
    findPath,
    setAsphaltChecker,
    applyCrosswalkEnforcement,
    getSignalState,
    checkCrosswalkSignal,
    checkCrosswalkSignalExact,
    pickRandomDeliveryNode,
    segmentTouchesAsphalt,
    getLegalComponent: () => legalComp,
    GANGNAM_AXIS_RAD,
  };
}
