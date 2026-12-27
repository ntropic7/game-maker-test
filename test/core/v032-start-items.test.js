// v0.32 엽전으로 사는 시작 아이템(오너 테스트 #11 "스타트아이템은 돈주고 구매해야지")과 오른 훈련 값("상점이 너무 싸")
import test from 'node:test';
import assert from 'node:assert/strict';
import { META, START_SHOP } from '../../src/core/config.js';
import { startNight } from '../../src/core/sim.js';
import { chooseCard } from '../../src/core/lighthouse.js';
import { startItemLine, startItemName } from '../../src/core/loadout.js';
import { applyRun, defaultProfile, draftOptions } from '../../src/save.js';
import { buyStartItems, metaFor, startCartCost, startCartFit, startShopList } from '../../src/growth.js';

const rich = (shards = 2000, achievements = {}) => {
  const p = defaultProfile();
  p.tutorialDone = true;
  p.achievements = { ...achievements };
  p.meta.shards = shards;
  return p;
};
const start = (items, extra = {}) => {
  const profile = rich();
  return startNight({ seed: 5, firstNight: false, meta: metaFor(profile, 'pio'), startItems: items, ...extra });
};

test('파는 것: 네 가지는 처음부터, 장비는 도전 과제를 이뤄야 산다(잠긴 것은 뒤에 과제와 함께)', () => {
  const list = startShopList(rich(0, { firstDawn: true }));
  assert.equal(list.length, START_SHOP.list.length);
  assert.deepEqual(list.filter(item => item.open).map(item => item.id), ['startWeapon', 'startLevel', 'startReroll', 'startRevive', 'boots']);
  const locked = list.filter(item => !item.open);
  assert.equal(list.indexOf(locked[0]), list.length - locked.length, '잠긴 것은 뒤로');
  for (const item of locked) assert.ok(item.quest && item.quest.line, `${item.id} 과제`);
  for (const item of list) {
    assert.ok(item.price >= 40, `${item.id} 값`);
    assert.ok(startItemName(item.id) && startItemLine(item.id, 'pio'), `${item.id} 글`);
  }
});

test('사기: 출동할 때 엽전을 치르고, 모자라거나 잠긴 것은 못 산다. 다음 판에는 다시 사야 한다', () => {
  const p = rich(200, { firstDawn: true });
  assert.equal(startCartCost(['startLevel', 'boots']), 160);
  const bought = buyStartItems(p, ['startLevel', 'boots']);
  assert.equal(bought.ok, true);
  assert.equal(bought.profile.meta.shards, 40);
  assert.deepEqual(bought.profile.startItems.last, ['startLevel', 'boots']);
  assert.equal(p.meta.shards, 200, '받은 프로필은 그대로');
  assert.equal(buyStartItems(bought.profile, ['startLevel']).ok, false, '엽전 부족');
  assert.deepEqual(startCartFit(p, ['coat', 'startLevel', 'boots']), ['startLevel', 'boots'], '잠긴 패딩은 빠진다');
  assert.deepEqual(startCartFit(rich(90, { firstDawn: true }), ['startLevel', 'boots']), ['boots'], '못 사는 것은 빠진다');
  assert.equal(startCartFit(rich(9999, { firstDawn: true, noHit: true }), ['startWeapon', 'startLevel', 'startReroll', 'boots']).length, START_SHOP.max);
});

test('값: 흔한 세 개 묶음이 1단계 한 판에 버는 엽전의 절반을 넘지 않는다(v0.33)', () => {
  // 1단계를 깬 판이 430~525엽전(봇 · 오너 기록). 4단계는 850쯤이라 1/4이 된다
  for (const set of [['startWeapon', 'startLevel', 'startReroll'], ['boots', 'oil', 'coat'], ['startLevel', 'boots', 'flint']]) {
    const cost = startCartCost(set);
    assert.ok(cost >= 100 && cost <= 240, `${set} ${cost}`);
  }
  const dear = START_SHOP.list.map(item => item.price).sort((a, b) => b - a).slice(0, START_SHOP.max).reduce((a, b) => a + b, 0);
  assert.ok(dear <= 400, `가장 비싼 셋 ${dear}`);
});

