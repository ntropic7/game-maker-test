// 도담: 숯불이 옮은 수염 · 붉은 머리띠와 물안경 · 등에 진 화덕 · 가죽 앞치마 · 쇠망치
import { TAU } from '../core/math.js';
import { penPart, penBlob, penLimb, penLine, penOnly, penFill, penShadow } from './pen.js';
import { CH_GOLD, CH_WOOD, chCloth, chCurve, chFade, chFringe, chGlow, chHem, chInk, chPool, chTone, chTuft, chEye, chShut } from './heroBrush.js';
import { chLight, chLook, chStage, chStride } from './heroStage.js';
import { chBoot, chGrip, chKnuckle, chLeg } from './heroGear.js';

const DD_PAL = Object.freeze({
  hair: '#6d3f2e', hairLight: '#c08156', hairShade: '#472518', hairDeep: '#301710', hairInk: '#210f0b',
  skin: { base: '#f7c197', light: '#ffe4c4', shade: '#d98f66', deep: '#b5633f', ink: '#6e3322' },
  shirt: { base: '#4f7aab', light: '#a6ccee', shade: '#2f4b78', ink: '#162544' },
  apron: { base: '#c4653f', light: '#f3a478', shade: '#8a3a22', ink: '#40160d' },
  guard: { base: '#80553a', light: '#c08e64', shade: '#4f3120', ink: '#24130c' },
  iron: { base: '#8896bc', light: '#eaf1ff', shade: '#4b567e', ink: '#1c2244' },
  band: { base: '#e8523f', light: '#ff9f88', shade: '#9c2532', ink: '#541222' },
  cloth: { base: '#474a6e', light: '#7d80ac', shade: '#2a2c48', ink: '#141528' },
  boot: { base: '#8a5534', light: '#cc8e5c', shade: '#56321f', ink: '#2a150d' },
  cuff: { base: '#735090', light: '#a882c4', shade: '#482f60', ink: '#241430' },
  glove: { base: '#dba062', light: '#ffdeaa', shade: '#99632f', ink: '#40200f' },
  iris: { deep: '#6e2e0c', mid: '#c4721c', light: '#ffd684', ring: '#4a1c06', pupil: '#1e0c08' },
});
const ddDim = C => ({ base: C.shade, light: C.base, shade: C.ink, ink: C.ink });
const ddLit = (C, sx, sy, lx = 1, ly = 1.3, line = 1.2) => ({ shade: C.shade, light: C.light, sx, sy, lx, ly, line, ink: C.ink });
const ddFlame = (x, y, w, h) => p => { p.moveTo(x, y - h); p.bezierCurveTo(x + w * 0.2, y - h * 0.72, x + w * 0.62, y - h * 0.5, x + w * 0.5, y - h * 0.2); p.bezierCurveTo(x + w * 0.44, y + h * 0.06, x - w * 0.44, y + h * 0.06, x - w * 0.5, y - h * 0.2); p.bezierCurveTo(x - w * 0.54, y - h * 0.44, x - w * 0.2, y - h * 0.5, x - w * 0.18, y - h * 0.66); p.bezierCurveTo(x - w * 0.06, y - h * 0.6, x + w * 0.02, y - h * 0.8, x, y - h); p.closePath(); };

// 타오르는 불(발밑 = x, y). lean = 기운 쪽
function ddFire(g, x, y, w, h, lean, el) {
  const tongue = k => p => {
    const X = (a, b) => x + a * w * k + lean * b * k;
    const Y = b => y - b * h * k;
    p.moveTo(X(-0.44, 0), Y(0));
    p.bezierCurveTo(X(-0.68, 0.2), Y(0.26), X(-0.42, 0.4), Y(0.42), X(-0.5, 0.7), Y(0.7));
    p.bezierCurveTo(X(-0.3, 0.6), Y(0.62), X(-0.2, 0.5), Y(0.52), X(-0.18, 0.4), Y(0.42));
    p.bezierCurveTo(X(-0.2, 0.6), Y(0.7), X(-0.04, 0.9), Y(0.84), X(0.02, 1), Y(1));
    p.bezierCurveTo(X(0.12, 0.8), Y(0.8), X(0.3, 0.6), Y(0.66), X(0.28, 0.4), Y(0.4));
    p.bezierCurveTo(X(0.38, 0.4), Y(0.46), X(0.44, 0.5), Y(0.52), X(0.44, 0.6), Y(0.62));
    p.bezierCurveTo(X(0.62, 0.4), Y(0.42), X(0.62, 0.2), Y(0.16), X(0.42, 0), Y(0));
    p.quadraticCurveTo(X(0, 0), Y(-0.1), X(-0.44, 0), Y(0));
    p.closePath();
  };
  penPart(g, el ? el.edge : '#f0641e', tongue(1), { line: 1.2, ink: el ? el.edge : '#7a2410', inside: c => { c.fillStyle = el ? el.mid : '#ff9a34'; c.beginPath(); tongue(0.82)(c); c.fill(); c.fillStyle = el ? el.core : '#ffdf7e'; c.beginPath(); tongue(0.56)(c); c.fill(); c.fillStyle = '#fffbe6'; c.beginPath(); tongue(0.3)(c); c.fill(); } });
  chGlow(g, x + lean * 0.4, y - h * 0.4, h * 1.1, el ? el.glow : '#ff9a3a', 0.5);
}

