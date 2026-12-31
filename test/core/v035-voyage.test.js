// v0.35 갯마을의 항해(voyage*.js, 설계 docs/design/afterlight-v035-voyage.md). 오너 테스트 #13 "배타는거말고 달라진거없음 … 난이도 너무쉬움 … 같은행위 반복하는거같아서".
// 여기서는 규칙만 본다: 금 간 배를 들이받는다 → 물결과 포격이 옆의 배에 금을 낸다 → 이어 부순다 → 태운 사람만큼 배가 커진다.
// 봇이 얼마나 깨는지는 도구(vbal)로 재고, 재미는 오너가 판단한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, chooseCard, drainEvents, hudSnapshot, runSummary, startNight, stepNight } from '../../src/core/sim.js';
import { NIGHTS, STAGE_STEPS } from '../../src/core/config.js';
import { SHIP_GEAR, VOYAGE, VOYAGE_BOSS, VOYAGE_CROWD, VOYAGE_FOES, VOYAGE_GROW, VOYAGE_LEGS, VOYAGE_LEVELS, VOYAGE_PAY, VOYAGE_ROUTE, VOYAGE_SCALE, VOYAGE_SHIPS, VOYAGE_SPARK } from '../../src/core/voyageTable.js';
import { voyPeople, voySpawn, voyUnit, voyageHud } from '../../src/core/voyage.js';
import { voyBall, voySchool, voyShipIn } from '../../src/core/voyageFoes.js';
import { voyGap } from '../../src/core/voyageHull.js';
import { vrLane } from '../../src/core/voyageRoute.js';
import { voyBossSpawn } from '../../src/core/voyageBoss.js';
import { SHIP_PARTS, emberOpenIds, gainPower } from '../../src/core/embers.js';
import { gearMult } from '../../src/core/items.js';
import { damageEnemy } from '../../src/core/damage.js';
import { levelThresholds } from '../../src/core/run.js';
import { deepScale } from '../../src/core/difficulty.js';
import { objectiveFor } from '../../src/core/objective.js';
import { STRATEGIES, createBot } from '../../src/core/bot.js';

const STILL = { x: 0, y: 0 };
const CHARS = [null, 'weaver', 'builder']; // 피오 · 다올 · 도담
const seaNight = ({ seed = 42, step = 1, character = null, ...rest } = {}) => startNight({
  seed, night: 'shore', step, difficulty: step === 5 ? 'deep' : 'normal', firstNight: false, experiment: character, embers: { open: emberOpenIds(4) }, draft: {}, ...rest,
});
// 길을 멈춘 바다: 검사할 것만 띄운다. 고른 무기도 레벨업도 없어서 뱃머리와 대포만 본다
function quietSea(options = {}) {
  const state = seaNight(options);
  Object.assign(state.voyage.route, { phase: 'calm', until: 1e9, then: null });
  Object.assign(state.embers, { queue: [] });
  state.draft.start = false;
  state.voyage.lightK = 0;
  state.player.fireCd = 1e9;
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
const at = (state, dx, dy) => [state.player.x + dx, state.player.y + dy];
// 쏘지 않는 적 하나(쪽배는 북쪽으로 달아나고, 큰 배는 옆으로 흐른다)
const dummy = (state, kind, dx, dy, extra = {}) => voySpawn(state, kind, ...at(state, dx, dy), { fireAt: 1e9, plan: 'pass', course: 0, side: 1, turn: 0, speed: 0, ...extra });
const crack = (state, foe) => damageEnemy(state, foe, 1e9, 'bullet', 0, -1, 0);
const hurts = events => events.filter(e => e.type === 'playerHit');
const near = (a, b, gap = 1e-6) => Math.abs(a - b) < gap;
// n명을 태운다: 물에 뜬 사람은 가까이 있어야 타므로 열 명씩 뱃머리 앞에 띄운다
function board(state, n) {
  const want = state.voyage.saved + n;
  const out = [];
  for (let left = n; left > 0; left -= 10) {
    voyPeople(state, state.player.x, state.player.y - 60, Math.min(10, left));
    out.push(...sail(state, 1.6, STILL, { cards: false, each: s => { s.player.inv = 1; } }));
  }
  assert.equal(state.voyage.saved, want, `${n}명이 탔다`);
  return out;
}
// 가까운 금 간 배를 따라가는 엄지
function chase(state) {
  let best = null;
  let d = Infinity;
  for (const foe of state.enemies) {
    const gap = Math.hypot(foe.x - state.player.x, foe.y - state.player.y);
    if (foe.cracked && !foe.dead && gap < d) { d = gap; best = foe; }
  }
  return best ? { x: (best.x - state.player.x) / d, y: (best.y - state.player.y) / d } : STILL;
}

test('숫자표: 막 셋의 길 · 여덟 바다 · 배 네 척 · 장비 아홉이 서로 맞는다', () => {
  assert.deepEqual(VOYAGE_ROUTE.map(act => act.boss), ['kingCrab', 'kingOcto', 'imugi']);
  assert.deepEqual(NIGHTS.shore.acts.map(act => act.boss), VOYAGE_ROUTE.map(act => act.boss));
  const legs = new Set(VOYAGE_ROUTE.flatMap(act => act.legs.flat()));
  assert.deepEqual([...legs].sort(), Object.keys(VOYAGE_LEGS).filter(id => legs.has(id)).sort());
  assert.equal(Object.keys(VOYAGE_LEGS).length, 8);
  assert.equal(VOYAGE_ROUTE.filter(act => act.legs.some(Array.isArray)).length, 3, '막마다 갈림길이 하나');
  const names = Object.values(VOYAGE_LEGS).map(leg => leg.name);
  assert.equal(new Set(names).size, names.length);
  for (const [id, leg] of Object.entries(VOYAGE_LEGS)) {
    assert.ok(leg.beats.every(([t], i) => t < leg.dur && (!i || t > leg.beats[i - 1][0])), `${id}: 장면은 때 순서대로, 구간 안에서`);
    assert.ok(leg.groups.some(([, , , from]) => from === 0), `${id}: 처음부터 부를 수 있는 배가 있다`);
    assert.ok(leg.threat.every(([, n], i) => !i || n > leg.threat[i - 1][1]), `${id}: 갈수록 많아진다`);
  }
  VOYAGE_SHIPS.forEach((ship, i) => {
    if (!i) return assert.equal(ship.need, 0);
    const before = VOYAGE_SHIPS[i - 1];
    assert.ok(ship.need > before.need && ship.bow > before.bow && ship.half > before.half && ship.guns.length > before.guns.length, ship.name);
    return assert.ok(ship.hearts >= 1);
  });
  assert.deepEqual(SHIP_PARTS.map(part => part.id).sort(), Object.keys(SHIP_GEAR).sort());
  assert.equal(new Set(SHIP_PARTS.map(part => part.name)).size, 9);
  // 뒤 단계일수록 단단하다. 단계마다 한 번에 뛰지 않는다
  VOYAGE_SCALE.forEach((row, i) => assert.ok(!i || (row.enemyHp > VOYAGE_SCALE[i - 1].enemyHp && row.enemyHp < VOYAGE_SCALE[i - 1].enemyHp * 1.45), `${i + 1}단계`));
});

test('다섯 단계 · 세 사람 모두 나룻배로 떠난다. 등대 · 줄 · 구출 목표는 없고, 30초 동안 모든 값이 멀쩡하다', () => {
  for (const { n } of STAGE_STEPS) for (const character of CHARS) {
    const state = seaNight({ step: n, character, seed: n * 7 });
    assert.ok(state.voyage, `${n}단계 ${character}`);
    assert.equal(voyageHud(state).name, '나룻배');
    const bot = createBot(STRATEGIES.balanced);
    for (let i = 0; i < 30 / STEP && state.phase !== 'ended'; i++) {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      stepNight(state, STEP, bot.input(state));
      drainEvents(state);
    }
    const hud = hudSnapshot(state);
    assert.equal(hud.mission, null);
    assert.equal(hud.beacon, null);
    assert.equal(state.line.length, 0);
    for (const value of [state.player.x, state.player.y, state.voyage.cam.x, state.voyage.cam.y, state.voyage.turn, ...state.enemies.flatMap(foe => [foe.x, foe.y, foe.hp, foe.turn ?? 0])]) assert.ok(Number.isFinite(value), `${n}단계 ${character}`);
    assert.ok(state.enemies.length < 200 && state.enemyShots.length <= VOYAGE.shotCap);
    assert.deepEqual([state.lighthouse.x, state.lighthouse.y], [state.player.x, state.player.y], '등대 자리는 배를 따라간다');
  }
});

test('창은 저절로 북쪽으로 가고, 손을 떼면 배는 화면의 그 자리에 머문다. 어디로 밀어도 화면 밖으로 나가지 않는다', () => {
  const state = quietSea();
  sail(state, 3);
  const spot = { dx: state.player.x - state.voyage.cam.x, dy: state.player.y - state.voyage.cam.y, y: state.player.y };
  sail(state, 2);
  assert.ok(spot.y - state.player.y > VOYAGE.scroll * 1.8, '가만히 있어도 북쪽으로 간다');
  assert.ok(Math.abs(state.player.y - state.voyage.cam.y - spot.dy) < 2 && Math.abs(state.player.x - state.voyage.cam.x - spot.dx) < 2, '화면의 자리는 그대로');
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, -0.7]]) {
    sail(state, 5, { x, y });
    const dx = state.player.x - state.voyage.cam.x;
    const dy = state.player.y - state.voyage.cam.y;
    assert.ok(Math.abs(dx) <= VOYAGE.room.side + 1 && dy >= -VOYAGE.room.up - 1 && dy <= VOYAGE.room.down + 1, `${x},${y}: ${Math.round(dx)} ${Math.round(dy)}`);
    assert.ok(state.player.x > 0 && state.player.x < VOYAGE.width);
  }
});

