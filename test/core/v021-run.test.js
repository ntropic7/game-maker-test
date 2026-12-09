// v0.21 10분 과수원 3막(Core-R): 막 전환·막 사이 숨 고르기(D5)·새 적(밤거미·도깨비불·멧돼지·새끼 거미)·거미줄 판·
// 중간 보스 2 왕거미·장면표 시각·레벨 곡선·구조 목표·랭크. 설계: docs/design/afterlight-v021-growth.md §3·§5(D5)·§10.2
// 규칙 테스트는 진행자를 멈춘 조용한 밤(quietNight)에서 검사할 것만 직접 놓는다. 막·쉼표는 장면을 켠 밤(sceneNight)에서 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, hudSnapshot, runSummary, chooseCard, claimChest, STEP } from '../../src/core/sim.js';
import { spawnEnemy, spawnElite, steerEnemy, hpCurveScale, actSpeedScale } from '../../src/core/enemies.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { mothRate, bossArriveAt, actBreakOn } from '../../src/core/director.js';
import { damageEnemy, killEnemy } from '../../src/core/damage.js';
import { addWeb, webSlowAt } from '../../src/core/webs.js';
import { missionGoal, computeRank } from '../../src/core/mission.js';
import { levelThresholds, addLight } from '../../src/core/run.js';
import { LIGHT_LEVELS, FIRST_NIGHT_LIGHT_LEVELS, MOTE_VALUES } from '../../src/core/items.js';
import { GROWTH_COPY } from '../../src/core/growthCopy.js';
import { ENEMIES, MIDBOSS, NIGHT_BEATS, TIMELINE, ACTS, ACT_BREAK, MISSION, RANK, DIFFICULTY, PLAYER, ELITE, EVENTS } from '../../src/core/config.js';
import { night, run, clearWorld } from './helpers.js';
import { quietNight, placePlayer, addVillager, first, all, LH } from './helpers12.js';

const near = (a, b, eps = 2 * STEP) => Math.abs(a - b) <= eps;

// 쏘지 않는 조용한 밤
function calmNight(options = {}) {
  const state = quietNight(options);
  state.player.fireCd = 1e9;
  state.events.length = 0;
  return state;
}

// 장면을 켠 밤(평소 나방은 멈춤): 피오는 무적·쏘지 않음, 등대는 꺼지지 않게. 막 사이 쉼표가 실제로 돈다.
function sceneNight(options = {}) {
  const state = night({ seed: 5, event: null, ...options });
  clearWorld(state);
  state.line.length = 0;
  state.director.quiet = false;
  state.director.namedDone = { dodam: true, rang: true };
  state.tutorial.step = 'done';
  state.tutorial.done = true;
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.lighthouse.hp = 1e6;
  state.events.length = 0;
  return state;
}

// v0.22: 막은 그 막 보스가 쓰러져야 넘어간다. 지금 막 보스가 막 쓰러진 것으로 둔다(다음 틱에 다음 막이 열린다)
function endAct(state) {
  state.actBoss = { act: state.act || 1, kind: 'kingBurr', id: -1, spawnAt: state.t, enrageAt: Infinity, enraged: false };
  state.director.actBossRef = { dead: true, kind: 'kingBurr' };
}

// 판을 건드리지 않는 카드(장비·한 번 카드)를 고른다
function calmPick(state) {
  state.lighthouse.hp = 1e6; // 등대 수리·튼튼한 등대가 불빛을 최대치로 잘라도 이 밤의 등대는 꺼지지 않게(매 틱)
  if (state.phase === 'chest') claimChest(state);
  if (state.phase !== 'cards') return;
  const offer = state.cards.offer || [];
  const card = offer.find(item => item.cat === 'gear') || offer.find(item => item.id === 'rice') || offer.find(item => item.cat !== 'weapon' && item.cat !== 'lighthouse' && item.id !== 'firework') || offer[0];
  chooseCard(state, card.id);
}

// 조건까지 한 틱씩(최대 seconds). 그동안의 사건
function runUntil(state, seconds, done, input = { x: 0, y: 0 }) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    events.push(...run(state, STEP, input));
    if (done(state, events)) break;
  }
  return events;
}

// ── 장면표 · 막 ──

test('장면표 시각(설계 §3.1): 중간 보스 2:40→2:50 왕밤송이(QA v0.21: 3:40 막 쉼표 전에 끝나게 3:10에서 당김) · 6:30→6:40 왕거미 · 막 3:40·7:20 · 사건 4:10/4:20/4:52 · 보스 8:50/9:00 · 우두머리 3번 · 물결 4번', () => {
  assert.deepEqual(NIGHT_BEATS.midbosses.map(m => [m.kind, m.warning, m.at]), [['kingBurr', 160, 170], ['queenSpider', 390, 400]]);
  assert.deepEqual(ACTS.map(a => [a.n, a.at]), [[1, 0], [2, 220], [3, 440]]);
  assert.deepEqual([TIMELINE.event.announceAt, TIMELINE.event.startAt, TIMELINE.event.endAt], [250, 260, 292]);
  assert.deepEqual([EVENTS.announceAt, EVENTS.startAt, EVENTS.endAt], [250, 260, 292], '옛 소비자용 값도 과수원과 같다');
  assert.deepEqual([TIMELINE.bossWarning, TIMELINE.bossArrive], [530, 540]);
  assert.deepEqual(NIGHT_BEATS.elites.map(e => [e.at, e.kinds.join('|')]), [[90, 'moth'], [340, 'lump|burr'], [500, 'boar']]);
  assert.deepEqual(NIGHT_BEATS.waves.map(w => [w.at, w.kind]), [[60, 'ring'], [135, 'surge'], [310, 'stream'], [470, 'mixed']]);
  assert.equal(NIGHT_BEATS.gnawers.from, 110, '빛갉이 무리 1:50');
  assert.ok(NIGHT_BEATS.gnawers.counts.length >= 15, '10분 판 빛갉이 무리 표');
  assert.deepEqual([NIGHT_BEATS.spiders.from, NIGHT_BEATS.wisps.from, NIGHT_BEATS.boars.from, NIGHT_BEATS.owls.from], [220, 310, 440, 220]);
  // 나방 생성: 10분 곡선은 보스 직전이 정점이고 보스전(9:00~)은 낮춘다
  const rate = TIMELINE.mothRate;
  const peak = rate.find(([t]) => t === 530)[1];
  assert.ok(rate.every(([t, v]) => t > 530 || v <= peak), '8:50 정점');
  // v0.22: 장수풍뎅이전(보스가 나온 뒤)은 따로 된 표(bossMothRate, 보스가 나온 뒤 초)로 낮춘다
  assert.ok(TIMELINE.bossMothRate[0][1] < peak / 2, '보스전은 낮춘다');
  // 첫 판도 보스 9:00(옛 첫 판 4:30 단축 없음). v0.22: 막이 제때 넘어간다고 본 예상 시각(3막 시작 + 1:40)
  const firstNight = startNight({ seed: 3, firstNight: true });
  assert.equal(bossArriveAt(firstNight), 540);
  assert.equal(hudSnapshot(firstNight).bossDue, 540);
  assert.equal(NIGHT_BEATS.firstNight, undefined);
});

