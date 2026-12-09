// v0.22 빛을 잇는 밤(Core-A): 막은 보스가 쓰러져야 넘어간다 · 밤 시계 · 성난 보스 · 어둠 껍데기 · 우리와 붙잡힌 사람 · 작은 포획자 ·
// 빛 머금기 켜기 · 첫 판 안내 6단계 · HUD·판 요약 · 봇 · 결정성. 설계: docs/design/afterlight-v022-signature.md §2·§3·§8.1·§12
// 규칙 테스트는 진행자를 멈춘 조용한 밤에서 검사할 것만 놓는다. 막 흐름은 장면을 켠 밤(sceneNight)에서 실제 진행자로 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, hudSnapshot, runSummary, chooseCard, claimChest, STEP } from '../../src/core/sim.js';
import { spawnElite, hpCurveScale, actSpeedScale, syncMidboss } from '../../src/core/enemies.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { spawnBoss } from '../../src/core/boss.js';
import { mothRate, lerpTable, armActBoss, beatAt, nightNominal } from '../../src/core/director.js';
import { damageEnemy, damageBoss, killEnemy } from '../../src/core/damage.js';
import { burstRadius } from '../../src/core/lighthouse.js';
import { infusionOn, startInfusion } from '../../src/core/infusion.js';
import { armCaptor } from '../../src/core/captives.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { ACTS, NIGHT_BEATS, TIMELINE, SHELL, CAPTIVES, INFUSION, ENRAGE, ENEMIES, BOSS, LIGHTHOUSE, WORLD } from '../../src/core/config.js';
import { night, run, clearWorld } from './helpers.js';
import { quietNight, placePlayer, addLine, bankAndResolve, LH } from './helpers12.js';

const near = (a, b, eps = 2 * STEP + 1e-9) => Math.abs(a - b) <= eps;

// 쏘지 않는 조용한 밤(피오 무적, 등대는 꺼지지 않게)
function calmNight(options = {}) {
  const state = quietNight(options);
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.lighthouse.hp = 1e6;
  state.events.length = 0;
  return state;
}

// 장면을 켠 밤(평소 나방은 멈춤): 진행자(장면·중간 보스·보스)가 실제로 돈다. 피오는 무적·쏘지 않음.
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

// 판을 건드리지 않는 카드를 고르고 상자는 받는다(매 틱 등대 불빛도 지킨다)
function calmPick(state) {
  state.lighthouse.hp = 1e6;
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
    calmPick(state);
    stepNight(state, STEP, typeof input === 'function' ? input(state) : input);
    events.push(...drainEvents(state));
    if (done(state, events)) break;
  }
  return events;
}

// 중간 보스를 내려앉힌 채 그 자리에 묶는다(걷기·구르기 없음): 거리 판정 테스트용
function pinMidboss(state, mb, x, y) {
  mb.x = x;
  mb.y = y;
  mb.holdX = x;
  mb.holdY = y;
  mb.speed = 0;
  mb.state = 'walk';
  mb.timer = 0;
  mb.novaCd = 1e9;
  mb.chargeCd = 1e9;
  mb.spiralCd = 1e9;
  mb.fanCd = 1e9;
  mb.pullCd = 1e9;
  mb.summonCd = 1e9;
  syncMidboss(state);
}

// 껍데기 막 보스(왕밤송이) 하나를 조용한 밤에 놓는다
function shellBoss(state, kind = 'kingBurr') {
  const mb = spawnMidboss(state, kind);
  armActBoss(state, mb);
  drainEvents(state);
  return mb;
}

// ── 계약 ──

test('v0.22 수치 계약: INFUSION 이름·값, 껍데기·우리, 막 보스·성남, 작은 포획자, 명목 시각(왕거미 2막 + 3:00 · 장수풍뎅이 3막 + 1:40)', () => {
  // v0.22 QA 2차: 1명당 0.8 → 2.2초 · 최대 10 → 24초(금빛 12 → 30) · 기본 피해 0.92 → 0.76(머금은 시간 16~21% → 약 45%, 평균 화력은 맞춤)
  assert.deepEqual({ ...INFUSION }, { minBank: 3, perVillager: 2.2, cap: 24, goldScale: 1.5, goldCap: 30, captiveBonus: 0.5, mult: 1.35, cooldown: 0.8, baseScale: 0.76 });
  assert.deepEqual([...SHELL.at], [0.75, 0.5, 0.25]);
  assert.deepEqual([...SHELL.captorAt], [0.5]);
  assert.deepEqual([SHELL.closed, SHELL.cracked, SHELL.crackAfter, SHELL.breakDamage, SHELL.stagger, SHELL.pingGap], [0.2, 0.6, 30, 0.12, 2.5, 0.15]);
  assert.deepEqual([CAPTIVES.cages, CAPTIVES.perCage, CAPTIVES.captorCages, CAPTIVES.captorPerCage], [3, 3, 1, 2]);
  assert.deepEqual({ ...CAPTIVES.named }, { kingBurr: 'moru', queenSpider: 'rang' });
  assert.deepEqual(ACTS.map(a => [a.n, a.boss, a.enrageAfter]), [[1, 'kingBurr', 120], [2, 'queenSpider', 120], [3, 'beetle', 180]]);
  assert.deepEqual({ ...ENRAGE }, { speed: 1.3, pace: 0.7, crowd: 1.3 });
  assert.equal(NIGHT_BEATS.elites[0].at, 90);
  assert.equal(NIGHT_BEATS.elites[0].captor, true, '1:30 큰 나방 = 작은 포획자');
  assert.ok(!NIGHT_BEATS.elites[1].captor && !NIGHT_BEATS.elites[2].captor, '그 뒤 우두머리는 그대로');
  assert.equal(NIGHT_BEATS.midbosses[1].at - ACTS[1].at, 180, '왕거미 = 2막 시작 + 3:00');
  assert.equal(TIMELINE.bossArrive - ACTS[2].at, 100, '장수풍뎅이 = 3막 시작 + 1:40');
  assert.equal(LIGHTHOUSE.burstBaseRadius + LIGHTHOUSE.burstRadiusPerVillager * 3, burstRadius(3));
  assert.equal(burstRadius(99), LIGHTHOUSE.burstMaxRadius);
});

// ── 막 ──

