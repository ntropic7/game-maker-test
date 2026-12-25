// 몹이 돌진할 길(빨간 띠) 여러 개를 하나의 위험 구역으로 그린다(v0.30).
// 멧돼지는 셋에서 다섯이 함께 돌진한다. 띠를 따로따로 그리면 테두리가 서로 엉켜 어디가 위험하고 어디가 빈자리인지 읽히지 않는다.
// 그래서 채움은 한 번에 칠하고(겹쳐도 진해지지 않는다), 테두리는 다른 띠 안에 묻히는 부분을 빼고 바깥 것만 긋는다.
// 띠 하나: { x, y, a(각), len(길이), half(반폭), k(차오른 정도 0~1), hot(발동 직전의 흰 깜빡임) }
import { VX_FOE } from './vfxArt.js';

const FL_CORNER = [0, -1, 1, -1, 1, 1, 0, 1]; // 네 모서리: (길이 방향 0·1, 폭 방향 -1·1)

function flCorner(lane, i, out) {
  const u = FL_CORNER[i * 2] * lane.len;
  const v = FL_CORNER[i * 2 + 1] * lane.half;
  const c = Math.cos(lane.a);
  const s = Math.sin(lane.a);
  out.x = lane.x + u * c - v * s;
  out.y = lane.y + u * s + v * c;
  return out;
}

// 선분 p→q에서 띠 안에 들어간 구간 [t0, t1](없으면 null). 띠의 가장자리에 걸친 선은 밖으로 친다.
function flInside(lane, p, q) {
  const c = Math.cos(lane.a);
  const s = Math.sin(lane.a);
  const pu = (p.x - lane.x) * c + (p.y - lane.y) * s;
  const pv = -(p.x - lane.x) * s + (p.y - lane.y) * c;
  const du = (q.x - p.x) * c + (q.y - p.y) * s;
  const dv = -(q.x - p.x) * s + (q.y - p.y) * c;
  let t0 = 0;
  let t1 = 1;
  for (const [from, d, lo, hi] of [[pu, du, 0, lane.len], [pv, dv, -lane.half, lane.half]]) {
    if (Math.abs(d) < 1e-6) {
      if (from <= lo + 1e-3 || from >= hi - 1e-3) return null;
      continue;
    }
    const a = (lo - from) / d;
    const b = (hi - from) / d;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  return t1 - t0 > 1e-4 ? [t0, t1] : null;
}

// 겹친 띠들의 바깥 테두리: [{ x1, y1, x2, y2, hot }]
export function laneOutline(lanes) {
  const out = [];
  const p = { x: 0, y: 0 };
  const q = { x: 0, y: 0 };
  for (const lane of lanes) {
    for (let i = 0; i < 4; i++) {
      flCorner(lane, i, p);
      flCorner(lane, (i + 1) % 4, q);
      let open = [[0, 1]];
      for (const other of lanes) {
        if (other === lane || !open.length) continue;
        const cut = flInside(other, p, q);
        if (!cut) continue;
        const next = [];
        for (const [a, b] of open) {
          if (cut[0] > a) next.push([a, Math.min(b, cut[0])]);
          if (cut[1] < b) next.push([Math.max(a, cut[1]), b]);
        }
        open = next.filter(([a, b]) => b - a > 1e-4);
      }
      for (const [a, b] of open) {
        out.push({ x1: p.x + (q.x - p.x) * a, y1: p.y + (q.y - p.y) * a, x2: p.x + (q.x - p.x) * b, y2: p.y + (q.y - p.y) * b, hot: Boolean(lane.hot) });
      }
    }
  }
  return out;
}

function flRects(ctx, lanes, part) {
  const c = { x: 0, y: 0 };
  let any = false;
  ctx.beginPath();
  for (const lane of lanes) {
    const len = part ? lane.len * part(lane) : lane.len;
    if (!(len > 0)) continue;
    const cut = { ...lane, len };
    for (let i = 0; i < 4; i++) {
      flCorner(cut, i, c);
      if (i) ctx.lineTo(c.x, c.y);
      else ctx.moveTo(c.x, c.y);
    }
    ctx.closePath();
    any = true;
  }
  if (any) ctx.fill(); // 같은 방향으로 감은 네모들이라 겹친 자리도 한 번만 칠해진다
}

export function drawFoeLanes(ctx, lanes) {
  if (!lanes.length) return;
  ctx.fillStyle = VX_FOE.area;
  flRects(ctx, lanes);
  ctx.fillStyle = VX_FOE.fill;
  flRects(ctx, lanes, lane => (lane.hot ? 0 : lane.k));
  ctx.fillStyle = VX_FOE.fillHot;
  flRects(ctx, lanes, lane => (lane.hot ? lane.k : 0));
  const edge = laneOutline(lanes);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const e of edge) {
    ctx.moveTo(e.x1, e.y1);
    ctx.lineTo(e.x2, e.y2);
  }
  ctx.strokeStyle = 'rgba(30,6,6,0.5)';
  ctx.lineWidth = 5;
  ctx.stroke();
  for (const hot of [false, true]) {
    ctx.beginPath();
    for (const e of edge) {
      if (e.hot !== hot) continue;
      ctx.moveTo(e.x1, e.y1);
      ctx.lineTo(e.x2, e.y2);
    }
    ctx.strokeStyle = hot ? VX_FOE.hot : VX_FOE.line;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  // 방향 화살촉: 띠마다 셋. 다른 띠의 화살촉과 겹치는 자리는 건너뛴다
  const spots = [];
  for (const hot of [false, true]) {
    ctx.beginPath();
    for (const lane of lanes) {
      if (Boolean(lane.hot) !== hot) continue;
      const c = Math.cos(lane.a);
      const s = Math.sin(lane.a);
      for (let i = 1; i <= 3; i++) {
        const x = lane.x + c * lane.len * (i / 4);
        const y = lane.y + s * lane.len * (i / 4);
        if (spots.some(o => (o[0] - x) ** 2 + (o[1] - y) ** 2 < 26 * 26)) continue;
        spots.push([x, y]);
        ctx.moveTo(x + c * 10, y + s * 10);
        ctx.lineTo(x - c * 4 + s * 10, y - s * 4 - c * 10);
        ctx.lineTo(x - c * 4 - s * 10, y - s * 4 + c * 10);
        ctx.closePath();
      }
    }
    ctx.fillStyle = hot ? VX_FOE.hot : VX_FOE.arrow;
    ctx.fill();
  }
  ctx.lineCap = 'butt';
}
