// 규칙 5개가 실제로 그렇게 동작하는지: 이동·자동 사격, 합류·화력, 꼬리 피격·되찾기, 맡기기·폭발, 예고.
import test from 'node:test';
import assert from 'node:assert/strict';
import { night, run, giveLine, clearWorld, toward, chooseCard } from './helpers.js';
import { makeVillager, lineMax, levelThresholds } from '../../src/core/run.js';
import { dropFrom, lineSlots } from '../../src/core/line.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { LIGHTHOUSE, LINE, ENEMIES, BOSS } from '../../src/core/config.js';
import { MOTE_VALUES } from '../../src/core/items.js';

test('규칙1: 끌면 움직이고 가장 가까운 적을 자동으로 쏜다', () => {
  const state = night();
  clearWorld(state);
  state.director.mothCarry = -999;
  const start = { ...state.player };
  run(state, 1, { x: 1, y: 0 });
  assert.ok(state.player.x > start.x + 120, '오른쪽으로 이동');
  spawnEnemy(state, 'moth', state.player.x + 120, state.player.y);
  const events = run(state, 1.5);
  assert.ok(events.some(e => e.type === 'enemyKilled'), '자동 사격으로 처치');
});

test('규칙2: 주민을 스치면 줄에 붙고, 줄이 길수록 탄이 늘어난다', () => {
  const state = night();
  clearWorld(state);
  state.line.length = 0;
  const villager = makeVillager(state, state.player.x, state.player.y - 60);
  state.lost.push(villager);
  run(state, 0.6, { x: 0, y: -1 });
  assert.equal(state.line.length, 1, '스치면 합류');
  assert.equal(lineMax(state), 12);
  // 같은 과녁(움직이지 않는 단단한 적 12마리)에 3초 동안 맞힌 수: 0명 vs 8명
  const hitsWith = count => {
    const s = night({ seed: 7 });
    clearWorld(s);
    s.line.length = 0;
    s.director.mothCarry = -999;
    s.director.nextBiterAt = 1e9;
    giveLine(s, count);
    for (let i = 0; i < 12; i++) spawnEnemy(s, 'moth', s.player.x - 150 + i * 25, s.player.y - 160, { hp: 9999, speedScale: 0 });
    let hits = 0;
    run(s, 3, { x: 0, y: 0 }, e => { if (e.type === 'shotHit') hits++; });
    return hits;
  };
  const zero = hitsWith(0);
  const eight = hitsWith(8);
  assert.ok(eight > zero * 2, `8명일 때 명중 ${eight} > 0명일 때 ${zero} × 2`);
});

test('줄은 피오가 지나간 길을 따라 18 간격으로 선다', () => {
  const state = night();
  clearWorld(state);
  state.line.length = 0;
  run(state, 2, { x: 1, y: 0 });
  const slots = lineSlots(state, 5);
  for (let i = 0; i < 5; i++) {
    assert.ok(Math.abs(state.player.x - slots[i].x - LINE.spacing * (i + 1)) < 1.5, `슬롯 ${i}`);
  }
});

test('규칙3: 꼬리가 맞으면 떨어지고, 시간 안에 스치면 되찾고, 지나면 근처에 다시 웅크린다(영구 손실 없음)', () => {
  const state = night();
  clearWorld(state);
  state.line.length = 0;
  giveLine(state, 6);
  const removed = dropFrom(state, 3, 'biter');
  assert.equal(removed, 3);
  assert.equal(state.line.length, 3);
  assert.equal(state.lost.filter(v => v.status === 'dropped').length, 3);
  // 4초가 지나면 숨으러 가고, 결국 다시 '길 잃은 주민'이 된다.
  run(state, LINE.dropRecoverTime + 3.5);
  const statuses = state.lost.map(v => v.status);
  assert.ok(statuses.every(status => status === 'lost' || status === 'hiding'), statuses.join(','));
  const tracked = [...state.lost, ...state.line].filter(v => v.id >= 9000);
  assert.equal(tracked.length, 6, '주민 수 보존');
  // 되찾기
  const target = state.lost[0];
  run(state, 6, s => toward(s, target));
  assert.ok(state.line.includes(target), '되찾음');
});

test('매듭 카드가 있으면 맞은 한 명만 떨어진다', () => {
  const state = night();
  clearWorld(state);
  state.line.length = 0;
  giveLine(state, 6);
  state.cards.owned.knot = 1;
  assert.equal(dropFrom(state, 2, 'biter'), 1);
  assert.equal(state.line.length, 5);
});

test('규칙4: 등대에 들어가면 줄 전체를 맡기고, 충전돼 있으면 인원에 비례해 터진다', () => {
  const state = night();
  clearWorld(state);
  state.director.mothCarry = -999;
  state.line.length = 0;
  giveLine(state, 6);
  const lh = state.lighthouse;
  // 등대 근처 적 12마리(일부는 폭발 반경 밖)
  for (let i = 0; i < 12; i++) spawnEnemy(state, 'moth', lh.x + Math.cos(i) * 200, lh.y + Math.sin(i) * 200, { speedScale: 0 });
  state.player.x = lh.x;
  state.player.y = lh.y + 60;
  state.player.hearts = 3;
  const events = run(state, 2.5);
  const burst = events.find(e => e.type === 'burst' && !e.echo);
  assert.ok(burst, '폭발');
  assert.equal(burst.radius, LIGHTHOUSE.burstBaseRadius + LIGHTHOUSE.burstRadiusPerVillager * 6);
  assert.ok(burst.kills >= 10, `폭발 처치 ${burst.kills}`);
  // v0.19: 맡기기 빛 공식은 그대로이고, 폭발로 쓰러진 적의 빛 방울은 등대로 빨려 들어가 따로 빛이 된다(source 'suck')
  const light = events.filter(e => e.type === 'light' && e.source === 'bank').reduce((sum, e) => sum + e.amount, 0);
  assert.equal(light, 21 + Math.floor(burst.kills / LIGHTHOUSE.killsPerBonusLight), 'n(n+1)/2 + 처치/4');
  const sucked = events.filter(e => e.type === 'light' && e.source === 'suck').reduce((sum, e) => sum + e.amount, 0);
  assert.ok(sucked >= burst.kills * MOTE_VALUES.moth, `등대 흡입 ${sucked}`);
  assert.equal(state.player.hearts, 4, '충전된 폭발은 하트 1 회복');
  assert.equal(state.line.length, 0);
  assert.equal(state.stats.banked, 6);
});

