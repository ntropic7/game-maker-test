import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, createProfile, loadProfile, startRun, setMove, activateDash, activateBurst,
  stepGame, chooseRoute, chooseTactic, chooseUpgrade, chooseGear, chooseBurstMod, getObjective,
  getFormationTier, getReturnBonus, createRunPlan, hashUnit,
  ROUTES, STAGE1_ACTS, ZONES, RUN_CONDITIONS, CONVOY_TACTICS, THREAT_PATTERNS, UPGRADES, TUNING
} from '../src/game.js';

const advance = (state, ms) => {
  let next = state;
  for (let passed = 0; passed < ms && next.phase === 'playing'; passed += 50) next = stepGame(next, 50);
  return next;
};
const collectAt = (state, signal) => stepGame({ ...state, player: { ...state.player, x: signal.x, y: signal.y } }, 20);

test('폭발은 충전을 소비하고 근처 적·불길·적탄만 정리하며 보스 방어막을 보존한다', () => {
  let state=startRun(createGame(createProfile(0),0),0);
  const foe=(id,type,x,y)=>({id,type,x,y,hp:100,maxHp:100,speed:0,radius:.025,damage:1,age:0,attackMs:9999,mode:'chase',modeMs:0});
  state={...state,lanternCharge:100,player:{...state.player,x:.5,y:.6},
    enemies:[foe('near','chaser',.6,.6),foe('far','chaser',.95,.1),foe('boss','boss',.5,.5)],
    hazards:[{x:.5,y:.6},{x:.95,y:.1}],enemyShots:[{x:.5,y:.5}]};
  const burst=activateBurst(state);
  assert.equal(burst.lanternCharge,0);assert.equal(burst.enemies[0].hp,75);
  assert.equal(burst.enemies[1].hp,100);assert.equal(burst.enemies[2].hp,100);
  assert.equal(burst.hazards.length,1);assert.equal(burst.enemyShots.length,0);
  assert.equal(activateBurst(burst).burstsUsed,1);
  const unlocked=activateBurst({...state,bossUnlocked:true});assert.equal(unlocked.enemies[2].hp,35);
});

test('보급은 회복과 강화 중 하나만 획득하며 만료된 상자는 보상을 주지 않는다',()=>{
  let state=startRun(createGame(createProfile(0),0),0);
  state={...state,act:2,nextSupplyAt:0,signals:[],player:{...state.player,hp:4}};
  state=stepGame(state,20);assert.ok(state.supply);assert.equal(state.burstPower,0);
  const expired=stepGame({...state,supply:{...state.supply,remainingMs:10}},20);assert.equal(expired.supply,null);
  const recovery=stepGame({...state,player:{...state.player,...state.supply.alternative}},20);
  assert.equal(recovery.supply,null);assert.equal(recovery.player.hp,8);assert.equal(recovery.burstPower,0);assert.equal(recovery.lanternCharge,60);
  state=stepGame({...state,player:{...state.player,x:state.supply.x,y:state.supply.y}},20);
  assert.equal(state.supply,null);assert.equal(state.burstPower,1);assert.equal(state.player.hp,4);assert.equal(state.lanternCharge,95);
});

test('강화된 폭발은 기존 범위 밖 적을 맞히고 대장의 휴식 중에는 큰 피해를 준다',()=>{
  const base=startRun(createGame(createProfile(0),0),0);
  const enemy={id:'target',type:'dasher',x:.84,y:.6,hp:180,maxHp:180,mode:'chase'};
  const state={...base,lanternCharge:100,player:{...base.player,x:.5,y:.6},enemies:[enemy]};
  assert.equal(activateBurst(state).enemies[0].hp,180);
  assert.equal(activateBurst({...state,burstPower:1}).enemies[0].hp,147);
  const captain={...enemy,x:.6,captain:true,mode:'captain-rest'};
  assert.equal(activateBurst({...state,enemies:[captain]}).enemies[0].hp,80);
  assert.equal(activateBurst({...state,enemies:[{...captain,mode:'captain-windup'}]}).enemies[0].hp,155);
});
const choosePending = state => state.phase === 'upgrade' ? chooseUpgrade(state, state.pendingChoices[0]) : state;

function reachRoute(profile = createProfile(0), guide = true, tacticId = 'compact', options = {}) {
  let state = startRun(createGame(profile, 0), 0, { guide, ...options });
  for (const signal of [...state.signals]) state = collectAt(state, signal);
  state = stepGame({ ...state, player: { ...state.player, x: 0.5, y: 0.52 } }, 20);
  state = choosePending(state);
  state = chooseTactic(state, tacticId);
  return state;
}

