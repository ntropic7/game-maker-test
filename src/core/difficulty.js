// v0.20 깊은 밤(어려움)과 밤별 구조 목표·랭크 배율(Core-N). 수치: config DIFFICULTY · MISSION · RANK.deepBonus.
// 코어는 깊은 밤 값을 이 도우미로만 읽는다. 보통 판은 배율 1·더하기 0이라 예전과 똑같이 움직인다.
// state.difficulty = 'normal' | 'deep'(createRun 옵션 difficulty, 첫 판은 언제나 'normal').
import { DIFFICULTY, EMBER_NIGHT, LIGHTHOUSE, MISSION, NIGHTS, RANK, STAGE_STEPS } from './config.js';
import { itemChar } from './items.js';
import { KIT_NIGHT, kitVillage } from './kit.js';

// v0.27 스테이지 단계(1~5). 5단계 붉은 달 밤 = 옛 깊은 밤(difficulty 'deep')이라 아래 값이 그대로 쓰인다.
export function stepInfo(state) {
  return STAGE_STEPS[(state.step || 1) - 1] || STAGE_STEPS[0];
}

export function isDeepNight(state) {
  return state.difficulty === 'deep';
}

// 단계 배율(v0.27: 2~4단계 STAGE_STEPS[n].scale, 5단계 깊은 밤): 'enemyHp' · 'mothHp' · 'enemySpeed' · 'mothRate' · 'bossHp'. 보통 판은 1.
// 캐릭터마다 다른 값(DIFFICULTY.deep.byChar[pio·daol·dodam])이 있으면 그 값이 먼저다.
// 마을이 단계 배율과 시각의 표를 따로 정했으면(NIGHTS[id].scale · grow, v0.35 갯마을의 항해) 그 둘만 쓴다.
export function deepScale(state, key) {
  const { scale: sea, grow } = state.night || {};
  if (sea) return (sea[stepInfo(state).n - 1][key] ?? 1) * (state.draft && grow[key] ? rowsAt(grow[key], state.t) : 1);
  const extra = state.draft ? draftScale(state, key) : emberScale(state, key);
  const mine = state.draft && KIT_NIGHT.step[key]; // 줍는 판이 단계마다의 몫을 따로 정한 것(떼의 벌레 · 센 적의 수)
  if (mine) return mine[stepInfo(state).n - 1] * extra;
  if (state.difficulty !== 'deep') {
    const scale = stepInfo(state).scale;
    return (scale ? scale[key] ?? 1 : 1) * extra;
  }
  const own = DIFFICULTY.deep.byChar && DIFFICULTY.deep.byChar[itemChar(state)];
  return (own && own[key] !== undefined ? own[key] : DIFFICULTY.deep[key]) * extra;
}
// 화면의 "적 체력 +N%"가 읽는 값: 그 마을 1단계에 견준 배수(바다의 1단계는 배가 벌레보다 단단해 1이 아니다)
export function stepHp(id, step) {
  const own = NIGHTS[id] && NIGHTS[id].scale;
  if (own) return (own[step - 1].enemyHp ?? 1) / (own[0].enemyHp ?? 1);
  return step === 5 ? DIFFICULTY.deep.enemyHp : STAGE_STEPS[step - 1].scale?.enemyHp || 1;
}
// v0.27 불씨 능력을 가진 만큼 밤이 세진다(능력이 없는 판은 1이라 예전 그대로)
function emberScale(state, key) {
  const n = state.embers && state.embers.powers ? state.embers.powers.length : 0;
  return n ? 1 + ((EMBER_NIGHT[itemChar(state)] || EMBER_NIGHT.pio)[key] || 0) * n : 1;
}

// v0.28 주워 쓰는 판: 시각으로만 세진다(kit.js KIT_NIGHT). v0.36 떼의 벌레('mothHp')와 나머지 적('enemyHp')은 다른 표를 읽는다
const DRAFT_TABLE = Object.freeze({ enemyHp: 'hp' });
function draftScale(state, key) {
  const table = KIT_NIGHT[DRAFT_TABLE[key] || key];
  if (!Array.isArray(table)) return 1;
  return rowsAt(table, state.t) * kitVillage(state, key);
}
// [[시각, 값], …] 사이를 곧게 잇는다
function rowsAt(table, t) {
  for (let i = 0; i < table.length - 1; i++) {
    const [t0, v0] = table[i];
    const [t1, v1] = table[i + 1];
    if (t < t1) return v0 + ((v1 - v0) * Math.max(0, t - t0)) / (t1 - t0);
  }
  return table[table.length - 1][1];
}
// v0.36 센 적이 얼마나 더 자주 오나(옛 판은 1). director.updateBeats가 간격을 나누고 상한에 곱한다
export const draftGuests = state => (state.draft ? (state.night?.scale ? draftScale : deepScale)(state, 'guests') : 1);

// 빛갉이 무리마다 더할 수(깊은 밤 +1, 보통 0)
export function deepGnawerExtra(state) {
  if (state.difficulty !== 'deep') return 0;
  const own = DIFFICULTY.deep.byChar && DIFFICULTY.deep.byChar[itemChar(state)];
  return own && own.gnawerExtra !== undefined ? own.gnawerExtra : DIFFICULTY.deep.gnawerExtra;
}

// 등대에 데려오면 하트가 차는 인원(0 = 안 찬다)
export const healMinOf = state => stepInfo(state).healMin;
// 주민 n명을 데려가면 차는 하트 수
export function healFor(state, n) {
  const need = healMinOf(state);
  return need && n >= need ? LIGHTHOUSE.healPerBank + Math.floor((n - need) / LIGHTHOUSE.healPerExtraVillagers) : 0;
}

// 구조 목표(새벽 조건): 첫 판 MISSION.firstNightGoal, 그 밖 MISSION.goal, 깊은 밤이면 + goalAdd.
// mission.missionGoal(state)이 이 값을 돌려주도록 PM이 잇는다(mission.js는 Core-N 파일이 아니다).
export function rescueGoalFor(state) {
  const base = state.firstNight ? MISSION.firstNightGoal : MISSION.goal;
  return base + (state.difficulty === 'deep' ? DIFFICULTY.deep.goalAdd : stepInfo(state).goalAdd);
}

// 랭크 점수: 항목 합(raw, 0~100) × 깊은 밤 RANK.deepBonus → 반올림, 100 상한. 보통 판은 Math.round(raw) 그대로.
// mission.computeRank의 score 계산을 이것으로 바꾼다(PM). 등급과 "새벽을 못 맞으면 B 상한"은 이 점수로 그대로 정한다.
export function rankScoreFor(state, raw) {
  return Math.min(100, Math.round(raw * (state.difficulty === 'deep' ? RANK.deepBonus : 1)));
}
