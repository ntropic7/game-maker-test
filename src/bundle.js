// 자동 생성 파일입니다. src/scenes.js, src/game.js, src/audio.js, src/app.js 수정 뒤 npm run build를 실행하세요.
'use strict';
const {ZONES,STAGE1_ACTS,RUN_CONDITIONS,CONVOY_TACTICS,THREAT_PATTERNS,ROUTES,UPGRADES,GEARS,PREPARATIONS,STORY,GUIDE_STEPS}=(()=>{
const ZONES = Object.freeze([
  { id: 'ember', name: '불씨 과수원', chapter: '1-1', subtitle: '누리와 주민을 구출하세요.', durationMs: 360000, rescueGoal: 12, sky: '#091a28', ground: '#173b3b', accent: '#ffbf69', bossName: '잿불 장수풍뎅이' },
  { id: 'marsh', name: '안개 습지', chapter: '1-2', subtitle: '준비 중', durationMs: 360000, rescueGoal: 14, sky: '#10273a', ground: '#1b4649', accent: '#8ff0d0', bossName: '늪지 파수꾼' }
]);

const STAGE1_ACTS = Object.freeze([
  { id: 1, short: '구조', title: '주민 3명 구조', detail: '주민에게 가까이 가세요.' },
  { id: 2, short: '탈출로', title: '탈출로 확보', detail: '안전한 길과 지름길 중 하나를 선택하세요.' },
  { id: 3, short: '구출', title: '고립된 주민 구출', detail: '가족과 수리 작업대를 확보하세요.' },
  { id: 4, short: '결전', title: '누리 구출', detail: '불꽃 기둥을 끄고 보스를 처치하세요.' }
]);

const RUN_CONDITIONS = Object.freeze([
  { id: 'crosswind', icon: 'wind', name: '강풍', badge: '적의 탄환이 휘어집니다', detail: '바람 때문에 적의 탄환이 옆으로 휘어집니다.', patternOrder: ['charge-lane', 'rear-raid', 'crossfire'] },
  { id: 'spreading-fire', icon: 'flame', name: '번지는 불길', badge: '공격 후 불길이 남습니다', detail: '적의 공격이 끝난 자리에 불길이 남습니다.', patternOrder: ['crossfire', 'rear-raid', 'charge-lane'] },
  { id: 'ambush-night', icon: 'tail-enemy', name: '적 증원', badge: '공격마다 적이 추가됩니다', detail: '공격이 시작될 때마다 적이 한 마리 더 나타납니다.', patternOrder: ['rear-raid', 'charge-lane', 'crossfire'] }
]);

const CONVOY_TACTICS = Object.freeze([
  { id: 'compact', icon: 'tail-shield', name: '대열 좁히기', badge: '주민 간격 감소', detail: '주민들이 가까이 따라옵니다.', tradeoff: '공격 속도 -12%' },
  { id: 'assault', icon: 'double-shot', name: '공격 강화', badge: '공격 속도 +20%', detail: '적을 더 빠르게 공격합니다.', tradeoff: '주민 간격 증가' },
  { id: 'beacon', icon: 'safe-zone', name: '안전 강화', badge: '안전지대 범위 증가', detail: '주민을 더 쉽게 대피시킵니다.', tradeoff: '이동 속도 -8% · 방패 1회' }
]);

const THREAT_PATTERNS = Object.freeze([
  { id: 'rear-raid', name: '후방 기습', short: '뒤쪽을 지키세요!', color: '#ff63ae', warning: '호송대 뒤쪽에 적이 나타납니다.', counter: '뒤쪽으로 이동해 대시' },
  { id: 'crossfire', name: '양쪽 사격', short: '중앙에서 벗어나세요!', color: '#d99cff', warning: '양쪽에서 탄환이 날아옵니다.', counter: '빈 공간으로 이동' },
  { id: 'charge-lane', name: '연속 돌진', short: '붉은 경로를 피하세요!', color: '#ff7b62', warning: '적이 두 번 연속 돌진합니다.', counter: '경고선 밖으로 이동' }
]);

const ROUTES = Object.freeze([
  { id: 'safe', icon: 'shield', name: '안전한 길', badge: '주민 4명', detail: '체력을 2 회복하고 적이 적게 나타납니다.', target: 7 },
  { id: 'bold', icon: 'flame', name: '위험한 지름길', badge: '주민 6명 · 부품 +2', detail: '더 많은 주민을 구할 수 있지만 불길과 적이 늘어납니다.', target: 9 }
]);

const UPGRADES = Object.freeze([
  { id: 'twin', category: 'attack', icon: 'double-shot', name: '두 갈래 탄환', detail: '탄환을 한 발 더 발사합니다.', result: '동시에 두 방향 공격', counter: '양쪽 사격에 유리', max: 2 },
  { id: 'pierce', category: 'attack', icon: 'pierce', name: '관통탄', detail: '탄환이 적 하나를 관통합니다.', result: '일직선의 적을 함께 공격', counter: '밀집한 적에게 유리', max: 2 },
  { id: 'bankshot', category: 'attack', icon: 'return-wave', name: '충격파', detail: '대피할 때 주변 적에게 피해를 줍니다.', result: '안전지대 주변의 적 공격', counter: '적 증원에 유리', max: 1 },
  { id: 'orbit', category: 'escort', icon: 'guard-light', name: '수호 불빛', detail: '주민 주변을 도는 불빛이 적을 공격합니다.', result: '호송대 주변 자동 공격', counter: '후방 기습에 유리', max: 2 },
  { id: 'trailguard', category: 'escort', icon: 'tail-shield', name: '보호막', detail: '주민 이탈을 한 번 막습니다.', result: '첫 후방 기습 방어', counter: '후방 기습에 유리', max: 1 },
  { id: 'vital', category: 'escort', icon: 'heart', name: '체력 강화', detail: '최대 체력과 현재 체력이 2 늘어납니다.', result: '최대 체력 +2', counter: '불길에 유리', max: 2 },
  { id: 'haste', category: 'mobility', icon: 'boots', name: '신속', detail: '이동과 공격 속도가 18% 빨라집니다.', result: '이동·공격 속도 +18%', counter: '연속 돌진에 유리', max: 2 },
  { id: 'magnet', category: 'mobility', icon: 'rescue-range', name: '구조 범위', detail: '더 멀리 있는 주민도 합류합니다.', result: '구조 범위 증가', counter: '불길 주변 구조에 유리', max: 2 }
]);

const GEARS = Object.freeze([
  { id: 'pike', icon: 'lantern-spear', name: '등불 창', detail: '대피할 때 가까운 적을 관통합니다.', counter: '공격형 장비' },
  { id: 'ward', icon: 'moss-shield', name: '이끼 방패', detail: '대피할 때 피해를 한 번 막는 방패를 얻습니다.', counter: '방어형 장비' }
]);

const PREPARATIONS = Object.freeze([
  { id: 'flare', icon: 'signal', name: '구조 신호탄', detail: '부품 3개 · 다음 출동의 구조 범위 증가' },
  { id: 'bandage', icon: 'bandage', name: '응급 붕대', detail: '부품 3개 · 다음 출동 최대 체력 +2' }
]);

const STORY = Object.freeze({
  intro: { speaker: '피오', text: '누리가 아직 과수원 안에 있어. 주민들을 데리고 함께 돌아오자.' },
  emberClear: { speaker: '누리', text: '다들 무사해서 다행이야. 이제 과수원도 다시 밝아질 거야.' },
  ending: { speaker: '피오', text: '구조 완료. 다음 출동도 이 기세로 가자!' }
});

const GUIDE_STEPS = Object.freeze([
  { id: 'move', title: '주민에게 이동하세요', detail: '화면을 누르거나 드래그해 이동합니다.', line: '먼저 주민 세 명을 찾자!' },
  { id: 'escort', title: '주민을 모으세요', detail: '주민이 많을수록 공격력이 올라갑니다.', line: '좋아! 주민들이 뒤따라오고 있어.' },
  { id: 'return', title: '안전지대로 돌아가세요', detail: '중앙의 초록 원으로 주민을 데려오세요.', line: '이제 중앙 안전지대로 돌아가자!' },
  { id: 'route', title: '강화 효과를 선택하세요', detail: '이번 출동에 적용할 효과를 고릅니다.', line: '우리에게 필요한 효과를 고르자.' },
  { id: 'tail', title: '뒤쪽의 적을 막으세요', detail: '분홍 경고가 보이면 뒤쪽으로 대시하세요.', line: '뒤쪽에 적이 나타났어!' },
  { id: 'family', title: '고립된 주민을 구하세요', detail: '구조 지점을 잠시 지키면 주민이 합류합니다.', line: '원 안을 지키면 구조할 수 있어.' },
  { id: 'boss', title: '누리를 구출하세요', detail: '불꽃 기둥 세 개를 끄고 보스를 처치하세요.', line: '붉은 경고선만 피하면 돼!' }
]);

return {ZONES,STAGE1_ACTS,RUN_CONDITIONS,CONVOY_TACTICS,THREAT_PATTERNS,ROUTES,UPGRADES,GEARS,PREPARATIONS,STORY,GUIDE_STEPS};
})();
const {SAVE_SCHEMA_VERSION,TUNING,hashUnit,createRunPlan,getFormationTier,getReturnBonus,createProfile,loadProfile,saveProfile,createGame,startRun,setMove,stopMove,activateDash,chooseRoute,chooseUpgrade,chooseTactic,stepGame,chooseGear,choosePreparation,enterOutpost,getObjective,getSnapshot}=(()=>{


const SAVE_SCHEMA_VERSION = 60;
const TUNING = Object.freeze({
  maxDt: 50,
  safeRadius: 0.105,
  pickupRadius: 0.047,
  playerRadius: 0.025,
  shotInterval: 440,
  enemySpawnInterval: 1450,
  damageGraceMs: 700,
  dashCooldownMs: 5500,
  dashDurationMs: 260,
  dashDamage: 8,
  trailStrikeDurationMs: 520,
  trailStrikeRadius: 0.034,
  trailStrikeDamage: 7,
  orbitIntervalMs: 800,
  rescueHoldMs: 2500,
  offlineCapMs: 4 * 60 * 60 * 1000
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, Number.isFinite(+value) ? +value : min));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pointSegmentDistance = (point, start, end) => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return distance(point, start);
  const amount = clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared, 0, 1);
  return distance(point, { x: start.x + dx * amount, y: start.y + dy * amount });
};
const addEvent = (state, type, detail = {}) => ({
  ...state,
  // 세부 정보가 사건 이름이나 발생 시각을 덮어쓰지 못하게 공통 필드를 마지막에 고정한다.
  events: [...state.events, { ...detail, type, at: state.runMs }]
});
const upgradeLevel = (state, id) => state.upgrades.filter(item => item === id).length;
const tactic = state => CONVOY_TACTICS.find(item => item.id === state.tacticId) || null;

// 난수 호출 순서가 바뀌어도 다른 습격 패턴이 흔들리지 않도록 이름으로 분리한다.
function hashUnit(seed, namespace = '') {
  let value = (Number(seed) || 1) >>> 0;
  for (let index = 0; index < namespace.length; index++) {
    value ^= namespace.charCodeAt(index);
    value = Math.imul(value, 16777619) >>> 0;
  }
  value ^= value >>> 16;
  value = Math.imul(value, 2246822507) >>> 0;
  value ^= value >>> 13;
  return (value >>> 0) / 4294967296;
}

function createRunPlan(seed, conditionId = null) {
  const condition = RUN_CONDITIONS.find(item => item.id === conditionId)
    || RUN_CONDITIONS[Math.floor(hashUnit(seed, 'condition') * RUN_CONDITIONS.length)];
  return { seed, conditionId: condition.id, patternOrder: [...condition.patternOrder] };
}

const getFormationTier = carried => carried >= 9 ? 3 : carried >= 6 ? 2 : carried >= 3 ? 1 : 0;
const getReturnBonus = carried => {
  const tier = getFormationTier(carried);
  return { tier, xp: [0, 1, 2, 4][tier], materials: [0, 1, 2, 4][tier] };
};

function random(state) {
  const seed = ((state.seed || 1) * 1664525 + 1013904223) >>> 0;
  return [{ ...state, seed }, seed / 4294967296];
}

function normalizeProfile(raw = {}, now = Date.now()) {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    zoneUnlocked: clamp(Math.floor(raw.zoneUnlocked || 1), 1, 2),
    clearedZones: [...(raw.clearedZones || [])].filter(id => ZONES.some(zone => zone.id === id)),
    materials: Math.max(0, Math.floor(raw.materials || 0)),
    gear: GEARS.some(item => item.id === raw.gear) ? raw.gear : null,
    preparation: PREPARATIONS.some(item => item.id === raw.preparation) ? raw.preparation : null,
    rescued: [...(raw.rescued || [])].filter(Boolean),
    tutorialComplete: Boolean(raw.tutorialComplete),
    lastSeenAt: Math.max(0, Number(raw.lastSeenAt) || now),
    bestBanked: Math.max(0, Math.floor(raw.bestBanked || 0)),
    runsStarted: Math.max(0, Math.floor(raw.runsStarted || 0)),
    runsCompleted: Math.max(0, Math.floor(raw.runsCompleted || 0)),
    discoveredConditions: [...new Set(raw.discoveredConditions || [])].filter(id => RUN_CONDITIONS.some(item => item.id === id)),
    conditionRecords: Object.fromEntries(Object.entries(raw.conditionRecords || {}).filter(([id]) => RUN_CONDITIONS.some(item => item.id === id))),
    pendingMigrationNotice: [30, 50].includes(Number(raw.schemaVersion))
  };
}

function createProfile(now = Date.now()) {
  return normalizeProfile({}, now);
}

function loadProfile(text, now = Date.now()) {
  try {
    const raw = JSON.parse(text);
    // 이전 저장은 재화와 장비를 유지한 채 v0.6으로 옮긴다.
    return [30, 50, SAVE_SCHEMA_VERSION].includes(Number(raw?.schemaVersion)) ? normalizeProfile(raw, now) : createProfile(now);
  } catch {
    return createProfile(now);
  }
}

function saveProfile(state, now = Date.now()) {
  return JSON.stringify({ ...normalizeProfile(state.profile, now), lastSeenAt: now });
}

