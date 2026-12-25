// 조종하는 세 사람(피오 · 다올 · 도담)을 그리는 붓. 오너 12-25: "눈이랑 이런 게 부자연스럽다 … 느낌은 좋은데 막 그린 것 같다".
// 전 그림은 곧은 선으로 이은 조각마다 같은 굵기의 선과 똑같은 초승달 그늘을 둘러, 종이를 오려 붙인 것처럼 보였다. 여기 붓은
//   · 모든 모양을 매끈한 곡선으로 잇는다(모서리는 일부러 찍은 자리에만 생긴다)
//   · 안쪽 선은 시작과 끝이 가늘어진다. 겹치는 자리에는 선 대신 그림자를 드리운다
//   · 그늘은 조각마다 손으로 넣는다(chTone · chFade). 자동 초승달은 쇠붙이에만 쓴다
import { TAU, lerp } from '../core/math.js';
import { penPart, penOnly } from './pen.js';

export const CH_SKIN = Object.freeze({ base: '#ffdcb8', light: '#fff1de', shade: '#f0ab86', deep: '#d4805e', blush: '#ff8a78', ink: '#8a4530', line: '#b5674a' });
export const CH_GOLD = Object.freeze({ base: '#f6b93f', light: '#fff2b0', shade: '#b0701c', ink: '#5c3410' });
export const CH_WOOD = Object.freeze({ base: '#9c6238', light: '#d99c62', shade: '#5f3820', ink: '#3a2014' });
export const CH_LEATHER = Object.freeze({ base: '#8f5630', light: '#c98a56', shade: '#5c341e', ink: '#331a10' });

// ───────────── 곡선 ─────────────
const chDir = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
// 두 점 사이의 손잡이 점 둘. [x, y, 1]은 모서리
function chHandles(pts, i, closed) {
  const n = pts.length;
  const at = k => pts[(k + n) % n];
  const a = at(i);
  const b = at(i + 1);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.36;
  const da = a[2] || (!closed && i === 0) ? chDir(a, b) : chDir(at(i - 1), b);
  const db = b[2] || (!closed && i === n - 2) ? chDir(a, b) : chDir(a, at(i + 2));
  return [a, [a[0] + da[0] * len, a[1] + da[1] * len], [b[0] - db[0] * len, b[1] - db[1] * len], b];
}
export function chCurve(p, pts, closed = true, move = true) {
  if (move) p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (closed ? pts.length : pts.length - 1); i++) {
    const [, h, k, b] = chHandles(pts, i, closed);
    p.bezierCurveTo(h[0], h[1], k[0], k[1], b[0], b[1]);
  }
  if (closed) p.closePath();
}
// 같은 곡선을 잘게 나눈 점들(굵기가 변하는 획 · 머리카락)
function chTrace(pts, step = 9) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, h, k, b] = chHandles(pts, i, false);
    for (let j = i ? 1 : 0; j <= step; j++) {
      const t = j / step;
      const u = 1 - t;
      out.push([u * u * u * a[0] + 3 * u * u * t * h[0] + 3 * u * t * t * k[0] + t * t * t * b[0], u * u * u * a[1] + 3 * u * u * t * h[1] + 3 * u * t * t * k[1] + t * t * t * b[1]]);
    }
  }
  return out;
}
// 점줄 양옆으로 half(t)만큼 벌린 두 가장자리
function chEdges(line, half) {
  const n = line.length - 1;
  const left = [];
  const right = [];
  line.forEach((q, i) => {
    const [dx, dy] = chDir(line[Math.max(0, i - 1)], line[Math.min(n, i + 1)]);
    const w = half(i / n);
    left.push([q[0] + dy * w, q[1] - dx * w]);
    right.push([q[0] - dy * w, q[1] + dx * w]);
  });
  return [left, right];
}
const chLoop = (p, list) => { list.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); };
function chBand(g, color, line, half) {
  if (line.length < 2) return;
  const [left, right] = chEdges(line, half);
  g.fillStyle = color;
  g.beginPath();
  chLoop(g, left.concat(right.reverse()));
  g.fill();
}
// 붓 자국: 가운데가 굵고 양 끝이 가늘다(from/to = 양 끝의 굵기 비율)
export function chInk(g, color, width, pts, from = 0, to = 0) {
  penOnly(() => chBand(g, color, chTrace(pts), t => (width / 2) * Math.max(0.03, lerp(t < 0.5 ? from : to, 1, Math.sin(t * Math.PI) ** 0.75))));
}
// 조각 안에 칠하는 것들(penPart의 inside에서만 부른다: 이미 그 모양으로 오려져 있다)
export function chTone(c, color, pts, alpha = 1) {
  c.save();
  c.globalAlpha *= alpha;
  c.fillStyle = color;
  c.beginPath();
  chCurve(c, pts);
  c.fill();
  c.restore();
}
export function chFade(c, x0, y0, x1, y1, stops) {
  const grad = c.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  c.fillStyle = grad;
  c.fillRect(-160, -170, 320, 220);
}
export function chPool(c, x, y, r, color, alpha = 1, squash = 1) {
  c.save();
  c.translate(x, y);
  c.scale(1, squash);
  c.globalAlpha *= alpha;
  const grad = c.createRadialGradient(0, 0, 0, 0, 0, r);
  grad.addColorStop(0, color);
  grad.addColorStop(0.45, `${color}99`);
  grad.addColorStop(1, `${color}00`);
  c.fillStyle = grad;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.restore();
}

