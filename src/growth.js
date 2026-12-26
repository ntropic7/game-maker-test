// v0.21 판 밖 성장 API(Core-M, 설계 §10.3): 마을 화면(훈련장·대장간)·결과 화면·시작 화면·판 시작(main.js)이 쓴다.
// 모두 순수 함수다: 받은 프로필을 바꾸지 않고, 바꿀 때는 정규화한 새 프로필을 돌려준다(save.normalizeProfile → 옛 저장도 meta가 채워진다).
// 수치는 config META(훈련·엽전)·WEAPON_SEALS(봉인 무기). 엽전(코드 id shards) 계산은 core/meta.shardsFor 하나(sim 요약과 같은 값).
import { META, START_SHOP, WEAPON_SEALS } from './core/config.js';
import { shardsFor } from './core/meta.js';
import { normalizeProfile, unlockedStartGifts, achievementList } from './save.js';
import { START_ITEM_BY_ID } from './core/loadout.js';
import { SAVE_HISTORY_MAX, saveForgeIds, stepCleared } from './save.js';
import { KIT_LEGENDS, KIT_WEAPON_BY_ID, kitOpenIds } from './core/kit.js';

// 엽전(판 요약 → { total, parts }). 결과 화면은 summary.shards를 그대로 써도 같은 값이다.
export { shardsFor };

const GROWTH_TRAIN = Object.freeze(Object.fromEntries(META.train.map(item => [item.id, item])));
const GROWTH_CHARS = Object.freeze(Object.keys(WEAPON_SEALS));

// 바꿀 사본(깊은 복사 + 정규화)
function growthClone(profile) {
  return normalizeProfile(JSON.parse(JSON.stringify(profile ?? null)));
}

const growthChar = char => (WEAPON_SEALS[char] ? char : 'pio');

// 판 옵션 meta(sim.startNight({ …, meta })): { char, train, found, open, forge, stars } — 그 캐릭터의 찾은·푼 봉인·★만 싣는다.
// 훈련은 공통과 세 캐릭터 특기를 모두 싣고, 판이 그 캐릭터 특기만 쓴다. forge(대장간이 열렸나)가 false면 판에 대장장이 모루가 나온다.
// stars = v0.22 대장간 강화 { [무기 id]: ★ }(판 안 state.meta.forge, Core-W가 피해·머금기 몫에 곱한다).
export function metaFor(profile, char) {
  const meta = normalizeProfile(profile).meta;
  const id = growthChar(char);
  return { char: id, train: { ...meta.train }, found: [...meta.weapons[id].found], open: [...meta.weapons[id].open], forge: meta.buildings.forge, stars: { ...meta.forge } };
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

// 전설 해방 값. v0.28부터 대장간에서 푸는 것은 전설뿐이다(함께 쓰는 무기는 단계를 깨거나 봉인 상자를 데려오면 열린다). 전설이 아니면 null
export function unsealCost(char, id) {
  const seal = id === KIT_LEGENDS[char] ? WEAPON_SEALS[char].seals.find(item => item.id === id) : null;
  return seal ? seal.cost : null;
}

// 풀 수 없는 까닭(풀 수 있으면 null): 'unknown' 봉인 무기 아님 · 'open' 이미 풂 · 'notFound' 봉인 상자를 아직 못 맡김
// · 'locked' 대장간이 아직 닫힘(판에서 대장장이 모루를 구해야 열린다) · 'shards' 엽전 모자람
function growthUnsealBlock(p, char, id) {
  const cost = unsealCost(char, id);
  if (cost == null) return 'unknown';
  const weapons = p.meta.weapons[char];
  if (weapons.open.includes(id)) return 'open';
  if (!weapons.found.includes(id)) return 'notFound';
  if (!p.meta.buildings.forge) return 'locked';
  if (p.meta.shards < cost) return 'shards';
  return null;
}

// 풀 수 있나: 찾았고(봉인 상자를 등대에 맡겼고) 아직 안 풀었고 대장간이 열렸고 엽전이 넉넉하다
export function canUnseal(profile, char, id) {
  return growthUnsealBlock(normalizeProfile(profile), char, id) === null;
}

// 무기 해방 → { ok, profile, cost, reason? }. 푼 무기는 그 캐릭터 판의 레벨업 카드·상자·금빛 귀환에 나온다(sim applyMeta → open).
export function unsealWeapon(profile, char, id) {
  const cost = unsealCost(char, id);
  const next = growthClone(profile);
  const reason = WEAPON_SEALS[char] ? growthUnsealBlock(next, char, id) : 'unknown';
  if (reason) return { ok: false, profile, cost, reason };
  const weapons = next.meta.weapons[char];
  next.meta.shards -= cost;
  next.meta.spentTotal += cost;
  weapons.open = [id];
  return { ok: true, profile: next, cost };
}

// 지금 살 수 있는 것의 수(시작 화면 "마을" 점): 살 수 있는 다음 훈련 단계(공통 + 세 캐릭터 특기, 훈련장이 열렸을 때)
// + 풀 수 있는 봉인 무기(세 캐릭터, 대장간이 열렸을 때)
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
    if (growthUnsealBlock(p, char, KIT_LEGENDS[char]) === null) count++;
    for (const weapon of saveForgeIds(char)) if (growthForgeBlock(p, char, weapon) === null) ready.add(weapon);
  }
  count += ready.size;
  return count;
}

