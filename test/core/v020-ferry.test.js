// v0.20 2탄 안개 나루를 v0.19 체계로(Core-N): 장면표 FERRY_BEATS(빛갉이·밤송이·사과·부엉이·우두머리·중간 보스·물결 4종) ·
// 풀린 배다리 3:20~4:02 · 해오라기 5:00 · 꺼진 등롱 6개 · 구조 목표와 새벽 · 세 캐릭터 모두 나루에 간다(설치물·결계와 강).
// 근거: docs/design/afterlight-roadmap-release.md §M2-2, afterlight-v013-misty-ferry.md(강 규칙: 적은 돌다리로만, 배다리는 사람만).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { startNight, hudSnapshot, runSummary, stepNight, drainEvents, chooseCard, claimChest, STEP } from '../../src/core/sim.js';
import { bossArriveAt, bossWarnAt } from '../../src/core/director.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { spawnMidboss, updateMidboss } from '../../src/core/midboss.js';
import { spawnHeron } from '../../src/core/heron.js';
import { makeVillager } from '../../src/core/run.js';
import { blocked, sideOf } from '../../src/core/terrain.js';
import { missionGoal } from '../../src/core/mission.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { FERRY_BEATS, FERRY_TIMELINE, TIMELINE, LANTERNS, HERON, ENEMIES, BUILDER } from '../../src/core/config.js';
import { run, clearWorld } from './helpers.js';
import { addLine, first, all } from './helpers12.js';
import { ferryNight, quietFerry, placePlayer, tick, towardPoint, crossingTracker, onRect, STONE, PONTOON, FERRY_LH } from './helpers13.js';

const near = (a, b, eps = 2 * STEP) => Math.abs(a - b) <= eps;

// 장면만 도는 나루: 나방·꼬리물이·재덩이·주민 무리는 멈추고(clearWorld) 장면표 적은 나온다(quiet false). 피오는 무적·쏘지 않음.
function ferryBeats(options = {}) {
  const state = ferryNight({ seed: 5, event: 'fogBridge', firstVisit: false, ...options });
  clearWorld(state);
  state.line.length = 0;
  state.director.quiet = false;
  state.director.namedDone = { neoul: true, dodam: true, rang: true };
  state.director.ferryTip = true;
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.lighthouse.hp = 1e6;
  state.events.length = 0;
  return state;
}

// 물결 하나만: 다른 장면을 멈추고 물결 번호를 index로
function onlyWave(state, index) {
  Object.assign(state.director.beat, { nextGnawerAt: 1e9, nextBurrAt: 1e9, nextAppleAt: 1e9, nextOwlAt: 1e9, elitesDone: 99, midbossWarned: true, midbossSpawned: true });
  state.wave.index = index;
  state.wave.warningAt = null;
}

function timeLapse(state, seconds) {
  const events = [];
  run(state, seconds, { x: 0, y: 0 }, e => events.push(e));
  return events;
}

// ── 진행표·장면표 ──

// v0.21(Core-R): 과수원은 10분 판이라 사건이 4:10·4:20·4:52로 옮겨졌다. 나루(보류)는 5분 판 그대로 3:20·3:30·4:02(옛 과수원 사건 자리)다.
test('나루 v0.20 진행표: 장면표 FERRY_BEATS · 보스 4:50 예고/5:00 · 풀린 배다리 3:20·3:30·4:02(옛 과수원 사건 자리) · HUD 표식', () => {
  const state = ferryNight({ event: 'fogBridge', firstVisit: false });
  assert.equal(state.night.beats, FERRY_BEATS);
  assert.equal(state.night.timeline, FERRY_TIMELINE);
  assert.equal(bossWarnAt(state), 290);
  assert.equal(bossArriveAt(state), 300);
  assert.deepEqual([state.event.announceAt, state.event.startAt, state.event.endAt], [FERRY_TIMELINE.event.announceAt, FERRY_TIMELINE.event.startAt, FERRY_TIMELINE.event.endAt]);
  assert.deepEqual([FERRY_TIMELINE.event.announceAt, FERRY_TIMELINE.event.startAt, FERRY_TIMELINE.event.endAt], [200, 210, 242]);
  assert.deepEqual(state.director.waves.map(w => [w.at, w.kind]), [[60, 'ring'], [135, 'surge'], [195, 'stream'], [255, 'mixed']]);
  assert.deepEqual(FERRY_TIMELINE.waves, FERRY_BEATS.waves.map(w => w.at), '옛 소비자용 시각 목록');
  const hud = hudSnapshot(state);
  assert.equal(hud.bossDue, 300);
  assert.equal(hud.event.at, 210);
  assert.deepEqual(hud.marks.map(m => [m.kind, m.at]), [['wave', 60], ['elite', 90], ['wave', 135], ['midboss', 165], ['wave', 195], ['elite', 225], ['wave', 255], ['boss', 300]]);
});

