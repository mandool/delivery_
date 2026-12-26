import * as THREE from 'three';
import './style.css';
import { UPGRADES } from './config/worldData.js';
import { GangnamWorld } from './world/GangnamWorld.js';
import { TrafficSystem } from './systems/TrafficSystem.js';
import { DeliveryBot } from './entities/DeliveryBot.js';
import { DeliveryManager } from './systems/DeliveryManager.js';
import { SoundManager } from './systems/SoundManager.js';
import { Minimap } from './ui/Minimap.js';

// DOM Elements
const container = document.getElementById('canvas-container');
const titleOverlay = document.getElementById('title-overlay');
const startBtn = document.getElementById('start-btn');
const loadingStatus = document.getElementById('loading-status');
const hud = document.getElementById('hud');

const orderBadge = document.getElementById('order-badge');
const orderDist = document.getElementById('order-dist');
const orderIcon = document.getElementById('order-icon');
const orderItemName = document.getElementById('order-item-name');
const orderRoute = document.getElementById('order-route');
const orderHint = document.getElementById('order-hint');

const cwBanner = document.getElementById('crosswalk-banner');
const cwDot = document.getElementById('cw-dot');
const cwText = document.getElementById('cw-text');
const cwTime = document.getElementById('cw-time');
const toastBox = document.getElementById('toast-box');

const statPoints = document.getElementById('stat-points');
const statDelivered = document.getElementById('stat-delivered');
const statStreak = document.getElementById('stat-streak');

const quoteCard = document.getElementById('quote-card');
const quoteCustomer = document.getElementById('quote-customer');
const quoteReward = document.getElementById('quote-reward');
const quoteText = document.getElementById('quote-text');

const btnLid = document.getElementById('btn-lid');
const btnUpgrade = document.getElementById('btn-upgrade');
const btnSound = document.getElementById('btn-sound');
const upgradeModal = document.getElementById('upgrade-modal');
const closeUpgradeBtn = document.getElementById('close-upgrade');
const upgradeList = document.getElementById('upgrade-list');
const minimapCanvas = document.getElementById('minimap-canvas');

// Renderer & Scene
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.2, 300);

// Core Systems
const sound = new SoundManager();
const world = new GangnamWorld(scene);
const bot = new DeliveryBot(scene, world);
const minimap = new Minimap(minimapCanvas);

let toastTimeout = null;
function showToast(text, tone = '') {
  toastBox.textContent = text;
  toastBox.className = `toast-box ${tone}`;
  clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => {
    toastBox.classList.add('hidden');
  }, 2900);
}

let quoteTimeout = null;
function showQuote(data) {
  quoteCustomer.textContent = data.customerName;
  const bonusLabel = data.safeBonus > 0 ? ` (안전 +${data.safeBonus})` : '';
  quoteReward.textContent = `+${data.earned} ★${bonusLabel}`;
  quoteText.textContent = `"${data.quote}"`;
  quoteCard.classList.remove('hidden');
  clearTimeout(quoteTimeout);
  quoteTimeout = window.setTimeout(() => {
    quoteCard.classList.add('hidden');
  }, 4200);
}

let delivery = null;

const traffic = new TrafficSystem(scene, world, {
  onPedGreen: (walkAxis) => {
    if (!gameStarted) return;
    const bp = bot.getPosition();
    const cw = traffic.getRobotCrosswalkStatus(bp.x, bp.z);
    if (cw && cw.crosswalk.axis === walkAxis) {
      sound.playCrosswalkGreen();
    }
  },
  onHonk: () => {
    if (!gameStarted) return;
    sound.playSoftHorn();
    showToast('빵빵! 차가 지나가고 있어요, 잠시 조심해요 🚗', 'warn');
  },
  onRobotBump: (pushX, pushZ) => {
    if (!gameStarted) return;
    const triggered = bot.applyCarBump(pushX, pushZ);
    if (triggered) {
      sound.playBump();
      delivery?.notifyCarBump();
      statStreak.textContent = '0';
      showToast('앗, 깜짝이야! 신호등을 확인하고 안전하게 건너요 >_<', 'warn');
    }
  },
});

