// v0.29 조종하는 세 사람(피오 · 다올 · 도담). 오너 12-25: "내가 컨트롤하는 캐릭터들 디자인이 간이디자인같아 좀 더 신경써줘".
// 전 그림은 종 모양 옷 한 벌에 점 눈, 뭉툭한 손이었다. 이제는
//   · 팔다리 · 손 · 허리가 보이는 몸에 옷을 겹쳐 입고, 머리카락 · 옷자락이 바람을 탄다
//   · 눈은 흰자 · 눈동자 · 속눈썹까지 있고, 쓰는 물건은 쇠 · 나무 · 천이 저마다 다르게 칠해진다
//   · 다 그린 뒤 한 번 더 빛을 얹는다: 등불 쪽은 따뜻하게, 반대쪽 아래는 푸르게(chStage)
// 판에서의 키와 밝은 색 덩어리는 전과 같다(작은 화면에서 먼저 읽히는 것은 모양과 색이다).
// 좌표: 발밑 가운데가 원점, 키 120. 부르는 쪽은 키 60을 기대하므로 chStage가 반으로 줄여 놓는다. 오른쪽을 본다. f 0~7은 한 걸음(멈춰 있으면 한 숨).
import { TAU, clamp, lerp } from '../core/math.js';
import { penOutline, penPart, penBlob, penLimb, penOnly, penDot, penLine, penFill, penShadow } from './pen.js';

const CH_FRAMES = 8;
const CH_WAIST = 5; // 다리가 보이게 윗몸을 들어 올린 높이
const CH_SIZE = 0.486; // 키 120 → 60. 판에서의 키는 전 그림과 같다(더 크면 맞는 자리와 어긋난다)
const CH_SKIN = Object.freeze({ base: '#ffdab4', shade: '#eda27c', deep: '#c9714f', light: '#fff0da', blush: '#ff8f7c', ink: '#8c4632' });
const CH_GOLD = Object.freeze({ base: '#f6b93f', light: '#fff2b0', shade: '#b0701c', ink: '#5c3410' });
const CH_WOOD = Object.freeze({ base: '#9c6238', light: '#d99c62', shade: '#5f3820', ink: '#3a2014' });
const CH_LEATHER = Object.freeze({ base: '#8f5630', light: '#d08f58', shade: '#56301b', ink: '#321a10' });

// ───────────── 모양 만들기 ─────────────
// 점 목록 [x, y, b]를 잇는다. b = 바로 앞 점에서 이 점까지의 선이 바깥(시계 방향으로 돌 때)으로 부푸는 정도
function chPoly(p, pts, closed = true) {
  const n = pts.length;
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < (closed ? n + 1 : n); i++) {
    const a = pts[i - 1];
    const b = pts[i % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const d = Math.hypot(dx, dy) || 1;
    const bend = b[2] || 0;
    if (bend) p.quadraticCurveTo((a[0] + b[0]) / 2 + (dy / d) * bend, (a[1] + b[1]) / 2 - (dx / d) * bend, b[0], b[1]);
    else p.lineTo(b[0], b[1]);
  }
  if (closed) p.closePath();
}
// 점들을 매끈하게 지나는 선. [x, y, 1]은 모서리
function chCurve(p, pts, closed = true) {
  const n = pts.length;
  const at = i => pts[(i + n) % n];
  const dir = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  p.moveTo(pts[0][0], pts[0][1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const a = at(i);
    const b = at(i + 1);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.36;
    const da = a[2] || (!closed && i === 0) ? dir(a, b) : dir(at(i - 1), b);
    const db = b[2] || (!closed && i === last - 1) ? dir(a, b) : dir(a, at(i + 2));
    p.bezierCurveTo(a[0] + da[0] * len, a[1] + da[1] * len, b[0] - db[0] * len, b[1] - db[1] * len, b[0], b[1]);
  }
  if (closed) p.closePath();
}
const chPart = (g, fill, pts, o) => penPart(g, fill, p => chPoly(p, pts), o);
const chSoft = (g, fill, pts, o) => penPart(g, fill, p => chCurve(p, pts), o);
// 붓 자국처럼 끝이 가늘어지는 획(머리결 · 옷 주름 · 눈썹). from/to = 양 끝의 굵기 비율
const chQuad = (out, ax, ay, cx, cy, bx, by, first, steps = 7) => {
  for (let k = first ? 0 : 1; k <= steps; k++) {
    const u = k / steps;
    out.push([(1 - u) * (1 - u) * ax + 2 * u * (1 - u) * cx + u * u * bx, (1 - u) * (1 - u) * ay + 2 * u * (1 - u) * cy + u * u * by]);
  }
};
function chRibbon(g, color, width, line, from, to) {
  const n = line.length - 1;
  const left = [];
  const right = [];
  line.forEach((q, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(n, i + 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = i / n;
    const w = (width / 2) * Math.max(t < 0.5 ? lerp(from, 1, Math.sin(t * Math.PI)) : lerp(to, 1, Math.sin(t * Math.PI)), 0.02);
    const nx = ((b[1] - a[1]) / d) * w;
    const ny = (-(b[0] - a[0]) / d) * w;
    left.push([q[0] + nx, q[1] + ny]);
    right.push([q[0] - nx, q[1] - ny]);
  });
  g.fillStyle = color;
  g.beginPath();
  left.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
  for (let i = right.length - 1; i >= 0; i--) g.lineTo(right[i][0], right[i][1]);
  g.closePath();
  g.fill();
}
function chStroke(g, color, width, pts, from = 0, to = 0) {
  penOnly(() => {
    const line = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const d = Math.hypot(dx, dy) || 1;
      const bend = b[2] || 0;
      chQuad(line, a[0], a[1], (a[0] + b[0]) / 2 + (dy / d) * bend, (a[1] + b[1]) / 2 - (dx / d) * bend, b[0], b[1], i === 0);
    }
    chRibbon(g, color, width, line, from, to);
  });
}
// 머리카락 한 가닥: 뿌리(반폭 w)에서 끝으로 가늘어진다. 옆선은 뿌리로 갈수록 사라져 머리 덩어리에 녹아든다.
// C = { hair, hairLight, hairShade, hairInk } · bend = 휘는 쪽 · o.gleam = 윤기 자리(0~1, 0이면 없음) · o.fat = 배가 부푼 정도
function chLock(g, C, x0, y0, x1, y1, w, bend, o = {}) {
  const { gleam = 0.3, fat = 1, ink = 1.9, fill = C.hair, shade = C.hairShade, light = C.hairLight } = o;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.hypot(dx, dy) || 1;
  const nx = dy / d;
  const ny = -dx / d;
  const mx = x0 + dx * 0.5 + nx * bend;
  const my = y0 + dy * 0.5 + ny * bend;
  const side = s => [x0 + nx * w * s, y0 + ny * w * s, mx + nx * w * fat * s, my + ny * w * fat * s];
  const A = side(1);
  const B = side(-1);
  penPart(g, fill, p => {
    p.moveTo(A[0], A[1]);
    p.quadraticCurveTo(A[2], A[3], x1, y1);
    p.quadraticCurveTo(B[2], B[3], B[0], B[1]);
    p.quadraticCurveTo(x0 - (dx / d) * w * 0.9, y0 - (dy / d) * w * 0.9, A[0], A[1]);
    p.closePath();
  }, { shade, sx: Math.min(3, w * 0.34), sy: Math.min(3, w * 0.34), line: 0 });
  penOnly(() => {
    for (const q of [A, B]) {
      const line = [];
      chQuad(line, q[0], q[1], q[2], q[3], x1, y1, true, 9);
      chRibbon(g, C.hairInk, ink, line, 0, 0.7);
    }
    if (gleam > 0) {
      const line = [];
      chQuad(line, x0, y0, mx, my, x1, y1, true, 12);
      const i = Math.round(gleam * 12);
      chRibbon(g, light, w * 0.4, line.slice(Math.max(0, i - 3), i + 4).map(([x, y]) => [x - w * 0.26, y - w * 0.12]), 0, 0);
      if (w > 7) chRibbon(g, light, w * 0.2, line.slice(Math.max(0, i - 2), i + 2).map(([x, y]) => [x + w * 0.2, y - w * 0.1]), 0, 0);
    }
  });
}

// 번진 빛: 안쪽에서 빨리 옅어진다(고르게 옅어지면 뒤에 둥근 판을 세운 것처럼 보인다)
const CH_FADE = Object.freeze([[0, 'ff'], [0.18, 'a4'], [0.42, '46'], [0.7, '16'], [1, '00']]);
function chGlow(g, x, y, r, color, alpha) {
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

// ───────────── 무대: 따로 한 장에 그린 뒤 빛을 얹어 옮긴다 ─────────────
// 빛은 인물 안에만 스민다(배경에 바로 그리는 화면에서도 둘레가 물들지 않는다)
const CH_BOX = Object.freeze({ x: -112, y: -150, w: 242, h: 172 });
function chSheet(canvas, w, h) {
  const c = canvas || document.createElement('canvas');
  if (c.width < w || c.height < h) {
    c.width = Math.max(c.width, w);
    c.height = Math.max(c.height, h);
  }
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, w, h);
  return [c, g];
}
// 등불(오른쪽 위)은 따뜻하게, 반대쪽 발치는 밤빛으로. rim = 등불을 받는 가장자리의 가는 빛 테
const CH_LIGHT = Object.freeze({
  id: 'lamp',
  wash: [{ x: -66, y: 14, r: 100, color: '#5a62c8', mode: 'multiply', alpha: 0.28 }, { x: 52, y: -80, r: 92, color: '#ffb648', mode: 'soft-light', alpha: 0.66 }],
  rim: { x: 50, y: -76, r: 80, color: '#ffcf82', dx: 1, dy: -0.3, alpha: 0.8 },
});
// 다올은 등불 대신 은바늘 · 빛실: 오른쪽 위에서 푸른 달빛이 스민다
const CH_MOON = Object.freeze({
  id: 'moon',
  wash: [{ x: -66, y: 14, r: 100, color: '#5a50c0', mode: 'multiply', alpha: 0.24 }, { x: 44, y: -112, r: 100, color: '#c8f4ff', mode: 'soft-light', alpha: 0.6 }],
  rim: { x: 40, y: -96, r: 84, color: '#d2fbff', dx: 1, dy: -0.3, alpha: 0.7 },
});
// 한 장에 획이 수백 개라 토막 내어 구울 수 있게 한다: paint는 제너레이터이고 yield마다 쉬어 갈 수 있다.
// 그냥 부르면 끝까지 한 번에 돌고, heroSteps(() => 그리기, 밑종이)로 부르면 다음 토막을 그리는 next()를 돌려준다(sprites.js의 미리 굽기).
// 밑종이 = [null, null]. 굽는 쪽마다 제 것을 넘겨야 토막 사이에 다른 그림과 섞이지 않는다
let chSlow = null;
const chNowSheets = [null, null];
export function heroSteps(draw, sheets) {
  chSlow = sheets;
  try { return draw() || null; } finally { chSlow = null; }
}
function chStage(g, paint, light = CH_LIGHT, box = CH_BOX) {
  const bake = chBake(g, paint, light, box, chSlow || chNowSheets);
  if (chSlow) return bake;
  while (!bake.next().done);
  return null;
}
function* chRun(steps, wrap) {
  let done = false;
  while (!done) {
    wrap(() => { done = steps.next().done; });
    if (!done) yield;
  }
}
function* chBake(g, paint, light, box, sheets) {
  g.save();
  g.scale(CH_SIZE, CH_SIZE);
  const m = g.getTransform();
  const px = Math.hypot(m.a, m.b) || 1;
  const line = clamp(4.3 - px * 0.5, 3, 4); // 크게 그리는 화면에서는 먹선을 조금 가늘게
  const xs = [];
  const ys = [];
  for (const [x, y] of [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]]) {
    xs.push(m.a * x + m.c * y + m.e);
    ys.push(m.b * x + m.d * y + m.f);
  }
  const ox = Math.max(0, Math.floor(Math.min(...xs)));
  const oy = Math.max(0, Math.floor(Math.min(...ys)));
  const w = Math.min(g.canvas.width, Math.ceil(Math.max(...xs))) - ox;
  const h = Math.min(g.canvas.height, Math.ceil(Math.max(...ys))) - oy;
  if (w > 0 && h > 0) {
    const [layer, c] = chSheet(sheets[0], w, h);
    sheets[0] = layer;
    const place = q => q.setTransform(m.a, m.b, m.c, m.d, m.e - ox, m.f - oy);
    place(c);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    yield* chRun(paint(c), step => step());
    // 칠한 자리에만 빛 한 겹. cut이면 그만큼 민 자기 모양을 빼서 가장자리만 남긴다
    const pour = (L, mode, cut) => {
      const [tint, t] = chSheet(sheets[1], w, h);
      sheets[1] = tint;
      t.drawImage(layer, 0, 0, w, h, 0, 0, w, h);
      if (cut) {
        t.globalCompositeOperation = 'destination-out';
        t.drawImage(layer, 0, 0, w, h, -(m.a * L.dx + m.c * L.dy), -(m.b * L.dx + m.d * L.dy), w, h);
      }
      t.globalCompositeOperation = 'source-in';
      place(t);
      const grad = t.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r);
      grad.addColorStop(0, L.color);
      grad.addColorStop(cut ? 0.5 : 0, L.color);
      grad.addColorStop(1, `${L.color.slice(0, 7)}00`);
      t.fillStyle = grad;
      t.fillRect(box.x - 40, box.y - 40, box.w + 80, box.h + 80);
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = mode;
      c.globalAlpha = L.alpha;
      c.drawImage(tint, 0, 0, w, h, 0, 0, w, h);
      c.restore();
    };
    for (const L of light.wash) { yield; pour(L, L.mode, false); }
    if (light.rim) { yield; pour(light.rim, 'source-atop', true); }
    yield;
    c.globalCompositeOperation = 'destination-over';
    yield* chRun(paint(c), step => penOutline(c, step, line));
    c.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(layer, 0, 0, w, h, ox, oy, w, h);
  }
  g.restore();
}

// ───────────── 몸짓 ─────────────
function chStride(f, moving, step, lift, hop) {
  const ph = (f / CH_FRAMES) * TAU;
  const run = moving ? 1 : 0;
  return {
    ph, run,
    bob: moving ? Math.abs(Math.sin(ph)) * hop : 0.6 + Math.sin(ph) * 1.1,
    flap: moving ? Math.sin(ph * 2) * 5 : Math.sin(ph) * 2.2,
    late: moving ? Math.sin(ph * 2 - 1.1) * 5 : Math.sin(ph - 0.9) * 2.2, // 끝자락은 한 박자 늦다
    foot(o) { return moving ? { dx: Math.cos(ph + o) * step, up: Math.max(0, Math.sin(ph + o)) * lift, turn: Math.sin(ph + o) > 0 ? 0.5 * Math.sin(ph + o) : -0.14 * Math.cos(ph + o) } : { dx: 0, up: 0, turn: 0 }; },
  };
}
// 두 마디 다리: 엉덩이와 발목 사이에서 무릎이 앞(오른쪽)으로 꺾인다
function chKnee(hx, hy, ax, ay, len) {
  const dx = ax - hx;
  const dy = ay - hy;
  const d = Math.min(len * 2 - 0.1, Math.hypot(dx, dy) || 1);
  const out = Math.sqrt(Math.max(0, len * len - (d / 2) * (d / 2)));
  return [hx + dx / 2 + (dy / d) * out, hy + dy / 2 - (dx / d) * out];
}

