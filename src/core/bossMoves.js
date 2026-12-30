// v0.33 보스 특기가 나눠 쓰는 공격의 모양(설계 docs/design/afterlight-v033-road-and-bosses.md §2). 무엇을 언제 쓰는지는 bossSpecial.js · shoreSpecial.js가 정한다.
//   띠(lane)    = 곧은 길. run초 동안 몸이 지나가거나(그림자 밤송이), run이 0이면 줄 전체가 한꺼번에 친다(거미줄 · 문어 다리)
//                 tail = 몸이 길다: 머리가 지나간 뒤에도 꼬리가 다 지나갈 때까지 아프다(이무기) · back = 끝까지 갔다가 되돌아온다(왕집게) · spin = 한끝을 축으로 돈다(소용돌이)
//   휜 띠(arc)   = 줄에 매달려 지나가는 길. 가운데로 갈수록 빠르다(왕거미의 그네). R2 · rot이 있으면 타원을 고르게 돈다(던진 집게)
//   고리(ring)   = 땅을 타고 퍼지는 고리. 틈(gaps)으로 빠져나간다(장수풍뎅이의 땅 치기). speed가 음수면 좁아진다(이무기의 몸) · turn이 있으면 틈이 돈다
//   부채꼴(cone) = 휘두르는 자리. 한꺼번에 친다(집게 휘두르기 · 다리 휩쓸기)
//   떠도는 것(mover) = 땅 위를 흘러가는 둥근 것(거품 · 물기둥). seek이면 나를 천천히 따라온다
// 모두 먼저 빨갛게 보인 다음(at ~ go) 아프다. 둥근 자리는 지금처럼 enemies.addHazard를 쓴다.
// 상태: state.moves = { lanes[], arcs[], rings[], cones[], movers[] }(그림 render/moveFx.js · 봇은 읽기만) · owner = 'boss' 또는 중간 보스의 id. 임자가 쓰러지면 함께 사라진다
// 사건: moveWarn { kind, x, y, dur }(특기 한 번에 하나) · moveGo { kind, x, y } · moveRing { kind, x, y } · moverPop { kind, x, y }
import { PLAYER } from './config.js';
import { clamp, dist2, distToSegment } from './math.js';
import { emit, newId } from './run.js';
import { hurtPlayer } from './player.js';
import { voyCore } from './voyageHull.js';

const MV_SNAP = 0.22; // 한꺼번에 치는 것이 하얗게 남아 보이는 시간(이때는 아프지 않다)
export const setupMoves = () => ({ lanes: [], arcs: [], rings: [], cones: [], movers: [] });
const mvOf = state => state.moves || (state.moves = setupMoves());

// ── 보스 파일들이 함께 쓰는 작은 것 ──
export const bmOwner = b => (b.kind === 'boss' ? 'boss' : b.id);
export const bmAim = (b, to) => Math.atan2(to.y - b.y, to.x - b.x);
// 숨었다가 덮치는 특기의 횟수: 반쯤 다치기 전에는 한 번 적다(숨어 있는 동안은 때릴 수 없어 싸움이 늘어진다)
export const bmHops = (b, spec) => Math.max(1, spec.hops - (b.phase2 ? 0 : 1));
export function bmSet(b, next, time) {
  b.state = next;
  b.timer = time;
  b.timerMax = time;
}

// (x, y)에서 (dx, dy) 방향으로 맵 안(반지름 r 여유)에 머물 수 있는 거리
export function bmRunway(x, y, dx, dy, world, r) {
  let t = Infinity;
  if (dx > 1e-6) t = Math.min(t, (world.width - r - x) / dx);
  else if (dx < -1e-6) t = Math.min(t, (r - x) / dx);
  if (dy > 1e-6) t = Math.min(t, (world.height - r - y) / dy);
  else if (dy < -1e-6) t = Math.min(t, (r - y) / dy);
  return Math.max(0, t);
}

