// v0.12 금빛 귀환: 등급 판정(n·K 문턱), 금빛 등불 창 구성, 진화·금빛 선물 효과, 예고 원(×K).
// 근거: docs/design/afterlight-v012-golden-return.md §6·§7.4·부록, docs/design/afterlight-v012-engine.md §1~§3.
// 결함 재현은 todo(결함 번호 G#)로 남겨 고쳐지면 통과로 바뀐다. 번호는 docs/qa/afterlight-v012-qa.md와 대응한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepNight, drainEvents, chooseCard, forceGoldWindow, hudSnapshot, runSummary, STEP } from '../../src/core/sim.js';
import { spawnEnemy, hpCurveScale } from '../../src/core/enemies.js';
import { spawnBoss } from '../../src/core/boss.js';
import { dropFrom } from '../../src/core/line.js';
import { hurtPlayer } from '../../src/core/player.js';
import { damageEnemy } from '../../src/core/damage.js';
import { startBank, burstRadius, countK } from '../../src/core/lighthouse.js';
import { lineWeight, levelThresholds } from '../../src/core/run.js';
import { GOLD, EVOLVE, LIGHTHOUSE, GIFTS, CARDS, BOSS, ECONOMY, MISSION } from '../../src/core/config.js';
import { INFUSION } from '../../src/core/config.js';
import { ITEM_BY_ID } from '../../src/core/items.js';
import {
  LH, FROZEN, quietNight, farPlayer, placePlayer, ringEnemies, addVillager, addLine, bankAndResolve, untilCards,
  first, all, run, thresholds,
} from './helpers12.js';

// 맡기기 하나를 꾸며 정산한다: n명(일반 주민), 반경 안 단단한 적 K마리, 충전 여부.
// light: 맡기기 전 빛(레벨업이 겹치는 경우를 꾸밀 때. 없으면 0)
function bankCase({ n, k, firstNight = false, charged = true, r = 120, event = null, light = 0 }) {
  const state = quietNight({ firstNight, event });
  // 첫 판은 0~60초에 금빛을 내지 않으므로(G22) 판정 표는 60초 뒤에서 잰다.
  if (firstNight) state.t = Math.max(state.t, 100);
  state.light = light;
  farPlayer(state);
  addLine(state, n);
  ringEnemies(state, k, r);
  state.lighthouse.charge = charged ? 1 : 0.5;
  const events = bankAndResolve(state);
  return { state, events, result: first(events, 'bankResult') };
}

// ── 등급 판정 ──

test('금빛 문턱: 이후 밤 6·12, 첫 판도 6·12(v0.21 QA: 설계 §3.5 첫 1분만 쉽다), 눈부신 11·25(경계값 표)', () => {
  assert.deepEqual(thresholds(false), { n: 6, k: 12 });
  assert.deepEqual(thresholds(true), { n: 6, k: 12 });
  assert.deepEqual([GOLD.dazzlingN, GOLD.dazzlingK], [11, 25]); // QA 권고로 10→11(PM 결정)
  const cases = [
    // [firstNight, n, K, 기대 등급]
    [false, 6, 12, 'gold'], [false, 6, 11, 'normal'], [false, 5, 30, 'normal'], [false, 7, 12, 'gold'],
    [false, 11, 25, 'dazzling'], [false, 10, 25, 'gold'], [false, 11, 24, 'gold'], [false, 9, 40, 'gold'], [false, 12, 25, 'dazzling'],
    [true, 6, 12, 'gold'], [true, 6, 11, 'normal'], [true, 5, 30, 'normal'], [true, 7, 12, 'gold'], [true, 11, 25, 'dazzling'],
  ];
  for (const [firstNight, n, k, expected] of cases) {
    const { result, events, state } = bankCase({ n, k, firstNight });
    const label = `${firstNight ? '첫 판' : '이후 밤'} n=${n} K=${k}`;
    assert.equal(result.k, k, `${label}: K`);
    assert.equal(result.tier, expected, label);
    assert.equal(Boolean(first(events, 'goldReturn')), expected !== 'normal', `${label}: goldReturn`);
    assert.equal(state.stats.golds, expected === 'normal' ? 0 : 1, `${label}: stats.golds`);
    assert.equal(state.stats.maxK, k, `${label}: stats.maxK`);
    const log = state.stats.bankLog.at(-1);
    assert.equal(log.tier, expected);
    assert.equal(log.k, k);
  }
});

test('K는 폭발 피해 전에 센다: 폭발에 모두 쓰러지는 적 12마리도 K=12로 금빛, goldReturn이 burst보다 먼저 온다', () => {
  const state = quietNight();
  farPlayer(state);
  addLine(state, 6);
  const moths = ringEnemies(state, 12, 200, { hp: 10 });
  const events = bankAndResolve(state);
  const result = first(events, 'bankResult');
  assert.equal(result.k, 12);
  assert.equal(result.tier, 'gold');
  const burst = events.find(e => e.type === 'burst' && !e.echo);
  assert.equal(burst.kills, 12, '모두 폭발에 쓰러짐');
  assert.ok(moths.every(m => m.dead));
  const types = events.map(e => e.type);
  assert.ok(types.indexOf('goldReturn') < types.indexOf('burst'), 'goldReturn → burst 순서');
  assert.equal(burst.gold, true);
});

test('보스는 반경 안이면 적 6마리로 센다(입장 중이거나 반경 밖이면 0)', () => {
  const setup = (bossState, distance, n = 6) => {
    const state = quietNight();
    farPlayer(state);
    state.t = 225;
    state.director.bossWarned = true;
    spawnBoss(state);
    Object.assign(state.boss, { state: bossState, x: LH.x + distance, y: LH.y, chargeTimer: 99, ashTimer: 99 });
    state.director.cagedTimer = 1e9;
    addLine(state, n);
    ringEnemies(state, 6, 120, { from: Math.PI, to: Math.PI * 2 });
    return state;
  };
  assert.equal(GOLD.bossWeight, 6);
  const inside = setup('walk', 150);
  run(inside, STEP); // 격자(state.grid)는 한 틱을 돌아야 채워진다
  assert.equal(countK(inside, burstRadius(6)), 12);
  const r1 = first(bankAndResolve(inside), 'bankResult');
  assert.equal(r1.k, 12);
  assert.equal(r1.tier, 'gold', '보스 6 + 나방 6 = 12 → 금빛');
  const entering = setup('enter', 150);
  assert.equal(first(bankAndResolve(entering), 'bankResult').k, 6, '입장 중 보스는 세지 않는다');
  // n=4: 반경 260 + 보스 몸 46 = 306. 무대 끝(등대에서 360) 근처 350에 선 보스는 밖이다.
  const outside = setup('walk', 350, 4);
  assert.equal(first(bankAndResolve(outside), 'bankResult').k, 6, '반경(+보스 몸 반경) 밖 보스는 세지 않는다');
});

