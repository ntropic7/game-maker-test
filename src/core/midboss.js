// v0.19 중간 보스 왕밤송이(2:45 등장, 쓰러뜨리면 금빛 상자). 설계: docs/design/afterlight-v019-stage1.md §7
// v0.21(Core-R): 중간 보스가 둘이다 — 3:10 왕밤송이(kingBurr), 6:40 왕거미(queenSpider, 패턴은 queenSpider.js).
// 등장·자리 고정·기절 상한·2단계 문턱·몸통 접촉·떠나기는 여기서 종류와 상관없이 같은 길로 하고, 패턴만 종류별로 가른다.
// 처치 보상(금빛 상자 등)은 enemies.settleEnemyDeaths의 enemy.midboss 한 길이다(두 종류 모두).
// 적 목록(state.enemies) 안의 특별한 적(kind 'kingBurr', enemy.midboss = true)이라 모든 무기·등대 폭발이 그대로 맞힌다.
// 움직임과 패턴은 여기서만 한다(enemies.updateEnemies는 건너뛴다). 그림·HUD용 상태는 거울 객체 state.midboss(enemies.syncMidboss).
// 패턴: ① 가시 고리(예고 1초) ② 굴러 돌진(예고선 1.1초) ③ 체력 50% 아래 가시 소용돌이(예고 0.9초 뒤 2초).
// 밀림(넉백·소용돌이·피격 밀림)은 받지 않고, 기절·얼음·그물·잠은 짧게(stunCap)만 걸린다.
// 상태(enemy.state = 거울 state): 'enter' 내려앉기 · 'walk' 걷기 · 'novaCharge' 부풂(가시 고리 예고) · 'rollAim' 돌진 예고선 ·
//   'roll' 구르기 · 'spiralCharge' 소용돌이 예고 · 'spiral' 소용돌이 · 'recover' 숨 고르기. timer/timerMax는 그 상태의 남은·전체 시간.
// v0.24(오너 테스트 #5): 패턴마다 외치던 안내 줄(가시 고리·굴러 돌진·소용돌이)은 뺐다. 빨간 예고 원·예고선이 말한다(사건은 그대로).
import { ENEMIES, MIDBOSS, PLAYER, ENRAGE, BOSS_SPECIAL } from './config.js';
import { GROWTH_COPY } from './growthCopy.js';
import { clamp, dist2, distToSegment } from './math.js';
import { emit } from './run.js';
import { hurtPlayer } from './player.js';
import { killEnemy } from './damage.js';
import { spawnEnemy, fireSpines, fireSpine, fieldSlow, syncMidboss } from './enemies.js';
import { groundTarget, settle, blocked, sideOf, TERRAIN_GROUND } from './terrain.js';
import { deepScale, stepInfo } from './difficulty.js';
import { queenSpawnFields, queenStep, queenPhase2, queenInterrupt } from './queenSpider.js';
import { shellStaggered } from './captives.js';
import { isLeaping, leapStart, leapStep, leapWait } from './bossLeap.js';
import { bossTitle, castShadows, specialCancel, specialEnd, specialStep, specialTry, specialWait } from './bossSpecial.js';

// v0.22 성난 보스(director.enrageActBoss가 enemy.enraged를 켠다): 패턴 대기가 ×ENRAGE.pace로 짧아진다(대기를 1/pace 빠르기로 줄인다)
export function midbossPace(mb) {
  return mb && mb.enraged ? 1 / ENRAGE.pace : 1;
}

// v0.20 나루(Core-N): 왕밤송이는 땅 적이다. 피오가 선 기슭에 내려앉고, 강 건너 피오는 돌다리로 돌아 쫓으며, 구르기는 물가에서 멈춘다
// (예고선도 물가까지만 긋는다). 구를 자리가 MIDBOSS_MIN_ROLL보다 짧으면(강을 마주 보면) 구르지 않고 잠시 뒤 다시 본다.
const MIDBOSS_MIN_ROLL = 60;

export function midbossAlive(state) {
  const mb = state.director && state.director.midboss;
  return Boolean(mb && !mb.dead);
}