test('나루 장면이 같은 코드로 나온다(5분): 빛갉이 0:50(북쪽 기슭) · 물결 4종 · 우두머리 1:30/3:45 · 밤송이 1:40 · 사과 2:00 · 부엉이 3:00 · 중간 보스 2:40/2:45 · 배다리 3:30~4:02 · 해오라기 5:00', () => {
  const state = ferryBeats();
  placePlayer(state, 560, 1000);
  const events = timeLapse(state, 301);
  const at = type => all(events, type).map(e => Math.round(e.t * 10) / 10);
  const spawns = kind => events.filter(e => e.type === 'enemySpawned' && e.kind === kind);
  // 빛갉이: 첫 무리 50초 2마리, 무리 수는 표대로, northShare 1이면 모두 북쪽 기슭(강 건너) 가장자리
  const groups = all(events, 'gnawerGroup');
  assert.ok(near(groups[0].t, 50) && groups[0].count === 2 && groups[0].first === true, `첫 무리 ${groups[0].t}`);
  assert.deepEqual(groups.slice(0, 5).map(g => g.count), FERRY_BEATS.gnawers.counts.slice(0, 5));
  const north = groups.filter(g => g.y < state.terrain.top).length;
  if (FERRY_BEATS.gnawers.northShare >= 1) assert.equal(north, groups.length, '모든 무리가 북쪽 기슭에서');
  else assert.ok(north > 0, '북쪽 기슭 무리');
  for (const e of spawns('gnawer')) assert.ok(!blocked(state, e.x, e.y, 'ground'), `물 밖에서 나온다 (${e.x.toFixed(0)},${e.y.toFixed(0)})`);
  // 물결 4종(예고 5초 전)
  assert.deepEqual(all(events, 'waveStart').map(e => [Math.round(e.t), e.kind]), [[60, 'ring'], [135, 'surge'], [195, 'stream'], [255, 'mixed']]);
  assert.deepEqual(all(events, 'waveWarning').map(e => Math.round(e.t)), [55, 130, 190, 250]);
  // 우두머리: 1:30 큰 나방, 3:45 시드 5(홀수) → kinds[1] = 큰 재덩이
  assert.deepEqual(all(events, 'eliteSpawn').map(e => [Math.round(e.t), e.kind]), [[90, 'moth'], [225, FERRY_BEATS.elites[1].kinds[1]]]);
  assert.ok(near(spawns('burr')[0].t, FERRY_BEATS.burrs.from), `밤송이 ${spawns('burr')[0].t}`);
  assert.ok(near(spawns('apple')[0].t, FERRY_BEATS.apples.from), `사과 ${spawns('apple')[0].t}`);
  const owls = FERRY_BEATS.owls;
  const expectOwls = [];
  for (let t = owls.from; t < 300; t += owls.every) for (let i = 0; i < (t >= owls.pairFrom ? 2 : 1); i++) expectOwls.push(Math.round(t));
  assert.deepEqual(spawns('owl').map(e => Math.round(e.t)), expectOwls, '부엉이');
  assert.deepEqual(at('midbossWarning'), [160]);
  assert.deepEqual(at('midbossSpawn'), [165]);
  // 풀린 배다리: 3:20 예고 · 3:30 배다리 닫힘 · 4:02 다시 열림
  assert.deepEqual([at('eventAnnounce')[0], at('eventStart')[0], at('eventEnd')[0]], [200, 210, 242]);
  assert.deepEqual([at('crossingClosed')[0], at('crossingOpened')[0]], [210, 242]);
  assert.deepEqual(at('bossWarning'), [290]);
  assert.deepEqual(at('bossArrive'), [300]);
  assert.equal(first(events, 'bossArrive').boss, 'heron');
  assert.equal(state.boss.type, 'heron');
});

