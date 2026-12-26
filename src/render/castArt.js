// v0.31 진화한 무기의 모습(움직임 core/evoTools.js). 판 · 카드 속 그림 · 아이콘 · 진화 연출이 모두 이 그림을 쓴다: 카드에서 본 용이 그대로 판에 나온다.
// 모두 빛으로 된 몸이다: 하얀 속 → 속성 색 테 → 번짐(lightArt.liBody). 먹선이 없으니 몹과 섞이지 않고, 모양이 또렷해 무엇인지 한눈에 안다.
// color = 속성 색(toolArt.taColor). t = 초, k = 0~1 진행.
import { TAU, easeOutCubic, lerp } from '../core/math.js';
import { liBody, liCanvas, liDisc, liPut, liRgba, liTail } from './lightArt.js';
import { penHash } from './pen.js';
import { lyHalo } from './toolLight.js';
import { vxBoomFrames, vxPalette, vxPuffFrames } from './vfxArt.js';

const caSprites = new Map();
function caBake(key, w, h, px, draw) {
  let canvas = caSprites.get(key);
  if (!canvas) {
    canvas = liCanvas(w * px, h * px);
    const g = canvas.getContext('2d');
    g.scale(px, px);
    g.translate(w / 2, h / 2);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw(g);
    caSprites.set(key, canvas);
  }
  return canvas;
}
// 잎사귀 모양(뾰족한 두 끝): 갈기 · 수염 · 지느러미
function caLeaf(c, x0, y0, x1, y1, w) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.hypot(dx, dy) || 1;
  const nx = (-dy / d) * w;
  const ny = (dx / d) * w;
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(x0 + dx * 0.36 + nx, y0 + dy * 0.36 + ny, x1, y1);
  c.quadraticCurveTo(x0 + dx * 0.36 - nx, y0 + dy * 0.36 - ny, x0, y0);
  c.fill();
}
const caCut = (c, w) => { c.globalCompositeOperation = 'destination-out'; c.lineWidth = w; };

// ── 거인의 손 ── 손가락을 편 손바닥(엄지가 오른쪽). 160×200
const caHandBody = color => liBody(`ca-hand|${color}`, 170, 210, 1.3, vxPalette(color), c => {
  c.beginPath();
  c.roundRect(-42, -8, 84, 84, 30);
  c.fill();
  for (const [x, len, a] of [[-32, 62, -0.12], [-11, 78, -0.04], [11, 76, 0.03], [31, 60, 0.1]]) {
    c.save();
    c.translate(x, 14);
    c.rotate(a);
    c.beginPath();
    c.roundRect(-9.6, -len, 19.2, len + 16, 9.6);
    c.fill();
    c.restore();
  }
  c.save();
  c.translate(36, 50);
  c.rotate(0.62);
  c.beginPath();
  c.roundRect(-10.5, -56, 21, 66, 10.5);
  c.fill();
  c.restore();
  c.beginPath();
  c.roundRect(-26, 60, 52, 38, 13);
  c.fill();
  caCut(c, 3.4);
  c.beginPath();
  c.moveTo(-30, 26);
  c.quadraticCurveTo(-4, 12, 26, 24);
  c.moveTo(-28, 42);
  c.quadraticCurveTo(-4, 30, 14, 40);
  c.moveTo(22, 34);
  c.quadraticCurveTo(4, 46, 6, 68);
  c.stroke();
}, { rim: 7, glow: 13 });
export function caHand(g, x, y, h, a, color, flip = false, alpha = 1) {
  if (alpha <= 0.02) return;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  liPut(g, caHandBody(color), x, y, (h / 200) * 170, (h / 200) * 210, a, flip);
  g.globalAlpha = was;
}
// k = 0(벌린 채) → 1(마주침). 왼손 · 오른손이 (x, y)에서 만난다
export function caHands(g, x, y, rx, ry, k, color, alpha = 1) {
  const q = k * k * k;
  const gap = lerp(rx * 1.12, ry * 0.47, q);
  const h = ry * 2.05 * (1.14 - 0.14 * q);
  const lift = (1 - q) * ry * 0.34;
  caHand(g, x - gap, y - lift, h, lerp(-0.42, 0.05, q), color, false, alpha);
  caHand(g, x + gap, y - lift, h, lerp(0.42, -0.05, q), color, true, alpha);
}