test('엄지를 밀면 0.2초 안에 제 빠르기의 8할이 난다(오너 "이동이 뻑뻑하다")', () => {
  const state = quietSea();
  sail(state, 1);
  sail(state, 0.2, { x: 1, y: 0 });
  assert.ok(state.player.vx > VOYAGE.steer.side * VOYAGE_SHIPS[0].speed * 0.8, `${Math.round(state.player.vx)}`);
  sail(state, 0.2);
  assert.ok(Math.abs(state.player.vx) < VOYAGE.steer.side * 0.25, '손을 떼면 바로 선다');
});

test('금: 배는 무기로 다 깎이지 않고 금이 간 채 남는다. 더는 쏘지 않고, 무기도 겨누지 않는다', () => {
  const state = quietSea();
  const foe = dummy(state, 'sloop', 0, -400, { fireAt: 0 });
  const events = [];
  crack(state, foe);
  events.push(...sail(state, 0.1));
  assert.ok(!foe.dead && foe.cracked && foe.hp > 0, '금이 갔다');
  assert.ok(near(foe.hp, foe.hull));
  assert.equal(count(events, 'voyCrack'), 1);
  assert.equal(foe.airborne, true, '무기가 겨누지 않는다');
  damageEnemy(state, foe, 1e9, 'bullet', 0, -1, 0);
  assert.ok(near(foe.hp, foe.hull), '더 쏘아도 그대로');
  assert.equal(count(sail(state, 4), 'voyFire'), 0, '금이 간 배는 쏘지 않는다');
});

test('충파: 금이 간 배 가까이 가면 뱃머리가 저절로 내닫아 부수고, 갇힌 사람이 배에 탄다. 다치지 않는다', () => {
  const state = quietSea();
  const foe = dummy(state, 'sloop', 0, -150);
  crack(state, foe);
  const hearts = state.player.hearts;
  const events = sail(state, 2.5);
  assert.equal(count(events, 'voyLunge'), 1);
  const [smash] = events.filter(e => e.type === 'voySmash');
  assert.ok(smash && smash.kind === 'sloop' && smash.chain === 1);
  assert.ok(events.indexOf(smash) > events.findIndex(e => e.type === 'voyLunge'), '내닫은 다음 부순다');
  assert.equal(state.voyage.saved, VOYAGE_FOES.sloop.people);
  assert.equal(state.stats.banked, state.voyage.saved, '태운 사람은 구한 사람이다');
  assert.equal(state.player.hearts, hearts);
  assert.equal(state.voyage.rams, 1);
  assert.ok(state.stats.byWeapon.ram.dmg > 0 && state.stats.byWeapon.ram.kills === 1, '무기별 피해에 충파가 들어간다');
});

test('충파: 엄지를 반대로 밀고 있으면 달려들지 않는다(원하지 않는 돌진이 없다)', () => {
  const state = quietSea();
  const foe = dummy(state, 'sloop', 0, -150);
  crack(state, foe);
  assert.equal(count(sail(state, 0.6, { x: 0, y: 1 }), 'voyLunge'), 0);
  assert.equal(count(sail(state, 1.2, STILL, { each: s => { foe.hx = foe.x = s.player.x; foe.hy = foe.y = s.player.y - 150; } }), 'voyLunge') > 0, true, '손을 떼면 달려든다');
});

