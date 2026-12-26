// 핵심 재미 실험(PM 기본 검사): A 빛실 올가미 · B 불씨 심지(스침 불꽃 2차)의 핵심 규칙.
// 수치는 config.js THREAD·HEAT·EXPERIMENT. 설계: docs/design/afterlight-v014-experiments.md, afterlight-v015-verb-first.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnEnemy } from '../../src/core/enemies.js';
import { chooseCard, runSummary, hudSnapshot } from '../../src/core/sim.js';
import { THREAD, HEAT, PLAYER, EXPERIMENT, VERB_CARDS, OVERDRIVE, WEAVER, INFUSION } from '../../src/core/config.js';
import { ITEM_BY_ID } from '../../src/core/items.js';
import { spawnBoss } from '../../src/core/boss.js';
import { startNight, stepNight, drainEvents } from '../../src/core/sim.js';
import { hurtPlayer } from '../../src/core/player.js';
import { quietNight, placePlayer, addLine, FROZEN, first, all, bankAndResolve, LH } from './helpers12.js';
import { tick, walkPath } from './helpers13.js';
import { makeVillager, addOverdrive } from '../../src/core/run.js';

// v0.15: 연습 무리(1.2초)가 테스트 장면에 끼지 않게 이미 끝난 것으로 둔다(연습 자체는 아래 테스트가 따로 본다).
function skipPractice(state) {
  state.practice = { kind: state.experiment, phase: 'done', x: 0, y: 0, r: 0, ax: 0, ay: 0, bx: 0, by: 0, ids: [], left: 0, count: 0, startedAt: 0, slowUntil: -1, endedAt: 0 };
  return state;
}
function threadNight(seed = 3) {
  return skipPractice(quietNight({ firstNight: false, experiment: 'thread', seed }));
}
function grazeNight(seed = 3) {
  return skipPractice(quietNight({ firstNight: false, experiment: 'graze', seed }));
}
// 피오를 옮기고 실도 그 자리에서 다시 시작한다.
function placeHead(state, x, y) {
  placePlayer(state, x, y);
  if (state.thread) state.thread.points = [{ x, y, d: state.thread.walked }];
}
// (cx, cy) 둘레 반지름 r 원을 아래쪽에서 시작해 한 바퀴 조금 넘게 도는 길
function circlePath(cx, cy, r, turns = 1.12, start = Math.PI / 2) {
  const points = [];
  const steps = Math.ceil(56 * turns);
  for (let i = 1; i <= steps; i++) {
    const a = start + (i / 56) * Math.PI * 2;
    points.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return points;
}
function cluster(state, cx, cy, count, { hp = 9, spread = 22, kind = 'moth' } = {}) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const d = i === 0 ? 0 : spread * (0.5 + (i % 2) * 0.5);
    list.push(spawnEnemy(state, kind, cx + Math.cos(a) * d, cy + Math.sin(a) * d, { ...FROZEN, hp, maxHp: hp }));
  }
  return list;
}

test('실험 상태: thread 판은 과수원·사건 없음·state.thread, graze 판은 state.heat, 튜토리얼 판은 실험 없음', () => {
  const a = threadNight();
  assert.equal(a.experiment, 'thread');
  assert.equal(a.night.id, 'orchard');
  assert.equal(a.event, null);
  assert.ok(a.thread && !a.heat);
  const b = grazeNight();
  assert.equal(b.experiment, 'graze');
  assert.ok(b.heat && !b.thread);
  const tutorial = quietNight({ firstNight: true, experiment: 'thread' });
  assert.equal(tutorial.experiment, null);
  assert.equal(hudSnapshot(a).experiment, 'thread');
});

test('빛실: 줄 6명으로 나방 6마리 둘레를 한 바퀴 돌면 고리가 닫히고 안쪽이 모두 터진다 · 실은 다시 시작', () => {
  const state = threadNight();
  addLine(state, 6);
  const moths = cluster(state, 500, 500, 6);
  placeHead(state, 500, 560);
  let closed = null;
  tick(state, 6, walkPath(circlePath(500, 500, 60)), { onTick: (s, events) => { closed = closed || first(events, 'loopClosed'); return Boolean(closed); } });
  assert.ok(closed, '고리가 닫혔다');
  assert.equal(closed.kind, 'snare');
  assert.equal(closed.kills, 6, `처치 ${closed.kills}`);
  assert.ok(moths.every(m => m.dead));
  assert.ok(closed.r > 40 && closed.r < 80, `반지름 ${closed.r}`);
  assert.ok(state.thread.points.length <= 2, '닫힌 실은 지워진다');
  assert.equal(state.stats.exp.loops, 1);
  assert.equal(runSummary(state).experiment.loops, 1);
});

test('v0.15 빛실: 줄이 0명이어도 반지름 60 원은 닫힌다 · 반지름 18 원(넓이 1600 미만)은 닫히지 않는다', () => {
  const lonely = threadNight();
  const moths = cluster(lonely, 500, 500, 4);
  placeHead(lonely, 500, 560);
  const events = tick(lonely, 3, walkPath(circlePath(500, 500, 60)));
  assert.equal(all(events, 'loopClosed').length, 1, '줄 0명이어도 닫힘(실 420)');
  assert.ok(moths.every(moth => moth.dead), '안쪽 나방 모두');
  const small = threadNight();
  addLine(small, 6);
  placeHead(small, 500, 518);
  const tiny = tick(small, 2, walkPath(circlePath(500, 500, 18)));
  assert.equal(all(tiny, 'loopClosed').length, 0, '반지름 18 원은 닫히지 않는다');
});

