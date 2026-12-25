// v0.29 이펙트 공통 조각(설계 docs/art/afterlight-v029-art-direction.md §5): 터짐 · 맞은 별 · 연기 · 충격 띠 · 빛기둥 · 빛탄.
// 전 이펙트는 거의 모두 흰빛을 겹쳐 더하는(lighter) 원과 가는 선이라, 여럿이 겹치면 화면이 하얗게 타서 무기도 적도 보이지 않았다.
// 이제 이펙트도 그림이다: 먹선 테 + 두세 톤 색 덩어리가 짧게 커졌다가 조각나 사라진다. 빛 더하기는 작은 번짐에만 쓴다.
// 규칙: 한 사건에 고리는 하나 · 흰색은 가운데 한 점만 · 우리 이펙트는 적의 붉은 예고보다 옅거나 짧게.
// v0.30(오너 테스트 #9 "내 이펙트 몬스터 이펙트가 헷갈린다"): 모양부터 가른다.
//   우리 것 = 둥근 송이 · 밝은 테 · 흰 심지. 몹의 공격 = 가시 · 검붉은 테 · 빨강(VX_FOE). 깜빡임도 빨강 안에서만 하고 흰색은 우리 것이다.
// 프레임은 처음 쓸 때 색마다 한 번 굽고, 판에서는 drawImage만 한다.
import { TAU } from '../core/math.js';
import { penHash } from './pen.js';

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
  return vxBake(`boom|${color}`, 7, VX_BOOM_SIDE, VX_BOOM_SIDE, (g, i) => vxPaintBoom(g, i, vxPalette(color)));
}
const vxRim = P => vxHex(vxMix(vxParse(P[3]), [255, 255, 255], 0.62));
// 둥근 덩어리: 가운데 원 + 가장자리를 도는 송이 n개. grow만큼 부풀려 테를 만든다
function vxCloud(g, n, r, bump, turn, seed, grow = 0, dx = 0, dy = 0) {
  const core = Math.max(0.5, r - bump * 0.72 + grow);
  g.beginPath();
  g.moveTo(dx + core, dy);
  g.arc(dx, dy, core, 0, TAU);
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * TAU + (penHash(i, seed) - 0.5) * 0.24;
    const q = bump * (0.76 + penHash(i, seed + 3) * 0.46) + grow;
    const x = dx + Math.cos(a) * (r - bump);
    const y = dy + Math.sin(a) * (r - bump);
    g.moveTo(x + q, y);
    g.arc(x, y, q, 0, TAU);
  }
}
// 가운데에서 바깥으로 뾰족해지는 빛살 n개
function vxRays(g, n, r0, r1, wide, turn, fill, odd = 0.62) {
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * TAU;
    const far = i % 2 ? r0 + (r1 - r0) * odd : r1;
    const c = Math.cos(a);
    const k = Math.sin(a);
    g.moveTo(c * far, k * far);
    g.lineTo(c * r0 - k * wide, k * r0 + c * wide);
    g.lineTo(c * r0 * 0.7, k * r0 * 0.7);
    g.lineTo(c * r0 + k * wide, k * r0 - c * wide);
    g.closePath();
  }
  g.fill();
}
function vxPunch(g, k, path) {
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = `rgba(0,0,0,${k})`;
  path();
  g.fill();
  g.globalCompositeOperation = 'source-over';
}
// 우리 터짐: 흰 섬광과 빛살 → 밝은 테를 두른 둥근 불덩이 → 가운데부터 비는 고리 → 흩어지는 빛 방울
function vxPaintBoom(g, i, P) {
  const R = VX_BOOM_R;
  const rim = vxRim(P);
  const shade = vxHex(vxMix(vxParse(P[1]), vxParse(P[2]), 0.5)); // 그늘도 밝게: 짙은 그늘은 검붉은 몹 공격과 닮는다
  if (i === 0) {
    vxRays(g, 12, R * 0.3, R * 1.02, R * 0.085, 0.2, P[4]);
    g.globalAlpha = 0.6;
    g.fillStyle = P[3];
    g.beginPath(); g.arc(0, 0, R * 0.5, 0, TAU); g.fill();
    g.globalAlpha = 1;
    g.fillStyle = P[4];
    g.beginPath(); g.arc(0, 0, R * 0.38, 0, TAU); g.fill();
    return;
  }
  if (i <= 2) {
    const r = R * (i === 1 ? 0.88 : 0.98);
    const bump = R * (i === 1 ? 0.24 : 0.22);
    const turn = i * 0.23;
    if (i === 1) vxRays(g, 9, R * 0.8, R * 1.12, R * 0.05, 0.5, P[3], 0.7);
    g.fillStyle = rim;
    vxCloud(g, 10, r, bump, turn, 7, 4.6);
    g.fill();
    g.save();
    vxCloud(g, 10, r, bump, turn, 7);
    g.clip();
    g.fillStyle = shade;
    g.fillRect(-R * 1.2, -R * 1.2, R * 2.4, R * 2.4);
    g.fillStyle = P[2];
    vxCloud(g, 10, r, bump, turn, 7, 0, -R * 0.06, -R * 0.1);
    g.fill();
    g.fillStyle = P[3];
    vxCloud(g, 8, r * 0.72, bump * 0.8, turn + 0.4, 11, 0, -R * 0.03, -R * 0.05);
    g.fill();
    g.restore();
    if (i === 1) {
      g.fillStyle = P[4];
      vxCloud(g, 7, R * 0.46, R * 0.14, 0.1, 13);
      g.fill();
    } else vxPunch(g, 0.86, () => vxCloud(g, 8, R * 0.56, R * 0.13, 0.3, 17)); // 가운데가 비어 맞는 몹이 보인다
    return;
  }
  if (i === 3) {
    // 송이 고리: 안쪽 구멍을 조금 밀어 굵기가 고르지 않다
    g.fillStyle = rim;
    vxCloud(g, 11, R * 1.02, R * 0.17, 0.8, 19, 3);
    g.fill();
    g.fillStyle = P[2];
    vxCloud(g, 11, R * 1.02, R * 0.17, 0.8, 19);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = P[3];
    g.beginPath(); g.arc(-R * 0.05, -R * 0.07, R * 0.91, 0, TAU); g.fill();
    g.restore();
    vxPunch(g, 1, () => vxCloud(g, 9, R * 0.86, R * 0.12, 0.4, 23, 0, -R * 0.03, -R * 0.04));
    vxPunch(g, 1, () => {
      g.beginPath();
      for (const a of [0.5, 2.3, 4.1]) { g.moveTo(Math.cos(a) * R * 0.98 + R * 0.17, Math.sin(a) * R * 0.98); g.arc(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98, R * 0.17, 0, TAU); }
    });
    return;
  }
  const k = i - 4; // 0..2: 방울이 멀어지며 작아진다
  for (let j = 0; j < 8; j++) {
    const a = (j / 8) * TAU + 0.35 + (penHash(j, 31) - 0.5) * 0.4;
    const d = R * ([0.84, 0.95, 1.02][k] + (penHash(j, 33) - 0.5) * 0.14);
    const q = R * [0.12, 0.08, 0.045][k] * (0.7 + penHash(j, 35) * 0.6);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    g.fillStyle = rim;
    g.beginPath(); g.arc(x, y, q + 2.4 - k * 0.6, 0, TAU); g.fill();
    g.fillStyle = P[2];
    g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill();
    g.fillStyle = P[4];
    g.beginPath(); g.arc(x - q * 0.24, y - q * 0.28, q * 0.46, 0, TAU); g.fill();
  }
  vxRays(g, 6, R * [0.6, 0.78, 0.9][k], R * [0.84, 0.96, 1][k], R * [0.034, 0.024, 0.016][k], 0.9, P[4], 0.8);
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
export function vxBoomStep(k) {
  let f = 0;
  while (k >= VX_BOOM_AT[f]) f++;
  return f;
}
export function vxBoomAlpha(f) {
  return VX_BOOM_ALPHA[f];
}
export function vxBoom(ctx, x, y, r, k, color, soot) {
  if (k < 0 || k >= 1) return;
  const frames = vxBoomFrames(color, soot);
  const f = vxBoomStep(k);
  const s = (r * VX_BOOM_SIDE) / VX_BOOM_R;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * VX_BOOM_ALPHA[f];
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

// ── 맞은 별(4장): 흰 십자 섬광 → 고리 하나 → 튀는 빛살. 검은 테가 없다(몹의 공격과 갈린다) ──
export function vxHitFrames(color) {
  return vxBake(`hit|${color}`, 4, 72, 72, (g, i) => {
    const P = vxPalette(color);
    const disc = (r, fill, alpha = 1) => { g.globalAlpha = alpha; g.fillStyle = fill; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.globalAlpha = 1; };
    const ring = (r, w, alpha) => { g.globalAlpha = alpha; g.strokeStyle = P[3]; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); g.globalAlpha = 1; };
    if (i === 0) {
      disc(17, P[2], 0.7);
      vxRays(g, 8, 8, 34, 5.4, 0.3, P[4], 0.42);
      disc(10.5, P[4]);
    } else if (i === 1) {
      ring(18, 5, 0.95);
      vxRays(g, 8, 6, 35, 4.2, 0.3, P[4], 0.3);
      disc(6.5, P[4]);
    } else if (i === 2) {
      ring(25, 3, 0.75);
      vxRays(g, 7, 18, 34, 2.6, 0.55, P[4], 0.8);
    } else vxRays(g, 7, 26, 35, 1.7, 0.55, P[3], 0.8);
  });
}

// ── 몹이 쓰러질 때(6장): 몸 색 솜뭉치가 펑 부풀었다가 방울로 흩어진다. 가시가 없어 공격으로 보이지 않는다 ──
const VX_POP_R = 58;
const VX_POP_SIDE = 140;
export const VX_POP_FIT = VX_POP_SIDE / 2 / VX_POP_R;
export function vxPopFrames(color) {
  return vxBake(`pop|${color}`, 6, VX_POP_SIDE, VX_POP_SIDE, (g, i) => {
    const P = vxPalette(color);
    const R = VX_POP_R;
    if (i === 0) {
      vxRays(g, 8, R * 0.4, R * 1.05, R * 0.1, 0.4, P[4], 0.7);
      g.fillStyle = P[4];
      vxCloud(g, 7, R * 0.6, R * 0.2, 0.2, 5);
      g.fill();
      return;
    }
    if (i <= 2) {
      const r = R * (i === 1 ? 0.88 : 1);
      g.save();
      vxCloud(g, 8, r, R * 0.3, i * 0.2, 9);
      g.clip();
      g.fillStyle = P[1];
      g.fillRect(-R * 1.2, -R * 1.2, R * 2.4, R * 2.4);
      g.fillStyle = P[2];
      vxCloud(g, 8, r, R * 0.3, i * 0.2, 9, 0, -R * 0.09, -R * 0.14);
      g.fill();
      g.fillStyle = P[3];
      vxCloud(g, 6, r * 0.62, R * 0.2, 0.5, 15, 0, -R * 0.14, -R * 0.2);
      g.fill();
      g.restore();
      if (i === 2) vxPunch(g, 1, () => vxCloud(g, 6, R * 0.5, R * 0.16, 0.7, 21, 0, R * 0.05, R * 0.07));
      return;
    }
    const k = i - 3;
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * TAU + 0.5 + (penHash(j, 51) - 0.5) * 0.5;
      const d = R * ([0.74, 0.88, 0.98][k] + (penHash(j, 53) - 0.5) * 0.12);
      const q = R * [0.25, 0.16, 0.08][k] * (0.72 + penHash(j, 55) * 0.56);
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d - k * 3;
      g.fillStyle = P[1];
      g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill();
      g.fillStyle = P[2];
      g.beginPath(); g.arc(x - q * 0.1, y - q * 0.16, q * 0.82, 0, TAU); g.fill();
      g.fillStyle = P[3];
      g.beginPath(); g.arc(x - q * 0.26, y - q * 0.34, q * 0.42, 0, TAU); g.fill();
    }
  });
}