test('충파는 방패다: 달려드는 동안과 막 부순 뒤에는 날아오는 포탄을 튕겨 낸다. 달려들지 않으면 맞는다', () => {
  const rain = state => { for (const dx of [-14, 0, 14]) voyBall(state, state.player.x + dx, state.player.y - 84, Math.PI / 2, 320); };
  const idle = quietSea();
  rain(idle);
  assert.equal(hurts(sail(idle, 0.8)).length, 1, '가만히 있으면 맞는다');
  assert.equal(idle.voyage.parried, 0);
  const state = quietSea();
  crack(state, dummy(state, 'sloop', 0, -190));
  let rained = false;
  const events = sail(state, 1.6, { x: 0, y: -1 }, { each: s => { if (s.voyage.lunge && !rained) { rained = true; rain(s); } } });
  assert.ok(rained && count(events, 'voySmash') === 1);
  assert.equal(hurts(events).length, 0, '부수는 순간에는 다치지 않는다');
  assert.ok(state.voyage.parried >= 1, `${state.voyage.parried}발`);
  assert.equal(count(events, 'voyShotDown'), state.voyage.parried, '튕겨 낸 자리에 불꽃이 튄다');
});

test('이어 부수기: 부순 물결과 일제 포격이 옆의 배에 금을 내서, 세 척을 이어 부순다', () => {
  const state = quietSea();
  state.voyage.stage = 1;
  const row = [-1, 0, 1].map(i => dummy(state, 'sloop', i * 96, -170 - Math.abs(i) * 20));
  row.forEach((foe, i) => { if (i !== 1) foe.hp = foe.hull + voyUnit(state) * 1.4; });
  crack(state, row[1]);
  const events = sail(state, 6, chase);
  assert.ok(events.some(e => e.type === 'voyGuns' && e.all), '일제 포격');
  assert.equal(count(events, 'voyCrack'), 3);
  assert.deepEqual(events.filter(e => e.type === 'voySmash').map(e => e.streak), [1, 2, 3]);
  assert.equal(state.voyage.bestChain, 3);
  assert.ok(row.every(foe => foe.dead));
});

test('멀쩡한 배에 부딪치면 하트 하나를 잃고 그 배도 깎인다. 부순 바로 뒤에는 다치지 않는다', () => {
  const state = quietSea();
  const { hearts } = state.player;
  const foe = dummy(state, 'galley', 0, -70);
  const events = sail(state, 0.4);
  assert.ok(count(events, 'voyBump') >= 1);
  assert.equal(state.player.hearts, hearts - 1);
  assert.equal(state.stats.deathCause ?? null, null);
  assert.ok(foe.hp < foe.maxHp);
  const calm = quietSea();
  calm.voyage.safeUntil = 1e9;
  dummy(calm, 'galley', 0, -70);
  sail(calm, 0.4);
  assert.equal(calm.player.hearts, calm.player.maxHearts);
  // 화면에 막 나타난 배에는 부딪쳐도 밀리기만 한다(보고 피할 틈이 없었다)
  const fresh = quietSea();
  const sudden = dummy(fresh, 'galley', 0, -70, { veiled: true, airborne: true });
  const soft = sail(fresh, 0.4);
  assert.ok(!sudden.veiled && count(soft, 'voyBump') >= 1);
  assert.equal(fresh.player.hearts, fresh.player.maxHearts);
});

test('작은 것은 배에 깔리고, 해파리처럼 쏘는 것만 아프다. 뗏목은 처음부터 부서진다', () => {
  const state = quietSea();
  const { hearts } = state.player;
  voySchool(state, { n: 9, shape: 'line', y: -60, speed: 60 }).forEach(fish => { fish.hy = fish.y = state.player.y - 130; });
  dummy(state, 'raft', 0, -150, { speed: 70 });
  const events = sail(state, 3);
  assert.ok(state.voyage.crushed >= 3, `${state.voyage.crushed}마리`);
  assert.ok(events.some(e => e.type === 'voySmash' && e.kind === 'raft' && e.soft));
  assert.equal(state.player.hearts, hearts);
  const jelly = quietSea();
  Object.assign(voySchool(jelly, { n: 1 })[0], { voy: 'jelly', look: 'jelly', sting: 'jelly', moored: true, x: jelly.player.x, y: jelly.player.y - 40, hx: jelly.player.x, hy: jelly.player.y - 40 });
  sail(jelly, 0.3);
  assert.equal(jelly.player.hearts, jelly.player.maxHearts - 1);
});

test('거북선은 금이 가지 않은 쪽배도 그대로 부순다. 큰 배에는 부딪친다', () => {
  const state = quietSea();
  state.voyage.stage = 3;
  dummy(state, 'sloop', 0, -100);
  const { hearts } = state.player;
  assert.equal(count(sail(state, 0.6), 'voySmash'), 1);
  assert.equal(state.player.hearts, hearts);
  dummy(state, 'galley', 0, -120);
  state.voyage.safeUntil = 0;
  sail(state, 0.5);
  assert.equal(state.player.hearts, hearts - 1);
});

test('화약배가 터지면 옆의 해적선에 금이 간다. 가까이 있으면 나도 다친다', () => {
  const state = quietSea();
  const powder = dummy(state, 'powder', 0, -330);
  const near = dummy(state, 'sloop', 80, -330);
  damageEnemy(state, powder, 1e9, 'bullet', 0, -1, 0);
  const events = sail(state, 0.5);
  assert.equal(count(events, 'voyBoom'), 1);
  assert.ok(near.cracked);
  assert.equal(state.player.hearts, state.player.maxHearts);
  const close = dummy(state, 'powder', 0, -80);
  damageEnemy(state, close, 1e9, 'bullet', 0, -1, 0);
  state.voyage.safeUntil = 0;
  sail(state, 0.5);
  assert.equal(state.player.hearts, state.player.maxHearts - 1);
});

test('못 부순 배는 10초 뒤 가라앉으며 사람의 절반을 물에 남긴다. 물에 뜬 사람은 가까이 가면 탄다', () => {
  const state = quietSea();
  const foe = dummy(state, 'galley', 215, -300, { turn: 1.5 });
  crack(state, foe);
  const events = sail(state, VOYAGE.sink + 0.5, { x: -1, y: 0 });
  assert.equal(count(events, 'voySunk'), 1);
  assert.equal(state.voyage.sunk, 1);
  assert.equal(state.voyage.saved, 0);
  assert.equal(state.voyage.people.length, Math.ceil(VOYAGE_FOES.galley.people / 2));
  voyPeople(state, state.player.x, state.player.y - 60, 5);
  sail(state, 2);
  assert.equal(state.voyage.saved, 5);
});