test('관찰: n≥6이면 반경+보스 몸(366)이 보스 무대 끝(등대에서 360)보다 커서 걷는 보스는 항상 K에 6으로 들어간다', () => {
  const arenaLimit = BOSS.arenaRadius + 40; // boss.js arenaClamp
  assert.ok(burstRadius(6) + BOSS.radius > arenaLimit);
  assert.ok(burstRadius(5) + BOSS.radius < arenaLimit);
});

test('금빛 보스 연동: 금빛이면 보스 경직 3초·피해 40n, 보통이면 1.5초·25n', () => {
  const hit = gold => {
    const state = quietNight();
    farPlayer(state);
    state.t = 225;
    state.director.bossWarned = true;
    spawnBoss(state);
    Object.assign(state.boss, { state: 'walk', x: LH.x + 150, y: LH.y, chargeTimer: 99, ashTimer: 99 });
    addLine(state, 6);
    ringEnemies(state, gold ? 6 : 0, 120);
    const before = state.boss.hp;
    const events = bankAndResolve(state);
    return { tier: first(events, 'bankResult').tier, dealt: before - state.boss.hp, stagger: state.boss.stagger };
  };
  const g = hit(true);
  assert.equal(g.tier, 'gold');
  assert.equal(Math.round(g.dealt), GOLD.bossDamagePerVillager * 6);
  assert.ok(g.stagger > LIGHTHOUSE.bossStagger && g.stagger <= GOLD.bossStagger, `경직 ${g.stagger}`);
  const nGold = hit(false);
  assert.equal(nGold.tier, 'normal');
  assert.equal(Math.round(nGold.dealt), LIGHTHOUSE.bossBurstDamagePerVillager * 6);
  assert.ok(nGold.stagger <= LIGHTHOUSE.bossStagger);
});

test('보스전 갇힌 주민은 20초마다 3명(v0.12: 2→3)', () => {
  const state = quietNight();
  state.t = 225;
  state.director.bossWarned = true;
  spawnBoss(state);
  Object.assign(state.boss, { state: 'walk', chargeTimer: 99, ashTimer: 99 });
  state.director.cagedTimer = 0.01;
  const events = run(state, 0.1);
  assert.ok(first(events, 'cagedVillagers'));
  assert.equal(state.lost.filter(v => v.cluster === 'caged').length, BOSS.cagedCount);
  assert.equal(BOSS.cagedCount, 3);
  assert.ok(Math.abs(state.director.cagedTimer - BOSS.cagedVillagerInterval) < 0.2);
});

test('충전되지 않은 맡기기는 n·K와 무관하게 금빛이 아니다', () => {
  const { result, events, state } = bankCase({ n: 10, k: 30, charged: false });
  assert.equal(result.tier, 'quiet');
  assert.ok(!first(events, 'goldReturn'));
  assert.ok(first(events, 'bankQuiet'));
  assert.equal(state.stats.golds, 0);
  assert.equal(state.cards.pendingGold, 0);
});

test('손주는 2명 몫: 손주 3명이면 n=6(빛·반경·줄 칩 lineN 모두)', () => {
  const state = quietNight({ event: 'grandkids' });
  farPlayer(state);
  for (let i = 0; i < 3; i++) addVillager(state, { kid: true });
  assert.equal(lineWeight(state), 6);
  assert.equal(hudSnapshot(state).lineN, 6);
  assert.equal(hudSnapshot(state).line, 3, '줄 칸 수는 몸 수');
  ringEnemies(state, 12, 120);
  const events = bankAndResolve(state);
  const result = first(events, 'bankResult');
  assert.equal(result.count, 6);
  assert.equal(result.tier, 'gold');
  assert.equal(first(events, 'burst').radius, burstRadius(6));
  assert.equal(result.light, 21, 'n(n+1)/2 = 21, 처치 0');
  assert.equal(state.event.kidsHome, 3);
});

test('손주 넷을 한 번의 충전 맡기기로: K=0이어도 금빛, kidsAll·빛 +8·잔칫상 확정·사건 성공', () => {
  const state = quietNight({ event: 'grandkids' });
  // v0.26: 사건 성공(손주 넷 모두 등대로)은 사건이 진행 중일 때만 센다
  state.event.stage = 'active';
  farPlayer(state);
  for (let i = 0; i < 4; i++) addVillager(state, { kid: true });
  const events = bankAndResolve(state);
  const result = first(events, 'bankResult');
  assert.equal(result.k, 0);
  assert.equal(result.tier, 'gold');
  assert.equal(result.kidsAll, true);
  assert.ok(first(events, 'kidsAll'));
  assert.equal(first(events, 'goldReturn').kids, true);
  assert.equal(result.light, 36 + GOLD.kidsAllLight);
  assert.equal(state.stats.kidsAll, true);
  assert.equal(state.stats.goldLog[0].kidsAll, true);
  assert.equal(state.event.success, true);
  assert.equal(state.event.kidsHome, 4);
  untilCards(state);
  assert.equal(state.cards.offerGold, true);
  assert.equal(state.cards.offer[0].id, 'gold:bread', '잔칫상이 첫 장으로 확정');
});

test('손주 넷이라도 충전 중이면 금빛이 아니고, 손주 3명 + 주민 2명(n=8, K=0)도 금빛이 아니다', () => {
  const uncharged = quietNight({ event: 'grandkids' });
  farPlayer(uncharged);
  for (let i = 0; i < 4; i++) addVillager(uncharged, { kid: true });
  uncharged.lighthouse.charge = 0.4;
  assert.equal(first(bankAndResolve(uncharged), 'bankResult').tier, 'quiet');
  assert.equal(uncharged.event.success, false);
  const partial = quietNight({ event: 'grandkids' });
  farPlayer(partial);
  for (let i = 0; i < 3; i++) addVillager(partial, { kid: true });
  addLine(partial, 2);
  const result = first(bankAndResolve(partial), 'bankResult');
  assert.equal(result.count, 8);
  assert.equal(result.tier, 'normal');
});

