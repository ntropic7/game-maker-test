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
// 이번 판에 주운 진주(갯마을 물때, core/tide.js)
export const emberPearls = state => (state.stats && state.stats.tide ? state.stats.tide.pearls : 0);
// 물방울 방패(왕집게의 능력): 방패가 있으면 하트 대신 방패가 터진다(player.hurtPlayer가 부른다). 터지는 물결은 emberRun.js가 다음 틱에 낸다
export function emberBlock(state) {
  const embers = state.embers;
  const spec = embers && embers.on && embers.on.guard;
  if (!spec || !embers.guard || !embers.guard.up) return false;
  embers.guard.up = false;
  embers.guard.pop = true;
  embers.guard.at = state.t + spec.every;
  return true;
}
export function emberMult(state, key) {
  const on = state.embers && state.embers.on;
  let mult = state.voyage && key === 'damage' ? state.voyage.arms : 1; // v0.35 바다의 배는 단단하고 띄엄띄엄 온다: 고른 무기가 함포에 묻히지 않게
  if (!on) return mult;
  if (key === 'damage') {
    if (on.crowd) mult *= 1 + Math.min(on.crowd.max, on.crowd.per * ebPeople(state.line));
    if (on.solo && !state.line.length) mult *= on.solo.damage;
    if (on.glass) mult *= on.glass.damage;
    if (on.pearl) mult *= 1 + Math.min(on.pearl.max, on.pearl.per * emberPearls(state));
  } else if (key === 'speed') {
    if (on.solo && !state.line.length) mult *= on.solo.speed;
    if (on.surf && state.embers.surf) mult *= 1 + on.surf.speed * state.embers.surf.k;
  } else if (key === 'cooldown') {
    if (on.drum && state.voyage && state.voyage.drumUntil > state.t) mult /= 1 + state.voyage.drumK; // v0.35 전투북: 배를 부순 뒤 잠깐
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