test('막은 시간으로 넘어가지 않는다: 왕밤송이가 살아 있으면 3:40이 지나도 1막, 2막 적도 오지 않는다. 2분 뒤 성난다', () => {
  const state = sceneNight();
  state.t = 168;
  let events = runUntil(state, 5, (s, ev) => ev.some(e => e.type === 'midbossSpawn'));
  const spawn = events.find(e => e.type === 'midbossSpawn');
  assert.ok(spawn && spawn.kind === 'kingBurr', '2:50 왕밤송이');
  const mb = state.director.midboss;
  assert.deepEqual({ act: state.actBoss.act, kind: state.actBoss.kind, id: state.actBoss.id, enraged: state.actBoss.enraged }, { act: 1, kind: 'kingBurr', id: mb.id, enraged: false });
  assert.ok(near(state.actBoss.enrageAt, state.actBoss.spawnAt + 120, 1e-9));
  assert.equal(mb.cages.length, 3);
  const speed0 = mb.speed;
  events = runUntil(state, 140, s => s.t >= 312);
  assert.equal(state.act, 1, '5:12에도 1막(막은 시간으로 넘어가지 않는다)');
  assert.ok(!events.some(e => e.type === 'actChange'), 'actChange 없음');
  const kinds = new Set(events.filter(e => e.type === 'enemySpawned').map(e => e.kind));
  for (const kind of ['spider', 'owl', 'wisp', 'boar']) assert.ok(!kinds.has(kind), `2막·3막 적(${kind})은 막이 시작해야 온다`);
  const enrage = events.find(e => e.type === 'bossEnrage');
  assert.ok(enrage, '2분 뒤 bossEnrage');
  assert.deepEqual({ kind: enrage.kind, id: enrage.id }, { kind: 'kingBurr', id: mb.id });
  assert.ok(near(enrage.t, state.actBoss.spawnAt + 120, 2 * STEP));
  assert.ok(Math.abs(mb.speed - speed0 * ENRAGE.speed) < 1e-9, '걷기 ×1.3');
  const hud = hudSnapshot(state);
  assert.deepEqual(hud.night, { id: 'orchard', name: hud.night.name, act: 1, acts: 3, actProgress: 1, bossAlive: true }); // v0.22 PM: 옛 id·name을 함께 둔다
  assert.equal(hud.actBoss.kind, 'kingBurr');
  assert.equal(hud.actBoss.enraged, true);
  assert.equal(hud.actBoss.cagesLeft, 3);
  assert.equal(hud.actBoss.maxHp, Math.round(mb.maxHp));
});

test('보스가 쓰러지면 바로 다음 막(숨 고르기·막 선물): 왕거미 = 2막 시작 + 3:00, 장수풍뎅이 = 3막 시작 + 1:40, 새 적은 그 막 시작에', () => {
  const state = sceneNight();
  state.t = 168;
  runUntil(state, 5, (s, ev) => ev.some(e => e.type === 'midbossSpawn'));
  // 3:05에 왕밤송이를 쓰러뜨린다(명목 3:40보다 35초 이르다)
  runUntil(state, 10, s => s.t >= 185);
  killEnemy(state, state.director.midboss, 'burst');
  const killedAt = state.t;
  let events = runUntil(state, 1, (s, ev) => ev.some(e => e.type === 'actChange'));
  const change = events.find(e => e.type === 'actChange');
  assert.ok(change && change.act === 2, '2막');
  assert.ok(near(state.actAt, killedAt, 3 * STEP), `2막 시작 ${state.actAt} ≈ 쓰러진 때 ${killedAt}`);
  assert.ok(events.some(e => e.type === 'actBreak' && e.act === 2), '숨 고르기');
  assert.ok(events.some(e => e.type === 'actGift' && e.act === 2), '막 선물');
  assert.equal(state.actBoss, null);
  const act2 = state.actAt;
  // 2막 새 적: 밤거미·부엉이는 2막 시작(+ 숨 고르기 10초)에 처음 온다(명목 3:40을 기다리지 않는다)
  events = runUntil(state, 20, s => s.t >= act2 + 12);
  const firstSpider = events.find(e => e.type === 'enemySpawned' && e.kind === 'spider');
  const firstOwl = events.find(e => e.type === 'enemySpawned' && e.kind === 'owl');
  assert.ok(firstSpider && firstSpider.t < 220, `밤거미 ${firstSpider && firstSpider.t}`);
  assert.ok(firstOwl && firstOwl.t < 220, `부엉이 ${firstOwl && firstOwl.t}`);
  assert.ok(firstSpider.t >= act2 + 10 - 1e-6, '숨 고르기 동안은 새 적이 없다');
  events = runUntil(state, 200, (s, ev) => ev.some(e => e.type === 'midbossSpawn'));
  const queen = events.find(e => e.type === 'midbossSpawn');
  assert.equal(queen.kind, 'queenSpider');
  assert.ok(near(queen.t, act2 + 180, 2 * STEP), `왕거미 ${queen.t} = 2막 ${act2} + 180`);
  assert.equal(state.actBoss.kind, 'queenSpider');
  assert.equal(state.actBoss.act, 2);
  // 왕거미를 30초 뒤 쓰러뜨린다 → 3막, 장수풍뎅이는 3막 시작 + 100초
  runUntil(state, 31, s => s.t >= queen.t + 30);
  killEnemy(state, state.director.midboss, 'burst');
  events = runUntil(state, 1, (s, ev) => ev.some(e => e.type === 'actChange'));
  assert.equal(state.act, 3);
  const act3 = state.actAt;
  events = runUntil(state, 120, (s, ev) => ev.some(e => e.type === 'bossArrive'));
  const arrive = events.find(e => e.type === 'bossArrive');
  assert.ok(arrive && near(arrive.t, act3 + 100, 2 * STEP), `장수풍뎅이 ${arrive && arrive.t} = 3막 ${act3} + 100`);
  assert.ok(events.some(e => e.type === 'bossWarning' && near(e.t, act3 + 90, 2 * STEP)), '예고 3막 + 1:30');
  assert.equal(state.actBoss.kind, 'beetle');
  assert.equal(state.actBoss.act, 3);
  assert.equal(state.boss.cages.length, 3);
  const sum = runSummary(state);
  assert.deepEqual(sum.acts.at, [null, 0, Math.round(act2 * 10) / 10, Math.round(act3 * 10) / 10]);
  assert.equal(sum.acts.bossKilledAt[0], Math.round(act2 * 10) / 10);
  assert.equal(sum.acts.bossKilledAt[1], Math.round(act3 * 10) / 10);
  assert.equal(sum.acts.bossKilledAt[2], null);
});

