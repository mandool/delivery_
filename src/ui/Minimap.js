import { WORLD, STORES, LOBBY_BUILDINGS } from '../config/worldData.js';

/**
 * Full 4-Station Seoul Minimap: 신논현역 — 언주역 / 강남역 — 역삼역
 */
export class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = canvas.width;
    this.height = canvas.height;
    this.minX = -52;
    this.maxX = 224;
    this.minZ = -204;
    this.maxZ = 48;
  }

  _toX(wx) {
    return ((wx - this.minX) / (this.maxX - this.minX)) * this.width;
  }

  _toY(wz) {
    return ((wz - this.minZ) / (this.maxZ - this.minZ)) * this.height;
  }

  _scaleX(len) {
    return (len / (this.maxX - this.minX)) * this.width;
  }

  _scaleY(len) {
    return (len / (this.maxZ - this.minZ)) * this.height;
  }

  render(bot, traffic, delivery, elapsed) {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    ctx.clearRect(0, 0, W, H);

    // Sidewalk background
    ctx.fillStyle = 'rgba(243, 238, 228, 0.94)';
    ctx.fillRect(0, 0, W, H);

    // 4 Main Roads: Gangnam-daero, Nonhyeon-ro, Teheran-ro, Bongeunsa-ro
    ctx.fillStyle = '#474f5c';
    ctx.fillRect(this._toX(-WORLD.NS_HALF_W), 0, this._scaleX(WORLD.NS_HALF_W * 2), H);
    ctx.fillRect(
      this._toX(WORLD.YEOKSAM_X - WORLD.NONHYEON_HALF_W),
      0,
      this._scaleX(WORLD.NONHYEON_HALF_W * 2),
      H
    );
    ctx.fillRect(0, this._toY(-WORLD.EW_HALF_W), W, this._scaleY(WORLD.EW_HALF_W * 2));
    ctx.fillRect(
      0,
      this._toY(WORLD.BONGEUNSA_Z - WORLD.BONGEUNSA_HALF_W),
      W,
      this._scaleY(WORLD.BONGEUNSA_HALF_W * 2)
    );

    // Inner Central Alleyways (강남 먹자골목 Z=-77.5 & 역삼 사잇길 X=88)
    ctx.fillStyle = '#575f6e';
    ctx.fillRect(
      this._toX(WORLD.INNER_NS_X - WORLD.INNER_HALF_W),
      this._toY(WORLD.BONGEUNSA_Z + WORLD.BONGEUNSA_HALF_W),
      this._scaleX(WORLD.INNER_HALF_W * 2),
      this._scaleY(-WORLD.EW_HALF_W - (WORLD.BONGEUNSA_Z + WORLD.BONGEUNSA_HALF_W))
    );
    ctx.fillRect(
      this._toX(WORLD.NS_HALF_W),
      this._toY(WORLD.INNER_EW_Z - WORLD.INNER_HALF_W),
      this._scaleX(WORLD.YEOKSAM_X - WORLD.NONHYEON_HALF_W - WORLD.NS_HALF_W),
      this._scaleY(WORLD.INNER_HALF_W * 2)
    );

    // Subway line accent tints (like uploaded Naver map!)
    ctx.fillStyle = 'rgba(45, 180, 76, 0.25)'; // Line 2 Teheran-ro
    ctx.fillRect(0, this._toY(-2.5), W, this._scaleY(5));
    ctx.fillStyle = 'rgba(201, 161, 59, 0.28)'; // Line 9 Bongeunsa-ro
    ctx.fillRect(0, this._toY(WORLD.BONGEUNSA_Z - 2.5), W, this._scaleY(5));
    ctx.fillStyle = 'rgba(54, 134, 240, 0.30)'; // Gangnam-daero bus lane
    ctx.fillRect(this._toX(-4.0), 0, this._scaleX(8.0), H);

    // Live crosswalk signal colors (all 16!)
    const sig = traffic.getSignalState();
    for (const cw of WORLD.CROSSWALKS) {
      const isGreen = cw.axis === 'NS_WALK' ? sig.nsWalk === 'green' : sig.ewWalk === 'green';
      const blink = cw.axis === 'NS_WALK' ? sig.nsWalkBlink : sig.ewWalkBlink;
      const visible = !blink || Math.floor(elapsed * 5) % 2 === 0;
      ctx.fillStyle =
        isGreen && visible ? 'rgba(44, 242, 142, 0.9)' : 'rgba(255, 92, 108, 0.6)';
      ctx.fillRect(
        this._toX(cw.xMin),
        this._toY(cw.zMin),
        Math.max(2, this._scaleX(cw.xMax - cw.xMin)),
        Math.max(2, this._scaleY(cw.zMax - cw.zMin))
      );
    }

    // Indoor Building Lobbies (subtle indigo squares)
    for (const lb of LOBBY_BUILDINGS) {
      ctx.fillStyle = 'rgba(99, 102, 241, 0.72)';
      const lx = this._toX(lb.x);
      const ly = this._toY(lb.z);
      ctx.fillRect(lx - 3.2, ly - 3.2, 6.4, 6.4);
    }

    // Stores & Parcel Hubs as crisp icons (🍽️ food / 📦 parcel)
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const st of STORES) {
      const icon = st.cargoType === 'parcel' ? '📦' : '🍽️';
      ctx.fillText(icon, this._toX(st.pickupPos.x), this._toY(st.pickupPos.z));
    }

    // Waiting Random Street Tourists (🇯🇵)
    if (!delivery.activePassenger) {
      const stands = delivery.world.getActiveTouristStands();
      for (const stand of stands) {
        if ((delivery.pickupCooldowns.get(stand.id) || 0) > 0) continue;
        ctx.fillText('🇯🇵', this._toX(stand.pos.x), this._toY(stand.pos.z));
      }
    }

    // Police Station (🚓) & Robot A/S Center (🔧)
    if (delivery.world.policeDropPos) {
      ctx.fillText('🚓', this._toX(delivery.world.policeDropPos.x), this._toY(delivery.world.policeDropPos.z));
    }
    if (delivery.world.asPadPos) {
      ctx.fillText('🔧', this._toX(delivery.world.asPadPos.x), this._toY(delivery.world.asPadPos.z));
    }

    // Moving vehicles
    for (const v of traffic.vehicles) {
      if (v.x < this.minX || v.x > this.maxX || v.z < this.minZ || v.z > this.maxZ) continue;
      ctx.fillStyle = v.kind.startsWith('seoulBus')
        ? '#2e86ff'
        : v.kind.startsWith('taxi')
          ? '#ff9436'
          : '#e2e8f0';
      ctx.fillRect(this._toX(v.x) - 1.2, this._toY(v.z) - 1.2, 2.4, 2.4);
    }

    // Active Accepted Store Pickup Pulses + Dashed Route Lines!
    const bp = bot.getPosition();
    const rx = this._toX(bp.x);
    const ry = this._toY(bp.z);
    const pulseR = 4.2 + Math.sin(elapsed * 5.2) * 1.6;

    for (const o of delivery.activeOrders) {
      if (o.status === 'TO_PICKUP') {
        const sx = this._toX(o.store.pickupPos.x);
        const sy = this._toY(o.store.pickupPos.z);
        ctx.save();
        ctx.strokeStyle = 'rgba(25, 212, 136, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = o.pickupTimeLeft < 18 ? '#ff4252' : '#19d488';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(sx, sy, pulseR, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const tx = this._toX(o.customer.pos.x);
        const ty = this._toY(o.customer.pos.z);
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 123, 59, 0.65)';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = o.timeLeft < 20 ? '#ff4252' : '#ff7b3b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tx, ty, pulseR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ff7b3b';
        ctx.beginPath();
        ctx.arc(tx, ty, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Active Taxi Destination Pulse (gold)
    if (delivery.activePassenger) {
      const dest = delivery.activePassenger.stand.destPos;
      const dx = this._toX(dest.x);
      const dy = this._toY(dest.z);
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dx, dy, pulseR + 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath();
      ctx.arc(dx, dy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active Events: Extinguishers (🧯), Thief (🦹), Building Fire (🔥)
    if (delivery.eventManager) {
      const em = delivery.eventManager;
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const ex of em.extinguishers) {
        ctx.fillText('🧯', this._toX(ex.pos.x), this._toY(ex.pos.z));
      }
      if (em.activeThief) {
        const tp = em.activeThief.npc.group.position;
        ctx.fillText('🦹', this._toX(tp.x), this._toY(tp.z));
      }
      if (em.activeFire) {
        const fp = em.activeFire.store.buildingPos;
        ctx.fillText('🔥', this._toX(fp.x), this._toY(fp.z));
      }
      if (this.world?.parkArea) {
        const p = this.world.parkArea;
        const px = this._toX(p.x - p.w / 2);
        const py = this._toY(p.z - p.d / 2);
        const pw = this._toX(p.x + p.w / 2) - px;
        const ph = this._toY(p.z + p.d / 2) - py;
        ctx.fillStyle = 'rgba(116, 184, 87, 0.35)';
        ctx.fillRect(px, py, pw, ph);
        ctx.fillText('🌳', this._toX(p.x), this._toY(p.z));
      }
      if (this.world?.constructionSite) {
        const cs = this.world.constructionSite;
        ctx.fillText('🏗️', this._toX(cs.x), this._toY(cs.z));
      }
      if (em.cargoItems) {
        for (const c of em.cargoItems) {
          const icon = c.type === 'bricks' ? '🧱' : '🪵';
          ctx.fillText(icon, this._toX(c.group.position.x), this._toY(c.group.position.z));
        }
      }
    }

    // Rival Bot Marker (CPU red / Online blue) on Minimap during 3-min Battle Mode!
    if (delivery.battleManager && delivery.battleManager.mode !== 'free') {
      const bm = delivery.battleManager;
      const rvx = this._toX(bm.rivalPos.x);
      const rvy = this._toY(bm.rivalPos.z);
      const rColor = bm.mode === 'online' ? '#3b82f6' : '#ef4444';
      ctx.save();
      ctx.translate(rvx, rvy);
      ctx.rotate(-bm.rivalHeading + Math.PI);
      ctx.fillStyle = '#141b24';
      ctx.beginPath();
      ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rColor;
      ctx.beginPath();
      ctx.moveTo(0, -6.0);
      ctx.lineTo(-3.6, 3.6);
      ctx.lineTo(3.6, 3.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Robot marker with heading arrow
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(-bot.heading + Math.PI);
    ctx.fillStyle = '#141b24';
    ctx.beginPath();
    ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38ff9c';
    ctx.beginPath();
    ctx.moveTo(0, -5.6);
    ctx.lineTo(-3.4, 3.4);
    ctx.lineTo(3.4, 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 4 Station labels
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 9.5px "Pretendard", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('신논현역', this._toX(0), this._toY(-178));
    ctx.fillText('언주역', this._toX(WORLD.YEOKSAM_X), this._toY(-178));
    ctx.fillText('강남역', this._toX(0), this._toY(27));
    ctx.fillText('역삼역', this._toX(WORLD.YEOKSAM_X), this._toY(27));
  }
}
