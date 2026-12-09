// v0.21 판 밖 성장 API(Core-M, 설계 §10.3): 마을 화면(훈련장·대장간)·결과 화면·시작 화면·판 시작(main.js)이 쓴다.
// 모두 순수 함수다: 받은 프로필을 바꾸지 않고, 바꿀 때는 정규화한 새 프로필을 돌려준다(save.normalizeProfile → 옛 저장도 meta가 채워진다).
// 수치는 config META(훈련·엽전)·WEAPON_SEALS(봉인 무기). 엽전(코드 id shards) 계산은 core/meta.shardsFor 하나(sim 요약과 같은 값).
import { META, WEAPON_SEALS } from './core/config.js';
import { shardsFor } from './core/meta.js';
import { normalizeProfile } from './save.js';
import { SAVE_HISTORY_MAX, saveForgeIds } from './save.js';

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
  return { char: id, train: { ...meta.train }, found: [...meta.weapons[id].found], open: [...meta.weapons[id].open], forge: meta.buildings.forge, stars: { ...meta.forge[id] } };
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

// 무기 해방 값(그 캐릭터 봉인 표). 봉인 무기가 아니면(처음 열린 무기·다른 캐릭터 무기) null.
export function unsealCost(char, id) {
  const seal = WEAPON_SEALS[char]?.seals.find(item => item.id === id);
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
  weapons.open = WEAPON_SEALS[char].seals.map(seal => seal.id).filter(item => item === id || weapons.open.includes(item));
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
  for (const char of GROWTH_CHARS) {
    for (const seal of WEAPON_SEALS[char].seals) if (growthUnsealBlock(p, char, seal.id) === null) count++;
    // v0.22 대장간 강화: 지금 ★를 올릴 수 있는 열린 무기(대장간이 열렸을 때)
    for (const weapon of saveForgeIds(char)) if (growthForgeBlock(p, char, weapon) === null) count++;
  }
  return count;
}

// 대장간 무기 목록(설계 §2.5 "열림/찾음/모름"): 그 캐릭터의 처음 열린 무기 + 봉인 무기(표 순서)
// [{ id, state: 'start' | 'open' | 'found' | 'unknown', cost(봉인 무기만, 처음 열린 무기는 null), legend, canUnseal,
//    star(v0.22 대장간 ★ 0~5), forgeCost(다음 ★ 값 | null), canForge }]
export function forgeWeapons(profile, char) {
  const p = normalizeProfile(profile);
  const id = growthChar(char);
  const def = WEAPON_SEALS[id];
  const weapons = p.meta.weapons[id];
  return [
    ...def.start.map(weapon => ({ id: weapon, state: 'start', cost: null, legend: false, canUnseal: false, ...growthForgeFields(p, id, weapon) })),
    ...def.seals.map(seal => ({
      id: seal.id,
      state: weapons.open.includes(seal.id) ? 'open' : weapons.found.includes(seal.id) ? 'found' : 'unknown',
      cost: seal.cost,
      legend: Boolean(seal.legend),
      canUnseal: growthUnsealBlock(p, id, seal.id) === null,
      ...growthForgeFields(p, id, seal.id),
    })),
  ];
}

// ── v0.22 대장간 강화 ★(설계 v022 §6·§12.6) ──
// 열린 무기(처음 무기·푼 봉인 무기·푼 전설)를 ★1~META.forge.max로 벼린다. 값(엽전)은 META.forge.costs[지금 ★], 전설은 × legendScale.
// 저장 profile.meta.forge[char][무기 id] = ★, 판 안 state.meta.forge = { [무기 id]: ★ }(metaFor → applyMeta). 효과(피해·머금기 몫)는 Core-W.

// 그 캐릭터의 봉인 표(모르는 캐릭터면 null: 'constructor' 같은 이름이 표 원형으로 새지 않게 캐릭터 목록으로 거른다)
const growthForgeDef = char => (GROWTH_CHARS.includes(char) ? WEAPON_SEALS[char] : null);

// 지금 ★(0~max)
function growthStar(p, char, weaponId) {
  return (growthForgeDef(char) && p.meta.forge?.[char]?.[weaponId]) || 0;
}

// 다음 ★ 값. 그 캐릭터 무기가 아니거나(unknown) 아직 안 풀렸거나(sealed) 최대면 null
function growthForgePrice(p, char, weaponId) {
  const def = growthForgeDef(char);
  if (!def) return null;
  const seal = def.seals.find(item => item.id === weaponId);
  const isStart = def.start.includes(weaponId);
  if (!seal && !isStart) return null;
  if (seal && !p.meta.weapons[char].open.includes(weaponId)) return null;
  const star = growthStar(p, char, weaponId);
  if (star >= META.forge.max) return null;
  return Math.round(META.forge.costs[star] * (seal && seal.legend ? META.forge.legendScale : 1));
}

// 벼릴 수 없는 까닭(벼릴 수 있으면 null): 'unknown' 그 캐릭터 무기 아님 · 'sealed' 아직 안 풀린 봉인 무기 · 'max' 최대 ★
// · 'locked' 대장간이 닫힘(판에서 대장장이 모루를 구해야 열린다) · 'shards' 엽전 모자람
function growthForgeBlock(p, char, weaponId) {
  const def = growthForgeDef(char);
  if (!def || (!def.start.includes(weaponId) && !def.seals.some(seal => seal.id === weaponId))) return 'unknown';
  if (def.seals.some(seal => seal.id === weaponId) && !p.meta.weapons[char].open.includes(weaponId)) return 'sealed';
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
  next.meta.forge[char] = { ...next.meta.forge[char], [weaponId]: star };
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
