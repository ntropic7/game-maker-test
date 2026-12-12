// v0.23 「친절한 밤」(코어): 보스 특수조건 빼기. 오너 테스트 #4 "보스에 특수조건 달면 피로감이 심해" → PM 결정
// - 막 보스(왕밤송이·왕거미·장수풍뎅이)는 남는다(쓰러뜨려야 다음 막). 어둠 껍데기는 닫지 않는다(config SHELL.at·captorAt = []).
// - 1:30 작은 포획자(망태 대장)는 없다: 보통 큰 나방 우두머리(v0.21처럼).
// - 막 보스의 우리는 남는다: 보스가 쓰러지면 그 자리에서 한꺼번에 열린다(모루·랑도 그때).
// - 첫 판 안내는 5단계: captor를 빼고 boss는 첫 막 보스가 나올 때 한 번.
// - 봇은 보스를 등대로 끌고 가지 않고 그냥 싸워서 잡는다.
// 규칙 테스트는 진행자를 멈춘 조용한 밤에서 검사할 것만 놓는다. 막 흐름은 장면을 켠 밤에서 실제 진행자로 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, hudSnapshot, runSummary, chooseCard, claimChest, STEP } from '../../src/core/sim.js';
import { syncMidboss } from '../../src/core/enemies.js';
import { spawnMidboss } from '../../src/core/midboss.js';
import { spawnBoss } from '../../src/core/boss.js';
import { armActBoss, TEACH_STAGES } from '../../src/core/director.js';
import { damageEnemy, damageBoss, killEnemy } from '../../src/core/damage.js';
import { burstRadius } from '../../src/core/lighthouse.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { GROWTH_COPY } from '../../src/core/growthCopy.js';
import { NIGHT_BEATS, FERRY_BEATS, TIMELINE, SHELL, CAPTIVES, ENEMIES, BOSS, LIGHTHOUSE, WORLD, PLAYER, META } from '../../src/core/config.js';
import { night, run, clearWorld } from './helpers.js';
import { quietNight, placePlayer, addLine, bankAndResolve, LH } from './helpers12.js';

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
  const state = (options.firstNight ? startNight({ seed: 5, event: null, ...options }) : night({ seed: 5, event: null, ...options }));
  clearWorld(state);
  state.line.length = 0;
  state.director.quiet = false;
  state.director.namedDone = { dodam: true, rang: true };
  state.tutorial.step = 'done';
  state.tutorial.done = true;
  state.tutorial.hint = null;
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

// 중간 보스를 내려앉힌 채 그 자리에 묶는다(걷기·구르기 없음)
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

// 막 보스(중간 보스 왕밤송이·왕거미) 하나를 조용한 밤에 놓는다
function actBoss(state, kind = 'kingBurr') {
  const mb = spawnMidboss(state, kind);
  armActBoss(state, mb);
  drainEvents(state);
  return mb;
}

// 3막 장수풍뎅이를 조용한 밤에 놓는다(막이 명목대로 넘어온 판)
function actBeetle(state) {
  state.act = 3;
  state.director.actStarts[2] = 220;
  state.director.actStarts[3] = 440;
  state.t = 540;
  spawnBoss(state);
  armActBoss(state, state.boss);
  drainEvents(state);
  const boss = state.boss;
  boss.state = 'walk';
  boss.timer = 0;
  boss.chargeTimer = 99;
  boss.ashTimer = 99;
  return boss;
}

const SHELL_EVENTS = ['shellClose', 'shellCrack', 'shellBreak', 'shellPing', 'bossInRange', 'captorSpawn'];
const noShellEvents = (events, label) => {
  for (const type of SHELL_EVENTS) assert.ok(!events.some(e => e.type === type), `${label}: ${type} 없음`);
};

// ── 계약 ──