test('눈부신 귀환(n≥11, K≥25)은 금빛 창 2번을 연 뒤 레벨 창으로 넘어간다', () => {
  const { state, events } = bankCase({ n: 11, k: 25 });
  assert.equal(first(events, 'goldReturn').tier, 'dazzling');
  assert.equal(state.stats.dazzling, 1);
  assert.equal(state.stats.golds, 1);
  assert.equal(state.cards.pendingGold, 2);
  const offers = [];
  for (let i = 0; i < 8 * 60 && offers.length < 6; i++) {
    if (state.phase === 'cards') {
      offers.push(state.cards.offerGold);
      chooseCard(state, state.cards.offer[0].id);
      continue;
    }
    stepNight(state, STEP, { x: 0, y: 0 });
    drainEvents(state);
    if (state.phase === 'playing' && !state.cards.pendingGold && !state.cards.pendingLevels && offers.length) break;
  }
  assert.deepEqual(offers.slice(0, 2), [true, true], '금빛 창 2번 먼저');
  assert.ok(offers.slice(2).every(gold => gold === false), '그다음 레벨 창');
  assert.ok(offers.length > 2, '레벨업 창도 열렸다');
  assert.equal(state.stats.goldWindows, 2);
});

// ── 금빛 창 구성 ──

test('금빛 창: 가진 기본 카드의 진화가 먼저, 모자라면 금빛 심지(진화 note는 "○○ 진화")', () => {
  const state = quietNight();
  // v0.19: 별가루 부채(evo:split)는 무기 진화 규칙(빛탄 최대 단계 + 부싯돌)일 때만 나온다(빛탄은 1단계로 시작). 이름도 아이템 이름(빛탄)이다.
  // v0.21(Core-W): 최대 단계는 5
  state.cards.owned.split = ITEM_BY_ID.split.max;
  state.cards.owned.flint = 1;
  state.cards.owned.knot = 2;
  assert.ok(forceGoldWindow(state, { named: [], kidsAll: false }));
  const ids = state.cards.offer.map(card => card.id).sort();
  assert.deepEqual(ids, ['evo:knot', 'evo:split', 'wick']);
  for (const card of state.cards.offer) {
    assert.equal(card.gold, true);
    if (card.kind === 'evolve') assert.equal(card.note, `${(ITEM_BY_ID[card.id.slice(4)] || CARDS.find(c => c.id === card.id.slice(4))).name} 진화`);
    else assert.equal(card.note, null);
  }
  assert.equal(state.phase, 'cards');
  assert.equal(state.timeScale, 0.1);
  assert.equal(state.cards.offerGold, true);
});

test('금빛 선물은 이번 맡기기에 함께 온 이름 있는 주민이거나 이번 판에 기본 선물을 고른 경우에만 나온다', () => {
  const offerFor = (context, setup = () => {}, seed = 42) => {
    const state = quietNight({ seed });
    setup(state);
    forceGoldWindow(state, context);
    return state.cards.offer;
  };
  for (let seed = 1; seed <= 12; seed++) {
    const none = offerFor({ named: [], kidsAll: false }, () => {}, seed);
    assert.ok(!none.some(card => card.kind === 'goldGift'), `seed ${seed}: 자격 없는 금빛 선물`);
    const dodam = offerFor({ named: ['dodam'], kidsAll: false }, () => {}, seed);
    assert.ok(dodam.some(card => card.id === 'gold:cannon'), `seed ${seed}: 도담과 함께 → 쌍둥이 포`);
    assert.ok(!dodam.some(card => card.id === 'gold:lullaby' || card.id === 'gold:bread'));
    const giftTaken = offerFor({ named: [], kidsAll: false }, s => { s.cards.gifts.lullaby = true; }, seed);
    assert.ok(giftTaken.some(card => card.id === 'gold:lullaby'), `seed ${seed}: 이미 고른 자장가 → 합창 자장가`);
    const already = offerFor({ named: ['dodam'], kidsAll: false }, s => { s.cards.gifts.cannon = true; s.cards.goldGifts.cannon = true; }, seed);
    assert.ok(!already.some(card => card.id === 'gold:cannon'), `seed ${seed}: 같은 금빛 선물은 판당 1회`);
  }
  // 실제 맡기기: 도담과 함께 금빛 → 금빛 창에 쌍둥이 포, 도담의 한마디 "제대로 터졌군."은 등대 위
  const state = quietNight();
  farPlayer(state);
  addLine(state, 5);
  addVillager(state, { named: 'dodam' });
  ringEnemies(state, 12, 120);
  const events = bankAndResolve(state);
  assert.deepEqual(first(events, 'goldReturn').named, ['dodam']);
  const bubble = state.bubbles.find(b => b.named === 'dodam');
  assert.equal(bubble.text, '크게 터졌네.');
  assert.equal(bubble.x, LH.x);
  assert.ok(bubble.y < LH.y);
  untilCards(state);
  assert.ok(state.cards.offer.some(card => card.id === 'gold:cannon'));
});

test('빈칸 채움: 진화·선물이 모자라면 금빛 심지, 그래도 모자라면 아직 없는 기본 카드의 진화("○○ 포함")로 채우고 기본 카드도 준다', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const state = quietNight({ seed });
    forceGoldWindow(state, { named: [], kidsAll: false });
    const offer = state.cards.offer;
    assert.equal(offer.length, 3);
    assert.equal(offer[0].id, 'wick', '심지가 먼저');
    const fills = offer.slice(1);
    assert.ok(fills.every(card => card.kind === 'evolve'));
    for (const card of fills) assert.equal(card.note, `${CARDS.find(c => c.id === card.id.slice(4)).name} 포함`);
    const pick = fills[0];
    const base = pick.id.slice(4);
    chooseCard(state, pick.id);
    assert.equal(state.cards.owned[base], 1, '기본 카드도 받음');
    assert.equal(state.cards.evolved[base], true);
  }
  // 가진 카드 1장: 진화 1 + 심지 + 포함 1
  const one = quietNight();
  one.cards.owned.echo = 1;
  forceGoldWindow(one, { named: [], kidsAll: false });
  assert.deepEqual(one.cards.offer.map(card => card.kind), ['evolve', 'wick', 'evolve']);
  assert.equal(one.cards.offer[0].id, 'evo:echo');
  assert.match(one.cards.offer[2].note, /포함$/);
});