// ───────────── 망치 ─────────────
// 쇠망치 머리(원점 = 가운데, 자루는 아래로). 양 끝 때리는 면이 벌겋게 달았다
export function heroHammerHead(g, s, hot = 0.5, el = null) {
  const I = DD_PAL.iron;
  g.save();
  g.scale(s, s);
  penPart(g, I.base, p => { p.rect(-20, -14.4, 40, 28.8); }, ddLit(I, 0, 8, 1, 3));
  for (const q of [-1, 1]) {
    penPart(g, I.base, p => { p.moveTo(q * 15, -17); p.quadraticCurveTo(q * 20, -18.6, q * 23.6, -18.2); p.quadraticCurveTo(q * 28.4, -15, q * 28.8, 0); p.quadraticCurveTo(q * 28.4, 15, q * 23.6, 18.2); p.quadraticCurveTo(q * 20, 18.6, q * 15, 17); p.closePath(); }, {
      ...ddLit(I, q > 0 ? 2.4 : 0.6, 8, q > 0 ? 1 : 1.8, 3),
      inside: c => { const grad = c.createLinearGradient(q * 17, 0, q * 28.8, 0); grad.addColorStop(0, `${el ? el.glow : '#ff7a26'}00`); grad.addColorStop(0.6, el ? el.mid : '#ff8a2ecc'); grad.addColorStop(1, el ? el.core : '#ffe08a'); c.fillStyle = grad; c.fillRect(-30, -20, 60, 40); },
    });
    chInk(g, I.ink, 1, [[q * 19.4, -17.6], [q * 20.6, 0], [q * 19.4, 17.6]], 0.6, 0.6);
    for (const y of [-11, 11]) penBlob(g, CH_GOLD.base, q * 17.2, y, 1.7, 1.7, 0, { line: 0.9, ink: CH_GOLD.ink, light: CH_GOLD.light, lx: 0.5, ly: 0.5 });
  }
  // 두들겨 쓴 자국
  chInk(g, I.ink, 0.8, [[-13, -9], [-11, -5], [-12, -1]], 0, 0);
  chInk(g, I.light, 0.8, [[11, 3], [12.6, 6], [11.6, 10]], 0, 0);
  // 가운데 놋쇠 띠와 불꽃 문장
  penPart(g, CH_GOLD.base, p => { p.moveTo(-9, -18.8); p.quadraticCurveTo(0, -20.4, 9, -18.8); p.quadraticCurveTo(7, 0, 9, 18.8); p.quadraticCurveTo(0, 20.4, -9, 18.8); p.quadraticCurveTo(-7, 0, -9, -18.8); p.closePath(); }, { ...ddLit(CH_GOLD, 2.2, 3), ink: CH_GOLD.ink });
  penFill(g, el ? el.edge : '#7a2c12', ddFlame(0, 10.4, 11.4, 20));
  penFill(g, el ? el.mid : '#ff8a2e', ddFlame(0, 9.4, 9, 16.4));
  penFill(g, el ? el.core : '#ffe694', ddFlame(0.4, 8.4, 5, 9));
  if (hot > 0) for (const q of [-1, 1]) chGlow(g, q * 28, 0, el ? 24 : 20, el ? el.glow : '#ff8a2e', el ? hot + 0.35 : hot);
  g.restore();
}
// 손에 든 망치(원점 = 쥔 손, 머리는 위). long = 자루 길이
function ddHammer(g, long, s, hot, el = null) {
  const B = DD_PAL.band;
  penPart(g, CH_WOOD.base, p => { p.moveTo(-3.8, 20); p.bezierCurveTo(-3, 0, -3.4, -long * 0.6, -3, -long); p.lineTo(3, -long); p.bezierCurveTo(3.4, -long * 0.6, 3, 0, 3.8, 20); p.closePath(); }, { shade: CH_WOOD.shade, light: CH_WOOD.light, sx: 2, sy: 0, lx: 1.2, ly: 0, line: 1.2, ink: CH_WOOD.ink });
  chInk(g, CH_WOOD.ink, 0.7, [[0.6, -long * 0.34], [0.2, -long * 0.5], [0.8, -long * 0.66]], 0, 0);
  penPart(g, B.base, p => { p.moveTo(-4.2, -12); p.quadraticCurveTo(0, -13.4, 4.2, -12.4); p.lineTo(4.4, 11.6); p.quadraticCurveTo(0, 13, -4.4, 12); p.closePath(); }, { ...ddLit(B, 2, 0, 1.2, 0), ink: B.ink });
  for (const y of [-8, -3, 2, 7]) chInk(g, B.ink, 1, [[-4.3, y + 1.8], [0, y + 0.4], [4.3, y - 1.8]], 0.8, 0.8);
  penBlob(g, CH_GOLD.base, 0, 20, 5, 4.4, 0, ddLit(CH_GOLD, 1.4, 1.6));
  g.save();
  g.translate(0, -long);
  heroHammerHead(g, s, hot, el);
  g.restore();
}
// 판에서 망치를 쥔 자리(발밑 기준, 월드 단위. rosterFx와 소개 그림이 이 점을 축으로 망치를 돌린다)
export const HERO_GRIP = Object.freeze({ x: 3, y: -17.4 });
// 화덕 불빛은 등 쪽(왼쪽)에서, 달군 망치 빛은 오른쪽 위에서
const DD_FORGE = Object.freeze({
  id: 'forge',
  wash: [{ x: 66, y: 20, r: 96, color: '#5a62c8', mode: 'multiply', alpha: 0.24 }, { x: -46, y: -48, r: 70, color: '#ff9a3a', mode: 'soft-light', alpha: 0.6 }, { x: 60, y: -96, r: 66, color: '#ffb860', mode: 'soft-light', alpha: 0.5 }],
  rim: { x: -50, y: -56, r: 66, color: '#ffb25a', dx: -1, dy: -0.2, alpha: 0.75 },
});
// 휘두르는 망치: 자루를 쥔 두 손까지 한 그림(어느 각도로 돌려도 손이 자루에 붙어 있다). 원점 = 두 손 사이
export function heroDrawHammer(g, look = '') {
  const { el } = chLook(look);
  chStage(g, function* (c) {
    ddHammer(c, 66, 1, 0.5, el);
    for (const y of [9, -6]) chGrip(c, 0, y, 7.2, DD_PAL.glove);
  }, DD_FORGE);
}

