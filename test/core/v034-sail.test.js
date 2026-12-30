// v0.34 배를 모는 갯마을(core/sail.js · sailRam.js · shorePacks.js · shoreTable.js). 설계 docs/design/afterlight-v034-boat-village.md
// 물때는 v033-tide.test.js, 떠내려온 배는 v033-boat.test.js, 보스와 물때는 v033-shoreboss.test.js가 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTS, LIGHTHOUSE, NIGHTS, PLAYER, SAIL, SHORE_MOBS, STAGE_STEPS, STEP_MAX, TIDE } from '../../src/core/config.js';
import { SHORE_ISLES } from '../../src/core/shoreMap.js';
import { SHORE_BEATS, SHORE_RAIDS, SHORE_TIMES, SHORE_TURNS } from '../../src/core/shoreTable.js';
import { isleEdge, onLand, tideHeight } from '../../src/core/tideField.js';
import { atSea, homeEdge, ramSpeed, sailHulls, sailSafe } from '../../src/core/sail.js';
import { castAway } from '../../src/core/sailRam.js';
import { shoreChief, shoreSwarm, spawnSchool, startShoreWave } from '../../src/core/shorePacks.js';
import { mothUnit, spawnEnemy } from '../../src/core/enemies.js';
import { healFor, healMinOf, rescueGoalFor } from '../../src/core/difficulty.js';
import { dropFrom } from '../../src/core/line.js';
import { lineMax, makeVillager } from '../../src/core/run.js';
import { spawnBoss } from '../../src/core/boss.js';
import { drainEvents, startNight, stepNight } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';

const DT = 1 / 60;
const still = { x: 0, y: 0 };
const right = { x: 1, y: 0 };
const OPEN = { x: 1180, y: 1320 }; // 둘레 100이 트인 바다(동남쪽 갯골)
const HOME = { x: 800, y: 1010 }; // 등대 섬 위

// 진행자를 멈춘 조용한 바다. 첫 밀물(0~30초)이라 배에 타고 있다
function sea(overrides = {}, at = OPEN) {
  const state = startNight({ seed: 5, firstNight: false, night: 'shore', ...overrides });
  state.director.quiet = true;
  state.director.mothCarry = -1e9;
  state.director.nextBiterAt = state.director.nextLumpAt = 1e9;
  state.enemies.length = state.lost.length = state.line.length = 0;
  state.player.fireCd = 1e9;
  if (state.stepRun) state.stepRun.next = 1e9;
  place(state, at);
  drainEvents(state);
  return state;
}
function place(state, at, v = null) {
  Object.assign(state.player, { x: at.x, y: at.y, vx: v ? v.x : 0, vy: v ? v.y : 0 });
  state.trail = [{ x: at.x, y: at.y }];
  if (state.sail) state.sail.v = v ? Math.hypot(v.x, v.y) : 0;
}
function run(state, seconds, input = still, seen = []) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    state.player.fireCd = 1e9;
    stepNight(state, DT, typeof input === 'function' ? input(state) : input);
    seen.push(...drainEvents(state));
  }
  return seen;
}
const crew = (state, n) => {
  for (let i = 0; i < n; i++) {
    const v = makeVillager(state, state.player.x - 20 - i, state.player.y + 4);
    Object.assign(v, { status: 'line', fireCd: 1e9 });
    state.line.push(v);
  }
};
const count = (seen, type) => seen.filter(e => e.type === type).length;

// ───────── 배 ─────────
test('판은 배에 탄 채 물 위에서 시작한다. 가까운 물에 사람들이 떠 있다. 과수원에는 배가 없다', () => {
  const state = startNight({ seed: 5, firstNight: false, night: 'shore' });
  assert.ok(atSea(state));
  assert.ok(tideHeight(state.player.x, state.player.y) < 0.5);
  const near = state.lost.filter(v => Math.hypot(v.x - state.player.x, v.y - state.player.y) < 400);
  assert.ok(near.length >= SAIL.castaway.size[0] * 2, `가까이 ${near.length}명`);
  for (const v of near) assert.ok(tideHeight(v.x, v.y) < 0.75, '물에 떠 있다');
  const orchard = startNight({ seed: 5, firstNight: false, night: 'orchard' });
  assert.equal(orchard.sail, undefined);
  assert.equal(atSea(orchard), false);
});