// ── 비룡 ── 머리(오른쪽을 본다) · 몸(마디를 잇는 띠) · 등지느러미 · 다리 · 꼬리
const caDragonHead = (color, open) => liBody(`ca-dragon${open}|${color}`, 170, 150, 1.5, vxPalette(color), c => {
  // 뿔 둘
  for (const [dx, dy, s] of [[0, 0, 1], [15, -1, 0.84]]) {
    c.save();
    c.translate(-8 + dx, -22 + dy);
    c.scale(s, s);
    c.beginPath();
    c.moveTo(6, 2);
    c.bezierCurveTo(-6, -18, -26, -28, -50, -30);
    c.bezierCurveTo(-34, -20, -20, -10, -12, 6);
    c.closePath();
    c.fill();
    caLeaf(c, -20, -19, -34, -44, 5);
    c.restore();
  }
  // 갈기
  for (const [x0, y0, x1, y1, w] of [[-20, -16, -62, -22, 9], [-24, -6, -72, -4, 10], [-24, 6, -66, 16, 9], [-18, 14, -50, 34, 8]]) caLeaf(c, x0, y0, x1, y1, w);
  // 위턱과 머리
  c.beginPath();
  c.moveTo(-34, -14);
  c.bezierCurveTo(-26, -28, -8, -32, 6, -26);
  c.bezierCurveTo(16, -21, 24, -18, 36, -20);
  c.bezierCurveTo(48, -23, 58, -16, 55, -6);
  c.bezierCurveTo(53, 0, 46, 2, 39, 1);
  c.lineTo(34, 9);
  c.lineTo(29, 1.4);
  c.lineTo(20, 2);
  c.lineTo(15.5, 9);
  c.lineTo(10.5, 3);
  c.quadraticCurveTo(0, 4, -8, 9);
  c.lineTo(-34, 14);
  c.closePath();
  c.fill();
  // 아래턱
  c.save();
  c.translate(-10, 9);
  c.rotate(open ? 0.3 : 0);
  c.beginPath();
  c.moveTo(-26, -8);
  c.lineTo(0, -1);
  c.quadraticCurveTo(20, 2, 38, 1.4);
  c.lineTo(43, -5);
  c.lineTo(47, 2);
  c.quadraticCurveTo(56, 3, 53, 9);
  c.bezierCurveTo(42, 18, 16, 18, -4, 13);
  c.lineTo(-26, 8);
  c.closePath();
  c.fill();
  caLeaf(c, 14, 13, -2, 34, 6);
  c.restore();
  // 눈 · 콧구멍 · 볼
  caCut(c, 3);
  c.beginPath();
  c.ellipse(10, -12, 6.4, 4, -0.22, 0, TAU);
  c.fill();
  c.beginPath();
  c.moveTo(1, -21);
  c.quadraticCurveTo(12, -22, 21, -15);
  c.stroke();
  c.beginPath();
  c.arc(46, -11, 2.7, 0, TAU);
  c.fill();
  c.beginPath();
  c.arc(-22, 0, 9, -1.1, 1.2);
  c.stroke();
}, { rim: 5, glow: 11 });
// 마디(seg[0] = 머리)를 잇는 몸. s = 크기, fire = 불을 뿜는 중(0~1)
export function caDragon(g, seg, a, t, color, { alpha = 1, s = 1, fire = 0 } = {}) {
  const n = seg.length;
  if (n < 2 || alpha <= 0.02) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.save();
  g.globalAlpha = was * alpha;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // 몸이 물결친다: 마디를 옆으로 조금씩 민다(판정은 그대로)
  const pts = seg.map((p, i) => {
    const q = seg[Math.max(0, i - 1)];
    const r = seg[Math.min(n - 1, i + 1)];
    const dx = q.x - r.x;
    const dy = q.y - r.y;
    const d = Math.hypot(dx, dy) || 1;
    const off = Math.sin(t * 7 - i * 0.85) * 4.6 * s * Math.min(1, i / 3);
    return { x: p.x + (-dy / d) * off, y: p.y + (dx / d) * off, dx: dx / d, dy: dy / d };
  });
  const wide = i => (i < 2 ? 14.5 : 15.5 - ((i - 2) / (n - 2)) * 11) * s;
  // 번짐: 한 번에 그어 겹친 자국이 없게
  g.strokeStyle = P[2];
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  for (const [w, q] of [[54, 0.08], [44, 0.1], [35, 0.14]]) {
    g.globalAlpha = was * alpha * q;
    g.lineWidth = w * s;
    g.stroke();
  }
  g.globalAlpha = was * alpha;
  // 등지느러미(위쪽으로)
  g.fillStyle = P[2];
  for (let i = 1; i < n - 1; i++) {
    const p = pts[i];
    const up = p.dx >= 0 ? 1 : -1;
    const nx = p.dy * up;
    const ny = -p.dx * up;
    const w = wide(i);
    g.beginPath();
    g.moveTo(p.x + p.dx * w * 0.7 + nx * w * 0.6, p.y + p.dy * w * 0.7 + ny * w * 0.6);
    g.lineTo(p.x - p.dx * w * 0.5 + nx * w * 1.95, p.y - p.dy * w * 0.5 + ny * w * 1.95);
    g.lineTo(p.x - p.dx * w * 0.8 + nx * w * 0.6, p.y - p.dy * w * 0.8 + ny * w * 0.6);
    g.fill();
  }
  // 다리 둘
  for (const i of [3, 7]) {
    if (i >= n - 1) continue;
    const p = pts[i];
    const up = p.dx >= 0 ? -1 : 1;
    const nx = p.dy * up;
    const ny = -p.dx * up;
    const swing = Math.sin(t * 9 + i) * 0.5;
    const w = wide(i);
    const kx = p.x + nx * w * 1.5 + p.dx * swing * 10 * s;
    const ky = p.y + ny * w * 1.5 + p.dy * swing * 10 * s;
    g.strokeStyle = P[2];
    g.lineWidth = 9 * s;
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(kx, ky);
    g.stroke();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4 * s;
    g.stroke();
    g.lineWidth = 3 * s;
    for (const q of [-0.7, 0, 0.7]) {
      g.beginPath();
      g.moveTo(kx, ky);
      g.lineTo(kx + (nx * Math.cos(q) + p.dx * Math.sin(q)) * 9 * s, ky + (ny * Math.cos(q) + p.dy * Math.sin(q)) * 9 * s);
      g.stroke();
    }
  }
  // 꼬리 깃
  const tail = pts[n - 1];
  g.fillStyle = P[3];
  for (const q of [-0.55, 0, 0.55]) {
    const ta = Math.atan2(-tail.dy, -tail.dx) + q + Math.sin(t * 7) * 0.2;
    caLeaf(g, tail.x, tail.y, tail.x + Math.cos(ta) * 30 * s, tail.y + Math.sin(ta) * 30 * s, 6 * s);
  }
  // 몸통 세 겹: 테 → 바탕 → 심
  for (const [m, tone] of [[2.3, P[2]], [1.76, P[3]], [1.16, '#ffffff']]) {
    g.strokeStyle = tone;
    for (let i = n - 1; i > 0; i--) {
      g.lineWidth = wide(i) * m;
      g.beginPath();
      g.moveTo(pts[i].x, pts[i].y);
      g.lineTo(pts[i - 1].x, pts[i - 1].y);
      g.stroke();
    }
  }
  // 비늘 줄
  g.strokeStyle = P[2];
  g.globalAlpha = was * alpha * 0.75;
  g.lineWidth = 2.2 * s;
  for (let i = 1; i < n - 1; i++) {
    const p = pts[i];
    const w = wide(i) * 0.62;
    const at = Math.atan2(p.dy, p.dx);
    g.beginPath();
    g.arc(p.x - p.dx * w * 0.4, p.y - p.dy * w * 0.4, w, at - 1.05, at + 1.05);
    g.stroke();
  }
  // 머리(왼쪽을 볼 때는 뒤집어 뿔이 위로 간다) + 수염
  g.globalAlpha = was * alpha;
  g.translate(seg[0].x, seg[0].y);
  g.rotate(a);
  if (Math.cos(a) < 0) g.scale(1, -1);
  g.strokeStyle = P[3];
  g.lineWidth = 2.6 * s;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(44 * s, (side < 0 ? -10 : 2) * s);
    g.bezierCurveTo(30 * s, (side * 26 + Math.sin(t * 6) * 5) * s, 0, (side * 34 + Math.sin(t * 6 + 1) * 8) * s, -30 * s, (side * 38 + Math.sin(t * 6 + 2) * 10) * s);
    g.stroke();
  }
  const body = caDragonHead(color, fire > 0.05 ? 1 : 0);
  g.drawImage(body, -85 * s, -75 * s, 170 * s, 150 * s);
  g.restore();
}
// 불 뿜기: 불덩이가 앞으로 밀려 나가며 커진다
export function caBreath(g, x, y, a, range, half, t, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const frames = vxBoomFrames(color);
  const was = g.globalAlpha;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  for (let i = 0; i < 13; i++) {
    const k = (t * 2.3 + i / 13) % 1;
    const d = 40 + k * (range - 40);
    const off = (penHash(i, 41) - 0.5) * 1.7 * half * d * (0.4 + 0.6 * k);
    const s = 30 + k * 78;
    g.globalAlpha = was * alpha * Math.min(1, k * 7) * (1 - k) ** 0.55;
    g.save();
    g.translate(d, off);
    g.rotate(i * 1.9 + t * 3);
    g.drawImage(frames[1 + Math.floor(k * 4)], -s / 2, -s / 2, s, s);
    g.restore();
  }
  g.restore();
}

