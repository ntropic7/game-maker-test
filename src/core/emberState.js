// v0.27 등대 불씨(설계 docs/design/afterlight-v027-embers.md §2 · §4): 막 보스 셋이 한 조각씩 삼킨 불씨를 되찾는다.
// state.embers = { got: 되찾은 수 0~3, kinds: ['kingBurr', …], … }. 되찾는 순간 사건 emberGained { n, kind, x, y }.
// 이 파일은 상태와 읽기 도우미만(다른 코어 파일이 모두 부르므로 import는 config · run.js뿐). 불씨 능력의 움직임은 embers.js.
import { BOSSES } from './config.js';
import { emit } from './run.js';

// 불씨가 떠올라 주인공에게 날아오는 것(render/bossStage.js BS_DEATH)을 본 다음 카드 창을 연다(판 시간 초)
export const EMBER_CARD_HOLD = 2.9;
export const EMBER_BOSSES = Object.freeze(Object.keys(BOSSES));

// 막 보스가 쓰러졌다: 그 보스의 불씨를 되찾는다(막이 있는 밤만, 같은 보스는 한 번)
export function gainEmber(state, kind, x, y) {
  const embers = state.embers;
  if (!embers || !state.night.acts || !EMBER_BOSSES.includes(kind) || embers.kinds.includes(kind)) return false;
  embers.kinds.push(kind);
  embers.got = embers.kinds.length;
  state.cards.holdUntil = state.t + EMBER_CARD_HOLD;
  emit(state, 'emberGained', { n: embers.got, kind, x, y });
  return true;
}