test('v0.23 수치 계약: 껍데기 문턱이 비었다 · 장면표에 작은 포획자가 없다 · 우리 셋(각 3명) · 첫 판 안내 5단계 · 보스 체력', () => {
  assert.deepEqual([...SHELL.at], [], '막 보스 껍데기 없음(옛 75·50·25%)');
  assert.deepEqual([...SHELL.captorAt], [], '작은 포획자 껍데기 없음(옛 50%)');
  assert.ok(NIGHT_BEATS.elites.every(elite => !elite.captor), '과수원 우두머리에 포획자 없음');
  assert.ok(FERRY_BEATS.elites.every(elite => !elite.captor), '나루 우두머리에 포획자 없음');
  assert.deepEqual(NIGHT_BEATS.elites[0].kinds, ['moth'], '1:30 우두머리는 큰 나방 그대로');
  assert.deepEqual([CAPTIVES.cages, CAPTIVES.perCage], [3, 3]);
  assert.deepEqual({ ...CAPTIVES.named }, { kingBurr: 'moru', queenSpider: 'rang' });
  assert.deepEqual([...TEACH_STAGES], ['rescue', 'bank', 'infuse', 'card', 'boss']);
  assert.equal(GROWTH_COPY.v22.tutorial.captor, undefined, '작가 묶음에도 captor 단계가 없다');
  // v0.23 밸런스(docs/qa/afterlight-v023-balance.md): 껍데기 깨기(최대 체력 12% × 3)와 닫힌 동안 ×0.2가 빠진 만큼 다시 맞춘 보스 체력
  assert.deepEqual([ENEMIES.kingBurr.hp, ENEMIES.queenSpider.hp, TIMELINE.laterNightBossHp, TIMELINE.firstNightBossHp, BOSS.beetleShellMultiplier], [1700, 6200, 4.2, 4.6, 0.7]); // v0.26 QA: 장수풍뎅이 3.6 → 4.2(첫 판 +0.4)
  assert.ok(Math.abs(TIMELINE.firstNightBossHp - TIMELINE.laterNightBossHp - 0.4) < 1e-9, '첫 판 보스는 보통 판 +0.4(PM 3차 규칙)');
});

// ── 껍데기 없음 ──

test('막 보스(왕밤송이·왕거미)는 체력이 75·50·25% 아래로 내려가도 껍데기를 닫지 않는다: 무기 피해 그대로 · 잠·기절이 걸린다 · HUD 껍데기 none', () => {
  for (const kind of ['kingBurr', 'queenSpider']) {
    const state = calmNight();
    const mb = actBoss(state, kind);
    placePlayer(state, LH.x, LH.y + 420);
    pinMidboss(state, mb, LH.x + 400, LH.y - 300);
    const events = [];
    for (const frac of [0.74, 0.49, 0.24, 0.05]) {
      mb.hp = mb.maxHp * frac;
      events.push(...run(state, 0.5));
      assert.equal(mb.shell.on, false, `${kind} ${frac}`);
      assert.equal(hudSnapshot(state).actBoss.shell, 'none');
      const hp = mb.hp;
      damageEnemy(state, mb, 10, 'spark', 0, 0, 0);
      assert.ok(Math.abs(hp - mb.hp - 10) < 1e-9, `${kind} ${frac}: 무기 피해 ×1`);
      events.push(...drainEvents(state));
    }
    noShellEvents(events, kind);
    // 껍데기 면역이 없으니 잠이 걸린다(중간 보스 기절 상한 stunCap까지)
    mb.sleep = 2;
    run(state, STEP);
    assert.ok(mb.sleep > 0, `${kind} 잠`);
    assert.deepEqual(runSummary(state).shells, { closed: 0, broken: 0, cracked: 0 });
    assert.equal(hudSnapshot(state).actBoss.cagesLeft, 3, '우리는 그대로 셋');
  }
  // 장수풍뎅이: 등껍질 배율(v0.23 PM ×0.7)만 남고, 등대 휘청임(stagger)도 걸린다
  const state = calmNight();
  const boss = actBeetle(state);
  const events = [];
  for (const frac of [0.74, 0.49, 0.24]) {
    boss.hp = boss.maxHp * frac;
    events.push(...run(state, 0.3));
    assert.equal(boss.shell.on, false);
    const hp = boss.hp;
    damageBoss(state, 100, 'spark');
    assert.ok(Math.abs(hp - boss.hp - 100 * BOSS.beetleShellMultiplier) < 1e-9, '등껍질 ×0.7만');
  }
  boss.stagger = 2;
  run(state, STEP);
  assert.ok(boss.stagger > 1.9, '휘청임 면역 없음');
  noShellEvents(events, 'beetle');
});

