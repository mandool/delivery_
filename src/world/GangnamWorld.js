import * as THREE from 'three';
import {
  WORLD,
  STORES,
  CUSTOMERS,
  LOBBY_BUILDINGS,
  TOURIST_PROFILES,
  SUBWAY_EXITS,
  TIME_PRESETS,
} from '../config/worldData.js';
import {
  createStoreSignTexture,
  createSubwaySignTexture,
  createBuildingFacadeTextures,
  createRetailPodiumTexture,
  createBillboardTexture,
  createSidewalkTextures,
  createAsphaltTextures,
  createLimestoneWallTextures,
  createDarkGraniteTextures,
  createEscalatorTreadTexture,
  createFoliageTextures,
  createBarkTextures,
  createManholeTexture,
  createTactileTexture,
  createRoadDirectionSignTexture,
} from '../utils/canvasTextures.js';

export class GangnamWorld {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.colliders = []; // { type: 'box', minX, maxX, minZ, maxZ } | { type: 'circle', x, z, r }
    this.storeZones = new Map();
    this.customerNPCs = new Map();
    this.taxiStands = new Map(); // slotId -> dynamic random tourist entry
    this.celebratingTourists = [];
    this._touristSeq = 1;
    this.nightEmissiveMaterials = [];
    this.lampLights = [];
    this.lampBulbs = [];
    this.ambientWalkers = [];
    this.petalSystem = null;
    this.skyUniforms = null;

    this.hills = [];
    this.constructionSite = null;
    this._setupLighting();
    this._buildSkyDome();
    this._buildRoadsAndSidewalks();
    this._buildHillsAndConstructionSite();
    this._buildSubwayExits();
    this._buildStores();
    this._buildIndoorLobbies();
    this._buildSkyline();
    this._buildStreetPropsAndTrees();
    this._buildCustomers();
    this._buildTaxiStands();
    this._buildAmbientWalkers();
    this._buildFloatingPetals();
    this._buildUndergroundMall();

