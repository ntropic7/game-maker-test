// v0.38 돌거북(갯마을). 비석을 지던 돌거북(귀부)이 과수원의 그 등대를 업고 바다를 건넌다. 설계 docs/design/afterlight-v038-turtle.md §2.
// 등딱지는 육각 무늬(귀갑문)를 새긴 돌이다. 사람이 늘수록 위에 마을이 서고, 성벽이 둘리고, 철갑과 쇠못이 덮인다. 고른 장비도 그 자리에 그대로 보인다.
// 원점 = 등대 밑동(core VOYAGE.home). 화면은 남쪽 하늘에서 비스듬히 내려다본다: 높이는 위로(TU_RISE), 바닥은 납작하게.
// 굽는 그림만 있다(turtleBake.js가 판마다 한 번 굽는다). 움직이는 것(머리 · 지느러미 · 꼬리)은 조각으로 따로 굽는다.
import { TAU, clamp } from '../core/math.js';
import { PEN_INK, penBlob, penCurve, penDot, penFigure, penFill, penGlow, penHash, penLimb, penLine, penOnly, penPart, penSpike } from './pen.js';

export const TU_MID = -10; // 등딱지 가운데(등대 밑동에서 위로)
const TU_RX = 83; // 둥근 등의 반지름
const TU_RY = 69;
const TU_RIM = 1.135; // 가장자리 판까지
const TU_HIGH = 25; // 등이 솟은 만큼(화면 높이)
const TU_LIGHT = [-0.5, -0.42, 0.76];