// ── 소독차 ── 오른쪽으로 달린다. 190×130
const caTruckBody = color => liBody(`ca-truck|${color}`, 200, 140, 1.4, vxPalette(color), c => {
  c.beginPath();
  c.roundRect(-80, -34, 94, 52, 22);
  c.fill();
  c.beginPath();
  c.roundRect(-96, -18, 22, 20, 5);
  c.fill();
  c.beginPath();
  c.moveTo(20, 20);
  c.lineTo(20, -40);
  c.quadraticCurveTo(20, -50, 30, -50);
  c.lineTo(52, -50);
  c.quadraticCurveTo(61, -50, 65, -41);
  c.lineTo(76, -15);
  c.quadraticCurveTo(86, -12, 86, 0);
  c.lineTo(86, 20);
  c.closePath();
  c.fill();
  c.beginPath();
  c.roundRect(-84, 14, 170, 14, 5);
  c.fill();
  c.beginPath();
  c.roundRect(33, -62, 18, 14, 5);
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  for (const x of [-52, 54]) {
    c.beginPath();
    c.arc(x, 30, 20, 0, TAU);
    c.fill();
  }
  c.beginPath();
  c.moveTo(30, -38);
  c.lineTo(50, -38);
  c.lineTo(61, -14);
  c.lineTo(30, -14);
  c.closePath();
  c.fill();
  c.lineWidth = 3.4;
  c.beginPath();
  for (const x of [-58, -8]) {
    c.moveTo(x, -34);
    c.quadraticCurveTo(x + 6, -8, x, 16);
  }
  c.moveTo(30, 0);
  c.lineTo(42, 0);
  c.stroke();
  c.globalCompositeOperation = 'source-over';
  for (const x of [-52, 54]) {
    c.beginPath();
    c.arc(x, 30, 15.5, 0, TAU);
    c.fill();
  }
  c.globalCompositeOperation = 'destination-out';
  for (const x of [-52, 54]) {
    c.beginPath();
    c.arc(x, 30, 5.5, 0, TAU);
    c.fill();
  }
}, { rim: 6, glow: 12 });
export function caTruck(g, x, y, s, t, dir, color, alpha = 1) {
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.save();
  g.translate(x, y - 28 * s + Math.sin(t * 26) * 1.3 * s);
  if (dir < 0) g.scale(-1, 1);
  g.rotate(Math.sin(t * 19) * 0.016);
  // 앞을 비추는 불빛
  const beam = g.createLinearGradient(82 * s, 0, 200 * s, 0);
  beam.addColorStop(0, liRgba(P[4], 0.6));
  beam.addColorStop(1, liRgba(P[2], 0));
  g.fillStyle = beam;
  g.beginPath();
  g.moveTo(82 * s, 2 * s);
  g.lineTo(200 * s, -20 * s);
  g.lineTo(200 * s, 40 * s);
  g.lineTo(82 * s, 14 * s);
  g.fill();
  g.drawImage(caTruckBody(color), -100 * s, -70 * s, 200 * s, 140 * s);
  g.restore();
  // 경광등
  lyHalo(g, x + dir * 42 * s, y - 84 * s, 24 * s * (0.8 + 0.2 * Math.sin(t * 22)), Math.floor(t * 7) % 2 ? '#ffffff' : P[2], 0.9 * alpha);
  g.globalAlpha = was;
}
const caFogSprite = color => caBake(`fog|${color}`, 160, 160, 1, g => {
  const P = vxPalette(color);
  for (let i = 0; i < 15; i++) {
    const a = penHash(i, 51) * TAU;
    const d = Math.sqrt(penHash(i, 53)) * 44;
    const r = 22 + penHash(i, 55) * 18;
    liDisc(g, Math.cos(a) * d, Math.sin(a) * d * 0.86, r, [[0, liRgba(P[4], 0.3)], [0.55, liRgba(P[3], 0.17)], [1, liRgba(P[3], 0)]]);
  }
});
export function caFog(g, x, y, r, t, seed, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha * 0.85;
  const s = r * 2.5 * (1 + 0.05 * Math.sin(t * 1.7 + seed));
  liPut(g, caFogSprite(color), x, y, s, s * 0.88, seed * 1.3 + t * 0.22 * (seed % 2 ? 1 : -1));
  g.globalAlpha = was;
}

