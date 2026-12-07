// v0.20 시작 선물: 도전 과제로 해금한 장비 하나를 판 시작 때 1단계로 들고 간다(로드맵 M2 §5). 숫자 강화가 아니라 선택지다.
// 첫 판(튜토리얼)에는 주지 않는다. 장비 칸 4개 가운데 하나를 쓴다.
import { ITEM_BY_ID } from './items.js';

export function applyStartGift(state, id) {
  const item = ITEM_BY_ID[id];
  if (!item || item.cat !== 'gear' || state.firstNight) return false;
  if ((state.cards.owned[id] || 0) > 0) return false;
  state.cards.owned[id] = 1;
  if (id === 'coat') {
    // 솜 누비옷 1단계: 최대 하트 +1(고를 때와 같은 효과)
    state.player.maxHearts += 1;
    state.player.hearts += 1;
  }
  state.stats.startGift = id;
  return true;
}
