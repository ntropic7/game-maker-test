// 테스트 공용: 정해진 입력으로 시뮬레이션을 진행한다.
import { startNight, stepNight, drainEvents, chooseCard, STEP } from '../../src/core/sim.js';

export function run(state, seconds, input = { x: 0, y: 0 }, onEvent = null) {
  const steps = Math.round(seconds / STEP);
  const events = [];
  for (let i = 0; i < steps && state.phase !== 'ended'; i++) {
    const move = typeof input === 'function' ? input(state) : input;
    stepNight(state, STEP, move);
    for (const event of drainEvents(state)) {
      events.push(event);
      onEvent?.(event);
    }
  }
  return events;
}

export function night(options = {}) {
  return startNight({ seed: 42, firstNight: false, ...options });
}

// 주민을 직접 줄에 세운다(줄 길이에 따른 규칙을 빠르게 검사할 때).
export function giveLine(state, count) {
  for (let i = 0; i < count; i++) {
    state.line.push({ id: 9000 + i, x: state.player.x, y: state.player.y + 18 * (i + 1), variant: i % 5, named: null, status: 'line', fireCd: 1, joining: false });
  }
}

// 진행자(나방·꼬리물이·재덩이·주민 무리 생성)를 멈춘 조용한 밤. 검사할 규칙만 직접 배치한다.
export function clearWorld(state) {
  state.enemies.length = 0;
  state.lost.length = 0;
  state.hazards.length = 0;
  state.director.mothCarry = -1e9;
  state.director.nextBiterAt = 1e9;
  state.director.nextLumpAt = 1e9;
  state.director.clustersStarted = true;
  state.director.refills = [1e9, 1e9, 1e9];
}

export function toward(state, target) {
  const dx = target.x - state.player.x;
  const dy = target.y - state.player.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: dx / length, y: dy / length };
}

export { chooseCard, STEP };
