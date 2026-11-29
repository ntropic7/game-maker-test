import {
  ZONES,
  STAGE1_ACTS,
  ROUTES,
  UPGRADES,
  GEARS,
  PREPARATIONS,
  STORY,
  GUIDE_STEPS,
  RUN_CONDITIONS,
  CONVOY_TACTICS,
  THREAT_PATTERNS
} from './scenes.js';

export {
  ZONES, STAGE1_ACTS, ROUTES, UPGRADES, GEARS, PREPARATIONS, STORY, GUIDE_STEPS,
  RUN_CONDITIONS, CONVOY_TACTICS, THREAT_PATTERNS
} from './scenes.js';

export const SAVE_SCHEMA_VERSION = 60;
export const CONTRACTS = [
  {id:'rescue',name:'주민 추가 구조',detail:'위험한 지름길에서 주민 14명 구조',target:14,icon:'rescue-person'},
  {id:'supply',name:'보급품 챙기기',detail:'보급 상자 3개 획득',target:3,icon:'heart'},
  {id:'burst',name:'등불의 힘',detail:'등불 폭발 6회 사용',target:6,icon:'return-wave'}
];
export const TRAINING = [
  {id:'health',name:'튼튼한 구조대',detail:'다음 출동부터 최대 체력 +1씩',icon:'heart'},
  {id:'lantern',name:'등불 연구',detail:'다음 출동부터 폭발 위력 +1씩',icon:'return-wave'}
];
export const trainingCost = level => [6,10,14][level] ?? 0;
export function selectContract(state,id){
  if(!['title','outpost','complete'].includes(state.phase)||!(id==='none'||CONTRACTS.some(item=>item.id===id)))return state;
  return {...state,profile:{...state.profile,selectedContract:id==='none'?null:id}};
}
export function buyTraining(state,id){
  if(!['title','outpost','complete'].includes(state.phase)||!TRAINING.some(item=>item.id===id))return state;
  const level=state.profile.training[id],cost=trainingCost(level);
  if(level>=3||state.profile.materials<cost)return state;
  return addEvent({...state,profile:{...state.profile,materials:state.profile.materials-cost,training:{...state.profile.training,[id]:level+1}}},'training_purchased',{id,level:level+1,cost});
}
export function contractProgress(state){
  const contract=CONTRACTS.find(item=>item.id===state.contractId);
  if(!contract)return null;
  const value=contract.id==='rescue'?state.banked:contract.id==='supply'?state.suppliesClaimed:state.burstsUsed;
  return {...contract,value,complete:value>=contract.target};
}
export const BURST_MODS = [
  { id: 'chain', name: '연쇄 폭발', detail: '폭발이 더 넓게 퍼지고 피해가 30 증가합니다.', result: '적 무리를 한 번에 정리', icon: 'return-wave' },
  { id: 'heal', name: '회복 등불', detail: '폭발할 때 체력을 3 회복합니다.', result: '위기에서 다시 버티기', icon: 'heart' },
  { id: 'quick', name: '고속 충전', detail: '폭발 후 충전 35%를 남기고 대시를 즉시 다시 씁니다.', result: '폭발과 대시를 자주 사용', icon: 'boots' }
];
export const TUNING = Object.freeze({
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
  relayWorkMs: 26000,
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
export function hashUnit(seed, namespace = '') {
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

export function createRunPlan(seed, conditionId = null) {
  const condition = RUN_CONDITIONS.find(item => item.id === conditionId)
    || RUN_CONDITIONS[Math.floor(hashUnit(seed, 'condition') * RUN_CONDITIONS.length)];
  return { seed, conditionId: condition.id, patternOrder: [...condition.patternOrder] };
}

export const getFormationTier = carried => carried >= 9 ? 3 : carried >= 6 ? 2 : carried >= 3 ? 1 : 0;
export const getReturnBonus = carried => {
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
    training:Object.fromEntries(TRAINING.map(item=>[item.id,clamp(Math.floor(Number(raw.training?.[item.id])||0),0,3)])),
    selectedContract:CONTRACTS.some(item=>item.id===raw.selectedContract)?raw.selectedContract:null,
    completedContracts:[...new Set(Array.isArray(raw.completedContracts)?raw.completedContracts:[])].filter(id=>CONTRACTS.some(item=>item.id===id)),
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

export function createProfile(now = Date.now()) {
  return normalizeProfile({}, now);
}

export function loadProfile(text, now = Date.now()) {
  try {
    const raw = JSON.parse(text);
    // 이전 저장은 재화와 장비를 유지한 채 v0.6으로 옮긴다.
    return [30, 50, SAVE_SCHEMA_VERSION].includes(Number(raw?.schemaVersion)) ? normalizeProfile(raw, now) : createProfile(now);
  } catch {
    return createProfile(now);
  }
}

export function saveProfile(state, now = Date.now()) {
  return JSON.stringify({ ...normalizeProfile(state.profile, now), lastSeenAt: now });
}

export function createGame(profile = createProfile(), now = Date.now()) {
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
    readyUpgrades:0,
    contractId:null,
    contractReward:0,
    contractAnnounced:false,
    startingMaterials:clean.materials,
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
    lanternCharge: 60,
    burstMs: 0,
    burstOrigin: null,
    burstPower: 0,
    burstMod: null,
    relays: [],
    burstsUsed: 0,
    burstAmbushStarted: false,
    supply: null,
    nextSupplyAt: 18000,
    suppliesClaimed: 0,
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

export function startRun(state, zoneIndex = 0, options = {}) {
  if (!['title', 'outpost', 'gameover', 'complete', 'gear'].includes(state.phase)) return state;
  const fullGuide = typeof options === 'boolean' ? options : options.guide ?? !state.profile.tutorialComplete;
  const prep = state.profile.preparation;
  const maxHp = 12 + state.profile.training.health + (prep === 'bandage' ? 2 : 0);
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
    burstPower:state.profile.training.lantern,
    contractId:state.profile.selectedContract,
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

export function setMove(state, x = 0, y = 0) {
  const length = Math.hypot(x, y) || 1;
  return { ...state, move: { x: clamp(x / length, -1, 1), y: clamp(y / length, -1, 1) } };
}

export const stopMove = state => ({ ...state, move: { x: 0, y: 0 } });

export function activateDash(state) {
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

export function activateBurst(state) {
  if (state.phase !== 'playing' || state.lanternCharge < 100) return state;
  const radius = .32 + state.burstPower * .025 + (state.burstMod === 'chain' ? .1 : 0);
  const affected = enemy => distance(enemy, state.player) < radius;
  // 피해 결과는 기존 처치 처리로 넘겨 보상과 보스 종료가 중복되지 않게 한다.
  const enemies = state.enemies.map(enemy => {
    if (!affected(enemy) || (enemy.type === 'boss' && !state.bossUnlocked)) return enemy;
    const damage=enemy.type==='boss'?65:enemy.captain && enemy.mode==='captain-rest'?100:25;
    return { ...enemy, hp: enemy.hp - damage - state.burstPower * 8 - (state.burstMod === 'chain' ? 30 : 0),
      mode: 'stunned', modeMs: 1200, defeatedBy: 'burst' };
  });
  const extinguished = state.hazards.filter(hazard => distance(hazard, state.player) < radius).length;
  return addEvent({ ...state, enemies, lanternCharge: state.burstMod === 'quick' ? 35 : 0, burstMs: 850,
    dashCooldownMs: state.burstMod === 'quick' ? 0 : state.dashCooldownMs,
    burstOrigin: { x: state.player.x, y: state.player.y }, burstsUsed: state.burstsUsed + 1,
    enemyShots: [], hazards: state.hazards.filter(hazard => distance(hazard, state.player) >= radius),
    player: { ...state.player, hp: Math.min(state.player.maxHp, state.player.hp + (state.burstMod === 'heal' ? 3 : 0)), invulnerableMs: 1200 }
  }, 'lantern_burst', { count: state.enemies.filter(affected).length, extinguished });
}

function updateSupplies(state, dt) {
  if (state.act < 2 || state.act > 3) return state.supply ? { ...state, supply: null } : state;
  if (state.supply) {
    const recovery=state.supply.alternative && distance(state.player,state.supply.alternative)<.07;
    if (distance(state.player, state.supply) < .07 || recovery) {
      const power = !recovery && state.burstPower < 3;
      return addEvent({ ...state, supply: null, suppliesClaimed: state.suppliesClaimed + 1,
        burstPower: Math.min(3, state.burstPower + (recovery?0:1)), lanternCharge: Math.min(100, state.lanternCharge + (recovery?0:35)),
        player: recovery?{ ...state.player, hp: Math.min(state.player.maxHp, state.player.hp + 4),invulnerableMs:1500 }:state.player
      }, 'supply_claimed', { power, recovery });
    }
    const remainingMs = state.supply.remainingMs - dt;
    return { ...state, supply: remainingMs > 0 ? { ...state.supply, remainingMs } : null };
  }
  if (state.runMs < state.nextSupplyAt) return state;
  const right = hashUnit(state.seed, `supply-${state.nextSupplyAt}`) > .5;
  return addEvent({ ...state, nextSupplyAt: state.runMs + 22000,
    supply: { x: right ? .78 : .22, y: .64, remainingMs: 12000,alternative:{x:right?.22:.78,y:.64} }
  }, 'supply_arrived');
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

export function chooseRoute(state, routeId) {
  if (state.phase !== 'route') return state;
  const route = ROUTES.find(item => item.id === routeId);
  if (!route) return state;
  let next = {
    ...state,
    phase: 'playing',
    routeChoice: route.id,
    routeTarget: route.target,
    relays: [{x:.22,y:.34,name:'강둑 초소'}, {x:.78,y:.72,name:'다리 수리',parts:[{x:.18,y:.8},{x:.82,y:.28},{x:.5,y:.6}]}, {x:.5,y:.28,name:'구조 수레',mobile:true}].map((point,index)=>({...point,id:index,progressMs:0,waves:0,complete:false})),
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
  next = spawnEnemy(next, 'dasher', { x:.5,y:.28 }, { captain:true,hp:180,maxHp:180,radius:.052,speed:.026,damage:1 });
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

function offerUpgrade(state, resumePhase = 'playing', reason = 'level') {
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
  return addEvent({ ...state, phase: 'upgrade', upgradeReason:reason, resumePhase, pendingChoices: choices, upgradeOfferIndex: state.upgradeOfferIndex + 1 }, 'upgrade_offered', { choices });
}

export function chooseUpgrade(state, id) {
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
    lastUpgrade:id,
    pendingChoices: []
  }, 'upgrade_chosen', { id });
}

export function upgradeComparison(state,id){
  const level=upgradeLevel(state,id);
  const pairs={twin:[`추가 탄환 ${level}발`,`추가 탄환 ${level+1}발`],pierce:[`관통 ${level}마리`,`관통 ${level+1}마리`],orbit:[`불빛 피해 ${(1.5*level).toFixed(1)}`,`불빛 피해 ${(1.5*(level+1)).toFixed(1)}`],vital:[`최대 체력 ${state.player.maxHp}`,`최대 체력 ${state.player.maxHp+2}`],haste:[`속도 +${level*18}%`,`속도 +${(level+1)*18}%`],magnet:[`구조 범위 ${level}단계`,`구조 범위 ${level+1}단계`],trailguard:['이탈 방어 없음','주민 이탈 1회 방어'],bankshot:['대피 공격 없음','대피 시 주변에 피해 10']};
  return pairs[id]||['',''];
}
export function requestUpgrade(state){
  if(state.phase!=='playing'||state.readyUpgrades<1)return state;
  return offerUpgrade({...state,readyUpgrades:state.readyUpgrades-1,move:{x:0,y:0}});
}

export function chooseTactic(state, id) {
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

export function chooseBurstMod(state, id) {
  if (state.phase !== 'workshop' || !BURST_MODS.some(item => item.id === id)) return state;
  return addEvent(startFamilyAct({ ...state, phase:'playing', burstMod:id, lanternCharge:100,
    move:{x:0,y:0}, player:{...state.player,hp:state.player.maxHp,invulnerableMs:2000} }), 'burst_modified', {id});
}

function updateRelays(state, dt) {
  if (state.act !== 2 || !state.relays?.length) return state;
  const relay = state.relays.find(item => !item.complete);
  if (!relay) return state;
  if (relay.parts?.some(part=>!part.collected)) {
    const parts=relay.parts.map(part=>distance(state.player,part)<.07?{...part,collected:true}:part);
    const changed=parts.some((part,index)=>part.collected!==relay.parts[index].collected);
    return changed?addEvent({...state,relays:state.relays.map(item=>item.id===relay.id?{...item,parts}:item)},'repair_part_collected'):state;
  }
  if (distance(state.player, relay) > .14) return state;
  const progressMs = Math.min(TUNING.relayWorkMs, relay.progressMs + dt);
  let next = state;
  const wave = progressMs >= 20000 ? 3 : progressMs >= 12000 ? 2 : progressMs >= 2000 ? 1 : 0;
  if (wave > relay.waves) {
    // 거점마다 다른 적 조합이 접근한다. 작업을 피해서 나가도 이미 확보한 진행은 보존한다.
    const types = [['chaser','chaser','dasher'],['chaser','spitter','chaser'],['dasher','chaser','spitter']][relay.id];
    for (const [index,type] of types.entries()) next = spawnEnemy(next,type,{x:index%2?.98:.02,y:.25+index*.25},{relayId:relay.id});
    next = addEvent(next,'relay_wave',{name:relay.name,wave});
  }
  const complete = progressMs >= TUNING.relayWorkMs && !next.enemies.some(enemy => enemy.relayId === relay.id);
  const position=relay.mobile?{x:.5+Math.sin(progressMs/4500)*.22,y:.28+progressMs/TUNING.relayWorkMs*.33}:{};
  next = {...next,relays:next.relays.map(item => item.id===relay.id ? {...item,...position,progressMs,waves:wave,complete}:item)};
  if (!complete) return next;
  next = addEvent({...next,lanternCharge:100,player:{...next.player,hp:Math.min(next.player.maxHp,next.player.hp+2)}},'relay_completed',{name:relay.name});
  return offerUpgrade(next,'playing','mission');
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
  // 체력이 0이어도 처치 보상을 처리하고 목록에서 제거될 때까지 막 전환을 기다린다.
  if(state.act===2 && state.enemies.some(enemy=>enemy.captain))return state;
  if(state.act===2 && state.relays?.some(relay=>!relay.complete))return state;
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
    next = {...next,phase:'workshop',move:{x:0,y:0},enemies:[],enemyShots:[],hazards:[],supply:null};
    resumePhase = 'workshop';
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

    if (enemy.type !== 'boss' && enemy.mode === 'stunned' && enemy.modeMs > 0) {
      speed=0;
    } else if(enemy.captain){
      if(enemy.mode==='captain-windup'){
        speed=0;
        if(enemy.modeMs<=0){enemy.mode='captain-charge';enemy.modeMs=520;}
      }else if(enemy.mode==='captain-charge'){
        dx=enemy.targetX;dy=enemy.targetY;length=Math.hypot(dx,dy)||1;speed=.38;
        if(enemy.modeMs<=0){enemy.mode='captain-rest';enemy.modeMs=1100;}
      }else if(enemy.mode==='captain-rest' && enemy.modeMs>0){speed=0;}
      else if(enemy.attackMs<=0){
        enemy.mode='captain-windup';enemy.modeMs=1000;enemy.attackMs=3800;
        enemy.targetX=dx/length;enemy.targetY=dy/length;speed=0;
      }
    } else if (enemy.type === 'dasher' && enemy.mode === 'pattern-windup') {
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
  if(state.phase!=='playing')return state;
  const bonus=contractProgress(state)?.complete?5:0;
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
    materials: state.profile.materials + (first ? 9 : 3) + bonus,
    completedContracts:bonus?[...new Set([...state.profile.completedContracts,state.contractId])]:state.profile.completedContracts,
    runsCompleted: state.profile.runsCompleted + 1,
    conditionRecords: { ...state.profile.conditionRecords, [state.conditionId]: conditionRecord }
  };
  return addEvent({
    ...state,
    contractReward:bonus,
    earnedMaterials:profile.materials-state.startingMaterials,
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
    next = { ...next, kills: next.kills + 1, combo, comboMs: 2600, score, drops,
      lanternCharge: Math.min(100, next.lanternCharge + (enemy.defeatedBy === 'burst' ? 0 : 14)) };
    if(enemy.captain)next=addEvent({...next,lanternCharge:100,burstPower:Math.min(3,next.burstPower+1)},'captain_defeated');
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
  // 후반에는 경험치를 버리지 않고 선택권을 보관한다. 위험 중 강제로 창을 열지 않는다.
  if (state.act >= 3) {
    let next={...collected,xp:collected.xp+gained};
    while(next.xp>=next.nextXp){next={...next,xp:next.xp-next.nextXp,nextXp:Math.ceil(next.nextXp*1.55),level:next.level+1,readyUpgrades:next.readyUpgrades+1};next=addEvent(next,'upgrade_ready');}
    return next;
  }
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
  let next = { ...state, signals, carried, lanternCharge: Math.min(100, state.lanternCharge + joined.length * 12) };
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

export function stepGame(state, rawDt) {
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
    burstMs: Math.max(0, state.burstMs - dt),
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
  next = updateSupplies(next, dt);
  if(!next.contractAnnounced&&contractProgress(next)?.complete)next=addEvent({...next,contractAnnounced:true},'contract_completed');
  next = updateRelays(next, dt);
  if (next.phase !== 'playing') return next;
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
  if(next.act===1 && next.lanternCharge>=100 && !next.burstAmbushStarted){
    next={...next,burstAmbushStarted:true};
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4;
      next=spawnEnemy(next,'chaser',{x:clamp(next.player.x+Math.cos(angle)*.19,.05,.95),y:clamp(next.player.y+Math.sin(angle)*.16,.09,.93)},{speed:.018});
    }
    next=addEvent(next,'burst_ambush');
  }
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

export function chooseGear(state, id) {
  const cost = 6;
  if (state.phase !== 'gear' || !GEARS.some(item => item.id === id) || state.profile.materials < cost) return state;
  return addEvent({
    ...state,
    phase: 'complete',
    profile: { ...state.profile, gear: id, materials: state.profile.materials - cost }
  }, 'gear_chosen', { id, cost });
}

export function choosePreparation(state, id) {
  const cost = 3;
  if (state.phase !== 'outpost' || !PREPARATIONS.some(item => item.id === id) || state.profile.materials < cost) return state;
  return {
    ...state,
    profile: { ...state.profile, preparation: id, materials: state.profile.materials - cost }
  };
}

export function enterOutpost(state) {
  return { ...state, phase: 'outpost', move: { x: 0, y: 0 } };
}

export function getObjective(state) {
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
    const captain=state.enemies.find(enemy=>enemy.captain && enemy.hp>0);
    if(captain)return{title:`길목 대장 ${Math.ceil(captain.hp/captain.maxHp*100)}%`,detail:`주민 ${state.carried}/${remaining} · 대장 처치와 초소 3곳 확보`,why:'',tutorial:state.guideMode==='full'?{line:state.lanternCharge>=100?'돌진이 끝나고 쉴 때 폭발을 쓰면 큰 피해를 줘요!':'주황 경고선을 옆으로 피하세요. 적을 쓰러뜨리면 등불이 충전돼요.'}:null};
    const relay = state.relays?.find(item=>!item.complete);
    if(relay){
      const missingParts=relay.parts?.filter(part=>!part.collected).length||0;
      return {title:`구조 작전 ${state.relays.filter(item=>item.complete).length}/3`,detail:missingParts?`다리 수리 · 자재 ${3-missingParts}/3`:`${relay.name} · ${Math.floor(relay.progressMs/TUNING.relayWorkMs*100)}%`,why:'',tutorial:{line:missingParts?'파란 자재 상자 3개를 모아 다리로 가져오세요.':relay.progressMs>=TUNING.relayWorkMs?'습격한 적을 모두 물리치세요.':relay.mobile?'움직이는 수레 곁에서 호위하세요. 떨어지면 수레가 기다려요.':'노란 원 안에서 수리하세요. 위험하면 나와도 진행은 유지돼요.'}};
    }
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

export function getSnapshot(state) {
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
