// v0.22 빛을 잇는 밤(Core-A): 막은 보스가 쓰러져야 넘어간다 · 밤 시계 · 성난 보스 · 우리와 붙잡힌 사람 ·
// 빛 머금기 켜기 · HUD·판 요약 · 봇 · 결정성. 설계: docs/design/afterlight-v022-signature.md §2·§3·§8.1·§12
// v0.23(오너 테스트 #4, PM 결정): 어둠 껍데기·작은 포획자를 껐다. 그 시험(닫힘·깨기·보스 들어옴·포획자·첫 판 안내 6단계·봇 끌기·막힘 방지)은
// test/core/v023-night.test.js가 "닫지 않는다·쓰러지면 그 자리에서 우리·보통 우두머리·5단계·그냥 싸운다"로 바꿔 본다.
// 규칙 테스트는 진행자를 멈춘 조용한 밤에서 검사할 것만 놓는다. 막 흐름은 장면을 켠 밤(sceneNight)에서 실제 진행자로 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, hudSnapshot, runSummary, chooseCard, claimChest, STEP } from '../../src/core/sim.js';
import { hpCurveScale, actSpeedScale, syncMidboss } from '../../src/core/enemies.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { spawnBoss } from '../../src/core/boss.js';
import { mothRate, lerpTable, armActBoss, beatAt, nightNominal } from '../../src/core/director.js';
import { killEnemy } from '../../src/core/damage.js';
import { burstRadius } from '../../src/core/lighthouse.js';
import { infusionOn, startInfusion } from '../../src/core/infusion.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { ACTS, NIGHT_BEATS, TIMELINE, SHELL, CAPTIVES, INFUSION, ENRAGE, BOSS, LIGHTHOUSE } from '../../src/core/config.js';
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

// 막 보스(왕밤송이) 하나를 조용한 밤에 놓는다(v0.23: 껍데기는 닫지 않는다, 우리 셋만)
function actBoss(state, kind = 'kingBurr') {
  const mb = spawnMidboss(state, kind);
  armActBoss(state, mb);
  drainEvents(state);
  return mb;
}

// ── 계약 ──

test('v0.22 수치 계약: INFUSION 이름·값, 우리, 막 보스·성남, 명목 시각(왕거미 2막 + 3:00 · 장수풍뎅이 3막 + 1:40). v0.23: 껍데기·작은 포획자 끔', () => {
  // v0.22 QA 2차: 1명당 0.8 → 2.2초 · 최대 10 → 24초(금빛 12 → 30) · 기본 피해 0.92 → 0.76(머금은 시간 16~21% → 약 45%, 평균 화력은 맞춤)
  assert.deepEqual({ ...INFUSION }, { minBank: 3, perVillager: 2.2, cap: 24, goldScale: 1.5, goldCap: 30, captiveBonus: 0.5, mult: 1.35, cooldown: 0.8, baseScale: 0.76 });
  // v0.23(오너 테스트 #4, PM 결정): 껍데기 문턱을 비웠다(옛 [0.75, 0.5, 0.25] · 포획자 [0.5]). 나머지 값은 옛 그대로 남아 있다
  assert.deepEqual([...SHELL.at], []);
  assert.deepEqual([...SHELL.captorAt], []);
  assert.deepEqual([SHELL.closed, SHELL.cracked, SHELL.crackAfter, SHELL.breakDamage, SHELL.stagger, SHELL.pingGap], [0.2, 0.6, 30, 0.12, 2.5, 0.15]);
  assert.deepEqual([CAPTIVES.cages, CAPTIVES.perCage, CAPTIVES.captorCages, CAPTIVES.captorPerCage], [3, 3, 1, 2]);
  assert.deepEqual({ ...CAPTIVES.named }, { kingBurr: 'moru', queenSpider: 'rang' });
  assert.deepEqual(ACTS.map(a => [a.n, a.boss, a.enrageAfter]), [[1, 'kingBurr', 120], [2, 'queenSpider', 120], [3, 'beetle', 180]]);
  assert.deepEqual({ ...ENRAGE }, { speed: 1.3, pace: 0.7, crowd: 1.3 });
  assert.equal(NIGHT_BEATS.elites[0].at, 90);
  assert.ok(NIGHT_BEATS.elites.every(elite => !elite.captor), 'v0.23: 1:30 큰 나방은 보통 우두머리(작은 포획자 없음)');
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
  const mb = actBoss(a);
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
  const kb = actBoss(state);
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
  actBoss(state, 'queenSpider');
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
  const queen = actBoss(quiet, 'queenSpider');
  pinMidboss(quiet, queen, LH.x + 300, LH.y);
  queen.fanCd = 5;
  queen.enraged = true;
  run(quiet, STEP);
  assert.ok(Math.abs(queen.fanCd - (5 - STEP / ENRAGE.pace)) < 1e-9, '왕거미 부채 대기 ×0.7');
});

// (v0.23: 어둠 껍데기 시험은 껍데기를 끄면서 test/core/v023-night.test.js의 '닫지 않는다'·'맡겨도 깰 껍데기가 없다'로 바뀌었다)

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
  const kb = actBoss(quiet);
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
  assert.deepEqual(actBoss(closed).cages.map(c => c.named), [null, null, 'moru']);
  const open = calmNight({ meta: { char: 'pio', train: {}, forge: true } });
  assert.deepEqual(actBoss(open).cages.map(c => c.named), [null, null, null], '대장간이 열렸으면 이름 없는 사람');
  const core = calmNight({ meta: { char: 'pio', train: {} } });
  core.meta.forge = { spark: 1 };
  core.meta.forgeOpen = false;
  assert.equal(actBoss(core).cages[2].named, 'moru', 'v0.22 meta: forgeOpen이 먼저(forge는 ★ 객체)');
  const plain = calmNight();
  assert.equal(actBoss(plain).cages[2].named, null, '성장 없는 옛 판에는 모루가 없다');
  const rang = calmNight();
  rang.director.namedDone = { dodam: true };
  assert.equal(actBoss(rang, 'queenSpider').cages[2].named, 'rang');
  const rangSeen = calmNight();
  rangSeen.director.namedDone = { dodam: true, rang: true };
  assert.equal(actBoss(rangSeen, 'queenSpider').cages[2].named, null, '80초에 랑이 나온 판');
});

test('모루: 2:30 북쪽 무리는 없다. 왕밤송이 마지막 우리에서 풀려나 한 줄(namedAppeared), 맡기면 moruRescued', () => {
  const state = calmNight({ meta: { char: 'pio', train: {} } });
  state.director.quiet = false;
  state.t = 140;
  const early = run(state, 20);
  assert.ok(!early.some(e => e.type === 'namedAppeared' && e.named === 'moru'), '2:30 모루 없음');
  assert.ok(!state.lost.some(v => v.named === 'moru'));
  state.director.quiet = true;
  const mb = actBoss(state);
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

// (v0.23: 첫 판 안내는 5단계, test/core/v023-night.test.js)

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

