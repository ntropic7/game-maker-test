// v0.33 갯마을의 물때(core/tide.js · tideField.js · shoreMap.js)와 마을 몹(core/shoreMobs.js).
// v0.34에서 물이 들면 배를 모는 마을이 되어 새로 썼다: 판은 배에 탄 채 밀물에서 시작하고, 물은 시간표(shoreTable.js)대로 돌아선다. 배 자체는 v034-sail.test.js가 본다
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTS, NIGHTS, PLAYER, SAIL, SHORE_LOOKS, SHORE_MOBS, STEP_MAX, TIDE, WORLD } from '../../src/core/config.js';
import { SHORE_ISLES, SHORE_LANTERNS, SHORE_ROADS, SHORE_SHELLS, SHORE_ZONES } from '../../src/core/shoreMap.js';
import { SHORE_TURNS } from '../../src/core/shoreTable.js';
import { isleEdge, landEdge, onLand, tideHeight, wetAt } from '../../src/core/tideField.js';
import { crabBeat } from '../../src/core/shoreMobs.js';
import { damageEnemy } from '../../src/core/damage.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { shardsFor } from '../../src/core/meta.js';
import { drainEvents, hudSnapshot, runSummary, startNight, stepNight } from '../../src/core/sim.js';

const DT = 1 / 60;
const still = { x: 0, y: 0 };
const HOME = { x: 800, y: 1010 }; // 등대 섬 위, 등대 바로 위쪽의 마른 땅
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
    stepNight(state, DT, typeof input === 'function' ? input(state) : input);
    seen.push(...drainEvents(state));
  }
  return seen;
}
const until = (state, phase, input, seen = []) => {
  for (let i = 0; i < 60 * 90 && state.tide.phase !== phase; i++) { stepNight(state, DT, input || still); seen.push(...drainEvents(state)); }
  assert.equal(state.tide.phase, phase);
  return seen;
};
const place = (state, at) => Object.assign(state.player, { x: at.x, y: at.y, vx: 0, vy: 0 });

test('땅: 등대와 섬의 모이는 자리 · 등롱은 늘 마른 땅, 조개는 갯벌이다. 판은 배를 띄울 물 위에서 시작하고, 어디에서든 배로 2초 안에 섬이 있다', () => {
  const isle = (x, y) => Math.min(...SHORE_ISLES.map(item => isleEdge(item, x, y)));
  assert.equal(SHORE_ISLES.length, 9);
  assert.ok(onLand(WORLD.lighthouse.x, WORLD.lighthouse.y));
  const { playerStart } = NIGHTS.shore;
  assert.ok(tideHeight(playerStart.x, playerStart.y) < 0.5 && isle(playerStart.x, playerStart.y) > 100, '시작 자리는 트인 바다');
  for (const zone of SHORE_ZONES.slice(0, 4)) assert.ok(onLand(zone.x, zone.y) && onLand(zone.far.x, zone.far.y), zone.id);
  for (const zone of SHORE_ZONES.slice(4)) assert.ok(!onLand(zone.x, zone.y), `${zone.id}는 갯벌에 있다`);
  for (const post of SHORE_LANTERNS) assert.ok(onLand(post.x, post.y));
  for (const shell of SHORE_SHELLS) assert.ok(!onLand(shell.x, shell.y) && tideHeight(shell.x, shell.y) > 0, `${shell.x},${shell.y}`);
  let sea = 0;
  let all = 0;
  let worst = 0;
  for (let x = 40; x <= WORLD.width - 40; x += 40) {
    for (let y = 60; y <= WORLD.height - 30; y += 40) {
      worst = Math.max(worst, isle(x, y) / SAIL.speed);
      all += 1;
      if (tideHeight(x, y) < 1 - TIDE.shallow) sea += 1;
    }
  }
  assert.ok(worst < 2, `가장 먼 곳에서 ${worst.toFixed(2)}초`);
  assert.ok(sea / all > 0.65, `밀물의 바다는 맵의 ${Math.round((sea / all) * 100)}%`);
});

