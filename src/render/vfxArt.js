// v0.29 이펙트 공통 조각(설계 docs/art/afterlight-v029-art-direction.md §5): 터짐 · 맞은 별 · 연기 · 충격 띠 · 빛기둥 · 빛탄.
// 전 이펙트는 거의 모두 흰빛을 겹쳐 더하는(lighter) 원과 가는 선이라, 여럿이 겹치면 화면이 하얗게 타서 무기도 적도 보이지 않았다.
// 이제 이펙트도 그림이다: 먹선 테 + 두세 톤 색 덩어리가 짧게 커졌다가 조각나 사라진다. 빛 더하기는 작은 번짐에만 쓴다.
// 규칙: 한 사건에 고리는 하나 · 우리 이펙트는 적의 붉은 예고보다 옅거나 짧게.
// v0.31(오너 테스트 #10 "이펙트가 정신없다 · 타격감이 하나도 없다"): 우리 것은 먹선 없는 빛과 불(lightArt.js), 몹의 공격은 가시 · 검붉은 테 · 빨강(VX_FOE).
//   하얀 섬광(한두 프레임) → 색 불길 → 결을 따라 찢어져 사라진다. 몹이 쓰러질 때 몹 색 솜뭉치를 터뜨리지 않는다(내 편 이펙트와 섞여 화면이 어지러웠다).
// 프레임은 처음 쓸 때 색마다 한 번 굽고, 판에서는 drawImage만 한다.
import { TAU } from '../core/math.js';
import { penHash } from './pen.js';
import { LI_FIRE, liArc, liDisc, liFireFrames, liNeedle, liRgba, liRing, liSmokeFrames, liTail } from './lightArt.js';

