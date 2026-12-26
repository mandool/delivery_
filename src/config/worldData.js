// Core spatial geometry, 4-station Seoul grid (강남역 · 역삼역 · 신논현역 · 언주역),
// traffic configuration, multi-delivery catalog, and taxi passenger stands

export const STATIONS = {
  GANGNAM: { id: 'gangnam', name: '강남역', x: 0, z: 0 },
  YEOKSAM: { id: 'yeoksam', name: '역삼역', x: 175, z: 0 },
  SINNONHYEON: { id: 'sinnonhyeon', name: '신논현역', x: 0, z: -155 },
  EONJU: { id: 'eonju', name: '언주역', x: 175, z: -155 },
};

export const WORLD = {
  BOUND: 46, // legacy fallback
  MIN_X: -48,
  MAX_X: 218,
  MIN_Z: -198,
  MAX_Z: 44,
  SIDEWALK_Y: 0.18,
  ROAD_Y: 0.0,
  // North-South Avenues
  NS_HALF_W: 11.5,        // Gangnam-daero (X = 0, 6 lanes w/ blue central bus lane)
  YEOKSAM_X: 175,         // Nonhyeon-ro centerline (X = 175)
  NONHYEON_HALF_W: 7.8,   // Nonhyeon-ro (4 lanes)
  // East-West Boulevards
  EW_HALF_W: 7.8,         // Teheran-ro (Z = 0, 4 lanes)
  BONGEUNSA_Z: -155,      // Bongeunsa-ro centerline (Z = -155)
  BONGEUNSA_HALF_W: 7.8,  // Bongeunsa-ro (4 lanes)
  // 16 Crosswalks (4 at each of the 4 stations!)
  CROSSWALKS: [
    // 강남역 (0, 0)
    { id: 'gn_n', station: '강남역', axis: 'EW_WALK', xMin: -11.5, xMax: 11.5, zMin: -13.2, zMax: -8.4, centerX: 0, centerZ: -10.8 },
    { id: 'gn_s', station: '강남역', axis: 'EW_WALK', xMin: -11.5, xMax: 11.5, zMin: 8.4, zMax: 13.2, centerX: 0, centerZ: 10.8 },
    { id: 'gn_w', station: '강남역', axis: 'NS_WALK', xMin: -16.9, xMax: -12.1, zMin: -7.8, zMax: 7.8, centerX: -14.5, centerZ: 0 },
    { id: 'gn_e', station: '강남역', axis: 'NS_WALK', xMin: 12.1, xMax: 16.9, zMin: -7.8, zMax: 7.8, centerX: 14.5, centerZ: 0 },
    // 역삼역 (175, 0)
    { id: 'ys_n', station: '역삼역', axis: 'EW_WALK', xMin: 167.2, xMax: 182.8, zMin: -13.2, zMax: -8.4, centerX: 175, centerZ: -10.8 },
    { id: 'ys_s', station: '역삼역', axis: 'EW_WALK', xMin: 167.2, xMax: 182.8, zMin: 8.4, zMax: 13.2, centerX: 175, centerZ: 10.8 },
    { id: 'ys_w', station: '역삼역', axis: 'NS_WALK', xMin: 161.8, xMax: 166.6, zMin: -7.8, zMax: 7.8, centerX: 164.2, centerZ: 0 },
    { id: 'ys_e', station: '역삼역', axis: 'NS_WALK', xMin: 183.4, xMax: 188.2, zMin: -7.8, zMax: 7.8, centerX: 185.8, centerZ: 0 },
    // 신논현역 (0, -155)
    { id: 'sn_n', station: '신논현역', axis: 'EW_WALK', xMin: -11.5, xMax: 11.5, zMin: -168.2, zMax: -163.4, centerX: 0, centerZ: -165.8 },
    { id: 'sn_s', station: '신논현역', axis: 'EW_WALK', xMin: -11.5, xMax: 11.5, zMin: -146.6, zMax: -141.8, centerX: 0, centerZ: -144.2 },
    { id: 'sn_w', station: '신논현역', axis: 'NS_WALK', xMin: -16.9, xMax: -12.1, zMin: -162.8, zMax: -147.2, centerX: -14.5, centerZ: -155 },
    { id: 'sn_e', station: '신논현역', axis: 'NS_WALK', xMin: 12.1, xMax: 16.9, zMin: -162.8, zMax: -147.2, centerX: 14.5, centerZ: -155 },
    // 언주역 (175, -155)
    { id: 'ej_n', station: '언주역', axis: 'EW_WALK', xMin: 167.2, xMax: 182.8, zMin: -168.2, zMax: -163.4, centerX: 175, centerZ: -165.8 },
    { id: 'ej_s', station: '언주역', axis: 'EW_WALK', xMin: 167.2, xMax: 182.8, zMin: -146.6, zMax: -141.8, centerX: 175, centerZ: -144.2 },
    { id: 'ej_w', station: '언주역', axis: 'NS_WALK', xMin: 161.8, xMax: 166.6, zMin: -162.8, zMax: -147.2, centerX: 164.2, centerZ: -155 },
    { id: 'ej_e', station: '언주역', axis: 'NS_WALK', xMin: 183.4, xMax: 188.2, zMin: -162.8, zMax: -147.2, centerX: 185.8, centerZ: -155 },
  ],
  // Traffic stop line helper offsets relative to each intersection
  STOP_OFFSETS: {
    NS_OFFSET: 14.8,
    GN_EW_OFFSET: 18.6,
    STD_EW_OFFSET: 14.9,
  },
  // 20 Traffic Lanes (Korean right-hand traffic across all 4 major Seoul roads)
  LANES: [
    // Gangnam-daero (X = 0) Southbound (+Z): passes 신논현역 (-155) -> 강남역 (0)
    { id: 'GN_S1', dir: 'S', axis: 'NS', x: -2.5, z: 0, vx: 0, vz: 1, busLane: true, speed: 12.2, minS: -220, maxS: 70, stopLines: [-169.8, -14.8] },
    { id: 'GN_S2', dir: 'S', axis: 'NS', x: -6.1, z: 0, vx: 0, vz: 1, busLane: false, speed: 13.8, minS: -220, maxS: 70, stopLines: [-169.8, -14.8] },
    { id: 'GN_S3', dir: 'S', axis: 'NS', x: -9.6, z: 0, vx: 0, vz: 1, busLane: false, speed: 11.4, minS: -220, maxS: 70, stopLines: [-169.8, -14.8] },
    // Gangnam-daero (X = 0) Northbound (-Z): passes 강남역 (0) -> 신논현역 (-155)
    { id: 'GN_N1', dir: 'N', axis: 'NS', x: 2.5, z: 0, vx: 0, vz: -1, busLane: true, speed: 12.2, minS: -70, maxS: 220, stopLines: [-14.8, 140.2] },
    { id: 'GN_N2', dir: 'N', axis: 'NS', x: 6.1, z: 0, vx: 0, vz: -1, busLane: false, speed: 14.0, minS: -70, maxS: 220, stopLines: [-14.8, 140.2] },
    { id: 'GN_N3', dir: 'N', axis: 'NS', x: 9.6, z: 0, vx: 0, vz: -1, busLane: false, speed: 11.6, minS: -70, maxS: 220, stopLines: [-14.8, 140.2] },

    // Nonhyeon-ro (X = 175) Southbound (+Z): passes 언주역 (-155) -> 역삼역 (0)
    { id: 'NH_S1', dir: 'S', axis: 'NS', x: 169.2, z: 0, vx: 0, vz: 1, busLane: false, speed: 11.8, minS: -220, maxS: 70, stopLines: [-169.8, -14.8] },
    { id: 'NH_S2', dir: 'S', axis: 'NS', x: 172.7, z: 0, vx: 0, vz: 1, busLane: true, speed: 11.0, minS: -220, maxS: 70, stopLines: [-169.8, -14.8] },
    // Nonhyeon-ro (X = 175) Northbound (-Z): passes 역삼역 (0) -> 언주역 (-155)
    { id: 'NH_N1', dir: 'N', axis: 'NS', x: 177.3, z: 0, vx: 0, vz: -1, busLane: true, speed: 11.2, minS: -70, maxS: 220, stopLines: [-14.8, 140.2] },
    { id: 'NH_N2', dir: 'N', axis: 'NS', x: 180.8, z: 0, vx: 0, vz: -1, busLane: false, speed: 12.6, minS: -70, maxS: 220, stopLines: [-14.8, 140.2] },

    // Teheran-ro (Z = 0) Eastbound (+X): passes 강남역 (0) -> 역삼역 (175)
    { id: 'TH_E1', dir: 'E', axis: 'EW', x: 0, z: 2.3, vx: 1, vz: 0, busLane: false, speed: 13.0, minS: -74, maxS: 245, stopLines: [-18.6, 160.1] },
    { id: 'TH_E2', dir: 'E', axis: 'EW', x: 0, z: 5.8, vx: 1, vz: 0, busLane: false, speed: 11.2, minS: -74, maxS: 245, stopLines: [-18.6, 160.1] },
    // Teheran-ro (Z = 0) Westbound (-X): passes 역삼역 (175) -> 강남역 (0)
    { id: 'TH_W1', dir: 'W', axis: 'EW', x: 0, z: -2.3, vx: -1, vz: 0, busLane: false, speed: 13.2, minS: -245, maxS: 74, stopLines: [-189.9, -18.6] },
    { id: 'TH_W2', dir: 'W', axis: 'EW', x: 0, z: -5.8, vx: -1, vz: 0, busLane: false, speed: 11.4, minS: -245, maxS: 74, stopLines: [-189.9, -18.6] },

    // Bongeunsa-ro (Z = -155) Eastbound (+X): passes 신논현역 (0) -> 언주역 (175)
    { id: 'BG_E1', dir: 'E', axis: 'EW', x: 0, z: -152.7, vx: 1, vz: 0, busLane: false, speed: 12.2, minS: -74, maxS: 245, stopLines: [-18.6, 160.1] },
    { id: 'BG_E2', dir: 'E', axis: 'EW', x: 0, z: -149.2, vx: 1, vz: 0, busLane: false, speed: 10.8, minS: -74, maxS: 245, stopLines: [-18.6, 160.1] },
    // Bongeunsa-ro (Z = -155) Westbound (-X): passes 언주역 (175) -> 신논현역 (0)
    { id: 'BG_W1', dir: 'W', axis: 'EW', x: 0, z: -157.3, vx: -1, vz: 0, busLane: false, speed: 12.4, minS: -245, maxS: 74, stopLines: [-189.9, -18.6] },
    { id: 'BG_W2', dir: 'W', axis: 'EW', x: 0, z: -160.8, vx: -1, vz: 0, busLane: false, speed: 10.8, minS: -245, maxS: 74, stopLines: [-189.9, -18.6] },
  ],
};

