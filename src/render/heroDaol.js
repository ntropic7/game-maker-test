// 다올: 올려 쪽진 연보라 머리 · 달 비녀 · 긴 땋은 머리 · 소매 넓은 저고리와 겹치마 · 은바늘과 빛실
import { TAU, lerp } from '../core/math.js';
import { penPart, penBlob, penLimb, penLine, penFill, penShadow } from './pen.js';
import { CH_GOLD, CH_SKIN, chCloth, chCurve, chFlow, chFringe, chGlow, chHem, chInk, chTone, chFade, chPool, chTuft, chEye, chShut } from './heroBrush.js';
import { CH_MOON, CH_WAIST, chLight, chLook, chStage, chStride } from './heroStage.js';
import { CH_GUARD, chGrip, chHalo, chKnuckle, chMoon, chMuffler, chStar } from './heroGear.js';

const DL_PAL = Object.freeze({
  hair: '#d9ccfc', hairLight: '#ffffff', hairShade: '#ab97e8', hairDeep: '#7f6bcb', hairInk: '#493788', brow: '#7a62c2',
  iris: { deep: '#3f2088', mid: '#8b57e4', light: '#e8caff', ring: '#2c1566', pupil: '#1a0c36' },
  top: { base: '#9264f2', light: '#d6c0ff', shade: '#6039ba', deep: '#432487', ink: '#2c1666' },
  skirt: { base: '#5142b8', light: '#9284ee', shade: '#34277f', deep: '#241a5e', ink: '#170f42' },
  mint: { base: '#7eeed4', light: '#e6fff8', shade: '#38ab9d', deep: '#1f8079', ink: '#0f565a' },
  cream: { base: '#fff6e8', light: '#ffffff', shade: '#d6c2e4', ink: '#604788' },
  sock: { base: '#f3edff', light: '#ffffff', shade: '#bdaee8', ink: '#6b58a8' },
});
const DL_HAND = Object.freeze({ base: CH_SKIN.base, light: CH_SKIN.light, shade: CH_SKIN.shade, ink: CH_SKIN.ink });

