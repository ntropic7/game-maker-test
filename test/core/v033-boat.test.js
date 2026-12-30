// v0.33 떠내려온 배(core/driftBoat.js): 갯마을에만 있는 판 중 사건. v0.34에서는 2막이 시작하며 물이 들 때 함께 떠내려오고, 내 배를 옆에 붙여 사람을 옮겨 태운다
import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS, NIGHTS, SAIL, TIDE, WORLD } from '../../src/core/config.js';
import { SHORE_FERRIES, SHORE_ISLES } from '../../src/core/shoreMap.js';
import { SHORE_TURNS } from '../../src/core/shoreTable.js';
import { isleEdge, landEdge, onLand } from '../../src/core/tideField.js';
import { boatSide } from '../../src/core/driftBoat.js';
import { lineMax } from '../../src/core/run.js';
import { questFor } from '../../src/core/nightEvent.js';
import { drainEvents, hudSnapshot, startNight, stepNight } from '../../src/core/sim.js';
import { defaultProfile, planNight, planRun } from '../../src/save.js';

const DT = 1 / 60;
const still = { x: 0, y: 0 };
const { boat: SPEC } = EVENTS;
const FLOOD = TIDE.warn + TIDE.wave; // 뱃고동부터 물이 다 찰 때까지

// 왕집게를 막 잡은 조용한 갯마을(물이 빠져 있다). act2를 부르면 2막이 시작하며 물이 든다
function bell({ x = 1000, y = 1000, seed = 3, ...overrides } = {}) {
  const state = startNight({ seed, firstNight: false, night: 'shore', event: 'boat', ...overrides });
  state.director.quiet = true;
  state.director.mothCarry = -1e9;
  state.director.nextBiterAt = state.director.nextLumpAt = 1e9;
  state.player.fireCd = 1e9;
  Object.assign(state.tide, { phase: 'low', t: 20, dur: Infinity, level: 0, n: 3 });
  state.sail.on = false;
  state.t = 261;
  state.enemies.length = state.lost.length = state.line.length = 0;
  Object.assign(state.player, { x, y, vx: 0, vy: 0 });
  drainEvents(state);
  return state;
}
const act2 = state => {
  state.act = 2;
  state.actAt = state.t;
};
function run(state, seconds, input = still, seen = []) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    state.enemies.length = 0;
    state.lost = state.lost.filter(v => v.cluster === 'boat' || v.crowd); // 물에 떠내려온 다른 사람은 치운다(배에 탄 여덟만 본다)
    stepNight(state, DT, typeof input === 'function' ? input(state) : input);
    seen.push(...drainEvents(state));
  }
  return seen;
}
const steer = (state, at, near) => {
  const [dx, dy] = [at.x - state.player.x, at.y - state.player.y];
  const d = Math.hypot(dx, dy);
  return d < near ? still : { x: dx / d, y: dy / d };
};
// 내 배를 떠내려온 배 옆으로 몬다 · 등대 섬으로 돌아간다
const follow = state => (state.event.boat && state.event.boat.riders.length ? steer(state, state.event.boat, 90) : still);
const home = state => steer(state, WORLD.lighthouse, 1);

test('물길: 모퉁이마다 하나. 들어오는 길은 뭍과 둑길을 건너지 않고, 떠가는 길은 물가에서 늘 손이 닿을 만큼 떨어져 있다', () => {
  assert.equal(SHORE_FERRIES.length, 4);
  for (const ferry of SHORE_FERRIES) {
    const walk = (points, check) => points.forEach(([x, y], i) => {
      if (!i) return;
      const [px, py] = points[i - 1];
      for (let k = 0; k <= 10; k++) check(landEdge(px + ((x - px) * k) / 10, py + ((y - py) * k) / 10));
    });
    for (const lead of [ferry.head, ferry.tail]) {
      const [x, y] = lead[0];
      assert.ok(x < 0 || y < 0 || x > WORLD.width || y > WORLD.height, `${ferry.id}: 맵 밖에서 들어온다`);
      walk([...lead, lead === ferry.head ? ferry.coast[0] : ferry.coast[ferry.coast.length - 1]], d => assert.ok(d > 30, `${ferry.id} 들어오는 길 ${d.toFixed(0)}`));
    }
    walk(ferry.coast, d => assert.ok(d > 48 && d < 82, `${ferry.id} 물가까지 ${d.toFixed(0)}`));
  }
  assert.ok(SPEC.reach > 82 + 14, '물가의 마른 땅에 서면 늘 닿는다');
});

