// 판 사이 기억: 숫자 영구 강화 없이 "누가 마을에 돌아왔는지"와 기록만 남긴다. 자리 비움 수입은 없다(사용자 결정).
// localStorage가 막혀도(사생활 보호 창·아티팩트 미리보기) 게임은 정상 진행되고 저장만 생략된다.
import { CODEX_GOLD, GOLD_CARDS, EVENTS, NIGHTS } from './core/config.js';
import { ITEMS, EVOLUTIONS, EVOLUTIONS_B, ITEM_BY_ID, evolutionOf } from './core/items.js';
import { recordAchievements, unlockedStartGifts, achievementList, ACHIEVEMENT_BY_ID } from './achievements.js';
import { ROAD, WEAPON_SEALS, STEP_MAX } from './core/config.js';
import { EMBER_LIST, EMBER_BY_ID, emberOpenIds } from './core/embers.js';
import { GAME_VERSION } from './core/config.js';
import { GROWTH_COPY } from './core/growthCopy.js';
import { shardsFor, metaTrainLevels } from './core/meta.js';
import { metaForgeStars } from './core/meta.js';
import { KIT_ELEMENTS, KIT_LEGENDS, KIT_SALE, KIT_WEAPONS, KIT_WEAPON_BY_ID, fusedName, kitDef, kitForgeIds, kitOpenIds } from './core/kit.js';
import { META, START_SHOP } from './core/config.js';
import { START_ITEM_BY_ID } from './core/loadout.js';
import { UV_DEFEAT, UV_DEFEAT_ANY } from './ui/voyageCopy.js';

export const SAVE_KEY = 'afterlight-lantern-v1';
const NAMED_IDS = ['bori', 'dodam', 'rang', 'nuri', 'neoul', 'moru']; // v0.21 대장장이 모루(대장간지기, 판 안에서 구한다)
const EVENT_IDS = ['market', 'grandkids'];
// 저장하는 밤 = 길 위의 마을(config ROAD). 옛 '안개 나루'(ferry) 칸은 버린다: 한 번도 열린 적이 없다
const NIGHT_IDS = ROAD;
export const nightName = id => (NIGHTS[id] || NIGHTS.orchard).name;
// 좁은 자리(길판 · "과수원 2단계")에 쓰는 짧은 이름
export const nightShort = id => (NIGHTS[id] || NIGHTS.orchard).short || nightName(id);
const nightBlank = () => ({ runs: 0, clears: 0, goldBest: 0, maxK: 0, lastEvent: null });
// v0.19 도감: 진화 12 · 만난 몬스터 · 써 본 아이템(즉시 제외) · 캐릭터별 기록. 판이 끝날 때마다 쌓인다(소급 없음).
// v0.21: 2·3막 새 적(밤거미·새끼 거미·도깨비불·멧돼지·왕거미, 이름은 GROWTH_COPY.enemies)을 끝에 더한다(옛 칸 순서는 그대로).
export const FOUND_MONSTERS = Object.freeze(['moth', 'biter', 'lump', 'gnawer', 'burr', 'apple', 'worm', 'owl', 'elite', 'kingBurr', 'beetle', 'spider', 'spiderling', 'wisp', 'boar', 'queenSpider', 'hopper', 'starbug', 'bat', // v0.32 단계마다 나오는 몹(거미 알은 왕거미의 것이라 칸이 없다)
  // v0.38 갯마을의 바다: 해적의 배들(v0.35)은 없어지고 등대로 몰려드는 바다의 것들이 산다
  'fish', 'crab', 'star', 'shark', 'puffer', 'jelly', 'octo', 'eel', 'hermit', 'angler', 'marlin', 'nova', 'lurker', 'kingCrab', 'kingOcto', 'imugi']);
// 도감 몬스터 칸의 묶음: 마을마다 하나, 끝에 어느 마을에나 나오는 것(대장 · 단계 몹). 길(ROAD)에 없는 마을은 보이지도 세지도 않는다
const MONSTERS_ANY = ['elite', 'hopper', 'starbug', 'bat'];
const MONSTERS_SHORE = FOUND_MONSTERS.slice(FOUND_MONSTERS.indexOf('fish'));
// 그 마을의 몹이 먼저, 막 보스 셋이 끝에 1막부터 차례로
const monstersInOrder = (id, kinds) => { const bosses = NIGHTS[id].acts.map(act => act.boss); return Object.freeze({ id, kinds: Object.freeze([...kinds.filter(kind => !bosses.includes(kind)), ...bosses]) }); };
export const MONSTER_GROUPS = Object.freeze([
  monstersInOrder('orchard', FOUND_MONSTERS.filter(kind => !MONSTERS_SHORE.includes(kind) && !MONSTERS_ANY.includes(kind))),
  monstersInOrder('shore', MONSTERS_SHORE),
  Object.freeze({ id: 'any', kinds: Object.freeze(MONSTERS_ANY) }),
].filter(group => group.id === 'any' || ROAD.includes(group.id)));
export const SHOWN_MONSTERS = Object.freeze(MONSTER_GROUPS.flatMap(group => group.kinds));
export const MONSTER_NAMES = Object.freeze({ moth: '나방', biter: '이빨벌레', lump: '돌덩이', gnawer: '등대벌레', burr: '밤송이', apple: '썩은 사과', worm: '애벌레', owl: '도둑 부엉이', elite: '대장', kingBurr: '왕밤송이', beetle: '장수풍뎅이', ...GROWTH_COPY.enemies });
// v0.28 써 본 아이템 = 주워 쓰는 무기 · 속성 · 장비 · 마을 아이템 · 전설(v0.27까지의 옛 무기 iceField · zapField · mine은 없어졌다)
export const FOUND_ITEMS = Object.freeze([
  ...KIT_WEAPONS.map(item => item.id), ...KIT_ELEMENTS.map(item => item.id),
  ...ITEMS.filter(item => !item.instant && item.cat !== 'weapon').map(item => item.id), ...Object.values(KIT_LEGENDS),
]);
// v0.28 진화 도감: 무기 × 속성('top:thunder')
export const FOUND_FUSIONS = Object.freeze(KIT_WEAPONS.flatMap(item => KIT_ELEMENTS.map(el => `${item.id}:${el.id}`)));
// v0.27 둘째 진화는 '무기:b'(첫째는 예전 열쇠 그대로라 옛 저장이 이어진다)
const FOUND_EVOLUTIONS = [...EVOLUTIONS.map(item => item.weapon), ...EVOLUTIONS_B.map(item => `${item.weapon}:b`)];
const CHARACTER_IDS = ['pio', 'daol', 'dodam'];
const charBlank = () => ({ runs: 0, clears: 0, fastestDawn: null, bestLevel: 0, bestRank: null, bestScore: 0 });
const RANK_ORDER = ['D', 'C', 'B', 'A', 'S'];
const flagsOf = (ids, raw) => Object.fromEntries(ids.map(id => [id, Boolean(raw?.[id])]));

