// v0.37 과수원의 떼(오너 테스트 #13 "같은게임같은행위 반복하는거같아서", "진화해도 멋도맛도없고"). 설계 docs/design/afterlight-v037-finish.md
//   잡는 만큼 다시 온다 · 모양을 지어 온다 · 등대로 돌아가면 불빛으로 몰려든다 · 빛 벌이는 그대로다 · 막마다 빛깔이 다르다
import test from 'node:test';
import assert from 'node:assert/strict';
import { drainEvents, startNight, stepNight, STEP } from '../../src/core/sim.js';
import { GOLD, TIMELINE } from '../../src/core/config.js';
import { killEnemy } from '../../src/core/damage.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { goldThresholds, makeVillager } from '../../src/core/run.js';
import { startSwarmScene } from '../../src/core/swarm.js';
import { SWARM, SWARM_SCENES, swarmAt, swarmBig, swarmCounts, swarmPath, swarmPerLight } from '../../src/core/swarmRule.js';

const orchard = (options = {}) => {
  const state = startNight({ seed: 7, firstNight: false, night: 'orchard', step: 1, draft: { open: null }, ...options });
  if (state.draft) state.draft.start = false;
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.phase = 'playing';
  drainEvents(state);
  return state;
};
// 무기를 쥐지 않은 채 초만큼 흘린다. 레벨이 올라 카드가 뜨면 그냥 넘긴다
function flow(state, seconds, input = { x: 0, y: 0 }) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    if (state.phase !== 'playing') state.phase = 'playing';
    state.player.fireCd = 1e9;
    state.player.inv = 1e9;
    stepNight(state, STEP, input);
    events.push(...drainEvents(state));
  }
  return events;
}
const near = state => state.enemies.filter(e => swarmCounts(e) && Math.abs(e.x - state.player.x) < SWARM.nearX && Math.abs(e.y - state.player.y) < SWARM.nearY).length;
const moths = state => state.enemies.filter(e => e.kind === 'moth' && !e.dead);
const wipe = state => { state.enemies.length = 0; };

test('떼는 무기를 주워 쓰는 과수원 판에만 있다: 옛 규칙 판에는 없고, 바다에서는 떼가 주는 빛만 같은 셈으로 센다', () => {
  assert.ok(orchard().swarm);
  assert.equal(startNight({ seed: 7, firstNight: false }).swarm, null);
  assert.deepEqual(startNight({ seed: 7, firstNight: false, night: 'shore', step: 1, draft: { open: null } }).swarm, { light: 0, sea: true }); // 바다의 떼는 voyageRoute.js가 부른다
});

test('둘레의 떼가 모자라면 채운다: 다 쓸어 버려도 몇 초 만에 다시 모인다', () => {
  const state = orchard();
  flow(state, 30);
  const floor = swarmAt(SWARM.floor, state.t);
  assert.ok(near(state) >= floor * 0.45, `30초에 ${near(state)}마리 / ${floor}`);
  for (const moth of moths(state)) killEnemy(state, moth, 'test');
  assert.equal(near(state), 0);
  flow(state, 5);
  assert.ok(near(state) >= 9, `쓸어 버리고 5초 뒤 ${near(state)}마리`);
});

test('걷는 동안 화면 밖에 처진 나방은 가는 쪽 앞에서 다시 나온다', () => {
  const state = orchard();
  flow(state, 1);
  wipe(state);
  const moth = spawnEnemy(state, 'moth', state.player.x - 900, state.player.y);
  flow(state, SWARM.late + 1, { x: 1, y: 0 });
  assert.ok(!moth.dead && Math.abs(moth.x - state.player.x) < SWARM.nearX + 120, `${Math.round(moth.x - state.player.x)} 떨어져 있다`);
});

test('떼가 늘어도 빛 벌이는 그대로다: 모아 둔 만큼만 빛 방울이 나온다', () => {
  const state = orchard();
  flow(state, 20);
  wipe(state);
  state.pickups.length = 0;
  state.swarm.light = 9;
  for (let i = 0; i < 60; i++) killEnemy(state, spawnEnemy(state, 'moth', state.player.x + 200, state.player.y + (i % 8) * 12), 'test');
  const light = state.pickups.reduce((sum, item) => sum + (item.kind === 'mote' ? item.value || 1 : 0), 0);
  assert.ok(light >= 8 && light <= 10, `빛 ${light}`);
  assert.ok(swarmPerLight(state, 4) > 4, '등대가 터뜨린 적이 주는 빛도 는 만큼 나눈다');
  assert.equal(swarmPerLight({ swarm: null }, 4), 4);
});