test('배가 큰다: 사람 18 · 130 · 500명에 한 단계씩. 하트가 늘고, 그때마다 장비 셋 가운데 하나를 고른다', () => {
  const state = quietSea();
  const picked = [];
  for (let stage = 1; stage < VOYAGE_SHIPS.length; stage++) {
    const ship = VOYAGE_SHIPS[stage];
    const hearts = state.player.maxHearts;
    board(state, ship.need - state.voyage.saved - 1);
    assert.equal(state.voyage.stage, stage - 1, `${ship.need - 1}명으로는 아직`);
    const grow = board(state, 1).find(e => e.type === 'voyGrow');
    assert.deepEqual([grow.stage, grow.name], [stage, ship.name]);
    assert.equal(state.player.maxHearts, hearts + ship.hearts + (picked.at(-1) === 'plates' ? SHIP_GEAR.plates.hearts : 0));
    for (let i = 0; i < 5 / STEP && state.phase !== 'cards'; i++) { stepNight(state, STEP, STILL); drainEvents(state); }
    assert.equal(state.phase, 'cards', '커진 모습을 본 다음 창이 열린다');
    assert.ok(state.t - grow.t > 1.5, `${(state.t - grow.t).toFixed(1)}초`);
    const offer = state.cards.offer.map(card => card.id.replace('ember:', ''));
    assert.equal(new Set(offer).size, 3);
    assert.ok(offer.every(id => SHIP_GEAR[id] && !picked.includes(id)), `${offer}`);
    picked.push(offer[0]);
    chooseCard(state, state.cards.offer[0].id);
    assert.equal(count(sail(state, 0.3), 'voyPart'), 1);
    assert.deepEqual(Object.keys(state.voyage.parts), picked);
  }
  assert.equal(voyageHud(state).next, null, '거북선이 끝이다');
  assert.deepEqual(hudSnapshot(state).embers.powers.map(power => power.id), picked, '화면의 목록');
});

test('공격이 곧 버티는 길: 사람을 정한 만큼 태울 때마다 하트가 하나 찬다. 뒤 단계일수록 많이 태워야 한다', () => {
  STAGE_STEPS.forEach(({ n }) => {
    const need = VOYAGE.heal[n - 1];
    const state = quietSea({ step: n });
    state.voyage.stage = 3; // 배가 크며 차는 하트와 섞이지 않게
    state.player.hearts = 1;
    board(state, need - 1);
    assert.equal(state.player.hearts, 1);
    board(state, 1);
    assert.equal(state.player.hearts, 2, `${n}단계`);
    assert.ok(n === 1 || need > VOYAGE.heal[n - 2]);
  });
});

test('장비 아홉: 저마다 제 일을 한다', () => {
  const fitted = id => {
    const state = quietSea();
    state.voyage.stage = 2;
    gainPower(state, id);
    assert.equal(count(sail(state, 0.05), 'voyPart'), 1, id);
    return state;
  };
  const cannon = fitted('cannon');
  const line = [0, 1].map(i => dummy(cannon, 'galley', 0, -250 - i * 130, { turn: 1.5 }));
  const shot = sail(cannon, 2.2);
  assert.ok(count(shot, 'voyCannon') === 1 && line.every(foe => foe.hp < foe.maxHp), '천자총통: 두 척을 꿰뚫는다');

  const rockets = fitted('rockets');
  const mark = dummy(rockets, 'galley', 120, -330, { turn: 1.5 });
  const flight = sail(rockets, 4);
  assert.equal(count(flight, 'voyRocket'), SHIP_GEAR.rockets.n);
  assert.ok(count(flight, 'voyRocketHit') >= SHIP_GEAR.rockets.n * 0.8 && mark.hp < mark.maxHp, '신기전');

  const thorns = fitted('thorns');
  const wall = dummy(thorns, 'sloop', 0, -95);
  const bump = sail(thorns, 0.4);
  assert.equal(count(bump, 'voyThorn'), 1);
  assert.equal(thorns.player.hearts, thorns.player.maxHearts);
  assert.ok(wall.dead || wall.cracked, '철갑 가시: 부딪친 배에 금이 간다');

  const dragon = fitted('dragon');
  const front = dummy(dragon, 'galley', 0, -210, { turn: 1.5 });
  const behind = dummy(dragon, 'galley', 0, 240, { turn: 1.5 });
  const burn = sail(dragon, 1.5, STILL, { each: s => { s.voyage.guns = 9; } });
  assert.ok(burn.some(e => e.type === 'voyFlame' && e.on) && front.hp < front.maxHp && behind.hp === behind.maxHp, '용머리: 앞만 탄다');

  const harpoon = fitted('harpoon');
  const far = dummy(harpoon, 'sloop', 0, -220);
  const rest = s => { s.voyage.guns = 9; };
  sail(harpoon, 0.9, STILL, { each: rest });
  const before = voyGap(harpoon, far);
  const pull = sail(harpoon, 0.85, STILL, { each: rest });
  assert.ok(count(pull, 'voyHook') === 1 && count(pull, 'voyHooked') === 1);
  assert.ok(far.cracked || far.dead, '작살: 끌려온 배에 금이 간다');
  assert.ok(far.dead || voyGap(harpoon, far) < before - 80, '끌려온다');

  const drum = fitted('drum');
  assert.equal(gearMult(drum, 'cooldown'), 1);
  crack(drum, dummy(drum, 'sloop', 0, -150));
  const beat = sail(drum, 1, STILL, { stop: e => e.type === 'voyDrum' });
  assert.equal(count(beat, 'voyDrum'), 1);
  assert.ok(gearMult(drum, 'cooldown') < 0.9, '전투북: 무기가 빨라진다');
  sail(drum, SHIP_GEAR.drum.time + 0.5);
  assert.equal(gearMult(drum, 'cooldown'), 1, '4초 뒤에는 제 빠르기');

  const bombs = fitted('bombs');
  crack(bombs, dummy(bombs, 'sloop', 0, -150));
  assert.equal(count(sail(bombs, 2.5), 'voyBombHit'), SHIP_GEAR.bombs.n, '비격진천뢰');

  const plain = quietSea();
  const plates = fitted('plates');
  assert.equal(plates.player.maxHearts, plain.player.maxHearts + SHIP_GEAR.plates.hearts);
  voyBall(plates, plates.player.x, plates.player.y - 200, Math.PI / 2, 200);
  const guard = sail(plates, 1.5);
  assert.equal(count(guard, 'voyBlock'), 1);
  assert.equal(plates.player.hearts, plates.player.maxHearts, '방패판: 포탄을 막는다');

  const sails = fitted('sails');
  sail(sails, 0.6, { x: 0.5, y: 0 });
  sail(plain, 0.05);
  plain.voyage.stage = 2;
  sail(plain, 0.6, { x: 0.5, y: 0 });
  assert.ok(sails.player.vx > plain.player.vx * 1.15, '쌍돛');
});

