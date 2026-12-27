// 보스 잿불 장수풍뎅이: 뿔 돌진(빨간 띠 1.2초 예고)을 돌등에 박게 하면 기절해 큰 피해를 받는다.
// 몰라도 빛탄과 등대 폭발만으로 이길 수 있다. 격파하면 누리가 줄 맨 앞에 서고, 등대에 데려가면 새벽이 온다.
import { BOSS, NURI_LINES, ENRAGE, BOSS_SPECIAL, IMUGI } from './config.js';
import { itemChar } from './items.js';
import { clamp, dist2, distToSegment } from './math.js';
import { emit, makeVillager, newId } from './run.js';
import { dropFrom, say } from './line.js';
import { hurtPlayer } from './player.js';
import { killEnemy } from './damage.js';
import { addHazard, spawnEnemy } from './enemies.js';
import { deepScale, stepInfo } from './difficulty.js';
import { dropBossSeal } from './loot.js';
import { gainEmber } from './emberState.js';
import { isLeaping, leapStart, leapStep, leapWait } from './bossLeap.js';
import { dropFire } from './stepBoss.js';
import { bossStride, specialCancel, specialEnd, specialStep, specialTry, specialWait } from './bossSpecial.js';
import { spawnMidboss } from './midboss.js';
import { imugiFields, imugiStep, imugiUnder } from './imugi.js';
import { bmSet, clearMoves } from './bossMoves.js';

export function spawnBoss(state) {
  const TIMELINE = state.night.timeline;
  const lighthouse = state.lighthouse;
  // v0.20 깊은 밤: 보스 체력 ×1.3(difficulty.js, Core-N)
  const type = state.night.boss;
  const sea = type === 'imugi';
  const hp = (sea ? IMUGI.hp : BOSS.hp * BOSS.stepHp[stepInfo(state).n - 1]) * (state.firstNight ? TIMELINE.firstNightBossHp : TIMELINE.laterNightBossHp) * deepScale(state, 'bossHp');
  state.boss = {
    id: newId(state),
    type,
    home: { x: lighthouse.x, y: lighthouse.y }, // 무대 중심(이 밤의 등대)
    kind: 'boss',
    look: stepInfo(state).n, // 몸 빛깔 · 이름의 단계(v0.33)
    x: lighthouse.x,
    y: lighthouse.y - BOSS.arenaRadius - 120,
    radius: BOSS.radius,
    hp,
    maxHp: hp,
    state: 'enter',
    timer: BOSS.enterTime,
    chargeTimer: 3.5,
    ashTimer: 6,
    dirX: 0,
    dirY: 1,
    phase2: false,
    chargesLeft: 0,
    flash: 0,
    stagger: 0,
    damageTaken: 0,
    hitPlayer: false,
    hitLine: false,
    facing: 1,
    ...(sea ? imugiFields() : null),
  };
  const d = BOSS.lanternDistance;
  state.stones = sea ? [] : [[0, -d], [d, 0], [0, d], [-d, 0]].map(([dx, dy]) => ({ x: lighthouse.x + dx, y: lighthouse.y + dy, r: 20, hits: 0, broken: false, crack: 0 }));
  state.director.cagedTimer = 12;
  state.stats.bossAt = state.t;
  emit(state, 'bossArrive', { x: state.boss.x, y: state.boss.y });
  say(state, 'nuri', NURI_LINES.call[itemChar(state)] || NURI_LINES.call.pio, 2.2);
  // v0.19 QA: 다올은 보스를 감아야 크게 깎인다(감지 않으면 보스전이 끝나지 않는 판이 있었다). 프로필당 한 번 알려 준다.
}

function arenaClamp(boss) {
  const lighthouse = boss.home;
  const dx = boss.x - lighthouse.x;
  const dy = boss.y - lighthouse.y;
  const distance = Math.hypot(dx, dy);
  const limit = BOSS.arenaRadius + 40;
  if (distance > limit) {
    boss.x = lighthouse.x + (dx / distance) * limit;
    boss.y = lighthouse.y + (dy / distance) * limit;
    return true;
  }
  return false;
}

