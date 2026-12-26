// 적 생성과 행동, 예고 장판(hazard), 적 탄(가시).
// v0.19 1탄 도감: 나방·꼬리물이·재덩이 + 빛갉이(등대를 갉음)·밤송이(가시)·썩은 사과(애벌레로 갈라짐)·도둑 부엉이(주민을 채 감),
// 우두머리(elite: 큰 나방·큰 재덩이·큰 밤송이), 중간 보스 왕밤송이(적 목록 안의 특별한 적, 행동은 midboss.js). 설계: afterlight-v019-stage1.md §7
// v0.21(Core-R) 10분 과수원 새 적: 밤거미·도깨비불·멧돼지(행동은 beasts.js) · 새끼 거미(쫓기만) · 중간 보스 2 왕거미(midboss.js → queenSpider.js),
// 거미줄 판(webs.js). 설계: afterlight-v021-growth.md §3.2
// 예고 문법: 빨간 채움이 차오르면 피하기, 보라 점선은 꼬리를 노림. 공격 패턴은 0.9초 이상 예고한다(밤송이는 0.8초 부풂 + 가시가 날아오는 시간).
import { ENEMIES, ENEMY_CAP, LINE, PLAYER, GOLD, EVENTS, EVOLVE, THREAD, WEAVER, DAOL_WEAPONS, ELITE, SPINES, LANTERNS, MIDBOSS, ACT_BREAK, EMBER_POWERS, BEACON } from './config.js';
import { clamp, dist2 } from './math.js';
import { emit, newId, lanternRadius, eventActive } from './run.js';
import { gainEmber } from './emberState.js';
import { dropFrom } from './line.js';
import { blocked, settle, groundTarget, projectToLand, sideOf, TERRAIN_GROUND } from './terrain.js';
import { hurtPlayer } from './player.js';
import { damageLighthouse } from './beacon.js';
import { tauntAt } from './builder.js';
import { dropChest } from './loot.js';
import { deepScale } from './difficulty.js';
import { sealOnKill, nestDrop } from './loot.js';
import { META } from './config.js';
import { BEAST_PHASE, updateSpider, updateWisp, updateBoar } from './beasts.js';
import { STEP_MOB_PHASE, updateHopper, updateBat, updateStarbug, updateSpiderEgg } from './stepMobs.js';
import { updateWebs } from './webs.js';
import { flareStep } from './flare.js';
import { KIT_SLOW } from './kit.js';

const neighbors = [];
const litNow = []; // 이번 틱에 켜져 있는 등롱(그 빛 안의 나방은 느려진다)

// 종류별 처음 상태
const ENEMY_START = Object.freeze({ moth: 'chase', biter: 'approach', lump: 'walk', gnawer: 'crawl', burr: 'walk', apple: 'chase', worm: 'chase', owl: 'seek', kingBurr: 'enter', spider: 'walk', spiderling: 'chase', wisp: 'float', boar: 'walk', queenSpider: 'enter', hopper: 'chase', starbug: 'walk', bat: 'chase', spiderEgg: 'walk' });
// 몸에 닿아도 아프지 않은 적: 빛갉이는 등대만, 부엉이는 주민만 노린다. 중간 보스 접촉은 midboss.js가 맡는다.
// v0.21: 도깨비불은 터짐(예고된 고리)만 아프다(몸은 떠다니는 불빛).
const ENEMY_HARMLESS = new Set(['gnawer', 'owl', 'kingBurr', 'wisp', 'queenSpider', 'spiderEgg']);

// 장판 느려짐: 얼음 장판(v0.18 다올, ×0.35)이 불 장판·토템(×0.5)보다 세다
export function fieldSlow(enemy, t) {
  if (enemy.iceSlowUntil > t) return DAOL_WEAPONS.iceField.slow;
  if (enemy.snaredUntil > t) return EMBER_POWERS.webs.slow; // v0.27 끈끈이(불씨 능력)
  if (enemy.chillUntil > t) return KIT_SLOW.chill; // v0.28 얼음 속성
  if (enemy.coilUntil > t) return enemy.emberUntil > t ? THREAD.ember.slow : KIT_SLOW.coil; // v0.28 모기향 연기
  return enemy.emberUntil > t ? THREAD.ember.slow : 1;
}

export function spawnEnemy(state, kind, x, y, overrides = {}) {
  // 나방은 동시 상한을 지킨다(우두머리는 상한과 상관없이 나온다)
  if (state.enemies.length >= ENEMY_CAP && kind === 'moth' && !overrides.elite) return null;
  // 부엉이는 날아서 물 위에도 나올 수 있다
  if (state.terrain && kind !== 'owl' && blocked(state, x, y, TERRAIN_GROUND)) {
    const land = projectToLand(state, x, y, TERRAIN_GROUND, state.player.y);
    x = land.x;
    y = land.y;
  }
  const spec = ENEMIES[kind];
  // 체력 성장: hpGrowthFrom초(없으면 0)부터 90초마다 hpGrowthPer90s씩(나방 + v0.21 새 적). 처음 나오는 순간은 설계 체력 그대로다.
  const growth = spec.hpGrowthPer90s ? Math.floor(Math.max(0, state.t - (spec.hpGrowthFrom || 0)) / 90) * spec.hpGrowthPer90s : 0;
  // v0.20 깊은 밤: 보통 적 체력 ×enemyHp(나방은 ×mothHp) · 걷는 속도 ×enemySpeed(직접 정한 체력·속도(overrides)는 부르는 쪽이 맞춘다. 중간 보스는 midboss.js)
  // v0.21: 밤이 깊어질수록 새로 나오는 적이 단단하다(진행표 hpCurve, 아래 hpCurveScale)
  const hp = (spec.hp + growth) * deepScale(state, kind === 'moth' ? 'mothHp' : 'enemyHp') * hpCurveScale(state, kind);
  // 난수는 예전과 같은 순서로 뽑는다(첫 쿨다운 → 흔들림 위상): 옛 적의 시드별 판이 바뀌지 않게
  const cooldown = kind === 'biter' ? state.rng.range(0.6, 1.6) : spec.firstCooldown ? state.rng.range(spec.firstCooldown[0], spec.firstCooldown[1]) : 1;
  const wobble = state.rng.range(0, Math.PI * 2);
  const enemy = {
    id: newId(state),
    kind,
    x,
    y,
    radius: spec.radius,
    hp,
    maxHp: hp,
    speed: spec.speed * deepScale(state, 'enemySpeed') * actSpeedScale(state),
    state: ENEMY_START[kind] || 'walk',
    timer: 0,
    cooldown,
    flash: 0,
    stun: 0,
    kvx: 0,
    kvy: 0,
    // 흔들림 위상(숫자). v0.21 밤거미·도깨비불·멧돼지는 그림 계약의 문자열 상태를 쓴다(beasts.js BEAST_PHASE, 상태 안 시간은 t)
    phase: BEAST_PHASE[kind] ?? STEP_MOB_PHASE[kind] ?? wobble,
    ...(BEAST_PHASE[kind] || STEP_MOB_PHASE[kind] ? { t: 0, wobble } : null),
    ...(kind === 'wisp' ? { ringR: spec.ringR } : null),
    facing: 1,
    dead: false,
    ...overrides,
  };
  state.enemies.push(enemy);
  emit(state, 'enemySpawned', { kind, x, y, id: enemy.id });
  return enemy;
}

