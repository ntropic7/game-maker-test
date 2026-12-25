// v0.29 사물 그림(설계 docs/art/afterlight-v029-art-direction.md §4): 나무 · 바위 · 덤불 · 집 · 등대 · 돌등 · 등불 기둥 · 도담의 설치물.
// 전 사물은 원과 네모에 같은 굵기의 선을 두른 도형이었고, 나무마다 빛나는 주황 열매가 달려 주울 것(불씨)과 헷갈렸다.
// 이제 인물 · 몹과 같은 붓(pen.js)으로 덩어리째 그리되, 뒤로 물러나 보이게 채도와 명도를 한 단 낮춘다(앞에 서는 것은 언제나 인물 · 몹).
// 원점은 발밑 가운데(포신만 회전 중심), 월드 단위. 불빛이 나오는 자리는 옛 그림과 같다: 등대 등실 (0, -116) · 돌등 (0, -33) · 기둥 등불 (0, -47) / (10, -39) · 토템 화로 (0, -34).
import { TAU } from '../core/math.js';
import { penCurve, penFigure, penPart, penBlob, penLimb, penOnly, penDot, penLine, penFill, penShadow, penGlow, penHash } from './pen.js';

const PR_SIDES = Object.freeze([-1, 1]);
const PR_WOOD = Object.freeze({ base: '#8f6242', light: '#c4925f', shade: '#573625' });
const PR_IRON = Object.freeze({ base: '#59627a', light: '#a5b1cc', shade: '#323950' });
const PR_BRASS = Object.freeze({ base: '#e2a848', light: '#ffe9a8', shade: '#96601f' });
const PR_STONE = Object.freeze({ base: '#8b92aa', light: '#ccd4e6', shade: '#535a78' });

// ───────────── 잎 덩이: 둥근 송이 여럿이 한 윤곽으로 뭉친다. 그늘 → 바탕 → 송이마다 왼쪽 위 빛 초승달 ─────────────
function prLobes(p, list, dx = 0, dy = 0, k = 1) {
  for (const [x, y, r] of list) {
    p.moveTo(x + dx + r * k, y + dy);
    p.arc(x + dx, y + dy, r * k, 0, TAU);
  }
}
function prLeaves(g, C, list, tips, seed, drop = [-3.4, -4.6]) {
  penPart(g, C.shade, p => prLobes(p, list), {
    line: 0,
    inside: c => {
      c.fillStyle = C.base;
      c.beginPath();
      prLobes(c, list, drop[0], drop[1]);
      c.fill();
      // 송이마다 빛 초승달: 밝은 원을 깔고 살짝 민 바탕 원으로 덮는다
      for (const [x, y, r] of tips) {
        c.fillStyle = C.light;
        c.beginPath();
        c.arc(x, y, r, 0, TAU);
        c.fill();
        c.fillStyle = C.base;
        c.beginPath();
        c.arc(x + r * 0.24, y + r * 0.34, r * 1.02, 0, TAU);
        c.fill();
      }
      // 잎 자국(짧은 호)
      c.lineCap = 'round';
      c.lineWidth = 1.3;
      for (let i = 0; i < 12; i++) {
        const [x, y, r] = list[i % list.length];
        const a = penHash(i, seed) * TAU;
        const d = r * (0.2 + penHash(i, seed + 3) * 0.55);
        const px = x + Math.cos(a) * d;
        const py = y + Math.sin(a) * d;
        c.strokeStyle = i % 3 === 0 ? C.light : C.shade;
        c.globalAlpha = i % 3 === 0 ? 0.55 : 0.6;
        c.beginPath();
        c.arc(px, py, 2.6, Math.PI * 1.05, Math.PI * 1.75);
        c.stroke();
      }
      c.globalAlpha = 1;
    },
  });
}
const PR_LEAF = Object.freeze([
  { base: '#3b8468', light: '#79bf86', shade: '#205853' },
  { base: '#568a55', light: '#9dc878', shade: '#2e5f4e' },
  { base: '#37797c', light: '#72b6a8', shade: '#1f515c' },
  { base: '#2f6a70', light: '#64aab0', shade: '#1b4754' },
]);
const PR_TREES = Object.freeze([
  { // 둥근 사과나무
    list: [[-15, -35, 13], [14, -36, 13.6], [0, -50, 16.4], [-8, -45, 13], [9, -46, 13], [0, -33, 13]],
    tips: [[-16, -39, 8.6], [-3, -56, 10], [13, -44, 8], [-3, -37, 7]],
    fruit: [[-17, -29], [10, -30], [2, -44], [19, -40]],
  },
  { // 옆으로 퍼진 나무
    list: [[-20, -36, 12], [20, -34, 12], [-7, -45, 14.6], [9, -44, 14.4], [0, -32, 12.6]],
    tips: [[-21, -39, 7.6], [-9, -51, 9], [8, -50, 8], [21, -38, 6.6], [-2, -35, 6.4]],
    fruit: [[-22, -30], [-3, -39], [13, -36], [23, -28]],
  },
  { // 키 큰 나무
    list: [[-10, -33, 12.6], [11, -34, 12.4], [-9, -48, 12.6], [9, -49, 12.6], [0, -61, 12.4], [0, -42, 13]],
    tips: [[-11, -37, 7.6], [-10, -53, 7.8], [-2, -66, 7.6], [9, -53, 7], [4, -39, 6.4]],
    fruit: [[-12, -29], [8, -40], [-5, -53]],
  },
]);
function prTrunk(g, top, w, lean) {
  penPart(g, '#7c5440', p => {
    p.moveTo(-w * 1.7, 0.6);
    p.quadraticCurveTo(-w * 0.8, -4, -w * 0.8 + lean * 0.3, -14);
    p.lineTo(-w + lean, top);
    p.lineTo(w + lean, top);
    p.lineTo(w * 0.8 + lean * 0.3, -14);
    p.quadraticCurveTo(w * 0.9, -4, w * 2, 0.6);
    p.quadraticCurveTo(w * 0.9, -0.8, w * 0.4, 1.6);
    p.quadraticCurveTo(-w * 0.5, -0.8, -w * 1.7, 0.6);
    p.closePath();
  }, { shade: '#46302e', light: '#a97c5a', sx: w * 0.8, sy: 0.6, lx: w * 0.36, ly: 0.2 });
}
export function prDrawTree(g, variant) {
  if (variant === 3 || variant === 7) {
    prDrawPine(g, variant === 7);
    return;
  }
  const willow = variant >= 4 && variant <= 6;
  const C = willow ? PR_LEAF[variant === 5 ? 0 : 3] : PR_LEAF[variant % 3];
  const T = PR_TREES[willow ? 1 : variant % 3];
  penShadow(g, 25, 7.4, 0.42, 5, 1);
  penFigure(g, () => {
    prTrunk(g, -30, 4.4, variant % 2 ? 1.4 : -1);
    penLimb(g, '#7c5440', 3, p => { p.moveTo(-1, -20); p.lineTo(-9, -29); p.moveTo(1, -21); p.lineTo(10, -30); }, { inner: 0.6 });
    // 버드나무(나루): 수관 아래로 늘어진 가지
    if (willow) for (let i = 0; i < 9; i++) {
      const x = -26 + i * 6.4;
      const len = 13 + ((i * 5 + variant) % 4) * 4;
      penLimb(g, i % 2 ? C.base : C.shade, 3.4, p => { p.moveTo(x, -30); p.quadraticCurveTo(x + (i % 2 ? 2 : -2), -30 + len * 0.6, x + (i % 3) - 1, -28 + len); }, { inner: 0 });
    }
    prLeaves(g, C, T.list, T.tips, variant + 1);
    if (!willow) for (const [x, y] of T.fruit) {
      penBlob(g, '#c2627a', x, y, 3.1, 3, 0, { shade: '#7e3350', light: '#f2a8ae', sx: 0.9, sy: 1.1, lx: 0.7, ly: 0.8, line: 0.7 });
      penLine(g, '#3a2a24', 0.8, p => { p.moveTo(x, y - 2.6); p.lineTo(x + 0.6, y - 4.4); });
    }
  }, 1.9);
}
// 가장자리 숲의 침엽수: 톱니 치마 네 겹
function prDrawPine(g, wet) {
  const C = wet ? { base: '#2a5a68', light: '#5d9aa6', shade: '#17394a' } : { base: '#2b5f5e', light: '#5b9a86', shade: '#173f48' };
  penShadow(g, 21, 6.4, 0.44, 4, 1);
  penFigure(g, () => {
    penPart(g, '#6a4838', p => { p.moveTo(-3.4, 0.6); p.lineTo(-2.6, -14); p.lineTo(2.8, -14); p.lineTo(4, 0.6); p.closePath(); }, { shade: '#3c2828', sx: 2, sy: 0 });
    for (let i = 0; i < 4; i++) {
      const y = -8 - i * 13.5;
      const w = 21 - i * 4.5;
      const top = y - 25 + i * 1.4;
      penPart(g, C.base, p => {
        p.moveTo(0.6, top);
        p.quadraticCurveTo(w * 0.36, y - 10, w, y);
        // 톱니 밑단
        const n = 6;
        for (let k = 1; k <= n; k++) {
          const x1 = w - (k / n) * w * 2;
          const xm = w - ((k - 0.5) / n) * w * 2;
          p.lineTo(xm, y + (k % 2 ? 4.4 : 3.4) - Math.abs(xm) * 0.04);
          p.lineTo(x1, y + (k === n ? 0 : 0.6));
        }
        p.quadraticCurveTo(-w * 0.36, y - 10, 0.6, top);
        p.closePath();
      }, { shade: C.shade, light: C.light, sx: w * 0.42, sy: 2.6, lx: 1.6, ly: 1.6, line: 0.8 });
    }
  }, 1.9);
}

