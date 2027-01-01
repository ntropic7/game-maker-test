// v0.38 갯마을: 돌거북이 등대를 업고 밤바다를 건넌다(voyage*.js, 설계 docs/design/afterlight-v038-turtle.md).
// 오너 테스트 #14 "새벽빛구조대의 등대를지키는거가 공통된거라고 생각됐는데 이건 전혀다른느낌 … 배가 제멋대로 움직여 … 등대의 ㄷ자도 안보여서".
// 그래서 여기서는 먼저 셋을 지킨다: 등대는 언제나 화면 안에 있다 · 엄지를 떼면 배가 선다 · 적은 등대를 노리고 나는 그것을 막는다.
// 봇이 얼마나 깨는지는 도구(tbal)로 재고, 재미는 오너가 판단한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, chooseCard, drainEvents, hudSnapshot, runSummary, skipDawn, startNight, stepNight } from '../../src/core/sim.js';
import { NIGHTS, STAGE_STEPS } from '../../src/core/config.js';
import { SHIP_GEAR, VOYAGE, VOYAGE_BEAM, VOYAGE_BOSS, VOYAGE_FOES, VOYAGE_FRY, VOYAGE_LEGS, VOYAGE_PRESS, VOYAGE_ROUTE, VOYAGE_STAGES } from '../../src/core/voyageTable.js';
import { beamHits, beamShape, voyPeople, voySpawn, voyUnit } from '../../src/core/voyage.js';
import { SHELL_X, SHELL_Y, shellGap, voyHurt, voyShellHp } from '../../src/core/voyageHull.js';
import { voyInk, voyRing, voySchool } from '../../src/core/voyageFoes.js';
import { voyFryCount, voyThreat } from '../../src/core/voyageRoute.js';
import { voyBossSpawn } from '../../src/core/voyageBoss.js';
import { boatSpeed } from '../../src/core/voyageHelm.js';
import { SHIP_PARTS, emberOpenIds, gainPower } from '../../src/core/embers.js';
import { damageEnemy } from '../../src/core/damage.js';
import { damageLighthouse } from '../../src/core/beacon.js';
import { goldThresholds, lineMax, makeVillager } from '../../src/core/run.js';
import { stepHp } from '../../src/core/difficulty.js';
import { objectiveFor } from '../../src/core/objective.js';
import { threadLife } from '../../src/core/thread.js';
import { callMarlins } from '../../src/core/voyageNight.js';
import { STRATEGIES, createBot } from '../../src/core/bot.js';
import { wrapAngle } from '../../src/core/math.js';

const STILL = { x: 0, y: 0 };
const CHARS = [null, 'weaver', 'builder']; // 피오 · 다올 · 도담
const { home, room, view } = VOYAGE;
const SHORT = 453; // 짧은 폰(16:9)에서 보이는 바다의 반 높이(camera.VIEW_MIN_HEIGHT / zoom / 2)
const seaNight = ({ seed = 42, step = 1, character = null, ...rest } = {}) => startNight({
  seed, night: 'shore', step, difficulty: step === 5 ? 'deep' : 'normal', firstNight: false, experiment: character, embers: { open: emberOpenIds(4) }, draft: {}, ...rest,
});
// 길을 멈춘 바다: 검사할 것만 띄운다. 고른 무기도 레벨업도 없어서 등대 불빛과 배만 본다. 처음 1분의 너그러움도 지난 뒤다
function quietSea(options = {}) {
  const state = seaNight(options);
  Object.assign(state.voyage.route, { phase: 'calm', until: 1e9, then: null });
  Object.assign(state.embers, { queue: [] });
  state.draft.start = false;
  state.voyage.lightK = 0;
  state.player.fireCd = 1e9;
  state.t = options.t ?? 100;
  state.voyage.beam.on = 1;
  drainEvents(state);
  return state;
}
// seconds초 돌리며 사건을 모은다. 창이 열리면 첫 카드를 고른다
function sail(state, seconds, input = STILL, { stop = null, each = null, god = false, cards = true } = {}) {
  const out = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    if (god) state.player.hearts = state.player.maxHearts;
    state.player.fireCd = Math.max(state.player.fireCd, 1e8);
    if (each) each(state);
    if (state.phase === 'cards' && cards) chooseCard(state, state.cards.offer[0].id);
    stepNight(state, STEP, typeof input === 'function' ? input(state) : input);
    const events = drainEvents(state);
    out.push(...events);
    if (stop && events.some(stop)) break;
  }
  return out;
}
const count = (events, type) => events.filter(e => e.type === type).length;
const first = (events, type) => events.find(e => e.type === type);
// 배를 등대에서 (dx, dy)에 놓는다. 불빛도 바로 그쪽을 본다
function moor(state, dx, dy) {
  Object.assign(state.player, { x: home.x + dx, y: home.y + dy, vx: 0, vy: 0 });
  state.trail = [{ x: state.player.x, y: state.player.y }];
  state.voyage.beam.a = Math.atan2(dy, dx);
  state.voyage.cam.x = home.x + dx * VOYAGE.cam.x;
  state.voyage.cam.y = home.y - 40 + dy * VOYAGE.cam.y;
  return state.player;
}
const spawn = (state, kind, dx, dy, extra = {}) => voySpawn(state, kind, home.x + dx, home.y + dy, { fireAt: 1e9, side: 1, ...extra });
// 줄에 n명을 세운다
function rope(state, n, extra = {}) {
  for (let i = 0; i < n; i++) {
    const v = makeVillager(state, state.player.x, state.player.y + 40 + i * 6);
    Object.assign(v, { status: 'line', afloat: true, ...extra });
    state.line.push(v);
  }
}
// 배를 거북에 대고 줄의 사람을 모두 올린다
function land(state, seconds = 4) {
  moor(state, 0, 118);
  return sail(state, seconds, STILL, { each: s => { s.player.inv = 1; } });
}
const fit = (state, id) => { gainPower(state, id); return sail(state, STEP * 2); };
const gap = foe => shellGap(foe.x, foe.y);

// ───────── 표 ─────────
test('숫자표: 막 셋의 길 · 바다 여덟 · 거북의 네 단계 · 장비 열하나가 서로 맞는다', () => {
  assert.deepEqual(VOYAGE_ROUTE.map(act => act.boss), ['kingCrab', 'kingOcto', 'imugi']);
  assert.deepEqual(NIGHTS.shore.acts.map(act => act.boss), VOYAGE_ROUTE.map(act => act.boss));
  assert.deepEqual(Object.keys(VOYAGE_BOSS), VOYAGE_ROUTE.map(act => act.boss));
  assert.equal(VOYAGE_ROUTE.filter(act => act.legs.some(Array.isArray)).length, 3, '막마다 갈림길이 하나');
  const legs = [...new Set(VOYAGE_ROUTE.flatMap(act => act.legs.flat()))];
  assert.deepEqual(legs.sort(), Object.keys(VOYAGE_LEGS).sort());
  assert.equal(legs.length, 8);
  const names = Object.values(VOYAGE_LEGS).map(leg => leg.name);
  assert.equal(new Set(names).size, names.length);
  for (const [id, leg] of Object.entries(VOYAGE_LEGS)) {
    assert.ok(leg.beats.every(([t], i) => t < leg.dur && (!i || t > leg.beats[i - 1][0])), `${id}: 장면은 때 순서대로, 바다 안에서`);
    for (const row of [leg.threat, leg.fry]) assert.ok(row.every(([, n], i) => !i || n > row[i - 1][1]), `${id}: 갈수록 많아진다`);
    assert.ok(leg.beats.filter(([, what]) => what === 'swim' || what === 'wreck').length >= 4, `${id}: 건질 사람이 이어진다`);
    assert.ok(leg.beats.some(([, what]) => what === 'ring'), `${id}: 사방에서 떠오르는 때가 있다`);
  }
  VOYAGE_STAGES.forEach((stage, i) => {
    if (!i) return assert.deepEqual([stage.need, stage.hp], [0, 0]);
    const before = VOYAGE_STAGES[i - 1];
    return assert.ok(stage.need > before.need && stage.hp > before.hp && VOYAGE_BEAM.reach[i] > VOYAGE_BEAM.reach[i - 1] && VOYAGE_BEAM.half[i] > VOYAGE_BEAM.half[i - 1] && VOYAGE_BEAM.burn[i] > VOYAGE_BEAM.burn[i - 1], stage.name);
  });
  assert.deepEqual(SHIP_PARTS.map(part => part.id).sort(), Object.keys(SHIP_GEAR).sort());
  assert.equal(new Set(SHIP_PARTS.map(part => part.name)).size, 11);
  for (const spec of Object.values(VOYAGE_BOSS)) for (const move of [...spec.deck, ...spec.deck2]) assert.ok(spec[move], `${move}: 숫자가 있다`);
  // 단계가 오를수록 매섭다
  const rises = row => row.length === 5 && row.every((n, i) => !i || n >= row[i - 1]);
  for (const row of [VOYAGE_PRESS.threat, VOYAGE_PRESS.pace, VOYAGE_PRESS.ease, VOYAGE_FRY.step]) assert.ok(rises(row));
  // 등대가 받는 피해의 배율은 낮은 단계가 더 크다(적이 무르고 느리다). 센 적은 단계마다 더 질기고, 하트를 채우려면 사람이 더 든다(5단계는 안 찬다)
  assert.ok(rises(VOYAGE_PRESS.tough.map((n, i) => n * stepHp(i + 1))), '단계가 오르면 센 적이 더 질기다');
  assert.ok(rises([...VOYAGE.healMin.slice(0, 4), 99]) && VOYAGE.healMin[4] === 0 && VOYAGE.healMin[0] > STAGE_STEPS[0].healMin, '사람이 몇씩 모여 있는 바다라 과수원보다 많이 태워야 하트가 찬다');
});