// v0.21 종류별 수치: 왕밤송이는 MIDBOSS 위 칸(옛 소비자 그대로), 왕거미는 MIDBOSS.queenSpider
export function midbossSpec(kind) {
  return kind === 'queenSpider' ? MIDBOSS.queenSpider : MIDBOSS;
}

// 이름: 왕밤송이 MIDBOSS.name, 새 종류는 작가 문장(GROWTH_COPY.enemies)
export function midbossName(kind) {
  return kind === 'kingBurr' ? MIDBOSS.name : (GROWTH_COPY.enemies && GROWTH_COPY.enemies[kind]) || MIDBOSS.name;
}

// 살아 있는 중간 보스가 있으면 나방 생성 배율(종류별 mothScale), 없으면 1
export function midbossMothScale(state) {
  const mb = state.director && state.director.midboss;
  if (!mb || mb.dead) return 1;
  return midbossSpec(mb.kind).mothScale ?? MIDBOSS.mothScale;
}

// 나루: 몸(반지름 + 10) 전체가 한 기슭 위이고 그 기슭이 피오가 선 기슭인가(피오가 다리 위면 어느 기슭이든). 지형이 없으면 늘 참.
function midbossLandOk(state, x, y, radius = ENEMIES.kingBurr.radius) {
  if (!state.terrain) return true;
  const r = radius + 10;
  const top = sideOf(state, y - r);
  const mySide = sideOf(state, state.player.y);
  return top !== 'river' && top === sideOf(state, y + r) && (mySide === 'river' || top === mySide);
}

// kind: 'kingBurr'(기본) | 'queenSpider'. 앞 중간 보스가 아직 살아 있으면 보상 없이 떠난 뒤 나온다(director가 먼저 부른다).
// v0.32 guest(5단계 마지막 싸움): 장수풍뎅이와 함께 나오는 왕밤송이. 체력은 hpScale배이고, 쓰러뜨려도 보스 보상이 없다
export function spawnMidboss(state, kind = 'kingBurr', { guest = false, hpScale = 1 } = {}) {
  const spec = ENEMIES[kind];
  const mspec = midbossSpec(kind);
  const { player, world, lighthouse } = state;
  // v0.20 깊은 밤: 보스·중간 보스 체력 ×1.3. v0.21: 첫 판 체력 ×0.7은 없앴다(첫 판도 1분 뒤로는 보통, 설계 §3.5)
  const hp = spec.hp * deepScale(state, 'bossHp') * hpScale;
  // 피오에게서 spawnDistance 떨어진 맵 안쪽 자리. 등대 반대쪽(피오 바깥)부터 좌우로 돌려 보고, 등대 원 위는 피한다.
  // 나루는 피오가 선 기슭 위(물·강 건너 제외, midbossLandOk)만 고른다.
  const base = Math.atan2(player.y - lighthouse.y, player.x - lighthouse.x);
  const d = mspec.spawnDistance;
  let x = clamp(player.x, 90, world.width - 90);
  let y = clamp(player.y - d, 140, world.height - 90);
  let placed = false;
  for (let attempt = 0; attempt < 14; attempt++) {
    const a = base + (attempt % 2 ? 1 : -1) * Math.ceil(attempt / 2) * 0.45;
    const cx = player.x + Math.cos(a) * d;
    const cy = player.y + Math.sin(a) * d;
    if (cx > 90 && cx < world.width - 90 && cy > 140 && cy < world.height - 90 && dist2(cx, cy, lighthouse.x, lighthouse.y) > mspec.awayFromLighthouse ** 2 && midbossLandOk(state, cx, cy, spec.radius)) {
      x = cx;
      y = cy;
      placed = true;
      break;
    }
  }
  if (!placed && state.terrain && !midbossLandOk(state, x, y, spec.radius)) {
    // 나루 대체 자리: 피오가 선 기슭(다리 위면 등대 쪽 기슭) 안으로 y만 옮긴다
    const r = spec.radius + 12;
    let side = sideOf(state, player.y);
    if (side === 'river') side = sideOf(state, lighthouse.y);
    y = side === 'north' ? clamp(y, 140, state.terrain.top - r) : clamp(y, state.terrain.bottom + r, world.height - 90);
  }
  const name = guest ? midbossName(kind) : bossTitle(stepInfo(state).n, midbossName(kind)); // v0.33 단계마다 이름과 몸 빛깔이 다르다
  const own = kind === 'queenSpider' ? queenSpawnFields() : { novaCd: MIDBOSS.novaFirst, chargeCd: MIDBOSS.chargeFirst, spiralCd: MIDBOSS.spiralFirst, spiralAngle: 0 };
  const enemy = spawnEnemy(state, kind, x, y, {
    midboss: true,
    ...(guest ? { guest } : null),
    look: guest ? 1 : stepInfo(state).n, // 몸 빛깔 · 이름의 단계
    name,
    hp,
    maxHp: hp,
    state: 'enter',
    timer: mspec.enterTime,
    timerMax: mspec.enterTime,
    phase2: false,
    dirX: 0,
    dirY: 1,
    aimX: x,
    aimY: y,
    holdX: x,
    holdY: y,
    ...own,
  });
  state.director.midboss = enemy;
  // midbossAt은 옛 소비자용 왕밤송이 시각만. 모든 중간 보스는 stats.midbosses [{ id, kind, at, defeatedAt }]
  if (kind === 'kingBurr' && !guest) state.stats.midbossAt = state.t;
  if (!guest) (state.stats.midbosses || (state.stats.midbosses = [])).push({ id: enemy.id, kind, at: Math.round(state.t * 10) / 10, defeatedAt: null });
  syncMidboss(state);
  emit(state, 'midbossSpawn', { x, y, id: enemy.id, hp, name, kind, guest });
  return enemy;
}

