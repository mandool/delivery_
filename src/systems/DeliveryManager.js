import * as THREE from 'three';
import { STORES, CUSTOMERS, UPGRADES, WORLD } from '../config/worldData.js';

export class DeliveryManager {
  constructor(scene, world, bot, traffic, sound, callbacks = {}) {
    this.scene = scene;
    this.world = world;
    this.bot = bot;
    this.traffic = traffic;
    this.sound = sound;
    this.callbacks = callbacks;

    this.points = 0;
    this.completedCount = 0;
    this.safeStreak = 0;
    this.orderIndex = 0;

    this.upgradeLevels = {
      wheels: 0,
      lidMotor: 0,
      smileLed: 0,
    };

    // Order state machine: 'TO_PICKUP' | 'LOADING' | 'TO_CUSTOMER' | 'UNLOADING'
    this.state = 'TO_PICKUP';
    this.currentOrder = null;
    this.hadBumpThisOrder = false;
    this.crossedGreenThisOrder = false;
    this.wasOnRoad = false;
    this.enteredOnGreen = false;

    // 3D floating direction arrow orbiting near robot
    this.guideGroup = new THREE.Group();
    this._buildDirectionArrow();
    this.scene.add(this.guideGroup);

    // 3D floating celebratory burst particles
    this.burstParticles = [];

    this._assignNextOrder(true);
  }

  _buildDirectionArrow() {
    const arrowMat = new THREE.MeshStandardMaterial({
      color: '#34f5a7',
      emissive: '#22d98e',
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    this.arrowMat = arrowMat;

    const shape = new THREE.Shape();
    shape.moveTo(0, 0.55);
    shape.lineTo(-0.36, -0.22);
    shape.lineTo(0, -0.05);
    shape.lineTo(0.36, -0.22);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 });
    geo.rotateX(Math.PI / 2);

    this.arrowMesh = new THREE.Mesh(geo, arrowMat);
    this.guideGroup.add(this.arrowMesh);
  }

  _assignNextOrder(isFirst = false) {
    let store;
    let customer;

    if (isFirst) {
      // First order: right nearby at 강남 브루 카페 (NW) -> across Gangnam-daero to 민수 at 11번 출구 광장 (NE)!
      // Immediately showcases sliding lid pickup + Gangnam 6-lane crosswalk + traffic lights!
      store = STORES.find((s) => s.id === 'cafe');
      customer = CUSTOMERS.find((c) => c.id === 'cust_ne_1');
    } else {
      const prevStoreId = this.currentOrder?.store.id;
      const storePool = STORES.filter((s) => s.id !== prevStoreId);
      store = storePool[Math.floor(Math.random() * storePool.length)];

      // Prefer a customer in a DIFFERENT quadrant so you enjoy crossing Gangnam-daero / Teheran-ro!
      const crossQuadrantCustomers = CUSTOMERS.filter((c) => c.quadrant !== store.quadrant);
      const pool = crossQuadrantCustomers.length > 0 ? crossQuadrantCustomers : CUSTOMERS;
      customer = pool[Math.floor(Math.random() * pool.length)];
    }

    const item = store.items[Math.floor(Math.random() * store.items.length)];
    this.orderIndex++;

    this.currentOrder = {
      id: this.orderIndex,
      store,
      customer,
      item,
    };

    this.state = 'TO_PICKUP';
    this.hadBumpThisOrder = false;
    this.crossedGreenThisOrder = false;

    this.world.setActiveStore(store.id);
    this.world.setActiveCustomer(null);
    this.arrowMat.color.set('#34f5a7');
    this.arrowMat.emissive.set('#22d98e');

    this.callbacks.onOrderChange?.(this.getOrderSnapshot());
  }

  getOrderSnapshot() {
    if (!this.currentOrder) return null;
    const target =
      this.state === 'TO_PICKUP' || this.state === 'LOADING'
        ? this.currentOrder.store.pickupPos
        : this.currentOrder.customer.pos;

    const bp = this.bot.getPosition();
    const dist = Math.hypot(target.x - bp.x, target.z - bp.z);

    return {
      state: this.state,
      store: this.currentOrder.store,
      customer: this.currentOrder.customer,
      item: this.currentOrder.item,
      targetPos: target,
      distance: dist,
      points: this.points,
      completedCount: this.completedCount,
      safeStreak: this.safeStreak,
    };
  }

  isCloseUpSequenceActive() {
    return this.state === 'LOADING' || this.state === 'UNLOADING';
  }

  notifyCarBump() {
    this.hadBumpThisOrder = true;
    this.safeStreak = 0;
  }