test('밤 시계: 막이 일찍 시작해도 세기(새 적 체력·걷기·나방 곡선)가 뛰지 않는다', () => {
  const a = calmNight();
  const b = calmNight();
  for (const state of [a, b]) state.t = 190;
  // a만 2막을 일찍(3:10) 연다: 왕밤송이를 막 보스로 놓고 쓰러뜨린다
  const mb = shellBoss(a);
  killEnemy(a, mb, 'burst');
  run(a, STEP);
  assert.equal(a.act, 2, '2막이 일찍 시작');
  assert.ok(a.t < 220);
  b.t = a.t;
  for (const kind of ['moth', 'spider', 'boar', 'burr']) assert.equal(hpCurveScale(a, kind), hpCurveScale(b, kind), `${kind} 체력 배율`);
  assert.equal(actSpeedScale(a), actSpeedScale(b), '걷기 배율');
  assert.equal(lerpTable(TIMELINE.mothRate, a.t), lerpTable(TIMELINE.mothRate, b.t));
  assert.equal(mothRate(a), mothRate(b), '나방 생성(중간 보스가 없을 때)');
  // 곡선 자체가 막 경계에서 이어진다(속도 곡선이 2막 명목 시작 전후 20초에 걸쳐 오른다)
  const step = [];
  for (let t = 150; t <= 470; t += 0.5) {
    a.t = t;
    step.push(actSpeedScale(a));
  }
  for (let i = 1; i < step.length; i++) assert.ok(Math.abs(step[i] - step[i - 1]) <= 0.0076, `속도 곡선이 0.5초에 0.0076 넘게 뛰지 않는다(${i})`);
});

test('밤 시계: 보스를 끌어도 세기가 멈추지 않는다(왕밤송이 2:50 → 4:50, 왕거미 6:40 → 8:40)', () => {
  const state = calmNight();
  // 1막을 끈다: 막은 1에 머물지만 곡선은 판 시간으로 오른다
  state.t = 170;
  const kb = shellBoss(state);
  const at = t => {
    state.t = t;
    return { hp: hpCurveScale(state, 'moth'), speed: actSpeedScale(state), moth: lerpTable(TIMELINE.mothRate, t) };
  };
  const a0 = at(170);
  const a1 = at(290);
  assert.equal(state.act, 1);
  assert.ok(a1.hp > a0.hp && a1.speed > a0.speed && a1.moth > a0.moth, `1막 끌기 ${JSON.stringify([a0, a1])}`);
  killEnemy(state, kb, 'burst');
  run(state, STEP);
  assert.equal(state.act, 2);
  state.t = 400;
  shellBoss(state, 'queenSpider');
  const b0 = at(400);
  const b1 = at(520);
  assert.equal(state.act, 2);
  assert.ok(b1.hp > b0.hp && b1.speed > b0.speed && b1.moth > b0.moth, `2막 끌기 ${JSON.stringify([b0, b1])}`);
  // 2막에 머무는 동안 장면표의 명목 시각은 3막 시작 앞에서 멈춘다(3막 적은 3막이 시작해야 온다)
  state.t = 900;
  assert.ok(nightNominal(state) < ACTS[2].at);
  assert.equal(beatAt(state, NIGHT_BEATS.boars.from), Infinity, '멧돼지 떼는 3막이 시작해야');
});

test('성난 보스: 둘레 적 ×1.3(나방 생성) · 장수풍뎅이 걷기 ×1.3 · 돌진·잿불 대기 ×0.7 · 왕거미 패턴 대기 ×0.7', () => {
  const state = calmNight();
  state.act = 3;
  state.director.actStarts[2] = 220;
  state.director.actStarts[3] = 440;
  state.t = 560;
  spawnBoss(state);
  armActBoss(state, state.boss);
  const boss = state.boss;
  assert.equal(state.actBoss.kind, 'beetle');
  assert.ok(near(state.actBoss.enrageAt - state.actBoss.spawnAt, 180, 1e-9), '장수풍뎅이는 3분');
  const r0 = mothRate(state);
  state.actBoss.enrageAt = state.t;
  const events = run(state, STEP);
  assert.ok(events.some(e => e.type === 'bossEnrage' && e.kind === 'beetle' && e.id === boss.id));
  assert.ok(Math.abs(mothRate(state) / lerpTable(TIMELINE.bossMothRate, state.t - state.stats.bossAt) - r0 / lerpTable(TIMELINE.bossMothRate, 560 - state.stats.bossAt) * ENRAGE.crowd) < 1e-6, '나방 ×1.3');
  boss.state = 'walk';
  boss.stagger = 0;
  boss.chargeTimer = 5;
  boss.ashTimer = 5;
  boss.x = LH.x - 150;
  boss.y = LH.y - 100;
  state.player.x = boss.x + 300;
  state.player.y = boss.y;
  const x0 = boss.x;
  run(state, STEP);
  assert.ok(Math.abs(boss.chargeTimer - (5 - STEP / ENRAGE.pace)) < 1e-9, '돌진 대기 ×0.7');
  assert.ok(Math.abs(boss.ashTimer - (5 - STEP / ENRAGE.pace)) < 1e-9, '잿불 대기 ×0.7');
  assert.ok(Math.abs(boss.x - x0 - BOSS.speed * ENRAGE.speed * STEP) < 1e-6, '걷기 ×1.3');
  // 왕거미: 부채·당기기·소환 대기
  const quiet = calmNight();
  const queen = shellBoss(quiet, 'queenSpider');
  pinMidboss(quiet, queen, LH.x + 300, LH.y);
  queen.fanCd = 5;
  queen.enraged = true;
  run(quiet, STEP);
  assert.ok(Math.abs(queen.fanCd - (5 - STEP / ENRAGE.pace)) < 1e-9, '왕거미 부채 대기 ×0.7');
});

// ── 어둠 껍데기 ──