// v0.21 적 체력 곡선(Core-R): 진행표 hpCurve([시각, 배율], 사이는 선형)를 새로 나오는 적·우두머리 체력에 곱한다.
// 10분 판에서 피오 쪽 힘(레벨·무기·장비)이 6분 무렵 다 차오르므로, 적이 그 뒤로도 단단해져야 3막이 위험해진다.
// hpCurveSkip 종류(빛갉이)는 곱하지 않는다(등대 꺼짐이 몰려 생기지 않게: 3막은 무리 수로 압박한다). 표가 없는 밤(나루)은 1.
// 직접 정한 체력(overrides: 중간 보스·가르치기 꼬리물이 등)은 부르는 쪽 값 그대로다.
// v0.22(Core-A): 밤 시계(판 시간)로 읽는다. 장수풍뎅이전(보스가 나온 뒤)은 hpBoss(있으면) — 막이 일찍 시작해도 뛰지 않고,
// 보스를 끌어도 표 끝(정점)까지 계속 오른다.
export function hpCurveScale(state, kind = null) {
  const timeline = state.night && state.night.timeline;
  const table = timeline && timeline.hpCurve;
  if (!table || (kind && timeline.hpCurveSkip && timeline.hpCurveSkip.includes(kind))) return 1;
  if (state.boss && timeline.hpBoss !== undefined) return timeline.hpBoss;
  const t = state.t;
  if (t <= table[0][0]) return table[0][1];
  for (let i = 0; i < table.length - 1; i++) {
    const [t0, v0] = table[i];
    const [t1, v1] = table[i + 1];
    if (t < t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return table[table.length - 1][1];
}

// v0.21 막 속도 배율(ACTS[n].speed): 2막·3막에 새로 나오는 적은 더 빠르다(막이 바뀌는 게 몸으로 느껴지게). 막이 없는 밤·1막은 1.
// 보스가 온 뒤에는 bossSpeed(있으면): 멈춰 서서 싸우는 보스전에 빠른 떼가 겹치지 않게.
// v0.22(Core-A): 진행표 speedCurve가 있으면 밤 시계로 읽는다(막이 일찍 시작해도 뛰지 않는다). 장수풍뎅이전은 TIMELINE.bossSpeed.
export function actSpeedScale(state) {
  const timeline = state.night && state.night.timeline;
  if (timeline && timeline.speedCurve) {
    if (state.boss && timeline.bossSpeed !== undefined) return timeline.bossSpeed;
    const curve = timeline.speedCurve;
    const t = state.t;
    if (t <= curve[0][0]) return curve[0][1];
    for (let i = 0; i < curve.length - 1; i++) {
      const [t0, v0] = curve[i];
      const [t1, v1] = curve[i + 1];
      if (t < t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
    return curve[curve.length - 1][1];
  }
  const acts = state.night && state.night.acts;
  if (!acts || !state.act || state.act <= 1) return 1;
  const act = acts.find(item => item.n === state.act);
  if (!act) return 1;
  if (state.boss && act.bossSpeed !== undefined) return act.bossSpeed;
  return act.speed || 1;
}

// 피오 주변 고리(화면 밖)에서 생성한다. 월드 밖이면 다른 각도를 고른다.
export function spawnAround(state, kind, minR = 480, maxR = 560, overrides = {}) {
  const { player, world } = state;
  const sameSide = Boolean(state.terrain); // 나루: 적은 강을 못 건너므로 피오와 같은 기슭에서 나온다
  for (let attempt = 0; attempt < (sameSide ? 16 : 10); attempt++) {
    const angle = state.rng.range(0, Math.PI * 2);
    const r = state.rng.range(minR, maxR);
    const x = player.x + Math.cos(angle) * r;
    const y = player.y + Math.sin(angle) * r;
    if (!(x > -30 && x < world.width + 30 && y > -30 && y < world.height + 30)) continue;
    // 나루: 땅 적은 피오와 같은 기슭에서 나온다(강 건너편에서 생기면 한참 돌아와야 한다).
    if (sameSide && attempt < 12 && (sideOf(state, y) !== sideOf(state, player.y) || blocked(state, x, y, TERRAIN_GROUND))) continue;
    return spawnEnemy(state, kind, x, y, overrides);
  }
  const angle = state.rng.range(0, Math.PI * 2);
  return spawnEnemy(state, kind,
    clamp(player.x + Math.cos(angle) * minR, -20, world.width + 20),
    clamp(player.y + Math.sin(angle) * minR, -20, world.height + 20), overrides);
}

// v0.19 우두머리: 그 종류의 큰 녀석(체력 ×hpMult, 반지름 ×1.6, 속도 ×0.9). 머리 위 체력 막대·금빛 테는 enemy.elite로 그린다.
// v0.28 aura = 품은 속성(쓰러뜨리면 그 속성이 든 상자. 색은 그림이 enemy.aura를 읽는다)
export function spawnElite(state, kind, minR = 430, maxR = 500, aura = null) {
  const spec = ENEMIES[kind];
  // v0.20 깊은 밤: 우두머리도 보통 적 배율(DIFFICULTY.deep enemyHp · enemySpeed)
  const hp = spec.hp * (ELITE.hpMult[kind] || 10) * deepScale(state, 'enemyHp') * hpCurveScale(state, kind);
  const enemy = spawnAround(state, kind, minR, maxR, {
    elite: true,
    aura,
    hp,
    maxHp: hp,
    radius: spec.radius * ELITE.radiusMult,
    speed: spec.speed * ELITE.speedMult * deepScale(state, 'enemySpeed') * actSpeedScale(state),
  });
  if (enemy) emit(state, 'eliteSpawn', { kind, x: enemy.x, y: enemy.y, id: enemy.id, hp, aura });
  return enemy;
}

export function addHazard(state, kind, x, y, r, duration, extra = {}) {
  const hazard = { id: newId(state), kind, x, y, r, t: 0, dur: duration, resolved: false, after: 0.4, ...extra };
  state.hazards.push(hazard);
  if (!extra.quiet) emit(state, 'telegraph', { kind, x, y, r, dur: duration }); // quiet: 여럿을 한꺼번에 놓는 특기는 moveWarn 하나로 알린다
  return hazard;
}

export function updateHazards(state, dt) {
  for (let i = state.hazards.length - 1; i >= 0; i--) {
    const hazard = state.hazards[i];
    hazard.t += dt;
    if (!hazard.resolved && hazard.t >= hazard.dur) {
      hazard.resolved = true;
      resolveHazard(state, hazard);
    }
    if (hazard.resolved && hazard.t >= hazard.dur + hazard.after) state.hazards.splice(i, 1);
  }
}

function resolveHazard(state, hazard) {
  const { player } = state;
  // 예고 중에 재덩이를 쓰러뜨리면 내려찍기는 불발한다(쓰러뜨린 보상).
  if (hazard.owner && !state.enemies.some(enemy => enemy.id === hazard.owner && !enemy.dead)) {
    emit(state, 'hazardFizzle', { kind: hazard.kind, x: hazard.x, y: hazard.y });
    return;
  }
  const r = hazard.r + PLAYER.radius * 0.6;
  if (dist2(player.x, player.y, hazard.x, hazard.y) < r * r) hurtPlayer(state, hazard.kind);
  if (hazard.kind === 'burrDrop') fireSpines(state, hazard.x, hazard.y, hazard.spines, hazard.aim, 'burr', hazard.speed, hazard.life); // v0.33 밤송이 비
  if (hazard.kind === 'slam') {
    // 원 안의 가장 앞쪽 주민부터 떨어진다.
    const index = state.line.findIndex(villager => dist2(villager.x, villager.y, hazard.x, hazard.y) < hazard.r * hazard.r);
    if (index >= 0) dropFrom(state, index, 'slam');
  }
  emit(state, 'hazardImpact', { kind: hazard.kind, x: hazard.x, y: hazard.y, r: hazard.r });
}

function tailTarget(state) {
  return state.line.length ? state.line[state.line.length - 1] : state.player;
}

// 켜진 등롱 목록(매 틱 한 번). LANTERNS.lightR 안의 나방은 피오 등불처럼 느려진다.
function collectLitLanterns(state) {
  litNow.length = 0;
  const lanterns = state.lanterns;
  if (!lanterns || !lanterns.length) return;
  for (const lantern of lanterns) if (lantern.litUntil > state.t) litNow.push(lantern);
}

function inLitLantern(x, y) {
  const r2 = LANTERNS.lightR * LANTERNS.lightR;
  for (let i = 0; i < litNow.length; i++) if (dist2(x, y, litNow[i].x, litNow[i].y) < r2) return true;
  return false;
}

// 땅 적 한 걸음: (tx, ty) 쪽으로 step만큼. 나루에서는 돌다리로 돌아가고 물에 막히면 기슭을 따라 미끄러진다.
function stepToward(state, enemy, tx, ty, step) {
  const px = enemy.x;
  const py = enemy.y;
  let gx = tx;
  let gy = ty;
  if (state.terrain) {
    const goal = groundTarget(state, enemy, tx, ty);
    if (goal.stalled) return;
    gx = goal.x;
    gy = goal.y;
  }
  const dx = gx - enemy.x;
  const dy = gy - enemy.y;
  const d = Math.hypot(dx, dy);
  if (d > 1e-6) {
    const s = Math.min(step, d);
    enemy.x += (dx / d) * s;
    enemy.y += (dy / d) * s;
    if (Math.abs(dx) > 0.5) enemy.facing = dx > 0 ? 1 : -1;
  }
  if (state.terrain) settle(state, enemy, px, py, TERRAIN_GROUND);
}

export function updateEnemies(state, dt) {
  const { player } = state;
  const light = lanternRadius(state);
  const light2 = light * light;
  updateNets(state);
  collectLitLanterns(state);
  const vortex = state.lighthouse.vortex && state.t < state.lighthouse.vortex.until ? state.lighthouse.vortex : null;
  if (state.lighthouse.vortex && !vortex) state.lighthouse.vortex = null;
  const follow2 = GOLD.followRadius * GOLD.followRadius;
  const weaverRepel = state.experiment === 'weaver' && state.phase === 'playing';
  // v0.19 허수아비(도담 설치물): 그 둘레의 적은 허수아비를 노린다. 허수아비는 도담 판(state.builds)에만 있다.
  const taunting = Boolean(state.builds);
  updateWebs(state, dt); // v0.21 거미줄 판 나이 먹이기
  let following = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    enemy.flash = Math.max(0, enemy.flash - dt);
    // 중간 보스는 midboss.js가 움직인다(밀림 없음·기절 상한·자기 접촉 판정)
    if (enemy.midboss) continue;
    if (enemy.sleep > 0) enemy.sleep = Math.max(0, enemy.sleep - dt);
    // 소용돌이 등대: 폭발 뒤 반경 안 적을 등대 쪽으로 끌어당긴다.
    if (vortex) {
      const vx = vortex.x - enemy.x;
      const vy = vortex.y - enemy.y;
      const d2 = vx * vx + vy * vy;
      if (d2 < vortex.r * vortex.r && d2 > 400) {
        const d = Math.sqrt(d2);
        const ox = enemy.x;
        const oy = enemy.y;
        enemy.x += (vx / d) * EVOLVE.vortex.pull * dt;
        enemy.y += (vy / d) * EVOLVE.vortex.pull * dt;
        // 나루: 끌어당겨도 강을 건너지는 않는다(F4)
        if (state.terrain && enemy.kind !== 'owl') settle(state, enemy, ox, oy, TERRAIN_GROUND);
      }
    }
    // 등대 폭발 넉백
    if (enemy.kvx || enemy.kvy) {
      const kx = enemy.x;
      const ky = enemy.y;
      enemy.x += enemy.kvx * dt;
      enemy.y += enemy.kvy * dt;
      if (state.terrain && enemy.kind !== 'owl') settle(state, enemy, kx, ky, TERRAIN_GROUND);
      const decay = Math.exp(-6 * dt);
      enemy.kvx *= decay;
      enemy.kvy *= decay;
      if (Math.abs(enemy.kvx) + Math.abs(enemy.kvy) < 4) enemy.kvx = enemy.kvy = 0;
    }
    if (enemy.stun > 0) {
      enemy.stun -= dt;
      // 주민을 매단 부엉이는 얼어도 주민이 함께 매달려 있다
      if (enemy.carrying) hangCarried(enemy);
      continue;
    }
    // v0.15 연습 무리: 조는 나방은 움직이지 않고 닿아도 아프지 않다(practice.js가 깨운다).
    if (enemy.practice) continue;
    // v0.31 맞은 순간의 움찔(damage.markHit): 밀리는 것은 위에서 하고, 걷기만 잠깐 멈춘다
    if (enemy.stagger > 0 && enemy.phase !== 'air') { // v0.32 뛰어오른 메뚜기는 허공에 멈추지 않는다
      enemy.stagger -= dt;
      continue;
    }
    if (enemy.stallT > 0) enemy.stallT = Math.max(0, enemy.stallT - dt);
    const kind = enemy.kind;
    if (kind !== 'gnawer' && kind !== 'owl' && dist2(enemy.x, enemy.y, player.x, player.y) < follow2 && (kind !== 'moth' || !enemy.goal)) following++;
    // 허수아비 끌기: 주민을 매단 부엉이는 끌리지 않는다(보스·중간 보스는 적 목록 밖이거나 위에서 건너뛴다)
    const taunt = taunting && !enemy.carrying ? tauntAt(state, enemy.x, enemy.y) : null;
    if (taunting) enemy.taunted = Boolean(taunt);
    steerEnemy(state, enemy, dt, taunt, light2);
    // v0.17 다올의 빛 결계: 곁 34 안으로 들어온 나방을 밀어낸다(피오가 달려들면 여전히 닿는다).
    if (weaverRepel && kind === 'moth') {
      const rx = enemy.x - player.x;
      const ry = enemy.y - player.y;
      const rd = Math.hypot(rx, ry) || 1;
      if (rd < WEAVER.repelRadius) {
        const push = Math.min(WEAVER.repelRadius - rd, WEAVER.repelSpeed * dt);
        const ox = enemy.x;
        const oy = enemy.y;
        enemy.x += (rx / rd) * push;
        enemy.y += (ry / rd) * push;
        // v0.20 나루: 다리 위 다올이 결계로 나방을 강물로 밀지 않는다(Core-N)
        if (state.terrain) settle(state, enemy, ox, oy, TERRAIN_GROUND);
      }
    }
    // 몸통 접촉 피해: 다가오는 모습이 곧 위협(예고 문법 대상 아님). 돌진 중 꼬리물이는 예고된 공격으로 따로 기록한다.
    // v0.26 등대 불로 날아드는 나방은 닿아도 아프지 않다(불에 끌려가는 중)
    // v0.32 뛰어오른 메뚜기 · 화면 밖에서 기다리는 박쥐도 닿지 않는다(내려앉는 순간 · 날아드는 순간부터 아프다)
    if (enemy.state !== 'telegraph' && !ENEMY_HARMLESS.has(kind) && !enemy.dead && !enemy.flare && enemy.phase !== 'air' && enemy.phase !== 'wait') {
      const r = enemy.radius + PLAYER.hurtRadius;
      if (dist2(enemy.x, enemy.y, player.x, player.y) < r * r) {
        const cause = kind === 'biter' && enemy.state === 'dash' ? 'biterDash' : kind === 'boar' && enemy.phase === 'charge' ? 'boarCharge' : kind;
        if (hurtPlayer(state, cause)) {
          const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
          enemy.kvx = Math.cos(angle) * 160;
          enemy.kvy = Math.sin(angle) * 160;
        }
      }
    }
  }
  state.following = following;
  updateEnemyShots(state, dt);
}

// 종류별 한 틱 행동. taunt = 허수아비 { x, y, id } | null(있으면 피오·꼬리·등대 대신 그쪽을 노린다).
// light2 = 피오 등불 반지름²(나방 느려짐). 테스트는 가짜 허수아비로 이 함수를 직접 부른다.
export function steerEnemy(state, enemy, dt, taunt = null, light2 = lanternRadius(state) ** 2) {
  const kind = enemy.kind;
  if (kind === 'moth') updateMoth(state, enemy, dt, light2, taunt);
  else if (kind === 'biter') updateBiter(state, enemy, dt, taunt);
  else if (kind === 'lump') updateLump(state, enemy, dt, taunt);
  else if (kind === 'gnawer') updateGnawer(state, enemy, dt, taunt);
  else if (kind === 'burr') updateBurr(state, enemy, dt, taunt);
  else if (kind === 'apple' || kind === 'worm' || kind === 'spiderling') updateChaser(state, enemy, dt, taunt);
  else if (kind === 'owl') updateOwl(state, enemy, dt, taunt);
  // v0.21 새 적(beasts.js). 장판 느려짐은 여기서 넘긴다(beasts.js는 이 파일을 읽지 않는다)
  else if (kind === 'spider') updateSpider(state, enemy, dt, taunt, fieldSlow(enemy, state.t));
  else if (kind === 'wisp') updateWisp(state, enemy, dt, taunt, fieldSlow(enemy, state.t));
  else if (kind === 'boar') updateBoar(state, enemy, dt, taunt, fieldSlow(enemy, state.t));
  // v0.32 단계의 새 몹(stepMobs.js)
  else if (kind === 'hopper') updateHopper(state, enemy, dt, taunt, fieldSlow(enemy, state.t));
  else if (kind === 'bat') updateBat(state, enemy, dt, taunt, fieldSlow(enemy, state.t));
  else if (kind === 'starbug') updateStarbug(state, enemy, dt, taunt, fieldSlow(enemy, state.t));
  else if (kind === 'spiderEgg') updateSpiderEgg(state, enemy, dt);
}

// 은실 그물: 안에 들어온 적은 그물이 사라질 때까지 묶인다.
function updateNets(state) {
  if (!state.nets.length) return;
  state.nets = state.nets.filter(net => net.until > state.t);
  for (const net of state.nets) {
    const left = net.until - state.t;
    for (const enemy of state.grid.query(net.x, net.y, net.r + 24, neighbors)) {
      if (enemy.dead || dist2(enemy.x, enemy.y, net.x, net.y) > net.r * net.r) continue;
      enemy.stun = Math.max(enemy.stun, left);
      enemy.netted = net.until; // 그물에 묶인 시각까지(렌더는 state.t와 비교)
    }
  }
}

function updateMoth(state, moth, dt, light2, taunt) {
  const { player } = state;
  // v0.26 등대 불길(flare.js): 불에 끌리는 나방은 곧장 날아들어 탄다(다른 길보다 먼저)
  if (moth.flare && flareStep(state, moth, dt)) return;
  if (moth.elite) eliteSummon(state, moth, dt);
  // v0.21 막 사이 숨 고르기(director.startActBreak): 쉼표 동안 나방은 빛을 피해 피오 바깥쪽으로 물러난다(그림은 흐리게)
  if (moth.retreatUntil > state.t) {
    const rx = moth.x - player.x;
    const ry = moth.y - player.y;
    const rd = Math.hypot(rx, ry) || 1;
    const step = moth.speed * ACT_BREAK.retreat * dt;
    moth.x += (rx / rd) * step;
    moth.y += (ry / rd) * step;
    moth.facing = rx > 0 ? 1 : -1;
    return;
  }
  // v0.19 물결 3 「나방 떼 돌진」: 띠를 지어 정해진 방향으로 곧게 가로지른다(그동안 피오를 쫓지 않고 되부름도 없다).
  if (moth.streamUntil > state.t) {
    const sx = moth.x;
    const sy = moth.y;
    moth.x += moth.streamVx * dt;
    moth.y += moth.streamVy * dt;
    moth.facing = moth.streamVx > 0 ? 1 : -1;
    // v0.20 나루: 띠는 기슭을 따라 달리고 강 위로는 못 난다(기슭을 따라 미끄러진다)
    if (state.terrain) settle(state, moth, sx, sy, TERRAIN_GROUND);
    return;
  }
  const target = taunt || player;
  let dx = target.x - moth.x;
  let dy = target.y - moth.y;
  let distance = Math.hypot(dx, dy) || 1;
  // v0.14 실험 A: 나방은 빛실의 빛에 끌려 실 가운데로 모인다(원을 그리면 떼가 원 안으로 들어온다). 피오가 아주 가까우면 피오를 쫓는다.
  const thread = state.thread;
  moth.lured = false;
  if (!taunt && thread && thread.lureOn && !moth.goal && !moth.scripted && distance > THREAD.lurePlayerRange) {
    const lx = thread.lureX - moth.x;
    const ly = thread.lureY - moth.y;
    const ld = Math.hypot(lx, ly) || 1;
    if (ld < THREAD.lureRange) {
      // 빛실에 끌려가는 나방은 사격을 피한다(고리로 감을 몫). 피오에게 바짝(70 안) 오면 쏠 수 있다.
      // QA 4차: 피오 근처 면역을 조금만 늘려도(0.3초 기억) 끌려 모인 큰 떼가 한꺼번에 덮쳐 봇 클리어가 87% → 0%가 됐다.
      moth.lured = true;
      dx = lx;
      dy = ly;
      distance = ld;
    }
  }
  // 장날: 새로 생긴 나방은 반딧불 고리로 몰려간다. 피오가 가까이 오면 피오를 쫓는다(그래서 주민을 데려가면 떼가 따라온다).
  if (moth.goal === 'market' && !taunt) {
    const event = state.event;
    if (!eventActive(state, 'market') || distance < EVENTS.market.retargetR) {
      moth.goal = null;
    } else {
      dx = event.x - moth.x;
      dy = event.y - moth.y;
      const toRing = Math.hypot(dx, dy) || 1;
      // 고리 둘레(반경의 1.3배)를 맴돈다.
      if (toRing < event.r * 1.3) {
        const tx = -dy / toRing;
        const ty = dx / toRing;
        dx = tx * toRing;
        dy = ty * toRing;
      }
      distance = toRing;
    }
  }
  // 나루: 안개 강 위로는 나방도 못 건넌다. 강 건너 피오는 돌다리를 거쳐 쫓는다(배다리 앞에서 잠깐 머뭇).
  let mpx = 0;
  let mpy = 0;
  if (state.terrain && !moth.goal) {
    mpx = moth.x;
    mpy = moth.y;
    const goal = groundTarget(state, moth, target.x, target.y, true);
    if (goal.stalled) return;
    if (moth.routing) {
      dx = goal.x - moth.x;
      dy = goal.y - moth.y;
      distance = Math.hypot(dx, dy) || 1;
    }
  }
  // 너무 멀어진 나방은 화면 밖 고리로 다시 데려온다(맵 구석에 쌓이지 않게).
  if (distance > 760 && !moth.scripted && !moth.goal && !moth.routing && !taunt) {
    // 나루: 피오와 같은 기슭의 고리로만 되부른다(강 건너로 순간이동하지 않게, F2)
    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = state.rng.range(0, Math.PI * 2);
      const x = clamp(player.x + Math.cos(angle) * 520, -20, state.world.width + 20);
      const y = clamp(player.y + Math.sin(angle) * 520, -20, state.world.height + 20);
      if (state.terrain && attempt < 11 && (sideOf(state, y) !== sideOf(state, player.y) || blocked(state, x, y, TERRAIN_GROUND))) continue;
      const spot = state.terrain ? projectToLand(state, x, y, TERRAIN_GROUND, player.y) : { x, y };
      moth.x = spot.x;
      moth.y = spot.y;
      break;
    }
    moth.routing = false;
    return;
  }
  // 빛: 피오 등불(옛 규칙 그대로) 안이거나 v0.19 켜진 등롱 빛 안이면 느려진다(겹쳐도 한 번만)
  const lightD2 = taunt ? dist2(moth.x, moth.y, player.x, player.y) : dx * dx + dy * dy;
  const inLight = lightD2 < light2 || (litNow.length > 0 && inLitLantern(moth.x, moth.y));
  // 물결 1 「나방 포위」: 원으로 나타난 나방은 formUntil까지 느리게 좁혀 온다
  const form = moth.formUntil > state.t ? moth.formScale : 1;
  const speed = moth.speed * (inLight ? ENEMIES.moth.lightSlow : 1) * (moth.speedScale || 1) * form * fieldSlow(moth, state.t) * (moth.tangledUntil > state.t ? THREAD.tangle.slow : 1);
  const wobble = Math.sin(state.t * 3.1 + moth.phase) * 0.35;
  let mx = dx / distance - (dy / distance) * wobble;
  let my = dy / distance + (dx / distance) * wobble;
  // 가벼운 분리: 겹친 이웃을 밀어내 한 점으로 뭉치지 않게 한다.
  for (const other of state.grid.query(moth.x, moth.y, 22, neighbors)) {
    if (other === moth || other.dead) continue;
    const ox = moth.x - other.x;
    const oy = moth.y - other.y;
    const d2 = ox * ox + oy * oy;
    if (d2 > 0.01 && d2 < 400) {
      const d = Math.sqrt(d2);
      mx += (ox / d) * (20 - d) * 0.06;
      my += (oy / d) * (20 - d) * 0.06;
    }
  }
  const length = Math.hypot(mx, my) || 1;
  moth.x += (mx / length) * speed * dt;
  moth.y += (my / length) * speed * dt;
  moth.facing = dx > 0 ? 1 : -1;
  if (state.terrain && !moth.goal) settle(state, moth, mpx, mpy, TERRAIN_GROUND);
}

// 큰 나방(우두머리): every초마다 둘레에 작은 나방 count마리를 부른다(동시 상한을 넘으면 덜 나온다).
function eliteSummon(state, moth, dt) {
  const spec = ELITE.mothSummon;
  moth.summonCd = (moth.summonCd ?? spec.first) - dt;
  // v0.21 막 사이 쉼표 동안은 졸개도 부르지 않는다(새 적이 나오지 않는 숨 고르기)
  if (moth.summonCd > 0 || state.phase !== 'playing' || (state.actBreak && state.t < state.actBreak.until)) return;
  moth.summonCd = spec.every;
  let count = 0;
  for (let i = 0; i < spec.count; i++) {
    const a = (i / spec.count) * Math.PI * 2 + moth.phase;
    if (spawnEnemy(state, 'moth', moth.x + Math.cos(a) * spec.r, moth.y + Math.sin(a) * spec.r)) count++;
  }
  if (count) emit(state, 'eliteSummon', { id: moth.id, x: moth.x, y: moth.y, count });
}

function updateBiter(state, biter, dt, taunt) {
  const spec = ENEMIES.biter;
  const target = tailTarget(state);
  biter.cooldown -= dt;
  if (biter.state === 'approach' || biter.state === 'recover') {
    // v0.19 허수아비에 끌린 꼬리물이는 꼬리 대신 허수아비로 곧장 간다(덮치지 않는다)
    if (taunt) {
      stepToward(state, biter, taunt.x, taunt.y, biter.speed * fieldSlow(biter, state.t) * dt);
      return;
    }
    const px = biter.x;
    const py = biter.y;
    if (state.terrain) {
      // 나루: 꼬리가 강 건너면 돌다리를 거쳐 간다(배다리 앞에서는 잠깐 서성인다).
      const goal = groundTarget(state, biter, target.x, target.y);
      if (biter.routing || goal.stalled) {
        if (!goal.stalled) {
          const gx = goal.x - biter.x;
          const gy = goal.y - biter.y;
          const gd = Math.hypot(gx, gy) || 1;
          const slow = fieldSlow(biter, state.t);
          biter.x += (gx / gd) * biter.speed * slow * dt;
          biter.y += (gy / gd) * biter.speed * slow * dt;
          biter.facing = gx > 0 ? 1 : -1;
          settle(state, biter, px, py, TERRAIN_GROUND);
        }
        return;
      }
    }
    const dx = target.x - biter.x;
    const dy = target.y - biter.y;
    const distance = Math.hypot(dx, dy) || 1;
    // 꼬리에서 120 정도 떨어진 거리를 유지하며 맴돈다.
    const desired = biter.state === 'recover' ? 200 : 120;
    const toward = distance > desired ? 1 : -0.6;
    const orbit = 0.7;
    const mx = (dx / distance) * toward - (dy / distance) * orbit;
    const my = (dy / distance) * toward + (dx / distance) * orbit;
    const length = Math.hypot(mx, my) || 1;
    const speed = biter.speed * (biter.state === 'recover' ? 0.7 : 1);
    biter.x += (mx / length) * speed * dt;
    biter.y += (my / length) * speed * dt;
    biter.facing = dx > 0 ? 1 : -1;
    if (state.terrain) settle(state, biter, px, py, TERRAIN_GROUND);
    if (biter.state === 'recover' && biter.cooldown <= 0) biter.state = 'approach';
    if (biter.state === 'approach' && biter.cooldown <= 0 && distance < spec.aimRange && state.phase === 'playing') {
      // 예고: 지금 꼬리 위치를 겨눠 방향을 고정한다.
      biter.state = 'telegraph';
      biter.timer = spec.telegraph;
      // 꼬리는 피오와 같은 속도로 움직이므로 예고+돌진 시간만큼 앞을 겨눈다(방향을 바꾸면 피할 수 있다).
      const travel = spec.telegraph + distance / spec.dashSpeed;
      const px = target.x + state.player.vx * travel * spec.lead - biter.x;
      const py = target.y + state.player.vy * travel * spec.lead - biter.y;
      const aimDistance = Math.hypot(px, py) || 1;
      const length2 = Math.min(420, aimDistance + 50);
      biter.dirX = px / aimDistance;
      biter.dirY = py / aimDistance;
      biter.aimX = biter.x + biter.dirX * length2;
      biter.aimY = biter.y + biter.dirY * length2;
      biter.dashTime = length2 / spec.dashSpeed;
      emit(state, 'telegraph', { kind: 'biter', x: biter.x, y: biter.y, tx: biter.aimX, ty: biter.aimY, dur: spec.telegraph });
    }
  } else if (biter.state === 'telegraph') {
    biter.timer -= dt;
    if (biter.timer <= 0) {
      biter.state = 'dash';
      biter.timer = biter.dashTime;
      biter.hitDone = false;
      emit(state, 'biterDash', { x: biter.x, y: biter.y });
    }
  } else if (biter.state === 'dash') {
    biter.timer -= dt;
    const px = biter.x;
    const py = biter.y;
    biter.x += biter.dirX * spec.dashSpeed * dt;
    biter.y += biter.dirY * spec.dashSpeed * dt;
    // 물에 막히면 돌진이 기슭에서 끝난다(강이 꼬리를 지켜 준다).
    if (state.terrain && settle(state, biter, px, py, TERRAIN_GROUND)) biter.timer = Math.min(biter.timer, 0);
    if (!biter.hitDone) {
      const reach = (spec.radius + LINE.villagerRadius + spec.hitSlack) ** 2;
      const index = state.line.findIndex(villager => dist2(villager.x, villager.y, biter.x, biter.y) < reach);
      if (index >= 0) {
        biter.hitDone = true;
        dropFrom(state, index, 'biter');
      }
    }
    if (biter.timer <= 0) {
      biter.state = 'recover';
      // 줄이 길면 다음 덮치기까지가 짧다(긴 줄일수록 꼬리가 바빠진다).
      biter.cooldown = state.line.length >= spec.longLineAt ? spec.cooldownLongLine : spec.cooldown;
    }
  }
}

function updateLump(state, lump, dt, taunt) {
  const spec = ENEMIES.lump;
  const { player } = state;
  // 큰 재덩이(우두머리)는 내려찍기 반지름·발동 거리가 ×1.4
  const reachScale = lump.elite ? ELITE.slamMult : 1;
  const triggerRange = spec.triggerRange * reachScale;
  lump.cooldown -= dt;
  if (lump.state === 'walk') {
    const dx = player.x - lump.x;
    const dy = player.y - lump.y;
    const distance = Math.hypot(dx, dy) || 1;
    const px = lump.x;
    const py = lump.y;
    // v0.19 허수아비에 끌리면 허수아비 쪽으로 걷는다(내려찍기는 여전히 피오·주민 곁에서만)
    const tx = taunt ? taunt.x : player.x;
    const ty = taunt ? taunt.y : player.y;
    const goal = state.terrain ? groundTarget(state, lump, tx, ty) : { x: tx, y: ty, stalled: false };
    if (!goal.stalled) {
      const gx = goal.x - lump.x;
      const gy = goal.y - lump.y;
      const gd = Math.hypot(gx, gy) || 1;
      const slow = fieldSlow(lump, state.t);
      const step = Math.min(lump.speed * slow * dt, taunt ? Math.max(0, gd - lump.radius) : Infinity);
      lump.x += (gx / gd) * step;
      lump.y += (gy / gd) * step;
      if (state.terrain) settle(state, lump, px, py, TERRAIN_GROUND);
    }
    lump.facing = (taunt ? taunt.x - lump.x : dx) > 0 ? 1 : -1;
    const nearVillager = state.line.some(villager => dist2(villager.x, villager.y, lump.x, lump.y) < triggerRange * triggerRange);
    if (lump.cooldown <= 0 && (distance < triggerRange || nearVillager) && state.phase === 'playing') {
      lump.state = 'telegraph';
      lump.timer = spec.telegraph;
      addHazard(state, 'slam', lump.x, lump.y, spec.slamRadius * reachScale, spec.telegraph, { owner: lump.id, elite: Boolean(lump.elite) });
    }
  } else if (lump.state === 'telegraph') {
    lump.timer -= dt;
    if (lump.timer <= 0) {
      lump.state = 'walk';
      lump.cooldown = spec.cooldown;
      emit(state, 'slam', { x: lump.x, y: lump.y, r: spec.slamRadius * reachScale, elite: Boolean(lump.elite) });
    }
  }
}

// v0.19 빛갉이: 등대로 기어가 등대 몸에 붙으면(state 'gnaw') 초당 gnawDps씩 불빛을 갉는다. 밀려나면 다시 기어간다.
function updateGnawer(state, gnawer, dt, taunt) {
  const spec = ENEMIES.gnawer;
  const lighthouse = state.lighthouse;
  const tx = taunt ? taunt.x : lighthouse.x;
  const ty = taunt ? taunt.y : lighthouse.y;
  const dx = tx - gnawer.x;
  const dy = ty - gnawer.y;
  const distance = Math.hypot(dx, dy) || 1;
  const hold = taunt ? gnawer.radius : spec.attachR + gnawer.radius * 0.5;
  if (!taunt && distance <= hold + 0.5) {
    if (gnawer.state !== 'gnaw') {
      gnawer.state = 'gnaw';
      gnawer.gnawAt = state.t;
      emit(state, 'gnawStart', { id: gnawer.id, x: gnawer.x, y: gnawer.y });
    }
    gnawer.facing = dx > 0 ? 1 : -1;
    damageLighthouse(state, (gnawer.gnaw ?? spec.gnawDps) * dt, 'gnaw', BEACON.gnawMax * dt); // 습격 떼(raid.js)는 수가 많은 대신 한 마리가 조금씩 갉는다
    return;
  }
  gnawer.state = 'crawl';
  stepToward(state, gnawer, tx, ty, Math.min(gnawer.speed * fieldSlow(gnawer, state.t) * dt, Math.max(0, distance - hold)));
}

// v0.19 밤송이: 피오와 keepMin~keepMax를 지키다 fireRange 안이면 부풀어(telegraph초, state 'charge') 가시를 사방으로 쏜다.
// 허수아비에 끌리면 허수아비로 걸어가고 쏘지 않는다.
function updateBurr(state, burr, dt, taunt) {
  const spec = ENEMIES.burr;
  burr.cooldown -= dt;
  const count = burr.elite ? ELITE.burrSpines : spec.spines;
  if (burr.state === 'charge') {
    burr.timer -= dt;
    if (burr.timer <= 0) {
      fireSpines(state, burr.x, burr.y, count, burr.aim || 0, 'burr');
      emit(state, 'burrFire', { id: burr.id, x: burr.x, y: burr.y, count, elite: Boolean(burr.elite) });
      burr.state = 'walk';
      burr.cooldown = spec.cooldown;
    }
    return;
  }
  const { player } = state;
  if (taunt) {
    stepToward(state, burr, taunt.x, taunt.y, Math.min(burr.speed * fieldSlow(burr, state.t) * dt, Math.max(0, Math.hypot(taunt.x - burr.x, taunt.y - burr.y) - burr.radius)));
    return;
  }
  const dx = player.x - burr.x;
  const dy = player.y - burr.y;
  const distance = Math.hypot(dx, dy) || 1;
  burr.facing = dx > 0 ? 1 : -1;
  // 거리 지키기: 멀면 다가오고 너무 가까우면 물러난다(그 사이에서는 멈춰 선다)
  let move = 0;
  if (distance > spec.keepMax) move = 1;
  else if (distance < spec.keepMin) move = -0.7;
  if (move) {
    const step = burr.speed * Math.abs(move) * fieldSlow(burr, state.t) * dt;
    const aim = move > 0 ? 1 : -1;
    stepToward(state, burr, burr.x + (dx / distance) * aim * 40, burr.y + (dy / distance) * aim * 40, step);
    // 맵 밖으로 물러나지 않게
    burr.x = clamp(burr.x, 20, state.world.width - 20);
    burr.y = clamp(burr.y, 30, state.world.height - 20);
  }
  if (burr.cooldown <= 0 && distance <= spec.fireRange && state.phase === 'playing') {
    burr.state = 'charge';
    burr.timer = spec.telegraph;
    burr.aim = state.rng.range(0, (Math.PI * 2) / count);
    emit(state, 'burrCharge', { id: burr.id, x: burr.x, y: burr.y, count, dur: spec.telegraph, elite: Boolean(burr.elite) });
  }
}

// v0.19 썩은 사과·애벌레: 피오(허수아비에 끌리면 허수아비)를 곧장 쫓는다. 같은 종류끼리는 살짝 밀어내 한 점에 겹치지 않는다.
function updateChaser(state, enemy, dt, taunt) {
  const target = taunt || state.player;
  let gx = target.x;
  let gy = target.y;
  const px = enemy.x;
  const py = enemy.y;
  if (state.terrain) {
    const goal = groundTarget(state, enemy, target.x, target.y, true);
    if (goal.stalled) return;
    gx = goal.x;
    gy = goal.y;
  }
  const dx = gx - enemy.x;
  const dy = gy - enemy.y;
  const distance = Math.hypot(dx, dy) || 1;
  let mx = dx / distance;
  let my = dy / distance;
  const near = enemy.radius * 2;
  for (const other of state.grid.query(enemy.x, enemy.y, near, neighbors)) {
    if (other === enemy || other.dead || other.kind !== enemy.kind) continue;
    const ox = enemy.x - other.x;
    const oy = enemy.y - other.y;
    const d2 = ox * ox + oy * oy;
    if (d2 > 0.01 && d2 < near * near) {
      const d = Math.sqrt(d2);
      mx += (ox / d) * (near - d) * 0.05;
      my += (oy / d) * (near - d) * 0.05;
    }
  }
  const length = Math.hypot(mx, my) || 1;
  const step = enemy.speed * fieldSlow(enemy, state.t) * dt;
  const stop = taunt ? Math.max(0, distance - enemy.radius) : Infinity;
  const s = Math.min(step, stop);
  enemy.x += (mx / length) * s;
  enemy.y += (my / length) * s;
  enemy.facing = dx > 0 ? 1 : -1;
  if (state.terrain) settle(state, enemy, px, py, TERRAIN_GROUND);
}

// ── v0.19 도둑 부엉이 ──
// 부엉이가 노릴 수 있는 주민: 이름 있는 주민·손주·장날 춤꾼·등대로 가는 아이·갇힌 주민은 노리지 않는다.
function owlCanTake(villager) {
  // v0.21 D6: 둥지에 내려앉은 것(villager.nest)은 다시 노리지 않는다(되찾을 시간을 지킨다)
  return !villager.named && !villager.kid && !villager.dancing && villager.status !== 'homing' && villager.cluster !== 'caged' && !villager.joining && !villager.nest;
}

// 목표: 피오 둘레(preferNear 안)의 길 잃은 주민 중 부엉이에게 가장 가까운 사람 → 줄 꼬리 → 먼 길 잃은 주민 중 가장 가까운 사람
// v0.21: 봉인 상자(길 잃은 것이든 줄 어디에 섰든)가 있으면 그중 부엉이에게 가장 가까운 것을 가장 먼저 노린다(설계 §2.4)
function owlTarget(state, owl) {
  if (owl.thief) return owlThiefTarget(state, owl); // v0.21 §5.1 봉인 도둑은 봉인만 노린다
  const seal = owlSealTarget(state, owl);
  if (seal) return seal;
  const { player } = state;
  const near2 = ENEMIES.owl.preferNear * ENEMIES.owl.preferNear;
  let best = null;
  let bestD = Infinity;
  let far = null;
  let farD = Infinity;
  for (const villager of state.lost) {
    if (!owlCanTake(villager)) continue;
    const d = dist2(villager.x, villager.y, owl.x, owl.y);
    if (dist2(villager.x, villager.y, player.x, player.y) <= near2) {
      if (d < bestD) {
        bestD = d;
        best = villager;
      }
    } else if (d < farD) {
      farD = d;
      far = villager;
    }
  }
  if (best) return best;
  const tail = state.line[state.line.length - 1];
  if (tail && owlCanTake(tail)) return tail;
  return far;
}

// v0.21 부엉이에게 가장 가까운 봉인 상자(state.lost·state.line). 없으면 null(봉인이 없는 판은 옛 목표 그대로).
function owlSealTarget(state, owl) {
  let best = null;
  let bestD = Infinity;
  for (const list of [state.lost, state.line]) {
    for (const box of list) {
      if (!box.seal || !owlCanTake(box)) continue;
      const d = dist2(box.x, box.y, owl.x, owl.y);
      if (d < bestD) {
        bestD = d;
        best = box;
      }
    }
  }
  return best;
}

// v0.21 §5.1 봉인 도둑 부엉이의 목표: 부른 상자(thiefFor)가 아직 채 갈 수 있으면 그 상자, 아니면 다른 봉인 상자. 없으면 null(떠난다).
function owlThiefTarget(state, owl) {
  for (const list of [state.lost, state.line]) {
    for (const box of list) if (box.id === owl.thiefFor && box.seal && owlCanTake(box)) return box;
  }
  return owlSealTarget(state, owl);
}

// v0.21 §5.1 예고 중인 도둑의 그림자 원을 노리는 상자 자리로 옮긴다(상자가 줄에 서는 중이거나 떨어져 있어도 따라간다. 맡겨 없어지면 그대로 둔다)
function owlThiefFollow(state, owl) {
  for (const list of [state.lost, state.line]) {
    for (const box of list) {
      if (box.id !== owl.targetId || !box.seal || box.nest) continue;
      owl.markX = box.x;
      owl.markY = box.y;
      return;
    }
  }
}

// v0.21 §5.1 도둑이 노릴 봉인이 아직 판에 있나(땅·줄, 둥지 제외). 줄에 막 서는 중(joining)처럼 잠깐 못 채는 때는 있는 것으로 본다(그동안은 맴돈다).
function owlThiefHasPrey(state) {
  for (const list of [state.lost, state.line]) for (const box of list) if (box.seal && !box.nest) return true;
  return false;
}

// v0.21 §5.1 노릴 봉인이 없어진 도둑(상자를 맡겼거나 둥지로 갔다)은 가장 가까운 가장자리로 날아가 사라진다(보상 없음, 사건 thiefLeave).
function owlLeave(state, owl, dt) {
  if (owl.state !== 'leave') {
    owl.state = 'leave';
    const dir = nearestEdgeDir(state, owl.x, owl.y);
    owl.dirX = dir.x;
    owl.dirY = dir.y;
    emit(state, 'thiefLeave', { id: owl.id, x: owl.x, y: owl.y });
  }
  owl.x += owl.dirX * owl.speed * dt;
  owl.y += owl.dirY * owl.speed * dt;
  owl.facing = owl.dirX >= 0 ? 1 : -1;
  const { width, height } = state.world;
  const out = ENEMIES.owl.edgeOut;
  if (owl.x < -out || owl.x > width + out || owl.y < -out || owl.y > height + out) {
    owl.dead = true;
    owl.escaped = true;
  }
}

function hangCarried(owl) {
  const villager = owl.carrying;
  villager.x = owl.x;
  villager.y = owl.y + ENEMIES.owl.hang;
}

// 가장 가까운 맵 가장자리 쪽 방향
function nearestEdgeDir(state, x, y) {
  const { width, height } = state.world;
  const options = [[x, -1, 0], [width - x, 1, 0], [y, 0, -1], [height - y, 0, 1]];
  let best = options[0];
  for (const option of options) if (option[0] < best[0]) best = option;
  return { x: best[1], y: best[2] };
}

function updateOwl(state, owl, dt, taunt) {
  const spec = ENEMIES.owl;
  if (owl.state === 'carry') {
    // v0.21 §5.1 봉인 상자는 무겁다: 상자를 든 부엉이는 META.seal.carryScale배로 느리게 난다(쫓아가 떨굴 틈이 생기게)
    const carry = spec.carrySpeed * (owl.carrying && owl.carrying.seal ? META.seal.carryScale : 1);
    owl.x += owl.dirX * carry * dt;
    owl.y += owl.dirY * carry * dt;
    owl.facing = owl.dirX >= 0 ? 1 : -1;
    hangCarried(owl);
    const { width, height } = state.world;
    const out = spec.edgeOut;
    if (owl.x < -out || owl.x > width + out || owl.y < -out || owl.y > height + out) owlEscape(state, owl);
    return;
  }
  if (owl.state === 'leave' || (owl.thief && owl.state !== 'mark' && !owlThiefHasPrey(state))) {
    owlLeave(state, owl, dt);
    return;
  }
  if (taunt) {
    owl.state = 'seek';
    flyToward(owl, taunt.x, taunt.y, owl.speed * dt, owl.radius);
    return;
  }
  if (owl.state === 'mark') {
    // 그림자 원(markX, markY, markR) 위에서 맴돈다. 끝나면 원 안의 주민을 챈다.
    owl.timer -= dt;
    // v0.21 §5.1 봉인 도둑: 그림자 원이 노리는 상자를 따라간다(움직이는 줄에서도 채 간다. 막으려면 예고 동안 쏘아 떨구거나 등대에 맡긴다)
    if (owl.thief && META.seal.thief.track) owlThiefFollow(state, owl);
    flyToward(owl, owl.markX, owl.markY - 6, (owl.thief ? owl.speed : spec.speed) * 1.5 * dt, 0);
    if (owl.timer <= 0) owlGrab(state, owl);
    return;
  }
  owl.retry = Math.max(0, (owl.retry || 0) - dt);
  const target = owl.retry > 0 ? null : owlTarget(state, owl);
  if (!target) {
    // 노릴 주민이 없으면 피오 둘레 높은 곳을 맴돈다
    const { player } = state;
    const a = state.t * 0.9 + owl.phase;
    flyToward(owl, player.x + Math.cos(a) * 170, player.y - 60 + Math.sin(a) * 90, owl.speed * 0.7 * dt, 0);
    owl.targetId = null;
    return;
  }
  owl.targetId = target.id;
  const d = Math.hypot(target.x - owl.x, target.y - owl.y);
  if (d <= (owl.thief ? META.seal.thief.reach : spec.reach)) {
    owl.state = 'mark';
    owl.timer = spec.mark;
    owl.markX = target.x;
    owl.markY = target.y;
    owl.markR = spec.markR;
    emit(state, 'owlMark', { id: owl.id, x: target.x, y: target.y, targetId: target.id, r: spec.markR, dur: spec.mark });
    return;
  }
  // 부엉이는 날아서 장판에 느려지지 않는다
  flyToward(owl, target.x, target.y, owl.speed * dt, 0);
}

function flyToward(owl, tx, ty, step, stopAt) {
  const dx = tx - owl.x;
  const dy = ty - owl.y;
  const d = Math.hypot(dx, dy);
  if (d <= stopAt || d < 1e-6) return;
  const s = Math.min(step, d - stopAt);
  owl.x += (dx / d) * s;
  owl.y += (dy / d) * s;
  if (Math.abs(dx) > 0.5) owl.facing = dx > 0 ? 1 : -1;
}

// 예고가 끝난 순간: 목표가 아직 원 안이면 그 주민, 아니면 원 안의 다른 주민(길 잃은 주민 먼저, 그다음 줄). 아무도 없으면 놓친다.
function owlGrab(state, owl) {
  const r = owl.markR + LINE.villagerRadius;
  // v0.21 §5.1 봉인 도둑은 원 안의 봉인 상자만 챈다(놓치면 다시 노린다)
  const inside = villager => owlCanTake(villager) && (!owl.thief || villager.seal) && dist2(villager.x, villager.y, owl.markX, owl.markY) <= r * r;
  let list = null;
  let index = state.lost.findIndex(villager => villager.id === owl.targetId && inside(villager));
  if (index >= 0) list = state.lost;
  if (!list) {
    index = state.line.findIndex(villager => villager.id === owl.targetId && inside(villager));
    if (index >= 0) list = state.line;
  }
  if (!list) {
    index = state.lost.findIndex(inside);
    if (index >= 0) list = state.lost;
  }
  if (!list) {
    for (let i = state.line.length - 1; i >= 0; i--) {
      if (inside(state.line[i])) {
        index = i;
        list = state.line;
        break;
      }
    }
  }
  if (!list) {
    owl.state = 'seek';
    owl.retry = ENEMIES.owl.retry;
    emit(state, 'owlMiss', { id: owl.id, x: owl.x, y: owl.y });
    return;
  }
  const fromLine = list === state.line;
  const [villager] = list.splice(index, 1);
  villager.status = 'carried';
  villager.joining = false;
  villager.dancing = false;
  owl.carrying = villager;
  owl.state = 'carry';
  const dir = nearestEdgeDir(state, owl.x, owl.y);
  owl.dirX = dir.x;
  owl.dirY = dir.y;
  hangCarried(owl);
  emit(state, 'owlGrab', { id: owl.id, x: owl.x, y: owl.y, villagerId: villager.id, fromLine, dirX: dir.x, dirY: dir.y, seal: villager.seal || null, thief: Boolean(owl.thief) });
  // v0.24(오너 테스트 #5): 노림·채 감 안내 줄(owlMark · owlGrab · owlGrabSeal)은 뺐다. 지금 할 일 줄이 "부엉이를 쏘아 사람을/상자를 되찾아!"를 말한다
  if (fromLine) state.lastDropAt = state.t; // HUD 줄 깜빡임(줄이 줄었다)
}

// 부엉이가 가장자리를 넘으면 사라진다. v0.21 D6: 나르던 봉인 상자·주민은 잃지 않고 가장자리 안쪽 둥지에 25초 남는다(loot.nestDrop).
// 잃음(stats.stolen·sealLost)과 "채 갔어" 안내는 둥지에서 사라질 때(loot.expireNests) 센다.
function owlEscape(state, owl) {
  const villager = owl.carrying;
  owl.carrying = null;
  owl.dead = true;
  owl.escaped = true;
  emit(state, 'owlEscape', { id: owl.id, x: owl.x, y: owl.y, villagerId: villager ? villager.id : null, seal: villager?.seal || null });
  if (villager) nestDrop(state, owl, villager);
}

// 쓰러진(또는 흩어진) 부엉이가 매달고 있던 주민은 그 자리에 길 잃은 주민으로 내려선다.
function releaseCarried(state, owl) {
  const villager = owl.carrying;
  owl.carrying = null;
  if (!villager) return;
  villager.status = 'lost';
  villager.cluster = null;
  villager.canRejoin = false;
  villager.x = clamp(owl.x, 30, state.world.width - 30);
  villager.y = clamp(owl.y + 8, 40, state.world.height - 30);
  if (state.terrain) {
    const land = projectToLand(state, villager.x, villager.y, 'person', villager.y);
    villager.x = land.x;
    villager.y = land.y;
  }
  villager.tx = villager.x;
  villager.ty = villager.y;
  // 렌더 보간(interp.js)이 매달려 있던 동안의 옛 자리에서 끌어오지 않게
  villager.px = villager.x;
  villager.py = villager.y;
  state.lost.push(villager);
  emit(state, 'owlDrop', { id: owl.id, x: villager.x, y: villager.y, villagerId: villager.id, seal: villager.seal || null });
}

// ── v0.19 적 탄(가시) ──
// (x, y)에서 count개를 사방으로 고르게(시작 각 offset) 쏜다. state.enemyShots가 cap을 넘으면 오래된 것부터 지운다.
export function fireSpines(state, x, y, count, offset = 0, from = 'burr', speed = SPINES.speed, life = SPINES.life) {
  const shots = state.enemyShots;
  for (let i = 0; i < count; i++) {
    const a = offset + (i / count) * Math.PI * 2;
    shots.push({ id: newId(state), x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life, r: SPINES.r, kind: 'spine', from });
  }
  if (shots.length > SPINES.cap) shots.splice(0, shots.length - SPINES.cap);
}

// 한 발(각 angle)만 쏜다(중간 보스 소용돌이)
export function fireSpine(state, x, y, angle, from = 'kingBurr', speed = SPINES.speed) {
  fireSpines(state, x, y, 1, angle, from, speed);
}

// 가시: 곧게 날아가 life초 뒤 사라진다. 피오에 닿으면 하트 1(무적 중이면 지나친다). 주민·설치물은 지나친다.
export function updateEnemyShots(state, dt) {
  const shots = state.enemyShots;
  if (!shots || !shots.length) return;
  const { player, world } = state;
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i];
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.life -= dt;
    if (shot.life <= 0 || shot.x < -60 || shot.y < -60 || shot.x > world.width + 60 || shot.y > world.height + 60) {
      shots.splice(i, 1);
      continue;
    }
    const r = (shot.r || SPINES.r) + PLAYER.hurtRadius;
    if (dist2(shot.x, shot.y, player.x, player.y) < r * r && hurtPlayer(state, shot.kind)) {
      emit(state, 'spineHit', { x: shot.x, y: shot.y, from: shot.from });
      shots.splice(i, 1);
    }
  }
}