// 모서리와 매끈한 자리가 섞인 윤곽(앞머리 · 옷단). [x, y] = 매끈하게 지나는 점 · [x, y, b] = 모서리이고, 앞 점에서 여기까지의 선이 바깥(시계 방향)으로 b만큼 부푼다
export function chContour(p, pts) {
  const n = pts.length;
  p.moveTo(pts[0][0], pts[0][1]);
  const smooth = pts.map(q => (q.length > 2 ? [q[0], q[1], 1] : q));
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    if (b.length > 2 && a.length > 2) {
      const [dx, dy] = chDir(a, b);
      p.quadraticCurveTo((a[0] + b[0]) / 2 + dy * b[2] * 2, (a[1] + b[1]) / 2 - dx * b[2] * 2, b[0], b[1]);
    } else {
      const [, h, k] = chHandles(smooth, i, true);
      p.bezierCurveTo(h[0], h[1], k[0], k[1], b[0], b[1]);
    }
  }
  p.closePath();
}

// 같은 윤곽을 grow만큼 키운 점들. 밖으로 나온 모서리는 더 멀리 빼서 먹선이 뾰족하게 빠지고, 골은 조금만 민다
function chSwell(pts, grow) {
  const n = pts.length;
  let turn = 0;
  for (let i = 0; i < n; i++) { const a = pts[i]; const b = pts[(i + 1) % n]; turn += a[0] * b[1] - b[0] * a[1]; }
  const s = turn > 0 ? 1 : -1;
  // 모서리끼리 잇는 선은 부풀어 있으므로 그 손잡이 점(chContour와 같은 자리)에서 본 방향을 쓴다
  const knob = (a, b) => { const [dx, dy] = chDir(a, b); return [(a[0] + b[0]) / 2 + dy * b[2] * 2, (a[1] + b[1]) / 2 - dx * b[2] * 2]; };
  return pts.map((q, i) => {
    const prev = pts[(i + n - 1) % n];
    const next = pts[(i + 1) % n];
    const [ax, ay] = chDir(prev.length > 2 && q.length > 2 ? knob(prev, q) : prev, q);
    const [bx, by] = chDir(q, next.length > 2 && q.length > 2 ? knob(q, next) : next);
    const out = (ax * by - ay * bx) * s; // 0보다 크면 밖으로 나온 자리
    const sharp = q.length > 2 && ax * bx + ay * by < 0.3;
    const [ux, uy] = sharp && out > 0 ? chDir([bx, by], [ax, ay]) : chDir([0, 0], [(ay + by) * s, -(ax + bx) * s]);
    const d = grow * (!sharp ? 1 : out > 0 ? 2.3 : 1.2);
    return [q[0] + ux * d, q[1] + uy * d, ...q.slice(2)];
  });
}