// 등대 중심 원(무대) 경계까지 남은 거리: |p + t·d − c| = R 의 양의 해
function arenaExit(boss) {
  const lighthouse = boss.home;
  const limit = BOSS.arenaRadius + 40;
  const px = boss.x - lighthouse.x;
  const py = boss.y - lighthouse.y;
  const b = px * boss.dirX + py * boss.dirY;
  const c = px * px + py * py - limit * limit;
  const disc = b * b - c;
  if (disc < 0) return 0;
  return Math.max(0, -b + Math.sqrt(disc));
}

function stoneOnPath(state, boss) {
  let best = -1;
  let bestAlong = Infinity;
  state.stones.forEach((stone, index) => {
    if (stone.broken) return;
    const sx = stone.x - boss.x;
    const sy = stone.y - 10 - boss.y;
    const along = sx * boss.dirX + sy * boss.dirY;
    const off = Math.abs(sx * boss.dirY - sy * boss.dirX);
    if (along > 0 && along < boss.chargeLength && off < stone.r + BOSS.stoneRadius && along < bestAlong) {
      bestAlong = along;
      best = index;
    }
  });
  return best;
}

// 불길 돌진은 마지막 한 번만 석등에 막힌다: 그 앞의 돌진은 석등을 치고 그대로 달린다(첫 돌진에 막히면 특기가 보이지 않는다)
const blazing = boss => Boolean(boss.fireRun) && boss.chargesLeft > 1;

function beginTelegraph(state, boss, quick = false) {
  const { player } = state;
  const dx = player.x - boss.x;
  const dy = player.y - boss.y;
  const distance = Math.hypot(dx, dy) || 1;
  boss.dirX = dx / distance;
  boss.dirY = dy / distance;
  boss.state = 'telegraph';
  boss.timer = quick ? BOSS.chargeTelegraphQuick : boss.phase2 ? BOSS.chargeTelegraphPhase2 : BOSS.chargeTelegraph;
  boss.telegraphMax = boss.timer;
  // 예고 띠는 실제로 달릴 거리(무대 끝 또는 최대 시간)와 같아야 공정하다.
  boss.chargeLength = Math.min(BOSS.chargeSpeed * BOSS.chargeMaxTime, arenaExit(boss));
  // 경로 위에서 가장 먼저 닿을 돌등. 첫 돌진에는 이 돌등을 강조해 "박게 하면 기절"을 보여 준다.
  // v0.24(오너 테스트 #5): 첫 돌진의 안내 줄('석등 뒤로 숨어!')은 뺐다. 돌등 강조와 예고 띠가 말한다.
  boss.targetStone = stoneOnPath(state, boss);
  if (!state.stats.bossFirstCharge) {
    state.stats.bossFirstCharge = true;
    boss.hintStone = blazing(boss) ? -1 : boss.targetStone;
    boss.hintUntil = state.t + boss.timer + 0.5;
  } else {
    boss.hintStone = -1;
  }
  emit(state, 'telegraph', { kind: 'charge', x: boss.x, y: boss.y, dirX: boss.dirX, dirY: boss.dirY, width: BOSS.chargeWidth, length: boss.chargeLength, dur: boss.timer });
}