// ── 토네이도 ── (x, y) = 바닥 가운데. h = 높이. 도는 띠를 아래에서 위로 쌓는다
export function caStorm(g, x, y, core, h, t, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  const w = k => core * (0.26 + 0.9 * k ** 1.25);
  const sway = k => Math.sin(t * 2.6 + k * 3.4) * core * 0.2 * k;
  g.save();
  g.lineCap = 'round';
  // 비치는 몸
  const body = g.createLinearGradient(0, y - h, 0, y);
  body.addColorStop(0, liRgba(P[3], 0.1));
  body.addColorStop(0.2, liRgba(P[3], 0.34));
  body.addColorStop(1, liRgba(P[2], 0.62));
  g.beginPath();
  for (let i = 0; i <= 10; i++) { const k = i / 10; g.lineTo(x + sway(k) - w(k), y - h * k); }
  for (let i = 10; i >= 0; i--) { const k = i / 10; g.lineTo(x + sway(k) + w(k), y - h * k); }
  // 어두운 속을 먼저 깐다: 옅은 바람색도 땅과 또렷하게 갈린다
  g.globalAlpha = was * alpha * 0.5;
  g.fillStyle = P[0];
  g.fill();
  g.globalAlpha = was * alpha;
  g.fillStyle = body;
  g.fill();
  // 바닥 먼지 고리
  g.strokeStyle = liRgba(P[3], 0.55);
  g.lineWidth = 5;
  for (let i = 0; i < 3; i++) {
    const a = t * 7 + (i / 3) * TAU;
    g.beginPath();
    g.ellipse(x, y, core * 0.86, core * 0.3, 0, a, a + 1.2);
    g.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const k = (i + 0.4) / 12;
    const rx = w(k);
    const ry = rx * 0.27;
    const cx = x + sway(k);
    const cy = y - h * k;
    const a = t * (13 - 5 * k) + i * 1.9;
    // 뒤쪽 띠는 옅게, 앞쪽 띠는 하얗게
    g.globalAlpha = was * alpha * 0.55;
    g.strokeStyle = P[2];
    g.lineWidth = 5 + 5 * k;
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, Math.PI, TAU);
    g.stroke();
    g.globalAlpha = was * alpha;
    const start = ((a % TAU) + TAU) % TAU;
    for (const [off, len, tone, lw] of [[0, 2, P[2], 7 + 3 * k], [0.14, 1.7, '#ffffff', 2.6 + 1.5 * k], [Math.PI, 1.5, P[3], 3.4 + 1.4 * k]]) {
      const from = (start + off) % TAU;
      // 앞쪽 반(0~π)에 걸친 몫만 그린다
      const a0 = Math.max(0, from);
      const a1 = Math.min(Math.PI, from + len);
      if (a1 > a0) { g.strokeStyle = tone; g.lineWidth = lw; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, a0, a1); g.stroke(); }
      if (from + len > TAU) { g.strokeStyle = tone; g.lineWidth = lw; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, from + len - TAU); g.stroke(); }
    }
  }
  // 함께 도는 조각
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 9; i++) {
    const k = (penHash(i, 71) + t * 0.45) % 1;
    const a = t * 9 + i * 2.1;
    if (Math.sin(a) < -0.2) continue;
    g.globalAlpha = was * alpha * (1 - k) * 0.95;
    g.beginPath();
    g.arc(x + sway(k) + Math.cos(a) * w(k) * 1.16, y - h * k + Math.sin(a) * w(k) * 0.3, 2.6, 0, TAU);
    g.fill();
  }
  g.restore();
}

// ── 초승달 ── 볼록한 쪽이 앞(오른쪽)
const caMoonBody = color => liBody(`ca-moon|${color}`, 160, 160, 1.4, vxPalette(color), c => {
  c.beginPath();
  c.arc(-6, 0, 58, -1.92, 1.92);
  c.bezierCurveTo(4, 34, 22, 20, 22, 0);
  c.bezierCurveTo(22, -20, 4, -34, -6 + Math.cos(-1.92) * 58, Math.sin(-1.92) * 58);
  c.closePath();
  c.fill();
}, { rim: 8, glow: 14 });
export function caMoon(g, x, y, r, a, t, color, alpha = 1, trail = 1) {
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const s = r / 58;
  if (trail > 0) {
    // 두 뿔 끝에서 뒤로 흐르는 빛과 몸 뒤의 잔상
    for (const side of [-1, 1]) {
      g.save();
      g.translate(-18 * s, side * 50 * s);
      liTail(g, 96 * s * trail, 5 * s, P[4], P[2]);
      g.restore();
    }
    for (let i = 3; i > 0; i--) {
      g.globalAlpha = was * alpha * 0.2 * (1 - i * 0.2);
      g.drawImage(caMoonBody(color), (-80 - i * 20 * trail) * s, -80 * s, 160 * s, 160 * s);
    }
    g.globalAlpha = was * alpha;
  }
  g.rotate(Math.sin(t * 15) * 0.1);
  g.drawImage(caMoonBody(color), -80 * s, -80 * s, 160 * s, 160 * s);
  g.restore();
  g.globalAlpha = was;
}

// ── 훌라후프 ── 색과 흰색이 번갈아 감긴 고리
export function caHula(g, x, y, r, a, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.save();
  g.lineCap = 'butt';
  const ring = (w, tone, q) => {
    g.globalAlpha = was * alpha * q;
    g.strokeStyle = tone;
    g.lineWidth = w;
    g.beginPath();
    g.arc(x, y, r, a, a + TAU);
    g.stroke();
  };
  ring(34, P[2], 0.16);
  ring(21, P[2], 0.3);
  ring(12.5, P[2], 1);
  ring(9, '#ffffff', 1);
  const n = 14;
  g.setLineDash([(r * TAU) / n / 2, (r * TAU) / n / 2]);
  ring(9, P[2], 1);
  ring(5, P[3], 0.8);
  g.setLineDash([]);
  // 위쪽에 맺힌 빛
  g.globalAlpha = was * alpha * 0.9;
  g.strokeStyle = '#ffffff';
  g.lineCap = 'round';
  g.lineWidth = 2.6;
  g.beginPath();
  g.arc(x, y, r + 1.5, -2.3, -1.2);
  g.stroke();
  g.restore();
}