function createGame(profile = createProfile(), now = Date.now()) {
  const clean = normalizeProfile(profile, now);
  const awayMs = clamp(now - clean.lastSeenAt, 0, TUNING.offlineCapMs);
  const offlineMaterials = Math.floor(awayMs / 20000) * clean.clearedZones.length;
  clean.materials += offlineMaterials;
  const previewSeed = 73129 + clean.runsStarted * 9973;
  // 플레이어가 같은 밤을 연속으로 받아 재도전 변화를 느끼지 못하는 일을 막는다.
  const previewCondition = RUN_CONDITIONS[clean.runsStarted % RUN_CONDITIONS.length].id;
  const previewPlan = createRunPlan(previewSeed, previewCondition);
  return {
    phase: 'title',
    zoneIndex: 0,
    runMs: 0,
    seed: previewSeed,
    conditionId: previewPlan.conditionId,
    patternOrder: previewPlan.patternOrder,
    patternIndex: 0,
    activePattern: null,
    nextPatternAt: 0,
    patternHistory: [],
    tacticId: null,
    upgradeOfferIndex: 0,
    residentEffects: [],
    patternWarningBonusMs: 0,
    profile: clean,
    player: { x: 0.5, y: 0.72, hp: 12, maxHp: 12, invulnerableMs: 0 },
    move: { x: 0, y: 0 },
    enemies: [],
    projectiles: [],
    enemyShots: [],
    drops: [],
    signals: [],
    hazards: [],
    rescueSites: [],
    trail: [],
    history: [],
    banked: 0,
    carried: 0,
    kills: 0,
    score: 0,
    combo: 0,
    comboMs: 0,
    level: 1,
    xp: 0,
    nextXp: 3,
    upgrades: [],
    pendingChoices: [],
    resumePhase: 'playing',
    act: 0,
    actStartedAt: 0,
    routeChoice: null,
    routeTarget: 0,
    familyFirst: null,
    guideMode: 'compact',
    guideStep: 0,
    world: { leftLit: false, rightLit: false, gateOpen: false, familySafe: false, dawn: 0 },
    bossSpawned: false,
    bossUnlocked: false,
    bossDefeated: false,
    bossEnraged: false,
    bossFinale: false,
    bossPatternTriggered: false,
    spawnMs: 0,
    shotMs: 0,
    hazardMs: 0,
    orbitMs: 0,
    dashCooldownMs: 0,
    dashMs: 0,
    dashHits: [],
    trailStrikeMs: 0,
    trailStrikeHits: [],
    trailStrikeCount: 0,
    trailComboTriggered: false,
    firstAmbushStarted: false,
    shieldReady: false,
    events: offlineMaterials ? [{ type: 'offline_materials', amount: offlineMaterials, at: 0 }] : []
  };
}

function firstSignals() {
  return [
    { id: 'resident-medic', role: '의무병', effect: 'medic', x: 0.22, y: 0.73, age: 0 },
    { id: 'resident-mechanic', role: '정비공', effect: 'mechanic', x: 0.27, y: 0.32, age: 0 },
    { id: 'resident-scout', role: '정찰병', effect: 'scout', x: 0.77, y: 0.36, age: 0 }
  ];
}

function startRun(state, zoneIndex = 0, options = {}) {
  if (!['title', 'outpost', 'gameover', 'complete', 'gear'].includes(state.phase)) return state;
  const fullGuide = typeof options === 'boolean' ? options : options.guide ?? !state.profile.tutorialComplete;
  const prep = state.profile.preparation;
  const maxHp = 12 + (prep === 'bandage' ? 2 : 0);
  const upgrades = prep === 'flare' ? ['magnet'] : [];
  const base = createGame({ ...state.profile, preparation: null }, Date.now());
  const seed = Number(options.seed) || base.seed;
  const plan = createRunPlan(seed, options.conditionId || base.conditionId);
  return addEvent({
    ...base,
    phase: 'playing',
    zoneIndex: clamp(zoneIndex, 0, 0),
    runMs: 0,
    player: { x: 0.5, y: 0.72, hp: maxHp, maxHp, invulnerableMs: 0 },
    signals: firstSignals(),
    upgrades,
    seed,
    conditionId: plan.conditionId,
    patternOrder: plan.patternOrder,
    patternIndex: 0,
    activePattern: null,
    nextPatternAt: 0,
    patternHistory: [],
    tacticId: null,
    upgradeOfferIndex: 0,
    residentEffects: [],
    patternWarningBonusMs: 0,
    act: 1,
    actStartedAt: 0,
    guideMode: fullGuide ? 'full' : 'compact',
    guideStep: 0,
    profile: {
      ...base.profile,
      runsStarted: base.profile.runsStarted + 1,
      discoveredConditions: [...new Set([...base.profile.discoveredConditions, plan.conditionId])],
      pendingMigrationNotice: false
    }
  }, 'run_started', { guideMode: fullGuide ? 'full' : 'compact', conditionId: plan.conditionId, seed });
}

function setMove(state, x = 0, y = 0) {
  const length = Math.hypot(x, y) || 1;
  return { ...state, move: { x: clamp(x / length, -1, 1), y: clamp(y / length, -1, 1) } };
}

const stopMove = state => ({ ...state, move: { x: 0, y: 0 } });

function activateDash(state) {
  if (state.phase !== 'playing' || state.dashCooldownMs > 0 || state.dashMs > 0) return state;
  const moving = Math.hypot(state.move.x, state.move.y) > 0.1;
  const move = moving ? state.move : { x: 0, y: -1 };
  return addEvent({
    ...state,
    move,
    dashMs: TUNING.dashDurationMs,
    dashCooldownMs: TUNING.dashCooldownMs,
    dashHits: [],
    trailStrikeMs: state.carried ? TUNING.trailStrikeDurationMs : 0,
    trailStrikeHits: [],
    trailStrikeCount: 0,
    trailComboTriggered: false,
    player: { ...state.player, invulnerableMs: TUNING.dashDurationMs + 140 }
  }, state.carried ? 'trail_strike_started' : 'rescue_dash', { carried: state.carried });
}

function enemyStats(type) {
  if (type === 'boss') return { hp: 600, speed: 0.024, radius: 0.067, damage: 1 };
  if (type === 'spitter') return { hp: 7, speed: 0.034, radius: 0.027, damage: 1 };
  if (type === 'dasher') return { hp: 6, speed: 0.065, radius: 0.027, damage: 1 };
  if (type === 'cutter') return { hp: 9, speed: 0.058, radius: 0.031, damage: 1 };
  return { hp: 5, speed: 0.043, radius: 0.025, damage: 1 };
}

function spawnEnemy(state, type, point = null, overrides = {}) {
  let roll;
  [state, roll] = random(state);
  if (!point) {
    let along;
    [state, along] = random(state);
    const side = Math.floor(roll * 4);
    point = side === 0 ? { x: -0.04, y: along } :
      side === 1 ? { x: 1.04, y: along } :
      side === 2 ? { x: along, y: -0.04 } : { x: along, y: 1.04 };
  }
  const stats = enemyStats(type);
  const enemy = {
    id: `enemy-${state.runMs}-${Math.floor(roll * 99999)}`,
    type,
    x: point.x,
    y: point.y,
    hp: stats.hp,
    maxHp: stats.hp,
    speed: stats.speed,
    radius: stats.radius,
    damage: stats.damage,
    age: 0,
    attackMs: 700 + roll * 600,
    mode: type === 'boss' ? 'recover' : 'chase',
    modeMs: type === 'boss' ? 1200 : 0,
    targetX: 0,
    targetY: 0,
    phase: roll * Math.PI * 2,
    ...overrides
  };
  let next = { ...state, enemies: [...state.enemies, enemy] };
  if (type === 'cutter') next = addEvent(next, 'cutter_arrived');
  return next;
}

function makeSignals(route) {
  const safe = [
    { x: 0.16, y: 0.56 }, { x: 0.18, y: 0.26 }, { x: 0.35, y: 0.17 }, { x: 0.38, y: 0.78 }
  ];
  const bold = [
    { x: 0.82, y: 0.76 }, { x: 0.86, y: 0.54 }, { x: 0.77, y: 0.25 },
    { x: 0.6, y: 0.16 }, { x: 0.62, y: 0.84 }, { x: 0.9, y: 0.37 }
  ];
  return (route === 'safe' ? safe : bold).map((point, index) => ({
    id: `${route}-person-${index}`,
    role: ['아이', '농부', '어르신', '정비공', '의무병', '정찰병'][index],
    effect: [null, null, null, 'mechanic', 'medic', 'scout'][index],
    ...point,
    age: 0
  }));
}

