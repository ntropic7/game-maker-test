// 테스트 공용: 틱 단위 진행과 경유점을 따라 걷는 입력
import { stepNight, drainEvents, chooseCard, STEP } from '../../src/core/sim.js';

// 틱 단위 진행. input은 벡터 또는 (state) => 벡터. keepAlive면 하트를 채워 판이 끝나지 않게 한다.
// onTick(state, events)이 true를 돌려주면 멈춘다. autoCards면 카드 창을 첫 장으로 바로 닫는다(10% 속도로 흐르지 않게).
export function tick(state, seconds, input = { x: 0, y: 0 }, { keepAlive = true, noFire = true, onTick = null, autoCards = false } = {}) {
  const steps = Math.round(seconds / STEP);
  const events = [];
  for (let i = 0; i < steps && state.phase !== 'ended'; i++) {
    if (autoCards) for (let c = 0; c < 10 && state.phase === 'cards' && state.cards.offer; c++) chooseCard(state, state.cards.offer[0].id);
    stepNight(state, STEP, typeof input === 'function' ? input(state) : input);
    const fresh = drainEvents(state);
    events.push(...fresh);
    if (keepAlive && state.player.hearts < 2) state.player.hearts = state.player.maxHearts;
    if (noFire) state.player.fireCd = 1e9;
    if (onTick && onTick(state, fresh)) break;
  }
  return events;
}

export function towardPoint(state, x, y) {
  const dx = x - state.player.x;
  const dy = y - state.player.y;
  const d = Math.hypot(dx, dy);
  return d < 2 ? { x: 0, y: 0 } : { x: dx / d, y: dy / d };
}

// 경유점을 차례로 걷는 입력(사람처럼 이동 벡터만 쓴다).
export function walkPath(points, reach = 8) {
  let index = 0;
  return state => {
    while (index < points.length && Math.hypot(points[index].x - state.player.x, points[index].y - state.player.y) < reach) index++;
    if (index >= points.length) return { x: 0, y: 0 };
    return towardPoint(state, points[index].x, points[index].y);
  };
}
