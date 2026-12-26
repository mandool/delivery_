import * as THREE from 'three';
import { WORLD, TRAFFIC_TIMING } from '../config/worldData.js';
import { createPedSignalTexture, createBusSignTexture } from '../utils/canvasTextures.js';

const PHASES = [
  { name: 'NS_GREEN', duration: TRAFFIC_TIMING.NS_GREEN },
  { name: 'NS_YELLOW', duration: TRAFFIC_TIMING.NS_YELLOW },
  { name: 'ALL_RED_1', duration: TRAFFIC_TIMING.ALL_RED_1 },
  { name: 'EW_GREEN', duration: TRAFFIC_TIMING.EW_GREEN },
  { name: 'EW_YELLOW', duration: TRAFFIC_TIMING.EW_YELLOW },
  { name: 'ALL_RED_2', duration: TRAFFIC_TIMING.ALL_RED_2 },
];

export class TrafficSystem {
  constructor(scene, world, callbacks = {}) {
    this.scene = scene;
    this.world = world;
    this.callbacks = callbacks;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.phaseIndex = 0;
    this.phaseTimer = 0;
    this.vehicles = [];
    this.spawnTimers = new Map();

    // Signal lamp references
    this.nsVehicleLamps = []; // { red, yellow, green }
    this.ewVehicleLamps = [];
    this.nsWalkSignals = [];  // West & East crosswalks (crossing Teheran-ro)
    this.ewWalkSignals = [];  // North & South crosswalks (crossing Gangnam-daero)

    this.pedTextures = {
      red: createPedSignalTexture('red'),
      green: createPedSignalTexture('green'),
      off: createPedSignalTexture('off'),
    };
    this.busTextures = [
      createBusSignTexture('146', '#2864c8'),
      createBusSignTexture('402', '#2864c8'),
      createBusSignTexture('3412', '#2ca85e'),
    ];

    this._lastPedState = { NS_WALK: 'green', EW_WALK: 'red' };
    this._honkCooldown = 0;

    this._buildTrafficLights();
    this._initLanesAndVehicles();
    this._applySignalVisuals(0);
  }

  getSignalState() {
    const phase = PHASES[this.phaseIndex];
    const remaining = Math.max(0, phase.duration - this.phaseTimer);

    let nsVehicle = 'red';
    let ewVehicle = 'red';
    let nsWalk = 'red'; // West & East crosswalks (crossing Teheran-ro)
    let ewWalk = 'red'; // North & South crosswalks (crossing Gangnam-daero)
    let nsWalkBlink = false;
    let ewWalkBlink = false;

    if (phase.name === 'NS_GREEN') {
      nsVehicle = 'green';
      nsWalk = 'green';
      nsWalkBlink = remaining <= TRAFFIC_TIMING.PED_BLINK_BEFORE;
    } else if (phase.name === 'NS_YELLOW') {
      nsVehicle = 'yellow';
    } else if (phase.name === 'EW_GREEN') {
      ewVehicle = 'green';
      ewWalk = 'green';
      ewWalkBlink = remaining <= TRAFFIC_TIMING.PED_BLINK_BEFORE;
    } else if (phase.name === 'EW_YELLOW') {
      ewVehicle = 'yellow';
    }

    return {
      phase: phase.name,
      remaining,
      duration: phase.duration,
      nsVehicle,
      ewVehicle,
      nsWalk,
      ewWalk,
      nsWalkBlink,
      ewWalkBlink,
    };
  }