test('둑길: 썰물에는 드러나 섬과 섬을 잇고, 밀물에는 잠겨 배가 그 위로 지나간다', () => {
  for (const road of SHORE_ROADS) for (let i = 1; i < road.points.length; i++) for (let k = 0; k <= 10; k++) {
    const [a, b] = [road.points[i - 1], road.points[i]];
    const [x, y] = [a.x + ((b.x - a.x) * k) / 10, a.y + ((b.y - a.y) * k) / 10];
    assert.ok(landEdge(x, y) < 0 && tideHeight(x, y) > 0.7, `${x.toFixed(0)},${y.toFixed(0)}: 갯벌보다 높은 길`);
    if (SHORE_ISLES.every(isle => isleEdge(isle, x, y) > 24)) assert.ok(tideHeight(x, y) < 1 - 0.05, `${x.toFixed(0)},${y.toFixed(0)}: 배가 뜬다`);
  }
  // 등대 섬과 북쪽 섬 사이의 둑길을 배로 가로지른다: 내리지 않는다
  const state = quiet();
  place(state, { x: 640, y: 740 });
  const seen = run(state, 1.4, { x: 1, y: 0 });
  assert.ok(state.player.x > 860, `둑길을 넘어 ${state.player.x.toFixed(0)}까지`);
  assert.equal(seen.filter(e => e.type === 'boatHop').length, 0);
  assert.ok(state.sail.on);
});

test('물때: 막은 밀물로 시작하고 시간표대로 돌아선다(밀물 → 빠짐 → 썰물 → 예고 → 물마루). 과수원에는 물때가 없다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  assert.deepEqual([state.tide.phase, state.tide.level, state.tide.n], ['high', 1, 1]);
  const [out, back, again, home] = SHORE_TURNS[1];
  assert.ok(Math.abs(hudSnapshot(state).tide.left - out) < 0.1, '첫 물때가 언제 돌아서는지 처음부터 안다');
  const seen = run(state, 130);
  const phases = seen.filter(e => e.type === 'tidePhase').map(e => [e.phase, Math.round(e.t)]);
  const wave = at => Math.round(at + TIDE.warn);
  const high = at => Math.round(at + TIDE.warn + TIDE.wave);
  assert.deepEqual(phases, [['ebb', out], ['low', out + TIDE.ebb], ['warn', back], ['wave', wave(back)], ['high', high(back)], ['ebb', again], ['low', again + TIDE.ebb], ['warn', home]]);
  assert.equal(state.tide.n, 3, '세 번째 밀물이 온다');
  assert.equal(hudSnapshot(state).tide.phase, 'warn');
  const orchard = startNight({ seed: 3, firstNight: false, night: 'orchard' });
  assert.equal(orchard.tide, undefined);
  assert.equal(orchard.sail, undefined);
  assert.equal(hudSnapshot(orchard).tide, null);
  assert.equal(runSummary(orchard).tide, undefined);
  assert.equal(wetAt(orchard, 40, 40), false);
});

test('시간표: 막마다 밀물로 시작하고, 돌아서는 사이는 물이 드나드는 시간보다 넉넉하다. 보스 전까지 절반 넘게 배 위에 있다', () => {
  const turnFor = TIDE.warn + TIDE.wave;
  let sea = 0;
  let all = 0;
  ACTS.forEach((act, i) => {
    const turns = SHORE_TURNS[i + 1];
    const end = i === 2 ? NIGHTS.shore.timeline.bossArrive - act.at : NIGHTS.shore.beats.midbosses[i].at - act.at;
    const stops = [0, ...turns, end];
    for (let k = 1; k < stops.length; k++) {
      const span = Math.min(end, stops[k]) - stops[k - 1];
      const high = k % 2 === 1;
      // 밀물은 물이 다 찬 뒤부터 빠지기 시작할 때까지, 썰물은 바닥이 드러난 뒤부터 뱃고동까지
      const calm = span - (k === 1 ? 0 : high ? turnFor : TIDE.ebb);
      if (k < stops.length - 1) assert.ok(calm >= 15, `${i + 1}막 ${k}번째 물때 ${calm.toFixed(0)}초`);
      if (high) sea += span;
      all += span;
    }
  });
  assert.ok(sea / all > 0.55, `배 위에 있는 시간 ${Math.round((sea / all) * 100)}%`);
});