test('물결 1 포위(나루): 피오가 선 기슭 쪽 호에만 24마리 — 강 건너·물 위 0 · 반지름 330(맵 끝은 가장자리에) · 기슭 안쪽이면 온 원', () => {
  for (const [px, py, arc] of [[500, 820, true], [300, 520, true], [760, 470, true], [700, 1180, false]]) {
    const state = ferryBeats();
    placePlayer(state, px, py);
    onlyWave(state, 0);
    state.t = 59.9;
    const events = run(state, 0.2);
    const ring = state.enemies.filter(e => e.wave === 'ring');
    assert.equal(ring.length, 24, `(${px},${py}) 24마리`);
    const mySide = sideOf(state, py);
    for (const moth of ring) {
      assert.equal(sideOf(state, moth.y), mySide, `(${px},${py}) 나방 (${moth.x.toFixed(0)},${moth.y.toFixed(0)})은 피오 기슭`);
      assert.ok(!blocked(state, moth.x, moth.y, 'ground'), '물 밖');
    }
    // 나타난 자리(enemySpawned)는 반지름 330 위(맵 밖으로 나가면 가장자리 −20·+20에)
    const born = events.filter(e => e.type === 'enemySpawned' && e.kind === 'moth');
    assert.equal(born.length, 24);
    for (const e of born) {
      const d = Math.hypot(e.x - px, e.y - py);
      const edge = e.x <= -19.9 || e.x >= state.world.width + 19.9 || e.y <= -19.9 || e.y >= state.world.height + 19.9;
      assert.ok(edge || Math.abs(d - 330) < 0.5, `(${px},${py}) 반지름 ${d.toFixed(1)}`);
    }
    const start = first(events, 'waveStart');
    assert.equal(start.count, 24);
    if (arc) {
      assert.equal(start.side, mySide, '호 사건에 기슭');
      assert.ok(Number.isFinite(start.arcFrom) && Number.isFinite(start.arcTo));
    } else assert.equal(start.side, undefined, '강에 안 걸리면 과수원과 같은 온 원');
    // 느리게 좁혀 오는 동안에도 물에 들어가지 않는다
    run(state, 3);
    for (const moth of ring) if (!moth.dead) assert.ok(!blocked(state, moth.x, moth.y, 'ground'));
  }
});

test('물결 3 돌진 띠(나루): 동·서로만 달리고(예고 때 방향) 띠 전체가 피오가 선 기슭 안 · 달리는 동안 강에 들어가지 않는다', () => {
  for (const [px, py] of [[300, 1000], [700, 560], [500, 200]]) {
    const state = ferryBeats();
    placePlayer(state, px, py);
    onlyWave(state, 2);
    state.t = 189.9;
    const warning = first(run(state, 0.2), 'waveWarning');
    assert.equal(warning.kind, 'stream');
    assert.equal(warning.dirY, 0, '세로로 강을 가로지르지 않는다');
    assert.equal(Math.abs(warning.dirX), 1);
    if (px - warning.dirX * 440 < -40 || px - warning.dirX * 440 > state.world.width + 40) assert.fail(`띠가 맵 밖에서 시작 (${px})`);
    state.t = 194.9;
    const start = first(run(state, 0.2), 'waveStart');
    assert.deepEqual([start.dirX, start.dirY], [warning.dirX, warning.dirY]);
    const stream = state.enemies.filter(e => e.wave === 'stream');
    assert.equal(stream.length, 40);
    const mySide = sideOf(state, py);
    for (const moth of stream) assert.equal(sideOf(state, moth.y), mySide, `(${px},${py}) 띠 나방 y ${moth.y.toFixed(0)}`);
    for (let i = 0; i < 4; i++) {
      run(state, 1);
      for (const moth of stream) if (!moth.dead) assert.ok(!blocked(state, moth.x, moth.y, 'ground'), `달리는 중 물 밖 (${moth.x.toFixed(0)},${moth.y.toFixed(0)})`);
    }
  }
});

// ── 적과 강 ──

