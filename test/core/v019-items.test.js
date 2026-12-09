// v0.19 경제·아이템(Core-A) 규칙 검사: 카드 종류·창 구성·다시 뽑기·즉시 카드·진화·빛 방울·상자·등롱·등대 포·호루라기·가방 HUD.
// 설계: docs/design/afterlight-v019-stage1.md §4~5. 봇 판은 "멈추지 않고 돈다"의 증거일 뿐 균형·재미의 증거가 아니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, chooseCard, claimChest, rerollCards, hudSnapshot, runSummary, STEP } from '../../src/core/sim.js';
import { ITEMS, ITEM_BY_ID, LIGHT_LEVELS, MOTE_VALUES, EVOLUTIONS, GEAR_SLOTS, readyEvolutions } from '../../src/core/items.js';
import { ECONOMY, LANTERNS, LEVEL_THRESHOLDS } from '../../src/core/config.js';
import { addLight, makeVillager, levelThresholds } from '../../src/core/run.js';
import { forceGoldWindow, chestRewards, levelProgress, burst, burstRadius } from '../../src/core/lighthouse.js';
import { dropChest, addPickup } from '../../src/core/loot.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { damageEnemy } from '../../src/core/damage.js';
import { updateCannon, updateTwinCannon } from '../../src/core/combat.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { quietNight, placePlayer, FROZEN, LH } from './helpers12.js';

const EXP = { pio: null, daol: 'weaver', dodam: 'builder' };
const CHARS = ['pio', 'daol', 'dodam'];
const CARD_KEYS = ['id', 'cat', 'name', 'icon', 'kind', 'level', 'max', 'isNew', 'line', 'now', 'from', 'evoFor', 'evo', 'gold'];
const CATS = new Set(['weapon', 'gear', 'lighthouse', 'caravan', 'instant', 'evolution', 'gift']);
const KINDS = new Set(['card', 'gift', 'evolve', 'goldGift', 'wick', 'xform', 'instant']);
const STILL = { x: 0, y: 0 };

// 생성이 멈춘 그 캐릭터의 밤(다올 연습 무리도 끝난 것으로 둔다)
function charNight(char, options = {}) {
  const state = quietNight({ experiment: EXP[char], ...options });
  if (char === 'daol') state.practice = { phase: 'done', kind: 'thread', left: 0, count: 0, endedAt: 0 };
  state.player.fireCd = 1e9;
  drainEvents(state);
  return state;
}

function step(state, seconds, input = STILL) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    stepNight(state, STEP, input);
    events.push(...drainEvents(state));
  }
  return events;
}

// 다음 레벨 문턱까지 빛을 채우고 보통 레벨업 창이 열릴 때까지 진행한다
function openWindow(state) {
  const thresholds = levelThresholds(state);
  addLight(state, thresholds[state.level - 1] - state.light, 'test');
  for (let i = 0; i < 120 && state.phase !== 'cards'; i++) stepNight(state, STEP, STILL);
  assert.equal(state.phase, 'cards', '레벨업 창이 열린다');
  return state.cards.offer;
}

// 레벨 level 창이 되도록 레벨·빛을 맞춘 뒤 창을 연다
function windowAt(state, level) {
  state.level = level - 1;
  state.light = level - 1 >= 2 ? LIGHT_LEVELS[level - 3] : 0;
  return openWindow(state);
}

// 고른 판에서 카드 창을 손으로 만든다(적용 경로만 검사할 때)
function forceOffer(state, cards) {
  state.phase = 'cards';
  state.timeScale = 0.1;
  state.cards.pendingLevels += 1;
  state.cards.offer = cards;
}

function shapeOk(card, where) {
  for (const key of CARD_KEYS) assert.ok(key in card, `${where}: ${card.id}에 ${key}`);
  assert.ok(CATS.has(card.cat), `${where}: ${card.id} cat ${card.cat}`);
  assert.ok(KINDS.has(card.kind), `${where}: ${card.id} kind ${card.kind}`);
  assert.equal(typeof card.name, 'string');
  assert.ok(card.name.length > 0 && typeof card.line === 'string' && card.line.length > 0, `${where}: ${card.id} 이름·한 줄`);
  assert.ok(Number.isFinite(card.level) && card.level >= 1 && Number.isFinite(card.max) && card.level <= card.max, `${where}: ${card.id} 단계 ${card.level}/${card.max}`);
  assert.equal(typeof card.isNew, 'boolean');
  assert.equal(typeof card.gold, 'boolean');
}

// ───────── 시작 단계·레벨 문턱 ─────────
test('시작 단계: 피오 빛탄 1, 다올 빛실·불 장판 1, 도담 포탑 1. 나머지 아이템은 0', () => {
  const start = { pio: ['split'], daol: ['silk', 'blaze'], dodam: ['turret'] };
  for (const char of CHARS) {
    const state = charNight(char);
    for (const item of ITEMS) {
      if (item.instant) continue;
      assert.equal(state.cards.owned[item.id], start[char].includes(item.id) ? 1 : 0, `${char} ${item.id}`);
    }
    assert.equal(state.cards.rerolls, 2);
    assert.equal(state.chest, null);
  }
});

test('빛 문턱: 아이템 판은 LIGHT_LEVELS, 옛 실험(thread)은 옛 LEVEL_THRESHOLDS를 쓴다', () => {
  const state = charNight('pio');
  addLight(state, LIGHT_LEVELS[0] - 1, 'test');
  assert.equal(state.level, 1);
  addLight(state, 1, 'test');
  assert.equal(state.level, 2);
  assert.equal(state.nextThreshold, LIGHT_LEVELS[1]);
  assert.ok(Math.abs(levelProgress(state)) < 1e-9);
  addLight(state, (LIGHT_LEVELS[1] - LIGHT_LEVELS[0]) / 2, 'test');
  assert.ok(Math.abs(levelProgress(state) - 0.5) < 1e-9);
  const legacy = quietNight({ experiment: 'thread' });
  addLight(legacy, LEVEL_THRESHOLDS[0], 'test');
  assert.equal(legacy.level, 2);
  assert.equal(legacy.nextThreshold, LEVEL_THRESHOLDS[1]);
});