test('v0.15 빛실: 자기 실을 가로지르면 그 교차점에서 닫힌다(24 안에 딱 맞추지 않아도) · 닫힌 고리의 처치 · 1초 무적', () => {
  const state = threadNight();
  const moths = cluster(state, 500, 500, 5);
  // 아래쪽에서 시작해 원을 돌고, 시작점 옆 40을 지나쳐 밖으로 빠져나가는 길(머리가 오래된 점 24 안에 들지 않는다)
  placeHead(state, 470, 560);
  const path = [{ x: 470, y: 560 }, { x: 560, y: 560 }, { x: 560, y: 440 }, { x: 440, y: 440 }, { x: 440, y: 620 }];
  const events = tick(state, 4, walkPath(path));
  const closed = first(events, 'loopClosed');
  assert.ok(closed, '가로지르면 닫힘');
  assert.ok(moths.every(moth => moth.dead), '안쪽 나방 모두');
  assert.equal(closed.kills, 5);
  assert.equal(THREAD.closeInvuln, 1.0);
});

test('v0.15 빛실 미리 보기: 닫을 수 있는 점 90 안이면 그 점으로 닫았을 때 안에 들 적 수(×N)와 enemy.inPreview', () => {
  const state = threadNight();
  const moths = cluster(state, 500, 500, 6, { hp: 9999 });
  placeHead(state, 500, 570);
  // 시작점 근처(약 70)까지 돌고 멈춘다: 아직 닫히지 않았다
  const arc = circlePath(500, 500, 70, 0.86);
  tick(state, 3, walkPath(arc));
  assert.equal(state.stats.exp.loops, 0, '아직 안 닫힘');
  tick(state, 0.2, { x: 0, y: 0 });
  assert.ok(state.thread.preview, '미리 보기');
  assert.equal(state.thread.preview.count, 6);
  assert.ok(moths.every(moth => moth.inPreview));
  assert.equal(hudSnapshot(state).thread.preview, 6);
});

test('v0.16 빛실: 방패는 꺼져 있다(긴 실이어도 맞으면 하트) · 실은 수명(5초)이 지나면 사라진다 · 실에 닿은 나방은 엉겨 느려진다', () => {
  const state = threadNight();
  addLine(state, 2);
  placeHead(state, 200, 900);
  tick(state, 2.9, { x: 1, y: 0 });
  assert.ok(state.thread.length >= 420, `실 ${state.thread.length}`);
  const hearts = state.player.hearts;
  state.player.inv = 0;
  assert.equal(hurtPlayer(state, 'moth'), true);
  assert.equal(state.player.hearts, hearts - 1, '방패 없음');
  assert.ok(state.thread.length >= 420, '실은 그대로');
  // 멈춰 서면 수명이 지난 실이 사라진다
  tick(state, THREAD.lifetime + 0.6, { x: 0, y: 0 });
  assert.ok(state.thread.points.length <= 2, `점 ${state.thread.points.length}`);
  // 엉킴: 실 위 나방
  const tangled = threadNight();
  placeHead(tangled, 300, 700);
  tick(tangled, 1.2, { x: 1, y: 0 });
  const moth = spawnEnemy(tangled, 'moth', 360, 700);
  tick(tangled, 0.1, { x: 0, y: 0 });
  assert.ok(moth.tangledUntil > tangled.t, '실에 엉킴');
});

test('빛실: 고리 안 길 잃은 주민은 줄에 붙는다 · 적 12마리 이상이면 금빛 창(goldMove)', () => {
  const state = threadNight();
  addLine(state, 8);
  const lost = makeVillager(state, 505, 495, { variant: 0 });
  lost.status = 'lost';
  state.lost.push(lost);
  cluster(state, 500, 500, 13, { spread: 28 });
  placeHead(state, 500, 568);
  let closed = null;
  const events = tick(state, 6, walkPath(circlePath(500, 500, 68)), { onTick: (s, ev) => { closed = closed || first(ev, 'loopClosed'); return Boolean(closed); } });
  assert.ok(closed);
  assert.equal(closed.rescued, 1, '주민 구출');
  assert.ok(state.line.includes(lost));
  assert.ok(closed.gold, `금빛(적 ${closed.enemies})`);
  assert.ok(first(events, 'goldMove'));
  assert.ok(state.cards.pendingGold >= 1);
});

test('빛실 변신: 불씨 고리는 8초 남아 안의 적을 태운다 · 당김 고리는 0.6초 끌어모은 뒤 터진다', () => {
  const ember = threadNight();
  addLine(ember, 6);
  ember.thread.xform = 'ringEmber';
  placeHead(ember, 500, 560);
  let ring = null;
  tick(ember, 6, walkPath(circlePath(500, 500, 60)), { onTick: (s, ev) => { ring = ring || first(ev, 'emberRing'); return Boolean(ring); } });
  assert.ok(ring, '불씨 고리');
  const tough = spawnEnemy(ember, 'moth', ring.cx, ring.cy, { ...FROZEN, hp: 60, maxHp: 60 });
  tick(ember, 2.5);
  assert.ok(tough.dead || tough.hp < 60, `불씨 고리 피해(hp ${tough.hp})`);

  const pull = threadNight();
  addLine(pull, 6);
  pull.thread.xform = 'ringPull';
  cluster(pull, 500, 500, 5, { spread: 26 });
  placeHead(pull, 500, 560);
  let started = null;
  let done = null;
  tick(pull, 7, walkPath(circlePath(500, 500, 60)), { onTick: (s, ev) => { started = started || first(ev, 'loopPull'); done = done || ev.find(e => e.type === 'loopClosed' && e.kind === 'pull'); return Boolean(done); } });
  assert.ok(started, '당김 시작');
  assert.ok(done, '당김 끝 폭발');
  assert.ok(done.t - started.t >= THREAD.pull.duration - 0.05, '0.6초 뒤');
  assert.equal(done.kills, 5);
});