// ── v0.19 처치 뒤처리(sim.stepNight가 죽은 적을 목록에서 지우기 직전에 부른다) ──
// 무기·폭발·빛실 등 어떤 길로 쓰러져도 여기 한곳에서 갈라지기(사과)·되찾기(부엉이)·상자(우두머리·중간 보스)를 처리한다.
// 보스 격파로 흩어진 적(dissolved)과 가장자리로 달아난 부엉이(escaped)는 보상이 없다.
export function settleEnemyDeaths(state) {
  const bossDown = Boolean(state.boss && state.boss.state === 'dead');
  for (const enemy of state.enemies) {
    if (!enemy.dead || enemy.settled) continue;
    enemy.settled = true;
    if (enemy.carrying) releaseCarried(state, enemy);
    // v0.21: 같은 틱에 다음 중간 보스가 나왔을 수 있다(왕거미가 오며 왕밤송이가 떠날 때) → 지금 중간 보스일 때만 비운다
    if (enemy.midboss && state.director.midboss === enemy) state.director.midboss = null;
    if (enemy.dissolved || enemy.escaped || bossDown) continue;
    if (enemy.kind === 'apple') splitApple(state, enemy);
    else if (enemy.kind === 'gnawer') state.stats.gnawersKilled = (state.stats.gnawersKilled || 0) + 1;
    if (enemy.elite && !enemy.raid) { // 습격의 큰 벌레는 대장이 아니다: 보상은 다 막은 뒤 등대 앞에 나온다
      state.stats.elites = (state.stats.elites || 0) + 1;
      dropChest(state, enemy.x, enemy.y, false, enemy.aura || null);
      emit(state, 'eliteKilled', { kind: enemy.kind, x: enemy.x, y: enemy.y, id: enemy.id, aura: enemy.aura || null });
    }
    if (enemy.guest) { dropChest(state, enemy.x, enemy.y, false); emit(state, 'guestKilled', { x: enemy.x, y: enemy.y, id: enemy.id, kind: enemy.kind }); continue; } // v0.32 5단계 마지막에 함께 나온 왕밤송이
    if (enemy.midboss) {
      // v0.21: 중간 보스가 둘(왕밤송이·왕거미). midbossDefeatedAt은 옛 소비자(결과 화면 "왕밤송이 m:ss")용 왕밤송이 시각만, 모두는 stats.midbosses.
      if (enemy.kind === 'kingBurr') state.stats.midbossDefeatedAt = state.t;
      const record = (state.stats.midbosses || []).find(item => item.id === enemy.id);
      if (record) record.defeatedAt = Math.round(state.t * 10) / 10;
      // 처치 공통 길: 금빛 상자(봉인 상자는 core-m이 이 자리에 붙인다). 빛 방울 50은 loot.dropLoot이 enemy.midboss를 보고 낸다(한 길만)
      dropChest(state, enemy.x, enemy.y, true);
      gainEmber(state, enemy.kind, enemy.x, enemy.y); // v0.27 삼켰던 등대 불씨
      emit(state, 'midbossKilled', { x: enemy.x, y: enemy.y, id: enemy.id, kind: enemy.kind });
    }
    // v0.21 봉인 상자(Core-M): 중간 보스(어떤 kind든)는 꼭, 우두머리는 25%. 중간 보스 수도 여기서 센다(엽전)
    if (enemy.midboss || (enemy.elite && !enemy.raid)) sealOnKill(state, enemy);
  }
  syncMidboss(state);
}