// ───────── 레벨업 창 구성 ─────────
test('창 구성: 그 캐릭터 무기만, 레벨 2·3·4 창에는 아직 없는 무기가 꼭 1장, 카드 계약 모양', () => {
  for (const char of CHARS) {
    // v0.21(Core-W): 전설은 meta.open이 있어야 나온다(meta 없는 판 = 옛 동작). 그래서 "아직 없는 무기"에서 뺀다
    const mine = new Set(ITEMS.filter(item => item.cat === 'weapon' && item.chars.includes(char) && !item.legend).map(item => item.id));
    for (let seed = 1; seed <= 12; seed++) {
      const state = charNight(char, { seed });
      for (const level of [2, 3, 4]) {
        const offer = openWindow(state);
        assert.equal(state.level, level);
        for (const card of offer) shapeOk(card, `${char}/${seed}/L${level}`);
        for (const card of offer.filter(c => c.cat === 'weapon')) assert.ok(mine.has(card.id), `${char}: 다른 캐릭터 무기 ${card.id}`);
        assert.equal(new Set(offer.map(card => card.id)).size, offer.length, '같은 카드 두 장 없음');
        // 아직 없는 무기가 남아 있으면 꼭 1장(다올은 2개로 시작해 레벨 4 창이면 4개를 다 가졌을 수 있다)
        // v0.21 3차(Core-W): 무기를 셋(ECONOMY.offer.freshWeaponOwnedMax) 넘게 가졌으면 보장하지 않는다
        const left = [...mine].filter(id => !state.cards.owned[id]);
        const ownedWeapons = [...mine].filter(id => state.cards.owned[id] > 0).length;
        if (left.length && ownedWeapons < ECONOMY.offer.freshWeaponOwnedMax) assert.ok(offer.some(card => card.cat === 'weapon' && card.isNew && card.level === 1), `${char}/${seed} L${level}: 새 무기 ${offer.map(c => c.id)}`);
        const pick = offer.find(card => card.cat === 'weapon' && card.isNew) || offer[0];
        const before = state.cards.owned[pick.id] || 0;
        chooseCard(state, pick.id);
        if (pick.kind === 'card') assert.equal(state.cards.owned[pick.id], before + 1);
      }
    }
  }
});

test('창 구성: 카드 한 줄은 고른 뒤 단계의 줄, now는 지금 단계 줄. 꼬리 등불은 모든 캐릭터에게 나온다', () => {
  const seen = { pio: new Set(), daol: new Set(), dodam: new Set() };
  for (const char of CHARS) {
    for (let seed = 1; seed <= 25; seed++) {
      const state = charNight(char, { seed });
      const offer = windowAt(state, 6);
      for (const card of offer) {
        seen[char].add(card.id);
        if (card.kind !== 'card') continue;
        const item = ITEM_BY_ID[card.id];
        const owned = state.cards.owned[card.id];
        assert.equal(card.level, owned + 1);
        assert.equal(card.isNew, owned === 0);
        const lines = item.levelsBy?.[char] || item.levels;
        assert.equal(card.line, lines[card.level - 1]);
        assert.equal(card.now, owned ? lines[owned - 1] : null);
      }
    }
    assert.ok(seen[char].has('tailLantern'), `${char}: 꼬리 등불`);
    for (const id of ['threadLong', 'trailBurn', 'fieldTime', 'fieldPower', 'fieldCount', 'threadSharp']) assert.ok(!seen[char].has(id), `${char}: 옛 강화 카드 ${id} 없음`);
  }
});

test('장비 슬롯: 장비 4종을 가지면 새 장비는 나오지 않고 가진 장비의 다음 단계만 나온다', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const state = charNight('pio', { seed });
    for (const id of ['boots', 'flint', 'bigEmber', 'oil']) state.cards.owned[id] = 1;
    const offer = windowAt(state, 7);
    for (const card of offer.filter(c => c.cat === 'gear')) assert.ok(['boots', 'flint', 'bigEmber', 'oil'].includes(card.id), `새 장비 ${card.id}`);
  }
  assert.equal(GEAR_SLOTS, 4);
});

test('진화 짝 배지: 가진 무기의 짝 장비 카드는 evoFor = 그 무기, 무기 카드는 evoGear = 짝 장비', () => {
  // 보통 창을 여러 시드로 열어 장비 카드를 모은다(반딧불 1단계를 가진 피오)
  const found = {};
  for (let seed = 1; seed <= 40 && Object.keys(found).length < 3; seed++) {
    const s = charNight('pio', { seed });
    s.cards.owned.firefly = 1;
    for (const card of windowAt(s, 8)) {
      if (card.id === 'bottle') found.bottle = card;
      if (card.id === 'flint') found.flint = card;
      if (card.id === 'boots') found.boots = card;
      if (card.id === 'firefly') assert.equal(card.evoGear, 'bottle');
    }
  }
  assert.equal(found.bottle?.evoFor, 'firefly', '반딧불 병 → 반딧불 진화 짝');
  assert.equal(found.flint?.evoFor, 'split', '부싯돌 → 빛탄 진화 짝');
  assert.equal(found.boots?.evoFor ?? null, null, '가벼운 신은 피오 무기의 짝이 아니다');
});

test('다올: 변신 카드(당김 고리·달팽이 감기)가 더는 나오지 않는다', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const state = charNight('daol', { seed });
    for (let i = 0; i < 6; i++) {
      const offer = openWindow(state);
      assert.ok(offer.every(card => card.kind !== 'xform'), `레벨 ${state.level}: ${offer.map(c => c.id)}`);
      chooseCard(state, offer[0].id);
    }
  }
});

test('첫 판 첫 창은 정해진 2장(빛탄 2단계·꼬리 등불)이고 다시 뽑을 수 없다', () => {
  const state = quietNight({ firstNight: true });
  const offer = openWindow(state);
  assert.deepEqual(offer.map(card => card.id), ['split', 'tailLantern']);
  assert.equal(offer[0].level, 2);
  assert.equal(offer[0].cat, 'weapon');
  assert.equal(offer[1].cat, 'caravan');
  assert.equal(rerollCards(state), false);
  assert.equal(hudSnapshot(state).canReroll, false);
});

test('한 번 카드: 하트 40% 이하면 주먹밥, 등대 불빛 40% 이하면 등대 수리가 자주 끼고, 고를 것이 없으면 한 번 카드로 채운다', () => {
  let rice = 0;
  let repair = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const state = charNight('pio', { seed });
    state.player.hearts = 2;
    state.lighthouse.hp = 10;
    const offer = windowAt(state, 6);
    if (offer.some(card => card.id === 'rice')) rice++;
    if (offer.some(card => card.id === 'repair')) repair++;
    for (const card of offer.filter(c => c.kind === 'instant')) {
      shapeOk(card, 'instant');
      assert.equal(card.cat, 'instant');
      assert.equal(card.level, 1);
    }
  }
  assert.ok(rice >= 12 && rice <= 30, `주먹밥 약 50%: ${rice}/40`);
  assert.ok(repair >= 12 && repair <= 30, `등대 수리 약 50%: ${repair}/40`);
  // 모두 최대면 한 번 카드 3장
  const full = charNight('pio', { seed: 9 });
  for (const item of ITEMS) if (!item.instant && item.chars?.includes('pio') !== false) full.cards.owned[item.id] = item.max;
  const offer = windowAt(full, 9);
  assert.equal(offer.length, 3);
  assert.ok(offer.every(card => card.kind === 'instant'), offer.map(c => c.id).join());
});

