// v0.30 진화한 무기의 그림 조각(이름 · 한 줄은 core/kit.js KIT_EVOLVED). 진화하면 모양부터 다른 물건이 된다.
// v0.31 함께 쓰는 무기 열셋은 castArt.js가 그린다(용 · 고래 · 화산 …). 여기에는 캐릭터 무기의 진화와, 모든 진화의 아이콘(EV_ICON)이 있다.
// 같은 조각을 판 안(evoFx · formFx) · 카드 그림(evoScenes) · 아이콘(kitIcon)이 함께 쓴다.
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { buHouse, buTrain } from './buildArt.js';
import { caBell, caBloom, caClub, caComet, caDragon, caFireball, caFog, caHands, caHula, caMoon, caOrb, caStorm, caTruck, caVent, caWhale } from './castArt.js';
import { chAurora, chCradle, chFlower, chMeadow, chPhoenix, chPost, chSew, chSpear, chSpiritPut, chSteel, chSunflower } from './charArt.js';
import { eaBake, eaGlow, eaPut } from './emberArt.js';
import { liArc } from './lightArt.js';
import { PEN_INK, penBlob, penCurve, penDot, penFigure, penLimb, penLine, penOnly, penPart } from './pen.js';
import { taAura, taColor, taFleck } from './toolArt.js';
import { vxPalette } from './vfxArt.js';

export const EV_RIM = '#fff1c2';
const evFigure = (g, draw, line = 2.4, rim = 1.7) => penFigure(g, draw, line, rim, EV_RIM);
const evColor = el => taColor(el) || '#ffd25a';
// 속성 색으로 빛나는 구슬(왕관 · 바퀴통 · 눈): 구운 그림 위에 매번 얹는다
function evGem(g, el, x, y, r, glow = 1) {
  const P = vxPalette(evColor(el));
  if (glow > 0) eaGlow(g, P[2], x, y, r * 3.4, 0.9 * glow);
  g.fillStyle = PEN_INK;
  g.beginPath(); g.arc(x, y, r + Math.max(0.8, r * 0.26), 0, TAU); g.fill();
  g.fillStyle = P[2];
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.fillStyle = P[4];
  g.beginPath(); g.arc(x - r * 0.3, y - r * 0.32, r * 0.42, 0, TAU); g.fill();
}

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

