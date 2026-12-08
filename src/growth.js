// v0.21 판 밖 성장 API(Core-M, 설계 §10.3): 마을 화면(훈련장·대장간)·결과 화면·시작 화면·판 시작(main.js)이 쓴다.
// 모두 순수 함수다: 받은 프로필을 바꾸지 않고, 바꿀 때는 정규화한 새 프로필을 돌려준다(save.normalizeProfile → 옛 저장도 meta가 채워진다).
// 수치는 config META(훈련·엽전)·WEAPON_SEALS(봉인 무기). 엽전(코드 id shards) 계산은 core/meta.shardsFor 하나(sim 요약과 같은 값).
import { META, WEAPON_SEALS } from './core/config.js';
import { shardsFor } from './core/meta.js';
import { normalizeProfile } from './save.js';

// 엽전(판 요약 → { total, parts }). 결과 화면은 summary.shards를 그대로 써도 같은 값이다.
export { shardsFor };

const GROWTH_TRAIN = Object.freeze(Object.fromEntries(META.train.map(item => [item.id, item])));
const GROWTH_CHARS = Object.freeze(Object.keys(WEAPON_SEALS));

// 바꿀 사본(깊은 복사 + 정규화)
function growthClone(profile) {
  return normalizeProfile(JSON.parse(JSON.stringify(profile ?? null)));
}

const growthChar = char => (WEAPON_SEALS[char] ? char : 'pio');

// 판 옵션 meta(sim.startNight({ …, meta })): { char, train, found, open, forge } — 그 캐릭터의 찾은·푼 봉인만 싣는다.
// 훈련은 공통과 세 캐릭터 특기를 모두 싣고, 판이 그 캐릭터 특기만 쓴다. forge가 false면 판에 대장장이 모루가 나온다(moru.js).
export function metaFor(profile, char) {
  const meta = normalizeProfile(profile).meta;
  const id = growthChar(char);
  return { char: id, train: { ...meta.train }, found: [...meta.weapons[id].found], open: [...meta.weapons[id].open], forge: meta.buildings.forge };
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
  }
  return count;
}

// 대장간 무기 목록(설계 §2.5 "열림/찾음/모름"): 그 캐릭터의 처음 열린 무기 + 봉인 무기(표 순서)
// [{ id, state: 'start' | 'open' | 'found' | 'unknown', cost(봉인 무기만, 처음 열린 무기는 null), legend, canUnseal }]
export function forgeWeapons(profile, char) {
  const p = normalizeProfile(profile);
  const id = growthChar(char);
  const def = WEAPON_SEALS[id];
  const weapons = p.meta.weapons[id];
  return [
    ...def.start.map(weapon => ({ id: weapon, state: 'start', cost: null, legend: false, canUnseal: false })),
    ...def.seals.map(seal => ({
      id: seal.id,
      state: weapons.open.includes(seal.id) ? 'open' : weapons.found.includes(seal.id) ? 'found' : 'unknown',
      cost: seal.cost,
      legend: Boolean(seal.legend),
      canUnseal: growthUnsealBlock(p, id, seal.id) === null,
    })),
  ];
}
