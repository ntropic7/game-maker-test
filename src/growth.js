// v0.21 판 밖 성장 API(Core-M, 설계 §10.3): 마을 화면(훈련장·대장간)·결과 화면·시작 화면·판 시작(main.js)이 쓴다.
// 모두 순수 함수다: 받은 프로필을 바꾸지 않고, 바꿀 때는 정규화한 새 프로필을 돌려준다(save.normalizeProfile → 옛 저장도 meta가 채워진다).
// 수치는 config META(훈련·엽전·★·진화 횟수)·WEAPON_SEALS(전설), 무기 값은 kit.js KIT_WEAPONS의 price. 엽전(코드 id shards) 계산은 core/meta.shardsFor 하나(sim 요약과 같은 값).
import { META, START_SHOP, WEAPON_SEALS } from './core/config.js';
import { shardsFor } from './core/meta.js';
import { normalizeProfile, unlockedStartGifts, achievementList } from './save.js';
import { START_ITEM_BY_ID } from './core/loadout.js';
import { SAVE_HISTORY_MAX, evoLimit, saveForgeIds } from './save.js';
import { KIT_LEGENDS, KIT_WEAPON_BY_ID } from './core/kit.js';

// 엽전(판 요약 → { total, parts }). 결과 화면은 summary.shards를 그대로 써도 같은 값이다.
export { shardsFor };

const GROWTH_TRAIN = Object.freeze(Object.fromEntries(META.train.map(item => [item.id, item])));
const GROWTH_CHARS = Object.freeze(Object.keys(WEAPON_SEALS));

// 바꿀 사본(깊은 복사 + 정규화)
function growthClone(profile) {
  return normalizeProfile(JSON.parse(JSON.stringify(profile ?? null)));
}

const growthChar = char => (WEAPON_SEALS[char] ? char : 'pio');

// 판 옵션 meta(sim.startNight({ …, meta })): { char, train, found, open, forge, stars, seen } — 그 캐릭터의 찾은·산 전설, ★, 상자로 만나 본 무기(seen)를 싣는다.
// 훈련은 공통과 세 캐릭터 특기를 모두 싣고, 판이 그 캐릭터 특기만 쓴다. forge(대장간이 열렸나)가 false면 판에 대장장이 모루가 나온다.
// stars = v0.22 대장간 강화 { [무기 id]: ★ }(판 안 state.meta.forge, Core-W가 피해·머금기 몫에 곱한다).
export function metaFor(profile, char) {
  const meta = normalizeProfile(profile).meta;
  const id = growthChar(char);
  return { char: id, train: { ...meta.train }, found: [...meta.weapons[id].found], open: [...meta.weapons[id].open], forge: meta.buildings.forge, stars: { ...meta.forge }, seen: [...meta.pool] };
}

// 훈련 다음 단계 값. 이미 최대이거나 모르는 훈련이면 null.
export function trainCost(profile, id) {
  const item = GROWTH_TRAIN[id];
  if (!item) return null;
  const level = normalizeProfile(profile).meta.train[id] || 0;
  return level < item.max ? item.cost[level] : null;
}

// 훈련 한 단계 사기(공통·캐릭터 특기 모두) → { ok, profile, cost, level?, reason? }. 못 사면 ok false이고 받은 profile을 그대로 돌려준다.
// reason: 'unknown'(없는 훈련) · 'max'(최대) · 'locked'(훈련장이 아직 닫힘: 한 판 뒤 열린다) · 'shards'(엽전 모자람)
export function buyTraining(profile, id) {
  if (!GROWTH_TRAIN[id]) return { ok: false, profile, cost: null, reason: 'unknown' };
  const cost = trainCost(profile, id);
  if (cost == null) return { ok: false, profile, cost: null, reason: 'max' };
  const next = growthClone(profile);
  if (!next.meta.buildings.training) return { ok: false, profile, cost, reason: 'locked' };
  if (next.meta.shards < cost) return { ok: false, profile, cost, reason: 'shards' };
  next.meta.shards -= cost;
  next.meta.spentTotal += cost;
  next.meta.train[id] += 1;
  return { ok: true, profile: next, cost, level: next.meta.train[id] };
}