// ───────── 가시덩굴 ─────────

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
const evMortarBase = () => eaBake('ev-mortar-base', 84, 60, 2.6, c => evFigure(c, () => {
  penPart(c, '#a8683a', p => { p.moveTo(-26, -4); p.lineTo(26, -4); p.lineTo(31, 14); p.lineTo(-31, 14); p.closePath(); }, { shade: '#613620', light: '#eeb07a', sx: 4, sy: 4, line: 1.2 });
  for (const px of [-23, 23]) {
    penBlob(c, '#7c4828', px, 12, 12, 12, 0, { shade: '#452214', light: '#d6935c', sx: 3, sy: 3, line: 1.1 });
    penOnly(() => { penLine(c, 'rgba(255,214,160,0.7)', 1.8, p => { p.moveTo(px - 8, 12); p.lineTo(px + 8, 12); p.moveTo(px, 4); p.lineTo(px, 20); }); });
    penBlob(c, '#ffcb4a', px, 12, 3.6, 3.6, 0, { shade: '#b9731c', line: 0.8 });
  }
}, 2.4, 1.6));
const evMortarBarrel = () => eaBake('ev-mortar', 84, 60, 2.6, c => evFigure(c, () => {
  penPart(c, '#66729a', p => { p.moveTo(-18, -12); p.quadraticCurveTo(-29, 0, -18, 12); p.lineTo(22, 16); p.lineTo(22, -16); p.closePath(); }, { shade: '#343c58', light: '#c2cdec', sx: 2, sy: 7, lx: 1.4, ly: 3, line: 1.2 });
  penPart(c, '#ffc63e', p => p.roundRect(-7, -14.4, 7, 28.8, 2), { shade: '#b0701a', light: '#fff3b0', sx: 1, sy: 7, line: 1 });
  penPart(c, '#ffc63e', p => p.roundRect(19, -19, 9.4, 38, 4), { shade: '#b0701a', light: '#fff3b0', sx: 1.4, sy: 9, line: 1.2 });
  penBlob(c, '#1a1224', 28.4, 0, 3.6, 14.4, 0, { line: 0.8 });
}, 2.4, 1.6));
// 발(땅)이 (x, y). aim = 겨눈 각(위로 들린다), kick = 막 쏘았다(1 → 0)
export function evMortar(g, x, y, s, aim, kick, t, el = null) {
  const P = vxPalette(evColor(el));
  eaGlow(g, P[2], x, y - 18 * s, 46 * s, 0.4 + 0.5 * kick);
  const flip = Math.cos(aim) < 0;
  g.save();
  g.translate(x, y - 12 * s);
  if (flip) g.scale(-1, 1);
  g.save();
  g.translate(-3 * s - kick * 5 * s, -14 * s + kick * 3 * s);
  g.rotate(-0.86 + 0.12 * kick);
  g.drawImage(evMortarBarrel(), -42 * s * (1 - 0.1 * kick), -30 * s * (1 + 0.1 * kick), 84 * s * (1 - 0.1 * kick), 60 * s * (1 + 0.1 * kick));
  g.restore();
  g.drawImage(evMortarBase(), -42 * s, -28 * s, 84 * s, 60 * s);
  g.restore();
  if (el) {
    evGem(g, el, x + (flip ? 3 : -3) * s, y - 15 * s, 5 * s, 0.5 + 0.5 * kick);
    taAura(g, el, x, y - 20 * s, 27 * s, t, x * 0.1, 3);
  }
}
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

