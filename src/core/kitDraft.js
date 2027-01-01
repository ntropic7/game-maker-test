// v0.28 카드 뽑기(레벨업 창 · 첫 창 · 금빛 창 · 상자)와 단계 올리기, 가방. draft가 켜진 판만 쓴다(목록 · 무게 kit.js, 창 열기 · 고르기 lighthouse.js).
// v0.39 오너 테스트 #15 "카드세개에 어떤 종류던 한종류씩 세종류만 보여주도록. 무기선택지가 한번에두개나오면 원하는거 수집도 쉽고."
// 규칙: ① 한 창의 세 장은 종류가 모두 다르다(무기 · 속성 · 장비 · 마을 · 보급, KD_KIND). 첫 창도 같다 ② 무기 카드는 창마다 꼭 한 장이다: 새 무기 아니면 가진 무기의 다음 단계
// ③ 무기 칸은 보스를 쓰러뜨릴 때마다 하나씩 열린다(kit.kitSlots) ④ 키우던 무기 · 속성이 두 창 넘게 안 나오면 다음 창에 꼭 나온다
// ⑤ 한 번 쓰는 카드(주먹밥 등)는 하트 · 등대가 모자랄 때만, 장비 · 마을 자리를 대신한다
// 카드 모양은 lighthouse.js 계약을 따르고 { kit: true, el(속성 id), was(지금 단계), plus(진화한 뒤 단계), fuse(이 카드로 진화 준비가 된다) }를 더한다.
import { ECONOMY, GOLD_CARDS, NAMED } from './config.js';
import {
  KIT_ELEMENTS, KIT_ELEMENT_MAX, KIT_ELEMENT_SLOTS, KIT_GEAR_SLOTS, KIT_OFFER, KIT_TOP, KIT_VILLAGE_SLOTS, KIT_WEAPONS, KIT_WEAPON_MAX, KIT_WEAPON_SLOTS, FUSE_SPEC, EVO_AWAKE, KIT_AWAKE, kitSlots,
  KIT_EVOLVED, draftWeaponCount, evoLeft, fuseGain, fusedEl, fusedName, fusePlus, isAwake, isElement, kitDef, kitFor, kitInto, kitLine, kitName, kitNow, kitOpen, ownedElements,
} from './kit.js';
import { ITEMS, ITEM_BY_ID, forgeStar, gearCount, isVillageItem, itemChar, itemFor, itemLine, legendOpen, villageCount } from './items.js';
import { fusePairs } from './fuse.js';

const kdOwned = state => state.cards.owned;

// 지금 단계와 끝 단계(진화한 무기는 끝이 없다)
export function kitLevelOf(state, id) {
  const level = kdOwned(state)[id] || 0;
  if (fusedEl(state, id)) return KIT_WEAPON_MAX + fusePlus(state, id);
  if (KIT_TOP[id]) return level + (state.cards.evolved[id] ? 1 : 0);
  return level;
}
export function kitMaxOf(state, id) {
  const def = kitDef(id);
  if (def) return fusedEl(state, id) ? Infinity : def.max;
  return ITEM_BY_ID[id].max + (KIT_TOP[id] ? 1 : 0);
}

// 단계 올리기(카드 · 금빛 · 상자가 모두 이 길로). 올린 뒤 단계를 돌려준다
export function kitLevelUp(state, id, by = 1) {
  const owned = kdOwned(state);
  for (let i = 0; i < by; i++) {
    if (kitLevelOf(state, id) >= kitMaxOf(state, id)) break;
    if (fusedEl(state, id)) {
      state.draft.fused[id].plus += 1;
      if (fusePlus(state, id) === KIT_AWAKE.at) state.draft.waking.push(id);
    }
    else if (!kitDef(id) && (owned[id] || 0) >= ITEM_BY_ID[id].max) state.cards.evolved[id] = true;
    else owned[id] = (owned[id] || 0) + 1;
    if (id === 'coat') {
      state.player.maxHearts += 1;
      state.player.hearts = Math.min(state.player.maxHearts, state.player.hearts + 1);
    }
  }
  return kitLevelOf(state, id);
}