// Traffic signal cycle timings (seconds)
export const TRAFFIC_TIMING = {
  NS_GREEN: 13.0,
  NS_YELLOW: 2.6,
  ALL_RED_1: 1.4,
  EW_GREEN: 13.0,
  EW_YELLOW: 2.6,
  ALL_RED_2: 1.4,
  PED_BLINK_BEFORE: 3.5,
};

// 10 Iconic Seoul Stores inspired by the real uploaded map!
export const STORES = [
  {
    id: 'cafe',
    name: '강남 브루 카페',
    subtitle: 'GANGNAM BREW',
    station: '강남역',
    buildingPos: { x: -29.5, z: -23.5 },
    pickupPos: { x: -24.0, z: -23.5 },
    facing: 'E',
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
    ],
  },
  {
    id: 'dochi_pizza',
    name: '도치피자 강남점',
    subtitle: 'DOCHI PIZZA',
    station: '강남역',
    buildingPos: { x: 40.0, z: -56.0 },
    pickupPos: { x: 34.5, z: -56.0 },
    facing: 'W',
    awningColor: '#d9534f',
    wallColor: '#fff5ee',
    accentColor: '#a83330',
    signBg: '#8c2320',
    signText: '#fff5eb',
    icon: '🍕',
    cargoType: 'foodbag',
    items: [
      { name: '화덕 마르게리타 피자 세트', icon: '🍕', reward: 155 },
      { name: '감베리 크림 파스타 박스', icon: '🍝', reward: 160 },
    ],
  },
  {
    id: 'macho_chef',
    name: '마초쉐프 강남본점',
    subtitle: 'MACHO CHEF',
    station: '신논현역',
    buildingPos: { x: 30.0, z: -102.0 },
    pickupPos: { x: 24.5, z: -102.0 },
    facing: 'W',
    awningColor: '#e87e3c',
    wallColor: '#fdf2e4',
    accentColor: '#b5541b',
    signBg: '#7a3510',
    signText: '#fff2df',
    icon: '🥩',
    cargoType: 'foodbag',
    items: [
      { name: '마초 삼겹 스테이크 도시락', icon: '🥩', reward: 165 },
      { name: '스파이시 치킨 리조또', icon: '🍛', reward: 150 },
    ],
  },
  {
    id: 'sobok',
    name: '소보키 강남점',
    subtitle: 'SOBOKI',
    station: '강남역',
    buildingPos: { x: 28.5, z: -23.5 },
    pickupPos: { x: 23.0, z: -23.5 },
    facing: 'W',
    awningColor: '#e08b63',
    wallColor: '#fff8ef',
    accentColor: '#ab5e3a',
    signBg: '#7a3f24',
    signText: '#fff5ea',
    icon: '🍱',
    cargoType: 'sushi',
    items: [
      { name: '연어 덮밥 & 가라아게 세트', icon: '🍱', reward: 150 },
      { name: '특선 모둠 초밥 박스', icon: '🍣', reward: 165 },
    ],
  },
  {
    id: 'parcel_gn',
    name: '강남 스마트 택배함',
    subtitle: 'GANGNAM PARCEL',
    station: '강남역',
    buildingPos: { x: -29.0, z: 22.5 },
    pickupPos: { x: -23.5, z: 22.5 },
    facing: 'E',
    awningColor: '#3ca39c',
    wallColor: '#eaf4f4',
    accentColor: '#1f6e68',
    signBg: '#1c5753',
    signText: '#d6fff9',
    icon: '📦',
    cargoType: 'parcel',
    items: [
      { name: '강남 당일 특급 택배', icon: '📦', reward: 145 },
      { name: '꽃다발 선물 택배 박스', icon: '💐', reward: 160 },
    ],
  },
  {
    id: 'paris_sn',
    name: '신논현 베이커리',
    subtitle: 'SINNONHYEON BAKERY',
    station: '신논현역',
    buildingPos: { x: -29.5, z: -178.0 },
    pickupPos: { x: -24.0, z: -178.0 },
    facing: 'E',
    awningColor: '#3a72b8',
    wallColor: '#f3f7fc',
    accentColor: '#214d85',
    signBg: '#16355e',
    signText: '#ffffff',
    icon: '🥐',
    cargoType: 'cake',
    items: [
      { name: '갓 구운 소금빵 & 크루아상', icon: '🥐', reward: 145 },
      { name: '딸기 생크림 미니 케이크', icon: '🍰', reward: 170 },
    ],
  },
  {
    id: 'kalguksu_ej',
    name: '논현 손칼국수',
    subtitle: 'NONHYEON NOODLE',
    station: '언주역',
    buildingPos: { x: 140.0, z: -178.0 },
    pickupPos: { x: 140.0, z: -172.0 },
    facing: 'S',
    awningColor: '#c98838',
    wallColor: '#fff6e8',
    accentColor: '#915c1d',
    signBg: '#663e10',
    signText: '#fff6e0',
    icon: '🍜',
    cargoType: 'foodbag',
    items: [
      { name: '얼큰 바지락 손칼국수 포장', icon: '🍜', reward: 160 },
      { name: '만두 & 보쌈 도시락 세트', icon: '🥟', reward: 175 },
    ],
  },
  {
    id: 'hicks_coffee',
    name: '언주 힉스 커피',
    subtitle: 'EONJU COFFEE LAB',
    station: '언주역',
    buildingPos: { x: 146.0, z: -120.0 },
    pickupPos: { x: 146.0, z: -125.5 },
    facing: 'N',
    awningColor: '#5c82b8',
    wallColor: '#f2f6fa',
    accentColor: '#31507a',
    signBg: '#1e3657',
    signText: '#f4f8ff',
    icon: '☕',
    cargoType: 'coffee',
    items: [
      { name: '스페셜티 콜드브루 캐리어', icon: '☕', reward: 155 },
      { name: '차병원 응원 라떼 세트', icon: '🧋', reward: 165 },
    ],
  },
  {
    id: 'gs_parcel',
    name: '역삼 GS 스마트 택배함',
    subtitle: 'GS TOWER PARCEL',
    station: '역삼역',
    buildingPos: { x: 199.5, z: -22.5 },
    pickupPos: { x: 194.0, z: -22.5 },
    facing: 'W',
    awningColor: '#48a89a',
    wallColor: '#edf7f5',
    accentColor: '#227065',
    signBg: '#19544c',
    signText: '#d6fff7',
    icon: '📦',
    cargoType: 'parcel',
    items: [
      { name: '테헤란로 퀵 서류 봉투', icon: '📄', reward: 175 },
      { name: '오피스 간식 대량 택배', icon: '📦', reward: 185 },
    ],
  },
  {
    id: 'yeoksam_sushi',
    name: '역삼 테헤란 스시',
    subtitle: 'YEOKSAM SUSHI',
    station: '역삼역',
    buildingPos: { x: 112.0, z: -22.0 },
    pickupPos: { x: 112.0, z: -16.5 },
    facing: 'S',
    awningColor: '#4c759e',
    wallColor: '#f5f1e8',
    accentColor: '#2d4b69',
    signBg: '#233b54',
    signText: '#f7ecd8',
    icon: '🍣',
    cargoType: 'sushi',
    items: [
      { name: '생연어 초밥 12p 박스', icon: '🍣', reward: 165 },
      { name: '우동 & 유부초밥 세트', icon: '🍜', reward: 150 },
    ],
  },
  // Extra Corridor Stores right between the 4 stations!
  {
    id: 'teheran_bunsik',
    name: '테헤란 분식당',
    subtitle: 'TEHERAN BUNSIK',
    station: '테헤란로',
    buildingPos: { x: 64.0, z: 22.0 },
    pickupPos: { x: 64.0, z: 16.5 },
    facing: 'N',
    awningColor: '#e86f5c',
    wallColor: '#fff4e6',
    accentColor: '#c94c38',
    signBg: '#c94c38',
    signText: '#fff8ec',
    icon: '🥘',
    cargoType: 'foodbag',
    items: [
      { name: '로제 떡볶이 & 튀김 세트', icon: '🥘', reward: 145 },
      { name: '참치김밥 & 라면 도시락', icon: '🍙', reward: 135 },
    ],
  },
  {
    id: 'euljidarak',
    name: '을지다락 강남',
    subtitle: 'EULJIDARAK',
    station: '강남대로',
    buildingPos: { x: -29.5, z: -72.0 },
    pickupPos: { x: -24.0, z: -72.0 },
    facing: 'E',
    awningColor: '#8c6d53',
    wallColor: '#fcf5ec',
    accentColor: '#5c4330',
    signBg: '#422e1f',
    signText: '#fff4e0',
    icon: '🍛',
    cargoType: 'foodbag',
    items: [
      { name: '다락 오므라이스 도시락', icon: '🍛', reward: 160 },
      { name: '매콤 가츠산도 세트', icon: '🥪', reward: 155 },
    ],
  },
  {
    id: 'novotel_bakery',
    name: '노보텔 블랑제리',
    subtitle: 'NOVOTEL BAKERY',
    station: '봉은사로',
    buildingPos: { x: 58.0, z: -133.0 },
    pickupPos: { x: 58.0, z: -138.5 },
    facing: 'N',
    awningColor: '#b58d5a',
    wallColor: '#fdf8f0',
    accentColor: '#7a5932',
    signBg: '#593f22',
    signText: '#fff8ec',
    icon: '🥖',
    cargoType: 'cake',
    items: [
      { name: '버터 크루아상 기프트 박스', icon: '🥐', reward: 170 },
      { name: '생크림 롤케이크', icon: '🍰', reward: 185 },
    ],
  },
  {
    id: 'samjung_cafe',
    name: '삼정 가든 카페',
    subtitle: 'SAMJUNG CAFE',
    station: '봉은사로',
    buildingPos: { x: 96.0, z: -133.0 },
    pickupPos: { x: 96.0, z: -138.5 },
    facing: 'N',
    awningColor: '#559c78',
    wallColor: '#f4fbf7',
    accentColor: '#326b4e',
    signBg: '#224d37',
    signText: '#eefcf5',
    icon: '🍵',
    cargoType: 'coffee',
    items: [
      { name: '유기농 말차 라떼 2잔', icon: '🍵', reward: 165 },
      { name: '허니 자몽 블랙티 세트', icon: '🫖', reward: 160 },
    ],
  },
  {
    id: 'cha_juk',
    name: '차병원 응원 본죽',
    subtitle: 'EONJU WELLNESS',
    station: '언주역',
    buildingPos: { x: 146.0, z: -82.0 },
    pickupPos: { x: 151.5, z: -82.0 },
    facing: 'E',
    awningColor: '#7ab35c',
    wallColor: '#f5faf0',
    accentColor: '#4c7a33',
    signBg: '#375c24',
    signText: '#f4fff0',
    icon: '🥣',
    cargoType: 'foodbag',
    items: [
      { name: '따뜻한 전복죽 & 장조림', icon: '🥣', reward: 175 },
      { name: '호박죽 & 동치미 세트', icon: '🍲', reward: 160 },
    ],
  },
  {
    id: 'nonhyeon_coffee',
    name: '논현로 브루 랩',
    subtitle: 'NONHYEON BREW',
    station: '논현로',
    buildingPos: { x: 199.5, z: -82.0 },
    pickupPos: { x: 194.0, z: -82.0 },
    facing: 'W',
    awningColor: '#4f7cac',
    wallColor: '#f2f7fc',
    accentColor: '#2d5278',
    signBg: '#1c3754',
    signText: '#eef6ff',
    icon: '☕',
    cargoType: 'coffee',
    items: [
      { name: '아이스 아메리카노 3잔 캐리어', icon: '☕', reward: 165 },
      { name: '바스크 치즈케이크 & 라떼', icon: '🍰', reward: 180 },
    ],
  },
];