delivery = new DeliveryManager(scene, world, bot, traffic, sound, {
  onOrderChange: (snap) => updateOrderUI(snap),
  onStatusToast: (msg, tone) => showToast(msg, tone),
  onDeliveryComplete: (data) => showQuote(data),
  onPointsChange: (pts, count, streak) => {
    statPoints.textContent = String(pts);
    statDelivered.textContent = String(count);
    statStreak.textContent = String(streak);
    renderUpgrades();
  },
});

function updateOrderUI(snap) {
  if (!snap) return;
  const isPickupPhase = snap.state === 'TO_PICKUP' || snap.state === 'LOADING';

  orderBadge.className = `status-badge ${isPickupPhase ? 'mint' : 'amber'}`;
  if (snap.state === 'TO_PICKUP') {
    orderBadge.textContent = '매장 픽업 이동';
    orderHint.textContent = `${snap.store.name} 앞 초록색 존에 멈추면 뚜껑이 스르륵 열려요`;
  } else if (snap.state === 'LOADING') {
    orderBadge.textContent = '뚜껑 열림 · 적재 중';
    orderHint.textContent = '로봇 윗부분 뚜껑이 슬라이드되어 상품을 싣고 있어요!';
  } else if (snap.state === 'TO_CUSTOMER') {
    orderBadge.textContent = '손님께 배달 중';
    orderHint.textContent = '강남대로·테헤란로 초록 신호등에 맞춰 안전하게 건너요 🚦';
  } else {
    orderBadge.textContent = '뚜껑 열림 · 전달 중';
    orderHint.textContent = '손님께 따뜻하게 상품을 전달하고 있어요 ✨';
  }

  orderIcon.textContent = snap.item.icon;
  orderItemName.textContent = snap.item.name;
  orderRoute.textContent = `${snap.store.name} → ${snap.customer.name}`;
  orderDist.textContent = `${Math.round(snap.distance)}m`;
}

// Upgrades Modal Renderer
function renderUpgrades() {
  upgradeList.innerHTML = '';
  for (const up of UPGRADES) {
    const lvl = delivery.upgradeLevels[up.id] || 0;
    const isMax = lvl >= up.maxLevel;
    const cost = delivery.getUpgradeCost(up.id);

    const row = document.createElement('div');
    row.className = 'upgrade-row';
    row.innerHTML = `
      <div class="upgrade-info">
        <div class="upgrade-icon">${up.icon}</div>
        <div>
          <div class="upgrade-name">${up.name} <span style="color:#16b87b;font-size:12px;">Lv.${lvl}/${up.maxLevel}</span></div>
          <div class="upgrade-desc">${up.desc}</div>
        </div>
      </div>
      <button class="upgrade-buy-btn" ${isMax || delivery.points < cost ? 'disabled' : ''}>
        ${isMax ? '완료 ✨' : `${cost} ★`}
      </button>
    `;
    const btn = row.querySelector('button');
    btn.addEventListener('click', () => {
      if (delivery.buyUpgrade(up.id)) {
        showToast(`${up.name} 업그레이드 완료! ✨`, 'mint');
      }
    });
    upgradeList.appendChild(row);
  }
}

// Input & Camera Controls
const keys = new Set();
const touchDirs = { up: false, down: false, left: false, right: false, boost: false };
let gameStarted = false;

// Orbit follow camera state
const camState = {
  yaw: 0.65,         // Horizontal orbit angle around robot
  pitch: 0.56,       // Elevation angle (radians)
  distance: 15.5,    // Normal cruising camera distance
  targetDist: 15.5,
  currentLook: new THREE.Vector3(-15.2, 0.8, -18.5),
  dragging: false,
  lastX: 0,
  lastY: 0,
};

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
    e.preventDefault();
  }
  keys.add(code);

  if (!gameStarted) {
    if (code === 'Enter' || code === 'Space') startGame();
    return;
  }

  if (code === 'KeyE') {
    const opened = bot.toggleManualLid();
    btnLid.classList.toggle('active', opened);
    sound.playLidSlide(opened);
    showToast(opened ? '로봇 뚜껑을 슬라이드해서 열었어요!' : '로봇 뚜껑을 닫았어요!', 'mint');
  } else if (code === 'Space') {
    sound.playRobotBeep();
    bot.triggerHappy();
    const bp = bot.getPosition();
    world.waveNearbyWalkers(bp.x, bp.z);
    showToast('삐빅~ 강남역 시민들에게 인사했어요 ^^', 'mint');
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// Mouse camera orbit (right-drag or middle-drag, or left-drag on canvas) & wheel zoom
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!gameStarted) return;
  if (e.button === 2 || e.button === 1 || e.button === 0) {
    camState.dragging = true;
    camState.lastX = e.clientX;
    camState.lastY = e.clientY;
  }
});
window.addEventListener('pointermove', (e) => {
  if (!camState.dragging) return;
  const dx = e.clientX - camState.lastX;
  const dy = e.clientY - camState.lastY;
  camState.lastX = e.clientX;
  camState.lastY = e.clientY;

  camState.yaw -= dx * 0.0065;
  camState.pitch = THREE.MathUtils.clamp(camState.pitch + dy * 0.005, 0.24, 1.15);
});
window.addEventListener('pointerup', () => {
  camState.dragging = false;
});
renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    if (!gameStarted) return;
    camState.targetDist = THREE.MathUtils.clamp(camState.targetDist + e.deltaY * 0.012, 6.5, 28);
  },
  { passive: true }
);

