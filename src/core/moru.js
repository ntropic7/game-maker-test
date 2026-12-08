// v0.21 대장장이 모루(Core-M, PM 결정 · 설계 §2.5): 대장간지기도 구한 사람이다(D1). 성장 판(state.meta)에서 대장간이 아직 닫혀 있으면
// 판마다 2:30 무렵(NAMED moru의 at) 북쪽(zone)에 이름 있는 주민 무리로 나온다. 데려와 등대에 맡기면 요약 moruRescued가 켜지고
// save.applyRun이 대장간을 연다. 판 안 선물 담금질은 다른 이름 있는 주민과 같은 선물 카드 길(lighthouse.applyGiftPick 'temper').
// 옛 판·테스트(state.meta 없음), 대장간이 열린 프로필, 진행자를 멈춘 조용한 판(director.beatsQuiet)에는 나오지 않는다.
// 글: 작가 GROWTH_COPY.moru — calls[0] 나올 때, calls[1] recall초 뒤에도 길 잃은 채면 한 번 더, join(NAMED lines[1]·joinBy), banked 맡겼을 때
// 사건: namedAppeared {named: 'moru', x, y}(기존 이름 있는 주민과 같다) · moruRescued {x, y}(맡긴 판에서 한 번)
import { NAMED, META } from './config.js';
import { emit } from './run.js';
import { say } from './line.js';
import { spawnCluster, beatsQuiet } from './director.js';
import { GROWTH_COPY } from './growthCopy.js';

const MORU_INFO = NAMED.find(item => item.id === 'moru') || null;

// 매 틱(sim.stepNight, 진행자 다음). 상태는 state.meta.moru = { spawned, at, recalled, banked }
export function updateMoru(state) {
  const meta = state.meta;
  if (!meta || meta.forge || !MORU_INFO) return;
  const memo = meta.moru || (meta.moru = { spawned: false, at: null, recalled: false, banked: false });
  if (!memo.spawned) {
    if (state.t < MORU_INFO.at || state.boss || beatsQuiet(state) || state.director.namedDone.moru) return;
    memo.spawned = true;
    memo.at = state.t;
    state.director.namedDone.moru = true;
    const members = spawnCluster(state, MORU_INFO.zone, 'moru');
    say(state, 'moru', GROWTH_COPY.moru.calls[0], 2.4);
    emit(state, 'namedAppeared', { named: 'moru', x: members[0].x, y: members[0].y });
    return;
  }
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