  _buildTrafficLights() {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2b323b', metalness: 0.55, roughness: 0.4 });
    const housingMat = new THREE.MeshStandardMaterial({ color: '#1a1f26', roughness: 0.5 });

    // 16 Overhead Vehicle Traffic Signal Gantries (4 per station!)
    const gantries = [
      // 강남역 (0, 0)
      { x: -12.6, z: 8.8, armDirX: 1, armDirZ: 0, faceRotY: Math.PI, group: 'NS' },
      { x: 12.6, z: -8.8, armDirX: -1, armDirZ: 0, faceRotY: 0, group: 'NS' },
      { x: 12.6, z: 8.8, armDirX: 0, armDirZ: -1, faceRotY: -Math.PI / 2, group: 'EW' },
      { x: -12.6, z: -8.8, armDirX: 0, armDirZ: 1, faceRotY: Math.PI / 2, group: 'EW' },
      // 역삼역 (175, 0)
      { x: 166.2, z: 8.8, armDirX: 1, armDirZ: 0, faceRotY: Math.PI, group: 'NS' },
      { x: 183.8, z: -8.8, armDirX: -1, armDirZ: 0, faceRotY: 0, group: 'NS' },
      { x: 183.8, z: 8.8, armDirX: 0, armDirZ: -1, faceRotY: -Math.PI / 2, group: 'EW' },
      { x: 166.2, z: -8.8, armDirX: 0, armDirZ: 1, faceRotY: Math.PI / 2, group: 'EW' },
      // 신논현역 (0, -155)
      { x: -12.6, z: -146.2, armDirX: 1, armDirZ: 0, faceRotY: Math.PI, group: 'NS' },
      { x: 12.6, z: -163.8, armDirX: -1, armDirZ: 0, faceRotY: 0, group: 'NS' },
      { x: 12.6, z: -146.2, armDirX: 0, armDirZ: -1, faceRotY: -Math.PI / 2, group: 'EW' },
      { x: -12.6, z: -163.8, armDirX: 0, armDirZ: 1, faceRotY: Math.PI / 2, group: 'EW' },
      // 언주역 (175, -155)
      { x: 166.2, z: -146.2, armDirX: 1, armDirZ: 0, faceRotY: Math.PI, group: 'NS' },
      { x: 183.8, z: -163.8, armDirX: -1, armDirZ: 0, faceRotY: 0, group: 'NS' },
      { x: 183.8, z: -146.2, armDirX: 0, armDirZ: -1, faceRotY: -Math.PI / 2, group: 'EW' },
      { x: 166.2, z: -163.8, armDirX: 0, armDirZ: 1, faceRotY: Math.PI / 2, group: 'EW' },
    ];

    for (const cfg of gantries) {
      const g = new THREE.Group();
      g.position.set(cfg.x, WORLD.SIDEWALK_Y, cfg.z);

      // Vertical main pole
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 6.4, 10), poleMat);
      pole.position.y = 3.2;
      pole.castShadow = true;
      g.add(pole);