// 이 단계에서 각성하나(진화한 무기는 KIT_WEAPON_MAX 위로 센다)
const kdWakes = (was, level) => was < KIT_WEAPON_MAX + KIT_AWAKE.at && level >= KIT_WEAPON_MAX + KIT_AWAKE.at;
// 카드 한 줄
function kdLine(state, id, was, level) {
  if (fusedEl(state, id)) return kdWakes(was, level) ? EVO_AWAKE[id].what : `공격력 +${Math.round(FUSE_SPEC.perLevel * 100 * (level - was))}%`;
  const def = kitDef(id);
  if (def) return kitLine(def, level, was);
  if (KIT_TOP[id] && level > ITEM_BY_ID[id].max) return KIT_TOP[id];
  if (was < 1 && ITEM_BY_ID[id].legend) return ITEM_BY_ID[id].desc; // 전설도 처음 나온 카드에는 하는 일을 적는다("빛줄기 2개"만으로는 모른다)
  return itemLine(ITEM_BY_ID[id], level, itemChar(state));
}

const KD_CARD = Object.freeze({ kind: 'card', level: 1, max: 1, isNew: false, now: null, from: null, evoFor: null, evo: null, gold: false, desc: null, detail: null, nowDetail: null, kit: true });
export function kitCard(state, id, gain = 1, extra = {}) {
  const def = kitDef(id);
  const item = def || ITEM_BY_ID[id];
  const was = kitLevelOf(state, id);
  const max = kitMaxOf(state, id);
  const level = Math.min(max, was + gain);
  const el = isElement(id) ? id : fusedEl(state, id);
  const card = { ...KD_CARD, id, cat: item.cat, name: def ? kitName(state, id) : item.name, icon: item.icon, level, was, max: max === Infinity ? KIT_WEAPON_MAX : max, isNew: was === 0, line: kdLine(state, id, was, level), ...extra };
  if (item.cat === 'weapon') card.weapon = true;
  if (item.legend) card.legend = true;
  if (el) card.el = el;
  if (max === Infinity) {
    card.plus = level - KIT_WEAPON_MAX;
    if (kdWakes(was, level)) card.awake = true; // 이 카드를 고르면 각성한다
  }
  if (kdMakesReady(state, id, level)) card.fuse = true;
  // into = 진화하면 되는 것. 속성 카드는 그 속성으로 바로 진화할 무기가 있을 때만
  const waiting = isElement(id) ? card.fuse && KIT_WEAPONS.find(weapon => (kdOwned(state)[weapon.id] || 0) >= KIT_WEAPON_MAX && !fusedEl(state, weapon.id)) : null;
  if (item.cat === 'weapon' && def) card.into = kitInto(state, id);
  else if (waiting) card.into = { ...kitInto(state, waiting.id), el: id };
  return card;
}
// 이 카드를 고르면 새로 진화할 수 있게 되나
function kdMakesReady(state, id, level) {
  if (!evoLeft(state)) return false;
  const owned = kdOwned(state);
  if (isElement(id)) return level >= KIT_ELEMENT_MAX && KIT_WEAPONS.some(item => (owned[item.id] || 0) >= KIT_WEAPON_MAX && !fusedEl(state, item.id));
  const def = kitDef(id);
  return Boolean(def) && !fusedEl(state, id) && level >= KIT_WEAPON_MAX && KIT_ELEMENTS.some(item => (owned[item.id] || 0) >= KIT_ELEMENT_MAX);
}

