// v0.32 시작 아이템(오너 테스트 #11 "스타트아이템은 돈주고 구매해야지"): 판마다 엽전으로 사서 그 판에만 쓴다. 값과 목록은 config START_SHOP.
// v0.20의 시작 선물(도전 과제로 연 장비 하나를 공짜로 들고 가기)을 대신한다. 도전 과제는 이제 그 장비를 팔기 시작하게 한다(achievements.js).
// 첫 판(튜토리얼)에는 쓰지 않는다. 사고 값을 치르는 것은 growth.js, 여기는 산 것을 판에 넣기만 한다.
import { START_SHOP } from './config.js';
import { ITEM_BY_ID, itemLine } from './items.js';
import { levelThresholds } from './run.js';

export const START_ITEM_BY_ID = Object.freeze(Object.fromEntries(START_SHOP.list.map(item => [item.id, item])));
const LOAD_TEXT = Object.freeze({
  startWeapon: Object.freeze({ name: '무기 하나 더', line: '시작할 때 무기를 하나 더 고릅니다' }),
  startLevel: Object.freeze({ name: '레벨 3 시작', line: '레벨 3에서 시작합니다' }),
  startReroll: Object.freeze({ name: '다시 뽑기 +3', line: '카드 다시 뽑기 3번 추가' }),
  startRevive: Object.freeze({ name: '부활', line: '쓰러지면 한 번 다시 일어납니다' }),
});
export const startItemName = id => (LOAD_TEXT[id] ? LOAD_TEXT[id].name : ITEM_BY_ID[id] ? ITEM_BY_ID[id].name : id);
export const startItemLine = (id, char = 'pio') => (LOAD_TEXT[id] ? LOAD_TEXT[id].line : ITEM_BY_ID[id] ? itemLine(ITEM_BY_ID[id], 1, char) : '');

// 산 것을 판에 넣는다(sim.startNight, applyMeta 뒤: 부활이 state.meta를 쓴다). 넣은 id 목록을 돌려준다
export function applyStartItems(state, ids) {
  if (state.firstNight || !Array.isArray(ids)) return [];
  const used = [];
  for (const id of ids) {
    const spec = START_ITEM_BY_ID[id];
    if (!spec || used.includes(id) || used.length >= START_SHOP.max) continue;
    if (loadOne(state, id, spec)) used.push(id);
  }
  state.stats.startItems = used;
  return used;
}
function loadOne(state, id, spec) {
  const { cards, player } = state;
  if (spec.gear) {
    if (cards.owned[id] > 0) return false;
    cards.owned[id] = 1;
    if (id === 'coat') {
      // 패딩 1단계: 최대 하트 +1(카드로 고를 때와 같은 효과)
      player.maxHearts += 1;
      player.hearts += 1;
    }
    return true;
  }
  if (id === 'startWeapon') {
    if (!state.draft) return false;
    state.draft.startPicks = 2; // 첫 창이 두 번 열린다(lighthouse.js chooseCard)
    return true;
  }
  if (id === 'startLevel') {
    const steps = levelThresholds(state);
    state.level = spec.to;
    state.light = steps[spec.to - 2];
    state.nextThreshold = steps[spec.to - 1] ?? null;
    cards.pendingLevels += spec.to - 1;
    return true;
  }
  if (id === 'startReroll') {
    cards.rerolls += spec.n;
    return true;
  }
  if (id === 'startRevive') {
    if (!state.meta) return false; // 판 밖 성장이 없는 판(실험 · 시험)에는 부활이 없다
    state.meta.revives += spec.n;
    return true;
  }
  return false;
}
