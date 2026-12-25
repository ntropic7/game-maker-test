// 피오: 바람에 넘긴 밤색 머리 · 어깨를 두른 청록 망토 · 주황 목도리 · 처마 달린 등불 지팡이
import { TAU, lerp } from '../core/math.js';
import { penPart, penBlob, penLimb, penLine, penOnly, penFill, penShadow } from './pen.js';
import { CH_GOLD, CH_LEATHER, CH_SKIN, CH_WOOD, chCloth, chContour, chCurve, chFlow, chFringe, chHem, chInk, chTone, chFade, chPool, chTuft, chEye, chShut } from './heroBrush.js';
import { CH_LIGHT, CH_STAFF, CH_WAIST, chLight, chLook, chStage, chStride } from './heroStage.js';
import { CH_GUARD, chBuckle, chGrip, chKnuckle, chLamp, chLeg, chRope, chSleeve, chSpread, chStar, chStarPath, chBoot } from './heroGear.js';

const HP_PAL = Object.freeze({
  hair: '#bd682f', hairLight: '#f5ae60', hairShade: '#91481f', hairDeep: '#66300f', hairInk: '#3e190c',
  iris: { deep: '#0d4a50', mid: '#1fa58e', light: '#8df2d4', ring: '#083438' },
  cape: { base: '#33c39b', light: '#a4f3d4', shade: '#1a8a7c', deep: '#0f5f60', ink: '#0a3f45' },
  trim: { base: '#fff0c8', shade: '#dcb06c', ink: '#8a6030' },
  scarf: { base: '#ff9836', light: '#ffd08a', shade: '#db641f', ink: '#7c2f10' },
  shirt: { base: '#fff1d8', light: '#ffffff', shade: '#e3bd92', ink: '#7e573a' },
  cloth: { base: '#44688a', light: '#7ea6c6', shade: '#2a4464', ink: '#16253f' },
  boot: { base: '#a56137', light: '#e0a06a', shade: '#6c3a20', ink: '#341a10' },
  cuff: { base: '#fff1d8', light: '#ffffff', shade: '#e0b88c', ink: '#7e573a' },
});
// 은하수를 다 키우면 망토가 밤하늘이 된다
const HP_STAR = Object.freeze({ ...HP_PAL, cape: { base: '#4a5fd8', light: '#b8c8ff', shade: '#2c3a9c', deep: '#1a2468', ink: '#0e1546' }, trim: { base: '#e8eeff', shade: '#93a6e4', ink: '#3c4a8c' } });
const hpDim = C => ({ base: C.shade, light: C.base, shade: C.ink, ink: C.ink });

// ───────────── 망토 ─────────────
// 등 뒤로 날리는 망토: 어깨에서 세 갈래 주름이 퍼지고, 갈래마다 끝이 겹친다
function hpCape(g, P, K, starry) {
  const r = K.run;
  const a = K.flap;
  const b = K.late;
  const C = P.cape;
  const root = [-10, -70];
  const tip1 = [-69 - r * 22, -26 - r * 26 + b * 1.3];
  const dip1 = [-51 - r * 16, -21 - r * 16 + b];
  const tip2 = [-55 - r * 18, -4 - r * 18 + b * 1.6];
  const dip2 = [-37 - r * 9, -10 - r * 7 + b];
  const tip3 = [-31 - r * 7, 2 - r * 5 + b];
  const hem = [tip3, 0.5, dip2, 0.36, tip2, 0.52, dip1, 0.36, tip1];
  const body = p => {
    p.moveTo(6, -34);
    p.bezierCurveTo(0, -20, -12, -6, ...tip3);
    chHem(p, root, hem);
    p.bezierCurveTo(tip1[0] + 13, tip1[1] - 2, -50 - r * 14, -46 - r * 12 + a * 0.5, -39 - r * 8, -57 - r * 6 + a * 0.3);
    p.bezierCurveTo(-31 - r * 5, -64 - r * 3, -25, -70, -14, -70);
    p.lineTo(6, -70);
    p.closePath();
  };
  penPart(g, C.base, body, {
    line: 1.3, ink: C.ink,
    inside: c => {
      // 겉은 밝고 몸 쪽은 깊다
      chFade(c, -58, -44, -8, -26, [[0, C.base], [0.4, C.base], [0.78, C.shade], [1, C.deep]]);
      // 겹친 갈래 아래로 그늘이 진다
      for (const [dip, up, q] of [[dip1, [-26, -56], 15], [dip2, [-18, -48], 14]]) chInk(c, C.shade, q, [[dip[0] + 3, dip[1] + 6], [lerp(dip[0], up[0], 0.4) + 3, lerp(dip[1], up[1], 0.4) + 3], [up[0] + 2, up[1]]], 1, 0);
      chTone(c, C.deep, [[-8, -52], [-20, -36], [-26, -16], [-24, -2], [-8, 4], [12, -20]], 0.55);
      // 바람을 받는 어깨 쪽 빛
      chInk(c, C.light, 4.6, [[-20, -68], [-36 - r * 7, -56 - r * 5 + a * 0.3], [-46 - r * 13, -44 - r * 12 + a * 0.5], [tip1[0] + 8, tip1[1] - 5]], 0, 0);
      chInk(c, C.light, 1.5, [[-30 - r * 3, -50 - r * 3], [-41 - r * 10, -38 - r * 10 + a * 0.4], [-52 - r * 16, -27 - r * 18 + b]], 0, 0);
      if (starry) for (const [x, y, q] of [[-27, -54, 1.6], [-39 - r * 10, -42 - r * 10, 2.1], [-22, -38, 1.4], [-49 - r * 16, -33 - r * 18, 1.6], [-32 - r * 6, -24 - r * 5, 1.9], [-42 - r * 12, -20 - r * 14, 1.3]]) { c.fillStyle = q > 1.7 ? '#ffe08a' : '#ffffff'; c.beginPath(); chStarPath(x, y, q * 1.7, -Math.PI / 2, 0.4)(c); c.fill(); }
      // 단: 크림색 띠와 그 위로 한 줄
      const edge = width => { c.lineWidth = width; c.beginPath(); c.moveTo(-6, -14); c.lineTo(...tip3); chHem(c, root, hem); c.stroke(); };
      c.lineJoin = 'round';
      c.strokeStyle = C.deep; edge(19);
      c.strokeStyle = C.base; edge(16.4);
      c.strokeStyle = P.trim.shade; edge(12.4);
      c.strokeStyle = P.trim.base; edge(10);
    },
  });
  chInk(g, C.ink, 1.5, [dip1, [-41 - r * 11, -40 - r * 10 + b * 0.5], [-20, -58]], 1, 0);
  chInk(g, C.ink, 1.4, [dip2, [-31 - r * 6, -29 - r * 5 + b * 0.5], [-15, -49]], 1, 0);
  chInk(g, C.ink, 1, [[-53 - r * 16, -34 - r * 20 + b], [-43 - r * 10, -46 - r * 10 + a * 0.4], [-29, -60]], 0, 0);
}
// 목도리 끝자락 두 가닥: 뒤엣것은 그늘에 잠긴다
function hpScarfTail(g, S, K) {
  const r = K.run;
  const w = K.flap;
  const v = K.late;
  chCloth(g, hpDim(S), [[-10, -62], [-26 - r * 7, -60 - r * 5 + w * 0.6], [-40 - r * 12, -50 - r * 12 + v], [-55 - r * 17, -52 - r * 15 + v * 1.7]], t => 4 + t * 3, { cut: 0.12, folds: [[0.1, 0.7, 0.2, 1]] });
  chCloth(g, S, [[-10, -67], [-27 - r * 8, -72 - r * 5 + v * 0.7], [-43 - r * 14, -62 - r * 13 + w * 1.2], [-62 - r * 19, -66 - r * 15 + v * 1.9]], t => 4.6 + t * 3.8, { cut: 0.13, folds: [[0.06, 0.52, -0.1, 1.1], [0.42, 0.94, 0.3, 1]] });
}