// ───────────── 머리 ─────────────
// 올려 튼 쪽: 두 가닥을 서로 감아 돌렸다. 달 비녀가 비스듬히 지른다
function dlBun(g, P, K) {
  penPart(g, CH_GOLD.base, p => { p.moveTo(-32, -29.6); p.lineTo(-31, -26.6); p.quadraticCurveTo(-12, -34, 6.6, -45); p.quadraticCurveTo(5.4, -46.6, 4, -46.4); p.quadraticCurveTo(-14, -36.4, -32, -29.6); p.closePath(); }, { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 0.4, sy: 0.9, lx: 0.4, ly: 0.7, line: 1.1, ink: CH_GOLD.ink });
  penBlob(g, P.mint.base, 5.6, -45.8, 2.3, 2.3, 0, { shade: P.mint.shade, light: P.mint.light, sx: 0.7, sy: 0.9, lx: 0.5, ly: 0.6, line: 1, ink: P.mint.ink });
  // 쪽 아래에서 삐져나온 잔머리
  chTuft(g, P, [[-20, -28], [-27, -31], [-31.6, -37]], 2, { flow: 0, dim: true, ink: 1.1 });
  // 뒤로 도는 가닥
  penPart(g, P.hair, p => chCurve(p, [[-26.6, -33], [-25, -43], [-15.6, -50], [-5.6, -48], [-0.4, -39.6], [-3.6, -29], [-14, -24], [-23.4, -26]]), {
    line: 1.2, ink: P.hairInk, shade: P.hairShade, sx: 2.6, sy: 3.4,
    inside: c => { chTone(c, P.hairLight, [[-24.6, -36], [-21, -44], [-14, -47.6], [-8, -46.4], [-14, -44.6], [-20, -40]], 0.9); },
  });
  // 앞으로 감기는 가닥
  penPart(g, P.hair, p => chCurve(p, [[-26, -31.6], [-22, -38.4], [-14, -41], [-6.6, -38.6], [-3, -32], [-6, -25], [-14, -22.4], [-22.6, -24.6]]), {
    line: 1.2, ink: P.hairInk, shade: P.hairShade, sx: 2, sy: 3,
    inside: c => { chTone(c, P.hairLight, [[-22.6, -34], [-17, -38.6], [-10.6, -38.4], [-15.4, -36], [-20, -32]], 0.9); },
  });
  chInk(g, P.hairShade, 1.4, [[-22.6, -27.6], [-15.6, -33.4], [-8, -33.6]], 0, 0);
  chInk(g, P.hairInk, 1.1, [[-18.6, -25], [-13, -29.4], [-8.4, -29]], 0, 0);
  chInk(g, P.hairInk, 1, [[-23.6, -40], [-17, -45], [-9, -44.6]], 0, 0);
  chInk(g, P.hairShade, 1.2, [[-9.6, -45.6], [-4, -42], [-2.6, -36]], 0, 0);
  // 비녀 머리: 초승달과 늘어진 구슬
  const sw = K.late * 0.5;
  penLine(g, CH_GOLD.ink, 1.3, p => { p.moveTo(-34, -21); p.quadraticCurveTo(-34.4, -16, -35 + sw, -12); });
  penBlob(g, P.mint.base, -35 + sw, -9.6, 2.9, 3.7, 0, { shade: P.mint.shade, light: P.mint.light, sx: 0.9, sy: 1.1, lx: 0.7, ly: 0.8, line: 1.1, ink: P.mint.ink });
  penBlob(g, CH_GOLD.base, -35 + sw, -13.6, 1.3, 1.1, 0, { line: 0.9, ink: CH_GOLD.ink });
  penPart(g, CH_GOLD.base, chMoon(-36, -29.6, 9.4, -2.5), { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1.4, sy: 1.6, lx: 1, ly: 1.2, line: 1.2, ink: CH_GOLD.ink });
}
function dlFace(g, P, o) {
  const { mood = 'calm', blink = false, run = 0, shape } = o;
  const face = p => {
    p.moveTo(-17, -10);
    p.bezierCurveTo(-18.2, 2, -15.8, 10.6, -9.6, 16);
    p.bezierCurveTo(-4.4, 20.4, 2, 23, 7.2, 22.8);
    p.bezierCurveTo(12, 22.6, 17.4, 17.4, 20.4, 11.6);
    p.bezierCurveTo(22.4, 7.6, 22.8, 3.6, 21.6, -0.4);
    p.bezierCurveTo(21, -3, 22.6, -8, 21.4, -14);
    p.bezierCurveTo(19, -28, -15, -28, -17, -10);
    p.closePath();
  };
  penPart(g, CH_SKIN.base, face, {
    line: 1.2, ink: CH_SKIN.ink,
    inside: c => {
      chFade(c, 0, -14, 0, 23, [[0, '#fff3e4'], [0.55, '#ffe2c4'], [1, '#ffd4b0']]);
      chTone(c, CH_SKIN.shade, [[-22, 2], [-15.6, 10.6], [-7.6, 17], [2, 20.6], [11, 20], [19.2, 13], [28, 12, 1], [20, 32, 1], [-24, 30, 1]], 0.42);
      c.save();
      c.translate(0.8, 2.6);
      c.fillStyle = '#e9a79c';
      c.globalAlpha *= 0.75;
      c.beginPath();
      shape(c);
      c.fill();
      c.restore();
      chPool(c, -9.4, 12, 6.4, '#ff8c94', 0.62, 0.62);
      chPool(c, 18.8, 11.6, 5, '#ff8c94', 0.56, 0.68);
    },
  });
  const E = { iris: P.iris, sharp: 0.1, flick: 1, lashes: true, lash: '#2e1a44', tilt: 0.09 };
  if (blink) { chShut(g, -3.8, 5.4, 6.2, -1, { lashes: true, lash: E.lash }); chShut(g, 14.8, 5, 4.9, 1, { lashes: true, lash: E.lash }); }
  else { chEye(g, -3.8, 4, 6.3, 7, -1, { ...E, gaze: 0.1 }); chEye(g, 14.8, 3.8, 5, 6.7, 1, { ...E, gaze: 0 }); }
  chInk(g, CH_SKIN.deep, 1, [[11.2, 11.2], [12.3, 12.5], [11.5, 13]], 0, 0.2);
  const lip = '#a83c58';
  if (mood === 'sad') chInk(g, lip, 1.4, [[5.8, 17.6], [8.8, 16.7], [11.8, 17.3]], 0.1, 0.1);
  else if (run) penPart(g, '#93304a', p => { p.moveTo(5, 15.6); p.quadraticCurveTo(8.6, 16.8, 12.4, 15.2); p.quadraticCurveTo(12, 19.6, 8.8, 19.6); p.quadraticCurveTo(5.6, 19.6, 5, 15.6); p.closePath(); }, { line: 1, ink: '#5f1a30', inside: c => { c.fillStyle = '#ff9aa2'; c.beginPath(); c.ellipse(8.8, 19.6, 3, 1.9, 0, 0, TAU); c.fill(); } });
  else { chInk(g, lip, 1.4, [[5.2, 15.9], [7, 17.2], [9.6, 17.3], [12.4, 15.7]], 0.05, 0.15); chInk(g, CH_SKIN.deep, 0.8, [[7.6, 19.6], [8.8, 19.9], [10, 19.5]], 0, 0); }
}
function dlBrows(g, P, mood) {
  if (mood === 'sad') { chInk(g, P.brow, 1.5, [[-10, -4.6], [-4, -7.4], [1, -8.4]], 0.1, 0.4); chInk(g, P.brow, 1.4, [[11.8, -8.4], [16, -7.6], [20, -5.2]], 0.4, 0.1); }
  else { chInk(g, P.brow, 1.5, [[-10.6, -6.4], [-5, -8.8], [1, -8]], 0.05, 0.4); chInk(g, P.brow, 1.4, [[11.4, -8.2], [16, -9], [20.6, -6.8]], 0.4, 0.05); }
}
// 앞머리: 가르마(오른쪽으로 조금 치우침)에서 왼쪽으로 길게, 오른쪽으로 짧게 넘어간다
const DL_CROWN = [7, -33.4];
const dlTips = w => ({ lock: [-22.4 + w, 9], a: [-16.4 + w * 0.7, -2.4], b: [-7.4 + w * 0.6, -9], c: [1.4 + w * 0.6, -9.6], mid: [8 + w * 0.7, -1.4], d: [15.4 + w * 0.6, -10], e: [22 + w * 0.6, -5.4], far: [27 + w * 0.9, 6] });
const DL_DIPS = Object.freeze({ lock: [-19.4, -5], a: [-11, -14.4], b: [-1.8, -16.6], c: [4.6, -16], mid: [10.6, -20], d: [17.8, -15.6], e: [23.4, -10.6] });
const dlFront = w => p => {
  const T = dlTips(w);
  const D = DL_DIPS;
  chCurve(p, [T.far, [28.4, -4], [27.2, -15.4], [22.2, -26.8], [11, -34.4], [-3, -35.2], [-15.4, -30.4], [-23.6, -20.4], [-26.2, -8], [-25.6, 1], T.lock], false);
  chFringe(p, [T.lock, 0.5, D.lock]);
  chFringe(p, [D.lock, 0.42, T.a, 0.56, D.a, 0.34, T.b, 0.62, D.b, 0.36, T.c, 0.6, D.c, 0.6, T.mid, 0.4, D.mid, 0.6, T.d, 0.34, D.d, 0.62, T.e, 0.3, D.e, 0.5, T.far]);
  p.closePath();
};
// 얼굴 옆으로 길게 늘어진 머리: 끝으로 갈수록 S자로 휜다
function dlSideLocks(g, P, w) {
  chTuft(g, P, [[21, -18], [26.6, -2], [24.4 + w * 0.4, 16], [27.4 + w, 35]], 4.8, { gleam: 0.3, fat: 0.3, side: 1, flow: 2, ink: 1.2 });
  chTuft(g, P, [[-14, -14], [-17.4, 4], [-13.6 + w * 0.3, 16], [-14.4 + w * 0.7, 29]], 4.4, { gleam: 0.36, fat: 0.24, side: -1, flow: 1, ink: 1.2 });
  chTuft(g, P, [[-19, -18], [-23.4, 4], [-20 + w * 0.4, 23], [-23.4 + w, 43]], 6, { gleam: 0.3, fat: 0.3, side: -1, flow: 2, ink: 1.2 });
}
function dlFrontHair(g, P, w) {
  const T = dlTips(w);
  const D = DL_DIPS;
  const flow = chFlow(...DL_CROWN, 1.14, 2);
  dlSideLocks(g, P, w);
  penPart(g, P.hair, dlFront(w), {
    line: 1.2, ink: P.hairInk,
    inside: c => {
      chFade(c, -4, -36, 2, 6, [[0, P.hair], [0.5, P.hair], [1, P.hairShade]]);
      chPool(c, -8, -29, 24, P.hairLight, 0.9, 0.5);
      for (const [tip, dip, q, from] of [[T.lock, D.lock, 4, 0.5], [T.a, D.a, 4, 0.42], [T.b, D.b, 4, 0.46], [T.c, D.c, 3, 0.6], [T.mid, D.mid, 4.4, 0.4], [T.d, D.d, 3.4, 0.56], [T.e, D.e, 3, 0.6]]) {
        const up = flow(...dip, from, 1);
        const side = flow(...dip, from, 1, -q * 0.62);
        c.fillStyle = P.hairShade;
        c.globalAlpha *= 0.8;
        c.beginPath();
        c.moveTo(...up[0]);
        for (const u of up) c.lineTo(...u);
        c.lineTo(tip[0] + 1.4, tip[1] + 1);
        c.quadraticCurveTo(side[5][0], side[5][1] * 0.6 + tip[1] * 0.4, ...side[5]);
        for (let i = 4; i >= 0; i--) c.lineTo(...side[i]);
        c.closePath();
        c.fill();
        c.globalAlpha /= 0.8;
      }
      chTone(c, P.hairShade, [[31, -14], [25, -26], [20, -28.6], [23.4, -18], [24.4, -6], [27, 12], [33, 8]], 0.8);
    },
  });
  for (const [dip, from] of [[D.lock, 0.6], [D.a, 0.4], [D.b, 0.46], [D.c, 0.72], [D.mid, 0.36], [D.d, 0.66], [D.e, 0.7]]) chInk(g, P.hairInk, 1.2, flow(...dip, from, 1), 0, 1);
  for (const [x, y, a, b, q] of [[-22.6, 0, 0.5, 0.9, 0.9], [-15.6, -8, 0.46, 0.94, 0.8], [-6.6, -14, 0.4, 0.9, 0.8], [1.6, -14, 0.5, 0.94, 0.7], [14.6, -15, 0.5, 0.94, 0.7], [-19, -4, 0.2, 0.6, 0.7]]) chInk(g, P.hairShade, q, flow(x, y, a, b), 0, 0);
  // 윤기 띠
  for (const [x, y, a, b, q] of [[-24, -2, 0.36, 0.7, 2.2], [-20.4, -5, 0.44, 0.66, 1.1], [-14, -11, 0.3, 0.72, 2.4], [-9.4, -14, 0.4, 0.62, 1.1], [-4.4, -15, 0.3, 0.72, 2], [1.8, -14, 0.36, 0.62, 1.2], [7.4, -13, 0.3, 0.66, 1.9], [14, -15, 0.32, 0.7, 1.7]]) chInk(g, P.hairLight, q, flow(x, y, a, b), 0, 0);
}
function dlHead(g, o = {}) {
  const P = DL_PAL;
  const { w = 0, mood = 'calm', K = { late: 0 } } = o;
  dlBun(g, P, K);
  penPart(g, P.hairShade, p => { p.ellipse(-2, 0, 23.6, 25.6, 0, 0, TAU); p.closePath(); }, { line: 1.2, ink: P.hairInk, inside: c => chPool(c, -4, 10, 26, P.hairDeep, 0.9) });
  dlFace(g, P, { ...o, shape: dlFront(w) });
  dlBrows(g, P, mood);
  dlFrontHair(g, P, w);
}