test('맡겨도 깰 껍데기가 없다: 등대 폭발 반경 안 보스에 "보스 들어옴"이 켜지지 않고, 맡겨도 우리는 열리지 않는다', () => {
  const state = calmNight();
  const mb = actBoss(state);
  placePlayer(state, LH.x, LH.y + LIGHTHOUSE.radius + 60);
  addLine(state, 3);
  pinMidboss(state, mb, LH.x + burstRadius(3) + mb.radius - 20, LH.y);
  mb.hp = mb.maxHp * 0.6;
  let events = run(state, 0.3);
  assert.equal(hudSnapshot(state).preview.bossIn, false);
  state.lighthouse.charge = 1;
  events = events.concat(bankAndResolve(state));
  assert.ok(events.some(e => e.type === 'bankResult'));
  noShellEvents(events, '맡기기');
  assert.ok(!events.some(e => e.type === 'cageOpen'), '살아 있는 보스의 우리는 맡겨도 열리지 않는다');
  assert.deepEqual(mb.cages.map(c => c.open), [false, false, false]);
  assert.equal(hudSnapshot(state).preview.bossIn, false);
});

// ── 우리: 쓰러진 자리에서 한꺼번에 ──

test('막 보스가 쓰러지면 우리 셋이 그 자리에서 한꺼번에 열린다: 9명이 쓰러진 자리 곁 · 왕밤송이 → 모루, 왕거미 → 랑, 장수풍뎅이 → 9명 + 누리', () => {
  // 왕밤송이(대장간이 닫힌 성장 판이라 마지막 우리에 모루)
  const a = calmNight({ meta: { char: 'pio', train: {} } });
  const kb = actBoss(a);
  assert.deepEqual(kb.cages.map(c => c.named), [null, null, 'moru']);
  placePlayer(a, LH.x, LH.y + 420);
  const spot = { x: LH.x + 300, y: LH.y - 380 };
  pinMidboss(a, kb, spot.x, spot.y);
  killEnemy(a, kb, 'spark');
  let events = run(a, 0.2);
  let opens = events.filter(e => e.type === 'cageOpen');
  assert.equal(opens.length, 3, '우리 셋이 한꺼번에');
  assert.deepEqual(opens.map(e => [e.bossKind, e.n, e.left]), [['kingBurr', 3, 2], ['kingBurr', 3, 1], ['kingBurr', 3, 0]]);
  assert.equal(opens[2].named, 'moru');
  assert.ok(opens.every(e => e.t === opens[0].t), '같은 순간');
  let freed = a.lost.filter(v => v.captive);
  assert.equal(freed.length, 9);
  for (const v of freed) {
    assert.ok(Math.hypot(v.x - spot.x, v.y - spot.y) <= 34 + 1e-6, `쓰러진 자리 곁 ${Math.round(v.x)},${Math.round(v.y)}`);
    assert.equal(v.fromBoss, 'kingBurr');
    assert.equal(v.cluster, 'caged');
  }
  assert.ok(events.some(e => e.type === 'namedAppeared' && e.named === 'moru' && e.captive));
  assert.equal(freed.filter(v => v.named === 'moru').length, 1);
  assert.deepEqual(runSummary(a).captives, { freed: 9, banked: 0, named: ['moru'] });
  assert.equal(a.act, 2, '보스가 쓰러져 2막');
  noShellEvents(events, '왕밤송이');
  // 왕거미(80초에 랑이 나오지 않은 판이라 마지막 우리에 랑)
  const b = calmNight();
  b.director.namedDone = { dodam: true };
  b.act = 2;
  b.director.actStarts[2] = 220;
  b.t = 400;
  const queen = actBoss(b, 'queenSpider');
  assert.equal(queen.cages[2].named, 'rang');
  placePlayer(b, LH.x, LH.y + 420);
  const spot2 = { x: LH.x - 320, y: LH.y + 200 };
  pinMidboss(b, queen, spot2.x, spot2.y);
  killEnemy(b, queen, 'spark');
  events = run(b, 0.2);
  opens = events.filter(e => e.type === 'cageOpen');
  assert.equal(opens.length, 3);
  assert.equal(opens[2].named, 'rang');
  freed = b.lost.filter(v => v.captive);
  assert.equal(freed.length, 9);
  assert.ok(freed.every(v => Math.hypot(v.x - spot2.x, v.y - spot2.y) <= 34 + 1e-6));
  assert.ok(freed.some(v => v.named === 'rang'));
  assert.ok(events.some(e => e.type === 'namedAppeared' && e.named === 'rang'));
  assert.equal(b.act, 3);
  // 장수풍뎅이: 우리 셋 + 누리(옛 길 그대로)
  const c = calmNight();
  const boss = actBeetle(c);
  placePlayer(c, LH.x - 300, LH.y + 300);
  boss.x = LH.x + 180;
  boss.y = LH.y - 160;
  const spot3 = { x: boss.x, y: boss.y };
  boss.hp = 0;
  events = run(c, 0.2);
  opens = events.filter(e => e.type === 'cageOpen');
  assert.equal(opens.length, 3);
  assert.ok(opens.every(e => e.bossKind === 'beetle'));
  freed = c.lost.filter(v => v.captive);
  assert.equal(freed.length, 9);
  assert.ok(freed.every(v => Math.hypot(v.x - spot3.x, v.y - spot3.y) <= 34 + 1e-6));
  assert.ok(events.some(e => e.type === 'nuriFreed'), '누리는 지금처럼');
  assert.equal(runSummary(c).captives.freed, 9);
  noShellEvents(events, '장수풍뎅이');
});