test('어둠 껍데기: 75·50·25%에서 닫힌다 · 무기 ×0.2(팅 0.15초에 한 번) · 등대 폭발은 그대로 · 경직 면역 · 30초에 금(×0.6)', () => {
  const state = calmNight();
  const mb = shellBoss(state);
  placePlayer(state, LH.x, LH.y + 420);
  pinMidboss(state, mb, LH.x + 400, LH.y - 300);
  mb.hp = mb.maxHp * 0.76;
  let events = run(state, STEP);
  assert.ok(!events.some(e => e.type === 'shellClose'), '76%에서는 아직');
  mb.hp = mb.maxHp * 0.749;
  events = run(state, STEP);
  const close = events.find(e => e.type === 'shellClose');
  assert.ok(close, '75%에서 닫힌다');
  assert.deepEqual({ bossKind: close.bossKind, bossId: close.bossId, index: close.index }, { bossKind: 'kingBurr', bossId: mb.id, index: 0 });
  assert.equal(mb.shell.on, true);
  assert.equal(hudSnapshot(state).actBoss.shell, 'on');
  assert.equal(state.midboss.shell.on, true, '거울도 껍데기를 비춘다');
  let hp = mb.hp;
  damageEnemy(state, mb, 100, 'spark', 0, 0, 0);
  assert.ok(Math.abs(hp - mb.hp - 100 * SHELL.closed) < 1e-9, '무기 피해 ×0.2');
  damageEnemy(state, mb, 100, 'spark', 0, 0, 0);
  let pings = drainEvents(state).filter(e => e.type === 'shellPing');
  assert.equal(pings.length, 1, '같은 순간 두 번 맞아도 팅은 한 번');
  run(state, SHELL.pingGap + STEP);
  damageEnemy(state, mb, 100, 'spark', 0, 0, 0);
  pings = drainEvents(state).filter(e => e.type === 'shellPing');
  assert.equal(pings.length, 1, '0.15초 뒤 다시 팅');
  hp = mb.hp;
  damageEnemy(state, mb, 100, 'burst', 0, 0, 0);
  assert.ok(Math.abs(hp - mb.hp - 100) < 1e-9, '등대 폭발은 껍데기와 상관없다');
  mb.stun = 3;
  mb.sleep = 2;
  run(state, STEP);
  assert.equal(mb.stun, 0, '기절 면역');
  assert.equal(mb.sleep, 0, '잠 면역');
  assert.equal(state.midboss.stunned, false);
  events = run(state, SHELL.crackAfter);
  const crack = events.find(e => e.type === 'shellCrack');
  assert.ok(crack && crack.bossId === mb.id, '30초에 금');
  assert.ok(near(crack.t, close.t + SHELL.crackAfter, 2 * STEP));
  assert.equal(hudSnapshot(state).actBoss.shell, 'cracked');
  hp = mb.hp;
  run(state, SHELL.pingGap + STEP);
  damageEnemy(state, mb, 100, 'spark', 0, 0, 0);
  assert.ok(Math.abs(hp - mb.hp - 100 * SHELL.cracked) < 1e-9, '금 간 뒤 ×0.6');
  assert.equal(runSummary(state).shells.cracked, 1);
});

test('껍데기는 등대 폭발 반경(140 + 30n, 보스 몸 반지름 더함) 안에서 맡겨야 깨진다: 12% 피해 · 경직 2.5초 · 우리 하나(등대 곁에 3명)', () => {
  for (const charged of [true, false]) {
    const state = calmNight();
    const mb = shellBoss(state);
    placePlayer(state, LH.x, LH.y + 420);
    const R = burstRadius(3) + mb.radius;
    pinMidboss(state, mb, LH.x + R - 4, LH.y);
    mb.hp = mb.maxHp * 0.74;
    run(state, STEP);
    assert.equal(mb.shell.on, true);
    state.lighthouse.charge = charged ? 1 : 0;
    addLine(state, 3);
    const hp = mb.hp;
    const events = bankAndResolve(state);
    const brk = events.find(e => e.type === 'shellBreak');
    assert.ok(brk, `반경 안 맡기기로 깨진다(충전 ${charged})`);
    assert.deepEqual({ bossKind: brk.bossKind, bossId: brk.bossId, index: brk.index, damage: brk.damage }, { bossKind: 'kingBurr', bossId: mb.id, index: 0, damage: Math.round(mb.maxHp * SHELL.breakDamage) });
    assert.ok(hp - mb.hp >= mb.maxHp * SHELL.breakDamage - 1e-6, '최대 체력 12% 이상 깎인다');
    assert.equal(mb.shell.on, false);
    assert.equal(mb.shell.index, 1, '다음 껍데기(50%)');
    assert.ok(near(mb.shellStaggerUntil - brk.t, SHELL.stagger, 1e-9), '경직 2.5초');
    assert.equal(state.midboss.stunned, true, '경직은 기절로 그린다');
    const open = events.find(e => e.type === 'cageOpen');
    assert.ok(open, '우리 하나가 열린다');
    assert.deepEqual({ bossKind: open.bossKind, bossId: open.bossId, n: open.n, index: open.index, left: open.left, named: open.named }, { bossKind: 'kingBurr', bossId: mb.id, n: 3, index: 0, left: 2, named: null });
    const freed = state.lost.filter(v => open.ids.includes(v.id));
    assert.equal(freed.length, 3);
    for (const v of freed) {
      assert.equal(v.captive, true);
      assert.equal(v.fromBoss, 'kingBurr');
      assert.equal(v.cluster, 'caged');
      const d = Math.hypot(v.x - LH.x, v.y - LH.y);
      assert.ok(Math.abs(d - (LIGHTHOUSE.radius + CAPTIVES.spill)) < 1, `등대 곁(원 밖) ${d}`);
      assert.ok(v.x < LH.x, '보스 반대쪽에 쏟아진다');
    }
    assert.equal(hudSnapshot(state).actBoss.cagesLeft, 2);
    // 경직 동안은 다시 닫지 않는다(깨진 피해로 50% 아래가 되어도 recloseGap 뒤에 닫힌다)
    mb.hp = mb.maxHp * 0.45;
    run(state, 1);
    assert.equal(mb.shell.on, false, '깨진 뒤 2.5초는 다시 닫지 않는다');
    const later = run(state, 2);
    assert.ok(later.some(e => e.type === 'shellClose' && e.index === 1), '그 뒤 두 번째 껍데기');
  }
});

test('반경 밖에서 맡기면 껍데기는 그대로다(1명이면 반경 170 + 몸)', () => {
  const state = calmNight();
  const mb = shellBoss(state);
  placePlayer(state, LH.x, LH.y + 420);
  pinMidboss(state, mb, LH.x + burstRadius(1) + mb.radius + 6, LH.y);
  mb.hp = mb.maxHp * 0.74;
  run(state, STEP);
  state.lighthouse.charge = 1;
  addLine(state, 1);
  const events = bankAndResolve(state);
  assert.ok(events.some(e => e.type === 'bankResult'));
  assert.ok(!events.some(e => e.type === 'shellBreak' || e.type === 'cageOpen'));
  assert.equal(mb.shell.on, true);
  // 같은 자리, 2명이면 반경이 30 넓어져 닿는다
  addLine(state, 2);
  const again = bankAndResolve(state);
  assert.ok(again.some(e => e.type === 'shellBreak'));
});