test('다섯 단계 · 세 사람 모두 등대를 업은 거북과 함께 떠나고, 30초 동안 모든 값이 멀쩡하다', () => {
  for (const { n } of STAGE_STEPS) for (const character of CHARS) {
    const state = seaNight({ step: n, character, seed: n * 7 });
    const hud = hudSnapshot(state);
    const who = `${n}단계 ${character || 'pio'}`;
    assert.deepEqual([state.lighthouse.x, state.lighthouse.y], [home.x, home.y], who);
    assert.deepEqual([hud.beacon.hp, hud.beacon.maxHp], [VOYAGE.hp, VOYAGE.hp], `${who}: 위쪽에 등대 체력이 있다`);
    assert.equal(hud.voyage.name, '돌거북');
    assert.equal(hud.mission, null, '구출 목표는 없다: 바다를 다 건너야 새벽이 온다');
    assert.ok(hud.lineMax >= 12);
    const bot = createBot(STRATEGIES.sixback);
    sail(state, 30, s => bot.input(s), { god: true });
    const { voyage, player } = state;
    for (const value of [player.x, player.y, voyage.cam.x, voyage.cam.y, voyage.beam.a, voyage.beam.on, voyage.turn, voyage.lean, state.lighthouse.hp, voyage.seaY]) assert.ok(Number.isFinite(value), who);
    for (const foe of state.enemies) assert.ok([foe.x, foe.y, foe.hp].every(Number.isFinite), `${who}: ${foe.kind}`);
    assert.ok(state.enemies.length + state.stats.kills > 20 && state.stats.maxLine + state.stats.banked > 0, `${who}: 30초 안에 적이 몰려오고 사람을 건졌다`);
  }
});

test('과수원에는 바다의 것이 없다', () => {
  const state = startNight({ seed: 3, night: 'orchard', firstNight: false, draft: { open: null }, embers: { open: emberOpenIds(4) } });
  assert.ok(!state.voyage);
  const hud = hudSnapshot(state);
  assert.equal(hud.voyage, null);
  assert.ok(hud.mission);
  assert.ok(!SHIP_PARTS.some(part => emberOpenIds(5).includes(part.id)), '거북 장비는 바다에서만 나온다');
});

// ───────── 배: 엄지가 미는 대로만 간다 ─────────
test('엄지를 떼면 배는 그 자리에 선다: 돌풍 · 소용돌이 · 바위 · 떼 · 상어 · 보스가 있어도 밀리지 않는다', () => {
  const scenes = {
    '잔잔한 바다': () => {},
    '갈림길에서 바다가 옆으로 흐를 때': state => { state.voyage.flowX = 104; },
    돌풍: state => { state.stepRun = { next: 0, wind: { dx: 1, dy: 0, from: state.t - 1, until: state.t + 9, k: 1, on: true }, stars: [] }; },
    소용돌이: state => { state.voyage.rocks.push({ id: 1, kind: 'whirl', soft: true, x: state.player.x + 60, y: state.player.y - 50, r: 170, seed: 1 }); },
    '떠내려오는 바위': state => { state.voyage.rocks.push({ id: 1, kind: 'rock', x: state.player.x + 6, y: state.player.y - 90, r: 44, seed: 1 }); },
    '달려드는 상어와 떼': state => {
      spawn(state, 'shark', 180, 60, { at: -9 });
      voySchool(state, { n: 20, a: 0.2, aim: 'me', out: -150 });
      spawn(state, 'hermit', 200, 100);
    },
    '코앞의 무쇠집게': state => { voyBossSpawn(state, 'kingCrab'); },
    '긴 줄을 달고': state => rope(state, 12),
    '큰 파도와 청새치 떼': state => { // v0.39
      state.voyage.wave = { id: 1, y: state.player.y - 120, go: state.t, holes: [], hit: false, on: true };
      callMarlins(state);
    },
  };
  for (const [name, set] of Object.entries(scenes)) {
    const state = quietSea();
    const player = moor(state, 170, 40);
    set(state);
    const from = { x: player.x, y: player.y };
    sail(state, 4, STILL, { god: true, each: () => { const d = Math.hypot(player.x - from.x, player.y - from.y); assert.ok(d < 0.5, `${name}: 엄지를 뗐는데 ${d.toFixed(1)}만큼 움직였다`); } });
  }
});

test('배는 엄지가 미는 쪽으로만 간다: 곁에 적이 있어도 뱃길이 휘지 않고, 떼면 곧 선다', () => {
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const state = quietSea();
    const player = moor(state, 0, 220);
    state.voyage.room = null;
    const from = { x: player.x, y: player.y };
    for (const [dx, dy] of [[70, 200], [-70, 200], [60, 260], [-60, 260]]) spawn(state, 'crab', dx, dy, { speed: 0, tough: 99 });
    const push = { x: Math.cos(a), y: Math.sin(a) };
    sail(state, 0.4, push, { god: true });
    const dx = player.x - from.x;
    const dy = player.y - from.y;
    assert.ok(Math.abs(wrapAngle(Math.atan2(dy, dx) - a)) < 0.02, `${i}: ${Math.round((a * 180) / Math.PI)}도로 밀었는데 다른 데로 갔다`);
    assert.ok(Math.hypot(player.vx, player.vy) > boatSpeed(state) * 0.95, '곧 제 빠르기가 난다');
    const at = { x: player.x, y: player.y };
    sail(state, 1, STILL, { god: true });
    assert.ok(Math.hypot(player.x - at.x, player.y - at.y) < 22 && Math.hypot(player.vx, player.vy) < 1, '떼면 곧 선다');
  }
  // 살짝 밀면 천천히 간다
  const state = quietSea();
  moor(state, 0, 220);
  sail(state, 0.6, { x: 0.4, y: 0 });
  assert.ok(Math.abs(Math.hypot(state.player.vx, state.player.vy) - boatSpeed(state) * 0.4) < 4);
});

test('등대는 언제나 화면 안에 있다: 배가 바다 끝까지 가도, 보스와 싸울 때도 등대와 배가 함께 보인다', () => {
  for (const boss of [null, 'kingCrab', 'kingOcto', 'imugi']) {
    const state = quietSea();
    if (boss) { state.voyage.route.act = state.act = VOYAGE_ROUTE.findIndex(act => act.boss === boss) + 1; voyBossSpawn(state, boss).timer = 1e9; }
    const { cam, view } = state.voyage; // v0.39 멀리 나가면 창이 물러나 더 넓게 보인다
    const { player } = state;
    for (const [dx, dy] of [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]) {
      sail(state, 4, { x: dx, y: dy }, { god: true });
      const where = `${boss || '바다'} (${Math.round(player.x - home.x)}, ${Math.round(player.y - home.y)})`;
      assert.ok(Math.abs(player.x - home.x) <= room.side + 0.01 && player.y >= home.y - room.up - 0.01 && player.y <= home.y + room.down + 0.01, `${where}: 바다 끝을 넘지 않는다`);
      // 등대 밑동(home)에서 등롱(118 위)까지 화면 안이다
      assert.ok(Math.abs(home.x - cam.x) < view.w - 40, `${where}: 등대가 옆으로 벗어났다`);
      assert.ok(home.y - 118 - cam.y > -view.h + 40 && home.y - cam.y < view.h - 60, `${where}: 등대가 위아래로 벗어났다`);
      assert.ok(Math.abs(player.x - cam.x) < view.w - 20 && Math.abs(player.y - cam.y) < SHORT * (VOYAGE.zoom / cam.zoom) - 50, `${where}: 배가 화면을 벗어났다`);
    }
  }
});

