import * as THREE from 'three';
import { STORES, CUSTOMERS, UPGRADES, WORLD } from '../config/worldData.js';

export const MAX_CARGO = 3;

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
    this.passengersDelivered = 0;
    this.safeStreak = 0;
    this.nextOrderId = 1;

    this.upgradeLevels = {
      wheels: 0,
      lidMotor: 0,
      smileLed: 0,
    };

    // Order flow:
    // 1. Incoming offer arrives (pendingOffer) -> player clicks 수락 (Accept) or 거절 (Decline)
    // 2. Accepted order sits in activeOrders with status: 'TO_PICKUP'
    // 3. Player drives to store -> lid slides open -> cargo loads -> status: 'TO_CUSTOMER' (timer starts!)
    // 4. Player drives to customer (or RIGHT INSIDE indoor building lobby!) -> lid slides open -> reward!
    this.activeOrders = [];
    this.pendingOffer = null;
    this.offerTimer = 2.0; // First incoming order arrives shortly after start!

    // Active following tourist NPC (walks behind robot instead of riding on top!)
    this.activePassenger = null; // { stand, npc, timeLeft, maxTime }
    this.pendingTaxiOffer = null;
    this.pickupCooldowns = new Map();
    this.busySequence = false;

    this.crossedGreenRecently = false;
    this.wasOnRoad = false;
    this.enteredOnGreen = false;

    // 3D floating direction arrow orbiting near robot
    this.guideGroup = new THREE.Group();
    this._buildDirectionArrow();
    this.scene.add(this.guideGroup);

    // 3D glowing guide path dots leading from robot straight to the active target (store/customer/taxi!)
    this.pathDots = [];
    this.pathDotMat = new THREE.MeshBasicMaterial({
      color: '#34f5a7',
      transparent: true,
      opacity: 0.78,
    });
    const dotGeo = new THREE.CircleGeometry(0.32, 12);
    dotGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(dotGeo, this.pathDotMat);
      m.visible = false;
      this.scene.add(m);
      this.pathDots.push(m);
    }

    // 3D yellow taxi destination ring
    this.taxiDestGroup = new THREE.Group();
    const tRing = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.2, 32),
      new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    tRing.rotation.x = -Math.PI / 2;
    this.taxiDestGroup.add(tRing);
    this.taxiDestBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.48, 0),
      new THREE.MeshStandardMaterial({ color: '#ffd43b', emissive: '#ffaa00', emissiveIntensity: 1.0 })
    );
    this.taxiDestBeacon.position.y = 2.6;
    this.taxiDestGroup.add(this.taxiDestBeacon);
    this.taxiDestGroup.visible = false;
    this.scene.add(this.taxiDestGroup);

    this.burstParticles = [];
    this._syncWorldBeacons();
  }

  _buildDirectionArrow() {
    this.arrowMat = new THREE.MeshStandardMaterial({
      color: '#34f5a7',
      emissive: '#22d98e',
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });

    const shape = new THREE.Shape();
    shape.moveTo(0, 0.55);
    shape.lineTo(-0.36, -0.22);
    shape.lineTo(0, -0.05);
    shape.lineTo(0.36, -0.22);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 });
    geo.rotateX(Math.PI / 2);

    this.arrowMesh = new THREE.Mesh(geo, this.arrowMat);
    this.guideGroup.add(this.arrowMesh);
  }

  reset() {
    this.points = 0;
    this.completedCount = 0;
    this.passengersDelivered = 0;
    this.safeStreak = 0;
    this.activeOrders = [];
    this.pendingOffer = null;
    this.pendingTaxiOffer = null;
    this.offerTimer = 1.5;
    if (this.activePassenger?.npc) {
      this.activePassenger.npc.group.parent?.remove(this.activePassenger.npc.group);
    }
    this.activePassenger = null;
    this.pickupCooldowns.clear();
    this.busySequence = false;
    this.taxiDestGroup.visible = false;

    this.world.resetTourists();
    this._syncWorldBeacons();
    this.callbacks.onOfferChange?.(null);
    this.callbacks.onTaxiOfferChange?.(null);
    this.callbacks.onPointsChange?.(this.points, this.completedCount, this.safeStreak);
    this.callbacks.onOrdersUpdate?.(this.getHudSnapshot());
  }

  _createIncomingOffer() {
    const bp = this.bot.getPosition();
    const busyStoreIds = new Set(this.activeOrders.map((o) => o.store.id));
    const busyCustIds = new Set(this.activeOrders.map((o) => o.customer.id));

    // Prefer nearby-ish stores for the very first order so player experiences pickup & lobby delivery fast!
    let storePool = STORES.filter((s) => !busyStoreIds.has(s.id));
    if (this.completedCount === 0 && this.activeOrders.length === 0) {
      const firstStore = STORES.find((s) => s.id === 'cafe');
      const firstCust = CUSTOMERS.find((c) => c.id === 'c_lobby_gn'); // First order goes RIGHT INSIDE 강남 스마트타워 로비!
      if (firstStore && firstCust) {
        const item = firstStore.items[0];
        this.pendingOffer = {
          id: this.nextOrderId++,
          store: firstStore,
          customer: firstCust,
          item,
          timeLimit: 110,
          ttl: 18.0,
        };
        this.sound.playPickup();
        this.callbacks.onOfferChange?.(this.pendingOffer);
        return;
      }
    }

    if (storePool.length === 0) storePool = STORES;
    // Slight preference for stores within 120m of robot
    const nearStores = storePool.filter(
      (s) => Math.hypot(s.pickupPos.x - bp.x, s.pickupPos.z - bp.z) < 120
    );
    const chosenStorePool = nearStores.length > 0 && Math.random() < 0.7 ? nearStores : storePool;
    const store = chosenStorePool[Math.floor(Math.random() * chosenStorePool.length)];

    let custPool = CUSTOMERS.filter((c) => !busyCustIds.has(c.id) && c.id !== store.id);
    // Boost chance of indoor building lobby orders so players enjoy driving inside lobbies!
    if (Math.random() < 0.45) {
      const indoorPool = custPool.filter((c) => c.indoor);
      if (indoorPool.length > 0) custPool = indoorPool;
    }
    if (custPool.length === 0) custPool = CUSTOMERS;
    const customer = custPool[Math.floor(Math.random() * custPool.length)];

    const item = store.items[Math.floor(Math.random() * store.items.length)];
    const dist = Math.hypot(customer.pos.x - store.pickupPos.x, customer.pos.z - store.pickupPos.z);
    const timeLimit = Math.round(Math.max(75, Math.min(155, 45 + dist * 0.5)));

    this.pendingOffer = {
      id: this.nextOrderId++,
      store,
      customer,
      item,
      timeLimit,
      ttl: 16.0,
    };
    this.sound.playPickup();
    this.callbacks.onOfferChange?.(this.pendingOffer);
  }

  acceptOffer() {
    if (!this.pendingOffer) return false;
    if (this.activeOrders.length >= MAX_CARGO) {
      this.callbacks.onStatusToast?.('적재함이 가득 찼어요! 먼저 배달을 완료해주세요.', 'warn');
      return false;
    }
    const offer = this.pendingOffer;
    this.pendingOffer = null;
    this.offerTimer = 6.5;

    const bp = this.bot.getPosition();
    const distToStore = Math.hypot(offer.store.pickupPos.x - bp.x, offer.store.pickupPos.z - bp.z);
    const pickupLimit = Math.round(Math.max(45, Math.min(100, 32 + distToStore * 0.45)));

    this.activeOrders.push({
      id: offer.id,
      status: 'TO_PICKUP',
      store: offer.store,
      customer: offer.customer,
      item: offer.item,
      pickupTimeLeft: pickupLimit,
      pickupMaxTime: pickupLimit,
      timeLeft: offer.timeLimit,
      maxTime: offer.timeLimit,
    });

    this.sound.playRobotBeep();
    this._syncWorldBeacons();
    this.callbacks.onOfferChange?.(null);
    this.callbacks.onOrdersUpdate?.(this.getHudSnapshot());
    this.callbacks.onStatusToast?.(
      `주문 수락! ${offer.store.name}에서 ${pickupLimit}초 안에 픽업해주세요.`,
      'mint'
    );
    return true;
  }

  declineOffer() {
    if (!this.pendingOffer) return;
    this.pendingOffer = null;
    this.offerTimer = 4.5;
    this.callbacks.onOfferChange?.(null);
  }

  _syncWorldBeacons() {
    const storeSet = new Set(
      this.activeOrders.filter((o) => o.status === 'TO_PICKUP').map((o) => o.store.id)
    );
    this.world.setActiveStores(storeSet);

    const custSet = new Set(
      this.activeOrders.filter((o) => o.status === 'TO_CUSTOMER').map((o) => o.customer.id)
    );
    this.world.setActiveCustomers(custSet);

    if (this.activePassenger) {
      this.taxiDestGroup.position.set(
        this.activePassenger.stand.destPos.x,
        WORLD.SIDEWALK_Y + 0.03,
        this.activePassenger.stand.destPos.z
      );
      this.taxiDestGroup.visible = true;
    } else {
      this.taxiDestGroup.visible = false;
    }
  }

  getHudSnapshot() {
    const bp = this.bot.getPosition();
    return {
      maxCargo: MAX_CARGO,
      orders: this.activeOrders.map((o) => {
        const target = o.status === 'TO_PICKUP' ? o.store.pickupPos : o.customer.pos;
        return {
          id: o.id,
          status: o.status,
          item: o.item,
          storeName: o.store.name,
          customerName: o.customer.name,
          indoor: Boolean(o.customer.indoor),
          station: o.status === 'TO_PICKUP' ? o.store.station : o.customer.station,
          timeLeft: o.status === 'TO_PICKUP' ? o.pickupTimeLeft : o.timeLeft,
          maxTime: o.status === 'TO_PICKUP' ? o.pickupMaxTime : o.maxTime,
          dist: Math.round(Math.hypot(target.x - bp.x, target.z - bp.z)),
        };
      }),
      passenger: this.activePassenger
        ? {
            name: this.activePassenger.stand.name,
            destStation: this.activePassenger.stand.destStation,
            timeLeft: this.activePassenger.timeLeft,
            maxTime: this.activePassenger.maxTime,
            dist: Math.round(
              Math.hypot(
                this.activePassenger.stand.destPos.x - bp.x,
                this.activePassenger.stand.destPos.z - bp.z
              )
            ),
          }
        : null,
      points: this.points,
      completedCount: this.completedCount,
      passengersDelivered: this.passengersDelivered,
      safeStreak: this.safeStreak,
    };
  }

  getNearestTarget() {
    const bp = this.bot.getPosition();
    const candidates = [];

    for (const o of this.activeOrders) {
      if (o.status === 'TO_CUSTOMER') {
        candidates.push({ type: 'customer', pos: o.customer.pos, urgency: o.timeLeft });
      } else {
        candidates.push({ type: 'pickup', pos: o.store.pickupPos, urgency: o.pickupTimeLeft });
      }
    }
    if (this.activePassenger) {
      candidates.push({
        type: 'taxi',
        pos: this.activePassenger.stand.destPos,
        urgency: this.activePassenger.timeLeft,
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.urgency - b.urgency);
    return candidates[0];
  }

  isCloseUpSequenceActive() {
    return this.busySequence;
  }

  notifyCarBump() {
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

  _startPickupForOrder(order) {
    this.busySequence = true;
    this.bot.isLocked = true;
    this.bot.manualLidToggle = false;
    this.bot.setLidOpen(true);
    this.sound.playLidSlide(true);

    const store = order.store;
    this.callbacks.onStatusToast?.(`뚜껑을 열고 ${order.item.name} 적재 중...`, 'mint');

    const speedFactor = 1 / (1 + this.bot.lidSpeedBonus);
    window.setTimeout(() => {
      const fromPos = new THREE.Vector3(
        store.buildingPos.x * 0.4 + store.pickupPos.x * 0.6,
        WORLD.SIDEWALK_Y + 1.5,
        store.buildingPos.z * 0.4 + store.pickupPos.z * 0.6
      );
      this.bot.startLoadCargo(order.id, store.cargoType, fromPos, 0.7 * speedFactor, () => {
        order.status = 'TO_CUSTOMER';
        this.sound.playPickup();
        this.bot.triggerHappy();
        this._spawnCelebrationBurst(this.bot.getPosition(), '#34f5a7');
        this._syncWorldBeacons();
        this.callbacks.onOrdersUpdate?.(this.getHudSnapshot());

        const placeLabel = order.customer.indoor ? '건물 로비 안으로 들어가' : '';
        window.setTimeout(() => {
          this.bot.setLidOpen(false);
          this.sound.playLidSlide(false);
          window.setTimeout(() => {
            this.bot.isLocked = false;
            this.busySequence = false;
            this.callbacks.onStatusToast?.(
              `적재 완료! ${placeLabel} ${order.customer.name}님께 출발해요 (${order.maxTime}초)`,
              'amber'
            );
          }, Math.round(350 * speedFactor));
        }, Math.round(240 * speedFactor));
      });
    }, Math.round(380 * speedFactor));
  }

  _startDropoffOrder(order) {
    this.busySequence = true;
    this.bot.isLocked = true;
    this.bot.manualLidToggle = false;
    this.bot.setLidOpen(true);
    this.sound.playLidSlide(true);

    const cust = order.customer;
    this.callbacks.onStatusToast?.(
      cust.indoor ? `🏢 로비 안 도착! 뚜껑을 열어 전달 중...` : `뚜껑을 열어 ${cust.name}님께 전달 중... ✨`,
      'amber'
    );

    const speedFactor = 1 / (1 + this.bot.lidSpeedBonus);
    window.setTimeout(() => {
      const toPos = new THREE.Vector3(cust.pos.x, WORLD.SIDEWALK_Y + 1.4, cust.pos.z);
      this.bot.startUnloadCargo(order.id, toPos, 0.7 * speedFactor, () => {
        const ledBonus = this.upgradeLevels.smileLed * 30;
        const timeBonus = Math.round(Math.max(0, order.timeLeft) * 0.6);
        const indoorBonus = cust.indoor ? 45 : 0;
        const earned = order.item.reward + timeBonus + indoorBonus + ledBonus;

        this.points += earned;
        this.completedCount++;
        this.safeStreak++;
        this.activeOrders = this.activeOrders.filter((o) => o.id !== order.id);

        this.sound.playDeliverComplete();
        this.bot.triggerHappy();
        this.world.triggerCustomerHappy(cust.id);
        this._spawnCelebrationBurst(toPos, '#ff7fa3');

        const quote = cust.thanks[Math.floor(Math.random() * cust.thanks.length)];
        this.callbacks.onDeliveryComplete?.({
          customerName: cust.name,
          quote,
          earned,
          safeBonus: cust.indoor ? indoorBonus : timeBonus,
          bonusLabel: cust.indoor ? '로비 배달 보너스' : '시간 보너스',
        });
        this.callbacks.onPointsChange?.(this.points, this.completedCount, this.safeStreak);
        this._syncWorldBeacons();
        this.callbacks.onOrdersUpdate?.(this.getHudSnapshot());

        window.setTimeout(() => {
          this.bot.setLidOpen(false);
          this.sound.playLidSlide(false);
          window.setTimeout(() => {
            this.bot.isLocked = false;
            this.busySequence = false;
          }, Math.round(350 * speedFactor));
        }, Math.round(240 * speedFactor));
      });
    }, Math.round(380 * speedFactor));
  }

  promptTaxiOffer(stand) {
    if (this.pendingTaxiOffer || this.activePassenger) return;
    const dist = Math.hypot(stand.destPos.x - stand.pos.x, stand.destPos.z - stand.pos.z);
    const maxTime = Math.round(Math.max(75, Math.min(160, 48 + dist * 0.48)));
    this.pendingTaxiOffer = {
      stand,
      dist: Math.round(dist),
      maxTime,
      ttl: 12.0,
    };
    this.sound.playRobotBeep();
    this.callbacks.onTaxiOfferChange?.(this.pendingTaxiOffer);
  }

  acceptTaxiOffer() {
    if (!this.pendingTaxiOffer || this.activePassenger) return false;
    const offer = this.pendingTaxiOffer;
    this.pendingTaxiOffer = null;
    this.callbacks.onTaxiOfferChange?.(null);
    this._pickupTaxiPassenger(offer.stand, offer.maxTime);
    return true;
  }

  declineTaxiOffer() {
    if (!this.pendingTaxiOffer) return;
    const standId = this.pendingTaxiOffer.stand.id;
    this.pendingTaxiOffer = null;
    // Brief cooldown so declining doesn't immediately re-popup while standing next to them
    this.pickupCooldowns.set(standId, 10.0);
    this.callbacks.onTaxiOfferChange?.(null);
    this.callbacks.onStatusToast?.('승객 탑승 요청을 거절했어요.', '');
  }

  _pickupTaxiPassenger(stand, customMaxTime = null) {
    const dist = Math.hypot(stand.destPos.x - stand.pos.x, stand.destPos.z - stand.pos.z);
    const maxTime = customMaxTime ?? Math.round(Math.max(75, Math.min(160, 48 + dist * 0.48)));

    const npc = this.world.createFollowingTourist(stand.shirtColor, stand.hairColor, stand.pos);
    this.world.consumeTouristStand(stand.id);
    this.pickupCooldowns.set(stand.id, 18.0);

    this.activePassenger = { stand, npc, timeLeft: maxTime, maxTime };
    this.sound.playPickup();
    this.bot.triggerHappy();
    this._spawnCelebrationBurst(this.bot.getPosition(), '#ffd43b');
    this._syncWorldBeacons();
    this.callbacks.onStatusToast?.(
      `${stand.flag} ${stand.name} 안내 시작! 천천히 따라오세요 → ${stand.destStation}`,
      'amber'
    );
    this.callbacks.onOrdersUpdate?.(this.getHudSnapshot());
  }

  _dropoffTaxiPassenger() {
    const p = this.activePassenger;
    if (!p) return;

    const timeBonus = Math.round(Math.max(0, p.timeLeft) * 0.7);
    const earned = p.stand.fare + timeBonus;
    this.points += earned;
    this.passengersDelivered++;
    this.safeStreak++;

    if (p.npc) {
      p.npc.group.parent?.remove(p.npc.group);
    }
    // Leave a happily waving arrived tourist at the 맛집 / street spot!
    this.world.spawnArrivedTouristCelebration?.(p.stand, p.stand.destPos);
    this._spawnCelebrationBurst(this.bot.getPosition(), '#ffd43b');
    this.sound.playDeliverComplete();
    this.bot.triggerHappy();

    this.callbacks.onDeliveryComplete?.({
      customerName: `${p.stand.flag} ${p.stand.name} · 안내 완료`,
      quote: `${p.stand.thanks}\n(${p.stand.thanksKo})`,
      earned,
      safeBonus: timeBonus,
      bonusLabel: '친절 안내 보너스',
    });
    this.callbacks.onPointsChange?.(this.points, this.completedCount, this.safeStreak);

    this.activePassenger = null;
    this._syncWorldBeacons();
    this.callbacks.onOrdersUpdate?.(this.getHudSnapshot());
  }

  update(dt, elapsed) {
    const bp = this.bot.getPosition();

    // 1. Incoming Order Offer Spawner
    if (this.pendingOffer) {
      this.pendingOffer.ttl -= dt;
      if (this.pendingOffer.ttl <= 0) {
        this.pendingOffer = null;
        this.offerTimer = 4.0;
        this.callbacks.onOfferChange?.(null);
      }
    } else if (this.activeOrders.length < MAX_CARGO) {
      this.offerTimer -= dt;
      if (this.offerTimer <= 0) {
        this._createIncomingOffer();
      }
    }

    // 1b. Pending Taxi Ride Offer TTL
    if (this.pendingTaxiOffer) {
      this.pendingTaxiOffer.ttl -= dt;
      const st = this.pendingTaxiOffer.stand;
      const distAway = Math.hypot(st.pos.x - bp.x, st.pos.z - bp.z);
      if (this.pendingTaxiOffer.ttl <= 0 || distAway > 7.5) {
        this.pendingTaxiOffer = null;
        this.pickupCooldowns.set(st.id, 6.0);
        this.callbacks.onTaxiOfferChange?.(null);
      }
    }

    // 2. Update pickup cooldowns
    let beaconDirty = false;
    for (const [key, val] of this.pickupCooldowns.entries()) {
      const next = val - dt;
      if (next <= 0) {
        this.pickupCooldowns.delete(key);
        beaconDirty = true;
      } else {
        this.pickupCooldowns.set(key, next);
      }
    }
    if (beaconDirty) this._syncWorldBeacons();

    // 3. Count down BOTH pickup timers (going to store) AND delivery timers (loaded in bay!)
    for (let i = this.activeOrders.length - 1; i >= 0; i--) {
      const o = this.activeOrders[i];
      if (o.status === 'TO_PICKUP') {
        o.pickupTimeLeft -= dt;
        if (o.pickupTimeLeft <= 0) {
          this.activeOrders.splice(i, 1);
          this.callbacks.onStatusToast?.(`앗! ${o.store.name} 픽업 시간이 초과되어 주문이 취소됐어요 😢`, 'warn');
          this._syncWorldBeacons();
        }
      } else if (o.status === 'TO_CUSTOMER') {
        o.timeLeft -= dt;
        if (o.timeLeft <= 0) {
          this.bot.removeCargo(o.id);
          this.activeOrders.splice(i, 1);
          this.callbacks.onStatusToast?.(`앗! ${o.item.name} 배달 시간이 지났어요 😢`, 'warn');
          this._syncWorldBeacons();
        }
      }
    }

    // 4. Update following Japanese tourist NPC walking smoothly behind robot + timer
    if (this.activePassenger) {
      const p = this.activePassenger;
      p.timeLeft -= dt;
      if (p.npc) {
        const tg = p.npc.group;
        const dx = bp.x - tg.position.x;
        const dz = bp.z - tg.position.z;
        const dist = Math.hypot(dx, dz);
        const keepDist = 2.35;
        if (dist > keepDist) {
          const followSpd = Math.min(16.0, Math.max(4.5, (dist - keepDist) * 4.5));
          const step = Math.min(dist - keepDist, followSpd * dt);
          tg.position.x += (dx / dist) * step;
          tg.position.z += (dz / dist) * step;
          tg.rotation.y = Math.atan2(dx, dz);
          const swing = Math.sin(elapsed * 9.5) * 0.55;
          p.npc.legL.rotation.x = swing;
          p.npc.legR.rotation.x = -swing;
          p.npc.armLPivot.rotation.x = -swing * 0.7;
          p.npc.armRPivot.rotation.x = swing * 0.7;
        } else {
          p.npc.legL.rotation.x *= 0.8;
          p.npc.legR.rotation.x *= 0.8;
          p.npc.armLPivot.rotation.x *= 0.8;
          p.npc.armRPivot.rotation.x *= 0.8;
        }
        tg.position.y = this.world.getGroundY(tg.position.x, tg.position.z);
      }

      if (p.timeLeft <= 0) {
        if (p.npc) p.npc.group.parent?.remove(p.npc.group);
        this.callbacks.onStatusToast?.(
          `${p.stand.name}님 안내 시간이 지나 다음 기회에 만나기로 했어요!`,
          'warn'
        );
        this.activePassenger = null;
        this._syncWorldBeacons();
      }
    }

    // 5. Trigger pickups & dropoffs if not mid-lid animation
    if (!this.busySequence && !this.bot.isLocked) {
      // Customer drop-offs (including INDOOR lobby drop-offs!)
      for (const o of this.activeOrders) {
        if (o.status !== 'TO_CUSTOMER') continue;
        const d = Math.hypot(o.customer.pos.x - bp.x, o.customer.pos.z - bp.z);
        if (d < 2.45) {
          this._startDropoffOrder(o);
          break;
        }
      }

      // Taxi passenger drop-off
      if (!this.busySequence && this.activePassenger) {
        const dest = this.activePassenger.stand.destPos;
        if (Math.hypot(dest.x - bp.x, dest.z - bp.z) < 2.6) {
          this._dropoffTaxiPassenger();
        }
      }

      // Accepted store pickups
      if (!this.busySequence) {
        for (const o of this.activeOrders) {
          if (o.status !== 'TO_PICKUP') continue;
          if (Math.hypot(o.store.pickupPos.x - bp.x, o.store.pickupPos.z - bp.z) < 2.2) {
            this._startPickupForOrder(o);
            break;
          }
        }
      }

      // Dynamic random tourist confirmation prompt (asks player whether to guide them to 맛집 or random street!)
      if (!this.busySequence && !this.activePassenger && !this.pendingTaxiOffer) {
        const stands = this.world.getActiveTouristStands();
        for (const stand of stands) {
          if ((this.pickupCooldowns.get(stand.id) || 0) > 0) continue;
          if (Math.hypot(stand.pos.x - bp.x, stand.pos.z - bp.z) < 2.8) {
            this.promptTaxiOffer(stand);
            break;
          }
        }
      }
    }

    // 6. Pulse taxi destination beacon
    if (this.taxiDestGroup.visible) {
      this.taxiDestBeacon.position.y = 2.6 + Math.sin(elapsed * 4.0) * 0.25;
      this.taxiDestBeacon.rotation.y = elapsed * 2.2;
    }

    // 7. Update 3D direction arrow AND glowing floor breadcrumb dots toward nearest target!
    const nearest = this.getNearestTarget();
    if (nearest) {
      const dx = nearest.pos.x - bp.x;
      const dz = nearest.pos.z - bp.z;
      const dist = Math.hypot(dx, dz);
      const colorHex =
        nearest.type === 'taxi'
          ? '#ffd43b'
          : nearest.type === 'customer'
            ? '#ff9b54'
            : '#34f5a7';
      const emissiveHex =
        nearest.type === 'taxi'
          ? '#ffaa00'
          : nearest.type === 'customer'
            ? '#ff7b29'
            : '#22d98e';

      if (dist > 2.6) {
        this.guideGroup.visible = true;
        const angle = Math.atan2(dx, dz);
        const orbitR = 1.65;
        this.guideGroup.position.set(
          bp.x + Math.sin(angle) * orbitR,
          bp.y + 0.55 + Math.sin(elapsed * 4.2) * 0.08,
          bp.z + Math.cos(angle) * orbitR
        );
        this.guideGroup.rotation.y = angle;
        this.arrowMat.color.set(colorHex);
        this.arrowMat.emissive.set(emissiveHex);

        // Glowing moving dots leading along the ground toward the store / customer / taxi dest!
        this.pathDotMat.color.set(colorHex);
        const maxShowDist = Math.min(dist - 1.5, 42);
        const step = 3.0;
        const flowOffset = (elapsed * 4.2) % step;
        for (let i = 0; i < this.pathDots.length; i++) {
          const d = 2.4 + i * step + flowOffset;
          if (d < maxShowDist) {
            const frac = d / dist;
            const px = bp.x + dx * frac;
            const pz = bp.z + dz * frac;
            this.pathDots[i].position.set(px, this.world.getGroundY(px, pz) + 0.055, pz);
            this.pathDots[i].visible = true;
          } else {
            this.pathDots[i].visible = false;
          }
        }
      } else {
        this.guideGroup.visible = false;
        this.pathDots.forEach((m) => (m.visible = false));
      }
    } else {
      this.guideGroup.visible = false;
      this.pathDots.forEach((m) => (m.visible = false));
    }

    // 8. Animate burst particles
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