test('후보가 3장을 넘으면 도감에 없는(미점등) 카드가 먼저 나온다', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const state = quietNight({ seed, codex: { split: true, tailLantern: true, cannon: true } });
    for (const id of ['split', 'tailLantern', 'knot', 'echo']) state.cards.owned[id] = 1;
    forceGoldWindow(state, { named: ['dodam'], kidsAll: false });
    const ids = state.cards.offer.map(card => card.id);
    assert.equal(ids.length, 3);
    assert.ok(ids.includes('evo:knot') && ids.includes('evo:echo'), `seed ${seed}: 미점등 우선 ${ids}`);
    assert.ok(!ids.includes('gold:cannon') || ids.filter(id => ['evo:split', 'evo:tailLantern'].includes(id)).length === 0);
  }
});

test('손주 넷 뒤 금빛 창에는 잔칫상이 도감 점등 여부와 무관하게 확정으로 나온다', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const state = quietNight({ seed, codex: { bread: true } });
    for (const id of ['split', 'tailLantern', 'knot', 'echo']) state.cards.owned[id] = 1;
    forceGoldWindow(state, { named: [], kidsAll: true });
    assert.equal(state.cards.offer[0].id, 'gold:bread', `seed ${seed}`);
    assert.equal(state.cards.offer.length, 3);
  }
});

test('금빛 카드는 판당 1회: 진화한 카드와 고른 금빛 선물은 다시 나오지 않는다', () => {
  const state = quietNight({ seed: 5 });
  for (const id of ['split', 'tailLantern', 'knot', 'echo']) state.cards.owned[id] = 1;
  const taken = new Set();
  for (let i = 0; i < 6; i++) {
    forceGoldWindow(state, { named: ['bori', 'dodam', 'rang'], kidsAll: false });
    for (const card of state.cards.offer) if (card.id !== 'wick') assert.ok(!taken.has(card.id), `다시 나옴: ${card.id}`);
    const pick = state.cards.offer.find(card => card.id !== 'wick') || state.cards.offer[0];
    taken.add(pick.id);
    chooseCard(state, pick.id);
    assert.equal(state.phase, 'playing');
  }
  assert.equal(taken.size, 6);
});

test('같은 맡기기에서 금빛과 레벨업이 겹치면 금빛 창 → 일반 카드 창 순서, 둘 다 게임 속도 10%', () => {
  // v0.19 문턱(LIGHT_LEVELS)은 첫 문턱이 30이라 6명(빛 21)만으로는 레벨이 오르지 않는다: 문턱 바로 아래에서 맡긴다
  const { state } = bankCase({ n: 6, k: 12, light: levelThresholds(quietNight())[0] - 1 });
  assert.ok(state.cards.pendingLevels >= 1, '레벨업도 대기');
  const seen = [];
  for (let i = 0; i < 6 * 60 && seen.length < 4; i++) {
    if (state.phase === 'cards') {
      seen.push(state.cards.offerGold ? 'gold' : 'level');
      assert.equal(state.timeScale, 0.1);
      const offer = state.cards.offer;
      if (state.cards.offerGold) assert.ok(offer.every(card => card.gold === true));
      else assert.ok(offer.every(card => !card.gold));
      chooseCard(state, offer[0].id);
      continue;
    }
    stepNight(state, STEP, { x: 0, y: 0 });
    drainEvents(state);
    if (seen.length && state.phase === 'playing' && !state.cards.pendingLevels && !state.cards.pendingGold) break;
  }
  assert.equal(seen[0], 'gold');
  assert.ok(seen.length >= 2 && seen.slice(1).every(kind => kind === 'level'), seen.join(','));
});

test('새벽 뒤에는 금빛 창이 없다: 누리와 손주 넷을 함께 맡긴 금빛은 기록만 남고 창은 열리지 않는다', () => {
  const state = quietNight({ event: 'grandkids' });
  state.stats.banked = MISSION.goal; // v0.20 새벽 조건(구조 목표)은 채운 상태로 본다
  farPlayer(state);
  addVillager(state, { named: 'nuri' });
  for (let i = 0; i < 4; i++) addVillager(state, { kid: true });
  const events = bankAndResolve(state);
  assert.equal(first(events, 'bankResult').tier, 'gold');
  assert.ok(first(events, 'dawn'));
  assert.equal(state.phase, 'dawn');
  assert.equal(state.cards.pendingGold, 0);
  assert.equal(state.cards.offer, null);
  const later = run(state, 5);
  assert.ok(!later.some(e => e.type === 'cardsOffered'), '새벽 뒤 카드 창 없음');
  assert.equal(state.stats.golds, 1);
});

// ── 진화·금빛 선물 효과 ──

test('별가루 부채: 피오 탄이 적 1마리를 꿰뚫고, 피오 명중 5번마다 별 파편 4갈래(피해 6)', () => {
  const setup = evolved => {
    const state = quietNight();
    placePlayer(state, 500, 1000);
    state.cards.evolved.split = evolved;
    const near = spawnEnemy(state, 'moth', 500, 900, { ...FROZEN, hp: 9999, maxHp: 9999 });
    const back = spawnEnemy(state, 'moth', 500, 790, { ...FROZEN, hp: 9999, maxHp: 9999 });
    return { state, near, back };
  };
  const plain = setup(false);
  run(plain.state, 0.8);
  assert.ok(plain.near.hp < 9999);
  assert.equal(plain.back.hp, 9999, '진화 전에는 뒤 적에 닿지 않는다');
  const star = setup(true);
  run(star.state, 0.35);
  assert.equal(star.state.shots.find(shot => shot.from === 'pio')?.pierce ?? 1, 1, '피오 탄 관통 1');
  const events = run(star.state, 2.4);
  assert.ok(star.back.hp < 9999, '관통해 뒤 적까지 맞힘');
  const shards = all(events, 'starShards');
  assert.ok(star.state.starCount >= 10);
  assert.equal(shards.length, Math.floor(star.state.starCount / EVOLVE.star.every));
  // 파편 자체
  const s = quietNight();
  s.cards.evolved.split = true;
  s.starCount = EVOLVE.star.every - 1;
  placePlayer(s, 500, 1000);
  spawnEnemy(s, 'moth', 500, 930, { ...FROZEN, hp: 9999, maxHp: 9999 });
  let shardShots = null;
  run(s, 1, { x: 0, y: 0 }, e => { if (e.type === 'starShards' && !shardShots) shardShots = s.shots.filter(shot => shot.from === 'star'); });
  assert.equal(shardShots.length, EVOLVE.star.shards);
  // v0.22 별 파편은 빛탄 진화라 빛탄 무기 배율(늘 × INFUSION.baseScale, items.weaponPower)을 받는다
  assert.ok(shardShots.every(shot => Math.abs(shot.damage - EVOLVE.star.damage * INFUSION.baseScale) < 1e-9 && shot.pierce === 0));
  const angles = shardShots.map(shot => Math.round((Math.atan2(shot.vy, shot.vx) * 180) / Math.PI)).sort((a, b) => a - b);
  assert.deepEqual(angles, [-135, -45, 45, 135], '대각선 4갈래');
});