test('대폭발의 문턱은 떼를 따라 오른다', () => {
  const state = orchard();
  assert.equal(goldThresholds(state).k, GOLD.k);
  state.t = 400;
  assert.ok(goldThresholds(state).k > GOLD.k * 2);
  assert.equal(goldThresholds(state).n, GOLD.n);
});

test('모양 열두 장면: 여섯 가지가 모두 나오고, 큰 물결과 겹치지 않는다', () => {
  assert.equal(new Set(SWARM_SCENES.map(scene => scene.kind)).size, 6);
  for (const scene of SWARM_SCENES) for (const at of TIMELINE.waves) assert.ok(Math.abs(scene.at - at) >= 14, `${scene.kind} ${scene.at}초와 물결 ${at}초`);
  for (const scene of SWARM_SCENES) {
    const state = orchard();
    flow(state, 1);
    wipe(state);
    startSwarmScene(state, scene);
    const events = flow(state, 0.2);
    const shown = events.find(event => event.type === 'swarmScene');
    assert.ok(shown && shown.kind === scene.kind && shown.count >= Math.min(12, scene.n * 0.6), `${scene.kind} ${shown && shown.count}`);
  }
});

test('줄과 소용돌이: 길을 따라 화면으로 들어와 풀려난다', () => {
  for (const kind of ['snake', 'spiral']) {
    const state = orchard();
    flow(state, 1);
    wipe(state);
    startSwarmScene(state, { at: 0, kind, n: 24 });
    let closest = Infinity;
    for (let i = 0; i < 14; i++) {
      flow(state, 1);
      for (const moth of moths(state)) closest = Math.min(closest, Math.hypot(moth.x - state.player.x, moth.y - state.player.y));
    }
    assert.ok(closest < 120, `${kind}: 가장 가까이 온 거리 ${Math.round(closest)}`);
    assert.ok(moths(state).every(moth => !moth.path || state.t < moth.path.until), `${kind}: 길이 끝난 나방은 여느 나방처럼 쫓는다`);
  }
  const moth = { x: 0, y: 0, path: { kind: 'snake', t0: 0, last: 1, until: 1, dx: 1, dy: 0, speed: 100, amp: 0, freq: 1, lag: 0 } };
  assert.equal(swarmPath({ t: 2, player: { x: 0, y: 0 } }, moth, 0.1), false);
  assert.equal(moth.path, null);
});

test('주민을 데리고 불이 찬 등대로 다가가면 벌레가 불빛으로 함께 몰려든다. 빈손이면 오지 않는다', () => {
  for (const people of [0, 6]) {
    const state = orchard();
    const { lighthouse, player } = state;
    flow(state, 1);
    wipe(state);
    lighthouse.charge = 1;
    player.x = lighthouse.x;
    player.y = lighthouse.y + 460;
    for (let i = 0; i < people; i++) {
      const villager = makeVillager(state, player.x, player.y + 20 + i * 14);
      state.line.push(villager);
    }
    const events = flow(state, 1.2, { x: 0, y: -1 });
    const home = events.filter(event => event.type === 'swarmHome');
    assert.equal(home.length, people ? 1 : 0);
    if (people) assert.ok(home[0].count >= 14, `${home[0].count}마리`);
  }
});

test('막마다 떼의 빛깔이 다르다', () => {
  const state = orchard();
  assert.equal(spawnEnemy(state, 'moth', 100, 100).tint, undefined);
  state.act = 2;
  assert.equal(spawnEnemy(state, 'moth', 100, 100).tint, 1);
  state.act = 3;
  assert.equal(spawnEnemy(state, 'moth', 100, 100).tint, 2);
});

test('큰 물결은 평소의 떼보다 크다', () => {
  assert.ok(swarmBig(orchard(), 24) >= 40);
  assert.equal(swarmBig({ swarm: null }, 24), 24);
});