function chooseRoute(state, routeId) {
  if (state.phase !== 'route') return state;
  const route = ROUTES.find(item => item.id === routeId);
  if (!route) return state;
  let next = {
    ...state,
    phase: 'playing',
    routeChoice: route.id,
    routeTarget: route.target,
    signals: makeSignals(route.id),
    guideStep: 4,
    nextPatternAt: state.runMs + 5500,
    world: {
      ...state.world,
      leftLit: route.id === 'safe',
      rightLit: route.id === 'bold'
    },
    player: route.id === 'safe'
      ? { ...state.player, hp: Math.min(state.player.maxHp, state.player.hp + 2) }
      : state.player,
    profile: route.id === 'bold'
      ? { ...state.profile, materials: state.profile.materials + 2 }
      : state.profile
  };
  next = spawnEnemy(next, 'cutter', route.id === 'safe' ? { x: 0.02, y: 0.2 } : { x: 0.98, y: 0.2 });
  if (route.id === 'bold') {
    next = spawnEnemy(next, 'cutter', { x: 0.98, y: 0.8 });
    next = {
      ...next,
      hazards: [
        { x: 0.69, y: 0.32, radius: 0.07, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' },
        { x: 0.77, y: 0.65, radius: 0.075, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' }
      ]
    };
  }
  return addEvent(next, 'route_chosen', { routeId: route.id, target: route.target });
}

function offerUpgrade(state, resumePhase = 'playing') {
  const available = UPGRADES.filter(item => upgradeLevel(state, item.id) < item.max);
  if (!available.length) return { ...state, phase: resumePhase };
  const tutorialOffer = !state.profile.tutorialComplete && !state.upgradeOfferIndex;
  let choices = tutorialOffer ? ['orbit', 'twin', 'haste'].filter(id => available.some(item => item.id === id)) : [];
  if (!tutorialOffer) {
    for (const category of ['attack', 'escort', 'mobility']) {
      const group = available.filter(item => item.category === category);
      if (!group.length) continue;
      const roll = hashUnit(state.seed, `upgrade:${state.upgradeOfferIndex}:${category}`);
      choices.push(group[Math.floor(roll * group.length)].id);
    }
  }
  for (const item of available) if (choices.length < 3 && !choices.includes(item.id)) choices.push(item.id);
  choices = choices.slice(0, 3);
  return addEvent({ ...state, phase: 'upgrade', resumePhase, pendingChoices: choices, upgradeOfferIndex: state.upgradeOfferIndex + 1 }, 'upgrade_offered', { choices });
}

function chooseUpgrade(state, id) {
  if (state.phase !== 'upgrade' || !state.pendingChoices.includes(id)) return state;
  let player = state.player;
  if (id === 'vital') {
    player = { ...player, maxHp: player.maxHp + 2, hp: Math.min(player.maxHp + 2, player.hp + 2) };
  }
  return addEvent({
    ...state,
    phase: state.resumePhase || 'playing',
    player,
    upgrades: [...state.upgrades, id],
    pendingChoices: []
  }, 'upgrade_chosen', { id });
}

function chooseTactic(state, id) {
  if (state.phase !== 'tactic' || !CONVOY_TACTICS.some(item => item.id === id)) return state;
  return addEvent({ ...state, phase: 'route', tacticId: id, guideStep: 3 }, 'tactic_chosen', { id });
}

function gainXp(state, amount, resumePhase = 'playing') {
  let next = { ...state, xp: state.xp + amount };
  if (next.xp < next.nextXp) return next;
  next = {
    ...next,
    xp: next.xp - next.nextXp,
    level: next.level + 1,
    nextXp: Math.ceil(next.nextXp * 1.55)
  };
  return offerUpgrade(next, resumePhase);
}

function startFamilyAct(state) {
  return addEvent({
    ...state,
    act: 3,
    actStartedAt: state.runMs,
    guideStep: 5,
    world: { ...state.world, gateOpen: true },
    nextPatternAt: state.runMs + 5000,
    rescueSites: [
      { id: 'family-a', label: '가족 구조', x: 0.18, y: 0.4, count: 2, progressMs: 0, complete: false },
      { id: 'family-b', label: '수리소 확보', x: 0.82, y: 0.4, count: 3, progressMs: 0, complete: false }
    ],
    hazards: [
      { x: 0.35, y: 0.37, radius: 0.065, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' },
      { x: 0.65, y: 0.37, radius: 0.065, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' },
      { x: 0.5, y: 0.22, radius: 0.055, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' }
    ]
  }, 'family_act_started');
}

function spawnBoss(state) {
  let next = {
    ...state,
    act: 4,
    actStartedAt: state.runMs,
    guideStep: 6,
    bossSpawned: true,
    bossUnlocked: false,
    nextPatternAt: state.runMs + 6500,
    rescueSites: [
      { id: 'seal-left', kind: 'seal', label: '왼쪽 불씨 기둥', x: 0.18, y: 0.38, count: 0, progressMs: 0, complete: false },
      { id: 'seal-right', kind: 'seal', label: '오른쪽 불씨 기둥', x: 0.82, y: 0.38, count: 0, progressMs: 0, complete: false },
      { id: 'seal-bottom', kind: 'seal', label: '아래쪽 불씨 기둥', x: 0.5, y: 0.78, count: 0, progressMs: 0, complete: false }
    ],
    hazards: state.hazards.filter(hazard => hazard.liveMs < 900000)
  };
  next = spawnEnemy(next, 'boss', { x: 0.5, y: 0.3 });
  return addEvent(next, 'boss_arrived', { name: ZONES[0].bossName });
}

function bankSignals(state) {
  const safeRadius = TUNING.safeRadius * (state.tacticId === 'beacon' ? 1.28 : 1);
  if (!state.carried || distance(state.player, { x: 0.5, y: 0.52 }) > safeRadius) return state;
  const amount = state.carried;
  const bonus = getReturnBonus(amount);
  const materials = Math.max(1, Math.floor(amount / 3)) + bonus.materials;
  const banked = state.banked + amount;
  let next = {
    ...state,
    banked,
    carried: 0,
    trail: [],
    score: state.score + amount * 250 + bonus.tier * 150,
    shieldReady: state.profile.gear === 'ward' || state.tacticId === 'beacon',
    profile: {
      ...state.profile,
      materials: state.profile.materials + materials,
      bestBanked: Math.max(state.profile.bestBanked, banked)
    }
  };
  let resumePhase = 'playing';
  if (state.act === 1 && banked >= 3) {
    next = {
      ...next,
      act: 2,
      actStartedAt: state.runMs,
      guideStep: 3,
      profile: { ...next.profile, tutorialComplete: true }
    };
    resumePhase = 'tactic';
  } else if (state.act === 2 && banked >= state.routeTarget) {
    next = startFamilyAct(next);
  } else if (state.act === 3 && state.rescueSites.every(site => site.complete) && banked >= state.routeTarget + 5) {
    next = spawnBoss({ ...next, world: { ...next.world, familySafe: true } });
  }
  next = gainXp(next, amount + bonus.xp, resumePhase);
  if (bonus.tier) next = addEvent(next, 'heroic_return', { tier: bonus.tier, xpBonus: bonus.xp, materialBonus: bonus.materials });
  if (upgradeLevel(state, 'bankshot')) {
    next = {
      ...next,
      enemies: next.enemies.map(enemy => distance(enemy, { x: 0.5, y: 0.52 }) < 0.3 ? { ...enemy, hp: enemy.hp - 10 } : enemy)
    };
  }
  return addEvent(next, 'signals_banked', { amount, materials, banked });
}

function hitPlayer(state, damage, source) {
  if (state.player.invulnerableMs > 0) return state;
  if (state.shieldReady) {
    return addEvent({
      ...state,
      shieldReady: false,
      player: { ...state.player, invulnerableMs: 400 }
    }, 'shield_blocked', { source });
  }
  const hp = state.player.hp - damage;
  return addEvent({
    ...state,
    phase: hp <= 0 ? 'gameover' : state.phase,
    player: {
      ...state.player,
      hp: Math.max(0, hp),
      invulnerableMs: TUNING.damageGraceMs
    }
  }, hp <= 0 ? 'run_failed' : 'player_hit', { damage, source });
}

function loseTail(state, count, source) {
  if (!state.carried) return state;
  if (upgradeLevel(state, 'trailguard') && !state.events.some(event => event.type === 'trail_guard_used')) {
    return addEvent(state, 'trail_guard_used', { source });
  }
  const before = getFormationTier(state.carried);
  const lost = Math.min(state.carried, state.carried <= 3 ? 1 : count);
  const carried = state.carried - lost;
  const separated = state.trail.slice(carried).map((point, index) => ({
    id: `separated-${state.runMs}-${index}`,
    role: '이탈 주민',
    effect: null,
    x: clamp(point.x + (index % 2 ? 0.018 : -0.018), 0.05, 0.95),
    y: clamp(point.y + 0.015, 0.08, 0.92),
    age: 0
  }));
  let next = addEvent({
    ...state,
    carried,
    trail: state.trail.slice(0, carried),
    signals: [...state.signals, ...separated]
  }, 'trail_cut', { lost, source });
  const after = getFormationTier(carried);
  if (after < before) next = addEvent(next, 'formation_broken', { from: before, to: after });
  return next;
}

function updateEnemies(state, dt) {
  let next = state;
  const updated = [];
  for (const original of state.enemies) {
    let enemy = {
      ...original,
      age: original.age + dt,
      attackMs: original.attackMs - dt,
      modeMs: Math.max(0, original.modeMs - dt)
    };
    const tailTarget = enemy.type === 'cutter' && next.trail.length ? next.trail.at(-1) : next.player;
    let dx = tailTarget.x - enemy.x;
    let dy = tailTarget.y - enemy.y;
    let length = Math.hypot(dx, dy) || 1;
    let speed = enemy.speed;

    if (enemy.type === 'dasher' && enemy.mode === 'pattern-windup') {
      speed = 0;
      if (enemy.modeMs <= 0) {
        enemy.mode = 'pattern-charge';
        enemy.modeMs = 850;
        next = addEvent(next, 'dasher_charge_started', { enemyId: enemy.id });
      }
    } else if (enemy.type === 'dasher' && enemy.mode === 'pattern-charge') {
      dx = enemy.targetX;
      dy = enemy.targetY;
      length = Math.hypot(dx, dy) || 1;
      speed = 0.38;
      if (enemy.modeMs <= 0) { enemy.mode = 'chase'; enemy.modeMs = 0; }
    } else if (enemy.type === 'dasher' && Math.sin(enemy.age * 0.008 + enemy.phase) > 0.7) {
      speed *= 2.6;
    }
    if (enemy.type === 'boss') {
      if (enemy.mode === 'stunned') {
        speed = 0;
        if (enemy.modeMs <= 0) {
          enemy.mode = 'recover';
          enemy.modeMs = 850;
        }
      } else if (enemy.mode === 'windup' || enemy.mode === 'rakewindup') {
        speed = 0;
        if (enemy.modeMs <= 0) {
          enemy.mode = enemy.mode === 'rakewindup' ? 'rake' : 'charge';
          enemy.modeMs = enemy.mode === 'rake' ? 600 : 480;
        }
      } else if (enemy.mode === 'charge' || enemy.mode === 'rake') {
        dx = enemy.targetX;
        dy = enemy.targetY;
        length = Math.hypot(dx, dy) || 1;
        speed = enemy.mode === 'rake' ? 0.36 : 0.46;
        if (enemy.mode === 'rake' && next.trail.length && distance(enemy, next.trail.at(-1)) < enemy.radius + 0.04) {
          next = loseTail(next, 2, 'boss_rake');
          enemy.mode = 'recover';
          enemy.modeMs = 1100;
        }
        if (enemy.modeMs <= 0) {
          enemy.mode = 'recover';
          enemy.modeMs = state.bossFinale ? 650 : 1000;
        }
      } else if (enemy.modeMs <= 0) {
        const rake = next.bossEnraged && next.trail.length > 0;
        const target = rake ? next.trail.at(-1) : next.player;
        const tx = target.x - enemy.x;
        const ty = target.y - enemy.y;
        const locked = Math.hypot(tx, ty) || 1;
        enemy.mode = rake ? 'rakewindup' : 'windup';
        enemy.modeMs = rake ? (state.bossFinale ? 620 : 850) : (state.bossFinale ? 760 : 1050);
        enemy.targetX = tx / locked;
        enemy.targetY = ty / locked;
        next = addEvent(next, rake ? 'boss_rake_warned' : 'boss_charge_warned');
      } else {
        speed *= 0.45;
      }
    }

    enemy.x += dx / length * speed * dt / 1000;
    enemy.y += dy / length * speed * dt / 1000;

    if (enemy.type === 'spitter' && enemy.attackMs <= 0) {
      next = {
        ...next,
        enemyShots: [...next.enemyShots, {
          x: enemy.x,
          y: enemy.y,
          vx: dx / length * 0.14,
          vy: dy / length * 0.14,
          age: 0,
          radius: 0.012
        }]
      };
      enemy.attackMs = 1900;
    }
    if (distance(enemy, next.player) < enemy.radius + TUNING.playerRadius) {
      next = hitPlayer(next, enemy.damage, enemy.type);
      enemy.x -= dx / length * 0.05;
      enemy.y -= dy / length * 0.05;
    }
    if (enemy.type === 'cutter' && next.trail.length) {
      const tail = next.trail.at(-1);
      if (distance(enemy, tail) < enemy.radius + 0.025) {
        next = loseTail(next, 2, 'cutter');
        enemy.x -= dx / length * 0.09;
        enemy.y -= dy / length * 0.09;
      }
    }
    updated.push(enemy);
  }
  return { ...next, enemies: updated };
}

function shoot(state) {
  if (!state.enemies.length) return state;
  const target = [...state.enemies].sort((a, b) => distance(a, state.player) - distance(b, state.player))[0];
  const dx = target.x - state.player.x;
  const dy = target.y - state.player.y;
  const length = Math.hypot(dx, dy) || 1;
  const count = 1 + upgradeLevel(state, 'twin');
  const tier = getFormationTier(state.carried);
  const shots = [];
  for (let index = 0; index < count; index++) {
    const offset = (index - (count - 1) / 2) * 0.15;
    const cosine = Math.cos(offset);
    const sine = Math.sin(offset);
    shots.push({
      x: state.player.x,
      y: state.player.y,
      vx: (dx / length * cosine - dy / length * sine) * 0.43,
      vy: (dx / length * sine + dy / length * cosine) * 0.43,
      age: 0,
      damage: 2.25 + state.carried * 0.08 + tier * 0.5,
      pierce: upgradeLevel(state, 'pierce')
    });
  }
  return { ...state, projectiles: [...state.projectiles, ...shots] };
}

function applyDashHits(state) {
  if (state.dashMs <= 0) return state;
  const hits = [...state.dashHits];
  let countered = false;
  const enemies = state.enemies.map(enemy => {
    if (hits.includes(enemy.id) || distance(enemy, state.player) > enemy.radius + TUNING.playerRadius + 0.04) return enemy;
    hits.push(enemy.id);
    const counter = enemy.type === 'boss' && ['windup', 'rakewindup'].includes(enemy.mode);
    if (counter) countered = true;
    const damage = enemy.type === 'boss' && !state.bossUnlocked ? 0 : TUNING.dashDamage + (counter ? 18 : 0);
    return {
      ...enemy,
      hp: enemy.hp - damage,
      mode: counter ? 'stunned' : enemy.mode,
      modeMs: counter ? 1100 : enemy.modeMs
    };
  });
  let next = { ...state, enemies, dashHits: hits };
  if (hits.length > state.dashHits.length) next = addEvent(next, 'dash_hit', { count: hits.length - state.dashHits.length });
  if (countered) next = addEvent(next, 'boss_countered');
  return next;
}

function applyTrailStrike(state) {
  // 공격 판정은 대시 중에만 적용하고, 남은 시간은 화면 잔광에만 사용한다.
  if (state.trailStrikeMs <= 0 || state.dashMs <= 0 || !state.trail.length) return state;
  const chain = [state.player, ...state.trail];
  const hits = [...state.trailStrikeHits];
  let newHits = 0;
  let countered = false;
  const scoutBonus = state.residentEffects.includes('scout') ? 1.35 : 1;
  const damage = (TUNING.trailStrikeDamage + state.carried * 0.55 + getFormationTier(state.carried) * 1.8) * scoutBonus;
  const enemies = state.enemies.map(enemy => {
    if (hits.includes(enemy.id) || (enemy.type === 'boss' && !state.bossUnlocked)) return enemy;
    const touching = chain.slice(1).some((point, index) => pointSegmentDistance(enemy, chain[index], point) < enemy.radius + TUNING.trailStrikeRadius);
    if (!touching) return enemy;
    hits.push(enemy.id);
    newHits += 1;
    const counter = enemy.type === 'boss' && ['windup', 'rakewindup'].includes(enemy.mode);
    if (counter) countered = true;
    const hp = enemy.hp - damage - (counter ? 18 : 0);
    return {
      ...enemy,
      hp,
      defeatedBy: hp <= 0 ? 'trail-strike' : enemy.defeatedBy,
      mode: counter ? 'stunned' : enemy.mode,
      modeMs: counter ? 1200 : enemy.modeMs
    };
  });
  if (!newHits) return { ...state, enemies, trailStrikeHits: hits };
  const total = state.trailStrikeCount + newHits;
  let next = {
    ...state,
    enemies,
    trailStrikeHits: hits,
    trailStrikeCount: total,
    dashCooldownMs: state.residentEffects.includes('mechanic') ? Math.max(0, state.dashCooldownMs - newHits * 700) : state.dashCooldownMs
  };
  next = addEvent(next, 'trail_strike_hit', { count: newHits, total, damage: Math.round(damage) });
  if (countered) next = addEvent(next, 'boss_countered');
  if (total >= 3 && !state.trailComboTriggered) {
    next = {
      ...next,
      trailComboTriggered: true,
      score: next.score + total * 80,
      player: state.residentEffects.includes('medic')
        ? { ...next.player, hp: Math.min(next.player.maxHp, next.player.hp + 1) }
        : next.player
    };
    next = addEvent(next, 'trail_combo', { count: total, healed: state.residentEffects.includes('medic') });
  }
  return next;
}

function applyOrbit(state) {
  const level = upgradeLevel(state, 'orbit');
  if (!level || !state.carried || state.orbitMs < TUNING.orbitIntervalMs) return state;
  const enemies = state.enemies.map(enemy => {
    const nearTrail = state.trail.some((point, index) => index % 2 === 0 && distance(point, enemy) < 0.1);
    if (enemy.type === 'boss' && !state.bossUnlocked) return enemy;
    return nearTrail || distance(state.player, enemy) < 0.18 ? { ...enemy, hp: enemy.hp - 1.5 * level } : enemy;
  });
  return { ...state, enemies, orbitMs: state.orbitMs % TUNING.orbitIntervalMs };
}

function completeZone(state) {
  const first = !state.profile.clearedZones.includes('ember');
  const beforeRecord = state.profile.conditionRecords[state.conditionId] || { clears: 0, tactics: [] };
  const conditionRecord = {
    clears: beforeRecord.clears + 1,
    tactics: [...new Set([...beforeRecord.tactics, state.tacticId].filter(Boolean))],
    bestTimeMs: beforeRecord.bestTimeMs ? Math.min(beforeRecord.bestTimeMs, state.runMs) : state.runMs
  };
  const profile = {
    ...state.profile,
    clearedZones: [...new Set([...state.profile.clearedZones, 'ember'])],
    zoneUnlocked: 2,
    rescued: [...new Set([...state.profile.rescued, '누리'])],
    materials: state.profile.materials + (first ? 9 : 3),
    runsCompleted: state.profile.runsCompleted + 1,
    conditionRecords: { ...state.profile.conditionRecords, [state.conditionId]: conditionRecord }
  };
  return addEvent({
    ...state,
    phase: first && !profile.gear ? 'gear' : 'complete',
    score: state.score + 3000 + Math.max(0, Math.floor((ZONES[0].durationMs - state.runMs) / 1000)) * 10,
    profile,
    move: { x: 0, y: 0 },
    world: { ...state.world, dawn: 1, familySafe: true }
  }, 'zone_cleared', { first, conditionId: state.conditionId, tacticId: state.tacticId });
}

function updateProjectiles(state, dt) {
  let next = state;
  const enemies = state.enemies.map(enemy => ({ ...enemy }));
  const projectiles = [];
  for (const original of state.projectiles) {
    const shot = {
      ...original,
      x: original.x + original.vx * dt / 1000,
      y: original.y + original.vy * dt / 1000,
      age: original.age + dt
    };
    let keep = true;
    for (const enemy of enemies) {
      if (enemy.hp <= 0 || distance(shot, enemy) >= enemy.radius + 0.012) continue;
      if (enemy.type !== 'boss' || state.bossUnlocked) enemy.hp -= shot.damage;
      shot.pierce -= 1;
      if (shot.pierce < 0) keep = false;
      break;
    }
    if (keep && shot.age < 1800 && shot.x > -0.1 && shot.x < 1.1 && shot.y > -0.1 && shot.y < 1.1) projectiles.push(shot);
  }
  for (const enemy of enemies.filter(item => item.hp <= 0)) {
    const combo = next.combo + 1;
    const trailBonus = enemy.defeatedBy === 'trail-strike' ? 100 : 0;
    const score = next.score + (enemy.type === 'boss' ? 2000 : 80 + Math.min(combo, 15) * 20 + trailBonus);
    const drops = enemy.type === 'boss' ? next.drops : [...next.drops, {
      id: `light-${enemy.id}`,
      x: enemy.x,
      y: enemy.y,
      value: enemy.type === 'cutter' || enemy.type === 'spitter' ? 2 : 1,
      age: 0
    }];
    next = { ...next, kills: next.kills + 1, combo, comboMs: 2600, score, drops };
    if (enemy.type === 'boss') next = completeZone({ ...next, bossDefeated: true });
    next = addEvent(next, enemy.type === 'boss' ? 'boss_defeated' : 'enemy_defeated', { enemyType: enemy.type, combo, score, cause: enemy.defeatedBy || 'shot' });
  }
  return {
    ...next,
    enemies: enemies.filter(item => item.hp > 0),
    projectiles
  };
}

// 빛 조각은 가까이 가면 끌려오며, 줍는 즉시 성장 게이지에 반영된다.
function updateDrops(state, dt) {
  let gained = 0;
  const drops = [];
  for (const original of state.drops) {
    const drop = { ...original, age: original.age + dt };
    const dx = state.player.x - drop.x;
    const dy = state.player.y - drop.y;
    const length = Math.hypot(dx, dy) || 1;
    const magnet = 0.13 + upgradeLevel(state, 'magnet') * 0.05;
    if (length < magnet) {
      const speed = 0.22 + Math.max(0, magnet - length) * 2.8;
      drop.x += dx / length * speed * dt / 1000;
      drop.y += dy / length * speed * dt / 1000;
    }
    if (distance(drop, state.player) < 0.032) gained += drop.value;
    else if (drop.age < 12000) drops.push(drop);
  }
  if (!gained) return { ...state, drops };
  const collected = addEvent({ ...state, drops, score: state.score + gained * 25 }, 'light_collected', { amount: gained });
  // 구조 지점과 보스전에서는 선택창이 위험 회피를 끊지 않도록 게이지만 채운다.
  if (state.act >= 3) return { ...collected, xp: Math.min(collected.nextXp - 1, collected.xp + gained) };
  return gainXp(collected, gained);
}

function updateEnemyShots(state, dt) {
  let next = state;
  const shots = [];
  const crosswind = state.conditionId === 'crosswind' ? Math.sin(state.runMs / 1300) * 0.035 : 0;
  for (const original of state.enemyShots) {
    const shot = {
      ...original,
      x: original.x + (original.vx + crosswind) * dt / 1000,
      y: original.y + original.vy * dt / 1000,
      age: original.age + dt
    };
    if (distance(shot, next.player) < shot.radius + TUNING.playerRadius) {
      next = hitPlayer(next, 1, 'projectile');
    } else if (shot.age < 3200) {
      shots.push(shot);
    }
  }
  return { ...next, enemyShots: shots };
}

function updateSignals(state, dt) {
  let carried = state.carried;
  const signals = [];
  const joined = [];
  const radius = TUNING.pickupRadius + upgradeLevel(state, 'magnet') * 0.035;
  for (const original of state.signals) {
    const signal = { ...original, age: original.age + dt };
    if (distance(signal, state.player) < radius) { carried += 1; joined.push(signal); }
    else signals.push(signal);
  }
  let next = { ...state, signals, carried };
  if (carried > state.carried) {
    next = addEvent(next, 'signal_collected', { count: carried - state.carried, roles: joined.map(item => item.role) });
    for (const resident of joined) {
      if (!resident.effect || next.residentEffects.includes(resident.effect)) continue;
      if (resident.effect === 'medic') next = { ...next, player: { ...next.player, hp: Math.min(next.player.maxHp, next.player.hp + 2) } };
      if (resident.effect === 'mechanic') next = { ...next, dashCooldownMs: 0 };
      if (resident.effect === 'scout') next = { ...next, patternWarningBonusMs: Math.max(next.patternWarningBonusMs, 450) };
      next = addEvent({ ...next, residentEffects: [...next.residentEffects, resident.effect] }, 'resident_role_triggered', { effect: resident.effect, role: resident.role });
    }
    const before = getFormationTier(state.carried);
    const after = getFormationTier(carried);
    if (after > before) next = addEvent(next, 'formation_reached', { tier: after });
    if (state.act === 1) next = { ...next, guideStep: carried >= 3 ? 2 : 1 };
    if (state.act === 1 && carried >= 2 && !state.firstAmbushStarted) {
      next = updateTrail({ ...next, firstAmbushStarted: true });
      // 첫 성공은 운에 맡기지 않는다. 현재 대열 위에 느린 적을 배치해 즉시 대시하면 3 HIT가 난다.
      const chain = [next.player, ...next.trail];
      const pointOnTrail = (segment, amount) => {
        const start = chain[Math.min(segment, chain.length - 2)] || next.player;
        const end = chain[Math.min(segment + 1, chain.length - 1)] || { x: next.player.x, y: next.player.y + 0.12 };
        return {
          x: clamp(start.x + (end.x - start.x) * amount, 0.04, 0.96),
          y: clamp(start.y + (end.y - start.y) * amount, 0.09, 0.93)
        };
      };
      next = spawnEnemy(next, 'chaser', pointOnTrail(0, 0.38), { speed: 0.012, damage: 0 });
      next = spawnEnemy(next, 'chaser', pointOnTrail(0, 0.78), { speed: 0.012, damage: 0 });
      next = spawnEnemy(next, 'chaser', pointOnTrail(1, 0.56), { speed: 0.012, damage: 0 });
      next = addEvent(next, 'training_ambush_started', { count: 3 });
    }
  }
  return next;
}

function updateRescueSites(state, dt) {
  if (state.act !== 3 && !(state.act === 4 && !state.bossUnlocked)) return state;
  let joined = 0;
  let activated = 0;
  let firstCompleted = null;
  const rescueSites = state.rescueSites.map(site => {
    if (site.complete) return site;
    const inside = distance(site, state.player) < 0.085;
    const progressMs = clamp(site.progressMs + (inside ? dt : -dt * 0.25), 0, TUNING.rescueHoldMs);
    if (progressMs < TUNING.rescueHoldMs) return { ...site, progressMs };
    if (site.kind === 'seal') activated += 1;
    else {
      joined += site.count;
      if (!state.familyFirst && !firstCompleted) firstCompleted = site.id;
    }
    return { ...site, progressMs, complete: true };
  });
  if (!joined && !activated) return { ...state, rescueSites };
  let next = { ...state, rescueSites, carried: state.carried + joined };
  if (joined) next = addEvent(next, 'family_joined', { count: joined });
  if (firstCompleted === 'family-a') {
    next = addEvent({
      ...next,
      familyFirst: 'family-a',
      shieldReady: true,
      player: { ...next.player, hp: Math.min(next.player.maxHp, next.player.hp + 3) },
      hazards: next.hazards.filter(hazard => hazard.x >= 0.5)
    }, 'family_priority_chosen', { choice: 'safety', effect: 'heal_shield_fire_removed' });
  } else if (firstCompleted === 'family-b') {
    next = {
      ...next,
      familyFirst: 'family-b',
      dashCooldownMs: 0,
      upgrades: upgradeLevel(next, 'haste') < 2 ? [...next.upgrades, 'haste'] : next.upgrades,
      profile: { ...next.profile, materials: next.profile.materials + 2 }
    };
    next = spawnEnemy(next, 'spitter', { x: 0.96, y: 0.26 });
    next = spawnEnemy(next, 'spitter', { x: 0.96, y: 0.7 });
    next = addEvent(next, 'family_priority_chosen', { choice: 'speed', effect: 'haste_materials_spitters' });
  }
  if (activated) next = addEvent(next, 'boss_seal_lit', { count: activated });
  if (state.act === 4 && rescueSites.every(site => site.complete)) {
    next = addEvent({ ...next, bossUnlocked: true }, 'boss_shield_broken');
  }
  return next;
}

function updateTrail(state) {
  const history = [{ x: state.player.x, y: state.player.y }, ...state.history].slice(0, 180);
  const trail = [];
  const spacing = state.tacticId === 'compact' ? 5 : state.tacticId === 'assault' ? 10 : 8;
  for (let index = 0; index < state.carried; index++) {
    trail.push(history[Math.min(history.length - 1, (index + 1) * spacing)] || state.player);
  }
  return { ...state, history, trail };
}

function updateHazards(state, dt) {
  let next = state;
  const hazards = [];
  for (const original of state.hazards) {
    const hazard = { ...original, age: original.age + dt };
    if (hazard.age > hazard.warnMs && hazard.age < hazard.warnMs + hazard.liveMs && distance(hazard, next.player) < hazard.radius) {
      next = hitPlayer(next, 1, 'fire');
    }
    if (hazard.age < hazard.warnMs + hazard.liveMs) hazards.push(hazard);
  }
  return { ...next, hazards };
}

function releasePattern(state, patternId) {
  let next = state;
  if (patternId === 'rear-raid') {
    next = spawnEnemy(next, 'cutter', { x: 0.02, y: 0.24 });
    next = spawnEnemy(next, 'cutter', { x: 0.98, y: 0.76 });
  } else if (patternId === 'crossfire') {
    next = spawnEnemy(next, 'spitter', { x: 0.03, y: 0.3 }, { attackMs: 250 });
    next = spawnEnemy(next, 'spitter', { x: 0.97, y: 0.7 }, { attackMs: 650 });
  } else if (patternId === 'charge-lane') {
    next = spawnEnemy(next, 'dasher', { x: 0.22, y: -0.04 }, { mode: 'pattern-windup', modeMs: 850, targetX: 0.12, targetY: 1 });
    next = spawnEnemy(next, 'dasher', { x: 0.78, y: 1.04 }, { mode: 'pattern-windup', modeMs: 1300, targetX: -0.12, targetY: -1 });
  }
  if (state.conditionId === 'spreading-fire') {
    const x = [0.3, 0.7, 0.5][state.patternIndex % 3];
    const y = [0.64, 0.42, 0.25][state.patternIndex % 3];
    next = { ...next, hazards: [...next.hazards, { x, y, radius: 0.06, warnMs: 650, liveMs: 12000, age: 0, type: 'fire' }] };
  }
  if (state.conditionId === 'ambush-night') next = spawnEnemy(next, 'chaser');
  return addEvent(next, 'pattern_released', { patternId });
}

function updatePatterns(state, dt) {
  if (state.act < 2 || state.patternIndex >= state.patternOrder.length) return state;
  if (state.activePattern) {
    const remainingMs = state.activePattern.remainingMs - dt;
    if (remainingMs > 0) return { ...state, activePattern: { ...state.activePattern, remainingMs } };
    const patternId = state.activePattern.id;
    const released = releasePattern({ ...state, activePattern: null }, patternId);
    return {
      ...released,
      patternIndex: state.patternIndex + 1,
      patternHistory: [...state.patternHistory, patternId],
      nextPatternAt: Number.POSITIVE_INFINITY
    };
  }
  // 각 막은 하나의 습격만 가르쳐 패턴이 섞여 읽히기 어렵게 되는 것을 막는다.
  const unlockedPatternCount = Math.min(state.act - 1, state.patternOrder.length);
  if (state.patternIndex >= unlockedPatternCount || state.runMs < state.nextPatternAt) return state;
  const patternId = state.patternOrder[state.patternIndex];
  const warningMs = 1500 + state.patternWarningBonusMs;
  return addEvent({ ...state, activePattern: { id: patternId, remainingMs: warningMs, totalMs: warningMs } }, 'pattern_warned', { patternId, warningMs });
}

function spawnActEnemy(state) {
  if (state.act <= 1 || state.phase !== 'playing') return state;
  const countLimit = state.act === 4 ? 7 : state.routeChoice === 'bold' ? 10 : 7;
  if (state.enemies.length >= countLimit || state.enemies.some(enemy => enemy.type === 'boss')) return state;
  let roll;
  [state, roll] = random(state);
  const type = state.act >= 3 && roll > 0.78 ? 'spitter' : roll > 0.58 ? 'dasher' : 'chaser';
  return spawnEnemy(state, type);
}

function stepGame(state, rawDt) {
  if (state.phase !== 'playing') return state;
  const dt = clamp(rawDt, 0, TUNING.maxDt);
  const haste = (1 + upgradeLevel(state, 'haste') * 0.18) * (state.tacticId === 'beacon' ? 0.92 : 1);
  const tacticShotRate = state.tacticId === 'assault' ? 0.8 : state.tacticId === 'compact' ? 1.12 : 1;
  let next = {
    ...state,
    runMs: state.runMs + dt,
    spawnMs: state.spawnMs + dt,
    shotMs: state.shotMs + dt,
    orbitMs: state.orbitMs + dt,
    dashCooldownMs: Math.max(0, state.dashCooldownMs - dt),
    dashMs: Math.max(0, state.dashMs - dt),
    trailStrikeMs: Math.max(0, state.trailStrikeMs - dt),
    comboMs: Math.max(0, state.comboMs - dt),
    combo: state.comboMs - dt > 0 ? state.combo : 0,
    player: {
      ...state.player,
      x: clamp(state.player.x + state.move.x * 0.19 * haste * (state.dashMs > 0 ? 2.9 : 1) * dt / 1000, 0.035, 0.965),
      y: clamp(state.player.y + state.move.y * 0.19 * haste * (state.dashMs > 0 ? 2.9 : 1) * dt / 1000, 0.08, 0.94),
      invulnerableMs: Math.max(0, state.player.invulnerableMs - dt)
    }
  };
  next = updateTrail(next);
  next = updateSignals(next, dt);
  next = updateRescueSites(next, dt);
  next = bankSignals(next);
  if (next.phase !== 'playing') return next;
  next = updatePatterns(next, dt);
  next = updateHazards(next, dt);
  next = updateEnemies(next, dt);
  next = applyDashHits(next);
  next = applyTrailStrike(next);
  next = applyOrbit(next);
  if (next.shotMs >= TUNING.shotInterval * tacticShotRate / haste) {
    next = shoot({ ...next, shotMs: 0 });
  }
  next = updateProjectiles(next, dt);
  next = updateDrops(next, dt);
  if (next.phase !== 'playing') return next;
  next = updateEnemyShots(next, dt);
  if (next.phase !== 'playing') return next;
  if (next.spawnMs >= TUNING.enemySpawnInterval) {
    next = spawnActEnemy({ ...next, spawnMs: 0 });
  }
  const boss = next.enemies.find(enemy => enemy.type === 'boss');
  if (boss && boss.hp <= boss.maxHp * 0.66 && !next.bossEnraged) {
    next = addEvent({
      ...next,
      bossEnraged: true,
      world: { ...next.world, dawn: 0.5 }
    }, 'boss_enraged', { name: ZONES[0].bossName });
  }
  if (boss && boss.hp <= boss.maxHp * 0.3 && !next.bossFinale) {
    next = addEvent({
      ...next,
      bossFinale: true,
      world: { ...next.world, dawn: 0.8 },
      hazards: [
        ...next.hazards,
        { x: 0.28, y: 0.32, radius: 0.06, warnMs: 700, liveMs: 8000, age: 0, type: 'fire' },
        { x: 0.72, y: 0.32, radius: 0.06, warnMs: 700, liveMs: 8000, age: 0, type: 'fire' }
      ]
    }, 'boss_finale', { name: ZONES[0].bossName });
  }
  if (next.runMs >= ZONES[0].durationMs) {
    next = addEvent({ ...next, phase: 'gameover' }, 'run_failed', { source: 'timeout' });
  }
  return next;
}

function chooseGear(state, id) {
  const cost = 6;
  if (state.phase !== 'gear' || !GEARS.some(item => item.id === id) || state.profile.materials < cost) return state;
  return addEvent({
    ...state,
    phase: 'complete',
    profile: { ...state.profile, gear: id, materials: state.profile.materials - cost }
  }, 'gear_chosen', { id, cost });
}

function choosePreparation(state, id) {
  const cost = 3;
  if (state.phase !== 'outpost' || !PREPARATIONS.some(item => item.id === id) || state.profile.materials < cost) return state;
  return {
    ...state,
    profile: { ...state.profile, preparation: id, materials: state.profile.materials - cost }
  };
}

function enterOutpost(state) {
  return { ...state, phase: 'outpost', move: { x: 0, y: 0 } };
}

function getObjective(state) {
  if (state.phase === 'title') {
    return { title: '누리를 구출하세요', detail: '주민을 모아 안전지대로 데려오세요.', why: '' };
  }
  if (state.phase === 'tactic') {
    return { title: '강화 효과를 선택하세요', detail: '선택한 효과는 스테이지 끝까지 유지됩니다.', why: '' };
  }
  if (state.phase === 'route') {
    return { title: '경로를 선택하세요', detail: '안전한 길과 보상이 큰 지름길 중 하나를 고르세요.', why: '' };
  }
  if (state.act === 1) {
    if (state.firstAmbushStarted && state.enemies.length) {
      return {
        title: `첫 습격 ${state.enemies.length}마리`,
        detail: '주민을 데리고 대시해 빛줄기로 쓸어내세요.',
        why: '',
        tutorial: state.guideMode === 'full' ? { line: '대시하면 주민 사이의 빛줄기가 적을 공격해!' } : null
      };
    }
    const guide = GUIDE_STEPS[Math.min(state.guideStep, 2)];
    return { title: `주민 구조 ${state.carried}/3`, detail: state.carried >= 3 ? '안전지대로 이동' : '주민 곁으로 이동', why: '', tutorial: state.guideMode === 'full' ? guide : null };
  }
  if (state.act === 2) {
    const remaining = Math.max(0, state.routeTarget - state.banked);
    const route = ROUTES.find(item => item.id === state.routeChoice);
    return { title: `${route?.name || '갈림길'} · ${remaining}명 남음`, detail: '주민을 모아 안전지대로 이동', why: '', tutorial: state.guideMode === 'full' ? GUIDE_STEPS[4] : null };
  }
  if (state.act === 3) {
    const left = state.rescueSites.filter(site => !site.complete).length;
    return left
      ? { title: `구조 지점 ${2 - left}/2`, detail: state.familyFirst ? '남은 주민도 구조하세요.' : '가족과 수리소 중 한 곳으로 이동하세요.', why: '', tutorial: state.guideMode === 'full' ? GUIDE_STEPS[5] : null }
      : { title: '안전지대로 이동', detail: '구조한 주민을 중앙의 초록 원으로 데려오세요.', why: '', tutorial: state.guideMode === 'full' ? GUIDE_STEPS[5] : null };
  }
  if (state.act === 4) {
    const boss = state.enemies.find(enemy => enemy.type === 'boss');
    const seals = state.rescueSites.filter(site => !site.complete).length;
    if (!state.bossUnlocked) {
      return {
        title: `불꽃 기둥 끄기 ${3 - seals}/3`,
        detail: '노란 원 안에 머무르세요.',
        why: '',
        tutorial: state.guideMode === 'full' ? GUIDE_STEPS[6] : null
      };
    }
    return {
      title: `잿불 장수풍뎅이 ${boss ? Math.ceil(boss.hp / boss.maxHp * 100) : 0}%`,
      detail: state.bossFinale ? '연속 공격과 불길을 피하세요.' : state.bossEnraged ? '분홍 경고는 대시로 반격하세요.' : '붉은 경고선에서 벗어나세요.',
      why: state.carried ? `호송 중인 주민 ${state.carried}명 · 공격은 강하지만 맨 뒤가 위험합니다.` : '피난을 마친 주민은 후미 피해를 받지 않습니다.',
      tutorial: state.guideMode === 'full' ? GUIDE_STEPS[6] : null
    };
  }
  if (state.phase === 'gameover') return { title: '구조 중단', detail: '어디서 막혔는지 확인하고 같은 출동 조건으로 다시 도전할 수 있습니다.', why: '' };
  return { title: '1장 피난 완료', detail: '누리와 과수원 주민이 무사히 돌아왔습니다.', why: '' };
}

function getSnapshot(state) {
  return {
    phase: state.phase,
    zone: ZONES[state.zoneIndex] || ZONES[0],
    act: state.act,
    acts: STAGE1_ACTS,
    routeChoice: state.routeChoice,
    condition: RUN_CONDITIONS.find(item => item.id === state.conditionId),
    tactic: tactic(state),
    activePattern: state.activePattern ? THREAT_PATTERNS.find(item => item.id === state.activePattern.id) : null,
    formationTier: getFormationTier(state.carried),
    score: state.score,
    combo: state.combo,
    drops: state.drops.length,
    trailStrikeActive: state.trailStrikeMs > 0,
    trailStrikeCount: state.trailStrikeCount,
    returnBonus: getReturnBonus(state.carried),
    dashReady: state.phase === 'playing' && state.dashCooldownMs <= 0,
    objective: getObjective(state),
    timeRemainingMs: Math.max(0, ZONES[0].durationMs - state.runMs),
    world: state.world
  };
}

return {SAVE_SCHEMA_VERSION,TUNING,hashUnit,createRunPlan,getFormationTier,getReturnBonus,createProfile,loadProfile,saveProfile,createGame,startRun,setMove,stopMove,activateDash,chooseRoute,chooseUpgrade,chooseTactic,stepGame,chooseGear,choosePreparation,enterOutpost,getObjective,getSnapshot};
})();
const {createAudioManager}=(()=>{
function createAudioManager(){
  let context=null,master=null,musicBus=null,sfxBus=null,musicTimer=0,musicEnabled=true,sfxEnabled=true,musicRequested=false,step=0,intensity={act:0,formationTier:0,boss:false,enraged:false,cutter:false,conditionId:'crosswind',tacticId:null,pattern:false};const lastPlayed=new Map();
  const ensure=()=>{if(context)return context;const AudioContext=globalThis.AudioContext||globalThis.webkitAudioContext;if(!AudioContext)return null;context=new AudioContext();master=context.createGain();musicBus=context.createGain();sfxBus=context.createGain();master.gain.value=.32;musicBus.gain.value=.65;sfxBus.gain.value=.62;musicBus.connect(master);sfxBus.connect(master);master.connect(context.destination);return context;};
  const tone=(frequency,duration=.09,type='sine',volume=.16,delay=0,bus='sfx')=>{const ctx=ensure();if(!ctx||(bus==='sfx'?!sfxEnabled:!musicEnabled))return;const osc=ctx.createOscillator(),gain=ctx.createGain(),at=ctx.currentTime+delay;osc.type=type;osc.frequency.setValueAtTime(frequency,at);gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(volume,at+.012);gain.gain.exponentialRampToValueAtTime(.0001,at+duration);osc.connect(gain);gain.connect(bus==='music'?musicBus:sfxBus);osc.start(at);osc.stop(at+duration+.02);};
  const allowed=(name,cooldown)=>{const now=Date.now(),before=lastPlayed.get(name)||0;if(now-before<cooldown)return false;lastPlayed.set(name,now);return true;};
  const play=name=>{const cooldown=['signal_collected','player_shot','orbit_pulse'].includes(name)?70:['player_hit','trail_cut','dash_hit'].includes(name)?180:name.startsWith('boss_')?350:0;if(!allowed(name,cooldown))return;
    if(name==='signal_collected'){tone(620,.05,'sine',.1);tone(820,.07,'triangle',.08,.035);}
    else if(name==='formation_reached'){const tier=Math.max(1,intensity.formationTier);[0,1,2].slice(0,tier).forEach((_,i)=>tone(440+i*110,.13,'triangle',.14,i*.045));}
    else if(name==='heroic_return'){[392,494,587,784].forEach((n,i)=>tone(n,.18,'triangle',.16,i*.055));}
    else if(name==='signals_banked'){tone(330,.13,'triangle',.18);tone(494,.16,'triangle',.14,.07);tone(660,.2,'sine',.11,.14);}
    else if(name==='route_chosen'){[294,440,587].forEach((n,i)=>tone(n,.16,'triangle',.14,i*.065));}
    else if(name==='run_started'){[196,294,392].forEach((n,i)=>tone(n,.18,'sine',.08,i*.08));}
    else if(name==='tactic_chosen'){[330,440,660].forEach((n,i)=>tone(n,.13,'triangle',.12,i*.055));}
    else if(name==='resident_role_triggered'){tone(740,.07,'sine',.1);tone(988,.13,'triangle',.1,.05);}
    else if(name==='light_collected'){tone(880,.045,'sine',.065);tone(1175,.07,'triangle',.055,.025);}
    else if(name==='enemy_defeated'){tone(150,.035,'square',.06);tone(520,.055,'triangle',.045,.02);}
    else if(name==='pattern_warned'){tone(160,.07,'square',.1);tone(120,.11,'sawtooth',.09,.12);tone(160,.07,'square',.08,.28);}
    else if(name==='pattern_released'){tone(96,.16,'sawtooth',.14);tone(192,.09,'square',.08,.04);}
    else if(name==='dasher_charge_started'){tone(240,.05,'square',.08);tone(760,.08,'sawtooth',.09,.04);}
    else if(name==='family_act_started'){tone(220,.12,'triangle',.11);tone(330,.2,'triangle',.14,.1);tone(494,.24,'sine',.12,.2);}
    else if(name==='family_joined'){[523,659,784].forEach((n,i)=>tone(n,.18,'sine',.13,i*.06));}
    else if(name==='family_priority_chosen'){tone(349,.12,'triangle',.12);tone(523,.18,'triangle',.14,.08);tone(698,.18,'sine',.11,.16);}
    else if(name==='boss_seal_lit'){tone(247,.12,'triangle',.12);tone(494,.22,'sine',.14,.08);}
    else if(name==='boss_shield_broken'){[220,330,440,660].forEach((n,i)=>tone(n,.22,'triangle',.16,i*.07));}
    else if(name==='upgrade_chosen'){tone(392,.12,'triangle',.18);tone(587,.18,'triangle',.15,.08);}
    else if(name==='cutter_arrived'||name==='cutter_targeted'){tone(1260,.035,'square',.08);tone(790,.07,'square',.08,.045);}
    else if(name==='rescue_dash'){tone(190,.08,'sawtooth',.1);tone(720,.14,'triangle',.14,.035);}
    else if(name==='trail_strike_started'){tone(170,.08,'sawtooth',.12);tone(760,.18,'triangle',.14,.03);tone(1120,.12,'sine',.08,.08);}
    else if(name==='trail_strike_hit'){tone(125,.045,'square',.11);tone(840,.07,'triangle',.1,.018);}
    else if(name==='trail_combo'){[523,659,784,1047].forEach((n,i)=>tone(n,.15,'triangle',.12,i*.035));}
    else if(name==='training_ambush_started'){tone(180,.07,'square',.09);tone(135,.12,'sawtooth',.1,.1);}
    else if(name==='dash_hit'||name==='boss_countered'){tone(130,.065,'square',.12);tone(920,.09,'triangle',.13,.025);}
    else if(name==='orbit_pulse')tone(960,.045,'sine',.045);
    else if(name==='player_hit'||name==='trail_cut'||name==='formation_broken')tone(name==='trail_cut'?92:115,.17,'sawtooth',.19);
    else if(name==='shield_blocked')tone(920,.16,'sine',.15);
    else if(name==='hazard_warned'){tone(310,.045,'square',.07);tone(260,.045,'square',.06,.09);}
    else if(name==='boss_charge_warned')tone(104,.28,'sawtooth',.16);
    else if(name==='boss_rake_warned'){tone(980,.045,'square',.09);tone(190,.22,'sawtooth',.13,.08);}
    else if(name==='boss_arrived'||name==='boss_enraged'){tone(82,.35,'sawtooth',.2);tone(62,.45,'square',.1,.12);}
    else if(name==='boss_finale'){tone(92,.18,'sawtooth',.18);tone(138,.18,'square',.14,.13);tone(69,.4,'sawtooth',.12,.26);}
    else if(name==='boss_defeated'||name==='zone_cleared'){[294,392,494,587].forEach((n,i)=>tone(n,.24,'triangle',.15,i*.1));}
    else if(name==='gear_chosen'||name==='patrol_materials')tone(520,.2,'square',.12);
  };
  // 같은 선율을 유지하되 밤의 상황과 호송 방식에 따라 리듬과 음색이 달라지게 한다.
  const musicTick=()=>{if(!musicEnabled||!musicRequested)return;const act=Math.max(1,intensity.act||1),conditionShift=intensity.conditionId==='spreading-fire'?1.06:intensity.conditionId==='ambush-night'?.89:1,root=[147,147,165,175,110][act]*conditionShift,scale=intensity.boss?[1,1.06,1.33,1.5,1.78]:[1,1.12,1.33,1.5,1.78],active=act>=3||step%2===0;if(active){tone(root*scale[step%scale.length],act===4?.24:.34,'triangle',act===4?.068:.052,0,'music');tone(root/2,.2,act===4?'sawtooth':'sine',.038,0,'music');}if(act>=2&&step%4===0)tone(root*.75,.11,'square',.018,0,'music');if(intensity.formationTier>=1&&step%2===1)tone(root*2,.12,'sine',.025,0,'music');if(intensity.formationTier>=2&&step%4===2)tone(root*2.66,.09,'triangle',.025,0,'music');if(intensity.formationTier>=3)tone(root*(step%2?3:2.25),.07,'sine',.02,0,'music');if(intensity.tacticId==='compact'&&step%4===1)tone(root*.5,.14,'sine',.024,0,'music');if(intensity.tacticId==='assault'&&step%2===0)tone(root*2.25,.055,'square',.021,0,'music');if(intensity.tacticId==='beacon'&&step%4===3)tone(root*3,.18,'sine',.022,0,'music');if(intensity.pattern)tone(step%2?880:660,.035,'square',.024,0,'music');if(intensity.cutter&&step%3===0)tone(1220,.025,'square',.018,0,'music');if(intensity.enraged&&step%2===0)tone(74,.1,'sawtooth',.026,0,'music');step++;};
  const startMusic=()=>{musicRequested=true;const ctx=ensure();if(!ctx||musicTimer||!musicEnabled)return;if(ctx.state==='suspended')ctx.resume?.();musicTick();musicTimer=setInterval(musicTick,320);};
  const pause=()=>{clearInterval(musicTimer);musicTimer=0;context?.suspend?.();},resume=()=>{const ctx=ensure();ctx?.resume?.();if(musicRequested&&musicEnabled&&!musicTimer){musicTick();musicTimer=setInterval(musicTick,320);}},stopMusic=()=>{clearInterval(musicTimer);musicTimer=0;musicRequested=false;};
  return{play,startMusic,stopMusic,setIntensity(value){intensity={...intensity,...value};},pause,resume,toggle(){musicEnabled=!musicEnabled;sfxEnabled=musicEnabled;if(!musicEnabled)pause();else resume();return musicEnabled;},toggleMusic(){musicEnabled=!musicEnabled;if(!musicEnabled){clearInterval(musicTimer);musicTimer=0;}else resume();return musicEnabled;},toggleSfx(){sfxEnabled=!sfxEnabled;return sfxEnabled;},isEnabled:()=>musicEnabled||sfxEnabled,isMusicEnabled:()=>musicEnabled,isSfxEnabled:()=>sfxEnabled};
}

return {createAudioManager};
})();

const SAVE_KEY = 'afterlight-caravan-v2';
const app = document.querySelector('#app');
const audio = createAudioManager();
const storage = {
  get() { try { return localStorage.getItem(SAVE_KEY); } catch { return null; } },
  set(value) { try { localStorage.setItem(SAVE_KEY, value); return true; } catch { return false; } },
  remove() { try { localStorage.removeItem(SAVE_KEY); return true; } catch { return false; } }
};

let state = createGame(loadProfile(storage.get(), Date.now()), Date.now());
let last = performance.now();
let frame = 0;
let autoLoop = true;
let eventCursor = state.events.length;
let pointer = null;
let pointerMoved = false;
let moveTarget = null;
let guideOpen = false;
let overlaySignature = '';
const persist = () => storage.set(saveProfile(state, Date.now()));
const icon = name => `<span class="game-icon icon-${name}" aria-hidden="true"><i></i></span>`;
const upgradeIcon = id => ({
  twin: 'double-shot', pierce: 'pierce', orbit: 'guard-light', haste: 'boots',
  magnet: 'rescue-range', vital: 'heart', bankshot: 'return-wave',
  trailguard: 'tail-shield', pike: 'lantern-spear', ward: 'moss-shield'
})[id] || id;

app.innerHTML = `
  <section class="game-shell">
    <header class="hud game-hud">
      <div class="stage-id"><small>STAGE</small><strong id="chapter-name">1-1</strong></div>
      <div class="health"><span>HP</span><i><b id="hp-bar"></b></i><strong id="hp">12/12</strong></div>
      <div class="rescue-count"><span>♟</span><strong id="banked">0</strong><small>/12</small></div>
      <time id="timer">6:00</time>
    </header>
    <nav class="act-track" aria-label="스테이지 진행">
      ${STAGE1_ACTS.map(act => `<span data-act="${act.id}"><i></i><b>${act.short}</b></span>`).join('')}
    </nav>
    <section class="stage-wrap">
      <canvas id="game-canvas" aria-label="구조 전투 지역"></canvas>
      <div class="condition-chip" id="condition-chip"></div>
      <div class="objective" id="objective"></div>
      <div class="coach" id="coach"><img src="assets/art/afterlight/pio-rescuer-portrait.png" alt=""><small id="coach-line"></small></div>
      <div class="combat-hud"><span>구조 <b id="carried">0</b></span><span>LV.<b id="level">1</b></span><span>점수 <b id="score">0</b></span><strong id="combo"></strong><i id="materials" hidden>0</i><i id="formation" hidden>0</i></div>
      <button class="dash-button" id="dash-button" aria-label="이동 방향으로 대시">${icon('dash')}<b id="dash-label">대시</b><span id="dash-cooldown">READY</span></button>
      <div class="toast" id="toast"></div><aside class="field-guide" id="field-guide" aria-label="게임 방법"></aside>
      <div class="overlay" id="overlay"></div><div class="joystick" id="joystick"><i></i></div>
    </section>
    <footer><div class="xp" aria-label="성장 게이지"><b id="xp-bar"></b></div><div class="legend">
      <span><i class="person-mark"></i> 주민</span><span><i class="safe-mark"></i> 안전지대</span>
      <button id="guide" class="text-control" aria-label="도움말 열기" aria-pressed="false">?</button>
      <button id="music" aria-label="배경음악 켜기 또는 끄기" aria-pressed="true">♫</button>
      <button id="sfx" aria-label="효과음 켜기 또는 끄기" aria-pressed="true">SFX</button>
    </div></footer>
  </section>`;

const canvas = document.querySelector('#game-canvas');
const ctx = canvas.getContext('2d');
const overlay = document.querySelector('#overlay');
const toast = document.querySelector('#toast');
const joystick = document.querySelector('#joystick');
const fieldGuide = document.querySelector('#field-guide');
const stageArt = new Image();
stageArt.src = 'assets/art/afterlight/ember-orchard-stage-v2.png';
const characterAtlas = new Image();
const cleanAtlas = document.createElement('canvas');
let atlasReady = false;
characterAtlas.src = 'assets/art/afterlight/character-atlas-v1.png';
characterAtlas.addEventListener('load', () => {
  cleanAtlas.width = characterAtlas.naturalWidth;
  cleanAtlas.height = characterAtlas.naturalHeight;
  const atlasContext = cleanAtlas.getContext('2d', { willReadFrequently: true });
  atlasContext.drawImage(characterAtlas, 0, 0);
  const pixels = atlasContext.getImageData(0, 0, cleanAtlas.width, cleanAtlas.height);
  // 생성 시 포함된 밝은 체크무늬만 투명하게 바꿔 게임 화면에 자연스럽게 합성한다.
  for (let index = 0; index < pixels.data.length; index += 4) {
    const red = pixels.data[index], green = pixels.data[index + 1], blue = pixels.data[index + 2];
    if (red > 214 && green > 214 && blue > 214 && Math.max(red, green, blue) - Math.min(red, green, blue) < 13) pixels.data[index + 3] = 0;
  }
  atlasContext.putImageData(pixels, 0, 0);
  atlasReady = true;
});

const spriteCells = {
  pio: [0, 55, 313, 565], medic: [313, 55, 313, 565], mechanic: [627, 55, 313, 565], scout: [940, 55, 314, 565],
  chaser: [0, 640, 313, 520], spitter: [313, 640, 313, 520], dasher: [627, 640, 313, 520], boss: [940, 640, 314, 520], cutter: [0, 640, 313, 520]
};

function drawSprite(name, x, y, height, flip = false) {
  if (!atlasReady || !spriteCells[name]) return false;
  const [sx, sy, sw, sh] = spriteCells[name];
  const width = height * sw / sh;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(cleanAtlas, sx, sy, sw, sh, -width / 2, -height * 0.88, width, height);
  ctx.restore();
  return true;
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();
addEventListener('resize', resize);

function getOverlaySignature() {
  if (state.phase === 'playing') return 'playing';
  if (state.phase === 'tactic') return `tactic:${state.conditionId}:${state.banked}`;
  if (state.phase === 'route') return `route:${state.banked}:${state.player.hp}`;
  if (state.phase === 'upgrade') return `upgrade:${state.pendingChoices.join(',')}:${state.upgrades.join(',')}`;
  if (state.phase === 'gear') return `gear:${state.profile.materials}`;
  if (state.phase === 'gameover') return `gameover:${state.runMs}:${state.banked}`;
  if (state.phase === 'complete') return `complete:${state.banked}:${state.kills}:${state.profile.gear}`;
  return `title:${state.profile.tutorialComplete}:${state.profile.clearedZones.join(',')}`;
}

function renderOverlay() {
  const signature = getOverlaySignature();
  if (signature === overlaySignature) return;
  overlaySignature = signature;
  if (state.phase === 'playing') { overlay.innerHTML = ''; return; }
  if (state.phase === 'tactic') {
    const condition = RUN_CONDITIONS.find(item => item.id === state.conditionId);
    overlay.innerHTML = `<div class="panel tactic-panel"><em>${condition.name}</em><h2>강화 효과 선택</h2><div class="choices tactic-choices">
      ${CONVOY_TACTICS.map(item => `<button class="choice" data-tactic="${item.id}">${icon(item.icon)}<b>${item.name}</b><span>${item.detail}</span><small>${item.tradeoff}</small></button>`).join('')}</div></div>`;
    return;
  }
  if (state.phase === 'route') {
    overlay.innerHTML = `<div class="panel route-panel"><em>갈림길</em><h2>경로 선택</h2><div class="route-choices">
      ${ROUTES.map(route => `<button class="route-card ${route.id}" data-route="${route.id}">${icon(route.icon)}
        <span><small>${route.badge}</small><b>${route.name}</b><em>${route.detail}</em></span>
        <strong>${route.id === 'safe' ? 'HP +2' : '부품 +2 · 위험 증가'}</strong></button>`).join('')}</div></div>`;
    return;
  }
  if (state.phase === 'upgrade') {
    const cards = state.pendingChoices.map(id => UPGRADES.find(item => item.id === id)).map(item => `
      <button class="choice" data-upgrade="${item.id}">${icon(upgradeIcon(item.id))}<b>${item.name}</b>
      <span>${item.detail}</span><small>${item.counter} · ${item.result}</small></button>`).join('');
    overlay.innerHTML = `<div class="panel upgrade-panel"><em>LEVEL UP!</em><h2>능력 선택</h2><div class="choices">${cards}</div></div>`;
    return;
  }
  if (state.phase === 'gear') {
    overlay.innerHTML = `<div class="panel rescue-panel"><em>NEW GEAR</em>
      <div class="ending-scene"><div class="nuri-figure">누리</div><div class="lit-orchard">불이 켜진 과수원</div></div>
      <h2>누리 구출 완료!</h2><p>${STORY.emberClear.text}</p>
      <h3>장비 하나를 선택하세요</h3><div class="choices gear-choices">
      ${GEARS.map(item => `<button class="choice" data-gear="${item.id}">${icon(upgradeIcon(item.id))}<b>${item.name}</b><span>${item.detail}</span><small>${item.counter}</small></button>`).join('')}</div></div>`;
    return;
  }
  if (state.phase === 'gameover') {
    const failure = [...state.events].reverse().find(event => event.type === 'run_failed');
    const cause = failure?.source === 'timeout' ? '6분 안에 구조를 마치지 못했습니다.' :
      failure?.source === 'fire' ? '불길 안에 너무 오래 머물렀습니다.' : '피오가 쓰러져 구조가 중단됐습니다.';
    overlay.innerHTML = `<div class="panel danger-panel"><em>MISSION FAILED</em><h2>${cause}</h2>
      <div class="failure-help"><span><b>불길</b><small>주황 원 밖으로 이동</small></span><span><b>후방 기습</b><small>분홍 경고 뒤 대시</small></span><span><b>보스 공격</b><small>빨강은 회피 · 분홍은 반격</small></span></div>
      <button class="primary" data-action="retry">다시 도전</button><button class="primary secondary" data-action="title">로비</button></div>`;
    return;
  }
  if (state.phase === 'complete') {
    overlay.innerHTML = `<div class="panel clear-panel"><em>STAGE CLEAR</em><div class="clear-stars">★ ★ ★</div><h2>불씨 과수원</h2>
      <div class="clear-grid"><span><b>${state.score.toLocaleString()}</b><small>점수</small></span><span><b>${state.banked}</b><small>구조</small></span><span><b>${Math.ceil(state.runMs / 1000)}초</b><small>시간</small></span></div>
      <p>${STORY.ending.text}</p><button class="primary" data-action="replay">다시 도전</button><button class="primary secondary" data-action="title">로비</button></div>`;
    return;
  }
  const returning = state.profile.tutorialComplete;
  overlay.innerHTML = `<div class="panel title-panel"><div class="title-art"><img src="assets/art/afterlight/pio-rescuer-portrait.png" alt="피오"><span><em>AFTERLIGHT</em><h1>새벽빛<br>구조대</h1></span></div>
    <div class="mission-card"><span><small>STAGE 1-1</small><b>불씨 과수원</b><em>누리를 구출하세요</em></span><strong>최고 ${state.profile.bestBanked}/12</strong></div>
    <p class="dialogue">“${STORY.intro.text}”<small>주민과 연결된 빛줄기로 적을 쓸어내세요.</small></p>
    <button class="primary start-button" data-action="${returning ? 'start' : 'learn'}">출동</button>
    ${returning ? '<button class="guide-link" data-action="learn">훈련 다시 보기</button>' : ''}
    <button class="guide-link" data-action="guide">게임 방법</button></div>`;
}

overlay.addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target || target.disabled) return;
  audio.resume();
  if (target.dataset.upgrade) state = chooseUpgrade(state, target.dataset.upgrade);
  else if (target.dataset.tactic) state = chooseTactic(state, target.dataset.tactic);
  else if (target.dataset.route) state = chooseRoute(state, target.dataset.route);
  else if (target.dataset.gear) { state = chooseGear(state, target.dataset.gear); persist(); }
  else if (target.dataset.action === 'learn') state = startRun(state, 0, { guide: true });
  else if (target.dataset.action === 'start') state = startRun(state, 0, { guide: false });
  else if (target.dataset.action === 'retry') state = startRun(state, 0, { guide: true });
  else if (target.dataset.action === 'replay') state = startRun(state, 0, { guide: false });
  else if (target.dataset.action === 'title') state = { ...state, phase: 'title' };
  else if (target.dataset.action === 'guide') { guideOpen = true; renderGuide(); }
  eventCursor = state.events.length;
  if (state.phase === 'playing') audio.startMusic(state.zoneIndex);
  overlaySignature = '';
  renderOverlay();
  updateHud();
});

function renderGuide() {
  fieldGuide.classList.toggle('open', guideOpen);
  document.querySelector('#guide').setAttribute('aria-pressed', String(guideOpen));
  fieldGuide.innerHTML = guideOpen ? `<button class="guide-close" aria-label="도움말 닫기">×</button>
    <em>HOW TO PLAY</em><h2>주민을 구하고 함께 탈출하세요</h2>
    <div class="guide-flow"><span>${icon('rescue-person')}<b>주민 구조</b><small>가까이 가면 뒤따라옵니다.</small></span><i>→</i>
    <span>${icon('safe-zone')}<b>안전지대</b><small>중앙의 초록 원으로 데려오세요.</small></span><i>→</i>
    <span>${icon('boss')}<b>누리 구출</b><small>불꽃 기둥을 끄고 보스를 처치하세요.</small></span></div>
    <div class="plain-guide"><span><b>자동 공격</b><small>가장 가까운 적을 자동으로 공격합니다.</small></span>
    <span><b>빛줄기 대시</b><small>주민 사이의 빛줄기가 닿은 적을 모두 공격합니다.</small></span>
    <span><b>빛 조각</b><small>모으면 레벨이 오르고 새 능력을 고릅니다.</small></span>
    <span><b>붉은 경고</b><small>경고선이 보이면 옆으로 피하세요.</small></span></div>
    <button class="primary guide-close">확인</button>` : '';
}

document.querySelector('#guide').addEventListener('click', () => { guideOpen = !guideOpen; renderGuide(); });
fieldGuide.addEventListener('click', event => { if (event.target.closest('.guide-close')) { guideOpen = false; renderGuide(); } });
renderGuide();
document.querySelector('#music').addEventListener('click', event => {
  const on = audio.toggleMusic(); event.currentTarget.textContent = on ? '♫' : '×';
  event.currentTarget.setAttribute('aria-pressed', String(on)); if (on) audio.startMusic(state.zoneIndex);
});
document.querySelector('#sfx').addEventListener('click', event => {
  const on = audio.toggleSfx(); event.currentTarget.textContent = on ? 'SFX' : '×'; event.currentTarget.setAttribute('aria-pressed', String(on));
});
document.querySelector('#dash-button').addEventListener('click', () => { audio.resume(); state = activateDash(state); handleEvents(); updateHud(); });

const pointerPosition = event => {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top, nx: (event.clientX - rect.left) / rect.width, ny: (event.clientY - rect.top) / rect.height };
};
function pointerVector(event) {
  const position = pointerPosition(event);
  const dx = position.x - pointer.x, dy = position.y - pointer.y, length = Math.hypot(dx, dy), scale = Math.min(length, 58);
  if (length > 7) { pointerMoved = true; moveTarget = null; }
  joystick.style.left = `${pointer.x}px`; joystick.style.top = `${pointer.y}px`; joystick.classList.add('show');
  joystick.querySelector('i').style.transform = `translate(${length ? dx / length * scale : 0}px,${length ? dy / length * scale : 0}px)`;
  state = setMove(state, dx, dy);
}
canvas.addEventListener('pointerdown', event => {
  if (state.phase !== 'playing' || guideOpen) return;
  canvas.setPointerCapture(event.pointerId);
  const position = pointerPosition(event); pointer = { x: position.x, y: position.y }; pointerMoved = false;
  moveTarget = { x: position.nx, y: position.ny }; joystick.style.left = `${pointer.x}px`; joystick.style.top = `${pointer.y}px`; joystick.classList.add('show');
  state = setMove(state, moveTarget.x - state.player.x, moveTarget.y - state.player.y);
});
canvas.addEventListener('pointermove', event => { if (canvas.hasPointerCapture(event.pointerId)) pointerVector(event); });
const release = event => {
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  if (pointerMoved) { moveTarget = null; state = stopMove(state); }
  pointer = null; pointerMoved = false; joystick.classList.remove('show'); joystick.querySelector('i').style.transform = '';
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

const keys = new Set();
addEventListener('keydown', event => {
  if (event.code === 'Space' && state.phase === 'playing') { event.preventDefault(); state = activateDash(state); handleEvents(); updateHud(); return; }
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(event.key)) return;
  moveTarget = null; keys.add(event.key);
  const x = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
  const y = (keys.has('ArrowDown') || keys.has('s') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('w') ? 1 : 0);
  state = setMove(state, x, y);
});
addEventListener('keyup', event => { keys.delete(event.key); if (!keys.size) state = stopMove(state); });

