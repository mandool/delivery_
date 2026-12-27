import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WORLD } from '../config/worldData.js';

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Procedural 3D miniature cargo models that drop right inside deliverybot2's open sliding lid bay!
 */
export function createCargoMesh(cargoType) {
  const g = new THREE.Group();

  if (cargoType === 'coffee') {
    // Kraft coffee carrier tray with 2 iced Americanos & green straws!
    const trayMat = new THREE.MeshStandardMaterial({ color: '#c49464', roughness: 0.85 });
    const cupMat = new THREE.MeshStandardMaterial({ color: '#e6d6c3', roughness: 0.35, transparent: true, opacity: 0.9 });
    const coffeeMat = new THREE.MeshStandardMaterial({ color: '#4a2c1d', roughness: 0.3 });
    const lidMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    const strawMat = new THREE.MeshStandardMaterial({ color: '#27c27d', roughness: 0.4 });

    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.52), trayMat);
    tray.position.y = 0.16;
    g.add(tray);

    for (const cx of [-0.24, 0.24]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.55, 12), coffeeMat);
      cup.position.set(cx, 0.44, 0);
      g.add(cup);

      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.145, 0.22, 12), cupMat);
      sleeve.position.set(cx, 0.45, 0);
      g.add(sleeve);

      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
      dome.position.set(cx, 0.71, 0);
      g.add(dome);

      const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 8), strawMat);
      straw.position.set(cx + 0.03, 0.88, 0);
      straw.rotation.z = -0.15;
      g.add(straw);
    }
  } else if (cargoType === 'foodbag') {
    // Warm Korean takeout kraft bag with handle & cute red label
    const bagMat = new THREE.MeshStandardMaterial({ color: '#d9a46c', roughness: 0.85 });
    const labelMat = new THREE.MeshStandardMaterial({ color: '#e85d4a', roughness: 0.5 });
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.76, 0.56), bagMat);
    bag.position.y = 0.38;
    g.add(bag);

    const fold = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.18), bagMat);
    fold.position.set(0, 0.8, 0);
    g.add(fold);

    const label = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.59), labelMat);
    label.position.set(0, 0.42, 0);
    g.add(label);
  } else if (cargoType === 'sushi') {
    // Sleek black & wood sushi bento box with salmon nigiri peeking through clear lid!
    const boxMat = new THREE.MeshStandardMaterial({ color: '#262930', roughness: 0.4 });
    const riceMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
    const salmonMat = new THREE.MeshStandardMaterial({ color: '#ff7b54', roughness: 0.35 });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#d4423b', roughness: 0.5 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 0.72), boxMat);
    base.position.y = 0.14;
    g.add(base);

    for (const sx of [-0.28, 0, 0.28]) {
      for (const sz of [-0.15, 0.15]) {
        const rice = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.18), riceMat);
        rice.position.set(sx, 0.32, sz);
        g.add(rice);
        const fish = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.22), salmonMat);
        fish.position.set(sx, 0.39, sz);
        g.add(fish);
      }
    }
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.76), bandMat);
    band.position.y = 0.16;
    g.add(band);
  } else if (cargoType === 'cake') {
    // Pastel bakery cake box with pink ribbon bow
    const boxMat = new THREE.MeshStandardMaterial({ color: '#fff8ef', roughness: 0.65 });
    const ribbonMat = new THREE.MeshStandardMaterial({ color: '#f27999', roughness: 0.45 });

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.62, 0.86), boxMat);
    box.position.y = 0.31;
    g.add(box);

    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.89, 0.64, 0.12), ribbonMat);
    r1.position.y = 0.32;
    g.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.64, 0.89), ribbonMat);
    r2.position.y = 0.32;
    g.add(r2);

    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.045, 8, 12), ribbonMat);
    bow.position.set(0, 0.68, 0);
    bow.rotation.x = Math.PI / 2;
    g.add(bow);
  } else {
    // Classic Seoul Parcel Courier Box with shipping label & tape
    const kraftMat = new THREE.MeshStandardMaterial({ color: '#c9935b', roughness: 0.85 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: '#ebd2a9', roughness: 0.55 });
    const stickerMat = new THREE.MeshStandardMaterial({ color: '#f7f9fc', roughness: 0.6 });

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.82), kraftMat);
    box.position.y = 0.34;
    g.add(box);

    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.7, 0.84), tapeMat);
    tape.position.y = 0.35;
    g.add(tape);

    const sticker = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.24), stickerMat);
    sticker.position.set(0.24, 0.69, 0.18);
    g.add(sticker);
  }

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
    }
  });
  return g;
}