// ── 도깨비방망이 ── 세워 든 모양(머리가 위). 100×200
const caClubBody = color => liBody(`ca-club|${color}`, 140, 220, 1.4, vxPalette(color), c => {
  c.beginPath();
  c.moveTo(-8.5, 84);
  c.lineTo(-10, 34);
  c.bezierCurveTo(-14, 8, -35, -8, -35, -44);
  c.bezierCurveTo(-35, -76, -19, -88, 0, -88);
  c.bezierCurveTo(19, -88, 35, -76, 35, -44);
  c.bezierCurveTo(35, -8, 14, 8, 10, 34);
  c.lineTo(8.5, 84);
  c.closePath();
  c.fill();
  c.beginPath();
  c.arc(0, 86, 12.5, 0, TAU);
  c.fill();
  for (const [x, y] of [[-36, -26], [-37, -54], [36, -26], [37, -54], [-22, -83], [22, -83], [0, -92], [-26, -2], [26, -2]]) {
    c.beginPath();
    c.arc(x, y, 8.6, 0, TAU);
    c.fill();
  }
  caCut(c, 3.4);
  for (const [x, y, r] of [[-13, -62, 7.4], [14, -50, 7.4], [-12, -32, 7], [11, -18, 6.4]]) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.stroke();
  }
  c.beginPath();
  for (const y of [44, 54, 64]) {
    c.moveTo(-11, y);
    c.lineTo(11, y + 5);
  }
  c.stroke();
}, { rim: 7, glow: 13 });
// (x, y) = 내리치는 자리, k = 0(쳐듦) → 1(바닥). side = 어느 쪽에서 내리치나
export function caClub(g, x, y, r, k, side, color, alpha = 1) {
  const s = r / 74;
  const q = k ** 2.6;
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.save();
  g.translate(x - side * 122 * s, y + 14 * s); // 자루 끝을 잡고 돌린다
  g.rotate(side * lerp(-0.25, Math.PI / 2 + 0.02, q));
  g.drawImage(caClubBody(color), -70 * s, -175 * s, 140 * s, 220 * s);
  g.restore();
  g.globalAlpha = was;
}

// ── 범종 ── 140×180
const caBellBody = color => liBody(`ca-bell|${color}`, 150, 180, 1.4, vxPalette(color), c => {
  c.lineWidth = 9;
  c.beginPath();
  c.arc(0, -68, 12, 0, TAU);
  c.stroke();
  c.beginPath();
  c.moveTo(-33, -54);
  c.quadraticCurveTo(0, -70, 33, -54);
  c.bezierCurveTo(50, -28, 49, 12, 55, 54);
  c.quadraticCurveTo(0, 70, -55, 54);
  c.bezierCurveTo(-49, 12, -50, -28, -33, -54);
  c.closePath();
  c.fill();
  caCut(c, 3.6);
  c.beginPath();
  c.moveTo(-41, -38);
  c.quadraticCurveTo(0, -52, 41, -38);
  c.moveTo(-51, 38);
  c.quadraticCurveTo(0, 54, 51, 38);
  c.moveTo(-45, -26);
  c.quadraticCurveTo(0, -40, 45, -26);
  c.stroke();
  // 띠 사이의 구슬 줄과 아래쪽의 연꽃 당좌
  for (let i = -3; i <= 3; i++) {
    c.beginPath();
    c.arc(i * 12, -38 + i * i * 0.75, 2.5, 0, TAU);
    c.fill();
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    c.beginPath();
    c.ellipse(Math.cos(a) * 11, 12 + Math.sin(a) * 11, 6.4, 3.6, a, 0, TAU);
    c.stroke();
  }
}, { rim: 7, glow: 14 });
// (x, y) = 종의 가운데. hit = 맞은 뒤 흐른 초(음수 = 아직). 당목(나무 막대)이 왼쪽에서 와서 친다
export function caBell(g, x, y, s, hit, color, alpha = 1) {
  const was = g.globalAlpha;
  const swing = hit > 0 ? Math.sin(hit * 17) * 0.2 * Math.exp(-hit * 4.4) : 0;
  g.globalAlpha = was * alpha;
  g.save();
  g.translate(x, y - 68 * s);
  g.rotate(swing);
  g.drawImage(caBellBody(color), -75 * s, -22 * s, 150 * s, 180 * s);
  g.restore();
  g.save();
  const off = hit < 0 ? -hit * 330 : Math.min(46, hit * 170);
  g.translate(x - (56 + off) * s, y + 10 * s);
  liTail(g, 86 * s, 9.5 * s, '#ffffff', vxPalette(color)[3]);
  g.restore();
  g.globalAlpha = was;
}