test('빛갉이(나루): 북쪽 기슭에서 나온 무리는 돌다리로만 강을 건너 남쪽 부두 등대에 붙는다(물·배다리 0)', () => {
  const state = quietFerry();
  placePlayer(state, 950, 1350);
  const gnawers = [spawnEnemy(state, 'gnawer', 120, -24), spawnEnemy(state, 'gnawer', 880, -24), spawnEnemy(state, 'gnawer', -24, 300)];
  const tracker = crossingTracker(state);
  let wet = 0;
  tick(state, 70, { x: 0, y: 0 }, {
    onTick: s => {
      for (const g of gnawers) {
        tracker.observe(g);
        if (blocked(s, g.x, g.y, 'ground')) wet++;
      }
      return gnawers.every(g => g.state === 'gnaw');
    },
  });
  assert.equal(wet, 0, '물속 프레임 0');
  assert.ok(gnawers.every(g => g.state === 'gnaw'), `모두 등대에 붙었다: ${gnawers.map(g => `${g.state}@${g.x.toFixed(0)},${g.y.toFixed(0)}`).join(' ')}`);
  assert.equal(tracker.illegal.length, 0);
  assert.equal(tracker.crossings.length, 3);
  assert.ok(tracker.crossings.every(c => c.viaStone && !c.viaPontoon && c.from === 'north' && c.to === 'south'), JSON.stringify(tracker.crossings));
  for (const g of gnawers) assert.ok(Math.hypot(g.x - FERRY_LH.x, g.y - FERRY_LH.y) < ENEMIES.gnawer.attachR + 10, '남쪽 부두 등대');
});

test('부엉이(나루): 강 위를 날아 건넌다 — 남쪽 기슭에서 북쪽 기슭 주민 위로 곧장 가서 노린다', () => {
  const state = quietFerry();
  placePlayer(state, 380, 430);
  const villager = makeVillager(state, 300, 450);
  state.lost.push(villager);
  const owl = spawnEnemy(state, 'owl', 300, 1000);
  let overWater = 0;
  tick(state, 15, { x: 0, y: 0 }, {
    onTick: s => {
      if (blocked(s, owl.x, owl.y, 'ground') && !onRect(STONE, owl.x, owl.y)) overWater++;
      return owl.state === 'mark';
    },
  });
  assert.ok(overWater > 30, `물 위를 날았다(${overWater}틱)`);
  assert.equal(owl.state, 'mark');
  assert.equal(owl.targetId, villager.id);
});

test('중간 보스 왕밤송이(나루): 피오가 선 기슭 땅 위에 몸 전체가 내려앉는다(물·강 건너 0)', () => {
  for (const [px, py] of [[500, 560], [300, 780], [800, 450], [150, 1300], [510, 670], [900, 760]]) {
    const state = quietFerry();
    placePlayer(state, px, py);
    state.t = 165;
    const mb = spawnMidboss(state);
    const r = mb.radius + 10;
    const top = sideOf(state, mb.y - r);
    assert.ok(top !== 'river' && top === sideOf(state, mb.y + r), `(${px},${py}) → (${mb.x.toFixed(0)},${mb.y.toFixed(0)}) 몸이 한 기슭`);
    const mySide = sideOf(state, py);
    if (mySide !== 'river') assert.equal(top, mySide, `(${px},${py}) 피오 기슭`);
  }
});