// ── v0.32 시작 아이템(판마다 사서 그 판에만 쓴다, 목록과 값은 config START_SHOP) ──
// 파는 것: 언제나 파는 넷 + 도전 과제를 달성한 장비. [{ id, price, gear, open, quest(잠긴 장비를 여는 도전 과제) }], 잠긴 것은 뒤로
export function startShopList(profile) {
  const p = normalizeProfile(profile);
  const gears = new Set(unlockedStartGifts(p));
  const quests = achievementList(p);
  const list = START_SHOP.list.map(item => {
    const open = !item.gear || gears.has(item.id);
    const quest = open ? null : quests.find(q => q.reward && q.reward.gift === item.id) || null;
    return { id: item.id, price: item.price, gear: Boolean(item.gear), open, quest: quest ? { name: quest.name, line: quest.line } : null };
  });
  return [...list.filter(item => item.open), ...list.filter(item => !item.open)];
}
export const startCartCost = ids => ids.reduce((sum, id) => sum + (START_ITEM_BY_ID[id]?.price || 0), 0);
// 담은 것 가운데 지금 살 수 있는 것만(없는 것 · 안 파는 것 · 겹친 것 · 넘친 것 · 엽전이 모자란 것은 뺀다)
export function startCartFit(profile, ids) {
  const p = normalizeProfile(profile);
  const gears = unlockedStartGifts(p);
  const out = [];
  let left = p.meta.shards;
  for (const id of Array.isArray(ids) ? ids : []) {
    const item = START_ITEM_BY_ID[id];
    if (!item || out.includes(id) || out.length >= START_SHOP.max || (item.gear && !gears.includes(id)) || item.price > left) continue;
    out.push(id);
    left -= item.price;
  }
  return out;
}
// 출동할 때 값을 치른다 → { ok, profile, cost, ids }. 담은 것이 없거나 하나도 못 사면 ok false(받은 profile 그대로, 빈손으로 간다)
export function buyStartItems(profile, ids) {
  const next = growthClone(profile);
  const picks = startCartFit(next, ids);
  const cost = startCartCost(picks);
  if (!picks.length) return { ok: false, profile, cost: 0, ids: [], reason: 'none' };
  next.meta.shards -= cost;
  next.meta.spentTotal += cost;
  next.startItems = { last: picks };
  return { ok: true, profile: next, cost, ids: picks };
}

// ── v0.36 무기 사기(오너 테스트 #13 "무기언락자체도 돈으로 하는게 좋지않을까?") ──
// 대장간에서 산다. 값은 kit.js KIT_WEAPONS의 price, 전설은 WEAPON_SEALS의 cost(마지막 보스의 상자를 찾은 뒤에만 살 수 있다).
// 무기 상자로 만나 본 무기는 반값(META.weaponFound). 함께 쓰는 무기는 한 번 사면 세 캐릭터가 다 쓴다
const growthFound = (p, id) => p.meta.pool.includes(id);
function growthPrice(p, char, id) {
  if (id === KIT_LEGENDS[char]) return WEAPON_SEALS[char].seals.find(item => item.id === id).cost;
  const def = KIT_WEAPON_BY_ID[id];
  if (!def || !def.price || !saveForgeIds(char).includes(id)) return null;
  return growthFound(p, id) ? Math.round((def.price * META.weaponFound) / 10) * 10 : def.price;
}
// 이 저장에서 쓸 수 있는 무기인가(기본 무기 · 처음부터 있는 무기 · 산 무기)
const growthOpen = (p, char, id) => {
  if (id === KIT_LEGENDS[char]) return p.meta.weapons[char].open.includes(id);
  const def = KIT_WEAPON_BY_ID[id];
  return Boolean(def) && (!def.price || p.meta.arms.includes(id));
};
export function weaponCost(profile, char, id) {
  return growthPrice(normalizeProfile(profile), growthChar(char), id);
}
// 살 수 없는 까닭(살 수 있으면 null): 'unknown' 파는 무기가 아님 · 'open' 이미 있음 · 'notFound' 전설 상자를 아직 못 찾음 · 'locked' 대장간이 닫힘(모루를 구해야 열린다) · 'shards' 엽전 모자람
function growthBuyBlock(p, char, id) {
  const cost = growthPrice(p, char, id);
  if (cost == null) return 'unknown';
  if (growthOpen(p, char, id)) return 'open';
  if (id === KIT_LEGENDS[char] && !p.meta.weapons[char].found.includes(id)) return 'notFound';
  if (!p.meta.buildings.forge) return 'locked';
  return p.meta.shards < cost ? 'shards' : null;
}
export function canBuyWeapon(profile, char, id) {
  return Boolean(WEAPON_SEALS[char]) && growthBuyBlock(normalizeProfile(profile), char, id) === null;
}
// 무기 사기 → { ok, profile, cost, reason? }. 산 무기는 다음 판부터 카드에 나온다
export function buyWeapon(profile, char, id) {
  const next = growthClone(profile);
  const reason = WEAPON_SEALS[char] ? growthBuyBlock(next, char, id) : 'unknown';
  const cost = reason === 'unknown' ? null : growthPrice(next, char, id);
  if (reason) return { ok: false, profile, cost, reason };
  next.meta.shards -= cost;
  next.meta.spentTotal += cost;
  if (id === KIT_LEGENDS[char]) next.meta.weapons[char].open = [id];
  else next.meta.arms = [...next.meta.arms, id];
  return { ok: true, profile: next, cost };
}