// ───────────── 얼굴 조각 ─────────────
// 눈 하나: 흰자 → 눈동자(위는 짙고 아래는 맑다) → 반짝임 → 위 속눈썹. side = 1이면 먼 쪽 눈(조금 좁다)
function chEye(g, x, y, rx, ry, o) {
  const { iris, deep, glint = '#ffffff', lash = '#26121c', look = 0.6, droop = 0, side = 1 } = o;
  penOnly(() => {
    const lid = p => {
      p.moveTo(x - rx, y + ry * (0.1 + droop * 0.4));
      p.bezierCurveTo(x - rx * 0.96, y - ry * (0.8 - droop), x - rx * 0.4, y - ry * (1.02 - droop), x + rx * 0.1, y - ry * (1 - droop));
      p.bezierCurveTo(x + rx * 0.7, y - ry * (0.98 - droop), x + rx, y - ry * (0.6 - droop * 0.6), x + rx, y - ry * 0.05);
      p.bezierCurveTo(x + rx, y + ry * 0.62, x + rx * 0.6, y + ry * 0.98, x, y + ry * 0.98);
      p.bezierCurveTo(x - rx * 0.6, y + ry * 0.98, x - rx * 0.96, y + ry * 0.66, x - rx, y + ry * (0.1 + droop * 0.4));
      p.closePath();
    };
    g.save();
    g.beginPath();
    lid(g);
    g.fillStyle = '#fffdf8';
    g.fill();
    g.clip();
    const grad = g.createLinearGradient(0, y - ry, 0, y + ry);
    grad.addColorStop(0, deep);
    grad.addColorStop(0.42, deep);
    grad.addColorStop(1, iris);
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(x + look, y + ry * 0.1, rx * 0.8, ry * 0.92, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#160a18';
    g.beginPath();
    g.ellipse(x + look, y + ry * 0.02, rx * 0.4, ry * 0.5, 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.34)';
    g.beginPath();
    g.ellipse(x + look, y + ry * 0.72, rx * 0.5, ry * 0.24, 0, 0, TAU);
    g.fill();
    // 눈꺼풀 그늘
    g.fillStyle = 'rgba(70,30,60,0.32)';
    g.fillRect(x - rx * 2, y - ry * 1.1, rx * 4, ry * 0.42);
    g.restore();
    g.fillStyle = glint;
    g.beginPath();
    g.ellipse(x + look - rx * 0.3, y - ry * 0.4, rx * 0.34, ry * 0.3, -0.3, 0, TAU);
    g.ellipse(x + look + rx * 0.4, y + ry * 0.42, rx * 0.17, ry * 0.14, 0, 0, TAU);
    g.fill();
  });
  chStroke(g, lash, 3.1, [[x - rx * 1.08, y + ry * (0.12 + droop * 0.4)], [x - rx * 0.1, y - ry * (1.02 - droop), rx * 0.42], [x + rx * 1.12, y - ry * (0.42 - droop * 0.6), rx * 0.42]], side > 0 ? 0.3 : 0.7, side > 0 ? 0.75 : 0.3);
}
// 감은 눈
const chShut = (g, x, y, rx, up = 1) => chStroke(g, '#26121c', 2.8, [[x - rx, y], [x + rx, y, up * rx * 0.7]], 0.3, 0.3);

// ── 외형 열쇠(signatureFx.lookKey): 'S{빛탄 단계}{e=진화}M{별똥별 단계}{e}C(은하수)H(달무리)' · 도담 'A'(불꽃 요새 갑옷) · 'E{번호}'(마지막으로 진화시킨 속성) ──
// 진화한 속성은 쓰는 물건에 밴다: 피오는 등불, 다올은 바늘과 빛실, 도담은 망치와 화덕. 번호 = HERO_ELEMENTS의 차례 + 1
export const HERO_ELEMENTS = Object.freeze(['thunder', 'flame', 'frost', 'venom', 'gust', 'blast']);
const chGlowOf = (core, mid, edge, glow) => Object.freeze({ core, mid, edge, glow });
const CH_GLOWS = Object.freeze([
  null,
  chGlowOf('#fffff0', '#ffec5c', '#c8901c', '#ffe95c'),
  chGlowOf('#fff2c0', '#ff9a34', '#d8401a', '#ff7a2c'),
  chGlowOf('#ffffff', '#9fe8ff', '#3a8fd8', '#8fe3ff'),
  chGlowOf('#fbffdc', '#a6e84f', '#4a8a1c', '#a6e84f'),
  chGlowOf('#ffffff', '#b4fbe4', '#3f9f8c', '#a8ffe6'),
  chGlowOf('#fff4fc', '#ff9de0', '#b83a8c', '#ff9de0'),
]);
// 몸에 드는 빛도 그 색으로
const chLit = new Map();
function chLight(base, el) {
  if (!el) return base;
  const key = `${base.id}${el.glow}`;
  if (!chLit.has(key)) chLit.set(key, { id: key, wash: base.wash.map(L => (L.mode === 'soft-light' ? { ...L, color: el.glow } : L)), rim: { ...base.rim, color: el.core === '#ffffff' ? el.mid : el.core, alpha: 0.9 } });
  return chLit.get(key);
}
const CH_STAFF = [1, 1.1, 1.2, 1.3, 1.42];
function chLook(look) {
  const out = { staff: 1, staffEvo: false, star: 0, starEvo: false, cape: false, halo: false, el: null };
  if (!look) return out;
  const sm = /S(\d)(e?)/.exec(look);
  if (sm) { out.staff = clamp(Number(sm[1]) || 1, 1, 5); out.staffEvo = sm[2] === 'e'; }
  const mm = /M(\d)(e?)/.exec(look);
  if (mm) { out.star = Number(mm[1]) || 0; out.starEvo = mm[2] === 'e'; }
  out.cape = look.includes('C');
  out.halo = look.includes('H');
  const em = /E(\d)/.exec(look);
  if (em) out.el = CH_GLOWS[Number(em[1])] || null;
  return out;
}
const chStarPath = (x, y, r, rot, inner = 0.5) => p => { for (let i = 0; i < 10; i++) { const a = rot + (i / 10) * TAU; const q = i % 2 ? r * inner : r; if (i) p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else p.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } p.closePath(); };
const chMoon = (x, y, r, rot, h = 0.62, bite = 0.44) => p => {
  const cx = x + Math.cos(rot) * r * bite;
  const cy = y + Math.sin(rot) * r * bite;
  const horn = s => [x + Math.cos(rot + h * s) * r, y + Math.sin(rot + h * s) * r];
  const q = Math.hypot(horn(1)[0] - cx, horn(1)[1] - cy);
  const a = s => Math.atan2(horn(s)[1] - cy, horn(s)[0] - cx);
  p.arc(x, y, r, rot + h, rot - h + TAU);
  p.arc(cx, cy, q, a(-1), a(1), true);
  p.closePath();
};
function chStar(g, x, y, r, evo, rot = -Math.PI / 2) {
  chGlow(g, x, y, r * 2, '#ffd75a', evo ? 0.7 : 0.4);
  penPart(g, evo ? '#ffe85e' : '#ffd23e', chStarPath(x, y, r, rot), { shade: '#e29420', light: '#fffbdc', sx: r * 0.16, sy: r * 0.2, lx: r * 0.1, ly: r * 0.14, line: 1.6, ink: '#6e4310' });
}

// 큰 등불(원점 = 고리). w 폭 · h 키. 처마가 들린 청록 옻칠 지붕, 놋쇠 창틀, 밑에 달린 술
function chLamp(g, w, h, o = {}) {
  const gold = o.gold;
  const M = gold ? { base: '#f8c447', light: '#fff6c0', shade: '#b8761e', ink: '#5c3410' } : { base: '#e0a03c', light: '#ffe49a', shade: '#93591c', ink: '#4a260e' };
  const R = gold ? M : { base: '#1f8f86', light: '#8cf0d8', shade: '#0d5058', ink: '#08313a' };
  const line = { line: 1.6, ink: M.ink };
  const el = o.el;
  chGlow(g, 0, h * 0.56, w * (el ? 2.1 : 1.9), el ? el.glow : '#ffb03c', Math.min(1, (o.glow ?? 0.5) + (el ? 0.4 : 0.15)));
  penLimb(g, M.shade, 2.2, p => { p.arc(0, 1.2, 3.4, 0, TAU); }, { inner: 0 });
  // 술(바닥에 내려놓은 등불에는 없다)
  const sway = o.sway || 0;
  if (!o.grounded) penLimb(g, M.shade, 1.6, p => { p.moveTo(0, h); p.lineTo(sway * 0.4, h * 1.13); }, { inner: 0.8, ink: M.ink });
  if (!o.grounded) penPart(g, '#ff8f3a', p => { p.moveTo(sway * 0.4 - 2.6, h * 1.12); p.lineTo(sway * 0.4 + 2.6, h * 1.12); p.lineTo(sway + 4, h * 1.36); p.lineTo(sway + 1.2, h * 1.33); p.lineTo(sway - 0.4, h * 1.38); p.lineTo(sway - 4, h * 1.33); p.closePath(); }, { shade: '#c4551c', light: '#ffd08a', sx: 1.2, sy: 1, lx: 0.8, ly: 0.8, line: 1.3, ink: '#6a2a0c' });
  // 유리: 안에서 타는 빛
  penPart(g, el ? el.mid : '#ffb52e', p => { p.moveTo(-w * 0.38, h * 0.27); p.lineTo(w * 0.38, h * 0.27); p.lineTo(w * 0.44, h * 0.84); p.lineTo(-w * 0.44, h * 0.84); p.closePath(); }, {
    line: 0,
    inside: c => {
      const grad = c.createRadialGradient(0, h * 0.6, 0, 0, h * 0.6, w * 0.62);
      grad.addColorStop(0, '#fffef2'); grad.addColorStop(0.3, el ? el.core : '#fff0a8'); grad.addColorStop(0.66, el ? el.mid : '#ffc23e'); grad.addColorStop(1, el ? el.edge : '#ee7a1c');
      c.fillStyle = grad; c.fillRect(-w, 0, w * 2, h);
      c.fillStyle = '#ffffff';
      c.beginPath(); c.moveTo(0, h * 0.36); c.quadraticCurveTo(w * 0.2, h * 0.56, w * 0.13, h * 0.7); c.quadraticCurveTo(0, h * 0.82, -w * 0.13, h * 0.7); c.quadraticCurveTo(-w * 0.2, h * 0.56, 0, h * 0.36); c.fill();
    },
  });
  // 창살 · 기둥
  penLine(g, M.shade, 1.9, p => { p.moveTo(-w * 0.4, h * 0.43); p.lineTo(w * 0.4, h * 0.43); for (const k of [-0.2, 0.2]) { p.moveTo(w * k, h * 0.28); p.lineTo(w * k * 1.05, h * 0.43); } });
  for (const s of [-1, 1]) penPart(g, M.base, p => { p.moveTo(s * w * 0.32, h * 0.25); p.lineTo(s * w * 0.43, h * 0.25); p.lineTo(s * w * 0.51, h * 0.86); p.lineTo(s * w * 0.38, h * 0.86); p.closePath(); }, { shade: M.shade, sx: s > 0 ? w * 0.05 : 0, sy: 0, light: M.light, lx: w * 0.03, ly: 0, ...line });
  // 받침
  penPart(g, M.base, p => { p.roundRect(-w * 0.57, h * 0.82, w * 1.14, h * 0.13, 1.6); }, { shade: M.shade, light: M.light, sx: w * 0.12, sy: 1.6, lx: 1, ly: 1.2, ...line });
  if (!o.grounded) penPart(g, M.shade, p => { p.moveTo(-w * 0.2, h * 0.95); p.lineTo(w * 0.2, h * 0.95); p.lineTo(w * 0.09, h * 1.04); p.lineTo(-w * 0.09, h * 1.04); p.closePath(); }, { light: M.base, lx: w * 0.14, ly: 0, ...line });
  // 지붕: 처마 끝이 들렸고, 처마를 따라 놋쇠 띠가 돈다
  const roof = p => { p.moveTo(-w * 0.14, h * 0.05); p.lineTo(w * 0.14, h * 0.05); p.quadraticCurveTo(w * 0.3, h * 0.2, w * 0.72, h * 0.15); p.quadraticCurveTo(w * 0.64, h * 0.29, w * 0.52, h * 0.32); p.lineTo(-w * 0.52, h * 0.32); p.quadraticCurveTo(-w * 0.64, h * 0.29, -w * 0.72, h * 0.15); p.quadraticCurveTo(-w * 0.3, h * 0.2, -w * 0.14, h * 0.05); p.closePath(); };
  penPart(g, R.base, roof, {
    shade: R.shade, light: R.light, sx: w * 0.12, sy: h * 0.05, lx: 1.4, ly: 1.7, line: 1.7, ink: R.ink,
    inside: c => { c.strokeStyle = M.base; c.lineWidth = h * 0.12; c.beginPath(); c.moveTo(-w * 0.76, h * 0.14); c.quadraticCurveTo(-w * 0.64, h * 0.3, -w * 0.52, h * 0.33); c.lineTo(w * 0.52, h * 0.33); c.quadraticCurveTo(w * 0.64, h * 0.3, w * 0.76, h * 0.14); c.stroke(); },
  });
  penPart(g, M.base, p => { p.roundRect(-w * 0.15, h * 0.01, w * 0.3, h * 0.09, 1.2); }, { shade: M.shade, light: M.light, sx: w * 0.1, sy: 0, lx: 0.8, ly: 0.8, ...line });
  chGlow(g, 0, h * 0.6, w * 0.5, el ? el.core : '#fff0b0', 0.5);
}

// 장화 한 짝(원점 = 발목, 발끝은 오른쪽). s 크기
function chBoot(g, C, s = 1, o = {}) {
  g.save();
  g.scale(s, s);
  // 밑창
  penPart(g, C.sole || '#3b2318', p => { p.moveTo(-8, 8.4); p.lineTo(13.4, 8.4); p.quadraticCurveTo(15.4, 11.6, 12.4, 12); p.lineTo(-7.6, 12); p.quadraticCurveTo(-9.4, 11.4, -8, 8.4); p.closePath(); }, { line: 0 });
  penPart(g, C.boot, p => {
    p.moveTo(-6.6, -9); p.lineTo(5.4, -9);
    p.quadraticCurveTo(5.2, -2, 8, -0.4); p.quadraticCurveTo(15.6, 1.4, 14.4, 9.4);
    p.lineTo(-7.6, 9.4); p.quadraticCurveTo(-9, 0, -6.6, -9); p.closePath();
  }, { shade: C.bootShade, light: C.bootLight, sx: 2, sy: 3.4, lx: 1.6, ly: 1.8, line: 1.6, ink: C.bootInk || '#2e170e' });
  if (o.shoe) {
    penPart(g, o.shoe.base, p => { p.moveTo(-8.6, 3.4); p.quadraticCurveTo(-3, 8.6, 4.6, 4.6); p.quadraticCurveTo(11, 3.4, 15.4, -1.4); p.quadraticCurveTo(18.4, 6, 13.6, 11.8); p.lineTo(-7.8, 11.8); p.quadraticCurveTo(-10, 8, -8.6, 3.4); p.closePath(); }, { shade: o.shoe.shade, light: o.shoe.light, sx: 1.4, sy: 2.6, lx: 1, ly: 1.6, line: 1.6, ink: o.shoe.ink });
    penBlob(g, CH_GOLD.base, 11, 5.4, 1.9, 1.9, 0, { line: 1, ink: CH_GOLD.ink });
  } else if (o.steel) penPart(g, '#a9b4cc', p => { p.moveTo(5.6, 1); p.quadraticCurveTo(15.6, 1.6, 14.4, 9.4); p.lineTo(5.4, 9.4); p.quadraticCurveTo(7.4, 5, 5.6, 1); p.closePath(); }, { shade: '#5f6a88', light: '#f2f6ff', sx: 1.6, sy: 2.6, lx: 1, ly: 1.4, line: 1.4, ink: '#2a3048' });
  else {
    // 발등 끈과 쇠고리
    penPart(g, C.strap || '#5b321d', p => { p.moveTo(-7.8, 0.6); p.quadraticCurveTo(0, 3.6, 8.2, 0.2); p.lineTo(9.8, 3.4); p.quadraticCurveTo(0, 7, -8.2, 4); p.closePath(); }, { line: 1.1, ink: '#24120a' });
    penBlob(g, CH_GOLD.base, 3.6, 3.6, 2, 2, 0, { line: 0.9, ink: CH_GOLD.ink });
  }
  // 접어 내린 목
  if (o.cuff !== false) penPart(g, C.cuff, p => { p.moveTo(-8.8, -13.4); p.quadraticCurveTo(-1, -10.6, 7.4, -13.4); p.lineTo(7, -7.4); p.lineTo(3.4, -8.8); p.lineTo(0.6, -5.6); p.lineTo(-3, -8.2); p.lineTo(-7.6, -5.8); p.closePath(); }, { shade: C.cuffShade, light: '#ffffff', sx: 1.6, sy: 2, lx: 0.8, ly: 0.9, line: 1.4, ink: C.cuffInk || '#6e4a34' });
  g.restore();
}
// 다리 한 짝: 엉덩이(hx, hy) → 발목. C = 바지 색 · 장화 색. 뒤쪽 다리는 어둡다
function chLeg(g, hx, hy, st, C, o = {}) {
  const { len = 12.6, wide = 12.4, ankle = 10.6, boot = 0.92, x = hx } = o;
  const ax = x + st.dx;
  const ay = -ankle - st.up;
  const [kx, ky] = chKnee(hx, hy, ax, ay - 2, len);
  const w = wide / 2;
  // 무릎에서 부풀었다가 장화 속으로 조여 드는 바지
  penPart(g, C.cloth, p => chCurve(p, [
    [hx - w * 1.04, hy, 1], [kx - w * 1.12, ky + 1], [ax - w * 0.8, ay - 7, 1], [ax + w * 0.8, ay - 7, 1], [kx + w * 1.1, ky - 1], [hx + w * 1.04, hy, 1],
  ]), { shade: C.clothShade, light: C.clothLight, sx: 2.6, sy: 1.4, lx: 1.6, ly: 0.6, line: 1.6, ink: C.clothInk });
  chStroke(g, C.clothShade, 2, [[kx + w * 0.7, ky - 3], [kx - w * 0.3, ky + 1.4, -1.6]], 0.2, 0);
  g.save();
  g.translate(ax, ay);
  g.rotate(st.turn);
  chBoot(g, C, boot, o);
  g.restore();
}
// 손: 주먹(장갑). turn만큼 돌린다. 손가락 마디 넷
function chFist(g, x, y, r, C, turn = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  penPart(g, C.base, p => { p.roundRect(-r, -r * 0.9, r * 2, r * 1.8, r * 0.72); }, { shade: C.shade, light: C.light, sx: r * 0.3, sy: r * 0.4, lx: r * 0.2, ly: r * 0.26, line: 1.6, ink: C.ink });
  chStroke(g, C.ink, 1.3, [[-r * 0.1, -r * 0.24], [r * 0.95, -r * 0.3]], 0.5, 0);
  chStroke(g, C.ink, 1.3, [[-r * 0.1, r * 0.26], [r * 0.95, r * 0.24]], 0.5, 0);
  g.restore();
}

// ───────────── 피오: 헝클어진 밤색 머리 · 어깨를 두른 민트 망토 · 주황 목도리 · 처마 달린 큰 등불 지팡이 ─────────────
const CH_PIO = Object.freeze({
  cape: '#35c9a0', capeLight: '#b2f9dc', capeShade: '#1a8a7c', capeDeep: '#0f5a5c', capeInk: '#0a3c42', lining: '#14616a',
  trim: '#fff1c4', trimShade: '#d9a860',
  scarf: '#ff9a35', scarfLight: '#ffd894', scarfShade: '#d65f1e', scarfInk: '#7a2e10',
  hair: '#b8622c', hairLight: '#ffb866', hairShade: '#7c3a1a', hairInk: '#431a0c',
  shirt: '#fff0d4', shirtShade: '#e0b88c', shirtInk: '#80573a',
  cloth: '#3f6382', clothLight: '#7ea6c4', clothShade: '#263e5c', clothInk: '#13213a',
  boot: '#a86236', bootLight: '#e6a266', bootShade: '#6a361e', cuff: '#fff0d4', cuffShade: '#dcb48a',
  iris: '#43e0bd', irisDeep: '#0b5a5c',
});
const CH_PIO_STAR = Object.freeze({ ...CH_PIO, cape: '#4a5fd8', capeLight: '#c2d2ff', capeShade: '#2a3798', capeDeep: '#161f5e', capeInk: '#0c1240', lining: '#1c2670', trim: '#e6eeff', trimShade: '#8ea2e0' });
const chDim = C => ({ ...C, cloth: C.clothShade, clothLight: C.cloth, clothShade: C.clothInk, boot: C.bootShade, bootLight: C.boot, bootShade: C.bootInk || '#3e1e10', cuff: C.cuffShade, cuffShade: C.cuffInk || '#a87c58' });

// 등 뒤로 날리는 망토. 끝이 세 갈래로 갈라지고 단에 불꽃 무늬가 든다
function chPioCape(g, P, K, starry) {
  const r = K.run;
  const a = K.flap;
  const b = K.late;
  const pts = [
    [2, -66], [-20, -66, 2], [-42 - r * 14, -50 - r * 12 + a * 0.4, 5],
    [-62 - r * 26, -22 - r * 30 + b * 1.4, 4], // 위 갈래 끝
    [-50 - r * 16, -21 - r * 16 + b, -2],
    [-52 - r * 18, -4 - r * 18 + b * 1.7, 3], // 가운데 갈래 끝
    [-37 - r * 9, -11 - r * 7 + b, -2],
    [-31 - r * 6, 0 - r * 5 + b, 3], // 아래 갈래 끝
    [-14, -14, -2], [4, -34, 2],
  ];
  chPart(g, P.cape, pts, {
    shade: P.capeShade, light: P.capeLight, sx: 5, sy: 7, lx: 2.4, ly: 3, line: 1.8, ink: P.capeInk,
    inside: c => {
      // 몸 뒤 그늘
      const grad = c.createLinearGradient(-6, -46, -40, -30);
      grad.addColorStop(0, P.capeDeep); grad.addColorStop(1, `${P.capeDeep}00`);
      c.fillStyle = grad; c.fillRect(-60, -80, 80, 90);
      // 단을 따라 도는 띠와 그 위로 타오르는 불꽃 무늬
      const hem = pts.slice(3, 8);
      c.lineJoin = 'miter';
      c.strokeStyle = P.trimShade; c.lineWidth = 13; c.beginPath(); chPoly(c, hem, false); c.stroke();
      c.strokeStyle = P.trim; c.lineWidth = 9.4; c.beginPath(); chPoly(c, hem, false); c.stroke();
      c.lineJoin = 'round';
      c.fillStyle = P.trim;
      const flame = (x, y, ang, k) => { c.save(); c.translate(x, y); c.rotate(ang); c.scale(k, k); c.beginPath(); c.moveTo(-5, 4); c.quadraticCurveTo(-7, -5, -1, -9); c.quadraticCurveTo(-1.4, -5, 1.4, -4); c.quadraticCurveTo(1, -11, 6, -15); c.quadraticCurveTo(4.6, -8, 7, -5); c.quadraticCurveTo(9.6, -1, 6, 4); c.closePath(); c.fill(); c.restore(); };
      for (const [i, j, ang, k] of [[3, 5, 0.9, 0.9], [5, 7, 0.6, 0.86]]) flame((pts[i][0] + pts[j][0]) / 2 + 9 + r * 3, (pts[i][1] + pts[j][1]) / 2 - 7 + r * 2, ang - r * 0.2, k);
      if (starry) for (const [x, y, q] of [[-26, -52, 1.6], [-38 - r * 10, -40 - r * 10, 2], [-20, -38, 1.4], [-48 - r * 16, -32 - r * 18, 1.6], [-30 - r * 6, -22, 1.8]]) { c.fillStyle = q > 1.6 ? '#ffe08a' : '#fff'; c.beginPath(); chStarPath(x, y, q * 1.7, -Math.PI / 2, 0.4)(c); c.fill(); }
    },
  });
  chStroke(g, P.capeInk, 2.2, [[-12, -56], [-46 - r * 16, -21 - r * 14 + b, 5]], 0.2, 0);
  chStroke(g, P.capeInk, 2, [[-8, -44], [-35 - r * 8, -11 - r * 6 + b, 4]], 0.2, 0);
}
// 목도리 끝자락 두 가닥
function chPioScarfTail(g, S, K) {
  const r = K.run;
  const tail = (y, w, long, up, wave) => [
    [-8, y - w * 0.4], [-28 - r * 8, y - 8 - r * 4 + wave, 4], [-long - r * 18, y + up - r * 14 + wave * 1.6, -3],
    [-long + 3 - r * 18, y + up + w * 0.62 - r * 13 + wave * 1.6], [-long + 7 - r * 17, y + up + w * 0.5 - r * 13 + wave * 1.4], [-long + 6 - r * 17, y + up + w * 1.2 - r * 12 + wave * 1.4],
    [-28 - r * 8, y + w * 0.42 - r * 4 + wave, 3], [-8, y + w * 0.6, -4],
  ];
  chPart(g, S.shade, tail(-60, 9, 44, 16, K.late), { line: 1.6, ink: S.ink });
  chPart(g, S.base, tail(-65, 11, 54, 3, K.flap), { shade: S.shade, light: S.light, sx: 1.6, sy: 4, lx: 1, ly: 2, line: 1.6, ink: S.ink });
}
// 뒷머리: 바람에 눕는 여섯 가닥(뒤 가닥일수록 어둡다)
function chPioBackHair(g, P, K) {
  const w = K.late * 0.4 - K.run * 2;
  const back = { fill: P.hairShade, shade: P.hairInk, light: P.hair, gleam: 0.62 };
  penPart(g, P.hairShade, p => { p.ellipse(-4, -6, 24, 27, 0, 0, TAU); p.closePath(); }, { line: 0 });
  for (const [x0, y0, x1, y1, q, b] of [
    [-10, 8, -24 + w * 0.6, 27, 8, -8], [-10, 4, -42 + w, 17 + w * 0.4, 9.4, -10], [-2, -22, -13 + w * 0.2, -43 + w * 0.2, 7, 7],
    [-10, -2, -38 + w, 1 + w * 0.5, 9, -7], [-8, -15, -38 + w * 0.7, -35 + w * 0.3, 9, 9], [-8, -9, -49 + w, -17 + w * 0.4, 11, -10],
  ]) chLock(g, P, x0, y0, x1, y1, q, b, back);
}
// 앞머리: 정수리에서 이마로 쏟아지는 가닥들. 가운데 가닥이 맨 위에 온다
function chPioFrontHair(g, P, K) {
  const w = K.late * 0.24;
  // 삐친 한 올
  chPart(g, P.hair, [[2, -30], [3 + w, -41, 2], [12 + w * 1.6, -46.6 + w * 0.4, 3], [19 + w * 1.8, -42 + w * 0.4, 1.6], [11 + w * 0.8, -40.6, -1.6], [12, -30, -2.4]], { shade: P.hairShade, light: P.hairLight, sx: 1.6, sy: 2, lx: 1.2, ly: 1.4, line: 1.8, ink: P.hairInk });
  // 정수리 덩어리
  chPart(g, P.hair, [[-23, 2], [-26.4, -10, 2], [-20, -25, 3], [-3, -34.6, 3.4], [14, -33.4, 2.4], [24.6, -24.6, 2.4], [28, -10, 2], [27, -2], [20, -14, -2], [2, -20, -2], [-12, -12, -2], [-16, 2, 1]], { shade: P.hairShade, light: P.hairLight, sx: 3, sy: 2, lx: 1.6, ly: 2, line: 1.8, ink: P.hairInk });
  for (const [x0, y0, x1, y1, q, b, o] of [
    [-10, -22, -31 + w * 0.6, -30, 8, 5, { gleam: 0.34 }], [-4, -26, -19 + w * 0.5, -42, 7, 4.4, { gleam: 0.4 }],
    [-14, -17, -17 + w * 0.4, 17.4, 6.6, -5, { gleam: 0.24 }], // 귀 앞 옆머리
    [20, -19, 27.4 + w * 0.3, 8, 5.6, 4.6, { gleam: 0.26 }], [17, -23, 33.6 + w * 0.4, -4, 7, 6, { gleam: 0.3 }],
    [-9, -25, -14 + w * 0.2, 0.6, 7.6, -5.4, { gleam: 0.26 }], [13, -26, 20 + w * 0.2, -0.8, 7, 4, { gleam: 0.24 }],
    [-2, -28, -3.4 + w * 0.2, -1.4, 7.8, -4, { gleam: 0.24 }], [6, -28.6, 9.4 + w * 0.2, -1.6, 8, 2.6, { gleam: 0.22 }],
  ]) chLock(g, P, x0, y0, x1, y1, q, b, { ink: 2.1, ...o });
}
// 얼굴(원점 = 머리 가운데). soft = 속눈썹이 길고 눈썹이 가는 얼굴(다올)
function chFace(g, P, o) {
  const { mood = 'brave', blink = false, run = 0, soft = false } = o;
  const brow = P.brow || P.hairInk;
  // 귀
  penPart(g, CH_SKIN.base, p => { p.ellipse(-18.4, 3.4, 5.4, 6.8, -0.2, 0, TAU); p.closePath(); }, { shade: CH_SKIN.shade, sx: 1, sy: 1.8, line: 1.6, ink: CH_SKIN.ink });
  penDot(g, CH_SKIN.shade, -18.6, 3.8, 2.4, 3.6, -0.2);
  chSoft(g, CH_SKIN.base, [[-17, -10], [-17.4, 3], [-12.6, 13.6], [-2, 21], [8.4, 23.4], [17, 20], [22.6, 11.4], [24, 1], [22.4, -12], [12, -22], [-8, -22]], {
    light: CH_SKIN.light, lx: 1.4, ly: 1, line: 1.8, ink: CH_SKIN.ink,
    inside: c => {
      // 앞머리와 턱 밑 그늘
      c.fillStyle = CH_SKIN.shade;
      c.beginPath(); chPoly(c, [[-26, -30], [30, -30], [28, -7], [21, -2], [16, -9, -1], [10, 0, 1], [5.6, -10, -1], [-3, -1, 1], [-7, -10, -1], [-13, 1, 1], [-14, 8], [-20, 14]]); c.fill();
      c.beginPath(); c.moveTo(-18, 9); c.quadraticCurveTo(-6, 25, 9, 21.4); c.quadraticCurveTo(20, 20, 24, 8); c.lineTo(30, 30); c.lineTo(-24, 30); c.closePath(); c.fill();
    },
  });
  penOnly(() => {
    // 볼
    g.fillStyle = CH_SKIN.blush; g.globalAlpha = 0.62;
    g.beginPath(); g.ellipse(-9, 12.2, 4.4, 2.5, 0.1, 0, TAU); g.ellipse(20, 11.6, 3, 2.3, -0.1, 0, TAU); g.fill();
    g.globalAlpha = 1;
  });
  const E = { iris: P.iris, deep: P.irisDeep, look: 0.9 };
  if (blink) { chShut(g, -2.6, 5, 5.4, -1); chShut(g, 15.2, 4.6, 4.4, -1); }
  else {
    chEye(g, -2.6, 3.2, 5.7, soft ? 7.8 : 7.4, E);
    chEye(g, 15.2, 3, 4.5, soft ? 7.4 : 7, { ...E, side: -1, look: 0.7 });
    if (soft) { // 눈꼬리에서 올라간 속눈썹
      chStroke(g, '#26121c', 3, [[-7.4, 2.4], [-12.4, -1.8, 0.8]], 0.9, 0);
      chStroke(g, '#26121c', 2.2, [[19, 0.6], [22.2, -3, -0.5]], 0.8, 0);
    }
  }
  // 눈썹
  if (soft && mood !== 'sad') { chStroke(g, brow, 2.2, [[-9, -7.6], [2.4, -7.6, 1.8]], 0.2, 0.4); chStroke(g, brow, 2, [[11.6, -7.8], [20.4, -7.8, 1.6]], 0.4, 0.2); }
  else if (mood === 'sad') { chStroke(g, brow, 2.8, [[-8.6, -6], [2.4, -9.4, 0.8]], 0.4, 0.2); chStroke(g, brow, 2.6, [[11.4, -9.6], [20.4, -6.4, 0.8]], 0.2, 0.4); }
  else { chStroke(g, brow, 3.4, [[-9.4, -8.6], [3, -5.8, 1.2]], 0.3, 0.55); chStroke(g, brow, 3.1, [[11.2, -6], [21, -9, 1.2]], 0.55, 0.3); }
  // 코 · 입
  chStroke(g, CH_SKIN.deep, 1.7, [[9.4, 9.6], [11.4, 11.4, -0.8]], 0.2, 0.4);
  penOnly(() => {
    if (mood === 'sad') return;
    if (run) {
      g.fillStyle = '#7d2433';
      g.beginPath(); g.moveTo(2.6, 14.2); g.quadraticCurveTo(8.6, 15.8, 13.8, 13.6); g.quadraticCurveTo(12.6, 20, 7.8, 19.8); g.quadraticCurveTo(3.8, 19.4, 2.6, 14.2); g.fill();
      g.fillStyle = '#ff8a86'; g.beginPath(); g.ellipse(8.2, 18.6, 2.8, 1.3, 0, 0, TAU); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(3.4, 14.4); g.quadraticCurveTo(8.6, 15.8, 13, 13.9); g.lineTo(12.6, 15.3); g.quadraticCurveTo(8.4, 17, 4, 15.8); g.fill();
    }
  });
  if (mood === 'sad') chStroke(g, '#8c3a34', 2, [[4.4, 16.6], [11.6, 16.4, 1.6]], 0.2, 0.2);
  else if (!run && soft) chStroke(g, '#a03c56', 2.2, [[4.6, 14.4], [12.4, 13.8, -2.8]], 0.25, 0.25);
  else if (!run) { chStroke(g, '#8c3a34', 2.2, [[2.6, 14], [13.4, 13.2, -3.2]], 0.25, 0.4); chStroke(g, '#8c3a34', 1.4, [[13, 12.4], [14.8, 13.8, 0.4]], 0.2, 0.2); }
}
// 등불 지팡이(원점 = 쥔 손)
function chPioStaff(g, P, K, L) {
  const k = CH_STAFF[L.staff - 1];
  const gold = L.staffEvo;
  const W = gold ? { base: '#e9b34a', light: '#fff0b0', shade: '#a86f1c', ink: '#5c3410' } : CH_WOOD;
  const far = 17 + (k - 1) * 14;
  // 자루
  penPart(g, W.base, p => { p.moveTo(-3, 44); p.lineTo(-2.6, -44); p.lineTo(2.6, -44); p.lineTo(2.6, 44); p.closePath(); }, { shade: W.shade, light: W.light, sx: 1.8, sy: 0, lx: 1.2, ly: 0, line: 1.6, ink: W.ink });
  penPart(g, CH_GOLD.base, p => { p.roundRect(-3.8, 38, 7.6, 7, 1.6); }, { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 2, sy: 1, lx: 1, ly: 1, line: 1.5, ink: CH_GOLD.ink });
  // 손잡이에 감은 천
  penPart(g, P.capeShade, p => { p.rect(-3.6, 6, 7.2, 13); }, { light: P.cape, lx: 3.4, ly: 0, line: 1.4, ink: P.capeInk });
  penLine(g, P.capeInk, 1.1, p => { for (const y of [8.6, 12, 15.4]) { p.moveTo(-3.6, y + 1.6); p.lineTo(3.6, y - 1.6); } });
  // 갈고리: 앞으로 굽은 쇠목
  penLimb(g, gold ? '#f6c04a' : CH_GOLD.shade, 4, p => { p.moveTo(0, -44); p.bezierCurveTo(1, -56, far * 0.5, -60, far - 1, -53); p.quadraticCurveTo(far + 1.4, -50.6, far, -47.4); }, { light: gold ? '#fff6c8' : '#f0bc5a', inner: 1.5, ink: CH_GOLD.ink });
  penPart(g, CH_GOLD.base, p => { p.roundRect(-4.4, -48, 8.8, 8, 2); }, { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 2.4, sy: 1.4, lx: 1.2, ly: 1.2, line: 1.5, ink: CH_GOLD.ink });
  // 꼭대기의 초승달
  penPart(g, CH_GOLD.base, p => { p.moveTo(-6.4, -62); p.bezierCurveTo(-8.6, -52, 4, -48.6, 7.4, -57); p.bezierCurveTo(3, -53.6, -3.6, -55.6, -6.4, -62); p.closePath(); }, { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1.2, sy: 1.2, lx: 0.8, ly: 1, line: 1.5, ink: CH_GOLD.ink });
  if (L.fallen) return;
  // 매달린 등불
  g.save();
  g.translate(far, -46.6);
  g.rotate(Math.sin(K.ph * (K.run ? 2 : 1) + 0.6) * (K.run ? 0.2 : 0.06));
  chLamp(g, 22 * k, 30 * k, { gold, el: L.el, glow: gold ? 0.7 : 0.5, sway: -K.late * 0.5 - K.run * 2 });
  if (gold) for (const s of [-1, 1]) penPart(g, '#fff6d0', p => { const a = s * 13 * k; const y = 9 * k; p.moveTo(a, y + 6); p.quadraticCurveTo(a + s * 9, y - 1, a + s * 17, y - 10); p.quadraticCurveTo(a + s * 17, y + 2, a + s * 12, y + 5); p.quadraticCurveTo(a + s * 12, y + 10, a + s * 7, y + 11); p.quadraticCurveTo(a + s * 5, y + 13, a, y + 12); p.closePath(); }, { shade: '#f2bc52', sx: s * 1.4, sy: 2.4, line: 1.5, ink: CH_GOLD.ink });
  g.restore();
}
function chPioBody(g, P, K, S) {
  // 셔츠
  chPart(g, P.shirt, [[-13, -62], [-16.4, -46, 1], [-14, -32, -1], [14, -32], [16.6, -46, -1], [14, -62, 1]], { shade: P.shirtShade, sx: 4, sy: 2.4, line: 1.6, ink: P.shirtInk });
  // 허리 아래로 내려온 셔츠 자락
  const w = K.flap * 0.36;
  chPart(g, P.shirt, [[-15, -36], [-20.6 - K.run * 3, -24.6 + w, 1], [-13, -22.6 + w, 0.6], [-7.6, -27], [-1.4, -20.6 + w * 0.5, 0.6], [7, -22.6, 0.6], [10.6, -28], [17.6 - K.run * 2, -24 + w * 0.4, 0.6], [15, -36, 1]], { shade: P.shirtShade, light: '#ffffff', sx: 2.6, sy: 3.4, lx: 1, ly: 1, line: 1.6, ink: P.shirtInk, inside: c => { c.strokeStyle = P.cape; c.lineWidth = 3; c.beginPath(); chPoly(c, [[-22 - K.run * 3, -24.6 + w], [-13, -22.6 + w, 0.6], [-7.6, -27], [-1.4, -20.6 + w * 0.5, 0.6], [7, -22.6, 0.6], [10.6, -28], [20 - K.run * 2, -24 + w * 0.4, 0.6]], false); c.stroke(); } });
  // 어깨끈 · 허리띠 · 버클 · 주머니
  penPart(g, CH_LEATHER.base, p => { p.moveTo(9.4, -62); p.lineTo(14.6, -60); p.lineTo(-9.6, -34); p.lineTo(-14.6, -37); p.closePath(); }, { shade: CH_LEATHER.shade, light: CH_LEATHER.light, sx: 1.2, sy: 1.6, lx: 0.8, ly: 1, line: 1.5, ink: CH_LEATHER.ink });
  penPart(g, '#6e3d22', p => { p.moveTo(-16, -38); p.quadraticCurveTo(0, -33.6, 16, -38); p.lineTo(16, -31.6); p.quadraticCurveTo(0, -27, -16, -31.6); p.closePath(); }, { shade: '#40200f', light: '#b87a48', sx: 1.4, sy: 2, lx: 0.8, ly: 1.2, line: 1.6, ink: '#2a130a' });
  penPart(g, CH_GOLD.base, p => { p.roundRect(-0.6, -37.6, 9.4, 8.4, 2); }, { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1.6, sy: 1.6, lx: 1, ly: 1.2, line: 1.5, ink: CH_GOLD.ink });
  penPart(g, '#6e3d22', p => { p.roundRect(2, -35, 4.2, 3.4, 0.8); }, { line: 0 });
  // 허리에 건 구조용 밧줄
  const sag = K.bob * 0.16;
  const loop = (rx, ry) => { const q = []; for (let i = 0; i < 18; i++) q.push([13 + Math.cos((i / 18) * TAU) * rx, -26.6 + sag + Math.sin((i / 18) * TAU) * ry]); return q; };
  for (const [rx, ry, col, dark] of [[5.8, 8.8, '#c98f4c', '#7c4e22'], [3, 6, '#ebbd7a', '#9a642e']]) {
    penLimb(g, col, 3.2, p => { chCurve(p, loop(rx, ry)); }, { inner: 1.3, ink: '#5a3416' });
    penLine(g, dark, 0.9, p => { for (const [x, y] of loop(rx, ry)) { p.moveTo(x - 1.3, y + 1.1); p.lineTo(x + 1.3, y - 1.1); } });
  }
  penPart(g, '#b87a3c', p => { p.roundRect(10.6, -37.6 + sag, 5.4, 7.6, 1.6); }, { shade: '#7c4a1e', light: '#e8b070', sx: 1.4, sy: 1, lx: 0.8, ly: 0.8, line: 1.4, ink: '#4a2810' });
}
// 어깨 망토(두른 후드가 두툼한 깃이 된다)와 목도리
function chPioMantle(g, P, K, S, starry) {
  const w = K.flap * 0.3;
  const hem = [[-31 - K.run * 2, -45 + w], [-26, -38 + w, 1], [-20, -43], [-13, -34.6 + w * 0.6, 1.2], [-8, -42], [-1, -38, 1], [5, -49, -1]];
  chPart(g, P.cape, [[-20, -70], [-31 - K.run * 2, -45 + w, 5], ...hem.slice(1), [13, -46, -1], [20, -39, 1], [24, -45], [29, -43, 0.6], [25, -60, 3], [18, -70, 1]], {
    shade: P.capeShade, light: P.capeLight, sx: 3.4, sy: 4, lx: 2, ly: 2.6, line: 1.8, ink: P.capeInk,
    inside: c => {
      c.strokeStyle = P.trimShade; c.lineWidth = 9; c.beginPath(); chPoly(c, hem, false); chPoly(c, [[13, -46], [20, -39, 1], [24, -45], [30, -43, 0.6]], false); c.stroke();
      c.strokeStyle = P.trim; c.lineWidth = 6.4; c.beginPath(); chPoly(c, hem, false); chPoly(c, [[13, -46], [20, -39, 1], [24, -45], [30, -43, 0.6]], false); c.stroke();
      if (starry) for (const [x, y] of [[-22, -54], [-12, -50], [22, -53]]) { c.fillStyle = '#ffe9a0'; c.beginPath(); chStarPath(x, y, 2.6, -Math.PI / 2, 0.4)(c); c.fill(); }
    },
  });
  chStroke(g, P.capeInk, 1.9, [[-18, -62], [-21, -47, 1.4]], 0.2, 0);
  chStroke(g, P.capeInk, 1.7, [[19, -61], [20.6, -48, -1]], 0.2, 0);
  // 내려 쓴 후드(깃) → 안쪽 감은 목도리 → 바깥 감은 목도리
  chSoft(g, P.capeShade, [[-23, -78], [-31, -68], [-26, -57.6], [-10, -51], [4, -49.4], [19, -52.4], [29.6, -60], [30, -71], [22, -79], [0, -72]], { light: P.cape, lx: 3, ly: 4.4, line: 1.8, ink: P.capeInk });
  chStroke(g, P.capeInk, 1.7, [[-27, -66], [-9, -54.6, -2.6]], 0.2, 0);
  chSoft(g, S.base, [[-19, -77], [-22, -69], [-12, -62], [3, -59.6], [16, -62.4], [23, -70], [19, -78], [2, -70]], { shade: S.shade, light: S.light, sx: 1.4, sy: 3, lx: 1.2, ly: 2, line: 1.7, ink: S.ink });
  chSoft(g, S.base, [[-24, -70], [-22, -62], [-8, -55.8], [6, -54.4], [19, -57.6], [26, -65], [22, -70.6], [8, -64.4], [-8, -65.4]], { shade: S.shade, light: S.light, sx: 2, sy: 3.6, lx: 1.4, ly: 2.2, line: 1.8, ink: S.ink });
  chStroke(g, S.ink, 1.6, [[-18, -64.6], [4, -58.6, -2]], 0.1, 0);
  chStroke(g, S.ink, 1.4, [[20, -62.6], [8, -59, 1]], 0.1, 0);
  // 두 겹을 한 번 돌려 묶은 자리
  chPart(g, S.base, [[-24.4, -72], [-14.6, -72.4, 1.6], [-11.4, -64, 1.4], [-13.6, -53.6, 1.6], [-21.4, -56.4, 1], [-26.4, -63.6, 1.6]], { shade: S.shade, light: S.light, sx: 2.2, sy: 2.2, lx: 1.4, ly: 1.6, line: 1.8, ink: S.ink });
  chStroke(g, S.ink, 1.6, [[-22.6, -67.4], [-14, -60, -1.6]], 0.2, 0);
  chStroke(g, S.ink, 1.3, [[-22, -62.6], [-15.4, -56.8, -1]], 0.2, 0);
  // 놋쇠 여밈
  penBlob(g, CH_GOLD.base, 5.4, -50.4, 5.4, 5.2, 0, { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1.4, sy: 1.6, lx: 1, ly: 1.2, line: 1.6, ink: CH_GOLD.ink });
  penFill(g, '#fff8dc', chStarPath(5.4, -50.4, 3.2, -Math.PI / 2, 0.36));
}
// 몸 앞쪽 팔: 뛰면 흔들고, 서면 허리에 짚는다
function chPioNearArm(g, P, K) {
  const s = Math.sin(K.ph + Math.PI) * K.run;
  const ex = K.run ? -31 - s * 4 : -34;
  const ey = K.run ? -43 - Math.abs(s) * 2 : -44;
  const wx = K.run ? -20 + s * 15 : -17;
  const wy = K.run ? -34 - Math.max(0, s) * 8 : -35;
  // 팔뚝 보호대(놋쇠 테) → 소매 → 주먹
  const ux = wx - ex;
  const uy = wy - ey;
  const ud = Math.hypot(ux, uy) || 1;
  const ax = ux / ud;
  const ay = uy / ud;
  const at = (t, side) => [ex + ux * t - ay * side, ey + uy * t + ax * side];
  penLimb(g, CH_LEATHER.base, 9.4, p => { p.moveTo(...at(0.3, 0)); p.lineTo(wx, wy); }, { inner: 1.7, ink: CH_LEATHER.ink, light: CH_LEATHER.light });
  chSoft(g, P.shirt, [[-14, -60], [-24, -62.4], [ex - 5.6, ey - 7.6], [...at(-0.34, 7.4)], [...at(0.14, 9)], [...at(0.42, 6.4), 1], [...at(0.34, -5.4), 1], [ex + 7.4, ey - 7]], { shade: P.shirtShade, light: '#ffffff', sx: 2.6, sy: 3.4, lx: 1.2, ly: 1.4, line: 1.8, ink: P.shirtInk });
  chStroke(g, P.shirtShade, 2.6, [[...at(0.36, 1)], [...at(-0.1, 4), 1.6]], 0.5, 0);
  chStroke(g, P.shirtInk, 1.5, [[...at(0.36, -2.4)], [...at(0, -1.4), 1]], 0.5, 0);
  chStroke(g, P.shirtInk, 1.4, [[ex + 6.4, ey - 7], [ex + 1, ey - 1.4, 1.2]], 0.5, 0);
  penLimb(g, CH_GOLD.base, 3, p => { p.moveTo(...at(0.42, -5.4)); p.lineTo(...at(0.46, 5.6)); }, { inner: 1.4, ink: CH_GOLD.ink, light: CH_GOLD.light });
  chFist(g, wx, wy, 6.2, CH_LEATHER, K.run ? 0.5 * s : 0.5);
}
// 쓰러짐: 한쪽 무릎을 꿇고 고개를 숙인다. 등불은 옆에 내려놓여 가물거린다
function chPioDown(g, f, P, S) {
  const K = chStride(f, false, 0, 0, 0);
  penShadow(g, 21, 5, 0.42);
  return chStage(g, function* (g2) {
    g2.save(); g2.translate(14, -4.6); g2.rotate(1.53); g2.scale(-1, 1); chPioStaff(g2, P, K, { staff: 1, staffEvo: false, fallen: true }); g2.restore();
    g2.save(); g2.translate(66, -30); chLamp(g2, 24, 32, { grounded: true, glow: 0.24 + (Math.floor(f) % 2) * 0.14 }); g2.restore();
    const hem = [[28, -2], [4, 1, 1], [-20, -3, 1], [-44, -1, 1.4]];
    chPart(g2, P.cape, [[-30, -40], [-12, -50, 3], [10, -46, 2], [24, -30, 3], [...hem[0], 3], hem[1], hem[2], hem[3], [-39, -22, 4]], { shade: P.capeShade, light: P.capeLight, sx: 5, sy: 5, lx: 2.4, ly: 3, line: 1.8, ink: P.capeInk, inside: c => { c.strokeStyle = P.trimShade; c.lineWidth = 11; c.beginPath(); chPoly(c, hem, false); c.stroke(); c.strokeStyle = P.trim; c.lineWidth = 7.6; c.beginPath(); chPoly(c, hem, false); c.stroke(); } });
    chStroke(g2, P.capeInk, 2, [[-22, -36], [-31, -6, 2]], 0.2, 0);
    // 짚은 팔
    penLimb(g2, P.shirt, 11, p => { p.moveTo(-18, -38); p.quadraticCurveTo(-31, -30, -27, -18); }, { inner: 1.7, ink: P.shirtInk });
    penLimb(g2, CH_LEATHER.base, 9, p => { p.moveTo(-27, -18); p.lineTo(-22, -8); }, { inner: 1.7, ink: CH_LEATHER.ink, light: CH_LEATHER.light });
    chFist(g2, -20.6, -5.6, 6.2, CH_LEATHER, 1.2);
    // 앞팔은 망토 아래에서 나온다
    penLimb(g2, CH_LEATHER.base, 9, p => { p.moveTo(16, -42); p.lineTo(23, -29); }, { inner: 1.7, ink: CH_LEATHER.ink, light: CH_LEATHER.light });
    g2.save(); g2.translate(4, 24); g2.rotate(0.12); chPioMantle(g2, P, K, S, false); g2.restore();
    // 세운 무릎과 그 위에 얹은 손
    chSoft(g2, P.cloth, [[-4, -16], [12, -27], [27, -25], [30, -12, 1], [17, -9, 1], [2, -6]], { shade: P.clothShade, light: P.clothLight, sx: 3, sy: 4, lx: 1.6, ly: 2, line: 1.7, ink: P.clothInk });
    g2.save(); g2.translate(24, -11); chBoot(g2, P, 0.92); g2.restore();
    chFist(g2, 22.4, -25.4, 6.4, CH_LEATHER, 0.3);
    g2.save();
    g2.translate(14, -65);
    g2.rotate(0.3);
    g2.scale(0.95, 0.95);
    chPioBackHair(g2, P, K);
    chFace(g2, P, { mood: 'sad', blink: true });
    chPioFrontHair(g2, P, K);
    g2.restore();
  });
}
export function heroDrawPio(g, f, moving, pose, guard, look = '') {
  const L = chLook(look);
  const P = L.cape ? CH_PIO_STAR : CH_PIO;
  const S = guard ? { base: '#e8503e', light: '#ffa88c', shade: '#9a2230', ink: '#521020' } : { base: P.scarf, light: P.scarfLight, shade: P.scarfShade, ink: P.scarfInk };
  if (pose === 'down') return chPioDown(g, f, P, S);
  const K = chStride(f, moving, 15, 9, 5);
  const r = K.run;
  if (pose !== 'bust') penShadow(g, 14.6, 4.4, 0.42);
  const paint = function* (g2) {
    const D = chDim(P);
    g2.save();
    g2.rotate(r * 0.1);
    g2.translate(0, -K.bob - CH_WAIST);
    chPioCape(g2, P, K, L.cape);
    chPioScarfTail(g2, S, K);
    g2.save();
    g2.translate(3 + r * 3, -90.6);
    g2.rotate(r * -0.05 + Math.sin(K.ph) * 0.02);
    g2.scale(0.95, 0.95);
    chPioBackHair(g2, P, K);
    g2.restore();
    g2.restore();
    yield;
    if (pose !== 'bust') {
      chLeg(g2, 6.6 + r * 3, -35 - K.bob, K.foot(Math.PI), D, { x: 8.6 });
      chLeg(g2, -6 + r * 3, -35 - K.bob, K.foot(0), P, { x: -7 });
    }
    g2.save();
    g2.rotate(r * 0.1);
    g2.translate(0, -K.bob - CH_WAIST);
    chPioBody(g2, P, K, S);
    yield;
    if (pose !== 'bust') {
      // 앞으로 뻗은 팔과 지팡이
      const hx = 33;
      const hy = -45 + Math.sin(K.ph) * (r ? 2 : 0.8);
      penLimb(g2, P.shirtShade, 9.6, p => { p.moveTo(17, -55); p.quadraticCurveTo(23, -46, 28, hy + 1); }, { inner: 1.6, ink: P.shirtInk, light: P.shirt });
      g2.save();
      g2.translate(hx, hy);
      g2.rotate(0.06 + r * 0.08 + Math.sin(K.ph) * (moving ? 0.05 : 0.012));
      chPioStaff(g2, P, K, L);
      g2.restore();
      chFist(g2, hx - 0.4, hy, 6.2, CH_LEATHER, -0.1);
    }
    yield;
    if (pose !== 'bust') chPioNearArm(g2, P, K);
    chPioMantle(g2, P, K, S, L.cape);
    yield;
    // 머리
    g2.save();
    g2.translate(3 + r * 3, -90.6);
    g2.rotate(r * -0.05 + Math.sin(K.ph) * 0.02);
    g2.scale(0.95, 0.95);
    chFace(g2, P, { blink: !moving && Math.abs(f - 5) < 0.01, run: r });
    chPioFrontHair(g2, P, K);
    if (L.star > 0) chStar(g2, -21, -22, L.starEvo ? 15 : 9.6 + L.star * 0.8, L.starEvo, -Math.PI / 2 - 0.3);
    g2.restore();
    g2.restore();
  };
  return chStage(g, paint, chLight(CH_LIGHT, L.el));
}

// ───────────── 다올: 은빛 올림머리와 긴 땋은 머리 · 보라 저고리와 겹치마 · 초승달 날밑이 달린 은바늘 · 빛실 ─────────────
const CH_DAOL = Object.freeze({
  hair: '#d8cbfb', hairLight: '#ffffff', hairShade: '#9c88de', hairInk: '#3d2a7a', brow: '#7a63c0',
  top: '#9161f4', topLight: '#dcc9ff', topShade: '#5c34b8', topInk: '#2a1462',
  skirt: '#4c3db2', skirtLight: '#9a8af4', skirtShade: '#2b1f74', skirtInk: '#150d40',
  mint: '#7ff3d8', mintLight: '#ecfffa', mintShade: '#34ab9c', mintInk: '#0e565a',
  cream: '#fff5e4', creamShade: '#d4bfe2', creamInk: '#5f4584',
  cloth: '#40348a', clothLight: '#8575dc', clothShade: '#241a58', clothInk: '#120b34',
  boot: '#f1eaff', bootLight: '#ffffff', bootShade: '#b7a6e6', bootInk: '#6a55a8', cuff: '#a583fa', cuffShade: '#6a44c4', cuffInk: '#2a1462', sole: '#1f7f78',
  iris: '#cf9dff', irisDeep: '#4d2a9e',
});
const CH_HAND = Object.freeze({ base: CH_SKIN.base, light: CH_SKIN.light, shade: CH_SKIN.shade, ink: CH_SKIN.ink });
const CH_STEEL = Object.freeze({ base: '#dbe6fb', light: '#ffffff', shade: '#8c9dd0', ink: '#2c3568' });
const chBez = (a, b, c, d, t) => { const u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]; };

