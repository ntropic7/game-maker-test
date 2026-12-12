// v0.12 경계 사례 탐색. 통과 테스트는 "이 경우도 안전하다"는 회귀 기록이고, todo(G#)는 결함 재현이다.
// 결함 설명·심각도·추정 위치는 docs/qa/afterlight-v012-qa.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepNight, drainEvents, chooseCard, forceGoldWindow, runSummary, STEP } from '../../src/core/sim.js';
import { spawnBoss } from '../../src/core/boss.js';
import { spawnEnemy, hpCurveScale } from '../../src/core/enemies.js';
import { dropFrom } from '../../src/core/line.js';
import { startBank } from '../../src/core/lighthouse.js';
import { EVENTS, LINE, MISSION } from '../../src/core/config.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { LH, FROZEN, quietNight, farPlayer, placePlayer, ringEnemies, addVillager, addLine, bankAndResolve, untilCards, first, all, run } from './helpers12.js';

// 보스가 걷는 중이고(돌진·재 비 없음) 등대 옆에 있는 보스전
function bossFight(options = {}) {
  const state = quietNight(options);
  state.t = 230;
  state.director.bossWarned = true;
  spawnBoss(state);
  Object.assign(state.boss, { state: 'walk', x: LH.x + 120, y: LH.y, chargeTimer: 99, ashTimer: 99 });
  state.director.cagedTimer = 1e9;
  return state;
}

test('G5 보스를 쓰러뜨린 금빛 귀환의 금빛 창은 누리를 맡겨 새벽이 오기 전에 열린다', () => {
  const state = bossFight();
  state.stats.banked = MISSION.goal; // v0.20 새벽 조건(구조 목표)은 채운 상태로 본다
  state.boss.hp = 50;
  addLine(state, 6);
  ringEnemies(state, 6, 150, { from: Math.PI, to: Math.PI * 2 });
  placePlayer(state, LH.x, LH.y + 40);
  // 카드 창이 열리면 고른다(창이 남아 있는 동안에는 누리를 맡기지 않는다).
  const events = [];
  for (let i = 0; i < 10 * 60 && !events.some(e => e.type === 'dawn'); i++) {
    if (state.phase === 'cards') {
      chooseCard(state, state.cards.offer[0].id);
      events.push(...drainEvents(state));
      continue;
    }
    stepNight(state, STEP, { x: 0, y: 0 });
    events.push(...drainEvents(state));
  }
  assert.equal(first(events, 'goldReturn')?.tier, 'gold', '금빛 귀환');
  assert.ok(first(events, 'bossDefeated'), '금빛 폭발로 보스 격파');
  assert.ok(first(events, 'dawn'), '누리를 맡겨 새벽');
  const dawnIndex = events.findIndex(e => e.type === 'dawn');
  assert.ok(events.slice(0, dawnIndex).some(e => e.type === 'cardsOffered' && e.gold), '새벽 전에 금빛 창');
});

test('보스전에 손주 넷을 맡겨도 금빛(보스 6 포함 K), 잔칫상 창, 충돌 없음', () => {
  const state = bossFight({ event: 'grandkids' });
  state.event.stage = 'done'; // 172초가 지난 뒤 줄에 남은 손주들
  farPlayer(state);
  for (let i = 0; i < 4; i++) addVillager(state, { kid: true });
  const events = bankAndResolve(state);
  const result = first(events, 'bankResult');
  assert.equal(result.tier, 'gold');
  assert.equal(result.k, 6, '보스는 6으로 센다');
  assert.equal(result.kidsAll, true);
  assert.ok(first(events, 'kidsAll'));
  untilCards(state);
  assert.equal(state.cards.offer[0].id, 'gold:bread');
  assert.equal(state.event.kidsHome, 4);
  // 관찰(G16)은 v0.26에서 닫혔다: 사건 성공(손주 넷 모두 등대로)은 사건이 진행 중일 때만 센다. 끝난 뒤 맡긴 손주는 금빛 귀환만 준다
  assert.equal(state.event.success, false);
});

test('장날 나방: 사건이 끝나면 목표가 풀리고, 보스 격파 뒤에는 흩어진다', () => {
  const state = quietNight({ event: 'market' });
  state.t = EVENTS.startAt + 1;
  state.event.stage = 'active';
  state.event.x = 500;
  state.event.y = 120;
  state.event.r = 90;
  placePlayer(state, 500, 1300);
  const moths = [0, 1, 2].map(i => spawnEnemy(state, 'moth', 200 + i * 300, 900, { goal: 'market', hp: 9999, maxHp: 9999 }));
  run(state, 0.5);
  assert.ok(moths.every(m => m.goal === 'market'));
  state.t = state.event.endAt - 0.05; // v0.26 사건마다 길이(장날 40초)
  run(state, 0.2);
  assert.ok(moths.every(m => m.goal === null), '끝나면 피오를 쫓는다');
  spawnBoss(state);
  state.boss.state = 'walk';
  state.boss.hp = 0;
  run(state, 0.1);
  assert.ok(moths.every(m => m.dead));
  assert.equal(state.enemies.length, 0);
});