test('막 전환(v0.22: 막 보스가 쓰러진 다음 틱): 2막(달밤), 3막(동틀 녘) — state.act·actAt, 사건 actChange {act, name}, hud.act {n, name, t}, 요약 act', () => {
  const state = sceneNight();
  assert.deepEqual([state.act, state.actAt], [1, 0]);
  assert.deepEqual(hudSnapshot(state).act, { n: 1, name: GROWTH_COPY.acts[1].name, t: 0 });
  state.t = 219.99;
  endAct(state);
  const events = run(state, 0.2, s => { calmPick(s); return { x: 0, y: 0 }; });
  const change = first(events, 'actChange');
  assert.ok(change && change.act === 2 && change.name === GROWTH_COPY.acts[2].name && change.name === '달밤', `actChange ${JSON.stringify(change)}`);
  assert.ok(near(change.t, 220));
  assert.equal(state.act, 2);
  assert.ok(near(state.actAt, 220));
  const hud = hudSnapshot(state);
  assert.equal(hud.act.n, 2);
  assert.equal(hud.act.name, '달밤');
  assert.ok(hud.act.t > 0 && hud.act.t < 0.3, `막 안 시간 ${hud.act.t}`);
  assert.equal(runSummary(state).act, 2);
  state.t = 439.99;
  endAct(state);
  const later = run(state, 0.2, s => { calmPick(s); return { x: 0, y: 0 }; });
  assert.deepEqual(all(later, 'actChange').map(e => [e.act, e.name]), [[3, '동틀 녘']]);
  assert.equal(runSummary(state).act, 3);
  // 막이 없는 밤(나루)은 판 내내 1막이다
  const ferry = startNight({ seed: 3, firstNight: false, night: 'ferry', event: null, slot80: 'neoul' });
  ferry.t = 450;
  run(ferry, 0.1);
  assert.equal(ferry.act, 1);
  assert.equal(hudSnapshot(ferry).act.n, 1);
});

// ── 막 사이 숨 고르기(D5) ──

test('숨 고르기: 막이 바뀌면 10초 쉼표(actBreak {act, dur} · state.actBreak {act, until} · hud.actBreak 남은 초), 끝나면 actBreakEnd {act, sub}', () => {
  const state = sceneNight();
  state.t = 219.99;
  endAct(state);
  const events = run(state, 0.1);
  const start = first(events, 'actBreak');
  assert.deepEqual({ act: start.act, dur: start.dur }, { act: 2, dur: ACT_BREAK.dur });
  assert.equal(ACT_BREAK.dur, 10);
  assert.equal(state.actBreak.act, 2);
  assert.ok(near(state.actBreak.until, 230), '막 시작(보스가 쓰러진 다음 틱) + 10초');
  assert.ok(actBreakOn(state));
  const left = hudSnapshot(state).actBreak;
  assert.ok(left > 9.8 && left <= 10, `남은 ${left}`);
  // 누리 한마디(작가 GROWTH_COPY.actBreak.nuri[캐릭터][막]) — 안내 줄에 누리 목소리로
  const line = events.find(e => e.type === 'tip' && e.speaker === 'nuri');
  assert.equal(line?.text, GROWTH_COPY.actBreak.nuri.pio[2]);
  run(state, 5, s => { calmPick(s); return { x: 0, y: 0 }; });
  assert.ok(Math.abs(hudSnapshot(state).actBreak - (state.actBreak.until - state.t)) < 1e-9);
  const end = runUntil(state, 6, s => !s.actBreak, { x: 0, y: 0 });
  const done = first(end, 'actBreakEnd');
  assert.ok(done && near(done.t, 230), `끝 ${done?.t}`);
  assert.deepEqual({ act: done.act, sub: done.sub }, { act: 2, sub: GROWTH_COPY.acts[2].sub });
  assert.equal(state.actBreak, null);
  assert.equal(hudSnapshot(state).actBreak, null);
});

test('숨 고르기: 막 선물 — 빛 없이 보통 레벨업 카드 창이 한 번 열린다(actGift, 레벨·빛 그대로)', () => {
  const state = sceneNight();
  const level = state.level;
  const light = state.light;
  state.t = 219.99;
  endAct(state);
  const events = runUntil(state, 2, s => s.phase === 'cards');
  assert.ok(first(events, 'actGift'), 'actGift');
  const offered = first(events, 'cardsOffered');
  assert.ok(offered && offered.gold === false && offered.cards.length >= 2, `카드 ${JSON.stringify(offered)}`);
  assert.equal(state.phase, 'cards');
  assert.deepEqual([state.level, state.light], [level, light], '레벨·빛은 그대로');
  calmPick(state);
  assert.equal(state.phase, 'playing');
  assert.equal(state.cards.pendingLevels, 0);
  assert.equal(state.stats.cards.length, 1);
});

