// v0.18 캐릭터·무기 QA 검사: 피오(탄막: 반딧불·회전 등불) · 다올(장판: 얼음 장판·번개 장판) · 도담(설치: 포탑·불씨 지뢰·화염 토템·망치) · 카드 풀.
// 설계: docs/design/afterlight-v018-roster.md. 수치는 모두 config.js(PIO_WEAPONS·DAOL_WEAPONS·BUILDER·WEAPON_CARDS)에서 읽는다.
// 규칙만 보려고 진행자를 멈춘 조용한 밤(quietNight)에 검사할 것만 놓는다. 움직이지 않는 적은 FROZEN, 죽지 않는 적은 SOLID.
// 피오의 기본 빛탄은 tick(noFire)이 막는다(무기 몫만 본다). 봇 결과가 아니라 규칙 검사다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnEnemy } from '../../src/core/enemies.js';
import { spawnBoss } from '../../src/core/boss.js';
import { damageEnemy } from '../../src/core/damage.js';
import { freezeInside, zapField } from '../../src/core/weapons.js';
import { forceGoldWindow } from '../../src/core/lighthouse.js';
import { drainEvents, chooseCard, runSummary, hudSnapshot, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { PIO_WEAPONS, DAOL_WEAPONS, BUILDER, WEAPON_CARDS, CARDS, EXPERIMENT } from '../../src/core/config.js';
import { INFUSION } from '../../src/core/config.js';
import { ITEM_BY_ID } from '../../src/core/items.js';
import { quietNight, placePlayer, addLine, untilCards, FROZEN, first, all } from './helpers12.js';
import { tick, walkPath } from './helpers13.js';

const HP = 99999;
const SOLID = Object.freeze({ ...FROZEN, hp: HP, maxHp: HP });
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const lost = enemy => HP - enemy.hp;
// v0.22 무기 피해는 늘 × INFUSION.baseScale(빛 머금기의 기본 낮춤, items.weaponPower). 무기 피해 기대값에 곱한다(망치·줄 주민 탄은 무기가 아니라 그대로)
const B = INFUSION.baseScale;
const nearAll = (got, want) => got.length === want.length && got.every((v, i) => near(v, want[i]));
const ALL_WEAPONS = WEAPON_CARDS.map(card => card.id);
const OWN = { pio: ['firefly', 'orbit'], daol: ['iceField', 'zapField'], dodam: ['turret', 'mine', 'totem'] };

// 연습 무리(1.2초)를 끝난 것으로 둔다(PM 기본 검사와 같은 방식)
function skipPractice(state) {
  state.practice = { kind: state.experiment, phase: 'done', x: 0, y: 0, r: 0, ax: 0, ay: 0, bx: 0, by: 0, ids: [], left: 0, count: 0, startedAt: 0, slowUntil: -1, endedAt: 0 };
  return state;
}
// 캐릭터의 조용한 밤: 피오 = 실험 없음, 다올 = weaver(연습 끝), 도담 = builder. 9초·24초 시작 나방 떼도 끈다.
function quiet(character, seed = 5) {
  const experiment = character === 'daol' ? 'weaver' : character === 'dodam' ? 'builder' : null;
  const state = quietNight({ seed, experiment });
  state.director.openingDone = 99;
  if (experiment === 'weaver') skipPractice(state);
  return state;
}
// 반딧불 자동 발사를 멈춘다(손으로 넣은 탄 하나만 볼 때)
function holdFireflies(state) {
  state.weaponFx = { fireflyCd: 1e9, orbitAngle: 0, orbitBossAt: -9 };
}
// 격자를 지금 적으로 다시 채운다(sim.stepNight 밖에서 무기 함수를 바로 부를 때)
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
// 맵 가장자리를 따라 크게 도는 길(설치물이 서로 막지 않게 멀리 걷는다. 등대 원과도 멀다)
const RIM = [{ x: 900, y: 150 }, { x: 900, y: 1300 }, { x: 100, y: 1300 }, { x: 100, y: 150 }, { x: 900, y: 150 }];
// 첫 사건까지 진행(onTick이 true를 돌려주면 멈춘다)
function untilEvent(state, type, seconds = 8, input = { x: 0, y: 0 }) {
  let hit = null;
  tick(state, seconds, input, { onTick: (s, ev) => { hit = hit || first(ev, type); return Boolean(hit); } });
  return hit;
}
// 레벨업 카드 창을 times번 열어 나온 카드를 모은다. 고르지 않고 창만 닫는다(카드 단계가 바뀌지 않게).
function sampleOffers(state, times) {
  const seen = new Map();
  for (let i = 0; i < times; i++) {
    state.cards.pendingLevels = 1;
    untilCards(state);
    assert.equal(state.phase, 'cards', '카드 창이 열린다');
    for (const card of state.cards.offer) seen.set(card.id, card);
    state.cards.offer = null;
    state.cards.pendingLevels = 0;
    state.phase = 'playing';
    state.timeScale = 1;
  }
  return seen;
}

// ───────────────────────── 피오: 반딧불 ─────────────────────────

test('반딧불 유도: 위로 날던 유도탄이 오른쪽 옆 적 쪽으로 초당 7라디안까지 꺾여 맞힌다 · 같은 탄을 유도 없이 쏘면 빗나간다', () => {
  const spec = PIO_WEAPONS.firefly;
  const fly = homing => {
    const state = quiet('pio');
    state.cards.owned.firefly = 1;
    holdFireflies(state);
    placePlayer(state, 500, 1200);
    const target = spawnEnemy(state, 'moth', 650, 900, { ...SOLID });
    const shot = { x: 500, y: 900, vx: 0, vy: -spec.speed, life: spec.life, damage: spec.damage[0], from: 'firefly', r: spec.r, pierce: 0, hitId: 0, homing, target };
    state.shots.push(shot);
    const headings = [Math.atan2(shot.vy, shot.vx)];
    const bearings = [Math.atan2(target.y - shot.y, target.x - shot.x)];
    const events = tick(state, spec.life + 0.1, { x: 0, y: 0 }, { onTick: s => {
      if (!s.shots.includes(shot)) return false;
      headings.push(Math.atan2(shot.vy, shot.vx));
      bearings.push(Math.atan2(target.y - shot.y, target.x - shot.x));
      return false;
    } });
    return { state, target, events, headings, bearings, shot };
  };
  const homing = fly(true);
  assert.equal(lost(homing.target), spec.damage[0], '옆(90도 밖)의 적을 쫓아가 맞혔다');
  assert.ok(all(homing.events, 'shotHit').some(e => e.from === 'firefly'));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  // 한 틱에 꺾이는 각은 turn × dt를 넘지 않고, 목표와의 각 차이는 줄어든다
  for (let i = 1; i < homing.headings.length; i++) assert.ok(Math.abs(wrap(homing.headings[i] - homing.headings[i - 1])) <= spec.turn * STEP + 1e-9, `틱 ${i} 꺾임`);
  const off = i => Math.abs(wrap(homing.bearings[i] - homing.headings[i]));
  assert.ok(off(0) > 1.4, `처음엔 목표가 옆(${off(0).toFixed(2)}라디안)`);
  assert.ok(off(Math.min(20, homing.headings.length - 1)) < 0.3, '0.33초 뒤에는 거의 목표를 향한다');
  assert.ok(near(Math.hypot(homing.shot.vx, homing.shot.vy), spec.speed, 1e-6), '꺾여도 속도는 그대로');
  const straight = fly(false);
  assert.equal(straight.target.hp, HP, '유도 없는 같은 탄은 위로 곧장 날아가 빗나간다');
});

test('반딧불 단계: 1단계 1.4초마다 2마리·피해 12 · 2단계 1.2초마다 3마리 · 3단계 1.2초마다 4마리·피해 16·꿰뚫기 1 · 모두 유도탄(from firefly)', () => {
  const spec = PIO_WEAPONS.firefly;
  for (const level of [1, 2, 3]) {
    const L = level - 1;
    const state = quiet('pio');
    state.cards.owned.firefly = level;
    placePlayer(state, 500, 1200);
    for (let i = 0; i < 5; i++) spawnEnemy(state, 'moth', 380 + i * 60, 950, { ...SOLID });
    const launches = [];
    const shots = new Map();
    tick(state, 3.6, { x: 0, y: 0 }, { onTick: (s, ev) => {
      launches.push(...all(ev, 'fireflies'));
      for (const shot of s.shots) if (shot.from === 'firefly' && !shots.has(shot)) shots.set(shot, { pierce: shot.pierce, damage: shot.damage, homing: shot.homing, speed: Math.hypot(shot.vx, shot.vy) });
      return false;
    } });
    assert.ok(launches.length >= 2, `${level}단계 발사 ${launches.length}번`);
    assert.ok(launches.every(e => e.count === spec.count[L]), `${level}단계 한 번에 ${spec.count[L]}마리`);
    assert.ok(near(launches[1].t - launches[0].t, spec.interval[L], 2.5 * STEP), `${level}단계 간격 ${(launches[1].t - launches[0].t).toFixed(3)}초`);
    assert.ok(near(launches[0].t, 0.6, 2.5 * STEP), '첫 발사는 0.6초');
    const born = [...shots.values()];
    assert.ok(born.length >= spec.count[L] * 2);
    for (const b of born) {
      assert.ok(near(b.damage, spec.damage[L] * B), `${level}단계 한 발 ${b.damage}`);
      assert.equal(b.pierce, spec.pierce[L]);
      assert.equal(b.homing, true);
      assert.ok(near(b.speed, spec.speed, 1e-6));
    }
  }
});

test('반딧불 3단계 꿰뚫기: 탄 하나가 약한 나방 둘을 쓰러뜨린다(꿰뚫기 0인 탄은 하나) · 처치 원인 firefly', () => {
  const spec = PIO_WEAPONS.firefly;
  const fire = pierce => {
    const state = quiet('pio');
    state.cards.owned.firefly = 3;
    holdFireflies(state);
    placePlayer(state, 500, 1300);
    const moths = [0, 1, 2].map(i => spawnEnemy(state, 'moth', 500, 900 - i * 40, { ...FROZEN, hp: 10, maxHp: 10 }));
    state.shots.push({ x: 500, y: 1050, vx: 0, vy: -spec.speed, life: spec.life, damage: spec.damage[2], from: 'firefly', r: spec.r, pierce, hitId: 0, homing: true, target: moths[0] });
    tick(state, spec.life + 0.2);
    return { dead: moths.filter(m => m.dead).length, byCause: state.stats.byCause.firefly || 0 };
  };
  assert.deepEqual(fire(spec.pierce[2]), { dead: 2, byCause: 2 });
  assert.deepEqual(fire(0), { dead: 1, byCause: 1 });
});

// ───────────────────────── 피오: 회전 등불 ─────────────────────────

test('회전 등불: 등불 자리의 적이 14 피해(orbitHit) · 같은 적은 0.4초에 한 번(반대편 등불이 바로 닿아도) · 다른 적은 따로 맞는다 · state.orbiters', () => {
  const spec = PIO_WEAPONS.orbit;
  const state = quiet('pio');
  state.cards.owned.orbit = 1;
  holdFireflies(state);
  placePlayer(state, 500, 1000);
  // 다음 틱 등불 i의 자리: 각 = orbitAngle + spin·dt + i·2π/개수, 중심 (피오 x, 피오 y − 14)
  const nextSpot = i => {
    const a = state.weaponFx.orbitAngle + spec.spin * STEP + (i * Math.PI * 2) / spec.count[0];
    return { x: state.player.x + Math.cos(a) * spec.radius[0], y: state.player.y - 14 + Math.sin(a) * spec.radius[0] };
  };
  const park = enemy => { enemy.x = 120; enemy.y = 160; enemy.kvx = 0; enemy.kvy = 0; };
  const moth = spawnEnemy(state, 'moth', nextSpot(0).x, nextSpot(0).y, { ...SOLID });
  let events = tick(state, STEP);
  assert.equal(all(events, 'orbitHit').length, 1, '등불 0이 닿았다');
  assert.ok(near(lost(moth), spec.damage[0] * B), `등불 피해 ${lost(moth)}`);
  assert.equal(state.orbiters.length, spec.count[0]);
  for (const o of state.orbiters) assert.ok(near(Math.hypot(o.x - state.player.x, o.y - (state.player.y - 14)), spec.radius[0], 1e-6));
  const hitAt = moth.orbitHitAt;
  // 같은 적을 반대편 등불(1번)의 다음 자리로: 0.4초 안이라 맞지 않는다
  Object.assign(moth, nextSpot(1), { kvx: 0, kvy: 0 });
  events = tick(state, STEP);
  assert.equal(all(events, 'orbitHit').length, 0, '같은 적은 0.4초 안에 다시 맞지 않는다');
  assert.ok(near(lost(moth), spec.damage[0] * B));
  // 다른 적은 따로 맞는다
  const other = spawnEnemy(state, 'moth', nextSpot(1).x, nextSpot(1).y, { ...SOLID });
  park(moth);
  events = tick(state, STEP);
  assert.ok(near(lost(other), spec.damage[0] * B), '다른 적은 쿨다운과 상관없이 맞는다');
  park(other);
  // 0.4초 직전에는 아직, 0.4초가 지나면 다시 맞는다
  tick(state, spec.perEnemyCd - (state.t - hitAt) - 3 * STEP, { x: 0, y: 0 }, { onTick: () => { park(moth); park(other); return false; } });
  Object.assign(moth, nextSpot(0), { kvx: 0, kvy: 0 });
  tick(state, STEP);
  assert.ok(near(lost(moth), spec.damage[0] * B), `0.4초 전(${(state.t - hitAt).toFixed(3)}초)에는 아직`);
  tick(state, 4 * STEP, { x: 0, y: 0 }, { onTick: () => { park(moth); return false; } });
  Object.assign(moth, nextSpot(0), { kvx: 0, kvy: 0 });
  events = tick(state, STEP);
  assert.ok(state.t - hitAt >= spec.perEnemyCd);
  assert.ok(near(lost(moth), spec.damage[0] * B * 2), '0.4초가 지나면 다시 맞는다');
  assert.equal(state.stats.byCause.orbit || 0, 0, '죽지 않았으니 처치 0');
});

test('회전 등불: 보스도 맞는다(탄과 같이 장수풍뎅이 껍질 ×0.7, 0.4초에 한 번) · 3단계는 4개·반지름 66·피해 18 · 처치 원인 orbit', () => {
  const spec = PIO_WEAPONS.orbit;
  const state = quiet('pio');
  state.cards.owned.orbit = 2;
  holdFireflies(state);
  placePlayer(state, 500, 1100);
  spawnBoss(state);
  const boss = state.boss;
  Object.assign(boss, { state: 'recover', timer: 99, ashTimer: 99, chargeTimer: 99 });
  // 보스 몸통 기준점(보스 y − 30)이 등불 고리 위에 오게
  boss.x = 500 + spec.radius[1];
  boss.y = 1100 - 14 + 30;
  const before = boss.hp;
  const events = tick(state, 2);
  const hits = all(events, 'bossHit').filter(e => e.cause === 'shot');
  assert.ok(hits.length >= 2, `보스 명중 ${hits.length}번`);
  for (let i = 1; i < hits.length; i++) assert.ok(hits[i].t - hits[i - 1].t >= spec.perEnemyCd - 1e-9, '보스도 0.4초에 한 번');
  assert.ok(near(before - boss.hp, hits.length * spec.damage[1] * B * 0.7, 1e-6), `껍질 ×0.7(v0.23 PM, 장수풍뎅이): ${before - boss.hp}`);
  // 3단계 모양과 처치 원인
  const s3 = quiet('pio');
  s3.cards.owned.orbit = 3;
  holdFireflies(s3);
  placePlayer(s3, 500, 1000);
  tick(s3, STEP);
  assert.equal(s3.orbiters.length, spec.count[2]);
  assert.ok(near(Math.hypot(s3.orbiters[0].x - 500, s3.orbiters[0].y - 986), spec.radius[2], 1e-6));
  const a = s3.weaponFx.orbitAngle + spec.spin * STEP;
  const weak = spawnEnemy(s3, 'moth', 500 + Math.cos(a) * spec.radius[2], 986 + Math.sin(a) * spec.radius[2], { ...FROZEN, hp: spec.damage[2] * B, maxHp: spec.damage[2] * B });
  tick(s3, STEP);
  assert.ok(weak.dead, '3단계 18 피해로 체력 18 나방이 쓰러진다');
  assert.equal(s3.stats.byCause.orbit, 1);
});

// ───────────────────────── 다올: 얼음 장판 ─────────────────────────

test('얼음 장판: 언 적은 언 시간(1단계 1.4초 · 2단계 2.0초) 동안 움직이지도 때리지도 않는다 · 녹으면 다시 움직이고 닿으면 때린다', () => {
  const spec = DAOL_WEAPONS.iceField;
  for (const level of [1, 2]) {
    const freeze = spec.freeze[level - 1];
    const state = quiet('daol');
    state.cards.owned.iceField = level;
    placePlayer(state, 500, 1000);
    const touching = spawnEnemy(state, 'moth', 505, 1000, { hp: HP, maxHp: HP }); // 다올 몸에 겹친 나방
    const walker = spawnEnemy(state, 'moth', 500, 840, { hp: HP, maxHp: HP }); // 멀리서 다가오는 나방
    const t0 = state.t;
    const count = freezeInside(state, [touching, walker], 500, 1000);
    assert.equal(count, 2);
    assert.ok(near(walker.frozenUntil, t0 + freeze));
    const events = drainEvents(state);
    assert.equal(first(events, 'freeze').count, 2);
    const start = { x: walker.x, y: walker.y };
    let firstHit = null;
    let movedAt = null;
    tick(state, freeze + 0.6, { x: 0, y: 0 }, { onTick: (s, ev) => {
      firstHit = firstHit || first(ev, 'playerHit');
      if (movedAt === null && Math.hypot(walker.x - start.x, walker.y - start.y) > 0.5) movedAt = s.t;
      return false;
    } });
    assert.ok(firstHit, `${level}단계: 녹은 뒤에는 닿은 나방이 때린다`);
    assert.ok(firstHit.t - t0 >= freeze - 1e-9 && firstHit.t - t0 <= freeze + 3 * STEP, `${level}단계: 첫 피격 ${(firstHit.t - t0).toFixed(3)}초(언 시간 ${freeze})`);
    assert.ok(movedAt !== null && movedAt - t0 >= freeze - 1e-9 && movedAt - t0 <= freeze + 3 * STEP, `${level}단계: 다시 움직인 시각 ${movedAt && (movedAt - t0).toFixed(3)}초`);
    assert.equal(state.stats.exp.freezes, 2);
  }
});

test('얼음 장판 3단계(깨짐): 언 적은 모든 피해 ×1.5 · 1·2단계는 ×1 · 녹은 뒤에는 ×1', () => {
  const spec = DAOL_WEAPONS.iceField;
  for (const level of [1, 2, 3]) {
    const mult = spec.shatter[level - 1];
    const state = quiet('daol');
    state.cards.owned.iceField = level;
    const moth = spawnEnemy(state, 'moth', 300, 300, { ...SOLID });
    freezeInside(state, [moth], 300, 300);
    assert.equal(moth.shatter, mult);
    damageEnemy(state, moth, 10, 'zap', 0, 0, 0);
    assert.ok(near(lost(moth), 10 * mult), `${level}단계 언 적 피해 ${lost(moth)}`);
    tick(state, spec.freeze[level - 1] + 0.05);
    const before = moth.hp;
    damageEnemy(state, moth, 10, 'zap', 0, 0, 0);
    assert.ok(near(before - moth.hp, 10), `${level}단계 녹은 뒤 피해 ${before - moth.hp}`);
  }
  assert.equal(spec.shatter[2], 1.5);
});

test('얼음 장판: 고리를 닫는 순간 안의 적이 언다(freeze 사건 · frozenUntil = 닫은 시각 + 1.4) · 3단계는 닫는 한 방부터 ×1.5 · 장판에 ice 단계', () => {
  const closeAround = level => {
    const state = quiet('daol', 3);
    state.cards.owned.iceField = level;
    const moths = [0, 1, 2].map(i => spawnEnemy(state, 'moth', 500 + (i - 1) * 14, 500, { ...SOLID }));
    placeHead(state, 500, 560);
    let closed = null;
    let freeze = null;
    let ring = null;
    tick(state, 6, walkPath(circlePath(500, 500, 60)), { onTick: (s, ev) => {
      closed = closed || first(ev, 'loopClosed');
      freeze = freeze || first(ev, 'freeze');
      ring = ring || first(ev, 'emberRing');
      return Boolean(closed);
    } });
    return { state, moths, closed, freeze, ring };
  };
  const one = closeAround(1);
  assert.ok(one.closed, '고리가 닫혔다');
  assert.ok(one.freeze, 'freeze 사건');
  assert.equal(one.freeze.count, 3);
  assert.equal(one.freeze.t, one.closed.t, '닫는 틱에 언다');
  for (const m of one.moths) assert.ok(near(m.frozenUntil, one.closed.t + DAOL_WEAPONS.iceField.freeze[0]));
  assert.equal(one.ring.ice, 1, '장판에 얼음 단계가 붙는다');
  const three = closeAround(3);
  assert.ok(three.closed);
  assert.ok(near(lost(three.moths[0]) / lost(one.moths[0]), 1.5, 1e-9), `3단계 첫 한 방 ${lost(three.moths[0])} 대 1단계 ${lost(one.moths[0])}`);
});

// ───────────────────────── 다올: 번개 장판 ─────────────────────────

test('번개 장판: 장판 안 적 하나에 22, 80 안 가장 가까운 적으로 15씩 튄다(1단계 2번 · 2단계 3번) · 80 밖은 안 튄다 · 3단계는 두 줄기 · 튄 번개 처치는 zap', () => {
  const spec = DAOL_WEAPONS.zapField;
  const strike = (level, gap, weakD = false) => {
    const state = quiet('daol');
    const a = spawnEnemy(state, 'moth', 300, 300, { ...SOLID });
    const b = spawnEnemy(state, 'moth', 370, 300, { ...SOLID });
    const c = spawnEnemy(state, 'moth', 440, 300, { ...SOLID });
    const d = spawnEnemy(state, 'moth', 440 + gap, 300, weakD ? { ...FROZEN, hp: 10, maxHp: 10 } : { ...SOLID });
    rebuildGrid(state);
    const ring = { zap: level, zapCd: 0 };
    zapField(state, ring, [a], STEP);
    return { state, ring, zaps: all(drainEvents(state), 'fieldZap'), losses: [a, b, c, d].map(lost), d };
  };
  let r = strike(1, 79);
  assert.equal(r.zaps.length, spec.strikes[0]);
  assert.equal(r.zaps[0].points.length, 1 + spec.chain[0], '1단계: 첫 적 + 2번 튐');
  assert.ok(nearAll(r.losses, [spec.damage * B, spec.chainDamage * B, spec.chainDamage * B, 0]), `1단계 ${r.losses}`);
  assert.deepEqual(r.zaps[0].points[0], { x: 300, y: 300 }, '첫 점은 번개를 맞은 장판 안 적');
  assert.ok(near(r.ring.zapCd, spec.interval[0]));
  r = strike(2, 79);
  assert.equal(r.zaps[0].points.length, 1 + spec.chain[1], '2단계: 3번 튐(79 거리까지)');
  assert.ok(nearAll(r.losses, [spec.damage * B, spec.chainDamage * B, spec.chainDamage * B, spec.chainDamage * B]), `2단계 ${r.losses}`);
  r = strike(2, 81);
  assert.equal(r.zaps[0].points.length, 3, '80 밖(81)은 튀지 않는다');
  assert.equal(r.losses[3], 0);
  r = strike(3, 79);
  assert.equal(r.zaps.length, spec.strikes[2], '3단계: 두 줄기');
  assert.ok(nearAll(r.losses, [spec.damage * 2 * B, spec.chainDamage * 2 * B, spec.chainDamage * 2 * B, spec.chainDamage * 2 * B]), `3단계 ${r.losses}`);
  assert.equal(r.state.stats.exp.zaps, 2);
  r = strike(2, 79, true);
  assert.ok(r.d.dead, '튄 번개(15)로 체력 10 적이 쓰러진다');
  assert.equal(r.state.stats.byCause.zap, 1);
  assert.equal(r.state.stats.exp.zapKills, 1);
});

test('번개 장판 간격: 장판마다 1단계 0.7초 · 2단계 0.5초에 한 번(장판 안 적이 없으면 치지 않는다)', () => {
  const spec = DAOL_WEAPONS.zapField;
  for (const level of [1, 2]) {
    const state = quiet('daol');
    const a = spawnEnemy(state, 'moth', 300, 300, { ...SOLID });
    rebuildGrid(state);
    const ring = { zap: level };
    const times = [];
    for (let i = 0; i < Math.round(2.2 / STEP); i++) {
      state.t += STEP;
      zapField(state, ring, [a], STEP);
      for (const e of all(drainEvents(state), 'fieldZap')) times.push(e.t);
    }
    assert.ok(times.length >= 3, `${level}단계 번개 ${times.length}번`);
    for (let i = 1; i < times.length; i++) assert.ok(near(times[i] - times[i - 1], spec.interval[level - 1], 1.5 * STEP), `${level}단계 간격 ${(times[i] - times[i - 1]).toFixed(3)}`);
    const empty = { zap: level, zapCd: 0 };
    zapField(state, empty, [], STEP);
    assert.equal(all(drainEvents(state), 'fieldZap').length, 0, '장판 안 적이 없으면 치지 않는다');
  }
});

test('번개 장판: 카드가 있으면 다올이 닫은 장판(emberRing zap 1)에 실제로 번개가 내려친다(0.3초 뒤 첫 번개, 그다음 0.7초마다)', () => {
  const state = quiet('daol', 3);
  state.cards.owned.zapField = 1;
  const moths = [0, 1].map(i => spawnEnemy(state, 'moth', 490 + i * 20, 500, { ...SOLID }));
  placeHead(state, 500, 560);
  let ring = null;
  const zaps = [];
  tick(state, 9, walkPath(circlePath(500, 500, 60)), { onTick: (s, ev) => {
    ring = ring || first(ev, 'emberRing');
    zaps.push(...all(ev, 'fieldZap'));
    return zaps.length >= 3;
  } });
  assert.ok(ring, '장판이 깔렸다');
  assert.equal(ring.zap, 1);
  assert.ok(zaps.length >= 3, `번개 ${zaps.length}번`);
  assert.ok(near(zaps[0].t - ring.t, 0.3, 2.5 * STEP), `첫 번개 ${(zaps[0].t - ring.t).toFixed(3)}초 뒤`);
  assert.ok(near(zaps[1].t - zaps[0].t, DAOL_WEAPONS.zapField.interval[0], 2.5 * STEP));
  assert.ok(zaps.every(z => moths.some(m => Math.abs(m.x - z.points[0].x) <= 1 && Math.abs(m.y - z.points[0].y) <= 1)), '첫 점은 장판 안 나방');
});

// ───────────────────────── 도담(설치) ─────────────────────────

test('도담: 하트 6 · 직접 쏘지 않는다(피오·줄 주민 탄 0, 포탑 탄만) · 포탑 1단계로 시작 · HUD·판 요약의 캐릭터·무기·설치 수', () => {
  const state = quiet('dodam');
  placePlayer(state, 500, 1100);
  addLine(state, 4);
  for (const villager of state.line) villager.fireCd = 0; // 쏠 수 있다면 바로 쏘게
  assert.equal(state.player.hearts, BUILDER.hearts);
  assert.equal(state.player.maxHearts, BUILDER.hearts);
  for (const id of ALL_WEAPONS) assert.equal(state.cards.owned[id], id === 'turret' ? 1 : 0, id);
  for (let i = 0; i < 4; i++) spawnEnemy(state, 'moth', 420 + i * 50, 960, { ...SOLID });
  const froms = new Set();
  tick(state, 3, { x: 0, y: 0 }, { noFire: false, onTick: s => { for (const shot of s.shots) froms.add(shot.from); return false; } });
  assert.ok(!froms.has('pio') && !froms.has('villager') && !froms.has('firefly'), `탄 종류 ${[...froms]}`);
  assert.ok(froms.has('turret'), '포탑은 쏜다');
  const hud = hudSnapshot(state);
  assert.equal(hud.character, 'dodam');
  assert.equal(hud.autoFire, false);
  // v0.19 HUD builds에 허수아비 수·준비된 설치물·망치 고리가 더해졌다(설계 변경): 설치 수만 본다
  assert.deepEqual({ turrets: hud.builds.turrets, mines: hud.builds.mines, totems: hud.builds.totems }, { turrets: 1, mines: 0, totems: 0 });
  assert.equal(hud.weapons.turret, 1);
  const summary = runSummary(state);
  assert.equal(summary.character, 'dodam');
  assert.deepEqual(summary.weapons, { turret: 1 });
  assert.equal(summary.experiment.id, 'builder');
  // 대조: 피오(기본 판)는 같은 자리에서 쏜다
  const pio = quiet('pio');
  placePlayer(pio, 500, 1100);
  for (let i = 0; i < 4; i++) spawnEnemy(pio, 'moth', 420 + i * 50, 960, { ...SOLID });
  const pioFroms = new Set();
  tick(pio, 1, { x: 0, y: 0 }, { noFire: false, onTick: s => { for (const shot of s.shots) pioFroms.add(shot.from); return false; } });
  assert.ok(pioFroms.has('pio'));
  assert.equal(hudSnapshot(pio).character, 'pio');
  assert.equal(hudSnapshot(pio).builds, null);
});

// v0.19 「멈추면 뚝딱」(설계 변경, afterlight-v019-stage1.md §3.3): 걷는 동안에는 지뢰만 떨군다. 포탑·토템은 준비만 되고 멈춰 서야 선다.
// (옛 판은 걷기만 해도 포탑·토템이 섰다. 멈춤 규칙의 자세한 검사는 v019-arsenal.test.js)
test('도담 설치 주기(v0.19): 걷는 동안 지뢰 1.4초 → 1.6초마다(최대 6, 넘으면 가장 오래된 것부터 사라짐) · 포탑(0.8초)·토템(2.6초)은 준비만 되고 걷는 동안 서지 않는다 · 멈추면 먼저 준비된 포탑 → 토템 순서로 발밑에 선다', () => {
  const state = quiet('dodam');
  state.cards.owned.mine = 1;
  state.cards.owned.totem = 1;
  placePlayer(state, RIM[3].x, RIM[3].y);
  const placed = { turret: [], mine: [], totem: [] };
  const gone = [];
  tick(state, 12.5, walkPath(RIM), { onTick: (s, ev) => {
    for (const e of all(ev, 'buildPlaced')) {
      placed[e.kind].push(e.t);
      assert.ok(Math.hypot(e.x - s.player.x, e.y - s.player.y) <= 1, '발밑에 선다');
    }
    gone.push(...all(ev, 'buildGone'));
    return false;
  } });
  // 쿨다운은 틱마다 dt를 빼서 0 이하가 되는 틱에 선다: 부동소수 때문에 한 번에 한 틱(1/60초)까지 늦을 수 있어 간격으로 본다
  const expect = (kind, startAt, every, count) => {
    const times = placed[kind];
    assert.ok(times.length >= count, `${kind} ${times.length}개`);
    assert.ok(near(times[0], startAt, 2 * STEP), `${kind} 첫 설치 ${times[0].toFixed(3)}초(기대 ${startAt})`);
    for (let i = 1; i < count; i++) assert.ok(near(times[i] - times[i - 1], every, 1.5 * STEP), `${kind} ${i + 1}번째 간격 ${(times[i] - times[i - 1]).toFixed(3)}초(기대 ${every})`);
  };
  expect('mine', 1.4, BUILDER.mine.every[0], 7);
  assert.deepEqual([placed.turret.length, placed.totem.length], [0, 0], '걷는 동안 포탑·토템은 서지 않는다');
  assert.deepEqual(state.builds.ready, ['turret', 'totem'], '준비된 순서(포탑 0.8초 · 토템 2.6초)');
  assert.equal(state.builds.mines.length, BUILDER.mine.max[0], '지뢰 최대 6');
  assert.ok(gone.some(e => e.kind === 'mine'), '7번째 지뢰가 놓이면 가장 오래된 지뢰가 사라진다');
  assert.equal(state.stats.exp.mines, placed.mine.length);
  // 멈추면 먼저 준비된 포탑, 0.35초 뒤 토템
  const stand = [];
  tick(state, 1.5, { x: 0, y: 0 }, { onTick: (s, ev) => { stand.push(...all(ev, 'buildPlaced')); return stand.length >= 2; } });
  assert.deepEqual(stand.map(e => e.kind), ['turret', 'totem']);
  // v0.19 PM: 멈춰 세운 설치물은 종류마다 발밑에서 살짝 비켜 선다(포탑 뒤 10, 토템·허수아비 옆 앞 약 25. Art-2 제안)
  assert.ok(stand.every(e => Math.hypot(e.x - state.player.x, e.y - state.player.y) <= 30), '발밑 곁에 선다');
  assert.deepEqual([state.stats.exp.turrets, state.stats.exp.totems], [1, 1]);
});

// v0.19 「멈추면 뚝딱」(설계 변경): 같은 자리에 계속 서 있으면 겹쳐 세우지 않고 다음 준비 때 그 설치물을 고쳐 세운다(수명을 처음으로).
// 지뢰는 걷는 동안만 떨군다. (옛 판: 서 있으면 막혔다가 간격 밖으로 비켜서면 0.2초 안에 섰다)
test('도담 설치 간격(v0.19): 가만히 서 있으면 포탑·토템은 하나씩만 서고 다음 준비 때는 고쳐 세운다(포탑 50 · 토템 40 안) · 지뢰는 서 있으면 안 떨군다 · 간격 밖으로 비켜서면 새로 선다 · 포탑 수명 14초 · 토템 12초', () => {
  const state = quiet('dodam');
  state.cards.owned.mine = 1;
  state.cards.owned.totem = 1;
  placePlayer(state, 500, 1100);
  const repairs = [];
  // v0.21 3차(Core-W): 붙여 세운 포탑·토템은 서로 지켜 수명이 줄지 않는다(builder 토템 불씨). 그래서 고친 그 틱의 남은 수명을 잰다
  // (고친 뒤 같은 틱 갱신에서 불씨로 한 틱(STEP)만큼 더해질 수 있다)
  const repairLife = {};
  tick(state, 10, { x: 0, y: 0 }, { onTick: (s, ev) => {
    for (const e of all(ev, 'buildRepair')) {
      repairs.push(e);
      const item = (e.kind === 'turret' ? s.builds.turrets : s.builds.totems).find(b => b.id === e.id) || (e.kind === 'turret' ? s.builds.turrets : s.builds.totems)[0];
      repairLife[e.kind] = item.until - item.repairedAt;
    }
    return false;
  } });
  assert.equal(state.builds.turrets.length, 1, '서 있으면 포탑 하나');
  assert.equal(state.builds.mines.length, 0, '서 있으면 지뢰 없음');
  assert.equal(state.builds.totems.length, 1, '서 있으면 토템 하나');
  assert.equal(BUILDER.totem.spacing ?? 40, 40, '토템 간격은 기본 40');
  assert.ok(repairs.some(e => e.kind === 'turret') && repairs.some(e => e.kind === 'totem'), '다음 준비 때 고쳐 세운다');
  const firstTurret = state.builds.turrets[0];
  const firstTotem = state.builds.totems[0];
  const lifeOk = (got, life) => got >= life - 1e-9 && got <= life + STEP + 1e-9;
  assert.ok(lifeOk(repairLife.turret, BUILDER.turret.life[0]), `고치면 포탑 수명 14초부터(${repairLife.turret})`);
  assert.ok(lifeOk(repairLife.totem, BUILDER.totem.life), `고치면 토템 수명 15초부터(${repairLife.totem})`);
  // 51 비켜서기(첫 포탑·토템에서): 다음 준비 때 둘 다 새로 선다
  placePlayer(state, 551, 1100);
  const fresh = [];
  tick(state, 6.5, { x: 0, y: 0 }, { onTick: (s, ev) => { fresh.push(...all(ev, 'buildPlaced')); return fresh.length >= 2; } });
  assert.deepEqual(fresh.map(e => e.kind).sort(), ['totem', 'turret']);
  assert.equal(state.builds.turrets.length, 2);
  assert.equal(state.builds.totems.length, 2);
  assert.ok(Math.hypot(state.builds.turrets[1].x - firstTurret.x, state.builds.turrets[1].y - firstTurret.y) >= BUILDER.turret.spacing);
  // 비켜선 뒤 고치지 않은 첫 포탑·토템: v0.21 3차부터 붙어 선 포탑·토템은 서로 지켜 남는다(토템 불씨)
  const kept = [];
  tick(state, 16, { x: 0, y: 0 }, { onTick: (s, ev) => { kept.push(...all(ev, 'buildGone')); return false; } });
  assert.ok(!kept.some(e => e.id === firstTurret.id || e.id === firstTotem.id), '서로 지키는 동안은 남는다');
  // 토템을 치우면(더 세우지 않게) 첫 포탑은 수명이 다하면 사라진다
  state.builds.cds.totem = 1e9;
  state.builds.readyAt.totem = null;
  state.builds.totems.length = 0;
  const gone = [];
  tick(state, 23, { x: 0, y: 0 }, { onTick: (s, ev) => { gone.push(...all(ev, 'buildGone')); return gone.some(e => e.id === firstTurret.id); } });
  const turretGone = gone.find(e => e.id === firstTurret.id);
  assert.ok(turretGone && near(turretGone.t, firstTurret.until, 2 * STEP), '첫 포탑이 사라진다');
});

// v0.19 「멈추면 뚝딱」(설계 변경): 포탑·토템은 멈춰 서야 서므로 자리를 옮겨 가며 세워 최대를 본다(옛 판: 테두리를 걷기만 해도 섰다).
test('도담 단계별 최대(v0.19): 2단계 포탑 4 · 지뢰 9 · 토템 3(넘으면 가장 오래된 것부터) · 줄 10명이면 설치 쿨다운 ×0.6', () => {
  const state = quiet('dodam');
  Object.assign(state.cards.owned, { turret: 2, mine: 2, totem: 2 });
  placePlayer(state, RIM[3].x, RIM[3].y);
  addLine(state, 10);
  const scale = 1 - Math.min(BUILDER.buildVillagerMax, BUILDER.buildPerVillager * 10);
  assert.ok(near(scale, 0.6));
  // 걷는 동안: 지뢰만
  const mines = [];
  let maxMines = 0;
  tick(state, 13.8, walkPath(RIM), { onTick: (s, ev) => {
    mines.push(...all(ev, 'buildPlaced'));
    maxMines = Math.max(maxMines, s.builds.mines.length);
    return false;
  } });
  assert.equal(state.line.length, 10, '줄은 그대로(맡기지 않았다)');
  assert.ok(mines.every(e => e.kind === 'mine'));
  assert.ok(near(mines[1].t - mines[0].t, BUILDER.mine.every[1] * scale, 3 * STEP), `지뢰 간격 ${(mines[1].t - mines[0].t).toFixed(3)}`);
  assert.ok(mines.length > BUILDER.mine.max[1], `지뢰 ${mines.length}개`);
  assert.equal(maxMines, BUILDER.mine.max[1]);
  // 자리를 옮겨 가며 멈춰 세운다(자리마다 포탑·토템이 바로 준비되게 쿨다운을 0으로)
  let maxSeen = { turret: 0, totem: 0 };
  const gone = [];
  let turretCd = null;
  for (let i = 0; i < 5; i++) {
    placePlayer(state, 150 + i * 150, 1250);
    state.builds.cds.turret = 0;
    state.builds.cds.totem = 0;
    const here = [];
    tick(state, 1.5, { x: 0, y: 0 }, { onTick: (s, ev) => {
      for (const e of all(ev, 'buildPlaced')) {
        here.push(e.kind);
        if (e.kind === 'turret' && turretCd === null) turretCd = s.builds.cds.turret;
      }
      gone.push(...all(ev, 'buildGone'));
      maxSeen = { turret: Math.max(maxSeen.turret, s.builds.turrets.length), totem: Math.max(maxSeen.totem, s.builds.totems.length) };
      return here.length >= 2;
    } });
    assert.deepEqual(here, ['turret', 'totem'], `${i + 1}번째 자리`);
  }
  assert.ok(near(turretCd, BUILDER.turret.every[1] * scale, 1e-9), `포탑 쿨다운 ${turretCd}`);
  assert.deepEqual(maxSeen, { turret: BUILDER.turret.max[1], totem: BUILDER.totem.max[1] });
  assert.ok(gone.some(e => e.kind === 'turret') && gone.some(e => e.kind === 'totem'), '넘으면 가장 오래된 것부터 사라진다');
});

test('줄 주민 1명마다 설치 쿨다운 −4%(최대 −40%): 포탑 3초 → 1명 2.88 · 5명 2.4 · 10명 1.8 · 12명도 1.8', () => {
  for (const [n, scale] of [[0, 1], [1, 0.96], [5, 0.8], [10, 0.6], [12, 0.6]]) {
    const state = quiet('dodam');
    placePlayer(state, 500, 1150);
    addLine(state, n);
    let cd = null;
    tick(state, 1.2, { x: 0, y: 0 }, { onTick: (s, ev) => { if (cd === null && all(ev, 'buildPlaced').some(e => e.kind === 'turret')) cd = s.builds.cds.turret; return cd !== null; } });
    assert.ok(cd !== null, `${n}명: 포탑이 섰다`);
    assert.ok(near(cd, BUILDER.turret.every[0] * scale, 1e-9), `${n}명: 다음 포탑까지 ${cd}`);
  }
});

test('포탑 조준·연사: 230 안 가장 가까운 적을 겨눠 1단계 0.45초마다 10(탄속 420) · 230 밖은 안 쏜다 · 2단계 0.35초 · 3단계 두 발씩·수명 18초', () => {
  const spec = BUILDER.turret;
  for (const level of [1, 2, 3]) {
    const L = level - 1;
    const state = quiet('dodam');
    state.cards.owned.turret = level;
    placePlayer(state, 500, 1150);
    const turretAt = untilEvent(state, 'buildPlaced', 2);
    assert.equal(turretAt.kind, 'turret');
    const turret = state.builds.turrets[0];
    assert.ok(near(turret.until - turretAt.t, spec.life[L], 1e-9), `${level}단계 수명 ${spec.life[L]}`);
    placePlayer(state, 500, 1360); // 망치가 닿지 않게 비켜선다(포탑은 그 자리에 남는다)
    const muzzle = { x: turret.x, y: turret.y - 14 };
    const nearer = spawnEnemy(state, 'moth', muzzle.x + 150, muzzle.y, { ...SOLID });
    const farther = spawnEnemy(state, 'moth', muzzle.x, muzzle.y - 200, { ...SOLID });
    const outside = spawnEnemy(state, 'moth', muzzle.x - 240, muzzle.y, { ...SOLID });
    const volleys = [];
    const shots = new Map();
    const watch = (s, ev) => {
      volleys.push(...all(ev, 'turretShot'));
      for (const shot of s.shots) if (shot.from === 'turret' && !shots.has(shot)) shots.set(shot, { damage: shot.damage, speed: Math.hypot(shot.vx, shot.vy), aim: Math.atan2(shot.vy, shot.vx) });
      return false;
    };
    tick(state, 1.6, { x: 0, y: 0 }, { onTick: watch });
    assert.ok(volleys.length >= 3, `${level}단계 사격 ${volleys.length}번`);
    for (let i = 1; i < volleys.length; i++) assert.ok(near(volleys[i].t - volleys[i - 1].t, spec.fire[L], 1.5 * STEP), `${level}단계 연사 ${(volleys[i].t - volleys[i - 1].t).toFixed(3)}`);
    // 맞은 적은 조금씩 밀려나므로(탄 넉백 6) 방향은 '오른쪽(0) 근처'로 본다. 위쪽 적은 −π/2라 섞이지 않는다
    for (const v of volleys) assert.ok(Math.abs(v.aim) < 0.2, `가까운 적(오른쪽 150)을 겨눈다(${v.aim.toFixed(3)})`);
    const born = [...shots.values()];
    assert.equal(born.length, volleys.length * spec.shots[L], `${level}단계 한 번에 ${spec.shots[L]}발`);
    for (const b of born) {
      assert.ok(near(b.damage, spec.damage * B), `포탑 탄 ${b.damage}`);
      assert.ok(near(b.speed, spec.shotSpeed, 1e-6));
    }
    assert.ok(lost(nearer) > 0 && farther.hp === HP && outside.hp === HP);
    // 가까운 적이 사라지면 다음 가까운 적(위 200), 230 밖은 끝까지 안 쏜다
    nearer.dead = true;
    volleys.length = 0;
    tick(state, 1, { x: 0, y: 0 }, { onTick: watch });
    assert.ok(volleys.length >= 1 && volleys.every(v => Math.abs(v.aim + Math.PI / 2) < 0.2), '위쪽 적으로 바꿔 겨눈다');
    farther.dead = true;
    volleys.length = 0;
    tick(state, 1, { x: 0, y: 0 }, { onTick: watch });
    assert.equal(volleys.length, 0, '230 밖(240) 적은 쏘지 않는다');
    assert.equal(outside.hp, HP);
  }
});

test('불씨 지뢰: 0.5초 뒤 무장(그 전엔 밟아도 안 터짐) · 적이 22(+몸 반지름) 안이면 펑: 반경 64 안 45 피해·밀어냄 120, 밖은 그대로 · 2단계 반경 76 · 3단계 불 2초(반경 40, 초당 20)', () => {
  const spec = BUILDER.mine;
  const setup = level => {
    const state = quiet('dodam');
    state.cards.owned.turret = 0; // 포탑이 적을 쏘지 않게(지뢰만 본다)
    state.cards.owned.mine = level;
    placePlayer(state, 500, 1100);
    // v0.19(설계 변경): 지뢰는 걷는 동안만 떨군다 → 오른쪽으로 걸으며 첫 지뢰를 놓는다
    const at = untilEvent(state, 'buildPlaced', 2, { x: 1, y: 0 });
    assert.equal(at.kind, 'mine');
    assert.ok(near(at.t, 1.4, 3 * STEP), '지뢰는 1.4초에 처음 놓인다');
    state.builds.cds.mine = 1e9; // 더 놓지 않는다
    placePlayer(state, 500, 1360); // 망치가 닿지 않게 비켜선다
    return { state, mine: state.builds.mines[0], placedAt: at.t };
  };
  for (const level of [1, 2]) {
    const L = level - 1;
    const { state, mine, placedAt } = setup(level);
    assert.ok(near(mine.armAt - placedAt, spec.arm, 1e-9));
    const step = spec.trigger + 11 - 1; // 나방 몸 반지름 11: 22 + 11 안
    const trigger = spawnEnemy(state, 'moth', mine.x + step, mine.y, { ...SOLID });
    const inner = spawnEnemy(state, 'moth', mine.x, mine.y - (spec.radius[L] + 5.5 - 2), { ...SOLID });
    const outer = spawnEnemy(state, 'moth', mine.x - (spec.radius[L] + 5.5 + 3), mine.y, { ...SOLID });
    const boom = untilEvent(state, 'mineBoom', 2);
    assert.ok(boom, `${level}단계 지뢰가 터졌다`);
    assert.ok(boom.t >= mine.armAt - 1e-9 && boom.t <= mine.armAt + 2 * STEP, `무장 전에는 안 터진다(${(boom.t - placedAt).toFixed(3)}초)`);
    assert.equal(boom.r, spec.radius[L]);
    assert.equal(boom.fire, false);
    assert.ok(near(lost(trigger), spec.damage * B), `지뢰 피해 ${lost(trigger)}`);
    assert.ok(near(lost(inner), spec.damage * B), '반경 안(가장자리)도 맞는다');
    assert.equal(outer.hp, HP, '반경 밖은 그대로');
    assert.ok(near(Math.hypot(trigger.kvx, trigger.kvy), spec.knock, 1e-6), '살아남은 적은 밀려난다');
    assert.equal(state.builds.mines.length, 0, '터진 지뢰는 사라진다');
    assert.equal(state.stats.exp.mineBooms, 1);
  }
  // 무장 전 밟기: 0.4초에 올려 둔 적은 0.5초가 되어야 터뜨린다
  const early = setup(1);
  spawnEnemy(early.state, 'moth', early.mine.x, early.mine.y, { ...SOLID });
  tick(early.state, 0.4);
  assert.equal(early.state.builds.mines.length, 1, '무장 전(0.4초)에는 그대로');
  assert.ok(untilEvent(early.state, 'mineBoom', 0.3));
  // 3단계: 터진 자리에 불 2초, 반경 40 안 초당 20 · 지뢰 처치는 mine, 불 처치는 fire
  const { state: s3, mine: m3 } = setup(3);
  // v0.22 QA 2차: 지뢰 피해 36 × baseScale 0.76 = 27 → 한 방에 쓰러질 체력으로 둔다(옛 30)
  const baitHp = Math.floor(spec.damage * B) - 1;
  const bait = spawnEnemy(s3, 'moth', m3.x + 5, m3.y, { ...FROZEN, hp: baitHp, maxHp: baitHp });
  const boom3 = untilEvent(s3, 'mineBoom', 2);
  assert.equal(boom3.fire, true);
  assert.ok(bait.dead && s3.stats.byCause.mine === 1, `지뢰 한 방(${spec.damage} × ${B})으로 체력 ${baitHp} 적이 쓰러진다(mine)`);
  assert.equal(s3.builds.fires.length, 1);
  assert.ok(near(s3.builds.fires[0].until - boom3.t, spec.fireTime, 1e-9));
  const burner = spawnEnemy(s3, 'moth', m3.x, m3.y + 20, { ...SOLID });
  tick(s3, spec.fireTime + 0.3);
  assert.ok(near(lost(burner), spec.fireDps * B * spec.fireTime, spec.fireDps * 3 * STEP), `불 피해 ${lost(burner).toFixed(2)}(기대 ${spec.fireDps * B * spec.fireTime})`);
  assert.equal(s3.builds.fires.length, 0, '2초 뒤 불은 꺼진다');
  const weakFire = setup(3);
  spawnEnemy(weakFire.state, 'moth', weakFire.mine.x, weakFire.mine.y, { ...SOLID });
  untilEvent(weakFire.state, 'mineBoom', 2);
  const singed = spawnEnemy(weakFire.state, 'moth', weakFire.mine.x + 30, weakFire.mine.y, { ...FROZEN, hp: 5, maxHp: 5 });
  tick(weakFire.state, 0.5);
  assert.ok(singed.dead && weakFire.state.stats.byCause.fire === 1, '불 처치는 fire');
});

test('화염 토템: 세운 뒤 0.4초에 첫 불 고리 → 1.1초마다 · 반경 80 안 BUILDER.totem.damage 피해(2단계 100) · 수명 BUILDER.totem.life초(v0.21 QA 15) · 3단계는 맞은 적이 1초 동안 ×0.5로 느려진다', () => {
  const spec = BUILDER.totem;
  const setup = level => {
    const state = quiet('dodam');
    state.cards.owned.turret = 0;
    state.cards.owned.totem = level;
    placePlayer(state, 500, 1100);
    // v0.19(설계 변경): 2.6초에 준비되고, 서 있으므로 망치 고리(0.35초)가 찬 뒤 선다
    const at = untilEvent(state, 'buildPlaced', 4);
    assert.equal(at.kind, 'totem');
    assert.ok(near(at.t, 2.6 + BUILDER.still.charge, 3 * STEP), '토템은 2.6초에 준비, 0.35초 뒤 선다');
    state.builds.cds.totem = 1e9;
    placePlayer(state, 500, 1360);
    return { state, totem: state.builds.totems[0], placedAt: at.t };
  };
  for (const level of [1, 2]) {
    const L = level - 1;
    const { state, totem, placedAt } = setup(level);
    assert.ok(near(totem.until - placedAt, spec.life, 1e-9), `수명 ${spec.life}초`);
    const inside = spawnEnemy(state, 'moth', totem.x + 70, totem.y, { ...SOLID });
    const mid = spawnEnemy(state, 'moth', totem.x - 92, totem.y, { ...SOLID }); // 1단계 80+5.5 밖, 2단계 100+5.5 안
    const outside = spawnEnemy(state, 'moth', totem.x, totem.y - 112, { ...SOLID });
    const pulses = [];
    tick(state, 2, { x: 0, y: 0 }, { onTick: (s, ev) => { pulses.push(...all(ev, 'totemPulse')); return false; } });
    assert.ok(pulses.length >= 2);
    assert.ok(near(pulses[0].t - placedAt, 0.4, 2 * STEP), `첫 고리 ${(pulses[0].t - placedAt).toFixed(3)}초 뒤`);
    assert.ok(near(pulses[1].t - pulses[0].t, spec.pulse, 2 * STEP));
    assert.equal(pulses[0].r, spec.radius[L]);
    assert.ok(near(lost(inside), spec.damage * B * pulses.length), `토템 피해 ${lost(inside)}`);
    assert.ok(near(lost(mid), level === 1 ? 0 : spec.damage * B * pulses.length), `${level}단계 92 거리`);
    assert.equal(outside.hp, HP);
    assert.equal(inside.emberUntil, undefined, '1·2단계는 느리게 하지 않는다');
    const expire = untilEvent(state, 'buildGone', spec.life);
    assert.ok(expire && expire.kind === 'totem' && near(expire.t, totem.until, 2 * STEP), `${spec.life}초 뒤 사라진다`);
  }
  // 3단계 느려짐: 같은 자리에서 다가오는 나방의 0.5초 이동 거리가 2단계의 절반
  const slowWalk = level => {
    const { state, totem } = setup(level);
    tick(state, totem.pulseAt - state.t - 1.5 * STEP);
    const moth = spawnEnemy(state, 'moth', totem.x + 90, totem.y, { hp: HP, maxHp: HP });
    const pulse = untilEvent(state, 'totemPulse', 0.2);
    assert.ok(pulse, '고리가 나왔다');
    const from = { x: moth.x, y: moth.y };
    tick(state, 0.5);
    return { d: Math.hypot(moth.x - from.x, moth.y - from.y), emberUntil: moth.emberUntil, pulseT: pulse.t };
  };
  const two = slowWalk(2);
  const three = slowWalk(3);
  assert.ok(near(three.emberUntil, three.pulseT + 1, 1e-9), '3단계: 맞은 적 1초 느려짐');
  assert.equal(two.emberUntil, undefined);
  assert.ok(near(three.d / two.d, 0.5, 0.03), `3단계 이동 ${three.d.toFixed(1)} 대 2단계 ${two.d.toFixed(1)}`);
});

test('망치: 적이 30(+몸) 안에 오면 휘둘러 40(+몸) 안 적에게 18·밀어냄 140 · 그 밖은 안 맞음 · 0.7초에 한 번 · 망치 처치는 hammer', () => {
  const spec = BUILDER.hammer;
  const state = quiet('dodam');
  state.cards.owned.turret = 0;
  placePlayer(state, 500, 1100);
  const trigger = spawnEnemy(state, 'moth', 500 + spec.trigger + 11 - 6, 1100, { ...SOLID }); // 35: 시작 거리(30+11) 안
  const side = spawnEnemy(state, 'moth', 500, 1100 - (spec.radius + 11 - 3), { ...SOLID }); // 48: 휘두르는 범위(40+11) 안, 시작 거리 밖
  const outside = spawnEnemy(state, 'moth', 500 - (spec.radius + 11 + 4), 1100, { ...SOLID }); // 55: 밖
  const events = tick(state, STEP);
  const swing = first(events, 'hammer');
  assert.ok(swing, '휘둘렀다');
  assert.equal(swing.hits, 2);
  assert.equal(lost(trigger), spec.damage);
  assert.equal(lost(side), spec.damage);
  assert.equal(outside.hp, HP);
  assert.ok(near(trigger.kvx, spec.knock, 1e-6) && near(trigger.kvy, 0, 1e-6), '바깥쪽으로 140');
  assert.ok(near(side.kvy, -spec.knock, 1e-6));
  // 시작 거리 밖(48)의 적만 있으면 휘두르지 않는다
  const calm = quiet('dodam');
  calm.cards.owned.turret = 0;
  placePlayer(calm, 500, 1100);
  const waiting = spawnEnemy(calm, 'moth', 500 + spec.radius + 11 - 3, 1100, { ...SOLID });
  assert.equal(all(tick(calm, 0.5), 'hammer').length, 0, '30(+몸) 밖이면 휘두르지 않는다');
  assert.equal(waiting.hp, HP);
  // 쿨다운: 적을 계속 시작 거리 안에 붙잡아 두면 0.7초마다 한 번
  const swings = [swing.t];
  tick(state, 2.2, { x: 0, y: 0 }, { onTick: (s, ev) => {
    swings.push(...all(ev, 'hammer').map(e => e.t));
    Object.assign(trigger, { x: 535, y: 1100, kvx: 0, kvy: 0 });
    return false;
  } });
  assert.ok(swings.length >= 4, `휘두름 ${swings.length}번`);
  for (let i = 1; i < swings.length; i++) assert.ok(near(swings[i] - swings[i - 1], spec.cooldown, 2.5 * STEP), `간격 ${(swings[i] - swings[i - 1]).toFixed(3)}`);
  // 망치 처치
  const kill = quiet('dodam');
  kill.cards.owned.turret = 0;
  placePlayer(kill, 500, 1100);
  const weak = spawnEnemy(kill, 'moth', 535, 1100, { ...FROZEN, hp: 10, maxHp: 10 });
  tick(kill, STEP);
  assert.ok(weak.dead);
  assert.equal(kill.stats.byCause.hammer, 1);
  assert.equal(kill.stats.exp.hammerKills, 1);
});

// ───────────────────────── 카드 풀 ─────────────────────────

test('카드 풀: 무기 카드는 그 캐릭터에게만(피오 반딧불·회전 등불 · 다올 얼음·번개 · 도담 포탑·지뢰·토템) · 다올·도담은 빛탄이 없다(v0.19 꼬리 등불은 모두에게)', () => {
  for (const character of ['pio', 'daol', 'dodam']) {
    const state = quiet(character, 11);
    const seen = sampleOffers(state, 60);
    for (const id of OWN[character]) assert.ok(seen.has(id), `${character}: ${id}가 나온다`);
    for (const id of ALL_WEAPONS.filter(w => !OWN[character].includes(w))) assert.ok(!seen.has(id), `${character}: ${id}는 안 나온다`);
    // v0.19: 꼬리 등불은 구조대 아이템이라 모든 캐릭터에게 나온다. 빛탄(split)만 피오 무기다.
    if (character === 'pio') assert.ok(seen.has('split') && seen.has('tailLantern'), '피오는 빛탄·꼬리 등불이 나온다');
    else assert.ok(!seen.has('split'), `${character}: 빛탄 없음`);
    for (const card of seen.values()) if (ALL_WEAPONS.includes(card.id)) assert.equal(card.weapon, true);
  }
  // 도담 포탑은 1단계로 시작하므로 카드는 2단계로 나온다(v0.19: 카드 한 줄은 ITEMS 단계 줄)
  const dodam = quiet('dodam', 11);
  const turret = sampleOffers(dodam, 40).get('turret');
  assert.equal(turret.level, 2);
  assert.equal(turret.line, ITEM_BY_ID.turret.levels[1]);
});

test('무기 카드 단계: 새 무기 1단계 → … → 5단계(ITEMS 단계 줄) → 최대(v0.21 5단계)면 더 안 나온다 · 등대·구조대 아이템은 2단계까지 · 고르면 단계·HUD·판 요약이 오른다', () => {
  const spec = WEAPON_CARDS.find(card => card.id === 'firefly');
  assert.equal(spec.max, 3); // 옛 v0.18 무기 카드 표(옛 실험 판)는 그대로
  // v0.19: 카드 한 줄은 ITEMS 단계 줄(levels[단계 - 1])이다. v0.21(Core-W): 무기는 5단계
  const item = ITEM_BY_ID.firefly;
  assert.equal(item.max, 5);
  const state = quiet('pio', 13);
  for (const owned of [0, 1, 2, 3, 4]) {
    state.cards.owned.firefly = owned;
    const card = sampleOffers(state, 40).get('firefly');
    assert.ok(card, `${owned}단계일 때 반딧불 카드가 나온다`);
    assert.equal(card.level, owned + 1);
    assert.equal(card.line, item.levels[owned]);
    assert.equal(card.max, item.max);
  }
  // v0.19: 빛탄(split)도 무기라 최대 단계까지, 등대·구조대 아이템은 2단계까지(매듭)
  state.cards.owned.firefly = item.max;
  state.cards.owned.split = ITEM_BY_ID.split.max;
  state.cards.owned.knot = 2;
  const seen = sampleOffers(state, 40);
  assert.ok(!seen.has('firefly'), '최대 단계면 더 안 나온다');
  assert.ok(!seen.has('split'), '빛탄도 최대 단계면 더 안 나온다');
  assert.ok(!seen.has('knot'), '매듭은 2단계까지');
  assert.equal(ITEM_BY_ID.knot.max, 2);
  assert.equal(CARDS.find(card => card.id === 'split').max ?? 2, 2); // 옛 실험(thread·graze) 카드는 그대로
  // 실제로 골라서 3단계까지
  const pick = quiet('pio', 17);
  let picks = 0;
  for (let i = 0; i < 80 && pick.cards.owned.orbit < 3; i++) {
    pick.cards.pendingLevels = 1;
    untilCards(pick);
    if (pick.cards.offer.some(card => card.id === 'orbit')) {
      chooseCard(pick, 'orbit');
      picks++;
    } else {
      pick.cards.offer = null;
      pick.cards.pendingLevels = 0;
      pick.phase = 'playing';
      pick.timeScale = 1;
    }
  }
  assert.equal(picks, 3);
  assert.equal(pick.cards.owned.orbit, 3);
  assert.equal(hudSnapshot(pick).weapons.orbit, 3);
  assert.equal(runSummary(pick).weapons.orbit, 3);
});

test('카드 풀: 다올·도담 금빛 창에도 별가루 부채(빛탄 진화)가 없다 · 레벨 3에 변신 카드 창이 없다(v0.19 다올도 없음)', () => {
  for (const character of ['daol', 'dodam']) {
    const state = quiet(character, 19);
    const ids = new Set();
    for (let i = 0; i < 25; i++) {
      assert.ok(forceGoldWindow(state, { named: ['dodam', 'rang', 'bori'], kidsAll: false }));
      for (const card of state.cards.offer) ids.add(card.id);
      state.cards.offer = null;
      state.cards.pendingGold = 0;
      state.phase = 'playing';
      state.timeScale = 1;
    }
    // v0.19: 별가루 부채는 빛탄(피오 무기) 진화라 다올·도담에게 없다. 꼬리 등불·불꼬리 혜성은 줄 능력이라 모두에게 나온다.
    assert.ok(!ids.has('evo:split'), `${character}: evo:split 없음`);
    assert.ok(!ids.has('split'), `${character}: 금빛 한 단계 더에도 split 없음`);
  }
  const dodam = quiet('dodam', 23);
  dodam.level = 3;
  dodam.cards.pendingLevels = 1;
  untilCards(dodam);
  assert.ok(dodam.cards.offer.every(card => card.kind !== 'xform'), '도담: 변신 카드 없음');
  // v0.19: 다올의 변신 카드(당김 고리·달팽이 감기)는 없앴다(달팽이 감기는 빛실 진화 「별 감기」가 된다)
  const daol = quiet('daol', 23);
  daol.level = 3;
  daol.cards.pendingLevels = 1;
  untilCards(daol);
  assert.ok(daol.cards.offer.every(card => card.kind !== 'xform'), '다올: 변신 카드 없음');
});

// ───────────────────────── 봇 카드 고르기(QA 도구) ─────────────────────────

test('봇 카드 고르기(v0.18): 새 무기 > 가진 무기 올리기 > 기존 선호 순서 · 금빛 창 금빛 카드는 맨 앞 · 무기 대조군은 무기를 맨 뒤(다른 카드가 없을 때만)', () => {
  const card = (id, extra = {}) => ({ id, kind: 'card', level: 1, ...(ALL_WEAPONS.includes(id) ? { weapon: true, max: 3 } : {}), ...extra });
  const pick = (state, strategy, offer) => {
    state.cards.offer = offer;
    return createBot(strategy).pickCard(state);
  };
  const pio = quiet('pio');
  pio.cards.owned.orbit = 1;
  const balanced = STRATEGIES.balanced;
  assert.equal(pick(pio, balanced, [card('split'), card('orbit'), card('firefly')]), 'firefly', '새 무기가 먼저');
  assert.equal(pick(pio, balanced, [card('split'), card('orbit'), card('knot')]), 'orbit', '그다음 가진 무기 올리기');
  assert.equal(pick(pio, balanced, [card('knot'), card('echo'), card('split')]), 'split', '무기가 없으면 기존 선호(갈래 빛 > 매듭 > 메아리)');
  assert.equal(pick(pio, balanced, [card('firefly', { gold: true }), { id: 'wick', kind: 'wick', level: 1 }]), 'wick', '금빛 창의 금빛 카드는 예전처럼 맨 앞');
  const noWeapons = { ...balanced, weapons: false };
  assert.equal(pick(pio, noWeapons, [card('firefly'), card('orbit'), card('longLine')]), 'longLine', '무기 대조군은 무기를 고르지 않는다');
  assert.equal(pick(pio, noWeapons, [card('firefly'), card('orbit')]), 'firefly', '모두 무기면 어쩔 수 없이 첫 장');
  assert.equal(pick(pio, { ...balanced, noWeapons: ['firefly'] }, [card('firefly'), card('knot')]), 'knot', '빼기로 한 무기만 뒤로');
  // 다올(PLAIN_ORDER): 선호 목록에 없는 장판 카드보다 무기가 먼저, 변신 카드는 예전 규칙(달팽이 감기)
  const daol = quiet('daol');
  assert.equal(pick(daol, STRATEGIES.threadLoop, [card('fieldPower'), card('zapField'), card('knot')]), 'zapField');
  assert.equal(pick(daol, STRATEGIES.threadLoop, [card('fieldPower'), card('knot')]), 'fieldPower', '무기가 없으면 예전 순서(목록에 없는 장판 카드가 앞)');
  assert.equal(pick(daol, STRATEGIES.threadLoop, [{ id: 'ringPull', kind: 'xform', level: 1 }, { id: 'spiral', kind: 'xform', level: 1 }]), 'spiral');
  // 도담: 새 무기(지뢰) > 포탑 올리기(1단계로 시작)
  const dodam = quiet('dodam');
  assert.equal(pick(dodam, STRATEGIES.builder, [card('turret', { level: 2 }), card('mine'), card('wideLight')]), 'mine');
  assert.equal(pick(dodam, STRATEGIES.builder, [card('wideLight'), card('turret', { level: 2 })]), 'turret');
});