test('보스 들어옴: 껍데기 보스가 반경 안으로 들어오면 hud.preview.bossIn · 사건 bossInRange(나갔다 들어오면 다시, 1초 간격)', () => {
  const state = calmNight();
  const mb = shellBoss(state);
  placePlayer(state, LH.x, LH.y + LIGHTHOUSE.radius + 60);
  addLine(state, 2);
  const R = burstRadius(2) + mb.radius;
  pinMidboss(state, mb, LH.x + R + 40, LH.y);
  mb.hp = mb.maxHp * 0.74;
  let events = run(state, 0.2);
  assert.equal(mb.shell.on, true);
  assert.equal(hudSnapshot(state).preview.bossIn, false);
  assert.ok(!events.some(e => e.type === 'bossInRange'));
  pinMidboss(state, mb, LH.x + R - 20, LH.y);
  events = run(state, STEP);
  const inRange = events.find(e => e.type === 'bossInRange');
  assert.ok(inRange, '들어온 순간');
  assert.deepEqual({ bossId: inRange.bossId, bossKind: inRange.bossKind }, { bossId: mb.id, bossKind: 'kingBurr' });
  assert.equal(hudSnapshot(state).preview.bossIn, true);
  events = run(state, 0.5);
  assert.ok(!events.some(e => e.type === 'bossInRange'), '머무는 동안은 한 번');
  pinMidboss(state, mb, LH.x + R + 40, LH.y);
  run(state, 0.2);
  assert.equal(hudSnapshot(state).preview.bossIn, false);
  pinMidboss(state, mb, LH.x + R - 20, LH.y);
  events = run(state, 0.1);
  assert.ok(!events.some(e => e.type === 'bossInRange'), '1초 안에 다시 들어오면 내지 않는다');
  pinMidboss(state, mb, LH.x + R + 40, LH.y);
  run(state, 1);
  pinMidboss(state, mb, LH.x + R - 20, LH.y);
  events = run(state, STEP);
  assert.ok(events.some(e => e.type === 'bossInRange'), '나갔다 1초 넘어 다시 들어오면 다시');
  // 껍데기가 없으면 들어와도 내지 않는다(다음 껍데기 문턱 50%보다 체력이 높다)
  mb.shell.on = false;
  mb.shell.index = 1;
  pinMidboss(state, mb, LH.x + R + 40, LH.y);
  run(state, 1.2);
  pinMidboss(state, mb, LH.x + R - 20, LH.y);
  events = run(state, STEP);
  assert.ok(!events.some(e => e.type === 'bossInRange'));
  assert.equal(hudSnapshot(state).preview.bossIn, false);
});

test('막 보스 셋 모두 껍데기 셋·우리 셋: 장수풍뎅이는 등껍질 배율 위에 ×0.2, 깨지면 boss.stagger 2.5초 · 쓰러지면 남은 우리가 한꺼번에', () => {
  const state = calmNight();
  state.act = 3;
  state.director.actStarts[2] = 220;
  state.director.actStarts[3] = 440;
  state.t = 540;
  spawnBoss(state);
  armActBoss(state, state.boss);
  const boss = state.boss;
  boss.state = 'walk';
  boss.timer = 0;
  boss.hp = boss.maxHp * 0.74;
  run(state, STEP);
  assert.equal(boss.shell.on, true);
  let hp = boss.hp;
  damageBoss(state, 100, 'spark');
  assert.ok(Math.abs(hp - boss.hp - 100 * BOSS.shellMultiplier * SHELL.closed) < 1e-9, '등껍질 ×0.4 × 껍데기 ×0.2');
  boss.stagger = 2;
  run(state, STEP);
  assert.equal(boss.stagger, 0, '등대 휘청임 면역');
  // 등대 곁으로 데려와 맡긴다
  boss.x = LH.x + 150;
  boss.y = LH.y;
  boss.chargeTimer = 99;
  boss.ashTimer = 99;
  placePlayer(state, LH.x - 300, LH.y + 300);
  state.lighthouse.charge = 0;
  addLine(state, 2);
  hp = boss.hp;
  const events = bankAndResolve(state);
  const brk = events.find(e => e.type === 'shellBreak');
  assert.ok(brk && brk.bossKind === 'beetle');
  assert.ok(hp - boss.hp >= boss.maxHp * SHELL.breakDamage - 1e-6, '12%(등껍질 배율 없이)');
  assert.ok(boss.stagger > 2, '경직 2.5초');
  assert.equal(events.filter(e => e.type === 'cageOpen').length, 1);
  // 껍데기를 남긴 채 쓰러지면 남은 우리 둘이 그 자리에서 한꺼번에 열린다
  boss.hp = 0;
  const end = run(state, 0.2);
  const opens = end.filter(e => e.type === 'cageOpen');
  assert.equal(opens.length, 2, '남은 우리 둘');
  assert.deepEqual(opens.map(e => e.left), [1, 0]);
  assert.ok(end.some(e => e.type === 'nuriFreed'), '누리는 지금처럼');
  const sum = runSummary(state);
  assert.equal(sum.captives.freed, 9);
  assert.equal(sum.shells.closed, 1);
  assert.equal(sum.shells.broken, 1);
  assert.equal(sum.acts.bossKilledAt[2] !== null, true, '장수풍뎅이 쓰러진 때');
});

test('보스 공격은 등대를 해치지 않는다(장수풍뎅이 돌진·잿불, 왕밤송이 가시를 등대 곁에서 30초)', () => {
  const state = calmNight();
  state.act = 3;
  state.director.actStarts[3] = 440;
  state.t = 540;
  spawnBoss(state);
  armActBoss(state, state.boss);
  state.lighthouse.hp = state.lighthouse.maxHp;
  const before = state.lighthouse.hp;
  // 피오가 등대 곁을 오가며 보스 공격을 등대 위로 끌어온다
  const events = run(state, 30, s => ({ x: Math.sin(s.t * 1.3), y: Math.cos(s.t * 0.9) }));
  assert.ok(events.some(e => e.type === 'bossCharge'), '돌진했다');
  assert.equal(state.lighthouse.hp, before, '등대 불빛 그대로');
  assert.ok(!events.some(e => e.type === 'lighthouseHit'));
  const quiet = calmNight();
  const kb = shellBoss(quiet);
  pinMidboss(quiet, kb, LH.x + 60, LH.y);
  kb.novaCd = 0;
  quiet.lighthouse.hp = quiet.lighthouse.maxHp;
  placePlayer(quiet, LH.x - 40, LH.y);
  const ev2 = run(quiet, 10);
  assert.ok(ev2.some(e => e.type === 'midbossNova'));
  assert.equal(quiet.lighthouse.hp, quiet.lighthouse.maxHp);
});

