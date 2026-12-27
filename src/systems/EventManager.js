import * as THREE from 'three';
import { STORES, WORLD } from '../config/worldData.js';

export class EventManager {
  constructor(scene, world, bot, delivery, sound, callbacks = {}) {
    this.scene = scene;
    this.world = world;
    this.bot = bot;
    this.delivery = delivery;
    this.sound = sound;
    this.callbacks = callbacks;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    // Fire Extinguishers scattered randomly on sidewalks
    this.extinguishers = [];
    this.hasExtinguisher = false;

    // Active Building Fire (much less frequent!)
    this.activeFire = null; // { store, group, flames, smoke, hp, timer }
    this.fireCooldown = 45.0;

    // Active Thief Duel (10 HP -> bonk 10 times -> escort to Police Station!)
    this.activeThief = null; // { npc, hp, maxHp, hpFill, hitCooldown, captured, dirX, dirZ, turnTimer, timer }
    this.thiefCooldown = 9.0;

    this._spawnInitialExtinguishers();
  }

  reset() {
    this.hasExtinguisher = false;
    this.fireCooldown = 45.0;
    this.thiefCooldown = 9.0;

    if (this.activeFire) {
      this.root.remove(this.activeFire.group);
      this.activeFire = null;
    }
    if (this.activeThief) {
      this.root.remove(this.activeThief.npc.group);
      this.activeThief = null;
    }
    for (const ex of this.extinguishers) {
      this.root.remove(ex.group);
    }
    this.extinguishers = [];
    this._spawnInitialExtinguishers();
    this.callbacks.onStateChange?.(this.getHudState());
  }

  getHudState() {
    return {
      hasExtinguisher: this.hasExtinguisher,
      fireStoreName: this.activeFire ? this.activeFire.store.name : null,
      thiefActive: Boolean(this.activeThief),
    };
  }