// 길을 따라간다. 구간은 시계를 끝으로 돌려 빨리 넘기고, 보스는 체력을 끝까지 깎는다. side = 갈림길에서 미는 쪽
function voyageThrough(state, side = -1) {
  const seen = { legs: [], forks: [], turns: [], bosses: [], events: [] };
  const { voyage } = state;
  const pick = createBot(STRATEGIES.balanced);
  for (let i = 0; i < 240 / STEP && state.phase !== 'dawn' && state.phase !== 'ended'; i++) {
    state.player.hearts = state.player.maxHearts;
    state.player.inv = 1;
    const { route } = voyage;
    if (route.phase === 'leg' && route.t > 1 && route.t < VOYAGE_LEGS[route.leg].dur) { route.t = VOYAGE_LEGS[route.leg].dur + 7; route.beat = 99; }
    if (route.phase === 'boss' && voyage.boss && voyage.boss.state === 'walk' && !voyage.boss.cracked) voyage.boss.hp = voyage.boss.hull;
    if (state.phase === 'cards') chooseCard(state, pick.pickCard(state));
    stepNight(state, STEP, route.phase === 'fork' ? { x: side, y: 0 } : STILL);
    for (const e of drainEvents(state)) {
      seen.events.push(e);
      if (e.type === 'voyLeg') seen.legs.push(e.id);
      if (e.type === 'voyFork') seen.forks.push([...e.of]);
      if (e.type === 'voyTurn') seen.turns.push(e.id);
      if (e.type === 'midbossSpawn') seen.bosses.push(e.kind);
    }
  }
  return seen;
}

test('뱃길: 막마다 바다 둘과 보스 하나. 갈림길은 셋이고, 민 쪽의 바다로 간다. 한 번 지난 바다는 다시 나오지 않는다', () => {
  for (const [seed, side] of [[3, -1], [4, 1], [5, -1], [6, 1]]) {
    const state = seaNight({ seed });
    const seen = voyageThrough(state, side);
    assert.equal(state.phase, 'dawn', `시드 ${seed}: 끝까지 간다`);
    assert.deepEqual(seen.bosses, ['kingCrab', 'kingOcto', 'imugi']);
    assert.equal(seen.legs.length, 6);
    assert.equal(new Set(seen.legs).size, 6, `${seen.legs}`);
    assert.deepEqual([seen.legs[0], seen.legs[3], seen.legs[5]], ['fleet', 'whirl', 'armada']);
    assert.equal(seen.forks.length, 3);
    seen.forks.forEach((of, i) => assert.equal(seen.turns[i], of[side < 0 ? 0 : 1], '왼쪽으로 밀면 왼쪽 바다'));
    assert.deepEqual([seen.legs[1], seen.legs[2], seen.legs[4]], seen.turns);
    // 보스를 잡을 때마다 장비 창(마지막은 새벽), 배가 클 때마다 장비 창
    assert.ok(state.embers.powers.length >= 2, `${state.embers.powers}`);
    assert.equal(state.stats.midbosses.length, 3);
    assert.ok(state.stats.midbosses.every(row => row.defeatedAt > row.at), '보스마다 잡은 때가 남는다');
    const { voyage: note } = runSummary(state);
    assert.deepEqual(note.legs ?? seen.legs, seen.legs);
  }
});

test('해적선은 화면에 들어온 뒤에야 맞는다: 멀리 가는 무기도 화면 밖의 배를 부수지 못한다', () => {
  const state = quietSea();
  const { cam } = state.voyage;
  const ship = voyShipIn(state, 'sloop', 60, { fireAt: 1e9, plan: 'pass', course: Math.PI, turn: Math.PI });
  const school = voySchool(state, { n: 5 });
  assert.ok([ship, ...school].every(foe => foe.airborne), '무기가 겨누지 않는다');
  assert.ok(cam.y - ship.y > VOYAGE.open.y);
  let opened = null;
  sail(state, 8, STILL, { god: true, each: s => { if (!opened && !ship.airborne) opened = s.voyage.cam.y - ship.y; } });
  assert.ok(opened > VOYAGE.open.y - 20 && opened <= VOYAGE.open.y + 1, `창 가운데에서 ${opened?.toFixed(0)}만큼 위에서 열린다`);
});

test('해적선은 앞에서만 오지 않는다: 옆과 뒤에서도 오고, 들어오는 자리는 내 배에서 멀다', () => {
  const from = { north: 0, side: 0, south: 0 };
  for (let seed = 1; seed <= 6; seed++) {
    const state = seaNight({ seed, step: 2 });
    const known = new Set();
    sail(state, 70, s => chase(s), { god: true, each: s => {
      const { cam, route } = s.voyage;
      for (const foe of s.enemies) {
        if (known.has(foe.id) || !foe.veiled || foe.kind !== 'sloop') continue;
        known.add(foe.id);
        const where = Math.abs(foe.x - cam.x) > VOYAGE.view.w ? 'side' : foe.y > cam.y ? 'south' : 'north';
        from[where] += 1;
        assert.ok(Math.hypot(foe.x - s.player.x, foe.y - s.player.y) > 120, `${where}: 바로 곁에서 나오지 않는다`);
        assert.ok(where === 'north' || s.t > 14, `떠난 지 얼마 안 되었을 때(${route.t.toFixed(0)}초)는 앞에서만`);
      }
    } });
  }
  assert.ok(from.north > from.side && from.side > 0 && from.south > 0, JSON.stringify(from));
});

test('쪽배는 차례로 쏜다: 배가 아무리 많아도 한꺼번에 겨누는 수가 정해져 있고, 뒤 막일수록 한 번에 여러 발을 쏜다', () => {
  for (const act of [1, 2, 3]) {
    const state = quietSea({ seed: 5 + act });
    state.act = act;
    for (let i = 0; i < 12; i++) voySpawn(state, 'sloop', ...at(state, (i - 5.5) * 38, -240 - (i % 3) * 50), { side: i % 2 ? 1 : -1, fireAt: 0 });
    let most = 0;
    let before = 0;
    const salvos = [];
    sail(state, 5, STILL, { god: true, each: s => {
      most = Math.max(most, s.enemies.filter(foe => foe.aimAt && !foe.dead).length);
      s.player.inv = 1;
      before = s.enemyShots.length;
    }, stop: e => { if (e.type === 'voyFire') salvos.push(state.enemyShots.length - before); return false; } });
    assert.equal(most, VOYAGE_CROWD.gunners[act - 1], `${act}막`);
    assert.ok(salvos.length > 4 && Math.max(...salvos) >= VOYAGE_CROWD.volley[act - 1], `${act}막 한 번에 ${Math.max(...salvos)}발`);
  }
  for (const list of [VOYAGE_CROWD.gunners, VOYAGE_CROWD.volley, VOYAGE_CROWD.ships]) assert.ok(list.every((n, i) => !i || n > list[i - 1]), '막마다 거세진다');
});

test('피오의 탄환은 포탄을 맞혀 떨어뜨린다. 실이 막아 주는 다올과 하트가 많은 도담의 바다에는 없다', () => {
  for (const character of CHARS) {
    const state = quietSea({ character });
    const [x, y] = at(state, 120, -200);
    voyBall(state, x, y, Math.PI / 2, 0);
    const ball = state.enemyShots[0];
    ball.vy = 0;
    state.shots.push({ id: 9e6, x, y: y + 6, vx: 0, vy: -1, r: 5, life: 1, damage: 1, pierce: 0, hits: [], from: 'pio' });
    const events = sail(state, 0.05);
    assert.equal(state.voyage.downed, character ? 0 : 1, `${character || '피오'}`);
    assert.equal(count(events, 'voyShotDown'), character ? 0 : 1);
  }
});