// 땋은 머리: 마디마다 두 갈래가 엇갈린다. 끝에 민트 댕기와 금구슬
function chDaolBraid(g, P, K) {
  const r = K.run;
  const a = [-13, -88];
  const b = [-34 - r * 6, -92 - r * 4];
  const c = [-34 - r * 20, -58 - r * 22 + K.flap * 0.6];
  const d = [-49 - r * 30, -31 - r * 38 + K.late * 1.8];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.4) / n;
    const [x, y] = chBez(a, b, c, d, t);
    const [x2, y2] = chBez(a, b, c, d, t + 0.02);
    const ang = Math.atan2(y2 - y, x2 - x);
    const q = lerp(8.4, 5.2, t);
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    for (const s of i % 2 ? [1, -1] : [-1, 1]) penPart(g, P.hair, p => { p.moveTo(-q * 0.7, s * q * 0.96); p.quadraticCurveTo(q * 0.5, s * q * 1.1, q * 1.16, -s * q * 0.12); p.quadraticCurveTo(q * 0.1, -s * q * 0.34, -q * 0.7, s * q * 0.96); p.closePath(); }, { shade: P.hairShade, light: P.hairLight, sx: 1.3, sy: 1.7, lx: 1, ly: 1.2, line: 1.5, ink: P.hairInk });
    g.restore();
  }
  // 댕기
  const [ex, ey] = d;
  const f = K.late * 0.6;
  const M = { shade: P.mintShade, light: P.mintLight, sx: 1.6, sy: 2, lx: 1, ly: 1.4, line: 1.6, ink: P.mintInk };
  g.save();
  g.translate(ex, ey);
  g.rotate(r * 0.9);
  g.scale(0.86, 0.86);
  chLock(g, P, 0, 0, -7, 17 + f, 5, -3, { gleam: 0.3 });
  chPart(g, P.mint, [[-1, 0], [-15, -5 + f * 0.4, 3], [-24, 5 + f, 2], [-17, 5 + f], [-16, 11 + f], [-7, 6, 1]], M);
  chPart(g, P.mint, [[0, 1], [-4, 14, 2], [-1, 25 + f, 1.6], [3, 19 + f], [8, 21 + f], [7, 9, 2], [3, 0, 1]], M);
  penBlob(g, CH_GOLD.base, 0, 0, 4.8, 4.4, 0, { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1.2, sy: 1.4, lx: 0.9, ly: 1.1, line: 1.5, ink: CH_GOLD.ink });
  g.restore();
}
// 허리 뒤에 비껴 멘 큰 실패
function chDaolSpool(g, P, K) {
  g.save();
  g.translate(-24 - K.run * 2, -47);
  g.rotate(-0.5 + Math.sin(K.ph) * 0.03);
  const W = { base: '#eabf80', light: '#fff0c8', shade: '#a8743c', ink: '#54331a' };
  const disc = x => penBlob(g, W.base, x, 0, 4, 14, 0, { shade: W.shade, light: W.light, sx: 1.4, sy: 2.6, lx: 1, ly: 1.6, line: 1.6, ink: W.ink });
  disc(13);
  penPart(g, P.mint, p => { p.roundRect(-12, -9.6, 24, 19.2, 4); }, {
    shade: P.mintShade, light: P.mintLight, sx: 0, sy: 5, lx: 0, ly: 3, line: 1.6, ink: P.mintInk,
    inside: c => { c.strokeStyle = P.mintShade; c.lineWidth = 1.5; c.beginPath(); for (let i = -4; i <= 4; i++) { c.moveTo(i * 3 - 1.2, -11); c.lineTo(i * 3 + 1.2, 11); } c.stroke(); },
  });
  chGlow(g, 0, 0, 22, '#5cf0cc', 0.34);
  disc(-13);
  penBlob(g, W.shade, -13.4, 0, 1.6, 5, 0, { line: 1.1, ink: W.ink });
  g.restore();
}
// 은바늘(원점 = 쥔 손, 위가 바늘끝). 초승달 날밑과 바늘귀
function chDaolNeedle(g, P, el = null) {
  const S = { shade: CH_STEEL.shade, light: CH_STEEL.light, sx: 1.8, sy: 0, lx: 1.2, ly: 0, line: 1.6, ink: CH_STEEL.ink };
  chGlow(g, 0, -70, el ? 24 : 15, el ? el.glow : '#bfe8ff', el ? 1 : 0.8);
  penPart(g, CH_STEEL.base, p => {
    p.moveTo(0, -72);
    p.quadraticCurveTo(3, -44, 3.6, -16); p.lineTo(4.2, 22);
    p.quadraticCurveTo(4.6, 38, 0, 38); p.quadraticCurveTo(-4.6, 38, -4.2, 22);
    p.lineTo(-3.6, -16); p.quadraticCurveTo(-3, -44, 0, -72); p.closePath();
  }, S);
  if (el) penOnly(() => { chStroke(g, el.edge, 4.4, [[0, 12], [0, -66]], 0.7, 0); chStroke(g, el.mid, 3, [[0, 11], [0, -64]], 0.7, 0); chStroke(g, el.core, 1.3, [[0, 8], [0, -60]], 0.6, 0); });
  penPart(g, '#2c3568', p => { p.ellipse(0, 28, 1.7, 5.4, 0, 0, TAU); p.closePath(); }, { line: 0 });
  // 날밑: 위로 벌어진 초승달과 옥구슬
  penPart(g, CH_GOLD.base, chMoon(0, -24.6, 14.6, -Math.PI / 2, 0.86, 0.5), { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1.6, sy: 1.8, lx: 1.4, ly: 1.8, line: 1.6, ink: CH_GOLD.ink });
  penBlob(g, el ? el.mid : P.mint, 0, -13.6, 4, 4, 0, { shade: el ? el.edge : P.mintShade, light: el ? el.core : P.mintLight, sx: 1, sy: 1.2, lx: 0.9, ly: 1, line: 1.4, ink: CH_GOLD.ink });
  // 손잡이에 감은 띠
  penPart(g, P.topShade, p => { p.rect(-4.4, -8, 8.8, 17); }, { light: P.top, lx: 4, ly: 0, line: 1.4, ink: P.topInk });
  penLine(g, P.topInk, 1.1, p => { for (const y of [-4, 0.6, 5.2]) { p.moveTo(-4.4, y + 1.6); p.lineTo(4.4, y - 1.6); } });
  penFill(g, '#ffffff', p => { p.moveTo(0, -80); p.quadraticCurveTo(0.7, -71.4, 8, -70.6); p.quadraticCurveTo(0.7, -69.8, 0, -61); p.quadraticCurveTo(-0.7, -69.8, -8, -70.6); p.quadraticCurveTo(-0.7, -71.4, 0, -80); p.closePath(); });
}
// 뒤로 길게 늘어진 겉옷 자락(다리 뒤)
function chDaolTail(g, P, K) {
  const r = K.run;
  const w = K.flap;
  const hem = [[-41 - r * 20, -7 - r * 15 + K.late * 1.4], [-28 - r * 12, -10 - r * 7 + w * 0.6, 1], [-22 - r * 9, -1 - r * 6 + w, 1.6], [-10, -10], [8, -4, 1.6], [20 - r * 6, -12, 1]];
  chPart(g, P.topShade, [[-10, -46], [-24 - r * 8, -30 - r * 3, 4], ...hem.map((q, i) => (i ? q : [...q, 3])), [10, -46, 1]], { shade: P.topInk, light: P.top, sx: 3, sy: 3, lx: 2.4, ly: 2.6, line: 1.7, ink: P.topInk, inside: c => { c.strokeStyle = P.mintShade; c.lineWidth = 6; c.beginPath(); chPoly(c, hem, false); c.stroke(); } });
}
// 겹치마: 짠 무늬 단을 두른 속치마 위로 앞이 트인 겉자락 두 폭
function chDaolSkirt(g, P, K) {
  const r = K.run;
  const w = K.flap * 0.5;
  const hem = [[-24 - r * 7, -17 + w], [-15 - r * 4, -14 + w, 1.4], [-6, -13 + w * 0.6, 1], [4, -13.4 + w * 0.4, 1], [13, -15 + w * 0.3, 1], [20 - r * 2, -19 + w * 0.3, 0.8]];
  chPart(g, P.skirt, [[-11, -45], [-16 - r * 2, -31, 1.4], ...hem.map((q, i) => (i ? q : [...q, 1.6])), [15, -32, 1.6], [11, -45, 1]], {
    shade: P.skirtShade, light: P.skirtLight, sx: 4, sy: 2, lx: 2, ly: 1.6, line: 1.7, ink: P.skirtInk,
    inside: c => {
      c.strokeStyle = P.mintShade; c.lineWidth = 11; c.beginPath(); chPoly(c, hem, false); c.stroke();
      c.strokeStyle = P.mint; c.lineWidth = 8.6; c.beginPath(); chPoly(c, hem, false); c.stroke();
      // 단에 짠 세모 무늬
      c.fillStyle = P.skirtShade;
      for (let i = -5; i <= 4; i++) { const x = i * 5 - r * 2 + 1; const y = -13.4 + w * 0.5 - Math.abs(i + 0.4) * 0.5; c.beginPath(); c.moveTo(x - 2, y); c.lineTo(x, y - 3.6); c.lineTo(x + 2, y); c.closePath(); c.fill(); }
      c.strokeStyle = P.skirtShade; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-6, -40); c.quadraticCurveTo(-9, -30, -12 - r * 2, -20); c.moveTo(1, -40); c.quadraticCurveTo(1, -30, 0, -19); c.moveTo(7, -40); c.quadraticCurveTo(9, -30, 10, -20); c.stroke();
    },
  });
  const over = { shade: P.topShade, light: P.topLight, sx: 3, sy: 3, lx: 1.8, ly: 2, line: 1.7, ink: P.topInk };
  const trim = q => c => { c.strokeStyle = P.mintShade; c.lineWidth = 6; c.beginPath(); chPoly(c, q, false); c.stroke(); c.strokeStyle = P.mint; c.lineWidth = 4; c.beginPath(); chPoly(c, q, false); c.stroke(); };
  const left = [[-36 - r * 14, -16 - r * 8 + K.flap * 0.8], [-23 - r * 5, -20 - r * 2 + w, 0.6], [-6, -42, 3]];
  chPart(g, P.top, [[-13, -46], [-24 - r * 5, -33, 2.4], [...left[0], 2.4], left[1], left[2]], { ...over, inside: trim(left) });
  const right = [[7, -42], [17, -24 + w * 0.4, 2.4], [27 - r * 5, -23 + w * 0.6, 0.6]];
  chPart(g, P.top, [right[0], right[1], right[2], [20, -36, 2], [13, -46, 1]], { ...over, inside: trim(right) });
}
// 저고리 · 동정 · 허리띠 · 노리개
function chDaolTop(g, P, K, guard) {
  chPart(g, P.top, [[-13, -66], [-17.4, -54, 1.4], [-13, -42, -1], [12.4, -42], [17, -54, -1], [13.6, -66, 1.4]], { shade: P.topShade, light: P.topLight, sx: 4, sy: 2.4, lx: 1.6, ly: 1.6, line: 1.7, ink: P.topInk });
  // 허리띠
  chPart(g, P.cream, [[-14, -48], [13.4, -48, -2.4], [13.6, -40.4], [-14.6, -40.4, 2.6]], { shade: P.creamShade, light: '#ffffff', sx: 1.6, sy: 2.4, lx: 0.8, ly: 1, line: 1.6, ink: P.creamInk });
  chStroke(g, CH_GOLD.base, 1.8, [[-13.6, -43.6], [13, -43.6, -2.4]], 1, 1);
  // 엇갈린 깃
  const band = (x0, y0, x1, y1, b) => penLimb(g, P.cream, 4.6, p => { p.moveTo(x0, y0); p.quadraticCurveTo((x0 + x1) / 2 + b, (y0 + y1) / 2, x1, y1); }, { inner: 1.4, ink: P.creamInk, cap: 'butt' });
  band(14, -68, 3.6, -55.6, 1.4);
  band(-9, -69, 9.4, -49.6, -3);
  if (guard) return;
  // 고름: 가슴에서 흘러내린 긴 띠 둘
  const f = K.late * 0.5 - K.run * 5;
  const M = { shade: P.mintShade, light: P.mintLight, sx: 1.4, sy: 1.8, lx: 0.9, ly: 1.2, line: 1.5, ink: P.mintInk };
  chPart(g, P.mint, [[4, -51], [3 + f * 0.5, -36, 1.4], [-1 + f, -22, 1], [6.4 + f, -23.6], [9 + f * 0.6, -36, 1], [9, -51]], M);
  chPart(g, P.mint, [[6, -51], [11 + f * 0.3, -40, 1.4], [11 + f * 0.8, -28, 1], [17 + f * 0.7, -30.6], [16 + f * 0.3, -42, 1.4], [10.4, -52, 1]], M);
  chPart(g, P.mint, [[2.6, -53.4], [11.6, -54.4, 1.4], [12.6, -48.6, 0.8], [3.6, -47.4, 1.4]], M);
}
// 넓은 소매 한 쪽: 어깨 → 손목. 민트 끝동과 흰 거들지
function chDaolSleeve(g, P, sx, sy, wx, wy, wide, o = {}) {
  const dx = wx - sx;
  const dy = wy - sy;
  const d = Math.hypot(dx, dy) || 1;
  const ax = dx / d;
  const ay = dy / d;
  const at = (t, k) => [sx + dx * t - ay * k, sy + dy * t + ax * k];
  const drop = o.drop ?? 1; // 소맷부리는 아래로 처진다
  const top = -wide * 0.42;
  const low = wide * drop;
  const mouth = [at(1, top), at(1.02, low)];
  chPart(g, P.top, [at(0, -6.4), [...mouth[0], 1.6], [...mouth[1], -1], [...at(0.5, wide * 0.72), 2], [...at(0.02, 7), 1.6]], {
    shade: P.topShade, light: P.topLight, sx: 2.6, sy: 3, lx: 1.6, ly: 2, line: 1.8, ink: P.topInk,
    inside: c => {
      const cuff = (t, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'butt'; c.beginPath(); c.moveTo(...at(t, top - 6)); c.lineTo(...at(t + 0.02, low + 8)); c.stroke(); };
      cuff(0.84, 11, P.mintShade); cuff(0.86, 9, P.mint); cuff(0.98, 4, P.cream);
      c.lineCap = 'round';
    },
  });
  chStroke(g, P.topInk, 1.6, [[...at(0.62, wide * 0.5)], [...at(0.16, 2), -1.4]], 0.4, 0);
  chStroke(g, P.topInk, 1.4, [[...at(0.5, wide * 0.16)], [...at(0.2, -2), -1]], 0.4, 0);
}
// 올림머리(머리 뒤쪽 위): 두 겹으로 튼 쪽과 가로지른 비녀
function chDaolBun(g, P, K) {
  const H = { shade: P.hairShade, light: P.hairLight, sx: 2.6, sy: 3, lx: 1.8, ly: 2.2, line: 1.8, ink: P.hairInk };
  penPart(g, CH_GOLD.base, p => { p.moveTo(-33, -30.4); p.lineTo(-31.6, -26.6); p.lineTo(5, -43.4); p.closePath(); }, { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 0.8, sy: 1, lx: 0.6, ly: 0.8, line: 1.5, ink: CH_GOLD.ink });
  penBlob(g, P.hair, -13, -35, 14.6, 12.6, -0.4, H);
  chStroke(g, P.hairShade, 2.6, [[-24, -32], [-12, -42, 4], [-3, -36, 3]], 0.1, 0.1);
  chStroke(g, P.hairInk, 1.7, [[-21, -28], [-13, -36, 3], [-6, -31, 2.4]], 0.1, 0.2);
  // 비녀 머리: 초승달과 늘어진 구슬
  const sw = K.late * 0.5;
  penPart(g, CH_GOLD.base, chMoon(-36, -29, 9.6, -2.5), { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1.4, sy: 1.6, lx: 1, ly: 1.3, line: 1.6, ink: CH_GOLD.ink });
  penLine(g, CH_GOLD.ink, 1.4, p => { p.moveTo(-34, -20); p.lineTo(-35 + sw, -11); });
  penBlob(g, P.mint, -35 + sw, -9.4, 3, 3.8, 0, { shade: P.mintShade, light: P.mintLight, sx: 0.9, sy: 1.1, lx: 0.8, ly: 0.9, line: 1.4, ink: P.mintInk });
}
function chDaolFrontHair(g, P, K) {
  const w = K.late * 0.24;
  // 정수리 덩어리
  chPart(g, P.hair, [[-23, 4], [-26.4, -10, 2], [-20, -25, 3], [-3, -34, 3.4], [13, -33, 2.4], [24.4, -24.6, 2.4], [28, -10, 2], [27, 0], [20, -14, -2], [2, -20, -2], [-12, -12, -2], [-16, 4, 1]], { shade: P.hairShade, light: P.hairLight, sx: 3, sy: 2, lx: 1.6, ly: 2, line: 1.8, ink: P.hairInk });
  for (const [x0, y0, x1, y1, q, b, o] of [
    [21, -18, 25 + w * 0.6, 35, 5.4, 5, { gleam: 0.2 }], // 먼 쪽 긴 옆머리
    [-15, -17, -20 + w * 0.7, 40, 7, -6, { gleam: 0.18 }], // 귀 앞 긴 옆머리
    [-15, -13, -9 + w * 0.6, 24, 4.4, -4, { gleam: 0.24 }],
    [17, -24, 24 + w * 0.2, 1.4, 7, 5, { gleam: 0.26 }], [-7, -26, -15 + w * 0.2, 1, 8.4, -6.4, { gleam: 0.26 }],
    [12, -28, 16.6 + w * 0.2, -2.6, 7, 3.6, { gleam: 0.24 }], [-0.6, -29, -5 + w * 0.2, -1.6, 7.6, -4.6, { gleam: 0.24 }], [7, -30, 6.4 + w * 0.2, -3.4, 7.2, -1.6, { gleam: 0.22 }],
  ]) chLock(g, P, x0, y0, x1, y1, q, b, { ink: 2, ...o });
}
// 쓰러짐: 치마를 펼치고 주저앉아 두 손을 모은다. 바늘은 옆에 눕는다
function chDaolDown(g, f) {
  const P = CH_DAOL;
  const K = chStride(f, false, 0, 0, 0);
  const M = { shade: P.topShade, light: P.topLight, sx: 3, sy: 3, lx: 1.8, ly: 2, line: 1.7, ink: P.topInk };
  penShadow(g, 21, 5, 0.42);
  return chStage(g, function* (g2) {
    g2.save(); g2.translate(26, -5); g2.rotate(1.52); chDaolNeedle(g2, P); g2.restore();
    g2.save(); g2.translate(-3, 27); chDaolBraid(g2, P, K); g2.restore();
    const hem = [[-42, -2], [-22, 1, 1], [0, -1, 1], [22, 1, 1], [40, -3, 1]];
    chPart(g2, P.skirt, [[-13, -36], [-30, -24, 3], [...hem[0], 3], ...hem.slice(1), [28, -24, 3], [12, -36, 3]], {
      shade: P.skirtShade, light: P.skirtLight, sx: 5, sy: 3, lx: 2, ly: 2, line: 1.8, ink: P.skirtInk,
      inside: c => { for (const [col, w] of [[P.mintShade, 13], [P.mint, 10]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); chPoly(c, hem, false); c.stroke(); } c.fillStyle = P.skirtShade; for (let i = -7; i <= 7; i++) { c.beginPath(); c.moveTo(i * 5.4 - 2, -1); c.lineTo(i * 5.4, -4.8); c.lineTo(i * 5.4 + 2, -1); c.closePath(); c.fill(); } },
    });
    for (const [a, b, c2, d] of [[[-13, -37], [-34, -15, 4], [-15, -10, 1], [-5, -34, 2]], [[8, -34], [17, -10, 2], [33, -16, 1], [13, -37, 4]]]) chPart(g2, P.top, [a, b, c2, d], { ...M, inside: c => { c.strokeStyle = P.mint; c.lineWidth = 4.4; c.beginPath(); chPoly(c, [a, b, c2, d].slice(1, 3), false); c.stroke(); } });
    g2.save(); g2.translate(1, 25); chDaolTop(g2, P, K, false); g2.restore();
    chFist(g2, 3, -13, 5.2, CH_HAND, 0.2);
    chDaolSleeve(g2, P, 15, -34, 9, -17, 9, { drop: 0.9 });
    chDaolSleeve(g2, P, -15, -34, -4, -16, 10, { drop: 0.9 });
    g2.save();
    g2.translate(9, -65);
    g2.rotate(0.24);
    g2.scale(0.95, 0.95);
    chDaolBun(g2, P, K);
    penPart(g2, P.hairShade, p => { p.ellipse(-2, 0, 24, 26, 0, 0, TAU); p.closePath(); }, { line: 1.8, ink: P.hairInk });
    chFace(g2, P, { mood: 'sad', blink: true, soft: true });
    chDaolFrontHair(g2, P, K);
    g2.restore();
  }, CH_MOON);
}
export function heroDrawDaol(g, f, moving, pose, guard, look = '') {
  if (pose === 'down') return chDaolDown(g, f);
  const L = chLook(look);
  const P = CH_DAOL;
  const K = chStride(f, moving, 12, 7, 4);
  const r = K.run;
  if (pose !== 'bust') penShadow(g, 14, 4.2, 0.42);
  const D = chDim(P);
  const shoe = { base: P.mint, light: P.mintLight, shade: P.mintShade, ink: P.mintInk };
  const headAt = (g2, fn) => { g2.save(); g2.translate(3 + r * 3, -90.6); g2.rotate(r * -0.04 + Math.sin(K.ph) * 0.02); g2.scale(0.95, 0.95); fn(); g2.restore(); };
  const lift = g2 => { g2.save(); g2.rotate(r * 0.08); g2.translate(0, -K.bob - CH_WAIST); };
  // 빛실: 바늘귀에서 몸 뒤를 돌아 손끝으로
  const thread = p => { p.moveTo(29.6, -15); p.bezierCurveTo(48, 0 + K.flap, 14, 6 - K.flap, -10, 0 + K.flap); p.bezierCurveTo(-46 - r * 8, -8, -54 - r * 10, -30 + K.flap, -25, -33); };
  const paint = function* (g2) {
    lift(g2);
    if (L.halo) chHalo(g2, 1 + r * 3, -94);
    chDaolSpool(g2, P, K);
    chDaolTail(g2, P, K);
    chDaolBraid(g2, P, K);
    yield;
    if (pose !== 'bust') {
      penLine(g2, L.el ? `${L.el.glow}99` : 'rgba(96,240,210,0.5)', L.el ? 6 : 5.2, thread);
      penLine(g2, L.el ? L.el.core : '#e6fff8', 2, thread);
    }
    headAt(g2, () => {
      chDaolBun(g2, P, K);
      penPart(g2, P.hairShade, p => { p.ellipse(-2, 0, 24, 26, 0, 0, TAU); p.closePath(); }, { line: 1.8, ink: P.hairInk });
    });
    g2.restore();
    if (pose !== 'bust') {
      chLeg(g2, 6 + r * 3, -33 - K.bob, K.foot(Math.PI), D, { x: 8, wide: 10.4, boot: 0.86, shoe: { base: P.mintShade, light: P.mint, shade: '#1f7f78', ink: P.mintInk } });
      chLeg(g2, -5 + r * 3, -33 - K.bob, K.foot(0), P, { x: -6, wide: 10.4, boot: 0.86, shoe });
    }
    yield;
    lift(g2);
    chDaolSkirt(g2, P, K);
    chDaolTop(g2, P, K, guard);
    yield;
    if (pose !== 'bust') {
      const hx = 32;
      const hy = -44 + Math.sin(K.ph) * (r ? 2 : 0.8);
      g2.save();
      g2.translate(hx, hy);
      g2.rotate(0.1 + r * 0.12 + Math.sin(K.ph) * (moving ? 0.05 : 0.012));
      chDaolNeedle(g2, P, L.el);
      g2.restore();
      chDaolSleeve(g2, P, 14, -58, 27, hy, 11, { drop: 1.1 });
      chFist(g2, hx - 1, hy, 5.4, CH_HAND, -0.1);
      // 몸 앞쪽 팔: 서면 실을 고르고, 뛰면 흔든다
      const s = Math.sin(K.ph + Math.PI) * r;
      const wx = r ? -27 + s * 13 : -27;
      const wy = r ? -40 - Math.abs(s) * 3 : -38;
      chFist(g2, wx + (r ? 1.6 : 2.6), wy + 3, 5.2, CH_HAND, 0.9);
      chDaolSleeve(g2, P, -15, -59, wx, wy, 11.6, { drop: 1.05 });
    }
    if (guard) chMuffler(g2, K, { base: '#e8503e', light: '#ffa88c', shade: '#9a2230', ink: '#521020' });
    yield;
    headAt(g2, () => {
      chFace(g2, P, { blink: !moving && Math.abs(f - 5) < 0.01, run: r, soft: true });
      chDaolFrontHair(g2, P, K);
      if (L.star > 0) chStar(g2, 18, -26, L.starEvo ? 15 : 9.6 + L.star * 0.8, L.starEvo, -Math.PI / 2 + 0.3);
    });
    g2.restore();
  };
  return chStage(g, paint, chLight(CH_MOON, L.el));
}