test('숨 고르기: 쉼표 동안 새 적이 나오지 않고(장면 타이머는 10초 미뤄진다) 화면의 나방은 바깥으로 물러난다', () => {
  const state = sceneNight();
  placePlayer(state, 500, 1000);
  const beat = state.director.beat;
  Object.assign(beat, { nextGnawerAt: 224, nextSpiderAt: 221, nextBurrAt: 1e9, nextAppleAt: 1e9, nextOwlAt: 1e9, nextWispAt: 1e9, nextBoarAt: 1e9, elitesDone: 99, midbossWarned: true, midbossSpawned: true });
  state.director.nextLumpAt = 1e9;
  state.director.nextBiterAt = 1e9;
  state.wave.index = 99;
  state.t = 219.99;
  endAct(state);
  const moth = spawnEnemy(state, 'moth', 560, 1000);
  state.events.length = 0; // 위에서 직접 놓은 나방의 enemySpawned는 빼고 센다
  const d0 = Math.hypot(moth.x - 500, moth.y - 1000);
  const during = run(state, 9.9, s => { calmPick(s); return { x: 0, y: 0 }; });
  assert.equal(during.filter(e => e.type === 'enemySpawned').length, 0, '쉼표 동안 새 적 없음');
  // v0.22: 2막 첫 장면(밤거미·부엉이 명목 3:40)은 2막이 시작한 때로 옮겨진 뒤 쉼표만큼 미뤄진다. 1막에서 이어지는 빛갉이는 10초 늦게
  const until = state.actBreak ? state.actBreak.until : state.actAt + ACT_BREAK.dur;
  assert.ok(near(beat.nextGnawerAt, 234 + (state.actAt - 220)), `빛갉이 ${beat.nextGnawerAt}`);
  assert.ok(near(beat.nextSpiderAt, until), `밤거미 ${beat.nextSpiderAt}`);
  assert.ok(near(moth.retreatUntil, until), '쉼표 시작에 있던 나방은 물러난다');
  assert.ok(Math.hypot(moth.x - 500, moth.y - 1000) > d0 + 300, `나방이 물러났다 ${d0.toFixed(0)} → ${Math.hypot(moth.x - 500, moth.y - 1000).toFixed(0)}`);
  const after = run(state, 5, s => { calmPick(s); return { x: 0, y: 0 }; });
  const spawned = all(after, 'enemySpawned').map(e => [e.kind, Math.round(e.t)]);
  assert.deepEqual(spawned.filter(([kind]) => kind === 'spider'), [['spider', 230]]);
  assert.ok(spawned.some(([kind, t]) => kind === 'gnawer' && t === 234), `빛갉이 ${JSON.stringify(spawned)}`);
});

test('숨 고르기: 중간 보스가 살아 있어도 쉼표는 미루지 않는다(중간 보스는 계속 싸우고, 새 적만 멈춘다) · 조용한 밤에는 쉼표가 없다', () => {
  const state = sceneNight();
  placePlayer(state, 500, 1100);
  Object.assign(state.director.beat, { midbossWarned: true, midbossSpawned: true });
  state.t = 210;
  const mb = spawnMidboss(state);
  run(state, MIDBOSS.enterTime + 0.1);
  mb.chargeCd = 99;
  mb.novaCd = 99;
  state.t = 219.99;
  endAct(state);
  run(state, 0.1, s => { calmPick(s); return { x: 0, y: 0 }; });
  assert.equal(state.actBreak.act, 2, '쉼표는 막이 넘어간 때');
  assert.ok(near(state.actBreak.until, 230));
  mb.novaCd = 0;
  const events = runUntil(state, 3, (s, list) => list.some(e => e.type === 'midbossNovaCharge'), { x: 0, y: 0 });
  assert.ok(first(events, 'midbossNovaCharge'), '쉼표 동안에도 중간 보스는 패턴을 쓴다');
  assert.ok(actBreakOn(state));
  // 조용한 밤(진행자를 멈춘 테스트): 막 번호만 바뀌고 쉼표·선물은 없다
  const calm = calmNight();
  calm.t = 219.99;
  endAct(calm);
  const quiet = run(calm, 0.2);
  assert.ok(first(quiet, 'actChange'));
  assert.equal(first(quiet, 'actBreak'), undefined);
  assert.equal(calm.actBreak, null);
  assert.equal(calm.cards.pendingLevels, 0);
});

// ── 새 적 ──

test('밤거미: 피오와 180~220을 지키다 0.8초 예고(aim, 갈 자리 tx·ty) → 덩이(spiderSpit) → 거미줄 판(webLand, 반경 46·7초)', () => {
  const state = calmNight();
  placePlayer(state, 500, 900);
  const spider = spawnEnemy(state, 'spider', 500, 500, { cooldown: 99 });
  assert.deepEqual({ phase: spider.phase, t: spider.t, hp: spider.hp }, { phase: 'walk', t: 0, hp: ENEMIES.spider.hp });
  run(state, 6);
  const d = Math.hypot(spider.x - 500, spider.y - 900);
  assert.ok(d > ENEMIES.spider.keepMin - 15 && d < ENEMIES.spider.keepMax + 15, `거리 ${d.toFixed(0)}`);
  spider.cooldown = 0;
  run(state, STEP);
  assert.equal(spider.phase, 'aim');
  assert.deepEqual({ tx: spider.tx, ty: spider.ty }, { tx: 500, ty: 900 }, '서 있으면 그 자리');
  const spit = runUntil(state, 1.2, (s, list) => list.some(e => e.type === 'spiderSpit'));
  const e = first(spit, 'spiderSpit');
  assert.ok(e && Math.abs(e.t - (state.t - STEP)) < 0.1);
  assert.deepEqual({ tx: e.tx, ty: e.ty }, { tx: 500, ty: 900 });
  assert.ok(ENEMIES.spider.telegraph >= 0.7, '예고 0.7초 이상(규칙)');
  assert.equal(spider.phase, 'spit');
  const land = runUntil(state, 1, (s, list) => list.some(x => x.type === 'webLand'));
  const web = first(land, 'webLand');
  assert.deepEqual({ x: web.x, y: web.y, r: web.r }, { x: 500, y: 900, r: ENEMIES.spider.webR });
  assert.equal(state.webs.length, 1);
  assert.deepEqual(Object.keys(state.webs[0]).sort(), ['id', 'life', 'r', 't', 'x', 'y']);
  assert.equal(state.webs[0].life, ENEMIES.spider.webLife);
  assert.equal(spider.phase, 'walk');
  assert.equal(spider.cooldown, ENEMIES.spider.cooldown, '5초마다');
  damageEnemy(state, spider, 1e6, 'shot'); // 더 뱉지 않게
  run(state, ENEMIES.spider.webLife + 0.1);
  assert.equal(state.webs.length, 0, '7초 뒤 사라진다');
});