test('다올의 불 장판은 겨눈 배에 올라붙어 함께 가고, 뭍보다 멀리 던진다(다올만 쪽배에 금을 내는 데 두 배가 걸렸다)', () => {
  const state = quietSea({ character: 'weaver' });
  const foe = dummy(state, 'galley', -60, -330);
  let burning = 0;
  let apart = 0;
  sail(state, 5, STILL, { god: true, each: s => {
    foe.x += 1.4;
    const field = s.tools && s.tools.casts.find(item => item.kind === 'field' && item.live);
    if (!field) return;
    burning += 1;
    apart = Math.max(apart, Math.hypot(field.x - foe.x, field.y - foe.y));
  } });
  assert.ok(burning > 60, `장판이 ${burning}틱 탔다`);
  assert.ok(apart < 12, `배에서 가장 멀어진 거리 ${apart.toFixed(1)}`);
  assert.ok(foe.hp < foe.maxHp);
  assert.ok(state.voyage.arms > quietSea().voyage.arms);
});

test('진화한 무기에 맞은 배를 부수면 그 속성이 둘레의 배로 터진다: 여섯이 저마다 다르다', () => {
  assert.deepEqual(Object.keys(VOYAGE_SPARK).sort(), ['blast', 'flame', 'frost', 'gust', 'thunder', 'venom']);
  const run = el => {
    const state = quietSea();
    const prey = dummy(state, 'sloop', 0, -120);
    const beside = [-1, 1].map(s => dummy(state, 'galley', s * 82, -150));
    sail(state, 0.05);
    crack(state, prey);
    Object.assign(prey, el ? { seaEl: el, seaBy: 'split' } : null);
    voyBall(state, ...at(state, 60, -200), Math.PI / 2, 0);
    state.enemyShots[0].vy = 0;
    const events = sail(state, 3, { x: 0, y: -1 }, { god: true, stop: e => e.type === 'voySmash' });
    assert.equal(count(events, 'voySmash'), 1, `${el}: 부쉈다`);
    const frozen = beside.filter(foe => foe.frozenUntil > state.t).length;
    const pushed = Math.abs(beside[0].pushX || 0);
    const after = sail(state, 0.6, STILL, { god: true });
    return { events: [...events, ...after].map(e => e.type), clouds: state.elems.clouds.length, frozen, pushed, balls: state.enemyShots.length, hurt: beside.reduce((sum, foe) => sum + (foe.maxHp - foe.hp) / foe.maxHp, 0) };
  };
  const plain = run(null);
  const got = Object.fromEntries(Object.keys(VOYAGE_SPARK).map(el => [el, run(el)]));
  for (const [el, r] of Object.entries(got)) assert.ok(r.hurt > plain.hurt, `${el}: 둘레의 배가 더 깎인다 (${r.hurt.toFixed(2)} > ${plain.hurt.toFixed(2)})`);
  assert.ok(got.thunder.events.includes('elChain'), '벼락이 튄다');
  assert.ok(got.frost.events.includes('elShatter') && got.frost.frozen >= 1, '둘레의 배가 언다');
  assert.ok(got.venom.clouds >= 1, '독구름이 남는다');
  assert.ok(got.gust.events.includes('elGust') && got.gust.pushed > plain.pushed && got.gust.balls < plain.balls, '돌풍이 배를 밀고 포탄을 쓸어 낸다');
  assert.ok(got.flame.events.some(type => type.startsWith('elBurst') || type === 'elFlame') || got.flame.hurt > plain.hurt, '불이 옮겨붙는다');
});

test('바다의 세기와 레벨은 제 표를 따른다: 뭍의 표가 바뀌어도 바다는 그대로다', () => {
  assert.equal(NIGHTS.shore.scale, VOYAGE_SCALE);
  assert.equal(NIGHTS.shore.grow, VOYAGE_GROW);
  const state = seaNight();
  assert.equal(levelThresholds(state), VOYAGE_LEVELS);
  assert.notEqual(levelThresholds(startNight({ seed: 1, night: 'village', step: 1, firstNight: false, draft: {} })), VOYAGE_LEVELS);
  VOYAGE_LEVELS.forEach((n, i) => assert.ok(!i || n - VOYAGE_LEVELS[i - 1] >= (i > 1 ? VOYAGE_LEVELS[i - 1] - VOYAGE_LEVELS[i - 2] : 0), `레벨 ${i + 2}: 문턱의 사이가 줄지 않는다`));
  for (const rows of Object.values(VOYAGE_GROW)) assert.ok(rows.every(([t, k], i) => !i || (t > rows[i - 1][0] && k >= rows[i - 1][1])));
});

test('떠난 지 8초 안에 첫 해적선을 들이받을 수 있다(첫 장면이 새 놀이를 보여 준다)', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const state = seaNight({ seed });
    const bot = createBot(STRATEGIES.balanced);
    let first = null;
    for (let i = 0; i < 14 / STEP && first === null; i++) {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      stepNight(state, STEP, bot.input(state));
      if (drainEvents(state).some(e => e.type === 'voySmash' && e.kind === 'sloop')) first = state.t;
    }
    assert.ok(first !== null && first < 12, `시드 ${seed}: ${first}`);
  }
});

test('암초 해협에는 언제나 지나갈 물길이 있다: 물길 가운데에서 배 반폭의 두 배 안에는 부서지지 않는 바위가 없다', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const state = seaNight({ seed });
    const { voyage } = state;
    Object.assign(voyage.route, { phase: 'calm', until: 0, then: 'reef' });
    const rocks = new Map();
    for (let i = 0; i < 60 / STEP; i++) {
      state.player.hearts = state.player.maxHearts;
      if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
      stepNight(state, STEP, STILL);
      drainEvents(state);
      for (const rock of voyage.rocks) if (rock.kind === 'rock' && !rock.breakable && !rock.fork) rocks.set(rock.id, rock);
    }
    assert.ok(rocks.size > 30, `${rocks.size}`);
    for (const rock of rocks.values()) {
      const room = Math.abs(rock.x - vrLane(state, rock.y)) - rock.r;
      assert.ok(room > VOYAGE_SHIPS[3].half * 1.6, `시드 ${seed}: ${Math.round(room)}`);
    }
  }
});

test('소용돌이는 배와 해적선을 함께 끌어당기고, 가운데에 닿은 해적선에는 금이 간다', () => {
  const state = quietSea();
  const { voyage } = state;
  voyage.rocks.push({ id: 777, kind: 'whirl', soft: true, x: state.player.x + 110, y: state.player.y - 150, r: 168, seed: 1 });
  const foe = dummy(state, 'sloop', 150, -190);
  const from = { me: state.player.x, foe: Math.hypot(foe.x - state.player.x - 110, foe.y - state.player.y + 150) };
  const events = sail(state, 4, STILL, { each: s => { const pit = voyage.rocks[0]; if (pit) pit.y += s.voyage.vy * STEP; } });
  assert.ok(count(events, 'voyWhirlIn') >= 1);
  assert.ok(state.player.x > from.me + 12, '내 배가 끌려간다');
  assert.ok(foe.cracked || foe.dead, `해적선도 끌려가 금이 간다(${Math.round(from.foe)}에서)`);
});