// 모서리가 뾰족한 윤곽의 먹선(penPart의 hull)
export const chSpiked = pts => (g, grow) => {
  g.lineWidth = grow * 0.9;
  g.stroke();
  g.beginPath();
  chContour(g, chSwell(pts, grow));
  g.fill();
};

// ───────────── 천 ─────────────
// 옷단: [끝, 부푼 정도, 골, 부푼 정도, 끝 …]. 골에서는 두 가장자리가 모두 주름 방향(root 쪽)으로 만난다. 그래야 천이 겹친 것처럼 보인다
export function chHem(p, root, list, dipFirst = false) {
  for (let i = 1; i < list.length; i += 2) {
    const k = list[i];
    const a = list[i - 1];
    const b = list[i + 1];
    const [dip, tip] = ((i - 1) % 4 === 0) === dipFirst ? [a, b] : [b, a];
    const [ux, uy] = chDir(root, dip);
    const d = Math.hypot(tip[0] - dip[0], tip[1] - dip[1]) * k;
    p.quadraticCurveTo(dip[0] + ux * d, dip[1] + uy * d, b[0], b[1]);
  }
}
// 띠 · 리본: spine을 따라 half(t)만큼. cut이면 끝이 제비 꼬리로 갈라진다. C = { base, light, shade, ink }
export function chCloth(g, C, spine, half, o = {}) {
  const line = chTrace(spine, 10);
  const n = line.length - 1;
  const [left, right] = chEdges(line, half);
  const cut = o.cut ? line[Math.max(1, Math.round(n * (1 - o.cut)))] : null;
  const loop = left.concat(cut ? [cut] : [], right.slice().reverse());
  const low = left.reduce((sum, q, i) => sum + q[1] - right[i][1], 0) > 0 ? 1 : -1; // 아래쪽 가장자리
  penPart(g, C.base, p => chLoop(p, loop), {
    line: o.line ?? 1.2, ink: C.ink,
    inside: c => {
      const [li, ri] = chEdges(line, t => half(t) * 0.24);
      c.fillStyle = C.shade;
      c.beginPath();
      chLoop(c, (low > 0 ? left : right).concat((low > 0 ? li : ri).slice().reverse()));
      c.fill();
      const [lt, rt] = chEdges(line, t => half(t) * 0.74);
      c.fillStyle = C.light;
      c.beginPath();
      chLoop(c, (low > 0 ? right : left).concat((low > 0 ? rt : lt).slice().reverse()));
      c.fill();
      if (o.inside) o.inside(c, line);
    },
  });
  // 길이 방향으로 흐르는 주름
  for (const [t0, t1, v, q] of o.folds || []) {
    const [f] = chEdges(line, t => half(t) * v);
    penOnly(() => chBand(g, C.ink, f.slice(Math.round(n * t0), Math.round(n * t1) + 1), t => (q / 2) * Math.sin(t * Math.PI) ** 0.8));
  }
}