test('배는 미끄러진다: 서서히 빨라져 걷기의 1.7배가 되고, 손을 떼도 한참 흘러간다', () => {
  const state = sea({}, { x: 420, y: 1520 });
  run(state, 0.25, { x: 0, y: 1 });
  assert.ok(state.sail.v > 40 && state.sail.v < SAIL.speed * 0.6, `0.25초 ${state.sail.v.toFixed(0)}`);
  run(state, 1.1, { x: 0, y: 1 });
  assert.ok(state.sail.v > PLAYER.speed * 1.6, `1.35초 ${state.sail.v.toFixed(0)}`);
  const y = state.player.y;
  run(state, 0.8);
  assert.ok(state.player.y - y > 90, `손을 뗀 뒤 ${(state.player.y - y).toFixed(0)}`);
  assert.ok(state.sail.v < 150, '그래도 잦아든다');
});

test('섬에 닿으면 저절로 내려 걷고, 물에 들어서면 다시 오른다. 세워 둔 배가 발밑으로 온다', () => {
  const state = sea({}, { x: 800, y: 1400 });
  crew(state, 3);
  const seen = [];
  for (let i = 0; i < 60 * 3 && atSea(state); i++) run(state, DT, { x: 0, y: -1 }, seen);
  assert.equal(state.sail.on, false);
  assert.ok(tideHeight(state.player.x, state.player.y) > 0.9, '물가에서 내렸다');
  assert.ok(state.sail.moor && Math.hypot(state.sail.moor.x - state.player.x, state.sail.moor.y - state.player.y) < 60, '배는 물가에 있다');
  assert.equal(count(seen, 'boatHop'), 1);
  const walk = Math.hypot(state.player.vx, state.player.vy);
  run(state, 0.4, { x: 0, y: -1 });
  assert.ok(Math.hypot(state.player.vx, state.player.vy) < PLAYER.speed * 1.05 && walk < SAIL.speed);
  seen.length = 0;
  for (let i = 0; i < 60 * 4 && !atSea(state); i++) run(state, DT, { x: 0, y: 1 }, seen);
  assert.ok(atSea(state) && state.sail.from, '배가 미끄러져 왔다');
  assert.equal(count(seen, 'boatHop'), 1);
  assert.equal(state.sail.moor, null);
});

test('물이 빠지면 배가 갯벌에 얹혀 내려 걷는다', () => {
  const state = sea();
  state.player.inv = 1e9;
  run(state, SHORE_TURNS[1][0] + TIDE.ebb + 0.1);
  assert.equal(state.tide.phase, 'low');
  assert.equal(state.sail.on, false);
  assert.ok(!onLand(state.player.x, state.player.y), '섬이 아니라 갯벌 위다');
});

test('여섯 명까지 배 하나, 넘으면 뒤에 배가 하나 더 달린다. 자리에 앉은 사람은 배를 따라간다', () => {
  const state = sea({}, { x: 420, y: 1520 });
  crew(state, 6);
  assert.equal(sailHulls(state).length, 1);
  crew(state, 1);
  run(state, 1.5, { x: 0, y: 1 });
  const hulls = sailHulls(state);
  assert.equal(hulls.length, 2);
  const gap = Math.hypot(hulls[0].x - hulls[1].x, hulls[0].y - hulls[1].y);
  assert.ok(gap > 60 && gap < SAIL.tow * 1.4, `뒤에 달린 배까지 ${gap.toFixed(0)}`);
  state.line.forEach((v, i) => {
    const hull = hulls[i < 6 ? 0 : 1];
    assert.ok(v.aboard && Math.hypot(v.x - hull.x, v.y - hull.y) < 62, `${i}번째`);
  });
});

test('배로 뛰어오르던 사람은 새벽이 와서 판의 시계가 멈춰도 끝까지 뛰어 앉는다', () => {
  const state = sea();
  crew(state, 1);
  Object.assign(state.line[0], { x: state.player.x + 90, y: state.player.y + 40 });
  run(state, 0.1);
  assert.ok(!state.line[0].aboard && state.line[0].hopK < 0.6);
  state.phase = 'dawn';
  const t = state.t;
  for (let i = 0; i < 60; i++) stepNight(state, DT, still);
  assert.ok(state.t - t < 1.01);
  assert.ok(state.line[0] === undefined || state.line[0].aboard, '공중에 매달리지 않는다');
});