function showToast(text, type = '') {
  toast.textContent = text; toast.className = `toast show ${type}`; clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { toast.className = 'toast'; }, 1300);
}
function handleEvents() {
  for (const event of state.events.slice(eventCursor)) {
    audio.play(event.type);
    if (event.type === 'run_started') showToast(`지역 효과: ${RUN_CONDITIONS.find(item => item.id === event.conditionId)?.name}`, 'power');
    if (event.type === 'signal_collected') showToast(`주민 ${event.count}명 합류!`, 'good');
    if (event.type === 'resident_role_triggered') showToast(`${event.role} 합류! ${event.effect === 'medic' ? 'HP +2' : event.effect === 'mechanic' ? '대시 충전' : '경고 시간 증가'}`, 'good');
    if (event.type === 'formation_reached') showToast(`구조대 강화! 공격력 증가`, 'power');
    if (event.type === 'tactic_chosen') showToast(`${CONVOY_TACTICS.find(item => item.id === event.id)?.name} 선택`, 'power');
    if (event.type === 'route_chosen') showToast(event.routeId === 'bold' ? '불길 지름길 · 주민 6명, 부품 +2' : '과수원길 · 체력 2 회복', 'power');
    if (event.type === 'family_act_started') showToast('대문 개방 · 고립된 가족 두 곳을 구조하세요', 'boss');
    if (event.type === 'family_joined') showToast(`주민 ${event.count}명 합류! 안전지대로 이동`, 'good');
    if (event.type === 'family_priority_chosen') showToast(event.choice === 'safety' ? '가족 먼저 · 체력 회복, 방패, 불길 제거' : '수리소 먼저 · 이동 강화, 부품 +2, 원거리 적 추가', event.choice === 'safety' ? 'good' : 'power');
    if (event.type === 'signals_banked') showToast(`${event.amount}명 구조 완료! 부품 +${event.materials}`, 'good');
    if (event.type === 'cutter_arrived') showToast('후방 기습! 뒤쪽을 지키세요', 'danger');
    if (event.type === 'trail_cut') showToast(`주민 ${event.lost}명 이탈!`, 'danger');
    if (event.type === 'pattern_warned') showToast(`${THREAT_PATTERNS.find(item => item.id === event.patternId)?.name} 예고 · ${THREAT_PATTERNS.find(item => item.id === event.patternId)?.counter}`, 'danger');
    if (event.type === 'pattern_released') showToast(`${THREAT_PATTERNS.find(item => item.id === event.patternId)?.name} 시작`, 'boss');
    if (event.type === 'rescue_dash') showToast('대시!', 'power');
    if (event.type === 'trail_strike_started') showToast(`빛줄기 대시 · 주민 ${event.carried}명`, 'power');
    if (event.type === 'trail_strike_hit') showToast(`빛줄기 ${event.total} HIT!`, 'power');
    if (event.type === 'trail_combo') showToast(`${event.count}마리 동시 공격!${event.healed ? ' HP +1' : ''}`, 'good');
    if (event.type === 'training_ambush_started') showToast('첫 습격! 주민을 데리고 대시하세요', 'danger');
    if (event.type === 'light_collected') showToast(`빛 조각 +${event.amount}`, 'power');
    if (event.type === 'boss_arrived') showToast('보스 등장! 잿불 장수풍뎅이', 'boss');
    if (event.type === 'boss_charge_warned') showToast('빨간 선 = 피하세요', 'boss');
    if (event.type === 'boss_rake_warned') showToast('분홍 경고! 대시로 반격', 'danger');
    if (event.type === 'boss_countered') showToast('반격 성공 · 보스 기절!', 'power');
    if (event.type === 'boss_enraged') showToast('보스 격노! 뒤쪽을 조심하세요', 'boss');
    if (event.type === 'boss_finale') showToast('보스 3단계 · 불길과 빠른 연속 공격', 'boss');
  }
  eventCursor = state.events.length;
}