// ── 연기 송이(6장): 부풀었다가 오른쪽 아래부터 파먹히며 사라진다 ──
// 연기 색 값은 거의 다 어둡고 옅은 번짐용(rgba(60,50,60,0.5))이라 송이로 그리면 새까맣다 → 결은 두고 밝기만 중간까지 올린다
function vxSmokeTint(color) {
  if (VX_THEMES[color]) return color;
  const c = vxParse(color);
  const lift = Math.max(1, 164 / Math.max(1, ...c));
  return vxHex(vxMix(c.map(v => v * lift), [156, 146, 160], 0.3));
}
export function vxPuffFrames(color) {
  return vxBake(`puff|${color}`, 6, 72, 72, (g, i) => {
    const P = vxPalette(vxSmokeTint(color));
    const s = [0.62, 0.88, 1, 1, 0.98, 0.9][i];
    vxLobes(g, [[-9 * s, 4 * s, 13 * s], [10 * s, 5 * s, 12 * s], [0, -7 * s, 15 * s], [1 * s, 6 * s, 12 * s]], P, 2.2);
    if (i < 3) return;
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    const r = [15, 23, 28][i - 3];
    g.arc([12, 9, 6][i - 3], [14, 11, 8][i - 3], r, 0, TAU);
    g.fill();
    if (i === 5) { g.beginPath(); g.arc(-14, 8, 9, 0, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  });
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
  else {
    line(r - w * 0.6, w * 1.2, P[2], 0.42);
    line(r, w * 0.3 + 1, P[4], 0.95);
  }
  ctx.globalAlpha = base;
}

// ── 휘두른 자국: a0(꼬리, 뾰족) → a1(머리, 굵기 w)로 굵어지는 초승달. 가는 선 꼬리 대신 쓴다
export function vxSwoosh(g, x, y, r, a0, a1, w, color, alpha) {
  if (alpha <= 0.02) return;
  const n = 9;
  const P = vxPalette(color);
  const base = g.globalAlpha;
  const path = extra => {
    g.beginPath();
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; const d = r + (w * 0.5 + extra) * (i / n); if (i) g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); else g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    for (let i = n; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / n; const d = r - (w * 0.5 + extra) * (i / n); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    g.closePath();
  };
  g.globalAlpha = base * alpha * 0.4;
  g.fillStyle = P[0];
  path(1.3);
  g.fill();
  g.globalAlpha = base * alpha;
  g.fillStyle = P[3];
  path(0);
  g.fill();
  g.globalAlpha = base;
}

// ── 번개 한 줄기: 위는 가늘고 맞는 쪽이 굵은 지그재그. 어두운 테 · 진한 몸 · 흰 심(빛을 더하지 않아 여럿이 쳐도 줄기가 남는다) ──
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
  g.globalAlpha = base * 0.75;
  body(1, 1.8, P[0]);
  g.globalAlpha = base;
  body(1, 0, P[2]);
  body(0.46, 0, P[4]);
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
  g.globalAlpha = base * alpha * 0.45;
  g.fillStyle = P[0];
  path(1.4);
  g.globalAlpha = base * alpha;
  g.fillStyle = P[3];
  path(0);
  g.globalAlpha = base;
}

// ── 빛기둥: 밑동은 또렷하고 위로 갈수록 사라지는 색 띠(흰빛으로 채우지 않는다). x = 가운데, y = 바닥 ──
function vxColumnSprite(color) {
  return vxBake(`column|${color}`, 1, 96, 320, g => {
    const P = vxPalette(color);
    g.translate(0, -160);
    const fade = (c, a) => { const v = vxParse(c); const grad = g.createLinearGradient(0, 0, 0, 320); grad.addColorStop(0, `rgba(${v},0)`); grad.addColorStop(0.35, `rgba(${v},${a * 0.45})`); grad.addColorStop(1, `rgba(${v},${a})`); return grad; };
    const bar = (w, c, a) => { g.fillStyle = fade(c, a); g.beginPath(); g.moveTo(-w, 0); g.lineTo(w, 0); g.lineTo(w, 306); g.quadraticCurveTo(0, 306 + w * 0.36, -w, 306); g.closePath(); g.fill(); };
    bar(44, P[1], 0.34);
    bar(33, P[2], 0.6);
    bar(19, P[3], 0.8);
    bar(7, P[4], 0.9);
  })[0];
}
export function vxColumn(ctx, x, y, w, h, color, alpha = 1) {
  if (alpha <= 0.02 || w <= 0.4) return;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * alpha;
  ctx.drawImage(vxColumnSprite(color), x - w / 2, y - h, w, h);
  ctx.globalAlpha = base;
}

// ── 빛탄: 오른쪽으로 나는 물방울. 어두운 테 · 진한 꼬리 · 밝은 머리. 길이 1 = 머리 반지름 ──
const vxPaintBolt = (g, color) => {
  const P = vxPalette(color);
  const drop = (r, len, fill, ink, line) => vxShape(g, p => { p.moveTo(28 - len, 0); p.quadraticCurveTo(28 - len * 0.4, -r * 0.86, 28, -r); p.arc(28, 0, r, -Math.PI / 2, Math.PI / 2); p.quadraticCurveTo(28 - len * 0.4, r * 0.86, 28 - len, 0); p.closePath(); }, fill, ink, line);
  drop(13, 70, P[1], P[0], 2.4);
  drop(10.6, 54, P[2], P[0], 0);
  drop(7.4, 32, P[3], P[0], 0);
  vxShape(g, p => p.ellipse(28.6, -0.6, 5, 4.4, 0, 0, TAU), P[4], P[0], 0);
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
});
export const VX_BOOM_FIT = VX_BOOM_SIDE / 2 / VX_BOOM_R; // 입자 크기 = 터짐 반지름 × 이 값