test('빛실 달팽이 감기: 고리를 닫고 3.5초 안에 그 안에서 한 번 더 닫으면 별 폭발 2번', () => {
  const state = threadNight();
  addLine(state, 10);
  state.thread.spiral = true;
  placeHead(state, 500, 590);
  let first1 = null;
  tick(state, 6, walkPath(circlePath(500, 500, 90)), { onTick: (s, ev) => { first1 = first1 || first(ev, 'loopClosed'); return Boolean(first1); } });
  assert.ok(first1, '첫 고리');
  // 안쪽으로 작은 원(같은 중심, 반지름 50)
  const here = { x: state.player.x, y: state.player.y };
  const inner = [{ x: 500, y: 550 }, ...circlePath(500, 500, 50)];
  const stars = [];
  let second = null;
  tick(state, 5, walkPath(inner), { onTick: (s, ev) => { second = second || ev.find(e => e.type === 'loopClosed' && e !== first1); stars.push(...all(ev, 'starBurst')); return stars.length >= 2; } });
  assert.ok(second, `두 번째 고리(처음 위치 ${Math.round(here.x)},${Math.round(here.y)})`);
  assert.equal(second.kind, 'spiral');
  assert.equal(stars.length, 2, '별 폭발 2번');
});

test('스침: 속도 80 이상으로 나방 곁(접촉 거리 + 0~18)을 지나가면 열기가 오른다 · 가만히 있으면 안 오른다 · 2초 뒤 식는다', () => {
  const state = grazeNight();
  placePlayer(state, 260, 800);
  const contact = 11 + PLAYER.hurtRadius;
  for (let i = 0; i < 8; i++) spawnEnemy(state, 'moth', 330 + i * 60, 800 + contact + 8, { ...FROZEN, hp: 9999, maxHp: 9999 });
  const events = tick(state, 3.4, { x: 1, y: 0 });
  const grazes = all(events, 'graze');
  assert.ok(grazes.length >= 6, `스침 ${grazes.length}`);
  assert.ok(state.heat.value >= HEAT.ready, `열기 ${state.heat.value}`);
  assert.ok(first(events, 'heatReady'));
  const before = state.heat.value;
  const still = tick(state, 1.5, { x: 0, y: 0 });
  assert.equal(all(still, 'graze').length, 0, '가만히 있으면 스침 없음');
  tick(state, 2.5, { x: 0, y: 0 });
  assert.ok(state.heat.value < before, '식는다');
});

test('v0.15 떼기(불씨 심지): 열기 25 이상에서 떼면 지나온 길을 따라 24마다 0.025초 간격으로 터진다 · 열기 0 · 25 미만이면 아무 일 없음', () => {
  const state = grazeNight();
  placePlayer(state, 300, 900);
  state.heat.path = [{ x: 300, y: 900, d: 0 }];
  state.heat.walked = 0;
  addLine(state, 4);
  tick(state, 1.0, { x: 1, y: 0 }); // 약 175 걷기: 심지 = 지나온 길
  const behind = spawnEnemy(state, 'moth', state.player.x - 120, 900 + 20, { ...FROZEN, hp: 40, maxHp: 40 });
  state.heat.value = 10;
  const weak = tick(state, 0.1, { x: 0, y: 0, released: true });
  assert.equal(all(weak, 'releaseWave').length, 0, '열기 10이면 터지지 않는다');
  state.heat.value = 50; // 큰 떼기(60) 아래
  state.heat.lastGrazeAt = state.t;
  let once = true;
  const events = tick(state, 0.6, () => {
    const input = once ? { x: 0, y: 0, released: true } : { x: 0, y: 0 };
    once = false;
    return input;
  });
  const wave = first(events, 'releaseWave');
  assert.ok(wave, '파도');
  assert.ok(wave.points.length >= 7, `심지 자리 ${wave.points.length}`);
  for (let i = 1; i < wave.points.length - 1; i++) {
    const a = wave.points[i - 1];
    const b = wave.points[i];
    assert.ok(Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - HEAT.fuse.blastSpacing) <= 2, '24 간격');
    assert.equal(b.delay, Math.round(i * HEAT.waveGap * 1000) / 1000);
  }
  assert.equal(wave.radius, Math.round(HEAT.radiusBase + HEAT.radiusPerHeat * 50));
  assert.ok(behind.dead, '피오 뒤 120, 심지 옆 적이 쓰러짐');
  assert.equal(state.heat.value, 0);
  assert.equal(all(events, 'releaseWave').length, 1, '한 번만');
  assert.equal(state.stats.exp.releases, 1);
  assert.ok(state.heat.path.length <= 2, '다 탄 심지는 지운다');
});