test('선물 카드: 계약 모양 + effectCat, 도담의 선물은 등대 포 +1단계(금빛 쌍둥이 포는 3단계)', () => {
  const state = charNight('pio', { seed: 4 });
  state.cards.giftQueue.push({ id: 'cannon', name: '등대 포', line: '등대가 주변 적을 쏨', from: 'dodam', offered: 0 });
  const offer = windowAt(state, 3);
  const gift = offer.find(card => card.kind === 'gift');
  assert.ok(gift, '선물 카드가 낀다');
  shapeOk(gift, 'gift');
  assert.equal(gift.cat, 'gift');
  assert.equal(gift.effectCat, 'lighthouse');
  assert.equal(gift.from, 'dodam');
  assert.equal(gift.level, 1);
  assert.equal(gift.line, ITEM_BY_ID.cannon.levels[0]);
  assert.ok(offer.some(card => card.cat === 'weapon' && card.isNew), '새 무기 자리는 선물이 빼앗지 않는다');
  chooseCard(state, 'gift:cannon');
  assert.equal(state.cards.owned.cannon, 1);
  assert.equal(state.cards.gifts.cannon, true);
  forceGoldWindow(state, { named: ['dodam'], kidsAll: false });
  const twin = state.cards.offer.find(card => card.id === 'gold:cannon');
  assert.ok(twin, '쌍둥이 포 금빛 선물');
  shapeOk(twin, 'goldGift');
  chooseCard(state, 'gold:cannon');
  assert.equal(state.cards.owned.cannon, 3);
});

// ───────── 다시 뽑기 ─────────
test('다시 뽑기: 판마다 2번, 다른 카드로 다시 뽑고 사건 rerolled {left}. 금빛 창에서는 안 된다', () => {
  const state = charNight('pio', { seed: 5 });
  const first = windowAt(state, 6).map(card => card.id);
  assert.equal(hudSnapshot(state).canReroll, true);
  assert.equal(rerollCards(state), true);
  const events = drainEvents(state).filter(event => event.type === 'rerolled');
  assert.equal(events.length, 1);
  assert.equal(events[0].left, 1);
  const second = state.cards.offer.map(card => card.id);
  assert.ok(second.every(id => !first.includes(id)), `${first} → ${second}`);
  for (const card of state.cards.offer) shapeOk(card, 'reroll');
  assert.equal(state.phase, 'cards');
  assert.equal(rerollCards(state), true);
  assert.equal(state.cards.rerolls, 0);
  assert.equal(rerollCards(state), false, '다 쓰면 안 된다');
  assert.equal(hudSnapshot(state).rerolls, 0);
  chooseCard(state, state.cards.offer[0].id);
  assert.equal(runSummary(state).rerollsUsed, 2);
  const gold = charNight('pio', { seed: 6 });
  forceGoldWindow(gold);
  assert.equal(rerollCards(gold), false, '금빛 창은 다시 뽑기 없음');
  assert.equal(gold.cards.rerolls, 2);
});

test('다시 뽑기: 선물 카드는 그 자리에 남고, 레벨 2~4 창은 다시 뽑아도 새 무기가 남는다', () => {
  const state = charNight('dodam', { seed: 8 });
  state.cards.giftQueue.push({ id: 'lullaby', name: '자장가', line: '폭발 뒤 남은 적 잠재움', from: 'rang', offered: 0 });
  const offer = openWindow(state);
  assert.ok(offer.some(card => card.id === 'gift:lullaby'));
  rerollCards(state);
  assert.ok(state.cards.offer.some(card => card.id === 'gift:lullaby'), '선물 유지');
  assert.ok(state.cards.offer.some(card => card.cat === 'weapon' && card.isNew), '새 무기 유지');
  assert.equal(state.cards.giftQueue[0].offered, 1, '다시 뽑기는 선물 노출 횟수를 늘리지 않는다');
});

// ───────── 적용 ─────────
test('두꺼운 외투: 단계마다 최대 하트 +1(그만큼 회복), 2단계까지', () => {
  const state = charNight('pio');
  const before = state.player.maxHearts;
  state.player.hearts = 3;
  forceOffer(state, [{ id: 'coat', kind: 'card', cat: 'gear' }]);
  chooseCard(state, 'coat');
  assert.equal(state.player.maxHearts, before + 1);
  assert.equal(state.player.hearts, 4);
  forceOffer(state, [{ id: 'coat', kind: 'card', cat: 'gear' }]);
  chooseCard(state, 'coat');
  forceOffer(state, [{ id: 'coat', kind: 'card', cat: 'gear' }]);
  chooseCard(state, 'coat');
  assert.equal(state.cards.owned.coat, 2, '최대 2단계');
  assert.equal(state.player.maxHearts, before + 2);
});

test('한 번 카드 효과: 주먹밥 하트 2 · 등대 수리 가득 · 불꽃놀이 화면 상자 안 60 · 빛 주머니 지금 구간의 50%', () => {
  const state = charNight('pio');
  state.player.hearts = 1;
  forceOffer(state, [{ id: 'rice', kind: 'instant', cat: 'instant' }]);
  chooseCard(state, 'rice');
  assert.equal(state.player.hearts, 3);
  state.lighthouse.hp = 4;
  forceOffer(state, [{ id: 'repair', kind: 'instant', cat: 'instant' }]);
  chooseCard(state, 'repair');
  assert.equal(state.lighthouse.hp, state.lighthouse.maxHp);
  const { player } = state;
  const box = ECONOMY.offer.firework;
  const inside = spawnEnemy(state, 'moth', player.x + box.halfW - 10, player.y - box.halfH + 10, { ...FROZEN, hp: 50, maxHp: 50 });
  const tough = spawnEnemy(state, 'moth', player.x - 100, player.y, { ...FROZEN, hp: 100, maxHp: 100 });
  const outside = spawnEnemy(state, 'moth', player.x + box.halfW + 30, player.y, { ...FROZEN, hp: 50, maxHp: 50 });
  drainEvents(state);
  forceOffer(state, [{ id: 'firework', kind: 'instant', cat: 'instant' }]);
  chooseCard(state, 'firework');
  assert.equal(inside.dead, true);
  assert.equal(tough.hp, 100 - box.damage);
  assert.equal(outside.hp, 50);
  const fx = drainEvents(state).find(event => event.type === 'firework');
  assert.equal(fx.hits, 2);
  assert.equal(fx.kills, 1);
  state.level = 3;
  state.light = LIGHT_LEVELS[1];
  forceOffer(state, [{ id: 'pouch', kind: 'instant', cat: 'instant' }]);
  chooseCard(state, 'pouch');
  assert.equal(state.light, LIGHT_LEVELS[1] + Math.ceil((LIGHT_LEVELS[2] - LIGHT_LEVELS[1]) * 0.5));
});

