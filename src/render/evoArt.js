// v0.30 진화한 무기의 그림 조각(이름 · 한 줄은 core/kit.js KIT_EVOLVED). 진화하면 모양부터 다른 물건이 된다.
// v0.31 함께 쓰는 무기 열셋은 castArt.js가 그린다(용 · 고래 · 화산 …). 여기에는 캐릭터 무기의 진화와, 모든 진화의 아이콘(EV_ICON)이 있다.
// 같은 조각을 판 안(evoFx · formFx) · 카드 그림(evoScenes) · 아이콘(kitIcon)이 함께 쓴다.
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { eaBake, eaGlow, eaPut } from './emberArt.js';
import { penBlob, penCurve, penDot, penFigure, penLine, penOnly, penPart } from './pen.js';
import { taColor, taFleck } from './toolArt.js';
import { vxPalette } from './vfxArt.js';

export const EV_RIM = '#fff1c2';
const evFigure = (g, draw, line = 2.4, rim = 1.7) => penFigure(g, draw, line, rim, EV_RIM);
const evColor = el => taColor(el) || '#ffd25a';

// ───────── 자취 ─────────
// 지나간 자리: 끝이 가늘어지는 굵은 띠(점 목록, 오래된 것부터)
export function evTrail(g, pts, width, el, alpha = 1) {
  if (pts.length < 3) return;
  const P = vxPalette(evColor(el));
  g.save();
  for (const [w, color, q] of [[1, P[1], 0.42], [0.7, P[2], 0.8], [0.26, P[4], 0.95]]) {
    g.globalAlpha = alpha * q;
    g.fillStyle = color;
    g.beginPath();
    for (let side = 0; side < 2; side++) {
      for (let j = 0; j < pts.length; j++) {
        const i = side ? pts.length - 1 - j : j;
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[Math.min(pts.length - 1, i + 1)];
        const d = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
        const half = (i / (pts.length - 1)) * width * w * (side ? -1 : 1);
        const px = pts[i].x - ((p1.y - p0.y) / d) * half;
        const py = pts[i].y + ((p1.x - p0.x) / d) * half;
        if (!side && !j) g.moveTo(px, py); else g.lineTo(px, py);
      }
    }
    g.closePath();
    g.fill();
  }
  g.restore();
}

// ───────── 별똥 ─────────
const evRockSprite = () => eaBake('ev-rock', 60, 60, 2.4, c => evFigure(c, () => {
  penPart(c, '#a5735c', p => penCurve(p, [[-18, 3], [-13, -14], [2, -19, 1], [16, -12], [20, 4, 1], [10, 18], [-8, 18, 1]]), { shade: '#5a3638', light: '#ffcf9c', sx: 7, sy: 7, lx: 3, ly: 3.4, line: 1 });
  penOnly(() => { for (const [px, py, r] of [[-5, -4, 4.4], [8, 4, 3.4], [-3, 10, 2.6]]) { penDot(c, '#4a2a30', px, py, r); penDot(c, '#c98f70', px + 0.8, py + 1.2, r * 0.62); } });
}, 2.2, 1.6));
// 오른쪽 위에서 비스듬히 떨어진다. k = 0~1(1 = 땅), far = 떨어지는 길이 배율(카드 그림은 짧게)
export function evRock(g, x, y, r, k, t, seed = 0, el = null, far = 1) {
  if (k <= 0 || k >= 1) return;
  const P = vxPalette(el ? taColor(el) : '#ff9a3c');
  const q = 1 - k * k;
  const px = x + q * 150 * far;
  const py = y - q * 330 * far;
  const s = r * (0.75 + 0.25 * k);
  const ux = 0.414;
  const uy = -0.91;
  g.save();
  g.lineCap = 'round';
  for (const [w, len, color, a] of [[1.5, 5.4, P[1], 0.55], [1.05, 4.4, P[2], 0.9], [0.45, 3, P[4], 0.95]]) {
    g.globalAlpha = a * Math.min(1, k * 5);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(px - uy * s * w * 0.62, py + ux * s * w * 0.62);
    g.quadraticCurveTo(px + ux * s * len * 0.5 + uy * s * 0.2, py + uy * s * len * 0.5, px + ux * s * len, py + uy * s * len);
    g.quadraticCurveTo(px + ux * s * len * 0.5 - uy * s * 0.2, py + uy * s * len * 0.5, px + uy * s * w * 0.62, py - ux * s * w * 0.62);
    g.closePath();
    g.fill();
  }
  g.restore();
  eaGlow(g, P[2], px, py, s * 2.2, 0.8);
  eaPut(g, evRockSprite(), px, py, s * 2.3, s * 2.3, t * 5 + seed);
  if (el) taFleck(g, el, px + ux * s * 3.2, py + uy * s * 3.2, s * 0.6, t, seed);
}