test('중간 보스(나루): 강을 향한 구르기 예고선은 물가에서 끝나고 물에 들어가지 않는다 · 강을 바로 마주 보면 구르지 않는다 · 강 건너 피오는 돌다리로 쫓는다', () => {
  // ① 북쪽 기슭에서 강 건너(남쪽) 피오를 향해 구르기: 예고선 끝이 물가(물 밖)
  const state = quietFerry();
  placePlayer(state, 300, 820);
  state.t = 165;
  const mb = spawnMidboss(state);
  Object.assign(mb, { x: 300, y: 450, holdX: 300, holdY: 450, state: 'walk', timer: 0, chargeCd: 0, novaCd: 99, spiralCd: 99 });
  updateMidboss(state, STEP);
  assert.equal(mb.state, 'rollAim', '구르기 예고');
  assert.ok(!blocked(state, mb.aimX, mb.aimY, 'ground') && mb.aimY < state.terrain.top, `예고선 끝 (${mb.aimX.toFixed(0)},${mb.aimY.toFixed(0)})`);
  let wet = 0;
  for (let i = 0; i < 180; i++) {
    updateMidboss(state, STEP);
    if (blocked(state, mb.x, mb.y, 'ground')) wet++;
  }
  assert.equal(wet, 0, '구르는 동안 물속 0');
  assert.ok(mb.y < state.terrain.top, '북쪽 기슭에 남는다');
  // ② 강을 바로 마주 보면(물가까지 60 미만) 구르지 않고 1초 뒤 다시 본다
  const s2 = quietFerry();
  placePlayer(s2, 300, 820);
  s2.t = 165;
  const mb2 = spawnMidboss(s2);
  Object.assign(mb2, { x: 300, y: 560, holdX: 300, holdY: 560, state: 'walk', timer: 0, chargeCd: 0, novaCd: 99, spiralCd: 99 });
  updateMidboss(s2, STEP);
  assert.equal(mb2.state, 'walk', '구르지 않는다');
  assert.ok(mb2.chargeCd > 0.9, `다시 보는 시간 ${mb2.chargeCd}`);
  // ③ 강 건너 피오를 돌다리로 쫓는다(물속 0, 건너면 돌다리)
  const s3 = quietFerry();
  placePlayer(s3, 300, 1000);
  s3.t = 165;
  const mb3 = spawnMidboss(s3);
  Object.assign(mb3, { x: 200, y: 400, holdX: 200, holdY: 400, state: 'walk', timer: 0, chargeCd: 99, novaCd: 99, spiralCd: 99 });
  const tracker = crossingTracker(s3);
  let wet3 = 0;
  for (let i = 0; i < 60 * 30 && sideOf(s3, mb3.y) !== 'south'; i++) {
    mb3.chargeCd = 99;
    mb3.novaCd = 99;
    updateMidboss(s3, STEP);
    tracker.observe(mb3);
    if (blocked(s3, mb3.x, mb3.y, 'ground')) wet3++;
  }
  assert.equal(wet3, 0);
  assert.equal(sideOf(s3, mb3.y), 'south', `건넜다 (${mb3.x.toFixed(0)},${mb3.y.toFixed(0)})`);
  assert.ok(tracker.crossings.length === 1 && tracker.crossings[0].viaStone, JSON.stringify(tracker.crossings));
});

test('해오라기는 5:00(300초)에 둥지에서 온다 · 4:50 예고 · 체력 HERON.hp(첫 방문)', () => {
  const state = quietFerry();
  placePlayer(state, 560, 1000);
  state.t = 289.9;
  const events = tick(state, 10.3, { x: 0, y: 0 }, { onTick: s => Boolean(s.boss) });
  assert.ok(near(first(events, 'bossWarning').t, 290), `예고 ${first(events, 'bossWarning').t}`);
  assert.ok(state.boss && near(state.t, 300), `도착 ${state.t.toFixed(2)}`);
  assert.equal(state.boss.type, 'heron');
  assert.equal(state.boss.maxHp, HERON.hp);
  assert.ok(Math.hypot(state.boss.x - HERON.nest.x, state.boss.y - HERON.nest.y) < 5, '둥지에서');
});

// ── 등롱 ──