test('거미줄 판: 위에서는 피오와 줄 주민이 ×0.6으로 느려진다(적은 그대로) · 판 수 상한', () => {
  const state = calmNight();
  placePlayer(state, 300, 900);
  addWeb(state, 300, 900, 500, 30);
  run(state, 1, { x: 1, y: 0 });
  assert.ok(Math.abs(state.player.vx - PLAYER.speed * ENEMIES.spider.webSlow) < 2, `판 위 속도 ${state.player.vx.toFixed(1)}`);
  state.webs.length = 0;
  run(state, 1, { x: 1, y: 0 });
  assert.ok(Math.abs(state.player.vx - PLAYER.speed) < 2, `판 밖 속도 ${state.player.vx.toFixed(1)}`);
  assert.equal(webSlowAt(state, 0, 0), 1);
  // 줄 주민: 같은 자리 차이에서 판 위 주민이 덜 따라온다
  const a = calmNight();
  const b = calmNight();
  for (const s of [a, b]) {
    placePlayer(s, 500, 900);
    addVillager(s, { x: 500, y: 1000 });
  }
  addWeb(b, 500, 1000, 40, 30);
  run(a, STEP);
  run(b, STEP);
  const moved = s => 1000 - s.line[0].y;
  assert.ok(moved(b) < moved(a) * 0.7, `판 위 주민 ${moved(b).toFixed(2)} < ${moved(a).toFixed(2)}`);
  // 적은 거미줄에 느려지지 않는다
  const c = calmNight();
  placePlayer(c, 500, 1300);
  const moth = spawnEnemy(c, 'moth', 500, 600, { phase: 0 });
  addWeb(c, 500, 600, 300, 30);
  const y0 = moth.y;
  run(c, STEP);
  assert.ok(Math.abs((moth.y - y0) / STEP - ENEMIES.moth.speed) < 1, '나방 속도 그대로');
  // 상한: 오래된 판부터 지운다
  const d = calmNight();
  for (let i = 0; i < ENEMIES.spider.webCap + 3; i++) addWeb(d, 100 + i * 10, 100);
  assert.equal(d.webs.length, ENEMIES.spider.webCap);
  assert.equal(d.webs[0].x, 130);
});

test('도깨비불: 260 안이면 0.7초 예고(blinkAim, 도착 자리) → 순간이동(wispBlink) → 0.9초 심지 고리(반경 60) → 터짐(wispBoom): 고리 안 피오 하트 1, 둘레 적도 피해', () => {
  const state = calmNight();
  placePlayer(state, 500, 900);
  const wisp = spawnEnemy(state, 'wisp', 500, 700, { cooldown: 0 });
  assert.deepEqual({ phase: wisp.phase, ringR: wisp.ringR, hp: wisp.hp }, { phase: 'float', ringR: ENEMIES.wisp.ringR, hp: ENEMIES.wisp.hp });
  run(state, STEP);
  assert.equal(wisp.phase, 'blinkAim');
  assert.deepEqual({ tx: wisp.tx, ty: wisp.ty }, { tx: 500, ty: 900 });
  const moth = spawnEnemy(state, 'moth', 530, 900, { speed: 0, scripted: true });
  const blink = runUntil(state, 1, (s, list) => list.some(e => e.type === 'wispBlink'));
  assert.ok(first(blink, 'wispBlink'));
  assert.deepEqual({ x: wisp.x, y: wisp.y, phase: wisp.phase }, { x: 500, y: 900, phase: 'fuse' });
  assert.ok(ENEMIES.wisp.blinkAim >= 0.7 && ENEMIES.wisp.fuse >= 0.9, '예고 규칙');
  const boom = runUntil(state, 1.2, (s, list) => list.some(e => e.type === 'wispBoom'));
  const e = first(boom, 'wispBoom');
  assert.deepEqual({ x: e.x, y: e.y, r: e.r }, { x: 500, y: 900, r: ENEMIES.wisp.ringR });
  assert.ok(first(boom, 'playerHit')?.cause === 'wisp', '고리 안 피오 하트 1');
  assert.ok(moth.dead, '둘레 적도 휘말린다');
  assert.equal(state.stats.byCause.wisp, 1, '휘말린 처치는 피오 몫(원인 wisp)');
  assert.ok(wisp.dead && wisp.dissolved, '도깨비불은 스스로 사라진다(보상 없음)');
});

test('도깨비불: 심지 동안 쓰러뜨리면 터지지 않는다 · 몸은 닿아도 아프지 않다', () => {
  const state = calmNight();
  placePlayer(state, 500, 900);
  const wisp = spawnEnemy(state, 'wisp', 500, 700, { cooldown: 0 });
  runUntil(state, 1, () => wisp.phase === 'fuse');
  damageEnemy(state, wisp, 1e6, 'shot');
  const events = run(state, 1.5);
  assert.equal(all(events, 'wispBoom').length, 0);
  assert.equal(all(events, 'playerHit').length, 0);
  // 떠다니는 몸에 겹쳐도 아프지 않다
  const calm = calmNight();
  placePlayer(calm, 500, 900);
  spawnEnemy(calm, 'wisp', 500, 900, { cooldown: 99 });
  assert.equal(all(run(calm, 1), 'playerHit').length, 0);
});