// 땋은 머리: 도톰한 마디가 좌우로 번갈아 얹힌다. 끝에 민트 댕기와 금구슬
function dlBraid(g, P, K, lay = 0) {
  const r = K.run;
  const a = [-15, -90];
  const b = [-37 - r * 6, -90 - r * 4];
  const c = [-34 - r * 20, -58 - r * 22 + K.flap * 0.6];
  const d = [-48 - r * 30, -29 - r * 38 + K.late * 1.8];
  const at = t => { const u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]; };
  const n = 13;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.2) / n;
    const [x, y] = at(t);
    const [x2, y2] = at(t + 0.02);
    const s = i % 2 ? 1 : -1;
    const q = lerp(9.4, 5.4, t);
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(y2 - y, x2 - x));
    // 바깥 어깨에서 부풀어 가운데 아래로 파고드는 마디
    penPart(g, P.hair, p => chCurve(p, [[-q * 0.62, s * q * 0.34], [-q * 0.26, s * q * 0.92], [q * 0.46, s * q * 0.86], [q * 1.16, s * q * 0.1], [q * 1.3, -s * q * 0.38, 1], [q * 0.5, -s * q * 0.34], [-q * 0.2, -s * q * 0.16]]), { shade: P.hairShade, light: P.hairLight, sx: 1.6, sy: 2, lx: 0.9, ly: 1.1, line: 1.1, ink: P.hairInk });
    chInk(g, P.hairShade, 1, [[-q * 0.1, s * q * 0.44], [q * 0.44, s * q * 0.4], [q * 0.94, -s * q * 0.02]], 0, 0);
    g.restore();
  }
  const [ex, ey] = d;
  const f = K.late * 0.6;
  g.save();
  g.translate(ex, ey);
  g.rotate(r * 0.9 + lay);
  chTuft(g, P, [[1, -2], [-3, 7], [-6, 15 + f]], 4.4, { flow: 1, ink: 1.1 });
  chCloth(g, P.mint, [[0, 0], [-8, -3 + f * 0.2], [-15, 1 + f * 0.6], [-22, 0 + f]], t => 2 + t * 3, { cut: 0.2, folds: [[0.1, 0.8, 0, 0.9]] });
  chCloth(g, P.mint, [[1, 0], [1.6, 8], [-1.6 + f * 0.2, 15 + f * 0.4], [1 + f * 0.5, 23 + f]], t => 2 + t * 2.8, { cut: 0.18, folds: [[0.1, 0.8, 0, 0.9]] });
  penBlob(g, CH_GOLD.base, 0, 0, 4.4, 4.1, 0, { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1.2, sy: 1.4, lx: 0.8, ly: 1, line: 1.1, ink: CH_GOLD.ink });
  g.restore();
}
// 허리 뒤에 비껴 멘 큰 실패
function dlSpool(g, P, K) {
  g.save();
  g.translate(-24 - K.run * 2, -47);
  g.rotate(-0.5 + Math.sin(K.ph) * 0.03);
  const W = { base: '#eabf80', light: '#fff0c8', shade: '#a8743c', ink: '#54331a' };
  const disc = x => penBlob(g, W.base, x, 0, 4, 14, 0, { shade: W.shade, light: W.light, sx: 1.4, sy: 2.6, lx: 1, ly: 1.6, line: 1.2, ink: W.ink });
  disc(13);
  penPart(g, P.mint.base, p => { p.moveTo(-12, -9.6); p.quadraticCurveTo(0, -12.4, 12, -9.6); p.lineTo(12, 9.6); p.quadraticCurveTo(0, 12.4, -12, 9.6); p.closePath(); }, {
    shade: P.mint.shade, light: P.mint.light, sx: 0, sy: 5, lx: 0, ly: 3, line: 1.2, ink: P.mint.ink,
    inside: c => { c.strokeStyle = P.mint.shade; c.lineWidth = 1; c.beginPath(); for (let i = -5; i <= 5; i++) { c.moveTo(i * 2.4 - 1, -13); c.quadraticCurveTo(i * 2.4 + 0.8, 0, i * 2.4 + 0.6, 13); } c.stroke(); },
  });
  chGlow(g, 0, 0, 22, '#5cf0cc', 0.3);
  disc(-13);
  penBlob(g, W.shade, -13.4, 0, 1.6, 5, 0, { line: 0.9, ink: W.ink });
  g.restore();
}
// 은바늘(원점 = 쥔 손, 위가 바늘끝). 초승달 날밑과 바늘귀
const DL_STEEL = Object.freeze({ base: '#dbe6fb', light: '#ffffff', shade: '#92a2d6', ink: '#2c3568' });
function dlNeedle(g, P, el = null) {
  chGlow(g, 0, -70, el ? 24 : 15, el ? el.glow : '#bfe8ff', el ? 1 : 0.8);
  penPart(g, DL_STEEL.base, p => {
    p.moveTo(0, -72);
    p.quadraticCurveTo(3, -44, 3.6, -16); p.lineTo(4.2, 22);
    p.quadraticCurveTo(4.6, 38, 0, 38); p.quadraticCurveTo(-4.6, 38, -4.2, 22);
    p.lineTo(-3.6, -16); p.quadraticCurveTo(-3, -44, 0, -72); p.closePath();
  }, { line: 1.2, ink: DL_STEEL.ink, inside: c => { c.fillStyle = DL_STEEL.shade; c.beginPath(); c.moveTo(0, -72); c.quadraticCurveTo(0.8, -30, 1, 40); c.lineTo(8, 40); c.lineTo(8, -72); c.closePath(); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(0, -68); c.quadraticCurveTo(-1.8, -30, -2.2, 34); c.lineTo(-0.9, 34); c.quadraticCurveTo(-0.5, -30, 0, -68); c.fill(); } });
  if (el) { chInk(g, el.edge, 4.4, [[0, 12], [0, -26], [0, -67]], 0.7, 0); chInk(g, el.mid, 3, [[0, 11], [0, -26], [0, -65]], 0.7, 0); chInk(g, el.core, 1.3, [[0, 8], [0, -26], [0, -61]], 0.6, 0); }
  penPart(g, '#2c3568', p => { p.ellipse(0, 28, 1.6, 5.2, 0, 0, TAU); p.closePath(); }, { line: 0, ink: '#2c3568' });
  penPart(g, CH_GOLD.base, chMoon(0, -24.6, 14.6, -Math.PI / 2, 0.86, 0.5), { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1.6, sy: 1.8, lx: 1.2, ly: 1.6, line: 1.2, ink: CH_GOLD.ink });
  penBlob(g, el ? el.mid : P.mint.base, 0, -13.6, 4, 4, 0, { shade: el ? el.edge : P.mint.shade, light: el ? el.core : P.mint.light, sx: 1, sy: 1.2, lx: 0.8, ly: 1, line: 1.1, ink: CH_GOLD.ink });
  // 손잡이에 감은 띠
  penPart(g, P.top.shade, p => { p.moveTo(-4.3, -8); p.lineTo(4.3, -9); p.lineTo(4.4, 9); p.lineTo(-4.4, 10); p.closePath(); }, { light: P.top.base, lx: 3.6, ly: 0, line: 1.1, ink: P.top.ink });
  for (const y of [-4.4, 0.4, 5.2]) chInk(g, P.top.ink, 1, [[-4.3, y + 1.4], [0, y + 0.4], [4.4, y - 1.6]], 0.8, 0.8);
  penFill(g, '#ffffff', p => { p.moveTo(0, -80); p.quadraticCurveTo(0.7, -71.4, 8, -70.6); p.quadraticCurveTo(0.7, -69.8, 0, -61); p.quadraticCurveTo(-0.7, -69.8, -8, -70.6); p.quadraticCurveTo(-0.7, -71.4, 0, -80); p.closePath(); });
}