// Walk-in Indoor Building Lobbies (robot can drive RIGHT INSIDE the open glass doorway!)
export const LOBBY_BUILDINGS = [
  {
    id: 'lobby_gangnam',
    name: '강남 스마트타워 로비',
    subtitle: 'GANGNAM TOWER LOBBY',
    station: '강남역',
    x: 42.0,
    z: -24.0,
    facing: 'S', // Door opens toward Teheran-ro (+Z)
    width: 10.6,
    depth: 9.2,
    height: 5.2,
    accentColor: '#2d7a6e',
  },
  {
    id: 'lobby_teheran',
    name: '테헤란 오피스 로비',
    subtitle: 'TEHERAN OFFICE LOBBY',
    station: '테헤란로',
    x: 132.0,
    z: 24.5,
    facing: 'N', // Door opens toward Teheran-ro (-Z)
    width: 10.6,
    depth: 9.2,
    height: 5.2,
    accentColor: '#3a628f',
  },
  {
    id: 'lobby_sinnonhyeon',
    name: '신논현 미디어타워 로비',
    subtitle: 'SINNONHYEON LOBBY',
    station: '신논현역',
    x: 36.0,
    z: -131.0,
    facing: 'N', // Door opens toward Bongeunsa-ro (-Z)
    width: 10.6,
    depth: 9.2,
    height: 5.2,
    accentColor: '#8c4c3b',
  },
  {
    id: 'lobby_eonju',
    name: '언주 차메디컬 로비',
    subtitle: 'EONJU MEDICAL LOBBY',
    station: '언주역',
    x: 132.0,
    z: -131.0,
    facing: 'N', // Door opens toward Bongeunsa-ro (-Z)
    width: 10.6,
    depth: 9.2,
    height: 5.2,
    accentColor: '#5c7c48',
  },
];

