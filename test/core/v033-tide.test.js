// v0.33 갯마을의 물때(core/tide.js · tideField.js · shoreMap.js)와 마을 몹(core/shoreMobs.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { NIGHTS, PLAYER, SHORE_LOOKS, SHORE_MOBS, STEP_MAX, TIDE, WORLD } from '../../src/core/config.js';
import { SHORE_ISLES, SHORE_LANTERNS, SHORE_ROADS, SHORE_SHELLS, SHORE_ZONES } from '../../src/core/shoreMap.js';
import { landEdge, nearestLand, onLand, tideHeight, wetAt } from '../../src/core/tideField.js';
import { damageEnemy } from '../../src/core/damage.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { shardsFor } from '../../src/core/meta.js';
import { drainEvents, hudSnapshot, runSummary, startNight, stepNight } from '../../src/core/sim.js';

const DT = 1 / 60;
const still = { x: 0, y: 0 };
// 진행자를 멈춘 조용한 판(물때만 돈다)
function quiet(overrides = {}) {
  const state = startNight({ seed: 3, firstNight: false, night: 'shore', ...overrides });
  state.director.quiet = true;
  state.director.mothCarry = -1e9;
  state.director.nextBiterAt = 1e9;
  state.director.nextLumpAt = 1e9;
  state.enemies.length = 0;
  state.player.fireCd = 1e9;
  drainEvents(state);
  return state;
}
function run(state, seconds, input = still, seen = []) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    state.enemies = state.enemies.filter(e => e.keep || state.director.quiet);
    stepNight(state, DT, typeof input === 'function' ? input(state) : input);
    seen.push(...drainEvents(state));
  }
  return seen;
}
const until = (state, phase, input, seen = []) => {
  for (let i = 0; i < 60 * 90 && state.tide.phase !== phase; i++) { stepNight(state, DT, input || still); seen.push(...drainEvents(state)); }
  return seen;
};

test('땅: 등대와 모이는 자리 넷 · 등롱은 뭍, 조개는 갯벌에 있다. 어디에서든 뛰어서 3초 안에 뭍이다', () => {
  assert.ok(onLand(WORLD.lighthouse.x, WORLD.lighthouse.y));
  assert.ok(onLand(NIGHTS.shore.playerStart.x, NIGHTS.shore.playerStart.y), '시작 자리');
  for (const zone of SHORE_ZONES.slice(0, 4)) assert.ok(onLand(zone.x, zone.y), zone.id);
  for (const zone of SHORE_ZONES.slice(4)) assert.ok(!onLand(zone.x, zone.y), `${zone.id}는 갯벌에 있다`);
  for (const post of SHORE_LANTERNS) assert.ok(onLand(post.x, post.y));
  for (const shell of SHORE_SHELLS) assert.ok(!onLand(shell.x, shell.y) && tideHeight(shell.x, shell.y) > 0, `${shell.x},${shell.y}`);
  let worst = 0;
  for (let x = 20; x <= WORLD.width - 20; x += 40) {
    for (let y = 30; y <= WORLD.height - 16; y += 40) {
      const spot = nearestLand(x, y);
      assert.ok(tideHeight(spot.x, spot.y) >= 0.98, `${x},${y} → ${spot.x},${spot.y}`);
      worst = Math.max(worst, Math.hypot(spot.x - x, spot.y - y) / PLAYER.speed);
    }
  }
  assert.ok(worst < 3, `가장 먼 곳에서 ${worst.toFixed(2)}초`);
  // 다섯 섬은 둑길로 이어져 물이 들어도 걸어 다닌다
  for (const road of SHORE_ROADS) for (let i = 1; i < road.points.length; i++) for (let k = 0; k <= 10; k++) {
    const a = road.points[i - 1];
    const b = road.points[i];
    assert.ok(landEdge(a.x + ((b.x - a.x) * k) / 10, a.y + ((b.y - a.y) * k) / 10) < 0);
  }
  assert.equal(SHORE_ISLES.length, 9);
});

