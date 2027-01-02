import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { edgeKey } from './roadGraph.js';

/**
 * Autonomous Delivery Robot Fleet Simulation Engine
 * Loads `deliverybot2.glb`, upgrades PBR micro-surface materials, animates cargo lid (`top`) & wheels,
 * and runs 14 autonomous robots across Gangnam's 4,969-node road network with:
 *  - Crosswalk Traffic Signal Waiting (🚦 신호 대기)
 *  - Real-time LiDAR Obstacle Detection & Smooth Lateral Swerve Avoidance (⚠️ 보행자/장애물 회피)
 *  - Dynamic Road Construction A* Detour Rerouting (🚧 공사구간 우회 재탐색)
 *  - 2-Slot Store Pickup Docking Bays & Physical Queueing (⏳ 픽업 존 대기열)
 *  - Single Nearest vs Multi-Order Bundled Dispatch (`단건 배차` vs `다건 묶음 배차`)
 *  - Battery Drain & Autonomous Wireless Charging Hub Loop (🔋 자동 충전 복귀)
 *  - Confetti & ⭐ 5.0 Dopamine VFX + Synced Customer Smartphone App Events
 */

const MENU_CATALOG = [
  ['시그니처 아인슈페너 2잔', '바닐라빈 까눌레'],
  ['더블 트러플 스매시버거 세트', '치즈 프라이'],
  ['아보카도 연어 포케 보울', '착즙 클렌즈 주스'],
  ['특선 오마카세 스시 12pcs', '미소장국'],
  ['프렌치 크루아상 샌드위치', '플랫화이트'],
  ['마르게리타 화덕피자 L', '갈릭 디핑소스'],
  ['직화 한우 불고기 한상 도시락', '유자 냉채'],
  ['흑당 버블 밀크티 2잔', '에그타르트 4구'],
  ['황금 크리스피 순살치킨', '트러플 마요'],
  ['비프 파히타 타코 플래터', '과카몰리 & 나초'],
];