// ───────────── 도담: 끝이 숯불처럼 달아오른 땋은 수염 · 무쇠 팔뚝 · 등에 진 화덕 · 양 끝이 벌건 쇠망치 ─────────────
const CH_DODAM = Object.freeze({
  hair: '#63382c', hairLight: '#c07c50', hairShade: '#38190f', hairInk: '#210d0c',
  skin: '#f4b98c', skinLight: '#ffe0ba', skinShade: '#cf8259', skinInk: '#6e3322',
  shirt: '#4d76a6', shirtLight: '#a8d0f0', shirtShade: '#2c4670', shirtInk: '#14213e',
  apron: '#c2603a', apronLight: '#f8a878', apronShade: '#84351f', apronInk: '#3e140c', guard: '#7d5236', guardLight: '#c48f62', guardShade: '#4c2e1e', guardInk: '#23120b',
  iron: '#8492b8', ironLight: '#e8f0ff', ironShade: '#48527a', ironInk: '#1b2142',
  band: '#e8503e', bandLight: '#ffa88c', bandShade: '#9a2230', bandInk: '#521020',
  cloth: '#454668', clothLight: '#8486b0', clothShade: '#282a44', clothInk: '#131426',
  boot: '#8a5434', bootLight: '#d0905c', bootShade: '#54301e', bootInk: '#2a140c', cuff: '#6c4a86', cuffShade: '#442c5a', cuffInk: '#22122e', sole: '#2e1c16',
  iris: '#ffc04e', irisDeep: '#8a3c10',
});
const CH_IRON = Object.freeze({ base: CH_DODAM.iron, light: CH_DODAM.ironLight, shade: CH_DODAM.ironShade, ink: CH_DODAM.ironInk });
const chIron = (sx, sy, lx = 1.2, ly = 1.6, line = 1.7) => ({ shade: CH_IRON.shade, light: CH_IRON.light, sx, sy, lx, ly, line, ink: CH_IRON.ink });
const chBrass = (sx = 1.4, sy = 1.6, line = 1.5) => ({ shade: CH_GOLD.shade, light: CH_GOLD.light, sx, sy, lx: 1, ly: 1.2, line, ink: CH_GOLD.ink });
const chFlame = (x, y, w, h) => p => { p.moveTo(x, y - h); p.bezierCurveTo(x + w * 0.2, y - h * 0.72, x + w * 0.62, y - h * 0.5, x + w * 0.5, y - h * 0.2); p.bezierCurveTo(x + w * 0.44, y + h * 0.06, x - w * 0.44, y + h * 0.06, x - w * 0.5, y - h * 0.2); p.bezierCurveTo(x - w * 0.54, y - h * 0.44, x - w * 0.2, y - h * 0.5, x - w * 0.18, y - h * 0.66); p.bezierCurveTo(x - w * 0.06, y - h * 0.6, x + w * 0.02, y - h * 0.8, x, y - h); p.closePath(); };