      // Horizontal cantilevered arm
      const armLen = 6.2;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, armLen, 8), poleMat);
      arm.position.set(cfg.armDirX * (armLen / 2), 6.0, cfg.armDirZ * (armLen / 2));
      if (cfg.armDirX !== 0) {
        arm.rotation.z = Math.PI / 2;
      } else {
        arm.rotation.x = Math.PI / 2;
      }
      arm.castShadow = true;
      g.add(arm);

      // Signal Housing with 3 horizontal lamps (visible from both front & back so player always sees signal!)
      const head = new THREE.Group();
      head.position.set(cfg.armDirX * 4.2, 5.72, cfg.armDirZ * 4.2);
      head.rotation.y = cfg.faceRotY;

      const box = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.78, 0.44), housingMat);
      box.castShadow = true;
      head.add(box);

      const makeLamp = (lx, baseColor) => {
        const mat = new THREE.MeshStandardMaterial({
          color: baseColor,
          emissive: baseColor,
          emissiveIntensity: 0.1,
          roughness: 0.2,
        });
        const bulbF = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), mat);
        bulbF.position.set(lx, 0, 0.16);
        head.add(bulbF);
        // Back repeater lens so the player can read the light from any camera angle!
        const bulbB = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), mat);
        bulbB.position.set(lx, 0, -0.16);
        head.add(bulbB);
        return mat;
      };

      const lamps = {
        red: makeLamp(-0.68, '#ff3647'),
        yellow: makeLamp(0, '#ffbe2e'),
        green: makeLamp(0.68, '#1ef08a'),
      };

      if (cfg.group === 'NS') this.nsVehicleLamps.push(lamps);
      else this.ewVehicleLamps.push(lamps);

      g.add(head);
      this.root.add(g);
      this.world._addCircleCollider(cfg.x, cfg.z, 0.32);
    }

    // 32 Pedestrian Crosswalk Signal Poles (8 per station, generated cleanly from WORLD.CROSSWALKS!)
    const pedPosts = [];
    for (const cw of WORLD.CROSSWALKS) {
      if (cw.axis === 'EW_WALK') {
        pedPosts.push({ x: cw.xMin - 0.8, z: cw.centerZ + (cw.centerZ > (cw.centerZ < -78 ? -155 : 0) ? 2.8 : -2.8), rotY: Math.PI / 2, type: 'EW_WALK' });
        pedPosts.push({ x: cw.xMax + 0.8, z: cw.centerZ + (cw.centerZ > (cw.centerZ < -78 ? -155 : 0) ? 2.8 : -2.8), rotY: -Math.PI / 2, type: 'EW_WALK' });
      } else {
        pedPosts.push({ x: cw.centerX + (cw.centerX > (cw.centerX > 88 ? 175 : 0) ? 2.8 : -2.8), z: cw.zMin - 0.8, rotY: 0, type: 'NS_WALK' });
        pedPosts.push({ x: cw.centerX + (cw.centerX > (cw.centerX > 88 ? 175 : 0) ? 2.8 : -2.8), z: cw.zMax + 0.8, rotY: Math.PI, type: 'NS_WALK' });
      }
    }

    for (const p of pedPosts) {
      const g = new THREE.Group();
      g.position.set(p.x, WORLD.SIDEWALK_Y, p.z);
      g.rotation.y = p.rotY;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.3, 8), poleMat);
      pole.position.y = 1.65;
      pole.castShadow = true;
      g.add(pole);

      const faceMat = new THREE.MeshStandardMaterial({
        map: this.pedTextures.red,
        emissive: '#ffffff',
        emissiveMap: this.pedTextures.red,
        emissiveIntensity: 0.9,
        roughness: 0.35,
      });

      const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.15, 0.28), [
        housingMat,
        housingMat,
        housingMat,
        housingMat,
        faceMat,
        faceMat, // Visible from both sides!
      ]);
      signBox.position.y = 2.95;
      signBox.castShadow = true;
      g.add(signBox);

      // Glowing crown beacon on top of pedestrian pole for instant top-down readability
      const haloMat = new THREE.MeshStandardMaterial({
        color: '#ff4252',
        emissive: '#ff4252',
        emissiveIntensity: 1.1,
        roughness: 0.2,
      });
      const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12), haloMat);
      halo.position.y = 3.6;
      g.add(halo);

      this.root.add(g);
      this.world._addCircleCollider(p.x, p.z, 0.22);

      const entry = { faceMat, haloMat };
      if (p.type === 'NS_WALK') this.nsWalkSignals.push(entry);
      else this.ewWalkSignals.push(entry);
    }
  }

  _applySignalVisuals(elapsed) {
    const st = this.getSignalState();

    const setGroupLamps = (list, state) => {
      for (const l of list) {
        l.red.emissiveIntensity = state === 'red' ? 2.6 : 0.06;
        l.red.color.set(state === 'red' ? '#ff4a59' : '#3a1419');

        l.yellow.emissiveIntensity = state === 'yellow' ? 2.6 : 0.06;
        l.yellow.color.set(state === 'yellow' ? '#ffd24d' : '#3d2f10');

        l.green.emissiveIntensity = state === 'green' ? 2.6 : 0.06;
        l.green.color.set(state === 'green' ? '#36ffa0' : '#0f3622');
      }
    };

    setGroupLamps(this.nsVehicleLamps, st.nsVehicle);
    setGroupLamps(this.ewVehicleLamps, st.ewVehicle);

    const blinkOn = Math.floor(elapsed * 5.2) % 2 === 0;

    const setPedGroup = (list, state, blinking) => {
      const texKey = state === 'green' ? (blinking && !blinkOn ? 'off' : 'green') : 'red';
      const tex = this.pedTextures[texKey];
      const haloColor =
        texKey === 'green' ? '#2cf28e' : texKey === 'off' ? '#1e4230' : '#ff4757';

      for (const s of list) {
        if (s.faceMat.map !== tex) {
          s.faceMat.map = tex;
          s.faceMat.emissiveMap = tex;
          s.faceMat.needsUpdate = true;
        }
        s.haloMat.color.set(haloColor);
        s.haloMat.emissive.set(haloColor);
        s.haloMat.emissiveIntensity = texKey === 'off' ? 0.15 : 1.4;
      }
    };

    setPedGroup(this.nsWalkSignals, st.nsWalk, st.nsWalkBlink);
    setPedGroup(this.ewWalkSignals, st.ewWalk, st.ewWalkBlink);

    // Trigger pleasant Korean crosswalk chirp when either walk signal newly turns green!
    if (st.nsWalk === 'green' && this._lastPedState.NS_WALK !== 'green') {
      this.callbacks.onPedGreen?.('NS_WALK');
    }
    if (st.ewWalk === 'green' && this._lastPedState.EW_WALK !== 'green') {
      this.callbacks.onPedGreen?.('EW_WALK');
    }
    this._lastPedState.NS_WALK = st.nsWalk;
    this._lastPedState.EW_WALK = st.ewWalk;
  }

  _createVehicleMesh(kind) {
    const group = new THREE.Group();
    const darkGlassMat = new THREE.MeshStandardMaterial({ color: '#273547', roughness: 0.18, metalness: 0.4 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#22262c', roughness: 0.85 });
    const hubMat = new THREE.MeshStandardMaterial({ color: '#ced5de', roughness: 0.35, metalness: 0.5 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#fff8db', emissive: '#fff0b8', emissiveIntensity: 1.5 });
    const brakeMat = new THREE.MeshStandardMaterial({ color: '#991b22', emissive: '#ff2433', emissiveIntensity: 0.25 });

    let length = 4.2;
    let width = 1.85;
    let wheelPositions = [];

    if (kind === 'seoulBusBlue' || kind === 'seoulBusGreen') {
      length = 8.4;
      width = 2.3;
      const isBlue = kind === 'seoulBusBlue';
      const bodyMat = new THREE.MeshStandardMaterial({
        color: isBlue ? '#2868c7' : '#2fa362',
        roughness: 0.38,
        metalness: 0.12,
      });
      const roofMat = new THREE.MeshStandardMaterial({ color: '#eef3f8', roughness: 0.45 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(width, 2.35, length), bodyMat);
      body.position.y = 1.55;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.24, length - 0.2), roofMat);
      roof.position.y = 2.82;
      group.add(roof);

      // Side panoramic bus windows
      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.92, length - 1.1), darkGlassMat);
      sideWin.position.y = 1.95;
      group.add(sideWin);

      // Front windshield
      const frontWin = new THREE.Mesh(new THREE.BoxGeometry(width - 0.22, 1.1, 0.08), darkGlassMat);
      frontWin.position.set(0, 1.9, length / 2 + 0.01);
      group.add(frontWin);

      // Crisp Seoul Bus LED Route Header
      const busTex = isBlue
        ? this.busTextures[Math.floor(Math.random() * 2)]
        : this.busTextures[2];
      const ledSign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 0.42),
        new THREE.MeshStandardMaterial({
          map: busTex,
          emissive: '#ffffff',
          emissiveMap: busTex,
          emissiveIntensity: 0.85,
        })
      );
      ledSign.position.set(0, 2.55, length / 2 + 0.03);
      group.add(ledSign);

      wheelPositions = [
        [-width / 2, 0.46, 2.55],
        [width / 2, 0.46, 2.55],
        [-width / 2, 0.46, -2.55],
        [width / 2, 0.46, -2.55],
      ];
    } else if (kind === 'van') {
      length = 4.9;
      width = 1.95;
      const cabMat = new THREE.MeshStandardMaterial({ color: '#f5f7fa', roughness: 0.45 });
      const cargoMat = new THREE.MeshStandardMaterial({ color: '#dcecf5', roughness: 0.55 });
      const stripeMat = new THREE.MeshStandardMaterial({ color: '#3bb59b', roughness: 0.5 });

      const cargo = new THREE.Mesh(new THREE.BoxGeometry(width, 1.75, 3.2), cargoMat);
      cargo.position.set(0, 1.38, -0.75);
      cargo.castShadow = true;
      group.add(cargo);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.28, 3.22), stripeMat);
      stripe.position.set(0, 1.35, -0.75);
      group.add(stripe);

      const cab = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 1.35, 1.65), cabMat);
      cab.position.set(0, 1.15, 1.6);
      cab.castShadow = true;
      group.add(cab);

      const win = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.62, 1.3), darkGlassMat);
      win.position.set(0, 1.48, 1.68);
      group.add(win);

      wheelPositions = [
        [-width / 2, 0.4, 1.5],
        [width / 2, 0.4, 1.5],
        [-width / 2, 0.4, -1.55],
        [width / 2, 0.4, -1.55],
      ];
    } else {
      // Seoul Taxi or Stylish Modern Sedan / SUV
      const isTaxi = kind === 'taxiOrange' || kind === 'taxiSilver';
      const isSuv = kind === 'suv';
      length = isSuv ? 4.45 : 4.15;
      width = isSuv ? 1.92 : 1.82;

      const sedanPalette = ['#f2f4f7', '#8ab4cf', '#58708a', '#e89b84', '#9ec9b8', '#424b59', '#e8d8b7'];
      const color =
        kind === 'taxiOrange'
          ? '#f27824'
          : kind === 'taxiSilver'
            ? '#cfd6df'
            : sedanPalette[Math.floor(Math.random() * sedanPalette.length)];

      const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0.22 });

      const lower = new THREE.Mesh(
        new THREE.BoxGeometry(width, isSuv ? 0.85 : 0.72, length),
        bodyMat
      );
      lower.position.y = isSuv ? 0.78 : 0.68;
      lower.castShadow = true;
      lower.receiveShadow = true;
      group.add(lower);

      const cabinLen = isSuv ? 2.55 : 2.15;
      const cabinH = isSuv ? 0.72 : 0.62;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(width - 0.22, cabinH, cabinLen), bodyMat);
      cabin.position.set(0, (isSuv ? 1.45 : 1.28), -0.18);
      cabin.castShadow = true;
      group.add(cabin);

      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(width - 0.16, cabinH - 0.14, cabinLen - 0.16),
        darkGlassMat
      );
      glass.position.set(0, (isSuv ? 1.45 : 1.28), -0.18);
      group.add(glass);

      if (isTaxi) {
        const capMat = new THREE.MeshStandardMaterial({
          color: '#ffd942',
          emissive: '#ffbe26',
          emissiveIntensity: 0.9,
        });
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.3), capMat);
        cap.position.set(0, 1.7, -0.15);
        group.add(cap);
      }

      wheelPositions = [
        [-width / 2, 0.36, 1.28],
        [width / 2, 0.36, 1.28],
        [-width / 2, 0.36, -1.28],
        [width / 2, 0.36, -1.28],
      ];
    }

    // Headlights (+Z front) & Brake lights (-Z rear)
    for (const sx of [-width * 0.34, width * 0.34]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headMat);
      hl.position.set(sx, 0.72, length / 2 + 0.02);
      group.add(hl);

      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), brakeMat);
      bl.position.set(sx, 0.74, -length / 2 - 0.02);
      group.add(bl);
    }

    // 4 Wheels
    const wheelR = kind.startsWith('seoulBus') ? 0.46 : 0.36;
    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.26, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(wheelR * 0.52, wheelR * 0.52, 0.28, 10);
    hubGeo.rotateZ(Math.PI / 2);

    const wheels = [];
    for (const [wx, wy, wz] of wheelPositions) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, wy, wz);
      wGroup.add(new THREE.Mesh(wheelGeo, wheelMat));
      wGroup.add(new THREE.Mesh(hubGeo, hubMat));
      group.add(wGroup);
      wheels.push(wGroup);
    }

    return { group, length, width, brakeMat, wheels, wheelR };
  }

  _pickVehicleKind(lane) {
    if (lane.busLane) {
      const r = Math.random();
      if (r < 0.55) return 'seoulBusBlue';
      if (r < 0.85) return 'seoulBusGreen';
      return 'taxiOrange';
    }
    const r = Math.random();
    if (r < 0.18) return 'taxiOrange';
    if (r < 0.3) return 'taxiSilver';
    if (r < 0.44) return 'van';
    if (r < 0.72) return 'sedan';
    return 'suv';
  }

  _spawnVehicleInLane(lane, initialS = null) {
    const kind = this._pickVehicleKind(lane);
    const meshData = this._createVehicleMesh(kind);

    const spawnS = lane.minS !== undefined ? lane.minS : -78;
    const s = initialS !== null ? initialS : spawnS;

    const v = {
      lane,
      kind,
      s, // scalar progress along lane direction
      speed: lane.speed * (0.88 + Math.random() * 0.2),
      maxSpeed: lane.speed * (0.9 + Math.random() * 0.18),
      length: meshData.length,
      width: meshData.width,
      group: meshData.group,
      brakeMat: meshData.brakeMat,
      wheels: meshData.wheels,
      wheelR: meshData.wheelR,
      braking: false,
      honkTimer: 0,
    };

    // Align facing direction (+Z local points along travel vector)
    v.group.rotation.y = Math.atan2(lane.vx, lane.vz);
    this._syncVehicleTransform(v);
    this.root.add(v.group);
    this.vehicles.push(v);
    return v;
  }

  _syncVehicleTransform(v) {
    const { lane, s } = v;
    const x = lane.axis === 'NS' ? lane.x : s * lane.vx;
    const z = lane.axis === 'NS' ? s * lane.vz : lane.z;
    v.x = x;
    v.z = z;
    v.group.position.set(x, WORLD.ROAD_Y, z);
  }

  _initLanesAndVehicles() {
    for (const lane of WORLD.LANES) {
      const stopList = this._getStopLinesS(lane);
      for (const stopS of stopList) {
        const slots = [stopS - 11 - Math.random() * 8, stopS - 36 - Math.random() * 14];
        for (const s of slots) {
          this._spawnVehicleInLane(lane, s);
        }
      }
      this.spawnTimers.set(lane.id, 1.5 + Math.random() * 3.5);
    }
  }

  _getStopLinesS(lane) {
    if (lane.stopLines) return lane.stopLines;
    if (lane.dir === 'S') return [WORLD.STOP_LINES.SOUTHBOUND_Z];
    if (lane.dir === 'N') return [-WORLD.STOP_LINES.NORTHBOUND_Z];
    if (lane.dir === 'E') return [WORLD.STOP_LINES.EASTBOUND_X];
    return [-WORLD.STOP_LINES.WESTBOUND_X];
  }

  update(dt, elapsed, robotPos, robotRadius = 0.65) {
    // Advance traffic light cycle
    this.phaseTimer += dt;
    const currentPhase = PHASES[this.phaseIndex];
    if (this.phaseTimer >= currentPhase.duration) {
      this.phaseTimer -= currentPhase.duration;
      this.phaseIndex = (this.phaseIndex + 1) % PHASES.length;
    }

    this._applySignalVisuals(elapsed);
    this._honkCooldown = Math.max(0, this._honkCooldown - dt);

    const signal = this.getSignalState();

    // Periodic spawning per lane (ensure clear entry zone)
    for (const lane of WORLD.LANES) {
      let t = this.spawnTimers.get(lane.id) - dt;
      if (t <= 0) {
        const spawnS = lane.minS !== undefined ? lane.minS : -78;
        const blocked = this.vehicles.some(
          (v) => v.lane.id === lane.id && v.s < spawnS + 18
        );
        if (!blocked && this.vehicles.length < 68) {
          this._spawnVehicleInLane(lane, spawnS);
        }
        t = (lane.busLane ? 4.8 : 3.2) + Math.random() * 4.2;
      }
      this.spawnTimers.set(lane.id, t);
    }

    // Update every vehicle
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      const lane = v.lane;
      const light = lane.axis === 'NS' ? signal.nsVehicle : signal.ewVehicle;
      const stopList = this._getStopLinesS(lane);
      const frontS = v.s + v.length / 2;

      let targetSpeed = v.maxSpeed;
      v.braking = false;
      v.honkTimer = Math.max(0, v.honkTimer - dt);

      // 1. Traffic light check against ALL upcoming stop lines in this lane (Gangnam & Yeoksam!)
      for (const stopS of stopList) {
        const distToStop = stopS - frontS;
        if (light === 'red' || (light === 'yellow' && distToStop > 2.2)) {
          if (distToStop >= -0.8 && distToStop < 19) {
            const safeDist = Math.max(0, distToStop - 0.6);
            const stopSpeed = safeDist <= 0.15 ? 0 : Math.min(v.maxSpeed, safeDist * 1.15);
            if (stopSpeed < targetSpeed) {
              targetSpeed = stopSpeed;
              v.braking = true;
            }
          }
        }
      }

      // 2. Keep safe following distance from vehicle ahead in same lane
      let closestGap = Infinity;
      for (const other of this.vehicles) {
        if (other === v || other.lane.id !== lane.id) continue;
        const gap = (other.s - other.length / 2) - frontS;
        if (gap > -1.0 && gap < closestGap) {
          closestGap = gap;
        }
      }
      if (closestGap < 14) {
        const minGap = 2.8;
        if (closestGap <= minGap) {
          targetSpeed = 0;
          v.braking = true;
        } else {
          const followSpeed = ((closestGap - minGap) / (14 - minGap)) * v.maxSpeed;
          if (followSpeed < targetSpeed) {
            targetSpeed = followSpeed;
            v.braking = true;
          }
        }
      }

      // 3. Robot proximity detection & polite Seoul braking + gentle honk
      if (robotPos) {
        const rx = robotPos.x - v.x;
        const rz = robotPos.z - v.z;
        const along = rx * lane.vx + rz * lane.vz; // + ahead of vehicle center
        const lateral = Math.abs(rx * lane.vz - rz * lane.vx);
        const halfL = v.length / 2;
        const halfW = v.width / 2;

        // Ahead of front bumper within braking sightline
        const distAhead = along - halfL;
        if (lateral < halfW + robotRadius + 0.55 && distAhead > -0.3 && distAhead < 10.0) {
          if (distAhead < 2.2) {
            targetSpeed = 0;
          } else {
            targetSpeed = Math.min(targetSpeed, (distAhead - 2.0) * 0.9);
          }
          v.braking = true;

          if (v.speed > 1.8 && distAhead < 7.2 && this._honkCooldown <= 0) {
            this._honkCooldown = 1.6;
            v.honkTimer = 1.0;
            this.callbacks.onHonk?.(v);
          }
        }

        // Physical overlap check -> gentle healing nudge so robot never gets pinned!
        if (
          Math.abs(along) < halfL + robotRadius * 0.85 &&
          lateral < halfW + robotRadius * 0.85
        ) {
          // Push laterally out of the lane (toward closer sidewalk) or forward
          let pushX = rx;
          let pushZ = rz;
          const len = Math.hypot(pushX, pushZ) || 1;
          pushX /= len;
          pushZ /= len;
          v.speed = Math.min(v.speed, 0.5);
          v.braking = true;
          this.callbacks.onRobotBump?.(pushX, pushZ, v);
        }
      }

      // Smooth acceleration / braking
      const accel = targetSpeed < v.speed ? 13.5 : 5.8;
      if (v.speed < targetSpeed) {
        v.speed = Math.min(targetSpeed, v.speed + accel * dt);
      } else {
        v.speed = Math.max(targetSpeed, v.speed - accel * dt);
      }

      v.s += v.speed * dt;
      this._syncVehicleTransform(v);

      // Spin wheels & glow brake lights
      const wheelSpin = (v.speed * dt) / v.wheelR;
      for (const w of v.wheels) {
        w.rotation.x += wheelSpin;
      }
      v.brakeMat.emissiveIntensity = v.braking || v.speed < 0.4 ? 2.4 : 0.25;

      // Despawn cleanly far beyond playable zone
      const maxS = lane.maxS !== undefined ? lane.maxS : 84;
      if (v.s > maxS) {
        this.root.remove(v.group);
        this.vehicles.splice(i, 1);
      }
    }
  }

  /**
   * Returns information about crosswalk state if the robot is near or inside a crosswalk
   */
  getRobotCrosswalkStatus(x, z) {
    const sig = this.getSignalState();
    for (const cw of WORLD.CROSSWALKS) {
      const margin = 2.6;
      const inApproach =
        x >= cw.xMin - margin &&
        x <= cw.xMax + margin &&
        z >= cw.zMin - margin &&
        z <= cw.zMax + margin;
      if (inApproach) {
        const insideRoad =
          x >= cw.xMin + 0.3 &&
          x <= cw.xMax - 0.3 &&
          z >= cw.zMin + 0.3 &&
          z <= cw.zMax - 0.3;
        const state = cw.axis === 'NS_WALK' ? sig.nsWalk : sig.ewWalk;
        const blinking = cw.axis === 'NS_WALK' ? sig.nsWalkBlink : sig.ewWalkBlink;
        return {
          crosswalk: cw,
          insideRoad,
          walkState: state,
          blinking,
          remaining: sig.remaining,
        };
      }
    }
    return null;
  }
}