// HUD Button Bindings
document.querySelectorAll('.mood-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mood-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    world.setTimeOfDay(btn.dataset.time);
  });
});

btnLid.addEventListener('click', () => {
  sound.init();
  const opened = bot.toggleManualLid();
  btnLid.classList.toggle('active', opened);
  sound.playLidSlide(opened);
});

btnUpgrade.addEventListener('click', () => {
  renderUpgrades();
  upgradeModal.classList.remove('hidden');
});

closeUpgradeBtn.addEventListener('click', () => {
  upgradeModal.classList.add('hidden');
});

upgradeModal.addEventListener('click', (e) => {
  if (e.target === upgradeModal) upgradeModal.classList.add('hidden');
});

btnSound.addEventListener('click', () => {
  sound.init();
  const muted = sound.toggleMute();
  btnSound.textContent = muted ? '🔇' : '🔊';
});

// Touch Controls
document.querySelectorAll('.dpad button').forEach((b) => {
  const dir = b.dataset.dir;
  const set = (v) => { touchDirs[dir] = v; };
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
  b.addEventListener('pointerup', () => set(false));
  b.addEventListener('pointerleave', () => set(false));
  b.addEventListener('pointercancel', () => set(false));
});

const touchBoost = document.getElementById('touch-boost');
touchBoost.addEventListener('pointerdown', (e) => { e.preventDefault(); touchDirs.boost = true; });
touchBoost.addEventListener('pointerup', () => { touchDirs.boost = false; });
touchBoost.addEventListener('pointercancel', () => { touchDirs.boost = false; });

document.getElementById('touch-beep').addEventListener('click', () => {
  sound.init();
  sound.playRobotBeep();
  bot.triggerHappy();
  const bp = bot.getPosition();
  world.waveNearbyWalkers(bp.x, bp.z);
});

// Start Game Flow
let modelReady = false;
startBtn.disabled = true;

function startGame() {
  if (!modelReady || gameStarted) return;
  gameStarted = true;
  sound.init();
  sound.playRobotBeep();
  titleOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  updateOrderUI(delivery.getOrderSnapshot());
  showToast('강남역 배달 시작! 먼저 가까운 카페에서 음료를 실어요 ☕', 'mint');
}

startBtn.addEventListener('click', startGame);

// Load deliverybot2.glb
bot
  .loadModel('/models/deliverybot2.glb')
  .then(() => {
    modelReady = true;
    startBtn.disabled = false;
    loadingStatus.textContent = 'deliverybot2 준비 완료! 언제든 출발할 수 있어요 ✨';
    updateOrderUI(delivery.getOrderSnapshot());
  })
  .catch((err) => {
    console.error('Failed to load deliverybot2.glb:', err);
    loadingStatus.textContent = '모델 로드 중 오류가 발생했습니다. 콘솔을 확인해 주세요.';
  });

// Window Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Expose debug handle on window for effortless inspection/testing
window.__gangnamGame = { world, traffic, bot, delivery, camera };