// 보스가 오면 남은 왕밤송이는 보상 없이 굴러 떠난다(보스전과 겹치지 않게).
export function fleeMidboss(state) {
  const mb = state.director.midboss;
  if (!mb || mb.dead || mb.guest) return; // v0.32 5단계에서 장수풍뎅이와 함께 나온 왕밤송이는 떠나지 않는다
  mb.dissolved = true;
  emit(state, 'midbossLeave', { x: mb.x, y: mb.y, id: mb.id, kind: mb.kind });
  killEnemy(state, mb, 'dissolve');
}

export function updateMidboss(state, dt) {
  const mb = state.director.midboss;
  if (!mb || mb.dead) return;
  // 바깥에서 민 자리(넉백·소용돌이·피격 밀림)는 되돌린다
  if (mb.holdX !== undefined) {
    mb.x = mb.holdX;
    mb.y = mb.holdY;
  }
  mb.kvx = 0;
  mb.kvy = 0;
  if (mb.sleep > 0) mb.sleep = Math.min(MIDBOSS.stunCap, Math.max(0, mb.sleep - dt));
  if (mb.frozenUntil > state.t + MIDBOSS.stunCap) mb.frozenUntil = state.t + MIDBOSS.stunCap;
  const queen = mb.kind === 'queenSpider';
  if (!mb.phase2 && mb.hp > 0 && mb.hp <= mb.maxHp * midbossSpec(mb.kind).phase2At) {
    mb.phase2 = true;
    if (queen) queenPhase2(state, mb);
    else mb.spiralCd = MIDBOSS.spiralFirst;
    emit(state, 'midbossPhase2', { x: mb.x, y: mb.y, id: mb.id, kind: mb.kind });
  }
  if (mb.state !== 'enter') specialWait(mb, dt, midbossPace(mb));
  // v0.27 내려찍기(bossLeap.js): 뜬 동안은 기절도 경직도 없다. v0.33 줄에 매달린 왕거미도 같다
  if (mb.airborne) {
    mb.stun = 0;
    if (!specialStep(state, mb, dt)) leapStep(state, mb, dt);
    holdMidboss(mb);
    return;
  }
  // v0.22 껍데기가 깨지면 SHELL.stagger초 경직(기절 상한과 따로): 하던 패턴을 끊고 멈춘다
  if (shellStaggered(state, mb)) {
    interruptMidboss(state, mb);
    holdMidboss(mb);
    return;
  }
  if (midbossStunned(state, mb)) {
    holdMidboss(mb);
    return;
  }
  // v0.33 단계마다 다른 특기(bossSpecial.js)
  if (specialStep(state, mb, dt)) {
    if (mb.state !== 'swing') midbossTouch(state, mb);
    holdMidboss(mb);
    return;
  }
  if (state.night.acts) leapWait(mb, dt, midbossPace(mb));
  if (isLeaping(mb) || (state.night.acts && mb.state === 'walk' && leapStart(state, mb))) {
    leapStep(state, mb, dt);
    holdMidboss(mb);
    return;
  }
  const { player } = state;
  // v0.21 왕거미: 패턴은 queenSpider.js(몸통 접촉·자리 고정은 아래 같은 길)
  if (queen) {
    queenStep(state, mb, dt);
    midbossTouch(state, mb);
    holdMidboss(mb);
    return;
  }
  if (mb.state !== 'enter') {
    const pace = midbossPace(mb);
    mb.novaCd -= dt * pace;
    mb.chargeCd -= dt * pace;
    if (mb.phase2) mb.spiralCd -= dt * pace;
  }
  mb.timer -= dt;
  switch (mb.state) {
    case 'enter':
      if (mb.timer <= 0) setMidbossState(mb, 'walk', 0);
      break;
    case 'walk':
      mb.timer = 0; // 걷기는 시간 제한이 없다(거울 timer가 음수로 흐르지 않게)
      midbossWalk(state, mb, dt);
      break;
    case 'novaCharge':
      if (mb.timer <= 0) {
        fireSpines(state, mb.x, mb.y, MIDBOSS.novaCount, mb.aim ?? 0, 'kingBurr');
        emit(state, 'midbossNova', { x: mb.x, y: mb.y, count: MIDBOSS.novaCount, id: mb.id });
        if (mb.novasLeft > 1) {
          // 세 겹 가시(5단계 특기): 반 칸 어긋난 고리가 이어서 나간다
          mb.novasLeft -= 1;
          mb.aim += Math.PI / MIDBOSS.novaCount;
          setMidbossState(mb, 'novaCharge', BOSS_SPECIAL.thorns.gap);
          emit(state, 'midbossNovaCharge', { x: mb.x, y: mb.y, count: MIDBOSS.novaCount, dur: BOSS_SPECIAL.thorns.gap, id: mb.id });
          break;
        }
        endMidbossSpecial(mb);
        setMidbossState(mb, 'recover', MIDBOSS.novaRecover);
      }
      break;
    case 'rollAim':
      if (mb.timer <= 0) {
        setMidbossState(mb, 'roll', mb.rollLength / MIDBOSS.chargeSpeed);
        mb.hitDone = false;
        emit(state, 'midbossRoll', { x: mb.x, y: mb.y, dirX: mb.dirX, dirY: mb.dirY, id: mb.id });
      }
      break;
    case 'roll': {
      const fromX = mb.x;
      const fromY = mb.y;
      const step = Math.min(MIDBOSS.chargeSpeed * dt, Math.max(0, mb.rollLength - (mb.rolled || 0)));
      mb.x += mb.dirX * step;
      mb.y += mb.dirY * step;
      mb.rolled = (mb.rolled || 0) + step;
      mb.x = clamp(mb.x, mb.radius, state.world.width - mb.radius);
      mb.y = clamp(mb.y, mb.radius, state.world.height - mb.radius);
      // 나루: 예고선이 물가에서 끝나므로 물에 닿을 일은 없지만, 닿으면 그 자리에서 멈춘다(안전장치)
      if (state.terrain && settle(state, mb, fromX, fromY, TERRAIN_GROUND)) mb.rolled = mb.rollLength;
      // 굴러가는 몸에 닿으면 하트 1(한 번만)
      if (!mb.hitDone && distToSegment(player.x, player.y, fromX, fromY, mb.x, mb.y) < mb.radius + PLAYER.hurtRadius) {
        mb.hitDone = true;
        hurtPlayer(state, 'kingBurrRoll');
      }
      if (mb.timer <= 0 || mb.rolled >= mb.rollLength - 0.01) {
        mb.rolled = 0;
        // 이어 구르기 · 그림자 구르기(2 · 4단계 특기): 멈추지 않고 방향을 바꿔 다시 구른다
        mb.rollsLeft = (mb.rollsLeft || 1) - 1;
        const dx = player.x - mb.x;
        const dy = player.y - mb.y;
        const d = Math.hypot(dx, dy) || 1;
        const again = mb.shadow ? BOSS_SPECIAL.shadows.again : BOSS_SPECIAL.rolls.telegraph;
        if (mb.rollsLeft > 0 && state.phase === 'playing' && beginMidbossRoll(state, mb, dx / d, dy / d, again)) {
          if (mb.shadow) castShadows(state, mb, again);
        } else {
          const rest = mb.steady ? BOSS_SPECIAL.rest : MIDBOSS.recover;
          endMidbossSpecial(mb);
          setMidbossState(mb, 'recover', rest);
        }
      }
      break;
    }
    case 'spiralCharge':
      if (mb.timer <= 0) {
        setMidbossState(mb, 'spiral', MIDBOSS.spiralTime);
        mb.volleyIn = 0;
        emit(state, 'midbossSpiral', { x: mb.x, y: mb.y, dur: MIDBOSS.spiralTime, id: mb.id });
      }
      break;
    case 'spiral':
      mb.volleyIn -= dt;
      while (mb.volleyIn <= 0 && mb.timer > -dt) {
        for (let k = 0; k < MIDBOSS.spiralArms; k++) fireSpine(state, mb.x, mb.y, mb.spiralAngle + (k / MIDBOSS.spiralArms) * Math.PI * 2, 'kingBurr');
        mb.spiralAngle += MIDBOSS.spiralTurn;
        mb.volleyIn += MIDBOSS.spiralGap;
      }
      if (mb.timer <= 0) setMidbossState(mb, 'recover', MIDBOSS.recover);
      break;
    case 'recover':
    default:
      if (mb.timer <= 0) setMidbossState(mb, 'walk', 0);
      break;
  }
  midbossTouch(state, mb);
  holdMidboss(mb);
}