export function warnMove(state, kind, x, y, dur) {
  emit(state, 'moveWarn', { kind, x, y, dur });
}
// (x, y)에서 각 a로 len만큼. half = 반폭
export function addLane(state, owner, kind, x, y, a, len, half, warn, run = 0, extra = null) {
  const lane = { id: newId(state), kind, owner, x, y, a, dx: Math.cos(a), dy: Math.sin(a), len, half, at: state.t, go: state.t + warn, end: state.t + warn + (run || MV_SNAP), run, u: 0, pos: 0, on: false, hit: false };
  if (extra) {
    Object.assign(lane, extra);
    if (extra.tail) lane.end = lane.go + run * (1 + extra.tail / len);
    if (extra.spin) lane.a0 = a;
  }
  mvOf(state).lanes.push(lane);
  return lane;
}
// 축(px, py)에 길이 R인 줄로 매달려 a0에서 a1까지. extra = { R2, rot }: 가로 R · 세로 R2인 타원(rot만큼 돌려 놓은 것)을 고르게 돈다
export function addArc(state, owner, kind, px, py, R, a0, a1, half, warn, run, extra = null) {
  const arc = { id: newId(state), kind, owner, px, py, R, a0, a1, half, at: state.t, go: state.t + warn, end: state.t + warn + run, run, u: 0, x: 0, y: 0, on: false, hit: false, ...extra };
  arcAt(arc, 0, mvSpot);
  arc.x = mvSpot.x;
  arc.y = mvSpot.y;
  mvOf(state).arcs.push(arc);
  return arc;
}
// gaps = 틈의 가운데 각, gap = 틈의 반각. turn = 초당 틈이 도는 각
export function addRing(state, owner, kind, x, y, { r0, r1, speed, band, gap }, gaps, warn, turn = 0) {
  const ring = { id: newId(state), kind, owner, x, y, r0, r1, speed, band, gaps, gap, at: state.t, go: state.t + warn, end: state.t + warn + (r1 - r0) / speed, r: r0, turn, on: false, hit: false };
  if (turn) ring.base = gaps.slice();
  mvOf(state).rings.push(ring);
  return ring;
}
// (x, y)에서 각 a를 가운데로 양쪽 half(라디안)만큼, r0~r1
export function addCone(state, owner, kind, x, y, a, half, r0, r1, warn) {
  const cone = { id: newId(state), kind, owner, x, y, a, half, r0, r1, at: state.t, go: state.t + warn, end: state.t + warn + MV_SNAP, on: false, hit: false };
  mvOf(state).cones.push(cone);
  return cone;
}
// warn 동안 그 자리에서 자라고, 그다음 life초 동안 흘러간다. seek = 초당 나에게 고개를 돌리는 각(0이면 곧게)
export function addMover(state, owner, kind, x, y, a, speed, r, warn, life, seek = 0) {
  const mover = { id: newId(state), kind, owner, x, y, a, speed, r, at: state.t, go: state.t + warn, end: state.t + warn + life, seek, on: false, hit: false };
  mvOf(state).movers.push(mover);
  return mover;
}

export const arcEase = u => 0.5 - 0.5 * Math.cos(Math.PI * clamp(u, 0, 1)); // 끝에서 느리고 가운데에서 빠르다
export const arcAngle = (arc, u) => arc.a0 + (arc.a1 - arc.a0) * (arc.R2 ? clamp(u, 0, 1) : arcEase(u));
export function arcAt(arc, u, out = {}) {
  const a = arcAngle(arc, u);
  const x = Math.cos(a) * arc.R;
  const y = Math.sin(a) * (arc.R2 || arc.R);
  const c = Math.cos(arc.rot || 0);
  const s = Math.sin(arc.rot || 0);
  out.x = arc.px + x * c - y * s;
  out.y = arc.py + x * s + y * c;
  return out;
}
// 되돌아오는 띠에서 몸이 있는 자리(0~1): 갔다가, 끝에서 잠깐 멈추고, 돌아온다
export function laneShare(lane, u) {
  if (!lane.back) return u;
  if (u < 0.44) return u / 0.44;
  return u < 0.56 ? 1 : clamp((1 - u) / 0.44, 0, 1);
}
// 각 a가 고리의 틈 안인가(pad = 몸이 차지하는 각)
export const inGap = (ring, a, pad = 0) => ring.gaps.some(g => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < ring.gap - pad);
// (x, y)가 부채꼴 안인가(pad = 몸 반지름)
export function inCone(cone, x, y, pad = 0) {
  const d = Math.hypot(x - cone.x, y - cone.y);
  if (d < cone.r0 - pad || d > cone.r1 + pad) return false;
  const off = Math.atan2(y - cone.y, x - cone.x) - cone.a;
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < cone.half + Math.asin(Math.min(1, pad / Math.max(d, 1)));
}

