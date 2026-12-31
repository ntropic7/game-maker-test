// v0.20 도전 과제(로드맵 M2 §4~5). 판이 끝날 때 요약(summary)과 프로필로 판정한다(순수 함수).
// 보상은 숫자 강화가 아니라 해금이다: 시작 아이템으로 팔기 시작하는 장비(reward.gift, v0.32부터 판마다 엽전으로 산다: core/loadout.js) 또는 칭호.
// 설계: docs/design/afterlight-roadmap-release.md §M2
import { ROAD } from './core/config.js';

export const START_GIFT_ITEMS = Object.freeze(['boots', 'bell', 'flint', 'oil', 'bigEmber', 'bottle', 'coat']);

const charDawn = (summary, char) => summary.result === 'dawn' && summary.character === char;
// 줍는 판(v0.28~)은 진화를 fusions와 evolutions 두 곳에 적는다: 한 곳만 세야 두 번이 네 번이 되지 않는다
const evoCount = summary => (Array.isArray(summary.fusions) ? summary.fusions : summary.evolutions || []).length;
const rankAtLeast = (summary, grade) => ['D', 'C', 'B', 'A', 'S'].indexOf(summary.rank?.grade) >= ['D', 'C', 'B', 'A', 'S'].indexOf(grade);

// check(summary, profile) → true면 달성. progress(profile)는 누적 과제의 [지금, 목표].
export const ACHIEVEMENTS = Object.freeze([
  { id: 'firstDawn', name: '첫 클리어', line: '처음으로 클리어하기', reward: { gift: 'boots' }, check: s => s.result === 'dawn' },
  { id: 'firstEvo', name: '첫 진화', line: '무기를 처음으로 진화시키기', reward: { gift: 'oil' }, check: s => evoCount(s) > 0 },
  { id: 'rescue80', name: '구조대장', line: '한 판에 주민 80명 구출하기', reward: { gift: 'bell' }, check: s => s.banked >= 80 },
  { id: 'gold3', name: '폭죽놀이', line: '한 판에 대폭발 3번 일으키기', reward: { gift: 'flint' }, check: s => (s.golds || 0) >= 3 },
  // v0.36 한 판에 진화할 수 있는 수가 둘에서 시작한다(대장간에서 늘린다): 한 번이라도 늘려야 닿는다
  { id: 'evo3', name: '진화 전문가', line: '한 판에 무기를 3번 진화시키기', reward: { gift: 'bigEmber' }, check: s => evoCount(s) >= 3 },
  { id: 'beaconKeeper', name: '등대지기', line: '등대 피해 없이 클리어하기', reward: { gift: 'bottle' }, check: s => s.result === 'dawn' && !s.voyage && !(s.beaconLost > 0) }, // 항해에는 지킬 등대가 없다
  { id: 'noHit', name: '한 대도 안 맞음', line: '하트를 잃지 않고 클리어하기', reward: { gift: 'coat' }, check: s => s.result === 'dawn' && s.heartsLost === 0 },
  { id: 'owlGuard', name: '부엉이 사냥꾼', line: '주민을 한 명도 안 뺏기고 클리어하기', reward: { title: '부엉이 사냥꾼' }, check: s => s.result === 'dawn' && (s.kinds?.owl || 0) > 0 && !(s.stolen > 0) },
  { id: 'midbossFast', name: '밤 까기', line: '왕밤송이를 40초 안에 잡기', reward: { title: '밤 까기 달인' }, check: s => s.night !== 'shore' && s.midbossAt != null && s.midbossDefeatedAt != null && s.midbossDefeatedAt - s.midbossAt <= 40 },
  { id: 'line20', name: '기차놀이', line: '주민 20명을 한꺼번에 데리고 다니기', reward: { title: '기차놀이 대장' }, check: s => s.maxLine >= 20 },
  { id: 'burst60', name: '일타 60피', line: '폭발 한 번에 적 60마리 잡기', reward: { title: '폭발 장인' }, check: s => s.maxBurstKills >= 60 },
  { id: 'pioS', name: '피오 S', line: '피오로 S 랭크 받기', reward: { title: '명사수' }, check: s => s.character === 'pio' && rankAtLeast(s, 'S') },
  { id: 'daolS', name: '다올 S', line: '다올로 S 랭크 받기', reward: { title: '장판 달인' }, check: s => s.character === 'daol' && rankAtLeast(s, 'S') },
  { id: 'dodamS', name: '도담 S', line: '도담으로 S 랭크 받기', reward: { title: '포탑 장인' }, check: s => s.character === 'dodam' && rankAtLeast(s, 'S') },
  // 갯마을이 길에 올라야(config ROAD) 목록에 보인다
  { id: 'shoreDawn', name: '갯마을 구조대', line: '갯마을 클리어하기', reward: { title: '새벽 바다 항해사' }, hidden: !ROAD.includes('shore'), check: s => s.result === 'dawn' && s.night === 'shore' },
  { id: 'turtleShip', name: '거북선', line: '배를 거북선까지 키우기', reward: { title: '거북선 함장' }, hidden: !ROAD.includes('shore'), check: s => (s.voyage?.stage || 0) >= 3 },
  { id: 'chain25', name: '연속 충파', line: '해적선 25척을 이어서 부수기', reward: { title: '해적 사냥꾼' }, hidden: !ROAD.includes('shore'), check: s => (s.voyage?.chain || 0) >= 25 },
  { id: 'deepDawn', name: '끝판왕', line: '가장 어려운 5단계 클리어하기', reward: { title: '고수' }, check: s => s.result === 'dawn' && s.difficulty === 'deep' },
  { id: 'allChars', name: '골고루', line: '세 캐릭터로 모두 클리어하기', reward: { title: '새벽빛 구조대' }, check: (s, p) => ['pio', 'daol', 'dodam'].every(c => (p.characters?.[c]?.clears || 0) > 0 || charDawn(s, c)) },
  { id: 'rescued500', name: '주민 500명', line: '지금까지 주민 500명 구출하기', reward: { title: '마을 영웅' }, check: (s, p) => (p.totalRescued || 0) >= 500, progress: p => [Math.min(500, p.totalRescued || 0), 500] },
  { id: 'rankA5', name: '우등생', line: 'A 랭크 이상 5번 받기', reward: { title: '우등생' }, check: (s, p) => (p.rankA || 0) >= 5, progress: p => [Math.min(5, p.rankA || 0), 5] },
  { id: 'codexHalf', name: '도감 절반', line: '도감 절반 채우기', reward: { title: '수집가' }, check: (s, p) => codexRatio(p) >= 0.5, progress: p => [Math.round(codexRatio(p) * 100), 50] },
]);