test('거북과 바위에는 막혀 미끄러지고, 떠내려온 바위는 서 있는 배를 비켜 간다', () => {
  const state = quietSea();
  const { player } = state;
  moor(state, 30, 200);
  sail(state, 3, { x: 0, y: -1 }, { god: true, each: () => assert.ok(shellGap(player.x, player.y) > VOYAGE.boat.r - 4, '배가 등딱지에 올라갔다') });
  assert.ok(player.y < home.y - 60, '거북을 돌아 위로 나간다');
  moor(state, 170, 60);
  const rock = { id: 1, kind: 'rock', x: player.x + 8, y: player.y - 80, r: 40, seed: 1 };
  state.voyage.rocks.push(rock);
  sail(state, 4, STILL, { god: true });
  assert.ok(Math.hypot(player.x - rock.x, player.y - rock.y) > 40 && rock.y > player.y, '바위가 배를 비켜 흘러갔다');
  const drop = { id: 2, kind: 'rock', small: true, soft: true, breakable: true, light: 4, x: player.x + 60, y: player.y, r: 18, seed: 1 };
  state.voyage.rocks.push(drop);
  assert.equal(count(sail(state, 0.6, { x: 1, y: 0 }, { god: true }), 'voyCrumble'), 1, '작은 바위는 스치면 부서진다');
});

// ───────── 등대 불빛 ─────────
test('등대 불빛은 언제나 내 배가 있는 쪽을 비춘다', () => {
  const state = quietSea();
  const { beam } = state.voyage;
  for (const [dx, dy] of [[200, 0], [0, 210], [-200, 60], [-30, -220], [190, -120]]) {
    const was = beam.a;
    moor(state, dx, dy);
    beam.a = was;
    sail(state, 1.2, STILL, { god: true });
    assert.ok(Math.abs(wrapAngle(beam.a - Math.atan2(dy, dx))) < 0.03, `(${dx}, ${dy})`);
    assert.ok(beamHits(beamShape(state), state.player.x, state.player.y), '배는 불빛 안에 있다');
  }
});

test('불빛에 든 적은 타고 느려진다. 불빛 밖의 적은 그대로다', () => {
  const state = quietSea();
  moor(state, 200, 0);
  const lit = spawn(state, 'crab', 270, 0, { hp: 1e6, maxHp: 1e6 });
  const dark = spawn(state, 'crab', -270, 0, { hp: 1e6, maxHp: 1e6 });
  const [a, b] = [lit.x, dark.x];
  const events = sail(state, 1.6, STILL, { god: true });
  assert.ok(lit.hp < 1e6 && dark.hp === 1e6);
  assert.ok(a - lit.x < (dark.x - b) * 0.85 && dark.x - b > 40, `빛 속에서는 느리다: ${(a - lit.x).toFixed(0)} < ${(dark.x - b).toFixed(0)}`);
  assert.equal(count(events, 'beamCatch'), 1);
  // 작은 물고기는 1초 안에 탄다
  const school = quietSea();
  moor(school, 200, 0);
  voySchool(school, { n: 8, a: 0, out: -60 });
  for (const fish of school.enemies) { fish.orbit = 0; fish.ph = 0; }
  sail(school, 2.2, STILL, { god: true });
  assert.ok(voyFryCount(school) <= 2, `물고기 여덟 가운데 ${voyFryCount(school)}마리가 남았다`);
});

test('겨누던 상어와 주꾸미는 불빛을 비추면 물러나고, 비추지 않으면 등대를 문다', () => {
  for (const [kind, hit] of [['shark', 'voySharkBite'], ['octo', 'voyInk']]) {
    const run = boatAt => {
      const state = quietSea();
      moor(state, ...boatAt);
      const foe = spawn(state, kind, 240, -20, { hp: 1e6, maxHp: 1e6, tough: 1 });
      Object.assign(foe, { phase: 'aim', goal: 'home', at: state.t, glare: 0, aimHp: foe.hp, aimFor: VOYAGE_FOES.shark.charge.home, aim: Math.atan2(SHELL_Y - foe.y, SHELL_X - foe.x) });
      foe.len = Math.hypot(SHELL_X - foe.x, SHELL_Y - foe.y) - VOYAGE.shell.ry * 0.7;
      const hp = state.lighthouse.hp;
      const events = sail(state, 3.2, STILL, { god: true });
      return { events, lost: hp - state.lighthouse.hp };
    };
    const lit = run([200, -20]);
    assert.ok(first(lit.events, 'voyFlinch')?.light, `${kind}: 눈이 부셔 물러난다`);
    assert.equal(count(lit.events, hit), 0, kind);
    assert.equal(lit.lost, 0, `${kind}: 등대가 멀쩡하다`);
    const dark = run([-200, 20]);
    assert.equal(count(dark.events, 'voyFlinch'), 0, kind);
    assert.ok(count(dark.events, hit) >= 1 && dark.lost > 1, `${kind}: 비추지 않으면 등대가 ${dark.lost.toFixed(1)} 깎인다`);
  }
});

test('등대로 날아오는 먹물은 불빛 속에서 말라 버린다', () => {
  const run = boatAt => {
    const state = quietSea();
    moor(state, ...boatAt);
    voyInk(state, home.x + 260, home.y, home.x, home.y - 10, 165, true);
    return sail(state, 2.4, STILL, { god: true });
  };
  assert.deepEqual([count(run([200, 0]), 'voyDry'), count(run([200, 0]), 'voyInk')], [1, 0]);
  assert.deepEqual([count(run([-200, 0]), 'voyDry'), count(run([-200, 0]), 'voyInk')], [0, 1]);
});

test('불가사리가 등불에 붙으면 불빛이 가늘고 어두워지고, 7초를 못 버티고 타 버린다', () => {
  const state = quietSea();
  moor(state, 0, 200);
  const bright = beamShape(state);
  const star = spawn(state, 'star', 110, -40, { hp: 1e6, maxHp: 1e6 });
  const events = sail(state, 6, STILL, { god: true, stop: e => e.type === 'voyCling' });
  assert.equal(count(events, 'voyCling'), 1);
  sail(state, 0.2);
  const dim = beamShape(state);
  assert.ok(dim.half < bright.half && dim.burn < bright.burn && state.voyage.beam.cover === 1);
  sail(state, 7.2, STILL, { god: true });
  assert.ok(star.dead);
  assert.ok(Math.abs(beamShape(state).burn - bright.burn) < 1e-9, '타 버리면 불빛이 돌아온다');
  assert.equal(state.stats.beaconLost || 0, 0, '불가사리는 등대를 깎지 않는다');
});

// ───────── 사람과 등대 ─────────
test('떠 있는 사람은 가까이 가면 줄에 붙고, 거북에 닿으면 등대로 올라간다: 등대가 고쳐지고 터진다', () => {
  const state = quietSea();
  moor(state, 190, 0);
  voyPeople(state, state.player.x + 70, state.player.y - 40, 5, 20);
  assert.equal(state.line.length, 0);
  sail(state, 0.8, { x: 1, y: -0.5 }, { god: true });
  assert.equal(state.line.length, 5, '다섯이 줄에 붙었다');
  damageLighthouse(state, 20);
  const hp = state.lighthouse.hp;
  const fish = voyRing(state, 30, { rx: 190, ry: 190, rise: 0.1 });
  for (const f of fish) f.speed = 0;
  state.lighthouse.charge = 1;
  const a = state.voyage.beam.a;
  const events = land(state, 0.4);
  assert.ok(count(events, 'bankStart') === 1 && Math.abs(wrapAngle(state.voyage.beam.a - a)) > 0.4, '올리기 시작하면 불빛이 한 바퀴 돈다');
  events.push(...land(state));
  const result = first(events, 'bankResult');
  assert.ok(result && result.charged);
  assert.equal(state.stats.banked, 5);
  assert.ok(Math.abs(state.lighthouse.hp - (hp + 5 * VOYAGE.mend)) < 3, '한 사람에 0.6씩 고쳐진다');
  assert.ok(result.kills > 12, `가까이 온 떼가 한꺼번에 터진다: ${result.kills}마리`);
});