function cometSetup(biterState) {
  const state = quietNight();
  placePlayer(state, 500, 900);
  state.player.fireCd = 1e9; // 피오 사격을 끈다(꼬리 효과만 본다)
  state.tailTimer = 1e9; // 기본 꼬리 등불(6 피해)을 끈다
  state.cards.owned.tailLantern = 1;
  state.cards.evolved.tailLantern = true;
  state.trail = [];
  for (let y = 900 + 200; y >= 900; y -= 3) state.trail.push({ x: 500, y });
  addLine(state, 8);
  state.line.forEach((v, i) => { v.x = 500; v.y = 900 + 18 * (i + 1); });
  const tail = state.line.at(-1);
  const biter = spawnEnemy(state, 'biter', tail.x + 30, tail.y, { hp: 1000, maxHp: 1000, speed: 0, cooldown: 99 });
  if (biterState) Object.assign(biter, { state: biterState, timer: 99, dirX: 1, dirY: 0, dashTime: 99 });
  const moth = spawnEnemy(state, 'moth', tail.x - 30, tail.y, { ...FROZEN, hp: 1000, maxHp: 1000 });
  return { state, biter, moth };
}

test('불꼬리 혜성: 예고·돌진 중인 꼬리물이만 태우고(접근 중 꼬리물이·나방은 그대로), cometBurn을 낸다', () => {
  const idle = cometSetup(null);
  run(idle.state, 1);
  assert.equal(idle.biter.state, 'approach');
  assert.equal(idle.biter.hp, 1000, '접근 중 꼬리물이는 태우지 않는다');
  assert.equal(idle.moth.hp, 1000, '나방은 태우지 않는다');
  for (const mode of ['telegraph', 'dash']) {
    const c = cometSetup(mode);
    if (mode === 'dash') c.biter.dirX = 0; // 제자리 돌진(위치 고정)
    const events = run(c.state, 0.3);
    assert.ok(c.biter.hp < 1000, `${mode} 중 꼬리물이를 태움`);
    assert.ok(events.some(e => e.type === 'cometBurn'));
    assert.equal(c.moth.hp, 1000);
  }
});

test('G6 불꼬리 혜성은 꼬리물이 1마리에 0.25초마다 30(꼬리 5명 각각 30이 아님)', () => {
  const c = cometSetup('telegraph');
  c.state.cometTimer = 0;
  const events = run(c.state, STEP);
  assert.equal(1000 - c.biter.hp, EVOLVE.comet.damage);
  assert.equal(all(events, 'cometBurn').length, 1);
});

test('은실 그물: 떨어진 자리에 r70 그물로 적을 3초 묶고, 떨어진 주민은 6초 뒤 스스로 돌아온다', () => {
  const state = quietNight();
  placePlayer(state, 500, 900);
  state.player.fireCd = 1e9;
  state.cards.owned.knot = 1;
  state.cards.evolved.knot = true;
  addLine(state, 6);
  state.line.forEach((v, i) => { v.x = 500; v.y = 900 + 18 * (i + 1); });
  const tail = state.line.at(-1);
  const moth = spawnEnemy(state, 'moth', tail.x + 40, tail.y + 10, { hp: 9999, maxHp: 9999 });
  const outside = spawnEnemy(state, 'moth', tail.x + 200, tail.y + 60, { hp: 9999, maxHp: 9999 });
  const t0 = state.t;
  assert.equal(dropFrom(state, 5, 'biter'), 1, '매듭: 한 명만');
  const net = state.nets[0];
  assert.equal(net.r, EVOLVE.net.radius);
  assert.ok(Math.abs(net.until - (t0 + EVOLVE.net.hold)) < 1e-9);
  const dropped = state.lost[0];
  assert.ok(Math.abs(dropped.netUntil - (t0 + EVOLVE.net.rejoinAfter)) < 1e-9);
  const start = { x: moth.x, y: moth.y };
  const startOut = { x: outside.x, y: outside.y };
  const events = run(state, 2.5);
  assert.ok(events.some(e => e.type === 'netCast' && e.r === EVOLVE.net.radius));
  assert.ok(Math.hypot(moth.x - start.x, moth.y - start.y) < 0.5, '그물 안 적은 멈춤');
  assert.ok(moth.netted > state.t, 'netted는 묶인 마지막 시각');
  assert.ok(Math.hypot(outside.x - startOut.x, outside.y - startOut.y) > 20, '그물 밖 적은 움직임');
  run(state, 1.2);
  assert.ok(Math.hypot(moth.x - start.x, moth.y - start.y) > 5, '3초 뒤 풀림');
  run(state, (t0 + 5.9) - state.t);
  assert.equal(dropped.status, 'dropped', '6초 전에는 아직 떨어져 있다');
  const back = run(state, 0.3);
  assert.equal(dropped.status, 'line');
  assert.ok(state.line.includes(dropped));
  assert.ok(back.some(e => e.type === 'netRejoin'));
});

