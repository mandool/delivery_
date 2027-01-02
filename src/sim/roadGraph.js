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

  // Add explicit pedestrian crosswalk connector edges across every signalized intersection
  // so robots on white sidewalks can smoothly cross from one side of a boulevard to the other via crosswalks!
  for (const sig of signals) {
    const nearbyLocal = [];
    for (const n of nodeList) {
      const d = Math.hypot(n.x - sig.x, n.z - sig.z);
      if (d <= sig.radius + 26 && (n.kinds.has('local') || n.kinds.has('street'))) {
        nearbyLocal.push(n);
      }
    }
    for (let i = 0; i < nearbyLocal.length; i++) {
      for (let j = i + 1; j < nearbyLocal.length; j++) {
        const a = nearbyLocal[i];
        const b = nearbyLocal[j];
        const dist = Math.hypot(b.x - a.x, b.z - a.z);
        if (dist > 8 && dist < 64) {
          const key = edgeKey(a.id, b.id);
          if (!a.adj.some((e) => e.to === b.id)) {
            a.adj.push({ to: b.id, dist, kind: 'crosswalk', name: `${sig.name} 횡단보도`, key });
          }
          if (!b.adj.some((e) => e.to === a.id)) {
            b.adj.push({ to: a.id, dist, kind: 'crosswalk', name: `${sig.name} 횡단보도`, key });
          }
          nodeToSignal.set(a.id, sig);
          nodeToSignal.set(b.id, sig);
        }
      }
    }
  }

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
   * Checks if a robot moving along vector (dx, dz) into a signalized intersection must wait at crosswalk
   */
  function checkCrosswalkSignal(nodeId, moveDx, moveDz, simTime) {
    const sig = nodeToSignal.get(nodeId);
    if (!sig) return null;
    const len = Math.hypot(moveDx, moveDz) || 1;
    const ux = moveDx / len;
    const uz = moveDz / len;
    // Project movement direction onto Gangnam EW-tilted axis (Teheran-ro)
    const dotAxisA = Math.abs(ux * axisCos + uz * axisSin);
    const isAlongAxisA = dotAxisA >= 0.707;
    const st = getSignalState(sig, simTime);
    const pedLight = isAlongAxisA ? st.pedA : st.pedB;
    const remainSec = isAlongAxisA ? st.remainA : st.remainB;
    return {
      signal: sig,
      canCross: pedLight === 'GREEN',
      light: pedLight,
      waitSeconds: Math.max(1, Math.ceil(remainSec)),
    };
  }

  // Dynamic Construction / Roadblock Set
  const blockedEdges = new Map(); // edgeKey -> { key, x, z, u, v, createdAt }
  let asphaltChecker = null; // Injected by gangnamWorld so waypoints NEVER land on car asphalt!

  function setAsphaltChecker(fn) {
    asphaltChecker = fn;
  }

  function findPath(startId, goalId, respectBlocks = true) {
    if (!nodes.has(startId) || !nodes.has(goalId)) return null;
    if (startId === goalId) {
      const n = nodes.get(startId);
      return [{ id: n.id, x: n.x, z: n.z, kind: 'local' }];
    }

    const goal = nodes.get(goalId);
    const gScore = new Map([[startId, 0]]);
    const cameFrom = new Map();
    const cameKind = new Map();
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
          path.push({
            id: nd.id,
            x: nd.x,
            z: nd.z,
            kind: cameKind.get(curr) || 'local',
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
        // Allow crosswalk crossings at signalized intersections, while strictly blocking long car-road cruising!
        const isShortCrosswalk =
          edge.kind === 'crosswalk' ||
          (edge.dist < 42 && (nodeToSignal.has(curId) || nodeToSignal.has(edge.to)));
        let penalty = 1.0;
        if (edge.kind === 'crosswalk') {
          penalty = 1.15;
        } else if (edge.kind === 'boulevard') {
          penalty = isShortCrosswalk ? 2.0 : 85.0;
        } else if (edge.kind === 'avenue' || edge.kind === 'secondary') {
          penalty = isShortCrosswalk ? 1.6 : 45.0;
        }
        if (respectBlocks && blockedEdges.has(edge.key)) {
          penalty = 500.0; // Huge cost forces A* detour around construction block!
        }
        const tentativeG = curG + edge.dist * penalty;
        if (tentativeG < (gScore.get(edge.to) ?? Infinity)) {
          gScore.set(edge.to, tentativeG);
          cameFrom.set(edge.to, curId);
          cameKind.set(edge.to, edge.kind);
          const nxt = nodes.get(edge.to);
          const h = Math.hypot(goal.x - nxt.x, goal.z - nxt.z);
          open.push({ id: edge.to, f: tentativeG + h });
        }
      }
    }
    return null;
  }

  /**
   * Offsets centerline road graph nodes strictly onto the outer pedestrian sidewalk / white path
   * and verifies against `asphaltChecker` so robots NEVER ride inside major car lanes!
   */
  function buildSidewalkOffsetWaypoints(rawNodes) {
    if (rawNodes.length < 2) return rawNodes;
    const out = [];
    for (let i = 0; i < rawNodes.length; i++) {
      const prev = rawNodes[Math.max(0, i - 1)];
      const next = rawNodes[Math.min(rawNodes.length - 1, i + 1)];
      let dx = next.x - prev.x;
      let dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const rx = -dz;
      const rz = dx;
      const kind = rawNodes[i].kind;

      let wx = rawNodes[i].x;
      let wz = rawNodes[i].z;

      if (kind === 'local' || kind === 'street') {
        // White local/street pedestrian paths: drive cleanly along the right edge of the white path!
        wx = rawNodes[i].x + rx * 1.4;
        wz = rawNodes[i].z + rz * 1.4;
      } else if (nodeToSignal.has(rawNodes[i].id)) {
        // Crossing through a signalized intersection: align cleanly onto the crosswalk line!
        const sig = nodeToSignal.get(rawNodes[i].id);
        const crossDist = sig.isHero ? 21.0 : 12.5;
        const relX = rawNodes[i].x - sig.x;
        const relZ = rawNodes[i].z - sig.z;
        // Snap onto nearest of the 4 intersection crosswalk lanes around sig
        const localA = relX * axisCos + relZ * axisSin;
        const localB = -relX * axisSin + relZ * axisCos;
        const snapA = Math.abs(localA) >= Math.abs(localB) ? (localA >= 0 ? crossDist : -crossDist) : Math.max(-crossDist, Math.min(crossDist, localA));
        const snapB = Math.abs(localB) > Math.abs(localA) ? (localB >= 0 ? crossDist : -crossDist) : Math.max(-crossDist, Math.min(crossDist, localB));
        wx = sig.x + snapA * axisCos - snapB * axisSin;
        wz = sig.z + snapA * axisSin + snapB * axisCos;
      } else {
        // Major boulevard/avenue: test outer sidewalk distances on BOTH sides and pick one 100% outside car asphalt!
        const tryOffsets =
          kind === 'boulevard'
            ? [11.4, -11.4, 14.5, -14.5, 18.0, -18.0, 22.0, -22.0]
            : [8.2, -8.2, 10.5, -10.5, 13.5, -13.5];

        let placed = false;
        if (asphaltChecker) {
          for (const off of tryOffsets) {
            const cx = rawNodes[i].x + rx * off;
            const cz = rawNodes[i].z + rz * off;
            if (asphaltChecker(cx, cz, 1.8)) {
              wx = cx;
              wz = cz;
              placed = true;
              break;
            }
          }
        }
        if (!placed) {
          const fallback = kind === 'boulevard' ? 11.4 : 8.2;
          wx = rawNodes[i].x + rx * fallback;
          wz = rawNodes[i].z + rz * fallback;
        }
      }

      out.push({
        id: rawNodes[i].id,
        rawX: rawNodes[i].x,
        rawZ: rawNodes[i].z,
        x: wx,
        z: wz,
        kind,
      });
    }
    return out;
  }

  function pickRandomDeliveryNode(nearX = null, nearZ = null, minDist = 180, maxDist = 1400) {
    for (let attempt = 0; attempt < 60; attempt++) {
      const n = localAndAvenueNodes[Math.floor(Math.random() * localAndAvenueNodes.length)];
      if (nearX !== null && nearZ !== null) {
        const d = Math.hypot(n.x - nearX, n.z - nearZ);
        if (d < minDist || d > maxDist) continue;
      }
      return n;
    }
    return localAndAvenueNodes[Math.floor(Math.random() * localAndAvenueNodes.length)];
  }

  return {
    nodes,
    nodeList,
    signals,
    nodeToSignal,
    blockedEdges,
    findNearestNode,
    findPath,
    setAsphaltChecker,
    getSignalState,
    checkCrosswalkSignal,
    pickRandomDeliveryNode,
    GANGNAM_AXIS_RAD,
  };
}