test('맵 구석에서 쓰러져도 쏟아진 사람은 맵 안(피오가 닿는 자리)에 선다. 과수원에는 물이 없다', () => {
  const corners = [{ x: 12, y: 16 }, { x: WORLD.width - 12, y: 16 }, { x: 12, y: WORLD.height - 8 }, { x: WORLD.width - 12, y: WORLD.height - 8 }];
  for (const corner of corners) {
    const state = calmNight();
    assert.equal(state.terrain, null);
    const mb = actBoss(state);
    placePlayer(state, LH.x, LH.y + 420);
    pinMidboss(state, mb, corner.x, corner.y);
    killEnemy(state, mb, 'spark');
    run(state, 0.2);
    const freed = state.lost.filter(v => v.captive);
    assert.equal(freed.length, 9);
    for (const v of freed) {
      // 피오가 갈 수 있는 곳: x 20 ~ 너비 − 20, y 30 ~ 높이 − 16(player.js)
      assert.ok(v.x >= 20 && v.x <= WORLD.width - 20 && v.y >= 30 && v.y <= WORLD.height - 16, `구석 ${corner.x},${corner.y} → ${v.x},${v.y}`);
      assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y));
    }
  }
  assert.ok(PLAYER.radius > 0);
});

// ── 1:30 우두머리 ──

test('1:30 우두머리는 포획자가 아니다: 보통 큰 나방(우리·껍데기·경고 줄 없음, 진행 막대 표식에도 없음 · v0.24: 우두머리 안내 줄도 없음)', () => {
  const state = sceneNight();
  state.options.tipsSeen = {};
  state.t = 88;
  const events = runUntil(state, 4, (s, ev) => ev.some(e => e.type === 'eliteSpawn'));
  const spawn = events.find(e => e.type === 'eliteSpawn');
  assert.ok(spawn, '1:30 우두머리');
  assert.equal(spawn.kind, 'moth');
  const elite = state.enemies.find(e => e.id === spawn.id);
  assert.ok(elite && elite.elite);
  assert.ok(!elite.captor, '포획자 아님');
  assert.equal(elite.cages, undefined, '우리 없음');
  assert.equal(elite.shell, undefined, '껍데기 없음');
  assert.ok(!(state.director.shellOwners || []).includes(elite));
  assert.ok(!events.some(e => e.type === 'tip' && e.text === '졸개 부르기 전에 잡아!'), 'v0.24: 우두머리 안내 줄(ELITE_TIPS)은 뺐다');
  assert.ok(!state.stats.tipsNew.some(key => key.startsWith('elite-')));
  assert.ok(!events.some(e => e.type === 'tip' && /망태|껍데기|우리/.test(e.text || '')));
  state.director.quiet = true;
  elite.hp = elite.maxHp * 0.4;
  const later = run(state, 1);
  noShellEvents([...events, ...later], '1:30 우두머리');
  assert.ok(hudSnapshot(state).marks.filter(m => m.kind === 'elite').every(m => !m.captor));
});