test('G7 은실 그물로 떨어진 주민은 줄이 꽉 차 돌아올 자리가 없어도 시간이 음수인 채 멈춰 있지 않는다', () => {
  const state = quietNight();
  placePlayer(state, 500, 900);
  state.player.fireCd = 1e9;
  state.cards.owned.knot = 1;
  state.cards.evolved.knot = true;
  addLine(state, 12);
  dropFrom(state, 11, 'biter');
  const dropped = state.lost[0];
  addLine(state, 1); // 그사이 줄이 다시 12명으로 찼다
  run(state, 12);
  assert.ok(dropped.status !== 'dropped' || dropped.timer >= 0, `상태 ${dropped.status}, 남은 시간 ${dropped.timer.toFixed(2)}`);
});

test('은실 그물 주민은 줄에 자리가 생기면 바로 돌아온다(소실 없음)', () => {
  const state = quietNight();
  placePlayer(state, 500, 900);
  state.player.fireCd = 1e9;
  state.cards.owned.knot = 1;
  state.cards.evolved.knot = true;
  addLine(state, 12);
  dropFrom(state, 11, 'biter');
  const dropped = state.lost[0];
  addLine(state, 1);
  run(state, 8);
  assert.equal(dropped.status, 'dropped');
  state.line.pop();
  const events = run(state, 0.1);
  assert.ok(state.line.includes(dropped));
  assert.ok(events.some(e => e.type === 'netRejoin'));
});

test('G8 금빛 창은 후보가 바닥나도 1~2장으로 비지 않는다(부록 4)', () => {
  const state = quietNight();
  for (const id of ['split', 'tailLantern', 'knot', 'echo']) { state.cards.owned[id] = 1; state.cards.evolved[id] = true; }
  forceGoldWindow(state, { named: [], kidsAll: false });
  assert.equal(state.cards.offer.length, 3, state.cards.offer.map(card => card.id).join(','));
});

test('진화를 다 한 눈부신 귀환: 두 창 모두 심지가 맨 앞(3장), 두 번 골라도 충돌 없이 최대 하트 +2·등대 충전', () => {
  const state = quietNight();
  farPlayer(state);
  state.level = 99;
  for (const id of ['split', 'tailLantern', 'knot', 'echo']) { state.cards.owned[id] = 1; state.cards.evolved[id] = true; }
  addLine(state, 11);
  ringEnemies(state, 25, 150);
  const events = bankAndResolve(state);
  assert.equal(first(events, 'goldReturn').tier, 'dazzling');
  const offers = [];
  for (let i = 0; i < 6 * 60 && offers.length < 3; i++) {
    if (state.phase === 'cards') {
      offers.push(state.cards.offer.map(card => card.id));
      chooseCard(state, state.cards.offer[0].id);
      continue;
    }
    stepNight(state, STEP, { x: 0, y: 0 });
    drainEvents(state);
    if (offers.length && state.phase === 'playing') break;
  }
  // PM 결정(G8): 창은 항상 3장(심지 + 기본 카드 한 단계 더/금빛 쉼). 맨 앞의 심지를 두 번 고른다.
  assert.deepEqual(offers.map(offer => [offer[0], offer.length]), [['wick', 3], ['wick', 3]]);
  assert.equal(state.player.maxHearts, 7);
  assert.equal(state.lighthouse.charge, 1);
  assert.equal(runSummary(state).wicks, 2);
  assert.equal(state.phase, 'playing');
});

