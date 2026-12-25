// 주민 · 이름 있는 이웃 · 보리의 손주들의 머리(얼굴 · 머리카락 · 모자). 붓은 조종하는 세 사람과 같은 heroBrush.js
// 원점 = 머리 가운데, 얼굴 반지름 약 23. 비스듬히 오른쪽을 본다. fhHead(g, L, o): L = 생김새(figureArt.js), o = { mood: calm | smile | call | sad, blink, sway }
import { TAU } from '../core/math.js';
import { penPart, penBlob, penLimb, penOnly } from './pen.js';
import { CH_GOLD, CH_SKIN, chContour, chCurve, chEye, chFade, chFlow, chFringe, chInk, chPool, chSpiked, chTone } from './heroBrush.js';
import { chStarPath } from './heroGear.js';

const FH_LASH = '#2a1622';
const FH_IRIS = Object.freeze({ deep: '#341a14', mid: '#7a4526', light: '#d79a5a', ring: '#28120e', pupil: '#170a0c' });
const FH_CREAM = Object.freeze({ base: '#fff3de', light: '#ffffff', shade: '#d6bfa0', ink: '#6e523c' });
const fhLit = (C, sx, sy, lx = 1.2, ly = 1.8, line = 1.6) => ({ shade: C.shade, light: C.light, sx, sy, lx, ly, line, ink: C.ink });
const fhShape = pts => p => chCurve(p, pts);

// ───────────── 얼굴 ─────────────
const fhJaw = p => {
  p.moveTo(-19, -10);
  p.bezierCurveTo(-21, 3, -18.4, 12, -11, 17.6);
  p.bezierCurveTo(-5, 21.8, 2, 23.2, 7.4, 22.8);
  p.bezierCurveTo(13.6, 22.2, 19.4, 17, 22, 11);
  p.bezierCurveTo(24, 6.6, 24.4, 2.6, 23, -1.4);
  p.bezierCurveTo(22.4, -4, 24, -9, 22.4, -15);
  p.bezierCurveTo(19.6, -29, -16.4, -29, -19, -10);
  p.closePath();
};
function fhEar(g) {
  penPart(g, CH_SKIN.base, fhShape([[-16.4, -1], [-19.6, -5], [-24.4, -4.4], [-26, 1], [-24, 7], [-20.4, 10.6], [-17, 9.6], [-16.4, 4.6]]), { shade: CH_SKIN.shade, sx: 0.8, sy: 2.4, line: 1.5, ink: CH_SKIN.ink });
  chInk(g, CH_SKIN.deep, 1.3, [[-18.6, -1.6], [-22, -1.4], [-22.6, 2], [-20.6, 5]], 0.2, 0.2);
}
function fhFace(g, L, o) {
  const { mood = 'calm', blink = false } = o;
  const S = CH_SKIN;
  if (L.ear) fhEar(g);
  penPart(g, S.base, fhJaw, {
    line: 1.6, ink: S.ink,
    inside: c => {
      chFade(c, 0, -14, 0, 23, [[0, S.light], [0.55, S.base], [1, '#ffd0a6']]);
      chTone(c, S.shade, [[-24, 2], [-17, 11.4], [-8, 17.6], [2, 20.8], [12, 19.8], [20, 13], [30, 12, 1], [22, 34, 1], [-26, 32, 1]], 0.5);
      chTone(c, S.shade, [[-28, -32], [32, -32], [28, -7], [15, -10.6], [0, -10.4], [-20, -4.6]], 0.8); // 모자와 앞머리가 드리운 그늘
      chPool(c, -10.4, 12, 7.4, S.blush, 0.72, 0.66);
      chPool(c, 19.6, 11.4, 5.6, S.blush, 0.66, 0.72);
    },
  });
  // 눈
  const wide = mood === 'call' || mood === 'sad';
  if (mood === 'smile' || blink) {
    const k = mood === 'smile' ? 1 : -0.6;
    chInk(g, FH_LASH, 2.5, [[-9.8, 5 + k * 1.6], [-7, 5 - k * 2.2], [-3.4, 5 - k * 3], [0, 5 - k * 1.8], [2.2, 5 + k * 1.4]], 0.35, 0.35);
    chInk(g, FH_LASH, 2.4, [[10.4, 4.8 + k * 1.4], [12.6, 4.8 - k * 1.8], [15.4, 4.8 - k * 2.8], [18, 4.8 - k * 1.8], [20, 4.8 + k * 1.4]], 0.35, 0.35);
  } else {
    const E = { iris: L.iris || FH_IRIS, lash: FH_LASH, flick: 0, heavy: 0.7, wide: 0.88, sharp: wide ? 0 : 0.3 };
    chEye(g, -3.8, 4, 5.8, wide ? 7 : 6.5, -1, { ...E, gaze: 0.12 });
    chEye(g, 15, 3.8, 4.7, wide ? 6.8 : 6.3, 1, { ...E, gaze: 0.02 });
  }
  if (L.elder) for (const [x, y, s] of [[-11.4, 4.6, -1], [21, 4.4, 1]]) { chInk(g, S.deep, 1.1, [[x, y], [x + s * 2, y - 0.8], [x + s * 3.8, y - 2.4]], 0.4, 0); chInk(g, S.deep, 1, [[x, y + 2], [x + s * 2, y + 2.2], [x + s * 3.8, y + 1.8]], 0.4, 0); }
  // 코 · 입
  chInk(g, S.deep, 1.5, [[10.4, 10], [12.2, 11.8], [11, 12.8]], 0, 0.3);
  if (mood === 'call') penPart(g, '#7e2436', p => { p.ellipse(7.4, 17.4, 3.8, 4.4, 0.05, 0, TAU); p.closePath(); }, { line: 1.1, ink: '#4e1220', inside: c => { c.fillStyle = '#ff8f8a'; c.beginPath(); c.ellipse(7.4, 21, 3.2, 2.4, 0, 0, TAU); c.fill(); } });
  else if (mood === 'smile') penPart(g, '#8e2c3a', p => { p.moveTo(0.8, 14); p.bezierCurveTo(4, 15.4, 9.6, 15.2, 13.8, 13.2); p.bezierCurveTo(13.8, 18, 10.8, 20.8, 7.4, 20.8); p.bezierCurveTo(3.8, 20.8, 1, 18, 0.8, 14); p.closePath(); }, { line: 1.1, ink: '#5c1a26', inside: c => { c.fillStyle = '#ff8f8a'; c.beginPath(); c.ellipse(7.2, 21, 4, 2.6, 0, 0, TAU); c.fill(); } });
  else if (mood === 'sad') chInk(g, '#8c3a34', 1.9, [[3.4, 17.8], [7, 16.2], [11, 17.6]], 0.2, 0.2);
  else chInk(g, '#8c3a34', 1.9, [[2.4, 14.8], [5.4, 17], [9, 17.2], [13, 14.6]], 0.15, 0.25);
}
// 눈썹은 앞머리 위에 얹혀 표정이 묻히지 않는다
function fhBrows(g, L, mood) {
  const d = L.head === 'straw' ? 3.4 : 0; // 챙이 낮은 모자는 눈썹이 챙에 얹히지 않게
  const color = L.elder ? '#cfc4c0' : L.hair.hairInk;
  const q = L.elder ? 3.2 : 2;
  if (mood === 'call' || mood === 'sad') { chInk(g, color, q, [[-10, d - 4.6], [-4.4, d - 7.4], [0.6, d - 8.4]], 0.2, 0.5); chInk(g, color, q, [[11.6, d - 8.4], [16, d - 7.6], [20.4, d - 5]], 0.5, 0.2); }
  else { chInk(g, color, q, [[-10.4, -5.6], [-4.6, -7.6], [1.2, -6.2]], 0.1, 0.6); chInk(g, color, q, [[11.4, -6.4], [16, -7.8], [20.4, -5.8]], 0.6, 0.1); }
}