// ───────── 장승 ─────────
const evJangSprite = () => eaBake('ev-jang', 84, 150, 2.4, c => evFigure(c, () => {
  c.save();
  c.translate(0, 70); // 발이 (0, 0)
  // 몸통
  penPart(c, '#b9753e', p => { p.moveTo(-19, 0); p.lineTo(-22, -84); p.quadraticCurveTo(0, -94, 22, -84); p.lineTo(19, 0); p.quadraticCurveTo(0, 6, -19, 0); p.closePath(); }, {
    shade: '#6c3a22', light: '#f3bb80', sx: 9, sy: 3, lx: 3, ly: 3, line: 1.3,
    inside: g => { penLine(g, 'rgba(90,46,24,0.5)', 1.6, p => { for (const px of [-12, -3, 8]) { p.moveTo(px, -30); p.quadraticCurveTo(px + 2, -14, px, 4); } }); },
  });
  // 가슴의 검은 팻말
  penPart(c, '#2c2236', p => p.roundRect(-8, -28, 16, 25, 3), { shade: '#1a1222', light: '#6a5a80', line: 1 });
  penOnly(() => { for (const py of [-22, -15.6, -9.2]) penLine(c, '#ffe08a', 2, p => { p.moveTo(-4, py); p.lineTo(4, py); }); });
  // 모자
  penPart(c, '#3d3350', p => { p.moveTo(-33, -86); p.quadraticCurveTo(0, -99, 33, -86); p.quadraticCurveTo(35, -80, 28, -80); p.quadraticCurveTo(0, -90, -28, -80); p.quadraticCurveTo(-35, -80, -33, -86); p.closePath(); }, { shade: '#211a30', light: '#8a7aa8', sx: 3, sy: 2, line: 1.2 });
  penPart(c, '#4a3d62', p => { p.moveTo(-16, -92); p.lineTo(-13, -116); p.quadraticCurveTo(0, -122, 13, -116); p.lineTo(16, -92); p.quadraticCurveTo(0, -98, -16, -92); p.closePath(); }, { shade: '#241c36', light: '#9a8aba', sx: 5, sy: 2, line: 1.2 });
  // 눈썹 · 코 · 이빨
  for (const q of [-1, 1]) penPart(c, '#2c1a26', p => { p.moveTo(q * 3, -70); p.quadraticCurveTo(q * 12, -82, q * 21, -76); p.lineTo(q * 19, -70); p.quadraticCurveTo(q * 11, -75, q * 4, -65); p.closePath(); }, { line: 0.8 });
  for (const q of [-1, 1]) penBlob(c, '#fff6dc', q * 10, -62, 7.4, 7, 0, { shade: '#d8c39a', line: 1.2 });
  penPart(c, '#d08a4e', p => { p.moveTo(-3, -62); p.quadraticCurveTo(-9, -46, -7, -44); p.quadraticCurveTo(0, -39, 7, -44); p.quadraticCurveTo(9, -46, 3, -62); p.closePath(); }, { shade: '#8a4c28', light: '#ffd29a', sx: 3, sy: 2.4, line: 1.1 });
  penPart(c, '#3a1420', p => { p.moveTo(-16, -40); p.quadraticCurveTo(0, -34, 16, -40); p.quadraticCurveTo(15, -29, 0, -29.6); p.quadraticCurveTo(-15, -29, -16, -40); p.closePath(); }, { line: 1.2 });
  penOnly(() => { for (const px of [-11, -4, 3, 10]) { c.fillStyle = '#fffbea'; c.beginPath(); c.roundRect(px - 2.6, -38 + (1 - (px / 14) ** 2) * 1.8, 5.6, 5.4, 1.2); c.fill(); } });
  c.restore();
}, 2.6, 1.8));
// 발이 (x, y). pulse = 막 뿜었다(1 → 0)
export function evJangseung(g, x, y, s, t, el = null, pulse = 0) {
  const P = vxPalette(evColor(el));
  eaGlow(g, P[2], x, y - 54 * s, 62 * s, 0.45 + 0.5 * pulse);
  const grow = 1 + 0.07 * pulse;
  g.drawImage(evJangSprite(), x - 42 * s * (2 - grow), y - 145 * s * grow, 84 * s * (2 - grow), 150 * s * grow);
  for (const q of [-1, 1]) evGem(g, el, x + q * 10 * s, y - 62 * s * grow, 3.7 * s, 0.6 + 0.4 * Math.sin(t * 5) ** 2);
  if (el) taAura(g, el, x, y - 56 * s, 34 * s, t, x * 0.1, 4);
}