// 몸통 접촉(왕밤송이 구르기 밖, 내려앉는 중 제외): 닿으면 하트 1(원인 = 종류)
function midbossTouch(state, mb) {
  if (mb.state === 'enter' || mb.state === 'roll' || mb.airborne) return;
  const { player } = state;
  const r = mb.radius + PLAYER.hurtRadius;
  if (dist2(mb.x, mb.y, player.x, player.y) < r * r) hurtPlayer(state, mb.kind);
}

function setMidbossState(mb, next, time) {
  mb.state = next;
  mb.timer = time;
  mb.timerMax = time;
}

function holdMidboss(mb) {
  mb.holdX = mb.x;
  mb.holdY = mb.y;
}

// 걷기: 피오 쪽으로 다가가다(keep에서 멈춤) 준비된 패턴을 하나 고른다. 우선순위 돌진 > 소용돌이 > 가시 고리.
function midbossWalk(state, mb, dt) {
  const { player } = state;
  const dx = player.x - mb.x;
  const dy = player.y - mb.y;
  const d = Math.hypot(dx, dy) || 1;
  mb.facing = dx > 0 ? 1 : -1;
  // v0.33 그 단계의 특기(bossSpecial.js)가 먼저. 기본 공격을 바꿔 쓰는 셋은 여기서 시작한다
  if (specialTry(state, mb, {
    rolls: spec => rollSpecial(state, mb, dx / d, dy / d, spec.count, MIDBOSS.chargeTelegraph),
    shadows: spec => {
      if (!rollSpecial(state, mb, dx / d, dy / d, spec.volleys, spec.telegraph)) return false;
      mb.shadow = true;
      castShadows(state, mb, spec.telegraph);
      return true;
    },
    thorns: spec => {
      mb.novasLeft = spec.rings;
      beginMidbossNova(state, mb);
      return true;
    },
  })) return;
  if (mb.chargeCd <= 0 && d < MIDBOSS.chargeRange && beginMidbossRoll(state, mb, dx / d, dy / d)) {
    mb.rollsLeft = 1;
    return;
  }
  if (mb.phase2 && mb.spiralCd <= 0 && d < MIDBOSS.reach) {
    mb.spiralCd = MIDBOSS.spiralEvery;
    mb.spiralAngle = state.rng.range(0, Math.PI * 2);
    setMidbossState(mb, 'spiralCharge', MIDBOSS.spiralTelegraph);
    emit(state, 'midbossSpiralCharge', { x: mb.x, y: mb.y, dur: MIDBOSS.spiralTelegraph, id: mb.id });
    return;
  }
  if (mb.novaCd <= 0 && d < MIDBOSS.reach) {
    beginMidbossNova(state, mb);
    return;
  }
  if (d > MIDBOSS.keep) {
    const step = Math.min(d - MIDBOSS.keep, mb.speed * Math.max(MIDBOSS.fieldSlowMin, fieldSlow(mb, state.t)) * dt);
    if (state.terrain) {
      midbossGroundStep(state, mb, step, dt);
      return;
    }
    mb.x += (dx / d) * step;
    mb.y += (dy / d) * step;
  }
}

