// v0.28 판마다 주워 쓰는 무기(core/kit.js 목록 · kitDraft.js 뽑기 · lighthouse.js 창). 오너 테스트 #8
// "무기가 거의 고정 세 개", "중간부터는 업그레이드할 게 없어서 즉시템만 나온다" → 큰 목록에서 판마다 다르게, 고를 것이 바닥나지 않게.
// 규칙만 본다. 봇 판은 완주 · 결정성의 증거일 뿐 재미의 증거가 아니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, chooseCard, claimChest, rerollCards, hudSnapshot, runSummary, forceGoldWindow, STEP } from '../../src/core/sim.js';
import { KIT_ELEMENTS, KIT_ELEMENT_MAX, KIT_ELEMENT_SLOTS, KIT_GEAR_SLOTS, KIT_LEGENDS, KIT_SALE, KIT_SLOT_FROM, KIT_VILLAGE_SLOTS, KIT_WEAPONS, KIT_WEAPON_MAX, KIT_WEAPON_SLOTS, draftWeaponCount, kitOpenIds, kitSlots, ownedElements } from '../../src/core/kit.js';
import { kitAura, kitCard, kitChest, kitLevelOf, kitLevelUp, kitMaxOf, kitWindow } from '../../src/core/kitDraft.js';
import { gearCount, isVillageItem, villageCount, ITEMS, ITEM_BY_ID } from '../../src/core/items.js';
import { uiKitCharWeapons, uiKitItemInfo } from '../../src/ui/kitBag.js';
import { dropChest } from '../../src/core/loot.js';
import { spawnElite } from '../../src/core/enemies.js';
import { damageEnemy } from '../../src/core/damage.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { quietNight, placePlayer } from './helpers12.js';

const EXP = { pio: null, daol: 'weaver', dodam: 'builder' };
const CHARS = Object.keys(EXP);
const OPEN = { x: 700, y: 1250 };
// 카드의 종류: 무기 · 속성 · 장비 · 마을 · 보급
const KD_GROUP = card => (card.cat === 'lighthouse' || card.cat === 'caravan' ? 'village' : card.cat);
const oneEach = (offer, where) => assert.equal(new Set(offer.map(KD_GROUP)).size, offer.length, `${where}: 세 장의 종류가 모두 다르다 (${offer.map(card => `${KD_GROUP(card)}:${card.id}`)})`);

// 진행자를 멈춘 밤. start: 첫 무기 창을 열지 않는다
function quiet(char = 'pio', { start = false, ...options } = {}) {
  const state = quietNight({ seed: 7, experiment: EXP[char], draft: { open: null }, ...options });
  state.director.openingDone = 99;
  state.draft.start = start;
  state.player.fireCd = 1e9;
  state.player.inv = 1e9;
  state.lighthouse.hp = state.lighthouse.maxHp;
  placePlayer(state, OPEN.x, OPEN.y);
  drainEvents(state);
  return state;
}
function step(state, seconds, input = { x: 0, y: 0 }) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP) && state.phase !== 'ended'; i++) {
    stepNight(state, STEP, input);
    events.push(...drainEvents(state));
  }
  return events;
}
function untilWindow(state, seconds = 4) {
  for (let i = 0; i < seconds / STEP && state.phase !== 'cards'; i++) stepNight(state, STEP, { x: 0, y: 0 });
  assert.equal(state.phase, 'cards', '창이 열린다');
  return state.cards.offer;
}

test('목록: 무기 37(모두 한 캐릭터의 것이다: 피오 12 · 다올 13 · 도담 12) · 속성 6', () => {
  assert.equal(KIT_WEAPONS.length, 37);
  for (const def of KIT_WEAPONS) assert.ok(def.chars && def.chars.length === 1, `${def.id}: 일반 무기는 없다(오너 테스트 #15)`);
  assert.deepEqual(CHARS.map(char => KIT_WEAPONS.filter(def => def.chars.includes(char)).length), [12, 13, 12]);
  assert.deepEqual(CHARS.map(char => KIT_WEAPONS.filter(def => def.signature === char).map(def => def.id)), [['split'], ['silk', 'blaze'], ['turret']], '기본 무기');
  assert.deepEqual(KIT_ELEMENTS.map(el => el.id), ['thunder', 'flame', 'frost', 'venom', 'gust', 'blast']);
  assert.equal(new Set(KIT_WEAPONS.map(item => item.name)).size, 37, '이름이 겹치지 않는다');
  for (const def of KIT_WEAPONS) {
    assert.equal(def.max, KIT_WEAPON_MAX, def.id);
    for (const stat of def.stats) assert.ok(stat.values.length >= KIT_WEAPON_MAX, `${def.id} ${stat.label}`);
  }
});