test('물마루: 갯벌에 선 벌레는 쓸려 가고 빛 방울을 남긴다. 뭍에 선 벌레 · 나는 것 · 조개는 남는다. 대장은 기절한다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  state.line.length = state.lost.length = 0; // 줄에 선 주민도 가까운 벌레를 잡는다
  until(state, 'low');
  place(state, HOME);
  until(state, 'warn');
  run(state, TIDE.warn - 0.2);
  const mud = [[450, 860], [1180, 640], [470, 1560], [1240, 1500]].map(([x, y]) => spawnEnemy(state, 'moth', x, y, { speed: 0 }));
  const land = spawnEnemy(state, 'moth', 700, 1040, { speed: 0 });
  const gull = spawnEnemy(state, 'owl', 470, 700, { speed: 0 });
  const clam = spawnEnemy(state, 'burr', 1180, 1236);
  const elite = spawnEnemy(state, 'moth', 460, 620, { speed: 0, elite: true, hp: 5000, maxHp: 5000 });
  const seen = [];
  for (let i = 0; i < 60 * TIDE.wave && elite.hp === 5000; i++) run(state, DT, still, seen);
  assert.ok(!elite.dead && elite.hp < 5000 * 0.9 && elite.stun > 1, `대장 ${elite.hp} ${elite.stun}`);
  run(state, TIDE.wave, still, seen);
  assert.ok(mud.every(m => m.dead), '갯벌 네 곳의 게');
  assert.equal(seen.filter(e => e.type === 'enemyKilled' && e.cause === 'tide').length, 4);
  assert.ok(!land.dead && !gull.dead && !clam.dead, '뭍 · 갈매기 · 조개');
  assert.equal(state.stats.tide.swept, 4);
  assert.ok(state.pickups.some(p => p.kind === 'mote') || seen.some(e => e.type === 'moteGain'), '빛 방울');
});

test('갯벌에서 물마루를 만나면 배에 올라 물마루를 탄다: 아프지 않고, 한동안 더 빠르고, 데리고 있던 사람도 함께 탄다. 섬에 서 있으면 그대로 걷는다', () => {
  const crew = (state, at) => {
    place(state, at);
    state.trail = [{ x: at.x, y: at.y + 60 }, { x: at.x, y: at.y }];
    state.line.length = 0;
    for (let i = 0; i < 4; i++) state.line.push({ id: 900 + i, x: at.x, y: at.y + 20 + i * 14, status: 'line', variant: 0, joining: false, hue: 0 });
  };
  const out = quiet();
  until(out, 'warn');
  run(out, TIDE.warn - 0.1);
  crew(out, { x: 1180, y: 560 });
  assert.equal(out.sail.on, false, '썰물에는 걷는다');
  const { hearts } = out.player;
  const seen = [];
  let top = 0;
  for (let i = 0; i < 60 * (TIDE.wave + 0.4); i++) { run(out, DT, { x: 1, y: 0 }, seen); top = Math.max(top, out.sail.v); }
  assert.equal(seen.filter(e => e.type === 'tideRide').length, 1, '한 번만');
  assert.ok(out.sail.on && out.player.hearts === hearts);
  assert.equal(seen.filter(e => e.type === 'villagerDropped').length, 0);
  assert.equal(out.line.length, 4);
  assert.ok(top > SAIL.speed * 1.02, `물마루를 타고 ${top.toFixed(0)}`);
  const home = quiet();
  until(home, 'warn');
  crew(home, HOME);
  const calm = until(home, 'high');
  calm.push(...run(home, 5));
  assert.equal(calm.filter(e => e.type === 'tideRide' || e.type === 'villagerDropped').length, 0);
  assert.ok(!home.sail.on && home.player.hearts === hearts && home.line.length === 4);
});

test('물이 들 때 뒤에 처진 사람은 물에 뜨고, 가까운 뭍으로 밀려온다(잃지 않는다). 물가의 발목 물은 괜찮다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  until(state, 'high'); // 첫 밀물
  place(state, HOME);
  run(state, 0.1);
  assert.equal(state.sail.on, false, '섬에 올랐다');
  // 줄 끝 한 사람만 깊은 물에 있다
  const tail = { id: 901, x: 1184, y: 560, status: 'line', variant: 0, joining: false, hue: 0 };
  state.line = [{ id: 900, x: 800, y: 1020, status: 'line', variant: 0, joining: false, hue: 0 }, tail];
  state.lost.length = 0;
  let drop = null;
  for (let i = 0; i < 60 * (TIDE.hold + 0.3) && !drop; i++) {
    Object.assign(tail, { x: 1184, y: 560 });
    stepNight(state, DT, still);
    drop = drainEvents(state).find(e => e.type === 'villagerDropped');
  }
  assert.deepEqual([drop && drop.cause, drop && drop.count], ['tide', 1], '줄 끝 한 사람만');
  run(state, 0.1);
  const lost = state.lost.find(v => v.adrift);
  assert.ok(lost && lost.wet, '물에 떠 있다');
  const before = tideHeight(lost.x, lost.y);
  run(state, 4);
  assert.ok(state.lost.includes(lost) && tideHeight(lost.x, lost.y) > before, '뭍 쪽으로 밀려온다');
  // 물가 발목 물: 섬 가장자리에서 한 걸음 나간 곳은 젖지 않는다
  let edge = 1088;
  while (onLand(800, edge)) edge += 2;
  assert.equal(wetAt(state, 800, edge + 8), false);
  assert.equal(wetAt(state, 800, edge + 90), true);
});

