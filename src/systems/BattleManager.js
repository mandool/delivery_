import * as THREE from 'three';
import { STORES, CUSTOMERS, WORLD } from '../config/worldData.js';

/**
 * 3-Minute Delivery Battle Mode Manager:
 * - 'free': Classic endless healing mode
 * - 'cpu': 3-minute race against an autonomous 3D Rival CPU Delivery Bot
 * - 'online': 3-minute real-time race synced via BroadcastChannel (multi-tab / room code)
 */
export class BattleManager {
  constructor(scene, world, bot, delivery, sound, callbacks = {}) {
    this.scene = scene;
    this.world = world;
    this.bot = bot;
    this.delivery = delivery;
    this.sound = sound;
    this.callbacks = callbacks;

    this.mode = 'free'; // 'free' | 'cpu' | 'online'
    this.duration = 180; // 3 minutes = 180 seconds
    this.timeLeft = 180;
    this.finished = false;

    this.rivalScore = 0;
    this.rivalMesh = null;
    this.rivalPos = new THREE.Vector3(-12.0, WORLD.SIDEWALK_Y, -18.5);
    this.rivalHeading = 0;
    this.rivalTarget = null;
    this.rivalState = 'TO_STORE'; // 'TO_STORE' | 'TO_CUSTOMER'
    this.rivalWait = 0;

    // Online BroadcastChannel sync
    this.roomCode = 'GANGNAM-1';
    this.channel = null;
    this.syncAccum = 0;
  }

  _createRivalBotMesh(labelColor = '#ef4444') {
    const g = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.72, 1.35),
      new THREE.MeshStandardMaterial({ color: labelColor, roughness: 0.35, metalness: 0.15 })
    );
    body.position.y = 0.52;
    body.castShadow = true;
    g.add(body);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.24, 0.12),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.2 })
    );
    visor.position.set(0, 0.62, 0.65);
    g.add(visor);

    const topLid = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.1, 1.25),
      new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.4 })
    );
    topLid.position.y = 0.92;
    g.add(topLid);

    // Floating Rival Beacon
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ color: labelColor, emissive: labelColor, emissiveIntensity: 1.0 })
    );
    beacon.position.y = 1.65;
    g.add(beacon);

    // Bright ground ring so rival bot stands out clearly on the 3D streets
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.22, 24),
      new THREE.MeshBasicMaterial({ color: labelColor, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    g.add(ring);

    g.position.copy(this.rivalPos);
    this.scene.add(g);
    return g;
  }

  startMode(mode, roomCode = 'GANGNAM-1') {
    this.stop();
    this.mode = mode;
    this.roomCode = roomCode || 'GANGNAM-1';
    this.timeLeft = this.duration;
    this.finished = false;
    this.rivalScore = 0;
    this.rivalPos.set(-12.0, WORLD.SIDEWALK_Y, -18.5);

    if (mode === 'cpu') {
      this.rivalMesh = this._createRivalBotMesh('#ef4444');
      this._pickNextRivalStore();
    } else if (mode === 'online') {
      this.rivalMesh = this._createRivalBotMesh('#3b82f6');
      if (typeof BroadcastChannel !== 'undefined') {
        this.channel = new BroadcastChannel(`gangnam-battle-${this.roomCode}`);
        this.channel.onmessage = (ev) => {
          const msg = ev.data;
          if (!msg || msg.sender === this._senderId) return;
          if (msg.type === 'state') {
            this.rivalPos.set(msg.x, msg.y, msg.z);
            this.rivalHeading = msg.heading;
            this.rivalScore = msg.delivered;
          }
        };
      }
      this._senderId = Math.random().toString(36).slice(2);
    }

    this.callbacks.onBattleUpdate?.(this.getHudState());
  }

  stop() {
    if (this.rivalMesh) {
      this.scene.remove(this.rivalMesh);
      this.rivalMesh = null;
    }
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
  }

  _pickNextRivalStore() {
    const st = STORES[Math.floor(Math.random() * STORES.length)];
    this.rivalTarget = { x: st.pickupPos.x, z: st.pickupPos.z };
    this.rivalState = 'TO_STORE';
  }

  _pickNextRivalCustomer() {
    const c = CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)];
    this.rivalTarget = { x: c.pos.x, z: c.pos.z };
    this.rivalState = 'TO_CUSTOMER';
  }

  getHudState() {
    return {
      active: this.mode !== 'free',
      mode: this.mode,
      timeLeft: this.timeLeft,
      myScore: this.delivery.completedCount,
      rivalScore: this.rivalScore,
      finished: this.finished,
    };
  }

  update(dt, elapsed) {
    if (this.mode === 'free' || this.finished) return;

    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.finished = true;
      this.sound.playDeliverComplete();
      this.callbacks.onBattleFinish?.(this.getHudState());
      return;
    }

    if (this.mode === 'cpu' && this.rivalMesh) {
      if (this.rivalWait > 0) {
        this.rivalWait -= dt;
      } else if (this.rivalTarget) {
        const dx = this.rivalTarget.x - this.rivalPos.x;
        const dz = this.rivalTarget.z - this.rivalPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2.0) {
          this.rivalWait = 1.1;
          if (this.rivalState === 'TO_STORE') {
            this._pickNextRivalCustomer();
          } else {
            this.rivalScore++;
            this._pickNextRivalStore();
            this.callbacks.onBattleUpdate?.(this.getHudState());
          }
        } else {
          const spd = 10.6;
          this.rivalPos.x += (dx / dist) * spd * dt;
          this.rivalPos.z += (dz / dist) * spd * dt;
          this.rivalHeading = Math.atan2(dx, dz);
        }
      }
      this.rivalPos.y = this.world.getGroundY(this.rivalPos.x, this.rivalPos.z);
      this.rivalMesh.position.copy(this.rivalPos);
      this.rivalMesh.rotation.y = this.rivalHeading;
    } else if (this.mode === 'online' && this.rivalMesh) {
      this.rivalMesh.position.lerp(this.rivalPos, 1 - Math.exp(-12 * dt));
      this.rivalMesh.rotation.y = this.rivalHeading;

      this.syncAccum += dt;
      if (this.syncAccum >= 0.08 && this.channel) {
        this.syncAccum = 0;
        const bp = this.bot.getPosition();
        this.channel.postMessage({
          type: 'state',
          sender: this._senderId,
          x: bp.x,
          y: bp.y,
          z: bp.z,
          heading: this.bot.heading,
          delivered: this.delivery.completedCount,
        });
      }
    }
  }
}