// ───────── 진화 ─────────
test('진화 준비: 최대 단계 무기 + 짝 장비 1단계. 금빛 창 맨 앞에 무기 진화, 고르면 evolved와 사건', () => {
  const state = charNight('pio', { seed: 2 });
  state.cards.owned.firefly = ITEM_BY_ID.firefly.max; // v0.21 최대 5단계
  assert.deepEqual(readyEvolutions(state), []);
  state.cards.owned.bottle = 1;
  assert.deepEqual(readyEvolutions(state).map(item => item.id), ['evo:firefly']);
  assert.equal(hudSnapshot(state).items.weapons.find(item => item.id === 'firefly').evoReady, true);
  forceGoldWindow(state, { named: [], kidsAll: false });
  const offer = state.cards.offer;
  assert.equal(offer[0].id, 'evo:firefly');
  shapeOk(offer[0], 'evolution');
  assert.equal(offer[0].cat, 'evolution');
  assert.deepEqual(offer[0].evo, { weapon: 'firefly', gear: 'bottle', item: 'firefly' });
  assert.ok(!offer.some(card => card.id === 'evo:split'), '별가루 부채는 무기 진화 규칙으로만');
  for (const card of offer) shapeOk(card, 'gold');
  chooseCard(state, 'evo:firefly');
  const evolved = drainEvents(state).find(event => event.type === 'evolved');
  assert.deepEqual({ id: evolved.id, card: evolved.card }, { id: 'firefly', card: 'evo:firefly' });
  assert.equal(state.cards.evolved.firefly, true);
  assert.deepEqual(readyEvolutions(state), []);
  assert.deepEqual(runSummary(state).evolutions.map(item => [item.id, item.via]), [['firefly', 'gold']]);
  assert.equal(hudSnapshot(state).items.weapons.find(item => item.id === 'firefly').evolved, true);
});

test('진화: 빛탄 최대 단계(v0.21 5단계) + 부싯돌이면 별가루 부채(evo:split)가 무기 진화로 나온다. 꼬리 등불 진화는 다올·도담에게도 나온다', () => {
  const pio = charNight('pio', { seed: 3 });
  pio.cards.owned.split = ITEM_BY_ID.split.max;
  pio.cards.owned.flint = 1;
  forceGoldWindow(pio, { named: [], kidsAll: false });
  assert.equal(pio.cards.offer[0].id, 'evo:split');
  assert.equal(pio.cards.offer[0].kind, 'evolve');
  for (const char of ['daol', 'dodam']) {
    const state = charNight(char, { seed: 3 });
    state.cards.owned.tailLantern = 1;
    forceGoldWindow(state, { named: [], kidsAll: false });
    assert.ok(state.cards.offer.some(card => card.id === 'evo:tailLantern'), `${char}: ${state.cards.offer.map(c => c.id)}`);
  }
});

test('진화 준비 순서: 먼저 준비된 진화가 상자에서 먼저 나온다(evoReady 사건)', () => {
  const state = charNight('pio', { seed: 2 });
  state.cards.owned.meteor = ITEM_BY_ID.meteor.max;
  forceOffer(state, [{ id: 'oil', kind: 'card', cat: 'gear' }]);
  chooseCard(state, 'oil'); // 별똥 진화 준비(먼저)
  state.cards.owned.firefly = ITEM_BY_ID.firefly.max;
  forceOffer(state, [{ id: 'bottle', kind: 'card', cat: 'gear' }]);
  chooseCard(state, 'bottle'); // 반딧불 진화 준비(나중)
  const ready = drainEvents(state).filter(event => event.type === 'evoReady').map(event => event.id);
  assert.deepEqual(ready, ['meteor', 'firefly']);
  const rewards = chestRewards(state, false);
  assert.equal(rewards.length, 1);
  assert.equal(rewards[0].id, 'evo:meteor');
});

// ───────── 빛 방울 ─────────
test('빛 방울: 처치마다 그 자리에 MOTE_VALUES, 우두머리(20)·중간 보스(50)는 여러 방울. 연습 무리·흩어진 적·달아난 부엉이는 없다', () => {
  const state = charNight('pio');
  placePlayer(state, 500, 1300);
  const moth = spawnEnemy(state, 'moth', 300, 400, { ...FROZEN });
  damageEnemy(state, moth, 999, 'shot');
  const motes = state.pickups.filter(p => p.kind === 'mote');
  assert.equal(motes.length, 1);
  assert.deepEqual([motes[0].x, motes[0].y, motes[0].value], [300, 400, MOTE_VALUES.moth]);
  const lump = spawnEnemy(state, 'lump', 200, 300, { ...FROZEN });
  damageEnemy(state, lump, 9999, 'shot');
  assert.equal(state.pickups.filter(p => p.kind === 'mote').reduce((sum, p) => sum + p.value, 0), MOTE_VALUES.moth + MOTE_VALUES.lump);
  const elite = spawnEnemy(state, 'moth', 700, 300, { ...FROZEN, elite: true });
  damageEnemy(state, elite, 9999, 'shot');
  const eliteMotes = state.pickups.filter(p => p.kind === 'mote' && Math.hypot(p.x - 700, p.y - 300) < 40);
  assert.ok(eliteMotes.length >= 3, `흩어진 방울 ${eliteMotes.length}`);
  assert.equal(eliteMotes.reduce((sum, p) => sum + p.value, 0), MOTE_VALUES.elite);
  const practice = spawnEnemy(state, 'moth', 100, 100, { ...FROZEN, practice: true });
  const dissolved = spawnEnemy(state, 'moth', 120, 100, { ...FROZEN, dissolved: true });
  const escaped = spawnEnemy(state, 'moth', 140, 100, { ...FROZEN, kind: 'owl', escaped: true });
  const swept = spawnEnemy(state, 'moth', 160, 100, { ...FROZEN });
  const before = state.pickups.length;
  damageEnemy(state, practice, 999, 'loop');
  damageEnemy(state, dissolved, 999, 'shot');
  damageEnemy(state, escaped, 999, 'shot');
  damageEnemy(state, swept, 999, 'dissolve');
  assert.equal(state.pickups.length, before, '보상 없는 처치');
  // 중간 보스(왕밤송이)도 같은 길(dropLoot): 50을 여러 방울로
  const king = spawnEnemy(state, 'moth', 600, 200, { ...FROZEN, kind: 'kingBurr', midboss: true, hp: 30, maxHp: 30 });
  damageEnemy(state, king, 999, 'shot');
  const mid = state.pickups.filter(p => p.kind === 'mote' && Math.hypot(p.x - 600, p.y - 200) < 40);
  assert.equal(mid.reduce((sum, p) => sum + p.value, 0), MOTE_VALUES.midboss);
  assert.equal(mid.length, 10);
});