export function updateBoss(state, dt) {
  const boss = state.boss;
  if (!boss || boss.state === 'dead') return;
  boss.flash = Math.max(0, boss.flash - dt);
  for (const stone of state.stones) stone.crack = Math.max(0, stone.crack - dt);

  if (boss.hp <= 0) {
    defeatBoss(state, boss);
    return;
  }
  if (!boss.phase2 && boss.hp <= boss.maxHp * BOSS.phase2At) enterPhase2(state, boss);

  if (boss.state === 'enter') {
    boss.y += (BOSS.enterWalk / BOSS.enterTime) * dt;
    boss.timer -= dt;
    if (boss.timer <= 0) {
      boss.state = 'walk';
      emit(state, 'bossRoar', { x: boss.x, y: boss.y });
    }
    return;
  }
  // v0.27 내려찍기(bossLeap.js): 뜬 동안은 경직도 없다
  const sea = boss.type === 'imugi';
  const pace = boss.enraged ? 1 / ENRAGE.pace : 1;
  if (boss.stranded && !boss.airborne && boss.state !== 'enter') {
    // 물이 빠져 갯벌에 얹혔다(tide.js): 하던 일을 놓고 크게 다친다
    if (state.t < boss.stranded && boss.state !== 'pass') {
      specialCancel(state, boss);
      clearMoves(state, 'boss');
      bmSet(boss, 'stun', IMUGI.stunTime);
      state.stats.stunned += 1;
      emit(state, 'bossStun', { x: boss.x, y: boss.y, stoneX: boss.x, stoneY: boss.y, broken: false, by: 'tide' });
    }
    if (boss.state !== 'pass') boss.stranded = 0;
  }
  if (boss.airborne) {
    boss.stagger = 0;
    if (sea) specialWait(boss, dt, pace); // 이무기는 잠긴 채 움직이는 때가 많다
    if (specialStep(state, boss, dt, null)) return;
    if (sea && imugiUnder(boss)) imugiStep(state, boss, dt, pace, arenaClamp);
    else leapStep(state, boss, dt, arenaClamp);
    return;
  }
  // 등대 폭발에 맞으면 잠시 경직(예고 중이던 돌진도 취소).
  if (boss.stagger > 0) {
    boss.stagger -= dt;
    if (boss.steady || boss.state === 'telegraph' || boss.state === 'charge' || boss.state === 'leapCrouch' || (sea && boss.state !== 'walk' && boss.state !== 'stun')) {
      specialCancel(state, boss);
      if (sea) {
        clearMoves(state, 'boss');
        boss.lane = null;
      }
      boss.fireRun = false;
      boss.state = 'walk';
      boss.chargeTimer = Math.max(boss.chargeTimer, 1.5);
    }
    return;
  }
  // v0.22 성난 보스(director.enrageActBoss → boss.enraged): 걷기 ×ENRAGE.speed, 돌진·잿불 대기 ×ENRAGE.pace
  // (v0.22 보스 공격은 등대를 해치지 않는다: 돌진·잿불은 피오·줄만 맞힌다. 등대 불빛은 빛갉이만 깎는다)
  const speed = BOSS.speed * (boss.enraged ? ENRAGE.speed : 1);
  specialWait(boss, dt, pace);
  if (state.night.acts) leapWait(boss, dt, pace);
  if (isLeaping(boss) || (state.night.acts && boss.state === 'walk' && leapStart(state, boss))) {
    leapStep(state, boss, dt, arenaClamp);
    return;
  }
  // v0.33 단계마다 다른 특기(bossSpecial.js). 하는 동안에는 불똥을 뿌리지 않는다
  if (specialStep(state, boss, dt, sea ? null : arenaClamp)) {
    boss.ashTimer = Math.max(1.4, boss.ashTimer);
    boss.chargeTimer = Math.max(0.6, boss.chargeTimer - dt * pace); // 특기 때문에 돌진이 사라지지 않게(끝나면 곧 달려든다)
    boss.facing = state.player.x > boss.x ? 1 : -1;
    return;
  }
  if (sea) {
    imugiStep(state, boss, dt, pace, arenaClamp);
    return;
  }
  boss.ashTimer -= dt * pace;
  if (boss.ashTimer <= 0 && boss.state !== 'stun' && !boss.fireRun) {
    boss.ashTimer = BOSS.ashInterval;
    ashRain(state);
  }
  if (boss.state === 'walk') {
    const dx = state.player.x - boss.x;
    const dy = state.player.y - boss.y;
    const distance = Math.hypot(dx, dy) || 1;
    if (distance > BOSS.keep) {
      const step = bossStride(state, boss, speed) * dt;
      boss.x += (dx / distance) * step;
      boss.y += (dy / distance) * step;
    }
    boss.facing = dx > 0 ? 1 : -1;
    arenaClamp(boss);
    // 그 단계의 특기가 먼저. 불길 돌진은 여기서 시작한다
    if (specialTry(state, boss, {
      fireRun: spec => {
        boss.chargesLeft = spec.charges;
        boss.fireRun = true;
        beginTelegraph(state, boss);
        return true;
      },
    })) return;
    boss.chargeTimer -= dt * pace;
    if (boss.chargeTimer <= 0) {
      boss.chargesLeft = boss.phase2 ? 2 : 1;
      beginTelegraph(state, boss);
    }
  } else if (boss.state === 'telegraph') {
    boss.timer -= dt;
    if (boss.timer <= 0) {
      boss.state = 'charge';
      boss.timer = BOSS.chargeMaxTime;
      boss.hitPlayer = false;
      boss.hitLine = false;
      emit(state, 'bossCharge', { x: boss.x, y: boss.y, dirX: boss.dirX, dirY: boss.dirY });
    }
  } else if (boss.state === 'charge') {
    boss.timer -= dt;
    const step = BOSS.chargeSpeed * dt;
    const startX = boss.x;
    const startY = boss.y;
    boss.x += boss.dirX * step;
    boss.y += boss.dirY * step;
    const hitWall = arenaClamp(boss);
    chargeCollisions(state, boss, startX, startY);
    // 불길 돌진(4단계 특기): 달린 길에 불이 남는다
    if (boss.fireRun) {
      boss.fireGap = (boss.fireGap || 0) + step;
      if (boss.fireGap >= BOSS_SPECIAL.fireRun.every) {
        boss.fireGap = 0;
        dropFire(state, boss.x, boss.y);
      }
    }
    const stone = state.stones.find(item => !item.broken && dist2(item.x, item.y, boss.x, boss.y - 10) < (item.r + BOSS.stoneRadius) ** 2);
    if (stone && blazing(boss)) {
      if (stone.crack <= 0.5) {
        hitStone(stone);
        emit(state, 'stoneSmash', { x: stone.x, y: stone.y, broken: stone.broken });
      }
    } else if (stone) {
      hitStone(stone);
      boss.state = 'stun';
      boss.timer = BOSS.stunTime;
      boss.chargesLeft = 0;
      boss.fireRun = false;
      specialEnd(boss);
      state.stats.stunned += 1;
      emit(state, 'bossStun', { x: boss.x, y: boss.y, stoneX: stone.x, stoneY: stone.y, broken: stone.broken });
    } else if (boss.timer <= 0 || hitWall) {
      boss.chargesLeft -= 1;
      if (boss.chargesLeft > 0) {
        beginTelegraph(state, boss, true);
      } else {
        boss.state = 'recover';
        boss.timer = boss.fireRun ? BOSS_SPECIAL.rest : 0.8;
        if (boss.fireRun) specialEnd(boss);
        boss.fireRun = false;
      }
    }
  } else if (boss.state === 'recover' || boss.state === 'stun') {
    boss.timer -= dt;
    if (boss.timer <= 0) {
      if (boss.state === 'stun') emit(state, 'bossRecover', { x: boss.x, y: boss.y });
      boss.state = 'walk';
      if (!boss.spDone) boss.chargeTimer = BOSS.chargeInterval;
      boss.spDone = false;
    }
  }
}