test('v0.16 공통: 실험 판도 자동 사격을 한다 · 고리·떼기·연습 성공은 탄막 폭주(발사 ×2 + 양옆 두 발, 상한 8초) · 카드 풀에 실험 강화 카드', () => {
  for (const experiment of ['thread', 'graze']) {
    const state = skipPractice(quietNight({ firstNight: false, experiment, seed: 5 }));
    placePlayer(state, 500, 900);
    state.player.fireCd = 0;
    spawnEnemy(state, 'moth', 560, 900, { ...FROZEN, hp: 9999, maxHp: 9999 });
    const plain = all(tick(state, 1, { x: 0, y: 0 }, { noFire: false }), 'shot').length;
    assert.ok(plain >= 4, `${experiment}: 쏜다(${plain})`);
    assert.equal(hudSnapshot(state).autoFire, true);
    // 탄막 폭주: 같은 1초에 발사 2배(양옆 탄은 발사 1번에 함께 나간다)
    addOverdrive(state, 3, 'test');
    assert.ok(hudSnapshot(state).overdrive > 2.9);
    const before = state.shots.length;
    let fired = 0;
    tick(state, 1, { x: 0, y: 0 }, { noFire: false, onTick: s => { fired = Math.max(fired, s.shots.length); return false; } });
    const surge = all(drainEvents(state), 'shot').length;
    assert.ok(state.stats.exp.overdriveTime > 0.9, '폭주 시간 기록');
    assert.ok(fired > before, '탄이 늘었다');
    addOverdrive(state, 20, 'test');
    assert.ok(state.overdriveUntil - state.t <= OVERDRIVE.max + 1e-9, '상한 8초');
    void surge;
  }
  // 고리 하나 → 폭주 +3초
  const a = threadNight();
  cluster(a, 500, 500, 3);
  placeHead(a, 500, 560);
  const events = tick(a, 3, walkPath(circlePath(500, 500, 60)));
  const od = first(events, 'overdrive');
  assert.ok(od && od.source === 'loop' && od.add === OVERDRIVE.loop, '고리 폭주');
  // 카드 풀: 실험 강화 카드가 나온다
  for (const experiment of ['thread', 'graze']) {
    const seen = new Set();
    for (let seed = 1; seed <= 12; seed++) {
      const state = skipPractice(quietNight({ firstNight: false, experiment, seed }));
      state.cards.xformDone = { 3: true, 6: true };
      state.level = 2;
      state.cards.pendingLevels = 1;
      tick(state, 1.2);
      for (const card of state.cards.offer || []) seen.add(card.id);
    }
    const own = VERB_CARDS.filter(card => card.experiment === experiment).map(card => card.id);
    assert.ok(own.some(id => seen.has(id)), `${experiment}: 강화 카드가 나온다 ${[...seen]}`);
  }
});

test('v0.16 B 불씨 심지: 준비되면 바로 손 떼기 안내 · 준비 전에 떼면 releaseFizzle(글은 8초에 한 번) · 가득 차면 저절로 터진다 · 피오 곁 사격 처치도 불씨', () => {
  const state = grazeNight();
  placePlayer(state, 500, 900);
  state.heat.value = 10;
  const fizz = tick(state, 0.05, { x: 0, y: 0, released: true });
  assert.ok(first(fizz, 'releaseFizzle'), '모자라면 알린다');
  assert.equal(all(fizz, 'releaseWave').length, 0);
  assert.ok(state.tip && state.tip.text.includes('불씨'), '글 안내');
  state.heat.value = HEAT.ready + 1;
  state.heat.lastGrazeAt = state.t;
  const ready = tick(state, 0.05, { x: 0, y: 0 });
  assert.ok(first(ready, 'liftHint'), '준비되면 바로 안내');
  assert.equal(hudSnapshot(state).heat.hint, true);
  state.heat.value = HEAT.autoAt;
  const auto = tick(state, 0.05, { x: 0, y: 0 });
  const wave = first(auto, 'releaseWave');
  assert.ok(wave && wave.auto === true, '가득 차면 저절로');
  assert.equal(state.stats.exp.autoReleases, 1);
  // 피오 곁에서 사격으로 쓰러진 적 → 불씨 +3
  const kill = grazeNight();
  placePlayer(kill, 500, 900);
  kill.player.fireCd = 0;
  spawnEnemy(kill, 'moth', 560, 900, { ...FROZEN, hp: 5, maxHp: 5 });
  const events = tick(kill, 1, { x: 0, y: 0 }, { noFire: false });
  const gain = all(events, 'graze').filter(e => e.kind === 'kill');
  assert.ok(gain.length >= 1 && gain[0].gain === HEAT.killGain, `처치 불씨 ${JSON.stringify(gain[0])}`);
});

