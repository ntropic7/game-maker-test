// 적응형 해상도: 화면을 몇 배로 그릴지 2초마다 정한다(main.js가 프레임마다 sample을 부르고, true가 오면 캔버스 크기를 다시 잡는다).
// 조명 합성 비용은 화면 픽셀 수에 비례하므로 저사양 폰에서 가장 효과가 크다. 프레임이 밀리면 0.25씩 낮추고(최저 1), 여유가 이어지면 올린다.
// v0.29 위쪽 한계 1.5 → 2: 외곽선 그림은 배율이 낮으면 선이 번져 보인다. 1.5에서 시작하고 여유가 보이면 한 번에 끝까지 올린다.
// 1.5 위에서는 이 기기의 가장 빠른 간격(best)보다 뚜렷이 느려지기만 해도 내려온다(120Hz 폰은 21ms 선에 걸리기 한참 전에 이미 끊겨 보인다).
// v0.30(오너 테스트 #9 기록: 749x702@2.625에서 1.5로 끝났다): 적이 몰려 느려진 것까지 해상도 탓으로 보고 판이 끝날 때까지 흐리게 두었다.
// 이제 1.5로 내려 보고 정말 빨라졌는지 잰다. 빨라지지 않았으면 해상도 탓이 아니므로 되돌리고, 빨라졌으면 한 칸 아래(1.75)까지만 다시 올려 본다.
// 무슨 까닭으로 바꿨는지 log에 남겨 판 기록에 싣는다.
export const QUALITY = Object.freeze({
  base: 1.5, // 시작 배율
  floor: 1,
  step: 0.25,
  window: 2, // 초. 한 번 재는 길이
  calm: 4, // 이만큼 잇달아 여유로우면 올린다
  slow: 1.35, // 1.5 위: 가장 빠른 간격의 이 배보다 느리면 내린다
  gain: 0.9, // 내린 뒤 이 배보다 빨라졌어야 해상도 탓
  rest: 6, // 되돌린 뒤 이만큼(재는 횟수)은 다시 의심하지 않는다
  futile: 2, // 헛되이 내린 횟수가 이만큼이면 선명한 채로 둔다(아주 느려질 때만 내린다)
  logMax: 16,
});

export function createQuality(limit, Q = QUALITY) {
  const cap = Math.max(1, Number(limit) || 1);
  const q = { max: cap, dpr: Math.min(Q.base, cap), locked: false, best: Infinity, log: [] };
  let frames = 0;
  let time = 0;
  let work = 0;
  let calm = 0;
  let clock = 0;
  let trial = null; // 해상도 탓인지 보려고 1.5로 내려 보는 중: { from 내리기 전 배율, ms 그때의 간격, n 그 뒤로 잰 횟수 }
  let rest = 0;
  let futile = 0;
  const set = (dpr, why, ms, cost) => {
    if (q.log.length < Q.logMax) q.log.push([Math.round(clock), dpr, why, Math.round(ms * 10) / 10, Math.round(cost * 10) / 10]);
    q.dpr = dpr;
    calm = 0;
    return true;
  };
  // dt 초 · workMs 그 프레임에 쓴 시간. 배율이 바뀌었으면 true
  q.sample = (dt, workMs) => {
    frames += 1;
    time += dt;
    work += workMs;
    if (time < Q.window) return false;
    const ms = (time / frames) * 1000;
    const cost = work / frames;
    clock += time;
    frames = 0;
    time = 0;
    work = 0;
    q.best = Math.min(q.best, ms);
    if (rest > 0) rest -= 1;
    if (trial) {
      trial.n += 1;
      if (trial.n < 2) return false; // 크기를 바꾼 직후 한 번은 건너뛴다(캔버스를 새로 잡느라 느리다)
      const { from, ms: before } = trial;
      trial = null;
      if (ms < before * Q.gain) {
        q.max = Math.max(Q.base, from - Q.step); // 정말 빨라졌다: 그 배율은 버겁다. 한 칸 아래까지만 다시 올려 본다
        return false;
      }
      futile += 1;
      rest = Q.rest;
      return set(from, 'back', ms, cost);
    }
    const sharp = q.dpr > Q.base;
    if (sharp && (cost > 9 || ms > 21)) {
      q.max = Math.max(Q.base, q.dpr - Q.step);
      return set(Q.base, 'heavy', ms, cost);
    }
    if (sharp && rest === 0 && futile < Q.futile && ms > q.best * Q.slow) {
      trial = { from: q.dpr, ms, n: 0 };
      return set(Q.base, 'slow', ms, cost);
    }
    if (!sharp && (ms > 21 || cost > 12) && q.dpr > Q.floor) return set(Math.max(Q.floor, q.dpr - Q.step), 'heavy', ms, cost);
    if (ms < 18 && cost < 6 && q.dpr < q.max) {
      calm += 1;
      if (calm >= Q.calm) return set(q.dpr < Q.base ? Math.min(q.max, q.dpr + Q.step) : q.max, 'up', ms, cost);
    } else calm = 0;
    return false;
  };
  q.lock = dpr => {
    q.locked = Boolean(dpr);
    q.dpr = dpr ? Math.min(2, dpr) : q.max;
    trial = null;
    return q.dpr;
  };
  return q;
}