test('멧돼지: 0.9초 예고선(boarAim {x, y, angle}) → 곧은 돌진(boarCharge, 320으로 1.2초) → 2초 쉬기 → 다시 조준 · 돌진에 닿으면 하트 1(boarCharge)', () => {
  const state = calmNight();
  placePlayer(state, 600, 900);
  const boar = spawnEnemy(state, 'boar', 300, 900, { cooldown: 0 });
  assert.deepEqual({ phase: boar.phase, hp: boar.hp }, { phase: 'walk', hp: ENEMIES.boar.hp });
  const aim = run(state, STEP);
  const e = first(aim, 'boarAim');
  assert.ok(e && Math.abs(e.angle) < 1e-9 && e.x === boar.x, `boarAim ${JSON.stringify(e)}`);
  assert.equal(boar.phase, 'aim');
  assert.ok(ENEMIES.boar.telegraph >= 0.9);
  const x0 = boar.x;
  const charge = runUntil(state, 1.5, (s, list) => list.some(x => x.type === 'boarCharge'));
  assert.ok(first(charge, 'boarCharge'));
  assert.ok(Math.abs(boar.x - x0) < 1, '예고 동안은 서 있다');
  const hit = runUntil(state, 1.5, (s, list) => list.some(x => x.type === 'playerHit'));
  assert.equal(first(hit, 'playerHit')?.cause, 'boarCharge');
  runUntil(state, 2, () => boar.phase === 'rest');
  assert.equal(boar.phase, 'rest');
  const rest = runUntil(state, ENEMIES.boar.rest + 0.5, () => boar.phase === 'aim');
  assert.ok(first(rest, 'boarAim'), '쉬고 나서 다시 조준');
});

test('멧돼지 돌진이 줄을 가로지르면 닿은 주민부터 떨어진다(돌진마다 한 번)', () => {
  const state = calmNight();
  placePlayer(state, 900, 1300);
  for (let i = 0; i < 4; i++) addVillager(state, { x: 400 + i * 18, y: 700 });
  const boar = spawnEnemy(state, 'boar', 300, 700, { phase: 'charge', angle: 0, t: 0 });
  for (let i = 0; i < 60 && boar.phase === 'charge'; i++) steerEnemy(state, boar, STEP);
  assert.equal(state.line.length, 0, '맨 앞에 닿은 주민부터 꼬리까지(매듭 없음)');
  assert.equal(state.lost.filter(v => v.status === 'dropped').length, 4);
  assert.ok(boar.lineHit);
});

test('멧돼지 떼: 3막에 맵 가장자리 한 곳에서 3~5마리(boarHerd) · 우두머리 3 큰 멧돼지(체력 ×12)', () => {
  const state = sceneNight();
  Object.assign(state.director.beat, { nextGnawerAt: 1e9, nextBurrAt: 1e9, nextAppleAt: 1e9, nextOwlAt: 1e9, nextSpiderAt: 1e9, nextWispAt: 1e9, elitesDone: 99, midbossWarned: true, midbossSpawned: true });
  state.wave.index = 99;
  state.act = 3;
  state.actAt = 440;
  state.t = 455;
  state.director.beat.nextBoarAt = 455.01;
  const events = run(state, 0.1);
  const herd = first(events, 'boarHerd');
  assert.ok(herd && herd.count >= NIGHT_BEATS.boars.herd[0] && herd.count <= NIGHT_BEATS.boars.herd[1]);
  const boars = events.filter(e => e.type === 'enemySpawned' && e.kind === 'boar');
  assert.equal(boars.length, herd.count);
  for (const b of boars) assert.ok(b.x <= 0 || b.y <= 0 || b.x >= state.world.width || b.y >= state.world.height, `가장자리 ${b.x},${b.y}`);
  const elite = spawnElite(state, 'boar');
  assert.ok(Math.abs(elite.maxHp - ENEMIES.boar.hp * ELITE.hpMult.boar * hpCurveScale(state, 'boar')) < 1e-6);
  assert.equal(elite.phase, 'walk');
  assert.equal(GROWTH_COPY.eliteNames.boar, '멧돼지 대장');
});

test('새 적 공통: 체력 성장(처음 나오는 시각부터 90초마다) · 진행표 체력 곡선 · 막 속도 · 깊은 밤 배율 · 빛 방울 값 · 종류별 처치', () => {
  const state = calmNight();
  state.t = ENEMIES.spider.hpGrowthFrom;
  assert.equal(spawnEnemy(state, 'spider', 100, 100).maxHp, ENEMIES.spider.hp * hpCurveScale(state, 'spider'), '처음 나오는 순간은 설계 체력(× 곡선)');
  state.t = ENEMIES.spider.hpGrowthFrom + 95;
  assert.ok(Math.abs(spawnEnemy(state, 'spider', 100, 100).maxHp - (ENEMIES.spider.hp + ENEMIES.spider.hpGrowthPer90s) * hpCurveScale(state, 'spider')) < 1e-9);
  // 체력 곡선: 0초 1에서 오른다(QA v0.21: 3:00 값은 표에서 읽는다). 빛갉이는 곱하지 않는다
  for (const [t, v] of [[0, 1], [180, TIMELINE.hpCurve.find(p => p[0] === 180)[1]], [440, TIMELINE.hpCurve.find(p => p[0] === 440)[1]]]) {
    state.t = t;
    assert.ok(Math.abs(hpCurveScale(state, 'moth') - v) < 1e-9, `곡선 ${t}초`);
  }
  state.t = 500;
  assert.ok(hpCurveScale(state, 'moth') > 2);
  assert.equal(hpCurveScale(state, 'gnawer'), 1);
  assert.equal(spawnEnemy(state, 'gnawer', 100, 100).maxHp, ENEMIES.gnawer.hp);
  // 막 속도: 3막에 새로 나온 적
  state.act = 3;
  assert.equal(actSpeedScale(state), ACTS[2].speed);
  assert.ok(Math.abs(spawnEnemy(state, 'boar', 100, 100).speed - ENEMIES.boar.speed * ACTS[2].speed) < 1e-9);
  // 깊은 밤: 새 적도 체력 ×enemyHp
  const deep = quietNight({ difficulty: 'deep' });
  assert.ok(Math.abs(spawnEnemy(deep, 'wisp', 100, 100).maxHp - ENEMIES.wisp.hp * DIFFICULTY.deep.enemyHp) < 1e-9);
  // 빛 방울·도감
  for (const kind of ['spider', 'spiderling', 'wisp', 'boar']) assert.ok(MOTE_VALUES[kind] > 0, kind);
  const kill = calmNight();
  placePlayer(kill, 500, 1300);
  const spider = spawnEnemy(kill, 'spider', 300, 300);
  damageEnemy(kill, spider, 1e6, 'shot');
  run(kill, STEP);
  assert.equal(kill.stats.kinds.spider, 1);
  assert.ok(kill.pickups.some(p => p.kind === 'mote' && p.value === MOTE_VALUES.spider));
  assert.equal(runSummary(kill).kinds.spider, 1);
});