// ───────────── 바위 · 덤불 · 버섯 · 그루터기 · 울타리 · 짐 ─────────────
export function prDrawRock(g, variant) {
  const wet = variant >= 10;
  const k = 0.86 + (variant % 3) * 0.16;
  const C = wet ? { base: '#63788a', light: '#a8c4d4', shade: '#384a5c' } : { base: '#717a92', light: '#aeb8cc', shade: '#434a64' };
  penShadow(g, 13 * k, 4 * k, 0.42, 2, 0.6);
  g.scale(k, k);
  penFigure(g, () => {
    penPart(g, C.base, p => { p.moveTo(-11, 0.6); p.lineTo(-10, -7); p.lineTo(-4.6, -12.4); p.lineTo(4, -13); p.lineTo(10, -7.6); p.lineTo(11.6, 0.6); p.quadraticCurveTo(0, 2, -11, 0.6); p.closePath(); }, {
      shade: C.shade, light: C.light, sx: 3, sy: 2, lx: 1, ly: 1.6,
      inside: c => {
        c.fillStyle = C.light;
        c.beginPath(); c.moveTo(-10, -7); c.lineTo(-4.6, -12.4); c.lineTo(4, -13); c.lineTo(1, -8.4); c.lineTo(-5, -6.4); c.closePath(); c.fill();
        c.strokeStyle = C.shade; c.lineWidth = 1; c.beginPath(); c.moveTo(1, -8.4); c.lineTo(3.4, -3); c.lineTo(1.6, 0.6); c.stroke();
      },
    });
    penPart(g, wet ? '#4a7a6a' : '#5d8a5e', p => { p.moveTo(-11.6, 0.8); p.quadraticCurveTo(-9, -4.4, -4.4, -2.6); p.quadraticCurveTo(-1, -4, 1.6, 0.8); p.closePath(); }, { light: wet ? '#8ac0a8' : '#9cc47e', lx: 0.6, ly: 1, line: 0.6 });
  }, 1.6);
}
export function prDrawBush(g, variant) {
  const wet = variant >= 10;
  const C = wet ? PR_LEAF[3] : PR_LEAF[variant % 3];
  const flower = wet ? '#dcecf6' : variant % 3 === 0 ? '#f0b4d0' : variant % 3 === 1 ? '#f4eac0' : '';
  penShadow(g, 15, 4.4, 0.4, 2, 0.6);
  penFigure(g, () => {
    prLeaves(g, C, [[-9, -6.4, 7], [8.6, -6.4, 7], [-1, -11.6, 8.4], [0, -5, 7]], [[-10, -9, 4.8], [-2.6, -15, 5.4], [8, -9.4, 4.4]], variant + 7, [-1.8, -2.6]);
    if (flower) for (const [x, y] of [[-8, -7], [4, -14], [9, -5]]) {
      penOnly(() => { for (let i = 0; i < 5; i++) penDot(g, flower, x + Math.cos((i / 5) * TAU) * 1.7, y + Math.sin((i / 5) * TAU) * 1.7, 1.25); penDot(g, '#e8a03e', x, y, 1); });
    }
  }, 1.6);
}
export function prDrawMushroom(g) {
  penShadow(g, 11, 3, 0.34);
  penFigure(g, () => {
    for (const [x, s] of [[-5, 1.1], [7.4, 0.66], [2.4, 0.86]]) {
      penPart(g, '#f0e8dc', p => { p.moveTo(x - 1.4 * s, 0); p.quadraticCurveTo(x - 0.9 * s, -4 * s, x - 1.3 * s, -7 * s); p.lineTo(x + 1.3 * s, -7 * s); p.quadraticCurveTo(x + 1 * s, -4 * s, x + 1.7 * s, 0); p.closePath(); }, { shade: '#a89ab0', sx: 1 * s, sy: 0, line: 0.5 });
      penPart(g, '#54cdb8', p => { p.moveTo(x - 5 * s, -5.6 * s); p.quadraticCurveTo(x - 4.6 * s, -11.6 * s, x + 0.2 * s, -11.6 * s); p.quadraticCurveTo(x + 5 * s, -11.4 * s, x + 5.2 * s, -5.6 * s); p.quadraticCurveTo(x, -4.2 * s, x - 5 * s, -5.6 * s); p.closePath(); }, { shade: '#25807e', light: '#c8fff0', sx: 1.4 * s, sy: 1.6 * s, lx: 0.8 * s, ly: 1.2 * s, line: 0.6 });
      penDot(g, '#e8fff8', x - 1.4 * s, -8.6 * s, 1 * s, 0.8 * s);
      penDot(g, '#e8fff8', x + 2 * s, -7.6 * s, 0.7 * s, 0.6 * s);
    }
  }, 1.3);
}
export function prDrawStump(g) {
  penShadow(g, 12, 3.8, 0.4, 2, 0.6);
  penFigure(g, () => {
    penPart(g, '#7c5440', p => { p.moveTo(-11.4, 1); p.quadraticCurveTo(-7, -2, -7.4, -9); p.lineTo(7.4, -9); p.quadraticCurveTo(7, -2, 11.8, 1); p.quadraticCurveTo(7, -0.4, 4, 2); p.quadraticCurveTo(-2, 0, -5, 2); p.quadraticCurveTo(-8, 0, -11.4, 1); p.closePath(); }, { shade: '#46302e', light: '#a97c5a', sx: 3, sy: 0.6, lx: 1.2, ly: 0.4 });
    penBlob(g, '#d0a878', 0, -9, 7.6, 3.2, 0, { shade: '#9a7250', light: '#f2d6a8', sx: 1, sy: 1, lx: 0.6, ly: 0.7, line: 0.7 });
    penOnly(() => { g.strokeStyle = '#8f6646'; g.lineWidth = 0.7; g.beginPath(); g.ellipse(0.4, -9, 4.6, 1.8, 0, 0, TAU); g.moveTo(2.4, -9); g.ellipse(0.4, -9, 2, 0.8, 0, 0, TAU); g.stroke(); });
    // 돋아난 새순
    penLimb(g, '#7ab86a', 1.2, p => { p.moveTo(8, -1); p.quadraticCurveTo(10.4, -6, 9.6, -9); }, { inner: 0 });
    penBlob(g, '#8cc878', 11.4, -8.6, 2.3, 1.3, -0.5, { line: 0.4 });
    penBlob(g, '#8cc878', 7.8, -9.6, 2.1, 1.2, 0.6, { line: 0.4 });
  }, 1.5);
}
export function prDrawFence(g) {
  penShadow(g, 21, 3.6, 0.32, 1, 0.4);
  penFigure(g, () => {
    for (const [y, tilt] of [[-12, 0.03], [-5.8, -0.02]]) { g.save(); g.translate(0, y); g.rotate(tilt); penPart(g, PR_WOOD.base, p => { p.rect(-19.6, -1.7, 39.2, 3.6); }, { shade: PR_WOOD.shade, light: PR_WOOD.light, sx: 0, sy: 1.2, lx: 0, ly: 0.9, line: 0.6 }); g.restore(); }
    for (const [x, h, t] of [[-16, 16, -0.05], [0, 18, 0.03], [16, 15.4, 0.06]]) { g.save(); g.translate(x, 0); g.rotate(t); penPart(g, PR_WOOD.base, p => { p.moveTo(-2.5, 0.6); p.lineTo(-2.5, -h); p.lineTo(0, -h - 3.4); p.lineTo(2.6, -h); p.lineTo(2.6, 0.6); p.closePath(); }, { shade: PR_WOOD.shade, light: PR_WOOD.light, sx: 1.6, sy: 0, lx: 0.9, ly: 0.8, line: 0.7 }); penDot(g, '#3a2a26', 0, -12, 0.6); penDot(g, '#3a2a26', 0, -5.8, 0.6); g.restore(); }
  }, 1.5);
}
function prCrate(g, x, y, w, h) {
  penPart(g, '#a87446', p => { p.rect(x, y - h, w, h); }, { shade: '#6c4428', light: '#deaa70', sx: 1.8, sy: 1.6, lx: 1, ly: 1, line: 0.8, inside: c => { c.strokeStyle = '#6c4428'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 1.4, y - 1.4); c.lineTo(x + w - 1.4, y - h + 1.4); c.stroke(); } });
  penOnly(() => { g.strokeStyle = '#d09a60'; g.lineWidth = 1.5; g.strokeRect(x + 1, y - h + 1, w - 2, h - 2); g.strokeStyle = 'rgba(40,20,20,0.6)'; g.lineWidth = 0.6; g.strokeRect(x + 1.9, y - h + 1.9, w - 3.8, h - 3.8); });
}
export function prDrawCrates(g) {
  penShadow(g, 19, 4.4, 0.36, 1, 0.4);
  penFigure(g, () => {
    // 통
    penPart(g, PR_WOOD.base, p => { p.moveTo(7.4, 0.4); p.quadraticCurveTo(4.4, -7, 7.4, -14); p.lineTo(15.6, -14); p.quadraticCurveTo(18.6, -7, 15.6, 0.4); p.closePath(); }, { shade: PR_WOOD.shade, light: PR_WOOD.light, sx: 2.6, sy: 0.6, lx: 1.2, ly: 0.4 });
    for (const y of [-10.8, -3.6]) penLimb(g, PR_IRON.base, 1.5, p => { p.moveTo(6.2, y); p.quadraticCurveTo(11.5, y + 1.4, 16.8, y); }, { inner: 0.4, light: PR_IRON.light });
    penBlob(g, '#c89a68', 11.5, -14, 4.3, 1.6, 0, { shade: '#8a6242', sx: 0.6, sy: 0.6, line: 0.6 });
    prCrate(g, -15, 0.4, 13, 12.4);
    prCrate(g, -3.4, 0.6, 10, 9.6);
    // 상자 위 사과
    for (const [x, y] of [[-11, -13.4], [-6.4, -13.6], [-8.8, -15.6]]) penBlob(g, '#c2627a', x, y, 2.3, 2.2, 0, { shade: '#7e3350', light: '#f2a8ae', sx: 0.7, sy: 0.9, lx: 0.5, ly: 0.6, line: 0.6 });
  }, 1.6);
}