// 14 Cozy Customer Drop-off Locations spanning all 4 stations & mid-corridors!
export const CUSTOMERS = [
  { id: 'c_gn_1', name: '지민 (강남역 10번 출구)', station: '강남역', pos: { x: -16.8, z: -27.5 }, facing: 0.4, shirtColor: '#f29e8e', hairColor: '#3b2c26', thanks: ['강남역 10번 출구까지 안전하게 와줘서 고마워요! ✨', '뚜껑 열리는 거 진짜 귀여워요!'] },
  { id: 'c_gn_2', name: '민수 (강남역 11번 출구)', station: '강남역', pos: { x: 18.0, z: -32.5 }, facing: -0.5, shirtColor: '#76c7a8', hairColor: '#222228', thanks: ['시간 맞춰 딱 도착했네요! 최고야 👍', '신호 잘 지키는 착한 배달봇!'] },
  { id: 'c_gn_3', name: '도윤 (강남역 9번 출구)', station: '강남역', pos: { x: -18.5, z: 27.5 }, facing: 2.5, shirtColor: '#5cb8a5', hairColor: '#25252b', thanks: ['9번 출구 앞 완벽 배달! ★★★★★', '안전운행 고마워요!'] },
  { id: 'c_gn_4', name: '유진 (강남역 12번 출구)', station: '강남역', pos: { x: 21.0, z: 24.5 }, facing: -2.7, shirtColor: '#d98cb3', hairColor: '#3a271f', thanks: ['따뜻하게 잘 도착했어요! 고마워요 🍂', '행복한 하루 보내요~'] },

  { id: 'c_th_1', name: '태현 (한국지식재산센터 앞)', station: '테헤란로', pos: { x: 88.0, z: 14.0 }, facing: 3.1, shirtColor: '#69b3e7', hairColor: '#232028', thanks: ['강남역에서 테헤란로까지 쭉 달려와줬네요! 🚀', '회의 전에 딱 도착했어요!'] },
  { id: 'c_th_2', name: '서연 (을지다락 골목 앞)', station: '강남대로', pos: { x: 52.0, z: -34.0 }, facing: -1.2, shirtColor: '#8ab4f8', hairColor: '#2c221e', thanks: ['점심시간이 훨씬 즐거워졌어요 ☕', '안전하게 와줘서 고마워요!'] },

  { id: 'c_ys_1', name: '현우 (역삼역 4번 출구)', station: '역삼역', pos: { x: 158.0, z: -26.5 }, facing: -0.8, shirtColor: '#69c29e', hairColor: '#22242c', thanks: ['역삼역까지 직접 배달해 주다니 감동이에요 💛', '논현로 사거리까지 안전운행 최고!'] },
  { id: 'c_ys_2', name: '소민 (역삼역 7번 출구)', station: '역삼역', pos: { x: 193.0, z: -32.0 }, facing: -2.2, shirtColor: '#e698b9', hairColor: '#3b261e', thanks: ['GS타워 앞까지 완벽한 배달! 🎉', '눈웃음이 너무 귀여워요 ^^'] },
  { id: 'c_ys_3', name: '우진 (역삼역 2번 출구)', station: '역삼역', pos: { x: 193.0, z: 22.0 }, facing: -2.6, shirtColor: '#98a6e6', hairColor: '#1f1e24', thanks: ['역삼역 직장인의 오후를 구해줬어요! 💻', '별 다섯 개 드려요 ★★★★★'] },

  { id: 'c_sn_1', name: '하은 (신논현역 3번 출구)', station: '신논현역', pos: { x: 18.0, z: -175.0 }, facing: -0.8, shirtColor: '#e8b954', hairColor: '#4a3225', thanks: ['신논현역까지 달려와줘서 고마워요! 🌿', '강남대로 신호 잘 지키는 모범봇!'] },
  { id: 'c_sn_2', name: '지호 (신논현역 7번 출구)', station: '신논현역', pos: { x: -18.5, z: -135.0 }, facing: 1.1, shirtColor: '#a3d179', hairColor: '#29221d', thanks: ['봉은사로 건너오느라 고생했어! 최고야 ✨', '따끈따끈하게 잘 받았어요!'] },

  { id: 'c_ej_1', name: '수아 (언주역 1번 출구)', station: '언주역', pos: { x: 158.0, z: -174.0 }, facing: -0.6, shirtColor: '#c792ea', hairColor: '#412b20', thanks: ['언주역 9호선 앞까지 너무 빨리 왔어요 🌸', '다음에도 또 만나요!'] },
  { id: 'c_ej_2', name: '준호 (언주역 차병원 앞)', station: '언주역', pos: { x: 118.0, z: -138.0 }, facing: -2.9, shirtColor: '#6d83c7', hairColor: '#1f1d24', thanks: ['차병원 앞까지 안전하게 배달 완료! 감사해요 💙', '귀여운 로봇 덕분에 힘이 나네요!'] },
  { id: 'c_ej_3', name: '예린 (언주역 4번 출구)', station: '언주역', pos: { x: 193.0, z: -174.0 }, facing: -2.2, shirtColor: '#f2c179', hairColor: '#3f2c22', thanks: ['먼 길 달려와줘서 정말 고마워요! 🍂', '언주역까지 힐링 가득이네요!'] },

  // 4 Indoor Building Lobby Customers (robot drives RIGHT INSIDE the glass doorway!)
  { id: 'c_lobby_gn', name: '채원 (강남 스마트타워 1층 로비)', station: '강남역', indoor: true, lobbyName: '강남 스마트타워 로비', pos: { x: 42.0, z: -25.6 }, facing: 0.0, shirtColor: '#68b8a8', hairColor: '#33241d', thanks: ['우와! 건물 로비 안까지 직접 들어와줬어요! 🏢✨', '로비에서 편하게 받아서 너무 좋아요!'] },
  { id: 'c_lobby_th', name: '성민 (테헤란 오피스 1층 로비)', station: '테헤란로', indoor: true, lobbyName: '테헤란 오피스 로비', pos: { x: 132.0, z: 26.1 }, facing: Math.PI, shirtColor: '#7294e6', hairColor: '#21222c', thanks: ['엘리베이터 앞까지 직접 배달이라니 대박이에요! 🚀', '비가 와도 걱정 없는 로봇 배달이네요!'] },
  { id: 'c_lobby_sn', name: '보람 (신논현 미디어타워 로비)', station: '신논현역', indoor: true, lobbyName: '신논현 미디어타워 로비', pos: { x: 36.0, z: -129.4 }, facing: Math.PI, shirtColor: '#f08b7d', hairColor: '#3d2820', thanks: ['로비 자동문 지나서 딱 와주는 게 너무 귀엽다! 💛', '따뜻하게 잘 먹을게요, 조심히 가요!'] },
  { id: 'c_lobby_ej', name: '다혜 (언주 차메디컬 로비)', station: '언주역', indoor: true, lobbyName: '언주 차메디컬 로비', pos: { x: 132.0, z: -129.4 }, facing: Math.PI, shirtColor: '#a6c478', hairColor: '#2c221d', thanks: ['병원 로비 안까지 안전하게 와줘서 고마워요 🌿', '환자분들이랑 같이 보고 미소 지었어요!'] },
];