// ── 왕거미 ──

test('왕거미: 적 목록 안의 중간 보스(kind queenSpider, 체력 3500) · 거울 state.midboss(kind) · HUD(이름·kind) · midbossSpawn {kind}', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const q = spawnMidboss(state, 'queenSpider');
  assert.deepEqual({ kind: q.kind, midboss: q.midboss, hp: q.hp, name: q.name }, { kind: 'queenSpider', midboss: true, hp: ENEMIES.queenSpider.hp, name: '왕거미' });
  assert.ok(state.enemies.includes(q));
  assert.equal(state.midboss.kind, 'queenSpider');
  assert.equal(state.midboss.state, 'enter');
  assert.ok(state.midboss !== q, '거울은 따로');
  assert.deepEqual(hudSnapshot(state).midboss, { name: '왕거미', hp: 1, phase2: false, kind: 'queenSpider' });
  const spawn = first(state.events, 'midbossSpawn');
  assert.deepEqual({ kind: spawn.kind, name: spawn.name }, { kind: 'queenSpider', name: '왕거미' });
  assert.ok(Math.abs(mothRate(state) / mothRate(calmNight()) - MIDBOSS.queenSpider.mothScale) < 1e-9, '살아 있는 동안 나방 ×0.5');
  const deep = quietNight({ difficulty: 'deep' });
  assert.ok(Math.abs(spawnMidboss(deep, 'queenSpider').maxHp - ENEMIES.queenSpider.hp * DIFFICULTY.deep.bossHp) < 1e-9);
});

test('왕거미 패턴 ① 거미줄 부채: 0.9초 예고(fanAim, 떨어질 자리 5곳) → 덩이 5개 → 자리마다 거미줄 판', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const q = spawnMidboss(state, 'queenSpider');
  run(state, MIDBOSS.queenSpider.enterTime + 0.05);
  assert.equal(q.state, 'walk');
  Object.assign(q, { pullCd: 99, summonCd: 99, fanCd: 0 });
  const aim = runUntil(state, 0.5, () => q.state === 'fanAim');
  const fanAim = first(aim, 'midbossFanAim');
  assert.ok(fanAim && fanAim.kind === 'queenSpider' && fanAim.dur === MIDBOSS.queenSpider.fanTelegraph && fanAim.dur >= 0.9);
  assert.equal(fanAim.targets.length, MIDBOSS.queenSpider.fanCount);
  assert.deepEqual(state.midboss.targets, q.targets, '거울에 떨어질 자리');
  assert.equal(state.midboss.state, 'fanAim');
  const fan = runUntil(state, 2, () => q.state === 'recover');
  assert.ok(first(fan, 'midbossFan'));
  assert.equal(all(fan, 'webLand').length, 5);
  assert.ok(state.webs.every(w => w.r === MIDBOSS.queenSpider.webR));
  for (const spot of q.targets) assert.ok(state.webs.some(w => w.x === spot.x && w.y === spot.y));
});

test('왕거미 패턴 ② 실 당기기: 1초 예고선(pullAim) → 선 안의 피오를 왕거미 쪽으로 120 끈다(몸 앞에서 멈춘다, 하트는 그대로) · 선 밖이면 빗나간다', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const q = spawnMidboss(state, 'queenSpider');
  run(state, MIDBOSS.queenSpider.enterTime + 0.05);
  Object.assign(q, { fanCd: 99, summonCd: 99, pullCd: 0 });
  q.x = q.holdX = 500;
  q.y = q.holdY = 700;
  placePlayer(state, 500, 1000);
  const aim = runUntil(state, 0.5, () => q.state === 'pullAim');
  const pullAim = first(aim, 'midbossPullAim');
  assert.ok(pullAim && pullAim.dur >= 1.0 && pullAim.kind === 'queenSpider');
  assert.ok(Math.abs(Math.hypot(pullAim.tx - pullAim.x, pullAim.ty - pullAim.y) - MIDBOSS.queenSpider.pullRange) < 1);
  assert.equal(state.midboss.state, 'pullAim');
  const hearts = state.player.hearts;
  const pulled = runUntil(state, 2, () => q.state === 'recover');
  assert.equal(first(pulled, 'midbossPull').hit, true);
  const d = Math.hypot(state.player.x - q.x, state.player.y - q.y);
  assert.ok(Math.abs(d - (300 - MIDBOSS.queenSpider.pullDist)) < 2, `끌린 뒤 거리 ${d.toFixed(1)}`);
  assert.equal(state.player.hearts, hearts, '당기기는 하트를 깎지 않는다');
  // 가까우면 몸 앞(반지름 + pullStop)에서 멈춘다
  Object.assign(q, { pullCd: 0, state: 'walk' });
  placePlayer(state, 500, 860);
  runUntil(state, 3, (s, list) => list.some(e => e.type === 'midbossPull') && q.state === 'recover');
  assert.ok(Math.hypot(state.player.x - q.x, state.player.y - q.y) >= q.radius + MIDBOSS.queenSpider.pullStop - 1);
  // 예고선 밖으로 비키면 빗나간다
  Object.assign(q, { pullCd: 0, state: 'walk' });
  placePlayer(state, 500, 1000);
  runUntil(state, 0.5, () => q.state === 'pullAim');
  placePlayer(state, 700, 1000);
  const miss = runUntil(state, 2, () => q.state === 'recover');
  assert.equal(first(miss, 'midbossPull').hit, false);
  assert.deepEqual({ x: state.player.x, y: state.player.y }, { x: 700, y: 1000 });
});