// 후보 [{ id, group, weight }]. taken = 이미 뽑은 id
function kdPool(state, exclude = null) {
  const owned = kdOwned(state);
  const char = itemChar(state);
  const w = KIT_OFFER.weights;
  const out = [];
  const add = (id, group, scale = 1) => {
    if (!(exclude && exclude.has(id))) out.push({ id, group, weight: w[group] * scale });
  };
  const slots = kitSlots(state) - draftWeaponCount(state, char) - kdLegends(state, char);
  for (const def of KIT_WEAPONS) {
    if (!kitFor(def, char)) continue;
    const level = owned[def.id] || 0;
    if (!level) {
      // 대장간에서 벼린 무기가 더 잘 나온다
      if (slots > 0 && kitOpen(state, def.id)) add(def.id, 'newWeapon', 1 + KIT_OFFER.starPull * forgeStar(state, def.id));
    } else if (fusedEl(state, def.id)) add(def.id, 'fused', isAwake(state, def.id) ? 1 / (1 + 0.12 * fusePlus(state, def.id)) : 1.5); // 각성을 앞둔 것이 먼저
    else if (level < def.max) add(def.id, 'ownWeapon', level >= 3 ? 1.3 : 1); // 거의 다 키운 것이 조금 더 나온다
  }
  for (const item of ITEMS) {
    if (!item.legend || !itemFor(item, char)) continue;
    const level = owned[item.id] || 0;
    if (level ? level < item.max : slots > 0 && legendOpen(state, item.id)) add(item.id, level ? 'ownWeapon' : 'newWeapon', level ? 1 : 0.5);
  }
  const elements = ownedElements(state);
  const evos = evoLeft(state);
  const waiting = evos > 0 && KIT_WEAPONS.some(def => (owned[def.id] || 0) >= KIT_WEAPON_MAX && !fusedEl(state, def.id)); // 속성만 기다리는 무기가 있다
  for (const def of KIT_ELEMENTS) {
    const level = owned[def.id] || 0;
    if (!level) {
      // 속성은 진화에 쓸 만큼만 나온다. 진화를 다 쓰면 새 속성은 나오지 않는다
      if (elements.length < Math.min(KIT_ELEMENT_SLOTS, evos)) add(def.id, 'newElement', (waiting && !elements.length ? 2 : 1) * (elements.length ? 0.5 : 1));
    } else if (level < def.max) add(def.id, 'ownElement', waiting ? 1.5 : evos ? 1 : 0.4);
  }
  // 칸이 다 찼어도 가진 것을 모두 키웠으면 하나가 더 들어간다: 세 장의 종류가 늘 달라야 해서 이 두 종류가 먼저 바닥나면 한 번 쓰는 카드만 남는다(오너 테스트 #8)
  const rest = test => ITEMS.some(item => test(item) && kitLevelOf(state, item.id) > 0 && kitLevelOf(state, item.id) < kitMaxOf(state, item.id));
  const gearFull = gearCount(state) >= KIT_GEAR_SLOTS && rest(item => item.cat === 'gear');
  const villageFull = villageCount(state) >= KIT_VILLAGE_SLOTS && rest(isVillageItem);
  for (const item of ITEMS) {
    if (item.cat !== 'gear' && !isVillageItem(item)) continue;
    const level = kitLevelOf(state, item.id);
    if (level >= kitMaxOf(state, item.id)) continue;
    if (item.cat === 'gear') {
      if (level || !gearFull) add(item.id, level ? 'ownGear' : 'newGear');
    } else if (level || !villageFull) add(item.id, level ? 'ownVillage' : 'newVillage');
  }
  return out;
}
// 전설도 무기 칸 하나를 쓴다(시험 칸은 빼고)
function kdLegends(state, char) {
  const owned = kdOwned(state);
  return ITEMS.filter(item => item.legend && itemFor(item, char) && (owned[item.id] || 0) > 0 && state.trial?.weapon !== item.id).length;
}