test('줄은 열둘까지다. 구명줄을 달면 멀리서도 붙고 넷을 더 데려온다', () => {
  const state = quietSea();
  moor(state, 200, 0);
  voyPeople(state, state.player.x, state.player.y - 10, 16, 20);
  sail(state, 0.3, STILL, { god: true });
  assert.equal(state.line.length, 12);
  assert.equal(lineMax(state), 12);
  state.lost.length = 0;
  const far = voyPeople(state, state.player.x + 110, state.player.y - 60, 1)[0];
  sail(state, 0.2, STILL, { god: true });
  assert.ok(state.lost.includes(far), '멀리 있는 사람은 붙지 않는다');
  fit(state, 'net');
  assert.equal(lineMax(state), 16);
  sail(state, 0.3, STILL, { god: true });
  assert.equal(state.line.length, 13);
});

test('사람 여섯과 적을 많이 모아 올리면 대폭발이 나고, 불빛이 잠깐 굵고 뜨거워진다', () => {
  const state = quietSea();
  moor(state, 0, 118);
  const { n, k } = goldThresholds(state);
  assert.equal(n, 6);
  rope(state, n);
  state.lighthouse.charge = 1;
  for (let i = 0; i < k + 8; i++) spawn(state, 'crab', Math.cos(i) * 170, Math.sin(i) * 170, { speed: 0, tough: 50 });
  const plain = beamShape(state);
  const events = sail(state, 4, STILL, { god: true, stop: e => e.type === 'bankResult', each: s => { s.player.inv = 1; } });
  assert.ok(['gold', 'dazzling'].includes(first(events, 'bankResult')?.tier), first(events, 'bankResult')?.tier);
  sail(state, 0.6, STILL, { god: true });
  const hot = beamShape(state);
  assert.ok(hot.hot && hot.half > plain.half * 1.2 && hot.burn > plain.burn * 1.5);
  sail(state, VOYAGE_BEAM.flare.time, STILL, { god: true });
  assert.ok(!beamShape(state).hot);
});

test('불이 찬 등대로 사람을 태우고 다가가면 불빛을 본 떼가 거북 둘레에서 떠오른다. 배가 오는 쪽은 비어 있다', () => {
  const state = quietSea();
  moor(state, 0, 300);
  state.lighthouse.charge = 1;
  state.lighthouse.radius = 1;
  rope(state, 6);
  const events = sail(state, 1, { x: 0, y: -1 }, { god: true });
  const lure = first(events, 'voyLure');
  assert.ok(lure && lure.n >= 12, `${lure?.n}마리`);
  for (const fish of state.enemies) if (fish.voy === 'fry') assert.ok(Math.abs(wrapAngle(fish.mark - Math.PI / 2)) > 0.5, '내 뱃길에서는 떠오르지 않는다');
  // 떠나자마자는 더 넓게 비운다: 첫 귀환에서 갑자기 부딪히지 않는다
  const early = quietSea({ t: 0 });
  moor(early, 0, 300);
  early.lighthouse.charge = 1;
  early.lighthouse.radius = 1;
  rope(early, 6);
  const wide = [];
  sail(early, 0.7, { x: 0, y: -1 }, { god: true, each: s => { for (const fish of s.enemies) if (fish.voy === 'fry' && fish.riseAt && !wide.includes(fish)) { wide.push(fish); assert.ok(Math.abs(wrapAngle(fish.mark - Math.PI / 2)) > 0.9, '첫 귀환의 뱃길'); } } });
  assert.ok(wide.length >= 8, `${wide.length}마리`);
  // 빈 배로 오면 떠오르지 않는다
  const empty = quietSea();
  moor(empty, 0, 300);
  empty.lighthouse.charge = 1;
  assert.equal(count(sail(empty, 1, { x: 0, y: -1 }, { god: true }), 'voyLure'), 0);
});

// ───────── 거북이 자란다 ─────────
test('등대에 올린 사람이 14 · 55 · 120명이 되면 거북이 자란다: 불빛이 굵어지고 등대가 튼튼해지고 장비를 하나 고른다', () => {
  const state = quietSea();
  moor(state, 0, 200);
  for (let i = 1; i < VOYAGE_STAGES.length; i++) {
    const stage = VOYAGE_STAGES[i];
    const before = beamShape(state);
    state.stats.banked = stage.need - 1;
    assert.equal(count(sail(state, 0.3, STILL, { god: true }), 'turtleGrow'), 0);
    state.stats.banked = stage.need;
    const events = sail(state, 6, STILL, { god: true, cards: false, stop: () => state.phase === 'cards' });
    assert.equal(first(events, 'turtleGrow')?.name, stage.name);
    assert.equal(hudSnapshot(state).voyage.name, stage.name);
    assert.equal(state.lighthouse.maxHp, voyShellHp(state));
    assert.ok(state.lighthouse.maxHp >= VOYAGE.hp + stage.hp);
    const after = beamShape(state);
    assert.ok(after.half > before.half && after.reach > before.reach);
    assert.equal(state.phase, 'cards', `${stage.name}: 장비 창`);
    assert.equal(state.cards.offer.length, 3);
    const ids = state.cards.offer.map(card => card.id.replace('ember:', ''));
    for (const id of ids) assert.ok(SHIP_PARTS.some(part => part.id === id) && !state.voyage.parts[id], id);
    chooseCard(state, state.cards.offer[0].id);
    sail(state, 0.2, STILL, { god: true });
    assert.ok(state.voyage.parts[ids[0]], `${ids[0]}: 거북에 달렸다`);
  }
  assert.equal(hudSnapshot(state).voyage.need, null, '다 자랐다');
  assert.equal(hudSnapshot(state).voyage.parts.length, 3);
});

test('거북에 다는 장비 열하나가 저마다 제 일을 한다', () => {
  // 천자총통: 가장 큰 적을 꿰뚫는다
  let state = quietSea();
  moor(state, 0, 200);
  const big = spawn(state, 'hermit', 0, -260, { hp: 1e6, maxHp: 1e6, speed: 0 });
  const small = spawn(state, 'crab', -190, 30, { hp: 1e4, maxHp: 1e4, speed: 0 });
  let events = [...fit(state, 'cannon'), ...sail(state, 3, STILL, { god: true })];
  assert.ok(count(events, 'voyCannon') >= 1 && 1e6 - big.hp >= voyUnit(state) && small.hp === 1e4, '큰 적부터');
  // 신기전: 열두 발이 적을 찾아간다
  state = quietSea();
  moor(state, 0, 200);
  const targets = [[-200, -150], [180, -200], [-150, 200]].map(([x, y]) => spawn(state, 'crab', x, y, { hp: 1e6, maxHp: 1e6, speed: 0 }));
  events = [...fit(state, 'rockets'), ...sail(state, 4.6, STILL, { god: true })];
  assert.equal(count(events, 'voyRocket'), 12);
  assert.ok(targets.every(foe => foe.hp < 1e6), '셋 모두 맞았다');
  // 철갑 가시: 등딱지에 붙은 것을 찌른다
  state = quietSea();
  moor(state, 0, 200);
  const clung = spawn(state, 'hermit', 105, -10, { hp: 1e6, maxHp: 1e6 });
  events = [...fit(state, 'thorns'), ...sail(state, 2, STILL, { god: true })];
  assert.ok(count(events, 'voyThorn') >= 1 && clung.hp < 1e6);
  // 용머리: 가까운 적에게 불을 뿜는다
  state = quietSea();
  moor(state, 0, 200);
  const near = spawn(state, 'hermit', 40, -260, { hp: 1e6, maxHp: 1e6, speed: 0 });
  events = [...fit(state, 'dragon'), ...sail(state, 2, STILL, { god: true })];
  assert.ok(first(events, 'voyFlame')?.on && near.hp < 1e6);
  // 뒷거울: 반대쪽도 비춘다
  state = quietSea();
  moor(state, 200, 0);
  const behind = spawn(state, 'hermit', -200, 0, { hp: 1e6, maxHp: 1e6, speed: 0 });
  sail(state, 1, STILL, { god: true });
  assert.equal(behind.hp, 1e6);
  fit(state, 'mirror');
  sail(state, 1, STILL, { god: true });
  assert.ok(behind.hp < 1e6);
  // 큰 유리: 불빛이 굵어진다
  const thin = beamShape(state);
  fit(state, 'lens');
  assert.ok(beamShape(state).half > thin.half * 1.4 && beamShape(state).burn > thin.burn);
  // 방패판: 등대 체력이 늘고 덜 깎인다
  state = quietSea();
  damageLighthouse(state, 10);
  const lost = VOYAGE.hp - state.lighthouse.hp;
  fit(state, 'plates');
  assert.equal(state.lighthouse.maxHp, VOYAGE.hp + SHIP_GEAR.plates.hp);
  const hp = state.lighthouse.hp;
  damageLighthouse(state, 10);
  assert.ok(Math.abs(hp - state.lighthouse.hp - lost * 0.65) < 1e-6);
  // 쌍돛: 배가 빨라지고 하트가 는다
  const speed = boatSpeed(state);
  const { maxHearts } = state.player;
  fit(state, 'sails');
  assert.ok(Math.abs(boatSpeed(state) - speed * 1.18) < 1e-6 && state.player.maxHearts === maxHearts + 1);
  // 북 · 비격진천뢰: 등대가 터질 때
  state = quietSea();
  fit(state, 'drum');
  fit(state, 'bombs');
  moor(state, 0, 118);
  rope(state, 3);
  state.lighthouse.charge = 1;
  spawn(state, 'hermit', 330, -60, { hp: 1e6, maxHp: 1e6, speed: 0 });
  events = sail(state, 5, STILL, { god: true, each: s => { s.player.inv = 1; } });
  assert.deepEqual([count(events, 'voyDrum'), count(events, 'voyBombs'), count(events, 'voyBombHit')], [1, 1, 7]);
  assert.ok(state.voyage.drumUntil > state.t);
});