// ── 첫 판 안내 ──

// v0.24(오너 테스트 #5): 막 보스 경고 줄(옛 shell.bossWarn "보스 등에 사람이 갇혔어! 쓰러뜨려서 구해!")은 뺐다. 첫 판의 단계 글은 남는다.
const OLD_BOSS_WARN = '보스 등에 사람이 갇혔어! 쓰러뜨려서 구해!';

test('첫 판 안내 5단계: rescue → bank → infuse → card는 그대로, boss는 첫 막 보스(왕밤송이)가 나올 때 한 번(v0.24: 그 밖의 보스 경고 줄은 없다)', () => {
  // 1·2단계(옛 단계 글, 가만히 있어도 넘어간다)
  const first = startNight({ seed: 3, firstNight: true });
  const stages = [];
  run(first, 40, s => (s.tutorial.step === 'move' ? { x: 1, y: 0 } : { x: 0, y: 0 }), e => { if (e.type === 'tutorialStage') stages.push(e); });
  assert.deepEqual(stages.slice(0, 2).map(e => [e.stage, e.index]), [['rescue', 1], ['bank', 2]]);
  // 5단계: 장면을 켠 첫 판에서 2:50 왕밤송이가 나오는 순간
  const state = sceneNight({ firstNight: true, meta: { char: 'pio', train: {} } });
  state.t = 168;
  let events = runUntil(state, 5, (s, ev) => ev.some(e => e.type === 'midbossSpawn'));
  events = events.concat(runUntil(state, 0.1, () => false));
  const spawn = events.find(e => e.type === 'midbossSpawn');
  assert.ok(spawn && spawn.kind === 'kingBurr');
  const stage = events.filter(e => e.type === 'tutorialStage');
  assert.equal(stage.length, 1);
  const want = GROWTH_COPY.v22.tutorial.boss;
  assert.equal(want, '보스를 처치하면 다음 막으로 넘어가요.');
  assert.deepEqual({ stage: stage[0].stage, index: stage[0].index, text: stage[0].text }, { stage: 'boss', index: 5, text: want });
  assert.ok(Math.abs(stage[0].t - spawn.t) <= 2 * STEP, '나오는 순간');
  assert.equal(state.tip.text, want, '안내 줄은 단계 글');
  assert.ok(!events.some(e => e.type === 'tip' && e.text === OLD_BOSS_WARN), '첫 막 보스는 단계 글만');
  // 왕밤송이를 쓰러뜨리면 다음 막. 왕거미가 나올 때는 단계도 경고 줄도 없다(v0.24)
  killEnemy(state, state.director.midboss, 'spark');
  events = runUntil(state, 240, (s, ev) => ev.some(e => e.type === 'midbossSpawn'));
  const queen = events.find(e => e.type === 'midbossSpawn');
  assert.ok(queen && queen.kind === 'queenSpider');
  events = events.concat(runUntil(state, 0.1, () => false));
  // (막 선물 카드 창이 열리면 card 단계는 뜰 수 있다. boss는 한 번뿐)
  assert.ok(!events.some(e => e.type === 'tutorialStage' && e.stage === 'boss'), 'boss 단계는 한 번');
  assert.equal(GROWTH_COPY.v22.shell.bossWarn, undefined, 'v0.24: 보스 경고 글 칸은 지웠다');
  assert.ok(!events.some(e => e.type === 'tip' && e.text === OLD_BOSS_WARN), 'v0.24: 왕거미가 나와도 경고 줄 없음');
  assert.ok(Math.abs(state.tutorial.stages.boss - spawn.t) <= 2 * STEP);
  // 보통 판: 단계도 보스 경고 줄도 없다(v0.24). 보스는 "지금 할 일" 줄이 말한다
  const later = sceneNight();
  later.t = 168;
  const ev2 = runUntil(later, 5, (s, ev) => ev.some(e => e.type === 'midbossSpawn'));
  assert.ok(ev2.some(e => e.type === 'midbossSpawn'));
  assert.ok(!ev2.some(e => e.type === 'tutorialStage'));
  assert.ok(!ev2.some(e => e.type === 'tip' && e.text === OLD_BOSS_WARN), 'v0.24: 보스 경고 줄 없음');
});