test('v0.36 무기는 엽전으로 산다: 값이 붙은 무기만 잠겨 있고, 캐릭터마다 처음부터 쓸 수 있는 무기가 충분하다(오너 테스트 #13 "무기언락자체도 돈으로")', () => {
  const free = kitOpenIds([]);
  assert.deepEqual(free, KIT_WEAPONS.filter(def => !def.signature && !def.price).map(def => def.id), '처음 저장: 값이 붙은 무기만 잠긴다');
  assert.ok(KIT_SALE.every(id => !free.includes(id)));
  assert.deepEqual(kitOpenIds(['hoop']).filter(id => !free.includes(id)), ['hoop'], '산 것만 열린다');
  assert.equal(kitOpenIds(KIT_SALE).length, KIT_WEAPONS.filter(def => !def.signature).length, '다 사면 기본 무기를 뺀 모두');
  const prices = KIT_SALE.map(id => KIT_WEAPONS.find(def => def.id === id).price);
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b), '싼 것부터');
  assert.ok(prices[0] <= 300 && prices.at(-1) >= 2000, '첫 무기는 몇 판이면 사고, 마지막 무기는 비싸다');
  for (const char of CHARS) {
    const mine = KIT_WEAPONS.filter(def => !def.signature && def.chars.includes(char));
    assert.ok(mine.filter(def => !def.price).length >= 5, `${char}: 처음부터 쓰는 무기 다섯 이상(기본 무기 말고)`);
    assert.ok(mine.filter(def => def.price).length >= 3, `${char}: 살 무기 셋 이상`);
  }
});

test('첫 창: 새 무기 하나 · 속성 하나 · 장비 하나. 지난 판 첫 창에 나온 것은 뒤로 밀려 판마다 다르게 시작한다(오너 테스트 #15 "카드세개에 어떤 종류던 한종류씩")', () => {
  for (const char of CHARS) {
    const state = quiet(char, { start: true });
    const offer = untilWindow(state);
    assert.equal(state.cards.offerKit, 'start', char);
    assert.deepEqual(offer.map(KD_GROUP).sort(), ['element', 'gear', 'weapon'], char);
    const weapon = offer.find(card => card.cat === 'weapon');
    assert.ok(weapon.isNew && KIT_WEAPONS.find(item => item.id === weapon.id).chars.includes(char), `${char}: ${weapon.id}`);
    chooseCard(state, weapon.id);
    assert.equal(state.cards.owned[weapon.id], 1);
    assert.deepEqual(state.draft.startOffer, offer.map(card => card.id));
    const next = quiet(char, { start: true, draft: { open: null, avoid: state.draft.startOffer } });
    assert.ok(untilWindow(next).every(card => !state.draft.startOffer.includes(card.id)), '지난 판 셋은 안 나온다');
  }
});

test('열린 무기만 나온다(draft.open) · 다른 캐릭터의 무기는 나오지 않는다', () => {
  const open = kitOpenIds([]);
  for (const char of CHARS) {
    const state = quiet(char, { draft: { open } });
    for (let i = 0; i < 40; i++) {
      for (const card of kitWindow(state)) {
        if (card.cat !== 'weapon') continue;
        const def = KIT_WEAPONS.find(item => item.id === card.id);
        assert.ok(def.signature === char || (open.includes(card.id) && def.chars.includes(char)), `${char}: ${card.id}`);
      }
    }
  }
});

test('레벨업 창: 세 장은 늘 서로 다른 종류다. 무기가 꼭 한 장, 속성이 덜 찼으면 꼭 한 장이다', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const state = quiet(CHARS[seed % 3], { seed });
    for (let n = 1; n <= 24; n++) {
      const offer = kitWindow(state);
      const where = `씨앗 ${seed} ${n}번째 창`;
      assert.equal(offer.length, 3, where);
      oneEach(offer, where);
      assert.equal(offer.filter(card => card.cat === 'weapon').length, 1, `${where}: 무기 한 장`);
      if (n <= 6) assert.equal(offer.filter(card => card.cat === 'element').length, 1, `${where}: 속성 한 장`);
      kitLevelUp(state, offer[(seed + n) % 3].id);
    }
  }
});