// ───────────── 옷 ─────────────
// 단: 짙은 선 · 색 띠 · 밝은 띠를 차례로 두른다. path = c => { moveTo … }
function dlEdge(c, path, bands) {
  c.lineJoin = 'round';
  c.lineCap = 'butt';
  for (const [color, width] of bands) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); path(c); c.stroke(); }
  c.lineCap = 'round';
}
// 뒤로 길게 늘어진 겉옷 자락(다리 뒤)
function dlTail(g, P, K) {
  const r = K.run;
  const w = K.flap;
  const T = P.top;
  const root = [0, -70];
  const hem = [[20 - r * 6, -12], 0.5, [9, -8.4], 0.5, [0 - r * 4, -3 - r * 2], 0.5, [-13 - r * 6, -10 - r * 3 + w * 0.5], 0.5, [-25 - r * 10, -1 - r * 7 + w], 0.4, [-31 - r * 13, -9 - r * 9 + w], 0.5, [-46 - r * 21, -8 - r * 17 + K.late * 1.4]];
  penPart(g, T.shade, p => {
    p.moveTo(10, -46);
    p.quadraticCurveTo(18, -28, ...hem[0]);
    chHem(p, root, hem);
    p.bezierCurveTo(-34 - r * 14, -13 - r * 9, -27 - r * 8, -30 - r * 4, -11, -46);
    p.closePath();
  }, {
    line: 1.2, ink: T.ink, light: T.base, lx: 1.6, ly: 1.4,
    inside: c => {
      chFade(c, -40, -20, 8, -30, [[0, T.shade], [0.5, T.shade], [1, T.deep]]);
      for (const [x, y, q] of [[-13 - r * 6, -10 - r * 3, 7], [-31 - r * 13, -9 - r * 9, 6]]) chInk(c, T.deep, q, [[x + 3, y + 5], [x * 0.7 + 2, -24], [x * 0.4, -40]], 1, 0);
      dlEdge(c, q => { q.moveTo(...hem[0]); chHem(q, root, hem); }, [[P.mint.deep, 8], [P.mint.shade, 6]]);
    },
  });
  for (const [x, y] of [[-13 - r * 6, -10 - r * 3 + w * 0.5], [-31 - r * 13, -9 - r * 9 + w]]) chInk(g, T.ink, 1.2, [[x, y], [x * 0.78, -22 - r * 4], [x * 0.46, -38]], 1, 0);
}
// 겹치마: 단에 무늬를 짠 속치마 위로 앞이 트인 겉자락 두 폭
function dlSkirt(g, P, K) {
  const r = K.run;
  const w = K.flap * 0.5;
  const U = P.skirt;
  const root = [0, -92];
  const hem = [[21 - r * 2, -18.4 + w * 0.3], 0.5, [14, -20], 0.5, [8, -13.4 + w * 0.3], 0.5, [1.4, -17.4 + w * 0.4], 0.5, [-5.4, -12.4 + w * 0.6], 0.5, [-12 - r * 2, -17 + w * 0.8], 0.5, [-18 - r * 4, -14 + w], 0.4, [-21 - r * 5, -17.6 + w], 0.4, [-26 - r * 7, -17 + w]];
  const folds = [[14, -20], [1.4, -17.4 + w * 0.4], [-12 - r * 2, -17 + w * 0.8]];
  penPart(g, U.base, p => {
    p.moveTo(-12, -45);
    p.lineTo(12, -45);
    p.quadraticCurveTo(17.4, -30, ...hem[0]);
    chHem(p, root, hem);
    p.quadraticCurveTo(-18 - r * 3, -30, -12, -45);
    p.closePath();
  }, {
    line: 1.2, ink: U.ink, light: U.light, lx: 1.4, ly: 0.6,
    inside: c => {
      chFade(c, 0, -44, 0, -26, [[0, U.deep], [1, U.base]]);
      for (const [x, y] of folds) chInk(c, U.shade, 7, [[x + 2, y + 4], [x * 0.84 + 1.4, -28], [x * 0.7, -40]], 1, 0);
      const line = q => { q.moveTo(...hem[0]); chHem(q, root, hem); };
      dlEdge(c, line, [[U.ink, 13.4], [P.mint.base, 11.6], [P.mint.shade, 8.4], [P.mint.base, 6.8], [P.mint.light, 1.8]]);
    },
  });
  for (const [x, y] of folds) chInk(g, U.ink, 1.1, [[x, y], [x * 0.88, -28], [x * 0.74, -39]], 1, 0);
  const T = P.top;
  const panel = (pts, trim, fold) => {
    penPart(g, T.base, p => pts(p), { line: 1.2, ink: T.ink, light: T.light, lx: 1.2, ly: 1, shade: T.shade, sx: 2.4, sy: 2, inside: c => { chFade(c, 0, -46, 0, -26, [[0, `${T.shade}ff`], [1, `${T.shade}00`]]); dlEdge(c, trim, [[P.mint.ink, 8], [P.mint.shade, 6.4], [P.mint.base, 4.8]]); } });
    chInk(g, T.ink, 1.1, fold, 0.9, 0);
  };
  // 왼쪽 폭은 바람을 타고 뒤로 벌어진다
  const l1 = [-39 - r * 14, -17 - r * 8 + K.flap * 0.8];
  const l2 = [-22 - r * 6, -19.6 - r * 2 + w];
  const left = q => { q.moveTo(-5, -43); q.bezierCurveTo(-8, -34, -13 - r * 2, -26, ...l2); q.quadraticCurveTo(-29 - r * 9, -15 - r * 5 + w, ...l1); };
  panel(p => { left(p); p.bezierCurveTo(-29 - r * 9, -24 - r * 6, -24 - r * 4, -36, -13.4, -46); p.closePath(); }, left, [[-24 - r * 7, -19 - r * 3 + w], [-18 - r * 4, -29], [-10.6, -41]]);
  const r1 = [28 - r * 5, -22.6 + w * 0.6];
  const right = q => { q.moveTo(6, -43); q.bezierCurveTo(9, -35, 12, -30, 16.4, -23.6 + w * 0.4); q.quadraticCurveTo(22, -20.6 + w * 0.5, ...r1); };
  panel(p => { right(p); p.bezierCurveTo(22, -29, 19, -38, 13.4, -46); p.closePath(); }, right, [[21, -22.6 + w * 0.5], [16.4, -31], [11.4, -41]]);
}
// 저고리 · 동정 · 허리띠
function dlTop(g, P, K, guard, low = 1) {
  const T = P.top;
  const C = P.cream;
  // 목: 턱 그늘에 잠기고 깃 사이로 조금 보인다
  penPart(g, CH_SKIN.base, p => chCurve(p, [[-7, -82, 1], [-5.6, -70], [-9, -62, 1], [3.6, -51, 1], [14, -62, 1], [10, -70], [10.6, -82, 1]]), { line: 1.1, ink: CH_SKIN.ink, inside: c => { chFade(c, 0, -72, 0, -57, [[0, '#d98a78'], [0.45, CH_SKIN.shade], [1, CH_SKIN.base]]); chInk(c, CH_SKIN.deep, 1, [[-0.6, -63.6], [2.4, -60.6], [3.4, -57]], 0, 0); } });
  penPart(g, T.base, p => { p.moveTo(-9.6, -70.6); p.quadraticCurveTo(-7, -60, 3.8, -52.6); p.quadraticCurveTo(11.4, -60, 14.2, -70); p.bezierCurveTo(18.4, -64, 18, -52, 13, -42); p.lineTo(-13.4, -42); p.bezierCurveTo(-18.4, -52, -18, -64, -9.6, -70.6); p.closePath(); }, {
    line: 1.2, ink: T.ink, shade: T.shade, sx: 4, sy: 0, light: T.light, lx: 1.2, ly: 0,
    inside: c => chTone(c, T.shade, [[-14, -48], [-4, -50.6], [6, -50], [15, -49], [15, -40], [-15, -40]], 0.7),
  });
  chInk(g, T.ink, 1, [[-12.6, -51], [-8, -54], [-6, -59]], 0.8, 0);
  chInk(g, T.ink, 1, [[12.6, -50.4], [9.4, -53], [8.8, -56.4]], 0.8, 0);
  // 허리띠: 매듭 쪽으로 조여 든다
  penPart(g, C.base, p => { p.moveTo(-14.2, -48.4); p.quadraticCurveTo(0, -44.8, 13.6, -48.6); p.quadraticCurveTo(14.4, -44.6, 13.8, -40.4); p.quadraticCurveTo(0, -36.4, -14.8, -40.4); p.quadraticCurveTo(-15, -44.6, -14.2, -48.4); p.closePath(); }, { shade: C.shade, light: C.light, sx: 1.4, sy: 2.4, lx: 0.6, ly: 1, line: 1.2, ink: C.ink });
  penLine(g, CH_GOLD.base, 1.5, p => { p.moveTo(-14.2, -43.8); p.quadraticCurveTo(0, -40, 13.8, -43.8); });
  chInk(g, C.ink, 0.8, [[-14, -46], [-8, -45], [-3, -45]], 0.7, 0);
  chInk(g, C.ink, 0.8, [[-14.4, -41.8], [-9, -40.4], [-5, -40]], 0.7, 0);
  // 엇갈린 깃: 속은 어둡고 겉이 덮는다
  const band = (x0, y0, x1, y1, b, dark) => penPart(g, dark ? C.shade : C.base, p => { const nx = 2.5; p.moveTo(x0 - nx, y0); p.quadraticCurveTo((x0 + x1) / 2 + b - nx, (y0 + y1) / 2, x1 - nx * 0.7, y1 + 1); p.lineTo(x1 + nx * 0.9, y1 - 1.8); p.quadraticCurveTo((x0 + x1) / 2 + b + nx, (y0 + y1) / 2 - 1, x0 + nx, y0 - 1); p.closePath(); }, { line: 1.1, ink: C.ink, shade: dark ? null : C.shade, sx: 0.4, sy: 1.2 });
  band(14.4, -69, 3.6, -55, 1.6, true);
  band(-9.4, -70, 9.4, -49.4, -3.4, false);
  if (guard) return;
  dlGoreum(g, P, K, low);
}
// 고름: 고 하나에 긴 띠 둘
function dlGoreum(g, P, K, low) {
  const f = K.late * 0.5 - K.run * 5;
  const y = v => -50 + (v + 50) * low; // 앉으면 짧게 접힌다
  chCloth(g, P.mint, [[8.4, -50], [11.4 + f * 0.2, y(-42)], [11 + f * 0.6, y(-34)], [15 + f, y(-27)]], t => 2.2 + t * 1.2, { folds: [[0.1, 0.85, 0.05, 0.9]] });
  chCloth(g, P.mint, [[7, -50], [5.2 + f * 0.2, y(-40)], [6.4 + f * 0.6, y(-30)], [2.4 + f * 1.1, y(-19.6)]], t => 2.4 + t * 1.5, { folds: [[0.08, 0.9, 0.05, 0.9]] });
  const o = { shade: P.mint.shade, light: P.mint.light, sx: 0.8, sy: 1.5, lx: 0.6, ly: 0.9, line: 1.1, ink: P.mint.ink };
  penPart(g, P.mint.base, p => chCurve(p, [[7, -51.4, 1], [0.4, -55.4], [-5.4, -53.6], [-4.6, -49.4], [1, -48.4]]), o);
  chInk(g, P.mint.ink, 0.9, [[6, -51.4], [1, -52.4], [-2.6, -51.6]], 0.8, 0);
  penPart(g, P.mint.base, p => chCurve(p, [[4, -54], [9.6, -54.6], [11.4, -51], [9.6, -47.4], [4.6, -47.6], [3, -50.8]]), o);
}
// 소매: 윗선은 어깨에서 손목까지 곧고, 배래는 둥글게 처졌다가 끝동에서 좁아진다
// s = 어깨 · w = 손목 · drop = 배래가 처지는 깊이 · side = 1이면 배래가 진행 방향의 왼쪽(화면 아래쪽)에 온다
function dlSleeve(g, P, s, w, drop, side = 1) {
  const T = P.top;
  const d = Math.hypot(w[0] - s[0], w[1] - s[1]) || 1;
  const u = [(w[0] - s[0]) / d, (w[1] - s[1]) / d];
  const n = [-u[1] * side, u[0] * side];
  const at = (t, v) => [s[0] + (w[0] - s[0]) * t + n[0] * v, s[1] + (w[1] - s[1]) * t + n[1] * v];
  const mouth = [at(1.02, -4.6), at(1.02, 7.6)];
  penPart(g, T.base, p => {
    p.moveTo(...at(-0.08, -6));
    p.bezierCurveTo(...at(0.3, -9), ...at(0.72, -6), ...mouth[0]);
    p.quadraticCurveTo(...at(1.12, 1.4), ...mouth[1]);
    p.bezierCurveTo(...at(0.86, 8.4 + drop * 0.5), ...at(0.52, 8 + drop), ...at(0.06, 7));
    p.quadraticCurveTo(...at(-0.16, 0), ...at(-0.08, -6));
    p.closePath();
  }, {
    line: 1.2, ink: T.ink, light: T.light, lx: 1.2, ly: 1.5,
    inside: c => {
      const cuff = (t0, t1, color) => { c.fillStyle = color; c.beginPath(); c.moveTo(...at(t0, -14)); c.quadraticCurveTo(...at(t0 + 0.09, 2), ...at(t0, 26)); c.lineTo(...at(t1, 26)); c.quadraticCurveTo(...at(t1 + 0.09, 2), ...at(t1, -14)); c.closePath(); c.fill(); };
      cuff(0.64, 1.3, P.mint.ink);
      cuff(0.67, 1.3, P.mint.base);
      cuff(0.92, 1.3, P.cream.base);
      cuff(0.905, 0.925, P.mint.ink);
      // 배래를 따라 도는 그늘은 천 색을 가리지 않고 한 겹으로 깔린다
      chTone(c, '#2a1470', [at(-0.2, 5), at(0.24, 7.4), at(0.56, 9.4), at(0.86, 6.8), at(1.2, 3.4), at(1.3, 26), at(-0.2, 26)], 0.34);
    },
  });
  chInk(g, T.ink, 1.1, [at(0.02, 5.4), at(0.24, 2.6), at(0.46, 3.4)], 0.9, 0);
  chInk(g, T.ink, 0.9, [at(0.06, 1), at(0.24, -1.4), at(0.4, -1.2)], 0.7, 0);
}
// 버선과 꽃신(원점 = 발목)
function dlFoot(g, P, dim = false) {
  const S = dim ? { base: P.sock.shade, light: P.sock.base, shade: '#8f7cc6', ink: P.sock.ink } : P.sock;
  const M = dim ? { base: P.mint.shade, light: P.mint.base, shade: P.mint.deep, ink: P.mint.ink } : P.mint;
  penPart(g, S.base, p => chCurve(p, [[-6, -13, 1], [-6.4, -3], [-7.8, 4], [-6, 8, 1], [12, 7, 1], [10.6, 2.6], [6.6, 0], [5.6, -5], [5.8, -13, 1]]), { line: 1.1, ink: S.ink, shade: S.shade, light: S.light, sx: 2.2, sy: 1.4, lx: 1, ly: 0.8 });
  chInk(g, S.ink, 0.8, [[5.4, -1], [1.6, 0.4], [-1.6, -0.4]], 0.8, 0);
  // 앞코가 들린 꽃신
  penPart(g, M.base, p => { p.moveTo(-8.4, 3); p.bezierCurveTo(-4, 8, 1, 7.6, 5, 4.4); p.bezierCurveTo(9, 2.6, 12.6, 1.6, 15.2, -3); p.bezierCurveTo(17.6, 2.6, 16.6, 8, 12.8, 11.4); p.quadraticCurveTo(2, 12.6, -7.6, 11.4); p.bezierCurveTo(-9.6, 9, -9.4, 6, -8.4, 3); p.closePath(); }, { shade: M.shade, light: M.light, sx: 1.2, sy: 2.8, lx: 0.8, ly: 1.4, line: 1.2, ink: M.ink, inside: c => { c.strokeStyle = M.ink; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-12, 11.6); c.quadraticCurveTo(2, 13, 14, 11); c.stroke(); } });
  chInk(g, M.light, 1.1, [[-7, 5.4], [0.6, 8.6], [8, 4.6]], 0.3, 0);
  penBlob(g, CH_GOLD.base, 9.4, 5.8, 1.7, 1.7, 0, { line: 0.9, ink: CH_GOLD.ink });
}
function dlLeg(g, P, x, hipX, hipY, st, dim) {
  const ax = x + st.dx;
  const ay = -10.8 - st.up;
  penLimb(g, dim ? '#8f7cc6' : P.sock.shade, 9.6, p => { p.moveTo(hipX, hipY); p.quadraticCurveTo((hipX + ax) / 2 + 3, (hipY + ay) / 2 - 2, ax - Math.sin(st.turn) * -4, ay - 8); }, { inner: 1.1, ink: P.sock.ink });
  g.save();
  g.translate(ax, ay);
  g.rotate(st.turn);
  g.scale(0.92, 0.92);
  dlFoot(g, P, dim);
  g.restore();
}
// 쓰러짐: 치마를 펼치고 주저앉아 두 손을 모은다. 바늘은 옆에 눕는다
function dlDown(g, f) {
  const P = DL_PAL;
  const K = chStride(f, false, 0, 0, 0);
  const U = P.skirt;
  const T = P.top;
  penShadow(g, 21, 5, 0.42);
  return chStage(g, function* (g2) {
    g2.save(); g2.translate(26, -5); g2.rotate(1.52); dlNeedle(g2, P); g2.restore();
    g2.save(); g2.translate(-2, 20); dlBraid(g2, P, K, 1.1); g2.restore();
    yield;
    // 바닥에 둥글게 퍼진 치마
    const root = [0, -86];
    const hem = [[43, -4], 0.4, [33, -4.6], 0.4, [24, 1.4], 0.4, [12, -3.6], 0.4, [1, 2.4], 0.4, [-11, -3.6], 0.4, [-23, 1.6], 0.4, [-34, -4.4], 0.4, [-45, -3]];
    penPart(g2, U.base, p => { p.moveTo(-12, -37); p.lineTo(12, -37); p.bezierCurveTo(26, -32, 40, -20, ...hem[0]); chHem(p, root, hem); p.bezierCurveTo(-42, -20, -28, -32, -12, -37); p.closePath(); }, {
      line: 1.2, ink: U.ink, light: U.light, lx: 1.2, ly: 1.4,
      inside: c => {
        chFade(c, 0, -36, 0, -14, [[0, U.deep], [1, U.base]]);
        for (const x of [33, 12, -11, -34]) chInk(c, U.shade, 8, [[x + 2, 1], [x * 0.7 + 1, -18], [x * 0.36, -34]], 1, 0);
        dlEdge(c, q => { q.moveTo(...hem[0]); chHem(q, root, hem); }, [[U.ink, 13.4], [P.mint.base, 11.6], [P.mint.shade, 8.4], [P.mint.base, 6.8], [P.mint.light, 1.8]]);
      },
    });
    for (const x of [33, 12, -11, -34]) chInk(g2, U.ink, 1.1, [[x, -4], [x * 0.74, -18], [x * 0.4, -33]], 1, 0);
    for (const [s, a, b] of [[-1, [-37, -11], [-19, -9.6]], [1, [36, -12], [20, -10]]]) {
      const trim = q => { q.moveTo(s * 5, -34); q.quadraticCurveTo(b[0] * 0.7, b[1] - 6, ...b); q.quadraticCurveTo((a[0] + b[0]) / 2, a[1] + 4, ...a); };
      penPart(g2, T.base, p => { trim(p); p.bezierCurveTo(a[0] * 0.94, -22, s * 22, -34, s * 12, -38); p.closePath(); }, { line: 1.2, ink: T.ink, light: T.light, lx: 1.2, ly: 1.2, shade: T.shade, sx: 2, sy: 2, inside: c => dlEdge(c, trim, [[P.mint.ink, 8], [P.mint.shade, 6.4], [P.mint.base, 4.8]]) });
    }
    yield;
    g2.save(); g2.translate(1, 25); dlTop(g2, P, K, false, 0.66); g2.restore();
    chKnuckle(g2, 5, -13.4, 5, DL_HAND, 0.4);
    dlSleeve(g2, P, [14, -35], [11, -17], 7, 1);
    dlSleeve(g2, P, [-14, -36], [-2, -16.6], 7, -1);
    yield;
    g2.save();
    g2.translate(9, -65);
    g2.rotate(0.24);
    g2.scale(0.95, 0.95);
    dlHead(g2, { mood: 'sad', blink: true, K });
    g2.restore();
  }, CH_MOON);
}
export function heroDrawDaol(g, f, moving, pose, guard, look = '') {
  if (pose === 'down') return dlDown(g, f);
  const L = chLook(look);
  const P = DL_PAL;
  const K = chStride(f, moving, 12, 7, 4);
  const r = K.run;
  if (pose !== 'bust') penShadow(g, 14, 4.2, 0.42);
  const w = K.late * 0.24 - r * 1.2;
  const headAt = (g2, fn) => { g2.save(); g2.translate(3 + r * 3, -90.6); g2.rotate(r * -0.04 + Math.sin(K.ph) * 0.02); g2.scale(0.95, 0.95); fn(); g2.restore(); };
  const lift = g2 => { g2.save(); g2.rotate(r * 0.08); g2.translate(0, -K.bob - CH_WAIST); };
  // 빛실: 바늘귀에서 몸 뒤를 돌아 손끝으로
  const thread = p => { p.moveTo(29.6, -15); p.bezierCurveTo(48, 0 + K.flap, 14, 6 - K.flap, -10, 0 + K.flap); p.bezierCurveTo(-46 - r * 8, -8, -54 - r * 10, -30 + K.flap, -25, -33); };
  const paint = function* (g2) {
    lift(g2);
    if (L.halo) chHalo(g2, 1 + r * 3, -94);
    dlSpool(g2, P, K);
    dlTail(g2, P, K);
    dlBraid(g2, P, K);
    yield;
    if (pose !== 'bust') {
      penLine(g2, L.el ? `${L.el.glow}99` : 'rgba(96,240,210,0.5)', L.el ? 6 : 5.2, thread);
      penLine(g2, L.el ? L.el.core : '#e6fff8', 2, thread);
    }
    headAt(g2, () => {
      dlBun(g2, P, K);
      penPart(g2, P.hairShade, p => { p.ellipse(-2, 0, 23.6, 25.6, 0, 0, TAU); p.closePath(); }, { line: 1.2, ink: P.hairInk, inside: c => chPool(c, -4, 10, 26, P.hairDeep, 0.9) });
    });
    g2.restore();
    if (pose !== 'bust') {
      const [a, b] = moving ? [K.foot(Math.PI), K.foot(0)] : [{ dx: 1.6, up: 1.3, turn: -0.03 }, { dx: 0, up: 0, turn: 0 }];
      dlLeg(g2, P, 8, 6 + r * 3, -33 - K.bob, a, true);
      dlLeg(g2, P, -6, -5 + r * 3, -33 - K.bob, b, false);
    }
    yield;
    lift(g2);
    dlSkirt(g2, P, K);
    dlTop(g2, P, K, guard);
    yield;
    if (pose !== 'bust') {
      const hx = 32;
      const hy = -44 + Math.sin(K.ph) * (r ? 2 : 0.8);
      const lean = 0.1 + r * 0.12 + Math.sin(K.ph) * (moving ? 0.05 : 0.012);
      g2.save(); g2.translate(hx, hy); g2.rotate(lean); dlNeedle(g2, P, L.el); g2.restore();
      chGrip(g2, hx, hy, 5.2, DL_HAND, lean);
      dlSleeve(g2, P, [14, -60], [26.6, hy - 1.4], 9, 1);
      // 몸 앞쪽 팔: 서면 실을 고르고, 뛰면 흔든다
      const s = Math.sin(K.ph + Math.PI) * r;
      const wx = r ? -27 + s * 13 : -26;
      const wy = r ? -41 - Math.abs(s) * 3 : -40;
      chKnuckle(g2, wx + (r ? 0.6 : 1), wy + 4.4, 5, DL_HAND, 0.9, r ? 1 : 1);
      dlSleeve(g2, P, [-14, -61], [wx, wy], 9, -1);
    }
    if (guard) chMuffler(g2, K, CH_GUARD);
    yield;
    headAt(g2, () => {
      dlFace(g2, P, { blink: !moving && Math.abs(f - 5) < 0.01, run: r, shape: dlFront(w) });
      dlBrows(g2, P, 'calm');
      dlFrontHair(g2, P, w);
      if (L.star > 0) chStar(g2, 18, -26, L.starEvo ? 15 : 9.6 + L.star * 0.8, L.starEvo, -Math.PI / 2 + 0.3);
    });
    g2.restore();
  };
  return chStage(g, paint, chLight(CH_MOON, L.el));
}
