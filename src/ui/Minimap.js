import { WORLD, STORES } from '../config/worldData.js';

/**
 * Crisp real-time 2D canvas Minimap of Gangnam Station Crossroad
 */
export class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = canvas.width;
    this.range = 48; // World meters half-span
  }

  _toPx(val) {
    return ((val + this.range) / (this.range * 2)) * this.size;
  }

  _scale(len) {
    return (len / (this.range * 2)) * this.size;
  }

  render(bot, traffic, delivery, elapsed) {
    const ctx = this.ctx;
    const S = this.size;
    ctx.clearRect(0, 0, S, S);

    // Sidewalk background
    ctx.fillStyle = 'rgba(243, 238, 228, 0.94)';
    ctx.fillRect(0, 0, S, S);

    // Gangnam-daero (N-S) & Teheran-ro (E-W) asphalt
    ctx.fillStyle = '#474f5c';
    const nsX = this._toPx(-WORLD.NS_HALF_W);
    const nsW = this._scale(WORLD.NS_HALF_W * 2);
    ctx.fillRect(nsX, 0, nsW, S);

    const ewY = this._toPx(-WORLD.EW_HALF_W);
    const ewH = this._scale(WORLD.EW_HALF_W * 2);
    ctx.fillRect(0, ewY, S, ewH);

    // Blue central bus lanes on Gangnam-daero
    ctx.fillStyle = 'rgba(54, 134, 240, 0.35)';
    ctx.fillRect(this._toPx(-4.2), 0, this._scale(8.4), S);

    // Crosswalks with live green/red pedestrian signal glow!
    const sig = traffic.getSignalState();
    for (const cw of WORLD.CROSSWALKS) {
      const isGreen = cw.axis === 'NS_WALK' ? sig.nsWalk === 'green' : sig.ewWalk === 'green';
      const blink = cw.axis === 'NS_WALK' ? sig.nsWalkBlink : sig.ewWalkBlink;
      const blinkVisible = !blink || Math.floor(elapsed * 5) % 2 === 0;
      ctx.fillStyle =
        isGreen && blinkVisible
          ? 'rgba(44, 242, 142, 0.85)'
          : 'rgba(255, 92, 108, 0.55)';
      ctx.fillRect(
        this._toPx(cw.xMin),
        this._toPx(cw.zMin),
        this._scale(cw.xMax - cw.xMin),
        this._scale(cw.zMax - cw.zMin)
      );
    }

    // Stores dots
    for (const st of STORES) {
      const sx = this._toPx(st.pickupPos.x);
      const sy = this._toPx(st.pickupPos.z);
      ctx.fillStyle = '#5f748a';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Moving vehicles
    for (const v of traffic.vehicles) {
      if (Math.abs(v.x) > this.range || Math.abs(v.z) > this.range) continue;
      const vx = this._toPx(v.x);
      const vy = this._toPx(v.z);
      ctx.fillStyle = v.kind.startsWith('seoulBus')
        ? '#2e86ff'
        : v.kind.startsWith('taxi')
          ? '#ff9436'
          : '#e2e8f0';
      const w = v.lane.axis === 'NS' ? 3.5 : 5.2;
      const h = v.lane.axis === 'NS' ? 5.2 : 3.5;
      ctx.fillRect(vx - w / 2, vy - h / 2, w, h);
    }

    // Active Delivery Target Pulse
    const snap = delivery.getOrderSnapshot();
    if (snap && snap.targetPos) {
      const tx = this._toPx(snap.targetPos.x);
      const ty = this._toPx(snap.targetPos.z);
      const isPickup = snap.state === 'TO_PICKUP' || snap.state === 'LOADING';
      const color = isPickup ? '#19d488' : '#ff7b3b';
      const pulseR = 5.5 + Math.sin(elapsed * 5) * 2.2;

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, pulseR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(tx, ty, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Robot marker with heading arrow
    const bp = bot.getPosition();
    const rx = this._toPx(bp.x);
    const ry = this._toPx(bp.z);
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(-bot.heading + Math.PI);
    ctx.fillStyle = '#141b24';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38ff9c';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(-4.2, 4);
    ctx.lineTo(4.2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Subtle labels for Gangnam roads
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 9px "Pretendard", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('강남대로', S / 2, 11);
    ctx.fillText('테헤란로', S - 24, S / 2 + 3);
  }
}
