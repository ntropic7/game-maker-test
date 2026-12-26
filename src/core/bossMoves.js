// v0.33 보스 특기가 나눠 쓰는 공격의 모양 셋(설계 docs/design/afterlight-v033-road-and-bosses.md §2). 무엇을 언제 쓰는지는 bossSpecial.js가 정한다.
//   띠(lane)  = 곧은 길. run초 동안 몸이 지나가거나(그림자 밤송이), run이 0이면 줄 전체가 한꺼번에 친다(거미줄)
//   휜 띠(arc) = 줄에 매달려 지나가는 길. 가운데로 갈수록 빠르다(왕거미의 그네)
//   고리(ring) = 땅을 타고 퍼지는 고리. 틈(gaps)으로 빠져나간다(장수풍뎅이의 땅 치기)
// 모두 먼저 빨갛게 보인 다음(at ~ go) 아프다. 둥근 자리는 지금처럼 enemies.addHazard를 쓴다.
// 상태: state.moves = { lanes[], arcs[], rings[] }(그림 render/moveFx.js · 봇은 읽기만) · owner = 'boss' 또는 중간 보스의 id. 임자가 쓰러지면 함께 사라진다
// 사건: moveWarn { kind, x, y, dur }(특기 한 번에 하나) · moveGo { kind, x, y } · moveRing { kind, x, y }
import { PLAYER } from './config.js';
import { clamp, dist2, distToSegment } from './math.js';
import { emit, newId } from './run.js';
import { hurtPlayer } from './player.js';

const MV_SNAP = 0.22; // 한꺼번에 치는 줄이 하얗게 남아 보이는 시간(이때는 아프지 않다)
export const setupMoves = () => ({ lanes: [], arcs: [], rings: [] });
const mvOf = state => state.moves || (state.moves = setupMoves());

export function warnMove(state, kind, x, y, dur) {
  emit(state, 'moveWarn', { kind, x, y, dur });
}
// (x, y)에서 각 a로 len만큼. half = 반폭
export function addLane(state, owner, kind, x, y, a, len, half, warn, run = 0) {
  const lane = { id: newId(state), kind, owner, x, y, a, dx: Math.cos(a), dy: Math.sin(a), len, half, at: state.t, go: state.t + warn, end: state.t + warn + (run || MV_SNAP), run, u: 0, on: false, hit: false };
  mvOf(state).lanes.push(lane);
  return lane;
}
// 축(px, py)에 길이 R인 줄로 매달려 a0에서 a1까지
export function addArc(state, owner, kind, px, py, R, a0, a1, half, warn, run) {
  const arc = { id: newId(state), kind, owner, px, py, R, a0, a1, half, at: state.t, go: state.t + warn, end: state.t + warn + run, run, u: 0, x: px + Math.cos(a0) * R, y: py + Math.sin(a0) * R, on: false, hit: false };
  mvOf(state).arcs.push(arc);
  return arc;
}
// gaps = 틈의 가운데 각, gap = 틈의 반각
export function addRing(state, owner, kind, x, y, { r0, r1, speed, band, gap }, gaps, warn) {
  const ring = { id: newId(state), kind, owner, x, y, r0, r1, speed, band, gaps, gap, at: state.t, go: state.t + warn, end: state.t + warn + (r1 - r0) / speed, r: r0, on: false, hit: false };
  mvOf(state).rings.push(ring);
  return ring;
}

export const arcEase = u => 0.5 - 0.5 * Math.cos(Math.PI * clamp(u, 0, 1)); // 끝에서 느리고 가운데에서 빠르다
export const arcAt = (arc, u, out = {}) => {
  const a = arc.a0 + (arc.a1 - arc.a0) * arcEase(u);
  out.x = arc.px + Math.cos(a) * arc.R;
  out.y = arc.py + Math.sin(a) * arc.R;
  return out;
};
// 각 a가 고리의 틈 안인가(pad = 몸이 차지하는 각)
export const inGap = (ring, a, pad = 0) => ring.gaps.some(g => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < ring.gap - pad);

function mvOwnerAlive(state, owner) {
  if (owner === 'boss') return Boolean(state.boss && state.boss.state !== 'dead');
  const mb = state.director && state.director.midboss;
  return Boolean(mb && !mb.dead && mb.id === owner);
}
// 특기가 끊기거나 보스가 쓰러지면 아직 남은 모양을 거둔다
export function clearMoves(state, owner) {
  const moves = state.moves;
  if (!moves) return;
  for (const list of [moves.lanes, moves.arcs, moves.rings]) {
    for (let i = list.length - 1; i >= 0; i--) if (list[i].owner === owner) list.splice(i, 1);
  }
}

function mvStep(state, list, step) {
  let write = 0;
  for (const item of list) {
    if (state.t >= item.end || !mvOwnerAlive(state, item.owner)) continue;
    list[write++] = item;
    if (state.t < item.go) continue;
    const first = !item.on;
    if (first) {
      item.on = true;
      emit(state, item.gaps ? 'moveRing' : 'moveGo', { kind: item.kind, x: item.x, y: item.y, id: item.id });
    }
    if (state.phase === 'playing') step(item, first);
  }
  list.length = write;
}
const mvSpot = { x: 0, y: 0 };
export function updateMoves(state) {
  const { moves, player } = state;
  if (!moves) return;
  const body = PLAYER.hurtRadius;
  const strike = item => {
    item.hit = true;
    hurtPlayer(state, item.kind);
  };
  if (moves.lanes.length) {
    mvStep(state, moves.lanes, (lane, first) => {
      const from = lane.u * lane.len;
      lane.u = lane.run ? clamp((state.t - lane.go) / lane.run, 0, 1) : 1;
      if (lane.hit || (!lane.run && !first)) return;
      const to = lane.u * lane.len;
      const start = lane.run ? from : 0;
      if (distToSegment(player.x, player.y, lane.x + lane.dx * start, lane.y + lane.dy * start, lane.x + lane.dx * to, lane.y + lane.dy * to) < lane.half + body) strike(lane);
    });
  }
  if (moves.arcs.length) {
    mvStep(state, moves.arcs, arc => {
      const { x, y } = arc;
      arc.u = clamp((state.t - arc.go) / arc.run, 0, 1);
      arcAt(arc, arc.u, mvSpot);
      arc.x = mvSpot.x;
      arc.y = mvSpot.y;
      if (!arc.hit && distToSegment(player.x, player.y, x, y, arc.x, arc.y) < arc.half + body) strike(arc);
    });
  }
  if (moves.rings.length) {
    mvStep(state, moves.rings, ring => {
      ring.r = ring.r0 + ring.speed * (state.t - ring.go);
      if (ring.hit) return;
      const d = Math.sqrt(dist2(player.x, player.y, ring.x, ring.y));
      if (Math.abs(d - ring.r) > ring.band / 2 + body * 0.6) return;
      if (!inGap(ring, Math.atan2(player.y - ring.y, player.x - ring.x), (body * 0.4) / Math.max(40, d))) strike(ring);
    });
  }
}