test('v0.15 연습 무리: 1.2초에 조는 나방 8마리(움직이지 않고 아프지 않다) · A는 점선 원을 돌면 practiceDone · 16초까지 못 잡으면 깨어난다', () => {
  const state = startNight({ seed: 9, night: 'orchard', firstNight: false, event: null, slot80: 'dodam', experiment: 'thread' });
  let events = [];
  for (let i = 0; i < 90; i++) {
    stepNight(state, 1 / 60, { x: 0, y: 0 });
    events.push(...drainEvents(state));
  }
  const start = first(events, 'practiceStart');
  assert.ok(start, '연습 시작');
  assert.equal(start.count, EXPERIMENT.practice.ring.count);
  const moths = state.enemies.filter(enemy => enemy.practice);
  assert.equal(moths.length, 8);
  const spots = moths.map(moth => [moth.x, moth.y]);
  // 피오를 나방 위에 올려 둬도 아프지 않다
  const hearts = state.player.hearts;
  const home = { x: state.player.x, y: state.player.y };
  placeHead(state, moths[0].x, moths[0].y);
  for (let i = 0; i < 30; i++) stepNight(state, 1 / 60, { x: 0, y: 0 });
  drainEvents(state);
  assert.equal(state.player.hearts, hearts, '조는 나방은 아프지 않다');
  assert.deepEqual(moths.map(moth => [moth.x, moth.y]), spots, '움직이지 않는다');
  placeHead(state, home.x, home.y);
  // 점선 원을 따라 돈다
  const pr = state.practice;
  events = [];
  for (let i = 0; i < 60 * 6 && pr.phase === 'show'; i++) {
    const p = state.player;
    const dx = p.x - pr.x;
    const dy = p.y - pr.y;
    const d = Math.hypot(dx, dy) || 1;
    const radial = (pr.r - d) / pr.r;
    const input = d > pr.r + 10 ? { x: -dx / d, y: -dy / d } : { x: -dy / d + (dx / d) * radial * 1.5, y: dx / d + (dy / d) * radial * 1.5 };
    if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
    stepNight(state, 1 / 60, input);
    events.push(...drainEvents(state));
  }
  const done = first(events, 'practiceDone');
  assert.ok(done, '연습 성공');
  assert.equal(done.kills, 8);
  assert.equal(runSummary(state).practice.phase, 'done');
  // 시간 초과: 다른 판은 가만히 있으면 16초에 깨어난다
  const idle = startNight({ seed: 9, night: 'orchard', firstNight: false, event: null, slot80: 'dodam', experiment: 'graze' });
  const idleEvents = [];
  idle.player.inv = 1e9; // 가만히 있으면 9초 나방 떼에 쓰러지므로(사격이 없다) 무적으로 시간만 본다
  for (let i = 0; i < 60 * 40 && idle.t < 16.5; i++) {
    if (idle.phase === 'cards') chooseCard(idle, idle.cards.offer[0].id);
    stepNight(idle, 1 / 60, { x: 0, y: 0 });
    idleEvents.push(...drainEvents(idle));
  }
  assert.ok(first(idleEvents, 'practiceMissed'), '못 잡으면 깨어난다');
  assert.equal(idle.enemies.filter(enemy => enemy.practice).length, 0);
});

test('v0.15 연습 B: 통로를 지나가면 준비(practiceReady, 시간 ×0.5) · 떼면 통로 나방이 모두 쓰러진다(practiceDone)', () => {
  const state = startNight({ seed: 4, night: 'orchard', firstNight: false, event: null, slot80: 'dodam', experiment: 'graze' });
  const events = [];
  let stage = 0;
  let released = false;
  let slowSeen = false;
  for (let i = 0; i < 60 * 8 && !first(events, 'practiceDone'); i++) {
    const pr = state.practice;
    let input = { x: 0, y: 0 };
    if (pr && pr.phase !== 'done') {
      const tx = stage === 0 ? pr.ax : pr.bx;
      const ty = stage === 0 ? pr.ay : pr.by;
      const dx = tx - state.player.x;
      const dy = ty - state.player.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 8) stage = 1;
      input = { x: dx / d, y: dy / d };
      if (pr.phase === 'ready') {
        slowSeen = slowSeen || state.timeScale === EXPERIMENT.practice.slowScale;
        if (!released) {
          released = true;
          input.released = true;
        }
      }
    }
    stepNight(state, 1 / 60, input);
    events.push(...drainEvents(state));
  }
  assert.ok(first(events, 'practiceReady'), '준비');
  assert.ok(slowSeen, '느려짐');
  const done = first(events, 'practiceDone');
  assert.ok(done, '연습 성공');
  assert.equal(done.kills, 8);
  assert.equal(state.timeScale, 1, '원래 빠르기');
});

test('스침 불꽃: 맞으면 열기를 잃는다(heatLost) · 열기를 들고 등대에 맡기면 폭발이 커지고 66 이상이면 금빛 사람 문턱 −2', () => {
  const state = grazeNight();
  placePlayer(state, 300, 900);
  state.heat.value = 50;
  spawnEnemy(state, 'moth', 300, 900, { ...FROZEN, hp: 9999, maxHp: 9999 });
  const hit = tick(state, 0.3, { x: 0, y: 0 }, { keepAlive: true });
  assert.ok(first(hit, 'heatLost'), '열기 잃음');
  assert.equal(state.heat.value, 0);

  const bank = grazeNight(9);
  placePlayer(bank, LH.x, LH.y + 300);
  addLine(bank, 4); // 사람 4 < 6이지만 열기 70이면 문턱 4
  bank.lighthouse.charge = 1;
  for (let i = 0; i < 12; i++) spawnEnemy(bank, 'moth', LH.x + Math.cos(i) * 120, LH.y + Math.sin(i) * 120, { ...FROZEN, hp: 9999, maxHp: 9999 });
  bank.heat.value = 70;
  bank.heat.lastGrazeAt = bank.t; // 방금 스쳤다(2초 뒤부터 식는다)
  const events = bankAndResolve(bank);
  const result = first(events, 'bankResult');
  assert.ok(result && (result.tier === 'gold' || result.tier === 'dazzling'), `금빛(${result && result.tier}, n ${result && result.count}, K ${result && result.k})`);
  assert.ok(first(events, 'heatCarried'));
  assert.equal(bank.heat.value, 0);
});