// 색 다섯 단: 테 · 진한 · 바탕 · 밝은 · 심지. 이름 없는 색(#rrggbb, rgba())은 그 색에서 자동으로 만든다
const VX_THEMES = Object.freeze({
  light: ['#7c3a12', '#ee8c30', '#ffc452', '#ffeaa8', '#fffdf2'],
  gold: ['#74400a', '#e6981e', '#ffcb3e', '#fff0a4', '#fffdf2'],
  fire: ['#5c1710', '#dc4a1c', '#ff8a2c', '#ffcf58', '#fff6d2'],
  mint: ['#0e4450', '#1f9a90', '#58dcc2', '#c4fff0', '#ffffff'],
  shade: ['#1c0f2c', '#4a2c6e', '#8257b4', '#c9a2ee', '#f4e6ff'],
  ash: ['#221a2a', '#564e64', '#8f879e', '#cfc9da', '#f2eef6'],
  dust: ['#2c2430', '#74686e', '#ab9e98', '#dfd4c6', '#f7f1e6'],
  foe: ['#2a0412', '#a50f2c', '#ff3b3f', '#ff9382', '#ffe2d4'],
});
// 몹의 공격 표시가 함께 쓰는 색: 늘 빨강. 터지기 직전(hot)은 채움이 짙어지고 선이 굵어진다(흰 깜빡임은 우리 광선과 섞였다)
export const VX_FOE = Object.freeze({
  line: '#ff3f42', hot: '#ffc2ae', ink: 'rgba(38,2,14,0.72)', area: 'rgba(255,38,48,0.1)', fill: 'rgba(255,44,50,0.27)', fillHot: 'rgba(255,32,40,0.58)', arrow: 'rgba(255,116,100,0.92)',
});
// 빨강 계열로 그리는 띠 · 고리인가(몹 것이면 어두운 테를 두껍게)
const vxFoeHue = new Map();
export function vxIsFoe(color) {
  let v = vxFoeHue.get(color);
  if (v === undefined) {
    const [r, g, b] = VX_THEMES[color] ? vxParse(VX_THEMES[color][2]) : vxParse(color);
    v = color === 'foe' || (r > 190 && g < 118 && b < 130 && r - g > 110);
    vxFoeHue.set(color, v);
  }
  return v;
}
const vxPaletteCache = new Map();
function vxParse(color) {
  if (color[0] === '#') {
    const v = parseInt(color.length === 4 ? color.slice(1).replace(/./g, '$&$&') : color.slice(1, 7), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  const m = color.match(/[\d.]+/g);
  return m ? m.slice(0, 3).map(Number) : [255, 210, 120];
}
const vxHex = c => `#${c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const vxMix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export function vxPalette(color) {
  const named = VX_THEMES[color];
  if (named) return named;
  let P = vxPaletteCache.get(color);
  if (!P) {
    const base = vxParse(color);
    const deep = vxMix(base.map(v => v * 0.66), [90, 30, 90], 0.16);
    P = [vxHex(vxMix(deep.map(v => v * 0.42), [21, 12, 29], 0.35)), vxHex(deep), vxHex(base), vxHex(vxMix(base, [255, 255, 255], 0.56)), vxHex(vxMix(base, [255, 255, 255], 0.9))];
    vxPaletteCache.set(color, P);
  }
  return P;
}
const vxFrames = new Map();
function vxBake(key, count, w, h, draw) {
  let list = vxFrames.get(key);
  if (list) return list;
  list = [];
  for (let i = 0; i < count; i++) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.translate(w / 2, h / 2);
    draw(g, i);
    list.push(canvas);
  }
  vxFrames.set(key, list);
  return list;
}
// 먹선 테를 두른 채움: 테를 먼저 두껍게 긋고 그 위에 칠한다
function vxShape(g, path, fill, ink, line) {
  g.beginPath();
  path(g);
  if (line > 0) {
    g.strokeStyle = ink;
    g.lineWidth = line * 2;
    g.stroke();
  }
  g.fillStyle = fill;
  g.fill();
}
// 삐죽삐죽한 별. 가시마다 길이가 조금씩 다르다
function vxSpikes(p, n, ro, ri, turn, seed) {
  for (let i = 0; i < n * 2; i++) {
    const a = turn + (i / (n * 2)) * TAU;
    const r = i % 2 ? ri * (0.92 + penHash(i, seed) * 0.16) : ro * (0.74 + penHash(i, seed + 2) * 0.26);
    if (i === 0) p.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else p.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  p.closePath();
}
// 이미 칠한 그림의 속을 k만큼 비운다
function vxHollow(g, path, k) {
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = `rgba(0,0,0,${k})`;
  g.beginPath();
  path(g);
  g.fill();
  g.globalCompositeOperation = 'source-over';
}
// 연기 송이: 여러 원이 한 덩어리로 뭉친다. 테 → 그늘 → 바탕(왼쪽 위로 민 덩어리) → 빛 초승달
function vxLobes(g, list, P, line, lift = 0.26) {
  const all = (dx, dy, k) => { g.beginPath(); for (const [x, y, r] of list) { const q = r * k; g.moveTo(x + dx * r + q, y + dy * r); g.arc(x + dx * r, y + dy * r, q, 0, TAU); } };
  g.fillStyle = P[0];
  g.beginPath();
  for (const [x, y, r] of list) { g.moveTo(x + r + line, y); g.arc(x, y, r + line, 0, TAU); }
  g.fill();
  g.fillStyle = P[1];
  all(0, 0, 1);
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = P[2];
  all(-lift * 0.7, -lift * 1.15, 1);
  g.fill();
  // 송이마다 왼쪽 위에 빛 초승달: 밝은 원을 깔고 살짝 민 바탕 원으로 덮는다
  for (const [x, y, r] of list) {
    if (r < 6) continue;
    g.fillStyle = P[3];
    g.beginPath(); g.arc(x - r * 0.16, y - r * 0.24, r * 0.74, 0, TAU); g.fill();
    g.fillStyle = P[2];
    g.beginPath(); g.arc(x + r * 0.02, y + r * 0.02, r * 0.76, 0, TAU); g.fill();
  }
  g.restore();
}

// ── 터짐(7장). 반지름 1 = VX_BOOM_R 픽셀. 빨강이면 몹의 공격(가시), 나머지는 우리 것(둥근 송이) ──
const VX_BOOM_R = 88;
const VX_BOOM_SIDE = 208;
export function vxBoomFrames(color, soot = 0.34) {
  if (vxIsFoe(color)) return vxFoeBoom(color, soot);
  const key = `boom|${color}`;
  let list = vxFrames.get(key);
  if (!list) {
    const P = vxPalette(color);
    list = [...vxBake(`flash|${color}`, 1, LI_FIRE.side, LI_FIRE.side, g => vxPaintFlash(g, P)), ...liFireFrames(P)];
    vxFrames.set(key, list);
  }
  return list;
}
// 첫 프레임: 하얀 섬광과 바깥으로 뻗는 빛살
function vxPaintFlash(g, P) {
  const R = LI_FIRE.r;
  liDisc(g, 0, 0, R * 1.12, [[0, '#ffffff'], [0.4, liRgba(P[4], 1)], [0.62, liRgba(P[3], 0.62)], [1, liRgba(P[2], 0)]]);
  for (let i = 0; i < 5; i++) liNeedle(g, R * (i % 2 ? 0.94 : 1.17), R * 0.085, '#ffffff', 0.25 + (i / 5) * Math.PI + (penHash(i, 71) - 0.5) * 0.3);
}
// 몹의 공격이 터질 때: 가시 돋친 불덩이 → 별 고리 → 조각과 검은 연기
function vxFoeBoom(color, soot) {
  return vxBake(`foe|${color}|${soot}`, 7, VX_BOOM_SIDE, VX_BOOM_SIDE, (g, i) => {
    const P = vxPalette(color);
    const R = VX_BOOM_R;
    if (i === 0) {
      vxShape(g, p => vxSpikes(p, 8, R * 0.62, R * 0.26, 0.2, 1), P[3], P[1], 5);
      vxShape(g, p => p.arc(0, 0, R * 0.24, 0, TAU), P[4], P[3], 0);
      return;
    }
    if (i <= 2) {
      const k = i === 1 ? 0.94 : 1;
      vxShape(g, p => vxSpikes(p, 12, R * k, R * 0.66 * k, 0.1 + i * 0.13, 3 + i), P[1], P[0], 4.5);
      vxShape(g, p => vxSpikes(p, 12, R * 0.82 * k, R * 0.56 * k, 0.1 + i * 0.13, 3 + i), P[2], P[0], 0);
      vxShape(g, p => vxSpikes(p, 10, R * (i === 1 ? 0.64 : 0.54), R * (i === 1 ? 0.42 : 0.38), 0.4, 6), P[3], P[0], 0);
      if (i === 1) vxShape(g, p => p.arc(0, 0, R * 0.3, 0, TAU), P[4], P[0], 0);
      else vxHollow(g, p => vxSpikes(p, 10, R * 0.54, R * 0.38, 0.4, 6), 0.45); // 가운데부터 비쳐 맞는 몹이 보인다
      return;
    }
    // 별이 고리로 벌어지고(3) → 끊겨 조각나고(4) → 조각이 날아가며(5 · 6) 연기 송이 몇이 남는다.
    // 같은 크기 연기 송이를 빙 둘러 세웠을 때는 감자가 늘어선 것처럼 보였다. 맞은 별(vxHitFrames)과 같은 쐐기 조각으로 말을 맞춘다
    const k = i - 3; // 0..3
    if (k > 0) {
      // 연기는 어떤 색 터짐이든 회보라: 주황을 조금만 식히면 갈색 덩어리가 된다
      const cool = Math.min(0.94, 0.72 + soot * 0.3);
      const Q = [vxHex(vxMix(vxParse(P[0]), [34, 25, 46], cool)), vxHex(vxMix(vxParse(P[1]), [84, 74, 100], cool)), vxHex(vxMix(vxParse(P[2]), [143, 134, 160], cool)), vxHex(vxMix(vxParse(P[3]), [214, 208, 226], cool))];
      const bites = [];
      const list = [];
      for (let j = 0; j < 4; j++) {
        const a = 0.7 + j * 1.62 + penHash(j, 41) * 0.5;
        const d = R * (0.56 + penHash(j, 43) * 0.16 + k * 0.05);
        const z = (R / 88) * (0.92 + penHash(j, 45) * 0.36) * [0, 1, 0.94, 0.78][k];
        const x = Math.cos(a) * d;
        const y = Math.sin(a) * d - k * 3;
        list.push([x - 9 * z, y + 4 * z, 11 * z], [x + 9 * z, y + 5 * z, 10 * z], [x, y - 6 * z, 13 * z], [x + z, y + 5 * z, 10 * z]);
        if (k > 1) bites.push([x + 8 * z, y + 9 * z, [0, 0, 14, 21][k] * z]);
      }
      vxLobes(g, list, Q, 2.6);
      if (bites.length) {
        g.globalCompositeOperation = 'destination-out';
        g.beginPath();
        for (const [x, y, r] of bites) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); }
        g.fill();
        g.globalCompositeOperation = 'source-over';
      }
    }
    if (!k) {
      // 별 모양 고리: 가운데는 뚫려 맞는 몹이 보인다
      vxShape(g, p => vxSpikes(p, 12, R * 1.02, R * 0.755, 0.36, 5), P[1], P[0], 4);
      vxShape(g, p => vxSpikes(p, 12, R * 0.95, R * 0.714, 0.36, 5), P[2], P[0], 0);
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      vxSpikes(g, 12, R * 0.7, R * 0.53, 0.36, 5);
      g.fill();
      g.globalCompositeOperation = 'source-atop';
      g.strokeStyle = P[0];
      g.lineWidth = 6;
      g.stroke();
      g.globalCompositeOperation = 'source-over';
      return;
    }
    for (let j = 0; j < 9; j++) {
      const a = (j / 9) * TAU + 0.2 + penHash(j, 25) * 0.44;
      const d = R * ([0, 0.74, 0.88, 0.98][k] + penHash(j, 27) * 0.08);
      const len = R * [0, 0.32, 0.2, 0.1][k] * (0.66 + penHash(j, 29) * 0.6);
      const w = len * [0, 0.27, 0.3, 0.34][k];
      vxShape(g, p => {
        p.moveTo(Math.cos(a) * (d + len), Math.sin(a) * (d + len));
        p.lineTo(Math.cos(a) * d - Math.sin(a) * w, Math.sin(a) * d + Math.cos(a) * w);
        p.lineTo(Math.cos(a) * (d - len * 0.3), Math.sin(a) * (d - len * 0.3));
        p.lineTo(Math.cos(a) * d + Math.sin(a) * w, Math.sin(a) * d - Math.cos(a) * w);
        p.closePath();
      }, k === 1 ? P[3] : P[2], P[0], [0, 2.6, 2, 1.6][k]);
    }
  });
}
// 진행도 k(0~1) → 프레임 · 진하기. 가시 돋친 순간은 또렷하게, 연기는 뒤의 몹이 비치게 옅어지며 끝난다
const VX_BOOM_AT = [0.07, 0.21, 0.37, 0.52, 0.67, 0.83, 9];
const VX_BOOM_ALPHA = [1, 0.97, 0.94, 0.9, 0.82, 0.7, 0.5];
const VX_FIRE_AT = [0.07, 0.15, 0.24, 0.33, 0.43, 0.54, 0.65, 0.77, 0.89, 9]; // 우리 것: 섬광 한 장 + 불길 아홉 장
export const vxIsBoom = frames => frames.length === 7 || frames.length === 10;
export function vxBoomStep(k, count = 7) {
  const at = count === 10 ? VX_FIRE_AT : VX_BOOM_AT;
  let f = 0;
  while (k >= at[f]) f++;
  return f;
}
export function vxBoomAlpha(f, count = 7) {
  return count === 10 ? (f < 6 ? 1 : 1.24 - f * 0.05) : VX_BOOM_ALPHA[f];
}
export function vxBoom(ctx, x, y, r, k, color, soot) {
  if (k < 0 || k >= 1) return;
  const frames = vxBoomFrames(color, soot);
  const f = vxBoomStep(k, frames.length);
  const s = (r * VX_BOOM_SIDE) / VX_BOOM_R;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * vxBoomAlpha(f, frames.length);
  ctx.drawImage(frames[f], x - s / 2, y - s / 2, s, s);
  ctx.globalAlpha = base;
}
// 넓은 터짐: 작은 터짐 여럿이 가운데에서 바깥으로 번지고 충격 띠가 끝을 알린다. 한 장을 늘리면 납작한 종이 별이 되고 인물까지 덮는다
export function vxBlast(ctx, x, y, r, k, color, soot, turn = 0) {
  if (k < 0 || k >= 1) return;
  if (r < 62) {
    vxBoom(ctx, x, y, r, k, color, soot);
    return;
  }
  const n = r > 150 ? 9 : 7;
  for (let i = 0; i < n; i++) {
    const a = turn + i * 2.4;
    const far = r * (0.42 + (i % 3) * 0.15);
    vxBoom(ctx, x + Math.cos(a) * far, y + Math.sin(a) * far, r * (0.2 + (i % 2) * 0.06), (k - i * 0.055) / 0.62, color, soot);
  }
  const e = 1 - (1 - Math.min(1, k * 1.5)) ** 3;
  vxBand(ctx, x, y, r * (0.3 + 0.7 * e), r * 0.075 * (1 - k) + 1.2, color, (1 - k) * 0.95);
}

// ── 맞은 섬광(4장): 길고 짧은 빛살이 엇갈린 별 하나. 고리도 눈금도 남기지 않는다(시계처럼 보였다) ──
export function vxHitFrames(color) {
  return vxBake(`hit|${color}`, 4, 88, 88, (g, i) => {
    const P = vxPalette(color);
    if (i < 3) liDisc(g, 0, 0, [34, 26, 17][i], [[0, '#ffffff'], [0.3, liRgba(P[4], [1, 0.8, 0.4][i])], [0.55, liRgba(P[2], [0.75, 0.45, 0.2][i])], [1, liRgba(P[2], 0)]]);
    liNeedle(g, [40, 43, 38, 26][i], [7, 4.6, 2.6, 1.4][i], '#ffffff', 0.5);
    liNeedle(g, [25, 28, 24, 15][i], [6, 3.8, 2.2, 1.1][i], P[4], 0.5 + Math.PI / 2);
    if (i > 0) for (let j = 0; j < 4; j++) {
      const a = 0.2 + j * 1.63;
      const d = [0, 22, 32, 39][i];
      g.save();
      g.translate(Math.cos(a) * d, Math.sin(a) * d);
      g.rotate(a);
      liTail(g, [0, 11, 9, 5][i], [0, 2.2, 1.7, 1][i], '#ffffff', P[3]);
      g.restore();
    }
  });
}

// ── 몹이 쓰러질 때(6장): 하얀 빛이 한 번 비치고 빛 부스러기 몇 개로 흩어진다. 몹 몸 색을 쓰지 않는다 ──
const VX_POP_R = 58;
const VX_POP_SIDE = 140;
export const VX_POP_FIT = VX_POP_SIDE / 2 / VX_POP_R;
export function vxPopFrames(color) {
  return vxBake(`pop|${color}`, 6, VX_POP_SIDE, VX_POP_SIDE, (g, i) => {
    const P = vxPalette(color);
    const R = VX_POP_R;
    if (i < 2) {
      liDisc(g, 0, 0, R * (i ? 0.98 : 0.86), [[0, i ? liRgba(P[4], 0.35) : '#ffffff'], [0.42, liRgba(P[4], i ? 0.6 : 0.95)], [0.68, liRgba(P[3], i ? 0.4 : 0.6)], [1, liRgba(P[2], 0)]]);
      for (let j = 0; j < 3; j++) liNeedle(g, R * (i ? 1.12 : 0.98), R * (i ? 0.045 : 0.09), '#ffffff', 0.4 + j * 1.05);
      return;
    }
    const k = i - 2; // 0..3
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * TAU + 0.5 + (penHash(j, 51) - 0.5) * 0.7;
      const d = R * ([0.6, 0.82, 0.96, 1.04][k] + (penHash(j, 53) - 0.5) * 0.5);
      const q = R * [0.066, 0.052, 0.036, 0.02][k] * (0.6 + penHash(j, 55) * 0.8);
      g.save();
      g.translate(Math.cos(a) * d, Math.sin(a) * d);
      g.rotate(a);
      liTail(g, q * [7, 5.4, 4, 3][k], q, '#ffffff', P[2]);
      g.restore();
    }
  });
}

// ── 연기(6장): 부풀었다가 결을 따라 흩어진다(lightArt.js) ──
// 연기 색 값은 거의 다 어둡고 옅은 번짐용(rgba(60,50,60,0.5))이라 송이로 그리면 새까맣다 → 결은 두고 밝기만 중간까지 올린다
function vxSmokeTint(color) {
  if (VX_THEMES[color]) return color;
  const c = vxParse(color);
  const lift = Math.max(1, 164 / Math.max(1, ...c));
  return vxHex(vxMix(c.map(v => v * lift), [156, 146, 160], 0.3));
}
export function vxPuffFrames(color) {
  const key = `puff|${color}`;
  let list = vxFrames.get(key);
  if (!list) {
    const P = vxPalette(vxSmokeTint(color));
    list = liSmokeFrames(P[3], P[1]);
    vxFrames.set(key, list);
  }
  return list;
}

// ── 충격 띠: 우리 것은 밝은 앞줄 하나와 그 뒤에 끌리는 옅은 띠, 몹 것(빨강)은 검붉은 테를 두른 굵은 띠 ──
export function vxBand(ctx, x, y, r, w, color, alpha = 1) {
  if (alpha <= 0.02 || r <= 0.5) return;
  const P = vxPalette(color);
  const base = ctx.globalAlpha;
  const line = (d, wide, tone, k) => {
    if (d <= 0.3) return;
    ctx.beginPath();
    ctx.arc(x, y, d, 0, TAU);
    ctx.globalAlpha = base * alpha * k;
    ctx.strokeStyle = tone;
    ctx.lineWidth = wide;
    ctx.stroke();
  };
  if (vxIsFoe(color)) {
    line(r, w + 5, P[0], 0.62);
    line(r, w, P[2], 1);
    if (w > 4) line(r - w * 0.12, w * 0.42, P[3], 1);
  } else if (w <= 4) line(r, w, P[3], 1); // 가는 띠에 겹줄을 넣으면 두 줄 고리처럼 보인다
  else liRing(ctx, x, y, r, w, P, alpha);
  ctx.globalAlpha = base;
}

// ── 휘두른 자국: a0(꼬리, 뾰족) → a1(머리, 굵기 w)로 굵어지는 초승달. 가는 선 꼬리 대신 쓴다
export function vxSwoosh(g, x, y, r, a0, a1, w, color, alpha) {
  if (alpha > 0.02) liArc(g, x, y, r, a0, a1, w, vxPalette(color), alpha);
}

const vxHaze = color => vxBake(`haze|${color}`, 1, 64, 64, g => liDisc(g, 0, 0, 32, [[0, liRgba(color, 1)], [0.4, liRgba(color, 0.45)], [1, liRgba(color, 0)]]))[0];
// ── 번개 한 줄기: 위는 가늘고 맞는 쪽이 굵은 지그재그. 옅은 번짐 · 밝은 몸 · 하얀 심(빛을 더하지 않아 여럿이 쳐도 줄기가 남는다) ──
export function vxLightning(g, x0, y0, x1, y1, w0, w1, seed, P, forks = 0) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const n = Math.max(3, Math.min(9, Math.round(len / 24)));
  const amp = Math.min(15, len * 0.13);
  const knots = [];
  for (let i = 0; i <= n; i++) {
    const off = i === 0 || i === n ? 0 : (i % 2 ? 1 : -1) * (0.3 + 0.7 * penHash(i, seed)) * amp;
    const m = i === 0 || i === n ? i / n : (i + (penHash(i, seed + 5) - 0.5) * 0.5) / n;
    knots.push([x0 + dx * m + nx * off, y0 + dy * m + ny * off, w0 + (w1 - w0) * m]);
  }
  const strands = [knots];
  for (let f = 0; f < forks; f++) {
    const from = knots[Math.min(n - 1, 1 + Math.floor((n - 1) * (0.35 + 0.4 * penHash(f, seed + 9))))];
    const side = penHash(f, seed + 3) < 0.5 ? -1 : 1;
    const step = 15 + 7 * penHash(f, seed + 4);
    const twig = [[from[0], from[1], from[2] * 0.7]];
    for (let i = 1; i <= 3; i++) twig.push([from[0] + (dx / len) * step * i * 0.75 + nx * side * (step * i * 0.62 + (i % 2 ? 4 : -3)), from[1] + (dy / len) * step * i * 0.75 + ny * side * (step * i * 0.62 + (i % 2 ? 4 : -3)), from[2] * 0.7 * (1 - i / 3)]);
    strands.push(twig);
  }
  const body = (k, extra, color) => {
    g.beginPath();
    for (const list of strands) {
      for (let i = 0; i < list.length; i++) g[i ? 'lineTo' : 'moveTo'](list[i][0] + nx * (list[i][2] * 0.5 * k + extra), list[i][1] + ny * (list[i][2] * 0.5 * k + extra));
      for (let i = list.length - 1; i >= 0; i--) g.lineTo(list[i][0] - nx * (list[i][2] * 0.5 * k + extra), list[i][1] - ny * (list[i][2] * 0.5 * k + extra));
      g.closePath();
    }
    g.fillStyle = color;
    g.fill();
  };
  const base = g.globalAlpha;
  // 번짐: 마디마다 빛 한 점(선을 굵게 겹치면 띠가 보인다)
  const haze = vxHaze(P[2]);
  const reach = Math.max(15, w1 * 2.6);
  g.globalAlpha = base * 0.34;
  for (let i = 0; i <= n; i++) g.drawImage(haze, knots[i][0] - reach, knots[i][1] - reach, reach * 2, reach * 2);
  g.globalAlpha = base;
  body(1, 0.4, P[3]);
  body(0.62, 0, '#ffffff');
}

// 감겨 드는 바람 한 줄기: 바깥 끝은 뾰족하고 안으로 갈수록 굵어진다. r0 → r1로 조여든다
export function vxCurl(g, x, y, r0, r1, a0, a1, w, color, alpha, squash = 1) {
  if (alpha <= 0.02) return;
  const n = Math.max(8, Math.min(30, Math.ceil(Math.abs(a1 - a0) * Math.sqrt(Math.max(r0, r1)))));
  const P = vxPalette(color);
  const base = g.globalAlpha;
  const path = extra => {
    g.beginPath();
    for (let side = 1; side >= -1; side -= 2) {
      for (let j = 0; j <= n; j++) {
        const u = side > 0 ? j / n : 1 - j / n;
        const half = w * 0.5 * Math.sin(Math.min(1, u * 1.2) * Math.PI * 0.5) * (u > 0.84 ? (1 - u) / 0.16 : 1) + extra * Math.min(1, u * 6);
        const d = r0 + (r1 - r0) * u + side * half;
        const a = a0 + (a1 - a0) * u;
        const px = x + Math.cos(a) * d;
        const py = y + Math.sin(a) * d * squash;
        if (side > 0 && !j) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
    }
    g.closePath();
    g.fill();
  };
  g.globalAlpha = base * alpha * 0.3;
  g.fillStyle = P[2];
  path(w * 0.45);
  g.globalAlpha = base * alpha;
  g.fillStyle = P[4];
  path(0);
  g.globalAlpha = base;
}

// ── 빛기둥: 밑동은 또렷하고 위로 갈수록 사라지는 색 띠(흰빛으로 채우지 않는다). x = 가운데, y = 바닥 ──
function vxColumnSprite(color) {
  return vxBake(`column|${color}`, 1, 96, 320, g => {
    const P = vxPalette(color);
    g.translate(0, -160);
    // 가로로는 가운데가 하얗고 가장자리로 번지며, 세로로는 위로 갈수록 사라진다
    for (let x = -47; x <= 47; x++) {
      const d = Math.abs(x) / 47;
      const hot = Math.max(0, 1 - d / 0.4);
      const tone = vxHex(vxMix(vxParse(d < 0.4 ? P[3] : P[2]), hot > 0 ? [255, 255, 255] : vxParse(P[3]), hot > 0 ? hot ** 0.6 : Math.max(0, 1 - (d - 0.4) / 0.24)));
      const a = (1 - d) ** 1.35;
      const grad = g.createLinearGradient(0, 0, 0, 320);
      grad.addColorStop(0, liRgba(tone, 0));
      grad.addColorStop(0.4, liRgba(tone, a * 0.5));
      grad.addColorStop(1, liRgba(tone, a));
      g.fillStyle = grad;
      g.fillRect(x, 0, 1.2, 306 + 12 * Math.sqrt(1 - d * d));
    }
  })[0];
}
export function vxColumn(ctx, x, y, w, h, color, alpha = 1) {
  if (alpha <= 0.02 || w <= 0.4) return;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * alpha;
  ctx.drawImage(vxColumnSprite(color), x - w / 2, y - h, w, h);
  ctx.globalAlpha = base;
}

// ── 빛탄: 오른쪽으로 난다. 하얀 머리 · 색 꼬리 · 옅은 번짐(먹선 없음). 길이 1 = 머리 반지름 ──
const vxPaintBolt = (g, color) => {
  const P = vxPalette(color);
  g.save();
  g.translate(28, 0);
  liDisc(g, -2, 0, 19.5, [[0, liRgba(P[3], 0.95)], [0.5, liRgba(P[2], 0.5)], [1, liRgba(P[2], 0)]]);
  liTail(g, 72, 10.4, P[2], P[1]);
  liTail(g, 50, 7.6, P[4], P[3]);
  liDisc(g, 0.4, 0, 7.4, [[0, '#ffffff'], [0.72, '#ffffff'], [1, liRgba(P[4], 0)]]);
  g.restore();
};
export const vxBolt = color => vxBake(`bolt|${color}`, 1, 96, 40, g => vxPaintBolt(g, color))[0];
export function vxDrawBolt(ctx, x, y, vx, vy, r, color, stretch = 1) {
  const k = r / 13;
  const v = Math.hypot(vx, vy) || 1;
  const c = vx / v;
  const s = vy / v;
  ctx.save();
  ctx.transform(c * k * stretch, s * k * stretch, -s * k, c * k, x, y);
  if (r > 11) {
    // 별똥별처럼 큰 것은 한둘뿐이라 바로 그린다(작은 그림을 늘리면 흐릿하다)
    ctx.lineJoin = 'round';
    ctx.translate(-28, 0);
    vxPaintBolt(ctx, color);
  } else ctx.drawImage(vxBolt(color), -76, -20);
  ctx.restore();
}

// ── 처치: 몹마다 몸 색으로 터진다 ── [몸 가운데 높이, 반지름, 색, 조각 색들]
export const VX_KILL = Object.freeze({
  moth: [20, 23, 'shade', ['#7a52ac', '#c9a2ee']],
  biter: [16, 28, '#a04ac8', ['#7d3fb0', '#f0dca8']],
  lump: [34, 46, 'fire', ['#6c6470', '#8f8794']],
  gnawer: [15, 24, '#5c8ae0', ['#3f5e9e', '#ffd27a']],
  burr: [19, 28, '#b8a94a', ['#8f8a3c', '#8e4a22']],
  apple: [19, 26, '#ff9a5a', ['#c23a44', '#f6e2b0']],
  worm: [6, 13, '#b4e05a', ['#8cc84a']],
  owl: [40, 32, '#7f9ae0', ['#5a74bc', '#e8dcc0']],
  spider: [22, 31, 'shade', ['#3a2a5c', '#7a52ac']],
  spiderling: [8, 14, 'shade', ['#5a4486']],
  wisp: [26, 27, '#5aa8ff', ['#a8dcff']],
  boar: [24, 38, 'dust', ['#6a4630', '#f0dca8']],
  hopper: [14, 24, '#b8cc4a', ['#93a83a', '#f08a34']],
  bat: [25, 25, 'shade', ['#6c4fc4', '#ff9db8']],
  starbug: [22, 36, '#ffcf6a', ['#4c56c0', '#ffd84a']],
  spiderEgg: [18, 30, 'shade', ['#efe6ff', '#8a6cc4']],
});
export const VX_BOOM_FIT = VX_BOOM_SIDE / 2 / VX_BOOM_R; // 입자 크기 = 터짐 반지름 × 이 값

// ── 맞는 순간 ── 하얗게 한 번 번쩍이고, 맞은 쪽으로 밀리며 납작 눌렸다가 되튕긴다(어느 무기로 때려도 같다. 그리는 곳은 mobGait.js 한 군데).
// 불 · 안개처럼 조금씩 들어가는 피해는 여기 오지 않는다(core/damage.js markHit이 flash를 올리지 않는다)
const vxHits = new WeakMap(); // 적 → { f 직전 값, at 맞은 시각, soft, age, white, k 세기, sx, sy }
const VX_NO_HIT = Object.freeze({ age: 9, white: 0, soft: false, kx: 0, ky: 0, k: 0, bend: 0, push: 0 });
// 한 방에 여럿이 맞으면(등대 폭발 · 달무리 · 진화) 열까지만 또렷하게 번쩍이고 나머지는 옅게: 화면 가운데가 흰 덩어리가 되지 않게 한다
const VX_WHITE_MAX = 10;
let vxWhiteNow = 0;
let vxWhiteLast = 0;
let vxFrame = 0;
let vxHeroX = 0;
let vxHeroY = 0;
// 이번 프레임에 또렷하게 맞은 적(렌더러가 별을 그리고 비운다)
export const vxStruck = [];
// 프레임마다 한 번(렌더러가 부른다). x · y = 주인공 자리: 때린 방향을 모르면 그 반대쪽으로 튕긴다
export function vxHitBeat(x = vxHeroX, y = vxHeroY) {
  vxHeroX = x;
  vxHeroY = y;
  vxStruck.length = 0;
  vxWhiteLast = vxWhiteNow;
  vxWhiteNow = 0;
  vxFrame++;
}
export function vxHitState(enemy, clock) {
  let hit = vxHits.get(enemy);
  if (!hit) {
    if (!(enemy.flash > 0)) return VX_NO_HIT;
    hit = { f: 0, at: -9, soft: false, age: 9, white: 0, frame: -1, share: 1, kx: 0, ky: 0, k: 1, bend: 0, push: 0 };
    vxHits.set(enemy, hit);
  }
  if (enemy.flash > hit.f + 0.004) {
    hit.soft = clock - hit.at < 0.24; // 연달아 맞으면(탄환 여럿) 옅게
    hit.at = clock;
    let dx = enemy.hitX || 0;
    let dy = enemy.hitY || 0;
    if (!dx && !dy) {
      dx = enemy.x - vxHeroX;
      dy = enemy.y - vxHeroY;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d;
      dy /= d;
    }
    hit.kx = dx;
    hit.ky = dy;
    hit.k = (enemy.hitK || 0.8) * (hit.soft ? 0.5 : 1);
    if (!hit.soft && vxStruck.length < 10) vxStruck.push(enemy);
  }
  hit.f = enemy.flash;
  const age = clock - hit.at;
  hit.age = age;
  hit.white = age < 0.12 && age >= 0 ? (hit.soft ? 0.4 : 1) * (age < 0.055 ? 1 : 1 - (age - 0.055) / 0.065) : 0;
  // 용수철: 눌림(1) → 되튕김(-0.35) → 제자리. push = 맞은 쪽으로 밀린 몫(1 → 0)
  hit.bend = age < 0.3 && age >= 0 ? Math.cos(age * 24) * Math.exp(-age * 10) * hit.k : 0;
  hit.push = age < 0.3 && age >= 0 ? Math.exp(-age * 13) * hit.k : 0;
  if (hit.white > 0 && !hit.soft) {
    if (hit.frame !== vxFrame) {
      hit.frame = vxFrame;
      vxWhiteNow++;
      const crowd = Math.max(vxWhiteLast, vxWhiteNow);
      hit.share = crowd > VX_WHITE_MAX ? Math.max(0.3, VX_WHITE_MAX / crowd) : 1;
    }
    hit.white *= hit.share;
  }
  return hit;
}
// 번쩍임 그림: 거의 흰 실루엣(두세 프레임뿐이라 확실히 하얘야 맞은 티가 난다. 먹선은 아주 옅게 비친다)
export function vxWhiten(g, w, h) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(255,250,236,0.93)';
  g.fillRect(0, 0, w, h);
}

// 자주 쓰는 색은 미리 굽는다(판이 열릴 때 조금씩 부른다). 남은 일이 있으면 true
const VX_WARMUP = Object.freeze([() => vxHitFrames('#ffb45a'), () => vxPopFrames('light'), () => vxPopFrames('gold'), () => vxBoomFrames('foe'), () => vxBoomFrames('light'), () => vxBoomFrames('fire'), () => vxHitFrames('light'), () => vxPuffFrames('ash'), () => vxPuffFrames('dust'), () => vxBolt('light')]);
let vxWarmed = 0;
export function vxWarmup() {
  if (vxWarmed >= VX_WARMUP.length) return false;
  VX_WARMUP[vxWarmed++]();
  return vxWarmed < VX_WARMUP.length;
}