test('소용돌이 등대: 폭발 뒤 2.5초 동안 r300 안 적을 90px/s로 끌어당기고, 마지막 메아리는 ×1.5', () => {
  const echoHits = evolved => {
    const state = quietNight();
    state.level = levelThresholds(state).length + 1; // 레벨업 카드(10% 속도)가 끼지 않게(v0.19 LIGHT_LEVELS 끝 레벨)
    farPlayer(state);
    state.cards.owned.echo = 1;
    state.cards.evolved.echo = evolved;
    addLine(state, 3);
    const center = spawnEnemy(state, 'moth', LH.x, LH.y, { ...FROZEN, hp: 9999, maxHp: 9999 });
    // v0.26: 나방은 등대 불길(flare.js)에 끌려 타므로, 소용돌이가 끄는 것만 보려고 재덩이(나방 아님)를 둔다
    const pulled = spawnEnemy(state, 'lump', LH.x + 290, LH.y, { ...FROZEN, hp: 9999, maxHp: 9999 });
    const hits = [];
    let last = center.hp;
    let vortexAt = null;
    startBank(state);
    drainEvents(state);
    const d0 = pulled.x - LH.x;
    let dAtEnd = null;
    for (let i = 0; i < 5 * 60; i++) {
      stepNight(state, STEP, { x: 0, y: 0 });
      for (const e of drainEvents(state)) {
        // v0.26: 폭발 피해는 그 순간 밤 세기(hpCurveScale)를 곱한다(판 초반이라 1에 아주 가깝다). 옛 값과 비교하려고 나눈다
        if (e.type === 'burst') { hits.push({ echo: e.echo, dealt: Math.round(((last - center.hp) / hpCurveScale(state, 'moth')) * 10) / 10 }); last = center.hp; }
        if (e.type === 'vortex') vortexAt = { t: e.t, r: e.r, dur: e.dur };
      }
      if (vortexAt && dAtEnd === null && state.t >= vortexAt.t + EVOLVE.vortex.duration + 0.05) dAtEnd = pulled.x - LH.x;
    }
    return { state, hits, vortexAt, d0, dAtEnd, dFinal: pulled.x - LH.x };
  };
  const base = LIGHTHOUSE.burstBaseDamage + LIGHTHOUSE.burstDamagePerVillager * 3;
  const plain = echoHits(false);
  assert.deepEqual(plain.hits, [{ echo: false, dealt: base }, { echo: true, dealt: base * 0.6 }]);
  assert.equal(plain.vortexAt, null);
  assert.equal(plain.dFinal, plain.d0, '진화 전에는 끌어당기지 않는다');
  const vortex = echoHits(true);
  assert.deepEqual(vortex.hits, [{ echo: false, dealt: base }, { echo: true, dealt: Math.round(base * 0.6 * EVOLVE.vortex.lastEchoScale * 10) / 10 }]);
  assert.deepEqual({ r: vortex.vortexAt.r, dur: vortex.vortexAt.dur }, { r: EVOLVE.vortex.radius, dur: EVOLVE.vortex.duration });
  const pulledBy = vortex.d0 - vortex.dAtEnd;
  assert.ok(Math.abs(pulledBy - EVOLVE.vortex.pull * EVOLVE.vortex.duration) < 8, `2.5초 동안 ${pulledBy.toFixed(1)}px`);
  assert.ok(Math.abs(vortex.dFinal - vortex.dAtEnd) < 0.5, '2.5초 뒤에는 멈춤');
  assert.equal(vortex.state.lighthouse.vortex, null);
});

test('잔칫상: 최대 하트 +1·전부 회복·목도리, 목도리는 쓰러질 피격을 정확히 1번 막는다(최대 하트 1이어도)', () => {
  const state = quietNight();
  state.player.hearts = 2;
  forceGoldWindow(state, { named: ['bori'], kidsAll: false });
  assert.ok(state.cards.offer.some(card => card.id === 'gold:bread'));
  chooseCard(state, 'gold:bread');
  assert.equal(state.player.maxHearts, 6);
  assert.equal(state.player.hearts, 6);
  assert.equal(state.player.guard, true);
  assert.equal(state.cards.gifts.bread, true, '기본 선물(따뜻한 빵)을 포함');
  assert.equal(hudSnapshot(state).guard, true);
  // 쓰러지지 않는 피격에는 목도리를 쓰지 않는다
  state.player.hearts = 2;
  assert.equal(hurtPlayer(state, 'moth'), true);
  assert.equal(state.player.hearts, 1);
  assert.equal(state.player.guard, true);
  // 쓰러질 피격 1번을 막는다
  state.player.inv = 0;
  drainEvents(state);
  assert.equal(hurtPlayer(state, 'moth'), true);
  assert.equal(state.player.hearts, 1);
  assert.equal(state.player.guard, false);
  assert.ok(drainEvents(state).some(e => e.type === 'scarfSaved'));
  assert.equal(state.stats.heartsLost, 1, '막은 피격은 잃은 하트가 아니다');
  // 그다음 쓰러질 피격은 막지 않는다
  state.player.inv = 0;
  hurtPlayer(state, 'moth');
  assert.equal(state.player.hearts, 0);
  assert.equal(state.phase, 'fallen');
  // 최대 하트 1(인위적): 목도리가 있으면 한 번은 산다
  const one = quietNight();
  Object.assign(one.player, { maxHearts: 1, hearts: 1, guard: true });
  hurtPlayer(one, 'ash');
  assert.equal(one.phase, 'playing');
  assert.equal(one.player.hearts, 1);
  one.player.inv = 0;
  hurtPlayer(one, 'ash');
  assert.equal(one.phase, 'fallen');
});

test('쌍둥이 포(등대 포 3단계): 기본 포는 가까운 적, 두 번째 포는 꼬리물이부터 쏜다(1초 엇박)', () => {
  // v0.19: 등대 포는 등대 아이템 단계로 쏜다(3단계 = 쌍둥이 포, 2초마다 한 발씩, 쌍둥이 포는 큰 포 1초 뒤). 옛 선물 플래그는 기록용이다.
  const state = quietNight();
  farPlayer(state);
  state.cards.owned.cannon = 3;
  ringEnemies(state, 6, 80);
  const biter = spawnEnemy(state, 'biter', LH.x + 250, LH.y + 40, { hp: 9999, maxHp: 9999, speed: 0, cooldown: 99 });
  const volleys = [];
  run(state, 1.7, { x: 0, y: 0 }, e => {
    if (e.type !== 'cannon') return;
    const shots = state.shots.filter(shot => shot.from === 'cannon' && Math.abs(shot.x - e.x) < 1 && Math.abs(shot.y - e.y) < 1);
    volleys.push({ twin: e.twin, t: e.t, shots });
  });
  const aimedAtBiter = (shots, ox, oy) => shots.some(shot => {
    const ax = biter.x - ox;
    const ay = biter.y - oy;
    return (shot.vx * ax + shot.vy * ay) / (Math.hypot(shot.vx, shot.vy) * Math.hypot(ax, ay)) > 0.999;
  });
  const main = volleys.find(v => !v.twin);
  const twin = volleys.find(v => v.twin);
  assert.ok(main && twin, '두 포 모두 발사');
  assert.ok(Math.abs(twin.t - main.t - ECONOMY.cannon.twinOffset) < 0.05, `엇박 ${twin.t - main.t}`);
  assert.equal(aimedAtBiter(main.shots, LH.x, LH.y - 60), false, '기본 포는 가까운 나방');
  assert.equal(aimedAtBiter(twin.shots, LH.x + 26, LH.y - 52), true, '두 번째 포는 꼬리물이 우선');
  assert.equal(main.shots.length, 1);
  assert.equal(twin.shots.length, 1);
});