  _createExtinguisherMesh() {
    const g = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.62, 12),
      new THREE.MeshStandardMaterial({ color: '#e63946', roughness: 0.35, metalness: 0.25 })
    );
    body.position.y = 0.36;
    body.castShadow = true;
    g.add(body);

    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.07, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: '#1d2229', metalness: 0.6 })
    );
    nozzle.position.y = 0.72;
    g.add(nozzle);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.98, 24),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    g.add(ring);

    return g;
  }

  _spawnExtinguisher() {
    const pos = this.world.findRandomSidewalkSpot();
    const group = this._createExtinguisherMesh();
    group.position.set(pos.x, WORLD.SIDEWALK_Y, pos.z);
    this.root.add(group);
    this.extinguishers.push({ group, pos });
  }

  _spawnInitialExtinguishers() {
    for (let i = 0; i < 4; i++) {
      this._spawnExtinguisher();
    }
  }

  _spawnThief() {
    const pos = this.world.findRandomSidewalkSpot({ minDistFrom: this.bot.getPosition(), minDist: 28 });
    const npc = this.world._createStylizedPerson('#1e2229', '#14161a');

    // Bandit eye mask + stolen loot sack on back
    const mask = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.08, 0.28),
      new THREE.MeshStandardMaterial({ color: '#0f1115', roughness: 0.8 })
    );
    mask.position.set(0, 1.58, 0.04);
    npc.group.add(mask);

    const sack = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ color: '#d4b483', roughness: 0.85 })
    );
    sack.position.set(0, 1.08, -0.22);
    sack.castShadow = true;
    npc.group.add(sack);

    // Pulsing purple alert ring under thief
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.15, 24),
      new THREE.MeshBasicMaterial({ color: '#a855f7', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    npc.group.add(ring);

    // 3D Floating Thief HP Bar (10 / 10)
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.16),
      new THREE.MeshBasicMaterial({ color: '#1e293b', side: THREE.DoubleSide })
    );
    hpBg.position.set(0, 2.15, 0);
    npc.group.add(hpBg);

    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.02, 0.1),
      new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide })
    );
    hpFill.position.set(0, 2.15, 0.01);
    npc.group.add(hpFill);

    npc.group.position.set(pos.x, WORLD.SIDEWALK_Y, pos.z);
    this.root.add(npc.group);

    const ang = Math.random() * Math.PI * 2;
    this.activeThief = {
      npc,
      hp: 10,
      maxHp: 10,
      hpFill,
      hitCooldown: 0,
      attackCooldown: 1.5,
      captured: false,
      dirX: Math.cos(ang),
      dirZ: Math.sin(ang),
      turnTimer: 2.5,
      timer: 95.0,
    };

    this.sound.playSoftHorn();
    this.callbacks.onStatusToast?.('🚨 도둑 출현! 뿅망치로 10번 때려 잡은 뒤 🚓파출소에 인계하세요!', 'warn');
    this.callbacks.onStateChange?.(this.getHudState());
  }

  _spawnBuildingFire() {
    const store = STORES[Math.floor(Math.random() * STORES.length)];
    const g = new THREE.Group();
    g.position.set(store.buildingPos.x, WORLD.SIDEWALK_Y, store.buildingPos.z);

    const flames = [];
    const flameColors = ['#ff4d2e', '#ff8c24', '#ffd13b'];
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(
        new THREE.ConeGeometry(0.65 + (i % 2) * 0.25, 2.2 + (i % 3) * 0.5, 7),
        new THREE.MeshBasicMaterial({ color: flameColors[i % flameColors.length], transparent: true, opacity: 0.88 })
      );
      f.position.set(((i % 3) - 1) * 1.4, 4.2 + (i % 2) * 0.6, ((i % 2) - 0.5) * 1.2);
      g.add(f);
      flames.push(f);
    }

    const smoke = [];
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(
        new THREE.SphereGeometry(0.85, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#3b3e42', transparent: true, opacity: 0.55 })
      );
      s.position.set((i - 1.5) * 0.8, 6.2 + i * 0.9, 0);
      g.add(s);
      smoke.push(s);
    }

    this.root.add(g);
    this.activeFire = { store, group: g, flames, smoke, hp: 3, timer: 65.0 };

    this.sound.playSoftHorn();
    this.callbacks.onStatusToast?.(`🔥 ${store.name} 화재 발생! 🧯소화기를 챙겨 Space키로 불을 끄세요! (+250★)`, 'warn');
    this.callbacks.onStateChange?.(this.getHudState());
  }

  /**
   * Triggered when player presses G (or clicks 물뿌리기 button) to spray water!
   */
  sprayWater() {
    if (!this.hasExtinguisher) {
      this.callbacks.onStatusToast?.('먼저 하늘색 원의 🧯 소화기를 주워주세요!', 'warn');
      return false;
    }
    this.bot.spawnWaterSpray();
    this.sound.playLidSlide(false);

    if (this.activeFire) {
      const f = this.activeFire;
      const bp = this.bot.getPosition();
      const dPickup = Math.hypot(f.store.pickupPos.x - bp.x, f.store.pickupPos.z - bp.z);
      const dBldg = Math.hypot(f.store.buildingPos.x - bp.x, f.store.buildingPos.z - bp.z);
      if (dPickup < 7.5 || dBldg < 9.5) {
        f.hp -= 1;
        f.flames.forEach((fl) => fl.scale.multiplyScalar(0.72));
        if (f.hp <= 0) {
          this.root.remove(f.group);
          this.activeFire = null;
          this.hasExtinguisher = false;
          this.fireCooldown = 65.0;
          this.delivery.points += 250;
          this.sound.playDeliverComplete();
          this.bot.triggerHappy();
          this.delivery._spawnCelebrationBurst(bp, '#38bdf8');
          this.callbacks.onPointsChange?.(this.delivery.points, this.delivery.completedCount, this.delivery.safeStreak);
          this.callbacks.onStatusToast?.('🚒 물대포로 화재 진압 완료! +250 ★', 'mint');
          this.callbacks.onStateChange?.(this.getHudState());
        } else {
          this.callbacks.onStatusToast?.(`💦 물 뿌리는 중! (${3 - f.hp}/3)`, 'mint');
        }
      }
    }
    return true;
  }

  update(dt, elapsed) {
    const bp = this.bot.getPosition();

    // 1. Extinguisher pickup check
    for (let i = this.extinguishers.length - 1; i >= 0; i--) {
      const ex = this.extinguishers[i];
      ex.group.rotation.y = elapsed * 2.0;
      if (!this.hasExtinguisher && Math.hypot(ex.pos.x - bp.x, ex.pos.z - bp.z) < 1.85) {
        this.hasExtinguisher = true;
        this.root.remove(ex.group);
        this.extinguishers.splice(i, 1);
        this._spawnExtinguisher(); // Keep 4 extinguishers available on the map!
        this.sound.playPickup();
        this.callbacks.onStatusToast?.('🧯 소화기를 획득했어요! 불난 건물에 다가가면 진압합니다!', 'mint');
        this.callbacks.onStateChange?.(this.getHudState());
        break;
      }
    }

    // 2. Thief duel (10 hits!) & escort to Police Station
    if (!this.activeThief) {
      this.thiefCooldown -= dt;
      if (this.thiefCooldown <= 0) {
        this._spawnThief();
      }
    } else {
      const t = this.activeThief;
      t.timer -= dt;
      t.hitCooldown = Math.max(0, t.hitCooldown - dt);
      t.attackCooldown = Math.max(0, (t.attackCooldown || 0) - dt);
      t.turnTimer -= dt;

      const tg = t.npc.group;
      const dx = tg.position.x - bp.x;
      const dz = tg.position.z - bp.z;
      const dist = Math.hypot(dx, dz);

      if (t.captured) {
        // Captured thief follows behind robot to the Police Station!
        const keepDist = 2.2;
        if (dist > keepDist) {
          const fSpd = Math.min(16, Math.max(5, (dist - keepDist) * 4.5));
          const step = Math.min(dist - keepDist, fSpd * dt);
          tg.position.x -= (dx / dist) * step;
          tg.position.z -= (dz / dist) * step;
          tg.rotation.y = Math.atan2(-dx, -dz);
          const swing = Math.sin(elapsed * 9) * 0.45;
          t.npc.legL.rotation.x = swing;
          t.npc.legR.rotation.x = -swing;
        }
        tg.position.y = this.world.getGroundY(tg.position.x, tg.position.z);

        const pol = this.world.policeDropPos;
        if (pol && Math.hypot(pol.x - bp.x, pol.z - bp.z) < 3.4) {
          this.root.remove(tg);
          this.activeThief = null;
          this.thiefCooldown = 28.0;
          this.delivery.points += 350;
          this.sound.playDeliverComplete();
          this.bot.triggerHappy();
          this.delivery._spawnCelebrationBurst(bp, '#3b82f6');
          this.callbacks.onPointsChange?.(this.delivery.points, this.delivery.completedCount, this.delivery.safeStreak);
          this.callbacks.onStatusToast?.('🚓 강남 파출소에 도둑 인계 완료! +350 ★', 'mint');
          this.callbacks.onStateChange?.(this.getHudState());
        }
      } else if (dist < 3.1 && t.hitCooldown <= 0) {
        t.hitCooldown = 0.72;
        this.sound.playLidSlide(true);
        this.bot.triggerHammerBonk(() => {
          if (this.activeThief !== t || t.captured) return;
          t.hp = Math.max(0, t.hp - 1);
          const ratio = t.hp / t.maxHp;
          t.hpFill.scale.x = Math.max(0.01, ratio);
          t.hpFill.position.x = -(1 - ratio) * 0.51;
          this.sound.playBump();
          if (t.hp <= 0) {
            t.captured = true;
            t.hpFill.material.color.set('#3b82f6');
            this.callbacks.onStatusToast?.('🔨 도둑 제압 완료! 🚓 강남 파출소로 연행하세요! (+350★)', 'mint');
          } else {
            this.callbacks.onStatusToast?.(`🔨 뿅망치 명중! 도둑 체력 ${t.hp}/${t.maxHp}`, 'amber');
          }
        });
      } else if (!t.captured && dist < 2.6 && t.attackCooldown <= 0) {
        // Thief counter-attacks the robot (-1 energy)!
        t.attackCooldown = 1.9;
        const pushX = (bp.x - tg.position.x) / Math.max(dist, 0.1);
        const pushZ = (bp.z - tg.position.z) / Math.max(dist, 0.1);
        if (this.bot.applyCarBump(pushX, pushZ)) {
          this.sound.playBump();
          this.callbacks.onThiefHit?.();
        }
      } else if (t.timer <= 0) {
        this.root.remove(tg);
        this.activeThief = null;
        this.thiefCooldown = 18.0;
        this.callbacks.onStateChange?.(this.getHudState());
      } else {
        const isFleeing = dist < 16.0;
        if (isFleeing) {
          t.dirX = dx / Math.max(dist, 0.1);
          t.dirZ = dz / Math.max(dist, 0.1);
        } else if (t.turnTimer <= 0) {
          const ang = Math.random() * Math.PI * 2;
          t.dirX = Math.cos(ang);
          t.dirZ = Math.sin(ang);
          t.turnTimer = 2.5 + Math.random() * 2.0;
        }
        const spd = isFleeing ? 7.2 : 2.8;
        const nx = THREE.MathUtils.clamp(tg.position.x + t.dirX * spd * dt, WORLD.MIN_X + 4, WORLD.MAX_X - 4);
        const nz = THREE.MathUtils.clamp(tg.position.z + t.dirZ * spd * dt, WORLD.MIN_Z + 4, WORLD.MAX_Z - 4);
        if (nx === WORLD.MIN_X + 4 || nx === WORLD.MAX_X - 4) t.dirX *= -1;
        if (nz === WORLD.MIN_Z + 4 || nz === WORLD.MAX_Z - 4) t.dirZ *= -1;
        tg.position.set(nx, this.world.getGroundY(nx, nz), nz);
        tg.rotation.y = Math.atan2(t.dirX, t.dirZ);

        const swing = Math.sin(elapsed * 13) * 0.65;
        t.npc.legL.rotation.x = swing;
        t.npc.legR.rotation.x = -swing;
        t.npc.armLPivot.rotation.x = -swing * 0.8;
        t.npc.armRPivot.rotation.x = swing * 0.8;
      }
    }

    // 3. Building Fire spawn & firefighting logic
    if (!this.activeFire) {
      this.fireCooldown -= dt;
      if (this.fireCooldown <= 0) {
        this._spawnBuildingFire();
      }
    } else {
      const f = this.activeFire;
      f.timer -= dt;

      // Animate flickering flames & rising smoke
      f.flames.forEach((fl, idx) => {
        fl.scale.y = 0.8 + Math.sin(elapsed * 14 + idx * 1.7) * 0.35;
        fl.rotation.y = elapsed * 3 + idx;
      });
      f.smoke.forEach((sm, idx) => {
        sm.position.y = 6.0 + ((elapsed * 1.6 + idx * 1.1) % 3.5);
        sm.scale.setScalar(0.8 + ((elapsed + idx) % 1.2) * 0.4);
      });

      if (f.timer <= 0) {
        this.root.remove(f.group);
        this.activeFire = null;
        this.fireCooldown = 24.0;
        this.callbacks.onStateChange?.(this.getHudState());
      }
    }
    // 4. Robot A/S Center Energy Recharge Pad
    const asPad = this.world.asPadPos;
    if (asPad && this.bot.energy < this.bot.maxEnergy && Math.hypot(asPad.x - bp.x, asPad.z - bp.z) < 2.3) {
      this.bot.energy = this.bot.maxEnergy;
      this.sound.playUpgrade();
      this.bot.triggerHappy();
      this.delivery._spawnCelebrationBurst(bp, '#22c55e');
      this.callbacks.onEnergyChange?.();
      this.callbacks.onStatusToast?.('🔧 로봇 A/S 센터에서 에너지를 10/10 완전 충전했어요! ⚡', 'mint');
    }
  }
}