function hitStone(stone) {
  stone.hits += 1;
  stone.crack = 1;
  if (stone.hits >= BOSS.lanternHits) stone.broken = true;
}

function chargeCollisions(state, boss, fromX, fromY) {
  const { player } = state;
  const reach = boss.radius + 10;
  if (!boss.hitPlayer && distToSegment(player.x, player.y, fromX, fromY, boss.x, boss.y) < reach) {
    boss.hitPlayer = true;
    hurtPlayer(state, 'charge');
  }
  if (!boss.hitLine) {
    // 돌진이 가로지른 지점부터 꼬리까지 떨어진다.
    const index = state.line.findIndex(villager => distToSegment(villager.x, villager.y, fromX, fromY, boss.x, boss.y) < reach);
    if (index >= 0) {
      boss.hitLine = true;
      dropFrom(state, index, 'charge');
    }
  }
}

function ashRain(state) {
  const { player } = state;
  const lighthouse = state.lighthouse;
  for (let i = 0; i < BOSS.ashCount; i++) {
    const angle = state.rng.range(0, Math.PI * 2);
    const r = i === 0 ? state.rng.range(0, 30) : state.rng.range(70, 190);
    const x = clamp(player.x + Math.cos(angle) * r, lighthouse.x - BOSS.arenaRadius - 60, lighthouse.x + BOSS.arenaRadius + 60);
    const y = clamp(player.y + Math.sin(angle) * r, lighthouse.y - BOSS.arenaRadius - 60, lighthouse.y + BOSS.arenaRadius + 60);
    addHazard(state, 'ash', x, y, BOSS.ashRadius, BOSS.ashTelegraph);
  }
  emit(state, 'ashRain', { count: BOSS.ashCount });
}

