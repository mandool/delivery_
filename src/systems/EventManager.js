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

    // Construction Cargo Towing (Bricks & Lumber -> drag to Construction Site)
    this.cargoItems = [];
    this.towedCargo = null;
    this.cargoRope = null;
    this.cargoNavArrow = null;
    this.cargoSiteBeacon = null;

    this._spawnInitialExtinguishers();
    this._spawnInitialCargo();
    this._relocateConstructionSite();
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
      windupTimer: 0,
      captured: false,
      jailMesh: null,
      tetherLine: null,
      knockVel: new THREE.Vector3(),
      squashY: 1.0,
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
        // Captured thief inside 3D Jail Cage towed by a glowing rope behind the robot!
        const keepDist = 2.6;
        if (dist > keepDist) {
          const fSpd = Math.min(16, Math.max(5, (dist - keepDist) * 4.8));
          const step = Math.min(dist - keepDist, fSpd * dt);
          tg.position.x -= (dx / dist) * step;
          tg.position.z -= (dz / dist) * step;
          tg.rotation.y = Math.atan2(-dx, -dz);
        }
        tg.position.y = this.world.getGroundY(tg.position.x, tg.position.z);

        // Update rope tether connecting robot to jail cage
        if (t.tetherLine) {
          const posAttr = t.tetherLine.geometry.attributes.position;
          posAttr.setXYZ(0, bp.x, bp.y + 0.45, bp.z);
          posAttr.setXYZ(1, tg.position.x, tg.position.y + 0.55, tg.position.z);
          posAttr.needsUpdate = true;
        }

        const pol = this.world.policeDropPos;
        if (pol && Math.hypot(pol.x - bp.x, pol.z - bp.z) < 3.6) {
          if (t.tetherLine) this.root.remove(t.tetherLine);
          this.root.remove(tg);
          this.activeThief = null;
          this.thiefCooldown = 28.0;
          this.delivery.points += 350;
          this.sound.playDeliverComplete();
          this.bot.triggerHappy();
          this.delivery._spawnCelebrationBurst(bp, '#3b82f6');
          this.callbacks.onPointsChange?.(this.delivery.points, this.delivery.completedCount, this.delivery.safeStreak);
          this.callbacks.onStatusToast?.('🚓 강남 파출소에 감옥째 도둑 인계 완료! +350 ★', 'mint');
          this.callbacks.onStateChange?.(this.getHudState());
        }
      } else if (t.windupTimer > 0) {
        // 0.5s Windup Telegraph Motion before Thief strikes!
        t.windupTimer -= dt;
        t.npc.armLPivot.rotation.z = 2.6;
        t.npc.armRPivot.rotation.z = -2.6;
        tg.rotation.y = Math.atan2(-dx, -dz);
        if (t.windupTimer <= 0) {
          t.npc.armLPivot.rotation.z = 0;
          t.npc.armRPivot.rotation.z = 0;
          t.attackCooldown = 1.9;
          if (dist < 3.3) {
            const pushX = (bp.x - tg.position.x) / Math.max(dist, 0.1);
            const pushZ = (bp.z - tg.position.z) / Math.max(dist, 0.1);
            if (this.bot.applyCarBump(pushX, pushZ, 1)) {
              this.sound.playBump();
              this.callbacks.onThiefHit?.();
            }
          }
        }
      } else if (dist < 3.1 && t.hitCooldown <= 0) {
        t.hitCooldown = 0.72;
        this.bot.setEyeExpression('angry', 1.2);
        this.sound.playLidSlide(true);
        this.bot.triggerHammerBonk(() => {
          if (this.activeThief !== t || t.captured) return;
          t.hp = Math.max(0, t.hp - 1);
          const ratio = t.hp / t.maxHp;
          t.hpFill.scale.x = Math.max(0.01, ratio);
          t.hpFill.position.x = -(1 - ratio) * 0.51;
          t.knockVel.set((dx / Math.max(dist, 0.1)) * 9.5, 0, (dz / Math.max(dist, 0.1)) * 9.5);
          t.squashY = 0.65;
          this.callbacks.onThiefDamaged?.(tg);
          this.sound.playBump();
          if (t.hp <= 0) {
            t.captured = true;
            t.hpFill.material.color.set('#3b82f6');
            // Drop 3D Iron Bar Jail Cage around thief + attach tow rope!
            const jail = new THREE.Group();
            const barMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.35 });
            for (const bx of [-0.55, 0, 0.55]) {
              for (const bz of [-0.55, 0.55]) {
                const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 6), barMat);
                bar.position.set(bx, 0.95, bz);
                jail.add(bar);
              }
            }
            const topPlate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 1.3), barMat);
            topPlate.position.y = 1.9;
            jail.add(topPlate);
            tg.add(jail);
            t.jailMesh = jail;

            const lineGeo = new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(bp.x, bp.y + 0.45, bp.z),
              new THREE.Vector3(tg.position.x, tg.position.y + 0.55, tg.position.z),
            ]);
            t.tetherLine = new THREE.Line(
              lineGeo,
              new THREE.LineBasicMaterial({ color: '#38bdf8', linewidth: 2 })
            );
            this.root.add(t.tetherLine);

            this.callbacks.onStatusToast?.('🔒 도둑을 감옥에 가뒀어요! 줄로 끌어서 🚓강남 파출소로 데려가세요! (+350★)', 'mint');
          } else {
            this.callbacks.onStatusToast?.(`🔨 뿅망치 명중! 도둑 체력 ${t.hp}/${t.maxHp}`, 'amber');
          }
        });
      } else if (!t.captured && dist < 2.7 && t.attackCooldown <= 0) {
        // Start 0.5s windup animation before striking!
        t.windupTimer = 0.5;
      } else if (t.timer <= 0) {
        this.root.remove(tg);
        this.activeThief = null;
        this.thiefCooldown = 18.0;
        this.callbacks.onStateChange?.(this.getHudState());
      } else {
        // Thief AI: when very close (< 6.5m), enters ATTACK MODE and charges toward robot!
        // Between 6.5m and 16m, flees away!
        const isAttacking = dist < 6.5;
        const isFleeing = !isAttacking && dist < 16.0;
        if (isAttacking) {
          t.dirX = -dx / Math.max(dist, 0.1);
          t.dirZ = -dz / Math.max(dist, 0.1);
        } else if (isFleeing) {
          t.dirX = dx / Math.max(dist, 0.1);
          t.dirZ = dz / Math.max(dist, 0.1);
        } else if (t.turnTimer <= 0) {
          const ang = Math.random() * Math.PI * 2;
          t.dirX = Math.cos(ang);
          t.dirZ = Math.sin(ang);
          t.turnTimer = 2.5 + Math.random() * 2.0;
        }
        const spd = isAttacking ? 6.8 : isFleeing ? 7.2 : 2.8;
        const moveX = (t.dirX * spd + t.knockVel.x) * dt;
        const moveZ = (t.dirZ * spd + t.knockVel.z) * dt;
        t.knockVel.multiplyScalar(Math.exp(-8.5 * dt));

        // Squash & stretch recovery on thief
        t.squashY = THREE.MathUtils.lerp(t.squashY, 1.0, 1 - Math.exp(-14 * dt));
        const xzS = 1 / Math.sqrt(Math.max(0.5, t.squashY));
        tg.scale.set(xzS, t.squashY, xzS);

        const nx = THREE.MathUtils.clamp(tg.position.x + moveX, WORLD.MIN_X + 4, WORLD.MAX_X - 4);
        const nz = THREE.MathUtils.clamp(tg.position.z + moveZ, WORLD.MIN_Z + 4, WORLD.MAX_Z - 4);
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

    // 5. Construction Cargo Towing (Bricks & Lumber)
    this._updateCargoTowing(dt, elapsed, bp);
  }

  _spawnInitialCargo() {
    const spots = [
      { x: 72, z: -96, type: 'bricks' },
      { x: 102, z: -64, type: 'lumber' },
      { x: 64, z: -62, type: 'bricks' },
    ];
    for (const s of spots) {
      this._spawnCargoItem(s.x, s.z, s.type);
    }
  }

  _spawnCargoItem(x, z, type) {
    const group = new THREE.Group();
    const y = this.world.getGroundHeight ? this.world.getGroundHeight(x, z) : WORLD.SIDEWALK_Y;
    group.position.set(x, y, z);

    const pallet = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.12, 1.15),
      new THREE.MeshStandardMaterial({ color: '#b4834c', roughness: 0.85 })
    );
    pallet.position.y = 0.06;
    pallet.castShadow = true;
    pallet.receiveShadow = true;
    group.add(pallet);

    if (type === 'bricks') {
      const brickMat = new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.8 });
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 3; i++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.28), brickMat);
          b.position.set(0, 0.23 + row * 0.23, -0.32 + i * 0.32);
          b.castShadow = true;
          group.add(b);
        }
      }
    } else {
      const woodMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.78 });
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 3; i++) {
          const plank = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.16, 0.24), woodMat);
          plank.position.set(0, 0.2 + row * 0.18, -0.28 + i * 0.28);
          plank.castShadow = true;
          group.add(plank);
        }
      }
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.02, 24),
      new THREE.MeshStandardMaterial({
        color: type === 'bricks' ? '#ef4444' : '#f59e0b',
        emissive: type === 'bricks' ? '#dc2626' : '#d97706',
        emissiveIntensity: 0.4,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    group.add(ring);

    this.root.add(group);
    this.cargoItems.push({ group, type, spawnX: x, spawnZ: z });
  }

  _updateCargoTowing(dt, elapsed, bp) {
    if (this.world.inUnderground) return;

    if (!this.towedCargo) {
      for (const c of this.cargoItems) {
        const dist = Math.hypot(c.group.position.x - bp.x, c.group.position.z - bp.z);
        if (dist < 2.1) {
          this.towedCargo = c;
          this.bot.towSpeedMultiplier = 0.76;
          this.sound.playPickup?.();
          const label = c.type === 'bricks' ? '🧱 벽돌 자재' : '🪵 나무 자재';
          this.callbacks.onStatusToast?.(`${label}를 로프로 연결했어요! 공사 현장으로 끌고 가세요!`, 'amber');

          const ropeGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(bp.x, bp.y + 0.35, bp.z),
            new THREE.Vector3(c.group.position.x, c.group.position.y + 0.25, c.group.position.z),
          ]);
          const ropeMat = new THREE.LineBasicMaterial({ color: '#f59e0b', linewidth: 2 });
          this.cargoRope = new THREE.Line(ropeGeo, ropeMat);
          this.root.add(this.cargoRope);

          // 3D Navigation Arrow pointing toward Construction Site
          if (!this.cargoNavArrow) {
            const arrowGeo = new THREE.ConeGeometry(0.32, 0.75, 4);
            arrowGeo.rotateX(Math.PI / 2);
            const arrowMat = new THREE.MeshStandardMaterial({
              color: '#f59e0b',
              emissive: '#f59e0b',
              emissiveIntensity: 0.75,
            });
            this.cargoNavArrow = new THREE.Mesh(arrowGeo, arrowMat);
            this.root.add(this.cargoNavArrow);
          }

          // Tall glowing beacon at Construction Site
          if (!this.cargoSiteBeacon && this.world.constructionSite) {
            const site = this.world.constructionSite;
            const beaconGeo = new THREE.CylinderGeometry(0.55, 0.55, 18, 16, 1, true);
            const beaconMat = new THREE.MeshBasicMaterial({
              color: '#f59e0b',
              transparent: true,
              opacity: 0.28,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            this.cargoSiteBeacon = new THREE.Mesh(beaconGeo, beaconMat);
            this.cargoSiteBeacon.position.set(site.x, WORLD.SIDEWALK_Y + 9, site.z);
            this.root.add(this.cargoSiteBeacon);
          }
          break;
        }
      }
    } else {
      const c = this.towedCargo;
      const dx = c.group.position.x - bp.x;
      const dz = c.group.position.z - bp.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const targetDist = 2.05;
      if (dist > targetDist) {
        const nx = bp.x + (dx / dist) * targetDist;
        const nz = bp.z + (dz / dist) * targetDist;
        c.group.position.x = THREE.MathUtils.lerp(c.group.position.x, nx, 1 - Math.exp(-10 * dt));
        c.group.position.z = THREE.MathUtils.lerp(c.group.position.z, nz, 1 - Math.exp(-10 * dt));
      }
      const cy = this.world.getGroundHeight ? this.world.getGroundHeight(c.group.position.x, c.group.position.z) : WORLD.SIDEWALK_Y;
      c.group.position.y = THREE.MathUtils.lerp(c.group.position.y, cy, 1 - Math.exp(-14 * dt));
      c.group.rotation.y = Math.atan2(bp.x - c.group.position.x, bp.z - c.group.position.z);

      if (this.cargoRope) {
        const pos = this.cargoRope.geometry.attributes.position;
        pos.setXYZ(0, bp.x, bp.y + 0.35, bp.z);
        pos.setXYZ(1, c.group.position.x, c.group.position.y + 0.25, c.group.position.z);
        pos.needsUpdate = true;
      }

      const site = this.world.constructionSite;
      if (this.cargoNavArrow && site) {
        const ang = Math.atan2(site.x - bp.x, site.z - bp.z);
        this.cargoNavArrow.position.set(
          bp.x + Math.sin(ang) * 1.35,
          bp.y + 0.55 + Math.sin(elapsed * 6) * 0.08,
          bp.z + Math.cos(ang) * 1.35
        );
        this.cargoNavArrow.rotation.y = ang;
      }
      if (this.cargoSiteBeacon && site) {
        this.cargoSiteBeacon.position.set(site.x, WORLD.SIDEWALK_Y + 9, site.z);
        this.cargoSiteBeacon.material.opacity = 0.22 + Math.sin(elapsed * 5) * 0.1;
      }
      if (site && Math.hypot(c.group.position.x - site.x, c.group.position.z - site.z) < site.radius) {
        this.root.remove(c.group);
        this.cargoItems = this.cargoItems.filter((item) => item !== c);
        if (this.cargoRope) {
          this.root.remove(this.cargoRope);
          this.cargoRope = null;
        }
        if (this.cargoNavArrow) {
          this.root.remove(this.cargoNavArrow);
          this.cargoNavArrow = null;
        }
        if (this.cargoSiteBeacon) {
          this.root.remove(this.cargoSiteBeacon);
          this.cargoSiteBeacon = null;
        }
        this.towedCargo = null;
        this.bot.towSpeedMultiplier = 1.0;

        this.delivery.addScore?.(180);
        this.delivery.addStars?.(2);
        this.sound.playUpgrade();
        this.bot.triggerHappy();
        this.delivery._spawnCelebrationBurst(new THREE.Vector3(site.x, WORLD.SIDEWALK_Y + 0.5, site.z), '#f59e0b');
        this._spawnCompletedBuilding(site.x, site.z);
        this.callbacks.onStatusToast?.('🏢 자재 납품으로 새 빌딩이 완성되었어요! (+180점, ⭐+2)', 'mint');
        this._relocateConstructionSite();

        const { spawnX, spawnZ, type } = c;
        window.setTimeout(() => this._spawnCargoItem(spawnX, spawnZ, type), 6000);
      }
    }
  }

  _relocateConstructionSite() {
    const spots = [
      { x: -12, z: -16 },
      { x: 42, z: -124 },
      { x: 132, z: -42 },
      { x: 165, z: -145 },
      { x: 168, z: -12 },
      { x: 36, z: -32 },
      { x: 128, z: -135 },
    ];
    const cur = this.world.constructionSite;
    const candidates = cur ? spots.filter((s) => Math.hypot(s.x - cur.x, s.z - cur.z) > 10) : spots;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    this.world.constructionSite = { x: pick.x, z: pick.z, radius: 4.2 };
    if (this.world.constructionSiteGroup) {
      this.world.constructionSiteGroup.position.set(pick.x, WORLD.SIDEWALK_Y, pick.z);
    }
  }

  _spawnCompletedBuilding(x, z) {
    const bGroup = new THREE.Group();
    bGroup.position.set(x, WORLD.SIDEWALK_Y, z);

    const h = 14 + Math.random() * 8;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 2.2, 7.2),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 })
    );
    base.position.y = 1.1;
    base.castShadow = true;
    base.receiveShadow = true;
    bGroup.add(base);

    const shaft = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, h, 6.4),
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.16,
        roughness: 0.15,
        metalness: 0.55,
      })
    );
    shaft.position.y = 2.2 + h / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    bGroup.add(shaft);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.4, 6.8),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.5 })
    );
    roof.position.y = 2.2 + h + 0.2;
    bGroup.add(roof);

    bGroup.scale.set(1, 0.05, 1);
    this.root.add(bGroup);

    const start = performance.now();
    const anim = (now) => {
      const t = Math.min(1, (now - start) / 450);
      const ease = 1 - Math.pow(1 - t, 3);
      bGroup.scale.set(1, Math.max(0.05, ease), 1);
      if (t < 1) requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }
}