export function defaultProfile() {
  return {
    version: 1,
    runs: 0,
    clears: 0,
    tutorialDone: false,
    totalRescued: 0,
    windows: 0,
    met: Object.fromEntries(NAMED_IDS.map(id => [id, false])),
    records: { fastestDawn: null, maxLine: 0, maxBurstKills: 0, goldReturns: 0, maxK: 0 },
    settings: { music: true, sfx: true, shake: true, vibrate: true, numbers: true }, // v0.20 진동(햅틱) · v0.31 피해 숫자
    history: [],
    // v0.13 가산 필드: 밤별 기록
    nights: Object.fromEntries(NIGHT_IDS.map(id => [id, nightBlank()])),
    // v0.12 가산 필드(이전 저장은 빈 값으로 시작한다. 소급 점등하지 않는다)
    gold: Object.fromEntries(CODEX_GOLD.map(id => [id, false])),
    events: Object.fromEntries(EVENT_IDS.map(id => [id, false])),
    lastEvent: null,
    tips: {},
    // v0.19 도감·캐릭터 기록
    found: { evolutions: flagsOf(FOUND_EVOLUTIONS), monsters: flagsOf(FOUND_MONSTERS), items: flagsOf(FOUND_ITEMS), fusions: flagsOf(FOUND_FUSIONS) },
    characters: Object.fromEntries(CHARACTER_IDS.map(id => [id, charBlank()])),
    // v0.20 도전 과제·칭호·깊은 밤 기록 · v0.32 시작 아이템(last = 마지막으로 산 묶음, 단추 하나로 다시 담는다)
    achievements: {},
    rankA: 0,
    startItems: { last: [] },
    title: null,
    deep: Object.fromEntries(NIGHT_IDS.map(id => [id, { runs: 0, clears: 0, bestRank: null, bestScore: 0 }])),
    // v0.27 스테이지 단계(밤마다 best = 깬 가장 높은 단계 0~5, sel = 고른 단계)와 불씨 능력(last = 지난 판 첫 창에 나온 것, got = 골라 본 것)
    steps: Object.fromEntries(NIGHT_IDS.map(id => [id, stepBlank()])),
    night: 'orchard', // v0.33 시작 화면에서 고른 마을
    embers: { last: [], got: {} },
    kit: { last: [] }, // v0.28 지난 판 첫 창에 나온 무기(다음 판에서는 다른 무기부터)
    // v0.21 판 밖 성장(엽전·마을 식구·훈련·봉인 무기·건물)
    meta: saveMetaNormalize(null, {}),
  };
}

// ── v0.21 판 밖 성장 저장(Core-M, 설계 §2.7: 가산 필드 profile.meta) ──
// meta = { shards(엽전), earnedTotal, spentTotal, people(마을 식구), train: { 공통 heart … revive + 특기 pioRate … dodamExtra }, weapons: { pio: { found, open }, daol, dodam },
//          buildings: { training, forge, tower }, seen: {}, forge: { pio: { [무기 id]: ★ }, daol, dodam }(v0.22 대장간 강화) }
// - 옛 저장(v0.20까지, meta 없음)은 엽전 0·훈련 0·봉인 무기 잠김으로 시작한다(새 체계를 처음부터 겪게). 마을 식구만 totalRescued로 잇는다.
// - weapons: found = 봉인 상자를 등대에 맡긴(찾은) 무기, open = 대장간에서 푼 무기(푼 무기는 찾은 무기다). 봉인 표(WEAPON_SEALS) 순서로 둔다.
// - forge(v0.22 §6): 캐릭터마다 벼린 무기의 ★(1~META.forge.max). 처음 무기·봉인 표 무기만 남기고 0은 뺀다(옛 저장은 빈 칸 = 모두 0).
// - buildings: 훈련장 = 한 판 뒤, 망루 = 새벽을 한 번 맞은 뒤(저장 플래그가 없어도 기록이 조건을 채웠으면 열린 것으로 본다: 옛 저장도
//   판을 했으면 훈련장, 새벽을 봤으면 망루가 열려 있다). 대장간 = 판 안에서 대장장이 모루를 구해 맡긴 뒤(요약 moruRescued, PM 결정 D1)
//   — 기록으로는 알 수 없어 저장 플래그만 본다. 봉인 발견(found)은 대장간이 닫혀 있어도 남는다.
const SAVE_META_BUILDINGS = Object.freeze(['training', 'forge', 'tower']);
function saveMetaNormalize(raw, profile) {
  const num = value => (Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0);
  const m = raw && typeof raw === 'object' ? raw : null;
  // v0.28 함께 쓰는 무기: 캐릭터마다 따로 풀던 무기를 모두가 함께 쓴다. weapons에는 전설만 남고, pool = 봉인 상자로 찾은 무기.
  // 옛 저장이 풀어 둔 무기의 값과 없어진 무기의 ★ 값은 엽전으로 돌려준다(refund = 아직 알리지 않은 몫). 옛 칸이 사라지므로 두 번 돌려주지 않는다
  let refund = 0;
  const listOf = value => (Array.isArray(value) ? value : []);
  const pool = new Set(listOf(m?.pool));
  const weapons = {};
  for (const char of CHARACTER_IDS) {
    const legend = KIT_LEGENDS[char];
    const open = listOf(m?.weapons?.[char]?.open);
    const found = [...listOf(m?.weapons?.[char]?.found), ...open];
    for (const id of new Set(open)) if (id !== legend) refund += WEAPON_SEALS[char].seals.find(seal => seal.id === id)?.cost || 0;
    for (const id of found) pool.add(id);
    weapons[char] = { found: found.includes(legend) ? [legend] : [], open: open.includes(legend) ? [legend] : [] };
  }
  const { stars, lost } = saveForgeStars(m?.forge);
  refund += lost;
  const buildings = {
    training: Boolean(m?.buildings?.training) || num(profile?.runs) > 0,
    forge: Boolean(m?.buildings?.forge),
    tower: Boolean(m?.buildings?.tower) || num(profile?.clears) > 0,
  };
  const seen = m?.seen && typeof m.seen === 'object' ? Object.fromEntries(Object.keys(m.seen).slice(0, 40).map(key => [key, Boolean(m.seen[key])])) : {};
  return {
    shards: num(m?.shards) + refund,
    earnedTotal: num(m?.earnedTotal),
    spentTotal: Math.max(0, num(m?.spentTotal) - refund),
    refund: num(m?.refund) + refund,
    people: m ? num(m.people) : num(profile?.totalRescued),
    train: metaTrainLevels(m?.train),
    weapons,
    buildings,
    seen,
    pool: KIT_SALE.filter(id => pool.has(id)), // 무기 상자로 만나 본 무기: 대장간에서 반값
    arms: saveArms(m, profile, pool),
    evo: Math.min(META.evo.costs.length, num(m?.evo)), // v0.36 산 진화 횟수(evoLimit)
    forge: stars,
  };
}

// v0.36 대장간에서 산 무기(arms). 옛 저장에는 이 칸이 없다: 그때 쓰던 무기(깬 단계 · 무기 상자 · 캐릭터 무기)는 모두 산 것으로 잇는다. 뺏지 않는다
const SAVE_OLD_STEP = Object.freeze({ hoop: 1, flail: 1, bubble: 2, meteor: 3, ringshot: 99, flamer: 99, lamp: 99 }); // v0.35까지 이 단계를 깨면 열리던 무기. 나머지는 처음부터 나왔다(99 = v0.39에 새로 생긴 무기)
function saveArms(m, profile, pool) {
  if (m && Array.isArray(m.arms)) return KIT_SALE.filter(id => m.arms.includes(id));
  if (!(Number(profile?.runs) > 0)) return [];
  const top = Math.max(...NIGHT_IDS.map(id => stepNormalize(profile, id).best));
  return KIT_SALE.filter(id => pool.has(id) || (SAVE_OLD_STEP[id] || 0) <= top);
}
// 한 판에 진화할 수 있는 수. 마지막 것까지 사면 제한이 없다
export function evoLimit(profile) {
  const bought = profile.meta?.evo || 0;
  return bought >= META.evo.costs.length ? Infinity : META.evo.base + bought;
}