test('폭풍 바다의 큰 물결에는 배가 빠져나갈 빈칸이 있고, 벼락은 해적선에도 떨어진다', () => {
  const state = seaNight({ seed: 21 });
  Object.assign(state.voyage.route, { phase: 'calm', until: 0, then: 'storm' });
  const holes = [];
  let struck = 0;
  for (let i = 0; i < 62 / STEP; i++) {
    for (const e of sail(state, STEP, STILL, { god: true })) {
      if (e.type === 'hazardImpact' && e.kind === 'bolt') struck += 1;
      if (e.type !== 'voySurge') continue;
      const row = state.enemyShots.filter(shot => shot.kind === 'surge').map(shot => shot.x).sort((a, b) => a - b);
      const gaps = row.slice(1).map((x, k) => [x - row[k] - 26, (x + row[k]) / 2]).sort((a, b) => b[0] - a[0]);
      holes.push(gaps[0][0]);
      assert.ok(near(gaps[0][1], e.hole, 46), '알린 자리가 빈칸이다');
      assert.ok(Math.abs(e.hole - state.voyage.cam.x) < VOYAGE.view.w - VOYAGE_SHIPS[3].half, '빈칸은 화면 안에 있다');
      assert.ok(gaps[1][0] < VOYAGE_SHIPS[0].half * 2, '빈칸은 하나다');
    }
  }
  assert.ok(holes.length === 4 && Math.min(...holes) >= VOYAGE_SHIPS[3].half * 2 * 1.3, `물결 ${holes.length} · 빈칸 ${Math.min(...holes)}`);
  assert.ok(struck >= 12, `벼락 ${struck}`);
});

test('단계마다 바다에서 달라지는 것: 2 돌풍 · 3 별똥별 · 4 어디서나 유령선 · 5 모두와 처음부터 분노한 보스', () => {
  const look = step => {
    const state = seaNight({ seed: 5, step });
    const events = sail(state, 72, STILL, { god: true });
    return { wind: count(events, 'windStart') > 0, star: count(events, 'starHit') > 0, ghost: count(events, 'voyGhost') > 0, state };
  };
  const rows = STAGE_STEPS.map(({ n }) => look(n));
  assert.deepEqual(rows.map(row => [row.wind, row.star, row.ghost]), [[false, false, false], [true, false, false], [false, true, false], [false, false, true], [true, true, true]]);
  for (const { n } of STAGE_STEPS) {
    const state = quietSea({ step: n });
    const boss = voyBossSpawn(state, 'kingCrab');
    assert.equal(boss.maxHp, VOYAGE_BOSS.kingCrab.hp * deepScale(state, 'bossHp'));
    assert.equal(deepScale(state, 'enemyHp'), VOYAGE_SCALE[n - 1].enemyHp);
    assert.equal(state.actBoss.enrageAt === state.t, n === 5);
  }
});

function fight(kind, { step = 1, seed = 5, act = { kingCrab: 1, kingOcto: 2, imugi: 3 }[kind], stage = act } = {}) {
  const state = quietSea({ step, seed });
  state.act = act;
  Object.assign(state.voyage, { stage });
  Object.assign(state.voyage.route, { phase: 'boss', act, step: 2, t: 0 });
  const boss = voyBossSpawn(state, kind);
  drainEvents(state);
  return { state, boss };
}

test('보스의 공격은 0.7초 넘게 앞서 보이고, 가만히 서 있으면 맞는다(보기만 하는 공격이 아니다)', () => {
  for (const kind of Object.keys(VOYAGE_BOSS)) for (const step of [1, 5]) {
    const { state, boss } = fight(kind, { step });
    boss.hp = boss.maxHp = 1e12;
    const events = sail(state, 45, STILL, { god: true, each: s => { s.voyage.people.length = 0; } });
    const hurt = hurts(events).length;
    assert.ok(hurt >= 6, `${kind} ${step}단계: 45초에 ${hurt}번`);
    const warned = events.filter(e => e.type === 'moveWarn');
    assert.ok(warned.length >= 5, `${kind}: 예고 ${warned.length}`);
    for (const e of warned) assert.ok(e.dur >= 0.55, `${kind} ${step}단계 ${e.kind}: ${e.dur}`);
    for (const e of warned) if (step === 1) assert.ok(e.dur >= 0.7, `${kind} ${e.kind}: ${e.dur}`);
    // 45초면 가진 공격을 거의 모두 본다(집게 내려치기 · 먹물 · 물속으로 숨기는 제 사건으로 알린다)
    const moves = new Set([...warned.map(e => e.kind), ...events.filter(e => ['crabClaw', 'inkScreen', 'voyDive', 'imugiSpitAim'].includes(e.type)).map(e => e.type)]);
    assert.ok(moves.size >= 4, `${kind}: ${[...moves]}`);
    for (const e of events) if (e.type === 'crabClaw' || e.type === 'imugiSpitAim') assert.ok(e.dur >= 0.45, `${kind} ${e.type}: ${e.dur}`);
  }
});

test('금빛으로 빛나는 몸을 들이받으면 보스가 크게 깎인다. 안 들이받아도 이길 수 있다(조건이 아니다)', () => {
  for (const [kind, type] of [['kingCrab', 'claw'], ['kingOcto', 'arm'], ['imugi', 'imugi']]) {
    const { state, boss } = fight(kind);
    const seenPart = [];
    let before = null;
    let hit = null;
    for (let i = 0; i < 60 / STEP && !hit; i++) {
      state.player.hearts = state.player.maxHearts;
      state.voyage.guns = 9;
      // 빛나는 곳으로 곧장 간다
      const gold = boss.ramOpen > state.t ? boss : boss.part.find(part => !part.dead && part.ramOpen > state.t);
      const dx = gold ? gold.x - state.player.x : state.voyage.cam.x - state.player.x;
      const dy = gold ? gold.y - state.player.y : state.voyage.cam.y + 180 - state.player.y;
      const d = Math.hypot(dx, dy) || 1;
      before = boss.hp;
      stepNight(state, STEP, d > 8 ? { x: dx / d, y: dy / d } : STILL);
      for (const e of drainEvents(state)) {
        if (e.type === 'voyBossPart') seenPart.push(e.kind);
        if (e.type === 'voyBossRam') hit = e;
      }
    }
    assert.ok(hit, `${kind}: 들이받았다`);
    if (kind !== 'imugi') assert.ok(seenPart.includes(type));
    assert.ok(before - boss.hp > boss.maxHp * VOYAGE_BOSS[kind].ram * 0.8, `${kind}: ${Math.round(before - boss.hp)}`);
  }
});