function codexRatio(profile) {
  const found = profile.found;
  if (!found) return 0;
  let lit = 0;
  let total = 0;
  for (const group of ['fusions', 'monsters', 'items']) {
    const flags = Object.values(found[group] || {});
    total += flags.length;
    lit += flags.filter(Boolean).length;
  }
  return total ? lit / total : 0;
}

export const ACHIEVEMENT_BY_ID = Object.freeze(Object.fromEntries(ACHIEVEMENTS.map(item => [item.id, item])));

// 판이 끝난 뒤 프로필(next, 이미 이번 판이 반영된 것)에 새로 달성한 과제를 켠다. 새로 달성한 과제 목록을 돌려준다.
export function recordAchievements(profile, summary) {
  profile.achievements = profile.achievements || {};
  if (summary.rank && ['A', 'S'].includes(summary.rank.grade)) profile.rankA = (profile.rankA || 0) + 1;
  const newly = [];
  for (const item of ACHIEVEMENTS) {
    if (profile.achievements[item.id]) continue;
    let ok = false;
    try {
      ok = Boolean(item.check(summary, profile));
    } catch {
      ok = false;
    }
    if (!ok) continue;
    profile.achievements[item.id] = true;
    newly.push({ id: item.id, name: item.name, line: item.line, reward: item.reward });
  }
  return newly;
}

// 시작 아이템으로 파는 장비(도전 과제를 달성한 것)
export function unlockedStartGifts(profile) {
  const got = profile.achievements || {};
  return START_GIFT_ITEMS.filter(id => ACHIEVEMENTS.some(item => item.reward.gift === id && got[item.id]));
}

// 화면용 목록: [{ id, name, line, done, reward, progress: [now, goal] | null }]. v0.21: 숨긴 과제(hidden)는 빠진다.
export function achievementList(profile) {
  const got = profile.achievements || {};
  return ACHIEVEMENTS.filter(item => !item.hidden).map(item => ({ id: item.id, name: item.name, line: item.line, done: Boolean(got[item.id]), reward: item.reward, progress: item.progress ? item.progress(profile) : null }));
}
