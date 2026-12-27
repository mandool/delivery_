import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './style.css';
import { UPGRADES } from './config/worldData.js';
import { GangnamWorld } from './world/GangnamWorld.js';
import { TrafficSystem } from './systems/TrafficSystem.js';
import { DeliveryBot } from './entities/DeliveryBot.js';
import { DeliveryManager } from './systems/DeliveryManager.js';
import { EventManager } from './systems/EventManager.js';
import { BattleManager } from './systems/BattleManager.js';
import { ImpactFX } from './systems/ImpactFX.js';
import { SoundManager } from './systems/SoundManager.js';
import { Minimap } from './ui/Minimap.js';

// DOM Elements
const container = document.getElementById('canvas-container');
const titleOverlay = document.getElementById('title-overlay');
const startBtn = document.getElementById('start-btn');
const loadingStatus = document.getElementById('loading-status');
const hud = document.getElementById('hud');

const energyText = document.getElementById('energy-text');
const energyBars = document.getElementById('energy-bars');
const cargoCount = document.getElementById('cargo-count');
const ordersList = document.getElementById('orders-list');
const taxiCard = document.getElementById('taxi-card');
const taxiTimer = document.getElementById('taxi-timer');
const taxiDest = document.getElementById('taxi-dest');
const gameOverOverlay = document.getElementById('gameover-overlay');
const goDelivered = document.getElementById('go-delivered');
const goPassengers = document.getElementById('go-passengers');
const goPoints = document.getElementById('go-points');
const restartBtn = document.getElementById('restart-btn');
const offerCard = document.getElementById('offer-card');
const offerReward = document.getElementById('offer-reward');
const offerIcon = document.getElementById('offer-icon');
const offerItem = document.getElementById('offer-item');
const offerRoute = document.getElementById('offer-route');
const btnOfferAccept = document.getElementById('btn-offer-accept');
const btnOfferDecline = document.getElementById('btn-offer-decline');
const battleBar = document.getElementById('battle-bar');
const battleMy = document.getElementById('battle-my');
const battleTimer = document.getElementById('battle-timer');
const battleRival = document.getElementById('battle-rival');
const battleRivalLabel = document.getElementById('battle-rival-label');
const battleResultOverlay = document.getElementById('battle-result-overlay');
const brEmoji = document.getElementById('br-emoji');
const brTitle = document.getElementById('br-title');
const brSub = document.getElementById('br-sub');
const brMy = document.getElementById('br-my');
const brRival = document.getElementById('br-rival');
const brPoints = document.getElementById('br-points');
const brRestartBtn = document.getElementById('br-restart-btn');
const taxiOfferCard = document.getElementById('taxi-offer-card');
const taxiOfferFare = document.getElementById('taxi-offer-fare');
const taxiOfferTitle = document.getElementById('taxi-offer-title');
const taxiOfferMeta = document.getElementById('taxi-offer-meta');
const btnTaxiAccept = document.getElementById('btn-taxi-accept');
const btnTaxiDecline = document.getElementById('btn-taxi-decline');

const cwBanner = document.getElementById('crosswalk-banner');
const cwDot = document.getElementById('cw-dot');
const cwText = document.getElementById('cw-text');
const cwTime = document.getElementById('cw-time');
const toastBox = document.getElementById('toast-box');

const statPoints = document.getElementById('stat-points');
const statDelivered = document.getElementById('stat-delivered');
const statStreak = document.getElementById('stat-streak');
const statExtinguisher = document.getElementById('stat-extinguisher');
const statExtText = document.getElementById('stat-ext-text');

const quoteCard = document.getElementById('quote-card');
const quoteCustomer = document.getElementById('quote-customer');
const quoteReward = document.getElementById('quote-reward');
const quoteText = document.getElementById('quote-text');

const btnLid = document.getElementById('btn-lid');
const btnUnderground = document.getElementById('btn-underground');
const btnUpgrade = document.getElementById('btn-upgrade');
const btnSound = document.getElementById('btn-sound');
const upgradeModal = document.getElementById('upgrade-modal');
const closeUpgradeBtn = document.getElementById('close-upgrade');
const upgradeList = document.getElementById('upgrade-list');
const minimapCanvas = document.getElementById('minimap-canvas');
const zoneBadge = document.getElementById('zone-badge');