// ───────────── 몸 ─────────────
function hpTunic(g, P, K) {
  const r = K.run;
  const w = K.flap * 0.36;
  const T = P.shirt;
  penPart(g, T.base, p => chCurve(p, [[-14, -64, 1], [-16.8, -50], [-14.8, -35, 1], [14.8, -35, 1], [16.8, -50], [14, -64, 1]]), { line: 1.2, ink: T.ink, shade: T.shade, sx: 4, sy: 0, inside: c => chTone(c, T.shade, [[-20, -56], [-4, -46], [8, -44], [20, -52], [20, -70], [-20, -70]]) });
  for (const [a, b, d] of [[[-9, -38], [-8.4, -43], [-10, -48]], [[-2.4, -37], [-3, -41], [-1.6, -45]], [[10.4, -38], [11.4, -42], [10.4, -46]]]) chInk(g, T.ink, 0.9, [a, b, d], 0.8, 0);
  // 허리띠 아래로 퍼지는 자락. 띠에 눌린 데서 주름이 시작한다
  const hem = [[17.8 - r * 2, -23.4 + w * 0.4], 0.5, [10.4, -26.4], 0.5, [4.4, -20.4 + w * 0.4], 0.5, [-2.6, -24.8], 0.55, [-9.4, -19.4 + w * 0.7], 0.5, [-15, -24.6], 0.4, [-20.8 - r * 3, -23 + w]];
  const root = [0, -74];
  penPart(g, T.base, p => {
    p.moveTo(-15.2, -38);
    p.lineTo(15.2, -38);
    p.quadraticCurveTo(16.2, -30, ...hem[0]);
    chHem(p, root, hem);
    p.quadraticCurveTo(-16.8, -30, -15.2, -38);
    p.closePath();
  }, {
    line: 1.2, ink: T.ink, light: T.light, lx: 1, ly: 0.6,
    inside: c => {
      chFade(c, 0, -34, 0, -24, [[0, T.shade], [1, T.base]]); // 띠가 드리운 그늘
      for (const [x, y, q] of [[-15, -24.6, 5], [-2.6, -24.8, 6], [10.4, -26.4, 5.4]]) chInk(c, T.shade, q, [[x + 1.6, y + 3.4], [x * 0.94 + 1, -30], [x * 0.86, -36]], 1, 0);
      const edge = width => { c.lineWidth = width; c.beginPath(); c.moveTo(...hem[0]); chHem(c, root, hem); c.stroke(); };
      c.lineJoin = 'round';
      c.strokeStyle = P.cape.shade; edge(7);
      c.strokeStyle = P.cape.base; edge(5.4);
    },
  });
  for (const [x, y] of [[-15, -24.6], [-2.6, -24.8], [10.4, -26.4]]) chInk(g, T.ink, 1.1, [[x, y], [x * 0.95, -29], [x * 0.88, -34]], 1, 0);
}
function hpBelt(g, K) {
  const L = CH_LEATHER;
  penPart(g, L.base, p => { p.moveTo(-16, -39.4); p.quadraticCurveTo(0, -34.4, 16, -38.4); p.quadraticCurveTo(16.8, -35, 16.2, -31.8); p.quadraticCurveTo(0, -27.8, -16.2, -32.6); p.quadraticCurveTo(-16.8, -36, -16, -39.4); p.closePath(); }, { line: 1.2, ink: L.ink, shade: L.shade, light: L.light, sx: 0.6, sy: 2.2, lx: 0.4, ly: 1 });
  penLine(g, L.light, 0.6, p => { for (let i = 0; i < 9; i++) { const x = -14 + i * 3.4; const y = -37.4 + 2.2 * (1 - (x / 16) ** 2) + x * 0.03; p.moveTo(x, y); p.lineTo(x + 1.6, y + 0.05); } });
  // 버클에서 늘어진 띠 끝
  penPart(g, L.base, p => chCurve(p, [[0.4, -32, 1], [0.2, -26], [-0.6 + K.late * 0.12, -20.6, 1], [2.6 + K.late * 0.12, -18.4, 1], [5, -21.4, 1], [5.2, -27], [5, -32, 1]]), { line: 1.1, ink: L.ink, shade: L.shade, light: L.light, sx: 1.2, sy: 0, lx: 0.8, ly: 0 });
  for (const y of [-24, -27.4]) penOnly(() => { g.fillStyle = L.ink; g.beginPath(); g.arc(2.5, y, 0.55, 0, TAU); g.fill(); });
  chBuckle(g, 3, -33.4, 9.6, 8.6, L.shade);
  const sag = K.bob * 0.16;
  chRope(g, 14.6, -25.2 + sag, 0.94);
  penPart(g, L.base, p => { p.roundRect(12, -38.6 + sag, 5, 8.2, 1.4); }, { line: 1.1, ink: L.ink, shade: L.shade, light: L.light, sx: 1.4, sy: 0.6, lx: 0.8, ly: 0.8 });
  penBlob(g, CH_GOLD.base, 14.5, -33 + sag, 1.1, 1.1, 0, { line: 0.7, ink: CH_GOLD.ink });
}
// 어깨 망토: 잎사귀처럼 겹친 단. 왼쪽 셋, 오른쪽 둘이 여밈에서 만난다
function hpMantle(g, P, K, starry) {
  const w = K.flap * 0.3;
  const r = K.run;
  const C = P.cape;
  const near = [[5, -50], 0.3, [-2, -45], 0.6, [-9.4, -37 + w * 0.5], 0.6, [-15, -44], 0.6, [-21.6, -36.6 + w], 0.6, [-26, -44.6], 0.5, [-33.4 - r * 2, -42 + w]];
  const far = [[31, -43 + w * 0.6], 0.5, [25.4, -47], 0.6, [20, -38.6 + w * 0.4], 0.6, [13.4, -46], 0.4, [6, -50]];
  const root = [0, -88];
  const paint = (path, hem, folds) => {
    penPart(g, C.base, path, {
      line: 1.3, ink: C.ink, light: C.light, lx: 1.4, ly: 1.8,
      inside: c => {
        chFade(c, 0, -66, 0, -50, [[0, C.shade], [0.5, C.base], [1, C.base]]); // 목도리 그늘
        for (const [x, y, q] of folds) chInk(c, C.shade, q, [[x + 1.8, y + 3], [x * 0.95 + 1.4, y - 5], [x * 0.84, y - 13]], 1, 0);
        if (starry) for (const [x, y] of [[-24, -53], [-13, -50], [23, -53]]) { c.fillStyle = '#ffe9a0'; c.beginPath(); chStarPath(x, y, 2.6, -Math.PI / 2, 0.4)(c); c.fill(); }
        const edge = width => { c.lineWidth = width; c.beginPath(); c.moveTo(...hem[0]); chHem(c, root, hem); c.stroke(); };
        c.lineJoin = 'round';
        c.strokeStyle = C.deep; edge(10.6);
        c.strokeStyle = C.base; edge(9.4);
        c.strokeStyle = P.trim.shade; edge(7.2);
        c.strokeStyle = P.trim.base; edge(5.6);
      },
    });
    for (const [x, y] of folds) chInk(g, C.ink, 1.3, [[x, y], [x * 0.96, y - 6], [x * 0.88, y - 13]], 1, 0);
  };
  paint(p => {
    p.moveTo(-18, -72);
    p.lineTo(6, -64);
    p.lineTo(...near[0]);
    chHem(p, root, near);
    p.bezierCurveTo(-33.6 - r * 2, -54, -28, -66, -18, -72);
    p.closePath();
  }, near, [[-2, -45, 5], [-15, -44, 6], [-26, -44.6, 5]]);
  paint(p => {
    p.moveTo(4, -64);
    p.lineTo(19, -71);
    p.bezierCurveTo(27, -66, 32, -55, ...far[0]);
    chHem(p, root, far);
    p.closePath();
  }, far, [[13.4, -46, 5], [25.4, -47, 5]]);
}
// 내려 쓴 후드가 두툼한 깃이 된다
function hpHood(g, P) {
  const C = P.cape;
  penPart(g, C.base, p => chCurve(p, [[-22, -80], [-31.4, -71], [-30, -61.6], [-20, -55.4], [-6, -52.4], [6, -51.6], [20, -54], [30, -60.6], [31, -70], [23, -80], [0, -74]]), {
    line: 1.3, ink: C.ink, light: C.light, lx: 1.2, ly: 1.8,
    inside: c => {
      chTone(c, C.shade, [[-34, -66], [-22, -60], [-4, -56], [12, -56], [28, -62], [36, -70], [34, -48], [-34, -46]]);
      chTone(c, C.deep, [[-20, -80], [-24, -70], [-10, -62], [4, -60], [18, -62], [26, -70], [22, -82]]);
    },
  });
  chInk(g, C.ink, 1, [[-29, -64], [-20, -59.4], [-9, -57.4]], 0.6, 0);
  chInk(g, C.ink, 1, [[29, -63.4], [22, -58.6], [14, -56.6]], 0.6, 0);
}
// 목도리: 안쪽 한 바퀴 위로 바깥 한 바퀴가 비스듬히 넘어가고, 왼쪽에서 한 번 묶인다
function hpScarf(g, S) {
  const o = { line: 1.2, ink: S.ink, light: S.light, lx: 0.8, ly: 1.5 };
  penPart(g, S.base, p => chCurve(p, [[-20, -78], [-23, -70], [-14, -62.6], [2, -59.4], [17, -61.6], [25, -69], [22, -79], [2, -72]]), {
    ...o, inside: c => { chTone(c, S.shade, [[-26, -76], [-12, -66], [2, -63], [16, -65.6], [27, -76], [28, -56], [-24, -54]]); chTone(c, S.ink, [[-22, -80], [-8, -70], [4, -68], [16, -70], [26, -80], [20, -90], [-20, -90]], 0.35); },
  });
  penPart(g, S.base, p => chCurve(p, [[-22, -70.6], [-23.6, -63.6], [-12, -56.8], [3, -54], [17, -56.4], [26.6, -63], [27.6, -70.4], [21, -70], [8, -64.4], [-7, -64.6]]), {
    ...o, inside: c => chTone(c, S.shade, [[-26, -66], [-12, -60.4], [3, -57.6], [16, -60], [28, -67.4], [32, -52], [-26, -50]]),
  });
  // 감긴 방향을 따라 흐르는 주름
  chInk(g, S.ink, 1.1, [[26, -66.6], [16, -61.4], [4, -59.6], [-6, -60.4]], 0.7, 0);
  chInk(g, S.ink, 0.9, [[22, -61.6], [14, -58.4], [6, -57.2]], 0.3, 0);
  chInk(g, S.ink, 0.9, [[-13, -62.4], [-4, -61.8], [3, -62.6]], 0.8, 0);
  // 매듭
  penPart(g, S.base, p => chCurve(p, [[-25.6, -71], [-19, -74], [-12.4, -70.6], [-11, -63.4], [-14.6, -56.4], [-21, -55.4], [-26.4, -61.4]]), {
    ...o, inside: c => { chTone(c, S.shade, [[-10, -72], [-14, -64], [-17, -58], [-26, -57], [-22, -50], [-8, -52]]); chTone(c, S.light, [[-24, -69.6], [-19, -72], [-16, -70], [-21, -67.4]], 0.9); },
  });
  // 오른쪽에서 당겨 묶인 자리로 주름이 모인다
  chInk(g, S.ink, 1.1, [[-11.4, -66.4], [-16.4, -67.6], [-22.4, -71.4]], 1, 0);
  chInk(g, S.ink, 1.2, [[-11.2, -64.6], [-17, -63.6], [-24.6, -65.4]], 1, 0);
  chInk(g, S.ink, 1, [[-11.8, -62.6], [-16.4, -60.4], [-20.8, -57.4]], 1, 0);
}
function hpBrooch(g) {
  penBlob(g, CH_GOLD.base, 5.6, -49.6, 5.4, 5.3, 0, { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1.2, sy: 1.5, lx: 0.9, ly: 1.1, line: 1.2, ink: CH_GOLD.ink });
  penLine(g, CH_GOLD.shade, 0.8, p => { p.arc(5.6, -49.6, 3.9, 0, TAU); });
  penFill(g, '#fffbe6', chStarPath(5.6, -49.4, 3.1, -Math.PI / 2, 0.42));
}