// ── 우리·붙잡힌 사람 ──

test('이름 있는 사람: 모루는 대장간이 닫힌 성장 판의 왕밤송이 마지막 우리(forgeOpen ?? forge), 랑은 그 판에 아직 안 나왔을 때 왕거미 마지막 우리', () => {
  const closed = calmNight({ meta: { char: 'pio', train: {} } });
  assert.deepEqual(shellBoss(closed).cages.map(c => c.named), [null, null, 'moru']);
  const open = calmNight({ meta: { char: 'pio', train: {}, forge: true } });
  assert.deepEqual(shellBoss(open).cages.map(c => c.named), [null, null, null], '대장간이 열렸으면 이름 없는 사람');
  const core = calmNight({ meta: { char: 'pio', train: {} } });
  core.meta.forge = { spark: 1 };
  core.meta.forgeOpen = false;
  assert.equal(shellBoss(core).cages[2].named, 'moru', 'v0.22 meta: forgeOpen이 먼저(forge는 ★ 객체)');
  const plain = calmNight();
  assert.equal(shellBoss(plain).cages[2].named, null, '성장 없는 옛 판에는 모루가 없다');
  const rang = calmNight();
  rang.director.namedDone = { dodam: true };
  assert.equal(shellBoss(rang, 'queenSpider').cages[2].named, 'rang');
  const rangSeen = calmNight();
  rangSeen.director.namedDone = { dodam: true, rang: true };
  assert.equal(shellBoss(rangSeen, 'queenSpider').cages[2].named, null, '80초에 랑이 나온 판');
});

test('모루: 2:30 북쪽 무리는 없다. 왕밤송이 마지막 우리에서 풀려나 한 줄(namedAppeared), 맡기면 moruRescued', () => {
  const state = calmNight({ meta: { char: 'pio', train: {} } });
  state.director.quiet = false;
  state.t = 140;
  const early = run(state, 20);
  assert.ok(!early.some(e => e.type === 'namedAppeared' && e.named === 'moru'), '2:30 모루 없음');
  assert.ok(!state.lost.some(v => v.named === 'moru'));
  state.director.quiet = true;
  const mb = shellBoss(state);
  placePlayer(state, LH.x, LH.y + 420);
  pinMidboss(state, mb, LH.x + 600, LH.y);
  killEnemy(state, mb, 'burst');
  const events = run(state, 0.2);
  const opens = events.filter(e => e.type === 'cageOpen');
  assert.equal(opens.length, 3);
  assert.equal(opens[2].named, 'moru', 'cageOpen named는 id 문자열');
  assert.ok(events.some(e => e.type === 'namedAppeared' && e.named === 'moru'));
  const moru = state.lost.find(v => v.named === 'moru');
  assert.ok(moru && moru.captive && moru.fromBoss === 'kingBurr');
  assert.deepEqual(runSummary(state).captives.named, ['moru']);
  // 데려와 맡긴다
  state.lost.splice(state.lost.indexOf(moru), 1);
  moru.status = 'line';
  state.line.push(moru);
  state.lighthouse.charge = 1;
  const bank = bankAndResolve(state);
  const banked = bank.find(e => e.type === 'captiveBanked');
  assert.deepEqual({ n: banked.n, named: banked.named }, { n: 1, named: ['moru'] });
  const after = run(state, 0.5); // 폭발 정지 프레임 뒤
  assert.ok(after.some(e => e.type === 'moruRescued') || bank.some(e => e.type === 'moruRescued'));
  assert.equal(runSummary(state).moruRescued, true);
});

test('작은 포획자(1:30 큰 나방): 장면표 우두머리 첫 번째, 우리 하나(2명) · 50%에서 껍데기 한 번 · 맡겨 깨면 2명', () => {
  const state = sceneNight();
  state.t = 88;
  const events = runUntil(state, 4, (s, ev) => ev.some(e => e.type === 'eliteSpawn'));
  const spawn = events.find(e => e.type === 'eliteSpawn');
  assert.equal(spawn.kind, 'moth');
  const captor = state.enemies.find(e => e.id === spawn.id);
  assert.equal(captor.captor, true);
  assert.deepEqual(captor.cages, [{ n: 2, named: null, open: false }]);
  assert.ok(events.some(e => e.type === 'captorSpawn' && e.id === captor.id));
  state.director.quiet = true;
  captor.speed = 0;
  captor.x = LH.x + 200;
  captor.y = LH.y;
  placePlayer(state, LH.x, LH.y + 420);
  captor.hp = captor.maxHp * 0.49;
  let ev = run(state, STEP);
  assert.ok(ev.some(e => e.type === 'shellClose' && e.bossKind === 'moth' && e.bossId === captor.id && e.index === 0));
  state.lighthouse.charge = 1;
  addLine(state, 2);
  ev = bankAndResolve(state);
  assert.ok(ev.some(e => e.type === 'shellBreak' && e.bossId === captor.id));
  const open = ev.find(e => e.type === 'cageOpen');
  assert.ok(open && open.n === 2 && open.bossKind === 'moth' && open.left === 0);
  if (!captor.dead) {
    captor.hp = captor.maxHp * 0.2;
    ev = run(state, 3);
    assert.ok(!ev.some(e => e.type === 'shellClose'), '껍데기는 한 번만');
  }
  // 나루 장면표에는 포획자가 없다(같은 첫 우두머리여도 장면표에 captor가 없으면 보통 우두머리)
  const quiet = calmNight();
  const plain = spawnElite(quiet, 'moth');
  assert.equal(plain.captor, undefined);
  armCaptor(quiet, plain);
  assert.equal(plain.shell.count, 1);
});

// ── 빛 머금기 ──

