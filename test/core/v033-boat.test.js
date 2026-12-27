// v0.33 떠내려온 배(core/driftBoat.js): 갯마을에만 있는 판 중 사건
import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS, NIGHTS, TIDE, WORLD } from '../../src/core/config.js';
import { SHORE_FERRIES } from '../../src/core/shoreMap.js';
import { landEdge, nearestLand } from '../../src/core/tideField.js';
import { boatSide } from '../../src/core/driftBoat.js';
import { lineMax } from '../../src/core/run.js';
import { questFor } from '../../src/core/nightEvent.js';
import { drainEvents, hudSnapshot, startNight, stepNight } from '../../src/core/sim.js';
import { defaultProfile, planNight, planRun } from '../../src/save.js';

const DT = 1 / 60;
const still = { x: 0, y: 0 };
const { boat: SPEC } = EVENTS;

// 뱃고동이 울리기 1초 전의 조용한 갯마을(물때와 시각을 함께 민다)
function bell({ x = 1000, y = 1000, seed = 3, ...overrides } = {}) {
  const state = startNight({ seed, firstNight: false, night: 'shore', event: 'boat', ...overrides });
  state.director.quiet = true;
  state.director.mothCarry = -1e9;
  state.director.nextBiterAt = state.director.nextLumpAt = 1e9;
  state.player.fireCd = 1e9;
  Object.assign(state.tide, { phase: 'low', t: TIDE.low - 1, dur: TIDE.low, n: 3 });
  state.t = 261;
  state.enemies.length = state.lost.length = 0;
  Object.assign(state.player, { x, y });
  drainEvents(state);
  return state;
}
function run(state, seconds, input = still, seen = []) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    state.enemies.length = 0;
    stepNight(state, DT, typeof input === 'function' ? input(state) : input);
    seen.push(...drainEvents(state));
  }
  return seen;
}
// 물가의 마른 땅을 밟고 배를 따라간다
const follow = state => {
  const at = boatSide(state) || nearestLand(state.player.x, state.player.y, 20);
  const [dx, dy] = [at.x - state.player.x, at.y - state.player.y];
  const d = Math.hypot(dx, dy);
  return d < 4 ? still : { x: dx / d, y: dy / d };
};
const home = state => {
  const [dx, dy] = [WORLD.lighthouse.x - state.player.x, WORLD.lighthouse.y - state.player.y];
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d };
};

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

test('뱃고동과 함께 예고되고, 물이 다 차는 순간 물가에 닿아 떠가다가, 물이 빠지면 얹힌다', () => {
  const state = bell();
  assert.equal(state.event.stage, 'scheduled');
  const seen = run(state, 1.1);
  const call = seen.find(e => e.type === 'eventAnnounce');
  assert.equal(call.id, 'boat');
  assert.ok(seen.some(e => e.type === 'tip' && e.speaker === 'neoul'));
  assert.equal(state.event.boat.riders.length, SPEC.villagers);
  assert.equal(state.lost.filter(v => v.cluster === 'boat').length, 0, '탄 사람은 내릴 때까지 길 잃은 사람이 아니다');
  assert.equal(state.event.markers[0].kind, 'boat');
  run(state, TIDE.warn + TIDE.wave - 0.2);
  assert.equal(state.event.stage, 'announce');
  assert.ok(landEdge(state.event.boat.x, state.event.boat.y) < 95, '물마루가 섬에 닿을 때 배도 다 왔다');
  run(state, 0.3);
  assert.equal(state.event.stage, 'active');
  assert.equal(state.tide.phase, 'high');
  const [x, y] = [state.event.boat.x, state.event.boat.y];
  run(state, 5);
  const gone = Math.hypot(state.event.boat.x - x, state.event.boat.y - y);
  assert.ok(gone > 60 && gone < 200, `5초에 ${gone.toFixed(0)}: 걸어서 따라갈 수 있다`);
  run(state, TIDE.high + TIDE.ebb - 4);
  assert.ok(state.event.boat.aground);
  const at = [state.event.boat.x, state.event.boat.y];
  run(state, 3);
  assert.deepEqual([state.event.boat.x, state.event.boat.y], at);
});

test('옆에 있는 동안만 한 명씩 내려 줄에 선다. 여덟 명을 모두 데려가면 황금 상자가 한 번 나온다', () => {
  for (const [x, y] of [[1000, 1000], [600, 1000], [600, 1200], [1000, 1200]]) {
    const state = bell({ x, y });
    run(state, 1 + TIDE.warn + TIDE.wave + 0.1);
    const before = state.event.boat.riders.length;
    assert.equal(before, SPEC.villagers, '멀리서는 내리지 않는다');
    Object.assign(state.player, boatSide(state)); // 배가 닿은 물가의 마른 땅
    const seen = [];
    for (let i = 0; i < 60 * 24 && state.event.boat.riders.length; i++) run(state, DT, follow, seen);
    assert.equal(state.event.boat.riders.length, 0, `${x},${y}: 밀물 동안 모두 내릴 수 있다`);
    const hops = seen.filter(e => e.type === 'boatHop');
    assert.equal(hops.length, SPEC.villagers);
    for (let i = 1; i < hops.length; i++) assert.ok(hops[i].t - hops[i - 1].t >= SPEC.hop - 0.02);
    assert.equal(seen.filter(e => e.type === 'villagerDropped').length, 0, '마른 땅에 서 있으면 뛰어내린 사람이 물에 떠내려가지 않는다');
    assert.deepEqual(state.event.markers, [], '다 내렸으면 가리키지 않는다');
    assert.equal(questFor(state).done, 0);
    const back = run(state, 9, home);
    assert.equal(back.filter(e => e.type === 'eventWin').length, 1);
    assert.ok(state.event.success && state.pickups.some(p => p.kind === 'goldChest'));
    assert.equal(questFor(state), null, '해냈으면 사건 칸을 치운다');
  }
});

test('줄이 가득 차면 내리지 않고 한 줄로 알린다. 시간이 끝나면 남은 사람은 배에서 내린다(사라지는 사람 없음)', () => {
  const state = bell();
  run(state, 1 + TIDE.warn + TIDE.wave + 0.1);
  while (state.line.length < lineMax(state)) state.line.push({ ...state.event.boat.riders[0], id: 9000 + state.line.length, cluster: null, crowd: false, status: 'line', x: state.player.x, y: state.player.y });
  Object.assign(state.player, nearestLand(state.event.boat.x, state.event.boat.y, 14));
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