test('체력이 다한 보스는 온몸이 부서진 채 뱃머리를 기다린다. 들이받으면 끝나고, 놓쳐도 7초 뒤 쓰러진다. 남은 공격은 모두 사라진다', () => {
  for (const kind of Object.keys(VOYAGE_BOSS)) for (const ram of [true, false]) {
    const { state, boss } = fight(kind);
    sail(state, 9, STILL, { god: true });
    boss.hp = boss.hull;
    const broke = sail(state, 0.4, { x: 0, y: 1 }, { god: true, stop: e => e.type === 'voyBossBreak' });
    assert.equal(count(broke, 'voyBossBreak'), 1);
    assert.equal(state.enemyShots.length + state.hazards.length, 0);
    for (const list of Object.values(state.moves || {})) assert.equal(list.length, 0, `${kind}: 예고가 남지 않는다`);
    assert.equal(objectiveFor(state).text, '들이받아 끝내세요!');
    const from = state.t;
    const toBoss = s => { const dx = boss.x - s.player.x; const dy = boss.y - s.player.y; const d = Math.hypot(dx, dy) || 1; return { x: dx / d, y: dy / d }; };
    const end = sail(state, 8.5, ram ? toBoss : { x: 0, y: 1 }, { god: true, stop: e => e.type === 'voyBossSmash' });
    assert.equal(count(end, 'voyBossSmash'), 1, `${kind} ${ram}`);
    assert.ok(boss.dead);
    if (ram) assert.ok(state.t - from < 4, `${kind}: ${(state.t - from).toFixed(1)}초`);
    else assert.ok(state.t - from > 6, `${kind}: ${(state.t - from).toFixed(1)}초`);
  }
});

test('보스는 한순간에 녹지 않는다: 1초에 제 몫보다 많이 들어오는 피해는 크게 줄어든다', () => {
  for (const kind of Object.keys(VOYAGE_BOSS)) {
    const { state, boss } = fight(kind);
    sail(state, 4, STILL, { god: true });
    const { hp } = boss;
    sail(state, 5, STILL, { god: true, each: s => { s.voyage.guns = 9; damageEnemy(s, boss, (boss.maxHp * 0.4) / 60, 'bullet', 0, -1, 0); } }); // 그대로면 2.5초에 쓰러진다
    const lost = (hp - boss.hp) / boss.maxHp;
    assert.ok(lost < 0.55, `${kind}: 5초에 ${lost.toFixed(2)}`);
    assert.ok(lost > 0.08, `${kind}: 5초에 ${lost.toFixed(2)}`);
  }
});

test('같은 시드면 같은 판이다', () => {
  const play = seed => {
    const state = seaNight({ seed, step: 3 });
    const bot = createBot(STRATEGIES.balanced);
    let hash = 0;
    for (let i = 0; i < 45 / STEP; i++) {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      stepNight(state, STEP, bot.input(state));
      for (const e of drainEvents(state)) for (const c of `${e.type}${Math.round((e.x || 0) * 8)}`) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) | 0;
    }
    return [hash, state.player.x, state.player.y, state.voyage.saved, state.stats.kills];
  };
  assert.deepEqual(play(11), play(11));
  assert.notDeepEqual(play(11), play(12));
});

test('새벽: 이무기를 부수면 축포 세 번을 쏘고 판이 끝난다. 랭크 · 엽전 · 요약이 바다의 일을 센다', () => {
  const state = seaNight({ seed: 8 });
  voyageThrough(state);
  assert.equal(state.phase, 'dawn');
  assert.equal(state.result, 'dawn');
  const events = [];
  for (let i = 0; i < 6 / STEP && state.phase !== 'ended'; i++) { stepNight(state, STEP, STILL); events.push(...drainEvents(state)); }
  assert.equal(state.phase, 'ended');
  if (state.voyage.stage) assert.equal(events.filter(e => e.type === 'voyGuns' && e.salute).length, 3);
  const summary = runSummary(state);
  assert.equal(summary.voyage.saved, state.voyage.saved);
  assert.equal(summary.voyage.rams, state.voyage.rams);
  assert.ok(summary.voyage.rams >= 3, '보스 셋을 부순 것도 충파다');
  assert.deepEqual(summary.rank.parts.map(part => part.id), ['rescue', 'dawn', 'ram', 'chain', 'safe', 'growth']);
  assert.equal(summary.mission, null);
  const row = summary.shards.parts.find(part => part.id === 'villagers');
  assert.equal(row.amount, Math.floor(summary.banked * VOYAGE_PAY));
  assert.ok(['boss', 'dawn', 'midboss'].every(id => summary.shards.parts.some(part => part.id === id)));
  assert.equal(summary.midbossKills, 3 - 1, '마지막 보스는 따로 센다');
});

test('어디까지 갔는지 요약에 남는다: 바다에서는 그 바다, 보스와 싸우다 지면 그 보스', () => {
  const state = seaNight({ seed: 5 });
  sail(state, 6, STILL, { god: true });
  assert.equal(runSummary(state).voyage.at, 'fleet');
  const { route } = state.voyage;
  Object.assign(route, { phase: 'boss' });
  voyBossSpawn(state, 'kingOcto');
  assert.equal(runSummary(state).voyage.at, 'kingOcto');
  Object.assign(route, { phase: 'fork', leg: null });
  state.voyage.boss = null;
  assert.equal(runSummary(state).voyage.at, route.taken.at(-1) || null, '갈림길에서는 방금 지난 바다');
});

test('봇이 1막을 끝까지 몬다: 들이받고, 태우고, 배를 키운다(세 사람 모두)', () => {
  for (const [i, character] of CHARS.entries()) {
    const state = seaNight({ seed: 31 + i, character });
    const bot = createBot(STRATEGIES.balanced);
    // 키운 것이 하나도 없는 판이다: 무쇠집게는 보통 30~50초, 다올이 늦게 자란 판은 80초까지 버틴다
    for (let k = 0; k < 300 / STEP && state.act < 2 && state.phase !== 'ended'; k++) {
      state.player.hearts = Math.max(state.player.hearts, 3);
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      stepNight(state, STEP, bot.input(state));
      drainEvents(state);
    }
    assert.equal(state.act, 2, `${character}: 무쇠집게를 잡는다`);
    const { voyage } = state;
    assert.ok(voyage.rams >= 25 && voyage.saved >= 60 && voyage.stage >= 1, `${character}: 충파 ${voyage.rams} · ${voyage.saved}명 · ${voyage.stage}단계`);
    assert.ok(voyage.bestChain >= 3, `${character}: ${voyage.bestChain}척 연속`);
    assert.ok(voyage.rams / (state.t / 60) > 8, `${character}: 1분에 ${(voyage.rams / (state.t / 60)).toFixed(1)}번 들이받는다`);
  }
});