// ── 봇 ──

for (const [label, strategy, experiment] of [['피오 balanced', 'balanced', null], ['다올 threadLoop', 'threadLoop', 'weaver'], ['도담 builder', 'builder', 'builder']]) {
  test(`봇(${label}): 막 보스를 등대로 끌고 가지 않고 그냥 싸워서 잡는다`, () => {
    const state = calmNight({ experiment });
    state.player.fireCd = 0;
    const mb = actBoss(state);
    placePlayer(state, LH.x - 300, LH.y + 320);
    mb.x = LH.x - 300;
    mb.y = LH.y - 120;
    mb.holdX = mb.x;
    mb.holdY = mb.y;
    mb.hp = 80; // 1레벨 첫 무기라 화력이 낮다(왕밤송이 425 체력에 피오 85초 · 도담 55초 · 다올 90초 넘게): 싸움이 붙는지만 본다
    const bot = createBot(STRATEGIES[strategy]);
    const events = [];
    for (let i = 0; i < 60 * 90 && !mb.dead; i++) {
      calmPick(state);
      stepNight(state, STEP, bot.input(state));
      events.push(...drainEvents(state).filter(e => SHELL_EVENTS.includes(e.type) || e.type === 'cageOpen'));
    }
    assert.ok(mb.dead, `90초 안에 쓰러뜨린다(남은 체력 ${Math.round(mb.hp)})`);
    assert.equal(bot.memory.shellGoal, undefined, '껍데기 끌기 기억 없음');
    noShellEvents(events, label);
    run(state, 0.1);
    assert.equal(state.lost.filter(v => v.captive).length + state.line.filter(v => v.captive).length, 9, '쓰러진 자리에서 우리 셋');
  });
}

// ── 판 한 바퀴 ──

test('판 한 바퀴(봇, 끝 단계 훈련, 장날): 막 보스 셋이 나오고 쓰러져도 판 내내 껍데기·포획자 사건이 없고, 쓰러질 때마다 우리 셋이 그 순간 열린다', () => {
  const train = Object.fromEntries(META.train.map(item => [item.id, item.char && item.char !== 'pio' ? 0 : item.max]));
  const meta = { char: 'pio', train, found: [], open: [], forge: false, stars: {} };
  const state = startNight({ seed: 303, firstNight: false, event: 'market', slot80: 'dodam', meta });
  const bot = createBot(STRATEGIES.balanced);
  const counts = {};
  const opens = [];
  for (let i = 0; i < 60 * 900 && state.phase !== 'ended'; i++) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state);
    stepNight(state, STEP, bot.input(state));
    for (const e of drainEvents(state)) {
      counts[e.type] = (counts[e.type] || 0) + 1;
      if (e.type === 'cageOpen') opens.push(e);
    }
  }
  for (const type of SHELL_EVENTS) assert.equal(counts[type] || 0, 0, `${type} 0`);
  const sum = runSummary(state);
  assert.deepEqual(sum.shells, { closed: 0, broken: 0, cracked: 0 });
  const killed = sum.acts.bossKilledAt.filter(t => t !== null).length;
  assert.ok(killed >= 2, `막 보스 쓰러뜨림 ${JSON.stringify(sum.acts.bossKilledAt)}`);
  assert.equal(opens.length, 3 * killed, '쓰러진 막 보스마다 우리 셋');
  assert.equal(sum.captives.freed, 9 * killed);
  assert.ok(sum.captives.named.includes('moru'), '대장간이 닫힌 판: 왕밤송이 우리에서 모루');
  // (장날 판은 랑이 진행자로 먼저 나와 왕거미 우리에는 이름 없는 사람만 있다. 랑 우리는 위 단위 시험이 본다)
  for (const kind of ['kingBurr', 'queenSpider']) {
    const at = opens.filter(e => e.bossKind === kind).map(e => e.t);
    assert.equal(at.length, 3);
    assert.ok(at.every(t => t === at[0]), `${kind} 우리는 같은 순간`);
  }
});