function finishRoute(state) {
  for (const signal of [...state.signals]) state = collectAt(state, signal);
  // 이 헬퍼는 귀환 이후 막 전환을 검사한다. 대장 전투 자체는 별도 테스트에서 검사한다.
  state={...state,relays:state.relays.map(relay=>({...relay,complete:true})),enemies:state.enemies.filter(enemy=>!enemy.captain)};
  state = stepGame({ ...state, player: { ...state.player, x: 0.5, y: 0.52 } }, 20);
  state=choosePending(state);
  return chooseBurstMod(state,'chain');
}

test('길목 대장이 살아 있으면 귀환할 수 없고 처치하면 길과 폭발 강화가 열린다',()=>{
  let state=chooseRoute(reachRoute(),'safe');
  for(const signal of [...state.signals])state=collectAt(state,signal);
  state=stepGame({...state,player:{...state.player,x:.5,y:.52}},20);
  assert.equal(state.act,2);assert.ok(state.carried>0);assert.match(getObjective(state).title,/길목 대장/);
  state=stepGame({...state,enemies:state.enemies.map(enemy=>enemy.captain?{...enemy,hp:0}:enemy)},20);
  assert.ok(state.events.some(event=>event.type==='captain_defeated'));assert.equal(state.lanternCharge,100);
  state=stepGame({...state,relays:state.relays.map(relay=>({...relay,complete:true}))},20);
  state=chooseBurstMod(choosePending(state),'chain');assert.equal(state.act,3);
});

function finishFamily(state) {
  for (const site of [...state.rescueSites]) {
    state = { ...state, player: { ...state.player, x: site.x, y: site.y } };
    state = advance(state, 2700);
  }
  state = stepGame({ ...state, player: { ...state.player, x: 0.5, y: 0.52 } }, 20);
  return choosePending(state);
}

function breakBossShield(state) {
  let next = { ...state, player: { ...state.player, invulnerableMs: 30000 } };
  for (const site of [...next.rescueSites]) {
    next = { ...next, player: { ...next.player, x: site.x, y: site.y } };
    next = advance(next, 2700);
  }
  return next;
}

test('Stage 1은 4막·6분 상한·명시적 구조 목표를 가진다', () => {
  const state = createGame(createProfile(0), 0);
  assert.equal(STAGE1_ACTS.length, 4);
  assert.equal(ZONES[0].durationMs, 360000);
  assert.equal(ZONES[0].rescueGoal, 12);
  assert.match(getObjective(state).title, /누리.*구출/);
});

test('첫 출동은 전체 안내, 완료한 프로필 재출동은 간단 안내이며 전체 안내를 다시 선택할 수 있다', () => {
  const fresh = startRun(createGame(createProfile(0), 0), 0);
  assert.equal(fresh.guideMode, 'full');
  assert.ok(getObjective(fresh).tutorial);
  const returningProfile = { ...createProfile(0), tutorialComplete: true };
  const compact = startRun(createGame(returningProfile, 0), 0);
  assert.equal(compact.guideMode, 'compact');
  assert.equal(getObjective(compact).tutorial, null);
  const replay = startRun(createGame(returningProfile, 0), 0, { guide: true });
  assert.equal(replay.guideMode, 'full');
  assert.ok(getObjective(replay).tutorial);
});

test('첫 3명을 피난 등대에 데려오면 성장 선택과 호송 방식 뒤 경로 선택으로 이어진다', () => {
  let state = startRun(createGame(createProfile(0), 0), 0, { guide: true });
  for (const signal of [...state.signals]) state = collectAt(state, signal);
  assert.equal(state.carried, 3);
  assert.equal(state.guideStep, 2);
  state = stepGame({ ...state, player: { ...state.player, x: 0.5, y: 0.52 } }, 20);
  assert.equal(state.banked, 3);
  assert.equal(state.phase, 'upgrade');
  state = chooseUpgrade(state, state.pendingChoices[0]);
  assert.equal(state.phase, 'tactic');
  state = chooseTactic(state, 'compact');
  assert.equal(state.phase, 'route');
  assert.equal(state.act, 2);
  assert.equal(state.profile.tutorialComplete, true);
});

