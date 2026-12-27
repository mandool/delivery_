import * as THREE from 'three';
import { WORLD, TRAFFIC_TIMING } from '../config/worldData.js';
import {
  createPedSignalTexture,
  createBusSignTexture,
  createAlloyWheelTexture,
  createBusWindowTextures,
} from '../utils/canvasTextures.js';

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
    const poleMat = new THREE.MeshStandardMaterial({ color: '#7b838c', metalness: 0.72, roughness: 0.28 });
    const darkBracketMat = new THREE.MeshStandardMaterial({ color: '#262b33', metalness: 0.5, roughness: 0.4 });
    const housingMat = new THREE.MeshStandardMaterial({ color: '#181c22', roughness: 0.45, metalness: 0.2 });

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

      // Brushed galvanized steel mast pole with base flange
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.35, 12), darkBracketMat);
      flange.position.y = 0.175;
      g.add(flange);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 6.5, 12), poleMat);
      pole.position.y = 3.25;
      pole.castShadow = true;
      g.add(pole);

      // Tapered horizontal cantilevered mast arm + upper tension strut
      const armLen = 6.4;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, armLen, 10), poleMat);
      arm.position.set(cfg.armDirX * (armLen / 2), 6.02, cfg.armDirZ * (armLen / 2));
      if (cfg.armDirX !== 0) {
        arm.rotation.z = Math.PI / 2;
      } else {
        arm.rotation.x = Math.PI / 2;
      }
      arm.castShadow = true;
      g.add(arm);

      // Realistic Korean 3-Lamp Signal Head with Sun Visor Hoods (matching bottom-left of reference image!)
      const head = new THREE.Group();
      head.position.set(cfg.armDirX * 4.35, 5.76, cfg.armDirZ * 4.35);
      head.rotation.y = cfg.faceRotY;

      const box = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.74, 0.42), housingMat);
      box.castShadow = true;
      head.add(box);

      const backplate = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.88, 0.06), darkBracketMat);
      backplate.position.z = -0.18;
      head.add(backplate);

      const visorGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.34, 14, 1, true, -Math.PI * 0.15, Math.PI * 1.3);
      visorGeo.rotateX(Math.PI / 2);

      const makeLamp = (lx, baseColor) => {
        const mat = new THREE.MeshStandardMaterial({
          color: baseColor,
          emissive: baseColor,
          emissiveIntensity: 0.1,
          roughness: 0.18,
        });
        const bulbF = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), mat);
        bulbF.scale.set(1, 1, 0.45);
        bulbF.position.set(lx, 0, 0.2);
        head.add(bulbF);

        const visor = new THREE.Mesh(
          visorGeo,
          new THREE.MeshStandardMaterial({ color: '#14181d', roughness: 0.5, side: THREE.DoubleSide })
        );
        visor.position.set(lx, 0.03, 0.32);
        head.add(visor);

        const bulbB = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), mat);
        bulbB.scale.set(1, 1, 0.4);
        bulbB.position.set(lx, 0, -0.22);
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

  _getSculptedProfileGeo(key, points, width, bevel = 0.11) {
    if (!this._geoCache) this._geoCache = new Map();
    if (this._geoCache.has(key)) return this._geoCache.get(key);

    const shape = new THREE.Shape();
    points.forEach(([z, y], idx) => {
      if (idx === 0) shape.moveTo(z, y);
      else shape.lineTo(z, y);
    });
    shape.closePath();

    const innerDepth = Math.max(0.2, width - bevel * 2);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: innerDepth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel * 0.85,
      bevelSegments: 3,
      curveSegments: 8,
    });
    geo.translate(0, 0, -innerDepth / 2);
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    this._geoCache.set(key, geo);
    return geo;
  }

  _createVehicleMesh(kind) {
    const group = new THREE.Group();
    const darkGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#19222c',
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#1d2128', roughness: 0.55, metalness: 0.3 });
    const grilleMat = new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.4, metalness: 0.6 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.82 });
    const hubMat = new THREE.MeshStandardMaterial({ color: '#d8dee6', roughness: 0.25, metalness: 0.78 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#fffbe6', emissive: '#fff2bf', emissiveIntensity: 1.7 });
    const brakeMat = new THREE.MeshStandardMaterial({ color: '#8f1822', emissive: '#ff2433', emissiveIntensity: 0.28 });

    let length = 4.3;
    let width = 1.86;
    let wheelPositions = [];

    if (kind === 'seoulBusBlue' || kind === 'seoulBusGreen') {
      length = 8.6;
      width = 2.36;
      const isBlue = kind === 'seoulBusBlue';
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: isBlue ? '#2868c7' : '#35a856',
        roughness: 0.24,
        metalness: 0.18,
        clearcoat: 0.9,
        clearcoatRoughness: 0.14,
      });
      const podMat = new THREE.MeshStandardMaterial({ color: '#f0f3f7', roughness: 0.42 });

      // Smooth beveled Seoul city bus silhouette
      const busGeo = this._getSculptedProfileGeo(
        'bus_body',
        [
          [-4.2, 0.38],
          [4.12, 0.38],
          [4.26, 0.62],
          [4.24, 2.55],
          [4.02, 2.86],
          [-4.05, 2.86],
          [-4.24, 2.66],
          [-4.24, 0.55],
        ],
        width,
        0.13
      );
      const body = new THREE.Mesh(busGeo, bodyMat);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      // Flush panoramic passenger window belt with warm lit interior cabin texture (Image 3!)
      const busWinTex = createBusWindowTextures();
      const busCabinMat = new THREE.MeshStandardMaterial({
        map: busWinTex.map,
        emissive: '#ffffff',
        emissiveMap: busWinTex.emissiveMap,
        emissiveIntensity: 0.38,
        roughness: 0.14,
        metalness: 0.25,
      });
      this.world.nightEmissiveMaterials.push(busCabinMat);

      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.98, length - 1.15), [
        busCabinMat,
        busCabinMat,
        trimMat,
        trimMat,
        darkGlassMat,
        darkGlassMat,
      ]);
      sideWin.position.set(0, 1.96, 0.05);
      group.add(sideWin);
      for (const pz of [-2.4, -0.8, 0.8, 2.4]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, 1.0, 0.11), trimMat);
        pillar.position.set(0, 1.96, pz);
        group.add(pillar);
      }

      // Transit folding passenger doors on right curb side (-X in +Z local forward)
      for (const dz of [2.95, -0.25]) {
        const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.85, 0.88), darkGlassMat);
        doorGlass.position.set(-width / 2 - 0.01, 1.38, dz);
        group.add(doorGlass);
      }

      // Curved black front windshield mask
      const frontWin = new THREE.Mesh(new THREE.BoxGeometry(width - 0.24, 1.18, 0.12), darkGlassMat);
      frontWin.position.set(0, 1.92, length / 2 - 0.04);
      frontWin.rotation.x = -0.05;
      group.add(frontWin);

      // Iconic White Rooftop AC Pod with 4 Dark Circular Fan Grilles (bottom-right of reference image!)
      const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.26, 3.35), podMat);
      acPod.position.set(0, 3.04, -0.35);
      acPod.castShadow = true;
      group.add(acPod);
      for (const fz of [-1.45, -0.72, 0.02, 0.75]) {
        const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 14), grilleMat);
        fan.position.set(0, 3.16, fz);
        group.add(fan);
      }

      // Crisp Seoul Bus LED Route Header
      const busTex = isBlue
        ? this.busTextures[Math.floor(Math.random() * 2)]
        : this.busTextures[2];
      const ledSign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 0.4),
        new THREE.MeshStandardMaterial({
          map: busTex,
          emissive: '#ffffff',
          emissiveMap: busTex,
          emissiveIntensity: 0.9,
        })
      );
      ledSign.position.set(0, 2.58, length / 2 + 0.04);
      group.add(ledSign);

      // Bus wing mirrors
      for (const sx of [-1, 1]) {
        const mir = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.18), trimMat);
        mir.position.set(sx * (width / 2 + 0.12), 1.95, length / 2 - 0.12);
        group.add(mir);
      }

      wheelPositions = [
        [-width / 2 + 0.04, 0.46, 2.55],
        [width / 2 - 0.04, 0.46, 2.55],
        [-width / 2 + 0.04, 0.46, -2.55],
        [width / 2 - 0.04, 0.46, -2.55],
      ];
    } else if (kind === 'van') {
      length = 4.95;
      width = 1.96;
      const cabMat = new THREE.MeshPhysicalMaterial({ color: '#f4f6f9', roughness: 0.26, metalness: 0.15, clearcoat: 0.85 });
      const cargoMat = new THREE.MeshStandardMaterial({ color: '#e6edf4', roughness: 0.42, metalness: 0.1 });
      const stripeMat = new THREE.MeshStandardMaterial({ color: '#2b9e84', roughness: 0.45 });

      const cargo = new THREE.Mesh(new THREE.BoxGeometry(width, 1.78, 3.15), cargoMat);
      cargo.position.set(0, 1.38, -0.82);
      cargo.castShadow = true;
      cargo.receiveShadow = true;
      group.add(cargo);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.24, 3.17), stripeMat);
      stripe.position.set(0, 1.28, -0.82);
      group.add(stripe);

      const cabGeo = this._getSculptedProfileGeo(
        'van_cab',
        [
          [0.7, 0.36],
          [2.38, 0.36],
          [2.45, 0.85],
          [2.22, 1.32],
          [1.76, 1.95],
          [0.7, 1.98],
        ],
        width - 0.08,
        0.1
      );
      const cab = new THREE.Mesh(cabGeo, cabMat);
      cab.castShadow = true;
      group.add(cab);

      const win = new THREE.Mesh(new THREE.BoxGeometry(width - 0.22, 0.56, 0.9), darkGlassMat);
      win.position.set(0, 1.56, 1.75);
      win.rotation.x = 0.42;
      group.add(win);

      wheelPositions = [
        [-width / 2 + 0.05, 0.4, 1.52],
        [width / 2 - 0.05, 0.4, 1.52],
        [-width / 2 + 0.05, 0.4, -1.55],
        [width / 2 - 0.05, 0.4, -1.55],
      ];
    } else if (kind === 'minivan') {
      // Korean White/Silver Passenger Minivan (Starex / Carnival style — right in center of Image 3!)
      length = 4.88;
      width = 1.95;
      const vanColors = ['#f2f4f7', '#dfe4ec', '#2c323b'];
      const color = vanColors[Math.floor(Math.random() * vanColors.length)];
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.2,
        metalness: 0.34,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
      });

      const bodyGeo = this._getSculptedProfileGeo(
        'minivan_body',
        [
          [-2.38, 0.34],
          [2.32, 0.34],
          [2.42, 0.65],
          [2.28, 1.06],
          [1.42, 1.24],
          [0.72, 1.82],
          [-2.18, 1.8],
          [-2.38, 1.2],
          [-2.42, 0.62],
        ],
        width,
        0.12
      );
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      group.add(bodyMesh);

      const glassGeo = this._getSculptedProfileGeo(
        'minivan_glass',
        [
          [-2.22, 1.16],
          [1.34, 1.18],
          [0.68, 1.74],
          [-2.12, 1.73],
        ],
        width - 0.14,
        0.05
      );
      group.add(new THREE.Mesh(glassGeo, darkGlassMat));

      // Sliding door track & B/C-pillars
      for (const pz of [-0.95, 0.15]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(width - 0.02, 0.56, 0.1), trimMat);
        pil.position.set(0, 1.45, pz);
        group.add(pil);
      }

      const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.6, 0.3, 0.08), grilleMat);
      grille.position.set(0, 0.64, length / 2 - 0.02);
      group.add(grille);

      wheelPositions = [
        [-width / 2 + 0.06, 0.36, 1.54],
        [width / 2 - 0.06, 0.36, 1.54],
        [-width / 2 + 0.06, 0.36, -1.52],
        [width / 2 - 0.06, 0.36, -1.52],
      ];
    } else {
      // Sculpted Aerodynamic Seoul Taxi / Modern Sedan / Crossover SUV (matching reference photo!)
      const isTaxi = kind === 'taxiOrange' || kind === 'taxiSilver';
      const isSuv = kind === 'suv';
      length = isSuv ? 4.52 : 4.35;
      width = isSuv ? 1.92 : 1.84;

      const sedanPalette = ['#e7ebf0', '#cfd6de', '#49525e', '#29303a', '#7c8a99', '#d8dfe6', '#5e6b7a'];
      const color =
        kind === 'taxiOrange'
          ? '#e57b35'
          : kind === 'taxiSilver'
            ? '#d6dce3'
            : sedanPalette[Math.floor(Math.random() * sedanPalette.length)];

      const bodyMat = new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.2,
        metalness: 0.38,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
      });

      const chassisProfile = isSuv
        ? [
            [-2.18, 0.34],
            [2.14, 0.34],
            [2.24, 0.62],
            [2.16, 0.96],
            [1.15, 1.08],
            [0.45, 1.66],
            [-1.58, 1.64],
            [-2.08, 1.12],
            [-2.22, 0.68],
          ]
        : [
            [-2.12, 0.31],
            [2.08, 0.31],
            [2.18, 0.56],
            [2.06, 0.84],
            [1.06, 0.98],
            [0.28, 1.46],
            [-1.08, 1.45],
            [-1.78, 1.04],
            [-2.14, 0.92],
            [-2.18, 0.56],
          ];

      const bodyGeo = this._getSculptedProfileGeo(
        isSuv ? 'suv_body' : 'sedan_body',
        chassisProfile,
        width,
        0.12
      );
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      group.add(bodyMesh);

      // Sleek Flush Tinted Greenhouse Glass (windshield + rear glass + side windows)
      const glassProfile = isSuv
        ? [
            [-1.52, 1.06],
            [1.04, 1.05],
            [0.42, 1.59],
            [-1.48, 1.57],
          ]
        : [
            [-1.66, 1.01],
            [0.98, 0.96],
            [0.25, 1.4],
            [-1.04, 1.39],
          ];
      const glassGeo = this._getSculptedProfileGeo(
        isSuv ? 'suv_glass' : 'sedan_glass',
        glassProfile,
        width - 0.16,
        0.05
      );
      const glassMesh = new THREE.Mesh(glassGeo, darkGlassMat);
      group.add(glassMesh);

      // Black B-pillar window divider + chrome lower window beltline + shark-fin roof antenna
      const bPillar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 0.42, 0.1), trimMat);
      bPillar.position.set(0, isSuv ? 1.34 : 1.2, -0.18);
      group.add(bPillar);

      const chromeMat = new THREE.MeshStandardMaterial({ color: '#dce3ec', metalness: 0.88, roughness: 0.18 });
      const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(width - 0.03, 0.03, isSuv ? 2.4 : 2.1), chromeMat);
      beltTrim.position.set(0, isSuv ? 1.06 : 0.98, -0.25);
      group.add(beltTrim);

      const sharkFin = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 4), bodyMat);
      sharkFin.position.set(0, isSuv ? 1.72 : 1.52, -0.95);
      group.add(sharkFin);

      // Front radiator grille & lower air intake
      const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.54, 0.24, 0.08), grilleMat);
      grille.position.set(0, 0.56, length / 2 - 0.02);
      group.add(grille);

      // Side mirrors
      for (const sx of [-1, 1]) {
        const mir = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.18), bodyMat);
        mir.position.set(sx * (width / 2 + 0.05), 1.04, 0.72);
        group.add(mir);
      }

      if (isTaxi) {
        const capMat = new THREE.MeshStandardMaterial({
          color: '#ffd642',
          emissive: '#ffb81c',
          emissiveIntensity: 0.85,
          roughness: 0.3,
        });
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.17, 0.26), capMat);
        cap.position.set(0, isSuv ? 1.76 : 1.56, -0.15);
        group.add(cap);
      }

      wheelPositions = [
        [-width / 2 + 0.06, 0.35, 1.34],
        [width / 2 - 0.06, 0.35, 1.34],
        [-width / 2 + 0.06, 0.35, -1.32],
        [width / 2 - 0.06, 0.35, -1.32],
      ];
    }

    // Soft Ambient-Occlusion Ground Shadow Decal underneath vehicle (grounds cars realistically!)
    const shadowDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 0.35, length + 0.45),
      new THREE.MeshBasicMaterial({
        color: '#0e131a',
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    shadowDecal.rotation.x = -Math.PI / 2;
    shadowDecal.position.y = 0.02;
    group.add(shadowDecal);

    // Wrap-around LED Headlights (+Z front), White Korean License Plates & Modern LED Tail-Light Bar (-Z rear)
    const plateMat = new THREE.MeshStandardMaterial({ color: '#f4f7fa', roughness: 0.4 });
    const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.13, 0.05), plateMat);
    frontPlate.position.set(0, 0.46, length / 2);
    group.add(frontPlate);
    const rearPlate = frontPlate.clone();
    rearPlate.position.set(0, 0.62, -length / 2);
    group.add(rearPlate);

    // Full-width subtle LED tail-light bar on modern cars
    if (!kind.startsWith('seoulBus') && kind !== 'van') {
      const lightBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.055, 0.09), brakeMat);
      lightBar.position.set(0, 0.82, -length / 2 + 0.03);
      group.add(lightBar);
    }

    for (const sx of [-width * 0.33, width * 0.33]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.1), headMat);
      hl.position.set(sx, 0.72, length / 2 - 0.03);
      group.add(hl);

      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.1), brakeMat);
      bl.position.set(sx, 0.78, -length / 2 + 0.03);
      group.add(bl);
    }

    // 4 Textured 5-Spoke Alloy Wheels!
    const wheelR = kind.startsWith('seoulBus') ? 0.46 : 0.35;
    const wheelTex = createAlloyWheelTexture();
    const rimCapMat = new THREE.MeshStandardMaterial({
      map: wheelTex,
      roughness: 0.32,
      metalness: 0.68,
    });
    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.25, 18);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMats = [wheelMat, rimCapMat, rimCapMat];

    const wheels = [];
    for (const [wx, wy, wz] of wheelPositions) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, wy, wz);
      wGroup.add(new THREE.Mesh(wheelGeo, wheelMats));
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
    if (r < 0.16) return 'taxiOrange';
    if (r < 0.28) return 'taxiSilver';
    if (r < 0.42) return 'minivan';
    if (r < 0.52) return 'van';
    if (r < 0.78) return 'sedan';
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