test('2막이 시작하면 뱃고동과 함께 예고되고, 물이 다 차는 순간 물가에 닿아 떠가다가, 물이 빠지면 얹힌다', () => {
  const state = bell();
  run(state, 1);
  assert.equal(state.event.stage, 'scheduled', '1막에는 오지 않는다');
  act2(state);
  const seen = run(state, 0.1);
  assert.equal(state.tide.phase, 'warn', '막이 바뀌면 물이 든다');
  const call = seen.find(e => e.type === 'eventAnnounce');
  assert.equal(call.id, 'boat');
  assert.ok(seen.some(e => e.type === 'tip' && e.speaker === 'neoul'));
  assert.equal(state.event.boat.riders.length, SPEC.villagers);
  assert.equal(state.lost.filter(v => v.cluster === 'boat').length, 0, '탄 사람은 내릴 때까지 길 잃은 사람이 아니다');
  assert.equal(state.event.markers[0].kind, 'boat');
  run(state, FLOOD - 0.3);
  assert.equal(state.event.stage, 'announce');
  assert.ok(landEdge(state.event.boat.x, state.event.boat.y) < 95, '물마루가 섬에 닿을 때 배도 다 왔다');
  run(state, 0.3);
  assert.equal(state.event.stage, 'active');
  assert.equal(state.tide.phase, 'high');
  const [x, y] = [state.event.boat.x, state.event.boat.y];
  run(state, 5);
  const gone = Math.hypot(state.event.boat.x - x, state.event.boat.y - y);
  assert.ok(gone > 60 && gone <= SPEC.cruise * 5 + 2, `5초에 ${gone.toFixed(0)}`);
  assert.ok(SPEC.cruise < SAIL.speed / 4, '천천히 떠간다: 내 배로 금방 따라잡는다');
  assert.ok(SPEC.duration < SHORE_TURNS[2][0] - FLOOD, '물이 빠지기 전에 사건이 끝난다');
  run(state, SHORE_TURNS[2][0] + TIDE.ebb - FLOOD - 4.5);
  assert.equal(state.tide.phase, 'low');
  assert.ok(state.event.boat.aground);
  const at = [state.event.boat.x, state.event.boat.y];
  run(state, 3);
  assert.deepEqual([state.event.boat.x, state.event.boat.y], at);
});

test('배를 옆에 붙인 동안만 한 명씩 건너온다. 여덟 명을 모두 데려가면 황금 상자가 한 번 나온다', () => {
  for (const [x, y] of [[1000, 1000], [600, 1000], [600, 1200], [1000, 1200]]) {
    const state = bell({ x, y });
    act2(state);
    run(state, FLOOD + 0.2);
    // 가장 먼 모퉁이의 바다로 비켜 두면 건너오지 않는다
    const { boat } = state.event;
    Object.assign(state.player, { x: boat.x > 800 ? 420 : 1180, y: boat.y > 1088 ? 640 : 1560, vx: 0, vy: 0 });
    run(state, 1.5);
    assert.ok(state.sail.on);
    assert.equal(boat.riders.length, SPEC.villagers, '멀리서는 건너오지 않는다');
    Object.assign(state.player, { x: boat.x, y: boat.y, vx: 0, vy: 0 });
    const seen = [];
    for (let i = 0; i < 60 * 14 && boat.riders.length; i++) run(state, DT, follow, seen);
    assert.equal(boat.riders.length, 0, `${x},${y}: 14초 안에 모두 옮겨 탄다`);
    const hops = seen.filter(e => e.type === 'boatHop' && e.left !== undefined);
    assert.equal(hops.length, SPEC.villagers);
    for (let i = 1; i < hops.length; i++) assert.ok(hops[i].t - hops[i - 1].t >= SPEC.hop - 0.02);
    assert.equal(seen.filter(e => e.type === 'villagerDropped').length, 0);
    assert.deepEqual(state.event.markers, [], '다 내렸으면 가리키지 않는다');
    assert.equal(questFor(state).done, 0);
    const back = run(state, 9, home);
    assert.equal(back.filter(e => e.type === 'eventWin').length, 1);
    assert.ok(state.event.success && state.pickups.some(p => p.kind === 'goldChest'));
    assert.equal(questFor(state), null, '해냈으면 사건 칸을 치운다');
  }
});

