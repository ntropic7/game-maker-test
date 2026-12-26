// v0.15 "엄지가 무기" 실험 QA 경계 검사: A 빛실 올가미 · B 불씨 심지(설계: docs/design/afterlight-v015-verb-first.md).
// PM 기본 검사(exp-core.test.js)가 다루지 않은 규칙과 가장자리를 본다. 결함 재현은 { todo: 'X#' }로 남긴다.
// 연습 무리(1.2초)가 주제가 아닌 검사는 연습을 끝난 것으로 두고 시작한다(skipPractice). 수치는 config에서 읽는다.
// 봇 결과는 재미의 증거가 아니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnEnemy } from '../../src/core/enemies.js';
import { spawnBoss } from '../../src/core/boss.js';
import { damageBoss } from '../../src/core/damage.js';
import { threadMax } from '../../src/core/thread.js';
import { fuseMax } from '../../src/core/heat.js';
import { forceGoldWindow } from '../../src/core/lighthouse.js';
import { startNight, stepNight, drainEvents, chooseCard, runSummary, hudSnapshot, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { THREAD, HEAT, EXPERIMENT, PLAYER, ENEMIES, XFORM_CARDS, VERB_CARDS, WORLD } from '../../src/core/config.js';
import { quietNight, placePlayer, addLine, FROZEN, first, all } from './helpers12.js';
import { tick, walkPath } from './helpers13.js';

// 연습 무리를 끝난 것으로 둔다(PM 기본 검사와 같은 방식). 연습이 주제인 검사는 쓰지 않는다.
function skipPractice(state) {
  state.practice = { kind: state.experiment, phase: 'done', x: 0, y: 0, r: 0, ax: 0, ay: 0, bx: 0, by: 0, ids: [], left: 0, count: 0, startedAt: 0, slowUntil: -1, endedAt: 0 };
  return state;
}
const threadNight = (seed = 3) => skipPractice(quietNight({ firstNight: false, experiment: 'thread', seed }));
const grazeNight = (seed = 3) => skipPractice(quietNight({ firstNight: false, experiment: 'graze', seed }));
function placeHead(state, x, y) {
  placePlayer(state, x, y);
  if (state.thread) {
    state.thread.points = [{ x, y, d: state.thread.walked }];
    state.thread.hx = x;
    state.thread.hy = y;
  }
  if (state.heat) state.heat.path = [{ x, y, d: state.heat.walked }];
}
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
const SOLID = { ...FROZEN, hp: 99999, maxHp: 99999 };
const closedWithin = (state, seconds, input) => {
  let closed = null;
  const events = tick(state, seconds, input, { onTick: (s, ev) => { closed = closed || first(ev, 'loopClosed'); return Boolean(closed); } });
  return { closed, events };
};

// ───────────────────────── 공통: 자동 사격 없음 ─────────────────────────

test('v0.16 자동 사격: 실험 판도 기본 판처럼 피오·줄 주민이 쏜다 · 연습 무리(조는 나방)는 어떤 탄도 맞지 않는다 · HUD autoFire', () => {
  assert.equal(EXPERIMENT.autoFire, true);
  for (const experiment of ['thread', 'graze', null]) {
    const state = quietNight({ firstNight: false, experiment, seed: 4 });
    if (experiment) skipPractice(state);
    addLine(state, 4);
    placePlayer(state, 500, 900);
    for (const v of state.line) v.fireCd = 0;
    state.player.fireCd = 0;
    spawnEnemy(state, 'biter', 640, 900, SOLID);
    spawnEnemy(state, 'moth', 580, 900, SOLID);
    const seen = new Set();
    tick(state, 2, { x: 0, y: 0 }, { noFire: false, onTick: s => { for (const shot of s.shots) seen.add(shot); return false; } });
    const from = id => [...seen].filter(shot => shot.from === id).length;
    assert.ok(from('pio') > 0 && from('villager') > 0, `${experiment}: 쏜다(피오 ${from('pio')}, 주민 ${from('villager')})`);
    assert.equal(hudSnapshot(state).autoFire, true);
  }
  // 연습 무리: 사거리 안이어도 과녁이 아니고, 탄이 지나간다
  const state = startNight({ seed: 6, night: 'orchard', firstNight: false, event: null, slot80: 'dodam', experiment: 'thread' });
  tick(state, 1.4, { x: 0, y: 0 }, { noFire: false });
  const practice = state.enemies.filter(enemy => enemy.practice);
  assert.equal(practice.length, EXPERIMENT.practice.ring.count);
  state.player.x = practice[0].x - 90;
  state.player.y = practice[0].y;
  state.player.fireCd = 0;
  tick(state, 2, { x: 0, y: 0 }, { noFire: false });
  assert.ok(practice.every(moth => !moth.dead && moth.hp === moth.maxHp), '연습 나방은 탄에 다치지 않는다');
});

test('실험 판 바탕: 과수원·사건 없음 · 튜토리얼 판과 엉뚱한 id는 실험이 아니다', () => {
  for (const exp of ['thread', 'graze']) {
    const state = startNight({ seed: 4, firstNight: false, night: 'ferry', event: 'market', experiment: exp });
    assert.equal(state.night.id, 'orchard');
    assert.equal(state.event, null);
    assert.equal(state.experiment, exp);
  }
  for (const options of [{ firstNight: true, experiment: 'thread' }, { experiment: 'nonsense' }, { experiment: 'graze', firstNight: true }]) {
    const state = startNight({ seed: 11, firstNight: false, ...options });
    assert.equal(state.experiment, null);
    assert.equal(state.thread, undefined);
    assert.equal(state.heat, undefined);
    assert.equal(hudSnapshot(state).autoFire, true);
  }
});

// ───────────────────────── 연습 무리 ─────────────────────────

// 피오 (300,1000) · 등대 (500,700): 연습 자리는 피오 옆 150, 등대 방향과 수직(맵 안쪽 여유가 큰 쪽)이라 시드와 무관하게 정해진다.
function practiceNight(experiment, seed = 5) {
  const state = quietNight({ firstNight: false, experiment, seed });
  placePlayer(state, 300, 1000);
  if (state.thread) placeHead(state, 300, 1000);
  return state;
}

test('연습 무리 A: 1.2초에 피오 옆 150에 조는 나방 8마리(가운데 1 + 반지름 22 둘레 7)와 점선 원(반지름 64) · 실험 끈 판·튜토리얼 판에는 없다', () => {
  const state = practiceNight('thread');
  const events = tick(state, EXPERIMENT.practice.at + 0.1);
  const start = first(events, 'practiceStart');
  assert.ok(start, '연습 시작');
  assert.ok(start.t >= EXPERIMENT.practice.at && start.t < EXPERIMENT.practice.at + 2 * STEP, `시각 ${start.t}`);
  assert.equal(start.kind, 'thread');
  assert.equal(start.count, EXPERIMENT.practice.ring.count);
  assert.equal(start.r, EXPERIMENT.practice.ring.guideR);
  assert.ok(Math.abs(Math.hypot(start.x - 300, start.y - 1000) - EXPERIMENT.practice.distance) < 2, '피오 옆 150');
  const moths = state.enemies.filter(e => e.practice);
  assert.equal(moths.length, EXPERIMENT.practice.ring.count);
  const radii = moths.map(m => Math.hypot(m.x - start.x, m.y - start.y)).sort((a, b) => a - b);
  assert.ok(radii[0] < 1, '가운데 1마리');
  for (const r of radii.slice(1)) assert.ok(Math.abs(r - EXPERIMENT.practice.ring.r) < 1.5, `둘레 ${r}`);
  assert.deepEqual(hudSnapshot(state).practice, { kind: 'thread', phase: 'show', left: moths.length, count: moths.length });
  // 실험 끈 판과 튜토리얼 판에는 연습이 없다
  for (const options of [{ experiment: null }, { firstNight: true, experiment: 'thread' }]) {
    const other = quietNight({ firstNight: false, seed: 5, ...options });
    const ev = tick(other, 2);
    assert.equal(first(ev, 'practiceStart'), undefined);
    assert.ok(!other.practice);
    assert.equal(hudSnapshot(other).practice, null);
  }
});

test('연습 무리: 조는 나방은 움직이지 않고 닿아도 아프지 않으며, 빛실에 엉키거나 끌리지 않는다', () => {
  const state = practiceNight('thread');
  tick(state, EXPERIMENT.practice.at + 0.1);
  const moths = state.enemies.filter(e => e.practice);
  const before = moths.map(m => ({ x: m.x, y: m.y }));
  // 피오를 연습 나방 위에 세우고 그 둘레를 왔다 갔다 한다(실이 나방 위를 지나간다)
  const target = moths[1];
  placePlayer(state, target.x, target.y);
  const hearts = state.player.hearts;
  const events = tick(state, 3, s => ({ x: Math.sin(s.t * 4), y: Math.cos(s.t * 3) }), { keepAlive: false });
  assert.equal(state.player.hearts, hearts, '하트 그대로');
  assert.equal(all(events, 'playerHit').length + all(events, 'threadShield').length, 0, '피격 없음');
  moths.forEach((m, i) => {
    if (m.dead) return; // 우연히 감겨 터졌으면(정상) 위치 비교는 하지 않는다
    assert.ok(Math.hypot(m.x - before[i].x, m.y - before[i].y) < 1e-9, `나방 ${i} 그대로`);
    assert.ok(!(m.tangledUntil > 0), '엉킴 없음');
    assert.equal(m.lured || false, false, '유인 없음');
  });
});

test('연습 무리 A: 점선 원을 따라 한 바퀴 돌면 고리 하나로 8마리가 모두 터지고 practiceDone(6초 안)', () => {
  const state = practiceNight('thread');
  addLine(state, 2);
  const ev0 = tick(state, EXPERIMENT.practice.at + 0.05);
  const start = first(ev0, 'practiceStart');
  const p = state.practice;
  // 점선 원(반지름 64) 위 가장 가까운 점에서 시작해 한 바퀴 조금 넘게
  const a0 = Math.atan2(state.player.y - p.y, state.player.x - p.x);
  const events = tick(state, 8, walkPath(circlePath(p.x, p.y, p.r, 1.15, a0)), { onTick: (s, ev) => Boolean(first(ev, 'practiceDone')) });
  const done = first(events, 'practiceDone');
  assert.ok(done, '연습 성공');
  assert.equal(done.kills, start.count);
  assert.equal(state.practice.phase, 'done');
  assert.ok(state.enemies.every(e => !e.practice));
  assert.equal(first(events, 'loopClosed').kills, start.count, '고리 하나로');
  assert.ok(done.t - start.t < 6, `연습 시간 ${(done.t - start.t).toFixed(1)}초`);
  assert.equal(hudSnapshot(state).practice.phase, 'done');
  assert.equal(runSummary(state).experiment.loops >= 1, true);
});

test(`연습 무리: ${EXPERIMENT.practice.timeout}초까지 못 잡으면 practiceMissed, 남은 나방이 깨어나 움직인다`, () => {
  const state = practiceNight('thread');
  const events = tick(state, EXPERIMENT.practice.timeout + 0.2);
  const missed = first(events, 'practiceMissed');
  assert.ok(missed, '놓침');
  assert.ok(missed.t >= EXPERIMENT.practice.timeout && missed.t < EXPERIMENT.practice.timeout + 2 * STEP, `시각 ${missed.t}`);
  assert.equal(missed.left, EXPERIMENT.practice.ring.count);
  assert.equal(first(events, 'practiceDone'), undefined);
  assert.equal(state.practice.phase, 'missed');
  // 9초 시작 나방 떼도 나오므로 연습 나방(practice.ids)만 본다
  const woke = state.enemies.filter(e => state.practice.ids.includes(e.id));
  assert.equal(woke.length, EXPERIMENT.practice.ring.count);
  assert.ok(woke.every(m => !m.practice));
  const before = woke.map(m => ({ x: m.x, y: m.y }));
  tick(state, 0.5);
  assert.ok(woke.some((m, i) => Math.hypot(m.x - before[i].x, m.y - before[i].y) > 5), '깨어난 나방이 움직인다');
});

test('연습 무리 B: 2줄 × 4마리 통로(줄 사이 56·간격 30), 입구→출구로 지나가면 준비(ready)·시간 ×0.5 · 떼면 통로 나방이 모두 터져 practiceDone', () => {
  const state = practiceNight('graze');
  addLine(state, 2);
  const ev0 = tick(state, EXPERIMENT.practice.at + 0.05);
  const start = first(ev0, 'practiceStart');
  assert.equal(start.kind, 'graze');
  const spec = EXPERIMENT.practice.corridor;
  assert.equal(start.count, spec.perRow * 2);
  // 통로 축(입구→출구)에서 나방까지 옆 거리 = 줄 사이의 절반
  const p = state.practice;
  const ax = p.bx - p.ax;
  const ay = p.by - p.ay;
  const al = Math.hypot(ax, ay);
  const moths = state.enemies.filter(e => e.practice);
  for (const m of moths) {
    const off = Math.abs(((m.x - p.ax) * ay - (m.y - p.ay) * ax) / al);
    assert.ok(Math.abs(off - spec.gap / 2) < 1.5, `옆 거리 ${off.toFixed(1)}`);
  }
  let ready = null;
  const walk = walkPath([{ x: p.ax, y: p.ay }, { x: p.bx, y: p.by }], 6);
  const events = tick(state, 5, walk, { onTick: (s, ev) => { ready = ready || first(ev, 'practiceReady'); return Boolean(ready); } });
  assert.ok(ready, `준비(열기 ${state.heat.value.toFixed(0)})`);
  assert.equal(state.practice.phase, 'ready');
  assert.equal(state.timeScale, EXPERIMENT.practice.slowScale, '느린 시간');
  assert.equal(hudSnapshot(state).heat.hint, true, '"손을 떼면 펑!" 안내');
  // 연습 나방 스침은 +8이고 초당 상한이 없다(한 번 지나가면 준비된다)
  const gains = all(events, 'graze').map(e => e.gain);
  assert.ok(gains.length >= 4 && gains.every(g => g === EXPERIMENT.practice.grazeGain), `스침 ${gains}`);
  const out = tick(state, 1.5, s => ({ x: 0, y: 0, released: s.t < ready.t + 0.05 }), { onTick: (s, ev) => Boolean(first(ev, 'practiceDone')) });
  assert.ok(first(out, 'releaseWave'), '떼기');
  const done = first(out, 'practiceDone');
  assert.ok(done, '연습 성공');
  assert.equal(done.kills, start.count);
  assert.equal(state.timeScale, 1, '떼면 원래 빠르기');
  assert.equal(state.practice.phase, 'done');
});

test(`연습 무리 B: 준비된 채 떼지 않으면 느린 시간(×${EXPERIMENT.practice.slowScale})은 게임 시간 ${EXPERIMENT.practice.slowMax}초 안에 끝난다 · 연습 스침은 1초 창 상한(${HEAT.maxPerSecond}) 밖`, () => {
  const state = practiceNight('graze');
  addLine(state, 2);
  tick(state, EXPERIMENT.practice.at + 0.05);
  const p = state.practice;
  let readyAt = null;
  let normalAt = null;
  let slowTicks = 0;
  tick(state, 8, walkPath([{ x: p.ax, y: p.ay }, { x: p.bx, y: p.by }], 6), {
    onTick: (s, ev) => {
      if (!readyAt && first(ev, 'practiceReady')) readyAt = s.t;
      if (s.timeScale !== 1) slowTicks++;
      if (readyAt && normalAt === null && s.timeScale === 1) normalAt = s.t;
      return normalAt !== null;
    },
  });
  assert.ok(readyAt !== null, '준비');
  assert.ok(normalAt !== null, '느린 시간이 끝난다');
  assert.ok(normalAt - readyAt <= EXPERIMENT.practice.slowMax + STEP, `느린 시간 ${(normalAt - readyAt).toFixed(2)}초(게임 시간)`);
  assert.ok(slowTicks > 0);
  // 연습 스침(+8)은 상한 기록(heat.recent)에 들어가지 않는다
  assert.ok(state.heat.recent.every(g => g.g !== EXPERIMENT.practice.grazeGain), '연습 스침은 상한 밖');
});

// ───────────────────────── A 빛실 올가미 ─────────────────────────

test(`v0.16 A 실 수명: 최근 ${THREAD.lifetime}초 + 줄 1명마다 ${THREAD.lifetimePerVillager}초(최대 +${THREAD.lifetimeVillagerMax}) + 긴 빛실 단계마다 ${THREAD.lifetimePerLevel}초 · 줄 0명이어도 반지름 60 원이 닫힌다`, () => {
  const state = threadNight();
  const cap = life => Math.min(THREAD.hardCap, life * PLAYER.speed);
  assert.equal(threadMax(state), cap(THREAD.lifetime));
  addLine(state, 6);
  assert.equal(threadMax(state), cap(THREAD.lifetime + 6 * THREAD.lifetimePerVillager));
  addLine(state, 14);
  assert.equal(threadMax(state), cap(THREAD.lifetime + THREAD.lifetimeVillagerMax), '줄 몫 최대');
  state.cards.owned.threadLong = 2;
  assert.equal(threadMax(state), cap(THREAD.lifetime + THREAD.lifetimeVillagerMax + 2 * THREAD.lifetimePerLevel), '긴 빛실 2단계(길이 상한 안)');
  const lonely = threadNight();
  const moths = cluster(lonely, 500, 500, 4);
  placeHead(lonely, 500, 560);
  const { closed } = closedWithin(lonely, 6, walkPath(circlePath(500, 500, 60)));
  assert.ok(closed, '줄 0명 고리');
  assert.equal(closed.kills, 4);
  assert.ok(moths.every(m => m.dead));
});

test('v0.16 A 실은 시간으로 사라진다: 오래 걸어도 최근 수명만큼만 남고, 멈춰 있으면 수명이 지난 점이 모두 버려진다', () => {
  const state = threadNight();
  placeHead(state, 60, 300);
  tick(state, 7, { x: 1, y: 0 }); // 약 1225 걷기(맵 오른쪽 끝에서 멈춤 포함)
  const life = THREAD.lifetime;
  assert.ok(state.thread.points.every(point => state.t - (point.t ?? state.t) <= life + 1e-6), '수명 안의 점만');
  assert.ok(state.thread.length <= life * PLAYER.speed + THREAD.step * 4, `실 ${state.thread.length}`);
  tick(state, life + 0.5, { x: 0, y: 0 });
  assert.ok(state.thread.points.length <= 2, `멈추면 사라진다(${state.thread.points.length}점)`);
});

test('A 교차 닫힘: 머리가 자기 실의 오래된 선분을 가로지르면 근처에 오래된 점이 없어도 그 교차점에서 닫힌다 · 안쪽 적만 터진다', () => {
  const state = threadNight();
  addLine(state, 8); // 상한 660
  // 직접 깐 실: A(400,400) → B(400,600) → C(550,600) → D(550,500) → E(450,500). 선분 AB에는 점이 양 끝뿐이다(가로지를 자리 근처에 점이 없다).
  const pts = [{ x: 400, y: 400, d: 0 }, { x: 400, y: 600, d: 200 }, { x: 550, y: 600, d: 350 }, { x: 550, y: 500, d: 450 }, { x: 450, y: 500, d: 550 }];
  placePlayer(state, 450, 500);
  Object.assign(state.thread, { points: pts, walked: 550, hx: 450, hy: 500, closeCd: 0 });
  const inside = spawnEnemy(state, 'moth', 480, 560, { ...FROZEN, hp: 9, maxHp: 9 });
  const outside = spawnEnemy(state, 'moth', 330, 560, { ...FROZEN, hp: 9, maxHp: 9 });
  const { closed } = closedWithin(state, 1.2, { x: -1, y: 0 });
  assert.ok(closed, '교차로 닫힘');
  assert.ok(Math.abs(closed.poly[0].x - 400) <= 1 && Math.abs(closed.poly[0].y - 500) <= 1, `교차점에서 시작(${JSON.stringify(closed.poly[0])})`);
  assert.ok(state.player.x < 400 && state.player.x > 380, `가로지른 직후(${state.player.x.toFixed(1)})`);
  assert.ok(closed.area > 14000 && closed.area < 16500, `넓이 ${closed.area}(150 × 100 사각형)`);
  assert.ok(inside.dead, '안쪽 적');
  assert.ok(!outside.dead, '바깥 적');
  assert.equal(state.thread.points.length, 1, '닫힌 실은 지워진다');
});

test(`A 최소 고리: 둘레 ${THREAD.minLength} · 넓이 ${THREAD.minArea} — 반지름 30 원은 닫히고, 같은 선 왕복·직선은 닫히지 않는다(실은 그대로)`, () => {
  const small = threadNight();
  addLine(small, 2);
  placeHead(small, 500, 530);
  const { closed } = closedWithin(small, 4, walkPath(circlePath(500, 500, 30, 1.3)));
  assert.ok(closed, '반지름 30(넓이 약 2800)');
  assert.ok(closed.area >= THREAD.minArea);
  const flat = threadNight();
  addLine(flat, 12);
  placeHead(flat, 120, 300);
  assert.equal(all(tick(flat, 3, { x: 1, y: 0 }), 'loopClosed').length, 0, '직선');
  assert.equal(all(tick(flat, 3, { x: -1, y: 0 }), 'loopClosed').length, 0, '왕복(넓이 0)');
  assert.ok(flat.thread.points.length > 20, '실은 그대로');
});

test('A 큰 원·지그재그는 닫히지 않는다: 한 바퀴가 실 수명보다 오래 걸리면 오래된 점이 사라져 닫을 수 없다', () => {
  const zig = threadNight();
  addLine(zig, 6);
  placeHead(zig, 100, 300);
  const pts = [];
  for (let i = 0; i < 12; i++) pts.push({ x: 100 + i * 60, y: 300 + (i % 2 ? 80 : 0) });
  assert.equal(all(tick(zig, 12, walkPath(pts)), 'loopClosed').length, 0, '지그재그');
  const big = threadNight();
  addLine(big, 2); // 수명 5.2초(최고 속도로 910)
  placeHead(big, 500, 690);
  assert.equal(all(tick(big, 12, walkPath(circlePath(500, 500, 190, 1.3))), 'loopClosed').length, 0, `둘레 1194 > 상한 ${threadMax(big)}`);
});

test(`A 미리 보기: 닫을 수 있는 오래된 점이 ${THREAD.nearDist} 안이면 그 점으로 닫았을 때 안에 들 적을 표시(enemy.inPreview)하고 수를 센다 · HUD · 닫히면 지운다`, () => {
  const state = threadNight();
  addLine(state, 4);
  const inner = cluster(state, 500, 500, 3, { hp: 9 });
  const outer = spawnEnemy(state, 'moth', 700, 500, { ...FROZEN, hp: 9, maxHp: 9 });
  placeHead(state, 500, 560);
  // 원의 85%까지 돌고 멈춘다(아직 닫히지 않는다). v0.16: 실은 수명(약 5초)이 지나면 사라지므로 오래 서 있지 않는다.
  tick(state, 3.2, walkPath(circlePath(500, 500, 60, 0.85)));
  assert.equal(state.stats.exp.loops, 0, '아직 닫히지 않았다');
  tick(state, 0.2, { x: 0, y: 0 });
  const preview = state.thread.preview;
  assert.ok(preview, '미리 보기');
  assert.equal(preview.count, 3, `×${preview.count}`);
  assert.ok(preview.poly.length <= THREAD.previewPolyMax);
  assert.ok(Math.hypot(preview.x - state.player.x, preview.y - state.player.y) <= THREAD.nearDist + 1);
  assert.ok(inner.every(m => m.inPreview === true), '안쪽 적 표시');
  assert.equal(outer.inPreview || false, false, '바깥 적은 표시 없음');
  assert.equal(hudSnapshot(state).thread.preview, 3);
  // 마저 돌아 닫으면 미리 보기가 지워진다
  const { closed } = closedWithin(state, 3, walkPath(circlePath(500, 500, 60, 0.4, Math.PI / 2 + 0.85 * Math.PI * 2)));
  assert.ok(closed);
  assert.equal(closed.kills, 3);
  assert.equal(state.thread.preview, null);
  assert.equal(outer.inPreview || false, false);
  assert.equal(hudSnapshot(state).thread.preview, null);
});

test(`A 빛실 엉킴: 실에 닿은 나방은 ${THREAD.tangle.hold}초 동안 속도 ×${THREAD.tangle.slow} · 실에서 먼 나방은 그대로 · 꼬리물이는 엉키지 않는다`, () => {
  const state = threadNight();
  // 곧은 실 (300,300)~(300,396), 피오는 실 머리(300,396)에 가만히 선다. 실(96)이 유인 문턱(120)보다 짧아 나방은 피오를 쫓는다.
  placePlayer(state, 300, 396);
  const pts = [];
  for (let y = 300; y <= 396; y += 6) pts.push({ x: 300, y, d: y - 300 });
  Object.assign(state.thread, { points: pts, walked: 96, hx: 300, hy: 396 });
  const onThread = spawnEnemy(state, 'moth', 304, 330, { hp: 9999, maxHp: 9999 });
  const free = spawnEnemy(state, 'moth', 620, 330, { hp: 9999, maxHp: 9999 });
  const biter = spawnEnemy(state, 'biter', 294, 312, { hp: 9999, maxHp: 9999, cooldown: 99 });
  const a0 = { x: onThread.x, y: onThread.y };
  const b0 = { x: free.x, y: free.y };
  tick(state, 0.5, { x: 0, y: 0 });
  assert.equal(state.thread.lureOn, false);
  assert.ok(onThread.tangledUntil > state.t - 1e-9, '엉킴이 이어진다');
  const movedTangled = Math.hypot(onThread.x - a0.x, onThread.y - a0.y);
  const movedFree = Math.hypot(free.x - b0.x, free.y - b0.y);
  assert.ok(movedFree > 20, `자유 나방 ${movedFree.toFixed(1)}`);
  assert.ok(movedTangled < movedFree * (THREAD.tangle.slow + 0.1), `엉킨 나방 ${movedTangled.toFixed(1)} vs ${movedFree.toFixed(1)}`);
  assert.ok(!(biter.tangledUntil > 0), '꼬리물이는 엉키지 않는다');
});

test('v0.16 빛실 방패는 꺼져 있다: 실이 길어도 맞으면 하트를 잃고 실은 그대로다(threadSnap 없음)', () => {
  assert.equal(THREAD.shieldAt, Infinity);
  const state = threadNight();
  addLine(state, 2);
  placeHead(state, 200, 900);
  tick(state, 3, { x: 1, y: 0 }); // 약 525 걷기
  const length = state.thread.length;
  assert.ok(length > 420, `실 ${length}`);
  spawnEnemy(state, 'moth', state.player.x, state.player.y, SOLID);
  const events = tick(state, 0.1, { x: 0, y: 0 }, { keepAlive: false });
  assert.equal(state.player.hearts, PLAYER.hearts - 1, '하트를 잃는다');
  assert.equal(first(events, 'threadSnap'), undefined);
  assert.equal(state.stats.exp.snapped, 0);
});

test('A 날선 빛실·연속 배율: 고리 피해 = (기본 + 줄 × n) × (1 + 0.5 × 날선 단계) × 연속 배율', () => {
  const run = (sharp) => {
    const state = threadNight();
    addLine(state, 4);
    state.cards.owned.threadSharp = sharp;
    const target = spawnEnemy(state, 'lump', 500, 500, { ...FROZEN, hp: 99999, maxHp: 99999, cooldown: 99 });
    placeHead(state, 500, 560);
    const { closed } = closedWithin(state, 6, walkPath(circlePath(500, 500, 60)));
    assert.ok(closed);
    return 99999 - target.hp;
  };
  const base = THREAD.damageBase + THREAD.damagePerVillager * 4;
  assert.ok(Math.abs(run(0) - base) < 1e-6, `기본 ${run(0)}`);
  assert.ok(Math.abs(run(2) - base * (1 + 2 * THREAD.sharpPerLevel)) < 1e-6, '날선 2단계');
});

test('A 새벽·쓰러짐 구간: 실 상태가 있어도 예외 없이 끝나고, 그 구간에는 고리가 닫히지 않는다', () => {
  const dead = threadNight();
  addLine(dead, 4);
  placeHead(dead, 500, 500);
  dead.player.hearts = 1;
  spawnEnemy(dead, 'moth', 500, 500, SOLID);
  const out = tick(dead, 8, walkPath(circlePath(500, 500, 60, 2)), { keepAlive: false });
  assert.ok(first(out, 'fallen'), '쓰러짐');
  assert.equal(dead.phase, 'ended');
  assert.equal(all(out, 'loopClosed').length, 0);
  assert.equal(runSummary(dead).experiment.id, 'thread');
  const dawn = threadNight();
  addLine(dawn, 6);
  placeHead(dawn, 500, 560);
  cluster(dawn, 500, 500, 6);
  dawn.phase = 'dawn';
  dawn.endTimer = 0;
  const before = dawn.thread.points.length;
  const ev = tick(dawn, 4, walkPath(circlePath(500, 500, 60, 2)));
  assert.equal(dawn.phase, 'ended');
  assert.equal(all(ev, 'loopClosed').length, 0, '새벽 중에는 닫히지 않는다');
  assert.equal(dawn.thread.points.length, before, '새벽 중 실은 그대로');
});

test('A 카드 창(느린 시간) 중에는 실이 자라지 않고, 창을 닫은 뒤 이어서 걸어도 가짜 고리가 닫히지 않는다', () => {
  const state = threadNight();
  addLine(state, 6);
  placeHead(state, 400, 500);
  state.level = 3;
  state.cards.pendingLevels = 1;
  tick(state, 1.2);
  assert.equal(state.phase, 'cards');
  const pts = state.thread.points.length;
  tick(state, 3, { x: 1, y: 0 }, { autoCards: false });
  assert.equal(state.phase, 'cards');
  assert.equal(state.thread.points.length, pts);
  assert.equal(state.thread.near, 0);
  chooseCard(state, 'ringEmber');
  const out = tick(state, 3, { x: 0, y: 1 });
  assert.equal(all(out, 'loopClosed').length, 0, '카드 창 사이 점프가 고리가 되지 않는다');
  for (const p of state.thread.points) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test('A 당김 고리: 끌려오는 동안 쓰러진 적이 있어도 예외 없이 끝나고 처치는 남은 적만 센다 · 전부 사라져도 고리는 마무리된다', () => {
  const run = (killCount) => {
    const state = threadNight();
    addLine(state, 6);
    state.thread.xform = 'ringPull';
    const moths = cluster(state, 500, 500, 6, { hp: 30 });
    placeHead(state, 500, 560);
    let started = null;
    let done = null;
    tick(state, 8, walkPath(circlePath(500, 500, 60)), {
      onTick: (s, ev) => {
        started = started || first(ev, 'loopPull');
        if (started && !done) for (let i = 0; i < killCount; i++) moths[i].dead = true;
        done = done || ev.find(e => e.type === 'loopClosed' && e.kind === 'pull');
        return Boolean(done);
      },
    });
    return { done, state, started };
  };
  const some = run(2);
  assert.ok(some.started && some.done, '당김 시작과 끝');
  assert.equal(some.done.enemies, 6, '닫는 순간 안의 적은 6');
  assert.equal(some.done.kills, 4, `죽은 2마리를 뺀 4마리만 처치(${some.done.kills})`);
  assert.equal(some.state.thread.pulls.length, 0);
  const none = run(6);
  assert.ok(none.done, '전부 사라져도 마무리');
  assert.equal(none.done.kills, 0);
});

test(`A 불씨 고리는 동시에 ${THREAD.ember.max}개까지: 넘치면 가장 오래된 고리가 끝난다(emberRingEnd)`, () => {
  const state = threadNight();
  addLine(state, 6);
  state.thread.xform = 'ringEmber';
  let maxAlive = 0;
  const rings = [];
  const ends = [];
  for (const [cx, cy] of [[200, 300], [420, 300], [640, 300], [200, 520], [420, 520]]) {
    placeHead(state, cx, cy + 60);
    tick(state, 5, walkPath(circlePath(cx, cy, 60)), {
      onTick: (s, ev) => {
        maxAlive = Math.max(maxAlive, s.thread.loops.length);
        rings.push(...all(ev, 'emberRing'));
        ends.push(...all(ev, 'emberRingEnd'));
        return ev.some(e => e.type === 'loopClosed');
      },
    });
    tick(state, THREAD.cooldown + 0.05, { x: 0, y: 0 });
  }
  assert.equal(rings.length, 5, `불씨 고리 5번 닫힘(${rings.length})`);
  assert.ok(maxAlive <= THREAD.ember.max, `동시 ${maxAlive}`);
  assert.equal(state.thread.loops.length, THREAD.ember.max);
  assert.deepEqual(ends.map(e => e.id), rings.slice(0, 5 - THREAD.ember.max).map(e => e.id), '가장 오래된 고리부터');
});

// v0.19(QA): 감기 피해 배율·기절 시간은 config THREAD.bossWrap(다올 보스전 조정)을 따른다
test(`A 보스 감기: 껍질 배율을 무시하고 고리 피해 ×${THREAD.bossWrap.damageScale} · ${THREAD.bossWrap.window}초 안 두 번이면 ${THREAD.bossWrap.stun}초 기절 · ${THREAD.bossWrap.window}초 넘게 떨어지면 기절하지 않는다`, () => {
  const setup = () => {
    const state = threadNight(5);
    addLine(state, 6);
    spawnBoss(state);
    const boss = state.boss;
    boss.state = 'walk';
    boss.hp = boss.maxHp = 5000;
    const hold = () => { boss.x = 500; boss.y = 400; boss.chargeTimer = 1e9; boss.ashTimer = 1e9; return false; };
    return { state, boss, hold };
  };
  const wrapOnce = (state, hold) => {
    placeHead(state, 500, 460);
    let closed = null;
    const events = tick(state, 6, walkPath(circlePath(500, 400, 60)), { onTick: (s, ev) => { hold(s); closed = closed || first(ev, 'loopClosed'); return Boolean(closed); } });
    return { closed, events };
  };
  const a = setup();
  const w1 = wrapOnce(a.state, a.hold);
  assert.ok(w1.closed, '첫 고리');
  const hit1 = first(w1.events, 'bossHit');
  assert.equal(hit1.cause, 'loop');
  const expected = (THREAD.damageBase + THREAD.damagePerVillager * 6) * THREAD.bossWrap.damageScale;
  assert.equal(hit1.amount, Math.round(expected), `껍질 배율 무시(${hit1.amount} vs ${expected})`);
  assert.equal(a.boss.state, 'walk', '한 번 감으면 기절하지 않는다');
  tick(a.state, 0.5, { x: 0, y: 0 }, { onTick: a.hold });
  const w2 = wrapOnce(a.state, a.hold);
  assert.ok(w2.closed, '두 번째 고리');
  assert.equal(a.boss.state, 'stun', '6초 안 두 번이면 기절');
  assert.ok(a.boss.timer > THREAD.bossWrap.stun - 0.3 && a.boss.timer <= THREAD.bossWrap.stun, `기절 ${a.boss.timer}s`);
  assert.equal(first(w2.events, 'bossStun').by, 'wrap');
  assert.equal(a.state.stats.stunned, 1);
  const b = setup();
  wrapOnce(b.state, b.hold);
  tick(b.state, THREAD.bossWrap.window + 1, { x: 0, y: 0 }, { onTick: b.hold });
  const w2b = wrapOnce(b.state, b.hold);
  assert.ok(w2b.closed);
  assert.notEqual(b.boss.state, 'stun', '6초 넘게 떨어진 두 번은 기절하지 않는다');
  assert.equal(all(w2b.events, 'bossWrapped')[0].count, 1);
});

test('A 보스가 이미 기절 중이면 감기가 기절 시간을 늘리지 않는다', () => {
  const state = threadNight(6);
  addLine(state, 6);
  spawnBoss(state);
  const boss = state.boss;
  boss.state = 'stun';
  boss.timer = 2;
  boss.hp = boss.maxHp = 5000;
  const hold = () => { boss.x = 500; boss.y = 400; boss.chargeTimer = 1e9; boss.ashTimer = 1e9; return false; };
  state.thread.wraps = [state.t - 1];
  placeHead(state, 500, 460);
  let closed = null;
  tick(state, 6, walkPath(circlePath(500, 400, 60)), { onTick: (s, ev) => { hold(); closed = closed || first(ev, 'loopClosed'); return Boolean(closed); } });
  assert.ok(closed);
  assert.ok(boss.timer <= 2, `기절 중 감기는 시간을 늘리지 않는다(${boss.timer})`);
  assert.equal(state.stats.stunned, 0);
});

test(`A 빛실 유인: 실이 ${THREAD.lureMinLength} 이상이면 나방이 실 가운데로 모인다 · 피오가 ${THREAD.lurePlayerRange} 안이면 피오를 쫓는다 · ${THREAD.lureRange} 밖·짧은 실은 유인 없음`, () => {
  const lured = (setup) => {
    const state = threadNight();
    addLine(state, 6);
    placePlayer(state, 500, 900);
    state.thread.points = [];
    for (let y = 300; y <= 600; y += 6) state.thread.points.push({ x: 300, y, d: y - 300 });
    state.thread.walked = 300;
    setup?.(state);
    return state;
  };
  const moveOf = (state, at, steps = 30) => {
    const moth = spawnEnemy(state, 'moth', at.x, at.y, { hp: 9999, maxHp: 9999 });
    const x0 = moth.x;
    const y0 = moth.y;
    for (let i = 0; i < steps; i++) { stepNight(state, STEP, { x: 0, y: 0 }); drainEvents(state); }
    return { dx: moth.x - x0, dy: moth.y - y0, moth };
  };
  const a = lured();
  const ra = moveOf(a, { x: 500, y: 450 });
  assert.ok(a.thread.lureOn, '유인 켜짐');
  assert.ok(ra.dx < -10, `실 쪽(서쪽)으로(dx ${ra.dx.toFixed(1)})`);
  // 피오가 바짝(lurePlayerRange 안) 있으면 피오를 쫓는다: 피오를 나방 바로 아래(거리 lurePlayerRange − 10)에 둔다
  const b = lured(s => placePlayer(s, 500, 450 + THREAD.lurePlayerRange - 10));
  b.thread.points = [];
  for (let y = 300; y <= 600; y += 6) b.thread.points.push({ x: 300, y, d: y - 300 });
  const rb = moveOf(b, { x: 500, y: 450 }, 3);
  assert.ok(rb.dy > 1, `피오 쪽(남쪽)으로(dy ${rb.dy.toFixed(1)})`);
  assert.equal(rb.moth.lured, false, '피오가 바짝 있으면 끌리지 않는다');
  const c = lured();
  const rc = moveOf(c, { x: 300 + THREAD.lureRange + 80, y: 450 });
  assert.ok(rc.dy > 2 || rc.dx > -3, `반경 밖 나방은 피오 쪽(dx ${rc.dx.toFixed(1)}, dy ${rc.dy.toFixed(1)})`);
  // 짧은 실(60): 실이 피오(머리)에서 끝나게 깐다(머리와 실 끝이 떨어져 있으면 첫 틱에 긴 선분이 생긴다)
  const d = lured(s => {
    s.thread.points = [];
    for (let y = 840; y <= 900; y += 6) s.thread.points.push({ x: 500, y, d: y - 840 });
    Object.assign(s.thread, { walked: 60, hx: 500, hy: 900 });
  });
  const rd = moveOf(d, { x: 500, y: 450 });
  assert.equal(d.thread.lureOn, false, '짧은 실은 유인하지 않는다');
  assert.equal(rd.moth.lured, false);
  assert.ok(rd.dy > 2, `피오 쪽(dy ${rd.dy.toFixed(1)})`);
});

// ───────────────────────── B 불씨 심지 ─────────────────────────

test(`B 심지 떼기: 지나온 길을 따라 피오부터 ${HEAT.fuse.blastSpacing}마다 터지고(작은 떼기는 ${HEAT.waveGap}초 간격), 반경 ${HEAT.radiusBase}+${HEAT.radiusPerHeat}h 안 적만 쓰러진다`, () => {
  const state = grazeNight();
  addLine(state, 4);
  placeHead(state, 200, 900);
  // 오른쪽으로 곧게 200 걷는다(심지 상한 320보다 짧다)
  tick(state, 0.2, { x: 1, y: 0 });
  tick(state, 200 / PLAYER.speed, { x: 1, y: 0 });
  tick(state, 0.6, { x: 0, y: 0 }); // 완전히 멈춘다(가감속)
  const startX = state.heat.path[0].x;
  const length = state.player.x - startX;
  const at = { x: state.player.x, y: state.player.y };
  const h = 40;
  const radius = HEAT.radiusBase + HEAT.radiusPerHeat * h;
  const near = spawnEnemy(state, 'moth', at.x - 96, 900 + radius - 4, { ...FROZEN, hp: 9, maxHp: 9 });
  const far = spawnEnemy(state, 'moth', at.x - 96, 900 + radius + 20, { ...FROZEN, hp: 9, maxHp: 9 });
  state.heat.value = h;
  state.heat.lastGrazeAt = state.t;
  const t0 = state.t;
  const events = tick(state, 1, s => ({ x: 0, y: 0, released: s.t < t0 + 0.01 }));
  const wave = first(events, 'releaseWave');
  assert.ok(wave, '떼기');
  assert.equal(wave.big, false);
  assert.equal(wave.points.length, Math.floor(length / HEAT.fuse.blastSpacing + 1e-6) + 1, `점 ${wave.points.length}개(길이 ${length.toFixed(0)})`);
  assert.deepEqual({ x: wave.points[0].x, y: wave.points[0].y }, { x: Math.round(at.x), y: Math.round(at.y) }, '피오 자리부터');
  wave.points.forEach((p, i) => {
    assert.ok(Math.abs(p.y - 900) <= 1, '길 위');
    assert.ok(Math.abs((at.x - p.x) - i * HEAT.fuse.blastSpacing) <= 1, `${i}번째 점 간격`);
    assert.ok(Math.abs(p.delay - i * HEAT.waveGap) < 1e-6, `${i}번째 지연 ${p.delay}`);
  });
  assert.equal(wave.radius, Math.round(radius));
  assert.ok(near.dead, '반경 안');
  assert.ok(!far.dead, '반경 밖');
  assert.equal(state.heat.value, 0);
  assert.equal(state.heat.path.length, 1, '다 탄 심지는 피오 자리부터 다시');
});

test(`B 큰 떼기(열기 ${HEAT.big}+)는 양 끝에서 타들어 온다 · 심지 길이는 ${HEAT.fuse.base}+${HEAT.fuse.perVillager}×줄(최대 ${HEAT.fuse.cap}) + 긴 심지`, () => {
  const state = grazeNight();
  addLine(state, 2);
  assert.equal(fuseMax(state), HEAT.fuse.base + HEAT.fuse.perVillager * 2);
  state.cards.owned.fuseLong = 1;
  assert.equal(fuseMax(state), HEAT.fuse.base + HEAT.fuse.perVillager * 2 + HEAT.fuse.longPerLevel);
  addLine(state, 30);
  assert.equal(fuseMax(state), HEAT.fuse.cap + HEAT.fuse.longPerLevel, '상한');
  const big = grazeNight();
  addLine(big, 2);
  placeHead(big, 100, 900);
  tick(big, 600 / PLAYER.speed, { x: 1, y: 0 }); // 심지 상한(270)보다 길게 걷는다
  tick(big, 0.1, { x: 0, y: 0 });
  big.heat.value = 80;
  big.heat.lastGrazeAt = big.t;
  const t0 = big.t;
  const wave = first(tick(big, 1, s => ({ x: 0, y: 0, released: s.t < t0 + 0.01 })), 'releaseWave');
  assert.equal(wave.big, true);
  const span = wave.points[0].x - wave.points.at(-1).x;
  assert.ok(span <= fuseMax(big) + 1 && span >= fuseMax(big) - HEAT.fuse.blastSpacing - 1, `심지 길이 ${span} ≈ 상한 ${fuseMax(big)}`);
  const last = wave.points.length - 1;
  wave.points.forEach((p, i) => assert.ok(Math.abs(p.delay - Math.min(i, last - i) * HEAT.waveGap) < 1e-6, `${i}번째 지연 ${p.delay}`));
});

test(`B 열기 증가 예산: 어느 1초 창에서도 스침 증가량이 ${HEAT.maxPerSecond}을 넘지 않는다(센 불씨 배율은 상한 전에 곱한다)`, () => {
  for (const fast of [0, 2]) {
    const state = grazeNight();
    state.cards.owned.heatFast = fast;
    placePlayer(state, 100, 800);
    const contact = ENEMIES.moth.radius + PLAYER.hurtRadius;
    for (let i = 0; i < 60; i++) spawnEnemy(state, 'moth', 130 + i * 12, 800 + contact + 8, SOLID);
    const gains = [];
    tick(state, 4, { x: 1, y: 0 }, { onTick: (s, ev) => { for (const e of all(ev, 'graze')) gains.push({ t: e.t, g: e.gain }); return false; } });
    assert.ok(gains.length > 10, `스침 ${gains.length}`);
    assert.ok(gains.every(g => g.g <= HEAT.gain.moth * (1 + HEAT.fastPerLevel * fast) + 1e-9));
    let worst = 0;
    for (let i = 0; i < gains.length; i++) {
      let total = 0;
      for (let j = i; j < gains.length && gains[j].t - gains[i].t < 1 - 1e-9; j++) total += gains[j].g;
      worst = Math.max(worst, total);
    }
    assert.ok(worst <= HEAT.maxPerSecond + 1e-6, `센 불씨 ${fast}단계: 1초 창 최대 증가 ${worst}`);
  }
});

test(`B 식음: 마지막 스침 뒤 ${HEAT.decayDelay}초까지는 그대로, 그 뒤 초당 ${HEAT.decayRate}씩 식는다`, () => {
  const state = grazeNight();
  placePlayer(state, 500, 900);
  state.heat.value = 50;
  state.heat.lastGrazeAt = state.t;
  tick(state, HEAT.decayDelay - 0.1, { x: 0, y: 0 });
  assert.equal(state.heat.value, 50, '아직 그대로');
  tick(state, 1.1, { x: 0, y: 0 });
  assert.ok(Math.abs(state.heat.value - (50 - HEAT.decayRate * 1)) < 0.5, `1초 식음 ${state.heat.value}`);
});

test(`B 준비 안내(liftHint): 열기 ${HEAT.ready} 이상인 채 ${HEAT.hintDelay}초가 지나도 안 떼면 한 번 · 준비가 풀렸다 다시 되면 다시 센다`, () => {
  const state = grazeNight();
  placePlayer(state, 500, 900);
  state.heat.value = 40;
  state.heat.lastGrazeAt = state.t + 100; // 식지 않게
  const events = tick(state, HEAT.hintDelay + 0.3, { x: 0, y: 0 });
  const hints = all(events, 'liftHint');
  assert.equal(hints.length, 1);
  assert.equal(hudSnapshot(state).heat.hint, true);
  state.heat.value = 10; // 준비 풀림
  tick(state, 0.1, { x: 0, y: 0 });
  assert.equal(state.heat.hintAt, -1);
  assert.equal(hudSnapshot(state).heat.hint, false);
  state.heat.value = 40;
  const again = tick(state, HEAT.hintDelay + 0.3, { x: 0, y: 0 });
  assert.equal(all(again, 'liftHint').length, 1, '다시 센다');
});

test('B 카드 창에서는 떼기가 무시되고(기억되지도 않는다), 창이 닫힌 뒤에는 터진다', () => {
  const state = grazeNight();
  placePlayer(state, 500, 900);
  addLine(state, 3);
  state.heat.value = 80;
  state.heat.lastGrazeAt = state.t;
  state.level = 3;
  state.cards.pendingLevels = 1;
  tick(state, 1.2);
  assert.equal(state.phase, 'cards');
  const heatBefore = state.heat.value;
  const out = tick(state, 0.5, { x: 0, y: 0, released: true });
  assert.equal(all(out, 'releaseWave').length, 0, '카드 창에서는 터지지 않는다');
  assert.ok(state.heat.value > 0 && state.heat.value <= heatBefore);
  chooseCard(state, 'emberPouch');
  assert.equal(all(tick(state, 0.5, { x: 0, y: 0 }), 'releaseWave').length, 0, '창 중의 떼기는 쌓여 있지 않는다');
  assert.equal(all(tick(state, 0.2, { x: 0, y: 0, released: true }), 'releaseWave').length, 1);
});

test('B 쓰러짐·새벽 구간에서 released가 와도 예외 없이 무시된다', () => {
  for (const phase of ['fallen', 'dawn']) {
    const state = grazeNight();
    addLine(state, 2);
    state.heat.value = 90;
    state.phase = phase;
    state.endTimer = 0;
    const out = tick(state, 5, { x: 1, y: 0, released: true }, { keepAlive: false });
    assert.equal(all(out, 'releaseWave').length, 0, phase);
    assert.equal(state.phase, 'ended');
    assert.ok(runSummary(state).experiment.id === 'graze');
  }
});

test(`B 큰 떼기가 보스에 닿으면 ${HEAT.bossStun}초 기절 · 보스 피해는 떼기 한 번에 한 번만 · 작은 떼기는 기절 없음 · 이미 기절이면 되돌리지 않는다`, () => {
  const setup = (heat, bossState = 'walk') => {
    const state = grazeNight(8);
    addLine(state, 5);
    placeHead(state, 740, 1000);
    tick(state, 60 / PLAYER.speed + 0.1, { x: 1, y: 0 }); // 심지 점이 여러 개가 되게 조금 걷는다
    tick(state, 0.05, { x: 0, y: 0 });
    spawnBoss(state);
    const boss = state.boss;
    Object.assign(boss, { state: bossState, timer: bossState === 'stun' ? 2.5 : 5, x: state.player.x - 30, y: 960, hp: 5000, maxHp: 5000, chargeTimer: 1e9, ashTimer: 1e9 });
    state.heat.value = heat;
    state.heat.lastGrazeAt = state.t;
    return { state, boss };
  };
  const big = setup(80);
  const t0 = big.state.t;
  const hold = () => { big.boss.x = big.state.player.x - 30; big.boss.y = 960; return false; };
  const out = tick(big.state, 1, s => ({ x: 0, y: 0, released: s.t < t0 + 0.01 }), { onTick: hold });
  assert.ok(first(out, 'releaseWave').points.length >= 3, '심지 점 여러 개');
  assert.equal(first(out, 'bossStun').by, 'release');
  assert.equal(all(out, 'bossHit').filter(e => e.cause === 'release').length, 1, '한 떼기 보스 피해 한 번');
  const small = setup(40);
  const t1 = small.state.t;
  const o2 = tick(small.state, 0.5, s => ({ x: 0, y: 0, released: s.t < t1 + 0.01 }));
  assert.equal(all(o2, 'releaseWave').length, 1);
  assert.notEqual(small.boss.state, 'stun', '작은 떼기는 기절을 걸지 않는다');
  const already = setup(80, 'stun');
  const t2 = already.state.t;
  tick(already.state, 0.45, s => ({ x: 0, y: 0, released: s.t < t2 + 0.01 }));
  assert.ok(already.boss.timer <= 2.5, `이미 기절 중이면 되돌리지 않는다(${already.boss.timer})`);
});

test('B 재덩이 내려찍기 스침: 끝 0.25초 안·반경 밴드·움직이는 중에만 +30, 한 번의 내려찍기에는 한 번 · 밴드는 피격 반경 바깥', () => {
  const hitRadius = ENEMIES.lump.slamRadius + PLAYER.radius * 0.6;
  assert.ok(HEAT.lumpBand[0] >= hitRadius, `밴드 안쪽 ${HEAT.lumpBand[0]} < 피격 반경 ${hitRadius}`);
  const circling = radius => state => {
    const rx = state.player.x - 500;
    const ry = state.player.y - 700;
    const d = Math.hypot(rx, ry) || 1;
    const radial = Math.max(-1, Math.min(1, (radius - d) / 10));
    const x = -ry / d + (rx / d) * radial;
    const y = rx / d + (ry / d) * radial;
    const n = Math.hypot(x, y) || 1;
    return { x: x / n, y: y / n };
  };
  const run = (radius, still = false) => {
    const state = grazeNight();
    const lump = spawnEnemy(state, 'lump', 500, 700, { ...FROZEN, hp: 99999, maxHp: 99999, state: 'telegraph', timer: 0.6 });
    placePlayer(state, 500 + radius, 700);
    const log = [];
    tick(state, 0.55, still ? { x: 0, y: 0 } : circling(radius), { onTick: (s, ev) => { for (const e of ev) if (e.type === 'graze') log.push({ kind: e.kind, gain: e.gain, timer: lump.timer }); return false; } });
    return { lump, grazes: log.filter(e => e.kind === 'lumpSlam') };
  };
  const mid = (HEAT.lumpBand[0] + HEAT.lumpBand[1]) / 2;
  const inBand = run(mid);
  assert.equal(inBand.grazes.length, 1, `밴드 안 +30이 정확히 한 번(${inBand.grazes.length})`);
  assert.equal(inBand.grazes[0].gain, HEAT.gain.lumpSlam);
  assert.ok(inBand.grazes[0].timer <= 0.25 + 1e-6);
  assert.equal(run(HEAT.lumpBand[1] + 40).grazes.length, 0, '밴드 밖');
  assert.equal(run(HEAT.lumpBand[0] - 30).grazes.length, 0, '밴드 안쪽 밖');
  assert.equal(run(mid, true).grazes.length, 0, '정지 상태에서는 없다');
});

test(`B 불씨 방패: 열기 ${HEAT.shieldAt} 이상이면 맞아도 하트가 그대로고 열기만 흩어진다 · 그 아래면 하트도 잃는다 · 방패는 목도리보다 먼저`, () => {
  const hit = (heat, { guard = false, hearts = 5 } = {}) => {
    const state = grazeNight();
    placePlayer(state, 300, 900);
    state.player.hearts = hearts;
    state.player.guard = guard;
    state.heat.value = heat;
    state.heat.lastGrazeAt = state.t;
    spawnEnemy(state, 'moth', 300, 900, SOLID);
    const events = tick(state, 0.1, { x: 0, y: 0 }, { keepAlive: false });
    return { state, events };
  };
  const shielded = hit(HEAT.shieldAt);
  assert.equal(shielded.state.player.hearts, 5, '하트 그대로');
  assert.equal(shielded.state.heat.value, 0);
  assert.equal(first(shielded.events, 'heatLost').shield, true);
  assert.ok(first(shielded.events, 'heatShield'));
  assert.equal(shielded.state.stats.exp.shielded, 1);
  assert.ok(shielded.state.player.inv > 0, '방패 뒤에도 피격 무적');
  const bare = hit(HEAT.shieldAt - 0.5);
  assert.equal(bare.state.player.hearts, 4, '방패 문턱 아래는 하트를 잃는다');
  assert.equal(first(bare.events, 'heatShield'), undefined);
  const both = hit(60, { guard: true, hearts: 1 });
  assert.equal(both.state.player.guard, true, '목도리는 그대로');
  assert.notEqual(both.state.phase, 'fallen');
});

test('B 떼기 무적(HEAT.invuln): 떼는 순간부터 무적 동안 접촉해도 하트를 잃지 않고 방패도 쓰이지 않는다', () => {
  const state = grazeNight();
  placePlayer(state, 300, 900);
  state.heat.value = 40;
  state.heat.lastGrazeAt = state.t;
  const moth = spawnEnemy(state, 'moth', 300, 980, SOLID);
  const events = tick(state, HEAT.invuln - 0.05, s => ({ x: 0, y: 0, released: s.t < 0.02 }), { keepAlive: false, onTick: (s, ev) => { if (first(ev, 'releaseWave')) { moth.x = s.player.x; moth.y = s.player.y; } return false; } });
  assert.ok(first(events, 'releaseWave'));
  assert.equal(state.player.hearts, 5);
  assert.equal(all(events, 'heatShield').length, 0);
  tick(state, 0.6, { x: 0, y: 0 }, { keepAlive: false, onTick: s => { moth.x = s.player.x; moth.y = s.player.y; return false; } });
  assert.equal(state.player.hearts, 4, '무적이 끝나면 접촉으로 하트를 잃는다');
});

// ───────────────────────── 카드 ─────────────────────────

// 보통 카드 창을 여러 번 열어 본다(변신 레벨은 이미 지난 것으로 둔다). pick(offer)가 고를 카드를 정한다.
function offers(state, count, pick) {
  state.cards.xformDone = { 3: true, 6: true };
  const seen = [];
  for (let i = 0; i < count; i++) {
    state.level = 2;
    state.cards.pendingLevels = 1;
    tick(state, 0.8);
    if (state.phase !== 'cards' || !state.cards.offer) continue;
    seen.push(state.cards.offer.map(c => ({ id: c.id, level: c.level, line: c.line })));
    chooseCard(state, pick(state.cards.offer).id);
  }
  return seen;
}

test('카드(실험 판): 보통 카드에 갈래 빛·꼬리 등불이 없고 그 실험의 동작 강화 카드 2장이 나온다 · 다른 실험 카드는 없다 · 실험 끈 판에는 동작 카드가 없다', () => {
  for (const exp of ['thread', 'graze']) {
    const state = exp === 'thread' ? threadNight(7) : grazeNight(7);
    const seen = offers(state, 30, offer => offer.find(c => c.id === 'rest' || c.id === 'knot') || offer[0]).flat();
    const ids = new Set(seen.map(c => c.id));
    for (const banned of EXPERIMENT.excludeCards) assert.ok(!ids.has(banned), `${exp}: ${banned} 없음`);
    for (const card of VERB_CARDS) assert.equal(ids.has(card.id), card.experiment === exp, `${exp}: ${card.id}`);
  }
  const normal = quietNight({ firstNight: false, experiment: null, seed: 7 });
  const ids = new Set(offers(normal, 20, offer => offer[0]).flat().map(c => c.id));
  for (const card of VERB_CARDS) assert.ok(!ids.has(card.id), `일반 밤에 ${card.id} 없음`);
  assert.ok(ids.has('split') || ids.has('tailLantern'), '일반 밤은 사격 카드가 나온다');
});

test('카드(실험 판): 동작 강화 카드는 2단계까지 오르고(둘째 줄 설명) 효과가 붙는다 · 다 오르면 더 나오지 않는다', () => {
  const state = threadNight(9);
  const verb = new Set(VERB_CARDS.filter(c => c.experiment === 'thread').map(c => c.id));
  const seen = offers(state, 40, offer => offer.find(c => verb.has(c.id)) || offer[0]).flat();
  for (const id of verb) {
    assert.equal(state.cards.owned[id], 2, `${id} 2단계`);
    const card = VERB_CARDS.find(c => c.id === id);
    const shown = seen.filter(c => c.id === id);
    assert.ok(shown.some(c => c.level === 1 && c.line === card.line) && shown.some(c => c.level === 2 && c.line === card.line2), `${id} 설명`);
  }
  assert.equal(threadMax(state), Math.min(THREAD.hardCap, (THREAD.lifetime + Math.min(THREAD.lifetimeVillagerMax, THREAD.lifetimePerVillager * state.line.length) + 2 * THREAD.lifetimePerLevel) * PLAYER.speed), '긴 빛실 +3초');
  const after = offers(state, 10, offer => offer[0]).flat();
  assert.ok(after.every(c => !verb.has(c.id)), '다 오른 카드는 더 나오지 않는다');
  // 센 불씨: 스침 열기 ×(1 + 0.4 × 단계)
  const graze = grazeNight();
  graze.cards.owned.heatFast = 1;
  placePlayer(graze, 100, 800);
  spawnEnemy(graze, 'moth', 200, 800 + ENEMIES.moth.radius + PLAYER.hurtRadius + 8, SOLID);
  const g = first(tick(graze, 1, { x: 1, y: 0 }), 'graze');
  assert.ok(Math.abs(g.gain - HEAT.gain.moth * (1 + HEAT.fastPerLevel)) < 1e-9, `센 불씨 ${g.gain}`);
});

test('카드(실험 판): 금빛 창에 별가루 부채(evo:split)·불꼬리 혜성(evo:tailLantern)이 나오지 않는다(기본 카드를 가졌어도)', () => {
  for (const exp of ['thread', 'graze']) {
    const state = exp === 'thread' ? threadNight(12) : grazeNight(12);
    state.cards.owned.split = 1; // 가졌다고 해도
    state.cards.owned.tailLantern = 1;
    const ids = new Set();
    for (let i = 0; i < 12; i++) {
      assert.ok(forceGoldWindow(state, { named: [], kidsAll: false }));
      for (const card of state.cards.offer) ids.add(card.id);
      chooseCard(state, state.cards.offer[0].id);
      tick(state, 0.2);
    }
    for (const banned of EXPERIMENT.excludeGold) assert.ok(!ids.has(banned), `${exp}: ${banned}`);
    assert.ok(ids.size >= 3, `금빛 카드가 나온다(${[...ids]})`);
  }
});

test('변신 카드 레벨 6: 빛실은 달팽이 감기 + 보통 카드 2장 · 스침은 남은 둘 + 보통 카드 1장 · 그 뒤 레벨업은 보통 카드', () => {
  const a = threadNight();
  a.level = 3;
  a.cards.pendingLevels = 1;
  tick(a, 1.2);
  assert.deepEqual(a.cards.offer.map(c => c.id).sort(), ['ringEmber', 'ringPull']);
  chooseCard(a, 'ringEmber');
  a.level = 6;
  a.cards.pendingLevels = 1;
  tick(a, 1.2);
  assert.equal(a.cards.offer.length, 3);
  const kinds = a.cards.offer.map(c => c.kind);
  assert.equal(kinds.filter(k => k === 'xform').length, 1);
  assert.equal(kinds.filter(k => k === 'card').length, 2);
  assert.ok(a.cards.offer.filter(c => c.kind === 'card').every(c => !EXPERIMENT.excludeCards.includes(c.id)), '사격 카드 없음');
  chooseCard(a, 'spiral');
  assert.equal(a.thread.spiral, true);
  assert.equal(a.thread.xform, 'ringEmber');
  const b = grazeNight();
  b.level = 3;
  b.cards.pendingLevels = 1;
  tick(b, 1.2);
  assert.deepEqual(b.cards.offer.map(c => c.id).sort(), ['chainEmber', 'emberPouch', 'fireLane']);
  chooseCard(b, 'emberPouch');
  b.level = 6;
  b.cards.pendingLevels = 1;
  tick(b, 1.2);
  assert.deepEqual(b.cards.offer.filter(c => c.kind === 'xform').map(c => c.id).sort(), ['chainEmber', 'fireLane']);
  assert.equal(b.cards.offer.filter(c => c.kind === 'card').length, 1);
  assert.deepEqual(Object.keys(XFORM_CARDS).sort(), ['chainEmber', 'emberPouch', 'fireLane', 'ringEmber', 'ringPull', 'spiral']);
});

// ───────────────────────── 시작 나방 떼 · 금빛 · 일반 밤 회귀 ─────────────────────────

test('시작 나방 떼: EXPERIMENT.opening 시각·수(피오에서 약 230, 속도 ×0.75), 두 실험 모두에 나오고 일반 밤·튜토리얼에는 없다', () => {
  const seen = (options) => {
    const state = startNight({ seed: 9, firstNight: false, night: 'orchard', event: null, slot80: 'dodam', ...options });
    const swarms = [];
    const last = EXPERIMENT.opening.at(-1).at + 1;
    for (let i = 0; i < 60 * last && state.phase === 'playing'; i++) {
      stepNight(state, STEP, { x: 0, y: 0 });
      for (const e of drainEvents(state)) if (e.type === 'openingSwarm') swarms.push({ ...e, px: state.player.x, py: state.player.y });
      state.player.hearts = state.player.maxHearts;
    }
    return swarms;
  };
  for (const experiment of ['thread', 'graze']) {
    const swarms = seen({ experiment });
    assert.deepEqual(swarms.map(s => s.count), EXPERIMENT.opening.map(o => o.count), experiment);
    swarms.forEach((s, i) => assert.ok(s.t >= EXPERIMENT.opening[i].at && s.t < EXPERIMENT.opening[i].at + 0.1, `${i}번째 ${s.t}`));
    for (const s of swarms) {
      const d = Math.hypot(s.x - s.px, s.y - s.py);
      assert.ok(d > 100 && d < EXPERIMENT.openingDistance + 30, `피오에서 ${Math.round(d)}`);
    }
  }
  assert.deepEqual(seen({ experiment: null }), []);
  assert.deepEqual(seen({ experiment: 'thread', firstNight: true }), [], '튜토리얼 판');
});

test('금빛 문턱(동사별·처치 수): 고리는 쓰러뜨린 EXPERIMENT.loopGold마리부터 · 떼기는 EXPERIMENT.releaseGold마리부터 · 단단해서 못 쓰러뜨리면 아니다', () => {
  const LG = EXPERIMENT.loopGold;
  const RG = EXPERIMENT.releaseGold;
  const loop = (count, hp = 9) => {
    const state = threadNight();
    addLine(state, 8);
    cluster(state, 500, 500, count, { hp, spread: 24 });
    placeHead(state, 500, 568);
    return closedWithin(state, 6, walkPath(circlePath(500, 500, 68))).closed;
  };
  assert.equal(loop(LG - 1).gold, false);
  assert.equal(loop(LG).gold, true);
  const tough = loop(LG + 4, 99999);
  assert.ok(tough.enemies >= LG && tough.gold === false, '못 쓰러뜨리면 금빛 아님');
  const release = (count, hp = 9) => {
    const state = grazeNight();
    addLine(state, 4);
    placePlayer(state, 500, 900);
    for (let i = 0; i < count; i++) spawnEnemy(state, 'moth', 500 + Math.cos(i * 2.4) * (30 + (i % 3) * 12), 900 + Math.sin(i * 2.4) * (30 + (i % 3) * 12), { ...FROZEN, hp, maxHp: hp });
    state.heat.value = 80;
    state.heat.lastGrazeAt = state.t;
    return tick(state, 1, s => ({ x: 0, y: 0, released: s.t < 0.05 }));
  };
  assert.ok(!first(release(RG - 1), 'goldMove'));
  assert.ok(first(release(RG), 'goldMove'));
  assert.ok(!first(release(RG + 2, 99999), 'goldMove'), '맞히기만 해서는 금빛 아님');
});

test('X0 일반 밤 보스: 기절한 보스에 맞는 등대 폭발(burst) 피해는 ×1 그대로 · 빛실 고리·떼기는 껍질 무시, 기절 중 ×3', () => {
  const make = (state = 'stun') => {
    const s = quietNight({ firstNight: false, experiment: null, seed: 5 });
    spawnBoss(s);
    Object.assign(s.boss, { state, timer: 3, hp: 5000, maxHp: 5000 });
    return s;
  };
  assert.equal(damageBoss(make(), 100, 'burst'), 100);
  assert.equal(damageBoss(make(), 100, 'shot'), 300);
  assert.equal(damageBoss(make(), 100, 'loop'), 300);
  assert.equal(damageBoss(make('walk'), 100, 'shot'), 70); // v0.23 PM: 장수풍뎅이 등껍질 ×0.4 → ×0.7(config BOSS.beetleShellMultiplier)
  assert.equal(damageBoss(make('walk'), 100, 'release'), 100);
  assert.equal(damageBoss(make('walk'), 100, 'burst'), 100);
});

test('일반 밤(experiment null): 실험 상태·연습·HUD·사건이 전혀 없고 released 입력도 아무 일 없다', () => {
  for (const options of [{ night: 'orchard' }, { night: 'ferry', event: null, slot80: 'neoul', firstVisit: true }]) {
    const state = startNight({ seed: 11, firstNight: false, ...options });
    assert.equal(state.experiment, null);
    assert.equal(state.thread, undefined);
    assert.equal(state.heat, undefined);
    assert.equal(state.stats.exp, undefined);
    const hud = hudSnapshot(state);
    assert.equal(hud.experiment, null);
    assert.equal(hud.thread, null);
    assert.equal(hud.heat, null);
    assert.equal(hud.practice, null);
    assert.equal(runSummary(state).experiment, null);
  }
  const state = startNight({ seed: 21, firstNight: false, night: 'orchard', event: null, slot80: 'dodam', experiment: null });
  const bot = createBot(STRATEGIES.balanced);
  const bad = new Set(['loopClosed', 'loopPull', 'emberRing', 'starBurst', 'bossWrapped', 'graze', 'heatReady', 'releaseWave', 'releaseHit', 'heatLost', 'chainEmber', 'fireLane', 'goldMove', 'heatCarried', 'practiceStart', 'practiceReady', 'practiceDone', 'practiceMissed', 'liftHint', 'threadSnap', 'threadShield', 'heatShield', 'openingSwarm']);
  const seen = [];
  for (let i = 0; i < 60 * 90 && state.phase !== 'ended'; i++) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    stepNight(state, STEP, { ...bot.input(state), released: i % 40 === 0 });
    for (const e of drainEvents(state)) if (bad.has(e.type)) seen.push(e.type);
  }
  assert.deepEqual(seen, []);
  assert.equal(state.thread, undefined);
  assert.equal(state.practice ?? null, null);
});

test('일반 밤 결정성: 같은 시드·같은 입력이면 판 요약이 두 번 모두 같다(실험 코드가 일반 밤의 rng를 건드리지 않는다)', () => {
  const play = () => {
    const state = startNight({ seed: 77, firstNight: false, night: 'orchard', event: 'market', slot80: 'dodam', experiment: null });
    const bot = createBot(STRATEGIES.balanced);
    for (let i = 0; i < 60 * 100 && state.phase !== 'ended'; i++) {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      stepNight(state, STEP, bot.input(state));
      drainEvents(state);
    }
    const s = runSummary(state);
    return { kills: s.kills, light: s.light, level: s.level, banks: s.banks, drops: s.drops, hearts: state.player.hearts, rng: state.rng.next ? state.rng.next() : null, x: Math.round(state.player.x), y: Math.round(state.player.y) };
  };
  assert.deepEqual(play(), play());
});

// ───────────────────────── 실험 봇(QA 도구) ─────────────────────────

test('실험 봇: 모든 실험 봇이 연습을 성공한다(A 점선 원 돌기, B 통로 지나 ready에서 떼기) · naive 봇은 그 뒤 동작을 일부러 쓰지 않는다', () => {
  for (const [name, experiment] of [['threadLoop', 'thread'], ['threadNaive', 'thread'], ['grazeRelease', 'graze'], ['grazeNaive', 'graze'], ['grazePatient', 'graze']]) {
    const state = startNight({ seed: 303, firstNight: false, night: 'orchard', event: null, slot80: 'dodam', experiment });
    const bot = createBot(STRATEGIES[name]);
    let done = null;
    for (let i = 0; i < 60 * 12 && state.phase !== 'ended' && !done; i++) {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      stepNight(state, STEP, bot.input(state));
      done = drainEvents(state).find(e => e.type === 'practiceDone') || null;
    }
    assert.ok(done, `${name} 연습 성공`);
    assert.ok(done.t < EXPERIMENT.practice.at + 6, `${name} ${done.t.toFixed(1)}초`);
  }
  // 대조군(baseline-bank6)은 실험을 끈 판에서 threadNaive = balanced 이동 + bankAt 6 그대로다
  assert.equal(STRATEGIES.threadNaive.bankAt, 6);
});