// ── 맞는 순간의 번쩍임: 첫 방은 또렷하게 0.11초, 연달아 맞으면(불 · 모기향 · 벌) 옅게. 떼가 통째로 하얘지지 않게 한다 ──
const vxHits = new WeakMap(); // 적 → { f 직전 값, at 맞은 시각, soft, age, white }
const VX_NO_HIT = Object.freeze({ age: 9, white: 0, soft: false, kx: 0, ky: 0 });
// 한 방에 여럿이 맞으면(등대 폭발 · 달무리 · 진화) 다섯까지만 또렷하게 번쩍이고 나머지는 옅게: 화면 가운데가 흰 덩어리가 되지 않게 한다
const VX_WHITE_MAX = 5;
let vxWhiteNow = 0;
let vxWhiteLast = 0;
let vxFrame = 0;
let vxHeroX = 0;
let vxHeroY = 0;
// 이번 프레임에 또렷하게 맞은 적(렌더러가 별을 그리고 비운다)
export const vxStruck = [];
// 프레임마다 한 번(렌더러가 부른다). x · y = 주인공 자리: 맞은 몸은 그 반대쪽으로 튕긴다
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
    hit = { f: 0, at: -9, soft: false, age: 9, white: 0, frame: -1, share: 1, kx: 0, ky: 0 };
    vxHits.set(enemy, hit);
  }
  if (enemy.flash > hit.f + 0.004) {
    hit.soft = clock - hit.at < 0.45;
    hit.at = clock;
    const dx = enemy.x - vxHeroX;
    const dy = enemy.y - vxHeroY;
    const d = Math.hypot(dx, dy) || 1;
    hit.kx = dx / d;
    hit.ky = dy / d;
    if (!hit.soft && vxStruck.length < 10) vxStruck.push(enemy);
  }
  hit.f = enemy.flash;
  hit.age = clock - hit.at;
  hit.white = hit.age < 0.11 && hit.age >= 0 ? (hit.soft ? 0.34 : 0.92) * (hit.age < 0.05 ? 1 : 1 - (hit.age - 0.05) / 0.06) : 0;
  if (hit.white > 0 && !hit.soft) {
    if (hit.frame !== vxFrame) {
      hit.frame = vxFrame;
      vxWhiteNow++;
      const crowd = Math.max(vxWhiteLast, vxWhiteNow);
      hit.share = crowd > VX_WHITE_MAX ? Math.max(0.2, (VX_WHITE_MAX / crowd) ** 1.5) : 1;
    }
    hit.white *= hit.share;
  }
  return hit;
}
// 번쩍임 그림: 흰 실루엣이 아니라 밝게 바랜 그림(눈 · 먹선이 비쳐 누구인지 남는다)
export function vxWhiten(g, w, h) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(255,244,218,0.84)';
  g.fillRect(0, 0, w, h);
}

// 자주 쓰는 색은 미리 굽는다(판이 열릴 때 조금씩 부른다). 남은 일이 있으면 true
const VX_WARMUP = Object.freeze([() => vxHitFrames('#ffb45a'), ...Object.values(VX_KILL).map(look => () => vxPopFrames(look[2])), () => vxBoomFrames('foe'), () => vxBoomFrames('light'), () => vxBoomFrames('fire'), () => vxHitFrames('light'), () => vxPuffFrames('ash'), () => vxPuffFrames('dust'), () => vxBolt('light')]);
let vxWarmed = 0;
export function vxWarmup() {
  if (vxWarmed >= VX_WARMUP.length) return false;
  VX_WARMUP[vxWarmed++]();
  return vxWarmed < VX_WARMUP.length;
}