// ───────────── 마을 집: 돌 토대 · 나무 뼈대 벽 · 휘어진 큰 지붕. lit = 켜진 창 수(0~4) ─────────────
const PR_ROOFS = Object.freeze([
  { base: '#b8604e', light: '#e8987a', shade: '#74363c' },
  { base: '#4f74a4', light: '#8fb6dc', shade: '#2e4870' },
  { base: '#6a8c54', light: '#a8c67e', shade: '#3c5a42' },
  { base: '#8a609a', light: '#c298cc', shade: '#54386a' },
]);
const PR_ROOFS_WET = Object.freeze([
  { base: '#3f7a84', light: '#7fb8bc', shade: '#254e5c' },
  { base: '#5d7096', light: '#9ab0d0', shade: '#384664' },
  { base: '#8a6452', light: '#c09a80', shade: '#543c38' },
  { base: '#4f8070', light: '#8cbca2', shade: '#2e5450' },
]);
const PR_WINDOWS = Object.freeze([[-24, -33], [14, -33], [-24, -17.4], [14, -17.4]]);
export function prDrawHouse(g, variant, lit, wet = false) {
  const R = (wet ? PR_ROOFS_WET : PR_ROOFS)[variant % 4];
  const wall = wet ? { base: '#9fb0ba', light: '#dbe8ee', shade: '#64727f' } : { base: '#cfbfb2', light: '#f6ead8', shade: '#8f7f8c' };
  penShadow(g, 40, 9, 0.46, 6, 1);
  penFigure(g, () => {
    // 굴뚝
    penPart(g, PR_STONE.base, p => { p.rect(15, -75, 10, 24); }, { shade: PR_STONE.shade, light: PR_STONE.light, sx: 3, sy: 0, lx: 1.2, ly: 0, inside: c => { c.strokeStyle = PR_STONE.shade; c.lineWidth = 0.9; c.beginPath(); c.moveTo(15, -69); c.lineTo(25, -69); c.moveTo(15, -63); c.lineTo(25, -63); c.moveTo(20, -69); c.lineTo(20, -63); c.stroke(); } });
    penPart(g, PR_STONE.light, p => { p.rect(13.4, -77.4, 13.2, 3.6); }, { shade: PR_STONE.base, sx: 2, sy: 1 });
    // 벽
    penPart(g, wall.base, p => { p.rect(-31, -42, 62, 42); }, { shade: wall.shade, light: wall.light, sx: 5, sy: 0, lx: 1.6, ly: 0 });
    // 처마 그늘
    penFill(g, 'rgba(48,30,52,0.38)', p => { p.moveTo(-31, -42); p.lineTo(31, -42); p.lineTo(31, -33.4); p.quadraticCurveTo(0, -37, -31, -33.4); p.closePath(); });
    // 나무 뼈대
    for (const [x, w] of [[-31, 4], [27, 4], [-9.4, 3], [6.4, 3]]) penPart(g, PR_WOOD.base, p => { p.rect(x, -42, w, 40); }, { shade: PR_WOOD.shade, sx: 1.4, sy: 0, line: 0.6 });
    penPart(g, PR_WOOD.base, p => { p.rect(-31, -21.6, 62, 2.8); }, { shade: PR_WOOD.shade, sx: 0, sy: 1, line: 0.6 });
    // 돌 토대
    penPart(g, PR_STONE.base, p => { p.moveTo(-33, 0.8); p.lineTo(-32, -6.6); p.lineTo(32, -6.6); p.lineTo(33, 0.8); p.closePath(); }, { shade: PR_STONE.shade, light: PR_STONE.light, sx: 0, sy: 2, lx: 0, ly: 1.2, inside: c => { c.strokeStyle = PR_STONE.shade; c.lineWidth = 1; c.beginPath(); for (const x of [-24, -13, -3, 8, 18, 26]) { c.moveTo(x, -7); c.lineTo(x + 1.4, 1); } c.stroke(); } });
    // 창 네 개(덧문)
    PR_WINDOWS.forEach(([x, y], i) => {
      const on = i < lit;
      for (const s of PR_SIDES) penPart(g, R.base, p => { const a = x + 5 + s * 5; p.rect(s < 0 ? a - 3.6 : a, y - 0.6, 3.6, 11); }, { shade: R.shade, sx: 1.2, sy: 0, line: 0.6 });
      penPart(g, on ? '#ffc95e' : '#2c3a58', p => { p.rect(x, y, 10, 9.8); }, {
        line: 0.9,
        inside: c => {
          if (on) { c.fillStyle = '#fff3c4'; c.beginPath(); c.ellipse(x + 4, y + 5, 4, 4.4, 0, 0, TAU); c.fill(); }
          else { c.fillStyle = 'rgba(150,186,230,0.4)'; c.beginPath(); c.moveTo(x, y + 6); c.lineTo(x + 6, y); c.lineTo(x + 8.6, y); c.lineTo(x, y + 8.6); c.closePath(); c.fill(); }
        },
      });
      penLine(g, '#5a3a2a', 1.1, p => { p.moveTo(x + 5, y); p.lineTo(x + 5, y + 9.8); p.moveTo(x, y + 4.9); p.lineTo(x + 10, y + 4.9); });
      penPart(g, PR_WOOD.light, p => { p.rect(x - 1.4, y + 9.4, 12.8, 2.2); }, { shade: PR_WOOD.shade, sx: 0, sy: 0.9, line: 0.5 });
      if (on) penGlow(g, x + 5, y + 5, 15, '#ffb84a', 0.42);
    });
    // 문: 둥근 나무 문과 디딤돌
    penPart(g, '#8a5a3c', p => { p.moveTo(-6.4, 0); p.lineTo(-6.4, -17); p.quadraticCurveTo(-6.4, -25.4, 0, -25.4); p.quadraticCurveTo(6.4, -25.4, 6.4, -17); p.lineTo(6.4, 0); p.closePath(); }, { shade: '#4e3026', light: '#c08a5c', sx: 2, sy: 1, lx: 1, ly: 1, inside: c => { c.strokeStyle = '#4e3026'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(-2, -26); c.lineTo(-2, 0); c.moveTo(2.4, -26); c.lineTo(2.4, 0); c.stroke(); if (lit > 0) { c.fillStyle = 'rgba(255,196,96,0.75)'; c.fillRect(-0.6, -25, 1.6, 26); } } });
    penDot(g, '#f2c65a', 4, -11, 1);
    penPart(g, PR_STONE.light, p => { p.ellipse(0, 1, 9.4, 2.8, 0, 0, TAU); p.closePath(); }, { shade: PR_STONE.base, sx: 0, sy: 1.2, line: 0.7 });
    // 지붕: 처마가 들리고 용마루가 살짝 처진 큰 지붕
    const roof = p => { p.moveTo(-43, -35); p.quadraticCurveTo(-27, -44, -17, -66); p.quadraticCurveTo(-13, -72.4, -6, -71); p.quadraticCurveTo(2, -69.6, 11, -72); p.quadraticCurveTo(17, -72.6, 20, -66); p.quadraticCurveTo(28, -45, 43, -36); p.quadraticCurveTo(41, -31, 35, -32); p.quadraticCurveTo(0, -38, -35, -31.4); p.quadraticCurveTo(-41, -30.6, -43, -35); p.closePath(); };
    penPart(g, R.base, roof, {
      shade: R.shade, light: R.light, sx: 7, sy: 3, lx: 1.6, ly: 2.2,
      inside: c => {
        // 비늘 기와: 줄마다 엇갈린 반원
        c.lineWidth = 1.1;
        for (let row = 0; row < 5; row++) {
          const y = -39 - row * 7;
          for (let i = -6; i <= 6; i++) {
            const x = i * 7.4 + (row % 2) * 3.7 + 1;
            c.strokeStyle = R.shade;
            c.globalAlpha = 0.75;
            c.beginPath();
            c.arc(x, y - Math.abs(x) * 0.02, 3.7, 0.12, Math.PI - 0.12);
            c.stroke();
          }
        }
        c.globalAlpha = 1;
      },
    });
  }, 2.1);
}
// 나루 기둥 집: 같은 집을 물가 기둥 위에 올린다
export function prDrawStiltHouse(g, variant, lit) {
  penShadow(g, 42, 9, 0.46, 4, 1);
  penFigure(g, () => {
    for (const x of [-27, -9, 9, 27]) penPart(g, PR_WOOD.base, p => { p.rect(x - 2.4, -13, 4.8, 13.4); }, { shade: PR_WOOD.shade, sx: 1.8, sy: 0 });
    penLimb(g, PR_WOOD.shade, 1.6, p => { p.moveTo(-27, -10); p.lineTo(-9, -2); p.moveTo(27, -10); p.lineTo(9, -2); }, { inner: 0.4 });
  }, 1.8);
  g.save();
  g.translate(0, -11);
  prDrawHouse(g, variant, lit, true);
  g.restore();
  penFigure(g, () => { penLimb(g, PR_WOOD.light, 1.6, p => { p.moveTo(-5, -11); p.lineTo(-6.4, 0); p.moveTo(5, -11); p.lineTo(6.4, 0); for (const y of [-8.4, -5, -1.6]) { p.moveTo(-5.6, y); p.lineTo(5.6, y); } }, { inner: 0.4 }); }, 1);
}