test('변신 카드: 레벨 3에 처음 오르면 실험 변신 카드 창(빛실 2장, 스침 3장) · 고르면 켜진다', () => {
  const a = threadNight();
  a.light = 21; // Lv3 직전
  a.level = 2;
  a.cards.pendingLevels = 0;
  a.level = 3;
  a.cards.pendingLevels = 1;
  tick(a, 1.2);
  assert.ok(a.cards.offer, '카드 창');
  assert.deepEqual(a.cards.offer.map(c => c.id).sort(), ['ringEmber', 'ringPull']);
  chooseCard(a, 'ringPull');
  assert.equal(a.thread.xform, 'ringPull');

  const b = grazeNight();
  b.level = 3;
  b.cards.pendingLevels = 1;
  tick(b, 1.2);
  assert.deepEqual(b.cards.offer.map(c => c.id).sort(), ['chainEmber', 'emberPouch', 'fireLane']);
  chooseCard(b, 'fireLane');
  assert.equal(b.heat.xform.fireLane, true);
});

// ───────────────────────── v0.17 새 캐릭터 다올(장판, 사격 없음) ─────────────────────────
function weaverNight(seed = 3) {
  return skipPractice(quietNight({ firstNight: false, experiment: 'weaver', seed }));
}

test('v0.17 다올: 사격이 없다(피오·줄 주민) · HUD 사격 없음 · 조금 빠르다 · 카드 풀에 다올 무기 카드가 나오고 빛탄·옛 장판 카드는 없다(v0.19)', () => {
  const state = weaverNight();
  assert.ok(state.thread, '빛실을 쓴다');
  addLine(state, 3);
  placePlayer(state, 500, 900);
  state.player.fireCd = 0;
  for (const v of state.line) v.fireCd = 0;
  spawnEnemy(state, 'moth', 560, 900, { ...FROZEN, hp: 9999, maxHp: 9999 });
  const events = tick(state, 1, { x: 0, y: 0 }, { noFire: false });
  assert.equal(all(events, 'shot').length, 0, '탄 없음');
  assert.equal(hudSnapshot(state).autoFire, false);
  // 속도: 같은 1초를 걸으면 피오(빛실 판)보다 멀리 간다
  const walk = night => {
    placePlayer(night, 200, 900);
    tick(night, 1, { x: 1, y: 0 });
    return night.player.x - 200;
  };
  const daol = walk(weaverNight());
  const pio = walk(skipPractice(quietNight({ firstNight: false, experiment: 'thread', seed: 3 })));
  assert.ok(daol > pio * 1.05, `다올 ${daol} > 피오 ${pio}`);
  // 카드 풀
  const seen = new Set();
  for (let seed = 1; seed <= 14; seed++) {
    const s = weaverNight(seed);
    s.cards.xformDone = { 3: true, 6: true };
    s.level = 2;
    s.cards.pendingLevels = 1;
    tick(s, 1.2);
    for (const card of s.cards.offer || []) seen.add(card.id);
  }
  // v0.19 아이템 카드: 다올의 옛 강화 카드(긴 빛실·장판 카드)는 빛실·불 장판 단계로 합쳐 더는 나오지 않고,
  // 꼬리 등불은 줄 능력이라 모든 캐릭터에게 나온다. 빛탄(피오 무기)은 여전히 없다.
  assert.ok(!seen.has('split'), `빛탄 없음 ${[...seen]}`);
  const own = VERB_CARDS.filter(card => (card.experiments || [card.experiment]).includes('weaver')).map(card => card.id);
  assert.ok(own.includes('threadLong') && own.includes('fieldTime'));
  assert.ok(!own.some(id => seen.has(id)), `옛 장판 카드 없음 ${[...seen]}`);
  assert.ok(['silk', 'blaze', 'iceField', 'zapField'].some(id => seen.has(id)), `다올 무기 카드가 나온다 ${[...seen]}`);
});

test('v0.17 다올 빛실 화상: 실에 닿은 적은 종류와 상관없이 불탄다(나방·꼬리물이) · 실에서 먼 적은 그대로', () => {
  const state = weaverNight();
  placeHead(state, 200, 700);
  tick(state, 1.4, { x: 1, y: 0 }); // 약 260 걷기: 실이 (200~460, 700)
  const moth = spawnEnemy(state, 'moth', 300, 700, { ...FROZEN, hp: 9999, maxHp: 9999 });
  const biter = spawnEnemy(state, 'biter', 360, 704, { ...FROZEN, hp: 9999, maxHp: 9999 });
  const far = spawnEnemy(state, 'moth', 300, 800, { ...FROZEN, hp: 9999, maxHp: 9999 });
  tick(state, 1, { x: 0, y: 0 });
  assert.ok(moth.hp < 9999 - 15, `나방 화상 ${9999 - moth.hp}`);
  assert.ok(biter.hp < 9999 - 10, `꼬리물이 화상 ${9999 - biter.hp}`); // 덮치려고 웅크린 동안은 절반만 받는다(damage.js)
  assert.equal(far.hp, 9999, '먼 적은 그대로');
  // 작은 나방은 실 위에서 타 죽는다(처치 셈)
  const weak = weaverNight();
  placeHead(weak, 200, 700);
  tick(weak, 1.4, { x: 1, y: 0 });
  spawnEnemy(weak, 'moth', 300, 700, { ...FROZEN, hp: 10, maxHp: 10 });
  tick(weak, 1.2, { x: 0, y: 0 });
  assert.equal(weak.stats.exp.trailKills, 1);
});