test('섬 물가에 서 있어도 배가 지나가는 동안 건너온다', () => {
  const state = bell();
  act2(state);
  run(state, FLOOD + 0.2);
  const { boat } = state.event;
  // 배에서 가장 가까운 섬의 마른 땅 한 점
  let spot = null;
  for (let i = 0; i < 60 * 25 && !spot; i++) {
    for (const isle of SHORE_ISLES) {
      const [dx, dy] = [boat.x - isle.x, boat.y - isle.y];
      const d = Math.hypot(dx, dy);
      const k = (d - isleEdge(isle, boat.x, boat.y) - 14) / d;
      if (d * (1 - k) < SPEC.reach - 6) spot = { x: isle.x + dx * k, y: isle.y + dy * k };
    }
    run(state, DT);
  }
  assert.ok(spot && onLand(spot.x, spot.y));
  Object.assign(state.player, { ...spot, vx: 0, vy: 0 });
  const seen = run(state, 1.6);
  assert.equal(state.sail.on, false, '땅을 밟고 있다');
  assert.ok(seen.filter(e => e.type === 'boatHop' && e.left !== undefined).length >= 1);
  assert.equal(seen.filter(e => e.type === 'villagerDropped').length, 0, '건너온 사람이 물에 떠내려가지 않는다');
});

test('줄이 가득 차면 건너오지 않고 한 줄로 알린다. 시간이 끝나면 남은 사람은 배에서 내린다(사라지는 사람 없음)', () => {
  const state = bell();
  act2(state);
  run(state, FLOOD + 0.2);
  while (state.line.length < lineMax(state)) state.line.push({ ...state.event.boat.riders[0], id: 9000 + state.line.length, cluster: null, crowd: false, status: 'line', x: state.player.x, y: state.player.y });
  Object.assign(state.player, { x: state.event.boat.x, y: state.event.boat.y, vx: 0, vy: 0 });
  const seen = run(state, 2);
  assert.equal(state.event.boat.riders.length, SPEC.villagers);
  assert.equal(seen.filter(e => e.type === 'tip' && e.text.includes('가득')).length, 1);
  assert.equal(boatSide(state), null);
  Object.assign(state.player, { x: 800, y: 1190 });
  const late = run(state, SPEC.duration);
  assert.equal(state.event.stage, 'done');
  assert.equal(late.find(e => e.type === 'eventEnd').success, false);
  assert.equal(state.event.boat.riders.length, 0);
  assert.equal(state.lost.filter(v => v.cluster === 'boat').length, SPEC.villagers);
  assert.equal(hudSnapshot(state).event.stage, 'done');
});

test('같은 시드는 같은 배: 온 쪽과 자리, 사람이 같다', () => {
  const at = () => {
    const state = bell({ seed: 11 });
    act2(state);
    run(state, 20, follow);
    const { x, y, dir, riders } = state.event.boat;
    return [x, y, dir, riders.map(v => v.variant), state.line.length];
  };
  assert.deepEqual(at(), at());
});

test('차례: 갯마을 첫 판은 배, 그다음은 본 지 가장 오래된 것. 과수원에는 나오지 않는다', () => {
  assert.ok(!NIGHTS.orchard.events.includes('boat'));
  assert.equal(startNight({ seed: 1, firstNight: false, night: 'orchard', event: 'boat' }).event, null);
  const seen = { market: true, grandkids: true };
  const base = { ...defaultProfile(), tutorialDone: true };
  assert.equal(planNight({ ...base, events: seen }, 'shore').event, 'boat');
  const all = { ...base, events: { ...seen, boat: true } };
  const past = (...ids) => ({ ...all, history: ids.map(event => ({ event })), lastEvent: ids[ids.length - 1] });
  assert.equal(planNight(past('market', 'grandkids', 'boat'), 'shore').event, 'market');
  assert.equal(planNight(past('boat', 'market', 'grandkids'), 'shore').event, 'boat');
  assert.equal(planNight(past('grandkids', 'boat', 'market'), 'shore').event, 'grandkids');
  assert.equal(planNight(past('boat', 'market', 'boat'), 'orchard').event, 'grandkids');
  assert.equal(planNight(past('grandkids', 'market', 'boat'), 'orchard').event, 'grandkids', '과수원은 두 가지만');
  // 갯마을이 열린 프로필의 실제 판 계획
  const plan = planRun({ ...base, events: seen, nights: { ...base.nights, orchard: { ...base.nights.orchard, runs: 4, clears: 1, steps: { 1: 1 } } }, steps: { orchard: 1 } }, 'orchard');
  assert.notEqual(plan.event, 'boat');
});
