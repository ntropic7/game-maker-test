// v0.13 테스트 공용(안개 나루): 조용한 나루 밤, 물·기슭 판정, 경로 추적.
// 결함 재현 테스트는 todo('F#')로 남긴다. 번호는 docs/qa/afterlight-v013-balance.md의 결함 목록과 대응한다.
import { startNight, stepNight, drainEvents, chooseCard, STEP } from '../../src/core/sim.js';
import { NIGHTS } from '../../src/core/config.js';
import { blocked, sideOf } from '../../src/core/terrain.js';
import { clearWorld } from './helpers.js';
import { placePlayer } from './helpers12.js';

export const FERRY = NIGHTS.ferry;
export const FERRY_LH = FERRY.world.lighthouse; // (560, 880)
export const STONE = FERRY.terrain.crossings.find(c => c.id === 'stone'); // x 470~550, y 590~750
export const PONTOON = FERRY.terrain.crossings.find(c => c.id === 'pontoon'); // x 810~890, y 590~750
export const RIVER = FERRY.terrain.water[0]; // y 600~740

// 나루 한 판(첫 방문, 80초 너울). 옵션으로 사건·시드를 바꾼다.
export function ferryNight(options = {}) {
  return startNight({ seed: 42, firstNight: false, night: 'ferry', event: null, slot80: 'neoul', firstVisit: true, ...options });
}

// 생성이 멈춘 나루 밤: 검사할 것만 직접 놓는다.
export function quietFerry(options = {}) {
  const state = ferryNight(options);
  clearWorld(state);
  state.line.length = 0;
  state.director.cagedTimer = 1e9;
  state.director.namedDone = { neoul: true, dodam: true, rang: true };
  state.director.ferryTip = true;
  state.player.fireCd = 1e9; // 쏘지 않는다(필요한 테스트만 켠다)
  state.events.length = 0; // 시작 무리 사건(clusterAppeared 등)을 비운다
  return state;
}

export const inWater = (state, x, y, kind = 'person') => blocked(state, x, y, kind);
export const onRect = (rect, x, y) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
export const side = (state, y) => sideOf(state, y);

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

// 한 개체의 기슭 이동을 추적한다: 강 띠(y 600~740)를 지날 때 돌다리 사각형 안이었는지 본다.
// 반환 객체의 crossings: [{from, to, viaStone, viaPontoon, t}]
export function crossingTracker(state) {
  const memo = new Map();
  const result = { crossings: [], illegal: [] };
  result.observe = (entity, key = entity.id) => {
    const s = sideOf(state, entity.y);
    let m = memo.get(key);
    if (!m) {
      m = { side: s === 'river' ? null : s, stone: false, pontoon: false };
      memo.set(key, m);
    }
    if (s === 'river') {
      if (onRect(STONE, entity.x, entity.y)) m.stone = true;
      if (onRect(PONTOON, entity.x, entity.y)) m.pontoon = true;
      return;
    }
    if (m.side && m.side !== s) {
      const item = { key, from: m.side, to: s, viaStone: m.stone, viaPontoon: m.pontoon, t: Math.round(state.t * 100) / 100, x: Math.round(entity.x), y: Math.round(entity.y) };
      result.crossings.push(item);
      if (!m.stone && !m.pontoon) result.illegal.push(item);
    }
    m.side = s;
    m.stone = false;
    m.pontoon = false;
  };
  return result;
}

export { placePlayer, STEP };
