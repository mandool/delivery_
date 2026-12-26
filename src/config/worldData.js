// Core spatial geometry, traffic configuration, delivery catalog, and Gangnam Station world data

export const WORLD = {
  BOUND: 46, // Playable square boundary (-46..46)
  SIDEWALK_Y: 0.18,
  ROAD_Y: 0.0,
  // Gangnam-daero (North-South, 6 lanes)
  NS_HALF_W: 11.5,
  // Teheran-ro (East-West, 4 lanes)
  EW_HALF_W: 7.8,
  // Crosswalks (4-way around Gangnam Station Crossroad)
  CROSSWALKS: [
    { id: 'north', axis: 'EW_WALK', xMin: -11.5, xMax: 11.5, zMin: -13.2, zMax: -8.4, centerX: 0, centerZ: -10.8 },
    { id: 'south', axis: 'EW_WALK', xMin: -11.5, xMax: 11.5, zMin: 8.4, zMax: 13.2, centerX: 0, centerZ: 10.8 },
    { id: 'west', axis: 'NS_WALK', xMin: -16.9, xMax: -12.1, zMin: -7.8, zMax: 7.8, centerX: -14.5, centerZ: 0 },
    { id: 'east', axis: 'NS_WALK', xMin: 12.1, xMax: 16.9, zMin: -7.8, zMax: 7.8, centerX: 14.5, centerZ: 0 },
  ],
  // Stop lines for vehicles approaching the intersection
  STOP_LINES: {
    SOUTHBOUND_Z: -14.8, // Vehicles moving +Z (on X < 0) stop before Z = -14.8
    NORTHBOUND_Z: 14.8,  // Vehicles moving -Z (on X > 0) stop before Z = +14.8
    EASTBOUND_X: -18.6,  // Vehicles moving +X (on Z > 0) stop before X = -18.6
    WESTBOUND_X: 18.6,   // Vehicles moving -X (on Z < 0) stop before X = +18.6
  },
  // Traffic lanes (Korean right-hand traffic)
  LANES: [
    // Gangnam-daero Southbound (+Z, West side)
    { id: 'S1', dir: 'S', axis: 'NS', x: -2.5, z: 0, vx: 0, vz: 1, busLane: true, speed: 10.5 },
    { id: 'S2', dir: 'S', axis: 'NS', x: -6.1, z: 0, vx: 0, vz: 1, busLane: false, speed: 12.0 },
    { id: 'S3', dir: 'S', axis: 'NS', x: -9.6, z: 0, vx: 0, vz: 1, busLane: false, speed: 10.2 },
    // Gangnam-daero Northbound (-Z, East side)
    { id: 'N1', dir: 'N', axis: 'NS', x: 2.5, z: 0, vx: 0, vz: -1, busLane: true, speed: 10.5 },
    { id: 'N2', dir: 'N', axis: 'NS', x: 6.1, z: 0, vx: 0, vz: -1, busLane: false, speed: 12.2 },
    { id: 'N3', dir: 'N', axis: 'NS', x: 9.6, z: 0, vx: 0, vz: -1, busLane: false, speed: 10.0 },
    // Teheran-ro Eastbound (+X, South side)
    { id: 'E1', dir: 'E', axis: 'EW', x: 0, z: 2.3, vx: 1, vz: 0, busLane: false, speed: 11.2 },
    { id: 'E2', dir: 'E', axis: 'EW', x: 0, z: 5.8, vx: 1, vz: 0, busLane: false, speed: 9.8 },
    // Teheran-ro Westbound (-X, North side)
    { id: 'W1', dir: 'W', axis: 'EW', x: 0, z: -2.3, vx: -1, vz: 0, busLane: false, speed: 11.4 },
    { id: 'W2', dir: 'W', axis: 'EW', x: 0, z: -5.8, vx: -1, vz: 0, busLane: false, speed: 9.6 },
  ],
};