// 그 캐릭터가 대장간에서 벼릴 수 있는 무기 id 전부(전설 포함). 실제로 벼리려면 열려 있어야 한다(growth.forgeCost).
export function saveForgeIds(char) {
  return CHARACTER_IDS.includes(char) ? kitForgeIds(char) : [];
}
// 대장간 ★ { [무기 id]: ★ }. v0.27까지는 캐릭터마다 따로였다: 한 표로 합치고, 이름이 바뀐 무기(mine → landmine)는 옮기고, 없어진 무기의 값은 돌려준다
function saveForgeStars(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const old = CHARACTER_IDS.filter(char => src[char] && typeof src[char] === 'object');
  const merged = {};
  let lost = 0;
  for (const list of old.length ? old.map(char => src[char]) : [src]) {
    for (const [key, value] of Object.entries(list)) {
      const star = Math.max(0, Math.min(META.forge.max, Math.floor(Number(value)) || 0));
      const id = key === 'mine' ? 'landmine' : key;
      if (id === 'iceField' || id === 'zapField') lost += META.forge.refund.slice(0, star).reduce((sum, cost) => sum + cost, 0);
      else merged[id] = Math.max(merged[id] || 0, star);
    }
  }
  return { stars: metaForgeStars(merged, [...KIT_WEAPONS.map(item => item.id), ...Object.values(KIT_LEGENDS)]), lost };
}
// 돌려준 엽전 알림을 본 것으로 적는다(마을 화면)
export function clearRefund(profile) {
  const next = normalizeProfile(JSON.parse(JSON.stringify(profile)));
  next.meta.refund = 0;
  return next;
}

// 판 결과를 성장에 더한다(applyRun 안, 이번 판이 반영된 next에). 엽전(shards)은 sim 요약의 shards(없으면 shardsFor(summary), 같은 계산),
// 마을 식구(people)는 맡긴 주민 수, 찾은 봉인은 요약 seals(그 판 캐릭터의 봉인 표에 있는 것만). 결과 화면용 growth를 돌려준다:
// { shards(이번 판 엽전), parts, people(이번 판 마을 식구), newSeals(처음 찾은 봉인), opened(이번에 열린 건물), balance(지금 엽전), peopleTotal }
function saveGrowthRun(next, summary, stepUp = null, heroUp = null) {
  const meta = next.meta;
  const given = summary.shards;
  const run = given && Number.isFinite(given.total) && Array.isArray(given.parts) ? given : shardsFor(summary);
  // v0.32 이 밤을 처음 깼다: 보너스 한 번(v0.33 마을마다 따로)
  // v0.33 이미 깬 밤이라도 이 캐릭터로는 처음이면 작은 보너스
  const bonus = stepUp ? stepFirstBonus(stepUp.night, stepUp.cleared) : heroUp ? heroUp.bonus : 0;
  const extra = stepUp ? { id: 'stepFirst', night: stepUp.night, n: stepUp.cleared, amount: bonus } : heroUp ? { id: 'heroFirst', night: heroUp.night, n: heroUp.step, amount: bonus } : null;
  const shards = bonus ? { total: run.total + bonus, parts: [...run.parts, extra] } : run;
  const earned = Math.max(0, Math.floor(shards.total));
  meta.shards += earned;
  meta.earnedTotal += earned;
  const people = Math.max(0, Math.floor(Number(summary.banked) || 0));
  meta.people += people;
  const char = CHARACTER_IDS.includes(summary.character) ? summary.character : 'pio';
  const legend = KIT_LEGENDS[char];
  const weapons = meta.weapons[char];
  const newSeals = [];
  for (const id of new Set(Array.isArray(summary.seals) ? summary.seals : [])) {
    if (id === legend ? !weapons.found.includes(id) : KIT_SALE.includes(id) && !meta.pool.includes(id) && !meta.arms.includes(id)) newSeals.push(id);
  }
  if (newSeals.includes(legend)) weapons.found = [legend];
  meta.pool = KIT_SALE.filter(id => meta.pool.includes(id) || newSeals.includes(id));
  const before = { ...meta.buildings };
  meta.buildings.training = true; // 한 판을 마쳤다
  meta.buildings.forge = before.forge || Boolean(summary.moruRescued || summary.named?.includes('moru')); // 대장장이 모루를 맡긴 판
  meta.buildings.tower = before.tower || summary.result === 'dawn' || next.clears > 0;
  const opened = SAVE_META_BUILDINGS.filter(id => meta.buildings[id] && !before[id]);
  return { shards: earned, parts: shards.parts.map(part => ({ ...part })), people, newSeals, opened, balance: meta.shards, peopleTotal: meta.people };
}

// 그 밤을 처음 깼을 때 받는 엽전(시작 화면의 보상 줄도 이것을 읽는다)
export const stepFirstBonus = (night, step) => (META.shards.stepFirst[night] || META.shards.stepFirst.orchard)[step - 1] || 0;

// 깬 밤을 다른 캐릭터로 처음 깼을 때(10 단위)
export const stepHeroBonus = (night, step) => Math.round((stepFirstBonus(night, step) * META.shards.stepHero) / 10) * 10;