test('나루 꺼진 등롱 6개(LANTERNS.ferryPosts): 두 기슭에 셋씩 · 물·다리·등대 원 밖 땅 위 · 서로 150 넘게 · 밝히면 물건이 땅 위에 떨어진다', () => {
  const state = quietFerry();
  assert.deepEqual(state.lanterns.map(l => [l.id, l.x, l.y, l.lit]), LANTERNS.ferryPosts.map((p, i) => [i + 1, p.x, p.y, false]));
  const sides = { north: 0, south: 0 };
  for (const lantern of state.lanterns) {
    assert.ok(!blocked(state, lantern.x, lantern.y, 'person') && !blocked(state, lantern.x, lantern.y, 'ground'), '땅 위');
    const side = sideOf(state, lantern.y);
    assert.ok(side === 'north' || side === 'south', `기슭 위 (${lantern.x},${lantern.y})`);
    sides[side]++;
    assert.ok(lantern.y < state.terrain.top - 40 || lantern.y > state.terrain.bottom + 40, '물가에서 40 넘게');
    for (const c of state.terrain.crossings) assert.ok(!onRect({ x: c.x - 40, y: c.y - 40, w: c.w + 80, h: c.h + 80 }, lantern.x, lantern.y), `${c.id} 다리에서 40 넘게`);
    assert.ok(Math.hypot(lantern.x - FERRY_LH.x, lantern.y - FERRY_LH.y) > 150, '등대 원 밖');
  }
  assert.deepEqual(sides, { north: 3, south: 3 });
  for (let i = 0; i < state.lanterns.length; i++) {
    for (let j = i + 1; j < state.lanterns.length; j++) {
      const a = state.lanterns[i];
      const b = state.lanterns[j];
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 150, `등롱 ${a.id}·${b.id} 간격`);
    }
  }
  // 첫 등롱 안내는 시작 자리(560,1060)에서 가장 가까운 남쪽 밭길 등롱
  const target = state.lanterns[4];
  placePlayer(state, target.x + 40, target.y);
  const events = tick(state, 1.5, s => towardPoint(s, target.x, target.y));
  const lit = first(events, 'lanternLit');
  assert.ok(lit && lit.id === target.id, '켜진다');
  assert.ok(!blocked(state, lit.dropX, lit.dropY), '떨군 물건은 땅 위');
});

test('나루 등롱은 지도 소품(render/ferry.js의 집·나무·갈대·바위·배·말뚝 자리)과 겹치지 않는다', async () => {
  // 캔버스를 흉내 내 나루 땅 굽기를 끝까지 돌리고 소품 자리를 얻는다(그리기는 하지 않는다).
  const handler = {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient' || prop === 'createPattern') return () => ({ addColorStop() {} });
      if (prop === 'measureText') return () => ({ width: 0 });
      if (prop === 'getImageData' || prop === 'createImageData') return (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h });
      return () => {};
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  };
  globalThis.document = { createElement: () => { const canvas = { width: 1, height: 1 }; canvas.getContext = () => new Proxy({ canvas }, handler); return canvas; } };
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const { ferryWorldSteps } = await import(pathToFileURL(resolve(root, 'src/render/ferry.js')).href);
  const steps = ferryWorldSteps();
  let world = null;
  for (let step = steps.next(); ; step = steps.next()) {
    if (step.done) {
      world = step.value;
      break;
    }
  }
  const big = new Set(['tree', 'fhouse', 'boatUp', 'netRack', 'nest']);
  for (const post of LANTERNS.ferryPosts) {
    for (const prop of world.props) {
      const d = Math.hypot(prop.x - post.x, prop.y - post.y);
      assert.ok(d >= (big.has(prop.kind) ? 50 : 34), `등롱 (${post.x},${post.y})이 ${prop.kind} (${prop.x.toFixed(0)},${prop.y.toFixed(0)})와 ${d.toFixed(0)}`);
    }
  }
});

// ── 구조 목표와 새벽 ──

test('구조 목표(나루): 해오라기를 쓰러뜨려 누리를 데려와도 목표가 모자라면 새벽이 미뤄지고 → 목표를 채우는 맡기기에서 새벽', () => {
  const state = quietFerry();
  placePlayer(state, 560, 1000);
  state.t = 300;
  spawnHeron(state);
  Object.assign(state.boss, { state: 'hover', x: 560, y: 1100 });
  state.boss.hp = 0;
  tick(state, 0.1);
  assert.equal(state.line[0].named, 'nuri', '누리가 줄 맨 앞');
  const goal = missionGoal(state);
  assert.equal(hudSnapshot(state).mission.goal, goal);
  state.stats.banked = goal - 6;
  placePlayer(state, FERRY_LH.x, FERRY_LH.y + 30);
  const events = tick(state, 6);
  const blocked1 = first(events, 'dawnBlocked');
  assert.ok(blocked1, 'dawnBlocked');
  assert.equal(blocked1.need, goal - state.stats.banked);
  assert.equal(state.phase, 'playing');
  assert.ok(hudSnapshot(state).mission.waiting);
  addLine(state, blocked1.need);
  placePlayer(state, FERRY_LH.x + 300, FERRY_LH.y + 100);
  tick(state, 0.2);
  placePlayer(state, FERRY_LH.x, FERRY_LH.y + 30);
  const after = tick(state, 6);
  assert.ok(after.some(e => e.type === 'missionDone'), '목표 달성');
  assert.ok(after.some(e => e.type === 'dawn'), '새벽');
  assert.equal(state.result, 'dawn');
  const summary = runSummary(state);
  assert.equal(summary.night, 'ferry');
  assert.equal(summary.mission.goal, goal);
  assert.ok(summary.mission.done);
});