// 8 Foreign Tourist Guide Stands (Test: Japanese tourists who FOLLOW behind your robot!)
export const TOURIST_STANDS = [
  { id: 'tour_gn_1', nationality: 'JP', flag: '🇯🇵', name: '일본인 관광객 (유키)', greeting: 'すみません、駅三駅まで案内してもらえますか？', pos: { x: 16.5, z: -19.5 }, destStation: '역삼역', destPos: { x: 158.5, z: -18.5 }, fare: 260, shirtColor: '#f5a9b8', hairColor: '#2a2220', thanks: 'ありがとうございます！本当に親切なロボットですね！✨', thanksKo: '감사합니다! 정말 친절한 로봇이네요!' },
  { id: 'tour_gn_2', nationality: 'JP', flag: '🇯🇵', name: '일본인 관광객 (켄타)', greeting: '新論峴駅までついて行ってもいいですか？', pos: { x: -16.5, z: -19.5 }, destStation: '신논현역', destPos: { x: -16.5, z: -139.0 }, fare: 250, shirtColor: '#7ec8e3', hairColor: '#22242d', thanks: '助かりました！韓国旅行が楽しくなりました！', thanksKo: '덕분에 찾았어요! 한국 여행이 즐거워졌어요!' },
  { id: 'tour_ys_1', nationality: 'JP', flag: '🇯🇵', name: '일본인 관광객 (사쿠라)', greeting: '江南駅まで道を教えていただけますか？', pos: { x: 159.5, z: -19.0 }, destStation: '강남역', destPos: { x: 18.5, z: -19.0 }, fare: 260, shirtColor: '#ffd166', hairColor: '#3a2920', thanks: 'すごいです！かわいい案内ロボットありがとう！💛', thanksKo: '대단해요! 귀여운 안내 로봇 고마워요!' },
  { id: 'tour_ys_2', nationality: 'JP', flag: '🇯🇵', name: '일본인 관광객 (하루)', greeting: '彦州駅の方へ行きたいのですが、案内できますか？', pos: { x: 191.5, z: -19.5 }, destStation: '언주역', destPos: { x: 191.5, z: -139.0 }, fare: 255, shirtColor: '#a0c4ff', hairColor: '#1f2128', thanks: '道に迷わず着けました！ありがとうございます！', thanksKo: '길 안 잃고 도착했어요! 감사합니다!' },
  { id: 'tour_sn_1', nationality: 'JP', flag: '🇯🇵', name: '일본인 관광객 (미유)', greeting: '彦州駅まで一緒に行ってもらえますか？', pos: { x: 16.5, z: -171.0 }, destStation: '언주역', destPos: { x: 159.5, z: -171.0 }, fare: 270, shirtColor: '#caffbf', hairColor: '#352620', thanks: 'とても優しいですね！写真を撮りたくなりました！', thanksKo: '너무 친절해요! 사진 찍고 싶어졌어요!' },
  { id: 'tour_sn_2', nationality: 'JP', flag: '🇯🇵', name: '일본인 관광객 (렌)', greeting: '江南駅まで先導してもらえると助かります！', pos: { x: 16.5, z: -139.0 }, destStation: '강남역', destPos: { x: 16.5, z: -19.0 }, fare: 250, shirtColor: '#bdb2ff', hairColor: '#24222b', thanks: 'カンナム駅に着きました！サンキューです！', thanksKo: '강남역에 도착했어요! 고마워요!' },
  { id: 'tour_ej_1', nationality: 'JP', flag: '🇯🇵', name: '일본인 관광객 (하나)', greeting: '駅三駅まで案内をお願いできますか？', pos: { x: 159.5, z: -139.0 }, destStation: '역삼역', destPos: { x: 159.5, z: -19.0 }, fare: 255, shirtColor: '#ffc6ff', hairColor: '#30221e', thanks: 'ありがとうございます！また会いたいですね！🌸', thanksKo: '감사합니다! 또 만나고 싶네요!' },
  { id: 'tour_ej_2', nationality: 'JP', flag: '🇯🇵', name: '일본인 관광객 (소라)', greeting: '新論峴駅までついて行ってもよろしいですか？', pos: { x: 159.5, z: -171.0 }, destStation: '신논현역', destPos: { x: 16.5, z: -171.0 }, fare: 270, shirtColor: '#9bf6ff', hairColor: '#22242a', thanks: '最高のガイドロボットでした！カムサハムニダ！', thanksKo: '최고의 가이드 로봇이었어요! 감사합니다!' },
];
// Backward alias for any legacy references
export const TAXI_STANDS = TOURIST_STANDS;