test('등대 근처에서 줄이 0명이 되면 예고가 꺼진다(previewHide), 남은 숫자는 show=false와 함께 읽어야 한다', () => {
  const state = quietNight();
  state.t = 100;
  placePlayer(state, LH.x, LH.y + 90 + 120);
  addLine(state, 6);
  ringEnemies(state, 12, 150, { from: Math.PI * 1.2, to: Math.PI * 1.8 });
  run(state, 0.3);
  assert.equal(state.lighthouse.preview.gold, true);
  // 꼬리물이 돌진에 줄 전체가 떨어진다(매듭 없음). 피오 옆에서 바로 되붙지 않게 떨어진 주민을 조금 떨어뜨려 둔다.
  dropFrom(state, 0, 'biter');
  for (const v of state.lost) v.x += 150;
  const events = run(state, 0.3);
  assert.equal(state.line.length, 0);
  assert.ok(first(events, 'previewHide'));
  const p = state.lighthouse.preview;
  assert.equal(p.show, false);
  // 관찰(G17): 숨겨진 뒤에도 gold/K/n은 마지막 값 그대로 남는다(UI는 show를 먼저 봐야 한다)
  assert.equal(p.gold, true);
  assert.equal(p.n, 6);
  // 되찾으면 다시 켜지고 금빛 '팅'도 다시(새 접근)
  for (const v of [...state.lost]) { v.x = state.player.x; v.y = state.player.y + 10; }
  const back = run(state, 0.4);
  assert.equal(state.line.length, 6);
  assert.ok(first(back, 'previewShow'));
  assert.ok(first(back, 'previewGold'));
});

test('G9 장날 중 메아리 폭발의 처치 빛도 2마리당 1이다(장날 규칙 "충전 폭발의 빛 보너스")', () => {
  const state = quietNight({ event: 'market' });
  state.level = 99;
  state.t = EVENTS.startAt + 2;
  state.event.stage = 'active';
  farPlayer(state);
  state.cards.owned.echo = 1;
  addLine(state, 1); // 반경 170, 폭발 피해 55
  // 본 폭발은 견디고(체력 60) 메아리(33)에 쓰러지는 나방 8마리. 등대 한가운데에 두면 넉백이 0이라 메아리 반경 안에 남는다.
  // v0.26: 등대 폭발 피해는 밤 세기(hpCurveScale)를 곱한다. 나방 체력도 같은 배율이면 옛 관계(본 폭발 견딤 · 메아리에 쓰러짐)가 그대로다
  const hp = 60 * hpCurveScale(state, 'moth');
  for (let i = 0; i < 8; i++) spawnEnemy(state, 'moth', LH.x, LH.y, { ...FROZEN, hp, maxHp: hp });
  const events = [];
  startBank(state);
  for (let i = 0; i < 3 * 60; i++) { stepNight(state, STEP, { x: 0, y: 0 }); events.push(...drainEvents(state)); }
  const echo = events.find(e => e.type === 'burst' && e.echo);
  assert.equal(echo.kills, 8);
  const echoLight = events.filter(e => e.type === 'light' && e.source === 'echo').reduce((sum, e) => sum + e.amount, 0);
  assert.equal(echoLight, 8 / EVENTS.market.killsPerLight);
});

