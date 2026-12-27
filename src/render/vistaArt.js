// v0.29 먼 풍경(설계 docs/art/afterlight-v029-art-direction.md §6): 이야기 그림과 시작 화면 뒤의 산골 밤하늘.
// 전 배경은 두 색 하늘에 검은 언덕 하나였다. 이제 판 안 그림과 같은 규칙(경계가 또렷한 색 덩어리, 왼쪽 위 달빛)으로
// 하늘 띠 · 큰 달 · 구름 · 능선 두 겹 · 솔숲 · 달빛 풀밭을 겹친다. 크기마다 한 번 굽고, 별빛만 매 프레임 그린다.
import { TAU } from '../core/math.js';

const VS_NIGHT = Object.freeze({
  sky: Object.freeze(['#0f1536', '#172350', '#22366e', '#33538c', '#5583a8']),
  moon: '#fff3cf', moonShade: '#e9cf9c', crater: '#dcbd86', halo: 'rgba(255,240,200,0.1)',
  cloud: '#3d5c94', cloudLight: '#6f92c0',
  far: '#33507c', farLight: '#54779f', farDark: '#263d66',
  mid: '#25485f', midLight: '#3a6877', midDark: '#1b374f',
  pine: '#17394a', pineLight: '#2a5a62',
  grass: '#2f6a68', grassLight: '#458577', grassDark: '#235158', blade: '#63a88c',
});
// 새벽: 같은 풍경에 해가 뜬 빛깔(moon 자리의 원이 해가 된다)
const VS_DAWN = Object.freeze({
  sky: Object.freeze(['#4a5a9c', '#9a6e9e', '#e58a7c', '#ffb56e', '#ffdc92']),
  moon: '#fff8d8', moonShade: '#ffe08a', crater: '#fff0b8', halo: 'rgba(255,240,180,0.2)',
  cloud: '#d9808c', cloudLight: '#ffc79c',
  far: '#a86f86', farLight: '#e8a07c', farDark: '#7e5478',
  mid: '#6f5f7a', midLight: '#b98a7c', midDark: '#55486a',
  pine: '#3d4a5e', pineLight: '#8a7a6a',
  grass: '#6a9a5e', grassLight: '#a4c06a', grassDark: '#4a7a58', blade: '#d6dc86',
});
// 붉은 달 뜬 밤(이야기 5단계)
const VS_RED = Object.freeze({
  sky: Object.freeze(['#1a0c26', '#331434', '#57203e', '#843243', '#b05048']),
  moon: '#ff9a72', moonShade: '#e0563c', crater: '#d8543c', halo: 'rgba(255,120,80,0.12)',
  cloud: '#5e2a48', cloudLight: '#a04a52',
  far: '#4a2444', farLight: '#7c3c4e', farDark: '#351a38',
  mid: '#3a2442', midLight: '#5e3850', midDark: '#291a34',
  pine: '#241a34', pineLight: '#4a2e44',
  grass: '#43444e', grassLight: '#6a5a5a', grassDark: '#33343f', blade: '#8a6a5c',
});
const VS_TONE = Object.freeze({ night: VS_NIGHT, dawn: VS_DAWN, red: VS_RED });
// v0.33 갯마을(place: 'shore'): 능선과 풀밭 대신 바다 · 먼 섬 · 갯벌. 바다는 먼 쪽부터 물가까지 네 띠
const VS_SEA = Object.freeze({
  night: Object.freeze({ sea: Object.freeze(['#23497a', '#24588c', '#2b6d9c', '#3b88ac']), glint: '#cfeaf2', crest: '#6db4cc', isle: '#1b3658', isleLight: '#335c7e', foam: '#e8f8fa',
    wet: '#4a5a80', mud: '#6a6288', mudLight: '#8d84a8', mudDark: '#544d70', pool: '#4f86a8', reed: '#7f9670', reedDark: '#4d6256' }),
  dawn: Object.freeze({ sea: Object.freeze(['#b4708c', '#cf8486', '#e79f86', '#f3bd92']), glint: '#fff3c4', crest: '#ffe0a8', isle: '#7e5478', isleLight: '#c08478', foam: '#fff8e6',
    wet: '#a87c80', mud: '#c89a78', mudLight: '#ecc592', mudDark: '#a67c68', pool: '#f0b48c', reed: '#b0b060', reedDark: '#7c7a4c' }),
  red: Object.freeze({ sea: Object.freeze(['#46203e', '#5c2840', '#743444', '#8c444a']), glint: '#ffb48c', crest: '#c46a58', isle: '#2a1a34', isleLight: '#5c3048', foam: '#ffd8c0',
    wet: '#4c2c40', mud: '#5e3c4a', mudLight: '#835460', mudDark: '#472a3a', pool: '#8c444a', reed: '#7a5c4c', reedDark: '#4c3438' }),
});
let vsC = VS_NIGHT; // 굽는 동안 쓰는 빛깔
const vsCache = new Map();
const VS_KEEP = 8;