// 썩은 사과가 쓰러지면 애벌레 worms마리로 갈라져 사방으로 튄다.
function splitApple(state, apple) {
  const spec = ENEMIES.apple;
  for (let i = 0; i < spec.worms; i++) {
    const a = apple.phase + (i / spec.worms) * Math.PI * 2;
    const worm = spawnEnemy(state, 'worm', apple.x + Math.cos(a) * spec.wormSpread, apple.y + Math.sin(a) * spec.wormSpread);
    if (worm) {
      worm.kvx = Math.cos(a) * spec.wormPop;
      worm.kvy = Math.sin(a) * spec.wormPop;
    }
  }
  emit(state, 'appleSplit', { x: apple.x, y: apple.y, count: spec.worms });
}

// 중간 보스 그림·HUD용 거울(state.midboss). 적 목록 안의 중간 보스(state.director.midboss)를 틱 끝에 그대로 옮겨 적는다.
// 같은 객체를 두 번 보간하지 않도록(interp.js가 state.midboss와 state.enemies를 모두 옮긴다) 따로 둔다.
// 바깥에서 민 자리(피격 밀림 등)는 여기서 되돌린다: 중간 보스는 제 패턴으로만 움직인다.
// v0.21: kind로 구분한다('kingBurr' | 'queenSpider'). 왕거미 거울은 { kind, state: 'enter'|'walk'|'fanAim'|'fan'|'pullAim'|'pull'|'summon'|'recover',
// timer, timerMax, aim(부채·실 방향 라디안), targets(부채 덩이 자리), tx·ty(실 끝), phase2, hp, maxHp } + 공통 자리·반지름.
export function syncMidboss(state) {
  const enemy = state.director.midboss;
  if (!enemy || enemy.dead) {
    if (state.midboss) state.midboss = null;
    return;
  }
  if (enemy.holdX !== undefined) {
    enemy.x = enemy.holdX;
    enemy.y = enemy.holdY;
  }
  enemy.kvx = 0;
  enemy.kvy = 0;
  // 종류가 바뀌면(왕밤송이 → 왕거미) 거울을 새로 만든다(앞 종류의 패턴 칸이 남지 않게)
  if (state.midboss && state.midboss.kind !== enemy.kind) state.midboss = null;
  const mirror = state.midboss || (state.midboss = { id: enemy.id, kind: enemy.kind, name: enemy.name || MIDBOSS.name });
  mirror.id = enemy.id;
  mirror.x = enemy.x;
  mirror.y = enemy.y;
  mirror.hp = Math.max(0, enemy.hp);
  mirror.maxHp = enemy.maxHp;
  mirror.radius = enemy.radius;
  mirror.state = enemy.state;
  mirror.timer = enemy.timer;
  mirror.timerMax = enemy.timerMax;
  mirror.dirX = enemy.dirX;
  mirror.dirY = enemy.dirY;
  mirror.aimX = enemy.aimX;
  mirror.aimY = enemy.aimY;
  mirror.phase2 = Boolean(enemy.phase2);
  mirror.flash = enemy.flash;
  mirror.facing = enemy.facing;
  // v0.22: 껍데기가 깨진 뒤 경직(shellStaggerUntil)도 기절로 그린다. 껍데기·우리·성남은 주인 객체를 그대로 비춘다(captives.js 계약)
  mirror.stunned = enemy.stun > 0 || state.t < (enemy.shellStaggerUntil || 0);
  mirror.shell = enemy.shell || null;
  mirror.cages = enemy.cages || null;
  mirror.enraged = Boolean(enemy.enraged);
  if (enemy.kind === 'queenSpider') {
    mirror.aim = enemy.aim;
    mirror.targets = enemy.targets;
    mirror.tx = enemy.tx;
    mirror.ty = enemy.ty;
    mirror.pulling = Boolean(enemy.pulling);
  }
}