// ───────── 로봇 ─────────
const evRobotFoot = () => eaBake('ev-robot-foot', 34, 30, 3, c => evFigure(c, () => {
  penPart(c, '#8f9bbd', p => p.roundRect(-4, -12, 9, 13, 3), { shade: '#56607f', light: '#dfe6f8', sx: 2.4, sy: 1, line: 0.9 });
  penPart(c, '#e2a23a', p => { p.moveTo(-9, 10); p.quadraticCurveTo(-9, -1, 1, -1); p.quadraticCurveTo(12, 0, 13, 10); p.closePath(); }, { shade: '#96581a', light: '#fff0a8', sx: 3, sy: 2.6, line: 1 });
}, 2.2, 1.4));
const evRobotFist = () => eaBake('ev-robot-fist', 34, 34, 3, c => evFigure(c, () => {
  penBlob(c, '#e2a23a', 0, 0, 10, 10, 0, { shade: '#96581a', light: '#fff0a8', sx: 3, sy: 3.4, line: 1 });
  penOnly(() => penLine(c, 'rgba(110,60,16,0.8)', 1.6, p => { p.moveTo(-3, 3); p.lineTo(-3, 8); p.moveTo(2, 4); p.lineTo(2, 9); }));
}, 2.2, 1.4));
const evRobotBody = () => eaBake('ev-robot', 100, 120, 2.6, c => evFigure(c, () => {
  c.save();
  c.translate(0, 46); // 엉덩이가 (0, 0)
  // 몸통: 나무통에 쇠 띠
  penPart(c, '#bf7c42', p => { p.moveTo(-19, 0); p.bezierCurveTo(-28, -12, -28, -28, -20, -40); p.lineTo(20, -40); p.bezierCurveTo(28, -28, 28, -12, 19, 0); p.closePath(); }, {
    shade: '#6f3e22', light: '#f6c58a', sx: 9, sy: 3, lx: 3, ly: 2.6, line: 1.3,
    inside: g => {
      penLine(g, 'rgba(94,50,26,0.55)', 1.5, p => { for (const px of [-13, -4, 6, 15]) { p.moveTo(px * 0.8, -42); p.quadraticCurveTo(px * 1.25, -20, px * 0.8, 2); } });
      for (const py of [-33, -7]) for (const [w, color] of [[8, '#2c3044'], [5.6, '#96a3c6'], [1.8, '#e8eefc']]) penLine(g, color, w, p => { p.moveTo(-30, py); p.quadraticCurveTo(0, py + 4, 30, py); });
    },
  });
  // 머리: 등불 얼굴
  penPart(c, '#8d99bc', p => p.roundRect(-4, -48, 8, 9, 2), { shade: '#56607f', line: 0.9 });
  penPart(c, '#a4b0d2', p => p.roundRect(-20, -80, 40, 34, 10), { shade: '#5c6888', light: '#f0f4ff', sx: 5, sy: 5, lx: 2.6, ly: 2.6, line: 1.3 });
  penPart(c, '#2a2238', p => p.roundRect(-14.6, -73, 29.2, 19, 6), { shade: '#171022', line: 1 });
  penLimb(c, '#8d99bc', 3, p => { p.moveTo(0, -80); p.lineTo(0, -89); }, { inner: 0.8 });
  for (const q of [-1, 1]) penBlob(c, '#ffc63e', q * 21.4, -63, 3.6, 6, 0, { shade: '#b0701a', light: '#fff3b0', line: 0.9 });
  c.restore();
}, 2.6, 1.8));
// 발이 (x, y). walk = 걸음(0~1 되풀이, null이면 서 있다), stomp = 막 밟았다(1 → 0)
export function evRobot(g, x, y, s, t, el = null, { walk = null, flip = false, stomp = 0 } = {}) {
  const P = vxPalette(evColor(el));
  const w = walk === null ? 0 : walk * TAU;
  const lift = q => (walk === null ? 0 : Math.max(0, Math.sin(w + q)) * 9);
  const swing = q => (walk === null ? 0 : Math.cos(w + q) * 8);
  const bob = walk === null ? Math.sin(t * 3) * 0.8 : Math.abs(Math.sin(w)) * 4 - 2;
  const squat = stomp * 6;
  eaGlow(g, P[2], x, y - 40 * s, 48 * s, 0.35 + 0.5 * stomp);
  g.save();
  g.translate(x, y);
  if (flip) g.scale(-1, 1);
  g.scale(s, s);
  const foot = (px, q) => g.drawImage(evRobotFoot(), px + swing(q) - 17, -10 - lift(q) - 15, 34, 30);
  const arm = (px, q, back) => {
    const hx = px + swing(q) * 0.9 + (stomp ? -4 : 0);
    const hy = -26 - bob + squat - Math.abs(swing(q)) * 0.3 - stomp * 14;
    g.strokeStyle = PEN_INK;
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(px * 0.82, -46 - bob + squat); g.lineTo(hx, hy); g.stroke();
    g.strokeStyle = back ? '#5f6a8a' : '#96a3c6';
    g.lineWidth = 5.4;
    g.stroke();
    g.drawImage(evRobotFist(), hx - 15, hy - 15, 30, 30);
  };
  arm(24, 0, true);
  foot(-9, 0);
  foot(9, Math.PI);
  g.drawImage(evRobotBody(), -50 * (1 + stomp * 0.05), -12 - 46 - 60 - bob + squat, 100 * (1 + stomp * 0.05), 120);
  arm(-24, Math.PI, false);
  // 눈: 속성 색
  for (const q of [-1, 1]) {
    g.fillStyle = P[2];
    g.beginPath(); g.ellipse(q * 6.6, -75.6 - bob + squat, 3.6, stomp > 0.3 ? 2 : 4.6, 0, 0, TAU); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(q * 6.6 - 1, -77 - bob + squat, 1.4, 0, TAU); g.fill();
  }
  g.restore();
  evGem(g, el, x, y - (101 + bob - squat) * s, 4 * s, 0.7);
  if (el) taAura(g, el, x, y - 48 * s, 33 * s, t, x * 0.1, 3);
}