// Renderer & Scene
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();

// Realistic PBR Image-Based Lighting (IBL) for glossy car clearcoat, glass canopies & metal mullions
const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
pmremGenerator.dispose();

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.2, 300);

// Core Systems
const sound = new SoundManager();
const world = new GangnamWorld(scene);
const bot = new DeliveryBot(scene, world);
const impactFX = new ImpactFX(scene, camera);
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

let gameOver = false;

function renderEnergyUI() {
  const e = bot.energy;
  const max = bot.maxEnergy;
  energyText.textContent = `${e} / ${max}`;
  energyText.style.color = e <= 2 ? '#e84556' : e <= 5 ? '#c46c0e' : '#0e8a5c';
  energyBars.innerHTML = '';
  for (let i = 0; i < max; i++) {
    const seg = document.createElement('div');
    if (i < e) {
      seg.className = `energy-seg ${e <= 2 ? 'low' : e <= 5 ? 'warn' : ''}`;
    } else {
      seg.className = 'energy-seg empty';
    }
    energyBars.appendChild(seg);
  }
}

function triggerGameOver() {
  if (gameOver) return;
  gameOver = true;
  bot.isLocked = true;
  goDelivered.textContent = String(delivery.completedCount);
  goPassengers.textContent = String(delivery.passengersDelivered);
  goPoints.textContent = `${delivery.points} ★`;
  gameOverOverlay.classList.remove('hidden');
}

function restartGame() {
  gameOver = false;
  gameOverOverlay.classList.add('hidden');
  bot.reset();
  delivery.reset();
  eventManager.reset();
  renderEnergyUI();
  updateOrderUI(delivery.getHudSnapshot());
  showToast('다시 출발! 에너지 10/10 완전 충전 완료 ⚡', 'mint');
}

restartBtn.addEventListener('click', restartGame);

let quoteTimeout = null;
function showQuote(data) {
  quoteCustomer.textContent = data.customerName;
  const label = data.bonusLabel || '보너스';
  const bonusLabel = data.safeBonus > 0 ? ` (${label} +${data.safeBonus})` : '';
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
    if (!gameStarted || gameOver) return;
    const bp = bot.getPosition();
    const cw = traffic.getRobotCrosswalkStatus(bp.x, bp.z);
    if (cw && cw.crosswalk.axis === walkAxis) {
      sound.playCrosswalkGreen();
    }
  },
  onHonk: () => {
    if (!gameStarted || gameOver) return;
    sound.playSoftHorn();
    showToast('빵빵! 차가 지나가고 있어요, 잠시 조심해요 🚗', 'warn');
  },
  getRobotSpeed: () => bot.speed,
  onRobotBump: (pushX, pushZ, _v, damage = 1) => {
    if (!gameStarted || gameOver) return;
    const triggered = bot.applyCarBump(pushX, pushZ, damage);
    if (triggered && damage > 0) {
      sound.playBump();
      impactFX.triggerImpact(bot.getPosition(), {
        damageText: `-${damage}`,
        color: '#ff4757',
        shake: 0.22 + damage * 0.1,
        zoom: -2.4 - damage * 0.9,
      });
      impactFX.flashGroup(bot.root);
      impactFX.spawnAfterimage(bot.root, '#ff6b81');
      delivery?.notifyCarBump();
      statStreak.textContent = '0';
      renderEnergyUI();
      if (bot.energy <= 0) {
        triggerGameOver();
      } else {
        showToast(`앗! 충돌 강도 -${damage} 에너지 (${bot.energy}/${bot.maxEnergy})`, 'warn');
      }
    }
  },
});

function renderIncomingOffer(offer) {
  if (!offer) {
    offerCard.classList.add('hidden');
    return;
  }
  const lobbyTag = offer.customer.indoor ? '🏢 ' : '';
  offerIcon.textContent = offer.item.icon;
  offerItem.textContent = offer.item.name;
  offerReward.textContent = `+${offer.item.reward} ★`;
  offerRoute.textContent = `${offer.store.name} → ${lobbyTag}${offer.customer.name}`;
  offerCard.classList.remove('hidden');
}