// ───────────── 등대: 화면에서 가장 크고 밝은 우리 편. 등실 가운데 = (0, -116) ─────────────
export function prDrawTower(g) {
  penShadow(g, 42, 11, 0.5, 7, 1);
  penFigure(g, () => {
    // 돌 받침 두 단
    penPart(g, PR_STONE.base, p => { p.moveTo(-36, -1); p.quadraticCurveTo(-35, -8, 0, -9.4); p.quadraticCurveTo(35, -8, 36, -1); p.quadraticCurveTo(34, 8, 0, 8.6); p.quadraticCurveTo(-34, 8, -36, -1); p.closePath(); }, { shade: PR_STONE.shade, light: PR_STONE.light, sx: 3, sy: 4, lx: 1, ly: 2, inside: c => { c.strokeStyle = PR_STONE.shade; c.lineWidth = 1.1; c.beginPath(); for (const x of [-26, -13, 0, 13, 26]) { c.moveTo(x, 1.6); c.lineTo(x * 0.98, 9); } c.stroke(); } });
    penPart(g, PR_STONE.light, p => { p.ellipse(0, -5.4, 29, 7.4, 0, 0, TAU); p.closePath(); }, { shade: PR_STONE.base, sx: 2, sy: 2.4 });
    // 몸통: 배가 살짝 부른 흰 탑
    const body = p => { p.moveTo(-24.4, -5); p.quadraticCurveTo(-19, -46, -15.4, -99); p.lineTo(15.4, -99); p.quadraticCurveTo(19, -46, 24.4, -5); p.quadraticCurveTo(0, 2.6, -24.4, -5); p.closePath(); };
    penPart(g, '#efe2d0', body, {
      shade: '#a898aa', light: '#fffdf4', sx: 9, sy: 0, lx: 2.4, ly: 0,
      inside: c => {
        // 띠 두 줄(비스듬히 감아 오른다): 몸통 그늘까지 이어지게 두 톤
        for (const [y0, tilt, h] of [[-32, 6, 17], [-68, 5, 15]]) {
          const band = x => { c.beginPath(); c.moveTo(-30 + x, y0 + tilt); c.quadraticCurveTo(0, y0 + 7, 30, y0 - tilt); c.lineTo(30, y0 - tilt - h); c.quadraticCurveTo(0, y0 + 7 - h, -30 + x, y0 + tilt - h); c.closePath(); };
          c.fillStyle = '#c95b4c'; band(0); c.fill();
          c.save(); c.clip();
          c.fillStyle = '#863644'; c.beginPath(); c.moveTo(12.6, 0); c.quadraticCurveTo(9.4, -46, 6.4, -100); c.lineTo(40, -100); c.lineTo(40, 0); c.closePath(); c.fill();
          c.fillStyle = '#f0967a'; c.fillRect(-26, -110, 5.4 + (y0 < -50 ? 5 : 1.4), 110);
          c.restore();
        }
        // 벽돌 자국
        c.strokeStyle = 'rgba(120,96,116,0.5)'; c.lineWidth = 1; c.beginPath();
        for (const [x, y] of [[-15, -20], [9, -14], [-8, -57], [8, -90], [-10, -84], [12, -52]]) { c.moveTo(x, y); c.lineTo(x + 5, y + 0.6); c.moveTo(x + 5, y + 0.6); c.lineTo(x + 5, y + 3); }
        c.stroke();
      },
    });
    // 창
    for (const [y, w, h] of [[-54, 7, 11], [-86, 6, 9.4]]) {
      penPart(g, PR_STONE.light, p => { p.moveTo(-w * 0.5 - 1.8, y + h * 0.5); p.lineTo(-w * 0.5 - 1.8, y - h * 0.2); p.quadraticCurveTo(0, y - h * 0.95, w * 0.5 + 1.8, y - h * 0.2); p.lineTo(w * 0.5 + 1.8, y + h * 0.5); p.closePath(); }, { shade: PR_STONE.shade, sx: 1.4, sy: 0.6, line: 0.7 });
      penPart(g, '#ffc95e', p => { p.moveTo(-w * 0.5, y + h * 0.5); p.lineTo(-w * 0.5, y - h * 0.15); p.quadraticCurveTo(0, y - h * 0.78, w * 0.5, y - h * 0.15); p.lineTo(w * 0.5, y + h * 0.5); p.closePath(); }, { line: 0.6, inside: c => { c.fillStyle = '#fff6d0'; c.beginPath(); c.ellipse(-0.6, y + 0.6, w * 0.32, h * 0.34, 0, 0, TAU); c.fill(); } });
      penLine(g, '#6a4634', 0.9, p => { p.moveTo(0, y - h * 0.5); p.lineTo(0, y + h * 0.5); });
      penGlow(g, 0, y, 14, '#ffb84a', 0.4);
    }
    // 문: 돌 아치 안에서 빛이 쏟아진다
    penPart(g, PR_STONE.base, p => { p.moveTo(-12, -1.4); p.lineTo(-12, -18); p.quadraticCurveTo(-11, -30, 0, -30.4); p.quadraticCurveTo(11, -30, 12, -18); p.lineTo(12, -1.4); p.closePath(); }, { shade: PR_STONE.shade, light: PR_STONE.light, sx: 2.6, sy: 1, lx: 1.2, ly: 1.6, inside: c => { c.strokeStyle = PR_STONE.shade; c.lineWidth = 1; c.beginPath(); for (const a of [-2.7, -2.1, -1.57, -1, -0.44]) { c.moveTo(Math.cos(a) * 7, -18 + Math.sin(a) * 8); c.lineTo(Math.cos(a) * 14, -18 + Math.sin(a) * 14); } c.stroke(); } });
    penPart(g, '#ffd478', p => { p.moveTo(-8, 0.4); p.lineTo(-8, -17); p.quadraticCurveTo(-7.4, -25.6, 0, -25.8); p.quadraticCurveTo(7.4, -25.6, 8, -17); p.lineTo(8, 0.4); p.closePath(); }, { line: 0.8, inside: c => { c.fillStyle = '#fff7d8'; c.beginPath(); c.ellipse(0, -8, 5, 13, 0, 0, TAU); c.fill(); } });
    penGlow(g, 0, -10, 24, '#ffb84a', 0.5);
    // 전망대: 받침 까치발 → 바닥판 → 난간
    for (const x of [-15, -5, 5, 15]) penPart(g, PR_IRON.base, p => { p.moveTo(x - 1.8, -104); p.lineTo(x + 1.8, -104); p.lineTo(x * 0.86 + 1.2, -96); p.lineTo(x * 0.86 - 1.2, -96); p.closePath(); }, { shade: PR_IRON.shade, sx: 1.2, sy: 0, line: 0.6 });
    penPart(g, PR_IRON.base, p => { p.roundRect(-25, -107, 50, 5.4, 1.6); }, { shade: PR_IRON.shade, light: PR_IRON.light, sx: 4, sy: 1.8, lx: 0, ly: 1.2 });
    // 등실: 유리 안에 큰 불꽃
    penPart(g, '#ffe28a', p => { p.moveTo(-13, -106.4); p.lineTo(-12, -127); p.lineTo(12, -127); p.lineTo(13, -106.4); p.closePath(); }, { line: 1, inside: c => { c.fillStyle = '#ffb63e'; c.fillRect(-14, -112, 28, 7); c.fillStyle = '#fffdf0'; c.beginPath(); c.moveTo(0, -125.6); c.quadraticCurveTo(8.6, -116, 6, -110); c.quadraticCurveTo(0, -105.6, -6, -110); c.quadraticCurveTo(-8.6, -116, 0, -125.6); c.fill(); } });
    penLimb(g, '#2f5f66', 1.9, p => { for (const x of [-12.4, -4.4, 4.4, 12.4]) { p.moveTo(x, -106.6); p.lineTo(x * 0.94, -127); } }, { inner: 0.5, light: '#7fc0b8' });
    penGlow(g, 0, -116, 30, '#ffd27a', 0.62);
    penLimb(g, PR_IRON.base, 1.5, p => { for (let i = 0; i <= 8; i++) { const x = -23.4 + i * 5.85; p.moveTo(x, -106); p.lineTo(x, -113); } }, { inner: 0.4 });
    penLimb(g, PR_IRON.light, 1.8, p => { p.moveTo(-24.4, -113.4); p.lineTo(24.4, -113.4); }, { inner: 0.5 });
    // 구리 지붕과 금빛 꼭지
    penPart(g, '#3d8f88', p => { p.moveTo(-18.4, -125.6); p.quadraticCurveTo(-13, -140, -2.4, -145.4); p.lineTo(2.4, -145.4); p.quadraticCurveTo(13, -140, 18.4, -125.6); p.quadraticCurveTo(0, -121.6, -18.4, -125.6); p.closePath(); }, { shade: '#1f5a60', light: '#8fe0cc', sx: 5, sy: 2, lx: 1.6, ly: 2, inside: c => { c.strokeStyle = '#1f5a60'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-1, -146); c.quadraticCurveTo(-7, -136, -8.4, -122); c.moveTo(1, -146); c.quadraticCurveTo(6.4, -136, 7.6, -122); c.stroke(); } });
    penPart(g, PR_BRASS.base, p => { p.rect(-3, -148.4, 6, 3.6); }, { shade: PR_BRASS.shade, light: PR_BRASS.light, sx: 1.6, sy: 0, lx: 0.8, ly: 0, line: 0.7 });
    penBlob(g, PR_BRASS.base, 0, -150.6, 3, 2.9, 0, { shade: PR_BRASS.shade, light: PR_BRASS.light, sx: 0.9, sy: 1.1, lx: 0.8, ly: 1, line: 0.7 });
  }, 2.3);
}