// ── v0.27 스테이지 단계 ──
// by = 캐릭터마다 깬 단계 목록(v0.33 밤마다 누구로 깼는지)
const stepBlank = () => ({ best: 0, sel: 1, by: Object.fromEntries(CHARACTER_IDS.map(id => [id, []])) });
export const stepHeroes = (profile, night, step) => CHARACTER_IDS.filter(id => Boolean(profile.steps?.[night]?.by?.[id]?.includes(step)));
const STEP_HERO = Object.freeze({ weaver: 'daol', builder: 'dodam' });
// 저장된 목록을 다듬는다. 목록이 없던 때의 저장은 남아 있는 판 기록에서 찾는다(못 찾은 밤은 비워 둔다)
function stepByNormalize(raw, id, best) {
  const saved = raw.steps?.[id]?.by;
  const lists = Object.fromEntries(CHARACTER_IDS.map(char => [char, new Set()]));
  const put = (char, n) => { if (lists[char] && Number.isInteger(n) && n >= 1 && n <= best) lists[char].add(n); };
  if (saved && typeof saved === 'object') {
    for (const char of CHARACTER_IDS) for (const n of Array.isArray(saved[char]) ? saved[char] : []) put(char, n);
  } else {
    for (const run of Array.isArray(raw.history) ? raw.history : []) {
      if (run && run.result === 'dawn' && (run.night || 'orchard') === id) put(run.char || STEP_HERO[run.experiment] || 'pio', run.step || 1);
    }
  }
  return Object.fromEntries(CHARACTER_IDS.map(char => [char, [...lists[char]].sort((a, b) => a - b)]));
}
// 옛 저장(단계 없음): 새벽을 맞은 적이 있으면 1단계를 깬 것, 깊은 밤 새벽이 있으면 5단계까지 깬 것으로 잇는다. 고른 단계는 새로 열린 단계
function stepNormalize(raw, id) {
  const whole = value => (Number.isFinite(Number(value)) ? Math.max(0, Math.min(STEP_MAX, Math.floor(Number(value)))) : 0);
  const old = raw.steps && raw.steps[id];
  if (old && typeof old === 'object') {
    const best = whole(old.best);
    return { best, sel: Math.max(1, Math.min(best + 1, STEP_MAX, whole(old.sel) || 1)), by: stepByNormalize(raw, id, best) };
  }
  const best = whole(raw.deep?.[id]?.clears) > 0 ? STEP_MAX : whole(raw.nights?.[id]?.clears) > 0 ? 1 : 0;
  return { best, sel: Math.min(STEP_MAX, best + 1), by: stepByNormalize(raw, id, best) };
}
// ── v0.33 마을을 잇는 길 ── 과수원 1 → 갯마을 1 → 과수원 2 → …(config ROAD).
// 마을의 s단계는 앞 마을의 s단계를 깼고 모든 마을의 s−1단계를 깼으면 열린다. 이미 깬 밤은 언제든 다시 간다.
export function stepCleared(profile, night = 'orchard') {
  return profile.steps?.[night]?.best || 0;
}
export function stepUnlocked(profile, night, step) {
  const best = stepCleared(profile, night);
  if (step >= 1 && step <= best) return true;
  const index = NIGHT_IDS.indexOf(night);
  if (index < 0 || step !== best + 1 || step > STEP_MAX) return false;
  if (index > 0 && stepCleared(profile, NIGHT_IDS[index - 1]) < step) return false;
  return NIGHT_IDS.every(id => stepCleared(profile, id) >= step - 1);
}
// 그 마을에서 열린 가장 높은 단계(0 = 아직 못 가는 마을)
export function stepOpen(profile, night = 'orchard') {
  const best = stepCleared(profile, night);
  return stepUnlocked(profile, night, best + 1) ? best + 1 : best;
}
// 길에서 다음에 깰 밤 { night, step }. 다 깼으면 null
export function roadNext(profile) {
  for (let step = 1; step <= STEP_MAX; step += 1) for (const night of NIGHT_IDS) if (stepCleared(profile, night) < step) return { night, step };
  return null;
}
// 시작 화면에서 고른 밤(마을과 단계). 프로필을 바로 고친다. 잠긴 칸이면 그대로 둔다
export function selectNight(profile, night, step = null) {
  const to = step || profile.steps[night]?.sel || 1;
  if (!stepUnlocked(profile, night, to)) return profile;
  profile.night = night;
  profile.steps[night].sel = to;
  return profile;
}
// 여러 마을 가운데 가장 많이 깬 단계(단계로 열리는 불씨 능력)
export const stepTop = profile => Math.max(0, ...NIGHT_IDS.map(id => stepCleared(profile, id)));
// 이번 판의 불씨 능력 옵션(core/embers.js): 깬 단계만큼 열린 능력, 지난 판 첫 창에 나온 것은 되도록 뺀다
export function emberOptions(profile) {
  if (!profile.tutorialDone) return null;
  return { open: emberOpenIds(stepTop(profile)), avoid: [...(profile.embers?.last || [])] };
}

// v0.28 주워 쓰는 판의 옵션(core/kit.createDraft): 산 무기, 지난 판 첫 창에 나온 무기는 뒤로, 한 판에 진화할 수 있는 수
export function draftOptions(profile) {
  return { open: kitOpenIds(profile.meta?.arms || []), avoid: [...(profile.kit?.last || [])], evoMax: evoLimit(profile) };
}

export function normalizeProfile(raw) {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object' || raw.version !== 1) return base;
  const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : fallback);
  return saveRoad({
    version: 1,
    runs: num(raw.runs),
    clears: num(raw.clears),
    tutorialDone: Boolean(raw.tutorialDone),
    totalRescued: num(raw.totalRescued),
    windows: Math.min(16, raw.windows == null ? windowsLit(num(raw.totalRescued)) : num(raw.windows)),
    met: Object.fromEntries(NAMED_IDS.map(id => [id, Boolean(raw.met?.[id])])),
    records: {
      fastestDawn: raw.records?.fastestDawn == null ? null : num(raw.records.fastestDawn, null),
      maxLine: num(raw.records?.maxLine),
      maxBurstKills: num(raw.records?.maxBurstKills),
      goldReturns: num(raw.records?.goldReturns),
      maxK: num(raw.records?.maxK),
    },
    settings: {
      music: raw.settings?.music !== false,
      sfx: raw.settings?.sfx !== false,
      shake: raw.settings?.shake !== false,
      vibrate: raw.settings?.vibrate !== false,
      numbers: raw.settings?.numbers !== false,
    },
    history: Array.isArray(raw.history) ? raw.history.filter(entry => entry && typeof entry === 'object').slice(-SAVE_HISTORY_MAX) : [],
    gold: Object.fromEntries(CODEX_GOLD.map(id => [id, Boolean(raw.gold?.[id])])),
    events: Object.fromEntries(EVENT_IDS.map(id => [id, Boolean(raw.events?.[id])])),
    lastEvent: EVENT_IDS.includes(raw.lastEvent) ? raw.lastEvent : null,
    tips: raw.tips && typeof raw.tips === 'object' ? Object.fromEntries(Object.keys(raw.tips).slice(0, 40).map(key => [key, true])) : {},
    nights: Object.fromEntries(NIGHT_IDS.map(id => {
      const n = raw.nights?.[id] || {};
      return [id, { runs: num(n.runs), clears: num(n.clears), goldBest: num(n.goldBest), maxK: num(n.maxK), lastEvent: typeof n.lastEvent === 'string' ? n.lastEvent : null }];
    })),
    found: { evolutions: flagsOf(FOUND_EVOLUTIONS, raw.found?.evolutions), monsters: flagsOf(FOUND_MONSTERS, raw.found?.monsters), items: flagsOf(FOUND_ITEMS, raw.found?.items), fusions: flagsOf(FOUND_FUSIONS, raw.found?.fusions) },
    achievements: Object.fromEntries(Object.keys(raw.achievements || {}).filter(id => ACHIEVEMENT_BY_ID[id] && raw.achievements[id]).map(id => [id, true])),
    rankA: num(raw.rankA),
    startItems: { last: Array.isArray(raw.startItems?.last) ? [...new Set(raw.startItems.last.filter(id => START_ITEM_BY_ID[id]))].slice(0, START_SHOP.max) : [] },
    title: typeof raw.title === 'string' ? raw.title.slice(0, 20) : null,
    deep: Object.fromEntries(NIGHT_IDS.map(id => {
      const d = raw.deep?.[id] || {};
      return [id, { runs: num(d.runs), clears: num(d.clears), bestRank: ['D', 'C', 'B', 'A', 'S'].includes(d.bestRank) ? d.bestRank : null, bestScore: num(d.bestScore) }];
    })),
    characters: Object.fromEntries(CHARACTER_IDS.map(id => {
      const c = raw.characters?.[id] || {};
      return [id, { runs: num(c.runs), clears: num(c.clears), fastestDawn: c.fastestDawn == null ? null : num(c.fastestDawn, null), bestLevel: num(c.bestLevel), bestRank: RANK_ORDER.includes(c.bestRank) ? c.bestRank : null, bestScore: num(c.bestScore) }];
    })),
    steps: Object.fromEntries(NIGHT_IDS.map(id => [id, stepNormalize(raw, id)])),
    night: NIGHT_IDS.includes(raw.night) ? raw.night : 'orchard',
    embers: {
      last: Array.isArray(raw.embers?.last) ? raw.embers.last.filter(id => EMBER_BY_ID[id]).slice(0, 6) : [],
      got: Object.fromEntries(Object.keys(raw.embers?.got || {}).filter(id => EMBER_BY_ID[id]).map(id => [id, Math.max(1, num(raw.embers.got[id], 1))])),
    },
    kit: { last: Array.isArray(raw.kit?.last) ? raw.kit.last.filter(id => KIT_WEAPON_BY_ID[id]).slice(0, 9) : [] },
    // v0.21 성장: 옛 저장은 마을 식구 = totalRescued, 나머지 0(saveMetaNormalize)
    meta: saveMetaNormalize(raw.meta, raw),
  });
}
// 골라 둔 단계가 이제 잠긴 칸이면(길 사이에 새 마을이 생겼다) 길에서 다음에 깰 밤을 고른다. 다른 마을의 골라 둔 단계도 열린 데까지로 맞춘다
function saveRoad(profile) {
  const ahead = profile.steps[profile.night].sel > Math.max(1, stepOpen(profile, profile.night));
  for (const id of NIGHT_IDS) profile.steps[id].sel = Math.max(1, Math.min(stepOpen(profile, id), profile.steps[id].sel));
  const next = ahead ? roadNext(profile) : null;
  return next ? selectNight(profile, next.night, next.step) : profile;
}