    this.inUnderground = false;
    this.savedSurfacePos = new THREE.Vector3(-15.2, WORLD.SIDEWALK_Y, -18.5);
    this.setTimeOfDay('morning');
  }

  _setupLighting() {
    this.ambientLight = new THREE.AmbientLight('#ffffff', 0.3);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight('#cde8ff', '#b5a898', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff6e5', 2.55);
    this.sunLight.position.set(38, 54, 28);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(4096, 4096);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 160;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
  }

  _buildSkyDome() {
    this.skyUniforms = {
      topColor: { value: new THREE.Color('#7cc7f7') },
      bottomColor: { value: new THREE.Color('#f9ebd2') },
    };

    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t = clamp(pow(max(h, 0.0), 0.55), 0.0, 1.0);
          gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
        }
      `,
    });

    const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 24, 16), skyMat);
    this.scene.add(sky);
  }

  setTimeOfDay(presetKey) {
    const p = TIME_PRESETS[presetKey] || TIME_PRESETS.morning;
    this.currentPreset = presetKey;

    this.skyUniforms.topColor.value.set(p.skyTop);
    this.skyUniforms.bottomColor.value.set(p.skyBottom);

    this.scene.fog = new THREE.Fog(p.fogColor, p.fogNear, p.fogFar);

    this.sunLight.color.set(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.sunLight.position.set(...p.sunPos);

    this.hemiLight.color.set(p.hemiSky);
    this.hemiLight.groundColor.set(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;
    this.ambientLight.intensity = p.ambientIntensity;

    const nf = p.nightFactor;
    for (const mat of this.nightEmissiveMaterials) {
      mat.emissiveIntensity = 0.08 + nf * 1.15;
    }
    for (const mat of this.lampBulbs) {
      mat.emissiveIntensity = 0.25 + nf * 2.2;
    }
    for (const light of this.lampLights) {
      light.intensity = nf * 14.0;
    }
  }

  _addBoxCollider(cx, cz, w, d) {
    this.colliders.push({
      type: 'box',
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
    });
  }

  _addCircleCollider(x, z, r) {
    this.colliders.push({ type: 'circle', x, z, r });
  }

  _buildUndergroundMall() {
    this._buildPoliceStation();
    this._buildASCenter();
    this.undergroundGroup = new THREE.Group();
    this.undergroundGroup.position.set(0, -20, 0);
    this.undergroundGroup.visible = false;
    this.scene.add(this.undergroundGroup);

    const W = 56;
    const D = 18;
    const H = 4.6;

    const mallAmbient = new THREE.AmbientLight('#fff7eb', 0.95);
    this.undergroundGroup.add(mallAmbient);
    for (const lx of [-18, 0, 18]) {
      const pl = new THREE.PointLight('#fff3d6', 24, 34, 1.4);
      pl.position.set(lx, H - 0.6, 0);
      this.undergroundGroup.add(pl);
    }

    const floorMat = new THREE.MeshStandardMaterial({ color: '#ece7de', roughness: 0.25, metalness: 0.08 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.undergroundGroup.add(floor);

    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 8, 4.2),
      new THREE.MeshStandardMaterial({ color: '#d8d0c3', roughness: 0.4 })
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.y = 0.01;
    this.undergroundGroup.add(runner);

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(W, D),
      new THREE.MeshStandardMaterial({ color: '#f5f2eb', roughness: 0.7 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = H;
    this.undergroundGroup.add(ceil);

    const ledMat = new THREE.MeshBasicMaterial({ color: '#fffbe8' });
    for (let lx = -22; lx <= 22; lx += 8) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.08, 0.45), ledMat);
      strip.position.set(lx, H - 0.05, 0);
      this.undergroundGroup.add(strip);
    }

    const endWallMat = new THREE.MeshStandardMaterial({ color: '#d4cdc2', roughness: 0.7 });
    for (const sx of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.BoxGeometry(0.6, H, D), endWallMat);
      ew.position.set(sx * (W / 2), H / 2, 0);
      this.undergroundGroup.add(ew);

      const portal = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 3.0, 4.2),
        new THREE.MeshStandardMaterial({ color: '#2db44c', emissive: '#1e8a38', emissiveIntensity: 0.5 })
      );
      portal.position.set(sx * (W / 2 - 0.4), 1.5, 0);
      this.undergroundGroup.add(portal);
    }

    const ugShops = [
      { name: '스타일 패션', sub: 'GANGNAM FASHION', bg: '#4f3b5c', color: '#f7e9ff', x: -18, z: -D / 2 + 1.2 },
      { name: '강남 액세서리', sub: 'JEWELRY & ACC', bg: '#9e506c', color: '#fff0f5', x: -6, z: -D / 2 + 1.2 },
      { name: '폰케이스 샵', sub: 'MOBILE CASE', bg: '#2f5c78', color: '#eef8ff', x: 6, z: -D / 2 + 1.2 },
      { name: '지하상가 플라워', sub: 'FLOWER BOUTIQUE', bg: '#386e56', color: '#f0fff6', x: 18, z: -D / 2 + 1.2 },
      { name: '빈티지 스니커즈', sub: 'SNEAKER LAB', bg: '#424752', color: '#ffffff', x: -18, z: D / 2 - 1.2 },
      { name: '미니 디저트', sub: 'MACARON & TEA', bg: '#a35d40', color: '#fff6ee', x: -6, z: D / 2 - 1.2 },
      { name: '문구 & 팬시', sub: 'STATIONERY', bg: '#8a6d29', color: '#fffbe6', x: 6, z: D / 2 - 1.2 },
      { name: '서울 기념품샵', sub: 'SEOUL SOUVENIR', bg: '#234a3f', color: '#f0fff9', x: 18, z: D / 2 - 1.2 },
    ];
    const shopWinMat = new THREE.MeshStandardMaterial({
      color: '#ffecc9',
      emissive: '#ffd588',
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    for (const s of ugShops) {
      const sg = new THREE.Group();
      sg.position.set(s.x, 0, s.z);
      if (s.z > 0) sg.rotation.y = Math.PI;

      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(10.5, H - 0.1, 2.2),
        new THREE.MeshStandardMaterial({ color: '#ede8df', roughness: 0.65 })
      );
      frame.position.y = (H - 0.1) / 2;
      sg.add(frame);

      const win = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.4, 0.15), shopWinMat);
      win.position.set(0, 1.3, 1.12);
      sg.add(win);

      const signTex = createStoreSignTexture(s.name, s.sub, s.bg, s.color, '🛍️');
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 1.1, 0.18),
        new THREE.MeshStandardMaterial({ map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.38 })
      );
      sign.position.set(0, 3.45, 1.14);
      sg.add(sign);

      this.undergroundGroup.add(sg);
    }

    const benchMat = new THREE.MeshStandardMaterial({ color: '#9c6b43', roughness: 0.75 });
    for (const bx of [-12, 0, 12]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.75), benchMat);
      bench.position.set(bx, 0.225, 0);
      this.undergroundGroup.add(bench);
    }
  }

  _buildPoliceStation() {
    // Prominent open location near Gangnam Station NE plaza!
    this.policePos = { x: 24.5, z: -36.5 };
    const g = new THREE.Group();
    g.position.set(this.policePos.x, WORLD.SIDEWALK_Y, this.policePos.z);

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 4.6, 5.8),
      new THREE.MeshStandardMaterial({ color: '#eef2f7', roughness: 0.65 })
    );
    wall.position.y = 2.3;
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);

    const band = new THREE.Mesh(
      new THREE.BoxGeometry(7.35, 0.65, 5.95),
      new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.4 })
    );
    band.position.y = 3.85;
    g.add(band);

    const signTex = createStoreSignTexture('강남 파출소', 'GANGNAM POLICE', '#1e3a8a', '#ffffff', '🚓');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 1.35, 0.22),
      new THREE.MeshStandardMaterial({ map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.42 })
    );
    sign.position.set(0, 3.85, 2.98);
    g.add(sign);

    // Police roof beacon (red & blue)
    const redL = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.36, 0.45),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.6 })
    );
    redL.position.set(-0.45, 4.8, 2.5);
    g.add(redL);
    const blueL = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.36, 0.45),
      new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 1.6 })
    );
    blueL.position.set(0.45, 4.8, 2.5);
    g.add(blueL);

    // Drop-off ring in front (+Z)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.85, 28),
      new THREE.MeshBasicMaterial({ color: '#3b82f6', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.03, 4.8);
    g.add(ring);

    this.policeDropPos = { x: this.policePos.x, z: this.policePos.z + 4.8 };
    this.root.add(g);
    this._addBoxCollider(this.policePos.x, this.policePos.z, 7.4, 6.0);
  }

  _buildASCenter() {
    // Robot A/S & Battery Charging Center near Gangnam Station SE plaza!
    this.asPos = { x: 25.0, z: 36.0 };
    const g = new THREE.Group();
    g.position.set(this.asPos.x, WORLD.SIDEWALK_Y, this.asPos.z);
    g.rotation.y = Math.PI; // Faces -Z toward Teheran-ro

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 4.4, 5.4),
      new THREE.MeshStandardMaterial({ color: '#f0fdf4', roughness: 0.65 })
    );
    wall.position.y = 2.2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);

    const signTex = createStoreSignTexture('로봇 A/S 센터', 'ENERGY CHARGE', '#15803d', '#ffffff', '🔧');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.3, 0.22),
      new THREE.MeshStandardMaterial({ map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.42 })
    );
    sign.position.set(0, 3.65, 2.78);
    g.add(sign);

    const padRing = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.85, 28),
      new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.88, side: THREE.DoubleSide })
    );
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.set(0, 0.03, 4.5);
    g.add(padRing);

    this.asPadPos = { x: this.asPos.x, z: this.asPos.z - 4.5 };
    this.root.add(g);
    this._addBoxCollider(this.asPos.x, this.asPos.z, 7.0, 5.6);
  }

  enterUnderground(botRoot) {
    if (this.inUnderground) return;
    this.inUnderground = true;
    this.savedSurfacePos.copy(botRoot.position);
    this.root.visible = false;
    this.undergroundGroup.visible = true;
    botRoot.position.set(-22, -20.0, 0);
  }

  exitUnderground(botRoot) {
    if (!this.inUnderground) return;
    this.inUnderground = false;
    this.undergroundGroup.visible = false;
    this.root.visible = true;
    botRoot.position.copy(this.savedSurfacePos);
    botRoot.position.y = this.getGroundY(botRoot.position.x, botRoot.position.z);
  }

  getNearestSubwayExit(x, z) {
    let best = null;
    let bestD = Infinity;
    for (const ex of SUBWAY_EXITS) {
      const d = Math.hypot(ex.x - x, ex.z - z);
      if (d < bestD) {
        bestD = d;
        best = ex;
      }
    }
    return bestD < 5.0 ? best : null;
  }

  /**
   * Smooth ground height query across all 4 stations & 4 major roads (or flat mall floor when underground!)
   */
  getGroundY(x, z) {
    if (this.inUnderground) return -20.0;
    const dzTeheran = Math.abs(z) - WORLD.EW_HALF_W;
    const dzBongeunsa = Math.abs(z - WORLD.BONGEUNSA_Z) - WORLD.BONGEUNSA_HALF_W;
    if (dzTeheran <= 0 || dzBongeunsa <= 0) return WORLD.ROAD_Y;

    const dxGangnam = Math.abs(x) - WORLD.NS_HALF_W;
    const dxYeoksam = Math.abs(x - WORLD.YEOKSAM_X) - WORLD.NONHYEON_HALF_W;
    if (dxGangnam <= 0 || dxYeoksam <= 0) return WORLD.ROAD_Y;

    // Inner central alleyways (강남 먹자골목 Z=-77.5 & 역삼 사잇길 X=88)
    const inCenterBox =
      x > WORLD.NS_HALF_W &&
      x < WORLD.YEOKSAM_X - WORLD.NONHYEON_HALF_W &&
      z > WORLD.BONGEUNSA_Z + WORLD.BONGEUNSA_HALF_W &&
      z < -WORLD.EW_HALF_W;
    const dxInner = inCenterBox ? Math.abs(x - WORLD.INNER_NS_X) - WORLD.INNER_HALF_W : 99;
    const dzInner = inCenterBox ? Math.abs(z - WORLD.INNER_EW_Z) - WORLD.INNER_HALF_W : 99;
    if (dxInner <= 0 || dzInner <= 0) return WORLD.ROAD_Y;

    const edgeDist = Math.min(dxGangnam, dxYeoksam, dzTeheran, dzBongeunsa, dxInner, dzInner);
    const ramp = Math.min(Math.max(edgeDist / 0.75, 0), 1);
    return WORLD.ROAD_Y + ramp * WORLD.SIDEWALK_Y;
  }

  /**
   * Keeps the directional sun shadow frustum centered around the robot across the entire 4-station map
   */
  updateShadowFocus(targetX, targetZ = 0) {
    const cx = THREE.MathUtils.clamp(targetX, -20, 195);
    const cz = THREE.MathUtils.clamp(targetZ, -175, 25);
    this.sunLight.target.position.set(cx, 0, cz);
    if (!this.sunLight.target.parent) {
      this.scene.add(this.sunLight.target);
    }
    const offX = this.currentPreset === 'sunset' ? -48 : this.currentPreset === 'night' ? -25 : 38;
    const offZ = this.currentPreset === 'sunset' ? 30 : this.currentPreset === 'night' ? -28 : 26;
    this.sunLight.position.x = cx + offX;
    this.sunLight.position.z = cz + offZ;
  }

  _buildRoadsAndSidewalks() {
    const asphalt = createAsphaltTextures();
    asphalt.map.repeat.set(30, 26);
    asphalt.bumpMap.repeat.set(30, 26);
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphalt.map,
      bumpMap: asphalt.bumpMap,
      bumpScale: 0.04,
      roughness: 0.84,
      metalness: 0.06,
    });

    // Base road plane covering all 4 stations (강남·역삼·신논현·언주)
    const roadPlane = new THREE.Mesh(new THREE.PlaneGeometry(460, 420), roadMat);
    roadPlane.rotation.x = -Math.PI / 2;
    roadPlane.position.set(88, 0, -78);
    roadPlane.receiveShadow = true;
    this.root.add(roadPlane);

    // 9 Elevated Sidewalk Slabs (3x3 grid framing the 2x2 crossroads!) with bump-mapped granite stone pavers!
    const swTex = createSidewalkTextures();
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: swTex.map,
      bumpMap: swTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.78,
      metalness: 0.04,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: '#c9c2b5',
      roughness: 0.78,
    });

    // Sidewalk Slabs: split center block into 4 sub-quadrants around inner alleyways (X=88, Z=-77.5)!
    const xOuter = [
      { minX: -98, maxX: -WORLD.NS_HALF_W },
      { minX: WORLD.YEOKSAM_X + WORLD.NONHYEON_HALF_W, maxX: 274 },
    ];
    const zOuter = [
      { minZ: -252, maxZ: WORLD.BONGEUNSA_Z - WORLD.BONGEUNSA_HALF_W },
      { minZ: WORLD.EW_HALF_W, maxZ: 96 },
    ];
    const xCenterPair = [
      { minX: WORLD.NS_HALF_W, maxX: WORLD.INNER_NS_X - WORLD.INNER_HALF_W },
      { minX: WORLD.INNER_NS_X + WORLD.INNER_HALF_W, maxX: WORLD.YEOKSAM_X - WORLD.NONHYEON_HALF_W },
    ];
    const zCenterPair = [
      { minZ: WORLD.BONGEUNSA_Z + WORLD.BONGEUNSA_HALF_W, maxZ: WORLD.INNER_EW_Z - WORLD.INNER_HALF_W },
      { minZ: WORLD.INNER_EW_Z + WORLD.INNER_HALF_W, maxZ: -WORLD.EW_HALF_W },
    ];

    const addSidewalkSlab = (minX, maxX, minZ, maxZ) => {
      const w = maxX - minX;
      const d = maxZ - minZ;
      const cx = (minX + maxX) / 2;
      const cz = (minZ + maxZ) / 2;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w, WORLD.SIDEWALK_Y, d), sidewalkMat);
      slab.position.set(cx, WORLD.SIDEWALK_Y / 2, cz);
      slab.receiveShadow = true;
      this.root.add(slab);

      if (minZ > -240) {
        const cN = new THREE.Mesh(new THREE.BoxGeometry(w, WORLD.SIDEWALK_Y + 0.015, 0.45), curbMat);
        cN.position.set(cx, (WORLD.SIDEWALK_Y + 0.015) / 2, minZ + 0.22);
        this.root.add(cN);
      }
      if (maxZ < 85) {
        const cS = new THREE.Mesh(new THREE.BoxGeometry(w, WORLD.SIDEWALK_Y + 0.015, 0.45), curbMat);
        cS.position.set(cx, (WORLD.SIDEWALK_Y + 0.015) / 2, maxZ - 0.22);
        this.root.add(cS);
      }
      if (minX > -90) {
        const cW = new THREE.Mesh(new THREE.BoxGeometry(0.45, WORLD.SIDEWALK_Y + 0.015, d), curbMat);
        cW.position.set(minX + 0.22, (WORLD.SIDEWALK_Y + 0.015) / 2, cz);
        this.root.add(cW);
      }
      if (maxX < 260) {
        const cE = new THREE.Mesh(new THREE.BoxGeometry(0.45, WORLD.SIDEWALK_Y + 0.015, d), curbMat);
        cE.position.set(maxX - 0.22, (WORLD.SIDEWALK_Y + 0.015) / 2, cz);
        this.root.add(cE);
      }
    };

    for (const xr of [...xOuter, { minX: WORLD.NS_HALF_W, maxX: WORLD.YEOKSAM_X - WORLD.NONHYEON_HALF_W }]) {
      for (const zr of zOuter) addSidewalkSlab(xr.minX, xr.maxX, zr.minZ, zr.maxZ);
    }
    for (const xr of xOuter) {
      addSidewalkSlab(xr.minX, xr.maxX, WORLD.BONGEUNSA_Z + WORLD.BONGEUNSA_HALF_W, -WORLD.EW_HALF_W);
    }
    for (const xr of xCenterPair) {
      for (const zr of zCenterPair) addSidewalkSlab(xr.minX, xr.maxX, zr.minZ, zr.maxZ);
    }

    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3f5f8', roughness: 0.65 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#ecc044', roughness: 0.6 });
    const busBlueMat = new THREE.MeshStandardMaterial({ color: '#4c94e8', roughness: 0.55 });
    const tactileTex = createTactileTexture();
    const tactileYellowMat = new THREE.MeshStandardMaterial({ map: tactileTex, roughness: 0.72 });
    const busTint = new THREE.MeshStandardMaterial({
      color: '#3b6ea8',
      roughness: 0.85,
      transparent: true,
      opacity: 0.16,
    });

    const addStripe = (x, z, w, d, mat, y = 0.012) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };

    // Gangnam-daero (X = 0) 6-lane segments: South of 강남, between 강남↔신논현, North of 신논현
    const gnZSegs = [
      { cz: 42, len: 52 },
      { cz: -77.5, len: 122 },
      { cz: -206, len: 68 },
    ];
    for (const seg of gnZSegs) {
      addStripe(-0.62, seg.cz, 0.16, seg.len, yellowMat);
      addStripe(0.62, seg.cz, 0.16, seg.len, yellowMat);
      addStripe(-4.3, seg.cz, 0.22, seg.len, busBlueMat);
      addStripe(4.3, seg.cz, 0.22, seg.len, busBlueMat);
      addStripe(-2.5, seg.cz, 3.2, seg.len, busTint, 0.008);
      addStripe(2.5, seg.cz, 3.2, seg.len, busTint, 0.008);
      for (let dz = -seg.len / 2 + 3; dz <= seg.len / 2 - 3; dz += 7.5) {
        addStripe(-7.85, seg.cz + dz, 0.16, 3.4, whiteMat);
        addStripe(7.85, seg.cz + dz, 0.16, 3.4, whiteMat);
      }
    }

    // Gangnam-daero Central Median Islands + Iron Safety Fence + Yellow Nose Bollards!
    const medianStoneMat = new THREE.MeshStandardMaterial({ color: '#b5afa4', roughness: 0.8 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: '#4f7a44', roughness: 0.85 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: '#232830', metalness: 0.7, roughness: 0.35 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: '#f5c22b', emissive: '#c99712', emissiveIntensity: 0.25, roughness: 0.4 });
    for (const m of [{ z: 32, len: 28 }, { z: -77.5, len: 108 }, { z: -188, len: 28 }]) {
      const med = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, m.len), medianStoneMat);
      med.position.set(0, 0.11, m.z);
      med.receiveShadow = true;
      med.castShadow = true;
      this.root.add(med);

      const hedge = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, m.len - 2.6), hedgeMat);
      hedge.position.set(0, 0.34, m.z);
      hedge.castShadow = true;
      this.root.add(hedge);

      // Center iron median guardrail rails & posts
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, m.len - 1.6), fenceMat);
      topRail.position.set(0, 0.86, m.z);
      this.root.add(topRail);
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, m.len - 1.6), fenceMat);
      midRail.position.set(0, 0.62, m.z);
      this.root.add(midRail);
      for (let pz = -m.len / 2 + 1.2; pz <= m.len / 2 - 1.2; pz += 2.6) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 6), fenceMat);
        post.position.set(0, 0.54, m.z + pz);
        this.root.add(post);
      }

      // Reflective yellow traffic hazard bollards at both ends of median island
      for (const endSign of [-1, 1]) {
        const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.78, 10), hazardMat);
        bPost.position.set(0, 0.56, m.z + endSign * (m.len / 2 - 0.55));
        bPost.castShadow = true;
        this.root.add(bPost);
      }

      this._addBoxCollider(0, m.z, 1.2, m.len);
    }
    this._buildBusStopShelter(0, -34);
    this._buildBusStopShelter(0, -118);

    // Nonhyeon-ro (X = 175) 4-lane segments: 역삼역 ↔ 언주역
    for (const seg of gnZSegs) {
      addStripe(WORLD.YEOKSAM_X - 0.18, seg.cz, 0.15, seg.len, yellowMat);
      addStripe(WORLD.YEOKSAM_X + 0.18, seg.cz, 0.15, seg.len, yellowMat);
      for (let dz = -seg.len / 2 + 3; dz <= seg.len / 2 - 3; dz += 7.5) {
        addStripe(WORLD.YEOKSAM_X - 4.05, seg.cz + dz, 0.16, 3.4, whiteMat);
        addStripe(WORLD.YEOKSAM_X + 4.05, seg.cz + dz, 0.16, 3.4, whiteMat);
      }
    }

    // Teheran-ro (Z = 0) AND Bongeunsa-ro (Z = -155) 4-lane segments
    const ewXSegs = [
      { cx: -52, len: 64 },
      { cx: 89.5, len: 141 }, // Huge wide scenic avenue between 강남/신논현 and 역삼/언주!
      { cx: 224, len: 70 },
    ];
    for (const roadZ of [0, WORLD.BONGEUNSA_Z]) {
      for (const seg of ewXSegs) {
        addStripe(seg.cx, roadZ - 0.18, seg.len, 0.15, yellowMat);
        addStripe(seg.cx, roadZ + 0.18, seg.len, 0.15, yellowMat);
        for (let dx = -seg.len / 2 + 3; dx <= seg.len / 2 - 3; dx += 7.5) {
          addStripe(seg.cx + dx, roadZ - 4.05, 3.4, 0.16, whiteMat);
          addStripe(seg.cx + dx, roadZ + 4.05, 3.4, 0.16, whiteMat);
        }
      }
    }

    // Inner Central Alleyways Dashed Yellow Center Lines (강남 먹자골목 Z=-77.5 & 역삼 사잇길 X=88)
    for (let ix = 16; ix <= 162; ix += 6.5) {
      if (Math.abs(ix - WORLD.INNER_NS_X) < 5.5) continue;
      addStripe(ix, WORLD.INNER_EW_Z, 3.0, 0.14, yellowMat);
    }
    for (let iz = -142; iz <= -12; iz += 6.5) {
      if (Math.abs(iz - WORLD.INNER_EW_Z) < 5.5) continue;
      addStripe(WORLD.INNER_NS_X, iz, 0.14, 3.0, yellowMat);
    }

    // 16 Zebra Crosswalks + Yellow Tactile Blocks for ALL 4 stations
    for (const cw of WORLD.CROSSWALKS) {
      if (cw.axis === 'EW_WALK') {
        const halfW = (cw.xMax - cw.xMin) / 2;
        for (let sx = cw.xMin + 1.4; sx <= cw.xMax - 1.4; sx += 1.65) {
          addStripe(sx, cw.centerZ, 0.78, 4.3, whiteMat, 0.015);
        }
        addStripe(cw.centerX - halfW - 0.75, cw.centerZ, 0.7, 4.5, tactileYellowMat, WORLD.SIDEWALK_Y + 0.012);
        addStripe(cw.centerX + halfW + 0.75, cw.centerZ, 0.7, 4.5, tactileYellowMat, WORLD.SIDEWALK_Y + 0.012);
      } else {
        for (let sz = cw.zMin + 1.2; sz <= cw.zMax - 1.2; sz += 1.65) {
          addStripe(cw.centerX, sz, 4.3, 0.78, whiteMat, 0.015);
        }
        addStripe(cw.centerX, cw.zMin - 0.75, 4.5, 0.7, tactileYellowMat, WORLD.SIDEWALK_Y + 0.012);
        addStripe(cw.centerX, cw.zMax + 0.75, 4.5, 0.7, tactileYellowMat, WORLD.SIDEWALK_Y + 0.012);
      }
    }

    // Stop Lines & Intersection turn-guide diamonds at ALL 4 stations
    const intersections = [
      { ix: 0, iz: 0, ewOff: 18.6, nsW: 10.2, nsShift: 5.9 },
      { ix: WORLD.YEOKSAM_X, iz: 0, ewOff: 14.9, nsW: 6.8, nsShift: 4.0 },
      { ix: 0, iz: WORLD.BONGEUNSA_Z, ewOff: 18.6, nsW: 10.2, nsShift: 5.9 },
      { ix: WORLD.YEOKSAM_X, iz: WORLD.BONGEUNSA_Z, ewOff: 14.9, nsW: 6.8, nsShift: 4.0 },
    ];
    for (const inter of intersections) {
      addStripe(inter.ix - inter.nsShift, inter.iz - 14.8, inter.nsW, 0.55, whiteMat, 0.016);
      addStripe(inter.ix + inter.nsShift, inter.iz + 14.8, inter.nsW, 0.55, whiteMat, 0.016);
      addStripe(inter.ix - inter.ewOff, inter.iz + 4.05, 0.55, 6.8, whiteMat, 0.016);
      addStripe(inter.ix + inter.ewOff, inter.iz - 4.05, 0.55, 6.8, whiteMat, 0.016);

      const centerMark = new THREE.Mesh(
        new THREE.RingGeometry(2.8, 3.05, 24),
        new THREE.MeshStandardMaterial({ color: '#f5be3b', roughness: 0.7, transparent: true, opacity: 0.35 })
      );
      centerMark.rotation.x = -Math.PI / 2;
      centerMark.position.set(inter.ix, 0.011, inter.iz);
      this.root.add(centerMark);
    }

    // Green Korean Directional Road Signs at key corridor midpoints
    const poleMat = new THREE.MeshStandardMaterial({ color: '#37404c', metalness: 0.6, roughness: 0.4 });
    const dirConfigs = [
      { x: 85, z: -9.5, left: '← 강남역', right: '역삼역 →' },
      { x: 85, z: -145.5, left: '← 신논현역', right: '언주역 →' },
      { x: 13.5, z: -76, left: '← 신논현', right: '강남역 →' },
      { x: 165.5, z: -76, left: '← 언주역', right: '역삼역 →' },
    ];
    for (const dc of dirConfigs) {
      const tex = createRoadDirectionSignTexture(dc.left, dc.right);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: 0.25,
        roughness: 0.4,
      });
      this.nightEmissiveMaterials.push(mat);
      const g = new THREE.Group();
      g.position.set(dc.x, WORLD.SIDEWALK_Y, dc.z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.2, 8), poleMat);
      pole.position.y = 2.1;
      g.add(pole);
      const board = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.18, 0.16), mat);
      board.position.y = 4.05;
      g.add(board);
      this.root.add(g);
      this._addCircleCollider(dc.x, dc.z, 0.25);
    }

    // Cast-Iron Seoul Manhole Covers & Curb Storm Drains for authentic street detail!
    const mhTex = createManholeTexture();
    const mhMat = new THREE.MeshStandardMaterial({
      map: mhTex,
      transparent: true,
      roughness: 0.55,
      metalness: 0.45,
    });
    const mhGeo = new THREE.CircleGeometry(0.52, 16);
    mhGeo.rotateX(-Math.PI / 2);
    const mhSpots = [
      [-6.1, -6.5], [6.1, 5.2], [-3.8, -22], [7.8, -36], [-8.0, 20],
      [-24, 2.3], [28, -2.3], [62, 4.1], [118, -3.8], [171, -24], [3.5, -148], [172, -142],
    ];
    for (const [mx, mz] of mhSpots) {
      const mh = new THREE.Mesh(mhGeo, mhMat);
      mh.position.set(mx, 0.017, mz);
      this.root.add(mh);
    }

    // Stainless-steel Pedestrian Sidewalk Guardrails, Tactile Guidance Lines & Bike Racks!
    this._buildSidewalkGuardrails();
  }

  _buildSidewalkGuardrails() {
    const railMat = new THREE.MeshStandardMaterial({ color: '#8a929b', metalness: 0.72, roughness: 0.3 });
    const bollardMat = new THREE.MeshStandardMaterial({ color: '#393f47', metalness: 0.35, roughness: 0.55 });
    const bollardBandMat = new THREE.MeshStandardMaterial({ color: '#f0c43e', emissive: '#b58d19', emissiveIntensity: 0.2 });

    const addFenceSpan = (x1, z1, x2, z2) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 1.5) return;
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;
      const ang = Math.atan2(dx, dz);

      const g = new THREE.Group();
      g.position.set(cx, WORLD.SIDEWALK_Y, cz);
      g.rotation.y = ang;

      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, len, 8), railMat);
      topBar.rotation.x = Math.PI / 2;
      topBar.position.y = 0.88;
      topBar.castShadow = true;
      g.add(topBar);

      const midBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 6), railMat);
      midBar.rotation.x = Math.PI / 2;
      midBar.position.y = 0.52;
      g.add(midBar);

      const steps = Math.max(2, Math.round(len / 2.2));
      for (let i = 0; i <= steps; i++) {
        const pz = -len / 2 + (i / steps) * len;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.9, 8), railMat);
        post.position.set(0, 0.45, pz);
        post.castShadow = true;
        g.add(post);
      }
      this.root.add(g);
    };

    const addBollards = (coords) => {
      for (const [bx, bz] of coords) {
        const bg = new THREE.Group();
        bg.position.set(bx, WORLD.SIDEWALK_Y, bz);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.72, 10), bollardMat);
        body.position.y = 0.36;
        body.castShadow = true;
        bg.add(body);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), bollardMat);
        cap.position.y = 0.72;
        bg.add(cap);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.104, 0.1, 10), bollardBandMat);
        band.position.y = 0.56;
        bg.add(band);
        this.root.add(bg);
      }
    };

    // Guardrail segments neatly along curbs at all 4 stations (strictly outside crosswalk mouths!)
    for (const [ix, halfW] of [[0, WORLD.NS_HALF_W], [WORLD.YEOKSAM_X, WORLD.NONHYEON_HALF_W]]) {
      for (const [iz, ewHalf] of [[0, WORLD.EW_HALF_W], [WORLD.BONGEUNSA_Z, WORLD.BONGEUNSA_HALF_W]]) {
        const cwOffX = halfW > 10 ? 17.6 : 13.9;
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const curbX = ix + sx * (halfW + 0.42);
            const curbZ = iz + sz * (ewHalf + 0.42);
            // Corner tactile bollards flanking crosswalk approach
            addBollards([
              [curbX + sx * 0.4, iz + sz * 8.2],
              [ix + sx * (cwOffX - 0.3), curbZ + sz * 0.4],
            ]);
            // Guardrails extending outward away from crosswalks along both avenues
            addFenceSpan(curbX, iz + sz * 14.4, curbX, iz + sz * 30.0);
            addFenceSpan(ix + sx * (cwOffX + 0.8), curbZ, ix + sx * (cwOffX + 16.5), curbZ);
          }
        }
      }
    }

    // Continuous Yellow Tactile Paving Guidance Lines along sidewalks (Image 1 & Image 3!)
    const tacGuidTex = createTactileTexture();
    tacGuidTex.repeat.set(24, 1);
    const tacLineMat = new THREE.MeshStandardMaterial({ map: tacGuidTex, roughness: 0.72 });
    const addTacRun = (cx, cz, w, d) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), tacLineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(cx, WORLD.SIDEWALK_Y + 0.012, cz);
      m.receiveShadow = true;
      this.root.add(m);
    };
    for (const [ix, halfW] of [[0, WORLD.NS_HALF_W], [WORLD.YEOKSAM_X, WORLD.NONHYEON_HALF_W]]) {
      for (const sx of [-1, 1]) {
        const tx = ix + sx * (halfW + 2.35);
        addTacRun(tx, -77.5, 0.52, 132);
        addTacRun(tx, 26, 0.52, 34);
        addTacRun(tx, -182, 0.52, 34);
      }
    }
    for (const roadZ of [0, WORLD.BONGEUNSA_Z]) {
      for (const sz of [-1, 1]) {
        const tz = roadZ + sz * (WORLD.EW_HALF_W + 2.35);
        addTacRun(89.5, tz, 144, 0.52);
        addTacRun(-30, tz, 30, 0.52);
        addTacRun(202, tz, 30, 0.52);
      }
    }
  }

  _buildBusStopShelter(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0.22, z);

    const frameMat = new THREE.MeshStandardMaterial({ color: '#2b3340', metalness: 0.6, roughness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#a8dcf5',
      transparent: true,
      opacity: 0.38,
      roughness: 0.15,
      metalness: 0.2,
    });

    // Sleek Seoul bus shelter canopy
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 7.6), frameMat);
    roof.position.y = 2.75;
    roof.castShadow = true;
    group.add(roof);

    // Blue Seoul bus accent strip on roof
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 0.08, 7.62),
      new THREE.MeshStandardMaterial({ color: '#2b7de9', emissive: '#1b5ec9', emissiveIntensity: 0.4 })
    );
    strip.position.y = 2.84;
    group.add(strip);

    for (const pz of [-3.2, 0, 3.2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.75, 8), frameMat);
      post.position.set(0, 1.37, pz);
      group.add(post);
    }

    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.0, 5.8), glassMat);
    panel.position.set(0, 1.3, 0);
    group.add(panel);

    this.root.add(group);
  }

  _buildSubwayExits() {
    const darkGranite = createDarkGraniteTextures();
    const graniteMat = new THREE.MeshStandardMaterial({
      map: darkGranite.map,
      bumpMap: darkGranite.bumpMap,
      bumpScale: 0.035,
      roughness: 0.52,
      metalness: 0.18,
    });
    const copingMat = new THREE.MeshStandardMaterial({ color: '#aeb5bd', roughness: 0.45, metalness: 0.14 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#20252c', metalness: 0.76, roughness: 0.26 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#d8dfe6', metalness: 0.92, roughness: 0.14 });
    const rubberHandrailMat = new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.65 });
    const treadMat = new THREE.MeshStandardMaterial({
      map: createEscalatorTreadTexture(),
      roughness: 0.5,
      metalness: 0.55,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#bfe2ee',
      transparent: true,
      opacity: 0.36,
      roughness: 0.06,
      metalness: 0.1,
      transmission: 0.48,
      clearcoat: 1.0,
    });
    const pitMat = new THREE.MeshStandardMaterial({ color: '#16191e', roughness: 0.92 });

    for (const ex of SUBWAY_EXITS) {
      const g = new THREE.Group();
      g.position.set(ex.x, WORLD.SIDEWALK_Y, ex.z);
      g.rotation.y = ex.rotY;

      // Ground AO shadow pad + raised granite entrance threshold platform (Image 1 & Image 3!)
      const ao = new THREE.Mesh(
        new THREE.PlaneGeometry(4.4, 6.6),
        new THREE.MeshBasicMaterial({ color: '#10151c', transparent: true, opacity: 0.24, depthWrite: false })
      );
      ao.rotation.x = -Math.PI / 2;
      ao.position.y = 0.008;
      g.add(ao);

      const thresholdStep = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.12, 5.75), copingMat);
      thresholdStep.position.set(0, 0.06, 0.18);
      thresholdStep.receiveShadow = true;
      g.add(thresholdStep);

      // U-shaped textured dark granite parapet walls
      const wallH = 1.04;
      for (const sx of [-1.54, 1.54]) {
        const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.34, wallH, 5.36), graniteMat);
        sideW.position.set(sx, wallH / 2 + 0.06, 0);
        sideW.castShadow = true;
        sideW.receiveShadow = true;
        g.add(sideW);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 5.44), copingMat);
        cap.position.set(sx, wallH + 0.1, 0);
        g.add(cap);
      }
      const backW = new THREE.Mesh(new THREE.BoxGeometry(3.42, wallH, 0.34), graniteMat);
      backW.position.set(0, wallH / 2 + 0.06, -2.52);
      backW.castShadow = true;
      g.add(backW);
      const backCap = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.09, 0.42), copingMat);
      backCap.position.set(0, wallH + 0.1, -2.52);
      g.add(backCap);

      // Dark stairwell floor recess + Dual Stainless-Steel Escalators (에스컬레이터 — Image 1 & Image 3!)
      const pit = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.08, 4.75), pitMat);
      pit.position.set(0, 0.05, 0.05);
      g.add(pit);

      // 2 Side-by-side Escalators (Up & Down lanes) with ribbed metallic treads, chrome decks & curved black rubber handrails!
      for (const laneX of [-0.66, 0.66]) {
        // Sloped escalator tread ramp (shifted slightly back & raised to prevent Z-fighting)
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 3.35), treadMat);
        ramp.position.set(laneX, 0.25, 0.35);
        ramp.rotation.x = 0.22;
        ramp.receiveShadow = true;
        g.add(ramp);

        // Top stainless comb landing plate
        const combPlate = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.04, 0.72), chromeMat);
        combPlate.position.set(laneX, 0.145, 2.38);
        g.add(combPlate);
      }

      // 3 Escalator Balustrades (left, center divider, right) with glass side panels + black moving handrail loop!
      for (const bx of [-1.22, 0, 1.22]) {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 4.15), chromeMat);
        deck.position.set(bx, 0.24, 0.62);
        deck.rotation.x = 0.18;
        g.add(deck);

        const balGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 3.75), glassMat);
        balGlass.position.set(bx, 0.64, 0.72);
        balGlass.rotation.x = 0.18;
        g.add(balGlass);

        // Moving black rubber handrail + curved front return nose!
        const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 3.82), rubberHandrailMat);
        railTop.position.set(bx, 0.96, 0.72);
        railTop.rotation.x = 0.18;
        g.add(railTop);

        const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.11, 14), rubberHandrailMat);
        nose.rotation.z = Math.PI / 2;
        nose.position.set(bx, 0.66, 2.52);
        g.add(nose);

        const noseHub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 12), chromeMat);
        noseHub.rotation.z = Math.PI / 2;
        noseHub.position.set(bx, 0.66, 2.52);
        g.add(noseHub);
      }

      // Grid-framed Glass Enclosure (matching reference photo!)
      const glassH = 1.65;
      const glassY = wallH + glassH / 2 + 0.04;
      for (const sx of [-1.52, 1.52]) {
        const sg = new THREE.Mesh(new THREE.BoxGeometry(0.05, glassH, 5.05), glassMat);
        sg.position.set(sx, glassY, 0.05);
        g.add(sg);
      }
      const bg = new THREE.Mesh(new THREE.BoxGeometry(3.04, glassH, 0.05), glassMat);
      bg.position.set(0, glassY, -2.48);
      g.add(bg);

      // Vertical & horizontal steel I-beam mullions framing glass bays
      for (const sx of [-1.53, 1.53]) {
        for (const sz of [-2.48, -1.24, 0, 1.24, 2.48]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, glassH + 0.1, 0.09), steelMat);
          post.position.set(sx, glassY, sz);
          post.castShadow = true;
          g.add(post);
        }
        const midMullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 5.1), steelMat);
        midMullion.position.set(sx, wallH + glassH * 0.55, 0);
        g.add(midMullion);
      }

      // Sloped Grid-Framed Glass Roof Canopy (3x4 skylight grid!)
      const roofGroup = new THREE.Group();
      roofGroup.position.set(0, wallH + glassH + 0.08, 0.08);
      roofGroup.rotation.x = -0.045;

      const roofGlass = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.06, 5.45), glassMat);
      roofGroup.add(roofGlass);

      // Perimeter & interior skylight grid beams
      for (const rx of [-1.68, -0.56, 0.56, 1.68]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 5.52), steelMat);
        beam.position.x = rx;
        beam.castShadow = true;
        roofGroup.add(beam);
      }
      for (const rz of [-2.72, -1.36, 0, 1.36]) {
        const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(3.44, 0.12, 0.09), steelMat);
        crossBeam.position.z = rz;
        crossBeam.castShadow = true;
        roofGroup.add(crossBeam);
      }
      g.add(roofGroup);

      // Glowing Underground Mall Entrance Ring right at the front of every subway exit!
      const ugRing = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.45, 24),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      ugRing.rotation.x = -Math.PI / 2;
      ugRing.position.set(0, 0.025, 3.6);
      g.add(ugRing);

      // Iconic Illuminated Colored Seoul Metro Portal Frame at +Z entrance!
      const lineColor = ex.line === '2호선' ? '#2db44c' : ex.line === '9호선' ? '#c9a13b' : '#d62839';
      const portalMat = new THREE.MeshStandardMaterial({
        color: lineColor,
        emissive: lineColor,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      });
      const portalTop = new THREE.Mesh(new THREE.BoxGeometry(3.54, 0.22, 0.32), portalMat);
      portalTop.position.set(0, 3.36, 2.66);
      g.add(portalTop);
      for (const px of [-1.66, 1.66]) {
        const portalLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.35, 0.28), portalMat);
        portalLeg.position.set(px, 1.68, 2.66);
        g.add(portalLeg);
      }

      // Crisp Korean Station Signboard nested inside portal header
      const signTex = createSubwaySignTexture(ex.exitNum, ex.line, ex.stationName, ex.stationEn);
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: '#ffffff',
        emissiveMap: signTex,
        emissiveIntensity: 0.42,
        roughness: 0.35,
      });
      this.nightEmissiveMaterials.push(signMat);

      const frontSign = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.84, 0.2), signMat);
      frontSign.position.set(0, 2.86, 2.68);
      g.add(frontSign);

      // Side subway map info panel
      const infoBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.82, 1.15),
        new THREE.MeshStandardMaterial({ color: '#dce6f0', emissive: '#a8c6e0', emissiveIntensity: 0.25 })
      );
      infoBoard.position.set(-1.56, 1.75, 1.7);
      g.add(infoBoard);

      // Warm interior stairwell ceiling light
      const stairLight = new THREE.PointLight('#fff2d6', 2.2, 7, 1.6);
      stairLight.position.set(0, 2.4, 1.4);
      g.add(stairLight);

      // Yellow tactile strip right in front of subway stairs!
      const tac = new THREE.Mesh(
        new THREE.PlaneGeometry(2.8, 0.62),
        new THREE.MeshStandardMaterial({ map: createTactileTexture(), roughness: 0.75 })
      );
      tac.rotation.x = -Math.PI / 2;
      tac.position.set(0, 0.014, 3.1);
      g.add(tac);

      this.root.add(g);

      const colW = Math.abs(Math.sin(ex.rotY)) > 0.5 ? 5.6 : 3.6;
      const colD = Math.abs(Math.sin(ex.rotY)) > 0.5 ? 3.6 : 5.6;
      this._addBoxCollider(ex.x, ex.z, colW, colD);
    }
  }

  _buildStores() {
    const plinthMat = new THREE.MeshStandardMaterial({ color: '#353a40', roughness: 0.7 });
    const mullionMat = new THREE.MeshStandardMaterial({ color: '#22272e', metalness: 0.65, roughness: 0.32 });
    const roofGravelMat = new THREE.MeshStandardMaterial({ color: '#8d8b86', roughness: 0.92 });
    const hvacBodyMat = new THREE.MeshStandardMaterial({ color: '#e2e5e8', roughness: 0.55 });
    const hvacGrilleMat = new THREE.MeshStandardMaterial({ color: '#2c3138', roughness: 0.6 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#9c6b43', roughness: 0.78 });
    const bushMat = new THREE.MeshStandardMaterial({ color: '#4d7c43', roughness: 0.82 });
    const tableTopMat = new THREE.MeshStandardMaterial({ color: '#e8dfd3', roughness: 0.5 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#d9eef7',
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
    });

    for (const store of STORES) {
      const g = new THREE.Group();
      const storeY = this.getGroundHeight(store.buildingPos.x, store.buildingPos.z);
      g.position.set(store.buildingPos.x, storeY, store.buildingPos.z);

      let rotY = 0;
      if (store.facing === 'E') rotY = Math.PI / 2;
      else if (store.facing === 'W') rotY = -Math.PI / 2;
      else if (store.facing === 'N') rotY = Math.PI;
      g.rotation.y = rotY;

      const W = 7.6;
      const H = 5.5;
      const D = 6.4;

      // Ground contact AO decal
      const ao = new THREE.Mesh(
        new THREE.PlaneGeometry(W + 1.4, D + 1.6),
        new THREE.MeshBasicMaterial({ color: '#10151c', transparent: true, opacity: 0.2, depthWrite: false })
      );
      ao.rotation.x = -Math.PI / 2;
      ao.position.y = 0.008;
      g.add(ao);

      const limestone = createLimestoneWallTextures();
      const wallMat = new THREE.MeshStandardMaterial({
        color: store.wallColor,
        map: limestone.map,
        bumpMap: limestone.bumpMap,
        bumpScale: 0.025,
        roughness: 0.68,
      });
      const stoneCorniceMat = new THREE.MeshStandardMaterial({
        color: '#d6cfc2',
        map: limestone.map,
        bumpMap: limestone.bumpMap,
        bumpScale: 0.02,
        roughness: 0.62,
      });

      // Architectural structure with genuine recessed transparent ground-floor storefront!
      // Upper sign fascia story (y = 3.05..H)
      const upperBody = new THREE.Mesh(new THREE.BoxGeometry(W, H - 3.0, D), wallMat);
      upperBody.position.y = 3.0 + (H - 3.0) / 2;
      upperBody.castShadow = true;
      upperBody.receiveShadow = true;
      g.add(upperBody);

      // Back & side piers of ground floor leaving front & side display windows see-through!
      const backCore = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, 3.05, D - 2.2), wallMat);
      backCore.position.set(0, 1.52, -0.95);
      backCore.castShadow = true;
      backCore.receiveShadow = true;
      g.add(backCore);

      // Corner architectural limestone pilasters
      for (const px of [-W / 2 + 0.38, W / 2 - 0.38]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.76, H, 0.76), wallMat);
        pier.position.set(px, H / 2, D / 2 - 0.38);
        pier.castShadow = true;
        pier.receiveShadow = true;
        g.add(pier);
      }

      // Dark granite base plinth
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.34, D + 0.12), plinthMat);
      plinth.position.y = 0.17;
      g.add(plinth);

      // Molded cornice ledges (mid fascia + roof parapet coping + recessed gravel roof!)
      const midCornice = new THREE.Mesh(new THREE.BoxGeometry(W + 0.28, 0.22, D + 0.28), stoneCorniceMat);
      midCornice.position.y = 3.05;
      midCornice.castShadow = true;
      g.add(midCornice);

      const topCornice = new THREE.Mesh(new THREE.BoxGeometry(W + 0.36, 0.28, D + 0.36), stoneCorniceMat);
      topCornice.position.y = H + 0.14;
      topCornice.castShadow = true;
      g.add(topCornice);

      const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, 0.1, D - 0.5), roofGravelMat);
      roofDeck.position.y = H + 0.24;
      g.add(roofDeck);

      // 2 Detailed Rooftop HVAC / AC Condenser Units (just like reference image!)
      for (const hx of [-1.45, -0.35]) {
        const unit = new THREE.Group();
        unit.position.set(hx, H + 0.29, -0.6);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.68, 0.62), hvacBodyMat);
        box.position.y = 0.34;
        box.castShadow = true;
        unit.add(box);
        const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), hvacGrilleMat);
        fan.rotation.x = Math.PI / 2;
        fan.position.set(-0.12, 0.36, 0.31);
        unit.add(fan);
        g.add(unit);
      }

      // Warm Cozy Lit 3D Interior visible through storefront windows!
      const interiorFloor = new THREE.Mesh(
        new THREE.BoxGeometry(W - 0.9, 0.1, 2.2),
        new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.6 })
      );
      interiorFloor.position.set(0, 0.32, D / 2 - 1.2);
      g.add(interiorFloor);

      const counter = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 1.05, 0.7),
        new THREE.MeshStandardMaterial({ color: '#6e4e35', roughness: 0.65 })
      );
      counter.position.set(-0.8, 0.85, D / 2 - 1.65);
      g.add(counter);

      const backGlowMat = new THREE.MeshStandardMaterial({
        color: '#ffe6b8',
        emissive: '#ffbe66',
        emissiveIntensity: 0.85,
        roughness: 0.4,
      });
      this.nightEmissiveMaterials.push(backGlowMat);
      const menuBackWall = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.3), backGlowMat);
      menuBackWall.position.set(0, 1.65, D / 2 - 2.02);
      g.add(menuBackWall);

      // Warm pendant lamps hanging inside window
      for (const lx of [-1.8, -0.5, 0.8]) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), backGlowMat);
        bulb.position.set(lx, 2.42, D / 2 - 0.9);
        g.add(bulb);
      }

      // Front See-Through Mullioned Glass Storefront & Framed Entrance Door
      const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(W - 1.5, 2.6, 0.06), glassMat);
      frontGlass.position.set(0, 1.64, D / 2 - 0.16);
      g.add(frontGlass);

      for (const mx of [-2.1, -0.7, 0.7, 1.55, 2.65]) {
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.66, 0.14), mullionMat);
        vBar.position.set(mx, 1.64, D / 2 - 0.15);
        g.add(vBar);
      }
      const transomBar = new THREE.Mesh(new THREE.BoxGeometry(W - 1.4, 0.09, 0.15), mullionMat);
      transomBar.position.set(0, 2.42, D / 2 - 0.15);
      g.add(transomBar);

      // Sloped Ribbed Fabric Awning + Front Valance Flap + Steel Support Arms
      const awningMat = new THREE.MeshStandardMaterial({ color: store.awningColor, roughness: 0.78 });
      const awningGroup = new THREE.Group();
      awningGroup.position.set(0, 3.12, D / 2 + 0.78);

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, 0.12, 1.72), awningMat);
      canopy.rotation.x = 0.26;
      canopy.castShadow = true;
      awningGroup.add(canopy);

      const valance = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, 0.26, 0.08), awningMat);
      valance.position.set(0, -0.32, 0.82);
      valance.castShadow = true;
      awningGroup.add(valance);

      for (const ax of [-2.8, 0, 2.8]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.55, 6), mullionMat);
        rod.rotation.x = 1.32;
        rod.position.set(ax, -0.22, -0.05);
        awningGroup.add(rod);
      }
      g.add(awningGroup);

      // Framed Architectural Korean Signboard
      const signTex = createStoreSignTexture(
        store.name,
        store.subtitle,
        store.signBg,
        store.signText,
        store.icon
      );
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: '#ffffff',
        emissiveMap: signTex,
        emissiveIntensity: 0.3,
        roughness: 0.42,
      });
      this.nightEmissiveMaterials.push(signMat);

      const signFrame = new THREE.Mesh(new THREE.BoxGeometry(5.9, 1.58, 0.22), mullionMat);
      signFrame.position.set(0, 4.32, D / 2 + 0.08);
      signFrame.castShadow = true;
      g.add(signFrame);

      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(5.72, 1.42, 0.26), signMat);
      signBoard.position.set(0, 4.32, D / 2 + 0.1);
      g.add(signBoard);

      // Outdoor Terrace Planter Boxes & Cafe Bistro Table right along front apron!
      for (const px of [-2.65, 2.65]) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.48, 0.62), woodMat);
        box.position.set(px, 0.24, D / 2 + 0.68);
        box.castShadow = true;
        box.receiveShadow = true;
        g.add(box);
        for (const bx of [-0.48, 0, 0.48]) {
          const shrub = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), bushMat);
          shrub.scale.set(1.1, 0.9, 0.9);
          shrub.position.set(px + bx, 0.62, D / 2 + 0.68);
          shrub.castShadow = true;
          g.add(shrub);
        }
      }

      // Cozy round outdoor bistro table & 2 chairs tucked safely inside awning overhang
      const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12), tableTopMat);
      tbl.position.set(-1.15, 0.72, D / 2 + 0.72);
      tbl.castShadow = true;
      g.add(tbl);
      const tblLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.72, 8), mullionMat);
      tblLeg.position.set(-1.15, 0.36, D / 2 + 0.72);
      g.add(tblLeg);

      this.root.add(g);

      const colW = (store.facing === 'E' || store.facing === 'W') ? D + 0.5 : W + 0.5;
      const colD = (store.facing === 'E' || store.facing === 'W') ? W + 0.5 : D + 0.5;
      this._addBoxCollider(store.buildingPos.x, store.buildingPos.z, colW, colD);

      // Pickup glowing ground ring at store.pickupPos
      const zoneGroup = new THREE.Group();
      zoneGroup.position.set(store.pickupPos.x, WORLD.SIDEWALK_Y + 0.025, store.pickupPos.z);

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#2de39a',
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.75, 32), ringMat);
      ring.rotation.x = -Math.PI / 2;
      zoneGroup.add(ring);

      const discMat = new THREE.MeshBasicMaterial({
        color: '#2de39a',
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
      });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.35, 32), discMat);
      disc.rotation.x = -Math.PI / 2;
      zoneGroup.add(disc);

      const beaconMat = new THREE.MeshStandardMaterial({
        color: '#34f5a7',
        emissive: '#22d98e',
        emissiveIntensity: 0.85,
        roughness: 0.2,
      });
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), beaconMat);
      beacon.position.y = 2.6;
      beacon.visible = false;
      zoneGroup.add(beacon);

      this.root.add(zoneGroup);
      this.storeZones.set(store.id, { group: zoneGroup, ring, ringMat, discMat, beacon, active: false });
    }
  }

  _buildIndoorLobbies() {
    const marbleMat = new THREE.MeshStandardMaterial({ color: '#f5f1ea', roughness: 0.35, metalness: 0.08 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#e8e4dc', roughness: 0.72 });
    const frameMat = new THREE.MeshStandardMaterial({ color: '#2b3440', roughness: 0.4, metalness: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bfe4f5',
      transparent: true,
      opacity: 0.32,
      roughness: 0.12,
    });
    const elevatorMat = new THREE.MeshStandardMaterial({ color: '#9aa7b8', metalness: 0.7, roughness: 0.28 });
    const woodDeskMat = new THREE.MeshStandardMaterial({ color: '#b5835a', roughness: 0.65 });

    for (const lb of LOBBY_BUILDINGS) {
      const g = new THREE.Group();
      g.position.set(lb.x, WORLD.SIDEWALK_Y, lb.z);
      const rotY = lb.facing === 'N' ? Math.PI : 0; // local +Z is always the open entrance doorway!
      g.rotation.y = rotY;

      const W = lb.width;
      const D = lb.depth;
      const H = lb.height;
      const wallT = 0.36;

      // Bright marble indoor floor (slightly raised by 0.02 so zero z-fighting)
      const floor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.04, D - 0.1), marbleMat);
      floor.position.y = 0.02;
      floor.receiveShadow = true;
      g.add(floor);

      // Welcome mat right inside the wide open automatic door (+Z)
      const mat = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 0.05, 1.5),
        new THREE.MeshStandardMaterial({ color: lb.accentColor, roughness: 0.9 })
      );
      mat.position.set(0, 0.026, D / 2 - 1.1);
      g.add(mat);

      // Back wall (-Z)
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, wallT), wallMat);
      backWall.position.set(0, H / 2, -D / 2 + wallT / 2);
      backWall.castShadow = true;
      backWall.receiveShadow = true;
      g.add(backWall);

      // Elevator doors on back wall inside lobby (makes it feel unmistakably indoor!)
      for (const ex of [-2.4, 2.4]) {
        const elev = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.5, 0.12), elevatorMat);
        elev.position.set(ex, 1.25, -D / 2 + wallT + 0.05);
        g.add(elev);
      }

      // Cozy lobby reception counter behind the customer
      const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 0.8), woodDeskMat);
      desk.position.set(0, 0.475, -D / 2 + 1.15);
      g.add(desk);

      // Left & Right walls (part glass so player sees the customer clearly from outside!)
      for (const sx of [-1, 1]) {
        const sideWallBase = new THREE.Mesh(new THREE.BoxGeometry(wallT, 1.1, D), wallMat);
        sideWallBase.position.set(sx * (W / 2 - wallT / 2), 0.55, 0);
        g.add(sideWallBase);

        const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, H - 1.2, D - 0.8), glassMat);
        sideGlass.position.set(sx * (W / 2 - wallT / 2), 1.1 + (H - 1.2) / 2, 0);
        g.add(sideGlass);
      }

      // Front glass flanking panels leaving a WIDE 5.0m open automatic sliding door in the middle!
      const sidePanelW = (W - 5.0) / 2;
      for (const sx of [-1, 1]) {
        const fp = new THREE.Mesh(new THREE.BoxGeometry(sidePanelW, H - 0.4, 0.16), glassMat);
        fp.position.set(sx * (2.5 + sidePanelW / 2), (H - 0.4) / 2, D / 2 - 0.1);
        g.add(fp);

        // Open sliding door leaf frame flanking entrance
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.28), frameMat);
        jamb.position.set(sx * 2.5, 1.6, D / 2 - 0.1);
        g.add(jamb);
      }

      // Semi-translucent canopy ceiling so you can STILL see the robot clearly when inside!
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(W + 0.4, 0.35, D + 0.8),
        new THREE.MeshStandardMaterial({
          color: '#dce5ed',
          transparent: true,
          opacity: 0.72,
          roughness: 0.4,
        })
      );
      roof.position.set(0, H, 0.3);
      g.add(roof);

      // Accent parapet beam & bright lobby signboard
      const signTex = createStoreSignTexture(lb.name, lb.subtitle, lb.accentColor, '#ffffff', '🏢');
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: '#ffffff',
        emissiveMap: signTex,
        emissiveIntensity: 0.42,
        roughness: 0.35,
      });
      this.nightEmissiveMaterials.push(signMat);

      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.35, 0.26), signMat);
      signBoard.position.set(0, H - 0.25, D / 2 + 0.28);
      g.add(signBoard);

      // Warm interior ceiling lobby light!
      const lobbyLight = new THREE.PointLight('#fff0cc', 10, 18, 1.4);
      lobbyLight.position.set(0, H - 0.9, 0.5);
      g.add(lobbyLight);

      this.root.add(g);

      // Add colliders ONLY on Left, Right, and Back walls (front doorway stays WIDE OPEN!)
      const backZ = lb.facing === 'N' ? lb.z + D / 2 - wallT / 2 : lb.z - D / 2 + wallT / 2;
      this._addBoxCollider(lb.x, backZ, W, wallT + 0.2);
      this._addBoxCollider(lb.x - W / 2 + wallT / 2, lb.z, wallT + 0.2, D);
      this._addBoxCollider(lb.x + W / 2 - wallT / 2, lb.z, wallT + 0.2, D);
    }
  }

  _buildSkyline() {
    // Stylized Gangnam modern glass towers & pastel urban blocks surrounding the playable plaza
    const towerSpecs = [
      // NW Skyline (Samsung/Kyobo/Seocho vibes)
      { x: -37, z: -38, w: 14, d: 14, h: 36, tint: '#6f8ea8', cols: 7, rows: 16, billboard: ['강남 힐링 데이', 'GANGNAM STATION', '#ff8c7a', '#f7b96b'] },
      { x: -53, z: -24, w: 13, d: 16, h: 42, tint: '#7d92a6', cols: 6, rows: 18 },
      { x: -24, z: -42, w: 12, d: 11, h: 28, tint: '#9e8f84', cols: 6, rows: 12 },
      { x: -50, z: -46, w: 16, d: 16, h: 52, tint: '#5b7896', cols: 8, rows: 20 },

      // NE Skyline (CGV / Sinnonhyeon / Gangnam Media Towers)
      { x: 37, z: -38, w: 14, d: 14, h: 40, tint: '#6682a3', cols: 7, rows: 18, billboard: ['오늘도 수고했어요 ✨', '따뜻한 강남 배달봇', '#49a89a', '#5386e4'] },
      { x: 52, z: -22, w: 13, d: 15, h: 34, tint: '#9a8c98', cols: 6, rows: 15 },
      { x: 24, z: -42, w: 12, d: 11, h: 31, tint: '#798da3', cols: 6, rows: 14 },
      { x: 48, z: -48, w: 16, d: 15, h: 55, tint: '#4f6b8a', cols: 8, rows: 22 },

      // SE Skyline (Teheran-ro Startup / Finance Towers)
      { x: 38, z: 38, w: 15, d: 14, h: 46, tint: '#597a99', cols: 7, rows: 19, billboard: ['TEHERAN-RO', '스마트 로봇 딜리버리', '#6e72fc', '#ad5389'] },
      { x: 53, z: 22, w: 13, d: 15, h: 38, tint: '#768ca1', cols: 6, rows: 16 },
      { x: 24, z: 43, w: 12, d: 11, h: 29, tint: '#968b80', cols: 6, rows: 13 },
      { x: 50, z: 48, w: 16, d: 16, h: 58, tint: '#4c6785', cols: 8, rows: 22 },

      // SW Skyline (Samsung Town / Seocho Towers)
      { x: -38, z: 38, w: 15, d: 14, h: 48, tint: '#567896', cols: 7, rows: 20, billboard: ['SEOUL GANGNAM', '잠시 쉬어가도 괜찮아요 🌿', '#38a3a5', '#57cc99'] },
      { x: -53, z: 22, w: 13, d: 15, h: 35, tint: '#8d9aa6', cols: 6, rows: 15 },
      { x: -24, z: 43, w: 12, d: 11, h: 26, tint: '#a19385', cols: 6, rows: 11 },
      { x: -50, z: 48, w: 16, d: 16, h: 54, tint: '#4a627d', cols: 8, rows: 21 },

      // Teheran-ro & Central Yeoksam Block Landmarks (based on real Naver Map!)
      { x: 75, z: -38, w: 16, d: 14, h: 48, tint: '#537696', cols: 8, rows: 20, billboard: ['역삼역 · 언주역', 'TEHERAN-RO 2호선', '#16b87b', '#3882f6'] },
      { x: 88, z: -88, w: 18, d: 16, h: 52, tint: '#6f879e', cols: 8, rows: 20, billboard: ['역삼타운 · 노보텔', 'GANGNAM ↔ EONJU', '#f28b50', '#d65db1'] },
      { x: 90, z: -128, w: 18, d: 14, h: 42, tint: '#96a8ba', cols: 8, rows: 16, billboard: ['차병원 · 언주역', '9호선 봉은사로', '#c9a13b', '#49a89a'] },
      { x: 105, z: -182, w: 16, d: 14, h: 46, tint: '#5e7c99', cols: 7, rows: 18 },
      { x: 205, z: -38, w: 16, d: 15, h: 60, tint: '#4a6a8c', cols: 8, rows: 22, billboard: ['GS타워 · 역삼역', 'YEOKSAM STATION', '#f2785c', '#f5b841'] },
      { x: 205, z: 32, w: 16, d: 15, h: 48, tint: '#5c7c9e', cols: 7, rows: 20 },
      { x: 205, z: -178, w: 16, d: 14, h: 50, tint: '#567896', cols: 8, rows: 20, billboard: ['센트럴타워 · 언주', 'LINE 9 EONJU', '#c9a13b', '#3a7bd5'] },
      { x: -38, z: -125, w: 15, d: 15, h: 54, tint: '#506e8c', cols: 8, rows: 22, billboard: ['신논현 · 교보타워', 'SINNONHYEON', '#d62839', '#c9a13b'] },
      { x: -38, z: -182, w: 14, d: 14, h: 42, tint: '#6f879e', cols: 7, rows: 16 },
      { x: 46, z: -178, w: 15, d: 14, h: 44, tint: '#798da3', cols: 7, rows: 17 },
      { x: 120, z: 32, w: 16, d: 14, h: 42, tint: '#6483a1', cols: 7, rows: 17 },
    ];

    const roofMat = new THREE.MeshStandardMaterial({ color: '#9c9e9a', roughness: 0.85 });
    const concreteFinMat = new THREE.MeshStandardMaterial({ color: '#c9c4ba', roughness: 0.72 });
    const darkGraniteMat = new THREE.MeshStandardMaterial({ color: '#393f47', roughness: 0.55, metalness: 0.15 });
    const retailBrands = [
      ['글로우 뷰티 · COSMETICS', '스킨랩 · BEAUTY SHOP'],
      ['TREND POP-UP · 팝업스토어', '한정판 굿즈 · POP-UP'],
      ['올리브 코스메틱 · 화장품', '아로마 스튜디오 · PERFUME'],
      ['강남 팝업 · POP-UP', '편의점 · 24H MART'],
      ['약국 · PHARMACY', 'CONVENIENCE · 편의점'],
    ];
    const retailMaterials = retailBrands.map(([b1, b2]) => {
      const tex = createRetailPodiumTexture(b1, b2);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: '#ffffff',
        emissiveMap: tex,
        emissiveIntensity: 0.22,
        roughness: 0.45,
      });
      this.nightEmissiveMaterials.push(mat);
      return mat;
    });
    let retailIdx = 0;
    const facadeCache = new Map();

    for (const t of towerSpecs) {
      const key = `${t.tint}_${t.cols}_${t.rows}`;
      let mats = facadeCache.get(key);
      if (!mats) {
        const tex = createBuildingFacadeTextures(t.tint, t.cols, t.rows);
        const sideMat = new THREE.MeshStandardMaterial({
          map: tex.map,
          bumpMap: tex.bumpMap,
          bumpScale: 0.04,
          emissive: '#ffffff',
          emissiveMap: tex.emissiveMap,
          emissiveIntensity: 0.14,
          roughness: 0.24,
          metalness: 0.32,
        });
        this.nightEmissiveMaterials.push(sideMat);
        mats = [sideMat, sideMat, roofMat, roofMat, sideMat, sideMat];
        facadeCache.set(key, mats);
      }

      const podiumH = 4.6;
      // 1F/2F Ground-floor Retail Arcade Podium with 3D stone colonnade pillars!
      const podium = new THREE.Mesh(
        new THREE.BoxGeometry(t.w + 0.3, podiumH, t.d + 0.3),
        [
          retailMaterials[retailIdx % retailMaterials.length],
          retailMaterials[retailIdx % retailMaterials.length],
          darkGraniteMat,
          darkGraniteMat,
          retailMaterials[retailIdx % retailMaterials.length],
          retailMaterials[(retailIdx++) % retailMaterials.length],
        ]
      );
      podium.position.set(t.x, WORLD.SIDEWALK_Y + podiumH / 2, t.z);
      podium.castShadow = true;
      podium.receiveShadow = true;
      this.root.add(podium);

      // Podium cornice overhang
      const podCornice = new THREE.Mesh(
        new THREE.BoxGeometry(t.w + 0.7, 0.35, t.d + 0.7),
        concreteFinMat
      );
      podCornice.position.set(t.x, WORLD.SIDEWALK_Y + podiumH + 0.16, t.z);
      podCornice.castShadow = true;
      this.root.add(podCornice);

      // Upper office curtain-wall shaft
      const shaftH = t.h - podiumH;
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(t.w, shaftH, t.d), mats);
      bldg.position.set(t.x, WORLD.SIDEWALK_Y + podiumH + shaftH / 2, t.z);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      this.root.add(bldg);

      // 2nd+ floor corporate office signboards (no retail feel!)
      if (shaftH > 5) {
        const corpNames = ['넥스트랩 TECH', '한빛바이오', '세진솔루션', '크리에이티브 랩', '글로벌 파이낸스', '에이펙스 AI'];
        const corpName = corpNames[(retailIdx + Math.round(Math.abs(t.x))) % corpNames.length];
        const cCanvas = document.createElement('canvas');
        cCanvas.width = 256;
        cCanvas.height = 64;
        const cctx = cCanvas.getContext('2d');
        cctx.fillStyle = '#1e293b';
        cctx.fillRect(0, 0, 256, 64);
        cctx.strokeStyle = '#94a3b8';
        cctx.lineWidth = 4;
        cctx.strokeRect(2, 2, 252, 60);
        cctx.fillStyle = '#f8fafc';
        cctx.font = 'bold 26px sans-serif';
        cctx.textAlign = 'center';
        cctx.textBaseline = 'middle';
        cctx.fillText(corpName, 128, 32);
        const cTex = new THREE.CanvasTexture(cCanvas);
        const cSign = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(t.w * 0.65, 5.2), 1.15, 0.16),
          new THREE.MeshStandardMaterial({ map: cTex, emissive: '#ffffff', emissiveMap: cTex, emissiveIntensity: 0.35 })
        );
        cSign.position.set(t.x, WORLD.SIDEWALK_Y + podiumH + 2.8, t.z + t.d / 2 + 0.1);
        this.root.add(cSign);
      }

      // 3D Architectural Vertical Pilasters / Mullion Fins on building corners & faces!
      for (const fx of [-t.w / 2, 0, t.w / 2]) {
        for (const fz of [-t.d / 2, t.d / 2]) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.45, t.h + 0.4, 0.45), concreteFinMat);
          fin.position.set(t.x + fx, WORLD.SIDEWALK_Y + t.h / 2, t.z + fz);
          fin.castShadow = true;
          this.root.add(fin);
        }
      }

      // Rooftop parapet wall + mechanical penthouse + industrial HVAC duct elbows (Image 3!)
      const crown = new THREE.Mesh(new THREE.BoxGeometry(t.w * 0.56, 2.5, t.d * 0.56), concreteFinMat);
      crown.position.set(t.x, WORLD.SIDEWALK_Y + t.h + 1.25, t.z);
      crown.castShadow = true;
      this.root.add(crown);

      // 1F Convenience Store Striped Fabric Awning & Wall-Mounted AC Unit facing street (Image 1!)
      const faceDirZ = -Math.sign(t.z) || 1;
      const cStoreAwning = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 0.12, 1.35),
        new THREE.MeshStandardMaterial({ color: '#455a8a', roughness: 0.8 })
      );
      cStoreAwning.position.set(t.x + 2.2, WORLD.SIDEWALK_Y + 3.15, t.z + faceDirZ * (t.d / 2 + 0.72));
      cStoreAwning.rotation.x = faceDirZ * 0.28;
      cStoreAwning.castShadow = true;
      this.root.add(cStoreAwning);

      // Projecting circular Pharmacy '약' blade sign on building corner (Image 1!)
      const bladeSign = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16),
        new THREE.MeshStandardMaterial({ color: '#eef6ff', emissive: '#ef4444', emissiveIntensity: 0.35 })
      );
      bladeSign.rotation.z = Math.PI / 2;
      bladeSign.position.set(
        t.x - Math.sign(t.x) * (t.w / 2 + 0.38),
        WORLD.SIDEWALK_Y + 3.45,
        t.z + faceDirZ * (t.d / 2 - 0.5)
      );
      this.root.add(bladeSign);

      // Register collider for buildings inside/near playable bounds
      if (t.x > WORLD.MIN_X - 10 && t.x < WORLD.MAX_X + 10 && t.z > WORLD.MIN_Z - 10 && t.z < WORLD.MAX_Z + 10) {
        this._addBoxCollider(t.x, t.z, t.w + 0.3, t.d + 0.3);
      }

      // Iconic LED Media Billboard facing nearest station intersection!
      if (t.billboard) {
        const [headline, subline, ga, gb] = t.billboard;
        const bbTex = createBillboardTexture(headline, subline, ga, gb);
        const bbMat = new THREE.MeshStandardMaterial({
          map: bbTex,
          emissive: '#ffffff',
          emissiveMap: bbTex,
          emissiveIntensity: 0.45,
          roughness: 0.3,
        });
        this.nightEmissiveMaterials.push(bbMat);

        const focusX = t.x > 88 ? WORLD.YEOKSAM_X : 0;
        const focusZ = t.z < -78 ? WORLD.BONGEUNSA_Z : 0;
        const bbMesh = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 5.2), bbMat);
        const dirX = -Math.sign(t.x - focusX) || 0;
        const dirZ = -Math.sign(t.z - focusZ) || 0;
        bbMesh.position.set(
          t.x + dirX * (t.w / 2 + 0.15),
          WORLD.SIDEWALK_Y + 12.5,
          t.z + dirZ * (t.d / 2 - 2.0)
        );
        bbMesh.lookAt(focusX, WORLD.SIDEWALK_Y + 12.5, focusZ);
        this.root.add(bbMesh);
      }
    }

    // Distant Background Seoul City Skyline Silhouettes (creates deep horizon in Sunset & Night like Image 3!)
    const distantSpecs = [
      [-115, -80, 22, 22, 68], [-125, -180, 24, 20, 76], [40, -245, 22, 20, 82],
      [115, -250, 26, 22, 92], [200, -248, 24, 22, 74], [268, -160, 22, 24, 86],
      [272, -65, 24, 22, 78], [265, 45, 22, 22, 70], [110, 92, 26, 20, 75], [-30, 95, 24, 20, 66],
    ];
    const distTex = createBuildingFacadeTextures('#3c526b', 8, 22);
    const distMat = new THREE.MeshStandardMaterial({
      map: distTex.map,
      emissive: '#ffffff',
      emissiveMap: distTex.emissiveMap,
      emissiveIntensity: 0.16,
      roughness: 0.4,
    });
    this.nightEmissiveMaterials.push(distMat);
    for (const [dx, dz, dw, dd, dh] of distantSpecs) {
      const dm = new THREE.Mesh(new THREE.BoxGeometry(dw, dh, dd), [distMat, distMat, roofMat, roofMat, distMat, distMat]);
      dm.position.set(dx, dh / 2, dz);
      this.root.add(dm);
    }
  }

  _buildStreetPropsAndTrees() {
    // Cozy Seoul street trees (golden ginkgo & soft cherry blossom mix)
    const treePositions = [
      // Along Gangnam-daero West & East sidewalks
      { x: -13.2, z: -22.5, type: 'ginkgo' },
      { x: -13.2, z: -32.0, type: 'cherry' },
      { x: -13.2, z: 22.5, type: 'ginkgo' },
      { x: -13.2, z: 32.0, type: 'cherry' },
      { x: 13.2, z: -22.5, type: 'cherry' },
      { x: 13.2, z: -32.0, type: 'ginkgo' },
      { x: 13.2, z: 22.5, type: 'ginkgo' },
      { x: 13.2, z: 32.0, type: 'cherry' },
      // Along Teheran-ro North & South sidewalks
      { x: -24.5, z: -9.6, type: 'cherry' },
      { x: -40.5, z: -9.6, type: 'ginkgo' },
      { x: 24.5, z: -9.6, type: 'ginkgo' },
      { x: 39.5, z: -9.6, type: 'cherry' },
      { x: -24.5, z: 9.6, type: 'ginkgo' },
      { x: -40.5, z: 9.6, type: 'cherry' },
      { x: 24.5, z: 9.6, type: 'cherry' },
      { x: 39.5, z: 9.6, type: 'ginkgo' },
      // Cozy plaza accents
      { x: -22.0, z: -30.5, type: 'cherry' },
      { x: 24.5, z: 31.5, type: 'ginkgo' },
      // Teheran-ro corridor trees toward Yeoksam Station
      { x: 52.0, z: -9.6, type: 'ginkgo' },
      { x: 64.5, z: -9.6, type: 'cherry' },
      { x: 76.5, z: -9.6, type: 'ginkgo' },
      { x: 52.0, z: 9.6, type: 'cherry' },
      { x: 66.5, z: 9.6, type: 'ginkgo' },
      { x: 77.5, z: 9.6, type: 'cherry' },
      // Yeoksam Station (Nonhyeon-ro) trees
      { x: 90.0, z: -23.0, type: 'ginkgo' },
      { x: 90.0, z: 23.0, type: 'cherry' },
      { x: 110.0, z: -23.0, type: 'cherry' },
      { x: 110.0, z: 23.0, type: 'ginkgo' },
      { x: 124.5, z: -9.6, type: 'ginkgo' },
      { x: 136.0, z: 9.6, type: 'cherry' },
    ];

    const bark = createBarkTextures();
    const trunkMat = new THREE.MeshStandardMaterial({
      map: bark.map,
      bumpMap: bark.bumpMap,
      bumpScale: 0.05,
      roughness: 0.9,
    });
    const planterMat = new THREE.MeshStandardMaterial({ color: '#878278', roughness: 0.82 });
    const grateMat = new THREE.MeshStandardMaterial({ color: '#2f343b', metalness: 0.55, roughness: 0.55 });

    const makeLeafMat = (variant, tint) => {
      const ft = createFoliageTextures(variant);
      return new THREE.MeshStandardMaterial({
        color: tint,
        map: ft.map,
        bumpMap: ft.bumpMap,
        bumpScale: 0.06,
        roughness: 0.78,
      });
    };

    const sakuraMats = [
      makeLeafMat('cherry', '#ffffff'),
      makeLeafMat('cherry', '#fce6ec'),
      makeLeafMat('cherry', '#f5d0da'),
    ];
    const ginkgoMats = [
      makeLeafMat('ginkgo', '#ffffff'),
      makeLeafMat('ginkgo', '#eef5c6'),
      makeLeafMat('ginkgo', '#dce8a2'),
    ];
    const autumnMats = [
      makeLeafMat('autumn', '#ffffff'),
      makeLeafMat('autumn', '#ffe2b8'),
      makeLeafMat('autumn', '#f5c78e'),
    ];
    const lushGreenMats = [
      makeLeafMat('green', '#ffffff'),
      makeLeafMat('green', '#e4f5d5'),
      makeLeafMat('green', '#cde6b8'),
    ];

    // 18 organic multi-layered crown clusters for realistic full street trees!
    const puffOffsets = [
      [0, 3.7, 0, 1.02],
      [0.82, 3.3, 0.48, 0.82],
      [-0.84, 3.25, -0.44, 0.84],
      [0.48, 3.4, -0.82, 0.8],
      [-0.52, 3.35, 0.78, 0.82],
      [1.08, 2.92, -0.16, 0.68],
      [-1.06, 2.88, 0.22, 0.7],
      [0.18, 2.9, 1.05, 0.68],
      [-0.15, 2.92, -1.02, 0.66],
      [0.68, 2.75, 0.68, 0.62],
      [-0.68, 2.78, -0.66, 0.62],
      [0.52, 4.15, 0.34, 0.74],
      [-0.48, 4.1, -0.32, 0.73],
      [0.32, 4.12, -0.48, 0.7],
      [-0.34, 4.08, 0.46, 0.7],
      [0, 4.48, 0, 0.68],
    ];

    // Add trees along Bongeunsa-ro (신논현 <-> 언주) & Nonhyeon-ro as well!
    const allTrees = [
      ...treePositions,
      { x: -13.2, z: -132.0, type: 'autumn' },
      { x: 13.2, z: -132.0, type: 'ginkgo' },
      { x: 32.0, z: -145.4, type: 'autumn' },
      { x: 74.0, z: -145.4, type: 'green' },
      { x: 118.0, z: -145.4, type: 'cherry' },
      { x: 165.4, z: -132.0, type: 'ginkgo' },
      { x: 184.6, z: -132.0, type: 'autumn' },
      { x: 165.4, z: -26.0, type: 'green' },
      { x: 184.6, z: -26.0, type: 'cherry' },
    ];

    allTrees.forEach((tp, idx) => {
      const g = new THREE.Group();
      g.position.set(tp.x, WORLD.SIDEWALK_Y, tp.z);
      g.rotation.y = (idx * 1.7) % (Math.PI * 2);

      const planter = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 1.62), planterMat);
      planter.position.y = 0.04;
      planter.receiveShadow = true;
      g.add(planter);

      // Slotted cast-iron square tree grate
      const grate = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.09, 1.38), grateMat);
      grate.position.y = 0.046;
      g.add(grate);

      // Furrowed bark trunk + 4 natural spreading limbs
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 2.3, 10), trunkMat);
      trunk.position.y = 1.15;
      trunk.castShadow = true;
      g.add(trunk);

      for (const [bx, bz, rx, rz] of [
        [0.3, 0.2, 0.38, -0.44],
        [-0.28, -0.18, -0.35, 0.42],
        [0.14, -0.3, -0.44, -0.2],
        [-0.18, 0.28, 0.4, 0.26],
      ]) {
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.105, 1.25, 7), trunkMat);
        br.position.set(bx, 2.38, bz);
        br.rotation.set(rx, 0, rz);
        br.castShadow = true;
        g.add(br);
      }

      const palette =
        tp.type === 'cherry'
          ? sakuraMats
          : tp.type === 'autumn' || idx % 5 === 3
            ? autumnMats
            : idx % 2 === 0
              ? ginkgoMats
              : lushGreenMats;

      puffOffsets.forEach(([ox, oy, oz, rad], pi) => {
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry(rad, 2),
          palette[(pi + idx) % palette.length]
        );
        puff.position.set(ox, oy, oz);
        puff.scale.set(1.08, 0.88, 1.06);
        puff.castShadow = true;
        puff.receiveShadow = true;
        g.add(puff);
      });

      this.root.add(g);
      this._addCircleCollider(tp.x, tp.z, 0.82);
    });

    // Sleek Modern Seoul L-Arm LED Streetlights (matching reference photo!)
    const lampCoords = [
      [-13.0, -17.5], [13.0, -17.5], [13.0, 17.5], [-13.0, 17.5],
      [-29.5, -9.2], [29.5, -9.2], [29.5, 9.2], [-29.5, 9.2],
      [56.0, -9.2], [56.0, 9.2], [72.0, -9.2], [72.0, 9.2],
      [90.2, -17.5], [109.8, -17.5], [109.8, 17.5], [90.2, 17.5],
      [165.0, -17.5], [185.0, -17.5], [13.0, -138.0], [-13.0, -138.0],
    ];
    const poleMat = new THREE.MeshStandardMaterial({ color: '#3b424c', metalness: 0.68, roughness: 0.34 });

    lampCoords.forEach(([lx, lz], i) => {
      const g = new THREE.Group();
      g.position.set(lx, WORLD.SIDEWALK_Y, lz);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.45, 8), poleMat);
      base.position.y = 0.22;
      g.add(base);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 5.6, 8), poleMat);
      pole.position.y = 2.8;
      pole.castShadow = true;
      g.add(pole);

      const dirSign = lx > 90 ? -Math.sign(lx - WORLD.YEOKSAM_X) : -Math.sign(lx);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 0.12), poleMat);
      arm.position.set(dirSign * 0.62, 5.54, 0);
      arm.rotation.z = dirSign * 0.08;
      arm.castShadow = true;
      g.add(arm);

      // Flat sleek rectangular LED luminaire housing + glowing bottom lens
      const headHousing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.26), poleMat);
      headHousing.position.set(dirSign * 1.18, 5.58, 0);
      g.add(headHousing);

      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fff6de',
        emissive: '#ffd88a',
        emissiveIntensity: 0.3,
        roughness: 0.2,
      });
      this.lampBulbs.push(bulbMat);

      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.2), bulbMat);
      bulb.position.set(dirSign * 1.18, 5.52, 0);
      g.add(bulb);

      if (i < 4) {
        const pl = new THREE.PointLight('#ffcf7d', 0, 22, 1.5);
        pl.position.set(dirSign * 1.18, 5.1, 0);
        g.add(pl);
        this.lampLights.push(pl);
      }

      this.root.add(g);
      this._addCircleCollider(lx, lz, 0.24);
    });

    // Sidewalk Utility Cabinets & Parked Bicycles in Stainless Racks (Image 1 & Image 2!)
    const cabMat = new THREE.MeshStandardMaterial({ color: '#959ca4', metalness: 0.42, roughness: 0.5 });
    for (const [ux, uz] of [[12.6, -26.5], [-12.6, 26.5], [165.8, -26.5], [12.6, -134.0]]) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.28, 1.15), cabMat);
      cab.position.set(ux, WORLD.SIDEWALK_Y + 0.64, uz);
      cab.castShadow = true;
      cab.receiveShadow = true;
      this.root.add(cab);
      this._addBoxCollider(ux, uz, 0.78, 1.25);
    }

    // Parked Bicycles in racks along curb edge
    const bikeTireMat = new THREE.MeshStandardMaterial({ color: '#1e2228', roughness: 0.8 });
    const bikeRackMat = new THREE.MeshStandardMaterial({ color: '#a8b0b8', metalness: 0.8, roughness: 0.25 });
    const bikeFrameColors = ['#c94038', '#3578b8', '#2d8a68', '#e09f2d'];
    const bikeRackSpots = [
      { x: 12.6, z: -36.5, rotY: 0 },
      { x: -21.0, z: -146.2, rotY: Math.PI / 2 },
      { x: 24.0, z: -146.2, rotY: Math.PI / 2 },
      { x: 165.8, z: -36.0, rotY: 0 },
    ];
    const tireGeo = new THREE.TorusGeometry(0.3, 0.035, 8, 16);
    for (const br of bikeRackSpots) {
      const rg = new THREE.Group();
      rg.position.set(br.x, WORLD.SIDEWALK_Y, br.z);
      rg.rotation.y = br.rotY;
      for (let bi = 0; bi < 3; bi++) {
        const oz = (bi - 1) * 0.95;
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 6, 12, Math.PI), bikeRackMat);
        hoop.position.set(0, 0.28, oz + 0.3);
        rg.add(hoop);

        const fMat = new THREE.MeshStandardMaterial({ color: bikeFrameColors[(bi + Math.round(Math.abs(br.x))) % 4], metalness: 0.4, roughness: 0.35 });
        const w1 = new THREE.Mesh(tireGeo, bikeTireMat);
        w1.rotation.y = Math.PI / 2;
        w1.position.set(-0.42, 0.32, oz);
        rg.add(w1);
        const w2 = w1.clone();
        w2.position.x = 0.42;
        rg.add(w2);
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.85, 6), fMat);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, 0.52, oz);
        bar.castShadow = true;
        rg.add(bar);
      }
      this.root.add(rg);
    }

    // Cozy Wooden Park Benches near plazas
    const benches = [
      { x: -16.8, z: -29.2, rotY: 0 },
      { x: 19.5, z: 30.2, rotY: Math.PI },
      { x: -35.5, z: 15.2, rotY: Math.PI },
      { x: 22.0, z: -29.5, rotY: 0 },
    ];
    const woodMat = new THREE.MeshStandardMaterial({ color: '#b57d50', roughness: 0.8 });
    for (const b of benches) {
      const g = new THREE.Group();
      g.position.set(b.x, WORLD.SIDEWALK_Y, b.z);
      g.rotation.y = b.rotY;

      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.65), woodMat);
      seat.position.y = 0.5;
      seat.castShadow = true;
      g.add(seat);

      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 0.12), woodMat);
      back.position.set(0, 0.85, -0.28);
      back.rotation.x = -0.15;
      g.add(back);

      for (const lx of [-0.85, 0.85]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.55), poleMat);
        leg.position.set(lx, 0.25, 0);
        g.add(leg);
      }

      this.root.add(g);
      this._addBoxCollider(b.x, b.z, 2.2, 0.85);
    }
  }

  _createStylizedPerson(shirtColor, hairColor) {
    const g = new THREE.Group();

    const skinMat = new THREE.MeshStandardMaterial({ color: '#f3cfb6', roughness: 0.68 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#2b323d', roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#1c2026', roughness: 0.6 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.82 });

    // Natural slender legs with hip pivots & shoes
    const legL = new THREE.Group();
    legL.position.set(-0.1, 0.76, 0);
    const legLMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.7, 8), pantsMat);
    legLMesh.position.y = -0.35;
    legLMesh.castShadow = true;
    legL.add(legLMesh);
    const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.23), shoeMat);
    shoeL.position.set(0, -0.72, 0.04);
    legL.add(shoeL);
    g.add(legL);

    const legR = legL.clone();
    legR.position.x = 0.1;
    g.add(legR);

    // Tailored jacket/torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.22), shirtMat);
    torso.position.y = 1.06;
    torso.castShadow = true;
    g.add(torso);

    // Neck & realistic proportioned head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.12, 8), skinMat);
    neck.position.y = 1.41;
    g.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 14), skinMat);
    head.scale.set(0.94, 1.06, 0.96);
    head.position.y = 1.57;
    head.castShadow = true;
    g.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.176, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.64),
      hairMat
    );
    hair.position.set(0, 1.6, -0.015);
    g.add(hair);

    // Slender arms with shoulder pivots
    const armGeo = new THREE.CylinderGeometry(0.062, 0.052, 0.54, 8);
    const handGeo = new THREE.SphereGeometry(0.052, 8, 8);

    const armLPivot = new THREE.Group();
    armLPivot.position.set(-0.24, 1.32, 0);
    const armL = new THREE.Mesh(armGeo, shirtMat);
    armL.position.y = -0.25;
    armL.castShadow = true;
    armLPivot.add(armL);
    const handL = new THREE.Mesh(handGeo, skinMat);
    handL.position.y = -0.53;
    armLPivot.add(handL);
    g.add(armLPivot);

    const armRPivot = new THREE.Group();
    armRPivot.position.set(0.24, 1.32, 0);
    const armR = new THREE.Mesh(armGeo, shirtMat);
    armR.position.y = -0.25;
    armR.castShadow = true;
    armRPivot.add(armR);
    const handR = new THREE.Mesh(handGeo, skinMat);
    handR.position.y = -0.53;
    armRPivot.add(handR);
    g.add(armRPivot);

    return { group: g, armLPivot, armRPivot, legL, legR };
  }

  _buildCustomers() {
    for (const c of CUSTOMERS) {
      const char = this._createStylizedPerson(c.shirtColor, c.hairColor);
      char.group.position.set(c.pos.x, WORLD.SIDEWALK_Y, c.pos.z);
      char.group.rotation.y = c.facing;
      this.root.add(char.group);

      // Customer drop-off glowing zone (only bright when this customer is the active target)
      const zone = new THREE.Group();
      zone.position.set(c.pos.x, WORLD.SIDEWALK_Y + 0.025, c.pos.z);

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#ff965a',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.9, 32), ringMat);
      ring.rotation.x = -Math.PI / 2;
      zone.add(ring);

      const discMat = new THREE.MeshBasicMaterial({
        color: '#ff965a',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), discMat);
      disc.rotation.x = -Math.PI / 2;
      zone.add(disc);

      // Floating warm amber beacon above active customer
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshStandardMaterial({
          color: '#ffb454',
          emissive: '#ff8a3d',
          emissiveIntensity: 0.9,
          roughness: 0.2,
        })
      );
      beacon.position.y = 2.65;
      beacon.visible = false;
      zone.add(beacon);

      this.root.add(zone);
      this._addCircleCollider(c.pos.x, c.pos.z, 0.48);

      this.customerNPCs.set(c.id, {
        ...char,
        data: c,
        zone,
        ring,
        ringMat,
        discMat,
        beacon,
        active: false,
        happyTimer: 0,
      });
    }
  }

  /**
   * Checks if (x, z) is a clean, open elevated sidewalk location away from roads, walls, trees, and stores
   */
  isValidSidewalkSpot(x, z, clearance = 2.0) {
    if (x < WORLD.MIN_X + 5 || x > WORLD.MAX_X - 5 || z < WORLD.MIN_Z + 5 || z > WORLD.MAX_Z - 5) {
      return false;
    }
    // Keep strictly on elevated sidewalks well away from road curbs
    if (Math.abs(x) < WORLD.NS_HALF_W + 2.4) return false;
    if (Math.abs(x - WORLD.YEOKSAM_X) < WORLD.NONHYEON_HALF_W + 2.4) return false;
    if (Math.abs(z) < WORLD.EW_HALF_W + 2.4) return false;
    if (Math.abs(z - WORLD.BONGEUNSA_Z) < WORLD.BONGEUNSA_HALF_W + 2.4) return false;
    if (Math.abs(x - WORLD.INNER_NS_X) < WORLD.INNER_HALF_W + 1.8) return false;
    if (Math.abs(z - WORLD.INNER_EW_Z) < WORLD.INNER_HALF_W + 1.8) return false;

    for (const col of this.colliders) {
      if (col.type === 'circle') {
        if (Math.hypot(x - col.x, z - col.z) < col.r + clearance) return false;
      } else if (col.type === 'box') {
        if (
          x > col.minX - clearance &&
          x < col.maxX + clearance &&
          z > col.minZ - clearance &&
          z < col.maxZ + clearance
        ) {
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Picks a random safe sidewalk coordinate anywhere on the 4-station Seoul map!
   */
  findRandomSidewalkSpot({ minDistFrom = null, minDist = 45 } = {}) {
    for (let attempt = 0; attempt < 120; attempt++) {
      const x = THREE.MathUtils.lerp(WORLD.MIN_X + 6, WORLD.MAX_X - 6, Math.random());
      const z = THREE.MathUtils.lerp(WORLD.MIN_Z + 6, WORLD.MAX_Z - 6, Math.random());
      if (!this.isValidSidewalkSpot(x, z, 2.1)) continue;
      if (minDistFrom && Math.hypot(x - minDistFrom.x, z - minDistFrom.z) < minDist) continue;
      // Also avoid stacking directly on top of existing waiting tourists
      let tooClose = false;
      for (const ts of this.taxiStands.values()) {
        if (ts.available && Math.hypot(x - ts.data.pos.x, z - ts.data.pos.z) < 16) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
    }
    return { x: 20.5, z: -20.5 };
  }

  _describeStreetArea(x, z) {
    if (Math.abs(z) < 24 && x > 22 && x < 152) return '테헤란로 거리 길가';
    if (Math.abs(z - WORLD.BONGEUNSA_Z) < 24 && x > 22 && x < 152) return '봉은사로 은행나무길 길가';
    if (Math.abs(x) < 28 && z < -22 && z > -132) return '강남대로 맛집거리 길가';
    if (Math.abs(x - WORLD.YEOKSAM_X) < 28 && z < -22 && z > -132) return '논현로 산책로 길가';
    if (x < 45 && z < -115) return '신논현역 거리 길가';
    if (x >= 130 && z < -115) return '언주역 차병원 인근 길가';
    if (x >= 130) return '역삼역 오피스 거리 길가';
    return '강남역 광장 인근 길가';
  }

  _generateRandomTouristMission(slotId) {
    const profile = TOURIST_PROFILES[Math.floor(Math.random() * TOURIST_PROFILES.length)];
    const startPos = this.findRandomSidewalkSpot();

    // Choose destination: 55% Famous Restaurant/Cafe (맛집!), 45% Any Random Street/Roadside Spot (아무 길가!)
    const roll = Math.random();
    let destPos;
    let destStation;
    let greeting;

    if (roll < 0.55) {
      // Pick a famous restaurant / cafe store at least 55m away!
      const farStores = STORES.filter(
        (s) => Math.hypot(s.pickupPos.x - startPos.x, s.pickupPos.z - startPos.z) > 55
      );
      const st = (farStores.length > 0 ? farStores : STORES)[
        Math.floor(Math.random() * (farStores.length > 0 ? farStores.length : STORES.length))
      ];
      destPos = { x: st.pickupPos.x, z: st.pickupPos.z };
      destStation = `🍴 맛집 · ${st.name}`;
      greeting = `すみません、人気のグルメ「${st.name}」まで案内してもらえますか？`;
    } else {
      // Pick ANY random safe street / roadside sidewalk spot across Seoul!
      destPos = this.findRandomSidewalkSpot({ minDistFrom: startPos, minDist: 65 });
      const streetLabel = this._describeStreetArea(destPos.x, destPos.z);
      destStation = `📍 ${streetLabel}`;
      greeting = `あのう、「${streetLabel}」の辺りまで連れて行ってもらえますか？`;
    }

    const dist = Math.hypot(destPos.x - startPos.x, destPos.z - startPos.z);
    const fare = Math.round(180 + dist * 0.85);

    return {
      id: `${slotId}_${this._touristSeq++}`,
      slotId,
      ...profile,
      pos: startPos,
      destPos,
      destStation,
      greeting,
      fare,
    };
  }

  _buildTaxiStands() {
    // Spawn 8 dynamic random tourists across the entire city sidewalks!
    for (let i = 0; i < 8; i++) {
      this.spawnRandomTouristSlot(`tourist_slot_${i}`);
    }
  }

  spawnRandomTouristSlot(slotId) {
    // Clean up previous slot mesh if any
    const prev = this.taxiStands.get(slotId);
    if (prev) {
      this.root.remove(prev.group);
      this.root.remove(prev.zone);
      this.taxiStands.delete(slotId);
    }

    const data = this._generateRandomTouristMission(slotId);
    const char = this._createStylizedPerson(data.shirtColor, data.hairColor);
    // Add tourist backpack so they are visually recognizable on any street!
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.38, 0.18),
      new THREE.MeshStandardMaterial({ color: '#e85d75', roughness: 0.7 })
    );
    bag.position.set(0, 1.04, -0.2);
    char.group.add(bag);

    char.group.position.set(data.pos.x, WORLD.SIDEWALK_Y, data.pos.z);
    char.group.rotation.y = Math.random() * Math.PI * 2;
    this.root.add(char.group);

    const zone = new THREE.Group();
    zone.position.set(data.pos.x, WORLD.SIDEWALK_Y + 0.03, data.pos.z);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffd43b',
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.62, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    zone.add(ring);

    const beacon = new THREE.Mesh(
      new THREE.ConeGeometry(0.3, 0.68, 6),
      new THREE.MeshStandardMaterial({
        color: '#ffd43b',
        emissive: '#ffb800',
        emissiveIntensity: 0.9,
        roughness: 0.25,
      })
    );
    beacon.rotation.x = Math.PI;
    beacon.position.y = 2.55;
    zone.add(beacon);

    this.root.add(zone);

    const entry = {
      ...char,
      slotId,
      data,
      zone,
      ring,
      ringMat,
      beacon,
      available: true,
      idleTimer: 75 + Math.random() * 45, // Periodically relocate unpicked tourists to new random streets!
      respawnTimer: 0,
    };
    this.taxiStands.set(slotId, entry);
    return entry;
  }

  getActiveTouristStands() {
    const list = [];
    for (const ts of this.taxiStands.values()) {
      if (ts.available) list.push(ts.data);
    }
    return list;
  }

  consumeTouristStand(standId) {
    for (const ts of this.taxiStands.values()) {
      if (ts.data.id === standId) {
        ts.available = false;
        ts.group.visible = false;
        ts.zone.visible = false;
        ts.respawnTimer = 10 + Math.random() * 8; // Respawns at a brand new random street spot soon!
        return;
      }
    }
  }

  resetTourists() {
    for (let i = 0; i < 8; i++) {
      this.spawnRandomTouristSlot(`tourist_slot_${i}`);
    }
  }

  spawnArrivedTouristCelebration(stand, pos) {
    const char = this._createStylizedPerson(stand.shirtColor, stand.hairColor);
    char.group.position.set(pos.x, WORLD.SIDEWALK_Y, pos.z);
    this.root.add(char.group);
    this.celebratingTourists.push({ ...char, life: 4.5 });
  }

  /**
   * Creates a cute 3D walking Japanese tourist NPC (with camera backpack accent!) who FOLLOWS behind the robot
   */
  createFollowingTourist(shirtColor, hairColor, startPos) {
    const p = this._createStylizedPerson(shirtColor, hairColor);
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.4, 0.18),
      new THREE.MeshStandardMaterial({ color: '#e85d75', roughness: 0.7 })
    );
    bag.position.set(0, 1.04, -0.2);
    bag.castShadow = true;
    p.group.add(bag);

    p.group.position.set(startPos.x, WORLD.SIDEWALK_Y, startPos.z);
    this.root.add(p.group);
    return p;
  }

  /**
   * Legacy helper kept for compatibility
   */
  createPassengerMesh(shirtColor, hairColor) {
    return this._createStylizedPerson(shirtColor, hairColor).group;
  }

  setTaxiStandAvailable(standId, available) {
    if (!available) this.consumeTouristStand(standId);
  }

  _buildAmbientWalkers() {
    // Gentle strolling Seoul pedestrians along the wide sidewalks
    const routes = [
      { a: [-15.2, -19], b: [-15.2, -35], shirt: '#f0b27a', hair: '#2e2420' },
      { a: [15.2, -19], b: [15.2, -34], shirt: '#85c1e9', hair: '#1d1c22' },
      { a: [15.2, 19], b: [15.2, 34], shirt: '#a3e4d7', hair: '#382a23' },
      { a: [-15.2, 19], b: [-15.2, 35], shirt: '#d7bde2', hair: '#231f24' },
      { a: [-22, -10.2], b: [-39, -10.2], shirt: '#f5b7b1', hair: '#33251f' },
      { a: [22, 11.5], b: [38, 11.5], shirt: '#f9e79f', hair: '#212228' },
      // Strolling pedestrians along Teheran-ro & Yeoksam Station
      { a: [42, -11.2], b: [66, -11.2], shirt: '#7ec8e3', hair: '#232026' },
      { a: [48, 11.2], b: [72, 11.2], shirt: '#f5b041', hair: '#33241d' },
      { a: [88, -20], b: [88, -34], shirt: '#a9dfbf', hair: '#26232b' },
      { a: [112, 20], b: [112, 34], shirt: '#d2b4de', hair: '#2d221f' },
    ];

    routes.forEach((r, idx) => {
      const char = this._createStylizedPerson(r.shirt, r.hair);
      char.group.position.set(r.a[0], WORLD.SIDEWALK_Y, r.a[1]);
      this.root.add(char.group);

      this.ambientWalkers.push({
        ...char,
        a: new THREE.Vector2(r.a[0], r.a[1]),
        b: new THREE.Vector2(r.b[0], r.b[1]),
        t: (idx * 0.27) % 1,
        dir: 1,
        speed: 0.085 + (idx % 3) * 0.015,
        waveTimer: 0,
      });
    });
  }

  _buildFloatingPetals() {
    // Cozy drifting cherry-blossom / golden sunlit motes floating across Gangnam
    const count = 90;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const speeds = new Float32Array(count);

    const palette = [
      new THREE.Color('#ffd4e0'),
      new THREE.Color('#ffe8a3'),
      new THREE.Color('#fff5e6'),
    ];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = WORLD.MIN_X + Math.random() * (WORLD.MAX_X - WORLD.MIN_X);
      positions[i * 3 + 1] = 1.0 + Math.random() * 14;
      positions[i * 3 + 2] = WORLD.MIN_Z + Math.random() * (WORLD.MAX_Z - WORLD.MIN_Z);

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      speeds[i] = 0.4 + Math.random() * 0.7;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.28,
      vertexColors: true,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    this.root.add(points);
    this.petalSystem = { points, geo, speeds, count };
  }

  setActiveStores(storeIdsSet) {
    for (const [id, z] of this.storeZones.entries()) {
      z.active = storeIdsSet.has(id);
      z.beacon.visible = z.active;
      z.ringMat.opacity = z.active ? 0.85 : 0.25;
      z.discMat.opacity = z.active ? 0.26 : 0.08;
    }
  }

  setActiveStore(storeId) {
    this.setActiveStores(storeId ? new Set([storeId]) : new Set());
  }

  setActiveCustomers(customerIdsSet) {
    for (const [id, c] of this.customerNPCs.entries()) {
      c.active = customerIdsSet.has(id);
      c.beacon.visible = c.active;
      c.ringMat.opacity = c.active ? 0.85 : 0.0;
      c.discMat.opacity = c.active ? 0.26 : 0.0;
    }
  }

  setActiveCustomer(customerId) {
    this.setActiveCustomers(customerId ? new Set([customerId]) : new Set());
  }

  triggerCustomerHappy(customerId) {
    const c = this.customerNPCs.get(customerId);
    if (c) c.happyTimer = 3.2;
  }

  waveNearbyWalkers(x, z, radius = 9) {
    for (const w of this.ambientWalkers) {
      const dx = w.group.position.x - x;
      const dz = w.group.position.z - z;
      if (dx * dx + dz * dz < radius * radius) {
        w.waveTimer = 2.0;
      }
    }
  }

  update(dt, elapsed) {
    // Pulse active store beacons
    for (const z of this.storeZones.values()) {
      if (z.active) {
        const pulse = 1 + Math.sin(elapsed * 4.2) * 0.08;
        z.ring.scale.set(pulse, pulse, 1);
        z.beacon.position.y = 2.55 + Math.sin(elapsed * 3.4) * 0.28;
        z.beacon.rotation.y = elapsed * 1.9;
      } else {
        z.ring.scale.set(1, 1, 1);
      }
    }

    // Animate customers (wave enthusiastically when waiting or celebrating!)
    for (const c of this.customerNPCs.values()) {
      if (c.happyTimer > 0) {
        c.happyTimer = Math.max(0, c.happyTimer - dt);
        c.group.position.y = WORLD.SIDEWALK_Y + Math.abs(Math.sin(elapsed * 9.5)) * 0.32;
        c.armRPivot.rotation.z = -2.4 + Math.sin(elapsed * 12) * 0.35;
        c.armLPivot.rotation.z = 2.4 - Math.sin(elapsed * 12) * 0.35;
      } else if (c.active) {
        c.group.position.y = WORLD.SIDEWALK_Y + Math.sin(elapsed * 3.2) * 0.03;
        c.armRPivot.rotation.z = -2.35 + Math.sin(elapsed * 7.0) * 0.38;
        c.armLPivot.rotation.z = 0.1;

        const pulse = 1 + Math.sin(elapsed * 4.5) * 0.08;
        c.ring.scale.set(pulse, pulse, 1);
        c.beacon.position.y = 2.65 + Math.sin(elapsed * 3.5) * 0.25;
        c.beacon.rotation.y = elapsed * 2.0;
      } else {
        c.group.position.y = WORLD.SIDEWALK_Y;
        c.armRPivot.rotation.z = -0.12 + Math.sin(elapsed * 1.8) * 0.05;
        c.armLPivot.rotation.z = 0.12 - Math.sin(elapsed * 1.8) * 0.05;
      }
    }

    // Animate dynamic random tourists + respawn consumed/expired slots at fresh random street spots!
    for (const [slotId, ts] of this.taxiStands.entries()) {
      if (!ts.available) {
        ts.respawnTimer -= dt;
        if (ts.respawnTimer <= 0) {
          this.spawnRandomTouristSlot(slotId);
        }
        continue;
      }
      ts.idleTimer -= dt;
      if (ts.idleTimer <= 0) {
        this.spawnRandomTouristSlot(slotId);
        continue;
      }
      ts.armRPivot.rotation.z = -2.45 + Math.sin(elapsed * 8.0) * 0.36;
      const pulse = 1 + Math.sin(elapsed * 4.0) * 0.08;
      ts.ring.scale.set(pulse, pulse, 1);
      ts.beacon.position.y = 2.55 + Math.sin(elapsed * 3.6) * 0.24;
      ts.beacon.rotation.y = elapsed * 2.2;
    }

    // Animate happily arrived tourists waving at their 맛집 / roadside destination!
    for (let i = this.celebratingTourists.length - 1; i >= 0; i--) {
      const ct = this.celebratingTourists[i];
      ct.life -= dt;
      ct.group.position.y = WORLD.SIDEWALK_Y + Math.abs(Math.sin(elapsed * 9.0)) * 0.22;
      ct.armRPivot.rotation.z = -2.4 + Math.sin(elapsed * 12) * 0.35;
      ct.armLPivot.rotation.z = 2.4 - Math.sin(elapsed * 12) * 0.35;
      if (ct.life <= 0) {
        this.root.remove(ct.group);
        this.celebratingTourists.splice(i, 1);
      }
    }

    // Animate strolling ambient pedestrians
    for (const w of this.ambientWalkers) {
      if (w.waveTimer > 0) {
        w.waveTimer = Math.max(0, w.waveTimer - dt);
        w.armRPivot.rotation.z = -2.3 + Math.sin(elapsed * 9) * 0.35;
      } else {
        w.t += dt * w.speed * w.dir;
        if (w.t >= 1) {
          w.t = 1;
          w.dir = -1;
        } else if (w.t <= 0) {
          w.t = 0;
          w.dir = 1;
        }
        const px = THREE.MathUtils.lerp(w.a.x, w.b.x, w.t);
        const pz = THREE.MathUtils.lerp(w.a.y, w.b.y, w.t);
        const dx = (w.b.x - w.a.x) * w.dir;
        const dz = (w.b.y - w.a.y) * w.dir;
        w.group.position.set(px, WORLD.SIDEWALK_Y, pz);
        w.group.rotation.y = Math.atan2(dx, dz);

        const swing = Math.sin(elapsed * 6.5) * 0.45;
        w.legL.rotation.x = swing;
        w.legR.rotation.x = -swing;
        w.armLPivot.rotation.x = -swing * 0.7;
        w.armRPivot.rotation.x = swing * 0.7;
        w.armRPivot.rotation.z = -0.1;
      }
    }

    // Drift floating sunlit petals
    if (this.petalSystem) {
      const pos = this.petalSystem.geo.attributes.position;
      for (let i = 0; i < this.petalSystem.count; i++) {
        const sp = this.petalSystem.speeds[i];
        let x = pos.getX(i) + Math.sin(elapsed * 0.7 + i) * dt * 0.65;
        let y = pos.getY(i) - dt * sp * 0.48;
        let z = pos.getZ(i) + Math.cos(elapsed * 0.5 + i * 1.3) * dt * 0.45;
        if (y < 0.3) {
          y = 13.5 + Math.random() * 3;
          x = WORLD.MIN_X + Math.random() * (WORLD.MAX_X - WORLD.MIN_X);
          z = WORLD.MIN_Z + Math.random() * (WORLD.MAX_Z - WORLD.MIN_Z);
        }
        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
    }
  }

  _buildHillsAndConstructionSite() {
    // Hills removed per user request; keep flat ground
    this.hills = [];

    // 1. Landmark Conglomerate Headquarters Tower (대기업 본사 차별화 사옥)
    const hqX = 142;
    const hqZ = -124;
    const hqGroup = new THREE.Group();
    hqGroup.position.set(hqX, WORLD.SIDEWALK_Y, hqZ);

    // Grand marble podium
    const podium = new THREE.Mesh(
      new THREE.BoxGeometry(16, 4.5, 16),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.3 })
    );
    podium.position.y = 2.25;
    podium.castShadow = true;
    podium.receiveShadow = true;
    hqGroup.add(podium);

    // Sleek glass curtain-wall skyscraper shaft
    const glassTower = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 34, 12.2),
      new THREE.MeshPhysicalMaterial({
        color: '#0f2942',
        emissive: '#1d4ed8',
        emissiveIntensity: 0.14,
        roughness: 0.12,
        metalness: 0.65,
        clearcoat: 1.0,
      })
    );
    glassTower.position.y = 21.5;
    glassTower.castShadow = true;
    glassTower.receiveShadow = true;
    hqGroup.add(glassTower);

    // Gold/champagne vertical architectural fins
    const goldFinMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      emissive: '#ca8a04',
      emissiveIntensity: 0.25,
      metalness: 0.85,
      roughness: 0.22,
    });
    for (const fx of [-6.2, 0, 6.2]) {
      for (const fz of [-6.2, 6.2]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 35, 0.35), goldFinMat);
        fin.position.set(fx, 21.8, fz);
        hqGroup.add(fin);
      }
    }

    // Rooftop crown & helipad
    const crown = new THREE.Mesh(new THREE.BoxGeometry(13.0, 1.4, 13.0), goldFinMat);
    crown.position.y = 39.2;
    hqGroup.add(crown);

    // Large glowing corporate sign ("G-CORP 본사")
    const hqCanvas = document.createElement('canvas');
    hqCanvas.width = 512;
    hqCanvas.height = 128;
    const hctx = hqCanvas.getContext('2d');
    hctx.fillStyle = '#0f172a';
    hctx.fillRect(0, 0, 512, 128);
    hctx.strokeStyle = '#facc15';
    hctx.lineWidth = 8;
    hctx.strokeRect(4, 4, 504, 120);
    hctx.fillStyle = '#facc15';
    hctx.font = 'bold 52px sans-serif';
    hctx.textAlign = 'center';
    hctx.textBaseline = 'middle';
    hctx.fillText('G-CORP', 256, 64);
    const hqTex = new THREE.CanvasTexture(hqCanvas);
    const hqSign = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 2.4, 0.3),
      new THREE.MeshStandardMaterial({ map: hqTex, emissive: '#ffffff', emissiveMap: hqTex, emissiveIntensity: 0.45 })
    );
    hqSign.position.set(0, 35.5, 6.25);
    hqGroup.add(hqSign);

    this.scene.add(hqGroup);

    // 2. Construction Site (drop zone for bricks & lumber towing)
    const cx = 88;
    const cz = -86;
    this.constructionSite = { x: cx, z: cz, radius: 4.2 };
    const siteGroup = new THREE.Group();
    siteGroup.position.set(cx, WORLD.SIDEWALK_Y, cz);

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(8.4, 0.08, 8.4),
      new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.92 })
    );
    pad.position.y = 0.04;
    pad.receiveShadow = true;
    siteGroup.add(pad);

    const dropRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.1, 32),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.35, side: THREE.DoubleSide })
    );
    dropRing.rotation.x = -Math.PI / 2;
    dropRing.position.y = 0.09;
    siteGroup.add(dropRing);

    const steelMat = new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.45, metalness: 0.55 });
    for (const [px, pz] of [[-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.2, 0.28), steelMat);
      post.position.set(px, 2.1, pz);
      post.castShadow = true;
      siteGroup.add(post);
    }
    const beam1 = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.26, 0.26), steelMat);
    beam1.position.set(0, 4.1, -3.5);
    beam1.castShadow = true;
    siteGroup.add(beam1);
    const beam2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 7.3), steelMat);
    beam2.position.set(-3.5, 4.1, 0);
    beam2.castShadow = true;
    siteGroup.add(beam2);

    const coneMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.55 });
    const coneBaseMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.8 });
    for (const [kx, kz] of [[3.6, 3.6], [3.6, -1.2], [-1.2, 3.6]]) {
      const coneBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), coneBaseMat);
      coneBase.position.set(kx, 0.11, kz);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 12), coneMat);
      cone.position.set(kx, 0.39, kz);
      cone.castShadow = true;
      siteGroup.add(coneBase, cone);
    }

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 256;
    signCanvas.height = 128;
    const sctx = signCanvas.getContext('2d');
    sctx.fillStyle = '#facc15';
    sctx.fillRect(0, 0, 256, 128);
    sctx.strokeStyle = '#111827';
    sctx.lineWidth = 10;
    sctx.strokeRect(5, 5, 246, 118);
    sctx.fillStyle = '#111827';
    sctx.font = 'bold 42px sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('공사 현장', 128, 64);
    const signTex = new THREE.CanvasTexture(signCanvas);
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.1, 0.1),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 })
    );
    signMesh.position.set(0, 2.7, -3.35);
    siteGroup.add(signMesh);

    this.constructionSiteGroup = siteGroup;
    this.scene.add(siteGroup);

    // 3. Urban Park at user-marked minimap zone (x: 132, z: -42) — High-detail plaza park
    this.parkArea = { x: 132, z: -42, w: 26, d: 22 };
    const parkGroup = new THREE.Group();
    parkGroup.position.set(this.parkArea.x, WORLD.SIDEWALK_Y, this.parkArea.z);

    // Procedural grass texture
    const gCanvas = document.createElement('canvas');
    gCanvas.width = 256;
    gCanvas.height = 256;
    const gctx = gCanvas.getContext('2d');
    gctx.fillStyle = '#5c8d43';
    gctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4000; i++) {
      gctx.fillStyle = i % 2 === 0 ? 'rgba(134, 185, 92, 0.35)' : 'rgba(56, 92, 38, 0.3)';
      gctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
    }
    const grassTex = new THREE.CanvasTexture(gCanvas);
    grassTex.wrapS = THREE.RepeatWrapping;
    grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(6, 6);

    const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92 });
    const curbMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.78 });
    const pathMat = new THREE.MeshStandardMaterial({ color: '#dcd6ca', roughness: 0.85 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: '#3b662b', roughness: 0.88 });

    // Cross walking paths
    const pathH = new THREE.Mesh(new THREE.BoxGeometry(this.parkArea.w, 0.06, 3.2), pathMat);
    pathH.position.y = 0.03;
    pathH.receiveShadow = true;
    const pathV = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, this.parkArea.d), pathMat);
    pathV.position.y = 0.03;
    pathV.receiveShadow = true;
    parkGroup.add(pathH, pathV);

    // 4 Grass quadrants with stone curbs & hedges
    const quadW = (this.parkArea.w - 3.6) / 2;
    const quadD = (this.parkArea.d - 3.6) / 2;
    const qOffsets = [
      [-quadW / 2 - 1.6, -quadD / 2 - 1.6],
      [quadW / 2 + 1.6, -quadD / 2 - 1.6],
      [-quadW / 2 - 1.6, quadD / 2 + 1.6],
      [quadW / 2 + 1.6, quadD / 2 + 1.6],
    ];
    for (const [qx, qz] of qOffsets) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(quadW + 0.36, 0.14, quadD + 0.36), curbMat);
      curb.position.set(qx, 0.07, qz);
      curb.receiveShadow = true;
      curb.castShadow = true;
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(quadW, 0.16, quadD), grassMat);
      lawn.position.set(qx, 0.08, qz);
      lawn.receiveShadow = true;
      parkGroup.add(curb, lawn);

      // Low hedge border along outer edge
      const hSignZ = qz < 0 ? -1 : 1;
      const hedge = new THREE.Mesh(new THREE.BoxGeometry(quadW * 0.72, 0.48, 0.55), hedgeMat);
      hedge.position.set(qx, 0.38, qz + hSignZ * (quadD / 2 - 0.35));
      hedge.castShadow = true;
      hedge.receiveShadow = true;
      parkGroup.add(hedge);
    }

    // Central stone fountain + water jet
    const fountainRim = new THREE.Mesh(
      new THREE.CylinderGeometry(2.7, 2.9, 0.55, 28),
      curbMat
    );
    fountainRim.position.y = 0.28;
    fountainRim.castShadow = true;
    fountainRim.receiveShadow = true;
    const fountainWater = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.35, 0.44, 28),
      new THREE.MeshPhysicalMaterial({ color: '#7dd3fc', roughness: 0.08, metalness: 0.1, clearcoat: 1.0 })
    );
    fountainWater.position.y = 0.36;
    const waterJet = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 1.35, 12),
      new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.78, roughness: 0.1 })
    );
    waterJet.position.y = 1.05;
    parkGroup.add(fountainRim, fountainWater, waterJet);

    // Park benches & trash bins along paths
    const woodBenchMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.75 });
    for (const [bx, bz, rot] of [[-5.5, -1.9, 0], [5.5, 1.9, Math.PI]]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.38, 0.65), woodBenchMat);
      bench.position.set(bx, 0.25, bz);
      bench.rotation.y = rot;
      bench.castShadow = true;
      parkGroup.add(bench);
      const bin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.4), curbMat);
      bin.position.set(bx + 1.4, 0.33, bz);
      bin.castShadow = true;
      parkGroup.add(bin);
    }

    // Detailed park trees with stone tree-pit rings & layered foliage
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#4c8c3a', roughness: 0.82 });
    const leafLightMat = new THREE.MeshStandardMaterial({ color: '#68a84c', roughness: 0.8 });
    for (const [tx, tz] of [[-8.5, -6.5], [8.5, -6.5], [-8.5, 6.5], [8.5, 6.5], [-5.2, 5.2], [5.5, -5.2]]) {
      const pitRing = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 0.12, 16), curbMat);
      pitRing.position.set(tx, 0.16, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 2.2, 8), trunkMat);
      trunk.position.set(tx, 1.1, tz);
      trunk.castShadow = true;
      const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 1), leafMat);
      c1.position.set(tx, 2.8, tz);
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), leafLightMat);
      c2.position.set(tx + 0.45, 3.25, tz - 0.3);
      c2.castShadow = true;
      parkGroup.add(pitRing, trunk, c1, c2);
    }

    // Bollard lights around fountain
    const bollardMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 });
    for (const [lx, lz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) {
      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.65, 10), bollardMat);
      bol.position.set(lx, 0.33, lz);
      bol.castShadow = true;
      parkGroup.add(bol);
    }

    this.scene.add(parkGroup);
  }

  getGroundHeight(x, z) {
    if (this.inUnderground) return -20;
    let y = WORLD.SIDEWALK_Y;
    for (const hill of this.hills) {
      const dist = Math.hypot(x - hill.x, z - hill.z);
      if (dist < hill.radius) {
        const r = dist / hill.radius;
        const s = Math.cos(r * Math.PI * 0.5);
        y = Math.max(y, WORLD.SIDEWALK_Y + s * s * hill.height);
      }
    }
    return y;
  }

  getGroundTilt(x, z, heading) {
    const eps = 0.45;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const rx = Math.cos(heading);
    const rz = -Math.sin(heading);
    const hFront = this.getGroundHeight(x + fx * eps, z + fz * eps);
    const hBack = this.getGroundHeight(x - fx * eps, z - fz * eps);
    const hRight = this.getGroundHeight(x + rx * eps, z + rz * eps);
    const hLeft = this.getGroundHeight(x - rx * eps, z - rz * eps);
    const pitch = Math.atan2(hBack - hFront, eps * 2);
    const roll = Math.atan2(hRight - hLeft, eps * 2);
    return { pitch, roll };
  }
}