// ── 고래 ── 오른쪽을 본다. 280×170
const caWhaleBody = color => liBody(`ca-whale|${color}`, 290, 180, 1.3, vxPalette(color), c => {
  c.translate(12, 4);
  c.beginPath();
  c.moveTo(110, 10);
  c.bezierCurveTo(112, -32, 72, -54, 24, -52);
  c.bezierCurveTo(-18, -50, -50, -32, -70, -17);
  c.bezierCurveTo(-82, -9, -88, -20, -88, -38);
  c.lineTo(-106, -38);
  c.bezierCurveTo(-108, -4, -94, 26, -62, 42);
  c.bezierCurveTo(-20, 62, 62, 66, 94, 42);
  c.bezierCurveTo(105, 33, 110, 24, 110, 10);
  c.closePath();
  c.fill();
  // 꼬리 지느러미
  c.beginPath();
  c.moveTo(-97, -32);
  c.bezierCurveTo(-110, -46, -126, -50, -142, -42);
  c.bezierCurveTo(-140, -64, -114, -74, -97, -56);
  c.bezierCurveTo(-82, -76, -56, -72, -48, -54);
  c.bezierCurveTo(-64, -56, -82, -48, -97, -32);
  c.closePath();
  c.fill();
  // 눈 · 입 · 배의 줄 · 가슴지느러미
  caCut(c, 3.8);
  c.beginPath();
  c.arc(66, -2, 5, 0, TAU);
  c.fill();
  c.beginPath();
  c.moveTo(109, 12);
  c.bezierCurveTo(92, 20, 70, 20, 50, 14);
  for (let i = 0; i < 4; i++) {
    c.moveTo(98 - i * 7, 26 + i * 8);
    c.quadraticCurveTo(50 - i * 6, 40 + i * 6, 2 - i * 6, 34 + i * 6);
  }
  c.stroke();
  c.lineWidth = 4.4;
  c.beginPath();
  c.moveTo(34, 26);
  c.bezierCurveTo(22, 46, 0, 60, -20, 58);
  c.bezierCurveTo(-14, 40, 0, 26, 18, 18);
  c.stroke();
}, { rim: 9, glow: 15 });
export function caWhale(g, x, y, s, a, t, color, alpha = 1, flip = false) {
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.save();
  g.translate(x, y);
  if (flip) g.scale(-1, 1);
  g.rotate(a);
  g.drawImage(caWhaleBody(color), -145 * s, -90 * s, 290 * s, 180 * s);
  // 등에서 뿜는 물줄기
  const P = vxPalette(color);
  g.lineCap = 'round';
  for (const [tone, w] of [[P[2], 7], ['#ffffff', 3.4]]) {
    g.strokeStyle = tone;
    g.lineWidth = w * s;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(44 * s, -50 * s);
      g.bezierCurveTo(44 * s, -72 * s, (44 + side * 8) * s, -86 * s, (44 + side * 24) * s, (-78 + Math.sin(t * 16) * 3) * s);
      g.stroke();
    }
  }
  g.restore();
  g.globalAlpha = was;
}
// 물보라: 물 왕관이 솟았다 흩어진다. 다른 빛과 같은 결(하얀 속 · 색 테)로 일곱 장을 구워 넘긴다
const CA_SPLASH = 7;
const caSplashFrame = (color, f) => liBody(`ca-splash${f}|${color}`, 250, 200, 1, vxPalette(color), c => {
  const k = (f + 0.4) / CA_SPLASH;
  const up = Math.sin(Math.min(1, k * 1.04) * Math.PI) ** 0.62;
  const R = 44 + 22 * easeOutCubic(k);
  const h = 66 * up;
  const n = 7;
  c.translate(0, 52);
  // 벽: 왼쪽 아래 → 바깥으로 벌어지며 솟고, 윗가장자리는 둥근 물결 일곱 → 오른쪽 아래 → 앞쪽 바닥
  const wide = R * (1.12 + 0.22 * k);
  const rim = i => [lerp(-wide, wide, i / n), -h * (0.42 + 0.1 * Math.sin((i / n) * Math.PI))];
  c.beginPath();
  c.moveTo(-R * 0.86, 4);
  c.quadraticCurveTo(-R * 0.96, -h * 0.2, ...rim(0));
  const tops = [];
  for (let i = 0; i < n; i++) {
    const [x0, y0] = rim(i);
    const [x1, y1] = rim(i + 1);
    const mid = (x0 + x1) / 2;
    const top = -h * (0.86 + 0.42 * penHash(i, 91)) * (0.86 + 0.14 * Math.sin(((i + 0.5) / n) * Math.PI));
    const lean = (mid / wide) * 12;
    c.bezierCurveTo(x0 + (mid - x0) * 0.75, y0, mid + lean - 5, top + 6, mid + lean, top);
    c.bezierCurveTo(mid + lean + 5, top + 6, x1 - (x1 - mid) * 0.75, y1, x1, y1);
    tops.push([mid + lean, top]);
  }
  c.quadraticCurveTo(R * 0.96, -h * 0.2, R * 0.86, 4);
  c.quadraticCurveTo(0, R * 0.5 + 6, -R * 0.86, 4);
  c.fill();
  // 뻥 뚫린 속(뒷벽이 비친다)
  c.save();
  c.globalCompositeOperation = 'destination-out';
  c.globalAlpha = 0.5 + 0.3 * k;
  c.beginPath();
  c.ellipse(0, -h * 0.3, wide * 0.8, R * 0.2 + h * 0.08, 0, 0, TAU);
  c.fill();
  c.restore();
  // 물결 끝에서 떨어져 나온 물방울
  tops.forEach(([x, y], i) => {
    if (k < 0.16) return;
    const q = (k - 0.16) / 0.84;
    c.beginPath();
    c.arc(x * (1.06 + 0.5 * q), y - 13 - 26 * Math.sin(q * 2.4) * (0.6 + 0.6 * penHash(i, 95)), (6.4 - 3 * q) * (0.6 + 0.6 * penHash(i, 97)), 0, TAU);
    c.fill();
  });
}, { rim: 7, glow: 10 });
export function caSplash(g, x, y, r, k, color, seed = 0) {
  if (k <= 0 || k >= 1) return;
  const was = g.globalAlpha;
  const s = (r / 74) * 1.12;
  g.globalAlpha = was * Math.min(1, (1 - k) * 2.6);
  liPut(g, caSplashFrame(color, Math.min(CA_SPLASH - 1, Math.floor(k * CA_SPLASH))), x, y - 46 * s, 250 * s, 200 * s, 0, seed > 1);
  g.globalAlpha = was;
}
// 솟기 전의 잔물결(우리 것이라 빨강이 아니다)
export function caRipple(g, x, y, r, k, color) {
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.globalAlpha = was * 0.55 * Math.min(1, k * 4);
  liDisc(g, x, y, r * (0.4 + 0.5 * k), [[0, liRgba(P[4], 0.85)], [0.5, liRgba(P[2], 0.5)], [1, liRgba(P[2], 0)]]);
  g.globalAlpha = was;
}