// ───────── 적 ─────────
test('바다의 적은 나를 지나쳐 등대로 간다: 떼가 아무리 붙어도 1초에 깎이는 몫에는 끝이 있다', () => {
  const state = quietSea();
  moor(state, 0, 340);
  state.voyage.beam.on = 0;
  const list = [];
  for (let i = 0; i < 6; i++) list.push(...voySchool(state, { n: 12, a: -Math.PI / 2 + (i - 2.5) * 0.4, out: -330 }));
  for (const fish of list) fish.orbit = 0;
  sail(state, 5, STILL, { god: true, each: s => { s.voyage.beam.on = 0; } });
  const stuck = state.enemies.filter(foe => foe.grip !== undefined);
  assert.ok(stuck.length > 40, `${stuck.length}마리가 붙었다`);
  const hp = state.lighthouse.hp;
  sail(state, 2, STILL, { god: true, each: s => { s.voyage.beam.on = 0; } });
  const perSec = (hp - state.lighthouse.hp) / 2;
  assert.ok(Math.abs(perSec - VOYAGE.latchCap * voyHurt(state)) < 0.1, `초당 ${perSec.toFixed(2)}`);
  assert.equal(state.stats.beaconBy.gnaw > 0, true);
});

// ───────── 다올의 실 ─────────
test('다올이 거북 둘레를 한 바퀴 돌아 실을 닫으면 등대를 감싸고, 등딱지에 붙은 떼가 모두 타 버린다', () => {
  const state = quietSea({ character: 'weaver' });
  moor(state, 166, 0);
  const list = [];
  for (let i = 0; i < 4; i++) list.push(...voySchool(state, { n: 12, a: -Math.PI / 2 + (i - 1.5) * 0.5, out: -330 }));
  for (const fish of list) Object.assign(fish, { orbit: 0, aim: 'home' });
  const dim = s => { s.voyage.beam.on = 0; };
  sail(state, 5, STILL, { god: true, each: dim });
  const stuck = state.enemies.filter(foe => foe.grip !== undefined).length;
  assert.ok(stuck > 14, `${stuck}마리가 붙어 있다`);
  state.thread.points.length = 0; // 한 바퀴만 본다
  state.thread.points.push({ x: state.player.x, y: state.player.y, d: 0, t: state.t });
  const round = s => { const a = Math.atan2((s.player.y - home.y) / 142, (s.player.x - home.x) / 166) + 0.5; const x = home.x + Math.cos(a) * 166 - s.player.x; const y = home.y + Math.sin(a) * 142 - s.player.y; const d = Math.hypot(x, y) || 1; return { x: x / d, y: y / d }; };
  const loops = state.stats.exp.loops;
  sail(state, 6, round, { god: true, each: dim });
  assert.ok(state.stats.exp.loops > loops, '실이 닫혔다');
  assert.equal(state.enemies.filter(foe => !foe.dead && foe.grip !== undefined).length, 0, '붙은 떼가 없다');
});

test('다올의 실은 바다에서 더 오래 남고 굵으며, 보스의 몸 곁을 지나가면 보스를 태운다', () => {
  const land = startNight({ seed: 5, night: 'orchard', firstNight: false, experiment: 'weaver', draft: {} });
  const sea = seaNight({ seed: 5, character: 'weaver' });
  assert.ok(threadLife(sea) > threadLife(land) * 1.4, `${threadLife(sea).toFixed(1)}초 > ${threadLife(land).toFixed(1)}초`);
  const burnt = character => {
    const state = quietSea({ character });
    const boss = voyBossSpawn(state, 'kingCrab');
    boss.timer = 1e9;
    boss.state = 'walk';
    const { hp } = boss;
    const still = s => { s.voyage.beam.on = 0; boss.x = home.x; boss.y = home.y + VOYAGE_BOSS.kingCrab.y; boss.timer = 1e9; };
    moor(state, -230, -180);
    sail(state, 2, { x: 1, y: 0 }, { god: true, each: still }); // 몸에서 40쯤 떨어져 지나간다
    return hp - boss.hp;
  };
  assert.equal(burnt(null), 0, '피오는 지나가기만 한다');
  assert.ok(burnt('weaver') > 40, `${burnt('weaver').toFixed(0)}`);
});

test('돌게는 기어올라 등대를 두드리고, 바다뱀은 감아 물고, 소라게는 들이받는다. 저마다 등대를 깎는다', () => {
  for (const [kind, cause] of [['crab', 'crab'], ['eel', 'eel'], ['hermit', 'hermit'], ['puffer', 'puffer']]) {
    const state = quietSea();
    moor(state, 0, 330);
    spawn(state, kind, 130, -90, { hp: 1e7, maxHp: 1e7, knockAt: 0 });
    const events = sail(state, 9, STILL, { god: true });
    assert.ok(state.stats.beaconBy?.[cause] > 0, `${kind}: ${JSON.stringify(state.stats.beaconBy)}`);
    if (kind === 'puffer') assert.ok(count(events, 'voyPuff') === 1 && count(events, 'voyBurst') === 1, '부풀어 오른 다음 터진다');
    else assert.ok(count(events, 'voyKnock') >= 1);
  }
});

test('복어를 멀리서 터뜨리면 둘레의 적이 다치고, 해파리는 빨간 고리가 찬 다음에만 나를 다치게 한다', () => {
  let state = quietSea();
  moor(state, 0, 300);
  const puffer = spawn(state, 'puffer', 0, -300, { hp: 1, maxHp: 1 });
  const by = spawn(state, 'hermit', 40, -300, { hp: 1e6, maxHp: 1e6, speed: 0 });
  damageEnemy(state, puffer, 99, 'bullet', 0, -1, 0);
  const events = sail(state, 0.2, STILL, { god: true });
  assert.ok(first(events, 'voyBurst')?.good && by.hp < 1e6);
  state = quietSea();
  moor(state, 170, 60);
  const { zap } = VOYAGE_FOES.jelly;
  const jelly = spawn(state, 'jelly', 200, 60, { hp: 1e6, maxHp: 1e6, ph: 0 });
  const hearts = state.player.hearts;
  let warned = 0;
  sail(state, zap.every * 1.2, STILL, { each: () => { if (jelly.warn > 0) warned += STEP; }, stop: e => e.type === 'playerHit' });
  assert.equal(state.player.hearts, hearts - 1);
  assert.ok(warned > zap.warn * 0.8, `빨간 고리가 ${warned.toFixed(2)}초 보였다`);
});

