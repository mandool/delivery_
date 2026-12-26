import * as THREE from 'three';
import {
  WORLD,
  STORES,
  CUSTOMERS,
  SUBWAY_EXITS,
  TIME_PRESETS,
} from '../config/worldData.js';
import {
  createStoreSignTexture,
  createSubwaySignTexture,
  createBuildingFacadeTextures,
  createBillboardTexture,
  createSidewalkTexture,
  createAsphaltTexture,
} from '../utils/canvasTextures.js';

export class GangnamWorld {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.colliders = []; // { type: 'box', minX, maxX, minZ, maxZ } | { type: 'circle', x, z, r }
    this.storeZones = new Map();
    this.customerNPCs = new Map();
    this.nightEmissiveMaterials = [];
    this.lampLights = [];
    this.lampBulbs = [];
    this.ambientWalkers = [];
    this.petalSystem = null;
    this.skyUniforms = null;

    this._setupLighting();
    this._buildSkyDome();
    this._buildRoadsAndSidewalks();
    this._buildSubwayExits();
    this._buildStores();
    this._buildSkyline();
    this._buildStreetPropsAndTrees();
    this._buildCustomers();
    this._buildAmbientWalkers();
    this._buildFloatingPetals();

    this.setTimeOfDay('morning');
  }

  _setupLighting() {
    this.ambientLight = new THREE.AmbientLight('#ffffff', 0.35);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight('#b7e2ff', '#d8c5ae', 1.0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff5e0', 2.0);
    this.sunLight.position.set(38, 52, 26);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 150;
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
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

  /**
   * Smooth ground height query: road = 0, sidewalk = 0.18 with soft beveled ramp at curbs
   */
  getGroundY(x, z) {
    const absX = Math.abs(x);
    const absZ = Math.abs(z);
    const dx = absX - WORLD.NS_HALF_W;
    const dz = absZ - WORLD.EW_HALF_W;

    if (dx <= 0 || dz <= 0) {
      return WORLD.ROAD_Y;
    }
    const edgeDist = Math.min(dx, dz);
    const ramp = Math.min(Math.max(edgeDist / 0.75, 0), 1);
    return WORLD.ROAD_Y + ramp * WORLD.SIDEWALK_Y;
  }

  _buildRoadsAndSidewalks() {
    const asphaltTex = createAsphaltTexture();
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.88,
      metalness: 0.05,
    });

    // Base road plane covering entire world
    const roadPlane = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), roadMat);
    roadPlane.rotation.x = -Math.PI / 2;
    roadPlane.position.y = 0;
    roadPlane.receiveShadow = true;
    this.root.add(roadPlane);

    // 4 Elevated Sidewalk Quadrants
    const sidewalkTex = createSidewalkTexture();
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.85,
      metalness: 0.02,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: '#c9c2b5',
      roughness: 0.78,
    });

    const quadW = 92;
    const quadD = 92;
    const quadConfigs = [
      { sx: -1, sz: -1 }, // NW
      { sx: 1, sz: -1 },  // NE
      { sx: 1, sz: 1 },   // SE
      { sx: -1, sz: 1 },  // SW
    ];

    for (const q of quadConfigs) {
      const cx = q.sx * (WORLD.NS_HALF_W + quadW / 2);
      const cz = q.sz * (WORLD.EW_HALF_W + quadD / 2);
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(quadW, WORLD.SIDEWALK_Y, quadD),
        sidewalkMat
      );
      slab.position.set(cx, WORLD.SIDEWALK_Y / 2, cz);
      slab.receiveShadow = true;
      this.root.add(slab);

      // Granite curb highlight edges along both roads
      const nsCurb = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, WORLD.SIDEWALK_Y + 0.015, quadD),
        curbMat
      );
      nsCurb.position.set(q.sx * (WORLD.NS_HALF_W + 0.22), (WORLD.SIDEWALK_Y + 0.015) / 2, cz);
      nsCurb.receiveShadow = true;
      this.root.add(nsCurb);

      const ewCurb = new THREE.Mesh(
        new THREE.BoxGeometry(quadW, WORLD.SIDEWALK_Y + 0.015, 0.45),
        curbMat
      );
      ewCurb.position.set(cx, (WORLD.SIDEWALK_Y + 0.015) / 2, q.sz * (WORLD.EW_HALF_W + 0.22));
      ewCurb.receiveShadow = true;
      this.root.add(ewCurb);
    }

    // Road markings helpers
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3f5f8', roughness: 0.65 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#f5be3b', roughness: 0.6 });
    const busBlueMat = new THREE.MeshStandardMaterial({ color: '#2b7de9', roughness: 0.6 });
    const tactileYellowMat = new THREE.MeshStandardMaterial({ color: '#f7c93c', roughness: 0.7 });

    const addStripe = (x, z, w, d, mat, y = 0.012) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
    };

    // Gangnam-daero (N-S) Lane Markings & Iconic Seoul Blue Bus-Only Lane lines
    for (const segZ of [-62, 62]) {
      const segLen = 96;
      // Central double yellow line flanking median
      addStripe(-0.62, segZ, 0.16, segLen, yellowMat);
      addStripe(0.62, segZ, 0.16, segLen, yellowMat);

      // Blue bus-only lane dividers (between lane 1 and lane 2)
      addStripe(-4.3, segZ, 0.22, segLen, busBlueMat);
      addStripe(4.3, segZ, 0.22, segLen, busBlueMat);

      // Subtle blue tint strip in central bus lanes (Gangnam-daero signature!)
      const busTint = new THREE.MeshStandardMaterial({
        color: '#2c5d99',
        roughness: 0.85,
        transparent: true,
        opacity: 0.24,
      });
      addStripe(-2.5, segZ, 3.2, segLen, busTint, 0.008);
      addStripe(2.5, segZ, 3.2, segLen, busTint, 0.008);

      // Outer white dashed dividers (between lane 2 and lane 3)
      for (let dz = -44; dz <= 44; dz += 7.0) {
        const zPos = segZ + dz;
        if (Math.abs(zPos) < 15.5) continue;
        addStripe(-7.85, zPos, 0.16, 3.4, whiteMat);
        addStripe(7.85, zPos, 0.16, 3.4, whiteMat);
      }
    }

    // Gangnam-daero Central Median Islands (North & South of crossroad)
    const medianStoneMat = new THREE.MeshStandardMaterial({ color: '#cfc8ba', roughness: 0.8 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: '#4d8f56', roughness: 0.85 });
    for (const sign of [-1, 1]) {
      const medZ = sign * 33;
      const medLen = 36;
      const med = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, medLen), medianStoneMat);
      med.position.set(0, 0.11, medZ);
      med.castShadow = true;
      med.receiveShadow = true;
      this.root.add(med);

      const hedge = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, medLen - 3), hedgeMat);
      hedge.position.set(0, 0.36, medZ);
      hedge.castShadow = true;
      this.root.add(hedge);

      this._addBoxCollider(0, medZ, 1.2, medLen);
    }

    // Seoul Central Bus Stop Shelter on Gangnam-daero North Median (iconic!)
    this._buildBusStopShelter(0, -24.5);

    // Teheran-ro (E-W) Lane Markings
    for (const segX of [-65, 65]) {
      const segLen = 92;
      addStripe(segX, -0.18, segLen, 0.15, yellowMat);
      addStripe(segX, 0.18, segLen, 0.15, yellowMat);

      for (let dx = -42; dx <= 42; dx += 7.0) {
        const xPos = segX + dx;
        if (Math.abs(xPos) < 19.2) continue;
        addStripe(xPos, -4.05, 3.4, 0.16, whiteMat);
        addStripe(xPos, 4.05, 3.4, 0.16, whiteMat);
      }
    }

    // 4 Zebra Crosswalks (횡단보도) + Yellow Tactile Blocks (점자블록)
    for (const cw of WORLD.CROSSWALKS) {
      if (cw.axis === 'EW_WALK') {
        // Stripes spanning X = -10.5..10.5
        for (let sx = -10.0; sx <= 10.0; sx += 1.65) {
          addStripe(sx, cw.centerZ, 0.78, 4.3, whiteMat, 0.015);
        }
        // Yellow tactile paving blocks on both sidewalk approaches
        addStripe(-WORLD.NS_HALF_W - 0.75, cw.centerZ, 0.7, 4.5, tactileYellowMat, WORLD.SIDEWALK_Y + 0.012);
        addStripe(WORLD.NS_HALF_W + 0.75, cw.centerZ, 0.7, 4.5, tactileYellowMat, WORLD.SIDEWALK_Y + 0.012);
      } else {
        // Stripes spanning Z = -6.8..6.8
        for (let sz = -6.6; sz <= 6.6; sz += 1.65) {
          addStripe(cw.centerX, sz, 4.3, 0.78, whiteMat, 0.015);
        }
        // Yellow tactile paving blocks on both sidewalk approaches
        addStripe(cw.centerX, -WORLD.EW_HALF_W - 0.75, 4.5, 0.7, tactileYellowMat, WORLD.SIDEWALK_Y + 0.012);
        addStripe(cw.centerX, WORLD.EW_HALF_W + 0.75, 4.5, 0.7, tactileYellowMat, WORLD.SIDEWALK_Y + 0.012);
      }
    }

    // Vehicle Stop Lines (정지선)
    addStripe(-5.9, WORLD.STOP_LINES.SOUTHBOUND_Z, 10.2, 0.55, whiteMat, 0.016);
    addStripe(5.9, WORLD.STOP_LINES.NORTHBOUND_Z, 10.2, 0.55, whiteMat, 0.016);
    addStripe(WORLD.STOP_LINES.EASTBOUND_X, 4.05, 0.55, 6.8, whiteMat, 0.016);
    addStripe(WORLD.STOP_LINES.WESTBOUND_X, -4.05, 0.55, 6.8, whiteMat, 0.016);

    // Intersection subtle dashed turn-guide diamond
    const centerMark = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 3.05, 24),
      new THREE.MeshStandardMaterial({ color: '#f5be3b', roughness: 0.7, transparent: true, opacity: 0.35 })
    );
    centerMark.rotation.x = -Math.PI / 2;
    centerMark.position.y = 0.011;
    this.root.add(centerMark);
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
    const frameMat = new THREE.MeshStandardMaterial({ color: '#39434f', metalness: 0.55, roughness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bfe8f7',
      transparent: true,
      opacity: 0.45,
      roughness: 0.12,
      metalness: 0.2,
    });
    const stairMat = new THREE.MeshStandardMaterial({ color: '#262b33', roughness: 0.9 });

    for (const ex of SUBWAY_EXITS) {
      const g = new THREE.Group();
      g.position.set(ex.x, WORLD.SIDEWALK_Y, ex.z);
      g.rotation.y = ex.rotY;

      // Dark stairwell enclosure base
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 5.2), frameMat);
      base.position.set(0, 0.575, 0);
      base.castShadow = true;
      base.receiveShadow = true;
      g.add(base);

      // Dark recessed steps opening at front (+Z)
      const recess = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 1.2), stairMat);
      recess.position.set(0, 0.45, 2.1);
      g.add(recess);

      // Glass walls & sloped canopy roof
      const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 4.9), glassMat);
      sideGlassL.position.set(-1.55, 1.85, 0);
      g.add(sideGlassL);

      const sideGlassR = sideGlassL.clone();
      sideGlassR.position.x = 1.55;
      g.add(sideGlassR);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 5.6), glassMat);
      roof.position.set(0, 2.75, 0);
      roof.rotation.x = -0.06;
      roof.castShadow = true;
      g.add(roof);

      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.12, 5.65), frameMat);
      roofTrim.position.set(0, 2.66, 0);
      roofTrim.rotation.x = -0.06;
      g.add(roofTrim);

      // Pillars
      for (const sx of [-1.52, 1.52]) {
        for (const sz of [-2.4, 0, 2.4]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.65, 8), frameMat);
          p.position.set(sx, 1.32, sz);
          g.add(p);
        }
      }

      // Crisp Korean Gangnam Station Signboard on front & back
      const signTex = createSubwaySignTexture(ex.exitNum, ex.line);
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: '#ffffff',
        emissiveMap: signTex,
        emissiveIntensity: 0.35,
        roughness: 0.4,
      });
      this.nightEmissiveMaterials.push(signMat);

      const frontSign = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.95, 0.18), signMat);
      frontSign.position.set(0, 3.05, 2.55);
      g.add(frontSign);

      // Iconic Seoul green/red totem pole right next to entrance
      const lineColor = ex.line === '2호선' ? '#2db44c' : '#d62839';
      const totem = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 3.4, 0.22),
        new THREE.MeshStandardMaterial({ color: '#242b33', roughness: 0.4 })
      );
      totem.position.set(2.15, 1.7, 2.4);
      totem.castShadow = true;
      g.add(totem);

      const totemCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.65, 0.26),
        new THREE.MeshStandardMaterial({ color: lineColor, emissive: lineColor, emissiveIntensity: 0.35 })
      );
      totemCap.position.set(2.15, 3.15, 2.4);
      g.add(totemCap);

      this.root.add(g);

      // Register world-aligned collider (rotated by ±90deg -> width/depth swapped)
      const colW = Math.abs(Math.sin(ex.rotY)) > 0.5 ? 5.6 : 3.6;
      const colD = Math.abs(Math.sin(ex.rotY)) > 0.5 ? 3.6 : 5.6;
      this._addBoxCollider(ex.x, ex.z, colW, colD);
    }
  }

  _buildStores() {
    for (const store of STORES) {
      const g = new THREE.Group();
      g.position.set(store.buildingPos.x, WORLD.SIDEWALK_Y, store.buildingPos.z);

      let rotY = 0;
      if (store.facing === 'E') rotY = Math.PI / 2;
      else if (store.facing === 'W') rotY = -Math.PI / 2;
      else if (store.facing === 'N') rotY = Math.PI;
      g.rotation.y = rotY;

      const W = 7.4;
      const H = 5.4;
      const D = 6.2;

      // Cozy boutique building body
      const wallMat = new THREE.MeshStandardMaterial({ color: store.wallColor, roughness: 0.8 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), wallMat);
      body.position.y = H / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      // Accent roof parapet
      const trimMat = new THREE.MeshStandardMaterial({ color: store.accentColor, roughness: 0.65 });
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.45, D + 0.3), trimMat);
      parapet.position.y = H + 0.18;
      parapet.castShadow = true;
      g.add(parapet);

      // Warm glowing storefront windows
      const winMat = new THREE.MeshStandardMaterial({
        color: '#ffeac2',
        emissive: '#ffd588',
        emissiveIntensity: 0.35,
        roughness: 0.2,
      });
      this.nightEmissiveMaterials.push(winMat);

      const bigWin = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.2, 0.14), winMat);
      bigWin.position.set(-1.1, 1.55, D / 2 + 0.02);
      g.add(bigWin);

      // Entrance glass door
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.55, 0.16), trimMat);
      doorFrame.position.set(2.05, 1.28, D / 2 + 0.02);
      g.add(doorFrame);
      const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.25, 0.18), winMat);
      doorGlass.position.set(2.05, 1.25, D / 2 + 0.04);
      g.add(doorGlass);

      // Charming angled fabric awning
      const awningMat = new THREE.MeshStandardMaterial({ color: store.awningColor, roughness: 0.72 });
      const awning = new THREE.Mesh(new THREE.BoxGeometry(W + 0.15, 0.22, 1.65), awningMat);
      awning.position.set(0, 3.15, D / 2 + 0.75);
      awning.rotation.x = 0.28;
      awning.castShadow = true;
      g.add(awning);

      // Crisp Korean Storefront Signboard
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
        emissiveIntensity: 0.32,
        roughness: 0.4,
      });
      this.nightEmissiveMaterials.push(signMat);

      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.45, 0.26), signMat);
      signBoard.position.set(0, 4.45, D / 2 + 0.15);
      signBoard.castShadow = true;
      g.add(signBoard);

      // Cozy potted shrubs flanking entrance
      const potMat = new THREE.MeshStandardMaterial({ color: '#b56e4d', roughness: 0.85 });
      const leafMat = new THREE.MeshStandardMaterial({ color: '#5fa866', roughness: 0.8 });
      for (const px of [-3.1, 3.1]) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.45, 10), potMat);
        pot.position.set(px, 0.225, D / 2 + 0.55);
        g.add(pot);
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 1), leafMat);
        bush.position.set(px, 0.68, D / 2 + 0.55);
        bush.castShadow = true;
        g.add(bush);
      }

      this.root.add(g);

      // Collider aligned to world axes
      const colW = (store.facing === 'E' || store.facing === 'W') ? D + 0.3 : W + 0.3;
      const colD = (store.facing === 'E' || store.facing === 'W') ? W + 0.3 : D + 0.3;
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

      // Floating pickup beacon diamond (only prominent when active)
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
    ];

    const roofMat = new THREE.MeshStandardMaterial({ color: '#d7dce3', roughness: 0.75 });
    const facadeCache = new Map();

    for (const t of towerSpecs) {
      const key = `${t.tint}_${t.cols}_${t.rows}`;
      let mats = facadeCache.get(key);
      if (!mats) {
        const tex = createBuildingFacadeTextures(t.tint, t.cols, t.rows);
        const sideMat = new THREE.MeshStandardMaterial({
          map: tex.map,
          emissive: '#ffffff',
          emissiveMap: tex.emissiveMap,
          emissiveIntensity: 0.1,
          roughness: 0.32,
          metalness: 0.25,
        });
        this.nightEmissiveMaterials.push(sideMat);
        mats = [sideMat, sideMat, roofMat, roofMat, sideMat, sideMat];
        facadeCache.set(key, mats);
      }

      const bldg = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), mats);
      bldg.position.set(t.x, WORLD.SIDEWALK_Y + t.h / 2, t.z);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      this.root.add(bldg);

      // Rooftop mechanical crown / glowing sky-edge
      const crown = new THREE.Mesh(new THREE.BoxGeometry(t.w * 0.65, 2.2, t.d * 0.65), roofMat);
      crown.position.set(t.x, WORLD.SIDEWALK_Y + t.h + 1.1, t.z);
      this.root.add(crown);

      // Register collider for buildings inside/near playable bounds
      if (Math.abs(t.x) < WORLD.BOUND + 8 && Math.abs(t.z) < WORLD.BOUND + 8) {
        this._addBoxCollider(t.x, t.z, t.w + 0.3, t.d + 0.3);
      }

      // Iconic Gangnam LED Media Billboard facing the intersection!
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

        const bbMesh = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 5.2), bbMat);
        // Place on corner face looking toward (0,0)
        const dirX = -Math.sign(t.x);
        const dirZ = -Math.sign(t.z);
        bbMesh.position.set(
          t.x + dirX * (t.w / 2 + 0.15),
          WORLD.SIDEWALK_Y + 12.5,
          t.z + dirZ * (t.d / 2 - 2.0)
        );
        bbMesh.lookAt(0, WORLD.SIDEWALK_Y + 12.5, 0);
        this.root.add(bbMesh);
      }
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
    ];

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#785741', roughness: 0.9 });
    const planterMat = new THREE.MeshStandardMaterial({ color: '#9c9589', roughness: 0.85 });
    const ginkgoMat = new THREE.MeshStandardMaterial({ color: '#e8b944', roughness: 0.78 });
    const greenTreeMat = new THREE.MeshStandardMaterial({ color: '#5ea664', roughness: 0.8 });
    const cherryMat = new THREE.MeshStandardMaterial({ color: '#f7b7c8', roughness: 0.78 });

    treePositions.forEach((tp, idx) => {
      const g = new THREE.Group();
      g.position.set(tp.x, WORLD.SIDEWALK_Y, tp.z);

      const planter = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.25, 1.5), planterMat);
      planter.position.y = 0.125;
      planter.receiveShadow = true;
      g.add(planter);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 2.4, 8), trunkMat);
      trunk.position.y = 1.3;
      trunk.castShadow = true;
      g.add(trunk);

      const foliageMat =
        tp.type === 'cherry' ? cherryMat : idx % 3 === 0 ? ginkgoMat : greenTreeMat;

      const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 1), foliageMat);
      c1.position.set(0, 3.25, 0);
      c1.castShadow = true;
      g.add(c1);

      const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), foliageMat);
      c2.position.set(0.65, 2.75, 0.4);
      c2.castShadow = true;
      g.add(c2);

      const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 1), foliageMat);
      c3.position.set(-0.6, 2.85, -0.35);
      g.add(c3);

      this.root.add(g);
      this._addCircleCollider(tp.x, tp.z, 0.9);
    });

    // Cozy Street Lamps
    const lampCoords = [
      [-13.0, -17.5], [13.0, -17.5], [13.0, 17.5], [-13.0, 17.5],
      [-29.5, -9.2], [29.5, -9.2], [29.5, 9.2], [-29.5, 9.2],
    ];
    const poleMat = new THREE.MeshStandardMaterial({ color: '#37404c', metalness: 0.6, roughness: 0.4 });

    lampCoords.forEach(([lx, lz], i) => {
      const g = new THREE.Group();
      g.position.set(lx, WORLD.SIDEWALK_Y, lz);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.4, 8), poleMat);
      pole.position.y = 2.7;
      pole.castShadow = true;
      g.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), poleMat);
      arm.position.set(-Math.sign(lx) * 0.45, 5.25, 0);
      g.add(arm);

      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fff4d4',
        emissive: '#ffd584',
        emissiveIntensity: 0.3,
        roughness: 0.2,
      });
      this.lampBulbs.push(bulbMat);

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bulbMat);
      bulb.position.set(-Math.sign(lx) * 0.9, 5.12, 0);
      g.add(bulb);

      // Only add real point lights on 4 main corner lamps for smooth 60fps performance
      if (i < 4) {
        const pl = new THREE.PointLight('#ffcf7d', 0, 22, 1.5);
        pl.position.set(-Math.sign(lx) * 0.9, 4.9, 0);
        g.add(pl);
        this.lampLights.push(pl);
      }

      this.root.add(g);
      this._addCircleCollider(lx, lz, 0.26);
    });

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

    const skinMat = new THREE.MeshStandardMaterial({ color: '#ffd8be', roughness: 0.75 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#394252', roughness: 0.85 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.85 });

    // Legs
    const legGeo = new THREE.CapsuleGeometry(0.11, 0.36, 4, 8);
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.13, 0.34, 0);
    legL.castShadow = true;
    g.add(legL);

    const legR = legL.clone();
    legR.position.x = 0.13;
    g.add(legR);

    // Torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 6, 10), shirtMat);
    torso.position.y = 0.92;
    torso.castShadow = true;
    g.add(torso);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), skinMat);
    head.position.y = 1.48;
    head.castShadow = true;
    g.add(head);

    // Hair cap
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hairMat
    );
    hair.position.set(0, 1.52, -0.02);
    g.add(hair);

    // Arms with shoulder pivots for waving
    const armGeo = new THREE.CapsuleGeometry(0.085, 0.34, 4, 8);
    const armLPivot = new THREE.Group();
    armLPivot.position.set(-0.31, 1.12, 0);
    const armL = new THREE.Mesh(armGeo, shirtMat);
    armL.position.y = -0.18;
    armLPivot.add(armL);
    g.add(armLPivot);

    const armRPivot = new THREE.Group();
    armRPivot.position.set(0.31, 1.12, 0);
    const armR = new THREE.Mesh(armGeo, shirtMat);
    armR.position.y = -0.18;
    armRPivot.add(armR);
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

  _buildAmbientWalkers() {
    // Gentle strolling Seoul pedestrians along the wide sidewalks
    const routes = [
      { a: [-15.2, -19], b: [-15.2, -35], shirt: '#f0b27a', hair: '#2e2420' },
      { a: [15.2, -19], b: [15.2, -34], shirt: '#85c1e9', hair: '#1d1c22' },
      { a: [15.2, 19], b: [15.2, 34], shirt: '#a3e4d7', hair: '#382a23' },
      { a: [-15.2, 19], b: [-15.2, 35], shirt: '#d7bde2', hair: '#231f24' },
      { a: [-22, -10.2], b: [-39, -10.2], shirt: '#f5b7b1', hair: '#33251f' },
      { a: [22, 11.5], b: [38, 11.5], shirt: '#f9e79f', hair: '#212228' },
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
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = 1.0 + Math.random() * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 90;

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

  setActiveStore(storeId) {
    for (const [id, z] of this.storeZones.entries()) {
      z.active = id === storeId;
      z.beacon.visible = z.active;
      z.ringMat.opacity = z.active ? 0.85 : 0.22;
      z.discMat.opacity = z.active ? 0.26 : 0.07;
    }
  }

  setActiveCustomer(customerId) {
    for (const [id, c] of this.customerNPCs.entries()) {
      c.active = id === customerId;
      c.beacon.visible = c.active;
      c.ringMat.opacity = c.active ? 0.85 : 0.0;
      c.discMat.opacity = c.active ? 0.26 : 0.0;
    }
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
          x = (Math.random() - 0.5) * 86;
          z = (Math.random() - 0.5) * 86;
        }
        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
    }
  }
}