function enterPhase2(state, boss) {
  boss.phase2 = true;
  for (const stone of state.stones) {
    stone.broken = false;
    stone.hits = 0;
  }
  for (let i = 0; i < BOSS.summonBiters; i++) spawnEnemy(state, 'biter', boss.x + (i ? 50 : -50), boss.y + 20);
  for (let i = 0; i < BOSS.summonMoths; i++) {
    const angle = (i / BOSS.summonMoths) * Math.PI * 2;
    spawnEnemy(state, 'moth', boss.x + Math.cos(angle) * 90, boss.y + Math.sin(angle) * 70);
  }
  emit(state, 'bossPhase2', { x: boss.x, y: boss.y });
  // v0.32 5단계 마지막 싸움: 1막 보스(왕밤송이 · 왕집게)가 함께 나온다
  if (stepInfo(state).n >= BOSS_SPECIAL.duo.from && !(state.director.midboss && !state.director.midboss.dead)) spawnMidboss(state, state.night.acts ? state.night.acts[0].boss : 'kingBurr', { guest: true, hpScale: BOSS_SPECIAL.duo.hp });
}

export function defeatBoss(state, boss) {
  boss.state = 'dead';
  state.stats.bossDefeatedAt = state.t;
  gainEmber(state, boss.type, boss.x, boss.y); // v0.27 마지막 불씨(누리와 함께 등대로)
  emit(state, 'bossDefeated', { x: boss.x, y: boss.y });
  // 남은 어둠은 한꺼번에 흩어진다(v0.19: 보상 없이 — 사과는 갈라지지 않고, 부엉이가 매단 주민은 그 자리에 내려선다).
  for (const enemy of state.enemies) {
    if (!enemy.dead) enemy.dissolved = true;
    killEnemy(state, enemy, 'dissolve');
  }
  state.hazards.length = 0;
  if (state.fires) state.fires.length = 0;
  state.moves = null;
  if (state.enemyShots) state.enemyShots.length = 0;
  // 우리가 깨지고 누리가 줄 맨 앞(피오 바로 뒤)에 선다.
  const nuri = makeVillager(state, boss.x, boss.y - 20, { named: 'nuri', variant: 2 });
  nuri.status = 'line';
  nuri.joining = true;
  nuri.joinedAt = state.t;
  state.line.unshift(nuri);
  state.nuri = nuri;
  say(state, 'nuri', NURI_LINES.freed[itemChar(state)] || NURI_LINES.freed.pio, 2.4);
  emit(state, 'nuriFreed', { x: nuri.x, y: nuri.y });
  dropBossSeal(state, boss); // v0.21 못 찾은 전설 봉인(성장 없는 판은 아무것도 없다)
}

export function updateCaged(state, dt) {
  const boss = state.boss;
  if (!boss || boss.state === 'dead' || boss.state === 'enter') return;
  state.director.cagedTimer -= dt;
  if (state.director.cagedTimer > 0) return;
  state.director.cagedTimer = BOSS.cagedVillagerInterval;
  // 아직 데려가지 않은 갇힌 주민이 4명 이상이면 더 만들지 않는다(긴 보스전에서 무한 증가 방지).
  if (state.lost.filter(villager => villager.cluster === 'caged').length >= 5) return;
  const lighthouse = state.lighthouse;
  const base = state.rng.range(0, Math.PI * 2);
  for (let i = 0; i < BOSS.cagedCount; i++) {
    const angle = base + i * 0.3;
    const x = lighthouse.x + Math.cos(angle) * 300;
    const y = lighthouse.y + Math.sin(angle) * 300;
    const villager = makeVillager(state, x, y, { cluster: 'caged' });
    state.lost.push(villager);
  }
  emit(state, 'cagedVillagers', { x: lighthouse.x + Math.cos(base) * 300, y: lighthouse.y + Math.sin(base) * 300 });
}