// ── 화산 ── (x, y) = 산 밑 가운데. 몸은 속성 색으로 달아오른 바위, 하얀 것은 용암
const caPeakBody = color => caBake(`peak|${color}`, 176, 136, 1.4, g => {
  const P = vxPalette(color);
  const shape = c => {
    c.beginPath();
    c.moveTo(-70, 40);
    c.bezierCurveTo(-46, 34, -34, 4, -25, -30);
    c.lineTo(-15, -25);
    c.lineTo(-5, -32);
    c.lineTo(6, -26);
    c.lineTo(16, -33);
    c.lineTo(25, -29);
    c.bezierCurveTo(34, 4, 46, 34, 70, 40);
    c.quadraticCurveTo(0, 56, -70, 40);
    c.closePath();
  };
  shape(g);
  for (const [w, q] of [[20, 0.1], [13, 0.16], [7, 0.4]]) {
    g.strokeStyle = liRgba(P[2], q);
    g.lineWidth = w;
    g.stroke();
  }
  const fill = g.createLinearGradient(0, -34, 0, 48);
  for (const [at, tone] of [[0, P[3]], [0.3, P[2]], [1, P[1]]]) fill.addColorStop(at, tone);
  g.fillStyle = fill;
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = liRgba(P[0], 0.42); // 그늘진 오른쪽 비탈
  g.beginPath();
  g.moveTo(8, -40);
  g.quadraticCurveTo(14, 8, 4, 60);
  g.lineTo(90, 60);
  g.lineTo(60, -40);
  g.fill();
  g.restore();
  // 용암 세 줄기와 분화구
  for (const [w, tone] of [[13, P[3]], [7.5, '#ffffff']]) {
    g.strokeStyle = tone;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(-12, -26);
    g.bezierCurveTo(-20, -8, -10, 4, -22, 24);
    g.moveTo(3, -27);
    g.bezierCurveTo(6, -8, -2, 8, 6, 34);
    g.moveTo(14, -27);
    g.bezierCurveTo(22, -12, 14, -2, 26, 14);
    g.stroke();
  }
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(0, -28, 22, 6, 0, 0, TAU);
  g.fill();
});
export function caVent(g, x, y, s, t, color, { grow = 1, boom = 0, alpha = 1 } = {}) {
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  const shake = boom > 0 ? Math.sin(t * 70) * 2.4 * boom : 0;
  const h = 130 * s * grow;
  g.drawImage(caPeakBody(color), x - 88 * s + shake, y - h * 0.84 + 6 * s, 176 * s, h);
  const top = y - h * 0.84 + 6 * s + h * 0.28;
  lyHalo(g, x + shake, top, (26 + 6 * Math.sin(t * 6) + 26 * boom) * s, P[2], (0.7 + 0.3 * boom) * alpha);
  // 연기 한 줄기
  if (boom <= 0) {
    const puff = vxPuffFrames(P[3]);
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.55 + i / 3) % 1;
      const w = (10 + 20 * k) * s;
      g.globalAlpha = was * alpha * 0.5 * Math.sin(k * Math.PI);
      g.drawImage(puff[Math.min(5, Math.floor(k * 6))], x + Math.sin(t * 2 + i * 2) * 5 * s - w / 2, top - k * 42 * s - w / 2, w, w);
    }
  }
  g.globalAlpha = was;
}
// 치솟는 불기둥(k = 0~1)
export function caErupt(g, x, y, r, k, t, color) {
  if (k <= 0 || k >= 1) return;
  const frames = vxBoomFrames(color);
  const was = g.globalAlpha;
  const h = r * 1.9 * easeOutCubic(Math.min(1, k * 2.4));
  for (let i = 0; i < 7; i++) {
    const q = i / 6;
    const s = r * (0.5 + 0.55 * q) * (1 - k * 0.3);
    g.globalAlpha = was * Math.min(1, (1 - k) * 2);
    g.save();
    g.translate(x + Math.sin(t * 13 + i * 2.2) * 5, y - h * q);
    g.rotate(i * 1.7 + t * 4);
    g.drawImage(frames[1 + Math.min(4, Math.floor(k * 5))], -s / 2, -s / 2, s, s);
    g.restore();
  }
  g.globalAlpha = was;
}
// 날아가는 불덩이(머리가 a 쪽)
export function caFireball(g, x, y, r, a, t, color, alpha = 1) {
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  liTail(g, r * 4.6, r * 0.92, P[3], P[2]);
  liTail(g, r * 2.6, r * 0.52, '#ffffff', P[4]);
  g.restore();
  g.save();
  g.translate(x, y);
  g.rotate(t * 9);
  const s = r * 3;
  g.drawImage(vxBoomFrames(color)[1 + (Math.floor(t * 16) % 2)], -s / 2, -s / 2, s, s);
  g.restore();
  g.globalAlpha = was;
}

// ── 불꽃놀이 ── 폭죽 하나 · 터진 꽃
export function caRocket(g, x, y, a, t, color, alpha = 1) {
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  lyHalo(g, x, y, 20, P[2], 0.7);
  g.save();
  g.translate(x, y);
  g.rotate(a);
  liTail(g, 58, 4.6, '#ffffff', P[2]);
  g.restore();
  g.fillStyle = P[4];
  for (let i = 0; i < 4; i++) {
    const k = (t * 3 + i / 4) % 1;
    g.globalAlpha = was * alpha * (1 - k);
    g.beginPath();
    g.arc(x - Math.cos(a) * (16 + k * 46) + Math.sin(i * 7 + t * 20) * 5, y - Math.sin(a) * (16 + k * 46) + Math.cos(i * 5 + t * 20) * 5, 1.9, 0, TAU);
    g.fill();
  }
  g.globalAlpha = was;
}
const caBloomSprite = (color, seed) => caBake(`bloom|${color}|${seed}`, 260, 260, 1.2, g => {
  const P = vxPalette(color);
  for (const [n, from, to, w, head, tail] of [[18, 46, 118, 3.8, '#ffffff', P[2]], [12, 20, 72, 3.2, P[4], P[2]]]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + penHash(i, 101 + seed) * 0.16 + (from < 30 ? 0.2 : 0);
      const far = to * (0.86 + 0.14 * penHash(i, 103 + seed));
      g.save();
      g.rotate(a);
      g.translate(far, 0);
      liTail(g, far - from, w, head, tail);
      g.restore();
    }
  }
});
export function caBloom(g, x, y, r, k, color, seed = 0) {
  if (k <= 0 || k >= 1) return;
  const was = g.globalAlpha;
  const s = r * 2.5 * (0.34 + 0.66 * easeOutCubic(Math.min(1, k * 1.5)));
  g.globalAlpha = was * Math.min(1, (1 - k) * 1.9);
  liPut(g, caBloomSprite(color, seed % 2), x, y + k * k * r * 0.16, s, s, seed);
  g.globalAlpha = was;
}