// 갈 수 있는 마을인가(1단계가 열렸나). 튜토리얼 전에는 과수원뿐이다
export function isUnlocked(profile, night) {
  return night === 'orchard' || Boolean(profile.tutorialDone && stepOpen(profile, night));
}

// v0.20 깊은 밤(어려움): 그 밤에서 새벽을 한 번 맞으면 열린다. 튜토리얼 첫 판은 언제나 보통.
export function isDeepUnlocked(profile, night) {
  return Boolean(profile.tutorialDone) && (profile.nights?.[night]?.clears || 0) > 0;
}

export { unlockedStartGifts, achievementList };

// 추천 밤: 길에서 다음에 깰 밤. 다 깼으면 마지막으로 간 마을
export function recommendNight(profile) {
  const next = roadNext(profile);
  if (next) return next.night;
  const last = [...(profile.history || [])].reverse().find(entry => entry && NIGHT_IDS.includes(entry.night));
  return last ? last.night : 'orchard';
}

// 판 계획(밤까지 포함). 튜토리얼 첫 판은 언제나 과수원이다. 잠긴 밤을 고르면 과수원으로 간다
export function planRun(profile, night = null) {
  if (!profile.tutorialDone) return { night: 'orchard', firstNight: true, event: null, slot80: 'dodam', firstVisit: false };
  const pick = night && isUnlocked(profile, night) ? night : night ? 'orchard' : recommendNight(profile);
  return { night: pick, ...planNight(profile, pick), firstVisit: !profile.nights?.[pick]?.runs };
}

// 다음 판 계획: 튜토리얼 첫 판에는 사건이 없다. 그다음은 그 밤의 사건표(NIGHTS.events) 차례로 안 본 것부터, 다 봤으면 본 지 가장 오래된 것.
// 80초 슬롯: 장날 판은 도담(랑은 진행자). 도담의 등대 포가 없으면 균형 봇 클리어가 27/30 → 8/30으로 무너진다(A/B 30시드).
// 손주들 판은 지금까지의 손주들 판 수로 랑·도담이 번갈아 나온다. 새로 만나는 얼굴은 튜토리얼 뒤 판마다 1명 이하다(랑은 장날에서 처음).
export function planNight(profile, night = 'orchard') {
  if (!profile.tutorialDone) return { firstNight: true, event: null, slot80: 'dodam' };
  const list = NIGHTS[night].events;
  const event = list.length ? list.find(id => !profile.events[id]) || eventDue(profile, list) : null; // v0.35 항해하는 마을에는 사건표가 없다
  const kidsNights = (profile.history || []).filter(entry => entry && entry.event === 'grandkids').length;
  const slot80 = NIGHTS[night].voyage ? null : event === 'market' ? 'dodam' : kidsNights % 2 === 0 ? 'rang' : 'dodam';
  return { firstNight: false, event, slot80 };
}

// 본 지 가장 오래된 사건. 기록에 없는 것끼리는 표의 차례대로(마지막에 본 것은 뺀다)
function eventDue(profile, list) {
  const seen = (profile.history || []).map(entry => (entry ? entry.event : null));
  const last = profile.lastEvent ?? profile.nights?.orchard?.lastEvent;
  const age = id => (id === last ? seen.length : seen.lastIndexOf(id));
  return list.reduce((best, id) => (age(id) < age(best) ? id : best));
}