// ── v0.36 한 판에 진화할 수 있는 수(오너 테스트 #13 "진화개수정해놓고 돈으로 진화제한해제 비싸게파는게낫겠고") ──
// { max(지금 한 판에 몇 번 | null 제한 없음), next(사면 몇 번 | null 제한 없음), cost(null이면 다 샀다), canBuy }
export function evoState(profile) {
  const p = normalizeProfile(profile);
  const limit = value => (Number.isFinite(value) ? value : null);
  const cost = META.evo.costs[p.meta.evo] ?? null;
  return { max: limit(evoLimit(p)), next: cost == null ? null : limit(evoLimit({ meta: { evo: p.meta.evo + 1 } })), cost, canBuy: growthEvoBlock(p) === null };
}
function growthEvoBlock(p) {
  const cost = META.evo.costs[p.meta.evo];
  if (cost === undefined) return 'max';
  if (!p.meta.buildings.forge) return 'locked';
  return p.meta.shards < cost ? 'shards' : null;
}
export function buyEvo(profile) {
  const next = growthClone(profile);
  const reason = growthEvoBlock(next);
  const cost = META.evo.costs[next.meta.evo] ?? null;
  if (reason) return { ok: false, profile, cost, reason };
  next.meta.shards -= cost;
  next.meta.spentTotal += cost;
  next.meta.evo += 1;
  return { ok: true, profile: next, cost };
}

// 지금 살 수 있는 것의 수(시작 화면 "마을" 점): 살 수 있는 다음 훈련 단계(공통 + 세 캐릭터 특기, 훈련장이 열렸을 때)
// + 살 수 있는 무기 · 벼릴 수 있는 무기 · 진화 횟수(대장간이 열렸을 때)
export function affordableCount(profile) {
  const p = normalizeProfile(profile);
  let count = 0;
  for (const item of META.train) {
    if (!p.meta.buildings.training) break;
    const level = p.meta.train[item.id];
    if (level < item.max && item.cost[level] <= p.meta.shards) count++;
  }
  const ready = new Set(); // 함께 쓰는 무기는 한 번만 센다
  for (const char of GROWTH_CHARS) {
    for (const weapon of saveForgeIds(char)) if (growthForgeBlock(p, char, weapon) === null || growthBuyBlock(p, char, weapon) === null) ready.add(weapon);
  }
  count += ready.size;
  if (growthEvoBlock(p) === null) count++;
  return count;
}

// 대장간 무기 목록: 기본 무기 → 그 캐릭터만 쓰는 무기 → 함께 쓰는 무기 → 전설
// [{ id, group: 'own' | 'shared' | 'legend', state: 'open'(쓸 수 있다) | 'sale'(살 수 있다) | 'unknown'(못 찾은 전설),
//    cost(사는 값), full(반값이면 원래 값), legend, canBuy, star(0~5), forgeCost(다음 ★ 값 | null), canForge }]
export function forgeWeapons(profile, char) {
  const p = normalizeProfile(profile);
  const owner = growthChar(char);
  return saveForgeIds(owner).map(id => {
    const legend = id === KIT_LEGENDS[owner];
    const def = KIT_WEAPON_BY_ID[id];
    const open = growthOpen(p, owner, id);
    const cost = open ? null : growthPrice(p, owner, id);
    return {
      id,
      group: legend ? 'legend' : def.chars ? 'own' : 'shared',
      state: open ? 'open' : legend && !p.meta.weapons[owner].found.includes(id) ? 'unknown' : 'sale',
      cost,
      full: !open && !legend && cost < def.price ? def.price : null,
      legend,
      canBuy: growthBuyBlock(p, owner, id) === null,
      ...growthForgeFields(p, owner, id),
    };
  });
}

// ── v0.22 대장간 강화 ★(설계 v022 §6·§12.6) ──
// 가진 무기(처음 무기 · 산 무기 · 산 전설)를 ★1~META.forge.max로 벼린다. 값(엽전)은 META.forge.costs[지금 ★], 전설은 × legendScale.
// 저장 profile.meta.forge[char][무기 id] = ★, 판 안 state.meta.forge = { [무기 id]: ★ }(metaFor → applyMeta). 효과(피해·머금기 몫)는 Core-W.