test('진주조개: 물이 빠졌을 때만 열린다. 한 번 열면 다음 물때까지 닫히지 않고, 물이 빠지면 다시 입을 다문다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  const shell = state.tide.shells[0];
  const go = () => place(state, shell);
  go();
  assert.equal(run(state, 0.1).filter(e => e.type === 'shellOpen').length, 0, '밀물에는 배로 위를 지나갈 뿐이다');
  place(state, HOME);
  until(state, 'low');
  go();
  let seen = run(state, 0.1);
  assert.equal(seen.filter(e => e.type === 'shellOpen').length, 1);
  assert.ok(shell.open);
  go();
  seen = run(state, 0.3);
  assert.equal(seen.filter(e => e.type === 'shellOpen').length, 0, '빈 조개');
  place(state, HOME);
  until(state, 'high');
  until(state, 'low');
  assert.equal(shell.open, false, '다시 닫혔다');
  assert.equal(state.stats.tide.shells, 1);
});

test('진주조개는 물이 빠지는 동안 먼저 가서 열어도 한 번만 열린다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  place(state, state.tide.shells[0]);
  const seen = until(state, 'low'); // 배가 갯벌에 얹히자마자 발밑의 조개가 열린다
  assert.equal(seen.filter(e => e.type === 'shellOpen').length, 1);
  assert.equal(run(state, 1).filter(e => e.type === 'shellOpen').length, 0);
});

test('한 번에 많이 쓸어 보내면 진주가 남는다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  until(state, 'low');
  place(state, HOME);
  until(state, 'warn');
  run(state, TIDE.warn - 0.2);
  for (let i = 0; i < 26; i++) spawnEnemy(state, 'moth', 1090 + (i % 6) * 18, 720 + Math.floor(i / 6) * 18, { speed: 0 });
  const seen = run(state, TIDE.wave + 0.3);
  const haul = seen.find(e => e.type === 'tideHaul');
  assert.deepEqual([haul.count, haul.pearls, haul.coins], [26, 3, 3 * TIDE.pearl]);
  assert.equal(state.stats.tide.pearls, 3);
  assert.equal(state.stats.tide.best, 26);
});

test('마을 몹: 맡은 일은 과수원과 같고 모습이 다르다', () => {
  const state = quiet();
  for (const [kind, look] of Object.entries(SHORE_LOOKS)) assert.equal(spawnEnemy(state, kind, 100, 100).look, look);
  assert.equal(startNight({ seed: 1, firstNight: false, night: 'orchard' }).night.looks, undefined);
});

test('돌게: 온 떼가 한 박자로 옆걸음하다 함께 멈추고 거꾸로 돈다. 그러면서 다가온다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  until(state, 'low');
  place(state, HOME);
  const crabs = [[800, 700], [560, 800], [1080, 860]].map(([x, y]) => spawnEnemy(state, 'moth', x, y, { hp: 1e9, maxHp: 1e9 }));
  // 나를 가운데 두고 어느 쪽으로 도는가(+1 시계 방향 · -1 반대 · 0 멈춤)
  const turns = [];
  let near = crabs.map(crab => Math.hypot(crab.x - HOME.x, crab.y - HOME.y));
  const first = near.slice();
  for (let i = 0; i < 60 * 4; i++) {
    const old = crabs.map(crab => ({ x: crab.x, y: crab.y }));
    stepNight(state, DT, still);
    const beat = crabBeat(state.t);
    if (beat.rest || beat.pace < SHORE_MOBS.crab.pace * 0.99) continue;
    const spin = crabs.map((crab, k) => Math.sign((old[k].x - HOME.x) * (crab.y - old[k].y) - (old[k].y - HOME.y) * (crab.x - old[k].x)));
    assert.ok(spin.every(way => way === spin[0]), `한쪽으로 함께 돈다: ${spin}`);
    if (turns[turns.length - 1] !== spin[0]) turns.push(spin[0]);
  }
  assert.ok(turns.length >= 3, `4초에 ${turns.length - 1}번 돌아선다`);
  near = crabs.map(crab => Math.hypot(crab.x - HOME.x, crab.y - HOME.y));
  near.forEach((d, k) => assert.ok(d < first[k] - 60, `다가온다: ${first[k].toFixed(0)} → ${d.toFixed(0)}`));
});