test('합창 자장가: 폭발에서 살아남은 적이 3초 잠들고, 잠든 적은 피해 ×1.5(기본 자장가는 2초 기절뿐)', () => {
  const state = quietNight();
  state.level = levelThresholds(state).length + 1; // 레벨업 카드(10% 속도)가 끼지 않게(v0.19 LIGHT_LEVELS 끝 레벨)
  farPlayer(state);
  state.cards.gifts.lullaby = true;
  state.cards.goldGifts.lullaby = true;
  addLine(state, 3);
  const moths = ringEnemies(state, 3, 100);
  const events = bankAndResolve(state);
  assert.equal(first(events, 'chorus').count, 3);
  for (const moth of moths) {
    assert.ok(moth.stun >= EVOLVE.chorus.sleep - 0.05);
    assert.ok(moth.sleep > EVOLVE.chorus.sleep - 0.05);
  }
  const target = moths[0];
  const before = target.hp;
  damageEnemy(state, target, 10, 'shot');
  assert.equal(before - target.hp, 10 * EVOLVE.chorus.damageTaken);
  run(state, EVOLVE.chorus.sleep + 0.2);
  assert.equal(target.sleep, 0);
  const after = target.hp;
  damageEnemy(state, target, 10, 'shot');
  assert.equal(after - target.hp, 10);
  // 기본 자장가
  const basic = quietNight();
  farPlayer(basic);
  basic.cards.gifts.lullaby = true;
  addLine(basic, 3);
  const plain = ringEnemies(basic, 2, 100);
  const ev = bankAndResolve(basic);
  assert.ok(!first(ev, 'chorus'));
  assert.ok(plain.every(m => m.stun > GIFTS.lullaby.stun - 0.05 && m.stun <= GIFTS.lullaby.stun && !m.sleep));
});

test('금빛 심지: 최대 하트 +1, 하트 +1, 등대 바로 충전(evolved 사건 id=wick)', () => {
  const state = quietNight();
  state.player.hearts = 3;
  state.lighthouse.charge = 0.3;
  forceGoldWindow(state, { named: [], kidsAll: false });
  assert.ok(state.cards.offer.some(card => card.id === 'wick'));
  drainEvents(state);
  chooseCard(state, 'wick');
  const events = drainEvents(state);
  assert.equal(state.player.maxHearts, 6);
  assert.equal(state.player.hearts, 4);
  assert.equal(state.lighthouse.charge, 1);
  assert.ok(events.some(e => e.type === 'lighthouseReady'));
  assert.equal(first(events, 'evolved').id, 'wick');
  assert.equal(first(events, 'cardChosen').kind, 'wick');
  assert.equal(first(events, 'cardChosen').gold, true);
});

// ── 예고 원과 ×K ──

// 등대 원 가장자리에서 edge만큼 떨어진 아래쪽에 피오를 세운다. 적은 등대 북쪽 원호(피오 사거리 밖)에 둔다.
function previewSetup({ n = 6, k = 0, edge = 150, firstNight = false, t = 100 } = {}) {
  const state = quietNight({ firstNight });
  state.t = t;
  placePlayer(state, LH.x, LH.y + state.lighthouse.radius + edge);
  addLine(state, n);
  const moths = ringEnemies(state, k, 150, { from: Math.PI * 1.2, to: Math.PI * 1.8 });
  return { state, moths };
}

test('예고 원: 첫 판 0~60초에는 숨기고(팁도 없음), 60초 뒤에는 보인다', () => {
  // v0.21 QA: 첫 판 금빛 문턱도 6·12(옛 5·8)
  const { state } = previewSetup({ n: 6, k: 12, firstNight: true, t: 30 });
  const early = run(state, 1);
  assert.equal(state.lighthouse.preview.show, false);
  assert.ok(!early.some(e => e.type.startsWith('preview') || (e.type === 'tip' && e.key)));
  state.t = 60.2;
  const later = run(state, 0.5);
  const p = state.lighthouse.preview;
  assert.equal(p.show, true);
  assert.deepEqual({ n: p.n, K: p.K, nGold: p.nGold, kGold: p.kGold, gold: p.gold }, { n: 6, K: 12, nGold: 6, kGold: 12, gold: true });
  assert.ok(first(later, 'previewShow'));
  assert.ok(first(later, 'previewGold'));
  const tip = later.find(e => e.type === 'tip' && e.key === 'goldRule-6-12');
  assert.equal(tip.text, '주민 6명과 적 12마리를 함께 데려가면 금빛 귀환!');
  assert.deepEqual(state.stats.tipsNew, ['goldRule-6-12']);
});

test('예고 원 표시 조건: 충전·줄 1명 이상·가장자리 260 이내·맡기는 중 아님·카드 창 아님', () => {
  const { state } = previewSetup({ n: 6, k: 4 });
  run(state, 0.3);
  const p = state.lighthouse.preview;
  assert.equal(p.show, true);
  assert.equal(p.R, burstRadius(6));
  assert.equal(p.K, 4);
  assert.equal(hudSnapshot(state).preview.show, true);
  const toggle = (label, apply, restore) => {
    apply();
    const hide = run(state, 0.3);
    assert.equal(state.lighthouse.preview.show, false, `${label}: 숨김`);
    assert.ok(hide.some(e => e.type === 'previewHide'), `${label}: previewHide`);
    restore();
    const show = run(state, 0.3);
    assert.equal(state.lighthouse.preview.show, true, `${label}: 다시 보임`);
    assert.ok(show.some(e => e.type === 'previewShow'), `${label}: previewShow`);
  };
  toggle('충전 중', () => { state.lighthouse.charge = 0.5; }, () => { state.lighthouse.charge = 1; });
  const saved = state.line.splice(0);
  toggle('줄 0명', () => {}, () => { state.line.push(...saved); });
  toggle('가장자리 261', () => placePlayer(state, LH.x, LH.y + state.lighthouse.radius + GOLD.previewDistance + 12), () => placePlayer(state, LH.x, LH.y + state.lighthouse.radius + 150));
  assert.equal(GOLD.previewDistance, 260);
  // 카드 창(10% 속도)
  forceGoldWindow(state, { named: [], kidsAll: false });
  run(state, 0.5);
  assert.equal(state.lighthouse.preview.show, false, '카드 창 중 숨김');
  chooseCard(state, state.cards.offer[0].id);
  run(state, 0.3);
  assert.equal(state.lighthouse.preview.show, true);
  // 맡기는 중
  startBank(state);
  run(state, 0.1);
  assert.equal(state.lighthouse.preview.show, false, '맡기는 중 숨김');
});