// 그 캐릭터가 벼릴 수 있는 무기인가(모르는 캐릭터 · 없는 무기는 거짓)
const growthForgeable = (char, weaponId) => saveForgeIds(char).includes(weaponId);
// 지금 ★(0~max). v0.28부터 무기마다 하나라 캐릭터가 함께 쓴다
function growthStar(p, char, weaponId) {
  return (growthForgeable(char, weaponId) && p.meta.forge[weaponId]) || 0;
}

// 다음 ★ 값. 그 캐릭터 무기가 아니거나(unknown) 아직 안 샀거나(sealed) 최대면 null
function growthForgePrice(p, char, weaponId) {
  if (!growthForgeable(char, weaponId) || !growthOpen(p, char, weaponId)) return null;
  const star = growthStar(p, char, weaponId);
  if (star >= META.forge.max) return null;
  return Math.round(META.forge.costs[star] * (weaponId === KIT_LEGENDS[char] ? META.forge.legendScale : 1));
}

// 벼릴 수 없는 까닭(벼릴 수 있으면 null): 'unknown' 그 캐릭터 무기 아님 · 'sealed' 아직 안 산 무기 · 'max' 최대 ★
// · 'locked' 대장간이 닫힘(판에서 대장장이 모루를 구해야 열린다) · 'shards' 엽전 모자람
function growthForgeBlock(p, char, weaponId) {
  if (!growthForgeable(char, weaponId)) return 'unknown';
  if (!growthOpen(p, char, weaponId)) return 'sealed';
  if (growthStar(p, char, weaponId) >= META.forge.max) return 'max';
  if (!p.meta.buildings.forge) return 'locked';
  if (p.meta.shards < growthForgePrice(p, char, weaponId)) return 'shards';
  return null;
}

// forgeWeapons 칸에 더하는 ★ 정보
function growthForgeFields(p, char, weaponId) {
  return { star: growthStar(p, char, weaponId), forgeCost: growthForgePrice(p, char, weaponId), canForge: growthForgeBlock(p, char, weaponId) === null };
}

// 다음 ★ 값(엽전). 최대이거나 아직 안 산 무기 · 그 캐릭터 무기가 아니면 null
export function forgeCost(profile, char, weaponId) {
  return growthForgePrice(normalizeProfile(profile), char, weaponId);
}

// 벼릴 수 있나: 열린 무기이고 최대가 아니고 대장간이 열렸고 엽전이 넉넉하다
export function canForge(profile, char, weaponId) {
  return growthForgeBlock(normalizeProfile(profile), char, weaponId) === null;
}

// ★ 하나 올리기 → { ok, profile, star(올린 뒤 ★, 못 하면 지금 ★), cost, reason }. 못 하면 받은 profile을 그대로 돌려준다.
export function forgeWeapon(profile, char, weaponId) {
  const next = growthClone(profile);
  const cost = growthForgePrice(next, char, weaponId);
  const reason = growthForgeBlock(next, char, weaponId);
  if (reason) return { ok: false, profile, star: growthStar(next, char, weaponId), cost, reason };
  next.meta.shards -= cost;
  next.meta.spentTotal += cost;
  const star = growthStar(next, char, weaponId) + 1;
  next.meta.forge = { ...next.meta.forge, [weaponId]: star };
  return { ok: true, profile: next, star, cost, reason: null };
}

// ── v0.22 판 기록(설계 v022 §9·§12.6) ──
// 최근 SAVE_HISTORY_MAX(30)판을 최신 먼저 돌려준다(항목은 사본). 옛 항목은 있는 칸만 있다: 기록 목록이 쓰기 좋게 두 칸만 채운다
// (rescued: 옛 banked, char: 옛 실험 id weaver → daol · builder → dodam, 그 밖은 피오 — v0.18 전에는 피오뿐이었고 옛 실험 A/B도 피오 판이다).
// 판 번호 n은 지금까지 한 판 수(profile.runs)에서 거꾸로 센다.
export function runHistory(profile) {
  const p = normalizeProfile(profile);
  const list = p.history.slice(-SAVE_HISTORY_MAX);
  const total = Math.max(p.runs, list.length);
  return list.map((entry, index) => ({
    ...JSON.parse(JSON.stringify(entry)),
    n: total - (list.length - 1 - index),
    rescued: entry.rescued ?? entry.banked ?? null,
    char: entry.char ?? (entry.experiment === 'weaver' ? 'daol' : entry.experiment === 'builder' ? 'dodam' : 'pio'),
  })).reverse();
}