// ───────────── 화덕 ─────────────
// 등에 진 무쇠 화덕: 벌건 아궁이 · 굴뚝에서 오르는 불티
function ddForge(g, P, K, fire = 1, el = null) {
  const I = P.iron;
  const jog = Math.sin(K.ph * 2) * K.run * 0.8;
  g.save();
  g.translate(-34 - K.run * 2, -50 + jog);
  g.rotate(-0.08 - K.run * 0.05);
  // 굴뚝
  penPart(g, I.base, p => { p.moveTo(-11.2, -52); p.lineTo(-0.8, -52); p.quadraticCurveTo(-0.2, -40, 0.4, -26); p.lineTo(-12.6, -26); p.quadraticCurveTo(-11.8, -40, -11.2, -52); p.closePath(); }, ddLit(I, 3.4, 0, 1.6, 0));
  chInk(g, I.ink, 1, [[-11.8, -38], [-6, -36.8], [-0.4, -38]], 0.8, 0.8);
  penPart(g, I.base, p => { p.roundRect(-14, -57.4, 16, 7.4, 2.4); }, ddLit(I, 3, 2, 1.2, 1.3));
  penFill(g, el ? el.mid : '#ff9a3a', p => { p.ellipse(-6.2, -56.6, 5.4, 1.5, 0, 0, TAU); });
  // 통: 배가 부른 무쇠
  penPart(g, I.base, p => { p.moveTo(-15, -24); p.quadraticCurveTo(-13, -31, -5, -31); p.lineTo(10, -31); p.quadraticCurveTo(15, -30.6, 15.4, -25); p.quadraticCurveTo(17.4, 0, 15.6, 20); p.quadraticCurveTo(15, 25, 10, 25); p.lineTo(-9, 25); p.quadraticCurveTo(-17, 24.6, -18.4, 14); p.quadraticCurveTo(-20.6, -6, -15, -24); p.closePath(); }, {
    ...ddLit(I, 3.6, 4, 1.8, 2.2),
    inside: c => { chTone(c, I.shade, [[8, -34], [10, -10], [8, 14], [-2, 22], [-20, 24], [-20, 32], [24, 32], [24, -34]], 0.6); chInk(c, I.light, 1.6, [[-14.6, -20], [-17.4, -4], [-16.6, 10]], 0, 0); },
  });
  chInk(g, I.ink, 1, [[-17, -20.4], [-2, -22.4], [15, -20.6]], 0.7, 0.7);
  // 아궁이: 안에서 타는 불과 쇠창살
  penPart(g, el ? el.mid : '#ffb02e', p => { p.moveTo(-14.4, 13); p.lineTo(-14.4, -5); p.bezierCurveTo(-14, -19, 4.6, -19, 5, -5); p.lineTo(5, 13); p.closePath(); }, {
    line: 2, ink: I.ink,
    inside: c => { const grad = c.createLinearGradient(0, 14, 0, -16); grad.addColorStop(0, el ? el.core : '#fff6c4'); grad.addColorStop(0.4, el ? el.mid : '#ffbe3c'); grad.addColorStop(1, el ? el.edge : '#e8501c'); c.fillStyle = grad; c.fillRect(-20, -20, 30, 36); c.fillStyle = el ? el.core : '#fff3b8'; for (const [x, h] of [[-10, 13], [-4, 19], [2, 12]]) { c.beginPath(); ddFlame(x, 14, 7, h)(c); c.fill(); } },
  });
  penLine(g, I.ink, 2, p => { for (const x of [-9.6, -4.7, 0.2]) { p.moveTo(x, -14.6); p.lineTo(x, 13); } p.moveTo(-14, 1); p.lineTo(5, 1); });
  chGlow(g, -5, -1, el ? 34 : 30, el ? el.glow : '#ff8a2e', (0.6 + Math.sin(K.ph * 3) * 0.06) * fire);
  for (const [x, y] of [[-13, -26], [11, -26], [-13, 20], [11, 20]]) penBlob(g, CH_GOLD.base, x, y, 1.6, 1.6, 0, { line: 0.9, ink: CH_GOLD.ink, light: CH_GOLD.light, lx: 0.5, ly: 0.5 });
  // 굴뚝 위로 오르는 불티(여덟 장을 돌면 처음으로 이어진다)
  if (fire >= 1) for (const [i, x] of [[0, -9], [1, -3], [2, -6]]) {
    const t = ((K.ph / TAU) + i / 3) % 1;
    const x0 = x - 6.2 - t * (6 + K.run * 16) + Math.sin(t * 7 + i) * 2;
    const y0 = -60 - t * 22 * (1 - K.run * 0.5);
    const q = 2 * (1 - t * 0.55);
    chGlow(g, x0, y0, q * 4, el ? el.glow : '#ff8a2e', 0.7 * (1 - t));
    penOnly(() => { g.save(); g.globalAlpha *= 1 - t * 0.8; g.fillStyle = el ? el.mid : '#ff9a3a'; g.beginPath(); g.ellipse(x0, y0, q * 0.8, q * 1.25, -0.3 - K.run * 0.7, 0, TAU); g.fill(); g.fillStyle = el ? el.core : '#fff0b0'; g.beginPath(); g.ellipse(x0, y0 + q * 0.2, q * 0.4, q * 0.7, -0.3 - K.run * 0.7, 0, TAU); g.fill(); g.restore(); });
  }
  g.restore();
}