  buyUpgrade(upgradeId) {
    const def = UPGRADES.find((u) => u.id === upgradeId);
    if (!def) return false;
    const lvl = this.upgradeLevels[upgradeId] || 0;
    const cost = Math.round(def.cost * Math.pow(1.45, lvl));
    if (lvl >= def.maxLevel || this.points < cost) return false;

    this.points -= cost;
    this.upgradeLevels[upgradeId] = lvl + 1;

    // Apply buffs to DeliveryBot immediately
    this.bot.speedUpgradeBonus = this.upgradeLevels.wheels * 0.18;
    this.bot.lidSpeedBonus = this.upgradeLevels.lidMotor * 0.28;

    this.sound.playUpgrade();
    this.bot.triggerHappy();
    this.callbacks.onPointsChange?.(this.points, this.completedCount, this.safeStreak);
    return true;
  }

  getUpgradeCost(upgradeId) {
    const def = UPGRADES.find((u) => u.id === upgradeId);
    const lvl = this.upgradeLevels[upgradeId] || 0;
    return Math.round(def.cost * Math.pow(1.45, lvl));
  }

  _spawnCelebrationBurst(worldPos, colorHex = '#ff85a2') {
    const geo = new THREE.OctahedronGeometry(0.16, 0);
    const palette = [colorHex, '#ffd166', '#4ce8a5', '#ffffff'];

    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        transparent: true,
        opacity: 1,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(worldPos);
      m.position.y += 0.9;
      this.scene.add(m);

      const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 2.0 + Math.random() * 2.6;
      this.burstParticles.push({
        mesh: m,
        mat,
        vel: new THREE.Vector3(Math.cos(angle) * spd, 3.2 + Math.random() * 2.2, Math.sin(angle) * spd),
        life: 0,
        maxLife: 1.0 + Math.random() * 0.45,
      });
    }
  }

  _startPickupSequence() {
    this.state = 'LOADING';
    this.bot.isLocked = true;
    this.bot.manualLidToggle = false;
    this.bot.setLidOpen(true); // Slides top lid smoothly backward like Image 2!
    this.sound.playLidSlide(true);

    const store = this.currentOrder.store;
    this.callbacks.onStatusToast?.(`뚜껑을 열고 ${this.currentOrder.item.name}을(를) 싣는 중...`, 'mint');
    this.callbacks.onOrderChange?.(this.getOrderSnapshot());

    const speedFactor = 1 / (1 + this.bot.lidSpeedBonus);
    const openDelayMs = Math.round(480 * speedFactor);
    const dropDur = 0.78 * speedFactor;

    // Wait briefly so the player clearly sees the lid slide open before the 3D item arcs in!
    window.setTimeout(() => {
      const fromPos = new THREE.Vector3(
        store.buildingPos.x * 0.4 + store.pickupPos.x * 0.6,
        WORLD.SIDEWALK_Y + 1.5,
        store.buildingPos.z * 0.4 + store.pickupPos.z * 0.6
      );
      this.bot.startLoadCargo(store.cargoType, fromPos, dropDur, () => {
        this.sound.playPickup();
        this.bot.triggerHappy();
        this._spawnCelebrationBurst(this.bot.getPosition(), '#34f5a7');

        // Hold briefly with item nestled visibly inside open bay, then slide lid shut!
        window.setTimeout(() => {
          this.bot.setLidOpen(false);
          this.sound.playLidSlide(false);

          window.setTimeout(() => {
            this.bot.isLocked = false;
            this.state = 'TO_CUSTOMER';
            this.world.setActiveStore(null);
            this.world.setActiveCustomer(this.currentOrder.customer.id);
            this.arrowMat.color.set('#ff9b54');
            this.arrowMat.emissive.set('#ff7b29');

            this.callbacks.onStatusToast?.(
              `적재 완료! ${this.currentOrder.customer.name}님께 출발해요 🚦`,
              'amber'
            );
            this.callbacks.onOrderChange?.(this.getOrderSnapshot());
          }, Math.round(420 * speedFactor));
        }, Math.round(320 * speedFactor));
      });
    }, openDelayMs);
  }

  _startDropoffSequence() {
    this.state = 'UNLOADING';
    this.bot.isLocked = true;
    this.bot.manualLidToggle = false;
    this.bot.setLidOpen(true); // Slides top lid smoothly backward again so customer takes item!
    this.sound.playLidSlide(true);

    const cust = this.currentOrder.customer;
    this.callbacks.onStatusToast?.(`뚜껑을 열어 손님께 전달하는 중... ✨`, 'amber');
    this.callbacks.onOrderChange?.(this.getOrderSnapshot());

    const speedFactor = 1 / (1 + this.bot.lidSpeedBonus);
    const openDelayMs = Math.round(480 * speedFactor);
    const liftDur = 0.78 * speedFactor;

    window.setTimeout(() => {
      const toPos = new THREE.Vector3(cust.pos.x, WORLD.SIDEWALK_Y + 1.4, cust.pos.z);
      this.bot.startUnloadCargo(toPos, liftDur, () => {
        // Compute cozy reward + safe-crossing bonus + LED upgrade bonus
        const ledBonus = this.upgradeLevels.smileLed * 30;
        const safeBonus = !this.hadBumpThisOrder ? (this.crossedGreenThisOrder ? 50 : 25) : 0;
        const earned = this.currentOrder.item.reward + safeBonus + ledBonus;

        this.points += earned;
        this.completedCount++;
        if (!this.hadBumpThisOrder) this.safeStreak++;

        this.sound.playDeliverComplete();
        this.bot.triggerHappy();
        this.world.triggerCustomerHappy(cust.id);
        this._spawnCelebrationBurst(toPos, '#ff7fa3');

        const quote = cust.thanks[Math.floor(Math.random() * cust.thanks.length)];
        this.callbacks.onDeliveryComplete?.({
          customerName: cust.name,
          quote,
          earned,
          safeBonus,
          item: this.currentOrder.item,
        });
        this.callbacks.onPointsChange?.(this.points, this.completedCount, this.safeStreak);

        // Close lid gracefully, then receive next cozy order
        window.setTimeout(() => {
          this.bot.setLidOpen(false);
          this.sound.playLidSlide(false);

          window.setTimeout(() => {
            this.bot.isLocked = false;
            this._assignNextOrder(false);
          }, Math.round(520 * speedFactor));
        }, Math.round(350 * speedFactor));
      });
    }, openDelayMs);
  }

  update(dt, elapsed) {
    const bp = this.bot.getPosition();

    // Track safe green-light crosswalk completions
    const cwStatus = this.traffic.getRobotCrosswalkStatus(bp.x, bp.z);
    const onRoadNow = Math.abs(bp.x) < WORLD.NS_HALF_W || Math.abs(bp.z) < WORLD.EW_HALF_W;

    if (onRoadNow && !this.wasOnRoad) {
      this.enteredOnGreen = Boolean(cwStatus && cwStatus.walkState === 'green');
    } else if (!onRoadNow && this.wasOnRoad && this.enteredOnGreen && !this.hadBumpThisOrder) {
      this.crossedGreenThisOrder = true;
    }
    this.wasOnRoad = onRoadNow;

    // Check pickup / dropoff trigger zones
    if (this.currentOrder) {
      if (this.state === 'TO_PICKUP') {
        const p = this.currentOrder.store.pickupPos;
        const dist = Math.hypot(p.x - bp.x, p.z - bp.z);
        if (dist < 1.95 && !this.bot.isLocked) {
          this._startPickupSequence();
        }
      } else if (this.state === 'TO_CUSTOMER') {
        const c = this.currentOrder.customer.pos;
        const dist = Math.hypot(c.x - bp.x, c.z - bp.z);
        if (dist < 2.25 && !this.bot.isLocked) {
          this._startDropoffSequence();
        }
      }
    }

    // Update 3D floating direction arrow around robot pointing to active destination
    if (this.currentOrder && (this.state === 'TO_PICKUP' || this.state === 'TO_CUSTOMER')) {
      const target =
        this.state === 'TO_PICKUP'
          ? this.currentOrder.store.pickupPos
          : this.currentOrder.customer.pos;

      const dx = target.x - bp.x;
      const dz = target.z - bp.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 2.4) {
        this.guideGroup.visible = true;
        const angle = Math.atan2(dx, dz);
        const orbitR = 1.65;
        this.guideGroup.position.set(
          bp.x + Math.sin(angle) * orbitR,
          bp.y + 0.55 + Math.sin(elapsed * 4.2) * 0.08,
          bp.z + Math.cos(angle) * orbitR
        );
        this.guideGroup.rotation.y = angle;
      } else {
        this.guideGroup.visible = false;
      }
    } else {
      this.guideGroup.visible = false;
    }

    // Animate burst celebration particles
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.life += dt;
      p.vel.y -= 8.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += 5 * dt;
      p.mesh.rotation.y += 4 * dt;
      p.mat.opacity = Math.max(0, 1 - p.life / p.maxLife);
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.burstParticles.splice(i, 1);
      }
    }
  }
}