test('상어는 빨간 길을 먼저 보이고 달려든다: 비키면 맞지 않고, 길에 걸린 줄에서는 사람이 떨어진다', () => {
  const aim = goal => {
    const state = quietSea();
    moor(state, 230, 150);
    const shark = spawn(state, 'shark', 230, -120, { hp: 1e7, maxHp: 1e7 });
    state.voyage.beam.on = 0;
    Object.assign(shark, { phase: 'aim', goal, at: state.t, glare: 0, aimHp: shark.hp, aimFor: VOYAGE_FOES.shark.charge.aim, aim: Math.PI / 2, len: 400 });
    return { state, shark };
  };
  const off = { each: s => { s.voyage.beam.on = 0; } };
  let { state } = aim('me');
  let events = sail(state, 2, STILL, off);
  assert.ok(first(events, 'playerHit') && events.findIndex(e => e.type === 'voySharkDash') < events.findIndex(e => e.type === 'playerHit'));
  ({ state } = aim('me'));
  events = sail(state, 2, s => (s.player.x < home.x + 290 ? { x: 1, y: 0.2 } : STILL), off);
  assert.equal(count(events, 'playerHit'), 0, '옆으로 비켰다');
  ({ state } = aim('me'));
  rope(state, 6);
  state.trail = Array.from({ length: 60 }, (_, i) => ({ x: home.x + 230 - (60 - i) * 4, y: home.y + 150 }));
  sail(state, 0.4, STILL, { ...off, god: true });
  state.player.x += 60;
  events = sail(state, 1.6, STILL, { ...off, god: true });
  assert.ok(count(events, 'villagerDrop') + count(events, 'drop') >= 1 || state.line.length < 6, `줄 ${state.line.length}명`);
});

test('초롱아귀는 떠 있는 사람을 꾀어 삼키고, 쓰러뜨리면 모두 떠오른다', () => {
  const state = quietSea();
  moor(state, 0, 330);
  const angler = spawn(state, 'angler', 0, -300, { hp: 1e6, maxHp: 1e6, turn: Math.PI });
  voyPeople(state, home.x + 60, home.y - 230, 3, 30);
  const events = sail(state, 6, STILL, { god: true, stop: () => angler.belly === 3 });
  assert.equal(count(events, 'voySwallow'), 3);
  assert.equal(state.lost.length, 0);
  angler.hp = 1;
  damageEnemy(state, angler, 99, 'bullet', 0, -1, 0);
  const freed = first(sail(state, 0.1, STILL, { god: true }), 'voyFreed');
  assert.equal(freed?.n, 3 + VOYAGE_FOES.angler.belly);
  assert.equal(state.lost.length, freed.n);
});

test('물 밑에서 떠오르는 것은 다 올라오기 전에는 맞지도 해치지도 않는다', () => {
  const state = quietSea();
  moor(state, 0, 200);
  const list = voyRing(state, 30, { rise: 1.2 });
  assert.ok(list.length === 30 && list.every(foe => foe.airborne));
  sail(state, 1, STILL, { god: true });
  assert.ok(list.every(foe => foe.airborne && foe.hp === foe.maxHp));
  sail(state, 0.6, STILL, { god: true });
  assert.ok(list.some(foe => !foe.airborne));
});

// ───────── 바닷길 ─────────
test('바다마다 새 쪽에서 몰려온다: 물결이 1.6초 먼저 일고, 다음 쪽은 크게 돌아가 있다', () => {
  const state = seaNight({ seed: 5 });
  state.draft.start = false;
  const fronts = [];
  sail(state, 62, STILL, { god: true, each: s => { s.lighthouse.hp = s.lighthouse.maxHp; s.cards.pendingLevels = 0; if (s.phase === 'cards') chooseCard(s, s.cards.offer[0].id); }, stop: e => { if (e.type === 'voyFront') fronts.push(e); return false; } });
  assert.ok(fronts.length >= 4, `${fronts.length}번`);
  for (let i = 1; i < fronts.length; i++) assert.ok(Math.abs(wrapAngle(fronts[i].a - fronts[i - 1].a)) > 1.6, '불빛을 크게 돌려야 한다');
  assert.ok(fronts.every(front => front.dur === VOYAGE_FRY.warn));
});

test('갈림길에서는 거북이 내 배가 있는 쪽으로 간다. 고르지 않은 바다는 이번 판에 나오지 않고, 같은 바다를 두 번 지나지 않는다', () => {
  for (const side of [-1, 1]) for (const seed of [1, 2]) {
    const state = seaNight({ seed });
    state.draft.start = false;
    const { route } = state.voyage;
    const seen = [];
    const keep = s => {
      s.lighthouse.hp = s.lighthouse.maxHp;
      s.cards.pendingLevels = 0;
      s.embers.queue = [];
      if (s.phase === 'cards') chooseCard(s, s.cards.offer[0].id);
      if (route.phase === 'leg') route.t = Math.max(route.t, VOYAGE_LEGS[route.leg].dur + 5.9); // 바다는 훌쩍 지난다
      if (s.voyage.boss) s.voyage.boss.hp = Math.min(s.voyage.boss.hp, 1);
      for (const foe of s.enemies) if (foe.midboss && foe.state !== 'enter') { foe.hp = 0; foe.dead = true; }
    };
    const events = sail(state, 200, s => (s.player.x * side < (home.x + side * 180) * side ? { x: side, y: 0 } : STILL), { god: true, each: keep, stop: e => { if (e.type === 'voyLeg') seen.push(e.id); return e.type === 'dawn' || state.phase === 'dawn'; } });
    const turns = events.filter(e => e.type === 'voyTurn');
    const forks = events.filter(e => e.type === 'voyFork');
    assert.equal(turns.length, 3, `${side} · ${seed}: 갈림길 셋 (${seen.join(' ')})`);
    turns.forEach((turn, i) => {
      assert.equal(turn.side, side < 0 ? 0 : 1, '내 배가 있는 쪽');
      assert.equal(turn.id, forks[i].of[turn.side]);
      assert.ok(seen.includes(turn.id));
    });
    assert.equal(seen.length, 6);
    assert.equal(new Set(seen).size, 6, `같은 바다가 두 번 나왔다: ${seen.join(' ')}`);
    assert.equal(state.phase, 'dawn');
  }
});

test('무기 상자는 떠내려가 사라지지 않는다: 거북 곁에 머물다가 올리면 열린다', () => {
  const state = quietSea();
  moor(state, 0, 200);
  const box = makeVillager(state, home.x + 60, home.y - 300);
  Object.assign(box, { seal: 'pong', status: 'idle' });
  state.lost.push(box);
  sail(state, 25, STILL, { god: true });
  assert.ok(state.lost.includes(box));
  assert.ok(Math.abs(Math.abs(box.x - home.x) - 178) < 6 && Math.abs(box.y - home.y - 72) < 6, `(${Math.round(box.x - home.x)}, ${Math.round(box.y - home.y)})`);
  assert.ok(Math.abs(box.x - state.voyage.cam.x) < view.w, '화면 안이다');
});

test('떠내려간 사람과 적은 거두고, 화면에는 적당한 수만 남는다', () => {
  const state = quietSea();
  moor(state, 0, 200);
  voyPeople(state, home.x + 240, home.y + VOYAGE.lost.down - 800, 4);
  sail(state, 18, STILL, { god: true });
  assert.equal(state.lost.length, 0);
  assert.equal(state.voyage.swept, 4);
  spawn(state, 'jelly', 200, VOYAGE.lost.down - 60, { moored: true });
  sail(state, 2, STILL, { god: true });
  assert.equal(voyThreat(state), 0);
});