test('물때: 썰물 → 예고 → 물마루 → 밀물 → 빠짐이 차례로 돈다. 과수원에는 물때가 없다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  const seen = run(state, TIDE.first + TIDE.warn + TIDE.wave + TIDE.high + TIDE.ebb + TIDE.low + 1);
  const phases = seen.filter(e => e.type === 'tidePhase').map(e => [e.phase, Math.round(e.t)]);
  assert.deepEqual(phases, [['warn', 26], ['wave', 33], ['high', 35], ['ebb', 55], ['low', 60], ['warn', 105]]);
  assert.equal(hudSnapshot(state).tide.phase, 'warn');
  const orchard = startNight({ seed: 3, firstNight: false, night: 'orchard' });
  assert.equal(orchard.tide, undefined);
  assert.equal(hudSnapshot(orchard).tide, null);
  assert.equal(runSummary(orchard).tide, undefined);
  assert.equal(wetAt(orchard, 40, 40), false);
});

test('물마루: 갯벌에 선 벌레는 쓸려 가고 빛 방울을 남긴다. 뭍에 선 벌레 · 나는 것 · 조개는 남는다. 대장은 기절한다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  until(state, 'warn');
  run(state, TIDE.warn - 0.2);
  const mud = [[60, 60], [1180, 640], [470, 1560], [1240, 1500]].map(([x, y]) => spawnEnemy(state, 'moth', x, y, { speed: 0 }));
  const land = spawnEnemy(state, 'moth', 700, 1040, { speed: 0 });
  const gull = spawnEnemy(state, 'owl', 470, 700, { speed: 0 });
  const clam = spawnEnemy(state, 'burr', 1180, 1236);
  const elite = spawnEnemy(state, 'moth', 460, 620, { speed: 0, elite: true, hp: 5000, maxHp: 5000 });
  const seen = run(state, TIDE.wave + 0.6);
  assert.ok(mud.every(m => m.dead), '갯벌 네 곳의 게');
  assert.equal(seen.filter(e => e.type === 'enemyKilled' && e.cause === 'tide').length, 4);
  assert.ok(!land.dead && !gull.dead && !clam.dead, '뭍 · 갈매기 · 조개');
  assert.ok(!elite.dead && elite.hp < 5000 * 0.9 && elite.stun > 0, `대장 ${elite.hp} ${elite.stun}`);
  assert.equal(state.stats.tide.swept, 4);
  assert.ok(state.pickups.some(p => p.kind === 'mote') || seen.some(e => e.type === 'moteGain'), '빛 방울');
});

test('물마루에 맞으면 하트 하나와 뒤에 선 사람을 놓친다. 뭍에 있으면 아무 일 없다', () => {
  const out = quiet();
  Object.assign(out.player, { x: 1180, y: 560 });
  for (const v of out.line) Object.assign(v, { x: 1190, y: 580 });
  out.trail = [{ x: 1190, y: 600 }, { x: 1180, y: 560 }];
  const hearts = out.player.hearts;
  until(out, 'wave');
  const seen = run(out, TIDE.wave + 0.1);
  assert.equal(seen.filter(e => e.type === 'tideHit').length, 1);
  assert.equal(out.player.hearts, hearts - 1, '한 번만');
  assert.ok(seen.some(e => e.type === 'villagerDropped' && e.cause === 'tide'));
  const home = quiet();
  Object.assign(home.player, { x: 800, y: 1010 });
  for (const v of home.line) Object.assign(v, { x: 800, y: 1030 });
  home.trail = [{ x: 800, y: 1060 }, { x: 800, y: 1010 }];
  const calm = until(home, 'high');
  calm.push(...run(home, TIDE.high));
  assert.equal(home.player.hearts, hearts);
  assert.equal(calm.filter(e => e.type === 'villagerDropped').length, 0);
});