// ───────── 들이받기 ─────────
test('빠르게 몰면 뱃머리로 작은 벌레를 잡고 닿아도 아프지 않다. 받을 때마다 느려지고, 느리면 물린다', () => {
  const state = sea();
  const { hearts } = state.player;
  place(state, OPEN, { x: 300, y: 0 });
  const mobs = [90, 130, 170].map(d => spawnEnemy(state, 'moth', OPEN.x + d, OPEN.y, { speed: 0 }));
  const seen = run(state, 0.7, right);
  assert.ok(mobs.every(m => m.dead), '셋 다 한 번에');
  assert.ok(count(seen, 'ram') >= 1);
  assert.equal(state.player.hearts, hearts);
  // 떼 한가운데를 지나면 배가 느려진다
  const speed = n => {
    const s = sea();
    place(s, { x: 1100, y: 1320 }, { x: 300, y: 0 });
    for (let i = 0; i < n; i++) spawnEnemy(s, 'moth', 1160 + (i % 4) * 14, 1310 + Math.floor(i / 4) * 8, { speed: 0 });
    run(s, 0.3, right);
    return s.sail.v;
  };
  assert.ok(speed(12) < speed(0) * 0.8, `${speed(12).toFixed(0)} < ${speed(0).toFixed(0)}`);
  // 멈춰 있으면 물린다
  const slow = sea();
  spawnEnemy(slow, 'moth', OPEN.x + 4, OPEN.y, { speed: 0, hp: 1e9, maxHp: 1e9 });
  run(slow, 0.2);
  assert.equal(slow.player.hearts, hearts - 1);
});

test('들이받는 데 필요한 빠르기는 단계마다 는다. 언제나 끝까지 몬 배보다는 느리다', () => {
  assert.equal(SAIL.steps.length, STEP_MAX);
  for (let i = 1; i < STEP_MAX; i++) assert.ok(SAIL.steps[i] >= SAIL.steps[i - 1]);
  for (let step = 1; step <= STEP_MAX; step++) {
    const need = ramSpeed({ step });
    assert.ok(need > PLAYER.speed * 0.9 && need < SAIL.speed * 0.8, `${step}단계 ${need.toFixed(0)}`);
    for (const [v, dies] of [[need * 1.08, true], [need * 0.9, false]]) {
      const state = sea({ step, difficulty: step === 5 ? 'deep' : 'normal' });
      const mob = spawnEnemy(state, 'moth', OPEN.x + 60, OPEN.y, { speed: 0 });
      place(state, OPEN, { x: v, y: 0 });
      run(state, DT);
      assert.equal(mob.dead, dies, `${step}단계 ${v.toFixed(0)}`);
    }
  }
});

test('이어서 들이받아 잡으면 끊기는 순간 진주가 남는다', () => {
  for (const [n, pearls] of [[5, 0], [8, 1], [15, 2]]) {
    const state = sea();
    state.player.inv = 1e9;
    let left = n;
    const seen = [];
    while (left > 0) {
      place(state, OPEN, { x: 310, y: 0 });
      spawnEnemy(state, 'moth', OPEN.x + 60, OPEN.y, { speed: 0 });
      left -= 1;
      run(state, 0.1, right, seen);
    }
    place(state, OPEN);
    run(state, SAIL.combo.gap + 0.3, still, seen);
    const combo = seen.find(e => e.type === 'ramCombo');
    assert.equal(combo ? combo.pearls : 0, pearls, `${n}마리`);
    assert.equal(state.stats.tide.pearls, pearls);
    if (combo) assert.deepEqual([combo.count, combo.coins], [n, pearls * TIDE.pearl]);
  }
});

test('대장과 보스를 들이받으면 크게 다치고 배가 튕겨 난다. 곧바로 다시 받을 수는 없다', () => {
  const state = sea();
  const chief = spawnEnemy(state, 'moth', OPEN.x + 70, OPEN.y, { speed: 0, elite: true, hp: 1e6, maxHp: 1e6 });
  place(state, OPEN, { x: 310, y: 0 });
  const seen = [];
  for (let i = 0; i < 6 && !count(seen, 'ram'); i++) run(state, DT, right, seen);
  const hit = seen.find(e => e.type === 'ram');
  assert.ok(hit && hit.big);
  const lost = 1e6 - chief.hp;
  assert.ok(lost > mothUnit(state) * SAIL.chief, `${lost.toFixed(0)}`);
  assert.ok(state.player.vx < 0, '뒤로 튕긴다');
  chief.hp = 1e6;
  for (let i = 0; i < 5; i++) { place(state, OPEN, { x: 310, y: 0 }); run(state, DT, right); }
  assert.equal(chief.hp, 1e6, '연달아 받지 않는다');
  // 이무기
  const sail = sea({}, { x: 560, y: 860 });
  spawnBoss(sail);
  const { boss } = sail;
  run(sail, 6, s => { place(s, { x: 560, y: 860 }); return still; });
  Object.assign(boss, { hp: 1e6, maxHp: 1e6, airborne: false, state: 'walk', timer: 1 });
  place(sail, { x: boss.x - 80, y: boss.y }, { x: 310, y: 0 });
  const bump = run(sail, 0.1, right);
  assert.ok(bump.some(e => e.type === 'ram' && e.big) && boss.hp < 1e6);
});