// v0.31 이름이 바뀐 무기 id(벌집 → 비눗방울): 옛 저장의 열린 무기 · 강화 · 도감 칸을 그대로 잇는다
const saveRename = text => text.replaceAll('"hive"', '"bubble"').replaceAll('"hive:', '"bubble:');
export function loadProfile(storage) {
  try {
    return normalizeProfile(JSON.parse(saveRename(storage.getItem(SAVE_KEY) || 'null')));
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(storage, profile) {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

// 예전 저장(창문 필드 없음)을 옮길 때만 쓰는 환산: 누적 구조 2.5명당 한 칸, 최대 16칸.
export const windowsLit = totalRescued => Math.min(16, Math.floor(Math.min(40, totalRescued) / 2.5));
// 한 판에 켜지는 창문: 맡긴 4명당 한 칸, 최대 6칸(마을이 한 판 만에 다 밝아지지 않게).
export const windowsForRun = banked => (banked > 0 ? Math.min(6, Math.ceil(banked / 4)) : 0);
export const WINDOW_TOTAL = 16;

const NAMED_NAME = { bori: '보리 할머니', dodam: '대장장이 도담', rang: '악사 랑', nuri: '누리', neoul: '뱃사공 너울', moru: GROWTH_COPY.moru.name };
// 금빛 도감 칸: 이름과 "아직 어두울 때" 보여 줄 여는 방법
const GOLD_INFO = {
  split: { hint: '탄환이 있을 때 대폭발' },
  tailLantern: { hint: '꼬리 등불이 있을 때 대폭발' },
  knot: { hint: '매듭이 있을 때 대폭발' },
  echo: { hint: '연속 폭발이 있을 때 대폭발' },
  bread: { hint: '보리 할머니와 대폭발' },
  cannon: { hint: '도담과 대폭발' },
  lullaby: { hint: '랑과 대폭발' },
};
const goldName = id => (GOLD_CARDS.find(card => card.base === id || card.gift === id) || {}).name || id;

// 쓰러진 원인별 한 줄(새 문장 afterlight-v019-new-copy.md §14). 원인이 분명하면 캐릭터 힌트보다 먼저 쓴다(PM §13).
const DEFEAT_HINT = {
  biter: '이빨벌레는 줄 맨 뒤 주민을 노립니다.',
  biterDash: '이빨벌레는 줄 맨 뒤 주민을 노립니다.',
  slam: '빨간 원이 다 차기 전에 빠져나오세요.',
  ash: '빨간 원이 다 차기 전에 빠져나오세요.',
  spine: '밤송이가 부풀면 곧 가시를 쏩니다.',
  burr: '밤송이가 부풀면 곧 가시를 쏩니다.',
  apple: '썩은 사과를 잡으면 애벌레 3마리가 튀어나옵니다.',
  worm: '썩은 사과를 잡으면 애벌레 3마리가 튀어나옵니다.',
  kingBurrRoll: '왕밤송이가 구를 때는 옆으로 피하세요.',
  kingBurr: '왕밤송이가 구를 때는 옆으로 피하세요.',
  charge: '장수풍뎅이는 석등에 부딪히면 기절합니다.',
  leap: '보스가 뛰어오르면 멈추지 말고 달리세요.',
  skyStar: '별똥별은 빨간 원 안에 떨어집니다.', // v0.27 3단계 별똥별 밤
  twister: '회오리바람은 붉은 길을 따라 지나갑니다. 길 밖으로 나가세요.', // v0.39 2단계 폭풍우 치는 밤
  lighthouse: '등대벌레가 등대를 갉아먹었습니다. 보이면 먼저 잡으세요.',
  // v0.26 나방 떼(오너 테스트 #6에서 쓰러진 까닭): 등대 불길(flare.js)로 이어 준다
  moth: '나방이 많으면 등대로 끌고 가서 한 번에 잡으세요.',
};

// 판 결과를 기억에 반영하고, 결과 화면의 세 줄(오늘 구한 사람 / 마을에서 달라진 것 / 다음 판 훅)을 만든다.
export function applyRun(profile, summary) {
  const next = normalizeProfile(JSON.parse(JSON.stringify(profile)));
  const beforeWindows = next.windows;
  const metBefore = { ...next.met };
  const newlyMet = summary.named.filter(id => !next.met[id]);
  next.runs += 1;
  next.tutorialDone = true;
  next.totalRescued += summary.banked;
  next.windows = Math.min(WINDOW_TOTAL, next.windows + windowsForRun(summary.banked));
  for (const id of summary.named) next.met[id] = true;
  if (summary.result === 'dawn') {
    next.clears += 1;
    next.records.fastestDawn = next.records.fastestDawn === null ? summary.time : Math.min(next.records.fastestDawn, summary.time);
  }
  const lineRecord = summary.maxLine > next.records.maxLine;
  const burstRecord = summary.maxBurstKills > next.records.maxBurstKills;
  next.records.maxLine = Math.max(next.records.maxLine, summary.maxLine);
  next.records.maxBurstKills = Math.max(next.records.maxBurstKills, summary.maxBurstKills);
  const afterWindows = next.windows;

  const names = summary.named.filter(id => id !== 'nuri').map(id => NAMED_NAME[id]);
  const rescued = summary.result === 'dawn'
    ? `누리와 주민 ${summary.banked}명${names.length ? ` · ${names.join(', ')}` : ''}`
    : `주민 ${summary.banked}명${names.length ? ` · ${names.join(', ')}` : ''}`;
  const changes = [];
  if (newlyMet.length) {
    const list = newlyMet.map(id => NAMED_NAME[id]);
    changes.push(`${list.join(', ')} 합류`);
  }
  if (afterWindows > beforeWindows) changes.push(`불 켜진 집 +${afterWindows - beforeWindows}`);
  if (lineRecord) changes.push(`최고 기록: 한 번에 ${summary.maxLine}명`);
  if (burstRecord && summary.maxBurstKills >= 5) changes.push(`최고 기록: 폭발 한 번에 ${summary.maxBurstKills}마리`);
  let hook;
  if (afterWindows < WINDOW_TOTAL && summary.result === 'dawn' && next.met.dodam && next.met.rang) hook = `불 꺼진 집이 ${WINDOW_TOTAL - afterWindows}채 남았습니다`;
  else if (!next.met.dodam) hook = '과수원 동쪽에 아직 누군가 남아 있습니다';
  else if (!next.met.rang) hook = '과수원 서쪽에 아직 누군가 남아 있습니다';
  else if (summary.result !== 'dawn') hook = '장수풍뎅이는 석등에 부딪히면 기절합니다';
  else if (summary.maxBurstKills < 40) hook = '적을 등대로 끌고 가면 한 번에 많이 잡을 수 있습니다';
  else hook = `최단 기록 ${formatTime(next.records.fastestDawn)}`;
  next.history = [...next.history, { at: Date.now(), result: summary.result, time: summary.time, banked: summary.banked, maxLine: summary.maxLine, maxBurstKills: summary.maxBurstKills, golds: summary.golds || 0, event: summary.event?.id || null, ...(summary.experiment ? { experiment: summary.experiment.id, verb: verbRecord(summary) } : {}), ...(summary.weapons && Object.keys(summary.weapons).length ? { weapons: summary.weapons } : {}), ...saveRunRecord(summary) }].slice(-SAVE_HISTORY_MAX);
  const village = { windowsBefore: beforeWindows, windowsAfter: afterWindows, windowsTotal: WINDOW_TOTAL, met: { ...next.met }, newlyMet, metBefore };

  // ── v0.12: 금빛 도감·사건·기록 ──
  const goldBefore = { ...next.gold };
  const eventsBefore = { ...next.events };
  for (const id of [...(summary.evolved || []), ...(summary.goldGifts || [])]) if (id in next.gold) next.gold[id] = true;
  if (summary.event) {
    next.events[summary.event.id] = true;
    next.lastEvent = summary.event.id;
  }
  for (const key of summary.tipsNew || []) next.tips[key] = true;
  const goldRecord = (summary.golds || 0) > next.records.goldReturns;
  next.records.goldReturns = Math.max(next.records.goldReturns, summary.golds || 0);
  next.records.maxK = Math.max(next.records.maxK, summary.maxK || 0);
  const codex = {
    gold: CODEX_GOLD.map(id => ({ id, name: goldName(id), lit: next.gold[id], new: next.gold[id] && !goldBefore[id], hint: GOLD_INFO[id].hint })),
    events: EVENT_IDS.map(id => ({ id, name: EVENTS[id].name, lit: next.events[id], new: next.events[id] && !eventsBefore[id] })),
  };
  codex.goldLit = codex.gold.filter(item => item.lit).length;
  codex.goldTotal = CODEX_GOLD.length;
  codex.eventsSeen = codex.events.filter(item => item.lit).length;
  codex.eventsTotal = EVENT_IDS.length;
  const scene = sceneLine(summary);
  const nextLine = nextGoal(next, codex);
  // 실험 판은 그 실험의 핵심 동작으로 힌트를 준다(나방은 사격으로 안 잡힌다)
  const EXP_HINT = {
    thread: '실이 길면 한 번은 실이 대신 끊어집니다.',
    graze: '불씨가 모이면 손을 떼세요.',
    // v0.17 다올 · v0.18 도담(UI 팀 보고: 일반 힌트가 나왔다)
    weaver: '적을 장판 위로 끌고 다니세요.',
    builder: '포탑은 적이 오는 길에 세우세요.',
  };
  // 원인이 분명하면 원인 문장이 먼저, 캐릭터 힌트는 그다음, 마지막이 기본 문장(PM §13)
  const defeatHint = summary.result === 'dawn' ? null : (summary.voyage && (UV_DEFEAT[summary.deathCause] || UV_DEFEAT_ANY)) || DEFEAT_HINT[summary.deathCause] || (summary.experiment && EXP_HINT[summary.experiment.id]) || '적이 많으면 등대로 끌고 가서 한 번에 잡으세요.';
  const records = { golds: summary.golds || 0, goldBest: next.records.goldReturns, goldRecord, maxBurst: summary.maxBurstKills, maxK: summary.maxK || 0 };

  // ── v0.13: 밤별 기록 ──
  const night = NIGHT_IDS.includes(summary.night) ? summary.night : 'orchard';
  const record = next.nights[night];
  record.runs += 1;
  if (summary.result === 'dawn') record.clears += 1;
  record.goldBest = Math.max(record.goldBest, summary.golds || 0);
  record.maxK = Math.max(record.maxK, summary.maxK || 0);
  if (summary.event) record.lastEvent = summary.event.id;
  next.history[next.history.length - 1].night = night;
  const found = recordFound(next, summary);
  // v0.20 깊은 밤 기록(밤별)과 도전 과제(이번 판이 반영된 프로필로 판정)
  if (summary.difficulty === 'deep' && next.deep[night]) {
    const deep = next.deep[night];
    deep.runs += 1;
    if (summary.result === 'dawn') deep.clears += 1;
    if (summary.rank && summary.rank.score > deep.bestScore) {
      deep.bestScore = summary.rank.score;
      deep.bestRank = summary.rank.grade;
    }
  }
  // v0.27 스테이지 단계 · v0.33 길: 새벽을 맞으면 길의 다음 칸이 열리고 그 칸이 골라진다. 보스 능력은 가장 많이 깬 단계로 열린다
  const steps = next.steps[night];
  const step = summary.step || 1;
  const topBefore = stepTop(next);
  const openBefore = NIGHT_IDS.filter(id => isUnlocked(next, id));
  let stepUp = null;
  if (summary.result === 'dawn' && step > steps.best) {
    steps.best = Math.min(STEP_MAX, step);
    const top = stepTop(next);
    const opened = roadNext(next);
    if (opened) selectNight(next, opened.night, opened.step);
    const fresh = item => item.step > topBefore && item.step <= top;
    stepUp = {
      night,
      cleared: steps.best,
      opened,
      embers: EMBER_LIST.filter(fresh).map(item => item.id),
    };
  }
  // v0.33 이 밤을 누구로 깼는지. 그 밤을 처음 깬 판이면 첫 클리어 보너스가 대신한다
  const hero = CHARACTER_IDS.includes(summary.character) ? summary.character : 'pio';
  let heroUp = null;
  if (summary.result === 'dawn' && step <= steps.best && !steps.by[hero].includes(step)) {
    steps.by[hero] = [...steps.by[hero], step].sort((a, b) => a - b);
    if (!stepUp) heroUp = { night, step, char: hero, bonus: stepHeroBonus(night, step) };
  }
  // 처음 갈 수 있게 된 마을(소리 nightUnlocked)
  const newVillage = NIGHT_IDS.find(id => isUnlocked(next, id) && !openBefore.includes(id));
  const unlockedNow = newVillage ? { id: newVillage, name: nightName(newVillage) } : null;
  if (summary.embers) {
    next.embers.last = (summary.embers.offers[0] || []).slice(0, 6);
    for (const id of summary.embers.powers) next.embers.got[id] = (next.embers.got[id] || 0) + 1;
  }
  if (summary.startOffer) next.kit.last = summary.startOffer.slice(0, 9); // v0.28
  const achievementsNew = recordAchievements(next, summary);
  // v0.21: 목록에서 숨긴 과제(아직 길에 없는 마을)는 done·total 모두에서 뺀다(옛 저장에 달성 기록이 있어도 done이 total을 넘지 않게)
  const listed = achievementList(next);
  const achievements = { newly: achievementsNew, done: listed.filter(item => item.done).length, total: listed.length, gifts: unlockedStartGifts(next) };
  // v0.21 성장: 엽전·마을 식구·찾은 봉인·건물 열림 { shards, parts, people, newSeals, opened, balance, peopleTotal }
  const growth = saveGrowthRun(next, summary, stepUp, heroUp);
  return { stepUp, heroUp, step, profile: next, lines: { rescued, changes: changes.slice(0, 2).join(' · '), hook }, village, scene, next: nextLine, codex, defeatHint, records, night, unlockedNow, found, achievements, growth };
}

// v0.19 도감 기록: 이번 판에 처음 본 진화·몬스터·아이템을 켜고, 캐릭터별 기록을 갱신한다.
// 돌려주는 값(결과 화면): { evolutions: {lit, total}, monsters: {lit, total}, items: {lit, total}, newly: [{ type, id, name }] }
function recordFound(next, summary) {
  const newly = [];
  const light = (type, id, name) => {
    if (!(id in next.found[type]) || next.found[type][id]) return;
    next.found[type][id] = true;
    newly.push({ type, id, name });
  };
  const kit = Array.isArray(summary.fusions); // v0.28 주워 쓰는 판: 진화는 fusions(무기 × 속성)로만 적는다
  for (const entry of kit ? [] : summary.evolutions || []) {
    // Core-A 요약: [{ id(무기 id), card('evo:…'), t, via }] (문자열 목록도 받는다)
    const weapon = typeof entry === 'string' ? entry : entry?.id || String(entry?.card || '').replace(/^evo:/, '');
    const form = entry?.form === 'b' ? 'b' : 'a'; // v0.27 고른 갈래
    const evo = evolutionOf(weapon, form);
    if (evo) light('evolutions', form === 'b' ? `${weapon}:b` : weapon, evo.name);
  }
  // 옛 금빛 진화 기록(evolved: split 등)도 같은 무기면 켠다. 둘째를 고른 무기는 위에서 이미 켰다
  for (const weapon of kit ? [] : summary.evolved || []) {
    const evo = summary.forms && summary.forms[weapon] === 'b' ? null : evolutionOf(weapon, 'a');
    if (evo) light('evolutions', weapon, evo.name);
  }
  for (const [kind, count] of Object.entries(summary.kinds || {})) if (count > 0) light('monsters', kind, MONSTER_NAMES[kind] || kind);
  if (summary.bossDefeatedAt != null) {
    const last = (NIGHTS[summary.night] || NIGHTS.orchard).boss;
    light('monsters', last, MONSTER_NAMES[last]);
  }
  for (const [id, level] of Object.entries(summary.items || summary.weapons || {})) if (level > 0) light('items', id, (kitDef(id) || ITEM_BY_ID[id] || { name: id }).name);
  for (const item of summary.fusions || []) light('fusions', `${item.weapon}:${item.el}`, fusedName(item.weapon, item.el));
  // 진화에 쓴 속성은 사라져 items에 안 남는다
  for (const item of summary.fusions || []) light('items', item.el, kitDef(item.el).name);
  const char = CHARACTER_IDS.includes(summary.character) ? summary.character : 'pio';
  const record = next.characters[char];
  record.runs += 1;
  record.bestLevel = Math.max(record.bestLevel, summary.level || 0);
  if (summary.result === 'dawn') {
    record.clears += 1;
    record.fastestDawn = record.fastestDawn === null ? summary.time : Math.min(record.fastestDawn, summary.time);
  }
  // v0.20 캐릭터별 최고 랭크·점수(결과 화면 "최고 기록!"과 시작 화면 캐릭터 칸)
  const rank = summary.rank || null;
  const rankBefore = { grade: record.bestRank, score: record.bestScore };
  if (rank && rank.score > record.bestScore) {
    record.bestScore = rank.score;
    if (!record.bestRank || RANK_ORDER.indexOf(rank.grade) >= RANK_ORDER.indexOf(record.bestRank)) record.bestRank = rank.grade;
  }
  const rankRecord = Boolean(rank && rank.score > (rankBefore.score || 0));
  const count = type => ({ lit: Object.values(next.found[type]).filter(Boolean).length, total: Object.keys(next.found[type]).length });
  // 결과 화면은 여섯만 보여 준다: 진화 → 아이템 → 몬스터 차례
  const first = { fusions: 0, evolutions: 0, items: 1, monsters: 2 };
  newly.sort((a, b) => first[a.type] - first[b.type]);
  return { evolutions: count(kit ? 'fusions' : 'evolutions'), monsters: count('monsters'), items: count('items'), newly: newly.slice(0, 6), character: { id: char, ...record }, rankRecord, rankBefore };
}

// 오늘 밤의 장면 한 줄(우선순위: 눈부신 귀환 > 이름 있는 주민과 금빛 > 사건 성공 > 금빛 > 최대 폭발).
function sceneLine(summary) {
  // v0.37 가장 컸던 대폭발을 고른다(전에는 처음 것이라, 뒤에 예순 마리를 터뜨려도 첫 1분의 것이 적혔다)
  const log = [...(summary.goldLog || [])].sort((a, b) => (b.n * 2 + b.k) - (a.n * 2 + a.k));
  const dazzling = log.find(entry => entry.tier === 'dazzling');
  if (dazzling) return `${formatTime(dazzling.t)} 대폭발 ×2 · 주민 ${dazzling.n} · 적 ${dazzling.k}`;
  const withNamed = log.find(entry => entry.named && entry.named.length && !entry.kidsAll);
  if (withNamed) return `${formatTime(withNamed.t)} 대폭발 · 주민 ${withNamed.n} · 적 ${withNamed.k}`;
  if (summary.event?.id === 'grandkids' && summary.event.success) return '손주 4명 모두 구출';
  // v0.26: 장날 성공 = 장터 사람 모두를 시간 안에 등대로(nightEvent.winEvent)
  if (summary.event?.id === 'market' && summary.event.success) return '장 보러 간 주민 8명 모두 구출';
  if (log.length) return `${formatTime(log[0].t)} 대폭발 · 주민 ${log[0].n} · 적 ${log[0].k}`;
  if (summary.maxBurstKills >= 5) return `폭발 한 번에 ${summary.maxBurstKills}마리 처치`;
  return null;
}

// 다음에 열 것 한 줄(항상 있음). 우선순위: 안 본 사건 > 어두운 금빛 등불 > 아직 못 만난 얼굴.
function nextGoal(profile, codex) {
  const plan = planNight(profile, recommendNight(profile));
  if (plan.event && !profile.events[plan.event]) {
    return { kind: 'event', id: plan.event, text: `다음 판: ${EVENTS[plan.event].name}` };
  }
  const dark = codex.gold.find(item => !item.lit);
  if (dark) return { kind: 'gold', id: dark.id, text: `${dark.name} · ${dark.hint}` };
  if (plan.slot80 && !profile.met[plan.slot80]) return { kind: 'face', id: plan.slot80, text: `다음 판: ${NAMED_NAME[plan.slot80]}` };
  return { kind: 'record', id: 'gold', text: `대폭발 최고 ${profile.records.goldReturns}번` };
}

// 받침 유무로 조사를 고른다(이/가, 을/를).
export function josa(word, withFinal, withoutFinal) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return withoutFinal;
  return code % 28 ? withFinal : withoutFinal;
}

export function formatTime(seconds) {
  if (seconds == null) return '-';
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const NAMED_NAMES = NAMED_NAME;

// ── v0.22 판 기록(설계 v022 §9·§12.5): 최근 SAVE_HISTORY_MAX판. 결과 화면을 그 판 기록으로 다시 열 만큼 남긴다 ──
// { at, char, result, time, act, rescued, goal, kills, level, rank: {grade, score, parts}, shards: {total, parts}, weapons, items, evolutions, byCause,
//   seals, trial, captives, shells, infusion, bossKilledAt, deathCause, golds, night, difficulty, answers }
// (+ version: 기록한 게임 판) at·result·time·golds·weapons·night는 옛 칸 그대로 쓰고, answers는 main.js가 오너 질문에 답하면 마지막 항목에 붙인다.
// 새 칸(trial·captives·shells·infusion·bossKilledAt)은 Core-A·Core-W가 요약에 넣는다. 없으면 null(빈칸). 옛 항목은 있는 칸만 읽는다(growth.runHistory).
export const SAVE_HISTORY_MAX = 30;
const saveCopy = value => (value && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value ?? null);
function saveRunRecord(summary) {
  const given = summary.shards;
  const shards = given && Number.isFinite(given.total) && Array.isArray(given.parts) ? given : shardsFor(summary);
  const rank = summary.rank && typeof summary.rank === 'object' ? { grade: summary.rank.grade ?? null, score: summary.rank.score ?? null, parts: saveCopy(summary.rank.parts) ?? [] } : null;
  return {
    char: CHARACTER_IDS.includes(summary.character) ? summary.character : null,
    act: summary.act ?? null,
    rescued: summary.banked ?? null,
    goal: summary.mission?.goal ?? summary.rank?.goal ?? null,
    kills: summary.kills ?? null,
    level: summary.level ?? null,
    rank,
    shards: { total: Math.max(0, Math.floor(shards.total)), parts: saveCopy(shards.parts) },
    items: saveCopy(summary.items),
    evolutions: saveCopy(summary.evolutions),
    fusions: saveCopy(summary.fusions), // v0.28 진화한 무기 [{ weapon, el, t, plus, name }]
    byWeapon: saveCopy(summary.byWeapon), // v0.28 무기마다 준 피해 · 처치
    byCause: saveCopy(summary.byCause),
    seals: saveCopy(summary.seals),
    trial: saveCopy(summary.trial),
    captives: saveCopy(summary.captives),
    shells: saveCopy(summary.shells),
    infusion: saveCopy(summary.infusion),
    bossKilledAt: saveCopy(summary.bossKilledAt ?? summary.acts?.bossKilledAt),
    deathCause: summary.deathCause ?? null,
    night: summary.night ?? null,
    difficulty: summary.difficulty ?? null,
    step: summary.step ?? null, // v0.27 스테이지 단계
    embers: summary.embers ? [...summary.embers.powers] : null, // v0.27 고른 불씨 능력
    voyage: summary.voyage ? { stage: summary.voyage.stage, ship: summary.voyage.ship, at: summary.voyage.at || null, swept: summary.voyage.swept, parts: [...summary.voyage.parts] } : null, // v0.35 항해한 판의 배(판 기록 화면이 같은 배를 다시 그린다)
    version: summary.version || GAME_VERSION, // 이 판을 기록한 게임 판(요약에 없으면 지금 판)
  };
}

// v0.15 판 기록(오너 로그 비교용): 새 동작을 몇 번 썼고 한 번에 최대 몇 마리였나, 연습은 성공했나.
function verbRecord(summary) {
  const x = summary.experiment || {};
  const practice = summary.practice ? summary.practice.phase : null;
  if (x.id === 'thread') return { loops: x.loops || 0, maxKills: x.maxKills || 0, kills: x.loopKills || 0, snapped: x.snapped || 0, practice };
  // v0.18 도담(설치 캐릭터): 설치 수와 설치물별 처치
  if (x.id === 'builder') return { turrets: x.turrets || 0, mines: x.mines || 0, totems: x.totems || 0, turretKills: summary.byCause?.turret || 0, mineKills: x.mineKills || 0, totemKills: x.totemKills || 0, hammerHits: x.hammerHits || 0, weapons: summary.weapons || {} };
  // v0.17 다올(장판 캐릭터): 고리·장판 수, 한 번에 최대, 고리·장판·화상 처치
  if (x.id === 'weaver') return { loops: x.loops || 0, fields: x.fields || 0, maxKills: x.maxKills || 0, kills: (x.loopKills || 0) + (x.trailKills || 0), fieldKills: x.fieldKills || 0, trailKills: x.trailKills || 0, practice };
  return { releases: x.releases || 0, maxKills: x.maxReleaseKills || 0, kills: x.releaseKills || 0, shielded: x.shielded || 0, practice };
}