// ───────────── 돌등(보스 무대): variant 0 멀쩡, 1 금감, 2 부서짐. 불 자리 = (0, -33) ─────────────
export function prDrawStoneLantern(g, variant) {
  penShadow(g, 17, 5, 0.44, 2, 0.6);
  if (variant === 2) {
    penFigure(g, () => {
      for (const [x, y, r, s] of [[-10, -4, 8, 0.2], [10, -4, 7, 1.1], [0, -8, 7.4, 2], [15, -2, 4, 0.7], [-3, -2, 5, 1.6]]) penPart(g, PR_STONE.base, p => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + s; const k = r * (0.8 + penHash(i, s) * 0.3); if (i === 0) p.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k * 0.72); else p.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k * 0.72); } p.closePath(); }, { shade: PR_STONE.shade, light: PR_STONE.light, sx: 1.8, sy: 2, lx: 1, ly: 1.4 });
    }, 1.7);
    penGlow(g, 0, -8, 13, '#ff8a3a', 0.4);
    return;
  }
  const S = { shade: PR_STONE.shade, light: PR_STONE.light };
  penFigure(g, () => {
    // 연꽃 받침
    penPart(g, PR_STONE.base, p => { p.moveTo(-15, 1); p.lineTo(-13.6, -5); p.quadraticCurveTo(-8, -10, 0, -10); p.quadraticCurveTo(8, -10, 13.6, -5); p.lineTo(15, 1); p.closePath(); }, { ...S, sx: 2.8, sy: 1.6, lx: 1.2, ly: 1.6, inside: c => { c.strokeStyle = PR_STONE.shade; c.lineWidth = 1; c.beginPath(); for (const x of [-8, 0, 8]) { c.moveTo(x - 4, 1); c.quadraticCurveTo(x, -9, x + 4, 1); } c.stroke(); } });
    penPart(g, PR_STONE.base, p => { p.moveTo(-5.6, -8); p.quadraticCurveTo(-3.8, -17, -5.6, -26); p.lineTo(5.6, -26); p.quadraticCurveTo(3.8, -17, 5.6, -8); p.closePath(); }, { ...S, sx: 2.4, sy: 0, lx: 1.2, ly: 0 });
    penPart(g, PR_STONE.base, p => { p.moveTo(-13, -26); p.lineTo(-10, -22.6); p.lineTo(10, -22.6); p.lineTo(13, -26); p.lineTo(12, -28.6); p.lineTo(-12, -28.6); p.closePath(); }, { ...S, sx: 2, sy: 1.4, lx: 0.8, ly: 1 });
    // 불 상자
    penPart(g, '#ffce6a', p => { p.rect(-9.4, -40.6, 18.8, 12.4); }, { line: 0.9, inside: c => { c.fillStyle = '#fff6d0'; c.beginPath(); c.ellipse(0, -33.6, 5, 5, 0, 0, TAU); c.fill(); } });
    for (const x of [-10.6, -1.6, 7.4]) penPart(g, PR_STONE.base, p => { p.rect(x, -41, 3.2, 13); }, { shade: PR_STONE.shade, sx: 1.2, sy: 0, line: 0.6 });
    penGlow(g, 0, -34, 17, '#ffb84a', 0.55);
    // 처마가 들린 지붕돌과 구슬
    penPart(g, PR_STONE.base, p => { p.moveTo(-19.4, -43.6); p.quadraticCurveTo(-10, -44, -4.6, -53); p.lineTo(4.6, -53); p.quadraticCurveTo(10, -44, 19.4, -43.6); p.quadraticCurveTo(17, -39, 12, -40); p.lineTo(-12, -40); p.quadraticCurveTo(-17, -39, -19.4, -43.6); p.closePath(); }, { ...S, sx: 3.6, sy: 2, lx: 1.4, ly: 1.8 });
    penBlob(g, PR_STONE.base, 0, -55, 3.6, 3.2, 0, { ...S, sx: 1, sy: 1.2, lx: 0.8, ly: 1, line: 0.7 });
    penPart(g, '#6a9a66', p => { p.moveTo(-14.4, 0.8); p.quadraticCurveTo(-12, -4.4, -8, -2); p.quadraticCurveTo(-6, -4, -4, 1); p.closePath(); }, { light: '#a4cc84', lx: 0.6, ly: 1, line: 0.5 });
    if (variant === 1) penLine(g, '#1a1220', 1.8, p => { p.moveTo(-3, -26); p.lineTo(1.4, -19); p.lineTo(-2, -12); p.lineTo(2, -6); p.moveTo(9, -44); p.lineTo(4.4, -48); p.lineTo(5, -52); p.moveTo(-12, -4); p.lineTo(-7, -6); });
  }, 1.9);
}