test('등대로 헤엄쳐 가는 불가사리는 한 번 받으면 떨어져 나간다', () => {
  for (const step of [1, 3, 5]) {
    const state = sea({ step, difficulty: step === 5 ? 'deep' : 'normal' });
    const star = spawnEnemy(state, 'gnawer', OPEN.x + 60, OPEN.y);
    assert.ok(star.hp > mothUnit(state), '나방보다 단단하다');
    place(state, OPEN, { x: 310, y: 0 });
    run(state, 0.1, right);
    assert.ok(star.dead, `${step}단계`);
  }
});

test('빨갛게 예고하고 오는 것은 배가 빨라도 아프다: 박쥐, 막 내려앉은 메뚜기, 갯가재 돌진, 짱뚱어 덮치기, 보스', () => {
  const state = sea({ step: 4 });
  place(state, OPEN, { x: 320, y: 0 });
  assert.ok(sailSafe(state, { kind: 'moth' }) && sailSafe(state, { kind: 'burr' }));
  assert.ok(sailSafe(state, { kind: 'hopper', phase: 'sit', t: 0.6 }), '앉아 있던 메뚜기는 받아 낸다');
  for (const enemy of [{ kind: 'bat' }, { kind: 'hopper', phase: 'sit', t: 0.05 }, { kind: 'boar', phase: 'charge' }, { kind: 'biter', state: 'dash' }, { kind: 'kingOcto', midboss: true }]) assert.equal(sailSafe(state, enemy), false, enemy.kind);
  state.sail.v = ramSpeed(state) * 0.6;
  assert.equal(sailSafe(state, { kind: 'moth' }), false, '느린 배');
  state.sail.on = false;
  assert.equal(sailSafe(state, { kind: 'moth' }), false, '걸을 때');
});

test('해파리에 닿으면 배가 감전된다: 하트 하나를 잃고 멈칫한다. 천천히 스쳐도 터진다', () => {
  for (const v of [310, 60]) {
    const state = sea();
    const { hearts } = state.player;
    const jelly = spawnEnemy(state, 'wisp', OPEN.x + 40, OPEN.y, { mine: true });
    place(state, OPEN, { x: v, y: 0 });
    const seen = run(state, 0.2, right);
    assert.equal(count(seen, 'shipSting'), 1, `빠르기 ${v}`);
    assert.ok(jelly.dead);
    assert.equal(state.player.hearts, hearts - 1);
    assert.ok(state.sail.v < 160, `${state.sail.v.toFixed(0)}로 느려졌다`);
  }
});

test('날치를 받아 내는 순간 해파리에 함께 닿아도 먼저 받은 것은 그대로 셈한다: 물보라, 받은 수, 이어 받기 진주', () => {
  const state = sea();
  state.player.inv = 1e9;
  for (let i = 0; i < 8; i++) spawnEnemy(state, 'moth', OPEN.x + 30, OPEN.y + (i - 3.5) * 4, { speed: 0 });
  spawnEnemy(state, 'wisp', OPEN.x + 40, OPEN.y, { mine: true });
  const late = spawnEnemy(state, 'moth', OPEN.x + 30, OPEN.y, { speed: 0, hp: 1e9, maxHp: 1e9 });
  place(state, OPEN, { x: 310, y: 0 });
  const seen = run(state, DT, right);
  assert.equal(count(seen, 'shipSting'), 1);
  const ram = seen.find(e => e.type === 'ram');
  assert.deepEqual(ram && [ram.count, ram.combo], [8, 8]);
  assert.equal(state.stats.rammed, 8);
  assert.equal(late.rammedAt, undefined, '감전된 뒤에는 더 받지 못한다');
  run(state, SAIL.combo.gap + 0.3, still, seen);
  assert.equal(state.stats.tide.pearls, 1);
});

// ───────── 사람 ─────────
test('물에 뜬 사람은 스치기만 해도 오르고, 섬에 배를 대면 섬 사람이 한 명씩 뛰어와 탄다', () => {
  const state = sea();
  for (const d of [30, 50]) state.lost.push(makeVillager(state, OPEN.x + d, OPEN.y));
  const far = makeVillager(state, OPEN.x, OPEN.y - 90);
  state.lost.push(far);
  run(state, 0.05);
  assert.equal(state.line.length, 2);
  assert.ok(state.lost.includes(far), '멀리 있는 사람은 그대로');
  // 남쪽 섬: 물가에 배를 댄다
  const isle = SHORE_ISLES.find(item => item.id === 'south');
  let y = isle.y;
  while (isleEdge(isle, isle.x, y) < SAIL.beside * 0.7) y += 2;
  const dock = sea({}, { x: isle.x, y });
  assert.ok(atSea(dock));
  for (let i = 0; i < 4; i++) dock.lost.push(makeVillager(dock, isle.x - 30 + i * 20, isle.y + isle.ry - 40));
  const seen = run(dock, 0.05);
  assert.ok(atSea(dock));
  assert.equal(dock.line.length, 1, '한 명씩');
  run(dock, SAIL.hail * 4 + 0.1, still, seen);
  const joined = seen.filter(e => e.type === 'villagerJoined');
  assert.ok(dock.line.length >= 4 && joined.length === dock.line.length);
  joined.forEach((e, i) => { if (i) assert.ok(e.t - joined[i - 1].t >= SAIL.hail - 0.02); });
});