test('왕거미 패턴 ③ 새끼 거미 6마리(12초마다) · 2단계(체력 50%): 거미줄이 커지고 소환이 8초마다 · 기절 상한·밀리지 않음', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const q = spawnMidboss(state, 'queenSpider');
  run(state, MIDBOSS.queenSpider.enterTime + 0.05);
  Object.assign(q, { fanCd: 99, pullCd: 99, summonCd: 0 });
  const summon = runUntil(state, 2, () => q.state === 'recover');
  assert.ok(first(summon, 'midbossSummon')?.kind === 'queenSpider');
  const lings = state.enemies.filter(e => e.kind === 'spiderling');
  assert.equal(lings.length, MIDBOSS.queenSpider.summonCount);
  assert.ok(lings.every(e => e.hp === ENEMIES.spiderling.hp * hpCurveScale(state, 'spiderling')));
  assert.ok(Math.abs(q.summonCd - (MIDBOSS.queenSpider.summonEvery - (state.t - first(summon, 'midbossSummon').t))) < 0.05, `12초 쿨다운 ${q.summonCd}`);
  // 2단계
  q.hp = q.maxHp * 0.49;
  const phase2 = run(state, STEP);
  assert.equal(first(phase2, 'midbossPhase2')?.kind, 'queenSpider');
  assert.equal(hudSnapshot(state).midboss.phase2, true);
  Object.assign(q, { state: 'walk', timer: 0, summonCd: 0, fanCd: 99, pullCd: 99 });
  runUntil(state, 2, () => q.state === 'summon');
  assert.ok(Math.abs(q.summonCd - MIDBOSS.queenSpider.summonEvery2) < 0.05, `2단계 소환 쿨 ${q.summonCd}`);
  Object.assign(q, { state: 'walk', timer: 0, fanCd: 0, summonCd: 99 });
  state.webs.length = 0;
  runUntil(state, 3, () => q.state === 'recover' && state.webs.length > 0);
  assert.ok(state.webs.length > 0 && state.webs.every(w => w.r === MIDBOSS.queenSpider.webR2), '2단계 거미줄은 크다');
  // 밀리지 않는다(왕밤송이와 같은 길)
  Object.assign(q, { state: 'recover', timer: 5 });
  const x0 = q.x;
  damageEnemy(state, q, 5, 'shot', 1, 0, 60);
  q.kvx = 900;
  run(state, STEP);
  assert.equal(q.x, x0);
  q.stun = 5;
  run(state, STEP);
  assert.ok(q.stun > 0 && q.stun <= MIDBOSS.stunCap + 1e-9);
});

test('왕거미 처치: 왕밤송이와 같은 길(midbossKilled {kind} · 금빛 상자 · 거울·HUD 비움) · 요약 midbosses 기록', () => {
  const state = calmNight();
  placePlayer(state, 500, 1100);
  const q = spawnMidboss(state, 'queenSpider');
  run(state, 1);
  damageEnemy(state, q, 1e6, 'shot');
  const events = run(state, 0.1);
  const killed = first(events, 'midbossKilled');
  assert.deepEqual({ kind: killed.kind, id: killed.id }, { kind: 'queenSpider', id: q.id });
  assert.equal(state.pickups.filter(p => p.kind === 'goldChest').length, 1, '금빛 상자');
  assert.equal(state.midboss, null);
  assert.equal(hudSnapshot(state).midboss, null);
  const record = runSummary(state).midbosses;
  assert.equal(record.length, 1);
  assert.equal(record[0].kind, 'queenSpider');
  assert.ok(record[0].defeatedAt > 0);
  assert.equal(state.stats.kinds.queenSpider, 1);
});

test('중간 보스 둘(v0.22): 왕밤송이가 살아 있으면 6:40이 지나도 왕거미는 오지 않는다 · 왕밤송이가 쓰러지면 2막 시작 + 2:50 예고, + 3:00 왕거미 · 예고 midbossWarning {kind, name}', () => {
  const state = sceneNight();
  Object.assign(state.director.beat, { nextGnawerAt: 1e9, nextBurrAt: 1e9, nextAppleAt: 1e9, nextOwlAt: 1e9, nextSpiderAt: 1e9, nextWispAt: 1e9, nextBoarAt: 1e9, elitesDone: 99 });
  state.wave.index = 99;
  state.t = 159.95;
  const warn = run(state, 0.1);
  assert.deepEqual(all(warn, 'midbossWarning').map(e => [e.kind, e.name]), [['kingBurr', '왕밤송이']]);
  state.t = 169.95;
  run(state, 0.1);
  const king = state.director.midboss;
  assert.equal(king.kind, 'kingBurr');
  king.chargeCd = 1e9;
  king.novaCd = 1e9;
  state.t = 389.95;
  const none = run(state, 10.2, s => { calmPick(s); return { x: 0, y: 0 }; });
  assert.equal(all(none, 'midbossWarning').length, 0, '1막 그대로: 왕거미 예고 없음');
  assert.equal(all(none, 'midbossLeave').length, 0);
  assert.equal(state.director.midboss, king);
  assert.equal(state.act, 1);
  killEnemy(state, king, 'burst');
  run(state, 2 * STEP, s => { calmPick(s); return { x: 0, y: 0 }; });
  assert.equal(state.act, 2);
  const act2 = state.actAt;
  const pick = s => { calmPick(s); return { x: 0, y: 0 }; };
  const warn2 = runUntil(state, 175, (s, list) => list.some(e => e.type === 'midbossWarning'), pick);
  const w = first(warn2, 'midbossWarning');
  assert.deepEqual([w.kind, w.name], ['queenSpider', '왕거미']);
  assert.ok(near(w.t, act2 + 170), `예고 ${w.t} = 2막 ${act2} + 170`);
  const events = runUntil(state, 11, (s, list) => list.some(e => e.type === 'midbossSpawn'), pick);
  assert.ok(near(first(events, 'midbossSpawn').t, act2 + 180));
  assert.equal(state.director.midboss.kind, 'queenSpider');
  assert.equal(state.midboss.kind, 'queenSpider');
  assert.deepEqual(runSummary(state).midbosses.map(m => [m.kind, m.defeatedAt !== null]), [['kingBurr', true], ['queenSpider', false]]);
});