test('빛 머금기: 충전된 맡기기 3명 이상 · 1명당 perVillager초(QA 2차 2.2) · 붙잡혔던 사람 +0.5초 · 최대 cap초(24) · 머금는 동안 다시 맡기면 더한다 · 끝나면 infuseEnd', () => {
  const state = calmNight();
  placePlayer(state, LH.x, LH.y + 420);
  state.lighthouse.charge = 1;
  addLine(state, 2);
  let events = bankAndResolve(state);
  assert.ok(!events.some(e => e.type === 'infuse'), '2명은 머금지 않는다');
  assert.equal(infusionOn(state), false);
  assert.equal(hudSnapshot(state).infusion, null);
  state.lighthouse.charge = 0;
  addLine(state, 5);
  events = bankAndResolve(state);
  assert.ok(!events.some(e => e.type === 'infuse'), '충전 안 된 맡기기는 머금지 않는다');
  state.lighthouse.charge = 1;
  const line = addLine(state, 4);
  line[2].captive = true;
  line[3].captive = true;
  events = bankAndResolve(state);
  const infuse = events.find(e => e.type === 'infuse');
  assert.ok(infuse, '머금기');
  const want = Math.round((4 * INFUSION.perVillager + 2 * INFUSION.captiveBonus) * 100) / 100; // 4명 × 2.2 + 붙잡혔던 2명 × 0.5 = 9.8
  assert.deepEqual({ dur: infuse.dur, n: infuse.n, gold: infuse.gold, captives: infuse.captives }, { dur: want, n: 4, gold: false, captives: 2 });
  const banked = events.find(e => e.type === 'captiveBanked');
  assert.deepEqual({ n: banked.n, named: banked.named }, { n: 2, named: [] });
  assert.equal(infusionOn(state), true);
  const hud = hudSnapshot(state).infusion;
  assert.ok(hud && Math.abs(hud.dur - want) < 1e-9 && hud.left > 4 && hud.gold === false);
  // 1초 뒤 다시 3명 → 남은 시간 + 3 × perVillager
  run(state, 1);
  const left = state.infusion.until - state.t;
  startInfusion(state, { n: 3 });
  assert.ok(Math.abs(state.infusion.until - state.t - (left + 3 * INFUSION.perVillager)) < 1e-9, '남은 시간에 더한다');
  startInfusion(state, { n: 20 });
  assert.ok(Math.abs(state.infusion.until - state.t - INFUSION.cap) < 1e-9, `최대 ${INFUSION.cap}초`);
  startInfusion(state, { n: 20, gold: true });
  assert.ok(Math.abs(state.infusion.until - state.t - INFUSION.goldCap) < 1e-9, `금빛이면 최대 ${INFUSION.goldCap}초`);
  events = run(state, INFUSION.goldCap + 0.1);
  assert.ok(events.some(e => e.type === 'infuseEnd'));
  assert.equal(infusionOn(state), false);
  assert.equal(state.infusion, null);
  const sum = runSummary(state).infusion;
  assert.equal(sum.count, 1, '이어 붙인 머금기는 한 번');
  assert.ok(Math.abs(sum.time - (1 + INFUSION.goldCap)) < 0.2, `머금은 초 ${sum.time}`);
});

test('빛 머금기: 금빛 귀환이면 ×1.5(최대 goldCap초) · 머금는 동안 처치를 센다(그 맡기기의 폭발 처치는 빼고)', () => {
  const state = calmNight();
  startInfusion(state, { n: 3, gold: true });
  assert.ok(Math.abs(state.infusion.dur - 3 * INFUSION.perVillager * INFUSION.goldScale) < 1e-9);
  assert.equal(state.infusion.gold, true);
  const kills0 = state.stats.kills;
  state.stats.kills += 4; // 머금은 동안 처치 넷
  run(state, STEP);
  assert.equal(runSummary(state).infusion.kills, 4);
  run(state, state.infusion.until - state.t + 0.1); // QA 2차: 머금기가 길어져(3명 금빛 9.9초) 끝날 때까지 돈다
  state.stats.kills += 3; // 끝난 뒤 처치는 세지 않는다
  run(state, STEP);
  assert.equal(runSummary(state).infusion.kills, 4);
  assert.ok(state.stats.kills > kills0);
});

// ── 첫 판 안내 6단계 ──

test('첫 판 안내 6단계: rescue → bank(옛 단계 글) · infuse(첫 머금기) · card(첫 카드 창) · captor(포획자 껍데기) · boss(왕밤송이 껍데기), 한 번씩·막히지 않는다', () => {
  const state = startNight({ seed: 3, firstNight: true });
  const stages = [];
  const events = run(state, 40, s => (s.tutorial.step === 'move' ? { x: 1, y: 0 } : { x: 0, y: 0 }), e => { if (e.type === 'tutorialStage') stages.push(e); });
  assert.ok(events.length > 0);
  assert.deepEqual(stages.slice(0, 2).map(e => [e.stage, e.index]), [['rescue', 1], ['bank', 2]], '보리 → 등대 단계(가만히 있어도 넘어간다)');
  assert.ok(stages.every(e => typeof e.text === 'string' && e.text.length > 0));
  // 첫 머금기 → infuse
  state.lighthouse.charge = 1;
  startInfusion(state, { n: 3 });
  let ev = run(state, STEP);
  assert.ok(ev.some(e => e.type === 'tutorialStage' && e.stage === 'infuse' && e.index === 3));
  // 포획자·왕밤송이가 처음 껍데기를 닫을 때
  clearWorld(state);
  const captor = spawnElite(state, 'moth');
  armCaptor(state, captor);
  captor.hp = captor.maxHp * 0.4;
  ev = run(state, 2 * STEP);
  assert.ok(ev.some(e => e.type === 'tutorialStage' && e.stage === 'captor' && e.index === 5));
  const mb = spawnMidboss(state, 'kingBurr');
  armActBoss(state, mb);
  run(state, 1.5);
  mb.hp = mb.maxHp * 0.7;
  ev = run(state, 2 * STEP);
  assert.ok(ev.some(e => e.type === 'tutorialStage' && e.stage === 'boss' && e.index === 6));
  // 다시 닫혀도 단계는 한 번
  const all = [...stages, ...ev];
  assert.equal(all.filter(e => e.type === 'tutorialStage' && e.stage === 'boss').length, 1);
  // 보통 판에는 단계가 없다
  const later = calmNight();
  startInfusion(later, { n: 3 });
  assert.ok(!run(later, STEP).some(e => e.type === 'tutorialStage'));
});