// ── 세 캐릭터 모두 나루 ──

test('다올·도담도 나루에 간다(밤 강제 없음, 풀린 배다리 사건 포함). 옛 실험 A/B(thread·graze)만 과수원·사건 없음', () => {
  for (const experiment of ['weaver', 'builder']) {
    const state = startNight({ seed: 3, firstNight: false, night: 'ferry', event: 'fogBridge', slot80: 'neoul', experiment });
    assert.equal(state.night.id, 'ferry', experiment);
    assert.ok(state.terrain);
    assert.equal(state.experiment, experiment);
    assert.equal(state.event.id, 'fogBridge');
    assert.equal(state.options.slot80, 'neoul', '나루 80초 주민은 너울');
    assert.equal(state.lanterns.length, LANTERNS.ferryPosts.length);
    assert.equal(hudSnapshot(state).character, experiment === 'weaver' ? 'daol' : 'dodam');
  }
  assert.equal(startNight({ seed: 3, firstNight: false, night: 'orchard', event: null, slot80: 'dodam', experiment: 'builder' }).options.slot80, 'rang', '과수원 도담 판의 80초 주민은 랑(그대로)');
  for (const experiment of ['thread', 'graze']) {
    const state = startNight({ seed: 3, firstNight: false, night: 'ferry', event: 'fogBridge', experiment });
    assert.equal(state.night.id, 'orchard');
    assert.equal(state.event, null);
  }
});

test('도담(나루): 설치물은 물 위에 서지 않는다 — 돌다리 가장자리에서 비켜 세울 자리가 물이면 발밑에 · 배다리 위에서는 멈춰도 세우지 않고 지뢰도 떨구지 않는다', () => {
  const state = quietFerry({ experiment: 'builder' });
  const builds = state.builds;
  state.cards.owned.totem = 1;
  builds.cds.turret = 99;
  builds.readyAt.turret = null;
  builds.cds.totem = 0;
  builds.cds.scarecrow = 99;
  // ① 돌다리 서쪽 가장자리: 토템은 왼쪽 앞(−24, +8)에 서는데 그 자리는 물 → 도담 발밑
  placePlayer(state, STONE.x + 4, 670);
  const events = tick(state, 1.2);
  const placed = all(events, 'buildPlaced').filter(e => e.kind === 'totem');
  assert.equal(placed.length, 1, '토템 하나');
  assert.ok(!blocked(state, placed[0].x, placed[0].y, 'ground'), `땅(돌다리) 위 (${placed[0].x},${placed[0].y})`);
  assert.deepEqual([placed[0].x, placed[0].y], [Math.round(STONE.x + 4), 670]);
  // ② 배다리 위: 멈춰도(출렁이기 전 0.9초) 망치 고리가 차지 않는다
  builds.cds.totem = 0;
  builds.readyAt.totem = null;
  placePlayer(state, PONTOON.x + PONTOON.w / 2, 670);
  const pontoon = tick(state, 0.9);
  assert.equal(all(pontoon, 'buildCharge').length + all(pontoon, 'buildPlaced').length, 0, '배다리 위에는 세우지 않는다');
  // ③ 지뢰: 배다리를 걸어 건너는 동안 떨구지 않고, 기슭에서는 떨군다(쿨다운을 매 틱 0으로 두어 간격(30)마다 떨굴 수 있게)
  state.cards.owned.mine = 1;
  builds.mines.length = 0;
  const cx = PONTOON.x + PONTOON.w / 2;
  placePlayer(state, cx, PONTOON.y + PONTOON.h + 60);
  tick(state, 2.2, s => towardPoint(s, cx, PONTOON.y - 70), { onTick: s => { s.builds.cds.mine = 0; return false; } });
  assert.ok(state.player.y < PONTOON.y, '배다리를 건넜다');
  assert.ok(builds.mines.some(m => m.y > PONTOON.y + PONTOON.h) && builds.mines.some(m => m.y < PONTOON.y), `두 기슭에는 떨군다(${builds.mines.length})`);
  for (const mine of builds.mines) assert.ok(!blocked(state, mine.x, mine.y, 'ground'), `지뢰 (${mine.x},${mine.y})는 땅 위(배다리 위 0)`);
  assert.ok(BUILDER.mineWalkSpeed > 0);
});