test('충전 중에는 맡겨도 빛만 받고 터지지 않으며 회복도 없다', () => {
  const state = night();
  clearWorld(state);
  state.line.length = 0;
  giveLine(state, 3);
  state.lighthouse.charge = 0.2;
  state.player.x = state.lighthouse.x;
  state.player.y = state.lighthouse.y + 40;
  state.player.hearts = 3;
  const events = run(state, 1.5);
  assert.ok(events.some(e => e.type === 'bankQuiet'));
  assert.ok(!events.some(e => e.type === 'burst'));
  assert.equal(state.player.hearts, 3);
  assert.equal(state.light, 6);
});

test('빛이 임계값을 넘으면 등불 카드가 열리고, 고르면 즉시 반영된다', () => {
  const state = night();
  clearWorld(state);
  state.director.mothCarry = -999;
  state.line.length = 0;
  giveLine(state, 5);
  // v0.19 문턱(LIGHT_LEVELS)은 맡기기 한 번으로 넘기 어렵다(첫 문턱 30): 문턱 바로 아래에서 맡겨 넘긴다
  const threshold = levelThresholds(state)[0];
  state.light = threshold - 1;
  state.player.x = state.lighthouse.x;
  state.player.y = state.lighthouse.y + 40;
  run(state, 2.5);
  assert.ok(state.light >= threshold);
  assert.equal(state.phase, 'cards');
  assert.equal(state.timeScale, 0.1, '카드 고르는 동안 10% 속도');
  const offer = state.cards.offer;
  assert.ok(offer.length >= 2 && offer.length <= 3);
  const pick = offer.find(card => card.id === 'split') || offer[0];
  chooseCard(state, pick.id);
  assert.ok(state.cards.offer === null || state.phase === 'cards');
  while (state.phase === 'cards') chooseCard(state, state.cards.offer[0].id);
  assert.equal(state.phase, 'playing');
  assert.equal(state.timeScale, 1);
});

test('첫 판 첫 카드는 갈래 빛·꼬리 등불 두 장이다', () => {
  const state = night({ firstNight: true });
  clearWorld(state);
  state.line.length = 0;
  // 온보딩: 보리와 한 명(빛 3)을 맡기면 첫 카드 창이 열린다(첫 판 문턱 FIRST_NIGHT_LIGHT_LEVELS, 이후 밤은 LIGHT_LEVELS)
  assert.ok(levelThresholds(state)[0] <= 3, `첫 판 첫 문턱 ${levelThresholds(state)[0]}`);
  giveLine(state, 2);
  state.player.x = state.lighthouse.x;
  state.player.y = state.lighthouse.y + 40;
  run(state, 2);
  assert.deepEqual(state.cards.offer.map(card => card.id), ['split', 'tailLantern']);
});

test('이름 있는 주민을 맡기면 다음 카드에 그 사람의 선물이 끼고, 두 번 지나치면 사라진다', () => {
  const state = night();
  clearWorld(state);
  state.director.mothCarry = -999;
  state.line.length = 0;
  giveLine(state, 4);
  state.line[0].named = 'dodam';
  state.light = levelThresholds(state)[0] - 1; // 이 맡기기로 첫 레벨업 창이 열리게(v0.19 문턱)
  state.player.x = state.lighthouse.x;
  state.player.y = state.lighthouse.y + 40;
  run(state, 2.5);
  assert.ok(state.cards.offer.some(card => card.id === 'gift:cannon'));
  chooseCard(state, 'gift:cannon');
  assert.equal(state.cards.gifts.cannon, true);
});

test('규칙5: 모든 피해 공격은 0.9초 이상 예고한다', () => {
  assert.ok(ENEMIES.biter.telegraph >= 0.9);
  assert.ok(ENEMIES.lump.telegraph >= 0.9);
  assert.ok(BOSS.chargeTelegraph >= 0.9 && BOSS.chargeTelegraphPhase2 >= 0.9 && BOSS.chargeTelegraphQuick >= 0.9);
  assert.ok(BOSS.ashTelegraph >= 0.9);
  // 실제 진행에서도 꼬리물이 돌진은 예고 0.9초 뒤에만 시작한다.
  const state = night();
  clearWorld(state);
  state.director.mothCarry = -999;
  state.director.nextBiterAt = 1e9;
  giveLine(state, 4);
  spawnEnemy(state, 'biter', state.player.x + 150, state.player.y + 60, { cooldown: 0 });
  let warnedAt = null;
  let dashAt = null;
  run(state, 3, { x: 0, y: 0 }, e => {
    if (e.type === 'telegraph' && e.kind === 'biter' && warnedAt === null) warnedAt = e.t;
    if (e.type === 'biterDash' && dashAt === null) dashAt = e.t;
  });
  assert.ok(warnedAt !== null && dashAt !== null);
  assert.ok(dashAt - warnedAt >= 0.89, `예고 ${dashAt - warnedAt}초`);
});