// ───────────── 팔 · 지팡이 ─────────────
const HP_BRACER = { base: '#8f5630', light: '#c98a56', shade: '#5c341e', ink: '#331a10' };
// 몸 앞쪽 팔: 뛰면 흔들고, 서면 허리에 짚는다
function hpNearArm(g, P, K) {
  const s = Math.sin(K.ph + Math.PI) * K.run;
  const run = K.run > 0;
  const e = run ? [-32 - s * 4, -42.6 - Math.abs(s) * 2] : [-35.6, -42.4];
  const w = run ? [-18 + s * 15, -33.6 - Math.max(0, s) * 8] : [-20, -34];
  const mid = [lerp(e[0], w[0], 0.42), lerp(e[1], w[1], 0.42)];
  // 손 → 팔뚝 보호대 → 소매
  if (run) chKnuckle(g, w[0] + 3.6, w[1] + 0.6, 6, CH_LEATHER, 0.45 * s - 0.1);
  else chSpread(g, w[0] + 4, w[1] + 1.6, 5.6, CH_LEATHER, 0.34);
  const d = Math.hypot(w[0] - e[0], w[1] - e[1]) || 1;
  const u = [(w[0] - e[0]) / d, (w[1] - e[1]) / d];
  const at = (t, v) => [e[0] + (w[0] - e[0]) * t - u[1] * v, e[1] + (w[1] - e[1]) * t + u[0] * v];
  penPart(g, HP_BRACER.base, p => chCurve(p, [[...at(0.2, -5.4), 1], [...at(1.02, -4.2), 1], at(1.1, 0), [...at(1.02, 4.2), 1], [...at(0.2, 5.6), 1]]), { line: 1.2, ink: HP_BRACER.ink, shade: HP_BRACER.shade, light: HP_BRACER.light, sx: 1.6, sy: 2.2, lx: 0.8, ly: 1.2 });
  chInk(g, HP_BRACER.ink, 1, [at(0.92, -4.2), at(0.98, 0), at(0.92, 4.2)], 0.8, 0.8);
  chSleeve(g, P.shirt, [-20, -58], e, mid, [8, 8.6, 6.6], { puff: 1.1 });
  // 소매를 조이는 놋쇠 띠
  penPart(g, CH_GOLD.base, p => chCurve(p, [[...at(0.38, -6.8), 1], at(0.5, 0), [...at(0.38, 7), 1], [...at(0.52, 6.8), 1], at(0.63, 0), [...at(0.52, -6.6), 1]]), { line: 1, ink: CH_GOLD.ink, shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 0.8, sy: 1.4, lx: 0.6, ly: 0.8 });
}
// 뒷머리: 바람에 눕는 한 덩어리. 갈래마다 아래는 부르고 위는 파여 끝이 들린다. 결은 골에서 뒤통수로 모인다
function hpBackHair(g, P, w, r) {
  const T = (x, y, k) => [x + w * k, y - r * 4 * k];
  const tips = [T(-31, 24, 0.7), T(-46, 8.6, 0.9), T(-56, -13, 1.1), T(-45, -34, 0.9), T(-28, -45, 0.6)];
  const dips = [[-23, 12.4], [-30, -3], [-30, -19], [-19.6, -31.4]];
  penPart(g, P.hairShade, p => chContour(p, [
    [-4, 23, 0], [...tips[0], 3], [...dips[0], -2], [...tips[1], 3.6], [...dips[1], -3], [...tips[2], 4.4], [...dips[2], -3.4], [...tips[3], 3.2], [...dips[3], -2.6], [...tips[4], 1.8], [0, -36, -2.4],
    [22, -20, 6], [18, 12, 4],
  ]), { line: 1.2, ink: P.hairInk, shade: P.hairDeep, sx: 1.4, sy: 5.4, inside: c => chPool(c, -6, 0, 30, P.hairDeep, 1) });
  for (const [a, b, c, q] of [[dips[0], [-15, 8], [-8, 4], 1.2], [dips[1], [-22, -4.4], [-14, -5], 1.3], [dips[2], [-22, -18], [-14, -14.6], 1.3], [dips[3], [-14, -27.6], [-8, -23], 1.1]]) chInk(g, P.hairInk, q, [a, b, c], 1, 0);
  // 갈래마다 결 두 줄: 밝은 것과 어두운 것
  const strand = (tip, x, y, q, col) => chInk(g, col, q, [[lerp(x, tip[0], 0.8), lerp(y, tip[1], 0.84)], [lerp(x, tip[0], 0.4), lerp(y, tip[1], 0.34)], [x + 4, y + 0.6]], 0, 0);
  for (const [n, x, y] of [[0, -20, 17], [1, -28, 5], [2, -31, -9], [3, -28, -25.4], [4, -15, -36]]) { strand(tips[n], x, y - 2.4, 1.2, P.hair); strand(tips[n], x, y + 1, 0.8, P.hairInk); }
}
// 앞머리: 큰 다발 셋(왼쪽 · 가운데 · 오른쪽)이 저마다 끝에서 갈라진다. 끝은 눈을 피해 이마 · 미간에 떨어진다
// 가닥은 휜 칼날 모양이다: 한쪽은 배가 부르고 반대쪽은 곧다(양쪽이 똑같이 부르면 고드름이 된다)
const HP_CROWN = [2, -33];
const hpTips = w => ({ side: [-21.4 + w, 18.6], l1: [-17 + w * 0.7, -1], l2: [-11.4 + w * 0.6, -8.4], c1: [-3.8 + w * 0.6, -9.4], c2: [7.4 + w * 0.7, 1], r1: [14.8 + w * 0.6, -8.6], r2: [21.8 + w * 0.6, -6.2], far: [27.4 + w * 0.9, 9.6] });
const HP_DIPS = Object.freeze({ side: [-18.2, -1], l: [-13.4, -13], lc: [-7, -17], c: [0, -15.4], cr: [9.6, -18.6], r: [17, -15], far: [22.8, -11] });
const hpFront = w => p => {
  const T = hpTips(w);
  const D = HP_DIPS;
  chCurve(p, [T.far, [28.9, -2], [27.6, -14], [22.6, -26.6], [11, -34.4], [-3, -35.6], [-15.4, -30.8], [-23.6, -20.6], [-26.4, -8], [-25.8, 4], T.side], false);
  p.quadraticCurveTo(D.side[0], 9, ...D.side);
  chFringe(p, [D.side, 0.72, T.l1, 0.5, D.l, 0.3, T.l2, 0.56, D.lc, 0.34, T.c1, 0.6, D.c, 0.62, T.c2, 0.34, D.cr, 0.6, T.r1, 0.3, D.r, 0.62, T.r2, 0.26, D.far, 0.5, T.far]);
  p.closePath();
};
function hpFace(g, P, o) {
  const { mood = 'calm', blink = false, run = 0, w = 0 } = o;
  const face = p => {
    p.moveTo(-17.4, -10);
    p.bezierCurveTo(-18.8, 2, -16.2, 11.4, -9.6, 16.8);
    p.bezierCurveTo(-4.6, 20.8, 1.6, 22.8, 7, 22.6);
    p.bezierCurveTo(12.4, 22.4, 18, 17.6, 20.8, 11.8);
    p.bezierCurveTo(22.8, 7.6, 23.2, 3.6, 22, -0.4);
    p.bezierCurveTo(21.4, -3, 23, -8, 21.6, -14);
    p.bezierCurveTo(19, -28, -15, -28, -17.4, -10);
    p.closePath();
  };
  penPart(g, CH_SKIN.base, face, {
    line: 1.3, ink: CH_SKIN.ink,
    inside: c => {
      chFade(c, 0, -14, 0, 23, [[0, CH_SKIN.light], [0.55, CH_SKIN.base], [1, '#ffd0a6']]);
      chTone(c, CH_SKIN.shade, [[-22, 2], [-16, 11], [-8, 17], [2, 20.4], [11, 19.8], [19.4, 13], [28, 12, 1], [20, 32, 1], [-24, 30, 1]], 0.5); // 턱 밑
      // 앞머리가 이마에 드리운 그늘
      c.save();
      c.translate(0.9, 2.8);
      c.fillStyle = CH_SKIN.shade;
      c.beginPath();
      hpFront(w)(c);
      c.fill();
      c.restore();
      chPool(c, -9.6, 11.4, 6.2, CH_SKIN.blush, 0.6, 0.66);
      chPool(c, 19, 11, 4.8, CH_SKIN.blush, 0.55, 0.72);
    },
  });
  const E = { iris: P.iris, sharp: 0.5, flick: 0 };
  if (blink) { chShut(g, -3.8, 5.2, 6, -1); chShut(g, 14.8, 4.8, 4.8, 1); }
  else { chEye(g, -3.8, 3.8, 6.2, 6.5, -1, { ...E, tilt: 0.06, gaze: 0.12 }); chEye(g, 14.8, 3.6, 4.9, 6.2, 1, { ...E, tilt: 0.06, gaze: 0.02 }); }
  // 코 · 입
  chInk(g, CH_SKIN.deep, 1.1, [[11.2, 10.6], [12.5, 12], [11.6, 12.6]], 0, 0.2);
  if (mood === 'sad') chInk(g, '#8c3a34', 1.5, [[5.4, 17.2], [8.6, 16.3], [12, 16.8]], 0.1, 0.1);
  else if (run) {
    penPart(g, '#8e2c3a', p => { p.moveTo(3.8, 14.8); p.bezierCurveTo(6.6, 15.9, 10.6, 15.8, 13.6, 14.2); p.bezierCurveTo(13.8, 17.8, 11.4, 20.2, 8.8, 20.2); p.bezierCurveTo(6, 20.2, 4, 18, 3.8, 14.8); p.closePath(); }, { line: 1, ink: '#5c1a26', inside: c => { c.fillStyle = '#ff8f8a'; c.beginPath(); c.ellipse(8.6, 20.2, 3.6, 2.4, 0, 0, TAU); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(2, 13); c.lineTo(15, 13); c.lineTo(13.4, 15.6); c.quadraticCurveTo(8.8, 17.4, 4.4, 16.2); c.closePath(); c.fill(); } });
  } else {
    chInk(g, '#8c3a34', 1.5, [[4, 15.2], [6.4, 16.9], [9.4, 17.1], [13, 14.9]], 0.1, 0.2);
    chInk(g, CH_SKIN.deep, 0.9, [[7.4, 19.5], [8.8, 19.8], [10.2, 19.4]], 0, 0);
  }
}
function hpBrows(g, P, mood) {
  // 눈썹: 가는 붓으로 한 번. 미간 쪽이 굵다
  if (mood === 'sad') { chInk(g, P.hairInk, 1.8, [[-10, -4.2], [-4, -6.6], [1.4, -7.4]], 0.1, 0.5); chInk(g, P.hairInk, 1.7, [[11.8, -7.4], [16, -6.8], [20, -4.8]], 0.5, 0.1); }
  else { chInk(g, P.hairInk, 1.9, [[-10.4, -6.2], [-4.6, -7.4], [2, -5]], 0.05, 0.6); chInk(g, P.hairInk, 1.7, [[10.8, -5.2], [15.8, -7.4], [20.4, -6.4]], 0.6, 0.05); }
}
function hpFrontHair(g, P, w) {
  const T = hpTips(w);
  const D = HP_DIPS;
  const flow = chFlow(...HP_CROWN);
  // 정수리에서 삐친 두 올. 뿌리는 앞머리 밑에 묻힌다
  chTuft(g, P, [[2, -29], [-1, -38], [-7 + w * 0.6, -42.6], [-13 + w, -42]], 2, { fat: 0.2, flow: 0, dim: true, ink: 1.2 });
  chTuft(g, P, [[-1, -29], [0.6, -38], [6.4 + w, -44.8], [18 + w * 1.6, -44]], 2.2, { fat: 0.3, flow: 0, side: 1, ink: 1.3 });
  penPart(g, P.hair, hpFront(w), {
    line: 1.2, ink: P.hairInk,
    inside: c => {
      chFade(c, -6, -36, 3, 4, [[0, P.hair], [0.5, P.hair], [1, P.hairShade]]);
      chPool(c, -7, -30, 22, P.hairLight, 0.5, 0.5);
      // 다발마다 오른쪽 가장자리가 그늘진다: 골 바로 왼쪽을 따라 끝으로 갈수록 넓어진다
      for (const [tip, dip, q, from] of [[T.side, D.side, 5, 0.34], [T.l1, D.l, 2.8, 0.6], [T.l2, D.lc, 4.4, 0.4], [T.c1, D.c, 3, 0.6], [T.c2, D.cr, 6.4, 0.36], [T.r1, D.r, 3.4, 0.56], [T.r2, D.far, 3.2, 0.56]]) {
        const up = flow(...dip, from, 1);
        const side = flow(...dip, from, 1, -q * 0.62);
        c.fillStyle = P.hairShade;
        c.beginPath();
        c.moveTo(...up[0]);
        for (const u of up) c.lineTo(...u);
        c.lineTo(tip[0] + 1.4, tip[1] + 1);
        c.quadraticCurveTo(side[5][0], side[5][1] * 0.6 + tip[1] * 0.4, ...side[5]);
        for (let i = 4; i >= 0; i--) c.lineTo(...side[i]);
        c.closePath();
        c.fill();
      }
      chTone(c, P.hairShade, [[31, -14], [25, -26], [20, -28.6], [23.6, -18], [24.6, -6], [27, 12], [33, 8]], 0.9);
    },
  });
  // 큰 골만 길게 판다. 작은 골은 끝에서 바로 스러진다
  for (const [dip, from, q] of [[D.side, 0.6, 1.2], [D.l, 0.74, 1.2], [D.lc, 0.46, 1.2], [D.c, 0.74, 1.2], [D.cr, 0.42, 1.2], [D.r, 0.72, 1.2], [D.far, 0.64, 1.2]]) chInk(g, P.hairInk, q, flow(...dip, from, 1), 0, 1);
  for (const [x, y, a, b, q] of [[-22, 5, 0.56, 0.92, 0.8], [-15.4, -9, 0.6, 0.94, 0.7], [-9.6, -13, 0.62, 0.96, 0.7], [4.4, -9, 0.5, 0.98, 0.8], [12.8, -13, 0.6, 0.94, 0.7]]) chInk(g, P.hairShade, q, flow(x, y, a, b), 0, 0);
  // 윤기: 둥근 머리를 따라 도는 띠. 다발마다 큰 획 하나에 작은 획이 붙는다
  for (const [x, y, a, b, q] of [[-23.6, 2, 0.34, 0.74, 2.1], [-20.6, -2, 0.44, 0.7, 1], [-12.4, -12, 0.32, 0.76, 2], [-9.8, -14, 0.44, 0.7, 0.9], [-1, -13, 0.3, 0.8, 2.3], [3, -11, 0.42, 0.74, 1.1], [13, -14, 0.32, 0.72, 1.7], [15.6, -14, 0.42, 0.64, 0.8]]) chInk(g, P.hairLight, q, flow(x, y, a, b), 0, 0);
}
// 등불 지팡이(원점 = 쥔 손)
function hpStaff(g, P, K, L) {
  const k = CH_STAFF[L.staff - 1];
  const gold = L.staffEvo;
  const W = gold ? { base: '#e9b34a', light: '#fff0b0', shade: '#a86f1c', ink: '#5c3410' } : CH_WOOD;
  const G = { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1.8, sy: 1, lx: 0.9, ly: 1, line: 1.2, ink: CH_GOLD.ink };
  const far = 17 + (k - 1) * 14;
  // 자루: 손때 묻은 나무라 곧지 않고 아주 조금 휘었다
  penPart(g, W.base, p => { p.moveTo(-2.7, 41); p.bezierCurveTo(-3.6, 14, -2, -16, -2.6, -43); p.lineTo(2.6, -43); p.bezierCurveTo(3, -16, 2, 14, 2.7, 41); p.closePath(); }, { shade: W.shade, light: W.light, sx: 1.8, sy: 0, lx: 1.1, ly: 0, line: 1.2, ink: W.ink });
  for (const [y0, y1, x] of [[20, 34, 0.2], [-14, -30, -0.4], [-24, -38, 0.8]]) chInk(g, W.ink, 0.7, [[x, y0], [x + 0.5, (y0 + y1) / 2], [x - 0.2, y1]], 0, 0);
  penPart(g, CH_GOLD.base, p => { p.roundRect(-3.9, 37, 7.8, 8, 2); }, G);
  // 손잡이에 감은 천
  penPart(g, P.cape.shade, p => { p.moveTo(-3.5, 8); p.lineTo(3.4, 6.6); p.lineTo(3.6, 19); p.lineTo(-3.4, 20.4); p.closePath(); }, { light: P.cape.base, lx: 3, ly: 0, line: 1.1, ink: P.cape.ink });
  for (const y of [10.8, 14.2, 17.6]) chInk(g, P.cape.ink, 1, [[-3.5, y + 1.2], [0, y + 0.4], [3.5, y - 1.6]], 0.8, 0.8);
  chCloth(g, P.cape, [[3, 17], [7, 20], [8 - K.late * 0.4 - K.run * 5, 27], [6.4 - K.late * 0.7 - K.run * 9, 33 - K.run * 4]], t => 1.5 + t * 1.3, { cut: 0.16, line: 1 });
  // 갈고리: 앞으로 굽은 쇠목
  penLimb(g, gold ? '#f6c04a' : '#c98a2c', 3.8, p => { p.moveTo(0, -43); p.bezierCurveTo(1, -56, far * 0.5, -60, far - 1, -53); p.quadraticCurveTo(far + 1.4, -50.6, far, -47.4); }, { light: gold ? '#fff6c8' : '#f6cd72', inner: 1.2, ink: CH_GOLD.ink });
  penPart(g, CH_GOLD.base, p => { p.roundRect(-4.4, -48, 8.8, 8.4, 2.2); }, { ...G, sx: 2.2, sy: 1.4 });
  chInk(g, CH_GOLD.shade, 1.1, [[-4, -43.4], [0, -42.8], [4, -43.4]], 0.6, 0.6);
  // 꼭대기의 초승달
  penPart(g, CH_GOLD.base, p => { p.moveTo(-7, -62.6); p.bezierCurveTo(-9.6, -52, 4, -47.4, 8, -57.4); p.bezierCurveTo(3, -53.4, -4, -55, -7, -62.6); p.closePath(); }, { ...G, sx: 1.2, sy: 1.2 });
  if (L.fallen) return;
  // 매달린 등불
  g.save();
  g.translate(far, -46.6);
  g.rotate(Math.sin(K.ph * (K.run ? 2 : 1) + 0.6) * (K.run ? 0.2 : 0.06));
  chLamp(g, 22 * k, 30 * k, { gold, el: L.el, glow: gold ? 0.7 : 0.5, sway: -K.late * 0.5 - K.run * 2 });
  if (gold) for (const s of [-1, 1]) penPart(g, '#fff6d0', p => { const a = s * 13 * k; const y = 9 * k; p.moveTo(a, y + 6); p.quadraticCurveTo(a + s * 9, y - 1, a + s * 17, y - 10); p.quadraticCurveTo(a + s * 17, y + 2, a + s * 12, y + 5); p.quadraticCurveTo(a + s * 12, y + 10, a + s * 7, y + 11); p.quadraticCurveTo(a + s * 5, y + 13, a, y + 12); p.closePath(); }, { shade: '#f2bc52', sx: s * 1.4, sy: 2.4, line: 1.2, ink: CH_GOLD.ink });
  g.restore();
}
// 쓰러짐: 한쪽 무릎을 꿇고 고개를 숙인다. 등불은 옆에 내려놓여 가물거린다
function hpDown(g, f, P, S) {
  const K = chStride(f, false, 0, 0, 0);
  const C = P.cape;
  penShadow(g, 21, 5, 0.42);
  return chStage(g, function* (g2) {
    g2.save(); g2.translate(14, -4.6); g2.rotate(1.53); g2.scale(-1, 1); hpStaff(g2, P, K, { staff: 1, staffEvo: false, fallen: true }); g2.restore();
    g2.save(); g2.translate(66, -30); chLamp(g2, 24, 32, { grounded: true, glow: 0.24 + (Math.floor(f) % 2) * 0.14 }); g2.restore();
    yield;
    // 등에서 땅으로 흘러내린 망토
    const hem = [[30, -1], 0.4, [19, -4], 0.4, [8, 1.6], 0.4, [-4, -4.4], 0.4, [-17, 1.8], 0.4, [-29, -5], 0.4, [-46, -0.4]];
    const root = [0, -120];
    penPart(g2, C.base, p => {
      p.moveTo(12, -50);
      p.bezierCurveTo(24, -42, 27, -16, ...hem[0]);
      chHem(p, root, hem);
      p.bezierCurveTo(-41, -14, -38, -36, -27, -46);
      p.bezierCurveTo(-18, -54, 0, -55, 12, -50);
      p.closePath();
    }, {
      line: 1.3, ink: C.ink, light: C.light, lx: 1.8, ly: 1.6,
      inside: c => {
        chFade(c, -40, -20, 26, -16, [[0, C.base], [0.4, C.base], [1, C.deep]]);
        for (const [x, y, top, q] of [[-29, -5, -34, 9], [-4, -4.4, -40, 11], [19, -4, -36, 9]]) chInk(c, C.shade, q, [[x + 3, y + 3], [x * 0.84 + 3, (y + top) / 2], [x * 0.66, top]], 1, 0);
        const edge = width => { c.lineWidth = width; c.beginPath(); c.moveTo(...hem[0]); chHem(c, root, hem); c.stroke(); };
        c.lineJoin = 'round';
        c.strokeStyle = C.deep; edge(17); c.strokeStyle = C.base; edge(14.6); c.strokeStyle = P.trim.shade; edge(11.2); c.strokeStyle = P.trim.base; edge(9);
      },
    });
    for (const [x, y, top] of [[-29, -5, -36], [-4, -4.4, -38], [19, -4, -34]]) chInk(g2, C.ink, 1.4, [[x, y], [x * 0.88 - 1, (y + top) / 2], [x * 0.7, top]], 1, 0);
    yield;
    // 땅을 짚은 팔
    chSpread(g2, -24.6, -4.6, 5.8, CH_LEATHER, 0.1);
    penLimb(g2, HP_BRACER.base, 8.6, p => { p.moveTo(-32, -22); p.lineTo(-27.6, -8.6); }, { inner: 1.2, ink: HP_BRACER.ink, light: HP_BRACER.light });
    chSleeve(g2, P.shirt, [-20, -42], [-33.4, -27], [-29.6, -14.6], [8, 8, 6.4], { puff: 1.05 });
    // 세운 무릎
    const T = P.cloth;
    penPart(g2, T.base, p => chCurve(p, [[-4, -14], [8, -25], [22, -28], [31, -22], [31, -11, 1], [17, -9, 1], [4, -6]]), { line: 1.2, ink: T.ink, light: T.light, shade: T.shade, sx: 3, sy: 3.6, lx: 1.2, ly: 1.8 });
    chInk(g2, T.ink, 1, [[17, -10], [15.4, -15], [18.6, -19.6]], 1, 0);
    g2.save(); g2.translate(24, -11.4); chBoot(g2, P.boot, 0.92, { cuff: P.cuff }); g2.restore();
    g2.save(); g2.translate(5, 23); g2.rotate(0.12);
    penLimb(g2, HP_BRACER.base, 8, p => { p.moveTo(24, -56); p.lineTo(20.6, -46); }, { inner: 1.2, ink: HP_BRACER.ink, light: HP_BRACER.light });
    hpMantle(g2, P, K, false); hpHood(g2, P); hpScarf(g2, S); hpBrooch(g2);
    g2.restore();
    chSpread(g2, 29, -20.6, 5.6, CH_LEATHER, 1.15);
    yield;
    g2.save();
    g2.translate(15, -66);
    g2.rotate(0.3);
    g2.scale(0.95, 0.95);
    hpBackHair(g2, P, 0, 0);
    hpFace(g2, P, { mood: 'sad', blink: true });
    hpBrows(g2, P, 'sad');
    hpFrontHair(g2, P, 0);
    g2.restore();
  }, CH_LIGHT);
}
export function heroDrawPio(g, f, moving, pose, guard, look = '') {
  const L = chLook(look);
  const P = L.cape ? HP_STAR : HP_PAL;
  const S = guard ? CH_GUARD : P.scarf; // 보호막을 두르면 목도리가 붉다
  if (pose === 'down') return hpDown(g, f, P, S);
  const K = chStride(f, moving, 15, 9, 5);
  const r = K.run;
  if (pose !== 'bust') penShadow(g, 14.6, 4.4, 0.42);
  const head = { w: K.late * 0.24 - r * 1.4, run: r, blink: !moving && Math.abs(f - 5) < 0.01 };
  const neck = g2 => { g2.translate(3 + r * 3, -90.6); g2.rotate(r * -0.05 + Math.sin(K.ph) * 0.02); g2.scale(0.95, 0.95); };
  const body = g2 => { g2.rotate(r * 0.1); g2.translate(0, -K.bob - CH_WAIST); };
  const near = { cloth: P.cloth, boot: P.boot, cuff: P.cuff };
  const back = { cloth: hpDim(P.cloth), boot: hpDim(P.boot), cuff: { ...hpDim(P.cuff), shade: '#b98e64' } };
  const paint = function* (g2) {
    g2.save();
    body(g2);
    hpCape(g2, P, K, L.cape);
    hpScarfTail(g2, S, K);
    g2.save(); neck(g2); hpBackHair(g2, P, head.w * 2.2, r); g2.restore();
    g2.restore();
    yield;
    if (pose !== 'bust') {
      // 서 있을 때는 먼 발을 반걸음 내디딘다
      const [a, b] = moving ? [K.foot(Math.PI), K.foot(0)] : [{ dx: 1.6, up: 1.4, turn: -0.04 }, { dx: 0, up: 0, turn: 0 }];
      chLeg(g2, 6.6 + r * 3, -35 - K.bob, a, back, { x: 9, boot: 0.9 });
      chLeg(g2, -6 + r * 3, -35 - K.bob, b, near, { x: -7.4 });
    }
    g2.save();
    body(g2);
    hpTunic(g2, P, K);
    hpBelt(g2, K);
    yield;
    if (pose !== 'bust') {
      // 앞으로 뻗은 팔과 지팡이
      const hx = 33;
      const hy = -45 + Math.sin(K.ph) * (r ? 2 : 0.8);
      chSleeve(g2, { ...P.shirt, base: '#f0dcbc' }, [17, -58], [22.6, hy + 3], [28.6, hy + 0.6], [6.4, 6, 5], { puff: 1.1 });
      g2.save();
      g2.translate(hx, hy);
      g2.rotate(0.06 + r * 0.08 + Math.sin(K.ph) * (moving ? 0.05 : 0.012));
      hpStaff(g2, P, K, L);
      chGrip(g2, 0, 0, 5.9, CH_LEATHER);
      g2.restore();
    }
    yield;
    if (pose !== 'bust') hpNearArm(g2, P, K);
    hpMantle(g2, P, K, L.cape);
    hpHood(g2, P);
    hpScarf(g2, S);
    hpBrooch(g2);
    yield;
    g2.save();
    neck(g2);
    hpFace(g2, P, head);
    hpBrows(g2, P, 'calm');
    hpFrontHair(g2, P, head.w);
    if (L.star > 0) chStar(g2, -21, -22, L.starEvo ? 15 : 9.6 + L.star * 0.8, L.starEvo, -Math.PI / 2 - 0.3);
    g2.restore();
    g2.restore();
  };
  return chStage(g, paint, chLight(CH_LIGHT, L.el));
}