test('등대 섬 물가에 배를 대면 내리지 않고도 사람들이 등대로 간다. 다른 섬에서는 내려 주지 않는다', () => {
  const [home] = SHORE_ISLES;
  let y = home.y;
  while (isleEdge(home, home.x, y) < SAIL.dock * 0.6) y += 2;
  const state = sea({}, { x: home.x, y });
  crew(state, 5);
  const before = state.stats.banked || 0;
  assert.ok(atSea(state) && homeEdge(state) < 0);
  run(state, 3);
  assert.ok(atSea(state), '배에 탄 채로');
  assert.equal(state.line.length, 0);
  assert.equal(state.stats.banked - before, 5);
  // 걸을 때는 등대 앞까지 가야 한다
  state.sail.on = false;
  assert.ok(homeEdge(state) > 60);
  const south = SHORE_ISLES.find(item => item.id === 'south');
  const other = sea({}, { x: south.x, y: south.y + south.ry + 24 });
  crew(other, 5);
  run(other, 2);
  assert.ok(other.line.length >= 5 && !other.stats.banked);
});

test('배에 앉은 사람은 떨어지지 않는다. 걸을 때는 꼬리를 물리면 놓친다', () => {
  const state = sea();
  crew(state, 4);
  assert.equal(dropFrom(state, 1, 'biter'), 0);
  assert.equal(state.line.length, 4);
  state.sail.on = false;
  assert.equal(dropFrom(state, 1, 'biter'), 3);
  assert.equal(state.line.length, 1);
});

test('물이 다 찰 때마다 깊은 물에 사람이 무리 지어 떠내려온다. 길 잃은 사람이 많으면 더 오지 않는다', () => {
  const state = sea();
  castAway(state, SAIL.castaway.groups);
  const seen = drainEvents(state).filter(e => e.type === 'castaway');
  assert.equal(seen.length, SAIL.castaway.groups);
  assert.equal(state.lost.length, seen.reduce((n, e) => n + e.count, 0));
  for (const e of seen) assert.ok(tideHeight(e.x, e.y) <= 0.55 && e.count >= SAIL.castaway.size[0] && e.count <= SAIL.castaway.size[1]);
  while (state.lost.length < SAIL.castaway.most) state.lost.push(makeVillager(state, 60, 90));
  castAway(state, 3);
  assert.equal(count(drainEvents(state), 'castaway'), 0);
});

test('갯마을의 목표는 150명이고, 하트가 차는 인원은 배 한 척 두 척을 따라간다. 5단계에는 차지 않는다', () => {
  for (const { n, goalAdd } of STAGE_STEPS) {
    if (n === 5) continue;
    const state = sea({ step: n });
    assert.equal(rescueGoalFor(state), NIGHTS.shore.goal + goalAdd);
    const need = healMinOf(state);
    assert.equal(need, NIGHTS.shore.heal[n - 1]);
    assert.ok(need <= lineMax(state), '한 번에 태울 수 있는 만큼');
    assert.deepEqual([healFor(state, need - 1), healFor(state, need), healFor(state, need + NIGHTS.shore.healMore)], [0, LIGHTHOUSE.healPerBank, LIGHTHOUSE.healPerBank + 1]);
  }
  assert.equal(healFor(sea({ step: 5, difficulty: 'deep' }), 24), 0);
  // 과수원은 그대로다
  const orchard = startNight({ seed: 1, firstNight: false, night: 'orchard', step: 2 });
  assert.equal(healMinOf(orchard), STAGE_STEPS[1].healMin);
});