// Main Animation Loop
const clock = new THREE.Clock();
let uiSyncAccum = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  // Gather camera-relative movement vector
  const moveInput = new THREE.Vector3();
  if (gameStarted && upgradeModal.classList.contains('hidden')) {
    let f = 0;
    let r = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp') || touchDirs.up) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown') || touchDirs.down) f -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight') || touchDirs.right) r += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft') || touchDirs.left) r -= 1;

    // Optional Q / R keyboard yaw orbit
    if (keys.has('KeyQ')) camState.yaw += 1.5 * dt;
    if (keys.has('KeyR')) camState.yaw -= 1.5 * dt;

    if (f !== 0 || r !== 0) {
      // Camera forward on XZ plane
      const forward = new THREE.Vector3(-Math.sin(camState.yaw), 0, -Math.cos(camState.yaw));
      const right = new THREE.Vector3(Math.cos(camState.yaw), 0, -Math.sin(camState.yaw));
      moveInput.addScaledVector(forward, f).addScaledVector(right, r);
    }
  }

  const isBoosting = keys.has('ShiftLeft') || keys.has('ShiftRight') || touchDirs.boost;

  // Update simulation systems
  world.update(dt, elapsed);
  bot.update(dt, elapsed, moveInput, isBoosting);
  traffic.update(dt, elapsed, bot.getPosition(), bot.radius);
  if (gameStarted) {
    delivery.update(dt, elapsed);
  }

  // Update Camera (Scenic title orbit OR smooth follow with hero lid-open close-up!)
  const bp = bot.getPosition();
  if (!gameStarted) {
    const titleAngle = 0.55 + Math.sin(elapsed * 0.25) * 0.45;
    const dist = 10.5;
    camera.position.set(
      bp.x + Math.sin(titleAngle) * dist,
      bp.y + 5.2,
      bp.z + Math.cos(titleAngle) * dist
    );
    camera.lookAt(bp.x + 2.8, bp.y + 1.0, bp.z + 2.4);
  } else {
    const closeUp = delivery.isCloseUpSequenceActive() || bot.manualLidToggle;
    const desiredDist = closeUp ? 5.6 : camState.targetDist;
    const desiredPitch = closeUp ? 0.44 : camState.pitch;

    camState.distance = THREE.MathUtils.lerp(camState.distance, desiredDist, 1 - Math.exp(-5.5 * dt));

    const horiz = Math.cos(desiredPitch) * camState.distance;
    const vert = Math.sin(desiredPitch) * camState.distance;

    const desiredCamPos = new THREE.Vector3(
      bp.x + Math.sin(camState.yaw) * horiz,
      bp.y + 1.1 + vert,
      bp.z + Math.cos(camState.yaw) * horiz
    );
    camera.position.lerp(desiredCamPos, 1 - Math.exp(-7.5 * dt));

    const targetLook = new THREE.Vector3(bp.x, bp.y + 0.72, bp.z);
    camState.currentLook.lerp(targetLook, 1 - Math.exp(-9.0 * dt));
    camera.lookAt(camState.currentLook);
  }

  // Update HUD distance, crosswalk live status banner, and minimap at ~20Hz
  uiSyncAccum += dt;
  if (gameStarted && uiSyncAccum >= 0.05) {
    uiSyncAccum = 0;

    const snap = delivery.getOrderSnapshot();
    if (snap) {
      orderDist.textContent = `${Math.round(snap.distance)}m`;
    }
    btnLid.classList.toggle('active', bot.lidTargetOpen > 0.5);

    const cw = traffic.getRobotCrosswalkStatus(bp.x, bp.z);
    if (cw) {
      cwBanner.classList.remove('hidden');
      const sec = Math.ceil(cw.remaining);
      cwTime.textContent = `${sec}초`;
      if (cw.walkState === 'green') {
        cwDot.className = `cw-dot green ${cw.blinking ? 'blink' : ''}`;
        cwText.textContent = cw.blinking
          ? '초록불 깜빡임 · 서둘러 건너거나 다음 신호를 기다려요!'
          : '보행자 초록불 · 안전하게 횡단보도를 건너세요!';
      } else {
        cwDot.className = 'cw-dot red';
        cwText.textContent = cw.insideRoad
          ? '보행자 빨간불 · 다가오는 차를 피해 빠르게 인도로 이동해요!'
          : '보행자 빨간불 · 잠시 기다렸다가 안전하게 건너요!';
      }
    } else {
      cwBanner.classList.add('hidden');
    }

    minimap.render(bot, traffic, delivery, elapsed);
  }

  renderer.render(scene, camera);
}

animate();