function updateHud() {
  const snapshot = getSnapshot(state), objective = snapshot.objective, dash = document.querySelector('#dash-button');
  const boss = state.enemies.some(enemy => enemy.type === 'boss'), cutter = state.enemies.some(enemy => enemy.type === 'cutter');
  const condition = snapshot.condition || RUN_CONDITIONS[0];
  const pattern = state.activePattern && THREAT_PATTERNS.find(item => item.id === state.activePattern.id);
  const conditionChip = document.querySelector('#condition-chip');
  conditionChip.className = `condition-chip ${pattern ? 'warning' : ''}`;
  conditionChip.innerHTML = pattern ? `<b>⚠ ${pattern.short}</b>` : `<b>${condition.name}</b>`;
  document.querySelector('#chapter-name').textContent = snapshot.zone.chapter;
  document.querySelector('#materials').textContent = state.profile.materials;
  document.querySelector('#hp').textContent = `${Math.ceil(state.player.hp)}/${state.player.maxHp}`;
  document.querySelector('#hp-bar').style.width = `${Math.max(0, state.player.hp / state.player.maxHp * 100)}%`;
  document.querySelector('#banked').textContent = state.banked; document.querySelector('#carried').textContent = state.carried;
  document.querySelector('#formation').textContent = snapshot.formationTier; document.querySelector('#level').textContent = state.level;
  document.querySelector('#score').textContent = state.score.toLocaleString();
  document.querySelector('#combo').textContent = state.combo > 1 ? `${state.combo} COMBO!` : '';
  document.querySelector('#xp-bar').style.width = `${Math.min(100, state.xp / state.nextXp * 100)}%`;
  const seconds = Math.ceil(snapshot.timeRemainingMs / 1000);
  document.querySelector('#timer').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  document.querySelector('#objective').innerHTML = `<b>${objective.title}</b><span>${objective.detail}</span>`;
  const coach = document.querySelector('#coach'); coach.classList.toggle('show', Boolean(objective.tutorial) && state.phase === 'playing' && state.act < 4);
  document.querySelector('#coach-line').textContent = objective.tutorial?.line || '';
  document.querySelectorAll('.act-track span').forEach(item => {
    const act = Number(item.dataset.act); item.classList.toggle('active', act === state.act); item.classList.toggle('done', act < state.act);
  });
  dash.classList.toggle('visible', state.phase === 'playing'); dash.classList.toggle('ready', snapshot.dashReady); dash.classList.toggle('threat', cutter || state.bossEnraged);
  dash.disabled = !snapshot.dashReady || state.phase !== 'playing';
  document.querySelector('#dash-cooldown').textContent = snapshot.dashReady ? 'READY' : `${Math.ceil(state.dashCooldownMs / 1000)}초`;
  document.querySelector('#dash-label').textContent = state.carried ? '빛줄기 대시' : '대시';
  audio.setIntensity({ act: state.act, formationTier: snapshot.formationTier, boss, enraged: state.bossEnraged, cutter, conditionId: state.conditionId, tacticId: state.tacticId, pattern: Boolean(state.activePattern) });
  renderOverlay();
}

