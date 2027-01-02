import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createPBRSystem } from './graphics/pbrTextures.js';
import { createEnvironmentAndPostFX } from './graphics/postProcessing.js';
import { createRoadGraph } from './sim/roadGraph.js';
import { buildGangnamWorld } from './world/gangnamWorld.js';
import { createFleetSimulation } from './sim/fleetSimulation.js';

async function bootstrap() {
  const container = document.getElementById('canvas-container');
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingStatus = document.getElementById('loading-status');

  // 1. Initialize WebGLRenderer with Optimized PixelRatio (1.5 desktop / 1.25 mobile) & ACESFilmic Tone Mapping
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const maxDpr = window.innerWidth <= 960 ? 1.25 : 1.5;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 1.0, 9500);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.screenSpacePanning = false; // Pan smoothly along the horizontal ground plane!
  controls.panSpeed = 1.15;
  controls.rotateSpeed = 0.72;
  // PC: Left Click = Pan (카메라 이동), Right Click = Rotate (회전), Wheel = Zoom
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.PAN,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.ROTATE,
  };
  // Mobile: 1-Finger Drag = Pan (카메라 이동), 2-Finger Pinch/Twist = Zoom & Rotate (회전)
  controls.touches = {
    ONE: THREE.TOUCH.PAN,
    TWO: THREE.TOUCH.DOLLY_ROTATE,
  };
  controls.maxPolarAngle = Math.PI * 0.475;
  controls.minDistance = 8;
  controls.maxDistance = 3800;

  // 2. Synthesize Procedural Noise + Normal + Roughness + AO PBR Materials & Post-FX (SSAO + Bloom)
  loadingStatus.textContent = 'Procedural Noise · Normal Map · Roughness Map · AO 생성 중...';
  await new Promise((r) => setTimeout(r, 20));
  const pbr = createPBRSystem(renderer);
  const postFX = createEnvironmentAndPostFX(renderer, scene, camera);

  // 3. Load Real Gangnam Road Network JSON (1,325 roads, 19 subway stations, 168 parks)
  loadingStatus.textContent = '강남구 1,325개 실제 도로망 및 지하철·공원 데이터 로딩 중...';
  const resp = await fetch('/data/gangnam_map.json');
  const mapData = await resp.json();

  const roadGraph = createRoadGraph(mapData);
  const world = buildGangnamWorld(scene, mapData, roadGraph, pbr);

  // 4. Load `deliverybot2.glb` & Start 14-Robot Autonomous Fleet Simulation
  loadingStatus.textContent = 'deliverybot2.glb 자율주행 플릿 및 신호등·장애물 회피 엔진 초기화 중...';
  const fleet = await createFleetSimulation(scene, world, roadGraph, pbr);

  // 5. Camera View Modes & Smooth Transitions
  let cameraMode = 'FREE'; // 'FREE' | 'FOLLOW' | 'FPV'
  let camTransition = null;
  const fpvHudEl = document.getElementById('fpv-hud');

  function flyCameraTo(targetX, targetY, targetZ, camX, camY, camZ, duration = 0.95) {
    cameraMode = 'FREE';
    controls.enabled = true;
    fpvHudEl.classList.add('hidden');
    updateCameraButtons();
    camTransition = {
      elapsed: 0,
      duration,
      startPos: camera.position.clone(),
      startTarget: controls.target.clone(),
      endPos: new THREE.Vector3(camX, camY, camZ),
      endTarget: new THREE.Vector3(targetX, targetY, targetZ),
    };
  }

  // Default Opening View:
  // Desktop: Close-up Image 1 Gangnam Station NE Corner Streetscape
  // Mobile (<= 960px): Wider elevated SW-to-NE portrait framing showing the full Gangnam Station intersection, 4 crosswalks, 강남 브루 카페, and white paths behind!
  function getHeroCameraPose() {
    if (window.innerWidth <= 960) {
      return {
        target: [-858, 1.5, 668],
        pos: [-965, 118, 795],
      };
    }
    return {
      target: [-852, 1.5, 654],
      pos: [-890, 34, 694],
    };
  }

  const initPose = getHeroCameraPose();
  controls.target.set(...initPose.target);
  camera.position.set(...initPose.pos);
  controls.update();

  // Toast helper
  const toastEl = document.getElementById('event-toast');
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 3800);
  }

  // 6. Wire Up HUD Controls, Camera Presets, Chaos Edge-Cases, PBR Inspector & Customer Smartphone App
  const btnHero = document.getElementById('cam-gangnam-hero');
  const btnOverview = document.getElementById('cam-overview');
  const btnFollow = document.getElementById('cam-follow');
  const btnFpv = document.getElementById('cam-fpv');

  function updateCameraButtons(activeId = null) {
    [btnHero, btnOverview, btnFollow, btnFpv].forEach((b) => b.classList.remove('active'));
    if (cameraMode === 'FOLLOW') btnFollow.classList.add('active');
    else if (cameraMode === 'FPV') btnFpv.classList.add('active');
    else if (activeId) document.getElementById(activeId)?.classList.add('active');
  }

  btnHero.addEventListener('click', () => {
    const pose = getHeroCameraPose();
    flyCameraTo(...pose.target, ...pose.pos);
    updateCameraButtons('cam-gangnam-hero');
    showToast('📍 강남역 사거리 (강남 브루 카페 · 11번출구 · 횡단보도) 스트리트 뷰');
  });

  btnOverview.addEventListener('click', () => {
    flyCameraTo(0, 0, 40, 0, 2450, 1180, 1.15);
    updateCameraButtons('cam-overview');
    showToast('🗺️ 강남구 전역 3D 광역 관제 뷰 (신사~강남~코엑스~한티 1,325개 전 도로망)');
  });

  btnFollow.addEventListener('click', () => {
    camTransition = null;
    cameraMode = 'FOLLOW';
    controls.enabled = true;
    fpvHudEl.classList.add('hidden');
    updateCameraButtons('cam-follow');
    showToast(`🎥 ${fleet.simState.selectedRobotId} 3인칭 자율주행 추적 카메라 활성화`);
  });

  function enterFPVMode() {
    camTransition = null;
    cameraMode = 'FPV';
    controls.enabled = false;
    fpvHudEl.classList.remove('hidden');
    updateCameraButtons('cam-fpv');
    showToast(`👁️ ${fleet.simState.selectedRobotId} 1인칭 자율주행 시점(FPV) 탑승! (ESC로 해제)`);
  }

  function exitFPVMode() {
    if (cameraMode !== 'FPV') return;
    cameraMode = 'FOLLOW';
    controls.enabled = true;
    fpvHudEl.classList.add('hidden');
    updateCameraButtons('cam-follow');
    const sel = fleet.robots.find((r) => r.id === fleet.simState.selectedRobotId);
    if (sel) {
      camera.position.set(sel.visual.root.position.x - 16, 14, sel.visual.root.position.z + 18);
    }
  }

  btnFpv.addEventListener('click', () => {
    if (cameraMode === 'FPV') exitFPVMode();
    else enterFPVMode();
  });

  document.getElementById('btn-exit-fpv').addEventListener('click', exitFPVMode);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && cameraMode === 'FPV') exitFPVMode();
  });

  controls.addEventListener('start', () => {
    camTransition = null;
  });

  const spotCoords = {
    yeoksam: { name: '역삼역 GS타워 사거리', x: -35, z: 356 },
    seolleung: { name: '선릉역 · 선정릉 세계문화유산', x: 1025, z: -52 },
    sinnonhyeon: { name: '신논현역 교보타워 사거리', x: -1110, z: -60 },
    coex: { name: '봉은사역 · 코엑스 무역센터', x: 1988, z: -1095 },
    hanti: { name: '한티역 · 대치동 학원가', x: 1375, z: 858 },
    sinsa: { name: '신사역 · 논현역 강남대로', x: -1405, z: -788 },
  };

  document.querySelectorAll('.chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sp = spotCoords[btn.dataset.spot];
      if (!sp) return;
      flyCameraTo(sp.x, 1.5, sp.z, sp.x - 46, 44, sp.z + 52);
      showToast(`📍 ${sp.name} 허브로 카메라 이동`);
    });
  });

  // Dispatch Algorithm Switcher (Concept ②)
  const btnSingle = document.getElementById('btn-dispatch-single');
  const btnBundle = document.getElementById('btn-dispatch-bundle');
  btnSingle.addEventListener('click', () => {
    fleet.simState.dispatchMode = 'SINGLE';
    btnSingle.classList.add('active');
    btnBundle.classList.remove('active');
    showToast('⚡ 배차 알고리즘 전환: [최근접 단건 배차] — 개별 주문 최단 시간 직행');
  });
  btnBundle.addEventListener('click', () => {
    fleet.simState.dispatchMode = 'BUNDLE';
    btnBundle.classList.add('active');
    btnSingle.classList.remove('active');
    fleet.createOrder(world.stores[0]);
    fleet.createOrder(world.stores[0]);
    fleet.runDispatchCycle();
    showToast('📦 배차 알고리즘 전환: [다건 묶음 배차] — 동일·인접 매장 2건 동시 적재로 건당 수익 극대화!');
  });

  // 3D Bottleneck & Order Heatmap Toggle
  const btnHeatmap = document.getElementById('btn-heatmap');
  btnHeatmap.addEventListener('click', () => {
    fleet.simState.showHeatmap = !fleet.simState.showHeatmap;
    btnHeatmap.classList.toggle('active', fleet.simState.showHeatmap);
    showToast(
      fleet.simState.showHeatmap
        ? '🔥 3D 병목·주문 핫스팟 히트맵 활성화 (매장 대기열 및 신호대기 밀집도 시각화)'
        : '병목 히트맵 오버레이 해제'
    );
  });

  // Simulation Speed Controls
  document.querySelectorAll('.spd-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.spd-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const spd = Number(btn.dataset.speed);
      if (spd === 0) {
        fleet.simState.paused = true;
      } else {
        fleet.simState.paused = false;
        fleet.simState.speedMultiplier = spd;
      }
    });
  });

  // Chaos Engineering & Edge-Case Buttons
  document.getElementById('btn-chaos-order').addEventListener('click', () => {
    const selRobot = fleet.robots.find((r) => r.id === fleet.simState.selectedRobotId);
    const nearStore = selRobot?.activeStore || world.stores[0];
    const ord = fleet.createOrder(nearStore);
    fleet.runDispatchCycle();
    showToast(`➕ 신규 주문 [${ord.id}] ${ord.store.name} → ${ord.customerPlace} 배차 발주!`);
  });

  const btnPeak = document.getElementById('btn-chaos-peak');
  btnPeak.addEventListener('click', () => {
    fleet.simState.peakTimeMode = !fleet.simState.peakTimeMode;
    btnPeak.classList.toggle('toggled', fleet.simState.peakTimeMode);
    if (fleet.simState.peakTimeMode) {
      // Burst 5 orders at 강남 브루 카페 so robots visibly form a multi-robot pickup queue!
      for (let i = 0; i < 5; i++) fleet.createOrder(world.stores[0]);
      fleet.runDispatchCycle();
      flyCameraTo(world.stores[0].x, 1.5, world.stores[0].z + 8, world.stores[0].x - 26, 24, world.stores[0].z + 34);
      showToast('🍔 점심 12시 피크타임 발동! 인기 매장 앞 2슬롯 만차 및 로봇 픽업 대기열이 형성됩니다!');
    } else {
      showToast('점심 피크타임 폭주 모드 해제');
    }
  });

  const btnRain = document.getElementById('btn-chaos-rain');
  const rngWet = document.getElementById('rng-wet');
  const valWet = document.getElementById('val-wet');
  btnRain.addEventListener('click', () => {
    fleet.simState.rainMode = !fleet.simState.rainMode;
    btnRain.classList.toggle('toggled', fleet.simState.rainMode);
    const wetVal = fleet.simState.rainMode ? 0.92 : 0.0;
    pbr.applySettings({ wetness: wetVal });
    rngWet.value = String(wetVal);
    valWet.textContent = `${Math.round(wetVal * 100)}%`;
    postFX.applyAtmosphere(postFX.state.timePreset, fleet.simState.rainMode);
    showToast(
      fleet.simState.rainMode
        ? '🌧️ 갑작스러운 폭우 발생! PBR 아스팔트 젖은 노면 반사 활성화 · 로봇 안전속도 30% 감속 · 주문량 2배!'
        : '🌤️ 기상 호전 — 정상 건조 노면 및 표준 주행속도 복귀'
    );
  });

  document.getElementById('btn-chaos-construction').addEventListener('click', () => {
    const res = fleet.triggerConstructionAhead();
    if (res) {
      fleet.simState.selectedRobotId = res.robot.id;
      flyCameraTo(res.x, 1.2, res.z, res.x - 28, 28, res.z + 32, 0.75);
      showToast(`🚧 [${res.robot.id}] 전방 도로 공사 발생! 실시간 A* 우회 경로를 재탐색합니다.`);
    }
  });

  document.getElementById('btn-chaos-pedestrian').addEventListener('click', () => {
    const r = fleet.triggerPedestrianObstacle();
    cameraMode = 'FOLLOW';
    updateCameraButtons('cam-follow');
    showToast(`🚶 [${r.id}] 전방 돌발 보행자 출현! LiDAR 주황색 스캔 및 측면 회피 기동을 확인하세요.`);
  });

  document.getElementById('btn-chaos-battery').addEventListener('click', () => {
    const r = fleet.triggerLowBatteryEmergency();
    cameraMode = 'FOLLOW';
    updateCameraButtons('cam-follow');
    showToast(`🔋 [${r.id}] 배터리 15% 방전 경보! 가장 가까운 무선 충전 스테이션으로 긴급 복귀합니다.`);
  });

  // Sync SSAO checkbox with mobile performance default
  const chkSsao = document.getElementById('chk-ssao-enable');
  if (chkSsao) chkSsao.checked = postFX.ssaoPass.userEnabled;

  // 🛍️ 배민·쿠팡이츠 스타일: 내 주문 로봇만 보기 (고객 모드)
  const btnCustomerMode = document.getElementById('btn-customer-mode');
  const btnAppCustomerFocus = document.getElementById('btn-app-customer-focus');
  const mobBtnCustomer = document.getElementById('mob-btn-customer');
  const customerBanner = document.getElementById('customer-mode-banner');

  function toggleCustomerOnlyMode(forceState = null) {
    const next = forceState !== null ? forceState : !fleet.simState.customerOnlyMode;
    const myRobot = fleet.setCustomerOnlyMode(next);
    document.body.classList.toggle('customer-only', next);
    btnCustomerMode?.classList.toggle('active', next);
    btnAppCustomerFocus?.classList.toggle('active', next);
    mobBtnCustomer?.classList.toggle('active', next);
    customerBanner?.classList.toggle('hidden', !next);

    if (btnAppCustomerFocus) {
      btnAppCustomerFocus.textContent = next
        ? '🔁 전체 관제탑 모드로 돌아가기'
        : '🔍 내 배달로봇 따라가기';
    }

    if (next && myRobot) {
      // Show customer smartphone tracker on desktop, keep 3D clear on mobile (can tap 고객앱 anytime)
      if (window.innerWidth > 960) setPhoneVisible(true);
      else setPhoneVisible(false);
      fleetStatusDrawer.classList.add('hidden');
      pbrDrawer.classList.add('hidden');
      leftPanelEl.classList.remove('mobile-open');
      camTransition = null;
      cameraMode = 'FOLLOW';
      controls.enabled = true;
      fpvHudEl.classList.add('hidden');
      updateCameraButtons('cam-follow');
      camera.position.set(myRobot.x - 22, 22, myRobot.z + 24);
      controls.target.set(myRobot.x, 1.2, myRobot.z);
      showToast(`🛍️ 고객 모드 활성화! 내 주문을 배달하는 [${myRobot.id}]만 실시간 추적합니다`);
    } else {
      showToast('🛰️ 전체 강남 관제탑 모드로 복귀했습니다');
    }
  }

  btnCustomerMode?.addEventListener('click', () => toggleCustomerOnlyMode());
  btnAppCustomerFocus?.addEventListener('click', () => toggleCustomerOnlyMode());
  mobBtnCustomer?.addEventListener('click', () => toggleCustomerOnlyMode());
  document.getElementById('btn-exit-customer-mode')?.addEventListener('click', () => toggleCustomerOnlyMode(false));

  // Live Robot Fleet Status Dashboard Toggle (Desktop Top Bar + Mobile Top Floating Button)
  const fleetStatusDrawer = document.getElementById('fleet-status-drawer');
  const btnFleetStatus = document.getElementById('btn-fleet-status');
  const btnMobileStatus = document.getElementById('btn-mobile-status');

  function toggleFleetStatusDrawer() {
    const willOpen = fleetStatusDrawer.classList.contains('hidden');
    fleetStatusDrawer.classList.toggle('hidden', !willOpen);
    btnFleetStatus?.classList.toggle('active', willOpen);
    if (willOpen && window.innerWidth <= 960) {
      setPhoneVisible(false);
      leftPanelEl.classList.remove('mobile-open');
      mobBtnControls.classList.remove('active');
      pbrDrawer.classList.add('hidden');
      mobBtnPbr.classList.remove('active');
    }
  }

  btnFleetStatus?.addEventListener('click', toggleFleetStatusDrawer);
  btnMobileStatus?.addEventListener('click', toggleFleetStatusDrawer);
  document.getElementById('btn-close-fleet-status')?.addEventListener('click', () => {
    fleetStatusDrawer.classList.add('hidden');
    btnFleetStatus?.classList.remove('active');
  });

  // PBR Graphics Inspector Controls
  const pbrDrawer = document.getElementById('pbr-drawer');
  document.getElementById('btn-pbr-panel').addEventListener('click', () => {
    pbrDrawer.classList.toggle('hidden');
  });
  document.getElementById('btn-close-pbr').addEventListener('click', () => {
    pbrDrawer.classList.add('hidden');
  });

  document.getElementById('chk-pbr-enable').addEventListener('change', (e) => {
    pbr.applySettings({ pbrEnabled: e.target.checked });
    showToast(
      e.target.checked
        ? '🎨 Procedural Noise + Normal + Roughness + AO 텍스처 활성화'
        : 'PBR 프로시저럴 텍스처 OFF (단색 기본 셰이딩 비교 모드)'
    );
  });

  document.getElementById('chk-ssao-enable').addEventListener('change', (e) => {
    postFX.setSSAOEnabled(e.target.checked);
  });

  document.getElementById('chk-ssao-debug').addEventListener('change', (e) => {
    postFX.setSSAOOutputMode(e.target.checked);
    showToast(e.target.checked ? '🔍 실시간 Screen-Space Ambient Occlusion (SSAO) 단독 버퍼 뷰' : '표준 PBR 합성 렌더링 뷰 복귀');
  });

  document.getElementById('rng-normal').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    document.getElementById('val-normal').textContent = v.toFixed(2);
    pbr.applySettings({ normalScale: v });
  });

  document.getElementById('rng-ao').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    document.getElementById('val-ao').textContent = v.toFixed(2);
    pbr.applySettings({ aoIntensity: v });
  });

  rngWet.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    valWet.textContent = `${Math.round(v * 100)}%`;
    pbr.applySettings({ wetness: v });
  });

  document.querySelectorAll('.time-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.time-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      postFX.applyAtmosphere(btn.dataset.time, fleet.simState.rainMode);
    });
  });

  // Concept ③ Customer Phone Collapse, Top HUD Toggle & Mobile Dock Sheet Sync
  const phoneEl = document.getElementById('customer-phone');
  const leftPanelEl = document.getElementById('left-panel');
  const btnTopPhone = document.getElementById('btn-top-phone');
  const mobBtnControls = document.getElementById('mob-btn-controls');
  const mobBtnPhone = document.getElementById('mob-btn-phone');
  const mobBtnFpv = document.getElementById('mob-btn-fpv');
  const mobBtnPbr = document.getElementById('mob-btn-pbr');

  function setPhoneVisible(visible) {
    phoneEl.classList.toggle('hidden', !visible);
    btnTopPhone.classList.toggle('active', visible);
    mobBtnPhone.classList.toggle('active', visible);
    if (visible && window.innerWidth <= 960) {
      leftPanelEl.classList.remove('mobile-open');
      mobBtnControls.classList.remove('active');
      pbrDrawer.classList.add('hidden');
      mobBtnPbr.classList.remove('active');
    }
  }

  // Start with Customer Phone closed by default on mobile so the full 3D view is immediately unobstructed!
  if (window.innerWidth <= 960) {
    setPhoneVisible(false);
  }

  document.getElementById('btn-toggle-phone').addEventListener('click', () => {
    setPhoneVisible(phoneEl.classList.contains('hidden'));
  });
  btnTopPhone.addEventListener('click', () => {
    setPhoneVisible(phoneEl.classList.contains('hidden'));
  });

  mobBtnControls.addEventListener('click', () => {
    const willOpen = !leftPanelEl.classList.contains('mobile-open');
    leftPanelEl.classList.toggle('mobile-open', willOpen);
    mobBtnControls.classList.toggle('active', willOpen);
    if (willOpen) {
      setPhoneVisible(false);
      pbrDrawer.classList.add('hidden');
      mobBtnPbr.classList.remove('active');
    }
  });
  mobBtnPhone.addEventListener('click', () => {
    setPhoneVisible(phoneEl.classList.contains('hidden'));
  });
  mobBtnFpv.addEventListener('click', () => {
    if (cameraMode === 'FPV') {
      exitFPVMode();
      mobBtnFpv.classList.remove('active');
    } else {
      setPhoneVisible(false);
      leftPanelEl.classList.remove('mobile-open');
      mobBtnControls.classList.remove('active');
      enterFPVMode();
      mobBtnFpv.classList.add('active');
    }
  });
  mobBtnPbr.addEventListener('click', () => {
    const willOpen = pbrDrawer.classList.contains('hidden');
    pbrDrawer.classList.toggle('hidden', !willOpen);
    mobBtnPbr.classList.toggle('active', willOpen);
    if (willOpen) {
      setPhoneVisible(false);
      leftPanelEl.classList.remove('mobile-open');
      mobBtnControls.classList.remove('active');
    }
  });

  document.getElementById('btn-app-open-lid').addEventListener('click', () => {
    const r = fleet.robots.find((rb) => rb.id === fleet.simState.selectedRobotId);
    const wasArrived = r?.state === 'ARRIVED_CUSTOMER';
    fleet.triggerCustomerLidOpen(fleet.simState.selectedRobotId);
    showToast(
      wasArrived
        ? `🎉 [${r.id}] 고객 앱 문 열기 수령 완료! 적재함 오픈 및 평점 ⭐ 5.0 기록!`
        : `🔓 [${r?.id}] 원격 적재함 3D 도어(top) 개폐 동작 실행!`
    );
  });

  // 7. Build DOM Pool for 3D Projected World Labels & Left Fleet Roster
  const labelsContainer = document.getElementById('world-labels');
  const fleetListEl = document.getElementById('fleet-list');

  const robotLabelEls = new Map();
  const fleetItemEls = new Map();

  for (const r of fleet.robots) {
    // 3D Speech Bubble
    const el = document.createElement('div');
    el.className = 'world-label robot-bubble';
    el.addEventListener('click', () => {
      fleet.simState.selectedRobotId = r.id;
      cameraMode = 'FOLLOW';
      updateCameraButtons('cam-follow');
    });
    labelsContainer.appendChild(el);
    robotLabelEls.set(r.id, el);

    // Left Fleet Roster Card
    const card = document.createElement('div');
    card.className = 'fleet-item';
    card.innerHTML = `
      <div class="fleet-top">
        <span>🤖 ${r.id}</span>
        <span class="fleet-bat" data-role="bat">${Math.round(r.battery)}%</span>
      </div>
      <div class="fleet-status" data-role="st">${r.statusText}</div>
    `;
    card.addEventListener('click', () => {
      fleet.simState.selectedRobotId = r.id;
      flyCameraTo(r.x, 1.0, r.z, r.x - 18, 16, r.z + 20, 0.65);
    });
    fleetListEl.appendChild(card);
    fleetItemEls.set(r.id, card);
  }

  const storeLabelEls = world.stores.map((st) => {
    const el = document.createElement('div');
    el.className = 'world-label store-pin';
    labelsContainer.appendChild(el);
    return { st, el };
  });

  const exitLabelEls = world.subwayStations.map((ex) => {
    const el = document.createElement('div');
    el.className = 'world-label station-pin';
    el.style.borderColor = ex.lineColor;
    el.textContent = `🚇 ${ex.label}`;
    labelsContainer.appendChild(el);
    return { ex, el };
  });

  const stationLabelEls = mapData.stations.map((st) => {
    const el = document.createElement('div');
    el.className = 'world-label station-pin';
    el.textContent = `🚇 ${st.name}`;
    labelsContainer.appendChild(el);
    return { st, el };
  });

  const ratingEls = new Map();

  const projVec = new THREE.Vector3();
  function projectToScreen(x, y, z) {
    projVec.set(x, y, z);
    projVec.project(camera);
    if (projVec.z > 1.0 || projVec.z < -1.0) return null;
    const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
    if (sx < -80 || sx > window.innerWidth + 80 || sy < -40 || sy > window.innerHeight + 40) return null;
    return { x: sx, y: sy };
  }

  // 8. Periodic UI Sync (KPIs, Fleet Roster & Synced Customer Smartphone App)
  let uiAccum = 0;
  function refreshHUD() {
    const { simState, robots } = fleet;
    const m = simState.metrics;

    const avgSec = m.completedOrders > 0 ? m.totalDeliverySec / m.completedOrders : 140;
    // Scale sim seconds (~140s) to realistic urban minutes display (e.g., x5.5 -> ~13 min)
    const dispTotalSec = Math.round(avgSec * 5.6);
    const dispMin = Math.floor(dispTotalSec / 60);
    const dispSec = dispTotalSec % 60;
    document.getElementById('kpi-avg-time').textContent = `${dispMin}분 ${String(dispSec).padStart(2, '0')}초`;
    document.getElementById('kpi-pending-orders').textContent = `배차대기 ${simState.pendingOrders.length}건`;

    const busyCount = robots.filter((r) => r.state !== 'IDLE' && r.state !== 'CHARGING').length;
    const chgCount = robots.filter((r) => r.state === 'CHARGING' || r.state === 'TO_CHARGER').length;
    const utilPct = ((busyCount / robots.length) * 100).toFixed(1);
    document.getElementById('kpi-utilization').textContent = `${utilPct}%`;
    document.getElementById('kpi-fleet-breakdown').textContent = `배달 ${busyCount} · 충전 ${chgCount} · 대기 ${robots.length - busyCount - chgCount}`;

    const slaPct = m.completedOrders > 0 ? ((m.onTimeCount / m.completedOrders) * 100).toFixed(1) : '96.0';
    document.getElementById('kpi-sla').textContent = `${slaPct}%`;

    const avgFee = m.completedOrders > 0 ? Math.round(m.totalRevenueKRW / m.completedOrders) : 4600;
    document.getElementById('kpi-revenue').textContent = `${m.completedOrders}건 · ₩${avgFee.toLocaleString()}`;
    document.getElementById('kpi-bundle-count').textContent = `묶음배차 누적 ${m.bundledDeliveries}건`;
    document.getElementById('kpi-edge-counts').textContent = `🚦${m.signalStops} · ⚠️${m.obstacleDodges} · 🚧${m.reroutes}`;

    document.getElementById('fleet-selected-tag').textContent = simState.selectedRobotId;

    // Update Mobile Top Floating Status Pill + Live Fleet Status Dashboard Drawer
    const waitCount = robots.filter((r) => r.signalWaitSec > 0 || r.state === 'PICKUP_QUEUE').length;
    const idleCount = robots.filter((r) => r.state === 'IDLE').length;
    const mobSumEl = document.getElementById('mob-status-summary');
    if (mobSumEl) {
      mobSumEl.textContent = `📊 로봇 현황 · 배달 ${busyCount} / 전체 ${robots.length}대`;
    }
    if (!fleetStatusDrawer.classList.contains('hidden')) {
      document.getElementById('fs-busy').textContent = `${busyCount}대`;
      document.getElementById('fs-wait').textContent = `${waitCount}대`;
      document.getElementById('fs-charge').textContent = `${chgCount}대`;
      document.getElementById('fs-idle').textContent = `${idleCount}대`;
      document.getElementById('fs-sla-line').textContent =
        `🎯 SLA ${slaPct}% · ⏱️ 평균 ${dispMin}분 ${String(dispSec).padStart(2, '0')}초 · 🚦${m.signalStops} · ⚠️${m.obstacleDodges} · 🚧${m.reroutes}`;

      const tableEl = document.getElementById('fs-robot-table');
      tableEl.innerHTML = robots
        .map(
          (r) => `
          <div class="fs-row ${r.id === simState.selectedRobotId ? 'selected' : ''}" data-rid="${r.id}">
            <span class="fs-row-id">🤖 ${r.id}</span>
            <span class="fs-row-status">${r.displayBadge || r.statusText}</span>
            <span class="fs-row-spd">${(r.speed * 1.6).toFixed(1)}km/h</span>
            <span class="fs-row-bat ${r.battery <= 25 ? 'low' : ''}">🔋${Math.round(r.battery)}%</span>
          </div>`
        )
        .join('');
      tableEl.querySelectorAll('.fs-row').forEach((row) => {
        row.addEventListener('click', () => {
          const target = robots.find((rb) => rb.id === row.dataset.rid);
          if (!target) return;
          fleet.simState.selectedRobotId = target.id;
          fleetStatusDrawer.classList.add('hidden');
          btnFleetStatus?.classList.remove('active');
          flyCameraTo(target.x, 1.0, target.z, target.x - 18, 16, target.z + 20, 0.65);
          showToast(`🤖 ${target.id} 위치로 카메라 이동`);
        });
      });
    }

    // Update Fleet List
    for (const r of robots) {
      const card = fleetItemEls.get(r.id);
      if (!card) continue;
      card.classList.toggle('selected', r.id === simState.selectedRobotId);
      const batEl = card.querySelector('[data-role="bat"]');
      batEl.textContent = `🔋 ${Math.round(r.battery)}%`;
      batEl.classList.toggle('low', r.battery <= 25);
      card.querySelector('[data-role="st"]').textContent = r.displayBadge || r.statusText;
    }

    // Update Concept ③ Synced Customer Smartphone Screen
    const sel = robots.find((r) => r.id === simState.selectedRobotId) || robots[0];
    document.getElementById('app-robot-name').textContent = `${sel.id} · deliverybot2`;
    document.getElementById('app-speed').textContent = `${(sel.speed * 1.6).toFixed(1)} km/h`;
    document.getElementById('app-battery').textContent = `${Math.round(sel.battery)}%`;
    document.getElementById('app-lid-state').textContent =
      sel.lidAngle < -0.25 ? '🔓 열림 (적재함 오픈)' : '🔒 잠김 (62°C 보온)';

    const curOrder = sel.orders.find((o) => !o.delivered) || sel.orders[0];
    const openBtn = document.getElementById('btn-app-open-lid');

    // Stepper states
    const s1 = document.getElementById('step-1');
    const s2 = document.getElementById('step-2');
    const s3 = document.getElementById('step-3');
    const s4 = document.getElementById('step-4');
    [s1, s2, s3, s4].forEach((el) => (el.className = 'step'));
    s1.classList.add('done');

    if (sel.state === 'TO_PICKUP' || sel.state === 'PICKUP_QUEUE' || sel.state === 'PICKING_UP') {
      s2.classList.add('active');
      document.getElementById('app-eta-badge').textContent =
        sel.state === 'PICKUP_QUEUE' ? '매장 앞 대기열' : '매장 픽업 중';
      document.getElementById('app-headline').textContent =
        sel.state === 'PICKING_UP'
          ? `${curOrder?.store.name || '매장'}에서 음식을 싣고 있어요!`
          : sel.state === 'PICKUP_QUEUE'
            ? `인기 매장 픽업 대기열에서 순번 대기 중이에요`
            : `${curOrder?.store.name || '매장'}으로 로봇이 이동 중이에요`;
      openBtn.classList.remove('pulse-ready');
      openBtn.textContent = '🔓 적재함 도어 원격 테스트 열기';
    } else if (sel.state === 'TO_DELIVERY') {
      s2.classList.add('done');
      s3.classList.add('active');
      const remSteps = Math.max(1, (sel.waypoints?.length || 1) - sel.wpIndex);
      document.getElementById('app-eta-badge').textContent =
        sel.signalWaitSec > 0 ? `🚦 신호대기 ${sel.signalWaitSec}초` : `약 ${Math.max(1, Math.ceil(remSteps * 0.4))}분 후 도착`;
      document.getElementById('app-headline').textContent =
        sel.signalWaitSec > 0
          ? '횡단보도 보행 신호를 안전하게 기다리고 있어요 🚦'
          : sel.avoidTimer > 0.1
            ? '전방 보행자를 감지해 안전하게 피해가고 있어요 ⚠️'
            : '고객님 위치로 안전하게 자율주행 중이에요 🚀';
      openBtn.classList.remove('pulse-ready');
      openBtn.textContent = '🔓 적재함 도어 원격 테스트 열기';
    } else if (sel.state === 'ARRIVED_CUSTOMER') {
      s2.classList.add('done');
      s3.classList.add('done');
      s4.classList.add('active');
      document.getElementById('app-eta-badge').textContent = '📍 도착 완료!';
      document.getElementById('app-headline').textContent = '로봇이 도착했어요! 지금 문을 열어 수령하세요 🎉';
      openBtn.classList.add('pulse-ready');
      openBtn.textContent = '🔓 적재함 문 열기 (클릭하여 음식 수령!)';
    } else if (sel.state === 'TO_CHARGER' || sel.state === 'CHARGING') {
      document.getElementById('app-eta-badge').textContent = '⚡ 충전 모드';
      document.getElementById('app-headline').textContent =
        sel.state === 'CHARGING'
          ? `충전 스테이션에서 급속 무선 충전 중 (${Math.round(sel.battery)}%)`
          : '배터리 보충을 위해 충전 허브로 이동 중이에요';
      openBtn.classList.remove('pulse-ready');
      openBtn.textContent = '🔓 적재함 도어 원격 테스트 열기';
    } else {
      document.getElementById('app-eta-badge').textContent = '🛰️ 배차 대기';
      document.getElementById('app-headline').textContent = '다음 고객 주문을 위해 강남 권역을 순찰 중이에요';
      openBtn.classList.remove('pulse-ready');
      openBtn.textContent = '🔓 적재함 도어 원격 테스트 열기';
    }

    document.getElementById('app-destination').textContent = curOrder
      ? `배달지: ${curOrder.customerPlace}`
      : '배달지: 신규 주문 배차 대기 중';
    document.getElementById('app-store-title').textContent = curOrder
      ? curOrder.store.name
      : '🛰️ G-ARC 강남 자율주행 플릿';
    document.getElementById('app-menu-items').textContent = curOrder
      ? `${curOrder.menuTitle} · ${curOrder.menuSub}`
      : '좌측 [+ 신규 배달 주문 즉시 생성]을 눌러 배차를 테스트하세요';

    const bundleTag = document.getElementById('app-bundle-tag');
    bundleTag.classList.toggle('hidden', sel.orders.length <= 1);

    // Push Feed
    const feedEl = document.getElementById('app-push-feed');
    feedEl.innerHTML = sel.pushLogs
      .slice(0, 5)
      .map((l) => `<div class="push-item"><small>${l.time}</small>${l.text}</div>`)
      .join('');
  }

  function updateWorldLabels(camDist) {
    const isCustomerOnly = fleet.simState.customerOnlyMode;
    const selRobot = fleet.robots.find((rb) => rb.id === fleet.simState.selectedRobotId);
    const myStoreId = selRobot?.orders?.[0]?.store?.id || selRobot?.activeStore?.id || null;
    const focusX = controls.target.x;
    const focusZ = controls.target.z;

    // 1. Robot Speech Bubbles (GPU translate3d + dirty text check -> zero DOM layout thrashing!)
    for (const r of fleet.robots) {
      const el = robotLabelEls.get(r.id);
      const isSelected = r.id === fleet.simState.selectedRobotId;
      if ((isCustomerOnly && !isSelected) || (camDist > 1100 && !isSelected)) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      const yOff = 2.4 + THREE.MathUtils.clamp((camDist - 120) * 0.015, 0, 12);
      const pos = projectToScreen(r.visual.root.position.x, yOff, r.visual.root.position.z);
      if (!pos) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      if (el.style.display !== 'block') el.style.display = 'block';
      el.style.transform = `translate3d(${pos.x | 0}px, ${pos.y | 0}px, 0) translate(-50%, -100%)`;
      const nextCls = `world-label robot-bubble ${r.badgeTone || ''} ${isSelected ? 'selected' : ''}`;
      if (el.className !== nextCls) el.className = nextCls;
      const nextTxt = isCustomerOnly
        ? `🛍️ 내 배달로봇 | ${r.displayBadge || r.statusText}`
        : `${r.id} | ${r.displayBadge || r.statusText}`;
      if (el.textContent !== nextTxt) el.textContent = nextTxt;
    }

    // 2. Store Occupancy Pins (in Customer-Only Mode, show ONLY my ordered store!)
    for (const { st, el } of storeLabelEls) {
      const isMyStore = st.id === myStoreId;
      const dist2 = (st.x - focusX) * (st.x - focusX) + (st.z - focusZ) * (st.z - focusZ);
      if ((isCustomerOnly && !isMyStore) || camDist > 650 || (!isMyStore && dist2 > 220000)) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      const pos = projectToScreen(st.x, 8.8, st.z);
      if (!pos) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      if (el.style.display !== 'block') el.style.display = 'block';
      el.style.transform = `translate3d(${pos.x | 0}px, ${pos.y | 0}px, 0) translate(-50%, -100%)`;
      const usedBays = st.baySlots.filter((b) => b.occupant !== null).length;
      const qCount = st.waitingQueue.length;
      const nextTxt = isCustomerOnly
        ? `🏪 내 주문 매장 · ${st.name}`
        : qCount > 0
          ? `${st.name} [픽업 ${usedBays}/2 · 대기열 ${qCount}대]`
          : `${st.name} [픽업베이 ${usedBays}/2]`;
      if (el.textContent !== nextTxt) el.textContent = nextTxt;
    }

    // 3. Individual Real Subway Exits (culled by squared distance from focus for 60FPS!)
    for (const { ex, el } of exitLabelEls) {
      const dist2 = (ex.x - focusX) * (ex.x - focusX) + (ex.z - focusZ) * (ex.z - focusZ);
      if (isCustomerOnly || camDist > 220 || dist2 > 36000) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      const pos = projectToScreen(ex.x, 4.2, ex.z);
      if (!pos) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      if (el.style.display !== 'block') el.style.display = 'block';
      el.style.transform = `translate3d(${pos.x | 0}px, ${pos.y | 0}px, 0) translate(-50%, -100%)`;
    }

    // 4. Subway Station Master Labels (shown on wide Gangnam map overview!)
    for (const { st, el } of stationLabelEls) {
      if (camDist < 240) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      const pos = projectToScreen(st.x, 12, st.z);
      if (!pos) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      if (el.style.display !== 'block') el.style.display = 'block';
      el.style.transform = `translate3d(${pos.x | 0}px, ${pos.y | 0}px, 0) translate(-50%, -100%)`;
    }

    // 5. Floating ⭐ 5.0 Delivery Rating Popups
    const activeIds = new Set();
    for (const fr of fleet.floatingRatings) {
      activeIds.add(fr.id);
      let el = ratingEls.get(fr.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'world-label rating-popup';
        el.textContent = fr.text;
        labelsContainer.appendChild(el);
        ratingEls.set(fr.id, el);
      }
      const pos = projectToScreen(fr.x, fr.y, fr.z);
      if (!pos) {
        el.style.display = 'none';
      } else {
        el.style.display = 'block';
        el.style.transform = `translate3d(${pos.x | 0}px, ${pos.y | 0}px, 0) translate(-50%, -100%)`;
        el.style.opacity = String(Math.min(1, fr.ttl));
      }
    }
    for (const [id, el] of ratingEls.entries()) {
      if (!activeIds.has(id)) {
        el.remove();
        ratingEls.delete(id);
      }
    }
  }

  // Hide loader & kick off render loop!
  refreshHUD();
  loadingOverlay.classList.add('fade-out');
  setTimeout(() => loadingOverlay.remove(), 500);

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    postFX.onResize(w, h);
  });

  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const rawDt = Math.min(0.06, clock.getDelta());

    // Smooth camera fly-to transition
    if (camTransition) {
      camTransition.elapsed += rawDt;
      const t = Math.min(1, camTransition.elapsed / camTransition.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(camTransition.startPos, camTransition.endPos, ease);
      controls.target.lerpVectors(camTransition.startTarget, camTransition.endTarget, ease);
      if (t >= 1) camTransition = null;
    } else if (cameraMode === 'FPV') {
      const sel = fleet.robots.find((r) => r.id === fleet.simState.selectedRobotId);
      if (sel) {
        const rx = sel.visual.root.position.x;
        const rz = sel.visual.root.position.z;
        const fwdX = Math.sin(sel.heading);
        const fwdZ = Math.cos(sel.heading);
        const bob = sel.speed > 0.2 ? Math.sin(fleet.simState.simTime * 12) * 0.035 : 0;
        // Mount camera right on the front visor of deliverybot2.glb looking straight down the sidewalk!
        const desiredCamPos = new THREE.Vector3(rx + fwdX * 0.85, 1.48 + bob, rz + fwdZ * 0.85);
        const desiredLook = new THREE.Vector3(rx + fwdX * 26.0, 1.22, rz + fwdZ * 26.0);
        camera.position.lerp(desiredCamPos, Math.min(1, rawDt * 12));
        controls.target.lerp(desiredLook, Math.min(1, rawDt * 10));
        camera.lookAt(controls.target);

        document.getElementById('fpv-robot-id').textContent = sel.id;
        document.getElementById('fpv-telemetry').textContent = `${(sel.speed * 1.6).toFixed(1)} km/h · ${sel.displayBadge || sel.statusText}`;
      }
    } else if (cameraMode === 'FOLLOW') {
      const sel = fleet.robots.find((r) => r.id === fleet.simState.selectedRobotId);
      if (sel) {
        const rx = sel.visual.root.position.x;
        const rz = sel.visual.root.position.z;
        const offset = camera.position.clone().sub(controls.target);
        if (offset.length() > 65 || offset.length() < 9) {
          offset.set(-16, 14, 18);
        }
        controls.target.lerp(new THREE.Vector3(rx, 1.1, rz), Math.min(1, rawDt * 8));
        camera.position.copy(controls.target).add(offset);
      }
    }

    if (cameraMode !== 'FPV') controls.update();

    const camDist = camera.position.distanceTo(controls.target);

    // Dynamically scale camera near/far planes with altitude so 24-bit depth buffer has ~50x higher precision (zero Z-fighting!)
    const desiredNear = cameraMode === 'FPV' ? 0.35 : THREE.MathUtils.clamp(camDist * 0.045, 1.0, 90.0);
    const desiredFar = Math.max(5500, camDist * 4.5);
    if (Math.abs(camera.near - desiredNear) > 0.25 || Math.abs(camera.far - desiredFar) > 50) {
      camera.near = desiredNear;
      camera.far = desiredFar;
      camera.updateProjectionMatrix();
    }

    // Step Autonomous Fleet & 3D Gangnam World
    fleet.update(rawDt, camDist);
    world.update(
      rawDt * (fleet.simState.paused ? 0 : fleet.simState.speedMultiplier),
      fleet.simState.simTime,
      controls.target,
      fleet.simState.rainMode,
      fleet.simState.showHeatmap,
      fleet.robots,
      fleet.pedestrians
    );

    // Keep Directional Sun Shadow Frustum & SSAO tuned to current camera focus
    postFX.updateShadowFocus(controls.target, camDist);

    // Project 3D Dopamine Bubbles & Map Pins
    updateWorldLabels(camDist);

    uiAccum += rawDt;
    if (uiAccum >= 0.25) {
      uiAccum = 0;
      refreshHUD();
    }

    postFX.renderFrame();
  }

  animate();
}

bootstrap().catch((err) => {
  console.error('Fatal Simulation Bootstrap Error:', err);
  const st = document.getElementById('loading-status');
  if (st) st.textContent = `초기화 오류: ${err.message}`;
});