function mvOwnerAlive(state, owner) {
  if (owner === 'boss') return Boolean(state.boss && state.boss.state !== 'dead');
  const mb = state.director && state.director.midboss;
  return Boolean(mb && !mb.dead && mb.id === owner);
}
// 특기가 끊기거나 보스가 쓰러지면 아직 남은 모양과 아직 치지 않은 둥근 자리를 거둔다
export function clearMoves(state, owner) {
  for (let i = state.hazards.length - 1; i >= 0; i--) if (state.hazards[i].special === owner && !state.hazards[i].resolved) state.hazards.splice(i, 1);
  const moves = state.moves;
  if (!moves) return;
  for (const list of Object.values(moves)) {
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
export function updateMoves(state, dt = 1 / 60) {
  const { moves, player } = state;
  if (!moves) return;
  // 맞는 자리: 걷는 나는 가슴의 작은 원 하나, 배(v0.35)는 뱃머리 · 가운데 · 고물의 원 셋
  const spots = state.voyage ? voyCore(state) : null;
  const body = spots ? spots[1].r : PLAYER.hurtRadius;
  const strike = item => {
    item.hit = true;
    hurtPlayer(state, item.kind);
  };
  const near = (spot, r, lane, from, to) => distToSegment(spot.x, spot.y, lane.x + lane.dx * from, lane.y + lane.dy * from, lane.x + lane.dx * to, lane.y + lane.dy * to) < lane.half + r;
  const onLane = (lane, from, to) => (spots ? spots.some(spot => near(spot, spot.r, lane, from, to)) : near(player, body, lane, from, to));
  if (moves.lanes.length) {
    mvStep(state, moves.lanes, (lane, first) => {
      const past = state.t - lane.go;
      if (lane.spin) {
        // 도는 다리: 처음에는 천천히 움직이기 시작한다
        lane.a = lane.a0 + lane.spin * (past < 0.5 ? past * past : past - 0.25);
        lane.dx = Math.cos(lane.a);
        lane.dy = Math.sin(lane.a);
        lane.u = clamp(past / lane.run, 0, 1);
        if (!lane.hit && onLane(lane, lane.r0 || 0, lane.len)) strike(lane);
        return;
      }
      const from = lane.pos;
      lane.u = lane.run ? Math.max(0, past / lane.run) : 1;
      if (lane.tail) {
        lane.pos = lane.u * lane.len;
        if (!lane.hit && lane.pos - lane.tail < lane.len && onLane(lane, clamp(lane.pos - lane.tail, 0, lane.len), Math.min(lane.pos, lane.len))) strike(lane);
        return;
      }
      lane.u = Math.min(1, lane.u);
      lane.pos = laneShare(lane, lane.u) * lane.len;
      if (lane.hit || (!lane.run && !first)) return;
      if (onLane(lane, lane.run ? from : 0, lane.pos)) strike(lane);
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
      const past = state.t - ring.go;
      ring.r = ring.r0 + ring.speed * past;
      if (ring.turn) for (let i = 0; i < ring.gaps.length; i++) ring.gaps[i] = ring.base[i] + ring.turn * past;
      if (ring.hit) return;
      const d = Math.sqrt(dist2(player.x, player.y, ring.x, ring.y));
      if (Math.abs(d - ring.r) > ring.band / 2 + body * 0.6) return;
      if (!inGap(ring, Math.atan2(player.y - ring.y, player.x - ring.x), (body * 0.4) / Math.max(40, d))) strike(ring);
    });
  }
  if (moves.cones.length) mvStep(state, moves.cones, (cone, first) => { if (first && (spots ? spots.some(spot => inCone(cone, spot.x, spot.y, spot.r * 0.7)) : inCone(cone, player.x, player.y, body * 0.8))) strike(cone); });
  if (moves.movers.length) {
    const { width, height } = state.world;
    mvStep(state, moves.movers, mover => {
      if (mover.seek) {
        const off = Math.atan2(player.y - mover.y, player.x - mover.x) - mover.a;
        mover.a += clamp(Math.atan2(Math.sin(off), Math.cos(off)), -mover.seek * dt, mover.seek * dt);
      }
      mover.x += Math.cos(mover.a) * mover.speed * dt;
      mover.y += Math.sin(mover.a) * mover.speed * dt;
      if (mover.x < -60 || mover.y < -60 || mover.x > width + 60 || mover.y > height + 60) mover.end = state.t;
      if (mover.hit || dist2(mover.x, mover.y, player.x, player.y) > (mover.r + body) ** 2) return;
      strike(mover);
      if (!mover.seek) { // 거품은 부딪히면 터지고, 물기둥은 그대로 간다
        mover.end = state.t;
        emit(state, 'moverPop', { kind: mover.kind, x: mover.x, y: mover.y });
      }
    });
  }
}