// ───────── v0.39 넓은 바다 ─────────
test('거북은 내 배를 따라 헤엄친다: 옆으로 나가면 그쪽 바다가 흘러오고, 배는 엄지를 뗀 자리에 선다', () => {
  for (const s of [-1, 1]) {
    const state = quietSea();
    moor(state, s * 500, -100);
    const at = { x: state.player.x, y: state.player.y };
    sail(state, 4, STILL, { god: true });
    assert.ok(Math.sign(state.voyage.flowX) === -s && Math.abs(state.voyage.flowX) > 60, '바다가 반대쪽으로 흐른다');
    assert.deepEqual([state.player.x, state.player.y], [at.x, at.y], '배는 밀리지 않는다');
    moor(state, 0, 200);
    sail(state, 4, STILL, { god: true });
    assert.ok(Math.abs(state.voyage.flowX) < 1, '곁에 있으면 제 길로 간다');
  }
  const ahead = quietSea();
  moor(ahead, 0, -900);
  sail(ahead, 4, STILL, { god: true });
  const behind = quietSea();
  moor(behind, 0, 640);
  sail(behind, 4, STILL, { god: true });
  assert.ok(ahead.voyage.flowY > VOYAGE.scroll * 1.5 && behind.voyage.flowY < VOYAGE.scroll * 0.5, '앞서 가면 빨라지고 처지면 늦춘다');
});

test('먼바다에는 사람이 모여 있다: 거북이 갈 길에서 멀리, 창 밖에 생기고, 막이 오를수록 많다', () => {
  const state = seaNight({ seed: 21 });
  state.draft.start = false;
  state.voyage.lightK = 0;
  const seen = new Map();
  sail(state, 200, STILL, { god: true, each: s => {
    s.lighthouse.hp = s.lighthouse.maxHp;
    moor(s, 0, 200);
    for (const mob of s.enemies) if (mob.voyBoss) { mob.hp = 0.01; damageEnemy(s, mob, 99, 'bullet', 0, 0, 0); }
    for (const v of s.lost) {
      if (!v.crowd || seen.has(v.id)) continue;
      const { cam, view: eye } = s.voyage;
      seen.set(v.id, { crowd: v.crowd, side: Math.abs(v.x - home.x), given: s.t < 2 || s.voyage.route.phase !== 'leg', out: Math.abs(v.x - cam.x) > eye.w - 20 || Math.abs(v.y - cam.y) > eye.h - 20 });
    }
  } });
  const all = [...seen.values()].filter(v => !v.given); // 떠날 때 곁에 있는 셋과 보스가 놓아준 사람은 빼고
  assert.ok(all.every(v => v.out), '눈앞에서 생기지 않는다');
  const far = new Map();
  for (const v of all) if (v.side > 340) far.set(v.crowd, (far.get(v.crowd) || 0) + 1);
  assert.ok(far.size >= 8, `먼바다의 무리 ${far.size}`);
  assert.ok([...far.values()].filter(n => n >= 4).length >= 6, '넷 넘게 모여 있다');
});