// ───────────── 머리카락 ─────────────
// 앞머리 한 덩이: cap = 바깥 둘레(왼쪽 끝 → 정수리 → 오른쪽 끝), list = 오른쪽에서 왼쪽으로 가는 [골, k, 끝, k, 골 …]. 결은 모두 정수리 crown에서 흐른다
function fhFront(g, H, cap, list, o = {}) {
  const flow = chFlow(...(o.crown || [2, -30]));
  const dips = list.filter((q, i) => i % 4 === 0);
  const tips = list.filter((q, i) => i % 4 === 2);
  penPart(g, H.hair, p => {
    chCurve(p, cap, false);
    p.quadraticCurveTo(list[0][0], (list[0][1] + cap[cap.length - 1][1]) / 2, ...list[0]);
    chFringe(p, list);
    p.quadraticCurveTo(list[list.length - 1][0], (list[list.length - 1][1] + cap[0][1]) / 2, ...cap[0]);
    p.closePath();
  }, {
    line: 1.6, ink: H.hairInk,
    inside: c => {
      chFade(c, -4, -32, 4, 6, [[0, H.hair], [0.5, H.hair], [1, H.hairShade]]);
      chPool(c, -8, -27, 20, H.hairLight, 0.55, 0.5);
      chTone(c, H.hairShade, [[34, -20], [22, -27], [24, -14], [25.4, 2], [26, 18], [38, 18]], 0.9);
      for (const [x, y] of dips) chInk(c, H.hairShade, 5, flow(x - 1.6, y + 3, 0.5, 1), 0, 1);
    },
  });
  for (const q of dips) chInk(g, H.hairInk, 1.5, flow(...q, 0.52, 1), 0, 1);
  for (const [x, y] of tips) { chInk(g, H.hairLight, 2.1, flow(x - 1.4, y - 4, 0.34, 0.76), 0, 0); chInk(g, H.hairShade, 1, flow(x + 1.6, y - 2, 0.6, 0.94), 0, 0); }
}
// 모자 밑으로 나온 짧은 앞머리와 구레나룻
function fhPeek(g, H, list) {
  penPart(g, H.hair, p => { p.moveTo(-19, -20); p.lineTo(24, -20); p.lineTo(list[0][0], list[0][1]); chFringe(p, list); p.closePath(); }, { line: 1.5, ink: H.hairInk, inside: c => chFade(c, 0, -18, 0, 0, [[0, H.hairShade], [0.7, H.hair], [1, H.hair]]) });
  for (let i = 0; i < list.length; i += 4) chInk(g, H.hairInk, 1.3, [list[i], [list[i][0] * 0.96, list[i][1] - 4], [list[i][0] * 0.9, list[i][1] - 9]], 1, 0);
}
const FH_PEEK = [[21.6, -10], 0.6, [16.6, -3.4], 0.4, [11.4, -10.4], 0.6, [4, -2.4], 0.4, [0, -10], 0.6, [-7.6, -1.4], 0.4, [-11, -8.6], 0.6, [-17.4, 3.4], 0.3, [-19, -8]];
// 뒤통수와 목덜미에 남은 머리
const fhNape = (g, H, pts) => penPart(g, H.hairShade, fhShape(pts), { line: 1.5, ink: H.hairInk });
// 동그랗게 만 머리: 결이 소용돌이친다
function fhBun(g, H, x, y, rx, ry, s = 1) {
  penBlob(g, H.hair, x, y, rx, ry, 0, { shade: H.hairShade, light: H.hairLight, sx: 2.2, sy: 2.8, lx: 1.4, ly: 2, line: 1.6, ink: H.hairInk });
  chInk(g, H.hairInk, 1.2, [[x - s * rx * 0.7, y + ry * 0.3], [x - s * rx * 0.1, y - ry * 0.5], [x + s * rx * 0.6, y - ry * 0.1], [x + s * rx * 0.2, y + ry * 0.4]], 0, 0.2);
  chInk(g, H.hairInk, 1, [[x + s * rx * 0.9, y + ry * 0.1], [x + s * rx * 0.4, y + ry * 0.8], [x - s * rx * 0.3, y + ry * 0.7]], 0.6, 0);
}
// 나비 리본: 고리 둘과 매듭
function fhBow(g, C, x, y, r, turn = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  for (const s of [-1, 1]) {
    penPart(g, C.base, fhShape([[s * r * 0.1, -r * 0.1, 1], [s * r * 0.8, -r * 0.8], [s * r * 1.5, -r * 0.62], [s * r * 1.56, r * 0.3], [s * r * 0.9, r * 0.62], [s * r * 0.1, r * 0.3, 1]]), fhLit(C, 0.8, 1.6, 0.5, 1, 1.3));
    chInk(g, C.ink, 0.9, [[s * r * 0.3, 0], [s * r * 0.8, -r * 0.16], [s * r * 1.1, -r * 0.12]], 1, 0);
  }
  penBlob(g, C.base, 0, r * 0.06, r * 0.36, r * 0.44, 0, fhLit(C, 0.7, 1, 0.4, 0.6, 1.2));
  g.restore();
}
// 털실 방울
function fhPom(g, x, y, r) {
  const C = FH_CREAM;
  penPart(g, C.base, p => {
    for (let i = 0; i <= 11; i++) {
      const a = (i / 11) * TAU - 0.4;
      const b = a - TAU / 22;
      if (!i) p.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else p.quadraticCurveTo(x + Math.cos(b) * r * 1.24, y + Math.sin(b) * r * 1.24, x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    p.closePath();
  }, { ...fhLit(C, 2.4, 3, 1.2, 1.6), inside: c => chPool(c, x + r * 0.5, y + r * 0.6, r, C.shade, 0.8) });
  for (const a of [0.3, 1.2, 2.2, 3.3, 4.5, 5.5]) chInk(g, C.shade, 1.3, [[x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3], [x + Math.cos(a + 0.16) * r * 0.6, y + Math.sin(a + 0.16) * r * 0.6], [x + Math.cos(a + 0.1) * r * 0.92, y + Math.sin(a + 0.1) * r * 0.92]], 0, 0.4);
}
// 흰 수염: 입 아래 한 덩이가 끝에서 갈라진다 + 콧수염 두 갈래
function fhBeard(g, H, long, sway = 0, low = false) {
  const end = low ? 45 : 56; // 앉으면 수염 끝이 땅에 닿지 않게
  const tips = long ? [[-15, 28], [-6 + sway * 0.5, 38], [6 + sway, end], [17 + sway * 0.5, 37], [23.6, 27]] : [[-19.6, 27], [-9, 37.6 + sway], [5, 42.6 + sway], [17.6, 37 + sway], [25.6, 26]];
  const dips = long ? [[-10.6, 26.6], [-1.4, 35], [12, 35], [19.4, 26]] : [[-14.4, 25.4], [-2.4, 32], [11.8, 32], [21.4, 24.6]];
  const list = tips.flatMap((t, i) => (i ? [dips[i - 1], t] : [t]));
  penPart(g, H.hair, p => {
    chCurve(p, [[-16, 5, 1], [-22, 9], [-22, 17], list[0]], false);
    for (let i = 1; i < list.length; i++) { const a = list[i - 1]; const b = list[i]; const [dip, tip] = i % 2 ? [b, a] : [a, b]; p.quadraticCurveTo(dip[0], dip[1] + (tip[1] - dip[1]) * 0.6, b[0], b[1]); }
    chCurve(p, [list[list.length - 1], [27, 15], [24.6, 7], [21.4, 3.6, 1], [17, 11], [8, 14], [-6, 13.4], [-16, 5, 1]], false, false);
    p.closePath();
  }, { line: 1.6, ink: H.hairInk, inside: c => { chFade(c, 0, 8, 0, long ? 50 : 38, [[0, H.hairShade], [0.35, H.hair], [1, H.hair]]); chTone(c, H.hairShade, [[30, 0], [20, 12], [16, 26], [8, 40], [14, 60], [34, 40]], 0.85); for (const [x, y] of dips) chInk(c, H.hairShade, 5, [[x - 1, y + 5], [x * 0.9, y - 6], [x * 0.6 + 2, 15]], 1, 0); } });
  for (const [x, y] of dips) chInk(g, H.hairInk, 1.4, [[x, y], [x * 0.94, y - 7], [x * 0.7 + 2, 17]], 1, 0);
  for (const x of long ? [-9, 2, 8, 16] : [-15, -6, 3, 9, 18]) chInk(g, H.hairShade, 1.1, [[x, 17], [x * 0.98, 23], [x * 0.9 + 1, long ? 33 : 30]], 0, 0);
  for (const pts of [[[9, 12.4, 1], [2, 11.4], [-6, 14.6], [-13, 14], [-17, 9.4, 1], [-16.6, 17], [-8, 20.6], [2, 19.6], [8.6, 17, 1]], [[9, 12.4, 1], [14, 11.6], [20, 14], [24, 12.6], [26, 8.4, 1], [27, 14.6], [21, 19.4], [14, 19.4], [8.6, 17, 1]]]) penPart(g, H.hair, fhShape(pts), { shade: H.hairShade, sx: 0.8, sy: 2.6, line: 1.4, ink: H.hairInk });
}

// ───────────── 모자와 머리 모양 ─────────────
// back = 얼굴 뒤 · front = 얼굴 앞. 머리마다 한 사람
const FH_STRAW = (c, C, lines) => { for (const q of lines) chInk(c, C.shade, 1.2, q, 0.3, 0.3); };
const FH_HEADS = {
  straw: { // 밀짚모자
    back(g, L) { fhNape(g, L.hair, [[-14, -14], [-23, -8], [-24.6, 4], [-21, 13], [-14, 14]]); },
    front(g, L) {
      const C = L.hat;
      fhPeek(g, L.hair, FH_PEEK);
      penPart(g, C.base, fhShape([[-42, -13.6], [-31, -9], [-13, -6.6], [6, -6.2], [24, -8.6], [39, -14.6], [45, -20.4], [36, -25.6], [18, -28], [-4, -28], [-27, -24.6], [-42.6, -18.6]]), {
        ...fhLit(C, 1, 3.4, 0.8, 1.6),
        inside: c => { FH_STRAW(c, C, [[[-38, -14], [-14, -9.6], [6, -9], [26, -11.8], [42, -19]], [[-32, -16.6], [-12, -12.6], [6, -12], [24, -14.8], [36, -20]]]); for (const x of [-32, -20, -8, 5, 18, 30]) chInk(c, C.shade, 1, [[x, -7], [x * 0.94, -12], [x * 0.84, -17]], 0, 0); },
      });
      penPart(g, C.base, fhShape([[-20.6, -18, 1], [-21.4, -29], [-14, -41], [2, -45.4], [18, -42], [25.6, -30], [25, -19, 1], [2, -13]]), { ...fhLit(C, 4, 2, 1.6, 2), inside: c => { FH_STRAW(c, C, [[[-18, -36], [2, -33], [22, -37]], [[-13, -41], [2, -38.8], [17, -42]]]); for (const x of [-14, -5, 6, 16]) chInk(c, C.shade, 1, [[x * 0.5 + 1, -44], [x * 0.9, -34], [x, -24]], 0, 0); } });
      const R = { base: '#dc5340', light: '#ff9a80', shade: '#9a2c30', ink: '#54141c' };
      penPart(g, R.base, fhShape([[-21.4, -25, 1], [2, -19], [25.6, -25.6, 1], [25.2, -18.4, 1], [2, -11.8], [-20.8, -17.6, 1]]), fhLit(R, 1, 2, 0.4, 1.2));
      penPart(g, R.base, fhShape([[-17, -22], [-25, -26], [-28, -20], [-24, -15], [-16.6, -17.6]]), fhLit(R, 1, 2, 0.4, 1.2, 1.4));
      penBlob(g, R.base, -16.6, -19.8, 3.2, 3.4, 0, fhLit(R, 1, 1.4, 0.4, 0.8, 1.3));
    },
  },
  beanie: { // 털모자
    back(g, L) { fhNape(g, L.hair, [[-14, -14], [-23, -8], [-25, 4], [-21, 12], [-14, 13]]); },
    front(g, L) {
      const C = L.hat;
      const W = FH_CREAM;
      fhPeek(g, L.hair, FH_PEEK);
      penPart(g, C.base, fhShape([[-26, -9, 1], [-27.6, -23], [-17, -37], [2, -41.6], [20, -37], [29, -23], [28, -10, 1], [2, -18]]), { ...fhLit(C, 4, 2.4, 1.8, 2.4), inside: c => { for (const x of [-20, -11, -1, 10, 20]) { chInk(c, C.shade, 2, [[2 + x * 0.24, -41], [x * 0.9 + 1, -31], [x * 1.12 + 1, -17]], 0.2, 0.8); chInk(c, C.light, 1.2, [[-2 + x * 0.24, -39], [x * 0.9 - 3, -31], [x * 1.12 - 3.4, -20]], 0, 0); } } });
      penPart(g, W.base, fhShape([[-28.6, -17], [-14, -22.8], [2, -24.4], [18, -22.8], [30, -17.4], [31, -9.6], [28.8, -5], [16, -10.8], [2, -12.8], [-12, -11.2], [-27, -5], [-30, -10]]), { ...fhLit(W, 1.6, 3, 1, 1.6), inside: c => { for (const x of [-24, -17, -9, -1, 7, 15, 22]) chInk(c, W.shade, 1.7, [[x, -20.6 + Math.abs(x) * 0.14], [x * 1.04, -15 + Math.abs(x) * 0.16], [x * 1.06, -10 + Math.abs(x) * 0.18]], 0.2, 0.2); } });
      fhPom(g, 1.4, -45, 9.4);
    },
  },
  bob: { // 단발머리에 꽃
    back(g, L) { fhNape(g, L.hair, [[-10, -24], [-27, -14], [-29.6, 4], [-27, 18], [-16, 19], [4, 14], [24, 17], [30, 5], [28, -14], [12, -26]]); },
    front(g, L) {
      fhFront(g, L.hair, [[-20.4, 20, 1], [-28.6, 10], [-29, -8], [-20, -25.6], [1, -32.6], [20, -27.6], [29, -10], [29.6, 7], [24.6, 17.4, 1]], [[21.8, -6], 0.5, [17, -0.6], 0.5, [11.6, -9.4], 0.6, [4.4, -1], 0.4, [-0.6, -9.8], 0.6, [-8.4, -0.4], 0.4, [-12.4, -8.4], 0.5, [-16.4, 1.4], 0.3, [-17.6, -3]]);
      const P = { base: '#ffd84e', light: '#fff6b8', shade: '#dc9a24', ink: '#7a4a12' };
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU - 0.5; penBlob(g, P.base, 18 + Math.cos(a) * 6.4, -21 + Math.sin(a) * 6.4, 5, 4, a, fhLit(P, 1, 1.4, 0.7, 0.9, 1.2)); }
      penBlob(g, '#ee7a3c', 18, -21, 3.6, 3.6, 0, { shade: '#b84a20', light: '#ffb478', sx: 1, sy: 1.2, lx: 0.7, ly: 0.8, line: 1.2, ink: '#6a2410' });
    },
  },
  cap: { // 챙모자
    back(g, L) { fhNape(g, L.hair, [[-14, -14], [-23, -8], [-25, 4], [-21, 12], [-14, 13]]); },
    front(g, L) {
      const C = L.hat;
      fhPeek(g, L.hair, FH_PEEK);
      penPart(g, C.base, fhShape([[-26.4, -8.6, 1], [-28, -22], [-18, -35], [2, -39], [20, -35], [28.4, -23], [28, -11, 1], [2, -16.6]]), { ...fhLit(C, 4, 2.4, 1.8, 2.4), inside: c => { chInk(c, C.ink, 1.2, [[2, -38], [-7, -28], [-10, -15]], 0.3, 0.6); chInk(c, C.ink, 1.2, [[4, -38], [16, -29], [19, -15]], 0.3, 0.6); } });
      penPart(g, C.base, fhShape([[-2, -13.4], [2, -18.6], [17, -21], [33, -20], [46, -13], [48.6, -7.6], [37, -8], [18, -10.6], [4, -10.6]]), { ...fhLit(C, 0, 3.4, 0.4, 1.8) });
      chInk(g, C.ink, 1, [[4, -15], [20, -17], [36, -15.4], [44, -10.6]], 0, 0);
      penBlob(g, C.base, 2.6, -39, 3.4, 2.4, 0, fhLit(C, 0.8, 1.2, 0.5, 0.8, 1.3));
    },
  },
  hood: { back() {}, front(g, L) { fhPart(g, L.hair); fhScarf(g, L.hat, false); } },
  kerchief: { back(g, L) { fhBun(g, L.hair, -25, -21, 11.6, 10.8); }, front(g, L) { fhPart(g, L.hair); fhScarf(g, L.hat, true); } },
  beret: { // 베레모
    back(g, L) { fhNape(g, L.hair, [[-10, -20], [-25, -14], [-28, 2], [-25, 15], [-15, 16], [4, 12], [23, 12], [28, 2], [26, -14]]); },
    front(g, L) {
      const C = L.hat;
      fhFront(g, L.hair, [[-20.6, 15, 1], [-26.6, 6], [-27, -10], [-18, -24], [1, -29], [19, -25], [27, -11], [27.4, 2], [23.6, 10, 1]], [[21.6, -8], 0.5, [15.4, -1.6], 0.4, [12, -10], 0.6, [6.4, 0], 0.4, [0, -10.4], 0.6, [-6, -1.4], 0.4, [-11.6, -9.6], 0.6, [-15.6, 0], 0.3, [-17.6, -4]], { crown: [2, -27] });
      penPart(g, C.base, fhShape([[-28, -16.4], [-33, -27], [-23, -39], [0, -44.6], [24, -41.4], [38.4, -29.6], [35, -19], [26, -15.6], [12, -20], [-6, -21], [-19, -17.6]]), {
        ...fhLit(C, 3, 5, 1.6, 2.6),
        inside: c => { chTone(c, C.shade, [[-36, -20], [-20, -24], [4, -27], [24, -24], [40, -26], [40, -8], [-36, -8]], 0.7); for (const q of [[[-24, -21], [-20, -29], [-10, -35]], [[10, -25], [18, -30], [22, -36]]]) chInk(c, C.ink, 1.2, q, 0.8, 0); },
      });
      penPart(g, C.shade, fhShape([[-27.4, -18.4], [-12, -23.4], [4, -24.6], [20, -22.4], [29, -17.6], [27.6, -13.6], [14, -18.4], [0, -19.8], [-14, -18], [-25.6, -13]]), { line: 1.5, ink: C.ink, light: C.base, lx: 0.2, ly: 1.4 });
      penPart(g, C.shade, fhShape([[3, -43], [4.4, -49.6], [8.4, -52], [10.6, -49.6], [8, -43]]), { line: 1.5, ink: C.ink, light: C.base, lx: 1.2, ly: 0.8 });
    },
  },
  satgat: { // 삿갓: 살이 꼭지에서 퍼지고 결이 테를 따라 돈다
    back(g, L) { for (const [x, y] of [[-22, 2], [25, 1]]) penBlob(g, L.hair.hair, x, y, 7, 9.4, 0, { shade: L.hair.hairShade, sx: 1.6, sy: 2.4, line: 1.5, ink: L.hair.hairInk }); },
    front(g, L, o) {
      const C = L.hat;
      fhBeard(g, L.hair, false, o.sway || 0);
      g.save();
      g.translate(0, -4.6); // 눈썹이 챙 밑으로 보인다
      penPart(g, C.base, p => { p.moveTo(-49, -10); p.bezierCurveTo(-32, -21, -10, -34, 0.6, -57); p.quadraticCurveTo(2.4, -59.4, 4.4, -57); p.bezierCurveTo(14, -34, 34, -21, 51, -10.6); p.bezierCurveTo(30, -4, -28, -3.4, -49, -10); p.closePath(); }, {
        ...fhLit(C, 6, 1.6, 1.8, 2.4),
        inside: c => {
          for (const [u, y] of [[0.34, -42], [0.58, -30], [0.8, -19.6]]) chInk(c, C.shade, 1.4, [[2 - 50 * u, y + 6], [2, y + 11], [2 + 50 * u, y + 6]], 0.4, 0.4);
          for (const x of [-38, -24, -10, 5, 20, 35]) chInk(c, C.shade, 1.5, [[2, -57], [x * 0.42 + 2, -33], [x, -5]], 0.4, 0.9);
        },
      });
      chInk(g, C.ink, 1.3, [[-46, -11.6], [-22, -7.4], [2, -6.4], [28, -7.6], [48, -12]], 0.3, 0.3);
      g.restore();
    },
  },
  topknot: { // 상투와 머리띠
    back(g, L) { penBlob(g, L.hair.hair, -22, 2, 6.4, 8, 0, { shade: L.hair.hairShade, sx: 1.4, sy: 2.2, line: 1.5, ink: L.hair.hairInk }); },
    front(g, L, o) {
      const H = L.hair;
      const C = L.hat;
      fhBeard(g, H, true, o.sway || 0, o.low);
      penLimb(g, CH_GOLD.base, 2.6, p => { p.moveTo(-15, -41); p.lineTo(16, -36.4); }, { inner: 1.2, ink: CH_GOLD.ink, light: CH_GOLD.light });
      fhBun(g, H, 0, -38.6, 9.8, 9);
      penPart(g, H.hair, fhShape([[-26.4, -5, 1], [-28, -17], [-18, -29], [1, -33], [20, -29.4], [28.8, -17], [28, -6, 1], [14, -13], [1, -15], [-12, -12.6]]), { shade: H.hairShade, light: H.hairLight, sx: 3, sy: 2, lx: 1.4, ly: 1.8, line: 1.6, ink: H.hairInk });
      for (const x of [-20, -11, 0, 11, 21]) chInk(g, H.hairShade, 1.3, [[x, -15], [x * 0.8, -24], [x * 0.2, -32]], 0, 0.3);
      penPart(g, C.base, fhShape([[-28, -14.4], [-13, -20.4], [2, -22.2], [17, -20.4], [29.4, -14.8], [28.6, -7], [16, -12.6], [2, -14.4], [-12, -12.6], [-26.6, -6.4]]), fhLit(C, 1, 2.6, 0.6, 1.6));
    },
  },
  pigtail: { // 양갈래로 동그랗게 만 머리에 별
    back(g, L, o) { for (const s of [-1, 1]) fhBun(g, L.hair, 1.6 + s * 29, 3 + (o.sway || 0) * s * 0.3, 10.6, 11.6, s); },
    front(g, L) {
      fhFront(g, L.hair, [[-21, 12, 1], [-27, 3], [-27.4, -11], [-18.6, -25], [1, -30.6], [19.6, -25.6], [27.6, -11], [27.6, 1], [24, 9, 1]], [[22, -7], 0.4, [18.4, -1], 0.4, [13.4, -9.6], 0.7, [2.4, -4.4], 0.3, [-2.4, -11], 0.7, [-14.4, -2], 0.3, [-17.4, -7]], { crown: [3, -29] });
      const P = { base: '#ff7fae', light: '#ffc4da', shade: '#cc4a80', ink: '#6a1c44' };
      fhBow(g, P, -23.6, -5, 5.2, 1.1);
      fhBow(g, P, 26, -5, 5.2, -1.1);
      penPart(g, '#ffd640', chStarPath(17.6, -20.6, 9.6, -Math.PI / 2, 0.52), { shade: '#e09a24', light: '#fff6bc', sx: 1.6, sy: 2, lx: 1, ly: 1.2, line: 1.5, ink: '#7a4a12' });
    },
  },
  // ── 보리의 손주들 ──
  raincoat: { // 노란 비옷 모자
    back() {},
    front(g, L) {
      const C = L.coat;
      fhPeek(g, L.hair, FH_PEEK);
      penPart(g, C.base, p => { chCurve(p, [[-21, 21, 1], [-31, 10], [-33.4, -8], [-25, -28], [-4, -37.4], [18, -34], [31, -19.6], [33.4, -1], [30, 13], [21.4, 21.6, 1]], false); chCurve(p, [[21.4, 21.6, 1], [25.4, 9], [24.4, -5], [16.6, -14.6], [3, -18.4], [-10.6, -15.6], [-18.4, -5], [-19, 8], [-14.6, 18.6], [-21, 21, 1]], false, false); p.closePath(); }, {
        ...fhLit(C, 2.4, 2.8, 1.8, 2.6),
        inside: c => { chInk(c, C.light, 3.4, [[-26, -8], [-22, -22], [-10, -31]], 0, 0); chInk(c, C.shade, 2.6, [[3, -20.6], [-12, -17.6], [-21, -6], [-21.6, 9]], 0, 0); chInk(c, C.shade, 2.6, [[5, -20.6], [18, -16.6], [26.8, -5]], 0, 0); },
      });
      chInk(g, C.ink, 1.2, [[2, -36.6], [3.4, -28], [3, -19.4]], 0.4, 0.8);
    },
  },
  messy: { // 까치집 머리
    back(g, L) { fhNape(g, L.hair, [[-10, -20], [-26, -14], [-29, -1], [-24, 11], [-14, 12], [6, 8], [24, 9], [28, -2], [26, -16]]); },
    front(g, L, o) {
      const H = L.hair;
      const w = (o.sway || 0) * 0.5;
      // 위로 셋, 옆으로 둘씩 삐친다. 옆머리 끝은 귀 높이까지 내려온다
      const T = [[-37.4 - w, -5], [-34 - w * 1.2, -30], [-19 - w, -45.4], [0.6 - w * 0.6, -49], [19 + w, -44], [34.6 + w, -28], [37 + w, -6]];
      const D = [[-28.4, -17], [-22.6, -31.4], [-8.4, -36.6], [8.6, -36.8], [22.4, -31], [28.8, -17]];
      const shape = [[-25, 7, 0], [...T[0], 1.4], [...D[0], -1.8], [...T[1], 1.8], [...D[1], -1.6], [...T[2], 2], [...D[2], -2], [...T[3], 2.4], [...D[3], -2], [...T[4], -1.4], [...D[4], 1.8], [...T[5], -1.4], [...D[5], 1.8], [...T[6], -1.6], [25.4, 6, 1.4], [0, -16, 0]];
      penPart(g, H.hair, p => chContour(p, shape), {
        hull: chSpiked(shape),
        shade: H.hairShade, light: H.hairLight, sx: 2, sy: 2.4, lx: 1.6, ly: 2, line: 1.6, ink: H.hairInk,
        inside: c => chFade(c, 0, -34, 0, -22, [[0, `${H.hairShade}00`], [1, H.hairShade]]),
      });
      for (const [x, y] of D) chInk(g, H.hairInk, 1.4, [[x, y], [x * 0.84, y + 5], [x * 0.6, y + 11]], 1, 0);
      fhFront(g, L.hair, [[-21.4, 11, 1], [-28.6, 2], [-28.6, -11], [-19.6, -25], [1, -31], [20.4, -26], [29, -11], [28.8, 0], [24.4, 7.6, 1]], [[22, -8], 0.5, [16.6, -0.4], 0.4, [12.4, -10], 0.6, [7.6, -0.6], 0.4, [1.6, -10.4], 0.6, [-3.6, 0], 0.4, [-9, -9.6], 0.6, [-14.4, 0.4], 0.3, [-18, -6]]);
    },
  },
  buns: { // 위로 올린 두 뭉치
    back(g, L) { for (const [x, s] of [[-22, -1], [25, 1]]) { fhBun(g, L.hair, x, -25, 11.4, 10.8, s); } },
    front(g, L) {
      fhFront(g, L.hair, [[-21, 11, 1], [-28.4, 2], [-28.6, -11], [-19.6, -25], [1, -30.6], [20.4, -25.6], [29, -11], [28.6, 0], [24.4, 7.6, 1]], [[22.2, -6], 0.4, [18, 0], 0.3, [4.6, -14.4], 0.3, [-14.8, 0.6], 0.4, [-18, -5]], { crown: [4, -30] });
      const R = { base: '#e2503e', light: '#ff9c80', shade: '#9c2a3a', ink: '#561120' };
      fhBow(g, R, -17, -19.6, 5.4, -0.5);
      fhBow(g, R, 20, -19.4, 5.4, 0.5);
    },
  },
  knit: { // 귀마개 달린 털모자
    back() {},
    front(g, L) {
      const C = L.hat;
      const W = FH_CREAM;
      fhPeek(g, L.hair, FH_PEEK);
      for (const [x, s] of [[-22.6, -1], [25.4, 1]]) { penPart(g, C.base, fhShape([[x - 5, -9], [x - 6, 6], [x - 2 + s, 15], [x + 3 + s, 14], [x + 6, 5], [x + 5, -9]]), fhLit(C, 1.6, 2.4, 1, 1.6)); chInk(g, W.shade, 2, [[x + s, 14], [x + s * 1.6, 19], [x + s * 0.6, 24]], 0.6, 0.6); }
      penPart(g, C.base, fhShape([[-28, -8, 1], [-29.4, -22], [-18.6, -35.6], [2, -40], [21, -35.6], [31, -22], [30.4, -8.6, 1], [2, -17]]), { ...fhLit(C, 4, 2.4, 1.8, 2.4), inside: c => { const bow = x => ((x - 2) / 30) ** 2 * 9; for (const [y, color, q] of [[-33.4, C.shade, 1.6], [-23, W.base, 2]]) chInk(c, color, q, [[-28, y + bow(-28)], [-13, y + bow(-13)], [2, y], [17, y + bow(17)], [32, y + bow(32)]], 1, 1); for (let i = -4; i <= 4; i++) { const x = 2 + i * 6.8; const y = -28 + bow(x); chTone(c, i % 2 ? W.base : C.shade, [[x, y - 3, 1], [x + 2.6, y, 1], [x, y + 3, 1], [x - 2.6, y, 1]]); } } });
      penPart(g, W.base, fhShape([[-30.4, -14], [-14, -20.6], [2, -22.4], [19, -20.6], [32, -14.4], [32.4, -8], [30, -3.6], [16, -9.6], [2, -11.4], [-12, -9.8], [-28.4, -3.4], [-31.2, -8]]), { ...fhLit(W, 1.6, 2.6, 1, 1.4), inside: c => { for (const x of [-25, -17, -9, 0, 9, 17, 25]) chInk(c, W.shade, 1.6, [[x, -18 + Math.abs(x) * 0.16], [x * 1.04, -9 + Math.abs(x) * 0.18]], 0.2, 0.2); } });
      fhPom(g, 1.6, -43.6, 8.8);
    },
  },
};
// 가르마 탄 흰머리(두건 밑으로 조금 보인다)
function fhPart(g, H) {
  for (const pts of [[[3, -20, 1], [-8, -19], [-18, -12], [-20.6, 2], [-18, 6, 1], [-15.6, -3], [-8, -8.4], [2, -12, 1]], [[3, -20, 1], [14, -18.6], [23, -11], [24.6, 1], [22.6, 4, 1], [20, -5], [13, -9.6], [2, -12, 1]]]) penPart(g, H.hair, fhShape(pts), { shade: H.hairShade, sx: 0.6, sy: 2.4, line: 1.4, ink: H.hairInk });
  for (const q of [[[1, -15], [-8, -13], [-15, -6]], [[6, -15], [14, -12.6], [20, -6]]]) chInk(g, H.hairShade, 1.2, q, 0, 0);
}
// 머리에 두른 천: 턱 밑에서 묶는다. dots = 물방울무늬
function fhScarf(g, C, dots) {
  // 턱 밑 매듭과 두 자락
  for (const pts of [[[5, 21], [-3, 25], [-9, 33], [-3.6, 34], [2, 30.6], [8, 25]], [[8, 22], [12.4, 27], [17, 34.6], [20.4, 30], [17, 24], [12, 20.6]]]) penPart(g, C.base, fhShape(pts), fhLit(C, 1.4, 2, 0.8, 1.2, 1.5));
  penPart(g, C.base, p => { chCurve(p, [[2, 24.4, 1], [-15, 20.6], [-27, 11], [-31, -6], [-25.4, -24], [-6, -34.6], [14, -32.6], [28, -19], [31.4, -2], [27.4, 13], [12, 24, 1]], false); chCurve(p, [[12, 24, 1], [21, 14], [24.8, 3], [23, -7], [14.6, -15.6], [2.6, -18.4], [-10, -15.4], [-18.4, -5], [-18.8, 6], [-12, 16], [2, 24.4, 1]], false, false); p.closePath(); }, {
    ...fhLit(C, 2.6, 2.8, 1.6, 2.6),
    inside: c => {
      if (dots) { c.fillStyle = '#ffeab0'; for (const [x, y, q] of [[-14, -24, 2.6], [0, -27.6, 2.8], [14, -24.6, 2.6], [23.6, -14.6, 2.2], [-23.6, -13, 2.5], [-25.6, 1, 2.4], [28, -1.6, 2], [-20.4, 12, 2.2], [24.4, 10.4, 1.9]]) { c.beginPath(); c.ellipse(x, y, q, q * 0.92, 0, 0, TAU); c.fill(); } }
      chInk(c, C.shade, 3, [[3, -20.4], [-12, -17.4], [-20.8, -5], [-21, 7]], 0, 0);
      for (const q of [[[-16, 17], [-24, 7], [-27, -6]], [[20, 16], [27, 6], [28.6, -5]], [[-6, -21], [-9, -27], [-8, -33]], [[13, -19], [17, -25], [17, -30]]]) chInk(c, C.ink, 1.1, q, 0.6, 0);
    },
  });
  penBlob(g, C.base, 7, 23.6, 4.6, 4, 0.1, fhLit(C, 1.2, 1.6, 0.7, 1, 1.4));
}

export function fhHead(g, L, o = {}) {
  const head = FH_HEADS[L.head];
  head.back(g, L, o);
  fhFace(g, L, o);
  head.front(g, L, o);
  // 앞머리가 눈썹을 덮은 사람은 놀라거나 슬플 때만 눈썹이 드러난다
  if (L.elder || L.head === 'buns' || o.mood === 'call' || o.mood === 'sad') penOnly(() => fhBrows(g, L, o.mood));
}