// ── HUD·요약 ──

test('HUD·요약 계약: hud.night · hud.actBoss · hud.infusion · hud.preview.bossIn, 요약 infusion · shells · captives · acts', () => {
  const state = calmNight();
  const hud = hudSnapshot(state);
  assert.deepEqual(Object.keys(hud.night).sort(), ['act', 'actProgress', 'acts', 'bossAlive', 'id', 'name']);
  assert.equal(hud.night.acts, 3);
  assert.equal(hud.actBoss, null);
  assert.equal(hud.infusion, null);
  run(state, STEP);
  assert.equal(typeof hudSnapshot(state).preview.bossIn, 'boolean');
  state.t = 85;
  assert.ok(Math.abs(hudSnapshot(state).night.actProgress - 85 / 170) < 1e-9, '1막: 왕밤송이(2:50)까지');
  const sum = runSummary(state);
  assert.deepEqual(sum.infusion, { count: 0, time: 0, kills: 0 });
  assert.deepEqual(sum.shells, { closed: 0, broken: 0, cracked: 0 });
  assert.deepEqual(sum.captives, { freed: 0, banked: 0, named: [] });
  assert.deepEqual(sum.acts, { at: [null, 0, null, null], bossKilledAt: [null, null, null] });
  // 나루(막 없음)는 1막 하나
  const ferry = startNight({ seed: 2, night: 'ferry', firstNight: false });
  assert.deepEqual(hudSnapshot(ferry).night, { id: 'ferry', name: ferry.night.name, act: 1, acts: 1, actProgress: 0, bossAlive: false });
  assert.deepEqual(runSummary(ferry).acts, { at: [null, 0], bossKilledAt: [null] });
});

// ── 봇·결정성 ──

for (const [label, strategy, experiment] of [['피오 balanced', 'balanced', null], ['다올 threadLoop', 'threadLoop', 'weaver'], ['도담 builder', 'builder', 'builder']]) {
  test(`봇(${label}): 껍데기 보스를 등대 반경으로 끌고 와 맡겨 깬다`, () => {
    const state = calmNight({ experiment });
    state.player.fireCd = 0;
    const mb = shellBoss(state);
    placePlayer(state, LH.x - 420, LH.y + 380);
    pinMidboss(state, mb, LH.x - 380, LH.y + 200);
    mb.speed = ENEMIES.kingBurr.speed;
    mb.hp = mb.maxHp * 0.74;
    run(state, STEP);
    assert.equal(mb.shell.on, true);
    addLine(state, 2);
    for (const v of state.line) v.fireCd = 1;
    const bot = createBot(STRATEGIES[strategy]);
    let broke = null;
    for (let i = 0; i < 60 * 40 && !broke; i++) {
      calmPick(state);
      stepNight(state, STEP, bot.input(state));
      broke = drainEvents(state).find(e => e.type === 'shellBreak');
    }
    assert.ok(broke, `40초 안에 깬다(보스 ${Math.round(Math.hypot(mb.x - LH.x, mb.y - LH.y))}, 줄 ${state.line.length})`);
  });
}

test('봇: 우리에서 나온 사람을 먼저 줍는다(같은 거리면 붙잡혔던 사람)', () => {
  const state = calmNight();
  placePlayer(state, LH.x, LH.y + 300);
  const bot = createBot(STRATEGIES.balanced);
  state.lost.push({ id: 9001, x: LH.x - 200, y: LH.y + 300, status: 'lost', variant: 0, named: null, cluster: 'w:1', fireCd: 1, timer: 0, tx: LH.x - 200, ty: LH.y + 300, joinedAt: 0 });
  state.lost.push({ id: 9002, x: LH.x + 200, y: LH.y + 300, status: 'lost', variant: 0, named: null, cluster: 'caged', captive: true, fireCd: 1, timer: 0, tx: LH.x + 200, ty: LH.y + 300, joinedAt: 0 });
  const dir = bot.input(state);
  assert.ok(dir.x > 0.5, `붙잡혔던 사람(오른쪽) 쪽으로 ${JSON.stringify(dir)}`);
});

test('결정성: 같은 시드 두 판(봇 4분)은 요약·사건 수가 같다(막·껍데기·우리·머금기 포함)', () => {
  const play = () => {
    const state = startNight({ seed: 77, firstNight: false, event: 'market', slot80: 'dodam' });
    const bot = createBot(STRATEGIES.balanced);
    let count = 0;
    for (let i = 0; i < 60 * 240 && state.phase !== 'ended'; i++) {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      else if (state.phase === 'chest') claimChest(state);
      stepNight(state, STEP, bot.input(state));
      count += drainEvents(state).length;
    }
    const sum = runSummary(state);
    return JSON.stringify({ count, t: state.t, sum: { infusion: sum.infusion, shells: sum.shells, captives: sum.captives, acts: sum.acts, kills: state.stats.kills, banked: state.stats.banked, act: sum.act } });
  };
  assert.equal(play(), play());
});

test('판 길이 지킴이: 막 보스를 오래 끌어도 막힘 방지(30초 금 · 성남)로 판이 끝으로 간다(왕거미를 무기만으로 깎는 판)', () => {
  // 맡기지 않고 무기만 쓰는 판: 껍데기는 30초 뒤 금이 가 ×0.6이 되므로 무기로도 쓰러진다
  const state = calmNight();
  state.act = 2;
  state.director.actStarts[2] = 220;
  state.t = 400;
  const mb = shellBoss(state, 'queenSpider');
  placePlayer(state, LH.x, LH.y + 420);
  pinMidboss(state, mb, LH.x + 600, LH.y + 200);
  let guard = 0;
  let events = [];
  while (!mb.dead && guard++ < 60 * 400) {
    damageEnemy(state, mb, 1, 'spark', 0, 0, 0); // 무기만: 틱마다 1(초당 60, 껍데기 ×0.2 → 12, 금 간 뒤 ×0.6 → 36)
    stepNight(state, STEP, { x: 0, y: 0 });
    events.push(...drainEvents(state));
    if (events.length > 5000) events = events.filter(e => e.type !== 'shellPing' && e.type !== 'enemyHit');
  }
  assert.ok(mb.dead, '쓰러진다');
  assert.ok(events.filter(e => e.type === 'shellCrack').length >= 1, '금이 간 껍데기로 깎았다');
  run(state, 0.2);
  assert.equal(state.act, 3, '3막');
});