export class DeliveryBot {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;

    this.root = new THREE.Group();
    this.root.position.set(-15.2, WORLD.SIDEWALK_Y, -18.5);
    this.root.rotation.y = Math.PI * 0.22; // Facing Gangnam-daero crossroad
    this.scene.add(this.root);

    this.tiltGroup = new THREE.Group();
    this.root.add(this.tiltGroup);

    // Scale tuned so deliverybot2.glb (~2.7 wide x 4.0 long x 2.6 tall) is ~1.03m wide x 1.52m long x 0.99m tall
    this.modelScale = 0.38;
    this.modelScaleGroup = new THREE.Group();
    this.modelScaleGroup.scale.setScalar(this.modelScale);
    this.tiltGroup.add(this.modelScaleGroup);

    // Physics & movement state
    this.radius = 0.68;
    this.velocity = new THREE.Vector3();
    this.speed = 0;
    this.heading = this.root.rotation.y;
    this.baseMaxSpeed = 11.2;
    this.boostMultiplier = 1.55;
    this.speedUpgradeBonus = 0;
    this.lidSpeedBonus = 0;

    // Energy (10 segments -> -1 per car hit -> 0 triggers GAME OVER)
    this.maxEnergy = 10;
    this.energy = 10;

    // Lid sliding state (0 = closed, 1 = slid fully backward like Image 2!)
    this.lidNode = null;
    this.lidClosedPos = new THREE.Vector3();
    this.lidOpenAmount = 0;
    this.lidTargetOpen = 0;
    this.manualLidToggle = false;
    this.isLocked = false; // Brief lock during automatic pickup/dropoff

    // Model parts
    this.modelScene = null;
    this.wheelPivots = [];
    this.eyeNode = null;
    this.eyeBaseScale = new THREE.Vector3(1, 1, 1);
    this.brightMaterial = null;

    // Cargo bay interior (up to 3 simultaneous items!) & Taxi passenger seat on top of lid
    this.cargoBayAnchor = new THREE.Group();
    this.bayLight = null;
    this.cargoMap = new Map(); // orderId -> { mesh, slotIndex }
    this.cargoAnim = null;
    this.passengerAnchor = new THREE.Group();
    this.passengerMesh = null;
    this.hammerAnim = null;
    this.waterParticles = [];

    // Expressive feedback states
    this.blinkTimer = 2.8;
    this.blinkProgress = 0;
    this.happyTimer = 0;
    this.bumpInvuln = 0;
    this.bumpVelocity = new THREE.Vector3();
    this.wobbleTimer = 0;
    this.squashVel = 0;
    this.squashY = 1.0;
    this.afterimageTimer = 0;