// 가시 고리 예고. 가시 각은 예고를 시작할 때 정한다(아트가 예고 동안 16갈래 차선을 그린다, 밤송이 burr.aim과 같은 규칙)
function beginMidbossNova(state, mb) {
  mb.novaCd = MIDBOSS.novaEvery;
  mb.aim = state.rng.range(0, (Math.PI * 2) / MIDBOSS.novaCount);
  setMidbossState(mb, 'novaCharge', MIDBOSS.novaTelegraph);
  emit(state, 'midbossNovaCharge', { x: mb.x, y: mb.y, count: MIDBOSS.novaCount, dur: MIDBOSS.novaTelegraph, id: mb.id });
}
function rollSpecial(state, mb, dirX, dirY, count, telegraph) {
  if (!beginMidbossRoll(state, mb, dirX, dirY, telegraph)) return false;
  mb.rollsLeft = count;
  return true;
}
function endMidbossSpecial(mb) {
  mb.shadow = false;
  mb.novasLeft = 0;
  specialEnd(mb);
}

// 나루 걷기: 강 건너 피오는 돌다리로 돌아 쫓는다(땅 적 경로 groundTarget, 조용히). 물에 막히면 기슭을 따라 미끄러진다.
// 적 목록의 서성임 시간(stallT)은 updateEnemies가 중간 보스를 건너뛰어 줄지 않으므로 여기서 줄인다.
function midbossGroundStep(state, mb, step, dt) {
  if (mb.stallT > 0) mb.stallT = Math.max(0, mb.stallT - dt);
  const { player } = state;
  const goal = groundTarget(state, mb, player.x, player.y, true);
  if (goal.stalled) return;
  const gx = goal.x - mb.x;
  const gy = goal.y - mb.y;
  const gd = Math.hypot(gx, gy);
  if (gd < 1e-6) return;
  const px = mb.x;
  const py = mb.y;
  const s = Math.min(step, gd);
  mb.x += (gx / gd) * s;
  mb.y += (gy / gd) * s;
  settle(state, mb, px, py, TERRAIN_GROUND);
}