test('효과: 레벨 3 · 무기 하나 더 · 다시 뽑기 · 부활 · 장비', () => {
  const plain = start([]);
  const s = start(['startLevel', 'startReroll', 'startRevive']);
  assert.equal(s.level, 3);
  assert.equal(s.cards.pendingLevels, plain.cards.pendingLevels + 2, '오른 두 레벨만큼 카드를 고른다');
  assert.equal(s.cards.rerolls, plain.cards.rerolls + 3);
  assert.equal(s.meta.revives, plain.meta.revives + 1);
  assert.deepEqual(s.stats.startItems, ['startLevel', 'startReroll', 'startRevive']);
  const gear = start(['boots', 'coat']);
  assert.equal(gear.cards.owned.boots, 1);
  assert.equal(gear.cards.owned.coat, 1);
  assert.equal(gear.player.maxHearts, plain.player.maxHearts + 1, '패딩은 하트 +1');
});

test('무기 하나 더: 시작 창에서 무기를 두 번 고른다', () => {
  const s = start(['startWeapon'], { draft: draftOptions(rich()) });
  assert.equal(s.draft.startPicks, 2);
  s.phase = 'cards';
  s.cards.offer = [{ id: 'swatter', kind: 'card', kit: true, level: 1, was: 0 }];
  s.cards.offerKit = 'start';
  assert.equal(chooseCard(s, 'swatter'), true);
  assert.equal(s.draft.start, true, '아직 한 번 더');
  s.phase = 'cards';
  s.cards.offer = [{ id: 'coil', kind: 'card', kit: true, level: 1, was: 0 }];
  s.cards.offerKit = 'start';
  chooseCard(s, 'coil');
  assert.equal(s.draft.start, false);
  assert.ok(s.cards.owned.swatter === 1 && s.cards.owned.coil === 1);
});

test('첫 판에는 시작 아이템이 없고, 모르는 것 · 겹친 것 · 넷째부터는 무시한다', () => {
  const first = startNight({ seed: 5, firstNight: true, startItems: ['boots', 'startLevel'] });
  assert.equal(first.cards.owned.boots, 0);
  assert.equal(first.level, 1);
  const odd = start(['nope', 'boots', 'boots', 'bell', 'flint', 'oil']);
  assert.deepEqual(odd.stats.startItems, ['boots', 'bell', 'flint']);
});

test('훈련 값: 함께 쓰는 훈련을 다 배우려면 3만 개가 넘고, 첫 칸은 한 판이면 살 수 있다', () => {
  const common = META.train.filter(item => !item.char);
  const sum = common.flatMap(item => item.cost).reduce((a, b) => a + b, 0);
  assert.ok(sum >= 30000, `합 ${sum}`);
  assert.ok(Math.min(...common.map(item => item.cost[0])) <= 200, '가장 싼 첫 칸');
});

test('첫 클리어 보너스: 처음 깬 단계만, 그 단계 값만큼', () => {
  const run = step => ({ result: 'dawn', time: 580, banked: 120, night: 'orchard', step, maxLine: 9, maxBurstKills: 9, named: [], golds: 0, dazzling: 0, maxK: 0, goldLog: [], bankLog: [], evolved: [], goldGifts: [], wicks: 0, event: null, tipsNew: [], bosses: [], char: 'pio' });
  const p = rich(0);
  const one = applyRun(p, run(1));
  const part = r => (r.growth && r.growth.parts ? r.growth.parts : r.shards.parts).find(item => item.id === 'stepFirst');
  assert.equal(part(one).amount, META.shards.stepFirst.orchard[0]);
  const again = applyRun(one.profile, run(1));
  assert.equal(part(again), undefined, '두 번째부터는 없다');
  assert.equal(part(applyRun(one.profile, run(2))).amount, META.shards.stepFirst.orchard[1]);
});