// 이 저장에서 열린 함께 쓰는 무기인가(어느 밤이든 가장 멀리 깬 단계로 센다)
function growthOpen(p, id) {
  const def = KIT_WEAPON_BY_ID[id];
  if (!def) return false;
  if (def.chars) return true;
  return kitOpenIds(Math.max(stepCleared(p, 'orchard'), stepCleared(p, 'ferry')), p.meta.pool).includes(id);
}

// 대장간 무기 목록(v0.28): 기본 무기 → 그 캐릭터만 쓰는 무기 → 함께 쓰는 무기 → 전설
// [{ id, group: 'own' | 'shared' | 'legend', state: 'open' | 'found'(찾은 전설) | 'locked'(아직 안 열린 함께 쓰는 무기) | 'unknown'(못 찾은 전설),
//    step(열리는 단계), cost(전설 해방 값), legend, canUnseal, star(0~5), forgeCost(다음 ★ 값 | null), canForge }]
export function forgeWeapons(profile, char) {
  const p = normalizeProfile(profile);
  const owner = growthChar(char);
  const weapons = p.meta.weapons[owner];
  return saveForgeIds(owner).map(id => {
    const legend = id === KIT_LEGENDS[owner];
    const def = KIT_WEAPON_BY_ID[id];
    return {
      id,
      group: legend ? 'legend' : def.chars ? 'own' : 'shared',
      state: legend ? (weapons.open.includes(id) ? 'open' : weapons.found.includes(id) ? 'found' : 'unknown') : growthOpen(p, id) ? 'open' : 'locked',
      step: def ? def.step || 0 : null,
      cost: legend ? unsealCost(owner, id) : null,
      legend,
      canUnseal: legend && growthUnsealBlock(p, owner, id) === null,
      ...growthForgeFields(p, owner, id),
    };
  });
}

// ── v0.22 대장간 강화 ★(설계 v022 §6·§12.6) ──
// 열린 무기(처음 무기·푼 봉인 무기·푼 전설)를 ★1~META.forge.max로 벼린다. 값(엽전)은 META.forge.costs[지금 ★], 전설은 × legendScale.
// 저장 profile.meta.forge[char][무기 id] = ★, 판 안 state.meta.forge = { [무기 id]: ★ }(metaFor → applyMeta). 효과(피해·머금기 몫)는 Core-W.

// 그 캐릭터가 벼릴 수 있는 무기인가(모르는 캐릭터 · 없는 무기는 거짓)
const growthForgeable = (char, weaponId) => saveForgeIds(char).includes(weaponId);
// 벼리기 전에 열려 있어야 한다: 전설은 푼 뒤, 함께 쓰는 무기는 열린 뒤
const growthReady = (p, char, weaponId) => (weaponId === KIT_LEGENDS[char] ? p.meta.weapons[char].open.includes(weaponId) : growthOpen(p, weaponId));

// 지금 ★(0~max). v0.28부터 무기마다 하나라 캐릭터가 함께 쓴다
function growthStar(p, char, weaponId) {
  return (growthForgeable(char, weaponId) && p.meta.forge[weaponId]) || 0;
}

// 다음 ★ 값. 그 캐릭터 무기가 아니거나(unknown) 아직 안 풀렸거나(sealed) 최대면 null
function growthForgePrice(p, char, weaponId) {
  if (!growthForgeable(char, weaponId) || !growthReady(p, char, weaponId)) return null;
  const star = growthStar(p, char, weaponId);
  if (star >= META.forge.max) return null;
  return Math.round(META.forge.costs[star] * (weaponId === KIT_LEGENDS[char] ? META.forge.legendScale : 1));
}

// 벼릴 수 없는 까닭(벼릴 수 있으면 null): 'unknown' 그 캐릭터 무기 아님 · 'sealed' 아직 안 풀린 봉인 무기 · 'max' 최대 ★
// · 'locked' 대장간이 닫힘(판에서 대장장이 모루를 구해야 열린다) · 'shards' 엽전 모자람
function growthForgeBlock(p, char, weaponId) {
  if (!growthForgeable(char, weaponId)) return 'unknown';
  if (!growthReady(p, char, weaponId)) return 'sealed';
  if (growthStar(p, char, weaponId) >= META.forge.max) return 'max';
  if (!p.meta.buildings.forge) return 'locked';
  if (p.meta.shards < growthForgePrice(p, char, weaponId)) return 'shards';
  return null;
}

// forgeWeapons 칸에 더하는 ★ 정보
function growthForgeFields(p, char, weaponId) {
  return { star: growthStar(p, char, weaponId), forgeCost: growthForgePrice(p, char, weaponId), canForge: growthForgeBlock(p, char, weaponId) === null };
}

// 다음 ★ 값(엽전). 최대이거나 잠김(아직 안 풀린 봉인·그 캐릭터 무기 아님)이면 null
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