// 쇠망치 머리(원점 = 가운데, 자루는 아래로). 양 끝 때리는 면이 벌겋게 달았다
export function heroHammerHead(g, s, hot = 0.5, el = null) {
  g.save();
  g.scale(s, s);
  penPart(g, CH_IRON.base, p => { p.rect(-20, -14.4, 40, 28.8); }, chIron(2, 7, 1.4, 3));
  for (const q of [-1, 1]) {
    penPart(g, CH_IRON.base, p => { p.moveTo(q * 15, -17); p.lineTo(q * 23, -18.4); p.lineTo(q * 28, -13); p.lineTo(q * 28, 13); p.lineTo(q * 23, 18.4); p.lineTo(q * 15, 17); p.closePath(); }, {
      ...chIron(q > 0 ? 3 : 1, 7, q > 0 ? 1.2 : 2, 3),
      inside: c => { const grad = c.createLinearGradient(q * 18, 0, q * 28, 0); grad.addColorStop(0, `${el ? el.glow : '#ff7a26'}00`); grad.addColorStop(0.6, el ? el.mid : '#ff8a2ecc'); grad.addColorStop(1, el ? el.core : '#ffe08a'); c.fillStyle = grad; c.fillRect(-30, -20, 60, 40); },
    });
    for (const y of [-11, 11]) penBlob(g, CH_GOLD.base, q * 18.6, y, 1.8, 1.8, 0, { line: 1.1, ink: CH_GOLD.ink });
  }
  // 가운데 놋쇠 띠와 불꽃 문장
  penPart(g, CH_GOLD.base, p => { p.moveTo(-9, -18.6); p.lineTo(9, -18.6); p.lineTo(7.6, 0); p.lineTo(9, 18.6); p.lineTo(-9, 18.6); p.lineTo(-7.6, 0); p.closePath(); }, chBrass(2.4, 3, 1.7));
  penFill(g, el ? el.edge : '#7a2c12', chFlame(0, 10.4, 11.4, 20));
  penFill(g, el ? el.mid : '#ff8a2e', chFlame(0, 9.4, 9, 16.4));
  penFill(g, el ? el.core : '#ffe694', chFlame(0.4, 8.4, 5, 9));
  if (hot > 0) for (const q of [-1, 1]) chGlow(g, q * 28, 0, el ? 24 : 20, el ? el.glow : '#ff8a2e', el ? hot + 0.35 : hot);
  g.restore();
}
// 손에 든 망치(원점 = 쥔 손, 머리는 위). long = 자루 길이
function chHammer(g, long, s, hot, el = null) {
  penPart(g, CH_WOOD.base, p => { p.moveTo(-3.6, 20); p.lineTo(-3, -long); p.lineTo(3, -long); p.lineTo(3.6, 20); p.closePath(); }, { shade: CH_WOOD.shade, light: CH_WOOD.light, sx: 2, sy: 0, lx: 1.4, ly: 0, line: 1.7, ink: CH_WOOD.ink });
  penPart(g, CH_DODAM.band, p => { p.rect(-4.2, -12, 8.4, 24); }, { shade: CH_DODAM.bandShade, light: CH_DODAM.bandLight, sx: 2, sy: 0, lx: 1.4, ly: 0, line: 1.5, ink: CH_DODAM.bandInk });
  penLine(g, CH_DODAM.bandInk, 1.2, p => { for (const y of [-8, -3, 2, 7]) { p.moveTo(-4.2, y + 1.8); p.lineTo(4.2, y - 1.8); } });
  penBlob(g, CH_GOLD.base, 0, 20, 5, 4.4, 0, chBrass());
  g.save();
  g.translate(0, -long);
  heroHammerHead(g, s, hot, el);
  g.restore();
}
// 판에서 망치를 쥔 자리(발밑 기준, 월드 단위. rosterFx와 소개 그림이 이 점을 축으로 망치를 돌린다)
export const HERO_GRIP = Object.freeze({ x: 3, y: -17.4 });
// 휘두르는 망치: 자루를 쥔 두 손까지 한 그림(어느 각도로 돌려도 손이 자루에 붙어 있다). 원점 = 두 손 사이
export function heroDrawHammer(g, look = '') {
  const { el } = chLook(look);
  chStage(g, function* (c) {
    chHammer(c, 66, 1, 0.5, el);
    for (const y of [9, -6]) chFist(c, 0, y, 8, CH_GLOVE);
  }, CH_FORGE);
}
// 등에 진 화덕: 무쇠 통 · 벌건 아궁이 · 굴뚝에서 오르는 불티
function chDodamForge(g, P, K, fire = 1, el = null) {
  const jog = Math.sin(K.ph * 2) * K.run * 0.8;
  g.save();
  g.translate(-34 - K.run * 2, -50 + jog);
  g.rotate(-0.08 - K.run * 0.05);
  // 굴뚝
  penPart(g, CH_IRON.base, p => { p.rect(-11.4, -52, 10.6, 28); }, chIron(3.4, 0, 1.8, 0));
  penPart(g, CH_IRON.base, p => { p.roundRect(-14, -57, 15.8, 7, 2); }, chIron(3, 2, 1.4, 1.4));
  penFill(g, el ? el.mid : '#ff9a3a', p => { p.ellipse(-6.2, -56.4, 5.4, 1.5, 0, 0, TAU); });
  // 통
  penPart(g, CH_IRON.base, p => { p.moveTo(-18, -22); p.quadraticCurveTo(-17, -30, -6, -30); p.lineTo(14, -30); p.lineTo(16, 24); p.lineTo(-12, 24); p.quadraticCurveTo(-19, 22, -19, 12); p.closePath(); }, chIron(4, 4, 2, 2.6, 1.8));
  // 아궁이: 안에서 타는 불과 쇠창살
  penPart(g, el ? el.mid : '#ffb02e', p => { p.moveTo(-14.4, 13); p.lineTo(-14.4, -6); p.quadraticCurveTo(-13.4, -16, -4.6, -16); p.quadraticCurveTo(4, -16, 5, -6); p.lineTo(5, 13); p.closePath(); }, {
    line: 2.2, ink: CH_IRON.ink,
    inside: c => { const grad = c.createLinearGradient(0, 14, 0, -16); grad.addColorStop(0, el ? el.core : '#fff6c4'); grad.addColorStop(0.4, el ? el.mid : '#ffbe3c'); grad.addColorStop(1, el ? el.edge : '#e8501c'); c.fillStyle = grad; c.fillRect(-20, -20, 30, 36); },
  });
  penLine(g, CH_IRON.ink, 2.4, p => { for (const x of [-9.6, -4.7, 0.2]) { p.moveTo(x, -15); p.lineTo(x, 13); } p.moveTo(-14, 1); p.lineTo(5, 1); });
  chGlow(g, -5, -1, el ? 34 : 30, el ? el.glow : '#ff8a2e', (0.6 + Math.sin(K.ph * 3) * 0.06) * fire);
  for (const [x, y] of [[-14, -23], [10, -24], [-13, 19], [10, 19]]) penBlob(g, CH_GOLD.base, x, y, 1.8, 1.8, 0, { line: 1.1, ink: CH_GOLD.ink });
  // 굴뚝 위로 오르는 불티(여덟 장을 돌면 처음으로 이어진다)
  if (fire >= 1) for (const [i, x] of [[0, -9], [1, -3], [2, -6]]) {
    const t = ((K.ph / TAU) + i / 3) % 1;
    penOnly(() => { g.globalAlpha = 1 - t; g.fillStyle = el ? (i === 1 ? el.core : el.mid) : i === 1 ? '#ffe08a' : '#ff9a3a'; g.beginPath(); g.arc(x - 6.2 - t * (6 + K.run * 16) + Math.sin(t * 7 + i) * 2, -60 - t * 22 * (1 - K.run * 0.5), 2.3 * (1 - t * 0.6), 0, TAU); g.fill(); g.globalAlpha = 1; });
  }
  g.restore();
}
// 몸통: 단단한 어깨와 가죽 앞치마, 쇠징 박은 가슴판
function chDodamBody(g, P, K, armor) {
  const w = K.flap * 0.4;
  chPart(g, P.shirt, [[-19, -68], [-29, -54, 3], [-24, -28, 2.4], [23, -28], [28, -54, 2.4], [20, -68, 3]], { shade: P.shirtShade, light: P.shirtLight, sx: 5, sy: 4, lx: 2.2, ly: 2.6, line: 1.8, ink: P.shirtInk });
  // 앞치마
  const hem = [[-21 - K.run * 3, -13 + w], [-9, -8.6 + w, 1.4], [6, -8.6 + w * 0.6, 1], [21 - K.run * 2, -14 + w * 0.4, 1.6]];
  chPart(g, P.apron, [[-13, -58], [-14, -44, -1], [-21, -33, 1], ...hem, [22, -33, 1], [17, -44, 1], [17, -58, -1]], {
    shade: P.apronShade, light: P.apronLight, sx: 4, sy: 4, lx: 1.8, ly: 2, line: 1.8, ink: P.apronInk,
    inside: c => {
      c.strokeStyle = P.apronShade; c.lineWidth = 5; c.beginPath(); chPoly(c, hem, false); c.stroke();
      c.strokeStyle = P.apronLight; c.lineWidth = 1.3; c.setLineDash([3.4, 2.6]); c.beginPath(); chPoly(c, hem.map(([x, y, b]) => [x * 0.94, y - 4.6, b]), false); c.stroke(); c.setLineDash([]);
      // 불똥에 그을린 자리
      c.fillStyle = 'rgba(58,24,12,0.5)';
      for (const [x, y, q] of [[-12, -20, 2.4], [15, -23, 1.8], [-7, -17, 1.3]]) { c.beginPath(); c.ellipse(x, y, q, q * 0.8, 0, 0, TAU); c.fill(); }
    },
  });
  // 주머니에 꽂은 집게
  penLimb(g, CH_IRON.base, 2.6, p => { p.moveTo(9, -22); p.quadraticCurveTo(6.6, -31, 8.4, -36); p.moveTo(13, -22); p.quadraticCurveTo(15.6, -31, 13.8, -36); }, { inner: 1.3, ink: CH_IRON.ink, light: CH_IRON.light });
  penPart(g, P.guard, p => { p.roundRect(3.6, -27, 14.6, 11.6, 2.4); }, { shade: P.guardShade, light: P.guardLight, sx: 1.6, sy: 2.4, lx: 1, ly: 1.4, line: 1.5, ink: P.apronInk });
  // 가슴판
  if (armor) {
    const stone = { shade: '#5d6480', light: '#f0f3ff', sx: 3, sy: 3, lx: 1.4, ly: 1.8, line: 1.8, ink: '#262b44' };
    penPart(g, '#a4abc4', p => { p.moveTo(-17, -40); p.lineTo(-17, -62); for (let i = 0; i < 4; i++) { const x = -17 + i * 9.4; p.lineTo(x, -66); p.lineTo(x + 5.4, -66); p.lineTo(x + 5.4, -61); p.lineTo(x + 9.4, -61); } p.lineTo(20.6, -40); p.quadraticCurveTo(2, -31, -17, -40); p.closePath(); }, stone);
    penLine(g, '#5d6480', 1.5, p => { p.moveTo(-17, -52); p.lineTo(20, -52); p.moveTo(-8, -61); p.lineTo(-8, -52); p.moveTo(12, -61); p.lineTo(12, -52); p.moveTo(-12, -52); p.lineTo(-12, -39); p.moveTo(16, -52); p.lineTo(16, -39); });
    penPart(g, '#ff8a2e', chFlame(2, -38, 14, 23), { light: '#ffe694', lx: 1.6, ly: 5, line: 1.7, ink: '#7a2c12' });
    chGlow(g, 2, -46, 20, '#ff9a3a', 0.4);
  }
  // 허리띠
  penPart(g, '#5a3220', p => { p.moveTo(-24.6, -37); p.quadraticCurveTo(0, -31, 24, -37); p.lineTo(23.6, -29.6); p.quadraticCurveTo(0, -23.6, -23.8, -29.6); p.closePath(); }, { shade: '#341a10', light: '#a86e46', sx: 2, sy: 2.4, lx: 0.8, ly: 1.4, line: 1.7, ink: '#200e08' });
  penPart(g, CH_GOLD.base, p => { p.roundRect(-6.6, -38.6, 14, 12, 2.6); }, chBrass(2, 2.2, 1.7));
  penPart(g, '#5a3220', chFlame(0.4, -28.8, 5.6, 8.6), { line: 0 });
}
// 굵은 팔 하나: 어깨 → 팔꿈치 → 손목. 맨 윗팔에 쇠고리, 팔뚝에 징 박은 가죽 보호대
const CH_GLOVE = Object.freeze({ base: '#d79a5a', light: '#ffdca4', shade: '#8f5a2c', ink: '#3a1c0e' });
function chDodamArm(g, P, sx, sy, ex, ey, wx, wy, dim, turn) {
  const skin = dim ? P.skinShade : P.skin;
  const o = { inner: 1.8, ink: P.skinInk, light: dim ? P.skin : P.skinLight };
  penLimb(g, skin, 13, p => { p.moveTo(sx, sy); p.quadraticCurveTo((sx + ex) / 2 - (dim ? -2 : 4), (sy + ey) / 2, ex, ey); }, o);
  const dx = wx - ex;
  const dy = wy - ey;
  const d = Math.hypot(dx, dy) || 1;
  const ax = dx / d;
  const ay = dy / d;
  const at = (t, k) => [ex + dx * t - ay * k, ey + dy * t + ax * k];
  // 팔뚝: 손목보다 굵다
  chPart(g, P.guard, [at(-0.16, -7), [...at(0.36, -9.4), 1], [...at(1, -6), 1], [...at(1, 6), 1], [...at(0.36, 9.4), 1], [...at(-0.16, 7), 1]], { shade: P.guardShade, light: P.guardLight, sx: 2.4, sy: 3, lx: 1.6, ly: 1.8, line: 1.8, ink: P.guardInk });
  for (const t of [0.12, 0.72]) penLimb(g, CH_IRON.base, 3.4, p => { p.moveTo(...at(t, -8.4)); p.lineTo(...at(t, 8.4)); }, { inner: 1.4, ink: CH_IRON.ink, light: CH_IRON.light, cap: 'butt' });
  chFist(g, wx + ax * 5, wy + ay * 5, 7.8, CH_GLOVE, turn);
}
// 어깨: 걷어붙인 소매, 갑옷이면 성벽 모양 돌 어깨
function chDodamShoulder(g, P, x, y, s, armor) {
  if (!armor) {
    const o = { shade: P.shirtShade, light: P.shirtLight, sx: 2.6, sy: 3, lx: 1.6, ly: 2, line: 1.8, ink: P.shirtInk };
    chSoft(g, P.shirt, [[x - s * 10, y - 6], [x + s * 1, y - 10], [x + s * 11, y - 3], [x + s * 13, y + 8, 1], [x - s * 4, y + 11, 1]], o);
    chPart(g, P.shirtLight, [[x + s * 14.4, y + 5], [x + s * 14, y + 10.4, s], [x - s * 5.6, y + 14, s * 2], [x - s * 5, y + 8]], { shade: P.shirt, sx: 1, sy: 2, line: 1.6, ink: P.shirtInk });
    chStroke(g, P.shirtInk, 1.6, [[x + s * 7, y + 6], [x + s * 4, y - 3, s * 1.4]], 0.4, 0);
    return;
  }
  penPart(g, '#a4abc4', p => { p.moveTo(x - 14, y + 8); p.lineTo(x - 13, y - 7); for (let i = 0; i < 3; i++) { const q = x - 13 + i * 9.4; p.lineTo(q, y - 13); p.lineTo(q + 6, y - 13); p.lineTo(q + 6, y - 8); p.lineTo(q + 9.4, y - 8); } p.lineTo(x + 13, y + 8); p.quadraticCurveTo(x, y + 13, x - 14, y + 8); p.closePath(); }, { shade: '#5d6480', light: '#f0f3ff', sx: 3, sy: 3, lx: 1.4, ly: 1.8, line: 1.8, ink: '#262b44' });
  penPart(g, '#ff8a2e', chFlame(x, y - 9, 11, 19), { light: '#ffe694', lx: 1.4, ly: 4, line: 1.6, ink: '#7a2c12' });
  chGlow(g, x, y - 16, 17, '#ff9a3a', 0.45);
}
function chDodamHead(g, P, K, o) {
  const { blink = false, mood = 'brave', run = 0 } = o;
  const b = K.late * 0.3;
  const B = { shade: P.bandShade, light: P.bandLight, sx: 1, sy: 2.6, lx: 0.8, ly: 1.6, line: 1.7, ink: P.bandInk };
  // 머리띠 꼬리
  for (const [y, k, long] of [[-6, 0, 30], [-9, 1, 36]]) chPart(g, k ? P.band : P.bandShade, [[-19, y - 5], [-30, y - 8 + b, 2], [-long - run * 12, y + 6 - run * 10 + b * 2, 2], [-long + 5 - run * 11, y + 7 - run * 9 + b * 2], [-long + 6 - run * 10, y + 13 - run * 9 + b * 2], [-28, y + 2 + b, -2], [-18, y + 5, -1]], B);
  // 상투와 뒷머리
  const H = { shade: P.hairShade, light: P.hairLight, sx: 2, sy: 2.4, lx: 1.4, ly: 1.8, line: 1.8, ink: P.hairInk };
  for (const [x1, y1, q, w] of [[-31, -33, 8, 6], [-26, -45, 7, 6.4], [-13, -50, 5, 6.4], [-1, -46, -3, 5.4]]) chLock(g, P, -5, -27, x1 + b - run * 5, y1 + b * 0.6 + run * 4, w, q, { gleam: 0.5, ink: 2 });
  penPart(g, P.band, p => { p.roundRect(-13, -31.6, 16, 6.4, 2.6); }, B);
  chPart(g, P.hair, [[-24, 8], [-28, -8, 3], [-19, -24, 4], [2, -30, 3.4], [20, -24, 3], [27, -10, 2], [26, 6, 1], [-6, 12]], H);
  for (const [x0, y0, x1, y1, q] of [[-6, -29, -20, -14, -3], [0, -29.6, 2, -20, 0], [5, -29, 18, -17, 3]]) chStroke(g, P.hairLight, 2.4, [[x0, y0], [x1, y1, q]], 0, 0);
  // 귀와 귀고리
  penPart(g, P.skin, p => { p.ellipse(-18.6, 2, 5.6, 7, -0.2, 0, TAU); p.closePath(); }, { shade: P.skinShade, sx: 1, sy: 2, line: 1.7, ink: P.skinInk });
  penLimb(g, CH_GOLD.base, 1.8, p => { p.arc(-19.4, 11, 3.2, 0, TAU); }, { inner: 1.1, ink: CH_GOLD.ink });
  chSoft(g, P.skin, [[-17, -10], [-17, 4], [-12, 16], [2, 21], [16, 18], [23, 8], [24.4, -2], [22, -12], [12, -20], [-8, -20]], {
    light: P.skinLight, lx: 1.4, ly: 1, line: 1.8, ink: P.skinInk,
    inside: c => { c.fillStyle = P.skinShade; c.beginPath(); c.moveTo(-24, -24); c.lineTo(30, -24); c.lineTo(28, -8); c.quadraticCurveTo(4, -13, -20, -5); c.closePath(); c.fill(); },
  });
  // 수염: 두툼한 덩어리에서 세 갈래로 땋아 내린다. 끝은 숯불처럼 달았다
  chPart(g, P.hair, [[-19.6, -6], [-25, 10, 3], [-24, 26 + b, 2], [-17, 38 + b, 1.6], [-11, 31 + b, -1], [-5, 47 + b, 2], [2.6, 50 + b, 1], [9, 45 + b, 1], [12.6, 31 + b, 1], [20, 36 + b, -1], [26, 24 + b, 2], [28, 8, 2], [25.6, -6, 2], [22.6, 5, -2], [9, 9, -2], [-9, 9, 2], [-16.4, 3, -1.6]], {
    ...H, sx: 3, sy: 4, lx: 1.8, ly: 2.4,
    inside: c => { const grad = c.createLinearGradient(0, 20 + b, 0, 49 + b); grad.addColorStop(0, '#ff6a1e00'); grad.addColorStop(0.4, '#ff6a1ecc'); grad.addColorStop(0.72, '#ff9a34'); grad.addColorStop(1, '#ffe48c'); c.fillStyle = grad; c.fillRect(-34, 14, 70, 44); },
  });
  chGlow(g, 3, 42 + b, 20, '#ff8a2e', 0.5);
  for (const [x0, y0, x1, y1, q, w] of [[-13, 14, -17, 33, 3, 2.4], [-6, 16, -3.6, 42, 3, 2.4], [5, 17, 6.6, 42, -2, 2.4], [14, 15, 19.6, 32, -3, 2.4], [-20, 6, -21.4, 24, 2, 2]]) chStroke(g, P.hairInk, w, [[x0, y0], [x1, y1 + b, q]], 0.1, 0);
  for (const [x0, y0, x1, y1, q] of [[-9.6, 15, -11, 27, 2], [0, 17, 1, 30, 1], [10, 16, 13, 27, -2]]) chStroke(g, P.hairLight, 2.6, [[x0, y0], [x1, y1 + b, q]], 0, 0);
  penPart(g, CH_GOLD.base, p => { p.roundRect(-6, 33 + b, 16.4, 6, 2.4); }, chBrass(2, 1.6, 1.6));
  // 입: 콧수염 밑으로 드러난 이
  penOnly(() => {
    if (mood === 'sad') return;
    g.fillStyle = '#6e1f2a'; g.beginPath(); g.moveTo(0.6, 15); g.quadraticCurveTo(9.6, 17, 19, 14); g.quadraticCurveTo(17, 23, 9.4, 23); g.quadraticCurveTo(2, 22.4, 0.6, 15); g.fill();
    g.fillStyle = '#fffaf0'; g.beginPath(); g.moveTo(1.6, 15.2); g.quadraticCurveTo(9.6, 17, 18, 14.4); g.lineTo(17.2, 17.8); g.quadraticCurveTo(9.6, 20.4, 2.6, 18.6); g.fill();
  });
  // 콧수염: 양 끝이 말려 올라간다
  for (const [x1, y1, x2, y2, q] of [[-8, 16, -15.4, 8.6, 1], [22, 14.4, 28.4, 6.4, -1]]) chPart(g, P.hair, [[9.4, 7.4], [x1 + q * 6, 7 + (q > 0 ? 1 : 0.4), -q * 1.4], [x2, y2, q * 3], [x1, y1 + 2.4, -q * 4], [9.4, 14.4, -q * 3.4]], { ...H, sx: 1.6, sy: 2.4, lx: 1, ly: 1.4 });
  // 눈 · 눈썹 · 코
  const E = { iris: P.iris, deep: P.irisDeep, look: 0.7, droop: 0.12 };
  if (blink) { chShut(g, -3, 0.6, 4.8, -1); chShut(g, 15.4, 0.4, 4, -1); }
  else { chEye(g, -3, -0.8, 4.8, 5.8, E); chEye(g, 15.4, -1, 4, 5.4, { ...E, side: -1 }); }
  penBlob(g, P.skin, 9, 5.6, 5.8, 4.6, 0, { shade: '#e8815c', light: P.skinLight, sx: 1.6, sy: 2, lx: 1.2, ly: 1.4, line: 1.6, ink: P.skinInk });
  if (mood === 'sad') { chStroke(g, P.hairInk, 6, [[-10, -7], [3, -10.6, 1.4]], 0.4, 0.3); chStroke(g, P.hairInk, 5.4, [[11, -10.8], [22, -7.4, 1.4]], 0.3, 0.4); }
  else { chStroke(g, P.hairInk, 7, [[-11.6, -11], [4, -6.6, 1.8]], 0.35, 0.6); chStroke(g, P.hairInk, 6.4, [[10.6, -6.8], [23, -11.4, 1.8]], 0.6, 0.35); chStroke(g, P.hair, 3, [[-10, -10.4], [2.4, -7.2, 1.6]], 0.2, 0.4); chStroke(g, P.hair, 2.8, [[12, -7.4], [21.6, -10.8, 1.6]], 0.4, 0.2); }
  // 머리띠와 물안경
  chPart(g, P.band, [[-22, -7], [-23.4, -17, 1], [2, -23.6, 3.4], [26, -17, 3.4], [26, -8, 1], [2, -14, -3]], B);
  for (const [x, y, q] of [[-6, -18.6, 8.4], [12.6, -19.2, 7.8]]) {
    penBlob(g, CH_GOLD.base, x, y, q, q * 0.92, 0, chBrass(1.8, 2, 1.7));
    penBlob(g, '#2f7fa8', x, y, q * 0.64, q * 0.58, 0, { shade: '#164a72', light: '#bff2ff', sx: 1.4, sy: 1.6, lx: 1, ly: 1.2, line: 1.5, ink: CH_GOLD.ink });
    penFill(g, '#ffffff', p => { p.ellipse(x - q * 0.24, y - q * 0.24, q * 0.2, q * 0.13, -0.6, 0, TAU); });
  }
  penPart(g, CH_GOLD.shade, p => { p.rect(1.6, -20.6, 4, 3.4); }, { line: 1.3, ink: CH_GOLD.ink });
}
// 화덕 불빛은 등 쪽(왼쪽)에서, 달군 망치 빛은 오른쪽 위에서
const CH_FORGE = Object.freeze({
  id: 'forge',
  wash: [{ x: 66, y: 20, r: 96, color: '#5a62c8', mode: 'multiply', alpha: 0.24 }, { x: -46, y: -48, r: 70, color: '#ff9a3a', mode: 'soft-light', alpha: 0.6 }, { x: 60, y: -96, r: 66, color: '#ffb860', mode: 'soft-light', alpha: 0.5 }],
  rim: { x: -50, y: -56, r: 66, color: '#ffb25a', dx: -1, dy: -0.2, alpha: 0.75 },
});
// 쓰러짐: 망치를 거꾸로 짚고 버틴다. 화덕 불도 사그라든다
function chDodamDown(g, f) {
  const P = CH_DODAM;
  const K = chStride(f, false, 0, 0, 0);
  penShadow(g, 23, 5.4, 0.44);
  return chStage(g, function* (g2) {
    g2.save(); g2.translate(0, 25); chDodamForge(g2, P, K, 0.35 + (Math.floor(f) % 2) * 0.15); g2.restore();
    for (const [x, C] of [[14, chDim(P)], [-9, P]]) { g2.save(); g2.translate(x, -13.4); chBoot(g2, C, 1.14, { steel: true }); g2.restore(); }
    g2.save(); g2.translate(41, -62); g2.rotate(Math.PI + 0.05); chHammer(g2, 46, 0.86, 0.15); g2.restore();
    chDodamArm(g2, P, 21, -44, 29, -36, 34, -48, true, -0.2);
    chDodamShoulder(g2, P, 21, -46, 1, false);
    g2.save(); g2.translate(0, 13); chDodamBody(g2, P, K, false); g2.restore();
    g2.save();
    g2.translate(9, -67);
    g2.rotate(0.22);
    g2.scale(0.95, 0.95);
    chDodamHead(g2, P, K, { mood: 'sad', blink: true });
    g2.restore();
    chDodamArm(g2, P, -23, -44, -26, -27, -4, -20, false, 0.2);
    chDodamShoulder(g2, P, -24, -46, -1, false);
  }, CH_FORGE);
}
export function heroDrawDodam(g, f, moving, pose, swinging, look = '', guard = false) {
  if (pose === 'crouch' || pose === 'down') return chDodamDown(g, f);
  const P = CH_DODAM;
  const armor = look.includes('A');
  const { el } = chLook(look);
  const K = chStride(f, moving, 13, 8, 4.4);
  const r = K.run;
  if (pose !== 'bust') penShadow(g, 18, 5, 0.44);
  const D = chDim(P);
  const lift = g2 => { g2.save(); g2.rotate(r * 0.09); g2.translate(0, -K.bob - 1); };
  const paint = function* (g2) {
    lift(g2);
    chDodamForge(g2, P, K, 1, el);
    g2.restore();
    if (pose !== 'bust') {
      chLeg(g2, 9 + r * 2, -30 - K.bob, K.foot(Math.PI), D, { x: 11.4, wide: 16, len: 11, boot: 1.14, ankle: 13, steel: true });
      chLeg(g2, -9 + r * 2, -30 - K.bob, K.foot(0), P, { x: -10, wide: 16, len: 11, boot: 1.14, ankle: 13, steel: true });
    }
    yield;
    lift(g2);
    const s = Math.sin(K.ph + Math.PI) * r;
    if (swinging) {
      // 두 손을 배 앞에 모은다. 망치와 쥔 손은 rosterFx가 HERO_GRIP에서 돌려 그린다
      chDodamArm(g2, P, 20, -60, 28, -50, 15, -45, true, -0.4);
    } else if (pose !== 'bust') {
      const hy = -44 + Math.sin(K.ph) * (r ? 1.8 : 0.7);
      g2.save();
      g2.translate(35, hy);
      g2.rotate(0.34 + r * 0.12 + Math.sin(K.ph) * (moving ? 0.04 : 0.012));
      chHammer(g2, 50, 0.9, 0.5, el);
      g2.restore();
      chDodamArm(g2, P, 20, -59, 25, -48, 30, hy + 1, true, -0.1);
    }
    chDodamShoulder(g2, P, 21, -61, 1, armor);
    yield;
    chDodamBody(g2, P, K, armor);
    if (guard) chMuffler(g2, K, { base: '#e8503e', light: '#ffa88c', shade: '#9a2230', ink: '#521020' });
    yield;
    g2.save();
    g2.translate(4 + r * 2, -86);
    g2.rotate(r * -0.04 + Math.sin(K.ph) * 0.016);
    g2.scale(0.95, 0.95);
    chDodamHead(g2, P, K, { blink: !moving && Math.abs(f - 5) < 0.01, run: r });
    g2.restore();
    yield;
    if (pose !== 'bust') {
      if (swinging) chDodamArm(g2, P, -23, -58, -25, -46, 0, -44, false, 0.2);
      else chDodamArm(g2, P, -25, -58, r ? -37 - s * 4 : -39, r ? -44 : -45, r ? -25 + s * 15 : -26, r ? -33 - Math.max(0, s) * 8 : -33, false, r ? 0.5 * s : 0.6);
    }
    chDodamShoulder(g2, P, -24, -60, -1, armor);
    g2.restore();
  };
  return chStage(g, paint, chLight(CH_FORGE, el));
}
// 목에 두른 목도리(호위 표시). 피오는 제 목도리가 붉어지고, 나머지 둘은 이것을 덧두른다
function chMuffler(g, K, S) {
  const o = { shade: S.shade, light: S.light, sx: 2, sy: 3.4, lx: 1.4, ly: 2, line: 1.8, ink: S.ink };
  const f = K.late * 0.5;
  chPart(g, S.base, [[-18, -64], [-23 - K.run * 6, -50, 1.4], [-22 - K.run * 10 + f, -36, 1], [-16 - K.run * 10 + f, -38.6], [-11 - K.run * 8 + f, -35.4], [-10, -50, 1.4], [-9, -62]], o);
  chSoft(g, S.base, [[-24, -71], [-22, -63], [-8, -57], [6, -55.6], [19, -58.8], [26, -66], [21, -72], [8, -67], [-8, -67.4]], o);
  chStroke(g, S.ink, 1.6, [[-18, -66], [4, -60, -2]], 0.1, 0);
}
// 달무리(전설): 머리 뒤에 뜬 초승달 빛
function chHalo(g, x, y) {
  chGlow(g, x, y, 52, '#aebcff', 0.5);
  penPart(g, '#eef3ff', p => { p.arc(x, y, 39, Math.PI * 0.86, Math.PI * 1.94); p.bezierCurveTo(x + 27, y - 38, x - 28, y - 42, x - 35.4, y + 16.6); p.closePath(); }, { shade: '#aab8f4', sx: 1.4, sy: 1.6, line: 1.5, ink: '#4a55a4' });
  for (const [a, q] of [[-2.7, 3.4], [-1.57, 4.6], [-0.5, 3.4]]) penFill(g, '#fff6c8', chStarPath(x + Math.cos(a) * 44, y + Math.sin(a) * 44, q, -Math.PI / 2, 0.4));
}