function circle(x, y, radius, fill, stroke = '', width = 2) {
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}
function drawPerson(x, y, scale, color, label = '', glow = false) {
  ctx.save(); ctx.translate(x, y); if (glow) { ctx.shadowBlur = 18; ctx.shadowColor = '#ffe28a'; }
  circle(0, -scale * 0.72, scale * 0.3, '#f6d6b7', '#fff2ca', 1);
  ctx.fillStyle = color; ctx.strokeStyle = '#e9f8ff'; ctx.lineWidth = Math.max(1, scale * 0.1);
  ctx.beginPath(); ctx.roundRect(-scale * 0.45, -scale * 0.42, scale * 0.9, scale * 1.05, scale * 0.24); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-scale * 0.25, scale * 0.58); ctx.lineTo(-scale * 0.38, scale * 1.02); ctx.moveTo(scale * 0.25, scale * 0.58); ctx.lineTo(scale * 0.38, scale * 1.02); ctx.stroke();
  if (label) { ctx.font = '800 9px Afterlight'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff9d0'; ctx.fillText(label, 0, -scale * 1.25); }
  ctx.restore();
}
function drawEnvironment(width, height, time) {
  if (stageArt.complete) ctx.drawImage(stageArt, 0, 0, width, height);
  else { const gradient = ctx.createLinearGradient(0, 0, 0, height); gradient.addColorStop(0, '#0b1b29'); gradient.addColorStop(1, '#183b3a'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height); }
  ctx.fillStyle = state.act >= 4 ? '#2b130f42' : '#03101c72'; ctx.fillRect(0, 0, width, height);
  for (const lane of [{ x: width * 0.24, lit: state.world.leftLit || state.act >= 3, color: '#8ff0d0' }, { x: width * 0.76, lit: state.world.rightLit || state.act >= 3, color: '#ffb56f' }]) {
    ctx.save(); ctx.globalAlpha = lane.lit ? 0.82 : 0.18; ctx.strokeStyle = lane.color; ctx.lineWidth = lane.lit ? 9 : 4; ctx.setLineDash(lane.lit ? [] : [8, 10]);
    ctx.beginPath(); ctx.moveTo(width * 0.5, height * 0.55); ctx.quadraticCurveTo(lane.x, height * 0.48, lane.x, height * 0.12); ctx.stroke();
    for (let index = 0; index < 4; index++) circle(lane.x + Math.sin(index) * 14, height * (0.24 + index * 0.13), lane.lit ? 5 : 3, lane.lit ? '#fff2a5' : '#5e5141');
    ctx.restore();
  }
  if (state.world.gateOpen) { ctx.fillStyle = '#79e8c933'; ctx.fillRect(width * 0.1, height * 0.08, width * 0.8, 8); ctx.fillStyle = '#d8fff1'; ctx.font = '800 10px Afterlight'; ctx.textAlign = 'center'; ctx.fillText('과수원 대문 개방 · 가족 구조 구역', width * 0.5, height * 0.105); }
  else if (state.act === 2) { ctx.fillStyle = '#ffcf7a'; ctx.font = '800 10px Afterlight'; ctx.textAlign = 'center'; ctx.fillText('주민을 구하면 위쪽 대문이 열립니다', width * 0.5, height * 0.105); }
  if (state.world.dawn > 0) { const dawn = ctx.createLinearGradient(0, 0, 0, height * 0.75); dawn.addColorStop(0, `rgba(255,191,105,${0.42 * state.world.dawn})`); dawn.addColorStop(1, 'rgba(255,191,105,0)'); ctx.fillStyle = dawn; ctx.fillRect(0, 0, width, height); }
  for (let index = 0; index < 12; index++) { const x = (index * 97 + time * 11) % width, y = (index * 61 + time * 4) % height; ctx.globalAlpha = 0.3 + (index % 3) * 0.15; circle(x, y, 1.5 + index % 2, index % 2 ? '#ffb45d' : '#e5fff4'); }
  ctx.globalAlpha = 1;
}