// 나루: (x, y)에서 (dirX, dirY)로 limit까지 가며 물(땅 적에게 막힌 곳)에 닿기 전까지의 거리(몸 가운데 기준, 10 여유)
function midbossWaterRunway(state, x, y, dirX, dirY, limit) {
  const stepLen = 6;
  for (let s = stepLen; s <= limit + stepLen; s += stepLen) {
    const at = Math.min(s, limit);
    if (blocked(state, x + dirX * at, y + dirY * at, TERRAIN_GROUND)) return Math.max(0, at - stepLen - 10);
  }
  return limit;
}

// 돌진 예고: 지금 피오 쪽으로 방향을 고정하고, 실제로 구를 거리(맵 끝까지 또는 속도×시간)만큼 예고선을 긋는다.
// 나루는 물가까지만 구른다. 그 거리가 MIDBOSS_MIN_ROLL보다 짧으면 구르지 않고 1초 뒤 다시 본다(false).
function beginMidbossRoll(state, mb, dirX, dirY, telegraph = MIDBOSS.chargeTelegraph) {
  const { world } = state;
  const full = MIDBOSS.chargeSpeed * MIDBOSS.chargeTime;
  let room = midbossRunway(mb.x, mb.y, dirX, dirY, world, mb.radius);
  if (state.terrain) {
    room = Math.min(room, midbossWaterRunway(state, mb.x, mb.y, dirX, dirY, full));
    if (room < MIDBOSS_MIN_ROLL) {
      mb.chargeCd = 1;
      return false;
    }
  }
  mb.dirX = dirX;
  mb.dirY = dirY;
  mb.rollLength = Math.max(0, Math.min(full, room));
  mb.rolled = 0;
  mb.aimX = mb.x + dirX * mb.rollLength;
  mb.aimY = mb.y + dirY * mb.rollLength;
  mb.chargeCd = MIDBOSS.chargeEvery;
  setMidbossState(mb, 'rollAim', telegraph);
  emit(state, 'midbossCharge', { x: mb.x, y: mb.y, tx: mb.aimX, ty: mb.aimY, dur: telegraph, width: mb.radius * 2, id: mb.id });
  return true;
}