// 무게 뽑기: 뽑은 것은 pool에서 뺀다. groups가 있으면 그 묶음에서만. 없으면 null
function kdDraw(state, pool, groups = null) {
  let total = 0;
  for (const entry of pool) if (!groups || groups.includes(entry.group)) total += entry.weight;
  if (total <= 0) return null;
  let roll = state.rng.next() * total;
  let pick = -1;
  for (let i = 0; i < pool.length; i++) {
    if (groups && !groups.includes(pool[i].group)) continue;
    pick = i;
    roll -= pool[i].weight;
    if (roll < 0) break;
  }
  return pool.splice(pick, 1)[0];
}
const KD_WEAPON = ['ownWeapon', 'newWeapon', 'fused'];
const KD_ELEMENT = ['ownElement', 'newElement'];
const KD_GEAR = ['ownGear', 'newGear'];
const KD_VILLAGE = ['ownVillage', 'newVillage'];
// 한 창에 한 장씩만 나오는 종류
const KD_KINDS = Object.freeze([KD_WEAPON, KD_ELEMENT, KD_GEAR, KD_VILLAGE]);
function kdShuffle(state, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = state.rng.int(0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// ───────── 첫 창 ───────── 무기 하나 · 속성 하나 · 장비 하나. 지난 판 첫 창에 나온 것은 뒤로 미룬다(판마다 시작이 다르게)
export function kitStartWindow(state, exclude = null) {
  const draft = state.draft;
  const late = new Set([...draft.avoid, ...(exclude || [])]);
  const pool = kdPool(state);
  const first = groups => {
    const list = kdShuffle(state, pool.filter(entry => groups.includes(entry.group)).map(entry => entry.id));
    return list.sort((a, b) => (late.has(a) ? 1 : 0) - (late.has(b) ? 1 : 0))[0];
  };
  const picks = [first(['newWeapon']) || first(KD_WEAPON), first(KD_ELEMENT), first(KD_GEAR)].filter(Boolean);
  for (const groups of KD_KINDS) { // 저장에 따라 어느 종류가 비면 다른 종류로 채운다
    if (picks.length >= 3) break;
    if (!picks.some(id => pool.some(entry => entry.id === id && groups.includes(entry.group)))) { const id = first(groups); if (id) picks.push(id); }
  }
  draft.startOffer = [...new Set([...draft.startOffer, ...picks])];
  return picks.map(id => kitCard(state, id, 1, { start: true }));
}

// 첫 진화까지의 길잡이: 아직 한 번도 진화하지 않은 판에서 가장 많이 키운 무기와 속성(같으면 먼저 얻은 것). 첫 진화가 카드 운에 따라 76초에서 317초까지 벌어져
// 판의 앞 절반이 밋밋한 채 지나가기도 했다(봇 45판). 이 둘의 다음 단계는 창(kitWindow)과 대장(kitAura)이 챙겨 주고, 첫 진화 뒤에는 보통 규칙으로 돌아간다
function kdLead(state) {
  if (!evoLeft(state) || state.draft.fusions.length) return null;
  const owned = kdOwned(state);
  const top = list => Object.keys(owned).filter(id => owned[id] > 0 && list.some(def => def.id === id)).reduce((best, id) => (best && owned[best] >= owned[id] ? best : id), null);
  return { weapon: top(KIT_WEAPONS), el: top(KIT_ELEMENTS) };
}

// 이번 창의 무기 카드 한 장. 새 무기는 칸이 비어 있을 때 share만큼(가진 무기가 하나뿐이면 더) 나오고, 키우던 무기가 오래 안 나오면 꼭 나온다
function kdWeaponPick(state, pool, n) {
  const { draft } = state;
  const takeId = id => { const at = pool.findIndex(entry => entry.id === id); return at >= 0 ? pool.splice(at, 1)[0] : null; };
  const rising = KIT_WEAPONS.filter(def => fusedEl(state, def.id) && !isAwake(state, def.id)).map(def => def.id); // 각성을 앞둔 무기
  const lead = kdLead(state)?.weapon || (rising.length ? rising.reduce((best, id) => (fusePlus(state, id) > fusePlus(state, best) ? id : best)) : null);
  let pick = null;
  if (lead && draft.dry.weapon >= KIT_OFFER.dryMax) pick = takeId(lead);
  if (!pick && state.rng.chance(n <= KIT_OFFER.freshUntil ? KIT_OFFER.freshEarly : KIT_OFFER.fresh)) pick = kdDraw(state, pool, ['newWeapon']);
  if (!pick && lead && state.rng.chance(KIT_OFFER.lead)) pick = takeId(lead);
  pick ||= kdDraw(state, pool, ['ownWeapon', 'fused']) || kdDraw(state, pool, KD_WEAPON);
  draft.dry.weapon = lead && pick?.id !== lead ? draft.dry.weapon + 1 : 0;
  return pick;
}
// 속성 카드 한 장: 첫 속성을 끝까지 키우는 동안에는 대개 그 속성이다
function kdElementPick(state, pool) {
  const { draft } = state;
  const lead = ownedElements(state).filter(item => item.level < KIT_ELEMENT_MAX).sort((a, b) => b.level - a.level)[0];
  let pick = null;
  if (lead && (draft.dry.element >= KIT_OFFER.dryMax || state.rng.chance(KIT_OFFER.lead))) {
    const at = pool.findIndex(entry => entry.id === lead.id);
    if (at >= 0) pick = pool.splice(at, 1)[0];
  }
  pick ||= kdDraw(state, pool, KD_ELEMENT);
  draft.dry.element = lead && pick?.id !== lead.id ? draft.dry.element + 1 : 0;
  return pick;
}

// ───────── 레벨업 창 ───────── 무기 하나 · 속성 하나 · 장비나 마을 하나. 속성이 다 찼으면 장비와 마을이 한 장씩. exclude(다시 뽑기) = 방금 본 것
export function kitWindow(state, exclude = null) {
  const draft = state.draft;
  if (!exclude) draft.windows += 1;
  let pool = kdPool(state, exclude);
  if (KD_KINDS.filter(groups => pool.some(entry => groups.includes(entry.group))).length < 3 && exclude) pool = kdPool(state);
  const picks = [kdWeaponPick(state, pool, draft.windows), kdElementPick(state, pool)].filter(Boolean);
  const sides = [KD_GEAR, KD_VILLAGE].filter(groups => pool.some(entry => groups.includes(entry.group)));
  // 장비와 마을 가운데 무거운 쪽이 더 자주
  const heavy = groups => pool.reduce((sum, entry) => sum + (groups.includes(entry.group) ? entry.weight : 0), 0);
  if (sides.length > 1 && !state.rng.chance(heavy(sides[0]) / (heavy(sides[0]) + heavy(sides[1])))) sides.reverse();
  for (const groups of sides) if (picks.length < 3) picks.push(kdDraw(state, pool, groups));
  const offer = picks.map(entry => kitCard(state, entry.id));
  kdNeedy(state, offer);
  for (const id of ['rice', 'repair', 'pouch']) if (offer.length < 3 && !offer.some(card => card.cat === 'instant')) offer.push(kitInstantCard(id)); // 다 키운 뒤
  return kdShuffle(state, offer);
}
// 하트 · 등대가 모자랄 때만 한 번 쓰는 카드가 장비 · 마을 자리(없으면 마지막 자리)를 바꾼다
function kdNeedy(state, offer) {
  const spec = ECONOMY.offer;
  const { player, lighthouse } = state;
  const swap = [];
  if (player.hearts <= player.maxHearts * spec.lowHearts && state.rng.chance(spec.instantChance)) swap.push('rice');
  if (!swap.length && lighthouse.hp <= lighthouse.maxHp * spec.lowBeacon && state.rng.chance(spec.instantChance)) swap.push('repair'); // 보급도 한 창에 한 장
  for (const id of swap) {
    const card = kitInstantCard(id);
    if (offer.length < 3) offer.push(card);
    else {
      let at = offer.findIndex(item => item.cat === 'gear' || item.cat === 'lighthouse' || item.cat === 'caravan');
      if (at < 0) at = offer.findIndex(item => item.kind === 'card' && !item.fuse);
      if (at >= 0) offer[at] = card;
    }
  }
}
export function kitInstantCard(id, gold = false) {
  const item = ITEM_BY_ID[id];
  return { ...KD_CARD, id, cat: 'instant', kind: 'instant', name: item.name, icon: item.icon, line: item.levels[0], gold };
}

// ───────── 금빛 창 ───────── 이름 있는 주민의 금빛 선물(있으면 한 장) + 두 단계씩 오르는 카드
export function kitGoldWindow(state, context, goldCard) {
  const { cards, stats } = state;
  const offer = [];
  const gifts = GOLD_CARDS.filter(card => card.kind === 'goldGift' && !cards.goldGifts[card.gift]
    && (context.named.includes(card.from) || cards.gifts[card.gift] || (context.kidsAll && card.gift === 'bread'))
    && !(card.gift === 'cannon' && (cards.owned.cannon || 0) >= ITEM_BY_ID.cannon.max));
  const feast = context.kidsAll ? gifts.find(card => card.gift === 'bread') : null;
  if (feast) offer.push(goldCard(state, feast));
  else if (gifts.length) offer.push(goldCard(state, gifts[state.rng.int(0, gifts.length - 1)]));
  else if (stats.cards.filter(item => item.id === 'wick').length < 2 && state.rng.chance(0.4)) offer.push(goldCard(state, GOLD_CARDS.find(card => card.kind === 'wick')));
  const pool = kdPool(state);
  const add = entry => { if (entry) offer.push(kitCard(state, entry.id, KIT_OFFER.goldGain, { gold: true })); };
  add(kdDraw(state, pool, ['ownWeapon', 'fused']));
  add(kdDraw(state, pool, ['ownElement']) || kdDraw(state, pool, KD_ELEMENT));
  for (const groups of state.rng.chance(0.5) ? [KD_GEAR, KD_VILLAGE] : [KD_VILLAGE, KD_GEAR]) if (offer.length < 3) add(kdDraw(state, pool, groups));
  offer.length = Math.min(3, offer.length);
  for (const id of ['firework', 'rice']) if (offer.length < 3) offer.push(kitInstantCard(id, true));
  return offer;
}

// ───────── 상자 ───────── 가진 것의 다음 단계 1개(금빛 3개). 속성을 품은 대장의 상자(el)는 그 속성부터
export function kitChest(state, gold = false, el = null) {
  const spec = ECONOMY.chest;
  const total = gold ? spec.goldLevels : spec.levels;
  const rewards = [];
  const ahead = {}; // 이 상자에서 이미 준 단계
  const levelOf = id => kitLevelOf(state, id) + (ahead[id] || 0);
  const give = id => {
    const def = kitDef(id);
    const item = def || ITEM_BY_ID[id];
    const was = levelOf(id);
    const max = kitMaxOf(state, id);
    ahead[id] = (ahead[id] || 0) + 1;
    const owned = isElement(id) ? id : fusedEl(state, id);
    rewards.push({
      kit: true, id, cat: item.cat, kind: 'level', level: was + 1, was, max: max === Infinity ? KIT_WEAPON_MAX : max, name: def ? kitName(state, id) : item.name, icon: item.icon, line: kdLine(state, id, was, was + 1), now: null, desc: null, detail: null,
      ...(owned ? { el: owned } : {}), ...(max === Infinity ? { plus: was + 1 - KIT_WEAPON_MAX, ...(kdWakes(was, was + 1) ? { awake: true } : {}) } : {}), ...(item.legend ? { legend: true } : {}), isNew: was === 0,
    });
  };
  if (el && levelOf(el) < KIT_ELEMENT_MAX && (levelOf(el) > 0 || ownedElements(state).length < Math.min(KIT_ELEMENT_SLOTS, evoLeft(state)))) give(el);
  while (rewards.length < total) {
    const pool = kdPool(state).filter(entry => !entry.group.startsWith('new') && levelOf(entry.id) < kitMaxOf(state, entry.id));
    for (const entry of pool) entry.weight = (entry.group === 'ownWeapon' || entry.group === 'fused' ? spec.weaponWeight : entry.group === 'ownElement' ? 1.6 : 1) / (1 + (ahead[entry.id] || 0));
    const entry = kdDraw(state, pool);
    if (!entry) break;
    give(entry.id);
  }
  if (!rewards.length) for (const id of ['rice', 'pouch']) rewards.push({ id, cat: 'instant', kind: 'instant', level: 1, max: 1, name: ITEM_BY_ID[id].name, icon: ITEM_BY_ID[id].icon, line: ITEM_BY_ID[id].levels[0], desc: null });
  return rewards;
}

// ───────── 진화 창 카드 ─────────
export function kitFuseCard(state, { weapon, el }) {
  const def = kitDef(weapon);
  const element = kitDef(el);
  return { ...KD_CARD, id: `fuse:${weapon}:${el}`, kind: 'fuse', cat: 'evolution', name: fusedName(weapon, el), icon: def.icon, el, line: [KIT_EVOLVED[weapon].what, element.fused].join(' · '), gain: fuseGain(weapon), isNew: true, gold: true, weapon: true, pair: { weapon, el } };
}

// 속성을 품은 대장이 고르는 속성: 키우던 것이 먼저, 칸이 비면 새것도
export function kitAura(state) {
  if (!evoLeft(state)) return null; // 진화를 다 썼다: 보통 대장(상자에는 무기 · 장비 단계)
  const elements = ownedElements(state);
  const lead = kdLead(state);
  if (lead?.el && (kdOwned(state)[lead.el] || 0) < KIT_ELEMENT_MAX) return lead.el; // 첫 진화 전에는 키우던 속성을 그대로 이어 준다
  const pool = [];
  for (const def of KIT_ELEMENTS) {
    const own = elements.find(item => item.id === def.id);
    if (own ? own.level < KIT_ELEMENT_MAX : elements.length < Math.min(KIT_ELEMENT_SLOTS, evoLeft(state))) pool.push({ id: def.id, group: 'x', weight: own ? 3 : 1 });
  }
  if (!pool.length) for (const def of KIT_ELEMENTS) pool.push({ id: def.id, group: 'x', weight: 1 });
  return kdDraw(state, pool).id;
}

// ───────── HUD 가방 ─────────
// 항목은 옛 모양(id · cat · name · icon · level · max · line · next · evolved · star · legend)에 el · plus · fused · ready · signature를 더한다
export function kitHud(state) {
  const char = itemChar(state);
  const owned = kdOwned(state);
  const pairs = fusePairs(state);
  const entry = id => {
    const def = kitDef(id);
    const item = def || ITEM_BY_ID[id];
    const level = kitLevelOf(state, id);
    const max = kitMaxOf(state, id);
    const el = isElement(id) ? id : fusedEl(state, id);
    const fused = Boolean(def) && def.cat === 'weapon' && Boolean(el);
    return {
      id, kit: true, cat: item.cat, name: def ? kitName(state, id) : item.name, icon: item.icon, level: fused ? KIT_WEAPON_MAX : level, max: max === Infinity ? KIT_WEAPON_MAX : max,
      line: level > 0 ? (def ? kitNow(def, Math.min(level, def.max)) : kdLine(state, id, Math.max(1, level - 1), level)) : null,
      next: level < max ? kdLine(state, id, level, level + 1) : null,
      desc: def ? def.what : item.legend ? item.desc : null, detail: null, nextDetail: null, evoDesc: null,
      el, fused, into: def && def.cat === 'weapon' ? kitInto(state, id) : null, plus: fused ? fusePlus(state, id) : 0, awake: fused && isAwake(state, id), evolved: fused || Boolean(KIT_TOP[id] && state.cards.evolved[id]), form: null, evoAlt: null,
      evoReady: pairs.some(pair => pair.weapon === id || pair.el === id), evoGear: null, evoName: null, evoHas: false,
      sealed: false, legend: Boolean(item.legend), signature: Boolean(def && def.signature === char),
      ...(item.cat === 'weapon' ? { star: forgeStar(state, id) } : {}),
    };
  };
  const has = id => (owned[id] || 0) > 0;
  const weapons = [...KIT_WEAPONS.filter(def => kitFor(def, char) && has(def.id)).sort((a, b) => (a.signature === char ? 0 : 1) - (b.signature === char ? 0 : 1)).map(def => def.id), ...ITEMS.filter(item => item.legend && has(item.id)).map(item => item.id)];
  const itemsOf = cat => ITEMS.filter(item => item.cat === cat && has(item.id)).map(item => entry(item.id));
  const gifts = [];
  for (const info of NAMED) {
    const gift = info.gift;
    if (!state.cards.gifts[gift.id]) continue;
    const golden = Boolean(state.cards.goldGifts[gift.id]);
    const gold = golden ? GOLD_CARDS.find(card => card.kind === 'goldGift' && card.gift === gift.id) : null;
    gifts.push({ id: gift.id, cat: 'gift', name: gold ? gold.name : gift.name, icon: gold ? gold.icon : gift.id, level: 1, max: 1, line: gold ? gold.line : gift.line, next: null, evolved: golden, evoReady: false, evoGear: null, evoName: null, evoHas: false, from: info.id });
  }
  return {
    kit: true,
    weapons: weapons.map(entry),
    elements: ownedElements(state).map(item => entry(item.id)),
    gear: itemsOf('gear'),
    lighthouse: itemsOf('lighthouse'),
    caravan: itemsOf('caravan'),
    gifts,
    slots: { weapon: KIT_WEAPON_SLOTS, open: kitSlots(state), element: KIT_ELEMENT_SLOTS, gear: KIT_GEAR_SLOTS, village: KIT_VILLAGE_SLOTS, used: draftWeaponCount(state, char) + kdLegends(state, char) },
    fuse: pairs, // 지금 등대에서 합칠 수 있는 짝
    evo: { used: state.draft.fusions.length, max: Number.isFinite(state.draft.evoMax) ? state.draft.evoMax : null }, // 한 판에 진화할 수 있는 수(null = 제한 없음)
    trial: state.trial ? { id: state.trial.weapon, level: owned[state.trial.weapon] || 0 } : null,
  };
}