// ───────────── 큰 그림(시작 화면 · 결과): 여덟 장을 한 번씩만 구워 두고 사이를 섞는다 ─────────────
// 크게 그리면 한 장에 획이 수백 개라, 매 장 새로 그리던 시작 화면이 가장 무거운 화면이 된다. f는 소수도 된다. px = 그림 단위 하나가 차지하는 화면 점 수
// 처음 한 장만 바로 굽고, 나머지는 부를 때마다 한 토막씩 구우며 그동안은 가까운 앞 장으로 버틴다
const CH_WHO = Object.freeze({ pio: heroDrawPio, daol: heroDrawDaol, dodam: heroDrawDodam });
const CH_SHOTS = 20;
const chShots = new Map();
const chShotSheets = [null, null];
let chWait = null; // 토막 내어 굽는 중인 한 장 { set, id, canvas, steps }
let chMix = null;
const chShotF = i => (i === 5 ? 5.02 : i); // 꼭 5번 장일 때만 눈을 감는다
function chShotNew(set, who, f, px, pose, slow) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(CH_BOX.w * CH_SIZE * px);
  canvas.height = Math.ceil(CH_BOX.h * CH_SIZE * px);
  const g = canvas.getContext('2d');
  g.setTransform(px, 0, 0, px, -CH_BOX.x * CH_SIZE * px, -CH_BOX.y * CH_SIZE * px);
  const draw = () => CH_WHO[who](g, f, false, pose, false, '');
  const id = `${set}|${f}`;
  if (slow) chWait = { set, id, canvas, steps: heroSteps(draw, chShotSheets) };
  else { draw(); chShotKeep(id, canvas); }
  return canvas;
}
function chShotKeep(id, canvas) {
  chShots.delete(id);
  if (chShots.size >= CH_SHOTS) chShots.delete(chShots.keys().next().value);
  chShots.set(id, canvas);
}
function chShotHad(id) {
  const had = chShots.get(id);
  if (had) chShotKeep(id, had); // 최근에 쓴 것이 남는다
  return had || null;
}
export function heroShot(g, who, f, px, pose = null) {
  const name = CH_WHO[who] ? who : 'pio';
  const q = Math.min(12, px);
  const set = `${name}|${q.toFixed(2)}|${pose || ''}`;
  if (chWait && chWait.set !== set) chWait = null;
  if (chWait && (!chWait.steps || chWait.steps.next().done)) { chShotKeep(chWait.id, chWait.canvas); chWait = null; }
  const i = Math.floor(f) % CH_FRAMES;
  let mix = f - Math.floor(f);
  const need = k => {
    const had = chShotHad(`${set}|${k}`);
    if (!had && !chWait) chShotNew(set, name, k, q, pose, true);
    return had;
  };
  let a = need(mix > 0.01 ? chShotF(i) : i);
  if (!a) {
    mix = 0;
    for (let k = 1; k < CH_FRAMES && !a; k++) a = chShotHad(`${set}|${chShotF((i + CH_FRAMES - k) % CH_FRAMES)}`);
    if (!a) { chWait = null; a = chShotNew(set, name, chShotF(i), q, pose, false); }
  }
  let shot = a;
  const b = mix > 0.01 ? need(chShotF((i + 1) % CH_FRAMES)) : null;
  if (b) {
    const [canvas, c] = chSheet(chMix, a.width, a.height);
    chMix = canvas;
    c.globalAlpha = 1 - mix;
    c.drawImage(a, 0, 0);
    c.globalCompositeOperation = 'lighter'; // 두 장의 몫을 더해 정확히 한 장이 되게(빛 번짐이 아니다)
    c.globalAlpha = mix;
    c.drawImage(b, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    shot = canvas;
  }
  g.drawImage(shot, 0, 0, a.width, a.height, CH_BOX.x * CH_SIZE, CH_BOX.y * CH_SIZE, a.width / q, a.height / q);
}