test('v0.17 다올 장판: 원을 닫으면 안쪽이 몇 초 동안 불타는 장판(들어오는 적도 탄다, 보스도) · 장판 수 상한', () => {
  const state = weaverNight();
  placeHead(state, 500, 560);
  const events = tick(state, 3, walkPath(circlePath(500, 500, 60)));
  const ring = first(events, 'emberRing');
  assert.ok(ring && ring.field === true, '장판');
  assert.equal(state.thread.loops.length, 1);
  assert.equal(state.stats.exp.fields, 1);
  // 장판이 깔린 뒤 들어온 적도 탄다
  // v0.22 QA 2차: 무기 피해는 늘 × INFUSION.baseScale(0.76)이라 장판 2.5초 피해가 약 51 → 2.3초 몫 체력으로 둔다(옛 60)
  const lateHp = Math.floor(WEAVER.fieldDps * INFUSION.baseScale * 2.3);
  const late = spawnEnemy(state, 'moth', 500, 500, { ...FROZEN, hp: lateHp, maxHp: lateHp });
  tick(state, 2.5, { x: 0, y: 0 });
  assert.ok(late.dead, '장판 위 나방이 탄다');
  assert.ok(state.stats.exp.fieldKills >= 1);
  // 보스도 장판에서 탄다
  const bossNight = weaverNight();
  spawnBoss(bossNight);
  const boss = bossNight.boss;
  boss.state = 'walk';
  boss.x = 800;
  boss.y = 900;
  boss.speed = 0;
  const hp0 = boss.hp;
  placeHead(bossNight, 800, 1000);
  tick(bossNight, 4.5, walkPath(circlePath(800, 900, 100)));
  const before = boss.hp;
  tick(bossNight, 1, { x: 0, y: 0 });
  assert.ok(boss.hp < before, `보스가 장판에서 탄다(${hp0} → ${before} → ${boss.hp})`);
  // 상한: 4번 닫으면 가장 오래된 장판이 꺼진다
  const many = weaverNight();
  many.cards.owned.fieldTime = 2; // 10초 타게(4번 닫는 동안 첫 장판이 꺼지지 않게)
  for (let i = 0; i < 4; i++) {
    placeHead(many, 300 + i * 140, 560);
    tick(many, 3, walkPath(circlePath(300 + i * 140, 500, 55)));
  }
  assert.equal(many.thread.loops.length, WEAVER.fieldMax, '동시에 3개');
});

test('v0.17 다올 빛 결계: 곁 34 안으로 들어온 나방은 밀려나 닿지 못한다(가만히 서 있어도) · 피오(기본)는 맞는다', () => {
  const state = weaverNight();
  placePlayer(state, 500, 900);
  const hearts = state.player.hearts;
  for (let i = 0; i < 6; i++) spawnEnemy(state, 'moth', 500 + Math.cos(i) * 120, 900 + Math.sin(i) * 120);
  tick(state, 4, { x: 0, y: 0 }, { keepAlive: false });
  assert.equal(state.player.hearts, hearts, '결계가 나방을 막는다');
  const pio = skipPractice(quietNight({ firstNight: false, experiment: 'thread', seed: 3 }));
  placePlayer(pio, 500, 900);
  for (let i = 0; i < 6; i++) spawnEnemy(pio, 'moth', 500 + Math.cos(i) * 120, 900 + Math.sin(i) * 120);
  tick(pio, 4, { x: 0, y: 0 }, { keepAlive: false });
  assert.ok(pio.player.hearts < hearts, '결계가 없으면 맞는다');
});