// ───────── 떼 ─────────
test('떼의 벌레는 물 위에서는 날치 떼로, 갯벌에서는 눈앞의 구멍에서 돌게로 나온다', () => {
  const state = sea();
  const director = { mothCarry: 100 };
  shoreSwarm(state, director);
  assert.equal(state.enemies.length, SHORE_MOBS.fish.size[0]);
  assert.ok(state.enemies.every(e => e.look === 'fish' && e.school === state.enemies[0].school));
  assert.equal(count(drainEvents(state), 'schoolCome'), 1);
  // 썰물
  const mud = sea();
  mud.player.inv = 1e9;
  run(mud, SHORE_TURNS[1][0] + TIDE.ebb + 0.2);
  shoreSwarm(mud, { mothCarry: 100 });
  const seen = drainEvents(mud);
  assert.equal(count(seen, 'crabHole'), 1);
  const hole = seen.find(e => e.type === 'crabHole');
  const d = Math.hypot(hole.x - mud.player.x, hole.y - mud.player.y);
  assert.ok(d >= SHORE_MOBS.hole.near[0] && d <= SHORE_MOBS.hole.near[1], `구멍까지 ${d.toFixed(0)}`);
  assert.equal(mud.enemies.length, 0, '거품이 먼저 끓는다');
  run(mud, SHORE_MOBS.hole.warn + SHORE_MOBS.hole.every * SHORE_MOBS.hole.size[0] + 0.1, still, seen);
  assert.equal(count(seen, 'crabPop'), SHORE_MOBS.hole.size[0]);
  assert.ok(mud.enemies.every(e => e.look === 'crab'));
});

test('밀물에 섬에 올라가 있으면 섬에서도 구멍이 열린다(섬이 쉬는 자리가 되지 않게). 물에 잠긴 구멍은 막힌다', () => {
  const state = sea({}, HOME);
  run(state, 0.1);
  assert.equal(atSea(state), false);
  shoreSwarm(state, { mothCarry: 100 });
  assert.equal(state.holes.length, 1);
  assert.ok(tideHeight(state.holes[0].x, state.holes[0].y) >= 0.98, '마른 땅에만');
  state.holes[0].x = OPEN.x;
  state.holes[0].y = OPEN.y;
  run(state, 3);
  assert.equal(count([], 'crabPop') + state.enemies.length, 0);
  assert.equal(state.holes.length, 0);
});

test('날치 떼: 내 앞길로 와서 지느러미를 세운 뒤 한꺼번에 뛰어올라 덮친다. 멈춘 배는 물리고, 마주 달리면 받아 잡는다', () => {
  const attack = input => {
    const state = sea({}, { x: 420, y: 1560 });
    spawnSchool(state, 8, { x: 420, y: 1960, a: -Math.PI / 2 });
    const seen = [];
    for (let i = 0; i < 60 * 6 && !count(seen, 'fishLeap'); i++) run(state, DT, input, seen);
    const aim = seen.find(e => e.type === 'fishAim');
    const leap = seen.find(e => e.type === 'fishLeap');
    assert.ok(aim && leap && leap.t - aim.t >= SHORE_MOBS.fish.warn - 0.02, '뛰기 전에 보인다');
    run(state, SHORE_MOBS.fish.leap + 0.2, input, seen);
    return { state, hits: count(seen, 'playerHit'), kills: seen.filter(e => e.type === 'enemyKilled' && e.cause === 'ram').length };
  };
  const idle = attack(still);
  assert.ok(idle.hits >= 1, '서 있으면 물린다');
  const charge = attack({ x: 0, y: 1 });
  assert.ok(charge.kills >= 3 && charge.kills > idle.kills, `마주 달려 ${charge.kills}마리`);
});

test('물이 빠지면 날치는 멀리 달아나고, 못 나간 것은 갯벌에서 파닥이다 마른다(닿아도 아프지 않다)', () => {
  const state = sea({}, { x: 1180, y: 640 });
  state.player.inv = 1e9;
  run(state, SHORE_TURNS[1][0] - 1);
  spawnSchool(state, 8, { x: 1180, y: 760, a: 0 });
  const seen = run(state, 1 + TIDE.ebb + 1);
  const left = state.enemies.filter(e => e.look === 'fish' && !e.dead);
  assert.ok(left.length === 0 || count(seen, 'fishFlop') > 0);
  // 갯벌 한가운데에 남은 떼
  const dry = sea({}, { x: 1180, y: 640 });
  dry.player.inv = 0;
  run(dry, SHORE_TURNS[1][0] + TIDE.ebb + 0.2);
  place(dry, HOME);
  const { hearts } = dry.player;
  spawnSchool(dry, 6, { x: 800, y: 900, a: Math.PI / 2 });
  const flop = run(dry, 1);
  assert.ok(count(flop, 'fishFlop') >= 1);
  const beached = dry.enemies.filter(e => e.swim === 'flop');
  place(dry, beached[0]);
  run(dry, 0.3);
  assert.equal(dry.player.hearts, hearts);
  run(dry, SHORE_MOBS.fish.flop * 1.3);
  assert.equal(dry.enemies.filter(e => e.swim === 'flop' && !e.dead).length, 0, '마른다');
});