test('빛 방울: 동시 120개를 넘으면 새 값은 가장 가까운 방울에 더한다', () => {
  const state = charNight('pio');
  placePlayer(state, 500, 1350);
  for (let i = 0; i < ECONOMY.motes.cap; i++) addPickup(state, 'mote', 100 + (i % 20) * 30, 100 + Math.floor(i / 20) * 30, 1);
  const moth = spawnEnemy(state, 'moth', 131, 129, { ...FROZEN });
  damageEnemy(state, moth, 999, 'shot');
  const motes = state.pickups.filter(p => p.kind === 'mote');
  assert.equal(motes.length, ECONOMY.motes.cap);
  const merged = motes.find(p => p.x === 130 && p.y === 130);
  assert.equal(merged.value, 2);
  assert.equal(motes.reduce((sum, p) => sum + p.value, 0), ECONOMY.motes.cap + 1);
});

test('빛 방울 줍기: 반지름 40 안이면 날아와 먹힌다(빛·moteGain). 바람 방울이 반지름을 늘린다', () => {
  const state = charNight('pio');
  const { player } = state;
  addPickup(state, 'mote', player.x + 30, player.y, 1);
  addPickup(state, 'mote', player.x - 70, player.y, 3);
  const light = state.light;
  const events = step(state, 0.4);
  assert.equal(state.light, light + 1);
  assert.equal(state.pickups.filter(p => p.kind === 'mote').length, 1, '70 밖은 남는다');
  const gain = events.filter(event => event.type === 'moteGain');
  assert.equal(gain.length, 1);
  assert.equal(gain[0].amount, 1);
  assert.equal(runSummary(state).motes, 1);
  state.cards.owned.bell = 2; // 반지름 40 × 2 = 80
  step(state, 0.5);
  assert.equal(state.light, light + 4);
  assert.equal(state.pickups.filter(p => p.kind === 'mote').length, 0);
});

test('땅 물건: 자석은 맵의 모든 방울을 약 1.2초 안에 끌어온다. 주먹밥·빛 주머니·폭죽 효과와 pickup 사건', () => {
  const state = charNight('pio');
  const { player } = state;
  placePlayer(state, 500, 1000);
  for (let i = 0; i < 20; i++) addPickup(state, 'mote', 60 + i * 40, 120, 1);
  addPickup(state, 'magnet', player.x + 10, player.y, 0);
  const light = state.light;
  let events = step(state, 1.3);
  assert.equal(state.pickups.filter(p => p.kind === 'mote').length, 0, '자석: 모두 도착');
  assert.equal(state.light, light + 20);
  assert.equal(events.find(event => event.type === 'pickup' && event.kind === 'magnet').value, 20);
  state.player.hearts = 2;
  addPickup(state, 'heal', player.x, player.y + 10, 1);
  addPickup(state, 'pouch', player.x, player.y - 10, 12);
  const moth = spawnEnemy(state, 'moth', player.x + 150, player.y, { ...FROZEN, hp: 40, maxHp: 40 });
  const far = spawnEnemy(state, 'moth', player.x + 260, player.y, { ...FROZEN, hp: 40, maxHp: 40 });
  addPickup(state, 'bomb', player.x - 10, player.y, 0);
  events = step(state, 0.1);
  assert.equal(state.player.hearts, 3);
  assert.equal(state.light, light + 20 + 12);
  assert.equal(moth.dead, true, '폭죽 200 안: 50');
  assert.equal(far.hp, 40);
  assert.deepEqual(events.filter(event => event.type === 'pickup').map(event => event.kind).sort(), ['bomb', 'heal', 'pouch']);
});

test('등대 흡입: 폭발 반경 안 빛 방울은 모두 등대로 빨려 들어가 바로 빛이 된다', () => {
  const state = charNight('pio');
  placePlayer(state, 500, 1350);
  const R = burstRadius(3);
  addPickup(state, 'mote', LH.x + R - 5, LH.y, 2);
  addPickup(state, 'mote', LH.x, LH.y - 50, 3);
  addPickup(state, 'mote', LH.x + R + 40, LH.y, 7);
  const light = state.light;
  burst(state, 3, 1, false);
  const events = drainEvents(state);
  assert.equal(state.light, light + 5);
  assert.equal(state.pickups.filter(p => p.kind === 'mote').length, 1);
  const suck = events.find(event => event.type === 'moteSuck');
  assert.equal(suck.amount, 5);
  assert.equal(suck.points.length, 2);
});

// ───────── 등불 상자 ─────────
function touchChest(state, gold = false) {
  const chest = dropChest(state, state.player.x + 6, state.player.y, gold);
  const events = step(state, STEP);
  assert.equal(state.phase, 'chest', '닿으면 열린다');
  return { chest, events };
}

test('상자 떨어짐: chestDropped 사건과 안내(상자는 판당 1회·길 안내 색, 금빛 상자는 매번·금빛 색)', () => {
  const state = charNight('pio');
  const tips = () => drainEvents(state).filter(event => event.type === 'tip').map(event => event.text);
  dropChest(state, 300, 300, false);
  assert.deepEqual(tips(), ['상자가 떨어졌어!']);
  assert.equal(hudSnapshot(state).hintTone, 'info');
  dropChest(state, 320, 300, false);
  assert.deepEqual(tips(), [], '보통 상자 안내는 판당 1회');
  dropChest(state, 340, 300, true);
  assert.deepEqual(tips(), ['금빛 상자가 떨어졌어!']);
  assert.equal(hudSnapshot(state).hintTone, 'gold');
  dropChest(state, 360, 300, true);
  assert.deepEqual(tips(), ['금빛 상자가 떨어졌어!'], '금빛 상자는 매번');
  assert.equal(state.pickups.filter(p => p.kind === 'chest').length, 2);
  assert.equal(state.pickups.filter(p => p.kind === 'goldChest').length, 2);
});