function drawPatternWarning(width, height) {
  if (!state.activePattern) return;
  const id = state.activePattern.id;
  const pulse = 0.18 + Math.sin(state.runMs * 0.018) * 0.07;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.lineWidth = Math.max(20, width * 0.08);
  ctx.strokeStyle = id === 'rear-raid' ? '#ff5faf' : id === 'crossfire' ? '#c98cff' : '#ff674f';
  ctx.setLineDash([18, 12]);
  if (id === 'rear-raid') {
    ctx.strokeRect(8, height * 0.18, width - 16, height * 0.7);
  } else if (id === 'crossfire') {
    ctx.beginPath(); ctx.moveTo(0, height * 0.22); ctx.lineTo(width, height * 0.78); ctx.moveTo(width, height * 0.22); ctx.lineTo(0, height * 0.78); ctx.stroke();
  } else {
    for (const x of [width * 0.22, width * 0.78]) { ctx.beginPath(); ctx.moveTo(x, height * 0.12); ctx.lineTo(x, height * 0.92); ctx.stroke(); }
  }
  ctx.restore();
}

function draw() {
  const rect = canvas.getBoundingClientRect(), width = rect.width, height = rect.height, time = state.runMs / 1000, snapshot = getSnapshot(state);
  const tierColor = ['#9fffe4', '#9fffe4', '#ffe28a', '#ffab72'][snapshot.formationTier];
  drawEnvironment(width, height, time);
  drawPatternWarning(width, height);
  for (const hazard of state.hazards) {
    const x = hazard.x * width, y = hazard.y * height, radius = hazard.radius * Math.min(width, height);
    ctx.save(); ctx.globalAlpha = 0.78; circle(x, y, radius, '#e4482d66', '#ffae62', 3);
    for (let index = 0; index < 5; index++) { ctx.fillStyle = index % 2 ? '#ffd36c' : '#ff6b3d'; ctx.beginPath(); ctx.moveTo(x + Math.sin(index * 1.3) * radius * 0.55, y + radius * 0.35); ctx.quadraticCurveTo(x + Math.sin(index) * radius * 0.7, y - radius, x + Math.cos(index) * radius * 0.3, y + radius * 0.25); ctx.fill(); }
    ctx.restore();
  }
  const safeX = width * 0.5, safeY = height * 0.52, safeRadius = Math.min(width, height) * 0.075;
  ctx.save(); ctx.shadowBlur = 28; ctx.shadowColor = '#8ff0d0'; circle(safeX, safeY, safeRadius, '#163f3b99', '#a9ffe2', 4); ctx.setLineDash([5, 5]); circle(safeX, safeY, safeRadius * 1.3, '#0000', '#a9ffe277', 2); ctx.setLineDash([]);
  ctx.fillStyle = '#effff8'; ctx.textAlign = 'center'; ctx.font = '800 11px Afterlight'; ctx.fillText('안전지대', safeX, safeY + 3); ctx.font = '700 8px Afterlight'; ctx.fillText(state.carried ? `${state.carried}명 구조` : '주민을 데려오세요', safeX, safeY + 16); ctx.restore();
  for (const site of state.rescueSites) {
    const x = site.x * width, y = site.y * height, radius = Math.min(width, height) * 0.07;
    circle(x, y, radius, site.complete ? '#1d5e4d99' : '#5d482599', site.complete ? '#8ff0d0' : '#ffd16f', 4);
    if (site.kind === 'seal') { ctx.fillStyle = site.complete ? '#8ff0d0' : '#ff9a5c'; ctx.beginPath(); ctx.moveTo(x, y - 20); ctx.quadraticCurveTo(x + 19, y, x, y + 18); ctx.quadraticCurveTo(x - 19, y, x, y - 20); ctx.fill(); ctx.fillStyle = '#fff2a1'; circle(x, y + 3, 6, '#fff2a1'); }
    else { drawPerson(x - 10, y + 3, 8, '#d78057'); drawPerson(x + 10, y + 3, 8, '#4b9aa0'); }
    ctx.fillStyle = '#16283a'; ctx.fillRect(x - radius, y + radius + 5, radius * 2, 7); ctx.fillStyle = site.complete ? '#8ff0d0' : '#ffd16f'; ctx.fillRect(x - radius, y + radius + 5, radius * 2 * site.progressMs / 2500, 7);
    ctx.fillStyle = '#fff'; ctx.font = '800 9px Afterlight'; ctx.textAlign = 'center'; ctx.fillText(site.complete ? (site.kind === 'seal' ? '불꽃 제거' : '구조 완료') : `${site.label} · 원 안에 머무르기`, x, y - radius - 7);
  }
  for (const signal of state.signals) { const x = signal.x * width, y = signal.y * height, pulse = 1 + Math.sin(time * 6 + signal.age * 0.002) * 0.08; circle(x, y, 20 * pulse, '#ffd66c2c', '#ffe897', 2); const kind = signal.effect === 'medic' ? 'medic' : signal.effect === 'mechanic' ? 'mechanic' : 'scout'; if (!drawSprite(kind, x, y + 17, 68 + pulse * 3)) drawPerson(x, y + 2, 9.5, '#4c9fa4', signal.role, true); ctx.fillStyle='#fff5bd';ctx.font='800 9px Afterlight';ctx.textAlign='center';ctx.fillText(signal.role,x,y-31); }
  if (state.trail.length) {
    const chain = [state.player, ...state.trail];
    ctx.save();
    ctx.strokeStyle = state.trailStrikeMs > 0 ? '#fff2a1' : tierColor;
    ctx.lineWidth = state.trailStrikeMs > 0 ? 10 + snapshot.formationTier * 2 : 3 + snapshot.formationTier;
    ctx.globalAlpha = state.trailStrikeMs > 0 ? 0.92 : 0.48;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowBlur = state.trailStrikeMs > 0 ? 30 : 10;
    ctx.shadowColor = state.trailStrikeMs > 0 ? '#ffe36f' : tierColor;
    ctx.beginPath();
    chain.forEach((point, index) => index ? ctx.lineTo(point.x * width, point.y * height) : ctx.moveTo(point.x * width, point.y * height));
    ctx.stroke();
    if (state.trailStrikeMs > 0) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (let index = 0; index < chain.length - 1; index++) {
        const start = chain[index], end = chain[index + 1];
        for (const amount of [.25, .58, .86]) {
          const x = (start.x + (end.x - start.x) * amount) * width;
          const y = (start.y + (end.y - start.y) * amount) * height;
          circle(x, y, 3 + Math.sin(time * 18 + index + amount * 4) * 1.5, '#fff8c8');
        }
      }
    }
    ctx.restore();
  }
  state.trail.slice().reverse().forEach((point, index) => { const kind = ['medic','mechanic','scout'][index % 3]; if (!drawSprite(kind, point.x * width, point.y * height + 12 + Math.sin(time * 7 + index) * 1.8, 48)) drawPerson(point.x * width, point.y * height, 7.5, '#4c9fa4', '', true); });
  for (const drop of state.drops) { const x=drop.x*width,y=drop.y*height,pulse=5+Math.sin(time*9+drop.age*.01)*2; ctx.save();ctx.shadowBlur=18;ctx.shadowColor='#82fff0';circle(x,y,pulse,'#dffff5','#ffffff',1);ctx.restore(); }
  for (const shot of state.projectiles) { ctx.save(); ctx.shadowBlur = 13; ctx.shadowColor = '#fff39a'; circle(shot.x * width, shot.y * height, 4, '#fff5a4'); ctx.restore(); }
  for (const shot of state.enemyShots) circle(shot.x * width, shot.y * height, 5, '#e97cff', '#ffd0ff', 1);
  for (const enemy of state.enemies) {
    const x = enemy.x * width, y = enemy.y * height, radius = enemy.radius * Math.min(width, height); ctx.save();
    const spriteHeight = enemy.type === 'boss' ? Math.max(105, radius * 2.8) : Math.max(55, radius * 2.8);
    if (enemy.type === 'boss') {
      if (['windup', 'rakewindup'].includes(enemy.mode)) { const rake = enemy.mode === 'rakewindup'; ctx.strokeStyle = rake ? '#ff5faf' : '#ff684f'; ctx.lineWidth = 8; ctx.setLineDash(rake ? [7, 6] : []); ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + enemy.targetX * width * 0.75, y + enemy.targetY * height * 0.75); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.font = '900 11px Afterlight'; ctx.textAlign = 'center'; ctx.fillText(rake ? '분홍 = 대시 반격' : '빨강 = 피하기', x, y - radius - 22); }
      ctx.shadowBlur = 26; ctx.shadowColor = '#ff6f55';
      if (!drawSprite('boss', x, y + radius, spriteHeight)) circle(x, y, radius, '#9b2738', '#ffb36f', 4);
      ctx.fillStyle = '#fff'; ctx.font = '900 10px Afterlight'; ctx.textAlign = 'center'; ctx.fillText(state.bossFinale ? '최종 단계 · 연속 공격' : state.bossEnraged ? '격노 · 후방 공격' : '돌진 공격', x, y + radius + 19);
    } else if (enemy.type === 'cutter') {
      ctx.shadowBlur = 18; ctx.shadowColor = '#ff5faf'; if (!drawSprite('cutter', x, y + radius, spriteHeight)) circle(x,y,radius,'#5a2141','#ff72b0',3);
      if (state.trail.length) { ctx.setLineDash([5, 5]); ctx.strokeStyle = '#ff5faf'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(state.trail.at(-1).x * width, state.trail.at(-1).y * height); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = '#ffe5f1'; ctx.font = '900 9px Afterlight'; ctx.textAlign = 'center'; ctx.fillText('후방 위험', x, y - radius - 10);
    } else if (enemy.type === 'spitter') { if(!drawSprite('spitter',x,y+radius,spriteHeight)) circle(x,y,radius,'#513d74','#e4a4ff',3); }
    else if (enemy.type === 'dasher') { if(!drawSprite('dasher',x,y+radius,spriteHeight)) circle(x,y,radius,'#873d31','#ffad72',3); }
    else { if(!drawSprite('chaser',x,y+radius,spriteHeight)) circle(x,y,radius,'#203e4b','#72c7c0',2); }
    ctx.fillStyle = '#1a2430'; ctx.fillRect(x - radius, y - radius - 10, radius * 2, 4); ctx.fillStyle = enemy.type === 'boss' ? '#ff9a6f' : '#ff6e76'; ctx.fillRect(x - radius, y - radius - 10, radius * 2 * enemy.hp / enemy.maxHp, 4); ctx.restore();
  }
  const playerX = state.player.x * width, playerY = state.player.y * height, playerRadius = Math.min(width, height) * 0.025;
  const moveLength = Math.hypot(state.move.x, state.move.y) || 1, directionX = state.move.x / moveLength, directionY = state.move.y / moveLength;
  ctx.save();
  if (state.dashMs > 0) { ctx.strokeStyle = '#fff3a0'; ctx.lineWidth = playerRadius * 1.3; ctx.globalAlpha = 0.45; for (let index = 1; index <= 4; index++) { ctx.beginPath(); ctx.moveTo(playerX - directionX * playerRadius * index * 1.5, playerY - directionY * playerRadius * index * 1.5); ctx.lineTo(playerX - directionX * playerRadius * (index - 0.7), playerY - directionY * playerRadius * (index - 0.7)); ctx.stroke(); } ctx.globalAlpha = 1; }
  ctx.shadowBlur = 24; ctx.shadowColor = tierColor; circle(playerX, playerY+5, playerRadius*.9, '#122b2a99', tierColor, 3); drawSprite('pio',playerX,playerY+playerRadius*1.4,78,state.move.x<0); ctx.restore();
}