// Traffic signal cycle timings (seconds)
export const TRAFFIC_TIMING = {
  NS_GREEN: 13.0,      // Gangnam-daero cars go; West/East crosswalks (crossing Teheran-ro) GREEN
  NS_YELLOW: 2.6,      // Cars slow down; West/East crosswalks blinking/red
  ALL_RED_1: 1.4,      // Safety clear buffer
  EW_GREEN: 13.0,      // Teheran-ro cars go; North/South crosswalks (crossing Gangnam-daero) GREEN
  EW_YELLOW: 2.6,      // Cars slow down; North/South crosswalks blinking/red
  ALL_RED_2: 1.4,      // Safety clear buffer
  PED_BLINK_BEFORE: 3.5, // Blink pedestrian green light 3.5s before green phase ends
};

// 5 Iconic Gangnam Pickup Stores
export const STORES = [
  {
    id: 'cafe',
    name: '강남 브루 카페',
    subtitle: 'GANGNAM BREW',
    quadrant: 'NW',
    buildingPos: { x: -29.5, z: -23.5 },
    pickupPos: { x: -24.0, z: -23.5 },
    facing: 'E', // Faces +X
    awningColor: '#58b49b',
    wallColor: '#f7efe3',
    accentColor: '#3d7c6b',
    signBg: '#234a3f',
    signText: '#f7efe3',
    icon: '☕',
    cargoType: 'coffee',
    items: [
      { name: '아이스 아메리카노 & 크루아상', icon: '☕', reward: 120 },
      { name: '바닐라 라떼 2잔 캐리어', icon: '🧋', reward: 130 },
      { name: '따뜻한 말차 라떼 세트', icon: '🍵', reward: 125 },
    ],
  },
  {
    id: 'bunsik',
    name: '역삼 분식당',
    subtitle: 'YEOKSAM BUNSIK',
    quadrant: 'NE',
    buildingPos: { x: 29.5, z: -22.5 },
    pickupPos: { x: 24.0, z: -22.5 },
    facing: 'W', // Faces -X
    awningColor: '#e86f5c',
    wallColor: '#fff4e6',
    accentColor: '#c94c38',
    signBg: '#c94c38',
    signText: '#fff8ec',
    icon: '🥘',
    cargoType: 'foodbag',
    items: [
      { name: '로제 떡볶이 & 튀김 세트', icon: '🥘', reward: 140 },
      { name: '참치김밥 & 라면 도시락', icon: '🍙', reward: 130 },
      { name: '바삭 돈까스 정식', icon: '🍱', reward: 145 },
    ],
  },
  {
    id: 'sushi',
    name: '테헤란 스시',
    subtitle: 'TEHERAN SUSHI',
    quadrant: 'SE',
    buildingPos: { x: 29.5, z: 22.5 },
    pickupPos: { x: 24.0, z: 22.5 },
    facing: 'W', // Faces -X
    awningColor: '#4c759e',
    wallColor: '#f5f1e8',
    accentColor: '#2d4b69',
    signBg: '#233b54',
    signText: '#f7ecd8',
    icon: '🍣',
    cargoType: 'sushi',
    items: [
      { name: '생연어 초밥 12p 박스', icon: '🍣', reward: 155 },
      { name: '특선 모둠 초밥 도시락', icon: '🍱', reward: 165 },
      { name: '우동 & 유부초밥 세트', icon: '🍜', reward: 135 },
    ],
  },
  {
    id: 'bakery',
    name: '서초 소금빵 베이커리',
    subtitle: 'SEOCHO BAKERY',
    quadrant: 'NW',
    buildingPos: { x: -34.5, z: -14.5 },
    pickupPos: { x: -34.5, z: -10.0 },
    facing: 'S', // Faces +Z
    awningColor: '#e8a85c',
    wallColor: '#fdf6ea',
    accentColor: '#b5722b',
    signBg: '#7a491c',
    signText: '#fff5e0',
    icon: '🥐',
    cargoType: 'cake',
    items: [
      { name: '갓 구운 소금빵 4개입', icon: '🥐', reward: 125 },
      { name: '딸기 생크림 미니 케이크', icon: '🍰', reward: 150 },
      { name: '버터 프레첼 & 식빵 박스', icon: '🥖', reward: 135 },
    ],
  },
  {
    id: 'parcel',
    name: '강남 스마트 택배함',
    subtitle: 'GANGNAM PARCEL HUB',
    quadrant: 'SW',
    buildingPos: { x: -29.0, z: 22.5 },
    pickupPos: { x: -23.8, z: 22.5 },
    facing: 'E', // Faces +X
    awningColor: '#3ca39c',
    wallColor: '#eaf4f4',
    accentColor: '#1f6e68',
    signBg: '#1c5753',
    signText: '#d6fff9',
    icon: '📦',
    cargoType: 'parcel',
    items: [
      { name: '강남 당일 특급 택배', icon: '📦', reward: 145 },
      { name: '서점 신간 도서 소포', icon: '📚', reward: 130 },
      { name: '꽃다발 선물 택배 박스', icon: '💐', reward: 160 },
    ],
  },
];