test('상자: 닿으면 시간이 멈추고(phase chest) 보상이 정해진다. 받기 → 단계 1개 적용, playing', () => {
  const state = charNight('pio', { seed: 4 });
  state.cards.owned.firefly = 2;
  const dropped = [];
  dropChest(state, 100, 100, false);
  dropped.push(...drainEvents(state).filter(event => event.type === 'chestDropped'));
  assert.equal(dropped.length, 1);
  assert.equal(dropped[0].gold, false);
  state.pickups.length = 0;
  const { events } = touchChest(state);
  const opened = events.find(event => event.type === 'chestOpened');
  assert.equal(opened.rewards.length, 1);
  const reward = opened.rewards[0];
  assert.equal(reward.kind, 'level');
  assert.ok(['split', 'firefly'].includes(reward.id), reward.id);
  for (const key of ['id', 'cat', 'kind', 'level', 'name', 'icon', 'line']) assert.ok(key in reward, key);
  assert.deepEqual(hudSnapshot(state).chest.rewards, opened.rewards);
  const t = state.t;
  step(state, 1);
  assert.equal(state.t, t, '상자 창에서는 시간이 멈춘다');
  assert.equal(state.phase, 'chest');
  const before = state.cards.owned[reward.id];
  assert.equal(claimChest(state), true);
  assert.equal(state.cards.owned[reward.id], before + 1);
  assert.equal(state.phase, 'playing');
  assert.equal(state.timeScale, 1);
  assert.equal(state.chest, null);
  assert.ok(drainEvents(state).some(event => event.type === 'chestClaimed'));
  assert.equal(claimChest(state), false);
  assert.equal(runSummary(state).chests, 1);
});

test('상자: 준비된 진화가 있으면 반드시 진화. 금빛 상자는 진화 + 단계 2개, 진화가 없으면 단계 3개', () => {
  const state = charNight('dodam', { seed: 5 });
  state.cards.owned.mine = ITEM_BY_ID.mine.max;
  state.cards.owned.bigEmber = 1;
  state.cards.owned.totem = 1;
  touchChest(state, false);
  assert.deepEqual(state.chest.rewards.map(r => [r.id, r.kind]), [['evo:mine', 'evolution']]);
  claimChest(state);
  const evolved = drainEvents(state).find(event => event.type === 'evolved');
  assert.deepEqual([evolved.id, evolved.card], ['mine', 'evo:mine']);
  assert.equal(state.cards.evolved.mine, true);
  assert.equal(runSummary(state).evolutions[0].via, 'chest');
  state.cards.owned.scarecrow = ITEM_BY_ID.scarecrow.max;
  state.cards.owned.coat = 1;
  touchChest(state, true);
  const gold = state.chest.rewards;
  assert.equal(gold.length, 3);
  assert.equal(gold[0].id, 'evo:scarecrow');
  assert.ok(gold.slice(1).every(r => r.kind === 'level'), JSON.stringify(gold));
  claimChest(state);
  const plain = charNight('dodam', { seed: 6 });
  plain.cards.owned.mine = 1;
  touchChest(plain, true);
  assert.equal(plain.chest.rewards.length, 3);
  assert.ok(plain.chest.rewards.every(r => r.kind === 'level'));
  claimChest(plain);
});

test('상자: 올릴 것이 없으면 주먹밥과 빛 주머니. 금빛 상자의 모자란 단계 자리도 이것으로 채운다', () => {
  const state = charNight('pio', { seed: 7 });
  state.cards.owned.split = ITEM_BY_ID.split.max; // v0.21 최대 5단계
  touchChest(state, false);
  assert.deepEqual(state.chest.rewards.map(r => r.id), ['rice', 'pouch']);
  state.player.hearts = 2;
  const light = state.light;
  claimChest(state);
  assert.equal(state.player.hearts, 4);
  assert.ok(state.light > light);
  const gold = charNight('pio', { seed: 7 });
  gold.cards.owned.split = ITEM_BY_ID.split.max - 1; // 한 단계 남음
  const rewards = chestRewards(gold, true);
  assert.deepEqual(rewards.map(r => [r.id, r.kind]), [['split', 'level'], ['rice', 'instant'], ['pouch', 'instant']]);
});

test('상자: 받은 뒤 밀린 레벨업 창은 바로 열리고, 받기를 안 누르면 8초 뒤 저절로 받는다', () => {
  const state = charNight('pio', { seed: 8 });
  addLight(state, LIGHT_LEVELS[0], 'test');
  touchChest(state, false);
  claimChest(state);
  assert.equal(state.phase, 'cards', '밀린 창');
  chooseCard(state, state.cards.offer[0].id);
  assert.equal(state.phase, 'playing');
  touchChest(state, false);
  const events = step(state, ECONOMY.chest.autoClaim + 0.1);
  const claimed = events.find(event => event.type === 'chestClaimed');
  assert.ok(claimed, '저절로 받기');
  assert.equal(claimed.auto, true);
  assert.equal(state.phase, 'playing');
});

// ───────── 등롱 ─────────
// v0.20(Core-N): 나루도 v0.19 체계로 옮겨 자기 등롱 6개(LANTERNS.ferryPosts)를 갖는다(옛: 과수원에만). 나루 등롱 규칙은 v020-ferry 테스트.
test('등롱: 과수원 6개(나루는 자기 자리 6개). 닿으면 75초 켜지고 물건 하나, 시간이 지나면 꺼지고 다시 밝힐 수 있다', () => {
  const ferry = quietNight({ night: 'ferry', event: null, slot80: 'neoul' });
  assert.deepEqual(ferry.lanterns.map(l => [l.x, l.y]), LANTERNS.ferryPosts.map(p => [p.x, p.y]));
  assert.equal(quietNight({ experiment: 'thread' }).lanterns.length, 0);
  const state = charNight('pio', { seed: 3 });
  assert.equal(state.lanterns.length, LANTERNS.posts.length);
  const lantern = state.lanterns[0];
  placePlayer(state, lantern.x - 10, lantern.y);
  let events = step(state, STEP);
  const lit = events.find(event => event.type === 'lanternLit');
  assert.ok(lit);
  assert.equal(lit.id, lantern.id);
  assert.ok(['heal', 'magnet', 'bomb', 'pouch'].includes(lit.drop));
  assert.equal(lantern.lit, true);
  assert.ok(Math.abs(lantern.litUntil - (state.t + LANTERNS.litTime)) < 0.05);
  const drop = state.pickups.find(p => p.id === lit.dropId);
  assert.ok(drop && drop.kind === lit.drop);
  assert.ok(drop.x > lantern.x, '등롱 너머(피오 반대쪽)에 떨군다');
  placePlayer(state, 500, 1350);
  state.pickups.length = 0;
  // 75초를 다 돌리지 않고 시계만 넘긴다(밤 진행표의 적이 끼지 않게)
  state.t = lantern.litUntil;
  events = step(state, STEP);
  assert.ok(events.some(event => event.type === 'lanternDim' && event.id === lantern.id));
  assert.equal(lantern.lit, false);
  placePlayer(state, lantern.x, lantern.y + 10);
  events = step(state, STEP);
  assert.ok(events.some(event => event.type === 'lanternLit'));
  assert.equal(runSummary(state).lanternsLit, 2);
});

