import * as THREE from 'three';

/**
 * 9-Point AAA Impact Juice Manager:
 * 1. Hitstop (0.1s)  2. Camera Shake  3. Knockback  4. White Body Flash
 * 5. Spark Particles 6. Squash & Stretch 7. Floating Damage Numbers
 * 8. Afterimage Ghosts 9. Zoom Punch
 */
export class ImpactFX {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;

    this.hitStopTimer = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.zoomPunch = 0;

    this.sparks = [];
    this.afterimages = [];
    this.damagePopups = [];

    // Create overlay container for crisp floating damage numbers
    this.popupLayer = document.createElement('div');
    this.popupLayer.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:35;overflow:hidden;';
    document.body.appendChild(this.popupLayer);
  }

  triggerImpact(worldPos, { damageText = '-1', color = '#ff4757', shake = 0.28, zoom = -3.4 } = {}) {
    // 1. Hitstop 0.1s
    this.hitStopTimer = 0.1;
    // 2. Camera Shake
    this.shakeTimer = 0.22;
    this.shakeIntensity = shake;
    // 9. Zoom Punch
    this.zoomPunch = zoom;
    // 5. Spark Particles
    this.spawnSparks(worldPos, color);
    // 7. Floating Damage Number
    this.spawnDamageNumber(worldPos, damageText, color);
  }

  spawnSparks(worldPos, accentColor = '#ff9f43') {
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    const colors = ['#ffffff', '#ffd32a', '#ff6b35', accentColor];
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(worldPos);
      m.position.y += 0.75;
      this.scene.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = 4.5 + Math.random() * 5.5;
      this.sparks.push({
        mesh: m,
        mat,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 3.0 + Math.random() * 4.2, Math.sin(ang) * spd),
        life: 0,
        maxLife: 0.32 + Math.random() * 0.18,
      });
    }
  }

  spawnAfterimage(sourceGroup, color = '#ffffff') {
    const ghost = new THREE.Group();
    sourceGroup.updateMatrixWorld(true);
    ghost.position.copy(sourceGroup.getWorldPosition(new THREE.Vector3()));
    ghost.quaternion.copy(sourceGroup.getWorldQuaternion(new THREE.Quaternion()));
    ghost.scale.copy(sourceGroup.getWorldScale(new THREE.Vector3()));

    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 1.35), mat);
    box.position.y = 0.55;
    ghost.add(box);
    this.scene.add(ghost);
    this.afterimages.push({ mesh: ghost, mat, life: 0, maxLife: 0.24 });
  }

  spawnDamageNumber(worldPos, text, color = '#ff4757') {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `
      position:absolute;font-weight:900;font-size:26px;color:${color};
      text-shadow:0 2px 6px rgba(0,0,0,0.65),0 0 2px #fff;
      transform:translate(-50%,-50%);white-space:nowrap;
      font-family:"Pretendard",sans-serif;
    `;
    this.popupLayer.appendChild(el);
    this.damagePopups.push({
      el,
      pos: worldPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.4, 0)),
      life: 0,
      maxLife: 0.75,
    });
  }

  flashGroup(group, duration = 0.14) {
    const mats = new Set();
    group.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of list) {
        if (mat && 'emissive' in mat) mats.add(mat);
      }
    });

    const ms = Math.round(duration * 1000);
    for (const mat of mats) {
      if (!mat.userData.__origEmissive) {
        mat.userData.__origEmissive = mat.emissive.clone();
        mat.userData.__origEmissiveIntensity = mat.emissiveIntensity;
      }
      if (mat.userData.__flashTimer) {
        window.clearTimeout(mat.userData.__flashTimer);
      }
      mat.emissive.set('#ffffff');
      mat.emissiveIntensity = 1.8;
      mat.userData.__flashTimer = window.setTimeout(() => {
        if (mat.userData.__origEmissive) {
          mat.emissive.copy(mat.userData.__origEmissive);
          mat.emissiveIntensity = mat.userData.__origEmissiveIntensity;
        }
        mat.userData.__flashTimer = null;
      }, ms);
    }
  }

  update(dt) {
    // Hitstop countdown (returns true if simulation should freeze this frame)
    const inHitStop = this.hitStopTimer > 0;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
    }

    // Zoom punch recovery
    if (Math.abs(this.zoomPunch) > 0.01) {
      this.zoomPunch = THREE.MathUtils.lerp(this.zoomPunch, 0, 1 - Math.exp(-14 * dt));
      this.camera.fov = 46 + this.zoomPunch;
      this.camera.updateProjectionMatrix();
    } else if (this.camera.fov !== 46) {
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();
    }

    // Camera shake offset
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer / 0.22;
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * decay;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * decay;
    }

    // Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dt;
      s.vel.y -= 14 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += 12 * dt;
      s.mat.opacity = Math.max(0, 1 - s.life / s.maxLife);
      if (s.life >= s.maxLife) {
        this.scene.remove(s.mesh);
        s.mat.dispose();
        this.sparks.splice(i, 1);
      }
    }

    // Afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.life += dt;
      a.mat.opacity = Math.max(0, 0.42 * (1 - a.life / a.maxLife));
      if (a.life >= a.maxLife) {
        this.scene.remove(a.mesh);
        a.mat.dispose();
        this.afterimages.splice(i, 1);
      }
    }

    // Floating Damage Numbers
    for (let i = this.damagePopups.length - 1; i >= 0; i--) {
      const p = this.damagePopups[i];
      p.life += dt;
      p.pos.y += 1.9 * dt;
      const proj = p.pos.clone().project(this.camera);
      const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
      const t = p.life / p.maxLife;
      const sc = t < 0.2 ? 0.7 + (t / 0.2) * 0.55 : 1.25 - (t - 0.2) * 0.35;
      p.el.style.left = `${sx}px`;
      p.el.style.top = `${sy}px`;
      p.el.style.opacity = String(Math.max(0, 1 - t * t));
      p.el.style.transform = `translate(-50%,-50%) scale(${sc.toFixed(2)})`;
      if (p.life >= p.maxLife) {
        p.el.remove();
        this.damagePopups.splice(i, 1);
      }
    }

    return inHitStop;
  }
}