// 8 Cozy Customer Drop-off Locations across all 4 quadrants of Gangnam Station
export const CUSTOMERS = [
  {
    id: 'cust_nw_1',
    name: '지민 (10번 출구 벤치)',
    quadrant: 'NW',
    pos: { x: -16.8, z: -27.5 },
    facing: 0.4,
    shirtColor: '#f29e8e',
    hairColor: '#3b2c26',
    thanks: [
      '우와, 로봇이 직접 와주다니 너무 귀여워요! ✨',
      '10번 출구 앞까지 안전하게 와줘서 고마워요!',
      '강남역 한복판에서 힐링 선물 받은 기분이에요 💛',
    ],
  },
  {
    id: 'cust_nw_2',
    name: '서연 (서초 테라스)',
    quadrant: 'NW',
    pos: { x: -37.5, z: -28.0 },
    facing: 1.2,
    shirtColor: '#8ab4f8',
    hairColor: '#2c221e',
    thanks: [
      '딱 기다리고 있었어요! 뚜껑 열리는 거 너무 귀엽다~',
      '오늘 오후 힘낼 수 있을 것 같아요, 고마워요 ☕',
      '배달봇 눈웃음이 진짜 힐링이네요 ^^',
    ],
  },
  {
    id: 'cust_ne_1',
    name: '민수 (11번 출구 광장)',
    quadrant: 'NE',
    pos: { x: 18.0, z: -27.5 },
    facing: -0.5,
    shirtColor: '#76c7a8',
    hairColor: '#222228',
    thanks: [
      '강남대로 건너오느라 고생 많았어! 최고야 👍',
      '신호도 잘 지키고 안전하게 와줘서 감동이에요!',
      '따끈따끈하게 잘 도착했네요! 잘 먹겠습니다~',
    ],
  },
  {
    id: 'cust_ne_2',
    name: '하은 (강남 미디어 광장)',
    quadrant: 'NE',
    pos: { x: 35.5, z: -13.5 },
    facing: -1.4,
    shirtColor: '#e8b954',
    hairColor: '#4a3225',
    thanks: [
      '강남 한복판에서 제일 귀여운 배달부네요 🌿',
      '딱 맞춰서 와줘서 고마워요! 조심히 돌아가요~',
      '와, 상자가 하나도 안 흔들리고 완벽하게 왔어요!',
    ],
  },
  {
    id: 'cust_se_1',
    name: '준호 (테헤란로 오피스)',
    quadrant: 'SE',
    pos: { x: 35.0, z: 13.0 },
    facing: -2.0,
    shirtColor: '#6d83c7',
    hairColor: '#1f1d24',
    thanks: [
      '야근 전에 든든하게 충전할게요! 고마워요 💻',
      '테헤란로까지 와줘서 진짜 고마워요~',
      '배달봇 덕분에 회사 앞 분위기가 확 밝아졌어요!',
    ],
  },
  {
    id: 'cust_se_2',
    name: '유진 (12번 출구 포켓파크)',
    quadrant: 'SE',
    pos: { x: 19.5, z: 28.5 },
    facing: -2.7,
    shirtColor: '#d98cb3',
    hairColor: '#3a271f',
    thanks: [
      '은행나무 아래서 기다렸는데 딱 맞춰 왔어요 🍂',
      '뚜껑이 스르륵 열리는 게 너무 신기하고 예뻐요!',
      '오늘도 행복한 하루 보내요, 귀여운 로봇 친구!',
    ],
  },
  {
    id: 'cust_sw_1',
    name: '도윤 (9번 출구 삼성타운 앞)',
    quadrant: 'SW',
    pos: { x: -18.5, z: 29.0 },
    facing: 2.5,
    shirtColor: '#5cb8a5',
    hairColor: '#25252b',
    thanks: [
      '9번 출구 앞까지 완벽한 배달! 별 다섯 개 드려요 ★★★★★',
      '차도 많았는데 조심조심 잘 건너왔네요!',
      '기분 좋은 하루를 선물해줘서 감사해요 ✨',
    ],
  },
  {
    id: 'cust_sw_2',
    name: '수아 (서초 힐링 벤치)',
    quadrant: 'SW',
    pos: { x: -35.5, z: 13.5 },
    facing: 1.8,
    shirtColor: '#c792ea',
    hairColor: '#412b20',
    thanks: [
      '살랑살랑 바람 부는 날에 딱 맞는 배달이에요 🌸',
      '강남역에서 제일 사랑스러운 로봇이네요!',
      '안전운행 최고! 다음에도 또 만나요 👋',
    ],
  },
];