test('무기 칸은 둘에서 시작해 보스를 쓰러뜨릴 때마다 하나씩 열린다: 첫 보스 전에 다 모을 수 없다(오너 테스트 #15 "거의 첫보스전에 다모아서")', () => {
  for (const char of CHARS) {
    const state = quiet(char, { seed: 3 });
    for (const act of [1, 2, 3, 4]) {
      state.act = act;
      const room = Math.min(KIT_WEAPON_SLOTS, KIT_SLOT_FROM + act - 1);
      assert.equal(kitSlots(state), room, `${act}막`);
      assert.equal(hudSnapshot(state).items.slots.open, room, '가방이 읽는 열린 칸');
      for (let n = 0; n < 60; n++) for (const card of kitWindow(state)) if (card.cat === 'weapon' && card.isNew) kitLevelUp(state, card.id);
      assert.equal(draftWeaponCount(state, char), room, `${char} ${act}막: 새 무기 ${room}개까지`);
    }
  }
});

test('새 무기는 기다려야 한다: 칸이 비어 있어도 무기 카드의 셋에 하나쯤만 새 무기다', () => {
  let fresh = 0;
  let all = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const state = quiet(CHARS[seed % 3], { seed });
    state.cards.owned[KIT_WEAPONS.find(def => def.chars.includes(CHARS[seed % 3]) && !def.signature).id] = 2;
    state.draft.windows = 6;
    const card = kitWindow(state).find(item => item.cat === 'weapon');
    all++;
    if (card.isNew) fresh++;
  }
  assert.ok(fresh / all > 0.22 && fresh / all < 0.5, `새 무기 몫 ${(fresh / all).toFixed(2)}`);
});

test('고를 것이 바닥나지 않는다: 한 판에 여는 창보다 많은 45번을 골라도 세 장 모두 오르는 카드이고, 한 번 쓰는 카드는 모자랄 때만 나온다(오너 테스트 #8 "즉시템만 나온다")', () => {
  for (const char of CHARS) {
    for (let seed = 1; seed <= 4; seed++) {
      const state = quiet(char, { seed });
      for (let n = 1; n <= 45; n++) {
        state.act = n < 14 ? 1 : n < 28 ? 2 : 3;
        const offer = kitWindow(state);
        assert.equal(offer.length, 3, `${char} ${seed} ${n}번째`);
        assert.ok(offer.every(card => card.cat !== 'instant'), `${char} ${seed} ${n}번째: ${offer.map(card => card.id)}`);
        assert.ok(offer.every(card => card.line), `${char} ${seed} ${n}번째: 무엇이 좋아지는지 한 줄 (${offer.map(card => `${card.id}:${card.line}`)})`);
        kitLevelUp(state, offer[state.rng.int(0, 2)].id);
        // 무기 5단계 + 속성 3단계가 되면 등대에서 합친다(여기서는 바로)
        const weapon = KIT_WEAPONS.find(def => (state.cards.owned[def.id] || 0) >= KIT_WEAPON_MAX && !state.draft.fused[def.id]);
        const el = ownedElements(state).find(item => item.level >= KIT_ELEMENT_MAX);
        if (weapon && el) {
          state.draft.fused[weapon.id] = { el: el.id, t: 0, plus: 0 };
          state.cards.owned[el.id] = 0;
        }
      }
      assert.ok(draftWeaponCount(state, char) <= KIT_WEAPON_SLOTS && ownedElements(state).length <= KIT_ELEMENT_SLOTS, `${char}: 무기 네 칸 · 속성 두 칸`);
      // 칸을 넘겨 들어온 것은 앞의 것을 모두 키운 뒤에만
      for (const [count, slots, test] of [[gearCount(state), KIT_GEAR_SLOTS, item => item.cat === 'gear'], [villageCount(state), KIT_VILLAGE_SLOTS, isVillageItem]]) {
        const rising = ITEMS.filter(item => test(item) && kitLevelOf(state, item.id) > 0 && kitLevelOf(state, item.id) < kitMaxOf(state, item.id));
        assert.ok(count <= slots || rising.length <= 1, `${char}: 칸 ${slots} · 가진 것 ${count} · 덜 키운 것 ${rising.length}`);
      }
    }
  }
});

test('하트나 등대가 모자랄 때만 주먹밥 · 등대 수리가 나온다', () => {
  const state = quiet();
  const seen = () => { const ids = new Set(); for (let i = 0; i < 40; i++) for (const card of kitWindow(state)) if (card.cat === 'instant') ids.add(card.id); return [...ids].sort(); };
  assert.deepEqual(seen(), []);
  state.player.hearts = 1;
  assert.deepEqual(seen(), ['rice']);
  state.player.hearts = state.player.maxHearts;
  state.lighthouse.hp = 1;
  assert.deepEqual(seen(), ['repair']);
});