function loop(now) {
  const dt = Math.min(50, now - last); last = now;
  if (autoLoop) {
    if (!guideOpen) {
      if (moveTarget && state.phase === 'playing') { const dx = moveTarget.x - state.player.x, dy = moveTarget.y - state.player.y; if (Math.hypot(dx, dy) < 0.025) { moveTarget = null; state = stopMove(state); } else state = setMove(state, dx, dy); }
      else if (state.phase !== 'playing') moveTarget = null;
      state = stepGame(state, dt); handleEvents(); updateHud();
    }
    draw(); if (['gear', 'complete', 'gameover'].includes(state.phase)) persist(); frame = requestAnimationFrame(loop);
  }
}
renderOverlay(); updateHud(); draw(); frame = requestAnimationFrame(loop);
addEventListener('beforeunload', persist);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { state = stopMove(state); audio.pause(); persist(); } else if (state.phase === 'playing') audio.resume(); });

globalThis.__afterlight = {
  getState: () => state, getSnapshot: () => getSnapshot(state),
  pause: () => { autoLoop = false; cancelAnimationFrame(frame); return state; },
  step: ms => { for (let passed = 0; passed < ms; passed += 50) state = stepGame(state, Math.min(50, ms - passed)); handleEvents(); updateHud(); draw(); return state; },
  start: (zoneIndex = 0, guide = true, options = {}) => { state = startRun(state, zoneIndex, { guide, ...options }); overlaySignature = ''; renderOverlay(); updateHud(); return state; },
  choose: id => { state = chooseUpgrade(state, id); overlaySignature = ''; renderOverlay(); return state; },
  route: id => { state = chooseRoute(state, id); overlaySignature = ''; renderOverlay(); return state; },
  tactic: id => { state = chooseTactic(state, id); overlaySignature = ''; renderOverlay(); return state; },
  gear: id => { state = chooseGear(state, id); overlaySignature = ''; renderOverlay(); return state; },
  setMove: (x, y) => { state = setMove(state, x, y); return state; },
  dash: () => { state = activateDash(state); handleEvents(); updateHud(); return state; },
  showGuide: () => { guideOpen = true; renderGuide(); },
  reset: () => { storage.remove(); state = createGame(createProfile(), Date.now()); overlaySignature = ''; renderOverlay(); updateHud(); return state; }
};