// v0.26: 장날 성공은 장터 사람 8명 모두를 시간 안에 등대로. 끝나기 0.5초 전에 들어간 맡기기는 정산(1초)이 끝 시각을 넘어도
// 사건이 그 정산을 기다리므로(nightEvent.updateNightEvent) 성공으로 센다
test('G10 장날 마지막 순간에 장터 사람 모두를 데리고 들어간 금빛 맡기기도 장날 금빛·성공으로 센다(사건 끝이 정산을 기다린다)', () => {
  const state = quietNight({ event: 'market' });
  state.level = 99;
  state.t = state.event.endAt - 0.5;
  state.event.stage = 'active';
  farPlayer(state);
  addLine(state, 8);
  state.line.forEach(v => { v.crowd = true; });
  ringEnemies(state, 12, 120);
  const events = bankAndResolve(state);
  assert.equal(first(events, 'bankResult').tier, 'gold');
  assert.ok(events.some(e => e.type === 'eventWin'), '정산이 끝 시각 뒤여도 성공');
  untilCards(state);
  while (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
  run(state, 1);
  assert.equal(state.event.stage, 'done');
  assert.equal(state.event.success, true);
  assert.equal(state.event.golds, 1);
});

test('G11 state.stats.goldWindows는 0으로 시작하고 판 요약에 들어간다(계약 §2)', () => {
  const state = quietNight();
  assert.equal(state.stats.goldWindows, 0);
  forceGoldWindow(state, { named: [], kidsAll: false });
  chooseCard(state, state.cards.offer[0].id);
  assert.equal(runSummary(state).goldWindows, 1);
});

test('G12 옛 첫 판 팁("사람 5 · 적 8", 옛 저장 키)을 본 플레이어도 이후 밤의 문턱(6·12)을 한 번은 안내받는다(v0.21 QA: 첫 판도 6·12)', () => {
  const first1 = quietNight({ firstNight: true });
  first1.t = 100;
  placePlayer(first1, LH.x, LH.y + 90 + 150);
  addLine(first1, 5);
  const t1 = run(first1, 0.4).filter(e => e.type === 'tip' && e.key);
  assert.equal(t1[0].text, '주민 6명과 적 12마리를 함께 데려가면 금빛 귀환!');
  const later = quietNight({ tipsSeen: { 'goldRule-5-8': true } });
  later.t = 100;
  placePlayer(later, LH.x, LH.y + 90 + 150);
  addLine(later, 6);
  const t2 = run(later, 0.4).filter(e => e.type === 'tip' && e.key);
  assert.ok(t2.some(e => e.text === '주민 6명과 적 12마리를 함께 데려가면 금빛 귀환!'), '이후 밤 문턱 안내');
});

// 검토 회의 P0-3: 3~4명씩 맡기는 사람도 보도록 문턱−3(최소 2명)부터 띄운다(첫 판 2명, 이후 밤 3명).
test('금빛 규칙 팁은 줄 n ≥ max(2, 문턱−3)이면 뜬다(v0.21 QA: 첫 판도 문턱 6이라 첫 판·이후 밤 모두 3명)', () => {
  const tipAt = (firstNight, n) => {
    const state = quietNight({ firstNight });
    state.t = 100;
    placePlayer(state, LH.x, LH.y + 90 + 150);
    addLine(state, n);
    return run(state, 0.4).some(e => e.type === 'tip' && String(e.key).startsWith('goldRule'));
  };
  assert.equal(tipAt(true, 3), true, '첫 판 3명에서 뜬다');
  assert.equal(tipAt(true, 2), false);
  assert.equal(tipAt(false, 3), true, '이후 밤 3명에서 뜬다');
  assert.equal(tipAt(false, 2), false);
});

test('맡기는 중(흡수 0.8~1.6초)에도 줄에 붙은 주민은 다음 맡기기로 넘어가고 사라지지 않는다', () => {
  const state = quietNight();
  placePlayer(state, LH.x, LH.y + 40);
  addLine(state, 6);
  const late = [0, 1].map(i => {
    const v = addVillager(state, { x: LH.x + 10 * i, y: LH.y + 40 });
    state.line.pop();
    v.status = 'lost';
    return v;
  });
  startBank(state);
  state.lost.push(...late);
  const events = run(state, 4);
  assert.equal(all(events, 'bankStart').length, 2, '흡수 중 합류한 주민은 다음 맡기기');
  assert.ok(late.every(v => v.status === 'absorbing'));
  assert.equal(state.stats.banked, 8);
});

test('관찰: speedScale 0은 나방을 멈추지 않는다(`speedScale || 1`). v0.11 rules.test의 "움직이지 않는 적"은 실제로 움직인다', () => {
  const state = quietNight();
  placePlayer(state, 500, 1000);
  state.player.fireCd = 1e9;
  const moving = spawnEnemy(state, 'moth', 500, 800, { speedScale: 0 });
  const frozen = spawnEnemy(state, 'moth', 700, 800, { ...FROZEN });
  run(state, 1);
  assert.ok(Math.hypot(moving.x - 500, moving.y - 800) > 40, 'speedScale 0인데 움직임');
  assert.equal(frozen.x, 700);
  assert.equal(frozen.y, 800);
  assert.equal(LINE.joinRadius, 26);
});

test('G22 첫 판 0~60초에는 금빛 문구(금빛 귀환 배너·금빛 창 팁)가 나오지 않는다', () => {
  const state = quietNight({ firstNight: true });
  state.t = 50;
  farPlayer(state);
  addLine(state, 5);
  ringEnemies(state, 8, 120);
  const events = bankAndResolve(state);
  events.push(...untilCards(state));
  const goldText = events.filter(e => e.t < 60 && (e.type === 'goldReturn' || (e.type === 'tip' && e.key) || (e.type === 'cardsOffered' && e.gold)));
  assert.deepEqual(goldText.map(e => `${e.type}@${e.t.toFixed(1)}`), []);
});

test('G15 유인 봇은 반경 안 적이 12에 못 미쳐도 20초를 기다리면 등대로 들어간다(bot.js 주석)', () => {
  const state = quietNight();
  state.t = 60;
  placePlayer(state, 500, 1000);
  addLine(state, 6);
  const bot = createBot(STRATEGIES.lure);
  let bankAt = null;
  for (let i = 0; i < 40 * 60 && bankAt === null; i++) {
    stepNight(state, STEP, bot.input(state));
    for (const e of drainEvents(state)) if (e.type === 'bankStart') bankAt = e.t;
  }
  assert.ok(bankAt !== null && bankAt - 60 <= 25, `맡긴 시각 ${bankAt}`);
});