test('×K 틱은 5·10·15·20·25를 처음 넘을 때만 오르고(내려갔다 다시 올라도 반복 없음), 숨기면 처음부터', () => {
  const { state } = previewSetup({ n: 6, k: 0 });
  const ticks = [];
  const add = count => ringEnemies(state, count, 150 + state.enemies.length, { from: Math.PI * 1.2, to: Math.PI * 1.8 });
  const step = () => run(state, 0.3, { x: 0, y: 0 }, e => { if (e.type === 'previewTick') ticks.push(e.step); });
  step();
  add(6); step(); // K=6
  add(5); step(); // K=11
  for (const enemy of state.enemies.slice(0, 8)) enemy.dead = true;
  step(); // K=3
  add(8); step(); // K=11
  assert.deepEqual(ticks, [5, 10]);
  add(5); step(); // K=16
  assert.deepEqual(ticks, [5, 10, 15]);
  assert.equal(state.lighthouse.preview.K, 16);
  // 멀어졌다가(숨김) 다시 다가오면 처음부터
  placePlayer(state, LH.x, LH.y + 90 + 400);
  step();
  placePlayer(state, LH.x, LH.y + 90 + 150);
  step();
  assert.deepEqual(ticks, [5, 10, 15, 15]);
});

test('previewGold는 한 번 접근에 1회: 머물러도 반복하지 않고, 떠났다 다시 오면 다시 1회', () => {
  const { state } = previewSetup({ n: 6, k: 12 });
  const golds = [];
  const watch = seconds => run(state, seconds, { x: 0, y: 0 }, e => { if (e.type === 'previewGold') golds.push(e); });
  watch(2);
  assert.equal(golds.length, 1);
  assert.deepEqual({ n: golds[0].n, K: golds[0].K }, { n: 6, K: 12 });
  assert.equal(state.lighthouse.preview.gold, true);
  assert.equal(state.lighthouse.preview.dazzling, false);
  placePlayer(state, LH.x, LH.y + 90 + 300);
  watch(0.4);
  placePlayer(state, LH.x, LH.y + 90 + 150);
  watch(1);
  assert.equal(golds.length, 2);
  // n이 문턱 아래로 내려가면 금빛이 꺼진다(같은 접근 안에서는 다시 울리지 않음)
  state.line.splice(5);
  watch(0.3);
  assert.equal(state.lighthouse.preview.gold, false);
  addLine(state, 1);
  watch(0.3);
  assert.equal(state.lighthouse.preview.gold, true);
  assert.equal(golds.length, 2);
});

test('예고는 손주 넷이 줄에 있으면 K와 무관하게 금빛이다', () => {
  const state = quietNight({ event: 'grandkids' });
  state.t = 150;
  placePlayer(state, LH.x, LH.y + 90 + 150);
  for (let i = 0; i < 4; i++) addVillager(state, { kid: true });
  const events = run(state, 0.3);
  assert.equal(state.lighthouse.preview.n, 8);
  assert.equal(state.lighthouse.preview.K, 0);
  assert.equal(state.lighthouse.preview.gold, true);
  assert.ok(first(events, 'previewGold'));
});

test('G1 예고 원이 금빛이면 그 맡기기는 금빛이다(들어간 순간 판정)', () => {
  // 예고 금빛(n=6, K=12)을 확인하고 들어간다. 적은 피오 사거리 안(처치 가능, 체력 10)에 있다.
  const state = quietNight();
  placePlayer(state, LH.x, LH.y + 90 + 40);
  addLine(state, 6);
  ringEnemies(state, 12, 200, { hp: 10, from: Math.PI * 0.2, to: Math.PI * 0.8 });
  run(state, 0.25);
  assert.equal(state.lighthouse.preview.gold, true, '예고는 금빛');
  const events = run(state, 3, s => (s.lighthouse.pending || s.stats.banks ? { x: 0, y: 0 } : { x: 0, y: -1 }));
  const result = first(events, 'bankResult');
  assert.ok(result, '맡김');
  assert.equal(result.tier, 'gold', `예고 금빛인데 결과 ${result.tier}(K=${result.k})`);
});


// 검토 회의 P0-3: 적은 문턱 이상인데 사람이 모자라 보통 귀환이면 "한 명만 더 있었으면 금빛!"을 판당 2번까지 알린다.
test('아깝게 놓친 금빛: K≥문턱·n<문턱이면 nearMiss와 팁(판당 2번까지), 금빛이거나 K 미달이면 없음', () => {
  const near = bankCase({ n: 5, k: 14 });
  const miss = first(near.events, 'nearMiss');
  assert.ok(miss, 'nearMiss');
  assert.equal(miss.need, 1);
  assert.ok(near.events.some(e => e.type === 'tip' && e.text === '1명만 더 있었으면 금빛 귀환!'));
  const two = bankCase({ n: 4, k: 14 });
  assert.equal(first(two.events, 'nearMiss').need, 2);
  assert.ok(two.events.some(e => e.type === 'tip' && e.text === '2명만 더 있었으면 금빛 귀환!'));
  assert.equal(first(bankCase({ n: 6, k: 14 }).events, 'nearMiss'), undefined, '금빛이면 없음');
  assert.equal(first(bankCase({ n: 5, k: 9 }).events, 'nearMiss'), undefined, 'K 미달이면 없음');
  // 판당 2번
  const state = quietNight();
  let count = 0;
  for (let i = 0; i < 4; i++) {
    farPlayer(state);
    addLine(state, 5);
    ringEnemies(state, 14, 120);
    state.lighthouse.charge = 1;
    count += bankAndResolve(state).filter(e => e.type === 'nearMiss').length;
    state.enemies.length = 0;
  }
  assert.equal(count, 2);
  assert.equal(runSummary(state).nearMiss, 2);
});