const CUSTOMER_PLACES = [
  '강남역 11번출구 광장 앞',
  'GT타워 이스트 1층 로비 앞',
  '역삼 GS타워 정문 픽업존',
  '선릉역 1번출구 오피스텔 앞',
  '신논현 교보타워 사거리 앞',
  '코엑스 동문 광장 벤치 앞',
  '언주 차병원 정문 안내소 앞',
  '선정릉 공원 산책로 입구',
  '대치동 학원가 스터디카페 앞',
  '논현 1동 주민센터 정문 앞',
  '삼성전자 서초사옥 광장 앞',
  '역삼 푸르지오 아파트 102동 앞',
];

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export async function createFleetSimulation(scene, world, roadGraph, pbr) {
  const simGroup = new THREE.Group();
  scene.add(simGroup);

  // 1. Load & Prepare `deliverybot2.glb` Master Prototype
  const loader = new GLTFLoader();
  let glbScene = null;
  try {
    const gltf = await loader.loadAsync('/deliverybot2.glb');
    glbScene = gltf.scene;
  } catch (err) {
    console.error('Failed loading /deliverybot2.glb, creating fallback mesh:', err);
    glbScene = new THREE.Group();
    glbScene.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 2.2), new THREE.MeshStandardMaterial({ color: 0xeeeeee })));
  }

  // Measure raw bounds of deliverybot2.glb so wheels touch y=0 and center is (0,0)
  const rawBox = new THREE.Box3().setFromObject(glbScene);
  const rawCenter = new THREE.Vector3();
  const rawSize = new THREE.Vector3();
  rawBox.getCenter(rawCenter);
  rawBox.getSize(rawSize);
  const ROBOT_SCALE = 0.40; // ~1.6m long autonomous sidewalk robot — super clear at street level!

  function instantiateRobotModel() {
    const root = new THREE.Group();
    const modelWrap = new THREE.Group();
    const cloned = glbScene.clone(true);

    let brightMat = null;
    let lidPivot = null;
    const wheels = [];

    // Enhance materials with procedural micro-normal & roughness maps + dynamic LED emissive clone
    cloned.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;

        const enhanceMat = (m) => {
          const cm = m.clone();
          if (cm.name === 'bright') {
            cm.emissive = new THREE.Color(0x1ee68a);
            cm.emissiveIntensity = 2.2;
            brightMat = cm;
          } else if (cm.name === 'body' || cm.name === 'top' || cm.name === 'wheel') {
            cm.normalMap = pbr.textures.microShell.normalMap;
            cm.normalScale = new THREE.Vector2(0.35, 0.35);
            cm.roughnessMap = pbr.textures.microShell.roughnessMap;
            cm.envMapIntensity = 1.25;
            if (cm.name === 'wheel') {
              cm.color.setHex(0x26292e);
              cm.roughness = 0.72;
            }
          } else if (cm.name === 'display_black') {
            cm.roughness = 0.14;
            cm.metalness = 0.55;
            cm.envMapIntensity = 1.8;
          }
          return cm;
        };

        if (Array.isArray(child.material)) {
          child.material = child.material.map(enhanceMat);
        } else if (child.material) {
          child.material = enhanceMat(child.material);
        }

        if (child.name && child.name.startsWith('Cylinder')) {
          // Re-center wheel geometry around its true axle center so wheels spin strictly in place underneath the body!
          child.geometry = child.geometry.clone();
          child.geometry.computeBoundingBox();
          const gCenter = new THREE.Vector3();
          child.geometry.boundingBox.getCenter(gCenter);
          child.geometry.translate(-gCenter.x, -gCenter.y, -gCenter.z);
          const worldShift = gCenter.clone().applyQuaternion(child.quaternion);
          child.position.add(worldShift);
          wheels.push(child);
        }
      }
    });

    // Rig the `top` cargo lid mesh onto a rear hinge pivot so it opens physically in 3D!
    const topMesh = cloned.getObjectByName('top');
    if (topMesh && topMesh.parent) {
      const parent = topMesh.parent;
      lidPivot = new THREE.Group();
      // Rear top hinge in raw GLB space: y = 0.88, z = -2.72
      lidPivot.position.set(0, 0.88, -2.72);
      parent.add(lidPivot);
      topMesh.position.set(
        topMesh.position.x,
        topMesh.position.y - 0.88,
        topMesh.position.z + 2.72
      );
      lidPivot.add(topMesh);
    }

    // Inside cargo food parcel box (visible when lid opens!)
    const parcelMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.65, 1.35),
      new THREE.MeshStandardMaterial({ color: 0xd99b52, roughness: 0.75 })
    );
    parcelMesh.position.set(0, 0.55, -0.85);
    parcelMesh.visible = false;
    cloned.add(parcelMesh);

    // Center & ground the GLB inside modelWrap
    cloned.position.set(-rawCenter.x, -rawBox.min.y, -rawCenter.z);
    modelWrap.scale.setScalar(ROBOT_SCALE);
    modelWrap.add(cloned);
    root.add(modelWrap);

    // Soft Ground Contact Ambient Occlusion shadow under robot
    const contactAO = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 3.0),
      new THREE.MeshBasicMaterial({
        map: pbr.textures.contactAOTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.75,
      })
    );
    contactAO.rotation.x = -Math.PI / 2;
    contactAO.position.y = 0.03;
    root.add(contactAO);

    // Glowing Ground Status Halo Ring (matching Image 1's yellow/green ring around the robot!)
    const haloGeo = new THREE.RingGeometry(1.18, 1.42, 36);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.y = 0.05;
    root.add(haloMesh);

    // Forward LiDAR Obstacle Scan Fan Sector — oriented strictly straight ahead along +Z driving direction!
    const lidarGeo = new THREE.RingGeometry(1.15, 4.8, 24, 1, -Math.PI * 0.22, Math.PI * 0.44);
    lidarGeo.rotateX(-Math.PI / 2); // Lay flat on XZ plane (pointing +X)
    lidarGeo.rotateY(-Math.PI / 2); // Rotate +X -> +Z (exact forward driving direction!)
    const lidarMat = new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const lidarFan = new THREE.Mesh(lidarGeo, lidarMat);
    lidarFan.position.y = 0.08;
    root.add(lidarFan);

    // Zoom-Adaptive Beacon Sphere (scales gently when camera is >400m high so fleet stays visible on full Gangnam map!)
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x1ee68a,
      transparent: true,
      opacity: 0.0,
    });
    const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(1.0, 14, 14), beaconMat);
    beaconMesh.position.y = 2.4;
    root.add(beaconMesh);

    return {
      root,
      modelWrap,
      brightMat,
      lidPivot,
      parcelMesh,
      wheels,
      haloMesh,
      haloMat,
      lidarFan,
      lidarMat,
      beaconMesh,
      beaconMat,
    };
  }

  // 2. Build Walking 3D Pedestrians (around Gangnam Station & active hubs + dynamic jaywalker trigger!)
  const pedestrianGroup = new THREE.Group();
  simGroup.add(pedestrianGroup);
  const pedestrians = [];

  const shirtPalette = [0x3b82f6, 0xeab308, 0xef4444, 0x10b981, 0x8b5cf6, 0xf8fafc, 0x475569];
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 });

  function createPedestrianMesh(colorHex) {
    const g = new THREE.Group();
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.85, 8), pantMat);
    legs.position.y = 0.42;
    legs.castShadow = true;
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.19, 0.68, 8),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.78 })
    );
    torso.position.y = 1.15;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), skinMat);
    head.position.y = 1.66;
    head.castShadow = true;
    g.add(legs, torso, head);
    return g;
  }

  // Spawn ambient sidewalk pedestrians at key store hubs (optimized count for 60FPS!)
  world.stores.slice(0, 12).forEach((st, idx) => {
    const count = idx === 0 ? 6 : 2;
    for (let p = 0; p < count; p++) {
      const angle = (p / count) * Math.PI * 2;
      const rad = 7 + (p % 4) * 4.5;
      const ax = st.x + Math.cos(angle) * rad;
      const az = st.z + Math.sin(angle) * rad;
      const bx = st.x + Math.cos(angle + 1.3) * (rad + 5);
      const bz = st.z + Math.sin(angle + 1.3) * (rad + 5);
      const mesh = createPedestrianMesh(shirtPalette[(idx + p) % shirtPalette.length]);
      pedestrianGroup.add(mesh);
      pedestrians.push({
        mesh,
        ax,
        az,
        bx,
        bz,
        t: Math.random(),
        dir: 1,
        speed: 1.25 + (p % 3) * 0.25,
        ttl: Infinity,
      });
    }
  });

  // Spawn Signal-Obeying Crosswalk Pedestrians on key Gangnam Crosswalks (optimized for high FPS!)
  if (world.crosswalkZones) {
    world.crosswalkZones.slice(0, 48).forEach((cw, cwIdx) => {
      const pedsPerCrosswalk = cwIdx < 8 ? 3 : 1;
      for (let k = 0; k < pedsPerCrosswalk; k++) {
        const mesh = createPedestrianMesh(shirtPalette[(cwIdx * 3 + k) % shirtPalette.length]);
        pedestrianGroup.add(mesh);
        const startAtA = k % 2 === 0;
        // Spread slightly laterally across the zebra crosswalk width
        const dx = cw.bx - cw.ax;
        const dz = cw.bz - cw.az;
        const l = Math.hypot(dx, dz) || 1;
        const perpX = -dz / l;
        const perpZ = dx / l;
        const lat = ((k % 3) - 1) * 1.1;
        pedestrians.push({
          mesh,
          ax: cw.ax + perpX * lat,
          az: cw.az + perpZ * lat,
          bx: cw.bx + perpX * lat,
          bz: cw.bz + perpZ * lat,
          t: startAtA ? 0.02 : 0.98,
          dir: startAtA ? 1 : -1,
          speed: 1.85 + (k % 3) * 0.25,
          ttl: Infinity,
          crosswalk: cw, // Links this pedestrian to the live traffic light!
        });
      }
    });
  }

  // 3. Construction Roadblocks & Confetti VFX Containers
  const roadblocks = []; // { key, group, x, z, ttl }
  const roadblockGroup = new THREE.Group();
  simGroup.add(roadblockGroup);

  const particles = []; // 3D confetti bursts
  const particleGroup = new THREE.Group();
  simGroup.add(particleGroup);

  const floatingRatings = []; // { x, y, z, text, ttl } for HTML overlay

  function spawnConfettiBurst(x, z, isDelivery = true) {
    const colors = isDelivery
      ? [0xffbe0b, 0x00f59b, 0x3a86ff, 0xff006e]
      : [0x1ee68a, 0x00bbf9, 0xfee440];
    for (let i = 0; i < 22; i++) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.24, 0.08),
        new THREE.MeshBasicMaterial({ color: colors[i % colors.length] })
      );
      mesh.position.set(x, 1.5, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 4.2;
      particleGroup.add(mesh);
      particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 4.5 + Math.random() * 4.5,
        vz: Math.sin(ang) * spd,
        ttl: 1.55,
      });
    }
    if (isDelivery) {
      floatingRatings.push({
        id: `rate_${Date.now()}_${Math.random()}`,
        x,
        y: 2.8,
        z,
        text: '🎉 배달 완료! ⭐ 5.0',
        ttl: 3.2,
      });
    }
  }

  // 4. Create 20 Autonomous `deliverybot2.glb` Fleet Units serving all 32 Gangnam Stores
  const ROBOT_COUNT = 20;
  const robots = [];
  const routeLinesGroup = new THREE.Group();
  simGroup.add(routeLinesGroup);

  // Build glowing animated chevron texture for 3D Robot Route Ribbons (clearly visible on both street & overview zoom!)
  function makeRouteChevronTexture(primaryHex, glowHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);

    // Glowing translucent lane track
    const grad = ctx.createLinearGradient(0, 0, 128, 0);
    grad.addColorStop(0.0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.18, glowHex);
    grad.addColorStop(0.5, primaryHex);
    grad.addColorStop(0.82, glowHex);
    grad.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    // Crisp bright forward arrow chevron pointing toward +V
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(28, 92);
    ctx.lineTo(64, 34);
    ctx.lineTo(100, 92);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildPathRibbonGeometry(pts, halfWidth, yHeight, tileMeters = 3.2) {
    if (!pts || pts.length < 2) return null;
    const positions = [];
    const uvs = [];
    const indices = [];
    let distAccum = 0;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i > 0) {
        distAccum += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      }
      let tx = 0;
      let tz = 0;
      if (i < pts.length - 1) {
        const dx = pts[i + 1].x - p.x;
        const dz = pts[i + 1].z - p.z;
        const l = Math.hypot(dx, dz) || 1;
        tx += dx / l;
        tz += dz / l;
      }
      if (i > 0) {
        const dx = p.x - pts[i - 1].x;
        const dz = p.z - pts[i - 1].z;
        const l = Math.hypot(dx, dz) || 1;
        tx += dx / l;
        tz += dz / l;
      }
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;

      const nx = -tz;
      const nz = tx;

      positions.push(
        p.x - nx * halfWidth,
        yHeight,
        p.z - nz * halfWidth,
        p.x + nx * halfWidth,
        yHeight,
        p.z + nz * halfWidth
      );
      const vCoord = distAccum / tileMeters;
      uvs.push(0, vCoord, 1, vCoord);

      if (i < pts.length - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        // Counter-clockwise upward-facing winding
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  const activeRouteTex = makeRouteChevronTexture('rgba(0, 245, 212, 0.92)', 'rgba(14, 165, 233, 0.42)');
  const activeRouteMat = new THREE.MeshBasicMaterial({
    map: activeRouteTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });
  const activeRouteMesh = new THREE.Mesh(new THREE.BufferGeometry(), activeRouteMat);
  activeRouteMesh.frustumCulled = false;
  activeRouteMesh.visible = false;
  routeLinesGroup.add(activeRouteMesh);

  const fleetRouteTex = makeRouteChevronTexture('rgba(56, 189, 248, 0.65)', 'rgba(56, 189, 248, 0.18)');
  const fleetRouteMat = new THREE.MeshBasicMaterial({
    map: fleetRouteTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  // Customer Destination Pin 3D Marker for Selected Robot
  const destMarkerGroup = new THREE.Group();
  const destRing = new THREE.Mesh(
    new THREE.RingGeometry(1.4, 1.9, 32),
    new THREE.MeshBasicMaterial({ color: 0xff006e, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  destRing.rotation.x = -Math.PI / 2;
  const destBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 9, 12),
    new THREE.MeshBasicMaterial({ color: 0xff4d8d, transparent: true, opacity: 0.45 })
  );
  destBeam.position.y = 4.5;
  destMarkerGroup.add(destRing, destBeam);
  destMarkerGroup.visible = false;
  simGroup.add(destMarkerGroup);

  for (let i = 0; i < ROBOT_COUNT; i++) {
    const store = world.stores[i % world.stores.length];
    const startNode = roadGraph.nodes.get(store.nodeId) || roadGraph.findNearestLegalNode(store.x, store.z);

    const visual = instantiateRobotModel();
    const sx = startNode ? startNode.x : store.queueSlots[0].x;
    const sz = startNode ? startNode.z : store.queueSlots[0].z;
    visual.root.position.set(sx, 0.16, sz);
    simGroup.add(visual.root);

    // Clearly visible 3D Route Ribbon Mesh for each robot
    const fleetLine = new THREE.Mesh(new THREE.BufferGeometry(), fleetRouteMat);
    fleetLine.frustumCulled = false;
    fleetLine.visible = false;
    routeLinesGroup.add(fleetLine);

    robots.push({
      id: `G-BOT ${String(i + 1).padStart(2, '0')}`,
      index: i,
      visual,
      fleetLine,
      x: sx,
      z: sz,
      heading: 0,
      speed: 0,
      baseMaxSpeed: 9.5, // Scaled simulation urban speed (~9.5 m/s sim visual pace so routes across Gangnam feel lively!)
      battery: i === 5 ? 26 : 68 + ((i * 7) % 31),
      state: 'IDLE', // IDLE | TO_PICKUP | PICKUP_QUEUE | PICKING_UP | TO_DELIVERY | ARRIVED_CUSTOMER | TO_CHARGER | CHARGING
      statusEmoji: '🛰️',
      statusText: '배차 대기 순찰',
      lidAngle: 0,
      targetLidAngle: 0,
      lateralOffset: 0,
      avoidTimer: 0,
      avoidObstaclePos: null,
      signalWaitSec: 0,
      rerouteFlashTimer: 0,
      delayBoost: false,
      waypoints: [],
      wpIndex: 0,
      currentNodeId: startNode.id,
      orders: [], // Array of 1 order (single) or up to 2 orders (bundled dispatch!)
      activeStore: null,
      assignedBay: null,
      activeCharger: null,
      stateTimer: 0,
      pushLogs: [
        { time: '방금', text: '자율주행 관제 시스템 연결 완료 🛰️' },
      ],
    });
  }

  // 5. Simulation State, KPIs & Dispatch Modes
  const simState = {
    simTime: 0,
    speedMultiplier: 1,
    paused: false,
    dispatchMode: 'SINGLE', // 'SINGLE' (최근접 단건 배차) | 'BUNDLE' (다건 묶음 배차)
    peakTimeMode: false,
    rainMode: false,
    showHeatmap: false,
    customerOnlyMode: false, // 배민·쿠팡이츠 스타일: 내 주문 로봇만 보기 모드!
    selectedRobotId: robots[0].id,
    pendingOrders: [],
    orderSeq: 100,
    metrics: {
      completedOrders: 18, // Warm-start realistic baseline for Gangnam shift
      totalDeliverySec: 18 * 142,
      onTimeCount: 17,
      totalRevenueKRW: 18 * 4600,
      signalStops: 0,
      obstacleDodges: 0,
      reroutes: 0,
      bundledDeliveries: 0,
    },
  };

  function pushRobotNotification(robot, text) {
    const mins = Math.floor(simState.simTime / 60);
    const secs = Math.floor(simState.simTime % 60);
    const stamp = `${String(12 + Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    if (robot.pushLogs.length > 0 && robot.pushLogs[0].text === text) return;
    robot.pushLogs.unshift({ time: stamp, text });
    if (robot.pushLogs.length > 8) robot.pushLogs.pop();
  }

  function createOrder(preferredStore = null) {
    simState.orderSeq++;
    // Bias popular orders during Peak Time toward 강남 브루 카페 & 쉐이크버거 & 역삼 그린보울 to showcase realistic 2-bay pickup queues!
    let store = preferredStore;
    if (!store) {
      if (simState.peakTimeMode && Math.random() < 0.58) {
        store = world.stores[Math.floor(Math.random() * 3)];
      } else {
        store = world.stores[Math.floor(Math.random() * world.stores.length)];
      }
    }
    const dropNode = roadGraph.pickRandomDeliveryNode(store.x, store.z, 220, 1050);
    const menu = MENU_CATALOG[simState.orderSeq % MENU_CATALOG.length];
    const place = CUSTOMER_PLACES[simState.orderSeq % CUSTOMER_PLACES.length];
    const dist = Math.hypot(dropNode.x - store.x, dropNode.z - store.z);
    const slaBudgetSec = Math.max(75, (dist / 7.5) * 1.65 + 32);

    const order = {
      id: `ORD-${simState.orderSeq}`,
      store,
      dropNodeId: dropNode.id,
      dropX: dropNode.x,
      dropZ: dropNode.z,
      menuTitle: menu[0],
      menuSub: menu[1],
      customerPlace: place,
      createdAt: simState.simTime,
      slaBudgetSec,
      feeKRW: Math.round(3800 + dist * 1.4),
      pickedUp: false,
    };
    store.orderCount++;
    simState.pendingOrders.push(order);
    return order;
  }

  function setRobotPathToNode(robot, targetNodeId, exactEndPos = null) {
    const startNode = roadGraph.findNearestLegalNode(robot.x, robot.z, true);
    if (!startNode) return false;
    robot.currentNodeId = startNode.id;
    const routeSeed = robot.index * 17 + simState.orderSeq + Math.floor(simState.simTime * 0.2);
    const path = roadGraph.findPath(startNode.id, targetNodeId, true, routeSeed);
    if (!path || path.length === 0) {
      // Never draw a cross-asphalt straight fallback line!
      robot.waypoints = [{ id: startNode.id, x: startNode.x, z: startNode.z, kind: 'sidewalk', isSidewalkNode: true }];
      robot.wpIndex = 0;
      updateFleetRouteLine(robot);
      return false;
    }
    if (exactEndPos) {
      const lastWp = path[path.length - 1];
      // Only append exact dock/pad coordinate if the straight connector stays strictly off car asphalt!
      if (!roadGraph.segmentTouchesAsphalt(lastWp.x, lastWp.z, exactEndPos.x, exactEndPos.z, 0.1)) {
        path.push({
          id: targetNodeId,
          rawX: exactEndPos.x,
          rawZ: exactEndPos.z,
          x: exactEndPos.x,
          z: exactEndPos.z,
          kind: 'dock',
          isDockNode: true,
        });
      }
    }
    robot.waypoints = path;
    robot.wpIndex = 0;
    updateFleetRouteLine(robot);
    return true;
  }

  function updateFleetRouteLine(robot, widthBoost = 1.0) {
    if (!robot.waypoints || robot.wpIndex >= robot.waypoints.length) {
      robot.fleetLine.visible = false;
      return;
    }
    const pts = [{ x: robot.x, z: robot.z }];
    for (let i = robot.wpIndex; i < robot.waypoints.length; i++) {
      pts.push({ x: robot.waypoints[i].x, z: robot.waypoints[i].z });
    }
    const geo = buildPathRibbonGeometry(pts, 0.42 * widthBoost, 0.39, 3.6);
    robot.fleetLine.geometry.dispose();
    if (geo) {
      robot.fleetLine.geometry = geo;
      robot.fleetLine.visible = true;
    } else {
      robot.fleetLine.geometry = new THREE.BufferGeometry();
      robot.fleetLine.visible = false;
    }
  }

  /**
   * Dispatch Engine: Compares `SINGLE` (최근접 단건 배차) vs `BUNDLE` (다건 묶음 배차)
   */
  function runDispatchCycle() {
    if (simState.pendingOrders.length === 0) return;

    const idleRobots = robots.filter((r) => r.state === 'IDLE' && r.battery > 22);
    if (idleRobots.length === 0) return;

    while (simState.pendingOrders.length > 0 && idleRobots.length > 0) {
      const order = simState.pendingOrders.shift();
      // Find nearest available robot to order's store
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < idleRobots.length; i++) {
        const r = idleRobots[i];
        const d = Math.hypot(r.x - order.store.x, r.z - order.store.z);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const robot = idleRobots.splice(bestIdx, 1)[0];
      robot.orders = [order];

      // If in BUNDLE (`다건 묶음 배차`) mode, bundle a 2nd order from the same or nearby (<280m) store!
      if (simState.dispatchMode === 'BUNDLE') {
        const bundleIdx = simState.pendingOrders.findIndex(
          (o2) =>
            o2.store.id === order.store.id ||
            Math.hypot(o2.store.x - order.store.x, o2.store.z - order.store.z) < 280
        );
        if (bundleIdx !== -1) {
          const secondOrder = simState.pendingOrders.splice(bundleIdx, 1)[0];
          robot.orders.push(secondOrder);
          simState.metrics.bundledDeliveries++;
        } else if (Math.random() < 0.65) {
          // Synthesize a paired nearby order at same store so user toggling Bundle Mode sees immediate multi-drop bundling!
          const paired = createOrder(order.store);
          simState.pendingOrders.pop();
          robot.orders.push(paired);
          simState.metrics.bundledDeliveries++;
        }
      }

      startStorePickupLeg(robot, robot.orders[0]);
    }
  }

  function startStorePickupLeg(robot, order) {
    robot.activeStore = order.store;
    robot.state = 'TO_PICKUP';
    const isBundle = robot.orders.length > 1;
    robot.statusEmoji = isBundle ? '📦' : order.store.badge;
    robot.statusText = `${order.store.name.slice(2)} 픽업 이동${isBundle ? ' (2건 묶음)' : ''}`;
    robot.targetLidAngle = 0;
    setRobotPathToNode(robot, order.store.nodeId, {
      x: order.store.queueSlots[0].x,
      z: order.store.queueSlots[0].z,
    });
    pushRobotNotification(
      robot,
      `${order.store.name} 배차 완료! 매장으로 자율주행 출발합니다${isBundle ? ' (다건 묶음 배차)' : ''}`
    );
  }

  function tryAcquirePickupBay(robot, store) {
    const freeBay = store.baySlots.find((b) => b.occupant === null);
    if (freeBay && (store.waitingQueue.length === 0 || store.waitingQueue[0] === robot.id)) {
      if (store.waitingQueue[0] === robot.id) store.waitingQueue.shift();
      freeBay.occupant = robot.id;
      robot.assignedBay = freeBay;
      robot.state = 'PICKING_UP';
      robot.stateTimer = 4.2; // 4.2s lid-open cargo loading animation!
      robot.targetLidAngle = -0.82; // Open cargo `top` lid!
      robot.visual.parcelMesh.visible = true;
      robot.x = freeBay.x;
      robot.z = freeBay.z;
      robot.statusEmoji = '🍔';
      robot.statusText = `${store.name.slice(2)} 적재 중...`;
      pushRobotNotification(robot, `${store.name} 픽업 도킹 완료 — 적재함 오픈 및 음식 적재 중 📦`);
      return true;
    }
    // Otherwise enter physical store pickup queue!
    if (!store.waitingQueue.includes(robot.id)) {
      store.waitingQueue.push(robot.id);
    }
    const qRank = store.waitingQueue.indexOf(robot.id);
    const slot = store.queueSlots[Math.min(qRank, store.queueSlots.length - 1)];
    robot.state = 'PICKUP_QUEUE';
    robot.statusEmoji = '⏳';
    robot.statusText = `픽업 존 대기열 #${qRank + 1} (만차)`;
    robot.waypoints = [{ id: store.nodeId, x: slot.x, z: slot.z }];
    robot.wpIndex = 0;
    pushRobotNotification(robot, `매장 앞 픽업 베이 만차(2/2) — 대기열 #${qRank + 1}번에서 순번 대기 중`);
    return false;
  }

  function releasePickupBay(robot) {
    if (robot.assignedBay) {
      robot.assignedBay.occupant = null;
      robot.assignedBay = null;
    }
    if (robot.activeStore) {
      const idx = robot.activeStore.waitingQueue.indexOf(robot.id);
      if (idx !== -1) robot.activeStore.waitingQueue.splice(idx, 1);
    }
  }

  function startDeliveryLeg(robot) {
    const nextDelivery = robot.orders.find((o) => o.pickedUp && !o.delivered);
    if (!nextDelivery) {
      checkBatteryOrIdle(robot);
      return;
    }
    robot.state = 'TO_DELIVERY';
    robot.targetLidAngle = 0;
    const elapsed = simState.simTime - nextDelivery.createdAt;
    robot.delayBoost = elapsed > nextDelivery.slaBudgetSec * 0.72;
    robot.statusEmoji = robot.delayBoost ? '💨' : '🚀';
    robot.statusText = robot.delayBoost
      ? `지연방지 부스트 → ${nextDelivery.customerPlace.slice(0, 8)}`
      : `배달 주행 → ${nextDelivery.customerPlace.slice(0, 8)}`;
    setRobotPathToNode(robot, nextDelivery.dropNodeId, {
      x: nextDelivery.dropX,
      z: nextDelivery.dropZ,
    });
    pushRobotNotification(
      robot,
      `픽업 완료! [${nextDelivery.customerPlace}] 고객님에게 출발합니다 💨`
    );
  }

  function sendToNearestCharger(robot) {
    releasePickupBay(robot);
    let best = world.chargers[0];
    let bestD = Infinity;
    for (const c of world.chargers) {
      const d = Math.hypot(c.x - robot.x, c.z - robot.z);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    robot.activeCharger = best;
    robot.state = 'TO_CHARGER';
    robot.targetLidAngle = 0;
    robot.statusEmoji = '🔋';
    robot.statusText = `배터리 부족(${Math.round(robot.battery)}%) · 충전소 복귀`;
    const pad = best.pads[robot.index % best.pads.length];
    setRobotPathToNode(robot, best.nodeId, { x: pad.x, z: pad.z });
    pushRobotNotification(robot, `⚠️ 배터리 ${Math.round(robot.battery)}% 이하 감지 — ${best.name}으로 긴급 복귀`);
  }

  function checkBatteryOrIdle(robot) {
    robot.orders = [];
    robot.delayBoost = false;
    robot.targetLidAngle = 0;
    robot.visual.parcelMesh.visible = false;
    if (robot.battery <= 22) {
      sendToNearestCharger(robot);
    } else {
      robot.state = 'IDLE';
      robot.statusEmoji = '🛰️';
      robot.statusText = '배차 대기 순찰 중';
      const roamNode = roadGraph.pickRandomDeliveryNode(robot.x, robot.z, 120, 450);
      setRobotPathToNode(robot, roamNode.id);
    }
  }

  /**
   * Customer App Action: Manually (or automatically on timeout) unlocks & opens `deliverybot2.glb` cargo lid!
   */
  function triggerCustomerLidOpen(robotId = simState.selectedRobotId) {
    const robot = robots.find((r) => r.id === robotId);
    if (!robot) return false;

    if (robot.state === 'ARRIVED_CUSTOMER') {
      completeCurrentDelivery(robot, true);
      return true;
    } else {
      // Allow interactive lid preview test anytime from Customer App!
      robot.targetLidAngle = robot.targetLidAngle < -0.2 ? 0 : -0.82;
      pushRobotNotification(
        robot,
        robot.targetLidAngle < -0.2
          ? '🔓 원격 적재함 도어 테스트 오픈 실행'
          : '🔒 적재함 도어 잠금 완료'
      );
      return true;
    }
  }

  function completeCurrentDelivery(robot, byUserClick = false) {
    const activeOrder = robot.orders.find((o) => o.pickedUp && !o.delivered);
    if (activeOrder) {
      activeOrder.delivered = true;
      if (activeOrder.store.orderCount > 0) activeOrder.store.orderCount--;
      const duration = Math.max(48, simState.simTime - activeOrder.createdAt);
      simState.metrics.completedOrders++;
      simState.metrics.totalDeliverySec += duration;
      if (duration <= activeOrder.slaBudgetSec * 1.15) {
        simState.metrics.onTimeCount++;
      }
      simState.metrics.totalRevenueKRW += activeOrder.feeKRW;
    }

    robot.targetLidAngle = -0.85;
    robot.visual.parcelMesh.visible = false;
    spawnConfettiBurst(robot.x, robot.z, true);
    robot.statusEmoji = '⭐';
    robot.statusText = byUserClick ? '고객 앱 문열기 수령 완료! ⭐5.0' : '배달 수령 완료! ⭐5.0';
    pushRobotNotification(
      robot,
      byUserClick
        ? '🔓 고객님이 앱에서 적재함 문을 열어 음식을 수령했습니다! (평점 ⭐ 5.0)'
        : '🎉 배달 수령 완료! 고객 만족도 ⭐ 5.0 기록'
    );

    // Check if bundled 2nd order remains!
    const remaining = robot.orders.find((o) => o.pickedUp && !o.delivered);
    if (remaining) {
      startDeliveryLeg(robot);
    } else {
      checkBatteryOrIdle(robot);
    }
  }

  // 6. Chaos Engineering & Edge-Case Triggers!

  /**
   * 🚧 전방 도로 공사 발생: Drops a 3D construction zone right ahead of the selected/active robot
   * and triggers instant A* detour rerouting!
   */
  function triggerConstructionAhead() {
    let targetRobot = robots.find((r) => r.id === simState.selectedRobotId);
    if (!targetRobot || targetRobot.waypoints.length - targetRobot.wpIndex < 3) {
      targetRobot = robots.find((r) => r.waypoints.length - r.wpIndex >= 3) || robots[0];
    }
    const lookIdx = Math.min(targetRobot.waypoints.length - 2, targetRobot.wpIndex + 2);
    if (lookIdx < 0 || !targetRobot.waypoints[lookIdx] || !targetRobot.waypoints[lookIdx + 1]) return null;

    const wpA = targetRobot.waypoints[lookIdx];
    const wpB = targetRobot.waypoints[lookIdx + 1];
    const key = edgeKey(wpA.id, wpB.id);
    const bx = ((wpA.rawX ?? wpA.x) + (wpB.rawX ?? wpB.x)) * 0.5;
    const bz = ((wpA.rawZ ?? wpA.z) + (wpB.rawZ ?? wpB.z)) * 0.5;

    roadGraph.blockedEdges.set(key, { key, x: bx, z: bz });

    // Build vivid 3D Construction Zone (Barricade + Cones + Pulsing Amber Hazard Ring)
    const g = new THREE.Group();
    g.position.set(bx, 0.12, bz);

    const barMat = new THREE.MeshStandardMaterial({ color: 0xff7b00, roughness: 0.5 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.65, 0.35), barMat);
    board.position.y = 0.85;
    board.castShadow = true;
    const board2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.68, 0.38), stripeMat);
    board2.position.y = 0.85;
    g.add(board, board2);

    for (const cx of [-2.4, -1.1, 1.1, 2.4]) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.85, 10),
        new THREE.MeshStandardMaterial({ color: 0xff5400, emissive: 0x771100, roughness: 0.45 })
      );
      cone.position.set(cx, 0.42, 1.1);
      cone.castShadow = true;
      g.add(cone);
    }

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffbe0b })
    );
    beacon.position.set(0, 1.4, 0);
    g.add(beacon);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 3.8, 32),
      new THREE.MeshBasicMaterial({ color: 0xff595e, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);

    roadblockGroup.add(g);
    roadblocks.push({ key, group: g, beacon, ring, x: bx, z: bz, ttl: 45 });

    // Reroute every robot whose upcoming path crosses this blocked edge!
    for (const r of robots) {
      let affected = r.id === targetRobot.id;
      for (let k = Math.max(0, r.wpIndex - 1); k < r.waypoints.length - 1; k++) {
        if (edgeKey(r.waypoints[k].id, r.waypoints[k + 1].id) === key) {
          affected = true;
          break;
        }
      }
      if (affected && r.waypoints.length > 0) {
        const destWp = r.waypoints[r.waypoints.length - 1];
        setRobotPathToNode(r, destWp.id, { x: destWp.x, z: destWp.z });
        r.rerouteFlashTimer = 4.5;
        r.statusEmoji = '🚧';
        r.statusText = '전방 도로공사 감지! 우회 경로 재탐색';
        simState.metrics.reroutes++;
        pushRobotNotification(r, '🚧 전방 도로 공사 구간 감지! 실시간 A* 우회 경로로 재탐색 완료');
      }
    }

    return { x: bx, z: bz, robot: targetRobot };
  }

  /**
   * 🚶 돌발 보행자 길막: Spawns pedestrians directly in the forward path of the selected robot
   * so user can immediately observe 3D LiDAR detection & smooth lateral swerve maneuver!
   */
  function triggerPedestrianObstacle() {
    const r = robots.find((rb) => rb.id === simState.selectedRobotId) || robots[0];
    const fwdX = Math.sin(r.heading);
    const fwdZ = Math.cos(r.heading);
    const sideX = Math.cos(r.heading);
    const sideZ = -Math.sin(r.heading);

    for (const offset of [-0.5, 0.7]) {
      const px = r.x + fwdX * 6.5 + sideX * offset;
      const pz = r.z + fwdZ * 6.5 + sideZ * offset;
      const mesh = createPedestrianMesh(0xef4444);
      pedestrianGroup.add(mesh);
      pedestrians.push({
        mesh,
        ax: px - sideX * 1.4,
        az: pz - sideZ * 1.4,
        bx: px + sideX * 1.4,
        bz: pz + sideZ * 1.4,
        t: 0.5,
        dir: 1,
        speed: 0.65,
        ttl: 18.0,
      });
    }
    pushRobotNotification(r, '🚶 전방 돌발 보행자 출현! LiDAR 정밀 스캔 및 회피 기동 준비');
    return r;
  }

  /**
   * 🔋 배터리 강제 방전 테스트: Drops selected robot battery to 15% and triggers immediate charging return!
   */
  function triggerLowBatteryEmergency() {
    const r = robots.find((rb) => rb.id === simState.selectedRobotId) || robots[0];
    r.battery = 15;
    sendToNearestCharger(r);
    return r;
  }

  // Seed diverse initial Gangnam orders across many different stores & districts so robots fan out across all crosswalks!
  createOrder(world.stores[0]);
  createOrder(world.stores[0]);
  for (let i = 1; i < 16; i++) {
    createOrder(world.stores[(i * 2) % world.stores.length]);
  }
  runDispatchCycle();

  /**
   * 🛍️ 배민·쿠팡이츠 고객 모드: 내 주문 로봇 1대만 3D 화면에 표시 (나머지 로봇 및 경로 숨김)
   */
  function setCustomerOnlyMode(enabled) {
    simState.customerOnlyMode = enabled;
    const sel = robots.find((r) => r.id === simState.selectedRobotId) || robots[0];
    if (enabled && sel && (sel.state === 'IDLE' || sel.orders.length === 0)) {
      // Auto-assign a live order to MY robot immediately so customer sees active pickup -> delivery!
      const myOrder = createOrder(world.stores[0]);
      simState.pendingOrders.pop();
      sel.orders = [myOrder];
      startStorePickupLeg(sel, myOrder);
    }
    for (const r of robots) {
      const visible = !enabled || r.id === sel.id;
      r.visual.root.visible = visible;
      if (!visible) r.fleetLine.visible = false;
    }
    return sel;
  }

  let orderSpawnTimer = 0;
  let routeRebuildAccum = 0;

  // 7. Per-Frame Autonomous Simulation Loop
  function update(rawDt, camDistance) {
    if (simState.paused) return;
    const dt = Math.min(0.08, rawDt) * simState.speedMultiplier;
    simState.simTime += dt;

    // Periodic incoming Gangnam food orders (2.2x surge in Peak Time, 1.8x in Heavy Rain!)
    orderSpawnTimer += dt;
    const baseInterval = simState.peakTimeMode ? 1.5 : simState.rainMode ? 2.1 : 3.6;
    if (orderSpawnTimer >= baseInterval) {
      orderSpawnTimer = 0;
      if (simState.pendingOrders.length < 28) {
        createOrder();
      }
      runDispatchCycle();
    }

    // Update walking 3D pedestrians
    for (let i = pedestrians.length - 1; i >= 0; i--) {
      const p = pedestrians[i];
      if (p.ttl !== Infinity) {
        p.ttl -= dt;
        if (p.ttl <= 0) {
          pedestrianGroup.remove(p.mesh);
          pedestrians.splice(i, 1);
          continue;
        }
      }
      const segLen = Math.hypot(p.bx - p.ax, p.bz - p.az) || 1;
      // Crosswalk pedestrians obey BOTH the live traffic signal AND check for any clearing vehicle so zero collisions occur!
      let canWalk = true;
      if (p.crosswalk) {
        const atStartCurb = (p.dir === 1 && p.t <= 0.06) || (p.dir === -1 && p.t >= 0.94);
        if (atStartCurb) {
          const st = roadGraph.getSignalState(p.crosswalk.signal, simState.simTime);
          const pedLight = p.crosswalk.isAxisA ? st.pedA : st.pedB;
          if (pedLight !== 'GREEN') {
            canWalk = false;
          } else if (world.vehicles) {
            // Even on green, wait a moment if a car/bus is still clearing the crosswalk right in front!
            const px = p.mesh.position.x;
            const pz = p.mesh.position.z;
            for (let vi = 0; vi < world.vehicles.length; vi++) {
              const v = world.vehicles[vi];
              if (Math.hypot(v.x - px, v.z - pz) < v.radius + 5.5) {
                canWalk = false;
                break;
              }
            }
          }
        }
      }
      if (canWalk) {
        p.t += ((p.speed * dt) / segLen) * p.dir;
        if (p.t >= 1) {
          p.t = 1;
          p.dir = -1;
        } else if (p.t <= 0) {
          p.t = 0;
          p.dir = 1;
        }
      }
      const wx = p.ax + (p.bx - p.ax) * p.t;
      const wz = p.az + (p.bz - p.az) * p.t;
      const bob = canWalk ? Math.abs(Math.sin(simState.simTime * 7 + i)) * 0.06 : 0;
      p.mesh.position.set(wx, 0.32 + bob, wz);
      p.mesh.rotation.y = Math.atan2((p.bx - p.ax) * p.dir, (p.bz - p.az) * p.dir);
    }

    // Update expiring roadwork construction blocks
    for (let i = roadblocks.length - 1; i >= 0; i--) {
      const rb = roadblocks[i];
      rb.ttl -= dt;
      rb.beacon.material.color.setHex(Math.sin(simState.simTime * 12) > 0 ? 0xffbe0b : 0xff2a2a);
      rb.ring.scale.setScalar(1.0 + 0.1 * Math.sin(simState.simTime * 5));
      if (rb.ttl <= 0) {
        roadGraph.blockedEdges.delete(rb.key);
        roadblockGroup.remove(rb.group);
        roadblocks.splice(i, 1);
      }
    }

    // Update Confetti Particles & Floating ⭐ 5.0 Badges
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.ttl -= dt;
      if (pt.ttl <= 0) {
        particleGroup.remove(pt.mesh);
        particles.splice(i, 1);
        continue;
      }
      pt.vy -= 9.8 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.15, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += dt * 6;
      pt.mesh.rotation.y += dt * 5;
    }
    for (let i = floatingRatings.length - 1; i >= 0; i--) {
      floatingRatings[i].ttl -= dt;
      floatingRatings[i].y += dt * 1.1;
      if (floatingRatings[i].ttl <= 0) floatingRatings.splice(i, 1);
    }

    // Animate scrolling forward chevrons along all 3D robot route ribbons!
    activeRouteTex.offset.y = -(simState.simTime * 1.65) % 1;
    fleetRouteTex.offset.y = -(simState.simTime * 1.1) % 1;
    routeRebuildAccum += rawDt;
    const shouldRebuildRoutes = routeRebuildAccum >= 0.22; // Throttle BufferGeometry rebuild to ~4.5Hz (13x less GPU/GC churn!)
    if (shouldRebuildRoutes) routeRebuildAccum = 0;

    // Zoom-adaptive visibility scale so robots & route ribbons look natural at 15m street view AND clearly visible at 2200m Gangnam map view
    const overviewBoost = THREE.MathUtils.clamp((camDistance - 160) / 550, 0, 1);
    const routeWidthBoost = 1.0 + overviewBoost * 5.2;

    // Update Every Autonomous Robot
    for (const r of robots) {
      if (r.rerouteFlashTimer > 0) r.rerouteFlashTimer = Math.max(0, r.rerouteFlashTimer - dt);

      // Animate Cargo Lid (`top` mesh) smoothly
      r.lidAngle += (r.targetLidAngle - r.lidAngle) * Math.min(1, dt * 7.5);
      if (r.visual.lidPivot) {
        r.visual.lidPivot.rotation.x = r.lidAngle;
      }

      // State-specific Stationary Timers
      if (r.state === 'PICKING_UP') {
        r.speed = 0;
        r.avoidTimer = 0;
        r.signalWaitSec = 0;
        r.stateTimer -= dt;
        if (r.stateTimer <= 0) {
          for (const o of r.orders) {
            if (o.store.id === r.activeStore.id) o.pickedUp = true;
          }
          releasePickupBay(r);
          spawnConfettiBurst(r.x, r.z, false);

          // Check if a bundled 2nd order is at a DIFFERENT nearby store!
          const unpicked = r.orders.find((o) => !o.pickedUp);
          if (unpicked) {
            startStorePickupLeg(r, unpicked);
          } else {
            startDeliveryLeg(r);
          }
        }
      } else if (r.state === 'PICKUP_QUEUE') {
        // Check if one of the store's 2 bays opened up!
        if (r.activeStore) {
          const freeBay = r.activeStore.baySlots.find((b) => b.occupant === null);
          if (freeBay && r.activeStore.waitingQueue[0] === r.id) {
            tryAcquirePickupBay(r, r.activeStore);
          } else {
            const qRank = Math.max(0, r.activeStore.waitingQueue.indexOf(r.id));
            const slot = r.activeStore.queueSlots[Math.min(qRank, r.activeStore.queueSlots.length - 1)];
            r.waypoints = [{ id: r.activeStore.nodeId, x: slot.x, z: slot.z }];
            r.wpIndex = 0;
            r.statusText = `픽업 존 대기열 #${qRank + 1} (앞 베이 만차)`;
          }
        }
      } else if (r.state === 'ARRIVED_CUSTOMER') {
        r.speed = 0;
        r.stateTimer -= dt;
        // Wait up to 9s for user to click "🔓 적재함 문 열기" in Customer App, then auto-complete so fleet keeps flowing!
        if (r.stateTimer <= 0) {
          completeCurrentDelivery(r, false);
        }
      } else if (r.state === 'CHARGING') {
        r.speed = 0;
        r.battery = Math.min(100, r.battery + dt * 11.5);
        r.statusEmoji = '⚡';
        r.statusText = `무선 급속 충전 중 (${Math.round(r.battery)}%)`;
        if (r.battery >= 99.5) {
          r.battery = 100;
          pushRobotNotification(r, '🔋 배터리 100% 완충 완료! 배차 시스템에 복귀합니다');
          checkBatteryOrIdle(r);
        }
      }

      // Autonomous Navigation Movement + Traffic Signal Waiting + LiDAR Obstacle Avoidance
      const canMoveStates =
        r.state === 'TO_PICKUP' ||
        r.state === 'TO_DELIVERY' ||
        r.state === 'TO_CHARGER' ||
        r.state === 'IDLE' ||
        r.state === 'PICKUP_QUEUE';

      let isWaitingSignal = false;
      let isYieldingVehicle = false;
      let isDodgingObstacle = false;

      if (canMoveStates && r.waypoints && r.wpIndex < r.waypoints.length) {
        const target = r.waypoints[r.wpIndex];
        const dx = target.x - r.x;
        const dz = target.z - r.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 1.35) {
          r.wpIndex++;
          if (r.wpIndex >= r.waypoints.length) {
            // Reached leg destination!
            if (r.state === 'TO_PICKUP' && r.activeStore) {
              tryAcquirePickupBay(r, r.activeStore);
            } else if (r.state === 'TO_DELIVERY') {
              r.state = 'ARRIVED_CUSTOMER';
              r.stateTimer = 8.5;
              r.statusEmoji = '📍';
              r.statusText = '목적지 도착 · 앱 문열기 대기';
              const curOrd = r.orders.find((o) => o.pickedUp && !o.delivered);
              pushRobotNotification(
                r,
                `📍 [${curOrd?.customerPlace || '고객 위치'}] 도착! 고객 앱에서 '문 열기'를 눌러주세요`
              );
            } else if (r.state === 'TO_CHARGER') {
              r.state = 'CHARGING';
              pushRobotNotification(r, `⚡ ${r.activeCharger?.name || '충전 허브'} 도킹 — 무선 충전 시작`);
            } else if (r.state === 'IDLE') {
              checkBatteryOrIdle(r);
            }
          }
        } else {
          const dirX = dx / dist;
          const dirZ = dz / dist;
          const desiredHeading = Math.atan2(dirX, dirZ);

          // A) Check Traffic Light Signal using EXACT ground LED metadata (`cwSignal`, `cwIsAxisA`)
          //    ONLY when actually stepping onto a real rendered crosswalk (`cw_A -> cw_B`)!
          const prevWp = r.wpIndex > 0 ? r.waypoints[r.wpIndex - 1] : null;
          const isEnteringCrosswalk =
            prevWp && prevWp.isExactCrosswalk && target.isExactCrosswalk && target.kind === 'crosswalk';
          const distFromCurb = prevWp ? Math.hypot(r.x - prevWp.x, r.z - prevWp.z) : 99;

          if (isEnteringCrosswalk && distFromCurb < 3.6) {
            const sigCheck = target.cwSignal
              ? roadGraph.checkCrosswalkSignalExact(target.cwSignal, target.cwIsAxisA, simState.simTime)
              : roadGraph.checkCrosswalkSignal(target.id, dirX, dirZ, simState.simTime);
            if (sigCheck && !sigCheck.canCross) {
              isWaitingSignal = true;
              if (r.signalWaitSec === 0) {
                simState.metrics.signalStops++;
                sigCheck.signal.waitCount = (sigCheck.signal.waitCount || 0) + 1;
                pushRobotNotification(
                  r,
                  `🚦 ${sigCheck.signal.name} 횡단보도 적색 신호 대기 중 (약 ${sigCheck.waitSeconds}초)`
                );
              }
              r.signalWaitSec = sigCheck.waitSeconds;
            } else {
              r.signalWaitSec = 0;
            }
          } else {
            r.signalWaitSec = 0;
          }

          // A.5) Strict Vehicle Collision Prevention: yield & stop immediately if ANY bus or car is nearby!
          if (!isWaitingSignal && world.vehicles) {
            for (let vi = 0; vi < world.vehicles.length; vi++) {
              const v = world.vehicles[vi];
              const vx = v.x - r.x;
              const vz = v.z - r.z;
              const vd = Math.hypot(vx, vz);
              if (vd < v.radius + 5.8) {
                isYieldingVehicle = true;
                break;
              }
            }
          }

          // B) Forward LiDAR Cone Scan for Pedestrians, Construction Barriers & Other Robots!
          let targetLateral = 0;
          if (!isWaitingSignal && !isYieldingVehicle) {
            let closestObsDist = 8.5;
            let obsSide = 0;

            // Check pedestrians within 7.5m forward cone
            for (const p of pedestrians) {
              const px = p.mesh.position.x - r.x;
              const pz = p.mesh.position.z - r.z;
              const pd = Math.hypot(px, pz);
              if (pd < closestObsDist && pd > 0.2) {
                const fwdDot = (px * dirX + pz * dirZ) / pd;
                if (fwdDot > 0.55) {
                  // Cross product determines whether obstacle is slightly left or right of path
                  const cross = dirX * pz - dirZ * px;
                  closestObsDist = pd;
                  obsSide = cross >= 0 ? -1 : 1;
                }
              }
            }

            // Check active roadblocks within 9m
            for (const rb of roadblocks) {
              const rx = rb.x - r.x;
              const rz = rb.z - r.z;
              const rd = Math.hypot(rx, rz);
              if (rd < 9.0 && (rx * dirX + rz * dirZ) / (rd || 1) > 0.45) {
                closestObsDist = Math.min(closestObsDist, rd);
                obsSide = 1;
              }
            }

            // Check other stationary/slower robots ahead
            for (const other of robots) {
              if (other === r) continue;
              const ox = other.x - r.x;
              const oz = other.z - r.z;
              const od = Math.hypot(ox, oz);
              if (od < 4.2 && od > 0.1) {
                const fwdDot = (ox * dirX + oz * dirZ) / od;
                if (fwdDot > 0.68 && r.state !== 'PICKUP_QUEUE') {
                  closestObsDist = Math.min(closestObsDist, od);
                  const cross = dirX * oz - dirZ * ox;
                  obsSide = cross >= 0 ? -1 : 1;
                }
              }
            }

            if (obsSide !== 0 && !isEnteringCrosswalk) {
              const candLat = obsSide * 1.1;
              const rightX = Math.cos(desiredHeading);
              const rightZ = -Math.sin(desiredHeading);
              const swX = r.x + rightX * candLat;
              const swZ = r.z + rightZ * candLat;
              // Never swerve sideways off the sidewalk onto major car asphalt!
              if (!world.isExactCarAsphalt || !world.isExactCarAsphalt(swX, swZ, 0.35)) {
                isDodgingObstacle = true;
                targetLateral = candLat;
                if (r.avoidTimer <= 0.05) {
                  simState.metrics.obstacleDodges++;
                  pushRobotNotification(r, '⚠️ LiDAR 전방 보행자/장애물 감지 — 인도 안전 회피 기동 수행!');
                }
                r.avoidTimer = 1.1;
              }
            }
          }

          if (r.avoidTimer > 0 && !isDodgingObstacle) {
            r.avoidTimer = Math.max(0, r.avoidTimer - dt);
          }

          r.lateralOffset += (targetLateral - r.lateralOffset) * Math.min(1, dt * 5.2);

          // Speed control (RainMode -30%, DelayBoost +25%, Dodging -28%, SignalStop = 0)
          let maxSpd = r.baseMaxSpeed;
          if (simState.rainMode) maxSpd *= 0.7; // 폭우 안전 감속 30%!
          if (r.delayBoost) maxSpd *= 1.25;
          if (isDodgingObstacle) maxSpd *= 0.72;
          if (r.state === 'IDLE') maxSpd *= 0.55;

          const targetSpd = isWaitingSignal || isYieldingVehicle ? 0 : maxSpd;
          r.speed += (targetSpd - r.speed) * Math.min(1, dt * (isYieldingVehicle ? 14.0 : 6.0));

          const stepDist = Math.min(dist, r.speed * dt);
          r.x += dirX * stepDist;
          r.z += dirZ * stepDist;

          const swerveAngle = Math.atan2(r.lateralOffset * 0.35, 2.5);
          r.heading = lerpAngle(r.heading, desiredHeading + swerveAngle, Math.min(1, dt * 8.5));

          // Battery drain proportional to travel & rain load
          const drainRate = simState.rainMode ? 0.52 : 0.38;
          r.battery = Math.max(3, r.battery - stepDist * 0.025 * drainRate);
          if (r.battery <= 18 && r.state === 'IDLE') {
            sendToNearestCharger(r);
          }

          // Spin all 4 `deliverybot2.glb` wheels realistically!
          for (const w of r.visual.wheels) {
            w.rotateY(stepDist * 1.4);
          }
        }
      } else {
        r.speed = 0;
        r.lateralOffset *= Math.max(0, 1 - dt * 4);
      }

      // Refresh Dynamic Dopamine Status Text & LED / Halo Colors
      let ledColor = 0x1ee68a;
      let haloColor = 0xffd166;

      if (isWaitingSignal) {
        ledColor = 0xffbe0b;
        haloColor = 0xffbe0b;
      } else if (r.avoidTimer > 0.1) {
        ledColor = 0xff595e;
        haloColor = 0xff7b00;
      } else if (r.rerouteFlashTimer > 0.1) {
        ledColor = 0x00bbf9;
        haloColor = 0x00f5d4;
      } else if (r.state === 'CHARGING' || r.state === 'TO_CHARGER') {
        ledColor = r.state === 'CHARGING' ? 0x00f5d4 : 0xff595e;
        haloColor = ledColor;
      } else if (r.state === 'ARRIVED_CUSTOMER') {
        ledColor = 0xff006e;
        haloColor = 0xffbe0b;
      } else if (r.delayBoost) {
        ledColor = 0x00bbf9;
        haloColor = 0x00f5d4;
      }

      if (r.visual.brightMat) r.visual.brightMat.emissive.setHex(ledColor);
      r.visual.haloMat.color.setHex(haloColor);

      // Highlight LiDAR scan cone when dodging or selected
      const isSelected = r.id === simState.selectedRobotId;
      if (r.avoidTimer > 0.1) {
        r.visual.lidarMat.color.setHex(0xff6b35);
        r.visual.lidarMat.opacity = 0.52;
      } else if (isWaitingSignal) {
        r.visual.lidarMat.color.setHex(0xffbe0b);
        r.visual.lidarMat.opacity = 0.25;
      } else {
        r.visual.lidarMat.color.setHex(0x00f5d4);
        r.visual.lidarMat.opacity = isSelected ? 0.22 : 0.09;
      }

      // Apply visual position including smooth lateral swerve offset around obstacles!
      const rightX = Math.cos(r.heading);
      const rightZ = -Math.sin(r.heading);
      r.visual.root.position.set(
        r.x + rightX * r.lateralOffset,
        0.16,
        r.z + rightZ * r.lateralOffset
      );
      r.visual.root.rotation.y = r.heading;

      // Scale robot slightly at high altitude + show glowing beacon orb on overview map
      const modelScaleBoost = 1.0 + overviewBoost * 2.4;
      r.visual.root.scale.setScalar(modelScaleBoost);
      r.visual.beaconMat.color.setHex(isSelected ? 0xffffff : ledColor);
      r.visual.beaconMat.opacity = overviewBoost * 0.85;

      // Compute display badge string for Concept ① Dopamine Speech Bubble
      if (isYieldingVehicle) {
        r.displayBadge = `🛑 차량 통과 대기 (안전정지)`;
        r.badgeTone = 'danger';
      } else if (isWaitingSignal) {
        r.displayBadge = `🚦 신호 대기 (${r.signalWaitSec}s)`;
        r.badgeTone = 'amber';
      } else if (r.avoidTimer > 0.15) {
        r.displayBadge = `⚠️ 장애물 회피 기동!`;
        r.badgeTone = 'danger';
      } else if (r.rerouteFlashTimer > 0.1) {
        r.displayBadge = `🚧 공사 우회 경로 주행`;
        r.badgeTone = 'cyan';
      } else {
        r.displayBadge = `${r.statusEmoji} ${r.statusText}`;
        r.badgeTone =
          r.state === 'ARRIVED_CUSTOMER'
            ? 'pink'
            : r.state === 'PICKUP_QUEUE'
              ? 'amber'
              : r.state === 'CHARGING'
                ? 'cyan'
                : 'green';
      }

      // Customer-Only Mode visibility enforcement (show ONLY my ordered robot!)
      if (simState.customerOnlyMode) {
        r.visual.root.visible = isSelected;
        if (!isSelected) r.fleetLine.visible = false;
      } else {
        r.visual.root.visible = true;
      }

      // Update selected robot's glowing 3D chevron route ribbon & destination beacon (throttled for 60FPS!)
      if (isSelected) {
        if (r.waypoints && r.wpIndex < r.waypoints.length) {
          if (shouldRebuildRoutes) {
            const pts = [{ x: r.visual.root.position.x, z: r.visual.root.position.z }];
            for (let k = r.wpIndex; k < r.waypoints.length; k++) {
              pts.push({ x: r.waypoints[k].x, z: r.waypoints[k].z });
            }
            const geo = buildPathRibbonGeometry(pts, 0.78 * routeWidthBoost, 0.43, 3.0 * (1 + overviewBoost * 3));
            activeRouteMesh.geometry.dispose();
            if (geo) {
              activeRouteMesh.geometry = geo;
              activeRouteMesh.visible = true;
            } else {
              activeRouteMesh.geometry = new THREE.BufferGeometry();
              activeRouteMesh.visible = false;
            }
          }

          const endWp = r.waypoints[r.waypoints.length - 1];
          destMarkerGroup.position.set(endWp.x, 0.18, endWp.z);
          destMarkerGroup.visible = true;
          destRing.scale.setScalar(1.0 + 0.18 * Math.sin(simState.simTime * 5));
        } else {
          activeRouteMesh.visible = false;
          destMarkerGroup.visible = false;
        }
      } else if (!simState.customerOnlyMode && shouldRebuildRoutes && Math.floor(simState.simTime * 4) % 5 === r.index % 5) {
        updateFleetRouteLine(r, routeWidthBoost);
      }
    }
  }

  return {
    robots,
    pedestrians,
    simState,
    floatingRatings,
    roadblocks,
    createOrder,
    runDispatchCycle,
    triggerCustomerLidOpen,
    triggerConstructionAhead,
    triggerPedestrianObstacle,
    triggerLowBatteryEmergency,
    setCustomerOnlyMode,
    update,
  };
}