test('다시 뽑기: 방금 본 셋은 다시 나오지 않는다', () => {
  const state = quiet();
  state.cards.pendingLevels = 1;
  const before = untilWindow(state).map(card => card.id);
  assert.equal(state.cards.offerKit, 'level');
  rerollCards(state);
  const after = state.cards.offer.map(card => card.id);
  assert.equal(after.length, 3);
  assert.ok(after.every(id => !before.includes(id)), `${before} → ${after}`);
});

test('황금 카드: 두 단계씩 오르고, 밀려 있던 레벨업 창 하나를 대신한다', () => {
  const state = quiet();
  state.cards.owned.snipe = 1;
  state.cards.owned.split = 5; // 처음부터 가진 탄환은 다 키운 것으로 둔다: 가진 무기 칸에 저격만 남는다
  state.cards.pendingLevels = 2;
  forceGoldWindow(state);
  const offer = untilWindow(state);
  assert.equal(state.cards.offerGold, true);
  const card = offer.find(item => item.kind === 'card' && item.id === 'snipe');
  assert.ok(card, offer.map(item => item.id).join(','));
  assert.deepEqual([card.was, card.level], [1, 3]);
  chooseCard(state, 'snipe');
  assert.equal(state.cards.owned.snipe, 3);
  assert.equal(state.cards.pendingLevels, 1, '레벨업 창 둘 가운데 하나를 쓴다');
});

test('상자: 보통 상자는 창 없이 바로 하나 오른다(chestGain), 황금 상자는 창에서 셋을 준다', () => {
  const state = quiet();
  state.cards.owned.snipe = 2;
  dropChest(state, state.player.x, state.player.y, false);
  const events = step(state, 0.6);
  const gain = events.find(e => e.type === 'chestGain');
  assert.ok(gain, '사건 chestGain');
  assert.equal(state.phase, 'playing', '창을 열지 않는다');
  assert.equal(events.filter(e => e.type === 'chestOpened').length, 0);
  assert.ok(gain.reward.level > gain.reward.was);
  assert.equal(kitLevelOf(state, gain.reward.id), gain.reward.level, '그 자리에서 올랐다');
  dropChest(state, state.player.x, state.player.y, true);
  step(state, 0.6);
  assert.equal(state.phase, 'chest');
  assert.equal(state.chest.rewards.length, 3);
  claimChest(state);
  assert.equal(state.phase, 'playing');
});

test('대장은 속성 하나를 품고 나오고, 쓰러뜨리면 그 속성이 든 상자를 떨군다', () => {
  const state = quiet();
  const aura = kitAura(state);
  assert.ok(KIT_ELEMENTS.some(def => def.id === aura));
  const elite = spawnElite(state, 'moth', 430, 500, aura);
  assert.equal(elite.aura, aura, '그림이 읽는 몸 색');
  elite.x = state.player.x + 30;
  elite.y = state.player.y;
  damageEnemy(state, elite, 1e9, 'shot');
  const events = step(state, 1.2);
  assert.equal(events.find(e => e.type === 'chestDropped')?.el, aura, '떨어진 상자에 그 속성 표시');
  placePlayer(state, elite.x, elite.y);
  const gain = [...events, ...step(state, 1)].find(e => e.type === 'chestGain');
  assert.equal(gain?.reward.id, aura, '열면 그 속성부터');
  assert.equal(state.cards.owned[aura], 1);
});

test('상자 보상: 속성이 다 찼으면 가진 것의 다음 단계를 주고, 없는 것을 새로 주지 않는다', () => {
  const state = quiet();
  Object.assign(state.cards.owned, { snipe: 2, flame: 3, frost: 1 });
  for (let i = 0; i < 20; i++) {
    const [reward] = kitChest(state, false, 'flame');
    assert.ok((state.cards.owned[reward.id] || 0) > 0, `${reward.id}`);
    assert.notEqual(reward.id, 'flame', '3단계 속성은 더 오르지 않는다');
  }
});