test('두 경로는 모두 도달 가능하고 보상·위험·밝아지는 길이 실제로 다르다', () => {
  const routeState = reachRoute();
  const safe = chooseRoute(routeState, 'safe');
  const bold = chooseRoute(routeState, 'bold');
  assert.equal(ROUTES.length, 2);
  assert.equal(safe.signals.length, 4);
  assert.equal(bold.signals.length, 6);
  assert.equal(safe.enemies.filter(enemy => enemy.type === 'cutter').length, 1);
  assert.equal(bold.enemies.filter(enemy => enemy.type === 'cutter').length, 2);
  assert.equal(safe.world.leftLit, true);
  assert.equal(bold.world.rightLit, true);
  assert.equal(bold.profile.materials, routeState.profile.materials + 2);
  assert.ok(bold.hazards.length > safe.hazards.length);
});

test('경로 구조를 마치고 귀환하면 대문이 열리고 서로 다른 두 가족 구조 지점이 생긴다', () => {
  let state = chooseRoute(reachRoute(), 'safe');
  state = finishRoute(state);
  assert.equal(state.act, 3);
  assert.equal(state.world.gateOpen, true);
  assert.equal(state.rescueSites.length, 2);
  assert.deepEqual(state.rescueSites.map(site => site.count), [2, 3]);
  assert.match(getObjective(state).title, /구조 지점 0\/2/);
});