test('v0.17 다올 연습: 점선 원 연습(kind thread)이 나오고, 감으면 장판이 깔리며 practiceDone', () => {
  const state = startNight({ seed: 9, night: 'orchard', firstNight: false, event: null, slot80: 'dodam', experiment: 'weaver' });
  const events = [];
  for (let i = 0; i < 60 * 8 && !first(events, 'practiceDone'); i++) {
    const pr = state.practice;
    let input = { x: 0, y: 0 };
    if (pr && pr.phase === 'show') {
      const dx = state.player.x - pr.x;
      const dy = state.player.y - pr.y;
      const d = Math.hypot(dx, dy) || 1;
      const radial = (pr.r - d) / pr.r;
      input = d > pr.r + 10 ? { x: -dx / d, y: -dy / d } : { x: -dy / d + (dx / d) * radial * 1.5, y: dx / d + (dy / d) * radial * 1.5 };
    }
    if (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
    stepNight(state, 1 / 60, input);
    events.push(...drainEvents(state));
  }
  assert.equal(first(events, 'practiceStart').kind, 'thread');
  assert.ok(first(events, 'practiceDone'), '연습 성공');
  assert.ok(all(events, 'emberRing').some(e => e.field), '장판');
  assert.equal(runSummary(state).experiment.id, 'weaver');
});

// ───────────────────────── v0.18 캐릭터와 무기(PM 기본 검사; 경계 검사는 roster-qa.test.js) ─────────────────────────
test('v0.18 도담: 사격 없음 · 하트 6 · 포탑 1단계로 시작 · 0.8초쯤 발밑에 첫 포탑, 사거리 안 적을 쏜다', () => {
  const state = skipPractice(quietNight({ firstNight: false, experiment: 'builder', seed: 4 }));
  assert.equal(state.player.maxHearts, 6);
  assert.equal(state.cards.owned.turret, 1);
  assert.equal(hudSnapshot(state).autoFire, false);
  assert.equal(hudSnapshot(state).character, 'dodam');
  placePlayer(state, 500, 900);
  state.player.fireCd = 0;
  const moth = spawnEnemy(state, 'moth', 640, 900, { ...FROZEN, hp: 9999, maxHp: 9999 });
  const events = tick(state, 2, { x: 0, y: 0 }, { noFire: false });
  assert.equal(all(events, 'shot').length, 0, '도담은 직접 쏘지 않는다');
  const placed = first(events, 'buildPlaced');
  assert.ok(placed && placed.kind === 'turret', '첫 포탑');
  assert.ok(all(events, 'turretShot').length >= 2, '포탑이 쏜다');
  assert.ok(moth.hp < 9999, '포탑 탄이 맞는다');
});

test('v0.18 피오 무기: 반딧불은 적을 쫓아 날아가 맞고(firefly 처치) · 회전 등불은 피오 둘레를 돌며 닿은 적을 때린다', () => {
  const state = quietNight({ firstNight: false, seed: 4 });
  placePlayer(state, 500, 900);
  state.cards.owned.firefly = 1;
  // 피오 옆이 아니라 위쪽 비스듬히(곧게 날리면 빗나간다) 체력 12 나방
  const target = spawnEnemy(state, 'moth', 620, 760, { ...FROZEN, hp: 12, maxHp: 12 });
  const events = tick(state, 3, { x: 0, y: 0 });
  assert.ok(first(events, 'fireflies'), '반딧불 발사');
  assert.ok(target.dead, '유도해서 맞혔다');
  assert.ok(state.stats.byCause.firefly >= 1);
  const orbitNight = quietNight({ firstNight: false, seed: 4 });
  placePlayer(orbitNight, 500, 900);
  orbitNight.cards.owned.orbit = 1;
  const near = spawnEnemy(orbitNight, 'moth', 552, 886, { ...FROZEN, hp: 9999, maxHp: 9999 });
  const orbitEvents = tick(orbitNight, 2, { x: 0, y: 0 });
  assert.equal(orbitNight.orbiters.length, 2);
  assert.ok(all(orbitEvents, 'orbitHit').length >= 2, '등불이 닿는다');
  assert.ok(near.hp < 9999);
});

test('v0.18 다올 장판 무기: 얼음 장판이면 고리를 닫을 때 안의 적이 언다 · 번개 장판이면 장판에 번개가 내려쳐 튄다', () => {
  const state = weaverNight();
  state.cards.owned.iceField = 1;
  state.cards.owned.zapField = 1;
  const moths = cluster(state, 500, 500, 4, { hp: 9999 });
  placeHead(state, 500, 560);
  const events = tick(state, 3, walkPath(circlePath(500, 500, 60)));
  const freeze = first(events, 'freeze');
  assert.ok(freeze && freeze.count >= 4, '언다');
  assert.ok(moths.every(moth => moth.frozenUntil > 0));
  const ring = first(events, 'emberRing');
  assert.equal(ring.ice, 1);
  assert.equal(ring.zap, 1);
  const zaps = all(tick(state, 2, { x: 0, y: 0 }), 'fieldZap');
  assert.ok(zaps.length >= 2, `번개 ${zaps.length}`);
  assert.ok(zaps.some(zap => zap.points.length >= 2), '가까운 적으로 튄다');
});

test('v0.18 카드: 무기 카드는 그 캐릭터에게만 나오고 3단계까지 오른다(3단계 설명) · 다올·도담에게 갈래 빛은 없다', () => {
  const seen = { pio: new Set(), weaver: new Set(), builder: new Set() };
  for (const [key, experiment] of [['pio', null], ['weaver', 'weaver'], ['builder', 'builder']]) {
    for (let seed = 1; seed <= 16; seed++) {
      const state = skipPractice(quietNight({ firstNight: false, experiment, seed }));
      state.cards.xformDone = { 3: true, 6: true };
      state.level = 2;
      state.cards.pendingLevels = 1;
      tick(state, 1.2);
      for (const card of state.cards.offer || []) seen[key].add(card.id);
    }
  }
  assert.ok(seen.pio.has('firefly') || seen.pio.has('orbit'), `피오 무기 ${[...seen.pio]}`);
  assert.ok(!seen.pio.has('turret') && !seen.pio.has('iceField'));
  assert.ok(seen.weaver.has('iceField') || seen.weaver.has('zapField'), `다올 무기 ${[...seen.weaver]}`);
  assert.ok(seen.builder.has('mine') || seen.builder.has('totem') || seen.builder.has('turret'), `도담 무기 ${[...seen.builder]}`);
  // v0.19: 꼬리 등불은 구조대 아이템이라 모든 캐릭터에게 나온다(빛탄만 피오 무기)
  for (const key of ['weaver', 'builder']) assert.ok(!seen[key].has('split'), key);
  // 3단계: 2단계를 가진 반딧불은 3단계 설명으로 나온다
  const state = quietNight({ firstNight: false, seed: 3 });
  state.cards.owned.firefly = 2;
  let line3 = null;
  for (let i = 0; i < 30 && !line3; i++) {
    state.cards.pendingLevels = 1;
    state.level = 2;
    tick(state, 1.2);
    const card = (state.cards.offer || []).find(item => item.id === 'firefly');
    if (card) line3 = card;
    if (state.cards.offer) chooseCard(state, state.cards.offer[0].id === 'firefly' ? state.cards.offer[1]?.id || 'rest' : state.cards.offer[0].id);
    state.cards.owned.firefly = 2;
  }
  assert.ok(line3, '반딧불 3단계 카드');
  assert.equal(line3.level, 3);
  assert.equal(line3.max, ITEM_BY_ID.firefly.max); // v0.21(Core-W): 무기는 5단계까지
  assert.match(line3.line, /4마리/);
});