// ───────── 단계의 규칙 ─────────
test('단계의 규칙: 1 없음 · 2 큰 파도 · 3 별똥별 · 4 등대가 저절로 어두워진다(반까지만) · 5 막마다 앞 단계의 것이 차례로(v0.39)', () => {
  const run = (step, seconds, { hp = null, act = 1 } = {}) => {
    const state = quietSea({ step, t: 0.5 });
    state.voyage.beam.on = 1;
    state.act = act;
    moor(state, 0, 330);
    if (hp) state.lighthouse.hp = hp;
    return { state, events: sail(state, seconds, STILL, { god: true }) };
  };
  const tally = ({ events, state }) => [count(events, 'voyWaveGo'), count(events, 'starFall'), Math.round(state.stats.beaconBy?.dim || 0)].map(n => Math.min(1, n));
  assert.deepEqual([tally(run(1, 60)), tally(run(2, 60)), tally(run(3, 60)), tally(run(4, 60))], [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  const dim = run(4, 60);
  assert.ok(dim.state.stats.beaconBy.dim > 2 && dim.state.stats.beaconBy.dim < 5, `60초에 ${dim.state.stats.beaconBy.dim}`);
  assert.equal(run(4, 20, { hp: VOYAGE.hp * 0.5 }).state.lighthouse.hp, VOYAGE.hp * 0.5, '반 아래로는 적만 끌 수 있다');
  assert.deepEqual([1, 2, 3].map(act => tally(run(5, 60, { act }))), [[1, 0, 1], [0, 1, 1], [1, 1, 1]]);
  // 적을 빠르게 하고 불빛을 가늘게 하는 돌풍은 이제 폭풍 바다의 날씨다(어느 단계에나)
  const storm = quietSea({ step: 1, t: 0.5 });
  storm.voyage.route.leg = 'storm';
  moor(storm, 0, 330);
  assert.ok(count(sail(storm, 40, STILL, { god: true }), 'windStart') >= 1);
  const blow = on => {
    const state = quietSea({ step: 1 });
    state.voyage.route.leg = 'storm';
    moor(state, 0, 330);
    state.stepRun = { next: 1e9, wind: on ? { dx: 1, dy: 0, from: state.t - 2, until: state.t + 9, k: 1, on: true } : null, stars: [] };
    const crab = spawn(state, 'crab', 300, -40, { hp: 1e6, maxHp: 1e6 });
    const x = crab.x;
    sail(state, 1.5, STILL, { god: true });
    return { went: x - crab.x, burn: beamShape(state).burn };
  };
  const [still, gust] = [blow(false), blow(true)];
  assert.ok(gust.went > still.went * 1.25 && gust.burn < still.burn * 0.8);
});

test('처음 1분: 낮은 단계는 떠나자마자 등대가 덜 아프고, 80초에 걸쳐 제 세기가 된다', () => {
  const at = (step, t) => { const state = quietSea({ step, t }); return voyHurt(state); };
  for (const { n } of STAGE_STEPS) assert.ok(at(n, 0) <= at(n, 40) && at(n, 40) <= at(n, 80) && at(n, 80) === at(n, 300), `${n}단계`);
  assert.ok(at(1, 0) < at(1, 80) * 0.3 && at(2, 0) < at(2, 80) * 0.45);
  assert.equal(at(5, 0), at(5, 80), '5단계는 처음부터 제 세기다');
  assert.ok([2, 3, 4, 5].every(n => at(n, 0) > at(n - 1, 0)), '떠나자마자는 단계가 낮을수록 너그럽다');
});

// ───────── 보스 ─────────
function bossSea(kind, options = {}) {
  const state = quietSea(options);
  const act = VOYAGE_ROUTE.findIndex(item => item.boss === kind) + 1;
  Object.assign(state.voyage.route, { phase: 'boss', act, frontAt: 1e9, fryAt: 1e9 });
  Object.assign(state, { act });
  moor(state, 0, 330);
  const boss = voyBossSpawn(state, kind);
  Object.assign(boss, { extraAt: 1e9, swimAt: 1e9 });
  return { state, boss };
}
const noFry = s => { s.voyage.route.fryAt = 1e9; s.voyage.route.t = 0; s.voyage.route.frontAt = 1e9; };
function startMove(state, boss, move) {
  sail(state, 3, STILL, { god: true, each: noFry });
  Object.assign(boss, { state: 'walk', timer: 0, deckAt: 0 });
  const spec = VOYAGE_BOSS[boss.kind];
  const { deck } = spec;
  boss.deckAt = deck.indexOf(move);
  sail(state, STEP, STILL, { god: true, each: noFry });
  assert.equal(boss.move, move);
}

test('보스 셋은 저마다 등대를 친다: 금빛으로 빛나는 곳을 세게 때리면 끊기고, 두면 등대가 크게 다친다', () => {
  for (const [kind, move] of [['kingCrab', 'grip'], ['kingOcto', 'wrap'], ['imugi', 'lunge']]) {
    // 두면 문다
    let { state, boss } = bossSea(kind);
    startMove(state, boss, move);
    const hp = state.lighthouse.hp;
    let events = sail(state, 9, STILL, { god: true, each: noFry, stop: () => boss.state === 'walk' });
    assert.ok(state.voyage.bites >= 1 && hp - state.lighthouse.hp > 3, `${kind}: 두면 ${(hp - state.lighthouse.hp).toFixed(1)} 깎인다`);
    assert.ok(count(events, 'voyBossBite') >= 1);
    // 때리면 끊긴다
    ({ state, boss } = bossSea(kind));
    startMove(state, boss, move);
    const parts = [...boss.part];
    if (move === 'lunge') assert.equal(parts.length, 0);
    else assert.ok(parts.length >= 1 && parts.every(part => part.bossPart === boss.id));
    if (parts.length) for (const part of parts) damageEnemy(state, part, part.hp * 2, 'bullet', 0, -1, 0);
    else boss.hp -= boss.maxHp * VOYAGE_BOSS.imugi.lunge.weak * 1.01;
    const full = state.lighthouse.hp;
    events = sail(state, 0.5, STILL, { god: true, each: noFry });
    assert.equal(count(events, 'voyBossCut'), 1, kind);
    assert.equal(boss.state, 'reel');
    assert.equal(state.lighthouse.hp, full, `${kind}: 등대가 멀쩡하다`);
    assert.equal(boss.part.length, 0);
    // 등대를 터뜨려도 떨어져 나간다
    ({ state, boss } = bossSea(kind));
    startMove(state, boss, move);
    moor(state, 0, 118);
    rope(state, 3);
    state.lighthouse.charge = 1;
    events = sail(state, 1.8, STILL, { god: true, each: s => { noFry(s); s.player.inv = 1; }, stop: e => e.type === 'voyBossCut' });
    assert.equal(count(events, 'voyBossCut'), 1, `${kind}: 폭발에 떨어졌다`);
  }
});

test('보스가 등대를 붙들면 할 일이 한 줄로 뜬다', () => {
  for (const [kind, move, text] of [['kingCrab', 'grip', '집게'], ['kingOcto', 'wrap', '다리']]) {
    const { state, boss } = bossSea(kind);
    assert.equal(objectiveFor(state), null, '붙들기 전에는 말이 없다');
    startMove(state, boss, move);
    sail(state, 4, STILL, { god: true, each: noFry, stop: () => boss.state === 'grip' || boss.state === 'hug' });
    const line = objectiveFor(state);
    assert.ok(line && line.text.includes(text) && line.text.endsWith('!'), JSON.stringify(line));
  }
});

test('나를 치는 보스의 공격에는 모두 빨간 예고가 먼저 온다: 처음에는 0.75초, 반쯤 다친 뒤 이어 치는 것도 0.55초가 넘는다', () => {
  for (const kind of Object.keys(VOYAGE_BOSS)) for (const [left, least] of [[1, 0.75], [0.4, 0.55]]) {
    const { state, boss } = bossSea(kind, { seed: 3 });
    const early = [];
    const seen = new Set();
    sail(state, 90, STILL, { god: true, each: s => {
      noFry(s);
      s.lighthouse.hp = s.lighthouse.maxHp;
      s.player.inv = 1;
      boss.hp = boss.maxHp * left;
      for (const h of s.hazards) if (!seen.has(h)) { seen.add(h); early.push([h.kind, h.dur]); }
      const { moves } = s;
      if (moves) for (const item of [...moves.lanes, ...moves.cones, ...moves.rings]) if (!seen.has(item)) { seen.add(item); early.push([item.kind, item.go - s.t]); }
    } });
    assert.ok(early.length > 12, `${kind}: 공격 ${early.length}번`);
    for (const [what, warn] of early) assert.ok(warn > least, `${kind} ${what}: 예고 ${warn.toFixed(2)}초`);
  }
});

test('보스는 순식간에 녹지 않고, 오래 끌면 화가 난다. 반쯤 다치면 공격이 바뀐다', () => {
  const { state, boss } = bossSea('kingCrab');
  sail(state, 3, STILL, { god: true, each: noFry });
  const hp = boss.hp;
  sail(state, 1, STILL, { god: true, each: s => { noFry(s); damageEnemy(s, boss, boss.maxHp * 0.02, 'bullet', 0, -1, 0); } }); // 1초에 최대 체력의 1.2배
  const share = (hp - boss.hp) / boss.maxHp;
  assert.ok(share < 0.3, `1초에 ${(share * 100).toFixed(0)}%가 깎였다`);
  boss.hp = boss.maxHp * 0.49;
  assert.equal(count(sail(state, 0.2, STILL, { god: true, each: noFry }), 'midbossPhase2'), 1);
  state.director.actBossRef = boss;
  state.actBoss.enrageAt = state.t + 0.1;
  assert.equal(count(sail(state, 0.4, STILL, { god: true, each: noFry }), 'bossEnrage'), 1);
  assert.ok(boss.enraged && hudSnapshot(state).actBoss.enraged);
});

test('막 보스를 쓰러뜨리면 사람들이 떠오르고 다음 막으로 간다. 이무기를 쓰러뜨리면 배가 거북 곁에 와서 서고 새벽이 온다', () => {
  let { state, boss } = bossSea('kingCrab');
  sail(state, 3, STILL, { god: true, each: noFry });
  Object.assign(boss, { hp: 0, dead: true });
  const events = sail(state, 1.2, STILL, { god: true, each: noFry });
  assert.equal(count(events, 'voyBossDown'), 1);
  assert.ok(state.lost.length + state.line.length >= 8);
  assert.equal(state.act, 2);
  assert.equal(state.voyage.boss, null);
  ({ state, boss } = bossSea('imugi'));
  moor(state, 220, -200);
  sail(state, 3, STILL, { god: true, each: noFry });
  Object.assign(boss, { hp: 0, dead: true });
  sail(state, 9, STILL, { god: true, each: s => { if (s.phase === 'playing') s.lighthouse.hp = Math.max(1, s.lighthouse.hp); }, stop: () => state.phase === 'dawn' });
  assert.equal(state.phase, 'dawn');
  sail(state, 2.6);
  const { berth } = VOYAGE;
  assert.ok(Math.hypot(state.player.x - home.x - berth.x, state.player.y - home.y - berth.y) < 14, `(${Math.round(state.player.x - home.x)}, ${Math.round(state.player.y - home.y)})`);
  skipDawn(state);
  sail(state, 0.2);
  const sum = runSummary(state);
  assert.equal(sum.result, 'dawn');
  assert.equal(sum.voyage.ship, '돌거북');
  assert.ok(sum.stats || sum.voyage.cells >= 1);
});

// ───────── 지는 길 ─────────
test('등대가 꺼지거나 하트가 다하면 판이 끝난다', () => {
  let state = quietSea();
  damageLighthouse(state, 999, 'shark');
  assert.equal(state.phase, 'fallen');
  sail(state, 3);
  assert.deepEqual([runSummary(state).result, runSummary(state).deathCause], ['fallen', 'lighthouse']);
  state = quietSea();
  moor(state, 200, 60);
  state.player.hearts = 1;
  spawn(state, 'hermit', 200, 60, { speed: 0, tough: 99 });
  sail(state, 0.5);
  assert.equal(state.phase, 'fallen');
  assert.equal(state.lighthouse.hp, VOYAGE.hp);
});

// ───────── 한 판 ─────────
test('같은 씨앗 · 같은 엄지면 같은 판이다', () => {
  const play = () => {
    const state = seaNight({ seed: 11, step: 3 });
    const bot = createBot(STRATEGIES.sixback);
    sail(state, 60, s => bot.input(s), { god: true, each: s => { s.player.fireCd = 0; } });
    return JSON.stringify([state.player.x, state.player.y, state.lighthouse.hp, state.enemies.length, state.stats.kills, state.stats.banked, state.voyage.log]);
  };
  assert.equal(play(), play());
});

test('세 사람 모두 봇이 1막의 두 바다를 건너 무쇠집게까지 만난다', () => {
  for (const character of CHARS) {
    const state = seaNight({ seed: 21, character });
    const bot = createBot(STRATEGIES.sixback);
    const legs = [];
    const events = [];
    for (let i = 0; i < 260 * 60 && state.act === 1 && !['fallen', 'ended'].includes(state.phase); i++) {
      state.player.hearts = state.player.maxHearts;
      state.lighthouse.hp = Math.max(state.lighthouse.hp, 20);
      const pick = bot.chooseCard ? null : state.cards.offer;
      if (state.phase === 'cards') chooseCard(state, bot.pick ? bot.pick(state) : (pick || state.cards.offer)[0].id);
      stepNight(state, STEP, bot.input(state));
      for (const event of drainEvents(state)) { events.push(event); if (event.type === 'voyLeg') legs.push(event.id); }
    }
    const who = character || 'pio';
    assert.equal(legs.length, 2, `${who}: ${legs.join(' ')}`);
    assert.equal(state.act, 2, `${who}: ${Math.round(state.t)}초, 무쇠집게를 쓰러뜨렸다`);
    assert.ok(state.stats.banked >= 14 && state.voyage.stage >= 1 && Object.keys(state.voyage.parts).length >= 1, `${who}: ${state.stats.banked}명을 올렸다`);
    assert.ok(count(events, 'bankResult') >= 3);
  }
});