// 16 Subway Exits across all 4 stations (real Seoul Metro line colors!)
export const SUBWAY_EXITS = [
  // 강남역 (0, 0) - 2호선 & 신분당선
  { exitNum: '10', line: '2호선', stationName: '강남역', stationEn: 'Gangnam Station', x: -18.5, z: -15.5, rotY: Math.PI / 2 },
  { exitNum: '11', line: '2호선', stationName: '강남역', stationEn: 'Gangnam Station', x: 18.5, z: -15.5, rotY: -Math.PI / 2 },
  { exitNum: '12', line: '2호선', stationName: '강남역', stationEn: 'Gangnam Station', x: 18.5, z: 15.5, rotY: -Math.PI / 2 },
  { exitNum: '9', line: '신분당', stationName: '강남역', stationEn: 'Gangnam Station', x: -18.5, z: 15.5, rotY: Math.PI / 2 },
  // 역삼역 (175, 0) - 2호선
  { exitNum: '4', line: '2호선', stationName: '역삼역', stationEn: 'Yeoksam Station', x: 160.2, z: -15.5, rotY: Math.PI / 2 },
  { exitNum: '6', line: '2호선', stationName: '역삼역', stationEn: 'Yeoksam Station', x: 189.8, z: -15.5, rotY: -Math.PI / 2 },
  { exitNum: '2', line: '2호선', stationName: '역삼역', stationEn: 'Yeoksam Station', x: 189.8, z: 15.5, rotY: -Math.PI / 2 },
  { exitNum: '3', line: '2호선', stationName: '역삼역', stationEn: 'Yeoksam Station', x: 160.2, z: 15.5, rotY: Math.PI / 2 },
  // 신논현역 (0, -155) - 9호선 & 신분당선
  { exitNum: '2', line: '9호선', stationName: '신논현역', stationEn: 'Sinnonhyeon Stn.', x: -18.5, z: -170.5, rotY: Math.PI / 2 },
  { exitNum: '4', line: '9호선', stationName: '신논현역', stationEn: 'Sinnonhyeon Stn.', x: 18.5, z: -170.5, rotY: -Math.PI / 2 },
  { exitNum: '6', line: '신분당', stationName: '신논현역', stationEn: 'Sinnonhyeon Stn.', x: 18.5, z: -139.5, rotY: -Math.PI / 2 },
  { exitNum: '7', line: '신분당', stationName: '신논현역', stationEn: 'Sinnonhyeon Stn.', x: -18.5, z: -139.5, rotY: Math.PI / 2 },
  // 언주역 (175, -155) - 9호선
  { exitNum: '2', line: '9호선', stationName: '언주역', stationEn: 'Eonju Station', x: 160.2, z: -170.5, rotY: Math.PI / 2 },
  { exitNum: '4', line: '9호선', stationName: '언주역', stationEn: 'Eonju Station', x: 189.8, z: -170.5, rotY: -Math.PI / 2 },
  { exitNum: '6', line: '9호선', stationName: '언주역', stationEn: 'Eonju Station', x: 189.8, z: -139.5, rotY: -Math.PI / 2 },
  { exitNum: '8', line: '9호선', stationName: '언주역', stationEn: 'Eonju Station', x: 160.2, z: -139.5, rotY: Math.PI / 2 },
];