function vsHash(a, b) {
  const s = Math.sin(a * 91.7 + b * 217.3) * 43758.5453;
  return s - Math.floor(s);
}
// 능선 한 겹: 봉우리마다 왼쪽(달 쪽)은 밝고 오른쪽은 그늘진다. 골짜기 → 어깨 → 봉우리 → 어깨 → 골짜기로 이어
// 피라미드처럼 곧은 세모가 되지 않게 한다. dip = [가로 자리 0~1, 폭, 낮추는 정도]: 뒤에 선 것(보스 그림자)이 보이게 그 앞 능선을 낮춘다
function vsRidge(g, w, base, amp, n, seed, colors, dip) {
  const low = x => (dip ? 1 - dip[2] * Math.max(0, 1 - Math.abs(x / w - dip[0]) / dip[1]) : 1);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const x = ((i + (i % 2 ? 0.36 * (vsHash(i, seed + 5) - 0.5) : 0)) / n) * w * 1.08 - w * 0.04;
    pts.push([x, base - amp * low(x) * (i % 2 ? 0.42 + 0.58 * vsHash(i, seed) : 0.08 + 0.2 * vsHash(i, seed + 3))]);
  }
  const shoulder = (a, b, salt) => {
    const k = 0.42 + 0.18 * vsHash(salt, seed + 7);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * (k + 0.13 * (vsHash(salt, seed + 8) > 0.45 ? 1 : -1.2))];
  };
  const peaks = [];
  for (let i = 1; i < pts.length; i += 2) {
    const top = pts[i];
    const left = pts[i - 1];
    const right = pts[i + 1] || [top[0] + w * 0.1, base];
    peaks.push({ top, left, right, ls: shoulder(left, top, i), rs: shoulder(right, top, i + 40) });
  }
  g.fillStyle = colors[0];
  g.beginPath();
  g.moveTo(-w * 0.1, base + amp);
  for (const p of peaks) for (const [x, y] of [p.left, p.ls, p.top, p.rs, p.right]) g.lineTo(x, y);
  g.lineTo(w * 1.1, base + amp);
  g.closePath();
  g.fill();
  for (const { top: [x, y], left, right, ls, rs } of peaks) {
    const tall = base - y;
    const foot = base + amp * 0.3;
    // 달빛 받는 면
    g.fillStyle = colors[1];
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(ls[0], ls[1]);
    g.lineTo(ls[0] + (left[0] - ls[0]) * 0.55, ls[1] + (left[1] - ls[1]) * 0.55);
    g.lineTo(ls[0] + (x - ls[0]) * 0.34, ls[1] + tall * 0.2);
    g.lineTo(ls[0] + (x - ls[0]) * 0.46, y + (ls[1] - y) * 0.86);
    g.lineTo(x - (x - ls[0]) * 0.2, y + tall * 0.34);
    g.closePath();
    g.fill();
    // 그늘 면
    g.fillStyle = colors[2];
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(rs[0], rs[1]);
    g.lineTo(right[0], right[1]);
    g.lineTo(right[0], foot);
    g.lineTo(x + (right[0] - x) * 0.34, foot);
    g.lineTo(x + (rs[0] - x) * 0.5, y + tall * 0.6);
    g.lineTo(x + (rs[0] - x) * 0.14, y + tall * 0.3);
    g.closePath();
    g.fill();
  }
}
function vsPine(g, x, y, s, seed) {
  const h = s * (0.86 + 0.34 * vsHash(seed, 5));
  const wide = s * 0.3;
  g.fillStyle = vsC.pine;
  g.beginPath();
  g.moveTo(x, y - h);
  for (let i = 1; i <= 3; i++) { const k = i / 3; g.lineTo(x + wide * (0.36 + 0.64 * k), y - h * (1 - k * 0.92)); g.lineTo(x + wide * 0.34 * k + wide * 0.1, y - h * (1 - k * 0.92)); }
  g.lineTo(x, y);
  for (let i = 3; i >= 1; i--) { const k = i / 3; g.lineTo(x - wide * 0.34 * k - wide * 0.1, y - h * (1 - k * 0.92)); g.lineTo(x - wide * (0.36 + 0.64 * k), y - h * (1 - k * 0.92)); }
  g.closePath();
  g.fill();
  g.fillStyle = vsC.pineLight;
  g.beginPath();
  g.moveTo(x, y - h);
  g.lineTo(x - wide * 0.5, y - h * 0.68);
  g.lineTo(x - wide * 0.1, y - h * 0.72);
  g.closePath();
  g.fill();
}
function vsCloud(g, x, y, s) {
  const puff = (dx, dy, r) => { g.moveTo(x + (dx + r) * s, y + dy * s); g.arc(x + dx * s, y + dy * s, r * s, 0, TAU); };
  g.fillStyle = vsC.cloud;
  g.beginPath();
  puff(-20, 0, 7); puff(-9, -5, 10); puff(5, -7, 12); puff(18, -2, 8); puff(27, 1, 5);
  g.rect(x - 20 * s, y - 1 * s, 48 * s, 7 * s);
  g.fill();
  g.fillStyle = vsC.cloudLight;
  g.beginPath();
  g.ellipse(x - 11 * s, y - 9.4 * s, 7 * s, 3.4 * s, -0.4, 0, TAU);
  g.ellipse(x + 3 * s, y - 13.6 * s, 8.4 * s, 3.6 * s, -0.25, 0, TAU);
  g.fill();
}
// 풀밭 언덕(앞): 얼룩 · 풀포기
function vsGround(g, w, h, top, seed, s) {
  const edge = x => top + Math.sin(x / w * 5.4 + seed) * 3.4 * s + Math.sin(x / w * 2.1 + seed * 2) * 4.8 * s;
  const more = Math.max(1, Math.min(6, (h - top) / (66 * s))); // 땅이 깊은 세로 화면(시작 화면)에서는 얼룩 · 풀포기도 는다
  const hill = drop => {
    g.beginPath();
    g.moveTo(-4, h + 4);
    for (let i = 0; i <= 24; i++) { const x = (i / 24) * (w + 8) - 4; g.lineTo(x, edge(x) + drop); }
    g.lineTo(w + 4, h + 4);
    g.closePath();
  };
  g.fillStyle = vsC.grassLight;
  hill(0);
  g.fill();
  g.fillStyle = vsC.grass;
  hill(4 * s);
  g.fill();
  g.save();
  hill(4 * s);
  g.clip();
  for (let i = 0; i < 9 * more; i++) {
    g.fillStyle = i % 2 ? vsC.grassDark : vsC.grassLight;
    g.globalAlpha = i % 2 ? 0.75 : 0.38;
    g.beginPath();
    g.ellipse(vsHash(i, seed + 11) * w, top + (0.18 + 0.8 * vsHash(i, seed + 12)) * (h - top), (28 + 46 * vsHash(i, seed + 13)) * s, (5 + 7 * vsHash(i, seed + 14)) * s, 0, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
  g.restore();
  for (let i = 0; i < 26 * more; i++) {
    const x = vsHash(i, seed + 21) * w;
    const y = edge(x) + (0.02 + 0.95 * vsHash(i, seed + 22)) * (h - top);
    const k = s * (0.7 + 0.6 * vsHash(i, seed + 23));
    for (const [dx, up, lean] of [[-2.2, 5, -1.6], [2, 5.4, 1.7], [0, 7.4, 0.2]]) {
      g.fillStyle = dx ? vsC.grassLight : vsC.blade;
      g.beginPath();
      g.moveTo(x + (dx - 1.1) * k, y);
      g.lineTo(x + (dx + lean) * k, y - up * k);
      g.lineTo(x + (dx + 1.1) * k, y);
      g.closePath();
      g.fill();
    }
  }
}
// 바다와 갯벌: 수평선 아래 물 네 띠 · 달빛 길 · 먼 섬 둘 · 물거품 선 · 물웅덩이와 갈대가 있는 갯벌
const VS_HORIZON = 0.76; // 수평선 = 땅이 시작하는 높이의 이만큼
function vsSea(g, w, h, top, o, s) {
  const S = VS_SEA[o.tone] || VS_SEA.night;
  const far = top * (o.horizon || VS_HORIZON);
  const wavy = (y, amp, seed) => {
    g.beginPath();
    g.moveTo(-4, h + 4);
    for (let i = 0; i <= 24; i++) { const x = (i / 24) * (w + 8) - 4; g.lineTo(x, y + Math.sin(i * 0.9 + seed) * amp); }
    g.lineTo(w + 4, h + 4);
    g.closePath();
    g.fill();
  };
  // 먼 섬(수평선에 걸친 낮은 언덕 + 소나무 몇)
  for (const [ix, iw, ih, pines] of [[0.55, 0.13, 0.07, 3], [0.9, 0.2, 0.11, 5]]) {
    const cx = w * ix;
    const rx = w * iw;
    const ry = top * ih;
    g.fillStyle = S.isle;
    g.beginPath(); g.ellipse(cx, far + 1, rx, ry, 0, Math.PI, TAU); g.fill();
    for (let i = 0; i < pines; i++) vsPine(g, cx + rx * (-0.5 + (i / Math.max(1, pines - 1)) * 0.95), far - ry * (0.92 - 0.42 * Math.abs(i / (pines - 1) - 0.5) * 2), (9 + 6 * vsHash(i, 61 + ix * 10)) * s, i + 50);
    g.fillStyle = S.isleLight;
    g.beginPath(); g.ellipse(cx - rx * 0.28, far - ry * 0.4, rx * 0.4, ry * 0.36, -0.12, Math.PI, TAU); g.fill();
  }
  S.sea.forEach((color, i) => {
    g.fillStyle = color;
    wavy(far + (top - far) * [0, 0.16, 0.4, 0.7][i], i ? 1.2 * s : 0, i * 1.7);
  });
  // 물결: 가까울수록 길고 성기다
  g.fillStyle = S.crest;
  for (let i = 0; i < 34; i++) {
    const k = vsHash(i, 71);
    const y = far + (top - far) * (0.08 + 0.9 * k);
    g.globalAlpha = 0.28 + 0.3 * vsHash(i, 73);
    g.beginPath(); g.roundRect(vsHash(i, 72) * w, y, (7 + 20 * k) * s, (1 + 0.9 * k) * s, s); g.fill();
  }
  // 달(해)빛 길
  const mx = w * o.moon[0];
  g.fillStyle = S.glint;
  for (let i = 0; i < 13; i++) {
    const k = i / 12;
    const half = (3 + 17 * k + 9 * vsHash(i, 75)) * s;
    g.globalAlpha = 0.85 - 0.45 * k;
    g.beginPath(); g.roundRect(mx - half + (vsHash(i, 76) - 0.5) * 11 * s, far + (top - far) * (0.03 + 0.93 * k), half * 2, (1.2 + 1.5 * k) * s, s); g.fill();
  }
  g.globalAlpha = 1;
  // 갯벌: 물거품 선 → 젖은 띠 → 마른 땅
  g.fillStyle = S.foam;
  wavy(top + 1 * s, 2.6 * s, o.seed);
  g.fillStyle = S.wet;
  wavy(top + 3.4 * s, 2.6 * s, o.seed);
  g.fillStyle = S.mudLight;
  wavy(top + 11 * s, 3.2 * s, o.seed + 0.7);
  g.fillStyle = S.mud;
  wavy(top + 14 * s, 3.2 * s, o.seed + 0.7);
  const deep = h - top - 16 * s;
  const more = Math.max(1, Math.min(6, deep / (52 * s)));
  for (let i = 0; i < 8 * more; i++) {
    const y = top + 18 * s + vsHash(i, o.seed + 82) * deep;
    g.fillStyle = i % 2 ? S.mudDark : S.mudLight;
    g.globalAlpha = i % 2 ? 0.6 : 0.34;
    g.beginPath(); g.ellipse(vsHash(i, o.seed + 81) * w, y, (24 + 42 * vsHash(i, o.seed + 83)) * s, (4 + 5 * vsHash(i, o.seed + 84)) * s, 0, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 4 * more; i++) {
    const x = vsHash(i, o.seed + 91) * w;
    const y = top + 20 * s + vsHash(i, o.seed + 92) * deep;
    const r = (11 + 15 * vsHash(i, o.seed + 93)) * s;
    g.fillStyle = S.mudDark;
    g.beginPath(); g.ellipse(x, y, r + 2 * s, r * 0.27 + 1.8 * s, 0, 0, TAU); g.fill();
    g.fillStyle = S.pool;
    g.beginPath(); g.ellipse(x, y + 0.6 * s, r, r * 0.27, 0, 0, TAU); g.fill();
    g.fillStyle = S.foam;
    g.globalAlpha = 0.7;
    g.beginPath(); g.roundRect(x - r * 0.5, y - r * 0.07, r * 0.5, 1.2 * s, s); g.fill();
    g.globalAlpha = 1;
  }
  // 갈대 포기
  for (let i = 0; i < 7 * more; i++) {
    const x = vsHash(i, o.seed + 101) * w;
    const y = top + (0.18 + 0.8 * vsHash(i, o.seed + 102)) * (h - top);
    const k = s * (0.8 + 0.6 * vsHash(i, o.seed + 103));
    for (const [dx, up, lean] of [[-3, 9, -3], [3, 10, 3.2], [-1, 14, -0.6], [1.4, 12, 1.4]]) {
      g.fillStyle = Math.abs(dx) > 2 ? S.reedDark : S.reed;
      g.beginPath(); g.moveTo(x + (dx - 1) * k, y); g.lineTo(x + (dx + lean) * k, y - up * k); g.lineTo(x + (dx + 1) * k, y); g.closePath(); g.fill();
    }
  }
}
const vsScale = (w, h) => Math.min(w, h * 1.6) / 380;
function vsBake(w, h, px, o) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * px));
  canvas.height = Math.max(1, Math.round(h * px));
  const g = canvas.getContext('2d');
  g.scale(px, px);
  const C = vsC = VS_TONE[o.tone] || VS_NIGHT;
  const top = h * o.ground; // 땅이 시작하는 높이
  const s = vsScale(w, h);
  if (o.part !== 'front') vsSky(g, w, h, top, s, o, C);
  if (o.part === 'back') return canvas;
  if (o.place === 'shore') {
    vsSea(g, w, h, top, o, s);
    return canvas;
  }
  vsRidge(g, w, top * 0.97, top * 0.4 * o.peaks, 9, o.seed, [C.far, C.farLight, C.farDark], o.dip);
  vsRidge(g, w, top * 1.02, top * 0.24 * o.peaks, 11, o.seed + 9, [C.mid, C.midLight, C.midDark], o.dip);
  const pines = Math.round(w / (13 * s));
  for (let i = 0; i <= pines; i++) {
    const x = ((i + 0.3 * vsHash(i, o.seed + 31)) / pines) * w;
    const clear = o.clear ? Math.min(1, Math.abs(x / w - o.clear[0]) / o.clear[1]) : 1; // 앞에 설 것(등대 · 주인공) 자리는 숲을 낮춘다
    vsPine(g, x, top + 5 * s, (15 + 15 * vsHash(i, o.seed + 32)) * s * (0.35 + 0.65 * clear), i + o.seed);
  }
  vsGround(g, w, h, top, o.seed, s);
  return canvas;
}
function vsSky(g, w, h, top, s, o, C) {
  // 하늘 띠: 부드러운 번짐 대신 물결치는 경계 다섯
  g.fillStyle = C.sky[0];
  g.fillRect(0, 0, w, h);
  for (let i = 1; i < C.sky.length; i++) {
    const y = top * (0.2 + 0.2 * i);
    g.fillStyle = C.sky[i];
    g.beginPath();
    g.moveTo(-4, h);
    for (let j = 0; j <= 20; j++) { const x = (j / 20) * (w + 8) - 4; g.lineTo(x, y + Math.sin(j * 0.55 + i * 1.7) * top * 0.022); }
    g.lineTo(w + 4, h);
    g.closePath();
    g.fill();
  }
  // 달
  const mx = w * o.moon[0];
  const my = top * o.moon[1];
  const mr = o.moon[2] * s;
  for (const k of o.halo) { g.fillStyle = C.halo; g.beginPath(); g.arc(mx, my, mr * k, 0, TAU); g.fill(); }
  g.fillStyle = C.moonShade;
  g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
  g.save();
  g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.clip();
  g.fillStyle = C.moon;
  g.beginPath(); g.arc(mx - mr * 0.16, my - mr * 0.16, mr * 0.97, 0, TAU); g.fill();
  g.fillStyle = C.crater;
  for (const [dx, dy, r] of [[-0.3, -0.2, 0.2], [0.32, 0.1, 0.15], [-0.05, 0.45, 0.13], [0.2, -0.5, 0.09]]) { g.beginPath(); g.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU); g.fill(); }
  g.restore();
  for (const [x, y, k] of o.clouds) vsCloud(g, w * x, top * y, k * s);
}
const VS_DEFAULT = Object.freeze({ ground: 0.72, moon: Object.freeze([0.16, 0.3, 19]), clouds: Object.freeze([Object.freeze([0.36, 0.22, 1]), Object.freeze([0.78, 0.34, 1.25]), Object.freeze([0.05, 0.62, 0.9])]), seed: 3, clear: null, tone: 'night', peaks: 1, dip: null, halo: Object.freeze([2.5, 1.75]), part: 'all' });
// 풍경 한 장(px = 캔버스 배율). dim 0~1: 불이 꺼진 장면처럼 더 어둡게
export function vsNight(g, w, h, t, { px = 2, dim = 0, ...over } = {}) {
  const o = { ...VS_DEFAULT, ...over };
  const key = `${Math.round(w)}x${Math.round(h)}@${px}:${JSON.stringify(o)}`;
  let art = vsCache.get(key);
  if (!art) {
    if (vsCache.size >= VS_KEEP) vsCache.delete(vsCache.keys().next().value);
    art = vsBake(w, h, px, o);
    vsCache.set(key, art);
  }
  g.drawImage(art, 0, 0, w, h);
  if (o.tone === 'dawn' || o.part === 'front') return;
  // 별: 네 갈래 반짝임 몇과 점
  g.save();
  g.fillStyle = '#fff6dc';
  for (let i = 0; i < 30; i++) {
    const x = vsHash(i, 41) * w;
    const y = vsHash(i, 42) * h * o.ground * 0.52;
    const tw = 0.5 + 0.5 * Math.sin(t * (0.9 + (i % 5) * 0.35) + i * 2.1);
    g.globalAlpha = (0.3 + 0.6 * tw) * (1 - dim * 0.4);
    if (i % 6 === 0) {
      const r = (2.4 + 1.4 * tw) * vsScale(w, h);
      g.beginPath();
      for (let j = 0; j < 8; j++) { const a = (j / 8) * TAU; const q = j % 2 ? r * 0.22 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
      g.closePath();
      g.fill();
    } else g.fillRect(x, y, 1.4, 1.4);
  }
  g.restore();
  if (dim > 0.01) {
    g.fillStyle = `rgba(8,8,24,${(dim * 0.62).toFixed(3)})`;
    g.fillRect(0, 0, w, h);
  }
}

// 새벽 장면(render/dawn.js)이 쓰는 조각: 하늘 · 구름 · 능선 · 앞 둑을 따로 그려 그 사이로 해가 떠오르게 한다. level = 강 건너 기슭의 높이
function vsAtDawn(draw) {
  const keep = vsC;
  vsC = VS_DAWN;
  draw(VS_DAWN);
  vsC = keep;
}
export const vsDawnSky = (g, w, h, level) => vsAtDawn(C => vsSky(g, w, h, level, 1, { moon: [0.5, -9, 1], halo: [], clouds: [] }, C));
export const vsDawnCloud = (g, x, y, s) => vsAtDawn(() => vsCloud(g, x, y, s));
export const vsDawnRidge = (g, w, level, amp) => vsAtDawn(C => vsRidge(g, w, level, amp, 9, 3, [C.far, C.farLight, C.farDark], [0.5, 0.34, 0.86]));
export const vsDawnBank = (g, w, h, top, s) => vsAtDawn(() => vsGround(g, w, h, top, 5, s));
// 갯마을의 아침: 뒤 = 먼 섬과 바다, 앞(front) = 물거품 선부터 갯벌. top = 땅이 시작하는 높이, 수평선은 그 VS_HORIZON배
export const vsDawnLevel = top => top * VS_HORIZON;
export const vsDawnSea = (g, w, h, top, s, front) => vsAtDawn(() => {
  g.save();
  g.beginPath();
  if (front) g.rect(0, top - 4 * s, w, h);
  else g.rect(0, 0, w, top + 8 * s);
  g.clip();
  vsSea(g, w, h, top, { tone: 'dawn', moon: [-1], seed: 5 }, s);
  g.restore();
});