// ───────── 아이콘 · 진화하는 순간 ─────────
// 64×64 칸에 진화한 모습 하나(가운데 32, 32). 가방 · 카드 · 등대 위 표시 · 진화 연출이 같은 그림을 쓴다. t = 움직이는 때
// 함께 쓰는 무기 열셋은 판 안과 같은 castArt.js의 빛 모양이다
const evGlowBack = (g, el, r = 30) => { eaGlow(g, evColor(el), 32, 32, r * 1.25, 0.9); };
const evDragonSeg = (() => { // 똬리를 튼 용: 머리(오른쪽 위) → 가슴이 아래로 돌아 꼬리가 왼쪽 위로
  const seg = [];
  for (let i = 0; i < 11; i++) {
    const a = -0.5 + i * 0.44;
    const d = 17 + i * 0.35;
    seg.push({ x: 30 + Math.cos(a) * d, y: 34 + Math.sin(a) * d * 0.92 });
  }
  return seg;
})();
const evIn = (g, x, y, s, draw) => { g.save(); g.translate(x, y); g.scale(s, s); draw(); g.restore(); };
const EV_TRACK = Object.freeze({ path: Object.freeze([-200, 24, 200, -24]), long: 402.9, s: 201 }); // 아이콘 속 기관차가 선 철길(왼쪽 아래 → 오른쪽 위)
export const EV_ICON = Object.freeze({
  swatter: (g, t, el) => caHands(g, 32, 34, 22, 24, 1, evColor(el)),
  coil: (g, t, el) => caDragon(g, evDragonSeg, -0.12, t, evColor(el), { s: 0.42 }),
  spray(g, t, el) {
    caFog(g, 13, 44, 11, t, 1, evColor(el));
    caFog(g, 6, 40, 8, t, 2, evColor(el));
    caTruck(g, 35, 49, 0.27, t, 1, evColor(el));
  },
  top: (g, t, el) => caStorm(g, 32, 56, 21, 47, t, evColor(el)),
  boomerang: (g, t, el) => caMoon(g, 30, 33, 24, -0.55, 0, evColor(el), 1, 0),
  hoop(g, t, el) {
    g.save();
    g.translate(32, 32);
    g.scale(0.44, 0.44);
    caHula(g, 0, 0, 50, t, evColor(el));
    g.restore();
  },
  flail(g, t, el) {
    g.save();
    g.translate(32, 32);
    g.rotate(0.62);
    caClub(g, 33, 23, 21, 0, 1, evColor(el));
    g.restore();
  },
  gong: (g, t, el) => caBell(g, 32, 33, 0.33, -9, evColor(el)),
  bubble: (g, t, el) => caWhale(g, 33, 36, 0.205, -0.3, t, evColor(el)),
  landmine(g, t, el) {
    const c = evColor(el);
    caVent(g, 32, 56, 0.36, t, c, { boom: 0.5 });
    for (const [x, y, a] of [[15, 21, -2.2], [32, 11, -1.57], [49, 20, -0.95]]) caFireball(g, x, y, 4.2, a, t, c);
  },
  firefly(g, t, el) {
    caBloom(g, 36, 28, 23, 0.4, evColor(el), 1);
    caBloom(g, 16, 47, 12, 0.4, evColor(el), 0);
  },
  orbit(g, t, el) {
    caOrb(g, 23, 25, 11.5, t, true, evColor(el));
    caOrb(g, 45, 44, 10.5, t, false, evColor(el));
  },
  meteor: (g, t, el) => caComet(g, 43, 43, 10.5, 0.76, t, evColor(el), 1, 0.52),
  split(g, t, el) {
    evGlowBack(g, el);
    g.save();
    g.beginPath(); g.rect(0, 0, 64, 64); g.clip();
    evBeams(g, 32, 32, -0.62 + t * 0.8, 33, 17, t, el, 1, 3);
    g.restore();
    evGem(g, el, 32, 32, 7, 1);
  },
  scatter: (g, t, el) => chSunflower(g, 32, 32, 27, -0.5, 1, 0.4, evColor(el)),
  snipe: (g, t, el) => evIn(g, 29, 35, 0.3, () => chSpear(g, 0, 0, -0.86, 1, evColor(el), 1, 0.4)),
  pong(g, t, el) {
    const c = evColor(el);
    evIn(g, 32, 33, 0.4, () => { for (const [x, y] of [[-34, -22], [34, -22], [0, 42]]) chPost(g, x, y, 1, 1, c); chSteel(g, 2, 2, 17, 5, -5, c); });
  },
  twin(g, t, el) {
    const c = evColor(el);
    liArc(g, 32, 34, 23, 2.4, 6.6, 9, vxPalette(c), 0.95);
    chSpiritPut(g, 'pio', 'i0', 33, 56, 0.84, c, false, 1, true);
  },
  silk(g, t, el) {
    const pts = [];
    for (let i = 0; i <= 26; i++) pts.push({ x: 6 + i * 2, y: 49 + Math.sin(i * 0.3) * 6 });
    chAurora(g, pts, 42, t + 0.4, evColor(el), 1);
  },
  blaze(g, t, el) {
    const c = evColor(el);
    chMeadow(g, 32, 36, 25, c, 0.9);
    for (const [x, y, s, i] of [[32, 27, 0.44, 0], [17, 36, 0.4, 1], [47, 36, 0.4, 2], [32, 47, 0.52, 3]]) chFlower(g, x, y, s, 1, t, i, c);
  },
  needle: (g, t, el) => chSew(g, 44, 50, 0.215, 0, 1, evColor(el)),
  lasso: (g, t, el) => evIn(g, 32, 33, 0.42, () => chCradle(g, 0, 0, 54, -Math.PI / 2, 7, 7, 0, t, evColor(el))),
  kite: (g, t, el) => chPhoenix(g, 36, 36, 0.19, -0.3, 1, t, evColor(el)),
  anvil: (g, t, el) => buHouse(g, 32, 49, 24, 0, evColor(el)),
  cart: (g, t, el) => evIn(g, 28, 38, 0.5, () => buTrain(g, EV_TRACK, 1, 0, 30, t, evColor(el))),
  turret: (g, t, el) => evMortar(g, 31, 48, 0.68, 0, 0.2 + 0.2 * Math.sin(t * 7), t, el),
  totem: (g, t, el) => evJangseung(g, 32, 61, 0.42, t, el, 0.2),
  scarecrow: (g, t, el) => evRobot(g, 32, 60, 0.51, t, el, { walk: (t * 0.9) % 1 }),
});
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
// 그림 하나를 64칸 기준 배율 s로 (x, y)를 가운데 두고 그린다
export function evShow(g, weapon, x, y, s, t, el) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.translate(-32, -32);
  EV_ICON[weapon](g, t, el);
  g.restore();
}
