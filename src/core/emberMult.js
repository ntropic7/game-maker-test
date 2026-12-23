// v0.27 불씨 능력의 배율(설계 docs/design/afterlight-v027-embers.md §4). items.gearMult가 피해 · 이동 속도에 함께 곱한다.
// 아무것도 가져오지 않는 잎 모듈: items.js · run.js · player.js가 읽어도 import 고리가 생기지 않는다.
const ebPeople = line => {
  let n = 0;
  for (const member of line) if (!member.seal) n++;
  return n;
};
export function emberOn(state, id) {
  return Boolean(state.embers && state.embers.on && state.embers.on[id]);
}
export function emberMult(state, key) {
  const on = state.embers && state.embers.on;
  if (!on) return 1;
  let mult = 1;
  if (key === 'damage') {
    if (on.crowd) mult *= 1 + Math.min(on.crowd.max, on.crowd.per * ebPeople(state.line));
    if (on.solo && !state.line.length) mult *= on.solo.damage;
    if (on.glass) mult *= on.glass.damage;
  } else if (key === 'speed') {
    if (on.solo && !state.line.length) mult *= on.solo.speed;
  } else if (key === 'mote') {
    if (on.greed) mult *= on.greed.light;
  } else if (key === 'crowdRate') {
    if (on.greed) mult *= on.greed.enemies;
  } else if (key === 'recharge') {
    if (on.quick) mult *= on.quick.recharge;
  } else if (key === 'lantern') {
    if (on.posts) mult *= on.posts.litScale;
  }
  return mult;
}
