// v0.36 갯마을 바다에서만 다르게 움직이는 무기(세기와 모양의 표는 kit.js EVO_SEA · SEA_ARMS).
// 배는 내가 지나온 길로 오지 않고 멀찍이 떨어져 돈다. 땅에 놓는 것을 앞세운 무기는 바다에서 배에 거의 닿지 않았다(배 상대 초당 피해: 철갑병 3 · 토템 91 · 실 252, 견주면 저격 1,697)
// → 실은 뱃머리에서 뻗어 나가 가까운 배들을 꿰고, 지뢰와 화산은 배가 갈 자리로 날아가고, 철갑병은 배까지 헤엄쳐 간다.
import { clamp, dist2 } from './math.js';
import { fusedEl, isAwake } from './kit.js';
import { gearMult } from './items.js';
import { tlBoss, tlLevel, tlLive, tlNearest } from './toolBase.js';

// look = 첫 배를 찾는 거리 · hop = 배에서 배로 건너가는 거리 · ships = 단계마다 꿰는 배의 수(evolved · awake = 오로라) · step = 실 점 사이 · grow = 뻗는 빠르기 · sag = 휘는 정도
const SEA_SILK = Object.freeze({ look: 285, hop: 250, ships: Object.freeze([1, 1, 2, 2, 3]), evolved: 4, awake: 6, step: 11, grow: 1500, sag: 0.24, pick: 0.2 });
const seaTaken = [];
const seaDone = foe => seaTaken.includes(foe);

// 바다의 실(thread.js가 매 틱 부른다): thread.sea = 뱃머리에서 가까운 배들을 차례로 꿰는 점들. 닿은 배를 지지는 일은 뒤따르는 실과 같다(thread.updateTangle)
export function seaThread(state, dt, level) {
  const { thread, player } = state;
  const sea = thread.sea || (thread.sea = { points: [], foes: [], long: 0, pickAt: 0, legs: [] });
  if (state.phase !== 'playing' || !level) {
    sea.points.length = 0;
    return;
  }
  const evolved = Boolean(fusedEl(state, 'silk'));
  const most = evolved ? (isAwake(state, 'silk') ? SEA_SILK.awake : SEA_SILK.evolved) : tlLevel(SEA_SILK.ships, level);
  const wide = 0.5 + 0.5 * gearMult(state, 'area');
  if (state.t >= sea.pickAt || sea.foes.some(foe => foe.dead || foe.cracked || foe.state === 'dead')) {
    sea.pickAt = state.t + SEA_SILK.pick;
    seaTaken.length = 0;
    let from = player;
    for (let i = 0; i < most; i++) {
      const foe = tlNearest(state, from.x, from.y, (i ? SEA_SILK.hop : SEA_SILK.look) * wide, seaDone);
      if (!foe) break;
      seaTaken.push(foe);
      from = foe;
    }
    // 앞에서부터 그대로인 데까지는 뻗은 채로 두고, 그 뒤만 새로 뻗는다
    let same = 0;
    while (same < seaTaken.length && seaTaken[same] === sea.foes[same]) same++;
    let kept = 0;
    for (let i = 0; i < same; i++) kept += sea.legs[i] || 0;
    sea.long = Math.min(sea.long, kept);
    sea.foes = seaTaken.slice();
  }
  sea.long += SEA_SILK.grow * dt;
  sea.points.length = 0;
  sea.legs.length = 0;
  let left = sea.long;
  let x0 = player.x;
  let y0 = player.y - 26;
  sea.foes.forEach((foe, n) => {
    const x1 = foe.x;
    const y1 = foe.y - (foe.kind === 'boss' || foe.midboss ? 30 : 6);
    const d = Math.hypot(x1 - x0, y1 - y0) || 1;
    sea.legs.push(d);
    if (left <= 0) return;
    // 좌우로 번갈아 휘고, 휜 정도가 천천히 출렁인다
    const bow = d * SEA_SILK.sag * (n % 2 ? -1 : 1) * (0.8 + 0.35 * Math.sin(state.t * 2.6 + n * 1.7));
    const mx = (x0 + x1) / 2 - ((y1 - y0) / d) * bow * 2;
    const my = (y0 + y1) / 2 + ((x1 - x0) / d) * bow * 2;
    const steps = Math.max(2, Math.round(d / SEA_SILK.step));
    const to = clamp(left / d, 0, 1);
    for (let i = n ? 1 : 0; i <= steps; i++) {
      const k = (i / steps) * to;
      const u = 1 - k;
      sea.points.push({ x: u * u * x0 + 2 * u * k * mx + k * k * x1, y: u * u * y0 + 2 * u * k * my + k * k * y1 });
    }
    left -= d;
    x0 = x1;
    y0 = y1;
  });
}

// 던져 둔 것이 닿기까지(sec초) 배가 갈 자리. spot = tlCrowd가 고른 자리
export function seaLead(state, spot, sec) {
  let foe = null;
  let best = 40 ** 2;
  for (const enemy of state.grid.query(spot.x, spot.y, 60, seaNear)) {
    const d = tlLive(enemy) && enemy.hull ? dist2(enemy.x, enemy.y, spot.x, spot.y) : Infinity;
    if (d < best) {
      best = d;
      foe = enemy;
    }
  }
  if (!foe || foe.v === undefined || foe.moored || tlBoss(state)) return spot;
  return { ...spot, x: spot.x + Math.sin(foe.turn) * foe.v * sec, y: spot.y + (state.voyage.vy - Math.cos(foe.turn) * foe.v * 0.86) * sec };
}
const seaNear = [];