test('떼 물결은 물에 맞게 온다: 밀물에는 날치와 해파리 밭, 썰물에는 게 행렬(물때가 어긋나도 그 물에 맞는 떼로 바뀐다)', () => {
  const high = sea();
  assert.equal(startShoreWave(high, { kind: 'school', packs: 3, each: 10 }).kind, 'school');
  assert.equal(high.schools.length, 3);
  const swapped = startShoreWave(sea(), { kind: 'march', lanes: 5 });
  assert.equal(swapped.kind, 'school');
  const low = sea();
  low.player.inv = 1e9;
  run(low, SHORE_TURNS[1][0] + TIDE.ebb + 0.2);
  low.enemies.length = 0;
  const march = startShoreWave(low, { kind: 'bloom', count: 16 });
  assert.equal(march.kind, 'march');
  assert.ok(march.lanes.length >= 4);
  march.lanes.forEach((lane, i) => { if (i) assert.equal(lane.dir, -march.lanes[i - 1].dir, '줄마다 반대쪽으로'); });
  run(low, 4);
  assert.ok(low.enemies.length >= SHORE_MOBS.march.pack * 4);
  // 걸을 때와 섬에 있을 때의 폭풍: 섬 구멍까지 열린다
  const ashore = sea({}, HOME);
  run(ashore, 0.1);
  startShoreWave(ashore, { kind: 'storm', packs: 3, each: 12, count: 14 });
  assert.ok(ashore.holes.length >= 1);
});

test('해파리 밭: 배 둘레를 넓게 덮고, 사이로 배가 지나갈 틈이 있고, 발밑에는 솟지 않는다', () => {
  const field = SHORE_BEATS.waves.find(wave => wave.kind === 'bloom');
  for (const at of [OPEN, { x: 420, y: 1560 }, { x: 1180, y: 640 }, { x: 430, y: 700 }]) {
    const state = sea({}, at);
    const { count: n } = startShoreWave(state, field);
    assert.ok(n >= 9, `${at.x},${at.y}: ${n}마리`);
    const mines = state.enemies.filter(e => e.mine);
    assert.equal(mines.length, n);
    for (const a of mines) {
      assert.ok(Math.hypot(a.x - at.x, a.y - at.y) >= 130, '발밑이 아니다');
      assert.ok(tideHeight(a.x, a.y) <= 0.8, '물 위');
      for (const b of mines) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= SHORE_MOBS.jelly.bloom.apart, '틈');
    }
    // 솟는 동안은 닿지 않고, 때가 되면 스스로 가라앉는다
    assert.ok(mines.every(e => e.airborne));
    place(state, HOME);
    run(state, SHORE_MOBS.jelly.bloom.rise + SHORE_MOBS.jelly.bloom.life + 1.2);
    assert.equal(state.enemies.filter(e => e.mine && !e.dead).length, 0);
  }
});

test('물 위의 대장은 제 떼를 이끄는 큰 날치다', () => {
  const state = sea();
  const chief = shoreChief(state, 'moth', null);
  assert.ok(chief.elite && chief.look === 'fish');
  assert.ok(state.enemies.filter(e => e.school === chief.school && !e.elite).length >= 5);
});

// ───────── 시간표 ─────────
test('시간표: 떼 · 대장 · 습격 · 사건이 모두 제 물때 안에 있다', () => {
  // 명목 시각 → 그 막의 물때('high' | 'low'), 돌아서는 중이면 가까운 쪽
  const water = at => {
    const act = [...ACTS].reverse().find(item => at >= item.at);
    const t = at - act.at;
    const turns = SHORE_TURNS[act.n];
    let i = 0;
    while (i < turns.length && t >= turns[i]) i += 1;
    const since = t - (i ? turns[i - 1] : -99);
    return { phase: i % 2 ? 'low' : 'high', settled: since >= (i % 2 ? TIDE.ebb : TIDE.warn + TIDE.wave) || i === 0, left: i < turns.length ? turns[i] - t : Infinity };
  };
  for (const wave of SHORE_BEATS.waves) {
    const now = water(wave.at);
    assert.equal(now.phase, wave.kind === 'march' ? 'low' : 'high', `${wave.at}초 ${wave.kind}`);
    assert.ok(now.left >= wave.dur * 0.9, `${wave.at}초 ${wave.kind}: 물이 돌아서기 전에 ${now.left}초`);
  }
  for (const at of SHORE_RAIDS) assert.equal(water(at).phase, 'high', `습격 ${at}초`);
  for (const elite of SHORE_BEATS.elites) assert.ok(water(elite.at).settled, `대장 ${elite.at}초`);
  assert.equal(water(SHORE_BEATS.burrs.from).phase, 'low');
  assert.equal(water(SHORE_BEATS.wisps.from).phase, 'high');
  const { event } = SHORE_TIMES;
  assert.equal(water(event.startAt).phase, 'high');
  assert.ok(event.endAt - ACTS[1].at <= SHORE_TURNS[2][0], '사건이 끝난 뒤에 물이 빠진다');
  // 과수원 표를 베끼지 않았다: 같은 때(1초 안)에 같은 일이 일어나는 자리가 드물다
  const orchard = NIGHTS.orchard.beats.waves.map(wave => wave.at);
  assert.ok(SHORE_BEATS.waves.filter(wave => orchard.some(at => Math.abs(at - wave.at) <= 1)).length <= 1);
});