// ───────────── 몸 ─────────────
// 몸통: 단단한 어깨와 가죽 앞치마, 다 키우면 돌 가슴판
function ddBody(g, P, K, armor) {
  const w = K.flap * 0.4;
  const r = K.run;
  const T = P.shirt;
  const A = P.apron;
  penPart(g, T.base, p => chCurve(p, [[-18, -70, 1], [-28, -62], [-30, -48], [-25, -28, 1], [24, -28, 1], [29, -48], [27, -62], [19, -70, 1]]), {
    line: 1.2, ink: T.ink, light: T.light, lx: 1.6, ly: 1.4,
    inside: c => { chTone(c, T.shade, [[-34, -46], [-24, -42], [-14, -44], [-14, -26], [-30, -26]]); chTone(c, T.shade, [[16, -72], [20, -56], [16, -44], [18, -26], [34, -26], [34, -72]]); },
  });
  for (const pts of [[[-26, -44], [-21, -46.6], [-15, -46]], [[-26, -36], [-21, -39], [-15.4, -39]], [[26, -42], [22, -45], [18, -45]]]) chInk(g, T.ink, 1, pts, 0.7, 0);
  // 앞치마
  const root = [0, -110];
  const hem = [[23 - r * 2, -14 + w * 0.4], 0.4, [14.4, -14.4 + w * 0.4], 0.4, [5, -7.4 + w * 0.6], 0.4, [-3.4, -11 + w * 0.7], 0.4, [-12, -7.6 + w], 0.4, [-18 - r * 2, -13 + w], 0.4, [-24 - r * 3, -12 + w]];
  penPart(g, A.base, p => {
    p.moveTo(-12.6, -60);
    p.quadraticCurveTo(2, -56.6, 16.6, -60);
    p.bezierCurveTo(16, -48, 18, -38, 23, -34);
    p.quadraticCurveTo(24.6, -24, ...hem[0]);
    chHem(p, root, hem);
    p.quadraticCurveTo(-24.4, -24, -22, -34);
    p.bezierCurveTo(-15, -38, -13.4, -48, -12.6, -60);
    p.closePath();
  }, {
    line: 1.2, ink: A.ink, light: A.light, lx: 1.4, ly: 1.4,
    inside: c => {
      chTone(c, A.shade, [[20, -64], [13, -50], [15, -36], [17, -22], [14, -6], [32, -4], [32, -64]], 0.85);
      chFade(c, 0, -31, 0, -22, [[0, `${A.shade}ff`], [1, `${A.shade}00`]]);
      for (const [x, y] of [[-3.4, -11], [14.4, -14.4], [-18, -13]]) chInk(c, A.shade, 6, [[x + 2, y + 5], [x * 0.92 + 1.4, -21], [x * 0.86, -28]], 1, 0);
      const line = q => { q.moveTo(...hem[0]); chHem(q, root, hem); };
      c.lineJoin = 'round';
      c.strokeStyle = A.shade; c.lineWidth = 5; c.beginPath(); line(c); c.stroke();
      // 불똥에 그을린 자리
      c.fillStyle = 'rgba(58,24,12,0.42)';
      for (const [x, y, q] of [[-13, -20, 2.4], [16, -22, 1.6], [-8.4, -16.6, 1.2]]) { c.beginPath(); c.ellipse(x, y, q, q * 0.8, 0, 0, TAU); c.fill(); }
    },
  });
  penOnly(() => {
    const sew = hem.map(v => (Array.isArray(v) ? [v[0] * 0.95, v[1] - 5] : v));
    g.save(); g.strokeStyle = A.light; g.lineWidth = 0.9; g.setLineDash([2.4, 2.2]);
    g.beginPath(); g.moveTo(...sew[0]); chHem(g, root, sew); g.stroke();
    g.setLineDash([]); g.restore();
  });
  for (const [x, y] of [[-3.4, -11 + w * 0.7], [14.4, -14.4 + w * 0.4], [-18 - r * 2, -13 + w]]) chInk(g, A.ink, 1.1, [[x, y], [x * 0.94, -19], [x * 0.88, -26]], 1, 0);
  // 주머니에 꽂은 집게
  penLimb(g, P.iron.base, 2.4, p => { p.moveTo(10, -20); p.quadraticCurveTo(7.4, -28, 9.2, -33); p.moveTo(14, -20); p.quadraticCurveTo(16.6, -28, 14.8, -33); }, { inner: 1, ink: P.iron.ink, light: P.iron.light });
  penPart(g, P.guard.base, p => { p.moveTo(4.4, -26); p.quadraticCurveTo(12, -24.8, 19.4, -26.4); p.quadraticCurveTo(20.2, -20, 18.6, -15.8); p.quadraticCurveTo(12, -13.8, 5.6, -15.4); p.quadraticCurveTo(3.8, -20, 4.4, -26); p.closePath(); }, { ...ddLit(P.guard, 1.6, 2.2, 0.8, 1.2), ink: A.ink });
  penLine(g, P.guard.light, 0.6, p => { p.moveTo(6, -23.6); p.quadraticCurveTo(12, -22.6, 18.2, -24); });
  if (armor) { // 성벽 가슴판: 돌을 쌓고 놋쇠로 테를 둘렀다
    const S = DD_STONE;
    penPart(g, S.base, p => { p.moveTo(-18.6, -64); p.quadraticCurveTo(1, -58, 21, -64); p.quadraticCurveTo(23, -50, 20.4, -40); p.quadraticCurveTo(1, -33.6, -18.4, -40); p.quadraticCurveTo(-20.6, -50, -18.6, -64); p.closePath(); }, {
      ...ddLit(S, 3, 2.4, 1.2, 1.4),
      inside: c => {
        for (const v of [[[-20, -53], [1, -48.6], [23, -53]], [[-20, -45.6], [1, -40.6], [23, -45.6]]]) chInk(c, S.ink, 1.1, v, 0.7, 0.7);
        for (const [x, y0, y1] of [[-12, -60, -51.4], [15, -60, -51.6], [-16, -51, -44.6], [-7, -50, -42], [11, -50, -42], [19, -51, -44.6], [-12, -43.6, -36], [15, -43.6, -36]]) chInk(c, S.ink, 1, [[x, y0], [x + 0.5, (y0 + y1) / 2], [x, y1]], 0.6, 0.6);
        for (const [x, y] of [[-13.4, -47], [14, -47.4], [-17, -57]]) chInk(c, S.light, 1, [[x, y], [x + 2.4, y + 0.5], [x + 4.4, y + 0.3]], 0, 0);
      },
    });
    penPart(g, CH_GOLD.base, p => { p.moveTo(-19, -41.6); p.quadraticCurveTo(1, -35.4, 21, -41.6); p.lineTo(20.6, -37.6); p.quadraticCurveTo(1, -31.4, -18.6, -37.6); p.closePath(); }, { ...ddLit(CH_GOLD, 1.6, 1, 0.6, 0.8), ink: CH_GOLD.ink });
  }
  // 허리띠
  const L = { base: '#643a24', light: '#ab7248', shade: '#3a1e12', ink: '#200e08' };
  penPart(g, L.base, p => { p.moveTo(-24.8, -37.4); p.quadraticCurveTo(0, -31, 24.4, -37.2); p.quadraticCurveTo(25, -33, 23.8, -29.4); p.quadraticCurveTo(0, -23.4, -24, -29.4); p.quadraticCurveTo(-25.4, -33, -24.8, -37.4); p.closePath(); }, ddLit(L, 0.8, 2.6, 0.6, 1.2));
  penPart(g, CH_GOLD.base, p => { p.roundRect(-6.8, -38.8, 14.4, 12.4, 3); }, ddLit(CH_GOLD, 1.8, 2));
  penPart(g, L.base, ddFlame(0.4, -28.8, 5.6, 8.8), { line: 0.8, ink: CH_GOLD.ink });
}
// 굵은 팔 하나: 어깨 → 팔꿈치 → 손목. 맨살 윗팔에 쇠테 두른 가죽 보호대. hand(x, y, 각도)가 손을 그린다
function ddArm(g, P, s, e, w, dim, hand) {
  const S = dim ? { base: '#e2a077', light: P.skin.base, shade: '#b06d48', ink: P.skin.ink } : P.skin;
  const dir = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  const u = dir(s, e);
  const v = dir(e, w);
  const on = (a, b, n) => (t, k) => [a[0] + (b[0] - a[0]) * t - n[1] * k, a[1] + (b[1] - a[1]) * t + n[0] * k];
  const up = on(s, e, u);
  const lo = on(e, w, v);
  hand(w[0] + v[0] * 4.6, w[1] + v[1] * 4.6, Math.atan2(v[1], v[0]));
  penPart(g, S.base, p => chCurve(p, [up(0, -7.2), up(0.45, -8.2), up(1, -6.4), [...lo(0.24, -6.6), 1], [...lo(0.24, 6.6), 1], up(1.02, 6.6), up(0.5, 7.8), up(0, 7.2)]), ddLit(S, 2, 3, 1.2, 1.4));
  chInk(g, S.shade, 1.2, [up(0.92, -4), up(0.76, 0), up(0.84, 3.6)], 0.6, 0);
  const G = P.guard;
  penPart(g, G.base, p => chCurve(p, [[...lo(-0.06, -7), 1], lo(0.36, -8.8), [...lo(1, -5.8), 1], lo(1.08, 0), [...lo(1, 5.8), 1], lo(0.36, 8.8), [...lo(-0.06, 7), 1], lo(0.02, 0)]), ddLit(G, 2.2, 2.8, 1.2, 1.5));
  for (const [t, k] of [[0.14, 8.4], [0.76, 7]]) penLimb(g, P.iron.base, 2.6, p => { p.moveTo(...lo(t, -k)); p.quadraticCurveTo(...lo(t + 0.12, 0), ...lo(t, k)); }, { inner: 1, ink: P.iron.ink, light: P.iron.light, cap: 'butt' });
}
// 어깨: 걷어붙인 소매, 갑옷이면 성벽 모양 돌 어깨
const DD_STONE = Object.freeze({ base: '#a9b0ca', light: '#eef2ff', shade: '#6f7898', ink: '#2b3050' });
function ddShoulder(g, P, x, y, s, armor, el) {
  if (!armor) {
    const T = P.shirt;
    g.save();
    g.translate(x, y);
    g.scale(s, 1);
    // 걷어 올린 단이 먼저, 그 위로 부푼 소매
    penPart(g, T.light, p => chCurve(p, [[-6.4, 6, 1], [2, 9.6], [13.6, 4.6, 1], [15.4, 9.6, 1], [4.6, 15.4], [-6.6, 12.4, 1]]), { shade: T.base, sx: s * 0.8, sy: 2.2, line: 1.2, ink: T.ink });
    chInk(g, T.ink, 0.8, [[1, 14], [0.6, 11.4], [1.8, 9.6]], 0.8, 0);
    penPart(g, T.base, p => chCurve(p, [[-10, -7], [0, -11.4], [9.6, -7], [14.4, 2], [14, 7, 1], [3, 11.4], [-7, 8.4, 1], [-10, 1]]), { shade: T.shade, light: T.light, sx: s * 2, sy: 3, lx: s * 1.2, ly: 1.6, line: 1.2, ink: T.ink });
    chInk(g, T.ink, 1.1, [[9.6, 8.4], [7.6, 2.4], [2.6, -2]], 0.9, 0);
    chInk(g, T.ink, 0.9, [[2, 10.6], [2, 6], [-0.8, 2.6]], 0.9, 0);
    g.restore();
    return;
  }
  // 어깨 망루: 둥근 돌탑 안에서 불이 탄다
  const S = DD_STONE;
  const rim = (t, h) => [14.4 * Math.sin(t * 1.4) / Math.sin(1.4), 3.6 * Math.cos(t * 1.4) - 6 - h];
  g.save();
  g.translate(x + s * 2.4, y);
  g.scale(s, 1);
  penPart(g, S.shade, p => { p.ellipse(0, -9.6, 13.4, 4, 0, 0, TAU); }, { line: 1.2, ink: S.ink, inside: c => chPool(c, 0, -8, 11, el ? el.mid : '#ff8a2e', 0.9, 0.5) });
  ddFire(g, 1, -6.6, 13, 16.4, 5, el);
  penPart(g, S.base, p => {
    p.moveTo(-15.6, 5);
    p.lineTo(...rim(-1, 0));
    for (let i = 0; i < 4; i++) { const t = -1 + i * 0.553; p.lineTo(...rim(t, 5.4)); p.lineTo(...rim(t + 0.17, 5.4)); p.lineTo(...rim(t + 0.34, 5.4)); p.lineTo(...rim(t + 0.34, 0)); if (i < 3) { p.lineTo(...rim(t + 0.45, 0)); p.lineTo(...rim(t + 0.553, 0)); } }
    p.lineTo(16, 5);
    p.quadraticCurveTo(1, 12.6, -15.6, 5);
    p.closePath();
  }, {
    ...ddLit(S, s * 2.4, 2, s * 1.1, 1.2),
    inside: c => {
      chTone(c, S.shade, s > 0 ? [[9, -14], [11, -4], [9, 10], [20, 10], [20, -14]] : [[-9, -14], [-11, -4], [-9, 10], [-20, 10], [-20, -14]], 0.8);
      chInk(c, S.ink, 1.1, [[-16, 0.4], [-7, 3.2], [2, 3.8], [16, 0.4]], 0.7, 0.7);
      for (const [q, y0, y1] of [[-9.6, -4.4, 2.2], [1.4, -2.4, 3.6], [11, -4.6, 1.8], [-4.4, 3.4, 9], [7, 3, 8.6]]) chInk(c, S.ink, 1, [[q, y0], [q + 0.4, (y0 + y1) / 2], [q, y1]], 0.6, 0.6);
      chInk(c, S.light, 1, [[-6.6, 0], [-4.4, 0.9], [-1.6, 1.2]], 0, 0);
    },
  });
  penPart(g, CH_GOLD.base, p => { p.moveTo(-16.4, 4); p.quadraticCurveTo(1, 11.4, 16.8, 4); p.lineTo(16.6, 8); p.quadraticCurveTo(1, 15.4, -16.2, 8); p.closePath(); }, { ...ddLit(CH_GOLD, s * 1.4, 1.2, s * 0.6, 0.8), ink: CH_GOLD.ink });
  for (const [q, v] of [[-9.6, 9], [1, 11.2], [11, 8.8]]) penBlob(g, CH_GOLD.light, q, v, 1.1, 1.1, 0, { line: 0.8, ink: CH_GOLD.ink });
  g.restore();
}