test('등롱: 떨구는 물건은 주먹밥·자석·폭죽·빛 주머니가 고루 나온다', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const state = charNight('pio', { seed });
    const lantern = state.lanterns[seed % state.lanterns.length];
    placePlayer(state, lantern.x, lantern.y);
    const lit = step(state, STEP).find(event => event.type === 'lanternLit');
    kinds.add(lit.drop);
  }
  assert.deepEqual([...kinds].sort(), ['bomb', 'heal', 'magnet', 'pouch']);
});

// ───────── 등대 포 ─────────
function grid(state) {
  state.grid.clear();
  for (const enemy of state.enemies) if (!enemy.dead) state.grid.insert(enemy);
}

test('등대 포: 0단계는 쏘지 않고, 1단계·2단계 간격마다 한 발(ECONOMY.cannon). 빛갉이를 먼저 노린다', () => {
  const state = charNight('pio');
  const near = spawnEnemy(state, 'moth', LH.x + 60, LH.y, { ...FROZEN, hp: 999, maxHp: 999 });
  const gnawer = spawnEnemy(state, 'moth', LH.x - 200, LH.y + 100, { ...FROZEN, kind: 'gnawer', hp: 999, maxHp: 999 });
  grid(state);
  updateCannon(state, STEP);
  assert.equal(state.shots.length, 0);
  state.cards.owned.cannon = 1;
  updateCannon(state, STEP);
  assert.equal(state.shots.length, 1);
  const shot = state.shots[0];
  assert.equal(shot.from, 'cannon');
  assert.equal(shot.damage, ECONOMY.cannon.damage);
  assert.ok(shot.vx < 0, '빛갉이 쪽(왼쪽 아래)으로 쏜다');
  assert.equal(drainEvents(state).find(event => event.type === 'cannon').target, 'gnawer');
  const [i1, i2] = ECONOMY.cannon.interval;
  assert.ok(i1 > i2, '2단계가 더 자주');
  updateCannon(state, i1 - 0.1);
  assert.equal(state.shots.length, 1);
  updateCannon(state, 0.2);
  assert.equal(state.shots.length, 2);
  gnawer.dead = true;
  grid(state);
  state.cards.owned.cannon = 2;
  state.shots.length = 0;
  state.lighthouse.cannonTimer = 0;
  updateCannon(state, STEP);
  assert.equal(state.lighthouse.cannonTimer, i2);
  assert.ok(state.shots[0].vx > 0, '빛갉이가 없으면 가까운 적');
  assert.ok(near);
});

test('등대 포 3단계: 포 2문(쌍둥이 포가 큰 포 twinOffset초 뒤에 쏘고 꼬리물이를 먼저 노린다)', () => {
  const state = charNight('pio');
  spawnEnemy(state, 'moth', LH.x + 60, LH.y, { ...FROZEN, hp: 999, maxHp: 999 });
  spawnEnemy(state, 'moth', LH.x - 150, LH.y, { ...FROZEN, kind: 'biter', hp: 999, maxHp: 999 });
  grid(state);
  state.cards.owned.cannon = 2;
  updateTwinCannon(state, 5);
  assert.equal(state.shots.length, 0, '2단계는 쌍둥이 포 없음');
  state.cards.owned.cannon = 3;
  state.lighthouse.cannonTimer = 0;
  updateCannon(state, STEP);
  updateTwinCannon(state, STEP);
  assert.equal(state.shots.length, 1, '큰 포만');
  updateTwinCannon(state, ECONOMY.cannon.twinOffset);
  assert.equal(state.shots.length, 2);
  const twin = drainEvents(state).filter(event => event.type === 'cannon');
  assert.equal(twin[1].twin, true);
  assert.equal(twin[1].target, 'biter');
});

// ───────── 호루라기 ─────────
test('호루라기: 1단계 150·2단계 250 안의 길 잃은 주민이 걸어와(속도 60) 평소처럼 합류한다', () => {
  const state = charNight('pio');
  const { player } = state;
  const near = makeVillager(state, player.x + 120, player.y, { variant: 0 });
  const far = makeVillager(state, player.x - 200, player.y, { variant: 1 });
  state.lost.push(near, far);
  step(state, 0.5);
  assert.equal(near.x, player.x + 120, '호루라기 없음: 그대로');
  state.cards.owned.whistle = 1;
  step(state, 0.5);
  assert.ok(Math.abs(near.x - (player.x + 120 - 30)) < 1.5, `0.5초에 30: ${near.x - player.x}`);
  assert.equal(far.x, player.x - 200, '150 밖');
  step(state, 2.2);
  assert.equal(state.line.length, 1, '합류');
  state.cards.owned.whistle = 2;
  step(state, 3.5);
  assert.equal(state.line.length, 2, '2단계는 250 안');
});