// ───────── 광선 ─────────
const evRaySprite = el => eaBake(`ev-ray${el || ''}`, 256, 72, 1.5, c => {
  const P = vxPalette(taColor(el) || 'gold');
  const beam = (half0, half1, color, alpha) => {
    const grad = c.createLinearGradient(-128, 0, 128, 0);
    grad.addColorStop(0, color);
    grad.addColorStop(0.78, color);
    grad.addColorStop(1, `${color}00`);
    c.globalAlpha = alpha;
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(-128, -half0); c.lineTo(128, -half1); c.lineTo(128, half1); c.lineTo(-128, half0); c.closePath();
    c.fill();
  };
  beam(9, 34, P[1], 0.3);
  beam(7, 26, P[2], 0.55);
  beam(5, 17, P[3], 0.85);
  beam(2.6, 8, '#ffffff', 0.95);
  c.globalAlpha = 1;
});
// 앞뒤 두 줄기. a = 지금 각도
export function evBeams(g, x, y, a, length, width, t, el = null, alpha = 1, from = 14) {
  if (alpha <= 0.02) return;
  const ray = evRaySprite(el);
  for (const side of [0, Math.PI]) {
    g.save();
    g.globalAlpha *= alpha * (0.92 + 0.08 * Math.sin(t * 30));
    g.translate(x, y);
    g.rotate(a + side);
    g.drawImage(ray, from, -width * 0.82, length * 1.08 - from, width * 1.64);
    g.restore();
    for (let i = 0; i < 4; i++) {
      const q = (t * 1.7 + i * 0.26) % 1;
      const d = from + q * (length - from);
      const off = Math.sin(i * 4.1 + t * 6) * width * 0.34 * (0.4 + q * 0.6);
      const px = x + Math.cos(a + side) * d - Math.sin(a + side) * off;
      const py = y + Math.sin(a + side) * d + Math.cos(a + side) * off;
      if (el) taFleck(g, el, px, py, clamp(width * (0.1 + 0.07 * q), 2, 9), t, i, alpha * (1 - q * 0.4));
    }
  }
}