// ───────────── 머리 ─────────────
// 수염: 한 덩어리가 턱에서 다섯 갈래로 흘러내린다. 끝은 숯불처럼 달았다
function ddBeard(g, P, b) {
  const tips = [[-20.4, 33 + b * 0.8], [-10.4, 43 + b], [3.4, 51 + b * 1.1], [16, 42 + b], [25, 30 + b * 0.8]];
  const dips = [[-15, 25 + b * 0.6], [-4.6, 35 + b * 0.8], [10.6, 34.6 + b * 0.8], [20.4, 24 + b * 0.6]];
  penPart(g, P.hair, p => {
    chCurve(p, [[-15.8, 3], [-16.6, -5], [-16.8, -15, 1], [-23, -15, 1], [-24, -5], [-25.6, 4], [-26.8, 14], [-25.4, 24 + b * 0.4], tips[0]], false);
    chFringe(p, [tips[0], 0.5, dips[0]]);
    chFringe(p, [dips[0], 0.6, tips[1], 0.46, dips[1], 0.6, tips[2], 0.6, dips[2], 0.46, tips[3], 0.6, dips[3], 0.5, tips[4]]);
    chCurve(p, [tips[4], [28.4, 20 + b * 0.4], [28.8, 8], [27.4, -4], [26.4, -14, 1], [23.2, -14, 1], [23.2, -2], [20.4, 6], [9, 10], [-8, 9.4], [-15.8, 3]], false, false);
    p.closePath();
  }, {
    line: 1.3, ink: P.hairInk, light: P.hairLight, lx: 1, ly: 0.8,
    inside: c => {
      chFade(c, 0, 8, 0, 30, [[0, P.hairShade], [0.4, P.hair], [1, P.hair]]);
      // 갈래마다 오른쪽이 어둡다
      for (const [[x, y], q] of [[dips[0], 4.6], [dips[1], 5.6], [dips[2], 6], [dips[3], 4.6]]) chInk(c, P.hairShade, q, [[x - 1.6, y + 9], [x * 0.94 - 1.4, y - 6], [x * 0.7 + 1, 14]], 1, 0);
      chTone(c, P.hairShade, [[30, -8], [24, 6], [25, 18], [23, 34], [34, 30], [34, -8]], 0.9);
      const grad = c.createLinearGradient(0, 22 + b, 0, 50 + b);
      grad.addColorStop(0, '#ff6a1e00'); grad.addColorStop(0.42, '#ff6a1eb8'); grad.addColorStop(0.74, '#ff9a34'); grad.addColorStop(1, '#ffe694');
      c.fillStyle = grad;
      c.fillRect(-36, 16, 72, 44);
    },
  });
  chGlow(g, 3, 42 + b, 20, '#ff8a2e', 0.5);
  // 결: 입가와 볼에서 갈래 사이로 모인다
  for (const [[x, y], x0, y0] of [[dips[0], -12, 9], [dips[1], -3, 16], [dips[2], 9, 16], [dips[3], 18.6, 9]]) chInk(g, P.hairInk, 1.3, [[x, y], [x * 0.96 + (x0 - x) * 0.2, (y + y0) / 2], [x0, y0]], 1, 0);
  for (const pts of [[[-21, 2], [-22.6, 12], [-21, 24]], [[-9, 15], [-11.4, 24], [-10.6, 34]], [[1.6, 19], [0.4, 30], [2.6, 41]], [[6, 20], [7, 30], [5.4, 40]], [[14, 15], [17, 24], [16.4, 33]], [[24.6, 2], [25.6, 12], [24.8, 22]]]) chInk(g, P.hairShade, 1.1, pts.map(([x, y]) => [x, y + b * 0.6]), 0, 0);
  for (const pts of [[[-23.6, 6], [-24, 14], [-22.4, 22]], [[-13.4, 13], [-16, 21], [-15.8, 28]], [[-7, 20], [-8.6, 28], [-7.6, 36]], [[-1.4, 24], [-2, 32], [0.6, 40]], [[12.4, 20], [13.4, 28], [14, 36]]]) chInk(g, P.hairLight, 1.5, pts.map(([x, y]) => [x, y + b * 0.6]), 0, 0);
  // 가운데 갈래를 묶은 놋쇠 고리
  penPart(g, CH_GOLD.base, p => { p.moveTo(-4.6, 34 + b); p.quadraticCurveTo(3.4, 37.4 + b, 11, 33.8 + b); p.quadraticCurveTo(11.8, 37 + b, 10, 39.4 + b); p.quadraticCurveTo(3.4, 42.6 + b, -3.4, 39.6 + b); p.quadraticCurveTo(-5.2, 37 + b, -4.6, 34 + b); p.closePath(); }, ddLit(CH_GOLD, 1.8, 1.4, 0.8, 0.9));
}
function ddMustache(g, P) {
  const side = pts => penPart(g, P.hair, p => chCurve(p, pts), { shade: P.hairShade, light: P.hairLight, sx: 0.8, sy: 2.6, lx: 0.7, ly: 1.2, line: 1.2, ink: P.hairInk });
  side([[9.4, 8.4, 1], [4, 7.4], [-3, 9], [-9.6, 11], [-14, 9], [-15.8, 4, 1], [-18, 9.4], [-14.4, 15.6], [-6, 17.6], [2.6, 16.2], [9, 13, 1]]);
  side([[9.4, 8.4, 1], [13.6, 7.6], [18.6, 9], [23, 9.6], [26.4, 7], [27.6, 3, 1], [29.6, 8.4], [26.4, 14], [20, 16], [13.6, 15.4], [9, 13, 1]]);
  for (const pts of [[[7.6, 10], [0, 11.4], [-8, 14]], [[5.6, 13], [-2, 14.6], [-8.6, 15.6]], [[11.4, 10], [16.6, 11.2], [22.4, 12.4]]]) chInk(g, P.hairInk, 0.9, pts, 0, 0);
  for (const pts of [[[2.4, 9], [-3.4, 10.6], [-9, 12.4]], [[14, 9.2], [18.4, 10.4], [22.4, 11]]]) chInk(g, P.hairLight, 1.1, pts, 0, 0);
}
function ddBrow(g, P, pts, hairs) {
  penPart(g, P.hair, p => chCurve(p, pts), { shade: P.hairShade, light: P.hairLight, sx: 0.4, sy: 1.6, lx: 0.4, ly: 0.8, line: 1.1, ink: P.hairInk });
  for (const h of hairs) chInk(g, P.hairInk, 0.8, h, 0, 0);
}
function ddHead(g, P, K, o) {
  const { blink = false, mood = 'calm', run = 0 } = o;
  const b = K.late * 0.3;
  const B = P.band;
  const S = P.skin;
  // 머리띠 꼬리
  chCloth(g, ddDim(B), [[-20, -10], [-27, -8 + b * 0.4], [-31 - run * 6, -2 - run * 5 + b], [-37 - run * 12, 2 - run * 10 + b * 2]], t => 2.6 + t * 2, { cut: 0.16, folds: [[0.1, 0.8, 0.1, 0.9]] });
  chCloth(g, B, [[-20, -13], [-28, -15 + b * 0.4], [-34 - run * 6, -10 - run * 4 + b], [-42 - run * 12, -9 - run * 7 + b * 2]], t => 2.8 + t * 2.4, { cut: 0.16, folds: [[0.1, 0.8, 0.05, 0.9]] });
  // 상투: 붉은 끈으로 묶은 위로 부스스하게 뻗친다
  for (const [spine, half, q] of [
    [[[-6, -26], [-17, -31], [-24, -33], [-33, -32]], 5.4, { dim: true }], [[[0, -26], [3, -36], [2, -42], [5, -49]], 5, { dim: true, side: 1 }],
    [[[-6, -26], [-15, -34], [-21, -39], [-29, -44]], 6, { gleam: 0.56 }], [[[-3, -26], [-7, -38], [-8, -45], [-13, -54]], 6.4, { gleam: 0.54, side: 1 }],
  ]) chTuft(g, P, spine.map(([x, y], i) => [x + b * i * 0.3 - run * i * 1.4, y + run * i]), half, { ink: 1.3, flow: 1, ...q });
  penPart(g, B.base, p => chCurve(p, [[-13.4, -30.6], [-5, -32.6], [3.4, -31.4], [4.2, -26.6], [-5, -26], [-13.6, -25.6]]), { ...ddLit(B, 1, 2, 0.8, 1.2) });
  // 머리통: 결이 묶은 자리로 모인다
  penPart(g, P.hair, p => chCurve(p, [[-22, 12], [-26, 0], [-25.4, -12], [-18, -23], [-4, -28.4], [10, -28], [21, -22], [26.6, -12], [26.4, 4], [10, 12]]), { shade: P.hairShade, sx: 3, sy: 2, line: 1.3, ink: P.hairInk, inside: c => chPool(c, -10, -22, 16, P.hairLight, 0.5, 0.6) });
  for (const pts of [[[-22, -14], [-15, -22], [-6, -27]], [[-12, -16], [-8, -23], [-4, -27.4]], [[2, -17], [0, -23], [-1.4, -27.4]], [[14, -18], [8, -24], [1.4, -27.6]]]) chInk(g, P.hairInk, 1, pts, 0, 0.4);
  for (const pts of [[[-17, -17], [-12, -22.4], [-6.6, -26]], [[8, -19], [4, -24], [0.6, -26.6]]]) chInk(g, P.hairLight, 1.6, pts, 0, 0);
  // 얼굴
  penPart(g, S.base, p => chCurve(p, [[-17, -10], [-17.4, 4], [-12, 15], [2, 20], [16, 17], [23, 8], [23.8, -2], [22, -12], [12, -20], [-8, -20]]), {
    line: 1.2, ink: S.ink,
    inside: c => {
      chFade(c, 0, -10, 0, 14, [[0, S.light], [1, S.base]]);
      chTone(c, S.shade, [[-24, -26], [30, -26], [27, -9], [14, -12.4], [0, -12], [-18, -6]], 0.85); // 머리띠 그늘
      chPool(c, -9.4, 7, 6.6, '#e8704e', 0.5, 0.7);
      chPool(c, 21, 6.6, 4.6, '#e8704e', 0.46, 0.8);
    },
  });
  // 눈: 속눈썹 없이 짧고 단단하다. 눈가에 주름이 두 줄
  const E = { iris: P.iris, sharp: 0.7, flick: 0, heavy: 0.5, lash: P.hairInk, lower: S.deep, tilt: 0.05, wide: 0.84 };
  if (blink) { chShut(g, -3.2, 0.6, 4.8, -1, { lash: P.hairInk }); chShut(g, 15.4, 0.4, 3.9, 1, { lash: P.hairInk }); }
  else { chEye(g, -3.2, -0.6, 4.7, 4.7, -1, { ...E, gaze: 0.14 }); chEye(g, 15.4, -0.8, 3.9, 4.5, 1, { ...E, gaze: 0.02 }); }
  chInk(g, S.deep, 0.9, [[-9.4, 1], [-11.6, 0.2], [-13.4, -1.4]], 0.3, 0);
  chInk(g, S.deep, 0.8, [[-9.2, 2.8], [-11.4, 3], [-13.4, 2.4]], 0.3, 0);
  ddBeard(g, P, b);
  // 귀와 귀고리: 구레나룻 옆으로 솟는다
  penPart(g, S.base, p => chCurve(p, [[-19.4, -3], [-22.4, -7.4], [-27.4, -7], [-29.4, -1.6], [-27.4, 4.4], [-24, 9.4], [-20.6, 8.4], [-20, 3]]), { shade: S.shade, light: S.light, sx: 1, sy: 2.2, lx: 0.8, ly: 1, line: 1.2, ink: S.ink });
  chInk(g, S.deep, 1.2, [[-21.6, -4], [-25.4, -4.4], [-26.6, -0.6], [-24.6, 3.4]], 0.2, 0.2);
  chInk(g, S.deep, 0.9, [[-21, 0.4], [-23.4, 0], [-23, 3.4]], 0.4, 0);
  penLimb(g, CH_GOLD.base, 1.1, p => { p.arc(-23.6, 11.8, 3.3, -1.1, TAU - 2); }, { inner: 0.8, ink: CH_GOLD.ink, light: CH_GOLD.light });
  // 입: 콧수염 밑으로 드러난 이
  if (mood !== 'sad') penPart(g, '#6e1f2a', p => { p.moveTo(1.6, 15); p.quadraticCurveTo(9.6, 16.6, 17.6, 14.4); p.quadraticCurveTo(16.4, 22, 9.4, 22); p.quadraticCurveTo(2.6, 21.6, 1.6, 15); p.closePath(); }, { line: 1, ink: P.hairInk, inside: c => { c.fillStyle = '#fffaf0'; c.beginPath(); c.moveTo(0, 13); c.lineTo(20, 13); c.lineTo(17, 17.4); c.quadraticCurveTo(9.6, 19.8, 2.4, 18); c.closePath(); c.fill(); } });
  ddMustache(g, P);
  // 코: 콧등은 얼굴에 녹아들고 콧방울 아래만 선이 돈다
  penOnly(() => { g.save(); g.beginPath(); g.ellipse(9.2, 5, 5.6, 4.7, 0, 0, TAU); g.fillStyle = S.base; g.fill(); g.clip(); chPool(g, 7.6, 3, 6, S.light, 0.9); chPool(g, 11, 8, 6.4, '#e06a48', 0.75); g.restore(); });
  chInk(g, S.ink, 1.3, [[4.6, 2.2], [3.5, 5.6], [6, 9], [9.4, 9.9], [12.8, 8.8], [14.9, 5.4], [13.8, 2.2]], 0, 0);
  penFill(g, '#ffffff', p => { p.ellipse(7.2, 2.8, 1.5, 0.95, -0.5, 0, TAU); });
  // 눈썹: 덥수룩하게 바깥으로 뻗친다
  if (mood === 'sad') {
    ddBrow(g, P, [[3.6, -9.6], [0.4, -12.2], [-6, -10.4], [-12.6, -5.6, 1], [-6.6, -5.6], [0, -7]], [[[1.4, -9.6], [-4, -9], [-9, -6.8]]]);
    ddBrow(g, P, [[11, -9.8], [14, -12.2], [19, -10.4], [24.4, -5.8, 1], [19.4, -5.8], [14, -7.2]], [[[13, -9.8], [17, -9.2], [21, -7]]]);
  } else {
    ddBrow(g, P, [[4.6, -4.2], [4.6, -7.8], [0.4, -10.6], [-6, -12], [-15.6, -9.6, 1], [-9.8, -8.5, 1], [-12.8, -6.4, 1], [-5.6, -6.8], [0, -4.4]], [[[2.8, -6.6], [-2.6, -8.7], [-9, -9.8]], [[1, -5.4], [-3.4, -7], [-7.4, -7.6]]]);
    ddBrow(g, P, [[10.8, -4.6], [11, -8.1], [14.6, -10.9], [19.4, -12], [25.6, -9.8, 1], [21.2, -8.5, 1], [23.4, -6.6, 1], [18.2, -6.9], [13.8, -4.8]], [[[12.6, -6.9], [16.4, -8.9], [21, -9.8]], [[14, -5.6], [17, -7], [19.8, -7.5]]]);
  }
  // 머리띠와 물안경
  penPart(g, B.base, p => { p.moveTo(-25.6, -8); p.quadraticCurveTo(-26, -14, -23.6, -18.6); p.quadraticCurveTo(2, -29, 26, -18.2); p.quadraticCurveTo(28, -13.4, 26.6, -8.6); p.quadraticCurveTo(2, -18.6, -25.6, -8); p.closePath(); }, ddLit(B, 0.6, 2.8, 0.6, 1.4));
  chInk(g, B.ink, 0.9, [[-24, -11.6], [-19, -14.6], [-15, -16]], 0.6, 0);
  for (const [x, y, q] of [[-6, -19.6, 8.2], [12.8, -20.2, 7.6]]) {
    penBlob(g, CH_GOLD.base, x, y, q, q * 0.93, 0, ddLit(CH_GOLD, 1.6, 1.8, 1, 1.1));
    penBlob(g, '#2f7fa8', x, y, q * 0.68, q * 0.62, 0, { line: 1.2, ink: CH_GOLD.ink, inside: c => { chFade(c, x - q * 0.5, y - q * 0.6, x + q * 0.4, y + q * 0.6, [[0, '#14466e'], [0.55, '#2a7aa6'], [1, '#79d4ee']]); chTone(c, '#d8f6ff', [[x - q * 0.5, y - q * 0.1], [x - q * 0.3, y - q * 0.44], [x + q * 0.1, y - q * 0.5], [x - q * 0.16, y - q * 0.24]], 0.95); } });
  }
  penPart(g, CH_GOLD.shade, p => { p.moveTo(1.8, -21.8); p.quadraticCurveTo(3.6, -23.4, 5.6, -21.8); p.lineTo(5.6, -18.6); p.quadraticCurveTo(3.6, -19.8, 1.8, -18.6); p.closePath(); }, { line: 1, ink: CH_GOLD.ink });
}