// Healing Upgrades
export const UPGRADES = [
  { id: 'wheels', name: '실리콘 힐링 바퀴', desc: '주행 속도가 18% 더 부드럽고 빨라져요', cost: 220, icon: '🛞', maxLevel: 3 },
  { id: 'lidMotor', name: '스무스 뚜껑 서보', desc: '뚜껑 슬라이드와 상하차 속도가 25% 빨라져요', cost: 180, icon: '⚡', maxLevel: 3 },
  { id: 'smileLed', name: '반짝이는 미소 LED', desc: '배달 완료 시 힐링 포인트 +30 보너스', cost: 260, icon: '✨', maxLevel: 3 },
];

// Time-of-day Cozy Lighting Presets
export const TIME_PRESETS = {
  morning: {
    label: '아침',
    skyTop: '#7cc7f7',
    skyBottom: '#f9ebd2',
    fogColor: '#dcecf7',
    fogNear: 75,
    fogFar: 210,
    sunColor: '#fff5e0',
    sunIntensity: 2.0,
    sunPos: [38, 56, 26],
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
    fogNear: 68,
    fogFar: 200,
    sunColor: '#ff9452',
    sunIntensity: 2.3,
    sunPos: [-48, 24, 30],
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
    fogNear: 65,
    fogFar: 195,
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