    // Subtle soft ground shadow + warm golden safety halo ring under robot (matching Image 1 & Image 3!)
    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.92, 28),
      new THREE.MeshBasicMaterial({
        color: '#121821',
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.022;
    this.root.add(contactShadow);

    const haloRing = new THREE.Mesh(
      new THREE.RingGeometry(1.08, 1.22, 36),
      new THREE.MeshBasicMaterial({
        color: '#ffe39f',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = 0.028;
    this.root.add(haloRing);

    // Thin rear safety beacon antenna with glowing red LED tip (Image 3 detail!)
    const antennaPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.016, 0.85, 6),
      new THREE.MeshStandardMaterial({ color: '#2b313a', metalness: 0.7, roughness: 0.3 })
    );
    antennaPole.position.set(0.32, 1.18, -0.58);
    this.tiltGroup.add(antennaPole);

    const antennaTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#ff4252', emissive: '#ff2e43', emissiveIntensity: 2.2 })
    );
    antennaTip.position.set(0.32, 1.62, -0.58);
    this.tiltGroup.add(antennaTip);
  }

  async loadModel(url = '/models/deliverybot2.glb') {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);

    this.modelScene = gltf.scene;
    // Exact measured offsets from deliverybot2.glb:
    // minY = -1.599 -> shift +1.599 so wheels rest precisely on y = 0
    // Z spans [-2.883, +1.121] -> centerZ = -0.881 -> shift +0.881 so body rotates around its true center!
    this.modelScene.position.set(0, 1.599, 0.881);
    this.modelScaleGroup.add(this.modelScene);
    this.root.updateMatrixWorld(true);

    // Enable shadows and tune materials for warm cozy lighting
    this.modelScene.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          if (m.name === 'bright') {
            this.brightMaterial = m;
            m.emissiveIntensity = 1.35;
          } else if (m.name === 'body') {
            m.roughness = 0.35;
            m.metalness = 0.08;
          } else if (m.name === 'top') {
            m.roughness = 0.38;
            m.metalness = 0.14;
          } else if (m.name === 'display_black') {
            m.roughness = 0.14;
            m.metalness = 0.25;
          }
        }
      }
    });

    // 1. Grab the sliding top lid node ('top')
    this.lidNode = this.modelScene.getObjectByName('top');
    if (this.lidNode) {
      this.lidClosedPos.copy(this.lidNode.position);
    }

    // 2. Grab the smiling eyes node ('Circle') and create 2 extra expressions:
    //    - 'wide' (Image 1: O O surprised/alert rings)
    //    - 'angry' (Image 2: > < fierce combat/accident eyes)
    this.eyeNode = this.modelScene.getObjectByName('Circle');
    this.eyeMode = 'smile'; // 'smile' | 'wide' | 'angry'
    this.eyeOverrideTimer = 0;
    if (this.eyeNode) {
      this.eyeBaseScale.copy(this.eyeNode.scale);
      this._buildExtraEyes();
    }

    // 3. Re-pivot front & rear wheel meshes ('Cylinder.002', 'Cylinder.004') around their exact axle centers
    for (const wheelName of ['Cylinder.002', 'Cylinder.004']) {
      const wheelObj = this.modelScene.getObjectByName(wheelName);
      if (wheelObj) {
        this.root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(wheelObj);
        const centerWorld = new THREE.Vector3();
        box.getCenter(centerWorld);
        const centerLocal = this.modelScene.worldToLocal(centerWorld.clone());

        const pivot = new THREE.Group();
        pivot.position.copy(centerLocal);
        this.modelScene.add(pivot);
        this.root.updateMatrixWorld(true);
        pivot.attach(wheelObj);
        this.wheelPivots.push(pivot);
      }
    }

    // 4. Neat interior cargo tray liner & cargo bay anchor inside the hollow interior of deliverybot2
    // Measured GLB bay floor is Y = -1.15, underside of closed lid is Y = +0.875.
    // Placing a sleek liner tray at Y = -0.42 lifts items into clean view while keeping tall straws below +0.875!
    const trayLiner = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 0.08, 3.15),
      new THREE.MeshStandardMaterial({ color: '#d6e3df', roughness: 0.65 })
    );
    trayLiner.position.set(0, -0.42, -0.88);
    trayLiner.receiveShadow = true;
    this.modelScene.add(trayLiner);

    // Dead-center in the open sliding hatch aperture (Z spans [-1.88, +0.99] when open -> midpoint -0.45)
    this.cargoBayAnchor.position.set(0, -0.38, -0.48);
    this.modelScene.add(this.cargoBayAnchor);

    // Warm interior cargo bay glow light (turns on softly when lid opens!)
    this.bayLight = new THREE.PointLight('#9affd4', 0, 4.5, 1.8);
    this.bayLight.position.set(0, 0.55, -0.48);
    this.modelScene.add(this.bayLight);

    // 5. Cute Taxi Passenger Mount right on TOP of deliverybot2's lid!
    this.passengerAnchor.position.set(0, 1.02, -0.68);
    this.modelScene.add(this.passengerAnchor);
  }

  /**
   * Opens or closes the top sliding lid (slides backward along -Z, matching reference Image 2!)
   */
  setLidOpen(open) {
    this.lidTargetOpen = open ? 1 : 0;
  }

  toggleManualLid() {
    if (this.isLocked) return false;
    this.manualLidToggle = !this.manualLidToggle;
    this.setLidOpen(this.manualLidToggle);
    return this.manualLidToggle;
  }

  /**
   * Slot offsets inside the hollow cargo bay for up to 3 simultaneous food/parcel items!
   */
  _getCargoSlotOffset(slotIndex) {
    const slots = [
      new THREE.Vector3(0, 0, 0.35),     // front center
      new THREE.Vector3(-0.34, 0, -0.48), // back left
      new THREE.Vector3(0.34, 0, -0.48),  // back right
    ];
    return slots[slotIndex % slots.length];
  }

  /**
   * Animates a 3D food/parcel item arcing smoothly into one of the 3 open bay slots!
   */
  startLoadCargo(orderId, cargoType, fromWorldPos, duration = 0.8, onComplete = null) {
    const usedSlots = new Set([...this.cargoMap.values()].map((c) => c.slotIndex));
    let slotIndex = 0;
    while (usedSlots.has(slotIndex) && slotIndex < 3) slotIndex++;

    const mesh = createCargoMesh(cargoType);
    mesh.scale.setScalar(this.modelScale * 0.72);
    this.scene.add(mesh);
    this.cargoMap.set(orderId, { mesh, slotIndex });

    const bayWorld = new THREE.Vector3();
    this.cargoBayAnchor.getWorldPosition(bayWorld);

    this.cargoAnim = {
      mode: 'loading',
      orderId,
      slotIndex,
      mesh,
      startPos: fromWorldPos.clone(),
      endPos: bayWorld,
      elapsed: 0,
      duration,
      onComplete,
    };
  }

  /**
   * Animates a specific carried 3D item lifting gracefully out toward its customer!
   */
  startUnloadCargo(orderId, toWorldPos, duration = 0.75, onComplete = null) {
    const entry = this.cargoMap.get(orderId);
    if (!entry) {
      onComplete?.();
      return;
    }

    this.root.updateMatrixWorld(true);
    const startWorld = new THREE.Vector3();
    entry.mesh.getWorldPosition(startWorld);
    this.scene.attach(entry.mesh);

    this.cargoAnim = {
      mode: 'unloading',
      orderId,
      mesh: entry.mesh,
      startPos: startWorld,
      endPos: toWorldPos.clone(),
      elapsed: 0,
      duration,
      onComplete,
    };
  }

  removeCargo(orderId) {
    const entry = this.cargoMap.get(orderId);
    if (entry) {
      entry.mesh.parent?.remove(entry.mesh);
      this.cargoMap.delete(orderId);
    }
  }

  clearCargo() {
    for (const entry of this.cargoMap.values()) {
      entry.mesh.parent?.remove(entry.mesh);
    }
    this.cargoMap.clear();
    this.cargoAnim = null;
  }

  mountPassenger(mesh) {
    this.dismountPassenger();
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);
    mesh.scale.setScalar(1.18);
    this.passengerAnchor.add(mesh);
    this.passengerMesh = mesh;
  }

  dismountPassenger() {
    if (this.passengerMesh) {
      this.passengerMesh.parent?.remove(this.passengerMesh);
      this.passengerMesh = null;
    }
  }

  _buildExtraEyes() {
    const eyeMat = this.brightMaterial || new THREE.MeshStandardMaterial({
      color: '#a8ffcf',
      emissive: '#36f59a',
      emissiveIntensity: 1.4,
    });

    // Expression 1: O O Wide Alert Rings (Image 1)
    this.wideEyeGroup = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(0.16, 0.045, 8, 20);
    for (const ex of [-0.32, 0.32]) {
      const r = new THREE.Mesh(ringGeo, eyeMat);
      r.position.set(ex, 0.31, 0.99);
      this.wideEyeGroup.add(r);
    }
    this.wideEyeGroup.visible = false;
    this.modelScene.add(this.wideEyeGroup);

    // Expression 2: Angry / Fierce Slanted Semi-Circle Eyes (Image 2)
    this.angryEyeGroup = new THREE.Group();
    const semiGeo = new THREE.CircleGeometry(0.18, 16, Math.PI, Math.PI);
    for (const [ex, rotZ] of [[-0.32, -0.36], [0.32, 0.36]]) {
      const s = new THREE.Mesh(semiGeo, eyeMat);
      s.position.set(ex, 0.31, 0.99);
      s.rotation.z = rotZ;
      this.angryEyeGroup.add(s);
    }
    this.angryEyeGroup.visible = false;
    this.modelScene.add(this.angryEyeGroup);
  }

  setEyeExpression(mode, duration = 0) {
    this.eyeMode = mode;
    if (duration > 0) this.eyeOverrideTimer = duration;
    if (this.eyeNode) this.eyeNode.visible = mode === 'smile';
    if (this.wideEyeGroup) this.wideEyeGroup.visible = mode === 'wide';
    if (this.angryEyeGroup) this.angryEyeGroup.visible = mode === 'angry';
  }

  triggerHappy() {
    this.happyTimer = 1.6;
  }

  /**
   * Opens the top lid/cage and swings a cute 3D Toy Squeaky Hammer (뿅망치) to bonk a thief!
   */
  triggerHammerBonk(onImpact = null) {
    if (this.hammerAnim) return;
    this.setLidOpen(true);

    const hammer = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 1.5, 8),
      new THREE.MeshStandardMaterial({ color: '#ffd43b', roughness: 0.4 })
    );
    handle.position.y = 0.75;
    hammer.add(handle);

    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.92, 14),
      new THREE.MeshStandardMaterial({ color: '#ff4757', roughness: 0.35 })
    );
    head.rotation.z = Math.PI / 2;
    head.position.y = 1.55;
    hammer.add(head);

    // Yellow squeaker caps on both ends of hammer head
    for (const sx of [-0.47, 0.47]) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12),
        new THREE.MeshStandardMaterial({ color: '#ffe066', roughness: 0.3 })
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.set(sx, 1.55, 0);
      hammer.add(cap);
    }

    hammer.position.set(0, 0.15, -0.45);
    this.modelScene.add(hammer);
    this.hammerAnim = { mesh: hammer, elapsed: 0, duration: 0.65, impacted: false, onImpact };
  }

  /**
   * Fires a pressurized 3D Water Cannon jet stream + mist droplets forward from the robot!
   */
  spawnWaterSpray() {
    const bp = this.root.position;
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);

    // High-pressure water cannon core jet
    const jetGeo = new THREE.CylinderGeometry(0.14, 0.06, 4.2, 8);
    jetGeo.rotateX(Math.PI / 2);
    const jetMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.88,
    });
    const jet = new THREE.Mesh(jetGeo, jetMat);
    jet.position.set(bp.x + fx * 2.8, bp.y + 0.68, bp.z + fz * 2.8);
    jet.rotation.y = this.heading;
    this.scene.add(jet);
    this.waterParticles.push({
      mesh: jet,
      mat: jetMat,
      vel: new THREE.Vector3(fx * 5.0, 0.3, fz * 5.0),
      life: 0,
      maxLife: 0.28,
    });

    // 22 high-velocity water cannon droplets
    const geo = new THREE.SphereGeometry(0.13, 6, 6);
    for (let i = 0; i < 22; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#38bdf8' : '#e0f2fe',
        transparent: true,
        opacity: 0.92,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(bp.x + fx * 0.95, bp.y + 0.68, bp.z + fz * 0.95);
      this.scene.add(m);
      const spread = (Math.random() - 0.5) * 0.26;
      const spd = 14.5 + Math.random() * 5.5;
      this.waterParticles.push({
        mesh: m,
        mat,
        vel: new THREE.Vector3(
          (fx + spread * fz) * spd,
          1.4 + Math.random() * 1.2,
          (fz - spread * fx) * spd
        ),
        life: 0,
        maxLife: 0.52 + Math.random() * 0.16,
      });
    }
  }

  applyCarBump(pushX, pushZ, damage = 1) {
    if (this.bumpInvuln > 0) return false;
    this.bumpInvuln = damage > 0 ? 1.6 : 0.45;
    this.wobbleTimer = damage > 0 ? 0.9 : 0.35;
    const knock = damage > 0 ? 9.0 + damage * 2.0 : 4.5;
    this.bumpVelocity.set(pushX * knock, 0, pushZ * knock);
    if (damage > 0) {
        this.squashY = 0.68;
        this.energy = Math.max(0, this.energy - damage);
      }
      return true;
    }

    reset() {
      this.clearCargo();
      this.dismountPassenger();
      this.energy = this.maxEnergy;
      this.isLocked = false;
      this.lidOpenAmount = 0;
      this.lidTargetOpen = 0;
      this.manualLidToggle = false;
      this.bumpInvuln = 0;
      this.bumpVelocity.set(0, 0, 0);
      this.velocity.set(0, 0, 0);
      this.root.position.set(-15.2, WORLD.SIDEWALK_Y, -18.5);
      this.heading = Math.PI * 0.22;
      this.root.rotation.y = this.heading;
    }

    getPosition() {
      return this.root.position;
    }

    update(dt, elapsed, inputDir, isBoosting) {
      this.bumpInvuln = Math.max(0, this.bumpInvuln - dt);
      this.happyTimer = Math.max(0, this.happyTimer - dt);
      this.wobbleTimer = Math.max(0, this.wobbleTimer - dt);

      // 1. Movement & Steering
      const maxSpeed =
        this.baseMaxSpeed *
        (1 + this.speedUpgradeBonus) *
        (isBoosting ? this.boostMultiplier : 1.0);

      const desiredVel = new THREE.Vector3();
      if (!this.isLocked && inputDir.lengthSq() > 0.001) {
        desiredVel.copy(inputDir).normalize().multiplyScalar(maxSpeed);
        // Close manual lid automatically if player drives fast? Keep player freedom, only auto-close on lock!
      }

      // Smooth cozy acceleration/braking
      const lerpRate = desiredVel.lengthSq() > 0.01 ? 8.5 : 10.5;
      this.velocity.lerp(desiredVel, 1 - Math.exp(-lerpRate * dt));

      // Add bump recovery impulse & decay it quickly
      const moveX = (this.velocity.x + this.bumpVelocity.x) * dt;
      const moveZ = (this.velocity.z + this.bumpVelocity.z) * dt;
      this.bumpVelocity.multiplyScalar(Math.exp(-7.5 * dt));

      const prevX = this.root.position.x;
      const prevZ = this.root.position.z;

      let nextX;
      let nextZ;
      let resolved;
      if (this.world.inUnderground) {
        nextX = THREE.MathUtils.clamp(prevX + moveX, -26.5, 26.5);
        nextZ = THREE.MathUtils.clamp(prevZ + moveZ, -6.2, 6.2);
        resolved = { x: nextX, z: nextZ };
      } else {
        nextX = THREE.MathUtils.clamp(prevX + moveX, WORLD.MIN_X, WORLD.MAX_X);
        nextZ = THREE.MathUtils.clamp(prevZ + moveZ, WORLD.MIN_Z, WORLD.MAX_Z);
        // Resolve smooth sliding collisions against buildings, subway exits, trees, benches
        resolved = this._resolveCollisions(nextX, nextZ);
      }
      this.root.position.x = resolved.x;
      this.root.position.z = resolved.z;

      // Smooth ground height (curb ramp between road & sidewalk)
      const targetY = this.world.getGroundY(resolved.x, resolved.z);
      this.root.position.y = THREE.MathUtils.lerp(
        this.root.position.y,
        targetY,
        1 - Math.exp(-16 * dt)
      );

      // Compute actual ground speed & smooth heading turn
      const actualDx = resolved.x - prevX;
      const actualDz = resolved.z - prevZ;
      const actualDist = Math.hypot(actualDx, actualDz);
      this.speed = actualDist / Math.max(dt, 0.0001);

      let turnDelta = 0;
      if (!this.isLocked && this.velocity.lengthSq() > 0.15) {
        const targetHeading = Math.atan2(this.velocity.x, this.velocity.z);
        let diff = targetHeading - this.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        turnDelta = diff;
        this.heading += diff * (1 - Math.exp(-11.5 * dt));
        this.root.rotation.y = this.heading;
      }

      // 2. Spin wheels accurately proportionally to distance traveled
      const wheelRadiusWorld = 0.458 * this.modelScale;
      const wheelDeltaAngle = actualDist / wheelRadiusWorld;
      for (const pivot of this.wheelPivots) {
        pivot.rotation.x += wheelDeltaAngle;
      }

      // 3. Cute body tilt, micro-suspension bounce, happy hop, and bump wobble
      const speedRatio = Math.min(this.speed / this.baseMaxSpeed, 1.4);
      const targetPitch = speedRatio * 0.045;
      const targetRoll = THREE.MathUtils.clamp(-turnDelta * 0.18, -0.14, 0.14);

      let wobbleRoll = 0;
      let bounceY = Math.sin(elapsed * 14) * 0.012 * speedRatio;
      if (this.wobbleTimer > 0) {
        wobbleRoll = Math.sin(elapsed * 26) * 0.2 * (this.wobbleTimer / 0.9);
        bounceY += Math.abs(Math.sin(elapsed * 14)) * 0.12 * (this.wobbleTimer / 0.9);
      } else if (this.happyTimer > 0) {
        bounceY += Math.abs(Math.sin(elapsed * 11)) * 0.16 * Math.min(1, this.happyTimer);
      }

      this.tiltGroup.rotation.x = THREE.MathUtils.lerp(this.tiltGroup.rotation.x, targetPitch, 1 - Math.exp(-10 * dt));
      this.tiltGroup.rotation.z = THREE.MathUtils.lerp(this.tiltGroup.rotation.z, targetRoll + wobbleRoll, 1 - Math.exp(-10 * dt));
      this.tiltGroup.position.y = bounceY;

      // Squash & Stretch spring recovery
      this.squashY = THREE.MathUtils.lerp(this.squashY, 1.0, 1 - Math.exp(-14 * dt));
      const xzScale = 1 / Math.sqrt(Math.max(0.5, this.squashY));
      this.tiltGroup.scale.set(xzScale, this.squashY, xzScale);

      // 4. Smooth Top Lid Sliding Animation (slides cleanly backward along -Z like Image 2!)
      const lidRate = 2.6 * (1 + this.lidSpeedBonus);
      if (this.lidOpenAmount < this.lidTargetOpen) {
        this.lidOpenAmount = Math.min(this.lidTargetOpen, this.lidOpenAmount + lidRate * dt);
      } else if (this.lidOpenAmount > this.lidTargetOpen) {
        this.lidOpenAmount = Math.max(this.lidTargetOpen, this.lidOpenAmount - lidRate * dt);
      }

      if (this.lidNode) {
        const eased = easeInOutCubic(this.lidOpenAmount);
        // Slide backward (-Z in GLB local coordinates) by 2.88 units so the front/center hollow bay opens cleanly!
        this.lidNode.position.z = this.lidClosedPos.z - eased * 2.88;
        // Micro vertical rail lift so the lid glides crisply above the body rim with zero z-fighting
        this.lidNode.position.y = this.lidClosedPos.y + Math.sin(eased * Math.PI) * 0.03 + eased * 0.016;
        // Move riding taxi passenger along with the sliding lid gently!
        if (this.passengerMesh) {
          this.passengerAnchor.position.z = -0.68 - eased * 2.88;
          this.passengerAnchor.position.y = 1.02 + Math.sin(eased * Math.PI) * 0.04;
        }
      }

      if (this.bayLight) {
        this.bayLight.intensity = this.lidOpenAmount * 2.4;
      }

      // 5. Update Cargo Drop-in / Lift-out Animation
      if (this.cargoAnim) {
        const a = this.cargoAnim;
        a.elapsed += dt;
        const t = Math.min(1, a.elapsed / a.duration);
        const et = easeOutCubic(t);

        // Keep bay world target synced if loading
        if (a.mode === 'loading') {
          this.cargoBayAnchor.getWorldPosition(a.endPos);
        }

        const arcH = 1.65;
        a.mesh.position.lerpVectors(a.startPos, a.endPos, et);
        a.mesh.position.y += Math.sin(t * Math.PI) * arcH;
        a.mesh.rotation.y = et * Math.PI * 2;

        if (a.mode === 'unloading') {
          const s = this.modelScale * 0.72 * (1 - t * 0.25);
          a.mesh.scale.setScalar(s);
        }

        if (t >= 1) {
          const cb = a.onComplete;
          if (a.mode === 'loading') {
            // Nest cargo cleanly into its assigned slot inside deliverybot2's hollow bay!
            this.cargoBayAnchor.add(a.mesh);
            a.mesh.position.copy(this._getCargoSlotOffset(a.slotIndex));
            a.mesh.rotation.set(0, 0, 0);
            a.mesh.scale.setScalar(0.72);
          } else {
            // Unloading complete -> remove this delivered item
            this.removeCargo(a.orderId);
          }
          this.cargoAnim = null;
          cb?.();
        }
      }

      // 6. Cute Eye Blink & Context-Aware Eye Expression ('smile' | 'wide' | 'angry')
      if (this.eyeOverrideTimer > 0) {
        this.eyeOverrideTimer -= dt;
        if (this.eyeOverrideTimer <= 0 && this.eyeMode !== 'smile') {
          this.setEyeExpression('smile');
        }
      } else if (this.bumpInvuln > 0.2) {
        if (this.eyeMode !== 'angry') this.setEyeExpression('angry');
      } else if (this.lidOpenAmount > 0.25 || isBoosting) {
        if (this.eyeMode !== 'wide') this.setEyeExpression('wide');
      } else if (this.eyeMode !== 'smile') {
        this.setEyeExpression('smile');
      }

      if (this.eyeNode && this.eyeNode.visible) {
        this.blinkTimer -= dt;
        if (this.blinkTimer <= 0) {
          this.blinkProgress += dt * 7.5;
          const squish = 1 - Math.sin(Math.min(1, this.blinkProgress) * Math.PI) * 0.82;
          // Circle node is rotated +90deg around X in GLB, so local Z is the vertical eye height!
          this.eyeNode.scale.set(this.eyeBaseScale.x, this.eyeBaseScale.y, this.eyeBaseScale.z * squish);
          if (this.blinkProgress >= 1) {
            this.blinkProgress = 0;
            this.blinkTimer = 3.2 + Math.random() * 2.6;
            this.eyeNode.scale.copy(this.eyeBaseScale);
          }
        }
      }

      if (this.brightMaterial) {
        const pulse = this.happyTimer > 0 ? 2.4 + Math.sin(elapsed * 14) * 0.6 : 1.35 + Math.sin(elapsed * 2.4) * 0.12;
        this.brightMaterial.emissiveIntensity = pulse;
      }

      // 7. Toy Hammer Bonk Animation (뿅망치!)
      if (this.hammerAnim) {
        const h = this.hammerAnim;
        h.elapsed += dt;
        const t = Math.min(1, h.elapsed / h.duration);
        // Swing forward (+X rotation) then retract
        const swing = t < 0.5 ? (t / 0.5) * 1.45 : (1 - (t - 0.5) / 0.5) * 1.45;
        h.mesh.rotation.x = swing;
        if (t >= 0.45 && !h.impacted) {
          h.impacted = true;
          h.onImpact?.();
        }
        if (t >= 1) {
          this.modelScene.remove(h.mesh);
          this.hammerAnim = null;
          if (!this.manualLidToggle && !this.isLocked) {
            this.setLidOpen(false);
          }
        }
      }

      // 8. Water Spray Particles
      for (let i = this.waterParticles.length - 1; i >= 0; i--) {
        const wp = this.waterParticles[i];
        wp.life += dt;
        wp.vel.y -= 9.5 * dt;
        wp.mesh.position.addScaledVector(wp.vel, dt);
        wp.mat.opacity = Math.max(0, 0.9 * (1 - wp.life / wp.maxLife));
        if (wp.life >= wp.maxLife) {
          this.scene.remove(wp.mesh);
          wp.mat.dispose();
          this.waterParticles.splice(i, 1);
        }
      }
    }

    _resolveCollisions(x, z) {
      let rx = x;
      let rz = z;
      const r = this.radius;

      // Two iterations for super clean corner sliding
      for (let iter = 0; iter < 2; iter++) {
        for (const col of this.world.colliders) {
          if (col.type === 'circle') {
            const dx = rx - col.x;
            const dz = rz - col.z;
            const distSq = dx * dx + dz * dz;
            const minD = r + col.r;
            if (distSq < minD * minD && distSq > 1e-6) {
              const dist = Math.sqrt(distSq);
              const push = minD - dist;
              rx += (dx / dist) * push;
              rz += (dz / dist) * push;
            }
          } else if (col.type === 'box') {
            const closestX = Math.max(col.minX, Math.min(rx, col.maxX));
            const closestZ = Math.max(col.minZ, Math.min(rz, col.maxZ));
            const dx = rx - closestX;
            const dz = rz - closestZ;
            const distSq = dx * dx + dz * dz;
            if (distSq < r * r) {
              if (distSq > 1e-6) {
                const dist = Math.sqrt(distSq);
                const push = r - dist;
                rx += (dx / dist) * push;
                rz += (dz / dist) * push;
              } else {
                // Inside box fallback: push out nearest face
                const dLeft = Math.abs(rx - col.minX);
                const dRight = Math.abs(col.maxX - rx);
                const dTop = Math.abs(rz - col.minZ);
                const dBottom = Math.abs(col.maxZ - rz);
                const m = Math.min(dLeft, dRight, dTop, dBottom);
                if (m === dLeft) rx = col.minX - r;
                else if (m === dRight) rx = col.maxX + r;
                else if (m === dTop) rz = col.minZ - r;
                else rz = col.maxZ + r;
              }
            }
          }
        }
      }

      return { x: rx, z: rz };
    }
  }