// (x, y)에서 (dx, dy) 방향으로 맵 안(반지름 r 여유)에 머물 수 있는 거리
function midbossRunway(x, y, dx, dy, world, r) {
  let t = Infinity;
  if (dx > 1e-6) t = Math.min(t, (world.width - r - x) / dx);
  else if (dx < -1e-6) t = Math.min(t, (r - x) / dx);
  if (dy > 1e-6) t = Math.min(t, (world.height - r - y) / dy);
  else if (dy < -1e-6) t = Math.min(t, (r - y) / dy);
  return Math.max(0, t);
}

// 하던 패턴을 끊고 걷기로 돌린다(기절·껍데기 경직 공통)
function interruptMidboss(state, mb) {
  if (mb.state === 'walk' || mb.state === 'enter') return;
  if (mb.state === 'rollAim' || mb.state === 'roll') mb.chargeCd = Math.max(mb.chargeCd, 1.5);
  mb.rolled = 0;
  specialCancel(state, mb);
  endMidbossSpecial(mb);
  mb.leap = null;
  if (mb.state === 'leapCrouch') mb.leapCd = Math.max(mb.leapCd, 1.5);
  if (mb.kind === 'queenSpider') queenInterrupt(state, mb);
  setMidbossState(mb, 'walk', 0);
}

// 기절·얼음·그물·잠: 한 번에 stunCap초까지만 걸리고, 풀린 뒤 stunImmune초 동안은 다시 걸리지 않는다. 걸리면 하던 패턴은 끊긴다.
function midbossStunned(state, mb) {
  if (!(mb.stun > 0)) return false;
  if (mb.steady) {
    mb.stun = 0; // v0.33 특기는 끊기지 않는다: 자주 얼리는 무기를 들면 그 단계의 공격을 한 번도 못 봤을 것이다
    return false;
  }
  if (mb.stunEnd === undefined || state.t >= mb.stunEnd) {
    if (state.t < (mb.stunImmuneUntil || 0)) {
      mb.stun = 0;
      return false;
    }
    mb.stunEnd = state.t + Math.min(mb.stun, MIDBOSS.stunCap);
    mb.stunImmuneUntil = mb.stunEnd + MIDBOSS.stunImmune;
    interruptMidboss(state, mb);
  }
  mb.stun = Math.max(0, mb.stunEnd - state.t);
  return mb.stun > 0;
}