test('가시조개: 닫히면 단단하고, 벌린 입으로 진주를 쏘고, 멀어지면 파고들어 앞쪽에서 솟는다. 물이 들면 바닥에 잠겨 쉰다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  until(state, 'low');
  place(state, HOME);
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
  clam.state = 'walk';
  place(state, { x: 800, y: 1200 });
  const seen = run(state, 2);
  assert.ok(seen.some(e => e.type === 'clamDig') && seen.some(e => e.type === 'clamRise'));
  assert.ok(Math.hypot(clam.x - state.player.x, clam.y - state.player.y) < 260);
  // 밀물: 갯벌의 조개는 물이 빠질 때까지 잠겨 있고 쏘지 않는다
  Object.assign(clam, { x: 1180, y: 1236, state: 'walk', cooldown: 0 });
  until(state, 'high');
  place(state, { x: 1100, y: 1290 });
  const deep = run(state, 6);
  assert.ok(clam.airborne && clam.state === 'dig', '잠겨 있다');
  assert.equal(deep.filter(e => e.type === 'clamFire' || e.type === 'burrCharge').length, 0);
  assert.ok(run(state, 3, still, until(state, 'low')).some(e => e.type === 'clamRise'), '물이 빠지면 솟는다');
});

test('해파리: 물이 찬 동안에만 살고, 물이 빠지면 마른다', () => {
  const state = quiet();
  state.player.inv = 1e9;
  place(state, HOME);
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

test('항아리: 물이 다 차면 내 둘레의 물 위에 떠서 천천히 흘러간다. 배로 스치면 깨지고, 남은 것은 다음 물마루가 가져간다', () => {
  for (const at of [HOME, { x: 1180, y: 640 }, { x: 222, y: 528 }, { x: 1372, y: 1690 }]) {
    const state = quiet();
    state.player.inv = 1e9;
    until(state, 'warn');
    place(state, at);
    until(state, 'high');
    const { jars } = state.tide;
    assert.equal(jars.length, TIDE.jars.count, `${at.x},${at.y}`);
    const from = jars.map(jar => ({ x: jar.x, y: jar.y }));
    for (const jar of jars) {
      const d = Math.hypot(jar.x - state.player.x, jar.y - state.player.y);
      assert.ok(landEdge(jar.x, jar.y) > 40, '물 위에 나타난다');
      assert.ok(d > TIDE.jars.from[0] - 40 && d < TIDE.jars.from[1] + 40, `내 둘레 ${d.toFixed(0)}`);
    }
    place(state, HOME); // 건드리지 않게 섬에 올라가 지켜본다
    run(state, 6);
    jars.forEach((jar, i) => {
      const gone = Math.hypot(jar.x - from[i].x, jar.y - from[i].y);
      assert.ok(gone <= TIDE.jars.speed * 6 + 1, `6초에 ${gone.toFixed(0)}`);
      assert.ok(landEdge(jar.x, jar.y) > 10, '섬으로 올라오지 않는다');
    });
    assert.ok(jars.some((jar, i) => Math.hypot(jar.x - from[i].x, jar.y - from[i].y) > TIDE.jars.speed * 4), '흘러간다');
    const [jar] = jars;
    place(state, { x: jar.x + SAIL.scoop * 0.8, y: jar.y });
    const seen = run(state, 0.1);
    const open = seen.find(e => e.type === 'jarOpen');
    assert.ok(open && TIDE.jars.drops.some(([kind]) => kind === open.drop), '배로 스치면 깨진다');
    assert.equal(state.stats.tide.jars, 1);
    assert.equal(state.tide.jars.length, TIDE.jars.count - 1);
    place(state, HOME);
    until(state, 'wave');
    assert.equal(state.tide.jars.length, 0);
  }
  assert.ok(Math.abs(TIDE.jars.drops.reduce((sum, [, k]) => sum + k, 0) - 1) < 1e-9 && Math.abs(TIDE.drops.reduce((sum, [, k]) => sum + k, 0) - 1) < 1e-9);
});