// ───────── HUD·요약 ─────────
test('가방 HUD: 무기는 그 캐릭터 4개(0단계 포함), 장비·등대·구조대는 가진 것만, 선물은 받은 것', () => {
  for (const char of CHARS) {
    const state = charNight(char);
    state.cards.owned.flint = 2;
    state.cards.owned.sturdy = 1;
    state.cards.gifts.bread = true;
    const items = hudSnapshot(state).items;
    assert.deepEqual(items.weapons.map(item => item.id), ITEMS.filter(item => item.cat === 'weapon' && item.chars.includes(char)).map(item => item.id));
    for (const entry of [...items.weapons, ...items.gear, ...items.lighthouse, ...items.caravan, ...items.gifts]) {
      for (const key of ['id', 'name', 'icon', 'level', 'max', 'line', 'next', 'evolved', 'evoReady', 'evoGear']) assert.ok(key in entry, `${char} ${entry.id} ${key}`);
    }
    const flint = ITEM_BY_ID.flint.levels;
    assert.deepEqual(items.gear.map(item => [item.id, item.level, item.line, item.next]), [['flint', 2, flint[1], flint[2]]]);
    assert.deepEqual(items.lighthouse.map(item => item.id), ['sturdy']);
    assert.deepEqual(items.caravan, []);
    assert.deepEqual(items.gifts.map(item => item.id), ['bread']);
    const empty = items.weapons.find(item => item.level === 0);
    assert.equal(empty.line, null);
    assert.equal(typeof empty.next, 'string');
    assert.equal(typeof empty.evoGear, 'string');
  }
});

test('판 요약: items·evolutions·chests·lanternsLit·motes·rerollsUsed', () => {
  const summary = runSummary(charNight('daol'));
  assert.deepEqual(summary.items, { silk: 1, blaze: 1 });
  assert.deepEqual(summary.evolutions, []);
  for (const key of ['chests', 'lanternsLit', 'motes', 'rerollsUsed']) assert.equal(summary[key], 0, key);
});

// ───────── 봇 ─────────
test('봇 카드: 진화 > 새 무기 > 무기 올리기 > 가진 무기의 진화 짝 장비 > 그 밖. 모르는 카드에도 멈추지 않는다', () => {
  const state = charNight('pio');
  const bot = createBot(STRATEGIES.balanced);
  const card = (id, extra) => ({ id, kind: 'card', cat: ITEM_BY_ID[id]?.cat || 'gear', ...extra });
  state.cards.offer = [card('wideLight'), card('bottle', { evoFor: 'firefly' }), card('boots')];
  assert.equal(bot.pickCard(state), 'bottle');
  state.cards.offer = [card('bottle', { evoFor: 'firefly' }), card('firefly', { weapon: true })];
  assert.equal(bot.pickCard(state), 'firefly');
  state.cards.offer = [card('firefly', { weapon: true }), { id: 'evo:split', kind: 'evolve', cat: 'evolution' }];
  assert.equal(bot.pickCard(state), 'evo:split');
  state.cards.offer = [{ id: 'mystery', kind: 'card', cat: 'gear' }, { id: 'rice', kind: 'instant', cat: 'instant' }];
  assert.equal(bot.pickCard(state), 'mystery');
  state.player.hearts = 1;
  state.cards.offer = [card('firefly', { weapon: true }), { id: 'rice', kind: 'instant', cat: 'instant' }];
  assert.equal(bot.pickCard(state), 'rice', '위급하면 주먹밥');
});

// ───────── 빠른 봇 판(캐릭터마다 2분) ─────────
test('봇 2분: 캐릭터마다 여러 종류 카드로 여러 번 레벨업하고, 강제로 떨군 상자를 받고, 빛 방울로 빛을 모은다', () => {
  const strategy = { pio: 'balanced', daol: 'threadLoop', dodam: 'builder' };
  for (const char of CHARS) {
    const state = startNight({ seed: 21, firstNight: false, experiment: EXP[char] });
    const bot = createBot(STRATEGIES[strategy[char]]);
    const cats = new Set();
    let forced = null;
    let claimed = 0;
    let forcedClaimed = false;
    while (state.phase !== 'ended' && state.phase !== 'fallen' && state.t < 120) {
      // 멈추지 않고 도는지만 본다(균형 아님): 하트·등대 불빛을 채워 판이 끝나지 않게
      state.player.hearts = state.player.maxHearts;
      state.lighthouse.hp = state.lighthouse.maxHp;
      if (state.phase === 'cards') {
        // 봇은 무기를 먼저 고른다(레벨 2~4 창에는 새 무기가 꼭 끼어 있다). 여러 종류 카드가 실제로 적용되는지 보려고
        // 두 번째 고르기부터는 아직 고르지 않은 종류(선물 제외)가 있으면 그것을 고른다(QA v0.19: 문턱이 올라 2분 창이 4~6번뿐이다).
        const fresh = cats.size ? state.cards.offer.find(c => !cats.has(c.cat) && c.cat !== 'gift') : null;
        const id = fresh ? fresh.id : bot.pickCard(state);
        cats.add(state.cards.offer.find(c => c.id === id).cat);
        assert.equal(chooseCard(state, id), true);
      } else if (state.phase === 'chest') {
        assert.equal(claimChest(state), true);
        claimed++;
      }
      if (!forced && state.t > 60 && state.phase === 'playing') {
        forced = dropChest(state, state.player.x, state.player.y, true);
      }
      stepNight(state, STEP, bot.input(state));
      for (const e of drainEvents(state)) if (e.type === 'chestClaimed' && e.id === forced?.id) forcedClaimed = true;
      for (const p of state.pickups) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.value), 'NaN 없음');
    }
    const summary = runSummary(state);
    // 여러 번 레벨업: 3번 이상(Lv4+). 목표 레벨 시각(Lv5 1:30 ±30초)의 느린 끝이 2:00이라 시드 하나로 Lv5를 고정하면 조정마다 흔들린다.
    assert.ok(summary.level >= 4, `${char}: 레벨 ${summary.level}`);
    assert.ok(cats.size >= 2, `${char}: 카드 종류 ${[...cats]}`);
    // 강제로 떨군 금빛 상자를 받았다. 1:30 우두머리(나방 대장)를 잡으면 그 상자도 열린다(봇·조정에 따라 0~1개 더)
    assert.ok(forcedClaimed, `${char}: 떨군 상자를 받음`);
    assert.ok(claimed >= 1, `${char}: 상자 ${claimed}`);
    assert.equal(summary.chests, claimed);
    assert.ok(summary.motes > 0, `${char}: 빛 방울 ${summary.motes}`);
    assert.ok(state.pickups.filter(p => p.kind === 'mote').length <= ECONOMY.motes.cap);
  }
});

test('EVOLUTIONS: 캐릭터마다 4개이고 무기·짝 장비가 실제 아이템이다(데이터 계약)', () => {
  for (const char of CHARS) {
    const list = EVOLUTIONS.filter(item => item.char === char);
    assert.equal(list.length, 4);
    for (const item of list) {
      assert.equal(ITEM_BY_ID[item.weapon].cat, 'weapon');
      assert.equal(ITEM_BY_ID[item.gear].cat, 'gear');
    }
  }
});
