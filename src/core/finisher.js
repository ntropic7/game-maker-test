// v0.36 대장간 ★5 필살: 그 무기로 every마리를 잡을 때마다 하늘에서 거대한 같은 무기가 떼 한가운데로 떨어진다
// (오너 테스트 #13 "무기자체에대한 성능 외형 이펙트등도 무기강화 등을 통해 바꿀수 있게끔 하는게 좋겠고").
// 모든 무기가 함께 쓴다: 무엇이 떨어지는지는 그림(render/finishFx.js)이 무기마다 정한다. 수치는 config META.forge.finish.
// 잡은 수는 damage.noteHit이 draft.finish에 센다. 필살이 잡은 것(원인 'fin:무기')은 세지 않는다: 혼자 이어지지 않게
import { META } from './config.js';
import { castAdd, castArea, castHit, castStart, castTurn } from './casts.js';
import { hpCurveScale } from './enemies.js';
import { ENEMIES } from './config.js';
import { tlCrowd } from './toolBase.js';

const finSpec = META.forge.finish;
// 지금 나오는 나방 한 마리 체력(tools.mothHp와 같은 셈. tools가 이 파일을 읽어 거꾸로 읽을 수 없다)
const finMoth = state => (ENEMIES.moth.hp + (ENEMIES.moth.hpGrowthPer90s ? Math.floor(state.t / 90) * ENEMIES.moth.hpGrowthPer90s : 0)) * hpCurveScale(state, 'moth');

// 매 틱: 다 찬 무기가 있으면 하나씩 떨어뜨린다. 과녁이 없으면 기다린다
export function updateFinish(state, tools) {
  const counts = state.draft.finish;
  for (const weapon in counts) {
    if (counts[weapon] < finSpec.every || state.phase !== 'playing') continue;
    const { player } = state;
    const spot = tlCrowd(state, player.x, player.y, finSpec.look, finSpec.r * 0.8);
    if (!spot || !castTurn(state, tools, 0.3)) return;
    counts[weapon] = 0;
    castAdd(state, tools, { kind: 'finish', weapon, x: spot.x, y: spot.y, at: state.t + finSpec.drop, r: finSpec.r, hit: false, damage: finMoth(state) * finSpec.hit });
    castStart(state, 'finish', spot.x, spot.y, { weapon });
    return;
  }
}
export const FIN_STEP = Object.freeze({
  finish(state, tools, item) {
    if (!item.hit && state.t >= item.at) {
      item.hit = true;
      const hits = castArea(state, item.x, item.y, item.r, item.r * 0.84, item.damage, `fin:${item.weapon}`, { push: finSpec.push, stun: finSpec.stun, toss: finSpec.toss, boss: finSpec.boss });
      castHit(state, item, item.x, item.y, item.r, hits, { power: 2.2 });
    }
    return state.t > item.at + finSpec.stay;
  },
});