// ───────────── 머리카락 ─────────────
// 한 가닥(뿌리 → 끝). spine = 지나가는 점, w = 뿌리 쪽 반폭. 뿌리에는 선이 없어 머리 덩어리에 녹아든다.
// 먹선은 가닥보다 조금 큰 모양을 밑에 깔아 만든다(두 가장자리를 따로 그으면 끝에서 갈라진다).
// C = { hair, hairLight, hairShade, hairDeep, hairInk } · o.gleam = 윤기 자리(0~1, 없으면 안 그린다) · o.fat = 배 · o.dim = 뒤쪽 가닥(어둡게)
const chTuftHalf = (w, fat) => t => w * Math.cos((t ** 1.3 * Math.PI) / 2) ** 0.82 * (1 + fat * Math.sin(t * Math.PI));
export function chTuft(g, C, spine, w, o = {}) {
  const { gleam = null, fat = 0.12, dim = false, ink = 1.5, flow = 1, side = 0 } = o;
  const base = dim ? C.hairShade : C.hair;
  const dark = dim ? C.hairDeep : C.hairShade;
  const lit = dim ? C.hair : C.hairLight;
  const line = chTrace(spine);
  const n = line.length - 1;
  const half = chTuftHalf(w, fat);
  const [left, right] = chEdges(line, half);
  const face = left.reduce((sum, q, i) => sum + (q[0] - right[i][0]) * 0.4 + (q[1] - right[i][1]), 0);
  const s = side || (face > 0 ? 1 : -1); // 아래를 보는 가장자리가 그늘진다
  const [tx, ty] = chDir(line[n - 1], line[n]);
  const past = d => line.concat([[line[n][0] + tx * d, line[n][1] + ty * d]]);
  const inked = t => half(Math.min(1, t * (n + 1) / n)) + ink * Math.min(1, t * 3) * (1 - 0.3 * t - 0.64 * t ** 8);
  const [l1, r1] = chEdges(past(ink * 1.5), inked);
  penPart(g, C.hairInk, p => chLoop(p, l1.concat(r1.reverse())), {
    line: 0, ink: C.hairInk,
    hull: (p, grow) => {
      // 옆은 보통 먹선으로 두르고, 끝 가까이부터는 두 가장자리를 점점 덜 벌려 붓끝처럼 모은다
      const spineTo = past(ink * 1.5);
      const [la, ra] = chEdges(spineTo, inked);
      const rest = spineTo.map(() => 0); // 여기서 먹선 끝까지 남은 길이
      rest[n + 1] = grow * 2.3;
      for (let i = n; i >= 0; i--) rest[i] = rest[i + 1] + Math.hypot(spineTo[i + 1][0] - spineTo[i][0], spineTo[i + 1][1] - spineTo[i][1]);
      const wide = d => grow * Math.sin(Math.min(1, d / (grow * 3.6)) * Math.PI / 2);
      const from = Math.min(n - 1, Math.max(1, rest.findIndex(d => d < grow * 3.6) - 1));
      const side = (edge, s2) => {
        const out = [];
        for (let i = from; i <= n + 1; i++) {
          const [dx, dy] = chDir(edge[i - 1], edge[Math.min(n + 1, i + 1)]);
          out.push([edge[i][0] + dy * s2 * wide(rest[i]), edge[i][1] - dx * s2 * wide(rest[i])]);
        }
        for (const k of [0.6, 1.2, 1.7, 2.1, 2.3]) out.push([spineTo[n + 1][0] + tx * grow * k + ty * s2 * wide(grow * (2.3 - k)), spineTo[n + 1][1] + ty * grow * k - tx * s2 * wide(grow * (2.3 - k))]);
        return out;
      };
      p.beginPath();
      la.slice(0, from + 2).reverse().concat(ra.slice(0, from + 2)).forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])));
      p.lineWidth = grow * 2;
      p.lineCap = 'butt';
      p.stroke();
      p.lineCap = 'round';
      p.beginPath();
      chLoop(p, [la[from - 1]].concat(side(la, 1), side(ra, -1).reverse(), [ra[from - 1]]));
      p.fill();
    },
  });
  penOnly(() => {
    g.save();
    g.beginPath();
    chLoop(g, left.concat(right.slice().reverse()));
    g.fillStyle = base;
    g.fill();
    g.clip();
    // 뿌리는 그늘에서 나오고, 아래쪽 가장자리를 따라 끝으로 갈수록 그늘이 넓어진다
    const [a, b] = [line[0], line[n]];
    const grad = g.createLinearGradient(a[0], a[1], b[0], b[1]);
    grad.addColorStop(0, dim ? dark : `${dark}00`);
    grad.addColorStop(0.5, `${dark}00`);
    g.fillStyle = grad;
    g.fillRect(-160, -170, 320, 220);
    const outer = s > 0 ? left : right;
    const [li, ri] = chEdges(line, t => half(t) * lerp(1, 0.28, Math.min(1, Math.max(0, t - 0.18) * 1.7)));
    g.fillStyle = dark;
    g.beginPath();
    chLoop(g, outer.concat((s > 0 ? li : ri).slice().reverse()));
    g.fill();
    g.restore();
    for (let k = 0; k < flow; k++) {
      const [f] = chEdges(line, t => half(t) * s * [-0.2, 0.26, -0.5][k]);
      chBand(g, dark, f.slice(Math.round(n * [0.46, 0.3, 0.56][k]), Math.round(n * [0.92, 0.7, 0.86][k])), t => ink * 0.34 * Math.sin(t * Math.PI));
    }
    if (gleam !== null) {
      const [f] = chEdges(line, t => half(t) * -s * 0.46);
      const at = Math.round(gleam * n);
      const d = Math.max(3, Math.round(n * 0.2));
      chBand(g, lit, f.slice(Math.max(0, at - d), at + d + 1), t => w * 0.15 * Math.sin(t * Math.PI));
    }
  });
}

