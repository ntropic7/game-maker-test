// v0.20 구조 목표(새벽 조건)와 판 랭크. 설계: docs/design/afterlight-v020-mission.md
// - 새벽 = 누리를 데려옴 + 주민 goal명 이상 맡김(손주는 2명 몫, 기존 banked와 같은 셈).
//   누리를 먼저 데려왔는데 모자라면 누리는 등대에서 기다리고(state.dawnBlocked) 밤이 이어진다. 목표를 채우는 맡기기에서 새벽이 온다.
// - 랭크 = 항목 점수 합 100점 → S·A·B·C·D(config RANK).
import { MISSION, RANK, BEACON } from './config.js';
import { emit, announce } from './run.js';
import { rescueGoalFor, rankScoreFor } from './difficulty.js';
import { itemChar } from './items.js';

// 첫 판 60 · 과수원 90(v0.21 10분 판) · 나루 MISSION.ferryGoal(50) · 깊은 밤 + DIFFICULTY.deep.goalAdd(15, difficulty.js)
export function missionGoal(state) {
  return rescueGoalFor(state);
}

export function missionSnapshot(state) {
  const goal = missionGoal(state);
  const rescued = state.stats.banked;
  return { rescued, goal, done: rescued >= goal, waiting: Boolean(state.dawnBlocked), need: Math.max(0, goal - rescued) };
}

// 맡기기를 정산한 뒤 부른다(lighthouse.resolveBank). 목표를 처음 넘으면 알리고, 누리가 기다리고 있었다면 true(새벽을 연다).
export function noteRescue(state, before) {
  const goal = missionGoal(state);
  const now = state.stats.banked;
  if (before < goal && now >= goal) {
    state.stats.missionAt = Math.round(state.t * 10) / 10;
    emit(state, 'missionDone', { x: state.lighthouse.x, y: state.lighthouse.y, goal, rescued: now });
    if (!state.dawnBlocked) announce(state, null, `구조 목표 ${goal}명 달성!`, 2.6, 'gold');
  }
  return Boolean(state.dawnBlocked) && now >= goal;
}

// 누리를 맡겼는데 목표가 모자라면 새벽을 미룬다. 미뤘으면 true.
export function blockDawn(state) {
  const goal = missionGoal(state);
  const need = goal - state.stats.banked;
  if (need <= 0) return false;
  if (!state.dawnBlocked) {
    state.dawnBlocked = { since: Math.round(state.t * 10) / 10, need };
    state.stats.dawnBlockedAt = state.dawnBlocked.since;
  }
  emit(state, 'dawnBlocked', { x: state.lighthouse.x, y: state.lighthouse.y, need, goal });
  // 누리는 또래(피오·다올)에게 반말, 어른 도담에게는 해요(문체 지침 §10)
  announce(state, 'nuri', itemChar(state) === 'dodam' ? `주민 ${need}명만 더 데려와 줘요!` : `주민 ${need}명만 더 데려와 줘!`, 3.2, 'info');
  return true;
}

// 보스가 오는 시각(v0.21: 첫 판도 진행표 그대로. 옛 첫 판 단축 4:30은 없앴다)
function bossDueOf(state) {
  return state.night.timeline.bossArrive;
}

const round1 = value => Math.round(value * 10) / 10;

// 판 랭크. 판이 끝난 뒤(요약) 부른다. parts는 결과 화면이 그대로 보여 준다.
export function computeRank(state) {
  const s = state.stats;
  const dawn = state.result === 'dawn';
  const out = s.deathCause === 'lighthouse';
  const progress = Math.min(1, state.t / bossDueOf(state));
  const evolutions = (s.evolutions || []).length;
  const parts = [
    { id: 'rescue', label: '구조', max: 35, score: 35 * Math.min(1, s.banked / RANK.rescueFull), note: `${s.banked}명` },
    { id: 'dawn', label: '새벽', max: 20, score: dawn ? 20 : 10 * progress, note: dawn ? '밝았어' : '못 봤어' },
    { id: 'gold', label: '금빛 귀환', max: 15, score: Math.min(15, ((s.golds || 0) + (s.dazzling || 0)) * RANK.goldEach), note: `${s.golds || 0}번` },
    // v0.21: 10분 판은 갉히는 시간이 길어 RANK.beaconLostFull(없으면 BEACON.hp)만큼 잃으면 0점
    { id: 'beacon', label: '등대', max: 10, score: out ? 0 : 10 * Math.max(0, 1 - (s.beaconLost || 0) / (RANK.beaconLostFull || BEACON.hp)), note: out ? '꺼졌어' : `잃은 불빛 ${Math.round(s.beaconLost || 0)}` },
    { id: 'safe', label: '무사', max: 10, score: Math.max(0, 10 - RANK.heartCost * s.heartsLost), note: `잃은 하트 ${s.heartsLost}` },
    { id: 'growth', label: '성장', max: 10, score: Math.min(10, evolutions * RANK.evoEach + Math.max(0, state.level - RANK.levelFrom) * 0.5), note: `레벨 ${state.level} · 진화 ${evolutions}` },
  ].map(part => ({ ...part, score: round1(part.score) }));
  // 깊은 밤은 RANK.deepBonus(×1.1, 100 상한)
  const score = rankScoreFor(state, parts.reduce((sum, part) => sum + part.score, 0));
  let grade = RANK.grades.find(([, min]) => score >= min)[0];
  // 새벽을 못 맞으면 B가 상한(판을 끝내야 높은 랭크)
  if (!dawn && (grade === 'S' || grade === 'A')) grade = 'B';
  return { grade, score, parts, goal: missionGoal(state), rescued: s.banked, missionMet: s.banked >= missionGoal(state) };
}