// Gangnam Station 4 Subway Exits
export const SUBWAY_EXITS = [
  { exitNum: '10', line: '2호선', quadrant: 'NW', x: -18.5, z: -15.5, rotY: Math.PI / 2 },
  { exitNum: '11', line: '2호선', quadrant: 'NE', x: 18.5, z: -15.5, rotY: -Math.PI / 2 },
  { exitNum: '12', line: '2호선', quadrant: 'SE', x: 18.5, z: 15.5, rotY: -Math.PI / 2 },
  { exitNum: '9', line: '신분당', quadrant: 'SW', x: -18.5, z: 15.5, rotY: Math.PI / 2 },
];

// Healing Upgrades
export const UPGRADES = [
  {
    id: 'wheels',
    name: '실리콘 힐링 바퀴',
    desc: '주행 속도가 18% 더 부드럽고 빨라져요',
    cost: 220,
    icon: '🛞',
    maxLevel: 3,
  },
  {
    id: 'lidMotor',
    name: '스무스 뚜껑 서보',
    desc: '뚜껑 슬라이드와 상하차 속도가 25% 빨라져요',
    cost: 180,
    icon: '⚡',
    maxLevel: 3,
  },
  {
    id: 'smileLed',
    name: '반짝이는 미소 LED',
    desc: '배달 완료 시 힐링 포인트 +30 보너스',
    cost: 260,
    icon: '✨',
    maxLevel: 3,
  },
];

// Time-of-day Cozy Lighting Presets
export const TIME_PRESETS = {
  morning: {
    label: '아침',
    skyTop: '#7cc7f7',
    skyBottom: '#f9ebd2',
    fogColor: '#dcecf7',
    fogNear: 55,
    fogFar: 150,
    sunColor: '#fff5e0',
    sunIntensity: 2.0,
    sunPos: [38, 52, 26],
    hemiSky: '#b7e2ff',
    hemiGround: '#d8c5ae',
    hemiIntensity: 1.05,
    ambientIntensity: 0.35,
    nightFactor: 0.0,
  },
  sunset: {
    label: '노을',
    skyTop: '#6e65a3',
    skyBottom: '#ffab76',
    fogColor: '#f3be9b',
    fogNear: 48,
    fogFar: 140,
    sunColor: '#ff9452',
    sunIntensity: 2.3,
    sunPos: [-48, 22, 30],
    hemiSky: '#ffb38a',
    hemiGround: '#75566a',
    hemiIntensity: 0.9,
    ambientIntensity: 0.35,
    nightFactor: 0.45,
  },
  night: {
    label: '밤',
    skyTop: '#0d152e',
    skyBottom: '#232f57',
    fogColor: '#1a2342',
    fogNear: 45,
    fogFar: 135,
    sunColor: '#90b4ff',
    sunIntensity: 0.65,
    sunPos: [-25, 48, -28],
    hemiSky: '#3b4e87',
    hemiGround: '#1a1c2e',
    hemiIntensity: 0.6,
    ambientIntensity: 0.32,
    nightFactor: 1.0,
  },
};
