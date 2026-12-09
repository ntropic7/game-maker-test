// v0.19 무기(Core-B) 검사: 장비 배율(gearMult) · 피오 별똥 · 진화 12종 · 도담 「멈추면 뚝딱」(멈춤 판정·망치 고리·고쳐 세우기·지뢰는 걷는 동안)
// · 허수아비(도발 tauntAt·체력·터짐) · 용감한 주민 · 처치 원인(무기별 몫) · 도담 봇이 멈춰 세우는지.
// 설계: docs/design/afterlight-v019-stage1.md §3·§4.2·§4.4·§4.7. 수치는 config.js(PIO_WEAPONS·DAOL_WEAPONS·BUILDER·WEAPON_EVOLVE)에서 읽는다.
// 규칙만 보려고 진행자를 멈춘 조용한 밤(quietNight)에 검사할 것만 놓는다. 움직이지 않는 적은 FROZEN, 죽지 않는 적은 SOLID. 봇 결과가 아니라 규칙 검사다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnEnemy } from '../../src/core/enemies.js';
import { damageEnemy } from '../../src/core/damage.js';
import { freezeInside, thunderField, weaponKills } from '../../src/core/weapons.js';
import { tauntAt } from '../../src/core/builder.js';
import { startNight, stepNight, drainEvents, chooseCard, hudSnapshot, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { PIO_WEAPONS, DAOL_WEAPONS, BUILDER, WEAPON_EVOLVE, WEAPON_KILL_CAUSES, WEAVER, PLAYER, LINE, EVOLVE } from '../../src/core/config.js';
import { INFUSION } from '../../src/core/config.js';
import { ITEMS } from '../../src/core/items.js';
import { pointInPolygon } from '../../src/core/math.js';
import { quietNight, placePlayer, addLine, FROZEN, first, all } from './helpers12.js';
import { tick, walkPath } from './helpers13.js';

const HP = 99999;
const SOLID = Object.freeze({ ...FROZEN, hp: HP, maxHp: HP });
const STOP = Object.freeze({ x: 0, y: 0 });
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const lost = enemy => HP - enemy.hp;
// v0.22 무기 피해는 늘 × INFUSION.baseScale(빛 머금기의 기본 낮춤, items.weaponPower). 무기 피해 기대값에 곱한다
// (장판·불에 담아 두는 dps는 장비 배율만이고 무기 배율은 태우는 틱마다 곱한다. 망치·줄 주민 탄은 무기가 아니라 그대로)
const B = INFUSION.baseScale;
const nearAll = (got, want) => got.length === want.length && got.every((v, i) => near(v, want[i]));
const weak = (hp = 5) => ({ ...FROZEN, hp, maxHp: hp });

function skipPractice(state) {
  state.practice = { kind: state.experiment, phase: 'done', x: 0, y: 0, r: 0, ax: 0, ay: 0, bx: 0, by: 0, ids: [], left: 0, count: 0, startedAt: 0, slowUntil: -1, endedAt: 0 };
  return state;
}
// 캐릭터의 조용한 밤: 피오 = 실험 없음, 다올 = weaver(연습 끝), 도담 = builder. 9초·24초 시작 나방 떼도 끈다.
function quiet(character, seed = 5, options = {}) {
  const experiment = character === 'daol' ? 'weaver' : character === 'dodam' ? 'builder' : null;
  const state = quietNight({ seed, experiment, ...options });
  state.director.openingDone = 99;
  if (experiment === 'weaver') skipPractice(state);
  return state;
}
// 도담: 포탑 없이(필요한 무기만) 시작
function dodamWith(owned, seed = 5) {
  const state = quiet('dodam', seed);
  Object.assign(state.cards.owned, { turret: 0, ...owned });
  return state;
}
// 진화: 무기 최대 단계 + 진화 기록(상자·금빛 창이 하는 일과 같은 상태)
function evolve(state, weapon) {
  state.cards.owned[weapon] = 3;
  state.cards.evolved[weapon] = true;
  return state;
}
function holdFireflies(state) {
  state.weaponFx = { fireflyCd: 1e9, orbitAngle: 0, orbitBossAt: -9 };
}
function rebuildGrid(state) {
  state.grid.clear();
  for (const enemy of state.enemies) if (!enemy.dead) state.grid.insert(enemy);
}
function placeHead(state, x, y) {
  placePlayer(state, x, y);
  if (state.thread) {
    state.thread.points = [{ x, y, d: state.thread.walked }];
    state.thread.hx = x;
    state.thread.hy = y;
  }
}
function circlePath(cx, cy, r, turns = 1.12, start = Math.PI / 2) {
  const points = [];
  const steps = Math.ceil(56 * turns);
  for (let i = 1; i <= steps; i++) {
    const a = start + (i / 56) * Math.PI * 2;
    points.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return points;
}
function untilEvent(state, type, seconds = 8, input = STOP) {
  let hit = null;
  tick(state, seconds, input, { onTick: (s, ev) => { hit = hit || first(ev, type); return Boolean(hit); } });
  return hit;
}
// 다올이 (cx, cy) 둘레를 감아 장판을 깐다. 반환: { closed, ring(emberRing 사건) }
function closeField(state, cx, cy, r) {
  placeHead(state, cx, cy + r);
  let closed = null;
  let ring = null;
  tick(state, 4, walkPath(circlePath(cx, cy, r)), { onTick: (s, ev) => {
    closed = closed || first(ev, 'loopClosed');
    ring = ring || first(ev, 'emberRing');
    return Boolean(closed);
  } });
  return { closed, ring };
}
const park = enemy => Object.assign(enemy, { x: 120, y: 160, kvx: 0, kvy: 0 });

// ───────────────────────── 장비 배율(gearMult) ─────────────────────────

test('장비(피오): 부싯돌 3단계 피해 ×1.3(빛탄·반딧불) · 등잔 기름 3단계 재사용 ×0.76(빛탄 연사·반딧불·별똥 간격) · 반딧불 병 2단계 지속 ×1.3(반딧불 수명) · 큰 불씨 2단계 범위 ×1.24(회전 등불·별똥 반지름)', () => {
  const state = quiet('pio');
  Object.assign(state.cards.owned, { flint: 3, oil: 3, bottle: 2, bigEmber: 2, firefly: 1, orbit: 1, meteor: 1 });
  placePlayer(state, 500, 1100);
  for (let i = 0; i < 4; i++) spawnEnemy(state, 'moth', 440 + i * 40, 900, { ...SOLID });
  const shotTimes = [];
  const pioShots = new Map();
  const flies = new Map();
  const launches = [];
  const warns = [];
  tick(state, 3, STOP, { noFire: false, onTick: (s, ev) => {
    shotTimes.push(...all(ev, 'shot').map(e => e.t));
    launches.push(...all(ev, 'fireflies').map(e => e.t));
    warns.push(...all(ev, 'meteorWarn'));
    for (const shot of s.shots) {
      if (shot.from === 'pio' && !pioShots.has(shot)) pioShots.set(shot, shot.damage);
      if (shot.from === 'firefly' && !flies.has(shot)) flies.set(shot, { damage: shot.damage, life: shot.life });
    }
    return false;
  } });
  assert.ok(pioShots.size > 5);
  for (const damage of pioShots.values()) assert.ok(near(damage, PLAYER.shotDamage * 1.3 * B), `빛탄 피해 ${damage}`);
  const mean = (shotTimes[shotTimes.length - 1] - shotTimes[0]) / (shotTimes.length - 1);
  assert.ok(near(mean, (1 / PLAYER.fireRate) * 0.76, 0.004), `빛탄 연사 간격 평균 ${mean.toFixed(4)}`);
  const spec = PIO_WEAPONS.firefly;
  assert.ok(flies.size >= 2);
  for (const fly of flies.values()) {
    assert.ok(near(fly.damage, spec.damage[0] * 1.3 * B), `반딧불 피해 ${fly.damage}`);
    assert.ok(near(fly.life + STEP, spec.life * 1.3, 1e-9), `반딧불 수명 ${fly.life + STEP}`);
  }
  assert.ok(near(launches[1] - launches[0], spec.interval[0] * 0.76, 2.5 * STEP), `반딧불 간격 ${(launches[1] - launches[0]).toFixed(3)}`);
  assert.ok(warns.length >= 2);
  assert.ok(near(warns[0].r, PIO_WEAPONS.meteor.radius[0] * 1.24), `별똥 반지름 ${warns[0].r}`);
  assert.ok(near(warns[1].t - warns[0].t, PIO_WEAPONS.meteor.interval[0] * 0.76, 2.5 * STEP), `별똥 간격 ${(warns[1].t - warns[0].t).toFixed(3)}`);
  for (const o of state.orbiters) assert.ok(near(Math.hypot(o.x - state.player.x, o.y - (state.player.y - 14)), PIO_WEAPONS.orbit.radius[0] * 1.24, 1e-6), '회전 등불 반지름');
});

test('장비(도담): 등잔 기름 2단계 설치 쿨 ×0.84 · 반딧불 병 3단계 포탑 수명 ×1.45 · 부싯돌 1단계 포탑 탄 11 · 큰 불씨 3단계 지뢰·토템 반지름 ×1.36', () => {
  const state = quiet('dodam');
  Object.assign(state.cards.owned, { oil: 2, bottle: 3, flint: 1 });
  placePlayer(state, 500, 1150);
  const placed = untilEvent(state, 'buildPlaced', 2);
  assert.equal(placed.kind, 'turret');
  const turret = state.builds.turrets[0];
  assert.ok(near(state.builds.cds.turret, BUILDER.turret.every[0] * 0.84, 1e-9), `설치 쿨 ${state.builds.cds.turret}`);
  assert.ok(near(turret.until - placed.t, BUILDER.turret.life[0] * 1.45, 1e-9), '포탑 수명');
  state.builds.cds.turret = 1e9;
  placePlayer(state, 500, 1360);
  spawnEnemy(state, 'moth', turret.x + 120, turret.y - 14, { ...SOLID });
  const volleys = [];
  const damages = new Set();
  tick(state, 1.6, STOP, { onTick: (s, ev) => {
    volleys.push(...all(ev, 'turretShot'));
    for (const shot of s.shots) if (shot.from === 'turret') damages.add(Math.round(shot.damage * 1e6) / 1e6);
    return false;
  } });
  assert.deepEqual([...damages], [Math.round(BUILDER.turret.damage * 1.1 * B * 1e6) / 1e6]);
  assert.ok(near(volleys[1].t - volleys[0].t, BUILDER.turret.fire[0] * 0.84, 1.5 * STEP), '포탑 연사도 재사용 장비를 받는다');
  // 큰 불씨: 지뢰 폭발 반지름 · 토템 고리 반지름
  const area = dodamWith({ bigEmber: 3, mine: 1, totem: 1 });
  placePlayer(area, 500, 1100);
  area.builds.mines.push({ id: 901, x: 250, y: 300, armAt: 0 });
  spawnEnemy(area, 'moth', 250, 300, { ...SOLID });
  const boom = untilEvent(area, 'mineBoom', 1);
  assert.ok(near(boom.r, BUILDER.mine.radius[0] * 1.36), `지뢰 반지름 ${boom.r}`);
  const pulse = untilEvent(area, 'totemPulse', 5);
  assert.ok(near(pulse.r, BUILDER.totem.radius[0] * 1.36), `토템 반지름 ${pulse.r}`);
});

test('장비(다올): 반딧불 병 1단계 장판 시간 ×1.15 · 얼리기 ×1.15 · 부싯돌 2단계 장판 피해 ×1.2', () => {
  const state = quiet('daol', 3);
  Object.assign(state.cards.owned, { bottle: 1, flint: 2, iceField: 1 });
  const moths = [0, 1, 2].map(i => spawnEnemy(state, 'moth', 490 + i * 10, 500, { ...SOLID }));
  const { closed, ring } = closeField(state, 500, 500, 60);
  assert.ok(closed && ring, '장판');
  const field = state.thread.loops[0];
  assert.ok(near(field.until - closed.t, WEAVER.fieldTime * 1.15, 1e-9), `장판 시간 ${field.until - closed.t}`);
  assert.ok(near(field.dps, WEAVER.fieldDps * 1.2, 1e-9), `장판 피해 ${field.dps}`);
  for (const moth of moths) assert.ok(near(moth.frozenUntil - closed.t, DAOL_WEAPONS.iceField.freeze[0] * 1.15, 1e-9), '얼리기');
});

// ───────────────────────── 피오: 별똥 ─────────────────────────

test('별똥: 얻고 0.8초에 첫 예고(meteorWarn · state.meteors) → 0.5초 뒤 그 자리에 떨어져(meteorFall) 반지름 44(+몸 절반) 안 모두 34 · 2.4초마다 · 260 밖 적은 노리지 않는다 · 처치 원인 meteor', () => {
  const spec = PIO_WEAPONS.meteor;
  const state = quiet('pio');
  state.cards.owned.meteor = 1;
  placePlayer(state, 500, 1000);
  const target = spawnEnemy(state, 'moth', 500, 800, { ...SOLID }); // 피오에서 200
  const side = spawnEnemy(state, 'moth', 120, 160, { ...SOLID }); // 처음엔 멀리
  const outside = spawnEnemy(state, 'moth', 140, 160, { ...SOLID });
  const far = spawnEnemy(state, 'moth', 500 + 262, 1000, { ...SOLID }); // 오른쪽 262: 사거리 밖(과녁 후보 아님)
  const warn = untilEvent(state, 'meteorWarn', 2);
  assert.ok(warn, '예고');
  assert.ok(near(warn.t, spec.firstAt, 2 * STEP), `첫 예고 ${warn.t.toFixed(3)}`);
  assert.deepEqual([warn.x, warn.y, warn.r, warn.evolved], [500, 800, spec.radius[0], false]);
  assert.ok(near(warn.impactAt - warn.t, spec.warn, 1e-9));
  assert.equal(state.meteors.length, 1);
  assert.deepEqual([state.meteors[0].x, state.meteors[0].y, state.meteors[0].r], [500, 800, spec.radius[0]]);
  // 예고 뒤 둘레로 옮긴 적도 떨어질 때 맞는다(떨어질 자리는 예고 때 고정)
  Object.assign(side, { x: 500 + spec.radius[0] + 5.5 - 1, y: 800 });
  Object.assign(outside, { x: 500 - (spec.radius[0] + 5.5 + 2), y: 800 });
  const fall = untilEvent(state, 'meteorFall', 1);
  assert.ok(fall);
  assert.ok(near(fall.t - warn.t, spec.warn, 1.5 * STEP));
  assert.equal(fall.kills, 0);
  assert.ok(nearAll([lost(target), lost(side), lost(outside), lost(far)], [spec.damage * B, spec.damage * B, 0, 0]), `별똥 피해 ${[lost(target), lost(side)]}`);
  assert.equal(state.meteors.length, 0, '떨어진 별똥은 사라진다');
  // 다음 예고는 2.4초 뒤
  const next = untilEvent(state, 'meteorWarn', 3);
  assert.ok(near(next.t - warn.t, spec.interval[0], 2.5 * STEP), `간격 ${(next.t - warn.t).toFixed(3)}`);
  // 사거리 안 적이 없으면 노리지 않는다(262 밖 적만 남김)
  for (const enemy of [target, side, outside]) enemy.dead = true;
  untilEvent(state, 'meteorFall', 1);
  assert.equal(all(tick(state, 3), 'meteorWarn').length, 0, '260 밖 적은 노리지 않는다');
  // 처치 원인
  const kill = quiet('pio');
  kill.cards.owned.meteor = 1;
  placePlayer(kill, 500, 1000);
  // v0.22 QA 2차: 별똥 38 × baseScale 0.76 = 28.9 → 한 방에 쓰러질 체력으로 둔다(옛 30)
  spawnEnemy(kill, 'moth', 500, 850, weak(Math.floor(spec.damage * B) - 1));
  untilEvent(kill, 'meteorFall', 2);
  assert.equal(kill.stats.byCause.meteor, 1);
});

test('별똥 단계: 2단계 2.0초마다 2개(서로 다른 적) · 3단계 1.6초마다 3개 · 반지름 54', () => {
  const spec = PIO_WEAPONS.meteor;
  for (const level of [2, 3]) {
    const L = level - 1;
    const state = quiet('pio');
    state.cards.owned.meteor = level;
    placePlayer(state, 500, 1000);
    for (let i = 0; i < 5; i++) spawnEnemy(state, 'moth', 380 + i * 60, 820, { ...SOLID });
    const warns = [];
    tick(state, spec.firstAt + spec.interval[L] + 0.1, STOP, { onTick: (s, ev) => { warns.push(...all(ev, 'meteorWarn')); return false; } });
    const volleys = new Map();
    for (const w of warns) volleys.set(w.t, [...(volleys.get(w.t) || []), w]);
    const times = [...volleys.keys()];
    assert.equal(times.length, 2, `${level}단계 두 번`);
    for (const list of volleys.values()) {
      assert.equal(list.length, spec.count[L], `${level}단계 한 번에 ${spec.count[L]}개`);
      assert.equal(new Set(list.map(w => `${w.x},${w.y}`)).size, list.length, '서로 다른 적');
      for (const w of list) assert.equal(w.r, spec.radius[L]);
    }
    assert.ok(near(times[1] - times[0], spec.interval[L], 2.5 * STEP));
  }
});

// ───────────────────────── 진화 12종 ─────────────────────────

test('진화 별가루 부채(빛탄): 피오 빛탄이 1마리를 꿰뚫고 명중 5번마다 별 파편 4갈래(starShards · 탄 from star) · 진화 전에는 꿰뚫지 않는다', () => {
  const fire = evolved => {
    const state = quiet('pio');
    state.cards.owned.split = 3;
    if (evolved) state.cards.evolved.split = true;
    holdFireflies(state);
    placePlayer(state, 500, 1100);
    for (let i = 0; i < 3; i++) spawnEnemy(state, 'moth', 470 + i * 30, 900, { ...SOLID });
    const pierce = new Map();
    let stars = 0;
    const events = tick(state, 1.5, STOP, { noFire: false, onTick: s => {
      for (const shot of s.shots) {
        if (shot.from === 'pio' && !pierce.has(shot)) pierce.set(shot, shot.pierce);
        if (shot.from === 'star') stars++;
      }
      return false;
    } });
    return { pierce: new Set(pierce.values()), shards: all(events, 'starShards').length, stars };
  };
  const evo = fire(true);
  assert.deepEqual([...evo.pierce], [EVOLVE.star.pierce]);
  assert.ok(evo.shards >= 2 && evo.stars > 0, `별 파편 ${evo.shards}번`);
  const plain = fire(false);
  assert.deepEqual([...plain.pierce], [0]);
  assert.equal(plain.shards, 0);
});

test('진화 도깨비 반딧불: 마리 +2(3단계 4 → 6) · 맞힌 자리에서 펑(fireflyBurst): 반지름 36(+몸 절반) 안 14 · 처치 원인 fireflyBurst', () => {
  const evo = WEAPON_EVOLVE.firefly;
  const state = quiet('pio');
  evolve(state, 'firefly');
  placePlayer(state, 500, 1200);
  for (let i = 0; i < 8; i++) spawnEnemy(state, 'moth', 290 + i * 60, 950, { ...SOLID });
  const launch = untilEvent(state, 'fireflies', 2);
  assert.equal(launch.count, PIO_WEAPONS.firefly.count[2] + evo.extra);
  assert.equal(launch.evolved, true);
  const flies = state.shots.filter(s => s.from === 'firefly');
  assert.equal(flies.length, launch.count);
  assert.ok(flies.every(s => s.burst === true));
  // 손으로 넣은 반딧불 하나: 과녁 · 25 옆(펑 안) · 60 옆(펑 밖) · 20 옆 약한 나방(펑에 쓰러짐)
  const hand = quiet('pio');
  evolve(hand, 'firefly');
  holdFireflies(hand);
  placePlayer(hand, 500, 1300);
  const target = spawnEnemy(hand, 'moth', 500, 900, { ...SOLID });
  const side = spawnEnemy(hand, 'moth', 525, 900, { ...SOLID });
  const far = spawnEnemy(hand, 'moth', 560, 900, { ...SOLID });
  const small = spawnEnemy(hand, 'moth', 478, 905, weak(10));
  hand.shots.push({ x: 500, y: 1000, vx: 0, vy: -PIO_WEAPONS.firefly.speed, life: 2, damage: 14, from: 'firefly', r: 5, pierce: 0, hitId: 0, homing: true, target, burst: true });
  const events = tick(hand, 1);
  const burst = first(events, 'fireflyBurst');
  assert.ok(burst, '펑');
  assert.equal(burst.r, evo.burstRadius);
  assert.ok(near(lost(target), 14 + evo.burstDamage * B), '맞은 적은 탄 + 펑');
  assert.ok(near(lost(side), evo.burstDamage * B));
  assert.equal(lost(far), 0);
  assert.ok(small.dead);
  assert.equal(hand.stats.byCause.fireflyBurst, 1);
});

test('진화 해무리(회전 등불): 등불 6개 · 반지름이 70↔110으로 2.4초마다 숨쉰다(weaponFx.halo.r) · 닿은 적은 멀어져도 3초 동안 초당 12로 탄다 · 화상 처치 원인 halo', () => {
  const evo = WEAPON_EVOLVE.orbit;
  const state = quiet('pio');
  evolve(state, 'orbit');
  holdFireflies(state);
  placePlayer(state, 500, 1000);
  let rMin = Infinity;
  let rMax = 0;
  tick(state, evo.breath + 0.1, STOP, { onTick: s => {
    const r = s.weaponFx.halo.r;
    rMin = Math.min(rMin, r);
    rMax = Math.max(rMax, r);
    assert.equal(s.orbiters.length, evo.count);
    for (const o of s.orbiters) assert.ok(near(Math.hypot(o.x - s.player.x, o.y - (s.player.y - 14)), r, 1e-6));
    return false;
  } });
  assert.ok(near(rMin, evo.rMin, 0.5) && near(rMax, evo.rMax, 0.5), `숨쉬는 반지름 ${rMin.toFixed(1)}~${rMax.toFixed(1)}`);
  // 다음 틱 등불 0의 자리에 나방을 두어 한 번 닿게 하고 멀리 치운다
  const nextSpot = () => {
    const t = state.t + STEP;
    const r = evo.rMin + (evo.rMax - evo.rMin) * (0.5 - 0.5 * Math.cos((t * Math.PI * 2) / evo.breath));
    const a = state.weaponFx.orbitAngle + PIO_WEAPONS.orbit.spin * STEP;
    return { x: state.player.x + Math.cos(a) * r, y: state.player.y - 14 + Math.sin(a) * r };
  };
  const spot = nextSpot();
  const moth = spawnEnemy(state, 'moth', spot.x, spot.y, { ...SOLID });
  tick(state, STEP);
  const touch = PIO_WEAPONS.orbit.damage[2] * B;
  assert.ok(lost(moth) >= touch && lost(moth) < touch + 1, `닿으면 ${touch}(+화상 한 틱)`);
  assert.ok(moth.haloUntil > state.t + evo.burnTime - 2 * STEP);
  assert.ok(moth.burnUntil >= moth.haloUntil, '렌더 불티(burnUntil)');
  park(moth); // 한 번만 닿게(닿아 있는 동안은 화상 시간이 계속 새로 시작된다)
  tick(state, evo.burnTime + 0.5);
  const burn = lost(moth) - touch;
  assert.ok(near(burn, evo.burnDps * B * evo.burnTime, evo.burnDps * 2 * STEP), `화상 ${burn.toFixed(2)}`);
  assert.equal(state.weaponFx.haloBurn.length, 0, '다 탄 적은 목록에서 빠진다');
  // 화상 처치
  const spot2 = nextSpot();
  const small = spawnEnemy(state, 'moth', spot2.x, spot2.y, weak(touch + 5));
  tick(state, STEP);
  park(small);
  tick(state, 1);
  assert.ok(small.dead);
  assert.equal(state.stats.byCause.halo, 1);
});

test('진화 유성우(별똥): 0.25초마다 피오 300 안 아무 적에게 별똥(30, 반지름 44, evolved) · 진화 전 3단계는 260 밖(280) 적을 노리지 않는다', () => {
  const evo = WEAPON_EVOLVE.meteor;
  const state = quiet('pio');
  evolve(state, 'meteor');
  placePlayer(state, 500, 1000);
  const moth = spawnEnemy(state, 'moth', 500 + 280, 1000, { ...SOLID });
  const warns = [];
  const falls = [];
  tick(state, PIO_WEAPONS.meteor.firstAt + 2.05, STOP, { onTick: (s, ev) => { warns.push(...all(ev, 'meteorWarn')); falls.push(...all(ev, 'meteorFall')); return false; } });
  assert.ok(warns.length >= 8, `예고 ${warns.length}번`);
  for (let i = 1; i < warns.length; i++) assert.ok(near(warns[i].t - warns[i - 1].t, evo.every, 1.5 * STEP), `간격 ${(warns[i].t - warns[i - 1].t).toFixed(3)}`);
  assert.ok(warns.every(w => w.evolved === true && w.r === evo.radius));
  assert.ok(near(lost(moth), evo.damage * B * falls.length), `유성우 피해 ${lost(moth)}`);
  const plain = quiet('pio');
  plain.cards.owned.meteor = 3;
  placePlayer(plain, 500, 1000);
  spawnEnemy(plain, 'moth', 500 + 280, 1000, { ...SOLID });
  assert.equal(all(tick(plain, 3), 'meteorWarn').length, 0);
});

test('진화 별 감기(빛실): 다올이 타는 장판 안에서 한 번 더 감으면 별 폭발 2번(starBurst wrap) · 처치 원인 starWrap · 진화 전에는 그냥 장판', () => {
  const run = evolved => {
    const state = quiet('daol', 3);
    state.cards.owned.silk = 3;
    if (evolved) state.cards.evolved.silk = true;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      spawnEnemy(state, 'moth', 500 + Math.cos(a) * 170, 500 + Math.sin(a) * 170, weak(30));
    }
    placeHead(state, 500, 590);
    let first1 = null;
    tick(state, 6, walkPath(circlePath(500, 500, 90)), { onTick: (s, ev) => { first1 = first1 || first(ev, 'loopClosed'); return Boolean(first1); } });
    const stars = [];
    let second = null;
    tick(state, 5, walkPath([{ x: 500, y: 550 }, ...circlePath(500, 500, 50)]), { onTick: (s, ev) => {
      second = second || ev.find(e => e.type === 'loopClosed' && e !== first1);
      stars.push(...all(ev, 'starBurst'));
      return stars.length >= 2;
    } });
    return { state, first1, second, stars };
  };
  const evo = run(true);
  assert.ok(evo.first1 && evo.second, '두 고리');
  assert.equal(evo.second.kind, 'spiral');
  assert.equal(evo.stars.length, 2, '별 폭발 2번');
  assert.ok(evo.stars.every(s => s.wrap === true));
  assert.equal(evo.state.stats.exp.starWraps, 1);
  assert.ok(evo.state.stats.byCause.starWrap >= 1, `별 감기 처치 ${evo.state.stats.byCause.starWrap}`);
  const plain = run(false);
  assert.ok(plain.second);
  assert.equal(plain.second.kind, 'ember');
  assert.equal(plain.stars.length, 0);
});

test('진화 불바다(불 장판): 3단계 장판 8초 · 꺼질 때 장판 안에 불 웅덩이 3개(emberSpread · thread.pools, 3초) · 웅덩이 안 적이 탄다(처치 원인 emberPool) · 진화 전에는 없음', () => {
  const evo = WEAPON_EVOLVE.blaze;
  const state = quiet('daol', 3);
  evolve(state, 'blaze');
  const { closed } = closeField(state, 500, 500, 60);
  assert.ok(closed);
  const field = state.thread.loops[0];
  assert.ok(near(field.until - closed.t, WEAVER.fieldTime + DAOL_WEAPONS.blaze.timeAdd[2], 1e-9), '3단계 8초');
  assert.ok(near(field.dps, WEAVER.fieldDps * (1 + DAOL_WEAPONS.blaze.power[2]), 1e-9), '3단계 피해 +80%');
  placePlayer(state, 500, 1300);
  const spread = untilEvent(state, 'emberSpread', 9);
  assert.ok(spread, '불씨를 흩뿌린다');
  assert.ok(near(spread.t, field.until, 2 * STEP));
  assert.equal(spread.pools.length, evo.pools);
  for (const pool of spread.pools) {
    assert.ok(pointInPolygon(pool.x, pool.y, field.poly), `웅덩이 (${pool.x}, ${pool.y})는 장판 안`);
    assert.ok(near(pool.until - spread.t, evo.poolTime, 1e-9));
    assert.equal(pool.r, evo.poolRadius);
  }
  assert.equal(state.thread.pools.length, evo.pools);
  const pool = state.thread.pools[0];
  const solid = spawnEnemy(state, 'moth', pool.x, pool.y, { ...SOLID });
  const small = spawnEnemy(state, 'moth', pool.x + 4, pool.y, weak(5));
  tick(state, 1);
  assert.ok(lost(solid) >= field.dps * B * 0.95, `웅덩이 화상 ${lost(solid).toFixed(1)}`);
  assert.ok(small.dead);
  assert.ok(state.stats.byCause.emberPool >= 1);
  tick(state, evo.poolTime);
  assert.equal(state.thread.pools.length, 0, '3초 뒤 꺼진다');
  // 진화 전
  const plain = quiet('daol', 3);
  plain.cards.owned.blaze = 3;
  closeField(plain, 500, 500, 60);
  placePlayer(plain, 500, 1300);
  assert.ok(!untilEvent(plain, 'emberSpread', 9), '진화 전에는 흩뿌리지 않는다');
  assert.equal(plain.thread.loops.length, 0, '장판은 꺼졌다');
});

test('진화 눈보라(얼음 장판): 얼리기 +1초(3단계 2 → 3초) · 언 채 쓰러지면 얼음 조각 6개(iceShards · 탄 from iceShard, 각 20) · 조각 처치 원인 iceShard · 녹은 뒤 쓰러지거나 진화 전이면 조각 없음', () => {
  const evo = WEAPON_EVOLVE.iceField;
  const state = quiet('daol');
  evolve(state, 'iceField');
  placePlayer(state, 500, 1300);
  const victim = spawnEnemy(state, 'moth', 300, 300, weak(10));
  const t0 = state.t;
  freezeInside(state, [victim], 300, 300);
  assert.ok(near(victim.frozenUntil - t0, DAOL_WEAPONS.iceField.freeze[2] + evo.freezeAdd, 1e-9));
  tick(state, 0.5);
  damageEnemy(state, victim, 100, 'zap', 0, 0, 0);
  assert.ok(victim.dead);
  const events = tick(state, STEP);
  const burst = first(events, 'iceShards');
  assert.ok(burst, '얼음 조각');
  assert.deepEqual([burst.x, burst.y, burst.count], [300, 300, evo.shards]);
  const pieces = state.shots.filter(s => s.from === 'iceShard');
  assert.equal(pieces.length, evo.shards);
  for (const piece of pieces) {
    assert.ok(near(piece.damage, evo.shardDamage * B), `조각 피해 ${piece.damage}`);
    assert.ok(near(Math.hypot(piece.vx, piece.vy), evo.shardSpeed, 1e-6));
  }
  // 조각 하나의 길목에 약한 나방
  const dir = pieces[0];
  spawnEnemy(state, 'moth', dir.x + (dir.vx / evo.shardSpeed) * 50, dir.y + (dir.vy / evo.shardSpeed) * 50, weak(10));
  tick(state, 0.4);
  assert.equal(state.stats.byCause.iceShard, 1);
  // 녹은 뒤 쓰러지면 조각 없음
  const thawed = spawnEnemy(state, 'moth', 700, 300, weak(10));
  freezeInside(state, [thawed], 700, 300);
  tick(state, DAOL_WEAPONS.iceField.freeze[2] + evo.freezeAdd + 0.1);
  damageEnemy(state, thawed, 100, 'zap', 0, 0, 0);
  assert.equal(all(tick(state, 0.2), 'iceShards').length, 0);
  // 진화 전
  const plain = quiet('daol');
  plain.cards.owned.iceField = 3;
  const v2 = spawnEnemy(plain, 'moth', 300, 300, weak(10));
  freezeInside(plain, [v2], 300, 300);
  assert.ok(near(v2.frozenUntil - plain.t, DAOL_WEAPONS.iceField.freeze[2], 1e-9));
  damageEnemy(plain, v2, 100, 'zap', 0, 0, 0);
  assert.equal(all(tick(plain, 0.2), 'iceShards').length, 0);
});

test('진화 천둥 장판(번개 장판): 장판마다 깔린 뒤 0.5초에 첫 천둥 → 1.5초마다 장판 안 모든 적에게 40(thunder) · 처치 원인 thunder · 진화 전에는 없음 · 실제 장판에서도 친다', () => {
  const evo = WEAPON_EVOLVE.zapField;
  const state = quiet('daol');
  evolve(state, 'zapField');
  const a = spawnEnemy(state, 'moth', 300, 300, { ...SOLID });
  const b = spawnEnemy(state, 'moth', 330, 320, { ...SOLID });
  const c = spawnEnemy(state, 'moth', 280, 290, weak(10));
  rebuildGrid(state);
  const ring = { id: 7, zap: 3, cx: 300, cy: 300, r: 60 };
  const t0 = state.t;
  const strikes = [];
  for (let i = 0; i < Math.round(3.2 / STEP); i++) {
    state.t += STEP;
    thunderField(state, ring, [a, b, c].filter(e => !e.dead), STEP);
    strikes.push(...all(drainEvents(state), 'thunder'));
  }
  assert.equal(strikes.length, 2);
  assert.ok(near(strikes[0].t - t0, 0.5, 1.5 * STEP), `첫 천둥 ${(strikes[0].t - t0).toFixed(3)}`);
  assert.ok(near(strikes[1].t - strikes[0].t, evo.every, 1.5 * STEP));
  assert.deepEqual([strikes[0].id, strikes[0].x, strikes[0].y, strikes[0].r, strikes[0].hits, strikes[0].kills], [7, 300, 300, 60, 3, 1]);
  assert.ok(nearAll([lost(a), lost(b)], [evo.damage * 2 * B, evo.damage * 2 * B]), `천둥 피해 ${[lost(a), lost(b)]}`);
  assert.equal(state.stats.byCause.thunder, 1);
  const plain = quiet('daol');
  plain.cards.owned.zapField = 3;
  const p = spawnEnemy(plain, 'moth', 300, 300, { ...SOLID });
  rebuildGrid(plain);
  const pr = { id: 8, zap: 3, cx: 300, cy: 300, r: 60 };
  for (let i = 0; i < 120; i++) {
    plain.t += STEP;
    assert.equal(thunderField(plain, pr, [p], STEP), 0);
  }
  assert.equal(all(drainEvents(plain), 'thunder').length, 0);
  // 실제로 감아 깐 장판
  const real = quiet('daol', 3);
  evolve(real, 'zapField');
  [0, 1].forEach(i => spawnEnemy(real, 'moth', 490 + i * 20, 500, { ...SOLID }));
  const { ring: placed } = closeField(real, 500, 500, 60);
  const hit = untilEvent(real, 'thunder', 1.5);
  assert.ok(hit && hit.id === placed.id, '감아 깐 장판에 천둥');
});

test('진화 불새 포탑: 불새 탄(from phoenix · 피해 16 · 꿰뚫기 2 → 한 줄 적 셋을 모두 맞힌다) · 수명 무한 · 최대 +1(3단계 4 → 5) · 진화 전 포탑도 불새가 된다', () => {
  const evo = WEAPON_EVOLVE.turret;
  const state = quiet('dodam');
  state.cards.owned.turret = 2;
  placePlayer(state, 500, 1150);
  untilEvent(state, 'buildPlaced', 2);
  const turret = state.builds.turrets[0];
  assert.ok(Number.isFinite(turret.until));
  state.cards.evolved.turret = true;
  tick(state, STEP);
  assert.equal(turret.until, Infinity, '서 있던 포탑도 수명 무한');
  assert.equal(turret.evolved, true);
  state.builds.cds.turret = 1e9;
  placePlayer(state, 500, 1360);
  const muzzle = { x: turret.x, y: turret.y - 14 };
  const row = [0, 1, 2].map(i => spawnEnemy(state, 'moth', muzzle.x + 100 + i * 30, muzzle.y, { ...SOLID }));
  const bolts = new Map();
  const volleys = [];
  tick(state, 1, STOP, { onTick: (s, ev) => {
    volleys.push(...all(ev, 'turretShot'));
    for (const shot of s.shots) if (!bolts.has(shot)) bolts.set(shot, { from: shot.from, damage: shot.damage, pierce: shot.pierce, r: shot.r });
    return false;
  } });
  assert.ok(volleys.length >= 2 && volleys.every(v => v.evolved === true));
  for (const bolt of bolts.values()) assert.deepEqual({ ...bolt, damage: Math.round(bolt.damage * 1e9) / 1e9 }, { from: 'phoenix', damage: Math.round(evo.damage * B * 1e9) / 1e9, pierce: evo.pierce, r: evo.shotR });
  assert.ok(lost(row[2]) > 0, '셋째 적까지 꿰뚫는다');
  assert.equal(lost(row[0]), lost(row[2]));
  // 최대 4 + 1: 3단계 진화 포탑을 여섯 자리에 세우면 다섯이 남는다
  const many = quiet('dodam');
  evolve(many, 'turret');
  const gone = [];
  for (let i = 0; i < 6; i++) {
    placePlayer(many, 120 + i * 140, 1250);
    many.builds.cds.turret = 0;
    tick(many, 1, STOP, { onTick: (s, ev) => { gone.push(...all(ev, 'buildGone')); return all(ev, 'buildPlaced').length > 0; } });
  }
  assert.equal(many.builds.turrets.length, BUILDER.turret.max[2] + evo.maxAdd);
  assert.equal(gone.length, 1, '가장 오래된 하나가 빠진다');
  assert.ok(many.builds.turrets.every(t => t.until === Infinity));
});

test('진화 연쇄 지뢰: 반지름 ×1.5(76 → 114) · 터지면 90 안 다른 지뢰도 0.1초 뒤 줄줄이 터진다(mineBoom chain) · 늘 불을 남긴다 · 진화 전에는 하나만', () => {
  const evo = WEAPON_EVOLVE.mine;
  const lay = evolved => {
    const state = dodamWith({ mine: 3 });
    if (evolved) state.cards.evolved.mine = true;
    placePlayer(state, 500, 1360);
    state.builds.cds.mine = 1e9;
    [[300, 300], [380, 300], [460, 300], [640, 300]].forEach(([x, y], i) => state.builds.mines.push({ id: 900 + i, x, y, armAt: 0 }));
    spawnEnemy(state, 'moth', 300, 300, { ...SOLID });
    const booms = [];
    tick(state, 1, STOP, { onTick: (s, ev) => { booms.push(...all(ev, 'mineBoom')); return false; } });
    return { state, booms };
  };
  const { state, booms } = lay(true);
  assert.deepEqual(booms.map(b => b.x), [300, 380, 460]);
  assert.deepEqual(booms.map(b => b.chain), [false, true, true]);
  assert.ok(near(booms[1].t - booms[0].t, evo.chainDelay, 1.5 * STEP) && near(booms[2].t - booms[1].t, evo.chainDelay, 1.5 * STEP));
  assert.ok(booms.every(b => near(b.r, BUILDER.mine.radius[2] * evo.radiusMult) && b.fire === true && b.evolved === true));
  assert.equal(state.builds.mines.length, 1, '90 밖(180) 지뢰는 남는다');
  assert.equal(state.builds.fires.length, 3);
  const plain = lay(false);
  assert.equal(plain.booms.length, 1);
  assert.equal(plain.booms[0].r, BUILDER.mine.radius[2]);
});

test('진화 봉화대(화염 토템): 0.8초마다 반지름 130 불 고리 · 수명 ×2(24초) · 진화한 순간 서 있던 토템도 수명이 늘어난다', () => {
  const evo = WEAPON_EVOLVE.totem;
  const state = dodamWith({});
  evolve(state, 'totem');
  placePlayer(state, 500, 1100);
  const placed = untilEvent(state, 'buildPlaced', 4);
  assert.equal(placed.kind, 'totem');
  const totem = state.builds.totems[0];
  assert.ok(near(totem.until - placed.t, BUILDER.totem.life * evo.lifeMult, 1e-9));
  state.builds.cds.totem = 1e9;
  placePlayer(state, 500, 1360);
  const inside = spawnEnemy(state, 'moth', totem.x + 120, totem.y, { ...SOLID });
  const pulses = [];
  tick(state, 2.5, STOP, { onTick: (s, ev) => { pulses.push(...all(ev, 'totemPulse')); return false; } });
  assert.ok(pulses.length >= 3);
  assert.ok(near(pulses[1].t - pulses[0].t, evo.pulse, 2 * STEP) && near(pulses[2].t - pulses[1].t, evo.pulse, 2 * STEP));
  assert.ok(pulses.every(p => p.r === evo.radius && p.evolved === true));
  assert.ok(near(lost(inside), BUILDER.totem.damage * B * pulses.length), `봉화대 피해 ${lost(inside)}`);
  const late = dodamWith({ totem: 3 });
  placePlayer(late, 500, 1100);
  untilEvent(late, 'buildPlaced', 4);
  const old = late.builds.totems[0];
  const before = old.until;
  late.cards.evolved.totem = true;
  tick(late, STEP);
  assert.ok(near(old.until - before, BUILDER.totem.life * (evo.lifeMult - 1), 1e-9));
});

test('진화 도깨비 허수아비: 도발 반지름 260 · 끝나면 터지며 불 고리(3초)를 남기고 0.6초 뒤 한 번 더 터진다(scarecrowBurst second) · 불 고리 처치 원인 scarecrow', () => {
  const evo = WEAPON_EVOLVE.scarecrow;
  const spec = BUILDER.scarecrow;
  const state = dodamWith({});
  evolve(state, 'scarecrow');
  placePlayer(state, 500, 1100);
  const placed = untilEvent(state, 'scarecrowPlaced', 4);
  assert.deepEqual([placed.evolved, placed.taunt], [true, evo.taunt]);
  const crow = state.builds.scarecrows[0];
  assert.equal(tauntAt(state, crow.x + evo.taunt - 1, crow.y), crow);
  assert.equal(tauntAt(state, crow.x + evo.taunt + 2, crow.y), null);
  state.builds.cds.scarecrow = 1e9;
  placePlayer(state, 500, 1360);
  const solid = spawnEnemy(state, 'moth', crow.x + 40, crow.y, { ...SOLID });
  const bursts = [];
  tick(state, spec.life[2] + 1.5, STOP, { onTick: (s, ev) => { bursts.push(...all(ev, 'scarecrowBurst')); return bursts.length >= 2; } });
  assert.equal(bursts.length, 2);
  assert.deepEqual(bursts.map(b => b.second), [false, true]);
  assert.ok(near(bursts[0].t - placed.t, spec.life[2], 2 * STEP), '12초 뒤 터진다');
  assert.ok(near(bursts[1].t - bursts[0].t, evo.secondDelay, 1.5 * STEP));
  assert.ok(bursts.every(b => b.r === spec.burstRadius[2]));
  const ring = state.builds.fires.find(f => f.kind === 'ring');
  assert.ok(ring && near(ring.until - bursts[0].t, evo.ringTime, 1e-9) && ring.cause === 'scarecrow');
  const small = spawnEnemy(state, 'moth', crow.x - 30, crow.y, weak(12));
  tick(state, evo.ringTime);
  assert.ok(near(lost(solid), (spec.burstDamage[2] * 2 + evo.ringDps * evo.ringTime) * B, evo.ringDps * 3 * STEP), `피해 ${lost(solid).toFixed(1)}`);
  assert.ok(small.dead);
  assert.equal(state.stats.byCause.scarecrow, 1);
});

// ───────────────────────── 도담 「멈추면 뚝딱」 ─────────────────────────

test('도담 멈추면 뚝딱: 걷는 동안에는 포탑이 서지 않고 준비만 된다(ready, 쌓이지 않음) · 멈추면 0.3초 뒤 망치 고리(buildCharge, charge.k 0→1) → 0.35초 뒤 발밑에 포탑 · 다음 포탑까지 3초', () => {
  const state = quiet('dodam');
  placePlayer(state, 150, 1200);
  const walking = tick(state, 3, { x: 1, y: 0 });
  assert.equal(all(walking, 'buildPlaced').length, 0, '걷는 동안에는 안 선다');
  assert.equal(all(walking, 'buildCharge').length, 0);
  assert.equal(state.builds.turrets.length, 0);
  assert.deepEqual(state.builds.ready, ['turret']);
  assert.equal(state.builds.cds.turret, 0, '준비는 쌓이지 않는다');
  assert.ok(near(state.builds.readyAt.turret, BUILDER.turret.firstAt, 2 * STEP));
  assert.equal(state.builds.charge, null);
  assert.equal(state.builds.still, 0);
  const stopAt = state.t;
  let charge = null;
  let placed = null;
  let kMax = 0;
  tick(state, 2, STOP, { onTick: (s, ev) => {
    charge = charge || first(ev, 'buildCharge');
    if (s.builds.charge) kMax = Math.max(kMax, s.builds.charge.k);
    placed = placed || first(ev, 'buildPlaced');
    return Boolean(placed);
  } });
  assert.ok(charge && charge.kind === 'turret', '망치 고리');
  const wait = charge.t - stopAt;
  assert.ok(wait >= BUILDER.still.hold && wait <= BUILDER.still.hold + 0.15, `멈춘 뒤 ${wait.toFixed(3)}초에 고리`);
  assert.ok(kMax > 0.9 && kMax < 1, `고리 ${kMax}`);
  assert.ok(placed && placed.kind === 'turret');
  assert.ok(near(placed.t - charge.t, BUILDER.still.charge, 1.5 * STEP), `고리가 차는 데 ${(placed.t - charge.t).toFixed(3)}초`);
  // v0.19 PM: 포탑은 발밑에서 살짝 뒤(위로 10)에 선다(설치물끼리 겹치지 않게)
  assert.ok(Math.hypot(placed.x - state.player.x, placed.y - state.player.y) <= 12, '발밑');
  assert.equal(state.builds.turrets.length, 1);
  assert.deepEqual(state.builds.ready, []);
  assert.equal(state.builds.charge, null);
  assert.ok(near(state.builds.cds.turret, BUILDER.turret.every[0], 1e-9), '쓰면 쿨다운 3초부터 다시');
  assert.equal(state.stats.exp.stillBuilds, 1);
  const hud = hudSnapshot(state);
  assert.deepEqual([hud.builds.turrets, hud.builds.mines, hud.builds.totems, hud.builds.scarecrows, hud.builds.charge], [1, 0, 0, 0, null]);
  assert.deepEqual(hud.builds.ready, []);
});

test('도담 멈춤 판정: 입력 0.1(속도 18.5)로 살살 밀어도 멈춤 · 입력 0.2는 걷기 · 고리가 차는 중에 움직이면 풀리고 다시 멈추면 처음부터', () => {
  const creep = quiet('dodam');
  placePlayer(creep, 300, 1200);
  assert.ok(untilEvent(creep, 'buildPlaced', 2, { x: 0.1, y: 0 }), '입력 0.15 미만·속도 25 미만이면 선다');
  const push = quiet('dodam');
  placePlayer(push, 300, 1200);
  assert.ok(!untilEvent(push, 'buildPlaced', 3, { x: 0.2, y: 0 }), '입력 0.2는 멈춤이 아니다');
  const cancel = quiet('dodam');
  placePlayer(cancel, 300, 1200);
  assert.ok(untilEvent(cancel, 'buildCharge', 2));
  tick(cancel, 0.2);
  assert.ok(cancel.builds.charge && cancel.builds.charge.k > 0.4);
  tick(cancel, 2 * STEP, { x: 1, y: 0 });
  assert.equal(cancel.builds.charge, null, '움직이면 고리가 풀린다');
  assert.equal(cancel.builds.still, 0);
  assert.equal(cancel.builds.turrets.length, 0);
  const again = [];
  tick(cancel, 1.2, STOP, { onTick: (s, ev) => { again.push(...ev.filter(e => e.type === 'buildCharge' || e.type === 'buildPlaced')); return again.some(e => e.type === 'buildPlaced'); } });
  assert.deepEqual(again.map(e => e.type), ['buildCharge', 'buildPlaced']);
  assert.ok(near(again[1].t - again[0].t, BUILDER.still.charge, 1.5 * STEP));
});

test('도담 고쳐 세우기: 같은 자리에 계속 서 있으면 겹쳐 세우지 않고 다음 준비 때 그 포탑을 고쳐 세운다(수명 처음으로 · buildRepair · repairedAt) · 49 비켜서도 고치기 · 51 비켜서면 새 포탑', () => {
  const state = quiet('dodam');
  placePlayer(state, 500, 1150);
  const placed = untilEvent(state, 'buildPlaced', 2);
  const turret = state.builds.turrets[0];
  let repair = null;
  tick(state, 4, STOP, { onTick: (s, ev) => {
    assert.equal(all(ev, 'buildPlaced').length, 0, '겹쳐 세우지 않는다');
    repair = repair || first(ev, 'buildRepair');
    return Boolean(repair);
  } });
  assert.ok(repair, '고쳐 세웠다');
  assert.deepEqual([repair.kind, repair.id, repair.x, repair.y], ['turret', turret.id, turret.x, turret.y]);
  assert.ok(near(repair.t - placed.t, BUILDER.turret.every[0] + BUILDER.still.charge, 3 * STEP), `${(repair.t - placed.t).toFixed(3)}초 뒤`);
  assert.equal(state.builds.turrets.length, 1);
  assert.ok(near(turret.until, repair.t + BUILDER.turret.life[0], 1e-9), '수명이 처음으로');
  assert.equal(turret.repairedAt, repair.t);
  assert.equal(state.stats.exp.repairs, 1);
  const nextBuild = () => {
    let hit = null;
    tick(state, 4, STOP, { onTick: (s, ev) => { hit = hit || ev.find(e => e.type === 'buildRepair' || e.type === 'buildPlaced'); return Boolean(hit); } });
    return hit;
  };
  placePlayer(state, turret.x + BUILDER.turret.spacing - 1, turret.y);
  assert.equal(nextBuild().type, 'buildRepair', '간격(50) 안');
  placePlayer(state, turret.x + BUILDER.turret.spacing + 1, turret.y);
  const fresh = nextBuild();
  assert.equal(fresh.type, 'buildPlaced', '간격 밖이면 새로 세운다');
  assert.equal(fresh.first, undefined, '처음이 아니면 first 없음');
  assert.equal(state.builds.turrets.length, 2);
});

test('도담 준비 순서: 오래 기다린 것부터 세운다(토템·허수아비가 먼저 준비되면 그쪽) · 같이 준비되면 포탑 → 토템 → 허수아비 · 계속 서 있으면 0.35초마다 하나씩', () => {
  const state = quiet('dodam');
  Object.assign(state.cards.owned, { totem: 1, scarecrow: 1 });
  state.builds.cds = { turret: 0.6, mine: 99, totem: 0.3, scarecrow: 0.3 };
  placePlayer(state, 200, 1200);
  tick(state, 1, { x: 1, y: 0 });
  assert.deepEqual(state.builds.ready, ['totem', 'scarecrow', 'turret']);
  const placed = [];
  tick(state, 3, STOP, { onTick: (s, ev) => { placed.push(...all(ev, 'buildPlaced')); return placed.length >= 3; } });
  assert.deepEqual(placed.map(e => e.kind), ['totem', 'scarecrow', 'turret']);
  for (let i = 1; i < 3; i++) assert.ok(near(placed[i].t - placed[i - 1].t, BUILDER.still.charge, 1.5 * STEP), `${i}번째 간격 ${(placed[i].t - placed[i - 1].t).toFixed(3)}`);
  // v0.19 PM: 다른 종류는 같은 자리 둘레에 비켜 선다(한 점에 겹치지 않고, 모두 도담 곁 30 안)
  assert.equal(new Set(placed.map(e => `${e.x},${e.y}`)).size, 3, '다른 종류는 서로 비켜 선다');
  assert.ok(placed.every(e => Math.hypot(e.x - state.player.x, e.y - state.player.y) <= 30), '모두 도담 곁');
  const tie = quiet('dodam');
  Object.assign(tie.cards.owned, { totem: 1, scarecrow: 1 });
  tie.builds.cds = { turret: 0.3, mine: 99, totem: 0.3, scarecrow: 0.3 };
  placePlayer(tie, 200, 1200);
  tick(tie, 1, { x: 1, y: 0 });
  assert.deepEqual(tie.builds.ready, ['turret', 'totem', 'scarecrow']);
});

test('불씨 지뢰(v0.19): 걷는 동안(속도 60 이상)만 떨군다 · 가만히 서 있거나 천천히(입력 0.3, 속도 55) 걸으면 준비만 된다 · 걸으면 1.6초마다 발밑', () => {
  const state = dodamWith({ mine: 1 });
  placePlayer(state, 150, 1350);
  assert.equal(all(tick(state, 3), 'buildPlaced').length, 0, '서 있으면 지뢰 없음');
  assert.equal(state.builds.cds.mine, 0, '준비만 된다');
  assert.deepEqual(state.builds.ready, [], '지뢰는 멈춰 세우는 목록에 없다');
  assert.equal(all(tick(state, 2, { x: 0, y: -0.3 }), 'buildPlaced').length, 0, '천천히는 걷기가 아니다');
  const start = state.t;
  const drops = [];
  tick(state, 5, { x: 0, y: -1 }, { onTick: (s, ev) => {
    for (const e of all(ev, 'buildPlaced')) {
      drops.push(e);
      assert.ok(Math.hypot(e.x - s.player.x, e.y - s.player.y) <= 1, '발밑');
    }
    return false;
  } });
  assert.ok(drops.length >= 3);
  assert.ok(drops.every(e => e.kind === 'mine'));
  assert.ok(drops[0].t - start <= 2 * STEP, '걷기 시작하자마자');
  for (let i = 1; i < drops.length; i++) assert.ok(near(drops[i].t - drops[i - 1].t, BUILDER.mine.every[0], 1.5 * STEP));
});

test('도담 첫 안내: 처음 설치물이 준비되면 "손을 떼고 멈춰 봐" 팁(builderStill, 16초까지) · 처음 멈춰 세운 설치물은 2초 빛나고(glowUntil · first) 팁은 곧 내린다 · 본 프로필은 팁 없음', () => {
  const state = quiet('dodam');
  placePlayer(state, 150, 1300);
  const events = tick(state, 2, { x: 0, y: -1 });
  const tip = all(events, 'tip').find(e => e.key === 'builderStill');
  assert.ok(tip, '팁');
  assert.ok(near(tip.t, BUILDER.turret.firstAt, 2 * STEP));
  assert.ok(tip.text.includes('멈춰'), tip.text);
  assert.ok(state.tip && state.tip.text === tip.text && state.tip.until >= BUILDER.still.tipUntil - 1e-6);
  const placed = untilEvent(state, 'buildPlaced', 2);
  assert.equal(placed.first, true);
  const turret = state.builds.turrets[0];
  assert.ok(near(turret.glowUntil, placed.t + BUILDER.still.firstGlow, 1e-9));
  assert.ok(state.tip.until <= placed.t + 1.2 + 1e-9, '팁은 곧 내린다');
  assert.deepEqual(state.stats.tipsNew.filter(key => key === 'builderStill'), ['builderStill']);
  const seen = quiet('dodam', 5, { tipsSeen: { builderStill: true } });
  placePlayer(seen, 150, 1300);
  assert.equal(all(tick(seen, 2, { x: 0, y: -1 }), 'tip').filter(e => e.key === 'builderStill').length, 0);
});

// ───────────────────────── 허수아비 ─────────────────────────

test('허수아비: 멈춰 세운다(scarecrowPlaced) · 체력 60 · 도발 150 안의 점에는 tauntAt이 그 허수아비, 밖은 null · 8초 뒤 불타며 터진다(반지름 60(+몸 절반) 안 30, scarecrowBurst · buildGone) · 처치 원인 scarecrow', () => {
  const spec = BUILDER.scarecrow;
  const state = dodamWith({ scarecrow: 1 });
  placePlayer(state, 500, 1100);
  assert.equal(tauntAt(state, 500, 1100), null, '허수아비가 없으면 null');
  const placed = untilEvent(state, 'scarecrowPlaced', 4);
  assert.ok(placed);
  assert.ok(near(placed.t, spec.firstAt + BUILDER.still.charge, 2 * STEP), `${placed.t.toFixed(3)}초`);
  const crow = state.builds.scarecrows[0];
  assert.deepEqual([crow.hp, crow.maxHp, crow.taunt, placed.taunt], [spec.hp[0], spec.hp[0], spec.taunt[0], spec.taunt[0]]);
  assert.ok(near(crow.until - placed.t, spec.life[0], 1e-9));
  assert.equal(tauntAt(state, crow.x + spec.taunt[0] - 1, crow.y), crow);
  assert.equal(tauntAt(state, crow.x, crow.y - 100), crow);
  assert.equal(tauntAt(state, crow.x + spec.taunt[0] + 1, crow.y), null);
  state.builds.cds.scarecrow = 1e9;
  placePlayer(state, 500, 1360);
  const inside = spawnEnemy(state, 'moth', crow.x + 50, crow.y, { ...SOLID });
  const outside = spawnEnemy(state, 'moth', crow.x - 70, crow.y, { ...SOLID });
  const small = spawnEnemy(state, 'moth', crow.x, crow.y - 45, weak(20));
  const events = [];
  tick(state, spec.life[0], STOP, { onTick: (s, ev) => { events.push(...ev); return Boolean(first(ev, 'scarecrowBurst')); } });
  const burst = first(events, 'scarecrowBurst');
  assert.ok(burst);
  assert.ok(near(burst.t - placed.t, spec.life[0], 2 * STEP));
  assert.deepEqual([burst.r, burst.kills, burst.second, burst.evolved], [spec.burstRadius[0], 1, false, false]);
  assert.ok(events.some(e => e.type === 'buildGone' && e.kind === 'scarecrow' && e.id === crow.id));
  assert.ok(nearAll([lost(inside), lost(outside)], [spec.burstDamage[0] * B, 0]), `허수아비 펑 ${lost(inside)}`);
  assert.ok(small.dead);
  assert.equal(state.stats.byCause.scarecrow, 1);
  assert.equal(state.builds.scarecrows.length, 0);
  assert.equal(tauntAt(state, crow.x, crow.y), null);
});

test('허수아비 체력: 닿은 적(몸 14 + 적 반지름 안)마다 초당 10씩 깎여 일찍 부서져 터진다(v0.21 QA 체력 300: 나방 10마리면 3초) · 2단계 반경·체력·수명 표 · 3단계 최대 2개·반지름, tauntAt은 가까운 쪽', () => {
  const spec = BUILDER.scarecrow;
  const state = dodamWith({ scarecrow: 1 });
  placePlayer(state, 500, 1100);
  untilEvent(state, 'scarecrowPlaced', 4);
  state.builds.cds.scarecrow = 1e9;
  const crow = state.builds.scarecrows[0];
  placePlayer(state, 500, 1360);
  // 약 3초에 부서질 만큼 둘레에 나방을 둔다(체력 ÷ (초당 깎기 × 3))
  const N = Math.ceil(spec.hp[0] / (spec.drain * 3));
  const moths = Array.from({ length: N }, (_, i) => spawnEnemy(state, 'moth', crow.x + Math.cos((i / N) * 2 * Math.PI) * 20, crow.y + Math.sin((i / N) * 2 * Math.PI) * 20, { ...SOLID }));
  const t0 = state.t;
  tick(state, 1);
  assert.equal(crow.touching, N);
  assert.ok(near(crow.hp, spec.hp[0] - spec.drain * N * 1, spec.drain * N * 2 * STEP), `체력 ${crow.hp}`);
  const burst = untilEvent(state, 'scarecrowBurst', 4);
  assert.ok(near(burst.t - t0, spec.hp[0] / (spec.drain * N), 3 * STEP), `${(burst.t - t0).toFixed(3)}초 만에 부서짐`);
  assert.ok(nearAll(moths.map(lost), moths.map(() => spec.burstDamage[0] * B)), `허수아비 펑 ${moths.map(lost)}`);
  // 2단계
  const two = dodamWith({ scarecrow: 2 });
  placePlayer(two, 500, 1100);
  const p2 = untilEvent(two, 'scarecrowPlaced', 4);
  const c2 = two.builds.scarecrows[0];
  assert.deepEqual([c2.taunt, c2.hp], [spec.taunt[1], spec.hp[1]]);
  assert.ok(near(c2.until - p2.t, spec.life[1], 1e-9));
  // 3단계: 둘까지
  const three = dodamWith({ scarecrow: 3 });
  placePlayer(three, 300, 1100);
  untilEvent(three, 'scarecrowPlaced', 4);
  placePlayer(three, 600, 1100);
  three.builds.cds.scarecrow = 0;
  untilEvent(three, 'scarecrowPlaced', 2);
  assert.equal(three.builds.scarecrows.length, spec.max[2]);
  const [c1, c3] = three.builds.scarecrows;
  assert.deepEqual([c1.taunt, c1.hp, c1.maxHp], [spec.taunt[2], spec.hp[2], spec.hp[2]]);
  assert.equal(tauntAt(three, 420, 1100), c1, '둘 다 안이면 가까운 쪽');
  assert.equal(tauntAt(three, 480, 1100), c3);
  three.builds.cds.scarecrow = 1e9;
  placePlayer(three, 500, 1360);
  const end = untilEvent(three, 'scarecrowBurst', spec.life[2] + 0.5);
  assert.equal(end.r, spec.burstRadius[2]);
  // 1단계는 최대 1: 둘째를 세우면 첫째가 빠지며 터진다
  const one = dodamWith({ scarecrow: 1 });
  placePlayer(one, 300, 1100);
  untilEvent(one, 'scarecrowPlaced', 4);
  placePlayer(one, 600, 1100);
  one.builds.cds.scarecrow = 0;
  const swap = [];
  tick(one, 1, STOP, { onTick: (s, ev) => { swap.push(...ev.filter(e => e.type === 'scarecrowBurst' || e.type === 'scarecrowPlaced')); return swap.some(e => e.type === 'scarecrowPlaced'); } });
  assert.deepEqual(swap.map(e => e.type), ['scarecrowBurst', 'scarecrowPlaced']);
  assert.equal(one.builds.scarecrows.length, 1);
});

// ───────────────────────── 용감한 주민(구조대) ─────────────────────────

test('용감한 주민: 피오 줄 주민 발사 간격 0.8 → 0.6 → 0.4초 · 다올 줄 1명당 장판 피해 +6% → +9% → +12%(최대 +60/90/120%) · 도담 줄 1명당 설치 쿨 −4% → −6% → −8%(최대 −50%)', () => {
  for (const [brave, interval] of [[0, LINE.villagerFireInterval], [1, LINE.villagerFireInterval * 0.75], [2, LINE.villagerFireInterval * 0.5]]) {
    const state = quiet('pio');
    state.cards.owned.brave = brave;
    placePlayer(state, 500, 1100);
    addLine(state, 1);
    state.line[0].fireCd = 0;
    spawnEnemy(state, 'moth', 500, 950, { ...SOLID });
    const seen = new Set();
    const times = [];
    tick(state, 2.5, STOP, { onTick: s => { for (const shot of s.shots) if (shot.from === 'villager' && !seen.has(shot)) { seen.add(shot); times.push(s.t); } return false; } });
    assert.ok(times.length >= 3, `brave ${brave}: 주민 사격 ${times.length}번`);
    for (let i = 1; i < times.length; i++) assert.ok(near(times[i] - times[i - 1], interval, 1.5 * STEP), `brave ${brave}: 간격 ${(times[i] - times[i - 1]).toFixed(3)}`);
  }
  for (const [brave, n, bonus] of [[0, 5, 0.3], [1, 5, 0.45], [2, 5, 0.6], [0, 12, 0.6], [1, 12, 0.9], [2, 12, 1.2]]) {
    const state = quiet('daol', 3);
    state.cards.owned.brave = brave;
    addLine(state, n);
    closeField(state, 500, 500, 60);
    const ring = state.thread.loops[0];
    assert.ok(ring, `brave ${brave} · ${n}명: 장판`);
    assert.ok(near(ring.dps, WEAVER.fieldDps * (1 + bonus), 1e-9), `brave ${brave} · ${n}명: 장판 피해 ${ring.dps}`);
  }
  for (const [brave, n, scale] of [[0, 5, 0.8], [1, 5, 0.7], [2, 5, 0.6], [2, 10, 0.5], [0, 12, 0.6]]) {
    const state = quiet('dodam');
    state.cards.owned.brave = brave;
    placePlayer(state, 500, 1150);
    addLine(state, n);
    let cd = null;
    tick(state, 2, STOP, { onTick: (s, ev) => { if (cd === null && all(ev, 'buildPlaced').some(e => e.kind === 'turret')) cd = s.builds.cds.turret; return cd !== null; } });
    assert.ok(cd !== null && near(cd, BUILDER.turret.every[0] * scale, 1e-9), `brave ${brave} · ${n}명: 다음 포탑까지 ${cd}`);
  }
});

// ───────────────────────── 처치 원인 · 봇 ─────────────────────────

test('처치 원인(무기별 몫): 탄 from이 원인(빛탄 shot · 별 파편 star · 줄 주민 villager · 반딧불 firefly · 포탑 turret · 불새 phoenix · 얼음 조각 iceShard) · WEAPON_KILL_CAUSES가 모든 무기를 덮고 weaponKills가 캐릭터 무기별로 더한다', () => {
  const state = quiet('pio');
  holdFireflies(state);
  placePlayer(state, 500, 1300);
  const froms = ['pio', 'star', 'villager', 'firefly', 'turret', 'phoenix', 'iceShard'];
  froms.forEach((from, i) => {
    const x = 150 + i * 110;
    spawnEnemy(state, 'moth', x, 600, weak(5));
    state.shots.push({ x, y: 700, vx: 0, vy: -400, life: 1, damage: 10, from, r: 4, pierce: 0, hitId: 0 });
  });
  tick(state, 0.5);
  assert.deepEqual(state.stats.byCause, { shot: 1, star: 1, villager: 1, firefly: 1, turret: 1, phoenix: 1, iceShard: 1 });
  const weapons = ITEMS.filter(item => item.cat === 'weapon').map(item => item.id).sort();
  assert.deepEqual(Object.keys(WEAPON_KILL_CAUSES).sort(), weapons, '무기마다 처치 원인');
  const causes = Object.values(WEAPON_KILL_CAUSES).flat();
  assert.equal(new Set(causes).size, causes.length, '원인은 한 무기에만');
  // v0.21(Core-W): 캐릭터 무기에 전설(은하수·불꽃 요새)이 더해져 0으로 함께 나온다
  assert.deepEqual(weaponKills(state), { split: 2, firefly: 1, orbit: 0, meteor: 0, milkyway: 0 });
  const dodam = quiet('dodam');
  dodam.stats.byCause = { turret: 4, phoenix: 2, mine: 1, fire: 1, scarecrow: 3, hammer: 9 };
  assert.deepEqual(weaponKills(dodam), { turret: 6, mine: 2, totem: 0, scarecrow: 3, fireTower: 0 });
});

test('도담 봇(builder · builderNaive): 준비된 설치물이 있고 둘레가 조용하면 잠깐 멈춰 세운다 · 60초 동안 멈춰 세운 설치물이 여럿', () => {
  for (const strategy of ['builder', 'builderNaive']) {
    const state = startNight({ seed: 11, firstNight: false, night: 'orchard', event: null, slot80: 'dodam', experiment: 'builder' });
    const bot = createBot(STRATEGIES[strategy]);
    for (let i = 0; i < 60 * 60 && state.phase !== 'ended'; i++) {
      if (state.phase === 'cards' && state.cards.offer) chooseCard(state, bot.pickCard(state));
      stepNight(state, STEP, bot.input(state));
      drainEvents(state);
    }
    assert.ok(state.stats.exp.stillBuilds >= 8, `${strategy}: 멈춰 세운 수 ${state.stats.exp.stillBuilds}`);
    assert.ok(bot.memory.stills >= 5, `${strategy}: 멈춤 ${bot.memory.stills}번`);
  }
});