// 색 섞기
const tuHex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const tuMix = (a, b, k) => {
  const p = tuHex(a);
  const q = tuHex(b);
  return `#${p.map((v, i) => Math.round(clamp(v + (q[i] - v) * k, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
};

// 단계마다의 살갗과 돌빛
export const TU_TONES = Object.freeze([
  Object.freeze({ lit: '#c3c8b3', mid: '#8f9c8b', dark: '#566660', groove: '#3f4d4b', skin: '#7f9382', skinLit: '#aebd9f', skinDark: '#4d6159', belly: '#c9c39a' }),
  Object.freeze({ lit: '#c9ceb2', mid: '#90a084', dark: '#546a58', groove: '#3d5145', skin: '#7c9a7c', skinLit: '#b2c795', skinDark: '#486455', belly: '#d2ca97' }),
  Object.freeze({ lit: '#cdd2b6', mid: '#8fa38a', dark: '#506a5f', groove: '#395048', skin: '#6f9a80', skinLit: '#a9ca9a', skinDark: '#416257', belly: '#d8cd95' }),
  Object.freeze({ lit: '#93b3ad', mid: '#4c7a77', dark: '#274a50', groove: '#173238', skin: '#5b9a86', skinLit: '#9ad0a6', skinDark: '#30605a', belly: '#e0cf8d' }),
]);

// 둥근 등의 한 자리: (u, v) = 가운데를 0으로 본 자리(반지름 1), up = 등에서 더 솟은 만큼
export function tuDome(u, v, up = 0) {
  const r2 = Math.min(1, u * u + v * v);
  return [u * TU_RX, TU_MID + v * TU_RY - TU_HIGH * (1 - r2) ** 0.8 - up];
}
const tuShade = (u, v) => {
  const k = 0.86;
  const nx = u * k;
  const ny = v * k;
  const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
  return clamp(nx * TU_LIGHT[0] + ny * TU_LIGHT[1] + nz * TU_LIGHT[2], 0, 1);
};
const tuTone = (T, k) => (k > 0.72 ? tuMix(T.mid, T.lit, clamp((k - 0.72) / 0.24, 0, 1)) : tuMix(T.dark, T.mid, clamp((k - 0.3) / 0.42, 0, 1)));

function tuRing(g, k, dy = 0, wave = 0) {
  const n = 96;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const r = k * (1 + wave * Math.cos(a * 24));
    const x = Math.cos(a) * TU_RX * r;
    const y = TU_MID + Math.sin(a) * TU_RY * r + dy;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.closePath();
}

// ── 등딱지 ──
export function tuShell(g, stage = 0, has = {}) {
  const T = TU_TONES[stage];
  penFigure(g, () => {
    // 물에 닿는 옆면
    penPart(g, tuMix(T.dark, '#1d2c36', 0.42), p => tuRing(p, TU_RIM - 0.01, 13, 0.012), { line: 0 });
    // 가장자리 판
    penPart(g, T.mid, p => tuRing(p, TU_RIM, 0, 0.016), { line: 1.1 });
  }, 2.6);
  // 옆면의 돌결
  g.save();
  g.beginPath();
  tuRing(g, TU_RIM - 0.01, 13, 0.012);
  g.clip();
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    if (Math.sin(a) < -0.1) continue;
    penLine(g, 'rgba(12,20,28,0.5)', 1.2, p => { p.moveTo(Math.cos(a) * TU_RX * TU_RIM, TU_MID + Math.sin(a) * TU_RY * TU_RIM - 2); p.lineTo(Math.cos(a) * TU_RX * TU_RIM * 0.99, TU_MID + Math.sin(a) * TU_RY * TU_RIM + 15); });
  }
  g.restore();
  // 가장자리 판 스물넷
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * TAU;
    const a1 = ((i + 1) / 24) * TAU;
    const am = (a0 + a1) / 2;
    const k = tuShade(Math.cos(am) * 0.95, Math.sin(am) * 0.95) + (penHash(i, 3) - 0.5) * 0.1;
    const pt = (a, r, dy = 0) => [Math.cos(a) * TU_RX * r, TU_MID + Math.sin(a) * TU_RY * r + dy];
    const fill = stage === 3 ? tuMix('#8a7440', '#ecd18a', clamp(k * 1.05 - 0.1, 0, 1)) : tuTone(T, k * 0.94);
    penPart(g, fill, p => {
      p.moveTo(...pt(a0 + 0.012, 1.0));
      p.lineTo(...pt(a0 + 0.012, TU_RIM - 0.012));
      p.quadraticCurveTo(...pt(am, TU_RIM + 0.035), ...pt(a1 - 0.012, TU_RIM - 0.012));
      p.lineTo(...pt(a1 - 0.012, 1.0));
      p.closePath();
    }, { line: 1, ink: 'rgba(18,16,30,0.75)', light: tuMix(fill, '#ffffff', 0.22), lx: 1, ly: 1.2 });
  }
  // 둥근 등: 바탕
  g.save();
  g.beginPath();
  tuRing(g, 1.005);
  g.fillStyle = T.groove;
  g.fill();
  g.strokeStyle = PEN_INK;
  g.lineWidth = 1.5;
  g.stroke();
  g.restore();
  g.save();
  g.beginPath();
  tuRing(g, 0.995);
  g.clip();
  tuScutes(g, stage, T);
  g.restore();
  // 바위 등의 이끼와 따개비
  if (stage < 3) tuMoss(g, stage);
  tuPlinth(g, stage, T);
}

// 육각 무늬(귀갑문): 칸 안에 칸을 한 번 더 새긴다
function tuScutes(g, stage, T) {
  const s = 0.232;
  const cells = [];
  for (let q = -5; q <= 5; q++) {
    for (let r = -5; r <= 5; r++) {
      const u = 1.5 * s * q;
      const v = Math.sqrt(3) * s * (r + (Math.abs(q) % 2) * 0.5) * 1.04 + 0.03;
      if (Math.hypot(u, v) > 1.19) continue;
      cells.push([u, v, q, r]);
    }
  }
  cells.sort((a, b) => a[1] - b[1]);
  const poly = (u, v, k, up = 0) => Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * TAU;
    let pu = u + Math.cos(a) * s * k;
    let pv = v + Math.sin(a) * s * k * 1.04;
    const d = Math.hypot(pu, pv);
    if (d > 0.985) { pu *= 0.985 / d; pv *= 0.985 / d; }
    return tuDome(pu, pv, up);
  });
  const path = pts => p => { pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); };
  for (const [u, v, q, r] of cells) {
    const k = tuShade(u, v) + (penHash(q * 3 + 1, r * 7 + 2) - 0.5) * 0.12;
    if (stage === 3) {
      const iron = tuTone(T, k);
      penPart(g, iron, path(poly(u, v, 0.95, 1.5)), { line: 1.1, light: tuMix(iron, '#e8fff4', 0.3), lx: 1.4, ly: 1.6, shade: tuMix(iron, '#0a1a24', 0.4) });
      penPart(g, tuMix(iron, '#bff0dc', 0.16), path(poly(u, v, 0.6, 2.4)), { line: 0.7, ink: 'rgba(240,206,120,0.85)' });
    } else {
      const stone = tuTone(T, k);
      penPart(g, stone, path(poly(u, v, 0.93)), { line: 0.9, ink: 'rgba(24,24,38,0.7)', light: tuMix(stone, '#fffbe4', 0.26), lx: 1.2, ly: 1.4, shade: tuMix(stone, '#16242c', 0.26), sx: 1.6, sy: 1.8 });
      penPart(g, tuMix(stone, T.groove, 0.2), path(poly(u, v, 0.62)), { line: 0.9, ink: 'rgba(30,34,44,0.5)' });
      penPart(g, tuMix(stone, T.lit, 0.14), path(poly(u, v, 0.4)), { line: 0.6, ink: 'rgba(30,34,44,0.34)' });
    }
  }
  // 칸 사이의 금
  if (stage < 3) for (let i = 0; i < 9; i++) {
    const a = penHash(i, 41) * TAU;
    const r = 0.34 + penHash(i, 17) * 0.52;
    const [x, y] = tuDome(Math.cos(a) * r, Math.sin(a) * r);
    penLine(g, 'rgba(26,26,40,0.55)', 0.9, p => { p.moveTo(x, y); p.lineTo(x + 5 - penHash(i, 2) * 10, y + 4); p.lineTo(x + 8 - penHash(i, 5) * 12, y + 9); });
  }
}

function tuMoss(g, stage) {
  const n = stage ? 11 : 15;
  for (let i = 0; i < n; i++) {
    const a = penHash(i, 7) * TAU;
    const r = 0.52 + penHash(i, 23) * 0.46;
    const u = Math.cos(a) * r;
    const v = Math.sin(a) * r;
    const [x, y] = tuDome(u, v);
    const w = 6 + penHash(i, 31) * 9;
    const color = i % 3 === 0 ? '#6f9a4e' : i % 3 === 1 ? '#557f48' : '#7fae5a';
    penPart(g, color, p => penCurve(p, Array.from({ length: 7 }, (_, k) => { const b = (k / 7) * TAU; const q = w * (0.66 + penHash(i, k + 60) * 0.46); return [x + Math.cos(b) * q, y + Math.sin(b) * q * 0.62]; })), { line: 0.8, ink: 'rgba(22,34,30,0.6)', light: tuMix(color, '#e8ff9a', 0.34), lx: 1, ly: 1.4 });
    for (let k = 0; k < 3; k++) penLine(g, tuMix(color, '#e8ff9a', 0.24), 1, p => { const bx = x + (k - 1) * w * 0.4; p.moveTo(bx, y); p.quadraticCurveTo(bx + 1, y - 4, bx + 2.6 - k, y - 6 - (k % 2) * 2); });
    if (i % 4 === 1) { penDot(g, '#f4f0e0', x + 2, y - 3, 1.3); penDot(g, '#f7c948', x + 2, y - 3, 0.6); }
  }
  // 따개비: 물가에 다닥다닥
  for (let i = 0; i < 9; i++) {
    const a = 0.35 + penHash(i, 91) * 2.4;
    const x = Math.cos(a) * TU_RX * 1.09;
    const y = TU_MID + Math.sin(a) * TU_RY * 1.09 + 5;
    penBlob(g, '#d8d2c4', x, y, 2.5, 2, 0, { line: 0.8, light: '#ffffff', lx: 0.6, ly: 0.6 });
    penDot(g, '#5a4a58', x + 0.2, y - 0.2, 1, 0.8);
  }
}

// 비석이 서 있던 자리: 연꽃잎을 새긴 둥근 돌받침. 지금은 등대가 서 있다
function tuPlinth(g, stage, T) {
  const cy = -1;
  const rx = 43;
  const ry = 27;
  penFigure(g, () => {
    penPart(g, tuMix(T.dark, '#20303a', 0.3), p => { p.ellipse(0, cy + 7, rx + 2, ry + 2, 0, 0, TAU); p.closePath(); }, { line: 0 });
    penPart(g, '#8b93a6', p => { p.ellipse(0, cy, rx, ry, 0, 0, TAU); p.closePath(); }, { line: 0.8 });
  }, 1.6);
  // 연꽃잎
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.5) / 20) * TAU;
    if (Math.sin(a) < -0.35) continue;
    const x = Math.cos(a) * (rx - 1);
    const y = cy + Math.sin(a) * (ry - 1) + 3.4;
    penBlob(g, i % 2 ? '#a9afbe' : '#bcc2cd', x, y, 5.6, 4.2, 0, { line: 0.8, light: '#e6eaf0', lx: 0.8, ly: 0.9 });
  }
  // 윗면: 과수원 등대 마당과 같은 돌바닥
  penPart(g, '#7f8aa2', p => { p.ellipse(0, cy - 1, rx - 5, ry - 4, 0, 0, TAU); p.closePath(); }, { line: 1, inside: () => {
    for (let ring = 0; ring < 3; ring++) {
      const n = [9, 14, 19][ring];
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU + ring * 0.2;
        const a1 = ((i + 1) / n) * TAU + ring * 0.2;
        const r0 = [0.36, 0.6, 0.82][ring];
        const r1 = [0.6, 0.82, 1.02][ring];
        const tone = 0.24 + penHash(i, ring + 5) * 0.5;
        penPart(g, tuMix('#5f6b86', '#a3adc0', tone), p => {
          for (let k = 0; k <= 3; k++) { const a = a0 + ((a1 - a0) * k) / 3; const x = Math.cos(a) * (rx - 5) * r1; const y = cy - 1 + Math.sin(a) * (ry - 4) * r1; if (k) p.lineTo(x, y); else p.moveTo(x, y); }
          for (let k = 3; k >= 0; k--) { const a = a0 + ((a1 - a0) * k) / 3; p.lineTo(Math.cos(a) * (rx - 5) * r0, cy - 1 + Math.sin(a) * (ry - 4) * r0); }
          p.closePath();
        }, { line: 0.8, ink: 'rgba(30,32,52,0.65)' });
      }
    }
  } });
  penLine(g, '#e8c266', 1.8, p => p.ellipse(0, cy - 1, rx - 5, ry - 4, 0, 0, TAU));
}

// ── 머리 ── 용을 닮은 귀부의 머리. yaw = 보는 쪽(0 = 북쪽(화면 안쪽), +면 오른쪽으로 돈다). 남쪽을 돌아보면 얼굴이 보인다.
// 머리에 붙은 자리 [a 오른쪽, b 앞(주둥이), c 위]를 그 방향으로 돌려 화면에 놓고, 카메라에서 먼 것부터 그린다
export const TU_TURNS = 24;
export function tuHead(g, yaw, stage = 0, { open = 0, glow = 0 } = {}) {
  const T = TU_TONES[stage];
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const at = (a, b, c) => {
    const east = a * cos + b * sin;
    const south = a * sin - b * cos;
    return { x: east, y: south * 0.8 - c * 0.66, d: south * 0.6 + c * 0.8 };
  };
  const skin = T.skin;
  const lit = T.skinLit;
  const dark = T.skinDark;
  const gold = stage === 3;
  const parts = [];
  const add = (a, b, c, draw, bias = 0) => { const q = at(a, b, c); parts.push({ d: q.d + bias, draw: () => draw(q) }); };
  const shade = { shade: dark, light: lit, sx: 3, sy: 3.4, lx: 1.8, ly: 2 };
  // 턱 · 주둥이 · 코
  add(0, 15, -10 - open * 5, q => penBlob(g, tuMix(skin, dark, 0.35), q.x, q.y, 12.5, 8.4, 0, { shade: dark, light: skin }));
  if (open) add(0, 17, -6, q => penBlob(g, '#5a1f2c', q.x, q.y, 10.5, 6.5 + open * 2, 0, { line: 0.8 }));
  add(0, 9, -1, q => penBlob(g, skin, q.x, q.y, 16, 13, 0, shade));
  add(0, 19, 0, q => penBlob(g, skin, q.x, q.y, 13.4, 10.4, 0, shade));
  add(0, 26, 3, q => penBlob(g, tuMix(skin, lit, 0.3), q.x, q.y, 8.6, 6.8, 0, shade));
  for (const s of [-1, 1]) add(s * 4.6, 31, 5, q => penOnly(() => penDot(g, '#22202e', q.x, q.y, 1.7, 1.4)), 1);
  // 이빨: 돌에 새긴 네모난 이
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(s * (12.4 - i * 1.4), 13 + i * 5.4, -6.4, q => penPart(g, '#efe9d2', p => { p.rect(q.x - 1.9, q.y - 1.4, 3.8, 4.4); p.closePath(); }, { line: 0.7 }), 0.5);
  // 머리통
  add(0, 0, 0, q => penBlob(g, skin, q.x, q.y, 19.5, 18, 0, shade));
  // 뺨의 돌비늘
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(s * 17.5, -3 + i * 4, 1 - i * 3.6, q => penBlob(g, tuMix(skin, lit, 0.35), q.x, q.y, 4.4, 3.8, 0, { line: 0.8, light: lit, lx: 0.7, ly: 0.8 }), 0.6);
  // 뒤통수의 말린 털: 돌에 새긴 소용돌이
  const curls = [[0, -15, 13, 7], [-10, -13, 9, 6.2], [10, -13, 9, 6.2], [-15, -8, 0, 6], [15, -8, 0, 6], [-6, -18, 2, 6.4], [6, -18, 2, 6.4], [0, -19, -7, 6], [-12, -14, -7, 5.4], [12, -14, -7, 5.4]];
  const hair = gold ? ['#d9a63e', '#ffe39a', '#94661f'] : [tuMix(skin, '#e9efd0', 0.34), tuMix(lit, '#ffffff', 0.4), tuMix(dark, skin, 0.4)];
  for (const [a, b, c, r] of curls) {
    add(a, b, c, q => {
      penBlob(g, hair[0], q.x, q.y, r, r * 0.92, 0, { shade: hair[2], light: hair[1], sx: 1.7, sy: 1.9, lx: 1, ly: 1.1, line: 1 });
      penLine(g, 'rgba(24,24,40,0.7)', 1, p => { for (let k = 0; k <= 14; k++) { const t = k / 14; const w = t * 5.4 + (a > 0 ? 0 : 3.14); const rr = r * 0.68 * (1 - t * 0.86); const x = q.x + Math.cos(w) * rr; const y = q.y + Math.sin(w) * rr * 0.92; if (k) p.lineTo(x, y); else p.moveTo(x, y); } });
    }, b < -8 ? 1.5 : 0.4);
  }
  // 뿔
  for (const s of [-1, 1]) {
    const from = at(s * 8, -3, 15);
    const to = at(s * 15, -15, 33);
    const bend = at(s * 17, -8, 24);
    parts.push({ d: from.d + 2, draw: () => {
      const c = gold ? '#f2c24e' : '#d9d2b4';
      penPart(g, c, p => {
        const nx = (to.y - from.y);
        const ny = -(to.x - from.x);
        const l = Math.hypot(nx, ny) || 1;
        const w = 4.4;
        p.moveTo(from.x + (nx / l) * w, from.y + (ny / l) * w);
        p.quadraticCurveTo(bend.x + (nx / l) * w * 0.6, bend.y + (ny / l) * w * 0.6, to.x, to.y);
        p.quadraticCurveTo(bend.x - (nx / l) * w * 0.7, bend.y - (ny / l) * w * 0.7, from.x - (nx / l) * w, from.y - (ny / l) * w);
        p.closePath();
      }, { shade: gold ? '#a56c1e' : '#9a9276', light: '#fff8dc', lx: 1, ly: 1.2 });
    } });
  }
  // 귀(지느러미 모양)
  for (const s of [-1, 1]) {
    const q = at(s * 17, -5, 5);
    const tip = at(s * 32, -13, 9);
    const low = at(s * 25, -13, -5);
    parts.push({ d: q.d + 0.8, draw: () => {
      penPart(g, gold ? '#c9882e' : tuMix(skin, '#e07a56', 0.36), p => { const u = at(s * 15, -2, 10); const v = at(s * 16, -7, -3); p.moveTo(u.x, u.y); p.quadraticCurveTo((u.x + tip.x) / 2, (u.y + tip.y) / 2 - 3, tip.x, tip.y); p.quadraticCurveTo((low.x + tip.x) / 2, (low.y + tip.y) / 2, low.x, low.y); p.quadraticCurveTo((low.x + v.x) / 2, (low.y + v.y) / 2 + 1, v.x, v.y); p.closePath(); }, { shade: tuMix(dark, '#7a3a36', 0.4), light: tuMix(lit, '#ffd0a8', 0.5), lx: 1, ly: 1.2 });
      penLine(g, 'rgba(24,20,36,0.55)', 0.9, p => { p.moveTo(q.x, q.y); p.lineTo((tip.x + q.x) / 2 + (tip.x - q.x) * 0.28, (tip.y + q.y) / 2 + (tip.y - q.y) * 0.28); p.moveTo(q.x, q.y); p.lineTo((low.x + q.x) / 2 + (low.x - q.x) * 0.24, (low.y + q.y) / 2 + (low.y - q.y) * 0.24); });
    } });
  }
  // 눈: 바라보는 쪽이 화면을 향할 때만 보인다
  for (const s of [-1, 1]) {
    const q = at(s * 12.6, 10, 8);
    const n = at(s * 0.78, 0.6, 0.18);
    const face = clamp((n.d + 0.08) * 2.6, 0, 1);
    if (face <= 0.02) continue;
    parts.push({ d: q.d + 3, draw: () => {
      const w = 5.9 * (0.4 + 0.6 * face);
      penBlob(g, '#fff9e2', q.x, q.y, w, 5.9, 0, { line: 1.3, ink: PEN_INK });
      penOnly(() => {
        const look = Math.sign(sin || 1) * 1.1 * Math.min(1, Math.abs(sin) * 1.4);
        penDot(g, gold ? '#ff9a2e' : '#f0a52e', q.x + look, q.y + 0.5, w * 0.66, 4);
        penDot(g, '#1c1424', q.x + look, q.y + 0.6, w * 0.36, 2.6);
        penDot(g, '#ffffff', q.x + look - 1.4, q.y - 1.3, 1.2);
      });
      // 돌로 새긴 눈두덩
      penLimb(g, gold ? '#e2b24a' : tuMix(skin, lit, 0.45), 4, p => { p.moveTo(q.x - w * 1.24, q.y - 3.8 + (s * cos > 0 ? 0 : 0.6)); p.quadraticCurveTo(q.x, q.y - 9.4, q.x + w * 1.24, q.y - 3.8); }, { light: tuMix(lit, '#ffffff', 0.35) });
    } });
  }
  // 수염
  for (const s of [-1, 1]) {
    const a = at(s * 9, 24, -5);
    const b = at(s * 21, 24, -11);
    const c = at(s * 27, 13, -4);
    parts.push({ d: a.d + 1.4, draw: () => penLimb(g, gold ? '#ffd66e' : '#eef0da', 2.4, p => { p.moveTo(a.x, a.y); p.quadraticCurveTo(b.x, b.y, c.x, c.y); }, { inner: 0.8 }) });
  }
  add(0, 14, -17, q => {
    for (const k of [-1, 0, 1]) penLimb(g, gold ? '#ffd66e' : '#e4e8cf', 4.4 - Math.abs(k), p => { p.moveTo(q.x + k * 4, q.y - 2); p.quadraticCurveTo(q.x + k * 6, q.y + 5, q.x + k * 3.6 - sin * 3, q.y + 11 - Math.abs(k) * 3); }, { inner: 0.8 });
  }, -4);
  // 이마의 구슬(철갑 거북)
  if (gold) add(0, 8, 17, q => { penBlob(g, '#f7d774', q.x, q.y, 5, 4.4, 0, { line: 1, light: '#fff6cf' }); penDot(g, '#e2483a', q.x, q.y, 2.6, 2.3); penDot(g, '#ffd9c8', q.x - 0.8, q.y - 0.8, 0.8); }, 2);
  parts.sort((p, q) => p.d - q.d);
  penFigure(g, () => { for (const part of parts) part.draw(); }, 2.2);
  if (glow > 0) { const q = at(0, 24, -4); penGlow(g, q.x, q.y, 30, '#ff9a3a', glow); }
}

// 목: 등딱지 앞에서 솟아 머리 밑까지. (hx, hy) = 머리 가운데
export function tuNeck(g, hx, hy, stage = 0) {
  const T = TU_TONES[stage];
  const x0 = 0;
  const y0 = TU_MID - TU_RY * 0.94;
  const path = p => { p.moveTo(x0, y0 + 16); p.bezierCurveTo(x0 - hx * 0.24, y0 - 14, hx * 0.72, hy + 40, hx, hy + 6); };
  penFigure(g, () => penLimb(g, T.skin, 29, path, { inner: 0, cap: 'butt' }), 2.4);
  g.save();
  penLine(g, T.skinDark, 29, path);
  g.translate(-3.4, -1);
  penLine(g, T.skin, 21, path);
  g.translate(-4, 0);
  penLine(g, T.skinLit, 7, path);
  g.restore();
  // 목의 주름과 등줄기 돌기
  const at = t => { const q = 1 - t; const [ax, ay, bx, by, cx, cy, dx, dy] = [x0, y0 + 16, x0 - hx * 0.24, y0 - 14, hx * 0.72, hy + 40, hx, hy + 6]; return [q * q * q * ax + 3 * q * q * t * bx + 3 * q * t * t * cx + t * t * t * dx, q * q * q * ay + 3 * q * q * t * by + 3 * q * t * t * cy + t * t * t * dy]; };
  for (let i = 0; i < 5; i++) {
    const [x, y] = at(0.16 + i * 0.17);
    penLine(g, 'rgba(24,26,40,0.42)', 1.2, p => { p.moveTo(x - 13, y - 1); p.quadraticCurveTo(x, y + 6, x + 13, y - 1); });
  }
  for (let i = 0; i < 5; i++) {
    const [x, y] = at(0.2 + i * 0.165);
    const c = stage === 3 ? '#e2b24a' : tuMix(T.skinLit, '#fff6d8', 0.4);
    penFigure(g, () => penPart(g, c, p => { p.moveTo(x - 5, y + 3); p.quadraticCurveTo(x - 1, y - 2, x, y - 9); p.quadraticCurveTo(x + 1.5, y - 2, x + 5, y + 3); p.closePath(); }, { shade: tuMix(c, '#3a4a44', 0.5), light: '#fffbe6', lx: 0.8, ly: 1 }), 1.2);
  }
}

// ── 지느러미 ── 뿌리가 (0, 0), 끝이 +x. front = 앞지느러미(크고 노처럼 젓는다)
export function tuFin(g, front = true, stage = 0) {
  const T = TU_TONES[stage];
  const L = front ? 88 : 48;
  const W = front ? 21 : 15;
  const outline = [[-14, -W * 0.7], [L * 0.24, -W * 1.02], [L * 0.62, -W * 0.72], [L * 0.94, W * 0.1], [L, W * 0.62], [L * 0.86, W * 0.82], [L * 0.55, W * 0.78], [L * 0.2, W * 0.9], [-14, W * 0.7]];
  penFigure(g, () => penPart(g, T.skin, p => penCurve(p, outline), { shade: T.skinDark, light: T.skinLit, sx: 3, sy: 5, lx: 1.6, ly: 3, line: 1 }), 2.4);
  g.save();
  g.beginPath();
  penCurve(g, outline);
  g.clip();
  // 앞날의 돌비늘 · 안쪽 비늘
  for (let i = 0; i < (front ? 9 : 5); i++) {
    const t = i / (front ? 9 : 5);
    const x = t * L * 0.94;
    const y = -W * 0.66 + t * t * W * 1.0;
    penBlob(g, tuMix(T.skinLit, '#ffffff', 0.12), x + 3, y, 6.4 - t * 2.4, 4.4 - t * 1.2, 0.2 + t * 0.5, { line: 0.9, light: '#f6fbe0', lx: 0.8, ly: 0.9 });
  }
  for (let i = 0; i < (front ? 16 : 8); i++) {
    const t = penHash(i, 12);
    const x = 4 + t * L * 0.76;
    const y = -W * 0.1 + penHash(i, 27) * W * 0.62 + t * 5;
    penBlob(g, tuMix(T.skin, i % 2 ? T.skinLit : T.skinDark, 0.34), x, y, 4.4, 3.2, 0.3, { line: 0.7, ink: 'rgba(24,26,40,0.4)' });
  }
  g.restore();
  if (stage === 3) { // 쇠테
    for (const x of front ? [14, 36] : [10]) {
      penFigure(g, () => penPart(g, '#c99b3e', p => { p.moveTo(x - 4, -W * 1.02); p.quadraticCurveTo(x + 2, 0, x - 3, W * 0.92); p.lineTo(x + 5, W * 0.9); p.quadraticCurveTo(x + 10, 0, x + 4, -W); p.closePath(); }, { shade: '#7c5520', light: '#ffe7a2', line: 0.8 }), 1.2);
      for (const y of [-W * 0.5, 0, W * 0.5]) penDot(g, '#fff0bc', x + 2.6, y, 1.3);
    }
  } else if (stage < 2) for (let i = 0; i < 3; i++) penDot(g, '#6f9a4e', 8 + i * 13, -W * 0.72 + i * 3, 4.6 - i, 2.4);
}

// 꼬리: 뿌리가 (0, 0), 끝이 아래
export function tuTail(g, stage = 0) {
  const T = TU_TONES[stage];
  const body = [[-11, -8], [-9, 8], [-3, 22], [4, 31], [6, 20], [10, 7], [11, -8]];
  penFigure(g, () => penPart(g, T.skin, p => penCurve(p, body), { shade: T.skinDark, light: T.skinLit, sx: 3, sy: 3, lx: 1.4, ly: 1.4 }), 2.2);
  for (let i = 0; i < 3; i++) {
    const y = 0 + i * 9;
    const c = stage === 3 ? '#e2b24a' : tuMix(T.skinLit, '#fff6d8', 0.4);
    penFigure(g, () => penPart(g, c, p => { p.moveTo(-5 + i, y + 3); p.lineTo(i * 0.8, y - 7 + i); p.lineTo(5 - i * 0.4, y + 3); p.closePath(); }, { shade: tuMix(c, '#3a4a44', 0.5), line: 0.7 }), 1);
  }
}

// ── 등 위에 서는 것 ──
// 기와집(tile) · 초가집. (x, y) = 앞벽 밑 가운데
function tuHouse(g, x, y, s = 1, tile = false, flip = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s * flip, s);
  penFigure(g, () => {
    penPart(g, '#efe0bd', p => { p.rect(-12, -13, 24, 13); p.closePath(); }, { shade: '#c3a888', sx: 4, sy: 1 });
    if (tile) {
      penPart(g, '#4d5f8c', p => { p.moveTo(-20, -11); p.quadraticCurveTo(-14, -15, -11, -26); p.lineTo(11, -26); p.quadraticCurveTo(14, -15, 20, -11); p.quadraticCurveTo(0, -15.4, -20, -11); p.closePath(); }, { shade: '#2f3b63', light: '#8ea4d4', lx: 1.4, ly: 1.8 });
      penPart(g, '#e9ecf4', p => { p.moveTo(-12.4, -27.6); p.quadraticCurveTo(0, -25.4, 12.4, -27.6); p.lineTo(11.6, -24.6); p.quadraticCurveTo(0, -23, -11.6, -24.6); p.closePath(); }, { line: 0.8 });
    } else {
      penPart(g, '#e0b85e', p => penCurve(p, [[-19, -10], [-15, -20], [-5, -27], [5, -27], [15, -20], [19, -10], [0, -12.6]]), { shade: '#a87b34', light: '#ffe9a2', sx: 3.4, sy: 3, lx: 1.6, ly: 2 });
    }
  }, 1.6);
  if (tile) penLine(g, 'rgba(26,30,58,0.6)', 0.9, p => { for (const k of [-0.66, -0.33, 0, 0.33, 0.66]) { p.moveTo(k * 10, -24.4); p.quadraticCurveTo(k * 13, -18, k * 18, -13.2); } });
  else penLine(g, 'rgba(110,74,28,0.7)', 1, p => { for (const k of [-0.6, -0.2, 0.2, 0.6]) { p.moveTo(k * 9, -25.6); p.quadraticCurveTo(k * 16, -19, k * 19, -12.2); } p.moveTo(-15.4, -18.6); p.quadraticCurveTo(0, -23.6, 15.4, -18.6); });
  // 불 켜진 문과 창
  penPart(g, '#ffd978', p => { p.rect(-9.4, -9.6, 7, 7.2); p.closePath(); }, { line: 0.9 });
  penPart(g, '#ffe6a0', p => { p.rect(2, -10, 7.4, 10); p.closePath(); }, { line: 0.9 });
  penLine(g, '#8a5530', 0.8, p => { p.moveTo(-5.9, -9.6); p.lineTo(-5.9, -2.4); p.moveTo(-9.4, -6); p.lineTo(-2.4, -6); p.moveTo(5.7, -10); p.lineTo(5.7, 0); });
  penGlow(g, 3, -6, 17, '#ffcf6a', 0.5);
  g.restore();
}
function tuLamp(g, x, y, s = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  penFigure(g, () => { penLimb(g, '#7a4a2c', 2, p => { p.moveTo(0, 0); p.lineTo(0, -19); p.quadraticCurveTo(0, -23, 4.6, -23); }, { inner: 0.4 }); penBlob(g, '#ffb84a', 5, -16.4, 4, 4.8, 0, { line: 0.9, light: '#fff3bd', lx: 1.3, ly: 1.4 }); }, 1.2);
  penLine(g, '#c23a2e', 1.3, p => { p.moveTo(2.8, -21); p.lineTo(7.2, -21); p.moveTo(2.8, -11.8); p.lineTo(7.2, -11.8); });
  penGlow(g, 5, -16, 15, '#ffb84a', 0.75);
  g.restore();
}
function tuPine(g, x, y, s = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  penFigure(g, () => {
    penLimb(g, '#8a5236', 4, p => { p.moveTo(0, 0); p.quadraticCurveTo(-5, -9, 1, -17); p.quadraticCurveTo(5, -22, 2, -27); }, { light: '#b87a50' });
    for (const [cx, cy, rx, ry] of [[-7, -17, 9, 5], [9, -21, 9, 5], [0, -30, 11, 6]]) penPart(g, '#3f7a52', p => penCurve(p, Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * TAU; const q = i % 2 ? 1 : 0.84; return [cx + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q]; })), { shade: '#25553f', light: '#8cc97a', lx: 1.2, ly: 1.8 });
  }, 1.4);
  g.restore();
}
// 가장자리의 한 자리(각 a, 가운데에서 k배, 위로 up)
const tuEdge = (a, k = 1.06, up = 0) => [Math.cos(a) * TU_RX * k, TU_MID + Math.sin(a) * TU_RY * k - up];

// 성벽: 가장자리를 두른다. 북쪽부터 그려 남쪽이 앞에 온다
function tuWalls(g, stage) {
  const n = 32;
  const stone = stage === 3 ? ['#5d8c88', '#2d5a5c', '#a8d6c8'] : ['#b3aea6', '#76727c', '#ebe6d6'];
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.sin((a + 0.5) / n * TAU) - Math.sin((b + 0.5) / n * TAU));
  for (const i of order) {
    const a0 = (i / n) * TAU;
    const a1 = ((i + 1) / n) * TAU;
    const am = (a0 + a1) / 2;
    const south = Math.sin(am);
    if (Math.abs(Math.cos(am)) < 0.12 && south > 0) continue; // 남문
    const high = 11 + (i % 2 ? 0 : 4.4);
    const [x0, y0] = tuEdge(a0);
    const [x1, y1] = tuEdge(a1);
    const k = 0.5 - Math.cos(am) * 0.26 - south * 0.12;
    const fill = tuMix(stone[1], stone[0], clamp(k + 0.35, 0, 1));
    penFigure(g, () => {
      penPart(g, south < 0 ? tuMix(fill, stone[1], 0.5) : fill, p => { p.moveTo(x0, y0); p.lineTo(x1, y1); p.lineTo(x1, y1 - high); p.lineTo(x0, y0 - high); p.closePath(); }, { line: 0.8 });
      const [u0, v0] = tuEdge(a0, 1.0);
      const [u1, v1] = tuEdge(a1, 1.0);
      penPart(g, tuMix(fill, stone[2], 0.55), p => { p.moveTo(x0, y0 - high); p.lineTo(x1, y1 - high); p.lineTo(u1, v1 - high); p.lineTo(u0, v0 - high); p.closePath(); }, { line: 0.8 });
    }, 1.2);
    if (south > 0.05) penLine(g, 'rgba(24,22,38,0.35)', 0.9, p => { p.moveTo(x0, y0 - high * 0.48); p.lineTo(x1, y1 - high * 0.48); p.moveTo((x0 + x1) / 2, (y0 + y1) / 2 - high * 0.48); p.lineTo((x0 + x1) / 2, (y0 + y1) / 2); });
  }
  // 남문
  const [gx, gy] = tuEdge(Math.PI / 2);
  penFigure(g, () => {
    penPart(g, stone[0], p => { p.rect(gx - 15, gy - 17, 30, 18); p.closePath(); }, { shade: stone[1], light: stone[2] });
    penPart(g, '#4b3044', p => { p.moveTo(gx - 6.4, gy + 1); p.lineTo(gx - 6.4, gy - 7); p.quadraticCurveTo(gx, gy - 14, gx + 6.4, gy - 7); p.lineTo(gx + 6.4, gy + 1); p.closePath(); });
    penPart(g, '#4d5f8c', p => { p.moveTo(gx - 22, gy - 16); p.quadraticCurveTo(gx - 15, gy - 19, gx - 12, gy - 28); p.lineTo(gx + 12, gy - 28); p.quadraticCurveTo(gx + 15, gy - 19, gx + 22, gy - 16); p.quadraticCurveTo(gx, gy - 20, gx - 22, gy - 16); p.closePath(); }, { shade: '#2f3b63', light: '#8ea4d4' });
  }, 1.6);
  penLine(g, '#e9ecf4', 2, p => { p.moveTo(gx - 13, gy - 28.6); p.quadraticCurveTo(gx, gy - 26.4, gx + 13, gy - 28.6); });
  penGlow(g, gx, gy - 5, 13, '#ffcf6a', 0.8);
}
// 깃발: 푸른 바탕에 거북 무늬
export function tuBanner(g, x, y, s = 1, color = '#3f74c8') {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  penFigure(g, () => { penLimb(g, '#7a4a2c', 1.9, p => { p.moveTo(0, 0); p.lineTo(0, -34); }, { inner: 0.4 }); penPart(g, color, p => { p.moveTo(1, -33); p.quadraticCurveTo(8, -36, 17, -32); p.lineTo(13, -26); p.lineTo(17, -19); p.quadraticCurveTo(8, -23, 1, -19); p.closePath(); }, { shade: tuMix(color, '#121a3c', 0.4), light: tuMix(color, '#ffffff', 0.45), lx: 1, ly: 1.3 }); }, 1.3);
  penOnly(() => { g.fillStyle = '#ffe9a8'; g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; g.lineTo(7.4 + Math.cos(a) * 4, -27 + Math.sin(a) * 3.8); } g.closePath(); g.fill(); });
  penDot(g, '#f2c24e', 0, -35, 1.9);
  g.restore();
}
// 쇠못(철갑 거북의 등): 여섯모 칸마다 하나
function tuStuds(g) {
  const list = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU + 0.07;
    for (const r of [0.66, 0.9]) {
      const q = a + (r > 0.8 ? 0.14 : 0);
      const u = Math.cos(q) * r;
      const v = Math.sin(q) * r;
      if (i % 2 && r < 0.8) continue;
      list.push([u, v]);
    }
  }
  list.sort((a, b) => a[1] - b[1]);
  for (const [u, v] of list) {
    const [x, y] = tuDome(u, v);
    if (Math.abs(x) < 50 && y > -44 && y < 34) continue;
    penFigure(g, () => penPart(g, '#eef2f4', p => { p.moveTo(x - 3.6, y + 1.4); p.lineTo(x + u * 4, y - 13); p.lineTo(x + 3.6, y + 1.4); p.quadraticCurveTo(x, y + 3.4, x - 3.6, y + 1.4); p.closePath(); }, { shade: '#8a96a8', sx: 2.4, sy: 0.4, line: 0.7 }), 1.2);
  }
}
export function tuDress(g, stage = 0, has = {}) {
  const at = (u, v) => tuDome(u, v);
  if (stage >= 2) tuWalls(g, stage);
  if (stage === 3) tuStuds(g);
  // 북쪽(안쪽)부터
  if (stage === 1) {
    tuPine(g, ...at(-0.12, -0.86), 0.86);
    tuHouse(g, ...at(0.36, -0.62), 0.86, false, -1);
    tuHouse(g, ...at(-0.6, -0.42), 1, true);
    tuLamp(g, ...at(-0.24, -0.6), 0.9);
    tuHouse(g, ...at(0.78, -0.1), 0.94, false, -1);
    tuLamp(g, ...at(0.6, 0.16), 0.95);
    tuHouse(g, ...at(-0.8, 0.22), 0.94, false);
    tuPine(g, ...at(0.86, 0.36), 0.7);
    if (!has.drum) tuLamp(g, ...at(-0.5, 0.62), 0.95);
    if (!has.bombs) tuHouse(g, ...at(0.56, 0.74), 0.8, false, -1);
  } else if (stage >= 2) {
    tuBanner(g, ...at(-0.5, -0.8), 1);
    tuBanner(g, ...at(0.5, -0.8), 1);
    if (stage === 2) {
      tuHouse(g, ...at(-0.62, -0.36), 1.02, true);
      tuHouse(g, ...at(0.64, -0.36), 1.02, true, -1);
      tuPine(g, ...at(-0.86, -0.02), 0.7);
      tuHouse(g, ...at(-0.8, 0.26), 0.9, true);
      tuHouse(g, ...at(0.8, 0.26), 0.9, true, -1);
    } else {
      tuHouse(g, ...at(-0.68, -0.1), 0.9, true);
      tuHouse(g, ...at(0.68, -0.1), 0.9, true, -1);
    }
    tuLamp(g, ...at(-0.44, -0.54), 0.95);
    tuLamp(g, ...at(0.4, -0.54), 0.95);
    if (!has.drum) tuLamp(g, ...at(-0.5, 0.66), 0.95);
    if (!has.bombs) tuLamp(g, ...at(0.46, 0.66), 0.95);
  }
  if (has.net) tuNet(g);
  if (has.plates) tuShields(g);
  if (has.thorns) tuThorns(g);
  if (has.rockets) tuCart(g, 0, 44);
  if (has.bombs) tuPile(g, 45, 34);
}
// ── 장비 ──
function tuThorns(g) {
  for (let i = 0; i < 26; i++) {
    const a = ((i + 0.5) / 26) * TAU;
    const [x, y] = tuEdge(a, 1.12, -3);
    penFigure(g, () => penSpike(g, x, y, Math.atan2(Math.sin(a) * 0.8, Math.cos(a)), 19, 4.4, 0, ['#8793a6', '#f6fbff'], { line: 0.8, shade: '#5f6b80' }), 1.5);
  }
}
function tuShields(g) {
  const colors = ['#c9483a', '#3f74c8', '#e2a93e', '#4c9a6a'];
  for (let i = 0; i < 15; i++) {
    const a = 0.12 + (i / 14) * (Math.PI - 0.24);
    const [x, y] = tuEdge(a, 1.13, -4);
    if (Math.abs(x) < 15) continue;
    penFigure(g, () => penBlob(g, colors[i % 4], x, y, 8.4, 8.6, 0, { shade: tuMix(colors[i % 4], '#1a1230', 0.45), light: tuMix(colors[i % 4], '#ffffff', 0.5), lx: 1.2, ly: 1.4 }), 1.4);
    penLine(g, '#ffe7a8', 1.2, p => p.ellipse(x, y, 5.6, 5.8, 0, 0, TAU));
    penBlob(g, '#ffe7a8', x, y, 2.4, 2.5, 0, { line: 0.7 });
  }
}
function tuNet(g) {
  const pts = Array.from({ length: 13 }, (_, i) => tuEdge(-0.12 + (i / 12) * (Math.PI + 0.24), 1.13, -1));
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const mx = (x0 + x1) / 2 * 1.05;
    const my = (y0 + y1) / 2 + 13;
    for (const [w, c] of [[4, PEN_INK], [2.2, '#e8cf9a']]) penLine(g, c, w, p => { p.moveTo(x0, y0); p.quadraticCurveTo(mx, my, x1, y1); });
    penLine(g, 'rgba(232,207,154,0.8)', 0.9, p => { for (const t of [0.25, 0.5, 0.75]) { const x = x0 + (x1 - x0) * t; const y = y0 + (y1 - y0) * t; p.moveTo(x, y); p.lineTo(x + (mx - (x0 + x1) / 2) * 0.6, y + 11 * (1 - Math.abs(t - 0.5))); } });
  }
  pts.forEach(([x, y], i) => penFigure(g, () => penBlob(g, i % 2 ? '#ff8a3c' : '#f4f0e4', x, y + 1, 4.6, 4.8, 0, { shade: i % 2 ? '#b8501e' : '#b9b2a4', light: '#ffffff', lx: 0.9, ly: 1 }), 1.3));
}
// 화차: 신기전을 가득 꽂은 수레
function tuCart(g, x, y) {
  g.save();
  g.translate(x, y);
  penFigure(g, () => {
    for (const s of [-1, 1]) penBlob(g, '#8a5530', s * 17, 0, 4, 8, 0, { shade: '#5a331c', light: '#c48a54' });
    penPart(g, '#a5673a', p => { p.moveTo(-15, 2); p.lineTo(15, 2); p.lineTo(17, -17); p.lineTo(-17, -17); p.closePath(); }, { shade: '#6b3d26', light: '#d99a5c' });
    penPart(g, '#c98a4e', p => { p.moveTo(-17, -17); p.lineTo(17, -17); p.lineTo(14, -25); p.lineTo(-14, -25); p.closePath(); }, { light: '#ecb878' });
  }, 1.7);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
    const px = -11.6 + c * 5.8;
    const py = -2 - r * 5.6;
    penDot(g, '#2c1a26', px, py, 2.2, 2);
    penPart(g, '#ff6a3c', p => { p.moveTo(px - 1.3, py + 0.6); p.lineTo(px, py - 2.8); p.lineTo(px + 1.3, py + 0.6); p.closePath(); }, { line: 0.5 });
  }
  g.restore();
}
// 비격진천뢰 더미
function tuPile(g, x, y) {
  const ball = (bx, by) => penFigure(g, () => { penBlob(g, '#4a4f66', bx, by, 7, 6.8, 0, { shade: '#262a40', light: '#a9b3d0', lx: 1.8, ly: 2 }); penPart(g, '#c98a4e', p => { p.rect(bx - 1.9, by - 9, 3.8, 3.6); p.closePath(); }, { line: 0.6 }); }, 1.4);
  ball(x - 8, y);
  ball(x + 7, y + 1);
  ball(x, y - 10);
  penDot(g, '#ffd15e', x, y - 20, 1.8);
  penGlow(g, x, y - 20, 8, '#ffb84a', 0.9);
}
// 천자총통 하나. 오른쪽 어깨 것(왼쪽은 뒤집어 쓴다). 원점 = 포가 가운데, 포신은 오른쪽 위를 본다
export function tuCannon(g) {
  penFigure(g, () => {
    penPart(g, '#8a5530', p => { p.moveTo(-13, 5); p.lineTo(9, 5); p.lineTo(12, -3); p.lineTo(-11, -4); p.closePath(); }, { shade: '#5a331c', light: '#c48a54' });
    penBlob(g, '#6b3d26', -8, 6, 5, 5, 0, { light: '#a5673a' });
    penBlob(g, '#6b3d26', 7, 6, 5, 5, 0, { light: '#a5673a' });
    penPart(g, '#c98f3c', p => { p.moveTo(-13, -5); p.quadraticCurveTo(-15, -13, -7, -14); p.lineTo(20, -20); p.lineTo(23, -9); p.lineTo(-5, 0); p.quadraticCurveTo(-11, 0, -13, -5); p.closePath(); }, { shade: '#7c5520', light: '#ffe39a', sx: 1, sy: 3, lx: 0.6, ly: 2 });
    penPart(g, '#e2b24a', p => { p.moveTo(17, -21); p.lineTo(23, -22.4); p.lineTo(26, -8.4); p.lineTo(20.4, -7); p.closePath(); }, { shade: '#8a5f24', light: '#fff0bc' });
  }, 1.7);
  penBlob(g, '#2c1a26', 24.4, -15.4, 2.6, 5.4, -0.22, { line: 0.7 });
  penLine(g, '#8a5f24', 1.6, p => { p.moveTo(-2, -15); p.lineTo(1, -2); p.moveTo(8, -17.4); p.lineTo(11, -5.2); });
}
// 북: 옆구리에 태극을 그린 큰 북
export function tuDrum(g, taegeuk) {
  penFigure(g, () => {
    penLimb(g, '#7a4a2c', 3, p => { p.moveTo(-13, 6); p.lineTo(-8, -10); p.moveTo(13, 6); p.lineTo(8, -10); });
    penPart(g, '#c23a2e', p => { p.moveTo(-15, -22); p.quadraticCurveTo(-19, -10, -13, 1); p.lineTo(13, 1); p.quadraticCurveTo(19, -10, 15, -22); p.closePath(); }, { shade: '#7e1f24', light: '#ff8a6a' });
    penBlob(g, '#f6e7c2', 0, -22, 15.4, 7.6, 0, { shade: '#cdb488', light: '#ffffff' });
  }, 1.7);
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; penDot(g, '#ffd97a', Math.cos(a) * 15, -20.4 + Math.sin(a) * 7.6, 1.2); }
  if (taegeuk) penOnly(() => taegeuk(0, -9, 6));
}
void penFill;