// ── 해와 달 ──
const caSunBody = color => liBody(`ca-sun|${color}`, 150, 150, 1.4, vxPalette(color), c => {
  c.beginPath();
  c.arc(0, 0, 33, 0, TAU);
  c.fill();
  for (let i = 0; i < 12; i++) {
    c.save();
    c.rotate((i / 12) * TAU);
    c.beginPath();
    c.moveTo(38, -7.4);
    c.quadraticCurveTo(46, -2, i % 2 ? 54 : 62, 0);
    c.quadraticCurveTo(46, 2, 38, 7.4);
    c.closePath();
    c.fill();
    c.restore();
  }
  caCut(c, 3);
  c.beginPath();
  c.arc(0, 0, 25, 0.6, 2.4);
  c.stroke();
}, { rim: 7, glow: 13 });
const caMoonOrb = color => liBody(`ca-orb|${color}`, 150, 150, 1.4, vxPalette(color), c => {
  c.rotate(-0.5);
  c.beginPath();
  c.arc(0, 0, 40, 0.86, TAU - 0.86);
  c.bezierCurveTo(6, -22, 6, 22, Math.cos(0.86) * 40, Math.sin(0.86) * 40);
  c.closePath();
  c.fill();
  // 달 품에 든 별
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU;
    const d = i % 2 ? 5.4 : 13;
    c.lineTo(24 + Math.cos(a) * d, Math.sin(a) * d);
  }
  c.closePath();
  c.fill();
}, { rim: 6, glow: 13 });
export function caOrb(g, x, y, r, t, sun, color, alpha = 1) {
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  lyHalo(g, x, y, r * 2.3, P[2], 0.5);
  const s = (r / 34) * 150;
  liPut(g, sun ? caSunBody(color) : caMoonOrb(color), x, y, s, s, sun ? t * 1.6 : Math.sin(t * 2) * 0.2);
  g.globalAlpha = was;
}

// ── 혜성 ── 머리가 a 쪽
export function caComet(g, x, y, r, a, t, color, alpha = 1, len = 1) {
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.globalAlpha = was * alpha;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalAlpha = was * alpha * 0.85;
  liTail(g, r * 9.5 * len, r * 0.86, P[2], P[2]);
  g.globalAlpha = was * alpha;
  for (const [dy, l, w] of [[-0.42, 6.8, 0.3], [0.5, 5.6, 0.24], [0.06, 8.2, 0.56]]) {
    g.save();
    g.translate(-r * 0.3, dy * r + Math.sin(t * 21 + dy * 9) * r * 0.06);
    liTail(g, r * l * len, r * w, '#ffffff', P[3]);
    g.restore();
  }
  g.restore();
  lyHalo(g, x, y, r * 2.4, P[2], 0.8 * alpha);
  g.save();
  g.translate(x, y);
  g.rotate(t * 7);
  const s = r * 3.5;
  g.drawImage(vxBoomFrames(color)[1 + (Math.floor(t * 18) % 2)], -s / 2, -s / 2, s, s);
  g.restore();
  g.globalAlpha = was;
}
// 바닥에 남은 불길: 혀 넷이 넘실댄다
export function caFlames(g, x, y, r, t, seed, color, alpha = 1) {
  if (alpha <= 0.02) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  lyHalo(g, x, y - 4, r * 1.15, P[2], 0.42 * alpha);
  // 가운데 큰 혀, 양옆 작은 혀. 뒤의 것부터 한 겹씩 그려 하나의 불로 보이게
  const spots = [[-0.5, -0.02, 0.66], [0.5, 0, 0.62], [0, -0.1, 1.05], [-0.24, 0.16, 0.8], [0.26, 0.18, 0.76]];
  for (const [m, tone, q] of [[1, P[2], 0.92], [0.66, P[3], 0.95], [0.34, '#ffffff', 1]]) {
    g.globalAlpha = was * alpha * q;
    g.fillStyle = tone;
    for (let i = 0; i < spots.length; i++) {
      const [ox, oy, big] = spots[i];
      const bx = x + ox * r;
      const by = y + oy * r;
      const h = r * big * (0.94 + 0.2 * Math.sin(t * 11 + seed + i * 2.1)) * (0.45 + 0.55 * m);
      const w = r * 0.3 * big * m;
      const lean = Math.sin(t * 7 + seed + i * 1.3) * r * 0.16;
      g.beginPath();
      g.moveTo(bx - w, by - w * 0.3);
      g.bezierCurveTo(bx - w * 1.15, by - h * 0.42, bx - w * 0.3 + lean * 0.5, by - h * 0.55, bx + lean, by - h);
      g.bezierCurveTo(bx + w * 0.5 + lean * 0.4, by - h * 0.6, bx + w * 1.25, by - h * 0.4, bx + w, by - w * 0.3);
      g.quadraticCurveTo(bx, by + w * 0.95, bx - w, by - w * 0.3);
      g.fill();
    }
  }
  g.globalAlpha = was;
}

// 구울 것을 한가할 때 미리 굽는다(처음 진화하는 순간 끊기지 않게). 하나 구우면 true
const CA_BODIES = Object.freeze({
  swatter: [caHandBody], coil: [c => caDragonHead(c, 0), c => caDragonHead(c, 1)], spray: [caTruckBody, caFogSprite], boomerang: [caMoonBody], flail: [caClubBody], gong: [caBellBody], bubble: [caWhaleBody, ...Array.from({ length: CA_SPLASH }, (_, f) => c => caSplashFrame(c, f))], landmine: [caPeakBody], firefly: [c => caBloomSprite(c, 0), c => caBloomSprite(c, 1)], orbit: [caSunBody, caMoonOrb],
});
const caReady = new Set();
export function caWarm(weapon, color) {
  const list = CA_BODIES[weapon] || [];
  for (let i = 0; i < list.length; i++) {
    const key = `${weapon}|${color}|${i}`;
    if (caReady.has(key)) continue;
    caReady.add(key);
    list[i](color);
    return true;
  }
  return false;
}
