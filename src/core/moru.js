// v0.21 대장장이 모루(Core-M, PM 결정 · 설계 §2.5): 대장간지기도 구한 사람이다(D1). 데려와 등대에 맡기면 요약 moruRescued가 켜지고
// save.applyRun이 대장간을 연다. 판 안 선물 담금질은 다른 이름 있는 주민과 같은 선물 카드 길(lighthouse.applyGiftPick 'temper').
// v0.22(Core-A, 설계 afterlight-v022-signature.md §3.3): 옛 "2:30 북쪽 모루 무리"는 없앴다. 모루는 대장간이 닫힌 성장 판에서
// 1막 보스 왕밤송이의 마지막 우리에 갇혀 나온다(captives.js가 우리를 열 때 풀어 주고 state.meta.moru를 만든다).
// 이 파일은 풀려난 뒤만 맡는다: recall초 뒤에도 길 잃은 채면 한 번 더 부르기, 맡겼을 때 한마디와 사건 moruRescued.
// 옛 판·테스트(state.meta 없음), 대장간이 열린 프로필에서는 아무것도 하지 않는다.
// 글: 작가 GROWTH_COPY.moru — calls[1] 다시 부를 때, banked 맡겼을 때(풀려날 때 한 줄은 GROWTH_COPY.v22.captive.moru, captives.js)
// 사건: namedAppeared {named: 'moru', x, y, captive: true}(captives.js) · moruRescued {x, y}(맡긴 판에서 한 번)
import { META } from './config.js';
import { emit } from './run.js';
import { say } from './line.js';
import { GROWTH_COPY } from './growthCopy.js';
import { forgeClosed } from './captives.js';

// 매 틱(sim.stepNight, 진행자 다음). 상태는 state.meta.moru = { spawned, at, recalled, banked }(우리가 열릴 때 생긴다)
export function updateMoru(state) {
  const meta = state.meta;
  if (!meta || !forgeClosed(state)) return;
  const memo = meta.moru;
  if (!memo || !memo.spawned) return;
  // 아직 길 잃은 채면(줄에도 등대에도 없으면) recall초 뒤 한 번 더 부른다
  if (!memo.recalled && state.t >= memo.at + META.moru.recall && state.lost.some(villager => villager.named === 'moru')) {
    memo.recalled = true;
    say(state, 'moru', GROWTH_COPY.moru.calls[1], 2.4);
  }
  // 등대에 맡겼다(lighthouse.resolveBank가 stats.namedBanked에 넣는다): 대장간 불 지필 한마디를 등대 위에
  if (!memo.banked && state.stats.namedBanked.includes('moru')) {
    memo.banked = true;
    const { x, y } = state.lighthouse;
    say(state, 'moru', GROWTH_COPY.moru.banked, 2.6, { x, y: y - 70 });
    emit(state, 'moruRescued', { x, y });
  }
}