btnOfferAccept.addEventListener('click', () => {
  sound.init();
  delivery.acceptOffer();
});

btnOfferDecline.addEventListener('click', () => {
  delivery.declineOffer();
});

function renderTaxiOffer(offer) {
  if (!offer) {
    taxiOfferCard.classList.add('hidden');
    return;
  }
  taxiOfferFare.textContent = `+${offer.stand.fare} ★`;
  taxiOfferTitle.textContent = `${offer.stand.greeting || `${offer.stand.destStation}까지 안내해주세요!`}`;
  taxiOfferMeta.textContent = `→ ${offer.stand.destStation} (${offer.dist}m) · 제한시간 ${offer.maxTime}초`;
  taxiOfferCard.classList.remove('hidden');
}

btnTaxiAccept.addEventListener('click', () => {
  sound.init();
  delivery.acceptTaxiOffer();
});

btnTaxiDecline.addEventListener('click', () => {
  delivery.declineTaxiOffer();
});

delivery = new DeliveryManager(scene, world, bot, traffic, sound, {
  onOfferChange: (offer) => renderIncomingOffer(offer),
  onTaxiOfferChange: (offer) => renderTaxiOffer(offer),
  onOrdersUpdate: (snap) => updateOrderUI(snap),
  onStatusToast: (msg, tone) => showToast(msg, tone),
  onDeliveryComplete: (data) => showQuote(data),
  onPointsChange: (pts, count, streak) => {
    statPoints.textContent = String(pts);
    statDelivered.textContent = String(count);
    statStreak.textContent = String(streak);
    renderUpgrades();
  },
});

const eventManager = new EventManager(scene, world, bot, delivery, sound, {
  onStatusToast: (msg, tone) => showToast(msg, tone),
  onPointsChange: (pts, count, streak) => {
    statPoints.textContent = String(pts);
    statDelivered.textContent = String(count);
    statStreak.textContent = String(streak);
    renderUpgrades();
  },
  onStateChange: (st) => {
    if (statExtinguisher && statExtText) {
      statExtinguisher.style.opacity = st.hasExtinguisher ? '1' : '0.45';
      statExtText.textContent = st.hasExtinguisher ? '보유' : '없음';
    }
  },
  onThiefHit: () => {
    impactFX.triggerImpact(bot.getPosition(), { damageText: '-1', color: '#ff4757' });
    impactFX.flashGroup(bot.root);
    impactFX.spawnAfterimage(bot.root, '#ff6b81');
    renderEnergyUI();
    if (bot.energy <= 0) {
      triggerGameOver();
    } else {
      showToast(`🦹 도둑의 반격! 에너지가 깎였어요 (${bot.energy}/${bot.maxEnergy})`, 'warn');
    }
  },
  onThiefDamaged: (thiefGroup) => {
    impactFX.triggerImpact(thiefGroup.position, { damageText: '-1!', color: '#ffd32a', shake: 0.22, zoom: -2.4 });
    impactFX.flashGroup(thiefGroup);
    impactFX.spawnAfterimage(thiefGroup, '#ffd32a');
  },
  onEnergyChange: () => {
    renderEnergyUI();
  },
});
delivery.eventManager = eventManager;

let selectedMode = 'free';
document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedMode = btn.dataset.mode;
  });
});