// 머리의 결: 정수리 (cx, cy)에서 옆으로 돌아 끝점 (x, y)로 떨어지는 줄. 골 · 그늘 · 윤기를 모두 이 줄 위에 그려야 한 머리로 보인다
export const chFlow = (cx, cy, swell = 1.12, rise = 3) => (x, y, from, to, slip = 0) => {
  const kx = cx + (x - cx) * swell;
  const ky = cy + rise;
  const at = t => { const u = 1 - t; return [u * u * cx + 2 * u * t * kx + t * t * x + slip * t, u * u * cy + 2 * u * t * ky + t * t * y]; };
  const out = [];
  for (let i = 0; i <= 5; i++) out.push(at(from + (to - from) * i / 5));
  return out;
};

// 앞머리 다발의 그늘: 골 바로 왼쪽을 따라 뾰족하게 시작해 끝으로 갈수록 넓어진다(위가 네모나면 색종이를 오려 붙인 것 같다)
export function chLockShade(c, color, flow, tip, dip, q, from) {
  const up = flow(...dip, from, 1);
  const side = flow(...dip, from, 1, -q * 0.62).map((v, i) => [lerp(up[i][0], v[0], Math.min(1, i / 3.6)), lerp(up[i][1], v[1], Math.min(1, i / 3.6))]);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(...up[0]);
  for (const u of up) c.lineTo(...u);
  c.lineTo(tip[0] + 1.4, tip[1] + 1);
  c.quadraticCurveTo(side[5][0], side[5][1] * 0.6 + tip[1] * 0.4, ...side[5]);
  for (let i = 4; i > 0; i--) c.lineTo(...side[i]);
  c.closePath();
  c.fill();
}
// 앞머리 단: [골, 부푼 정도, 끝, 부푼 정도, 골 …]을 잇는다. 골에서는 두 가장자리가 모두 결 방향(위아래)으로 만나 결을 그은 선과 매끈하게 이어진다
// 부푼 정도 k: 0.2 = 거의 곧다 · 0.7 = 배가 부르다. 가닥의 양쪽을 다르게 주면 휜 칼날이 된다
export function chFringe(p, list) {
  for (let i = 1; i < list.length; i += 2) {
    const k = list[i];
    const b = list[i + 1];
    const a = list[i - 1];
    const [dip, tip] = (i - 1) % 4 === 0 ? [a, b] : [b, a];
    p.quadraticCurveTo(dip[0], dip[1] + (tip[1] - dip[1]) * k, b[0], b[1]);
  }
}