test('HUD · 요약: 가방(kit) · 진화 짝 · 첫 창에 나온 무기 · 진화 목록', () => {
  const state = quiet();
  Object.assign(state.cards.owned, { snipe: 5, flame: 3, grenade: 2 });
  const { items } = hudSnapshot(state);
  assert.equal(items.kit, true);
  assert.deepEqual(items.weapons.map(item => item.id).sort(), ['grenade', 'snipe', 'split'].sort());
  assert.equal(items.weapons[0].signature, true, '기본 무기가 맨 앞');
  assert.deepEqual(items.fuse, [{ weapon: 'snipe', el: 'flame' }]);
  assert.deepEqual([items.slots.weapon, items.slots.element, items.slots.used], [4, 2, 2]);
  state.draft.startOffer = ['snipe', 'grenade', 'gatling'];
  const summary = runSummary(state);
  assert.deepEqual([summary.items.snipe, summary.items.flame], [5, 3]);
  assert.deepEqual([summary.fusions, summary.startOffer], [[], ['snipe', 'grenade', 'gatling']]);
});

test('draft가 없는 판은 예전 규칙 그대로(가방 · 창 · 요약에 새 칸이 없다)', () => {
  const state = quietNight({ seed: 5 });
  assert.equal(state.draft, null);
  assert.equal(hudSnapshot(state).items.kit, undefined);
  assert.equal(state.tools && Object.keys(state.tools).length ? 'on' : 'off', 'off');
});

test('같은 씨앗 · 같은 고르기면 판이 똑같다(세 캐릭터, 100초)', () => {
  const play = char => {
    const state = startNight({ seed: 88, firstNight: false, experiment: EXP[char], draft: { open: null }, embers: { open: null } });
    const bot = createBot(STRATEGIES[{ pio: 'balanced', daol: 'threadLoop', dodam: 'builder' }[char]]);
    while (state.t < 100 && state.phase !== 'ended') {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      else if (state.phase === 'chest') claimChest(state);
      stepNight(state, STEP, bot.input(state));
      drainEvents(state);
    }
    return JSON.stringify([state.t, state.player.x, state.player.y, state.stats.kills, state.cards.owned, state.draft.fusions, state.stats.byWeapon, state.enemies.length]);
  };
  for (const char of CHARS) assert.equal(play(char), play(char), char);
});

test('첫 창이 열린 채 서 있어도 따라온 주민은 주인공 뒤에 줄을 선다(한자리에 겹치지 않는다)', () => {
  for (const char of CHARS) {
    const state = startNight({ seed: 12, firstNight: false, experiment: EXP[char], draft: { open: null } });
    untilWindow(state);
    for (let i = 0; i < 3 / STEP; i++) stepNight(state, STEP, { x: 0, y: 0 });
    assert.equal(state.phase, 'cards');
    const spots = [state.player, ...state.line];
    assert.ok(state.line.length >= 2, `${char} 줄 ${state.line.length}`);
    for (let i = 1; i < spots.length; i++) {
      const gap = Math.hypot(spots[i].x - spots[i - 1].x, spots[i].y - spots[i - 1].y);
      assert.ok(gap > 12, `${char} ${i}번째 주민이 앞사람과 ${gap.toFixed(1)}만큼만 떨어져 있다`);
    }
  }
});

test('전설도 다른 무기처럼 하는 일이 적힌다(처음 나온 카드 · 가방 · 캐릭터 정보), 가방에서 같은 말을 두 번 하지 않는다', () => {
  for (const [char, id] of Object.entries(KIT_LEGENDS)) {
    const state = quietNight({ seed: 5, experiment: EXP[char], draft: { open: null } });
    const { desc, levels } = ITEM_BY_ID[id];
    assert.ok(desc && desc.length <= 44, `${id} ${desc}`);
    assert.equal(kitCard(state, id).line, desc, `${id} 처음 나온 카드`);
    state.cards.owned[id] = 1;
    assert.equal(kitCard(state, id).line, levels[1], `${id} 2단계 카드는 달라지는 것`);
    const item = hudSnapshot(state).items.weapons.find(entry => entry.id === id);
    assert.deepEqual([item.desc, item.line, item.next], [desc, levels[0], levels[1]]);
    assert.equal(uiKitItemInfo(item).split(desc).length, 2, `${id} 가방에 한 번`);
    assert.ok(uiKitCharWeapons([{ id, state: 'open', legend: true, star: 0, group: 'legend' }]).includes(desc), `${id} 캐릭터 정보`);
    assert.ok(!uiKitCharWeapons([{ id, state: 'unknown', legend: true, star: 0, group: 'legend' }]).includes(desc), `${id} 못 찾았으면 숨긴다`);
  }
});