// ───────── 분수 ─────────
// 바닥에서 솟구치는 기둥. k = 0~1, h = 높이
export function evFountain(g, x, y, r, h, k, t, el = null) {
  if (k <= 0 || k >= 1) return;
  const P = vxPalette(el ? taColor(el) : '#ff8a2c');
  const out = clamp((k - 0.5) / 0.5, 0, 1);
  const tall = h * easeOutCubic(clamp(k / 0.22, 0, 1)) * (1 - 0.18 * out);
  const w = r * 0.42 * (1 - 0.7 * out);
  eaGlow(g, P[2], x, y - tall * 0.4, r * 1.3 + tall * 0.2, 0.5 * (1 - out));
  g.save();
  // 바닥에 퍼지는 물결 하나
  g.globalAlpha = (1 - out) * 0.9;
  g.strokeStyle = P[2];
  g.lineWidth = 5 * (1 - k) + 1.4;
  g.beginPath();
  g.ellipse(x, y, r * (0.5 + 0.5 * easeOutCubic(k)), r * 0.44 * (0.5 + 0.5 * easeOutCubic(k)), 0, 0, TAU);
  g.stroke();
  g.globalAlpha = 1 - out * out;
  const column = (wide, top) => {
    const sway = Math.sin(t * 13) * w * 0.12;
    g.beginPath();
    g.moveTo(x - w * wide * 1.5, y + 2);
    g.bezierCurveTo(x - w * wide * 0.7, y - top * 0.3, x - w * wide * 0.6 + sway, y - top * 0.72, x - w * wide * 0.5, y - top);
    g.quadraticCurveTo(x + sway, y - top * 1.1, x + w * wide * 0.5, y - top);
    g.bezierCurveTo(x + w * wide * 0.6 + sway, y - top * 0.72, x + w * wide * 0.7, y - top * 0.3, x + w * wide * 1.5, y + 2);
    g.quadraticCurveTo(x, y + w * 0.5, x - w * wide * 1.5, y + 2);
    g.closePath();
  };
  // 양옆으로 휘어 떨어지는 줄기 넷(기둥 뒤에 먼저)
  g.lineCap = 'round';
  const fall = clamp((k - 0.1) / 0.34, 0, 1);
  if (fall > 0) for (const [reach, drop, wide] of [[1.5, 0.62, 0.46], [0.95, 0.86, 0.4]]) {
    for (const side of [-1, 1]) {
      const ex = x + side * w * 2.5 * reach * fall;
      const ey = y - tall * (1 - drop * fall * fall);
      for (const [q, color] of [[1, P[1]], [0.62, P[2]], [0.26, P[4]]]) {
        g.strokeStyle = color;
        g.lineWidth = Math.max(0.8, w * wide * 1.9 * q);
        g.beginPath();
        g.moveTo(x + side * w * 0.2, y - tall * 0.9);
        g.quadraticCurveTo(x + side * w * 1.9 * reach * fall, y - tall * 1.2, ex, ey);
        g.stroke();
      }
    }
  }
  for (const [wide, top, color] of [[1, 1, P[1]], [0.74, 0.97, P[2]], [0.44, 0.92, P[3]], [0.18, 0.86, '#ffffff']]) {
    column(wide, tall * top);
    g.fillStyle = color;
    g.fill();
  }
  g.restore();
  // 흩어지는 방울 여섯
  for (let i = 0; i < 6; i++) {
    const q = clamp(k * 1.5 - 0.3 - (i % 3) * 0.08, 0, 1);
    if (q <= 0 || q >= 1) continue;
    const side = i % 2 ? 1 : -1;
    const d = r * (0.5 + (i >> 1) * 0.42) * (0.55 + 0.75 * q);
    taFleck(g, el || 'flame', x + side * d, y - tall * (0.98 - 0.12 * (i >> 1)) - Math.sin(q * 2.2) * tall * 0.16 + q * q * tall * 0.8, clamp(r * 0.15, 2.6, 7) * (1 - q * 0.4), t, i, 1 - q);
  }
}

// ───────── 박격포 ─────────
const evShellSprite = el => eaBake(`ev-shell${el || ''}`, 40, 40, 3, c => {
  const P = vxPalette(evColor(el));
  evFigure(c, () => {
    penBlob(c, '#454e6c', 0, 0, 13, 13, 0, { shade: '#22283c', light: '#a4b2d4', sx: 4, sy: 4.6, line: 0 });
    penOnly(() => { penLine(c, P[2], 4.4, p => p.ellipse(0, 0, 13, 4.6, 0.5, 0.1, Math.PI - 0.1)); penDot(c, '#ffffff', -5, -6, 2.8, 1.8, -0.7); });
  }, 2.2, 1.4);
});
export function evShell(g, x, y, r, t, el = null) {
  eaGlow(g, evColor(el), x, y, r * 2.6, 0.8);
  eaPut(g, evShellSprite(el), x, y, r * 3, r * 3, t * 8);
  if (el) taFleck(g, el, x, y - r * 1.5, r * 0.8, t, 1);
}

// ───────── 아이콘 · 진화하는 순간 ─────────
// 하얀 그림자: 바뀌는 동안 옛 모습과 새 모습이 번갈아 비친다. source = 구운 캔버스
const evWhites = new Map();
export function evWhite(source) {
  let canvas = evWhites.get(source);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const g = canvas.getContext('2d');
  // 둘레의 번진 빛까지 하얘지지 않게 진한 데만 남긴다(세 번 겹쳐 먹선이 선명해지고, 번짐은 옅은 채로 둔다)
  g.drawImage(source, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  evWhites.set(source, canvas);
  return canvas;
}