// 매달린 등불(망루 · 장날 기둥 · 마을). (x, y) = 고리 자리, w · h = 폭 · 키
export function prLantern(g, x, y, w, h, bright, gold = false) {
  const M = gold ? { base: '#f6c34c', light: '#fff3bc', shade: '#b27a20', ink: '#5c3410' } : { base: '#a56a3a', light: '#e6b070', shade: '#6a4022', ink: '#301a0e' };
  const on = bright > 0;
  const line = h * 0.07;
  const X = v => x + w * v;
  const Y = v => y + h * v;
  penLimb(g, M.shade, w * 0.1, p => { p.arc(x, Y(0.03), w * 0.25, Math.PI * 1.04, TAU * 0.98); }, { inner: line * 0.5, ink: M.ink });
  penPart(g, on ? '#ffc544' : '#5a5674', p => penCurve(p, [[X(-0.34), Y(0.24), 1], [X(0.34), Y(0.24), 1], [X(0.45), Y(0.52)], [X(0.38), Y(0.84), 1], [X(-0.38), Y(0.84), 1], [X(-0.45), Y(0.52)]]), {
    line, ink: M.ink,
    inside: c => {
      if (!on) { penLine(c, '#8d8aa8', w * 0.08, p => { p.moveTo(X(-0.24), Y(0.34)); p.quadraticCurveTo(X(-0.34), Y(0.52), X(-0.24), Y(0.7)); }); return; }
      const grad = c.createRadialGradient(x, Y(0.6), 0, x, Y(0.6), w * 0.56);
      grad.addColorStop(0, '#fffdf0'); grad.addColorStop(0.34, '#fff0a4'); grad.addColorStop(0.7, '#ffc640'); grad.addColorStop(1, '#f08a24');
      c.fillStyle = grad;
      c.fillRect(x - w, y, w * 2, h);
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(x, Y(0.34)); c.quadraticCurveTo(X(0.22), Y(0.56), X(0.13), Y(0.7)); c.quadraticCurveTo(x, Y(0.8), X(-0.13), Y(0.7)); c.quadraticCurveTo(X(-0.22), Y(0.56), x, Y(0.34));
      c.fill();
    },
  });
  for (const v of [-0.2, 0.2]) penLine(g, M.shade, line * 0.9, p => { p.moveTo(X(v), Y(0.26)); p.quadraticCurveTo(X(v * 1.6), Y(0.54), X(v), Y(0.84)); });
  const metal = { shade: M.shade, light: M.light, sx: w * 0.14, sy: h * 0.04, lx: w * 0.06, ly: h * 0.04, line, ink: M.ink };
  penPart(g, M.base, p => penCurve(p, [[X(-0.18), Y(0), 1], [X(0.18), Y(0), 1], [X(0.3), Y(0.13)], [X(0.62), Y(0.24), 1], [X(0.5), Y(0.31), 1], [X(-0.5), Y(0.31), 1], [X(-0.62), Y(0.24), 1], [X(-0.3), Y(0.13)]]), metal);
  penPart(g, M.base, p => penCurve(p, [[X(-0.48), Y(0.82), 1], [X(0.48), Y(0.82), 1], [X(0.54), Y(0.94)], [X(0.4), Y(1), 1], [X(-0.4), Y(1), 1], [X(-0.54), Y(0.94)]]), metal);
  if (on) penGlow(g, x, Y(0.55), w * 1.7, '#ffb84a', 0.46 * bright);
}
// ───────────── 재 우리(보스 등 위) · 둥지 · 등불 기둥 · 장날 기둥 ─────────────
export function prDrawCageBack(g) {
  penFigure(g, () => { penPart(g, 'rgba(58,34,44,0.72)', p => { p.moveTo(-13, 0); p.lineTo(-13, -20); p.quadraticCurveTo(-12, -30, 0, -30.4); p.quadraticCurveTo(12, -30, 13, -20); p.lineTo(13, 0); p.closePath(); }, { line: 0 }); }, 1.4);
}
export function prDrawCageFront(g) {
  penFigure(g, () => {
    penLimb(g, '#7c5a58', 2.4, p => { for (const x of [-12, -4.2, 4.2, 12]) { p.moveTo(x, 0); p.lineTo(x, -19); p.quadraticCurveTo(x * 0.92, -28, 0, -31); } }, { light: '#c4a09a' });
    for (const y of [-1.4, -18]) penLimb(g, '#7c5a58', 2.8, p => { p.moveTo(-13.4, y); p.quadraticCurveTo(0, y + 2.4, 13.4, y); }, { light: '#c4a09a' });
    penBlob(g, '#e2a848', 0, -33, 3.2, 3, 0, { shade: '#96601f', light: '#ffe9a8', sx: 0.9, sy: 1, lx: 0.7, ly: 0.9, line: 0.7 });
  }, 1.4);
}
export function prDrawNest(g) {
  penShadow(g, 34, 8, 0.44, 3, 1);
  penFigure(g, () => {
    for (let i = 0; i < 9; i++) penLimb(g, i % 2 ? '#8a7448' : '#64543a', 2.4, p => { const x = -17 + i * 4.2; p.moveTo(x, 0); p.lineTo(x * 0.8 + (i % 2 ? 2 : -2), -20); }, { inner: 0.5 });
    penPart(g, '#5a4430', p => { p.ellipse(0, -24, 31, 10, 0, Math.PI, TAU); p.closePath(); });
    for (const [x, y, w, h] of [[-15, -37, 7, 8.4], [-4, -42, 8, 10], [8, -39, 7.4, 9], [18, -35, 6, 7.4]]) prLantern(g, x, y, w, h, 1);
    penPart(g, '#8a6a44', p => { p.moveTo(-34, -27); p.quadraticCurveTo(0, -18, 34, -27); p.quadraticCurveTo(28, -11, 0, -10.6); p.quadraticCurveTo(-28, -11, -34, -27); p.closePath(); }, { shade: '#523a28', light: '#c49c66', sx: 3, sy: 3, lx: 1.2, ly: 1.8, inside: c => { c.strokeStyle = '#523a28'; c.lineWidth = 1.2; c.beginPath(); for (let i = 0; i < 10; i++) { const x = -32 + i * 7; c.moveTo(x, -25); c.quadraticCurveTo(x + 5, -18, x + 10, -23); } c.stroke(); } });
    penLimb(g, '#64543a', 1.6, p => { p.moveTo(-36, -28); p.lineTo(-24, -20); p.moveTo(31, -30); p.lineTo(38, -22); }, { inner: 0.4 });
  }, 1.8);
}
// variant 0 = 돌 받침 쇠기둥, 1 = 나무 장대에 매단 종이 등롱
export function prDrawLamp(g, variant, lit) {
  const on = lit === undefined ? 1 : lit;
  penShadow(g, 9, 3, 0.38, 1, 0.4);
  penFigure(g, () => {
    if (variant === 0) {
      penPart(g, PR_STONE.base, p => { p.moveTo(-8, 0.6); p.lineTo(-6.4, -9); p.lineTo(6.4, -9); p.lineTo(8, 0.6); p.closePath(); }, { shade: PR_STONE.shade, light: PR_STONE.light, sx: 2.2, sy: 1, lx: 1, ly: 1.2 });
      penLimb(g, PR_IRON.base, 3, p => { p.moveTo(0, -8); p.lineTo(0, -42); }, { light: PR_IRON.light });
      prLantern(g, 0, -53, 11, 13, on);
      return;
    }
    penPart(g, PR_WOOD.base, p => { p.moveTo(-2.6, 0.6); p.lineTo(-1.8, -52); p.lineTo(1.8, -52); p.lineTo(2.6, 0.6); p.closePath(); }, { shade: PR_WOOD.shade, light: PR_WOOD.light, sx: 1.6, sy: 0, lx: 0.9, ly: 0 });
    penLimb(g, PR_WOOD.base, 2.6, p => { p.moveTo(-3, -48.4); p.lineTo(13, -50); }, { light: PR_WOOD.light });
    penLimb(g, PR_WOOD.shade, 1.6, p => { p.moveTo(0.6, -40); p.lineTo(7, -48.6); }, { inner: 0.4 });
    penLimb(g, '#3a2a2a', 0.9, p => { p.moveTo(10, -49); p.lineTo(10, -45); }, { inner: 0 });
    penPart(g, on > 0 ? '#ffc55a' : '#7d7382', p => { p.ellipse(10, -39, 6.8, 7, 0, 0, TAU); p.closePath(); }, {
      shade: on > 0 ? '#d8782e' : '#4e4656', light: on > 0 ? '#fff2c0' : '#aaa0ac', sx: 1.8, sy: 1.8, lx: 1, ly: 1.4,
      inside: c => { if (on > 0) { c.fillStyle = '#fff6d4'; c.beginPath(); c.ellipse(9.4, -38.4, 3.2, 4, 0, 0, TAU); c.fill(); } c.strokeStyle = 'rgba(120,60,30,0.5)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(3, -41.6); c.quadraticCurveTo(10, -39.6, 17, -41.6); c.moveTo(3, -36.8); c.quadraticCurveTo(10, -34.8, 17, -36.8); c.stroke(); },
    });
    for (const [y, w] of [[-46, 3.4], [-32.4, 3]]) penPart(g, '#5a3a30', p => { p.rect(10 - w, y, w * 2, 2); }, { line: 0.5 });
    penLimb(g, '#c95b4c', 1.2, p => { p.moveTo(10, -30); p.lineTo(10, -26); }, { inner: 0.3 });
    if (on > 0) penGlow(g, 10, -39, 17, '#ffb84a', 0.5 * on);
  }, 1.6);
}
const PR_FLAGS = Object.freeze([['#d8644e', '#8a343e', '#ff9c80'], ['#eab94e', '#a0701f', '#ffeaa8'], ['#54bda8', '#22706c', '#b0f2e0']]);
export function prDrawMarketPole(g, variant) {
  const [base, shade, light] = PR_FLAGS[variant % 3];
  penShadow(g, 7, 2.6, 0.36);
  penFigure(g, () => {
    penPart(g, base, p => { p.moveTo(1.4, -46); p.quadraticCurveTo(8, -44, 12.4, -40); p.lineTo(8.4, -38.6); p.lineTo(11, -35); p.quadraticCurveTo(6, -37, 1.4, -36); p.closePath(); }, { shade, light, sx: 0.8, sy: 1.6, lx: 0.4, ly: 1.1 });
    penPart(g, PR_WOOD.base, p => { p.moveTo(-2.6, 0.6); p.lineTo(-1.8, -46); p.lineTo(1.8, -46); p.lineTo(2.6, 0.6); p.closePath(); }, { shade: PR_WOOD.shade, light: PR_WOOD.light, sx: 1.6, sy: 0, lx: 0.9, ly: 0 });
    penBlob(g, PR_BRASS.base, 0, -47.6, 2.7, 2.6, 0, { shade: PR_BRASS.shade, light: PR_BRASS.light, sx: 0.8, sy: 1, lx: 0.6, ly: 0.8, line: 0.6 });
  }, 1.4);
}

// ───────────── 도담의 설치물: 포탑(받침 · 포신) · 불씨 지뢰 · 화염 토템 ─────────────
// 포신: 회전 중심(굴대)이 원점, 오른쪽을 겨눈다. 포구 끝 x = 17. variant 1 = 쌍둥이 포(금테)
export function prDrawCannon(g, variant) {
  const B = variant === 1 ? PR_BRASS : PR_IRON;
  const ring = variant === 1 ? '#fff0b0' : PR_BRASS.base;
  penFigure(g, () => {
    penBlob(g, B.base, -6, 0, 3, 3, 0, { shade: B.shade, sx: 0.8, sy: 1, line: 0.7 });
    penPart(g, B.base, p => { p.moveTo(-5.6, -5); p.quadraticCurveTo(0, -6.8, 8, -4.4); p.lineTo(12, -4.6); p.lineTo(12, 4.6); p.lineTo(8, 4.4); p.quadraticCurveTo(0, 6.8, -5.6, 5); p.closePath(); }, { shade: B.shade, light: B.light, sx: 0.4, sy: 3, lx: 0.4, ly: 1.9 });
    penPart(g, B.base, p => { p.moveTo(11, -5.6); p.lineTo(16.4, -6.6); p.lineTo(16.4, 6.6); p.lineTo(11, 5.6); p.closePath(); }, { shade: B.shade, light: B.light, sx: 0.4, sy: 3, lx: 0.6, ly: 1.9 });
    penPart(g, ring, p => { p.rect(-1.8, -6.2, 3.2, 12.4); }, { shade: PR_BRASS.shade, light: PR_BRASS.light, sx: 0, sy: 3, lx: 0, ly: 1.6, line: 0.6 });
    penPart(g, '#1c0f16', p => { p.ellipse(16.4, 0, 1.9, 5, 0, 0, TAU); p.closePath(); }, { line: 0.6 });
    penDot(g, '#ff9a3a', 16.6, 0, 1.1, 3);
  }, 1.5);
}
export function prDrawTurretBase(g) {
  penShadow(g, 14, 4.4, 0.44);
  penFigure(g, () => {
    // 벌린 다리 셋
    for (const [x0, x1] of [[-6, -12.4], [6, 12.4], [0, 0.4]]) penLimb(g, PR_WOOD.base, 4, p => { p.moveTo(x0 * 0.6, -9); p.lineTo(x1, -0.4); }, { light: PR_WOOD.light });
    // 톱니 받침과 불씨 통
    penPart(g, PR_WOOD.base, p => { p.moveTo(-8, -12.6); p.quadraticCurveTo(-9.4, -7, -7.4, -2.4); p.quadraticCurveTo(0, 0.2, 7.4, -2.4); p.quadraticCurveTo(9.4, -7, 8, -12.6); p.closePath(); }, { shade: PR_WOOD.shade, light: PR_WOOD.light, sx: 3, sy: 0.8, lx: 1.4, ly: 0.8 });
    for (const y of [-11, -4]) penLimb(g, PR_IRON.base, 1.7, p => { p.moveTo(-8.4, y); p.quadraticCurveTo(0, y + 2.4, 8.4, y); }, { inner: 0.4, light: PR_IRON.light });
    penBlob(g, '#2a1218', 0, -6, 3.3, 2.7, 0, { line: 0.7 });
    penDot(g, '#ff9a3a', 0, -5.8, 2.3, 1.7);
    penDot(g, '#fff0b8', -0.3, -6.1, 1.1, 0.8);
    penPart(g, PR_IRON.base, p => { for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; const k = i % 4 < 2 ? 10.4 : 8.6; if (i === 0) p.moveTo(Math.cos(a) * k, -13 + Math.sin(a) * k * 0.34); else p.lineTo(Math.cos(a) * k, -13 + Math.sin(a) * k * 0.34); } p.closePath(); }, { shade: PR_IRON.shade, light: PR_IRON.light, sx: 1.6, sy: 1, lx: 0.8, ly: 0.9, line: 0.7 });
    penPart(g, PR_BRASS.base, p => { p.roundRect(-3, -17.4, 6, 4.8, 1.4); }, { shade: PR_BRASS.shade, light: PR_BRASS.light, sx: 1.6, sy: 0.8, lx: 0.8, ly: 0.8, line: 0.7 });
  }, 1.6);
  penGlow(g, 0, -6, 9, '#ff9a3a', 0.4);
}
export function prDrawMine(g, armed) {
  penShadow(g, 8, 2.8, 0.42);
  penFigure(g, () => {
    penBlob(g, '#4c4460', 0, -6.6, 6.8, 6.8, 0, { shade: '#282238', light: '#9a90b4', sx: 2, sy: 2.4, lx: 1, ly: 1.6 });
    penPart(g, PR_BRASS.base, p => { p.moveTo(-6.8, -8.4); p.quadraticCurveTo(0, -5.8, 6.8, -8.4); p.lineTo(6.8, -5.4); p.quadraticCurveTo(0, -2.8, -6.8, -5.4); p.closePath(); }, { shade: PR_BRASS.shade, light: PR_BRASS.light, sx: 1.8, sy: 0.9, lx: 0.4, ly: 0.7, line: 0.6 });
    penPart(g, PR_IRON.base, p => { p.rect(-2.4, -15.4, 4.8, 3.2); }, { shade: PR_IRON.shade, light: PR_IRON.light, sx: 1.2, sy: 0, lx: 0.6, ly: 0, line: 0.6 });
    if (armed) penLine(g, '#ff9a3a', 1.4, p => { p.moveTo(-4, -2.8); p.lineTo(-1.6, -1.8); p.lineTo(-0.4, -3.2); p.moveTo(2.6, -12); p.lineTo(4, -10.4); });
    penDot(g, armed ? '#ffd26a' : '#7a4a3a', 0, -5.6, 1.7, 1.5);
  }, 1.4);
}
export function prDrawTotem(g) {
  penShadow(g, 12, 3.8, 0.44);
  penFigure(g, () => {
    penPart(g, PR_STONE.base, p => { p.moveTo(-11, 1); p.lineTo(-9, -6.4); p.lineTo(9, -6.4); p.lineTo(11, 1); p.closePath(); }, { shade: PR_STONE.shade, light: PR_STONE.light, sx: 2.4, sy: 1.4, lx: 1, ly: 1.4 });
    // 날개 판자
    for (const s of PR_SIDES) penPart(g, PR_BRASS.base, p => { p.moveTo(s * 5, -25); p.quadraticCurveTo(s * 11, -31, s * 15, -29.4); p.lineTo(s * 12.6, -26); p.lineTo(s * 14, -22.6); p.lineTo(s * 10.6, -20.4); p.lineTo(s * 5, -17.6); p.closePath(); }, { shade: PR_BRASS.shade, light: PR_BRASS.light, sx: 1.4, sy: 1.8, lx: 0.8, ly: 1.2 });
    // 기둥: 부릅뜬 눈과 큰 입의 장승 얼굴
    penPart(g, PR_WOOD.base, p => { p.moveTo(-6.8, -5.6); p.quadraticCurveTo(-7.8, -18, -6.6, -30.4); p.lineTo(6.6, -30.4); p.quadraticCurveTo(7.8, -18, 6.8, -5.6); p.closePath(); }, { shade: PR_WOOD.shade, light: PR_WOOD.light, sx: 3, sy: 0, lx: 1.4, ly: 0.8 });
    penPart(g, PR_WOOD.light, p => { p.moveTo(-6, -27.4); p.lineTo(-0.6, -24.6); p.lineTo(0.6, -24.6); p.lineTo(6, -27.4); p.lineTo(6, -25); p.lineTo(1.6, -20); p.lineTo(-1.6, -20); p.lineTo(-6, -25); p.closePath(); }, { shade: PR_WOOD.shade, sx: 0.8, sy: 1, line: 0.6 });
    for (const s of PR_SIDES) { penBlob(g, '#2a1218', s * 3.4, -22, 2.4, 2, 0, { line: 0 }); penDot(g, '#ffb23e', s * 3.4, -22, 1.5, 1.2); penDot(g, '#fff6d0', s * 3.2, -22.2, 0.7, 0.6); }
    penPart(g, '#2a1218', p => { p.moveTo(-5, -16.4); p.quadraticCurveTo(0, -18.4, 5, -16.4); p.lineTo(4, -10.6); p.quadraticCurveTo(0, -9, -4, -10.6); p.closePath(); }, { line: 0.6 });
    penFill(g, '#ff8a2e', p => { p.moveTo(-3.6, -11.2); p.quadraticCurveTo(0, -15.4, 3.6, -11.2); p.quadraticCurveTo(0, -9.8, -3.6, -11.2); });
    penFill(g, '#fff2d8', p => { for (const x of [-3, 0, 3]) { p.moveTo(x - 1.1, -16.8); p.lineTo(x, -14); p.lineTo(x + 1.1, -16.8); } });
    // 화로
    penPart(g, PR_IRON.base, p => { p.moveTo(-10.4, -34.6); p.lineTo(10.4, -34.6); p.quadraticCurveTo(9, -29, 5.4, -28.6); p.lineTo(-5.4, -28.6); p.quadraticCurveTo(-9, -29, -10.4, -34.6); p.closePath(); }, { shade: PR_IRON.shade, light: PR_IRON.light, sx: 2.6, sy: 1.6, lx: 1, ly: 1.2 });
    penBlob(g, '#ff8a2e', 0, -34.6, 8.4, 2.2, 0, { line: 0.6 });
    penDot(g, '#ffe08a', 0, -34.8, 5, 1.2);
  }, 1.6);
}