test('다올(나루): 빛 결계가 돌다리 위 나방을 강물로 밀지 않는다', () => {
  const state = quietFerry({ experiment: 'weaver' });
  state.practice = { kind: 'thread', phase: 'done' }; // 연습 무리 없이
  state.t = 30;
  placePlayer(state, STONE.x + 8, 670);
  const moths = [];
  for (const [dx, dy] of [[-4, -14], [-4, 14], [10, -20], [10, 20], [-6, 0]]) moths.push(spawnEnemy(state, 'moth', STONE.x + 8 + dx, 670 + dy, { speed: 0, scripted: true }));
  let wet = 0;
  tick(state, 1, { x: 0, y: 0 }, { onTick: s => { for (const m of moths) if (!m.dead && blocked(s, m.x, m.y, 'ground')) wet++; return false; } });
  assert.equal(wet, 0, '물속 나방 프레임 0');
});

// ── 봇: 세 캐릭터가 나루를 끝까지 ──

test('봇(나루, 세 캐릭터): 판이 끝까지 가고(새벽 또는 쓰러짐) 사람·땅 적 물속 0 · NaN 0 · 등롱이 켜진다', () => {
  for (const [experiment, strategy, seed] of [[null, 'balanced', 101], ['weaver', 'threadLoop', 202], ['builder', 'builder', 303]]) {
    const state = startNight({ seed, firstNight: false, night: 'ferry', event: 'fogBridge', slot80: 'neoul', experiment });
    const bot = createBot(STRATEGIES[strategy]);
    let personWet = 0;
    let groundWet = 0;
    let bad = 0;
    for (let i = 0; i < 700 * 60 && state.phase !== 'ended'; i++) {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      else if (state.phase === 'chest') claimChest(state);
      stepNight(state, STEP, bot.input(state));
      drainEvents(state);
      if (i % 6) continue;
      if (blocked(state, state.player.x, state.player.y)) personWet++;
      for (const v of state.line) if (blocked(state, v.x, v.y)) personWet++;
      for (const e of state.enemies) {
        if (e.dead || e.kind === 'owl') continue; // 부엉이만 난다(왕밤송이도 땅 적)
        if (blocked(state, e.x, e.y, 'ground')) groundWet++;
      }
      if (!Number.isFinite(state.player.x) || !Number.isFinite(state.player.y)) bad++;
    }
    const summary = runSummary(state);
    assert.equal(state.phase, 'ended', `${strategy} 판이 끝난다`);
    assert.ok(summary.result === 'dawn' || summary.result === 'fallen');
    assert.equal(personWet, 0, `${strategy} 사람 물속`);
    assert.equal(groundWet, 0, `${strategy} 땅 적 물속`);
    assert.equal(bad, 0);
    assert.ok(summary.lanternsLit > 0, `${strategy} 등롱`);
    assert.equal(summary.night, 'ferry');
  }
});

test('사건 상세: 포위 호(side·arcFrom·arcTo)는 나루에만 붙고, 과수원 포위는 예전 그대로({x, y, r, count})', () => {
  const orchard = startNight({ seed: 5, firstNight: false, night: 'orchard', event: null, slot80: 'dodam' });
  clearWorld(orchard);
  orchard.director.quiet = false;
  orchard.player.inv = 1e9;
  orchard.player.fireCd = 1e9;
  onlyWave(orchard, 0);
  orchard.t = 59.9;
  const start = first(run(orchard, 0.2), 'waveStart');
  assert.deepEqual(Object.keys(start).sort(), ['count', 'dur', 'index', 'kind', 'r', 't', 'type', 'x', 'y']);
});