test('3막에서 먼저 구조한 지점은 안전 또는 속도 준비로 실제 상태를 바꾼다', () => {
  let safety = finishRoute(chooseRoute(reachRoute(), 'safe'));
  safety = {
    ...safety,
    player: { ...safety.player, x: safety.rescueSites[0].x, y: safety.rescueSites[0].y, hp: 2, maxHp: 8 },
    hazards: [
      { x: 0.2, y: 0.5, radius: 0.05, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' },
      { x: 0.8, y: 0.5, radius: 0.05, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' }
    ]
  };
  safety = advance(safety, 2700);
  assert.equal(safety.familyFirst, 'family-a');
  assert.equal(safety.shieldReady, true);
  assert.equal(safety.player.hp, 5);
  assert.deepEqual(safety.hazards.map(hazard => hazard.x), [0.8]);

  let speed = finishRoute(chooseRoute(reachRoute(), 'safe'));
  const materials = speed.profile.materials;
  speed = { ...speed, spawnMs:-10000, player: { ...speed.player, x: speed.rescueSites[1].x, y: speed.rescueSites[1].y } };
  speed = advance(speed, 2700);
  assert.equal(speed.familyFirst, 'family-b');
  assert.ok(speed.upgrades.includes('haste'));
  assert.equal(speed.profile.materials, materials + 2);
  assert.equal(speed.enemies.filter(enemy => enemy.type === 'spitter').length, 2);
});

test('가족 곁에서 기다린 뒤 안전 귀환해야 보스가 열리고 보스 목표가 안내를 덮어쓰지 않는다', () => {
  let state = chooseRoute(reachRoute(), 'safe');
  state = finishRoute(state);
  state = finishFamily(state);
  assert.equal(state.act, 4);
  assert.equal(state.bossSpawned, true);
  assert.ok(state.enemies.some(enemy => enemy.type === 'boss'));
  assert.equal(state.world.familySafe, true);
  assert.match(getObjective(state).title, /불꽃 기둥/);
  state = breakBossShield(state);
  assert.equal(state.bossUnlocked, true);
  assert.match(getObjective(state).title, /잿불 장수풍뎅이/);
  assert.doesNotMatch(getObjective(state).title, /훈련/);
});

test('대열 인원 3·6·9명은 공격 위험뿐 아니라 귀환 보상을 단계적으로 높인다', () => {
  assert.deepEqual([2, 3, 6, 9].map(getFormationTier), [0, 1, 2, 3]);
  assert.deepEqual(getReturnBonus(3), { tier: 1, xp: 1, materials: 1 });
  assert.deepEqual(getReturnBonus(6), { tier: 2, xp: 2, materials: 2 });
  assert.deepEqual(getReturnBonus(9), { tier: 3, xp: 4, materials: 4 });
});

test('꼬리 사냥꾼은 플레이어보다 대열 맨 뒤를 추적하고 일반 적은 대열을 자르지 않는다', () => {
  const base = startRun(createGame(createProfile(0), 0), 0);
  const common = {
    ...base,
    act: 2,
    player: { ...base.player, x: 0.8, y: 0.8 },
    carried: 4,
    trail: [{ x: 0.72, y: 0.72 }, { x: 0.64, y: 0.64 }, { x: 0.56, y: 0.56 }, { x: 0.48, y: 0.48 }],
    history: Array.from({ length: 30 }, (_, index) => ({ x: 0.8 - index * 0.008, y: 0.8 - index * 0.008 }))
  };
  const stats = { x: 0.584, y: 0.584, hp: 9, maxHp: 9, speed: 0, radius: 0.03, damage: 1, age: 0, attackMs: 9999, phase: 0, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0 };
  let normal = stepGame({ ...common, enemies: [{ id: 'normal', type: 'chaser', ...stats }] }, 20);
  assert.equal(normal.carried, 4);
  let cutter = stepGame({ ...common, enemies: [{ id: 'cutter', type: 'cutter', ...stats }] }, 20);
  assert.equal(cutter.carried, 2);
  assert.equal(cutter.signals.filter(signal => signal.role === '이탈 주민').length, 2);
  assert.ok(cutter.events.some(event => event.type === 'trail_cut'));
});

test('등불 돌파는 재사용 대기시간·무적·관통 피해를 실제 적용한다', () => {
  let state = startRun(createGame(createProfile(0), 0), 0);
  state = setMove(state, 1, 0);
  state = {
    ...state,
    enemies: [{ id: 'cutter', type: 'cutter', x: 0.54, y: 0.72, hp: 12, maxHp: 12, speed: 0, radius: 0.03, damage: 1, age: 0, attackMs: 9999, phase: 0, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0 }]
  };
  state = stepGame(activateDash(state), 50);
  assert.ok(state.dashCooldownMs > 0);
  assert.ok(state.player.invulnerableMs > 0);
  assert.ok(state.enemies[0].hp <= 4);
  assert.ok(state.events.some(event => event.type === 'dash_hit'));
});

test('주민을 데리고 대시하면 빛줄기 전체가 적을 공격하고 직업 효과가 반복 발동한다', () => {
  let state = startRun(createGame(createProfile(0), 0), 0);
  const enemy = (id, x) => ({ id, type: 'chaser', x, y: .72, hp: 7, maxHp: 7, speed: 0, radius: .025, damage: 0, age: 0, attackMs: 9999, phase: 0, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0 });
  state = {
    ...state,
    act: 2,
    carried: 3,
    residentEffects: ['medic', 'mechanic', 'scout'],
    player: { ...state.player, x: .5, y: .72, hp: 8 },
    history: Array.from({ length: 50 }, (_, index) => ({ x: .5 - index * .01, y: .72 })),
    enemies: [enemy('line-a', .42), enemy('line-b', .34), enemy('line-c', .26)]
  };
  state = stepGame(activateDash(state), 20);
  assert.equal(state.enemies.length, 0);
  assert.equal(state.trailStrikeCount, 3);
  assert.ok(state.dashCooldownMs < TUNING.dashCooldownMs - 1500);
  assert.equal(state.player.hp, 9);
  assert.ok(state.events.some(event => event.type === 'trail_combo' && event.count === 3));
});

test('빛줄기 잔광은 대시가 끝난 뒤 새 적에게 피해를 주지 않는다', () => {
  let state = startRun(createGame(createProfile(0), 0), 0);
  state = {
    ...state,
    act: 2,
    carried: 2,
    player: { ...state.player, x: .5, y: .72 },
    history: Array.from({ length: 40 }, (_, index) => ({ x: .5 - index * .01, y: .72 }))
  };
  state = stepGame(activateDash(state), 20);
  const target = { id: 'late', type: 'chaser', x: .42, y: .72, hp: 7, maxHp: 7, speed: 0, radius: .025, damage: 0, age: 0, attackMs: 9999, phase: 0, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0 };
  state = stepGame({ ...state, dashMs: 0, trailStrikeMs: 200, trailStrikeHits: [], enemies: [target] }, 20);
  assert.equal(state.enemies[0].hp, 7);
  assert.equal(state.trailStrikeCount, 0);
});

test('첫 주민 두 명을 구하면 빛줄기를 시험할 첫 습격이 시작된다', () => {
  let state = startRun(createGame(createProfile(0), 0), 0);
  state = collectAt(state, state.signals[0]);
  state = collectAt(state, state.signals[0]);
  assert.equal(state.firstAmbushStarted, true);
  assert.equal(state.enemies.length, 3);
  assert.match(getObjective(state).title, /첫 습격/);
  assert.ok(state.events.some(event => event.type === 'training_ambush_started'));
  state = stepGame(activateDash(state), 20);
  assert.equal(state.enemies.length, 8);
  assert.equal(state.trailStrikeCount, 3);
  assert.equal(state.lanternCharge,100);
  state=stepGame(activateBurst(state),20);
  assert.equal(state.enemies.length,0);
  assert.equal(state.burstsUsed,1);
});

test('적을 쓰러뜨리면 콤보와 점수가 오르고 빛 조각을 주워 성장한다', () => {
  let state = startRun(createGame(createProfile(0), 0), 0);
  state = {
    ...state,
    act: 2,
    enemies: [{ id: 'drop-target', type: 'chaser', x: .72, y: .72, hp: 1, maxHp: 5, speed: 0, radius: .025, damage: 0, age: 0, attackMs: 9999, phase: 0, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0 }],
    projectiles: [{ x: .72, y: .72, vx: 0, vy: 0, age: 0, damage: 2, pierce: 0 }]
  };
  state = stepGame(state, 20);
  assert.equal(state.combo, 1);
  assert.ok(state.score >= 100);
  assert.equal(state.drops.length, 1);
  assert.ok(state.events.some(event => event.type === 'enemy_defeated' && event.enemyType === 'chaser'));
  const xp = state.xp;
  state = stepGame({ ...state, player: { ...state.player, x: state.drops[0].x, y: state.drops[0].y } }, 20);
  assert.ok(state.xp > xp || state.level > 1);
  assert.ok(state.events.some(event => event.type === 'light_collected'));
});

test('보스는 빨간 돌진 경고 뒤 체력 절반에서 분홍 후미 공격을 연다', () => {
  let state = chooseRoute(reachRoute(), 'safe');
  state = finishFamily(finishRoute(state));
  state = breakBossShield(state);
  let boss = state.enemies.find(enemy => enemy.type === 'boss');
  state = stepGame({ ...state, enemies: state.enemies.map(enemy => enemy.type === 'boss' ? { ...enemy, mode: 'recover', modeMs: 0 } : enemy) }, 20);
  assert.ok(state.events.some(event => event.type === 'boss_charge_warned'));
  boss = state.enemies.find(enemy => enemy.type === 'boss');
  state = stepGame({ ...state, carried: 3, history: Array.from({ length: 30 }, () => ({ x: 0.7, y: 0.7 })), enemies: state.enemies.map(enemy => enemy.id === boss.id ? { ...enemy, hp: 100, mode: 'recover', modeMs: 0 } : enemy) }, 20);
  assert.equal(state.bossEnraged, true);
  state = stepGame({ ...state, enemies: state.enemies.map(enemy => enemy.type === 'boss' ? { ...enemy, mode: 'recover', modeMs: 0 } : enemy) }, 20);
  assert.ok(state.events.some(event => event.type === 'boss_rake_warned'));
});

test('보스 격파는 누리 구조와 장비 선택으로 끝나며 장비 그림 선택은 다음 상태에 저장된다', () => {
  let state = chooseRoute(reachRoute(), 'safe');
  state = finishFamily(finishRoute(state));
  const boss = state.enemies.find(enemy => enemy.type === 'boss');
  state = stepGame({
    ...state,
    bossUnlocked: true,
    rescueSites: state.rescueSites.map(site => ({ ...site, complete: true })),
    enemies: state.enemies.map(enemy => enemy.id === boss.id ? { ...enemy, hp: 1 } : enemy),
    projectiles: [{ x: boss.x, y: boss.y, vx: 0, vy: 0, age: 0, damage: 5, pierce: 0 }]
  }, 20);
  assert.equal(state.phase, 'gear');
  assert.ok(state.profile.rescued.includes('누리'));
  const materials = state.profile.materials;
  state = chooseGear(state, 'pike');
  assert.equal(state.phase, 'complete');
  assert.equal(state.profile.gear, 'pike');
  assert.equal(state.profile.materials, materials - 6);
});

test('무입력은 어떤 막도 자동으로 넘기거나 스테이지를 완료하지 못한다', () => {
  let state = startRun(createGame(createProfile(0), 0), 0);
  state = advance(state, 120000);
  assert.equal(state.act, 1);
  assert.equal(state.banked, 0);
  assert.equal(state.bossSpawned, false);
  assert.notEqual(state.phase, 'gear');
});

test('손상되거나 이전 스키마 저장은 안전하게 새 프로필로 복구된다', () => {
  assert.equal(loadProfile('{broken').zoneUnlocked, 1);
  assert.equal(loadProfile(JSON.stringify({ schemaVersion: 20, zoneUnlocked: 2 })).zoneUnlocked, 1);
  const migrated = loadProfile(JSON.stringify({ schemaVersion: 30, materials: 17, gear: 'pike', tutorialComplete: true }));
  assert.equal(migrated.materials, 17);
  assert.equal(migrated.gear, 'pike');
  assert.equal(migrated.pendingMigrationNotice, true);
});

test('출동 시드와 밤의 상황은 재현 가능하고 세 상황의 습격 순서가 서로 다르다', () => {
  assert.equal(hashUnit(73129, 'condition'), hashUnit(73129, 'condition'));
  for (const condition of RUN_CONDITIONS) {
    const plan = createRunPlan(73129, condition.id);
    assert.equal(plan.conditionId, condition.id);
    assert.deepEqual(plan.patternOrder, condition.patternOrder);
  }
  assert.equal(new Set(RUN_CONDITIONS.map(item => item.patternOrder.join(','))).size, 3);
  assert.equal(THREAT_PATTERNS.length, 3);
  const previews = [0, 1, 2].map(runsStarted => createGame({ ...createProfile(0), runsStarted }, 0).conditionId);
  assert.deepEqual(previews, RUN_CONDITIONS.map(item => item.id));
});

test('성장 선택지는 공격·호송·기동 한 장씩 제시되어 운으로 대응 수단이 사라지지 않는다', () => {
  let state = startRun(createGame(createProfile(0), 0), 0, { guide: true, seed: 8181 });
  for (const signal of [...state.signals]) state = collectAt(state, signal);
  state = stepGame({ ...state, player: { ...state.player, x: 0.5, y: 0.52 } }, 20);
  assert.equal(state.phase, 'upgrade');
  const categories = state.pendingChoices.map(id => UPGRADES.find(item => item.id === id)?.category).sort();
  assert.deepEqual(categories, ['attack', 'escort', 'mobility']);
});

test('세 호송 방식은 후미 길이·공격 속도·귀환 범위를 실제로 바꾼다', () => {
  assert.equal(CONVOY_TACTICS.length, 3);
  const history = Array.from({ length: 100 }, (_, index) => ({ x: 0.5, y: 0.72 + index * 0.001 }));
  const base = { ...startRun(createGame(createProfile(0), 0), 0), act: 2, carried: 4, history, signals: [], player: { x: 0.5, y: 0.72, hp: 12, maxHp: 12, invulnerableMs: 9999 } };
  const compact = stepGame({ ...base, tacticId: 'compact' }, 20);
  const assault = stepGame({ ...base, tacticId: 'assault' }, 20);
  assert.ok(compact.trail.at(-1).y < assault.trail.at(-1).y);

  const enemy = { id: 'target', type: 'chaser', x: 0.5, y: 0.2, hp: 50, maxHp: 50, speed: 0, radius: 0.025, damage: 0, age: 0, attackMs: 9999, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0, phase: 0 };
  const fast = stepGame({ ...base, tacticId: 'assault', enemies: [enemy], shotMs: 360 }, 20);
  const slow = stepGame({ ...base, tacticId: 'compact', enemies: [enemy], shotMs: 360 }, 20);
  assert.ok(fast.projectiles.length > slow.projectiles.length);

  const outsideNormal = { ...base, tacticId: 'beacon', carried: 1, trail: [{ x: 0.5, y: 0.6 }], banked: 0, player: { ...base.player, x: 0.5, y: 0.642 } };
  const beacon = stepGame(outsideNormal, 20);
  assert.equal(beacon.banked, 1);
  assert.equal(beacon.shieldReady, true);
});

test('정찰 담당은 습격을 더 일찍 알리고 밤의 상황은 같은 습격 결과를 바꾼다', () => {
  const base = { ...startRun(createGame(createProfile(0), 0), 0), act: 2, routeChoice: 'safe', signals: [], nextPatternAt: 0, patternIndex: 0, player: { x: 0.5, y: 0.72, hp: 12, maxHp: 12, invulnerableMs: 99999 } };
  const warned = stepGame({ ...base, conditionId: 'crosswind', patternOrder: ['charge-lane'], patternWarningBonusMs: 450 }, 20);
  assert.equal(warned.activePattern.totalMs, 1950);
  const fireReleased = advance({ ...warned, conditionId: 'spreading-fire' }, 2200);
  const ambushReleased = advance({ ...warned, conditionId: 'ambush-night' }, 2200);
  assert.ok(fireReleased.hazards.some(item => item.liveMs === 12000));
  assert.ok(ambushReleased.enemies.some(item => item.type === 'chaser'));
  assert.ok(fireReleased.patternHistory.includes('charge-lane'));
});