// ───────────── 얼굴 ─────────────
// 눈 하나. s = -1이면 눈꼬리가 왼쪽(가까운 눈), 1이면 오른쪽(먼 눈). w · h = 눈 너비 · 키의 절반
// 눈꺼풀 선은 눈 뜬 자리의 윗선과 한 점도 떨어지지 않는다. 눈동자는 위아래 눈꺼풀에 조금씩 가린다(동그라미가 다 보이면 놀란 눈이 된다)
export function chEye(g, x, y, w, h, s, o) {
  const { iris, lash = '#2a1420', gaze = 0.1, tilt = 0, heavy = 1, flick = 1, wide = 0.8, sharp = 0 } = o;
  const px = u => x + u * w * s; // u = 1이 눈꼬리, -1이 눈머리
  const py = (u, v) => y + v * h - u * tilt * h;
  // 윗선: 눈꼬리 → 눈머리. sharp가 크면 눈머리 쪽이 낮아 또렷한 눈이 된다
  const top = p => {
    p.bezierCurveTo(px(1.0), py(1, -0.56), px(0.72), py(0.72, -0.96), px(0.2), py(0.2, -1));
    p.bezierCurveTo(px(-0.4), py(-0.4, -1.04 + sharp * 0.14), px(-0.86), py(-0.86, -0.72 + sharp * 0.3), px(-0.98), py(-0.98, -0.08 + sharp * 0.1));
  };
  const open = p => {
    p.moveTo(px(1), py(1, 0));
    top(p);
    p.bezierCurveTo(px(-0.98), py(-0.98, 0.52), px(-0.6), py(-0.6, 0.96), px(-0.02), py(-0.02, 0.98));
    p.bezierCurveTo(px(0.56), py(0.56, 1), px(0.98), py(0.98, 0.6), px(1), py(1, 0));
    p.closePath();
  };
  penOnly(() => {
    g.save();
    g.beginPath();
    open(g);
    g.fillStyle = '#fffaf6';
    g.fill();
    g.clip();
    const ix = x + gaze * w;
    const iy = y + h * 0.1;
    const rx = w * wide;
    const ry = h * 1.08;
    const inIris = () => { g.beginPath(); g.ellipse(ix, iy, rx, ry, 0, 0, TAU); };
    g.save();
    inIris();
    g.clip();
    const grad = g.createLinearGradient(0, y - h, 0, y + h);
    grad.addColorStop(0, iris.deep);
    grad.addColorStop(0.34, iris.deep);
    grad.addColorStop(0.68, iris.mid);
    grad.addColorStop(1, iris.light);
    g.fillStyle = grad;
    g.fillRect(ix - rx, iy - ry, rx * 2, ry * 2);
    chPool(g, ix, y + h * 0.78, h * 0.62, iris.light, 0.95, 0.8);
    g.fillStyle = iris.pupil || '#150a1c';
    g.beginPath();
    g.ellipse(ix, y + h * 0.04, rx * 0.42, h * 0.44, 0, 0, TAU);
    g.fill();
    g.restore();
    inIris();
    g.strokeStyle = iris.ring || iris.deep;
    g.globalAlpha *= 0.75;
    g.lineWidth = w * 0.13;
    g.stroke();
    g.globalAlpha /= 0.75;
    // 윗눈꺼풀이 흰자와 눈동자에 드리운 그늘
    const lid = g.createLinearGradient(0, y - h, 0, y - h * 0.1);
    lid.addColorStop(0, 'rgba(34,14,44,0.78)');
    lid.addColorStop(0.5, 'rgba(60,34,74,0.36)');
    lid.addColorStop(1, 'rgba(60,34,74,0)');
    g.fillStyle = lid;
    g.fillRect(x - w * 1.4, y - h * 1.3, w * 2.8, h * 1.4);
    g.restore();
    // 반짝임: 두 눈 모두 왼쪽 위에서 온 빛
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(ix - rx * 0.36, y - h * 0.34, rx * 0.33, h * 0.27, -0.35, 0, TAU);
    g.fill();
    g.save();
    g.globalAlpha *= 0.85;
    g.beginPath();
    g.ellipse(ix + rx * 0.4, y + h * 0.5, rx * 0.17, h * 0.13, 0, 0, TAU);
    g.fill();
    g.restore();
    // 윗눈꺼풀: 눈머리에서 가늘게 시작해 눈꼬리 쪽에서 굵고, 끝이 살짝 들려 뾰족하게 빠진다
    g.fillStyle = lash;
    g.beginPath();
    g.moveTo(px(1), py(1, 0));
    top(g);
    g.quadraticCurveTo(px(-1.02), py(-1.02, -0.3 + sharp * 0.2), px(-0.96), py(-0.96, -0.42 + sharp * 0.24));
    g.bezierCurveTo(px(-0.78), py(-0.78, -0.98 + sharp * 0.2), px(-0.34), py(-0.34, -1.2 - 0.06 * heavy + sharp * 0.08), px(0.18), py(0.18, -1.12 - 0.2 * heavy));
    g.bezierCurveTo(px(0.64), py(0.64, -1.1 - 0.2 * heavy), px(0.96), py(0.96, -0.86 - 0.12 * heavy), px(1.1), py(1.1, -0.52));
    g.quadraticCurveTo(px(1.13), py(1.13, -0.36), px(1.1 + 0.2 * flick), py(1.16, -0.2 - 0.2 * flick));
    g.quadraticCurveTo(px(1.08), py(1.08, -0.16), px(1), py(1, 0));
    g.closePath();
    g.fill();
    // 속눈썹은 눈꺼풀 선에서 자라 나온다: 밑이 넓고 끝이 위로 휜 가시 둘
    if (o.lashes) for (const [u0, v0, u1, v1, u2, v2] of [[0.86, -0.92, 1.1, -0.4, 1.52, -0.98], [1.08, -0.5, 1.08, -0.12, 1.5, -0.44]]) {
      g.beginPath();
      g.moveTo(px(u0), py(1, v0));
      g.quadraticCurveTo(px((u0 + u2) / 2 + 0.08), py(1, (v0 + v2) / 2 + 0.16), px(u2), py(1, v2));
      g.quadraticCurveTo(px((u1 + u2) / 2 + 0.06), py(1, (v1 + v2) / 2 + 0.22), px(u1), py(1, v1));
      g.closePath();
      g.fill();
    }
  });
  // 아랫눈꺼풀은 살빛 선으로 눈 바로 밑에만(짙게 그으면 눈 밑 주름이 된다)
  chInk(g, o.lower || '#e08e6c', h * 0.075, [[px(0.72), py(0.72, 0.9)], [px(0.2), py(0.2, 1.08)], [px(-0.4), py(-0.4, 1.02)]], 0, 0);
}
// 감은 눈: 아래로 휜 한 줄과 속눈썹
export function chShut(g, x, y, w, s, o = {}) {
  const lash = o.lash || '#2a1420';
  chInk(g, lash, w * 0.46, [[x + w * 1.08 * s, y - w * 0.12], [x + w * 0.4 * s, y + w * 0.38], [x - w * 0.4 * s, y + w * 0.34], [x - w * 0.98 * s, y - w * 0.06]], 0.35, 0.1);
  if (o.lashes) for (const [u, v, u2, v2] of [[0.96, -0.1, 1.44, 0.12], [0.66, 0.16, 0.98, 0.52]]) chInk(g, lash, w * 0.2, [[x + w * u * s, y + w * v], [x + w * u2 * s, y + w * v2]], 1, 0);
}

// 번진 빛: 안쪽에서 빨리 옅어진다(고르게 옅어지면 뒤에 둥근 판을 세운 것처럼 보인다)
const CH_FADE = Object.freeze([[0, 'ff'], [0.18, 'a4'], [0.42, '46'], [0.7, '16'], [1, '00']]);
export function chGlow(g, x, y, r, color, alpha) {
  penOnly(() => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    for (const [at, a] of CH_FADE) grad.addColorStop(at, color + a);
    g.save();
    g.globalCompositeOperation = 'screen';
    g.globalAlpha *= alpha;
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  });
}