test('밀물: 물속은 느리고 줄 끝 사람이 떠내려간다. 떠내려간 사람은 가까운 뭍으로 밀려온다. 물가 발목 물은 괜찮다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  until(state, 'high');
  Object.assign(state.player, { x: 1180, y: 560, vx: 0, vy: 0 });
  run(state, 0.6, { x: 0, y: -1 });
  assert.ok(Math.abs(Math.hypot(state.player.vx, state.player.vy) - PLAYER.speed * TIDE.player) < 6, `물속 걸음 ${Math.hypot(state.player.vx, state.player.vy)}`);
  Object.assign(state.player, { x: 1180, y: 560 });
  for (const v of state.line) Object.assign(v, { x: 1184, y: 590 });
  state.trail = [{ x: 1186, y: 620 }, { x: 1180, y: 560 }];
  const n = state.line.length;
  let drop = null;
  for (let i = 0; i < 60 * (TIDE.hold + 0.3) && !drop; i++) { stepNight(state, DT, still); drop = drainEvents(state).find(e => e.type === 'villagerDropped'); }
  assert.deepEqual([drop.cause, drop.count, state.line.length], ['tide', 1, n - 1], '줄 끝 한 사람만');
  Object.assign(state.player, { x: 1180, y: 380 }); // 다시 닿지 않게 비킨다
  run(state, 0.1);
  const lost = state.lost.find(v => v.adrift);
  assert.ok(lost && lost.wet, '물에 떠 있다');
  Object.assign(state.player, { x: 800, y: 1000 });
  const before = tideHeight(lost.x, lost.y);
  run(state, 4);
  assert.ok(tideHeight(lost.x, lost.y) > before, '뭍 쪽으로 밀려온다');
  // 물가 발목 물
  const spot = nearestLand(1180, 640, 0);
  const ankle = { x: spot.x + (1180 - spot.x) * 0.05, y: spot.y + (640 - spot.y) * 0.05 };
  assert.equal(wetAt(state, ankle.x, ankle.y), false);
});

test('진주조개: 물이 빠졌을 때만 열린다. 한 번 열면 다음 물때까지 닫히지 않고, 물이 빠지면 다시 입을 다문다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  const shell = state.tide.shells[0];
  const go = () => Object.assign(state.player, { x: shell.x, y: shell.y, vx: 0, vy: 0 });
  go();
  let seen = run(state, 0.1);
  assert.equal(seen.filter(e => e.type === 'shellOpen').length, 1);
  assert.ok(shell.open);
  go();
  seen = run(state, 0.3);
  assert.equal(seen.filter(e => e.type === 'shellOpen').length, 0, '빈 조개');
  Object.assign(state.player, { x: 800, y: 1000 });
  until(state, 'high');
  until(state, 'low');
  assert.equal(shell.open, false, '다시 닫혔다');
  assert.ok(state.stats.tide.shells === 1);
});

test('한 번에 많이 쓸어 보내면 진주가 남는다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  until(state, 'warn');
  run(state, TIDE.warn - 0.2);
  for (let i = 0; i < 26; i++) spawnEnemy(state, 'moth', 1090 + (i % 6) * 18, 720 + Math.floor(i / 6) * 18, { speed: 0 });
  const seen = run(state, TIDE.wave + 0.3);
  const haul = seen.find(e => e.type === 'tideHaul');
  assert.deepEqual([haul.count, haul.pearls, haul.coins], [26, 3, 3 * TIDE.pearl]);
  assert.equal(state.stats.tide.pearls, 3);
  assert.equal(state.stats.tide.best, 26);
});

test('마을 몹: 맡은 일은 과수원과 같고 모습이 다르다. 게는 옆으로 갈지자, 조개는 닫히면 단단하다, 해파리는 물에서만 산다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  Object.assign(state.player, { x: 800, y: 1000 });
  for (const [kind, look] of Object.entries(SHORE_LOOKS)) assert.equal(spawnEnemy(state, kind, 100, 100).look, look);
  assert.equal(startNight({ seed: 1, firstNight: false, night: 'orchard' }).night.looks, undefined);
  state.enemies.length = 0;
  // 게: 다가오면서 좌우로 크게 벗어난다
  const crab = spawnEnemy(state, 'moth', 800, 700, { hp: 1e9 });
  let side = 0;
  for (let i = 0; i < 60 * 3; i++) { stepNight(state, DT, still); side = Math.max(side, Math.abs(crab.x - 800)); }
  assert.ok(side > 26, `옆으로 ${side.toFixed(0)}`);
  assert.ok(crab.y > 700 + 90, '다가온다');
  state.enemies.length = 0;
  // 조개
  const clam = spawnEnemy(state, 'burr', 800, 800, { hp: 1000, maxHp: 1000 });
  damageEnemy(state, clam, 100, 'test');
  assert.equal(Math.round(1000 - clam.hp), 100 * SHORE_MOBS.clam.armor);
  clam.cooldown = 0;
  const shots = [];
  for (let i = 0; i < 60 * 2 && !shots.length; i++) { stepNight(state, DT, still); shots.push(...drainEvents(state).filter(e => e.type === 'clamFire')); }
  assert.equal(shots[0].count, SHORE_MOBS.clam.shots);
  const hp = clam.hp;
  damageEnemy(state, clam, 100, 'test');
  assert.equal(Math.round(hp - clam.hp), 100, '벌린 동안은 그대로 다친다');
  // 멀어지면 파고들어 앞쪽에서 솟는다
  clam.state = 'walk';
  Object.assign(state.player, { x: 800, y: 1200 });
  const seen = run(state, 2);
  assert.ok(seen.some(e => e.type === 'clamDig') && seen.some(e => e.type === 'clamRise'));
  assert.ok(Math.hypot(clam.x - state.player.x, clam.y - state.player.y) < 260);
  // 해파리: 물이 빠지면 마른다
  state.enemies.length = 0;
  until(state, 'high');
  const jelly = spawnEnemy(state, 'wisp', 1180, 640);
  run(state, 2);
  assert.ok(!jelly.dead && wetAt(state, jelly.x, jelly.y), '물 위에 산다');
  until(state, 'low');
  run(state, SHORE_MOBS.jelly.dry + 1);
  assert.ok(jelly.dead, '마른다');
});