// ── 레벨 곡선 · 구조 목표 · 랭크 · 첫 판 ──

test('레벨 곡선: 10분에 Lv28~30(LIGHT_LEVELS Lv2..Lv30) · 첫 판 첫 문턱 3 규칙 유지', () => {
  assert.equal(LIGHT_LEVELS.length, 29, 'Lv2..Lv30');
  for (let i = 1; i < LIGHT_LEVELS.length; i++) assert.ok(LIGHT_LEVELS[i] > LIGHT_LEVELS[i - 1], `문턱 ${i}`);
  assert.equal(FIRST_NIGHT_LIGHT_LEVELS[0], 3);
  assert.deepEqual(FIRST_NIGHT_LIGHT_LEVELS.slice(1), LIGHT_LEVELS.slice(1));
  const state = night();
  assert.equal(levelThresholds(state), LIGHT_LEVELS);
  addLight(state, LIGHT_LEVELS.at(-1), 'test');
  assert.equal(state.level, 30);
  assert.equal(state.nextThreshold, null);
});

test('구조 목표 90 · 첫 판 60 · 깊은 밤 +15 · 랭크는 10분 판 수치(구조 만점 150 · 금빛 2.5점 · 하트 0.5 · 등대 60 · 레벨 14부터)', () => {
  assert.deepEqual([MISSION.goal, MISSION.firstNightGoal, DIFFICULTY.deep.goalAdd], [90, 60, 15]);
  assert.equal(missionGoal(night()), 90);
  assert.equal(missionGoal(startNight({ seed: 1, firstNight: true })), 60);
  assert.equal(missionGoal(night({ difficulty: 'deep' })), 105);
  assert.equal(missionGoal(night({ night: 'ferry', slot80: 'neoul' })), MISSION.ferryGoal, '나루(보류)는 50 그대로');
  const state = night();
  Object.assign(state.stats, { banked: 75, golds: 2, dazzling: 1, beaconLost: 30, heartsLost: 4 });
  state.level = 24;
  state.t = 270;
  state.result = 'fallen';
  const rank = computeRank(state);
  const part = id => rank.parts.find(p => p.id === id).score;
  assert.equal(part('rescue'), 17.5, '75/150 × 35');
  assert.equal(part('dawn'), 5, '버틴 시간 270/540 × 10');
  assert.equal(part('gold'), 7.5, '(2 + 1) × 2.5');
  assert.equal(part('beacon'), 5, '1 − 30/60');
  assert.equal(part('safe'), 8, '10 − 4 × 0.5');
  assert.equal(part('growth'), 5, '(24 − 14) × 0.5');
  assert.equal(RANK.rescueFull, 150);
  assert.equal(rank.grade, 'C', '43 + 5 = 48점 → C(새벽을 못 보면 B 상한)');
});

test('첫 판: 연습·보리·첫 카드 안내는 그대로(첫 맡기기에서 첫 카드 창) · 1분까지 나방 ×0.6, 그 뒤는 보통 판과 같다', () => {
  const first = startNight({ seed: 9, firstNight: true });
  const later = night({ seed: 9 });
  assert.equal(first.tutorial.step, 'move');
  assert.ok(first.lost.some(v => v.named === 'bori'), '보리 할머니');
  assert.equal(levelThresholds(first)[0], 3, '첫 맡기기(빛 3)에서 첫 카드');
  for (const s of [first, later]) s.t = 30;
  assert.ok(Math.abs(mothRate(first) / mothRate(later) - TIMELINE.firstNightMothScale / TIMELINE.laterNightMoth) < 1e-9);
  assert.equal(TIMELINE.firstNightMothScale, 0.6);
  for (const s of [first, later]) s.t = 300;
  assert.ok(Math.abs(mothRate(first) / mothRate(later) - 1) < 1e-9, '1분 뒤는 보통');
  // PM 3차: 첫 판은 구조 목표가 낮아(60) 보스만 조금 더 단단하다(기본 능력치로는 새벽이 드물게)
  assert.ok(TIMELINE.firstNightBossHp >= TIMELINE.laterNightBossHp && TIMELINE.firstNightBossHp <= TIMELINE.laterNightBossHp * 1.25, '첫 판 보스는 보통 판과 같거나 조금 더 단단하다');
});

test('예고 규칙(0.7~0.9초 이상): 새 적·왕거미 공격은 모두 그만큼 먼저 보인다', () => {
  assert.ok(ENEMIES.spider.telegraph >= 0.7);
  assert.ok(ENEMIES.wisp.blinkAim >= 0.7 && ENEMIES.wisp.fuse >= 0.9);
  assert.ok(ENEMIES.boar.telegraph >= 0.9);
  assert.ok(MIDBOSS.queenSpider.fanTelegraph >= 0.9 && MIDBOSS.queenSpider.pullTelegraph >= 0.9);
  assert.ok(LH.x > 0);
});