test('별똥별이 바다에 떨어지면 물결이 배를 민다. 돌풍도 배를 민다', () => {
  const at = { x: 420, y: 1560 };
  const windy = sea({ step: 2 }, at);
  run(windy, DT);
  windy.stepRun.wind = { on: true, k: 1, dx: 1, dy: 0, from: windy.t - 1, until: windy.t + 9 };
  run(windy, 1.5);
  assert.ok(windy.player.x > at.x + 30, `돌풍에 ${(windy.player.x - at.x).toFixed(0)}`);
  assert.ok(windy.sail.v < SAIL.gust * 1.1, '노를 저으면 이길 수 있다');
  // 왼쪽 바다에 별이 떨어진다
  const starry = sea({ step: 3 }, at);
  starry.player.inv = 1e9;
  run(starry, DT);
  starry.stepRun.next = 1e9;
  starry.stepRun.stars.push({ x: at.x - 110, y: at.y, at: starry.t + 0.05 });
  const seen = run(starry, 0.4);
  assert.equal(count(seen, 'starSplash'), 1);
  assert.ok(starry.player.x > at.x + 10, `물결에 ${(starry.player.x - at.x).toFixed(0)}`);
});

test('다올의 원 그리기 연습은 바다가 아니라 처음 갯벌을 밟을 때 나온다. 물이 다시 들기 전에 끝나고, 배에서는 원을 권하지 않는다', () => {
  const state = sea({ experiment: 'weaver' });
  const calm = s => { s.enemies = s.enemies.filter(e => e.practice); s.player.hearts = 6; if (s.phase !== 'playing') s.phase = 'playing'; return still; };
  let seen = run(state, 20, calm);
  assert.equal(atSea(state), true);
  assert.equal(count(seen, 'practiceStart'), 0, '배에 타고 있는 동안은 나오지 않는다');
  // 날치 떼가 옆에 있어도 점선 원이 뜨지 않는다
  for (let i = 0; i < 5; i++) spawnEnemy(state, 'moth', state.player.x + 90 + i * 8, state.player.y, { hp: 1e9, maxHp: 1e9, speed: 0 });
  run(state, 0.5);
  assert.equal(state.thread.guide, null);
  seen = run(state, 20, calm);
  assert.equal(state.tide.phase, 'low');
  assert.equal(count(seen, 'practiceStart'), 1, '갯벌에 내리면 나온다');
  const { practice } = state;
  assert.ok(practice.startedAt >= 35 && practice.startedAt < 36, `${practice.startedAt}`);
  assert.ok(tideHeight(practice.x, practice.y) >= 0 && practice.count === 8);
  assert.equal(practice.phase, 'show');
  seen = run(state, 13, calm);
  assert.equal(count(seen, 'practiceMissed'), 1, '16초 안에 못 그리면 깨어난다');
  assert.ok(state.t < SHORE_TURNS[1][1], '물이 다시 들기 전이다');
  // 과수원은 그대로 1.2초에 나온다
  const orchard = startNight({ seed: 5, firstNight: false, night: 'orchard', experiment: 'weaver' });
  assert.equal(count(run(orchard, 1.4), 'practiceStart'), 1);
});

test('봇이 배를 몰아 1막을 넘긴다: 물 위에서 날치를 받아 잡고, 사람을 태워 등대에 내려 준다', () => {
  const state = startNight({ seed: 8, firstNight: false, night: 'shore', slot80: 'neoul' });
  const bot = createBot(STRATEGIES.balanced);
  const seen = [];
  let afloat = 0;
  let ticks = 0;
  for (let i = 0; i < 60 * 100 && state.phase !== 'ended'; i++) {
    state.player.hearts = Math.max(2, state.player.hearts);
    stepNight(state, DT, bot.input(state));
    ticks += 1;
    if (atSea(state)) afloat += 1;
    seen.push(...drainEvents(state));
  }
  assert.ok(afloat / ticks > 0.5, `배 위에 ${Math.round((afloat / ticks) * 100)}%`);
  assert.ok(seen.filter(e => e.type === 'enemyKilled' && e.cause === 'ram').length >= 5);
  assert.ok(state.stats.banked >= 10, `${state.stats.banked}명`);
});