test('다섯 단계 모두 갯마을 판이 열리고, 같은 씨앗은 같은 판이다', () => {
  const play = step => {
    const state = startNight({ seed: 11, firstNight: false, night: 'shore', step });
    const input = s => (s.tide.phase === 'low' ? { x: Math.cos(s.t), y: Math.sin(s.t * 0.7) } : { x: Math.sign(800 - s.player.x), y: Math.sign(1050 - s.player.y) });
    for (let i = 0; i < 60 * 70; i++) stepNight(state, DT, input(state));
    return [state.stats.kills, state.enemies.length, Math.round(state.player.x * 100), state.tide.n];
  };
  for (let step = 1; step <= STEP_MAX; step++) assert.ok(play(step)[3] >= 1, `${step}단계`);
  assert.deepEqual(play(2), play(2));
});

test('갯마을에서 주운 진주는 판이 끝날 때 엽전이 된다(과수원 판에는 그 줄이 없다)', () => {
  const run = { banked: 90, time: 600, kills: 1200, midbossKills: 2, result: 'dawn', bossDefeatedAt: 560, step: 1 };
  const land = shardsFor(run);
  const sea = shardsFor({ ...run, pearls: 25 });
  assert.equal(sea.total - land.total, 25 * TIDE.pearl);
  assert.deepEqual(sea.parts.find(part => part.id === 'pearls'), { id: 'pearls', n: 25, amount: 25 * TIDE.pearl });
  assert.ok(!land.parts.some(part => part.id === 'pearls'));
});

test('항아리: 물이 다 차면 내가 있는 섬 세 쪽에서 떠내려와 물가에 멎는다. 닿으면 깨지고, 남은 것은 다음 물마루가 가져간다', () => {
  for (const [x, y] of [[800, 1190], [752, 480], [222, 528], [1376, 372], [1372, 1690]]) {
    const state = quiet();
    Object.assign(state.player, { x, y });
    until(state, 'high');
    const { jars } = state.tide;
    assert.equal(jars.length, TIDE.jars.count, `${x},${y}`);
    for (const jar of jars) assert.ok(landEdge(jar.x, jar.y) > 50, '물 위에 나타난다');
    run(state, 6);
    for (const jar of jars) {
      assert.ok(jar.rest && landEdge(jar.x, jar.y) < 16, `${x},${y}: 물가에 멎었다 ${landEdge(jar.x, jar.y).toFixed(0)}`);
      assert.ok(Math.hypot(jar.x - x, jar.y - y) < 420, '내가 있는 섬으로 왔다');
    }
    const [jar] = jars;
    const seen = [];
    Object.assign(state.player, nearestLand(jar.x, jar.y, 6));
    run(state, 0.1, still, seen);
    const open = seen.find(e => e.type === 'jarOpen');
    assert.ok(open && TIDE.jars.drops.some(([kind]) => kind === open.drop), '마른 땅을 밟고도 닿는다');
    assert.equal(state.stats.tide.jars, 1);
    assert.equal(state.tide.jars.length, TIDE.jars.count - 1);
    Object.assign(state.player, { x, y });
    until(state, 'warn');
    until(state, 'wave');
    assert.equal(state.tide.jars.length, 0);
  }
  assert.ok(Math.abs(TIDE.jars.drops.reduce((sum, [, k]) => sum + k, 0) - 1) < 1e-9 && Math.abs(TIDE.drops.reduce((sum, [, k]) => sum + k, 0) - 1) < 1e-9);
});