// 쓰러짐: 망치를 거꾸로 짚고 버틴다. 화덕 불도 사그라든다
function ddDown(g, f) {
  const P = DD_PAL;
  const K = chStride(f, false, 0, 0, 0);
  penShadow(g, 23, 5.4, 0.44);
  return chStage(g, function* (g2) {
    g2.save(); g2.translate(0, 25); ddForge(g2, P, K, 0.35 + (Math.floor(f) % 2) * 0.15); g2.restore();
    yield;
    for (const [x, C] of [[14, ddDim(P.boot)], [-9, P.boot]]) { g2.save(); g2.translate(x, -13.4); chBoot(g2, C, 1.1, { steel: true, cuff: P.cuff }); g2.restore(); }
    g2.save(); g2.translate(41, -62); g2.rotate(Math.PI + 0.05); ddHammer(g2, 46, 0.86, 0.15); g2.restore();
    ddArm(g2, P, [21, -46], [31, -36], [36, -50], true, (x, y) => chGrip(g2, 41, -58, 7, P.glove, 0.05));
    ddShoulder(g2, P, 21, -46, 1, false);
    g2.save(); g2.translate(0, 13); ddBody(g2, P, K, false); g2.restore();
    yield;
    g2.save();
    g2.translate(9, -67);
    g2.rotate(0.22);
    g2.scale(0.95, 0.95);
    ddHead(g2, P, K, { mood: 'sad', blink: true });
    g2.restore();
    yield;
    ddArm(g2, P, [-23, -44], [-27, -26], [-8, -20], false, (x, y) => chKnuckle(g2, x, y, 7.2, P.glove, 0.2));
    ddShoulder(g2, P, -24, -46, -1, false);
  }, DD_FORGE);
}
export function heroDrawDodam(g, f, moving, pose, swinging, look = '') {
  if (pose === 'crouch' || pose === 'down') return ddDown(g, f);
  const P = DD_PAL;
  const armor = look.includes('A');
  const { el } = chLook(look);
  const K = chStride(f, moving, 13, 8, 4.4);
  const r = K.run;
  if (pose !== 'bust') penShadow(g, 18, 5, 0.44);
  const lift = g2 => { g2.save(); g2.rotate(r * 0.09); g2.translate(0, -K.bob - 1); };
  const near = { cloth: P.cloth, boot: P.boot, cuff: P.cuff };
  const back = { cloth: ddDim(P.cloth), boot: ddDim(P.boot), cuff: ddDim(P.cuff) };
  const paint = function* (g2) {
    lift(g2);
    ddForge(g2, P, K, 1, el);
    g2.restore();
    yield;
    if (pose !== 'bust') {
      const [a, b] = moving ? [K.foot(Math.PI), K.foot(0)] : [{ dx: 1.6, up: 1.4, turn: -0.03 }, { dx: -0.6, up: 0, turn: 0 }];
      const o = { wide: 16.4, len: 11, boot: 1.12, ankle: 14, steel: true };
      chLeg(g2, 5 + r * 2, -30 - K.bob, a, back, { ...o, wide: 14.4, x: 11.4 });
      chLeg(g2, -9 + r * 2, -30 - K.bob, b, near, { ...o, x: -10 });
    }
    yield;
    lift(g2);
    const s = Math.sin(K.ph + Math.PI) * r;
    if (swinging) {
      // 두 손을 배 앞에 모은다. 망치와 쥔 손은 rosterFx가 HERO_GRIP에서 돌려 그린다
      ddArm(g2, P, [20, -60], [29, -50], [15, -45], true, (x, y, a) => chKnuckle(g2, x, y, 7, P.glove, a - Math.PI, -1));
    } else if (pose !== 'bust') {
      const hy = -44 + Math.sin(K.ph) * (r ? 1.8 : 0.7);
      const lean = 0.34 + r * 0.12 + Math.sin(K.ph) * (moving ? 0.04 : 0.012);
      g2.save(); g2.translate(35, hy); g2.rotate(lean); ddHammer(g2, 50, 0.9, 0.5, el); g2.restore();
      ddArm(g2, P, [20, -60], [24.6, -47], [30, hy + 2], true, () => chGrip(g2, 35, hy, 7.2, P.glove, lean));
    }
    ddShoulder(g2, P, 21, -61, 1, armor, el);
    yield;
    ddBody(g2, P, K, armor);
    yield;
    g2.save();
    g2.translate(4 + r * 2, -86);
    g2.rotate(r * -0.04 + Math.sin(K.ph) * 0.016);
    g2.scale(0.95, 0.95);
    ddHead(g2, P, K, { blink: !moving && Math.abs(f - 5) < 0.01, run: r });
    g2.restore();
    yield;
    if (pose !== 'bust') {
      if (swinging) ddArm(g2, P, [-23, -58], [-27, -45], [-1, -43], false, (x, y, a) => chKnuckle(g2, x, y, 7.2, P.glove, a));
      else ddArm(g2, P, [-25, -58], [r ? -36 - s * 4 : -38, r ? -43 : -44], [r ? -23 + s * 15 : -23, r ? -33 - Math.max(0, s) * 8 : -32], false, (x, y, a) => chKnuckle(g2, x, y, 7.2, P.glove, r ? 0.5 * s : a - 0.1));
    }
    ddShoulder(g2, P, -24, -60, -1, armor, el);
    g2.restore();
  };
  return chStage(g, paint, chLight(DD_FORGE, el));
}
