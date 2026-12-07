// 시드 고정 난수(mulberry32). 같은 시드와 같은 입력이면 같은 판이 재현되어 테스트·버그 재현이 가능하다.
export function createRng(seed = 1) {
  let state = (seed >>> 0) || 1;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => Math.floor(min + (max - min + 1) * next()),
    pick: list => list[Math.floor(next() * list.length)],
    chance: probability => next() < probability,
    sign: () => (next() < 0.5 ? -1 : 1),
    getState: () => state,
    setState: value => { state = value >>> 0; },
  };
}