function renderBattleUI(st) {
  if (!st || !st.active) {
    battleBar?.classList.add('hidden');
    return;
  }
  battleBar.classList.remove('hidden');
  battleMy.textContent = String(st.myScore);
  battleRival.textContent = String(st.rivalScore);
  battleRivalLabel.textContent = st.mode === 'online' ? '온라인' : 'CPU';
  const m = Math.floor(st.timeLeft / 60);
  const s = Math.floor(st.timeLeft % 60);
  battleTimer.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const battleManager = new BattleManager(scene, world, bot, delivery, sound, {
  onBattleUpdate: (st) => renderBattleUI(st),
  onBattleFinish: (st) => {
    bot.isLocked = true;
    const win = st.myScore > st.rivalScore;
    const draw = st.myScore === st.rivalScore;
    brEmoji.textContent = win ? '🏆' : draw ? '🤝' : '😅';
    brTitle.textContent = win ? 'VICTORY!' : draw ? 'DRAW!' : 'DEFEAT!';
    brTitle.style.color = win ? '#16b87b' : draw ? '#f59e0b' : '#e84556';
    brSub.textContent = win ? '3분 배달 대결에서 승리했어요!' : draw ? '아슬아슬한 무승부!' : '다음엔 더 빠르게 배달해보세요!';
    brMy.textContent = String(st.myScore);
    brRival.textContent = String(st.rivalScore);
    brPoints.textContent = `${delivery.points} ★`;
    battleResultOverlay.classList.remove('hidden');
  },
});

delivery.battleManager = battleManager;

brRestartBtn?.addEventListener('click', () => {
  battleResultOverlay.classList.add('hidden');
  bot.reset();
  delivery.reset();
  eventManager.reset();
  battleManager.startMode(selectedMode);
  renderEnergyUI();
  updateOrderUI(delivery.getHudSnapshot());
});

function updateOrderUI(snap) {
  if (!snap) return;
  cargoCount.textContent = `${snap.orders.length}/${snap.maxCargo}`;

  if (snap.orders.length === 0) {
    ordersList.innerHTML = `<div class="order-empty">곧 새 배달 주문이 도착해요! 주문이 오면 <strong>수락(F)</strong>을 눌러 매장에서 픽업하세요.</div>`;
  } else {
    ordersList.innerHTML = '';
    for (const o of snap.orders) {
      const isPickup = o.status === 'TO_PICKUP';
      const sec = Math.max(0, Math.ceil(o.timeLeft));
      const chipCls = sec <= 15 ? 'danger' : sec <= 35 ? 'warn' : '';
      const tagHtml = isPickup
        ? `<span class="order-tag pickup">픽업</span>`
        : o.indoor
          ? `<span class="order-tag lobby">🏢 로비</span>`
          : '';
      const destText = isPickup
        ? `${o.storeName} (${o.dist}m)`
        : `${o.customerName} (${o.dist}m)`;
      const row = document.createElement('div');
      row.className = 'order-mini-row';
      row.innerHTML = `
        <div class="order-mini-left">
          <span class="order-mini-emoji">${o.item.icon}</span>
          <div style="min-width:0">
            <div class="order-mini-title">${tagHtml}${o.item.name}</div>
            <div class="order-mini-dest">→ ${destText}</div>
          </div>
        </div>
        <span class="timer-chip ${chipCls}">${sec}초</span>
      `;
      ordersList.appendChild(row);
    }
  }

  if (snap.passenger) {
    taxiCard.classList.remove('hidden');
    const sec = Math.max(0, Math.ceil(snap.passenger.timeLeft));
    taxiTimer.textContent = `${sec}초`;
    taxiTimer.className = `timer-chip ${sec <= 15 ? 'danger' : sec <= 35 ? 'warn' : ''}`;
    taxiDest.textContent = `목적지: ${snap.passenger.destStation} (${snap.passenger.dist}m)`;
  } else {
    taxiCard.classList.add('hidden');
  }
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

  if (code === 'KeyF') {
    if (delivery.acceptTaxiOffer()) return;
    if (delivery.acceptOffer()) return;
  }

  if (code === 'Enter') {
    if (world.inUnderground) {
      if (Math.abs(bot.getPosition().x) > 20) {
        world.exitUnderground(bot.root);
        showToast('🏙️ 지상으로 올라왔어요!', 'mint');
      }
    } else {
      const bp = bot.getPosition();
      const ex = world.getNearestSubwayExit(bp.x, bp.z);
      if (ex) {
        world.enterUnderground(bot.root);
        showToast(`🚇 ${ex.stationName} 지하상가로 내려왔어요!`, 'mint');
      }
    }
    return;
  }

  if (code === 'KeyE') {
    const opened = bot.toggleManualLid();
    btnLid.classList.toggle('active', opened);
    sound.playLidSlide(opened);
    showToast(opened ? '로봇 뚜껑을 슬라이드해서 열었어요!' : '로봇 뚜껑을 닫았어요!', 'mint');
  } else if (code === 'Space') {
    sound.init();
    if (eventManager.hasExtinguisher) {
      eventManager.sprayWater();
    } else {
      sound.playRobotBeep();
      bot.triggerHappy();
      const bp = bot.getPosition();
      world.waveNearbyWalkers(bp.x, bp.z);
      showToast('삐빅~ 강남역 시민들에게 인사했어요 ^^', 'mint');
    }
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

btnUnderground?.addEventListener('click', () => {
  if (world.inUnderground) {
    world.exitUnderground(bot.root);
    showToast('🏙️ 지상으로 올라왔어요!', 'mint');
  } else {
    const bp = bot.getPosition();
    const ex = world.getNearestSubwayExit(bp.x, bp.z);
    if (ex) {
      world.enterUnderground(bot.root);
      showToast(`🚇 ${ex.stationName} 지하상가로 내려왔어요!`, 'mint');
    }
  }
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

// Smooth Analog Virtual Joystick Controls
const joystickZone = document.getElementById('joystick-zone');
const joystickKnob = document.getElementById('joystick-knob');
const joystickVec = { x: 0, y: 0, activeId: null };

function updateJoystickFromPointer(clientX, clientY) {
  const rect = joystickZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.36;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    dx = (dx / dist) * maxR;
    dy = (dy / dist) * maxR;
  }
  joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  joystickVec.x = dx / maxR;
  joystickVec.y = dy / maxR;
}

function resetJoystick() {
  joystickVec.x = 0;
  joystickVec.y = 0;
  joystickVec.activeId = null;
  joystickKnob.style.transform = 'translate(-50%, -50%)';
}

joystickZone.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  joystickVec.activeId = e.pointerId;
  joystickZone.setPointerCapture?.(e.pointerId);
  updateJoystickFromPointer(e.clientX, e.clientY);
});

joystickZone.addEventListener('pointermove', (e) => {
  if (joystickVec.activeId !== e.pointerId) return;
  e.preventDefault();
  updateJoystickFromPointer(e.clientX, e.clientY);
});

joystickZone.addEventListener('pointerup', (e) => {
  if (joystickVec.activeId !== e.pointerId) return;
  resetJoystick();
});

joystickZone.addEventListener('pointercancel', () => {
  resetJoystick();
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
  // Request landscape orientation on supported mobile browsers
  if (screen.orientation && typeof screen.orientation.lock === 'function') {
    screen.orientation.lock('landscape').catch(() => {});
  }
  titleOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  renderEnergyUI();
  updateOrderUI(delivery.getHudSnapshot());
  battleManager.startMode(selectedMode);
  showToast(
    selectedMode === 'free'
      ? '강남·역삼·신논현·언주 시작! 주문 수락(F) & 일본인 관광객 길 안내 🇯🇵'
      : `⏱️ 3분 ${selectedMode === 'online' ? '온라인' : 'CPU'} 배달 대결 시작!`,
    'mint'
  );
}

startBtn.addEventListener('click', startGame);

// Load deliverybot2.glb
bot
  .loadModel('/models/deliverybot2.glb')
  .then(() => {
    modelReady = true;
    startBtn.disabled = false;
    loadingStatus.textContent = 'deliverybot2 준비 완료! 언제든 출발할 수 있어요 ✨';
    renderEnergyUI();
    updateOrderUI(delivery.getHudSnapshot());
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
  const rawDt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  const inHitStop = impactFX.update(rawDt);
  const dt = inHitStop ? 0 : rawDt;

  // Gather camera-relative movement vector
  const moveInput = new THREE.Vector3();
  if (gameStarted && upgradeModal.classList.contains('hidden')) {
    let f = 0;
    let r = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) r += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) r -= 1;

    // Add smooth analog virtual joystick input (mobile)
    if (Math.abs(joystickVec.x) > 0.06 || Math.abs(joystickVec.y) > 0.06) {
      r += joystickVec.x;
      f -= joystickVec.y;
    }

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

  // Spawn subtle afterimage trail when boosting or knocked back
  if (gameStarted && !inHitStop && (isBoosting || bot.bumpVelocity.lengthSq() > 4)) {
    bot.afterimageTimer -= dt;
    if (bot.afterimageTimer <= 0) {
      bot.afterimageTimer = 0.07;
      impactFX.spawnAfterimage(bot.root, isBoosting ? '#34f5a7' : '#ff6b81');
    }
  }

  // Update simulation systems
  world.update(dt, elapsed);
  bot.update(dt, elapsed, gameOver ? new THREE.Vector3() : moveInput, isBoosting && !gameOver);
  world.updateShadowFocus(bot.getPosition().x, bot.getPosition().z);
  traffic.update(dt, elapsed, bot.getPosition(), bot.radius);
  if (gameStarted && !gameOver) {
    delivery.update(dt, elapsed);
    eventManager.update(dt, elapsed);
    battleManager.update(dt, elapsed);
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

  // Update HUD timers, crosswalk live status banner, and 4-station minimap at ~10Hz
  uiSyncAccum += dt;
  if (gameStarted && uiSyncAccum >= 0.1) {
    uiSyncAccum = 0;

    updateOrderUI(delivery.getHudSnapshot());
    btnLid.classList.toggle('active', bot.lidTargetOpen > 0.5);

    const cw = traffic.getRobotCrosswalkStatus(bp.x, bp.z);
    if (cw) {
      cwBanner.classList.remove('hidden');
      const sec = Math.ceil(cw.remaining);
      cwTime.textContent = `${sec}초`;
      if (cw.walkState === 'green') {
        cwDot.className = `cw-dot green ${cw.blinking ? 'blink' : ''}`;
        cwText.textContent = cw.blinking
          ? `${cw.crosswalk.station} 초록불 깜빡임 · 서둘러 건너세요!`
          : `${cw.crosswalk.station} 보행자 초록불 · 안전하게 건너세요!`;
      } else {
        cwDot.className = 'cw-dot red';
        cwText.textContent = cw.insideRoad
          ? `${cw.crosswalk.station} 빨간불 · 빠르게 인도로 이동해요!`
          : `${cw.crosswalk.station} 빨간불 · 신호를 기다려요!`;
      }
    } else {
      cwBanner.classList.add('hidden');
    }

    if (btnUnderground) {
      if (world.inUnderground) {
        btnUnderground.classList.remove('hidden');
        btnUnderground.textContent = '🏙️ 지상 올라가기';
      } else {
        const nearEx = world.getNearestSubwayExit(bp.x, bp.z);
        if (nearEx) {
          btnUnderground.classList.remove('hidden');
          btnUnderground.textContent = '🚇 지하상가 (Enter)';
        } else {
          btnUnderground.classList.add('hidden');
        }
      }
    }

    if (zoneBadge) {
      if (world.inUnderground) {
        zoneBadge.textContent = '지하상가';
      } else {
        const north = bp.z < -78;
        const east = bp.x > 88;
        if (Math.abs(bp.x) < 38 && Math.abs(bp.z) < 38) zoneBadge.textContent = '강남역';
        else if (Math.abs(bp.x - 175) < 38 && Math.abs(bp.z) < 38) zoneBadge.textContent = '역삼역';
        else if (Math.abs(bp.x) < 38 && Math.abs(bp.z + 155) < 38) zoneBadge.textContent = '신논현역';
        else if (Math.abs(bp.x - 175) < 38 && Math.abs(bp.z + 155) < 38) zoneBadge.textContent = '언주역';
        else if (Math.abs(bp.z) < 22) zoneBadge.textContent = '테헤란로';
        else if (Math.abs(bp.z + 155) < 22) zoneBadge.textContent = '봉은사로';
        else if (Math.abs(bp.x) < 24) zoneBadge.textContent = '강남대로';
        else if (Math.abs(bp.x - 175) < 24) zoneBadge.textContent = '논현로';
        else zoneBadge.textContent = north ? (east ? '언주역' : '신논현역') : (east ? '역삼역' : '강남역');
      }
    }

    minimap.render(bot, traffic, delivery, elapsed);
    renderBattleUI(battleManager.getHudState());
  }

  renderer.render(scene, camera);
}

animate();
