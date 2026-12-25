// 조종하는 세 사람이 함께 쓰는 조각: 손 · 소매 · 다리 · 장화 · 등불 · 별. 붓은 heroBrush.js
import { TAU } from '../core/math.js';
import { penPart, penBlob, penFill, penLimb, penLine } from './pen.js';
import { CH_GOLD, chCloth, chContour, chCurve, chGlow, chInk, chTone } from './heroBrush.js';
import { chKnee } from './heroStage.js';

// ───────────── 손 ─────────────
// 손은 셋: 막대를 감아쥔 손(chGrip) · 주먹(chKnuckle) · 짚은 손(chSpread). C = { base, light, shade, ink }, r = 손 크기, turn = 기울기, s = -1이면 좌우를 뒤집는다
// 점은 r = 1 기준으로 적고 여기서 키운다(캔버스를 키우면 먹선까지 굵어진다)
const chBig = (pts, r) => pts.map(q => (q.length > 2 ? [q[0] * r, q[1] * r, q[2] === 1 ? 1 : q[2] * r] : [q[0] * r, q[1] * r]));
function chHand(g, x, y, r, turn, s, draw) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(s, 1);
  draw(pts => chBig(pts, r));
  g.restore();
}
const chSkinOf = (C, r) => ({ shade: C.shade, light: C.light, sx: r * 0.2, sy: r * 0.3, lx: r * 0.12, ly: r * 0.18, line: 1.1, ink: C.ink });
// 막대를 감아쥔 손: 막대는 세로. 손가락 넷이 바깥에서 앞을 돌아 안쪽(왼쪽)으로 감기고, 엄지가 그 위를 덮는다
export function chGrip(g, x, y, r, C, turn = 0, s = 1) {
  chHand(g, x, y, r, turn, s, q => {
    const o = chSkinOf(C, r);
    penPart(g, C.base, p => chContour(p, q([
      [-0.62, -1.0, 0], [0.72, -1.02, 0.1], [1.1, -0.5, 0.1], [1.16, 0.02, 0.06], [1.08, 0.52, 0.06], [0.76, 1.02, 0.12],
      [-0.56, 1.0, 0.06], [-0.88, 0.54, 0.14], [-1.02, 0.04, 0.14], [-0.98, -0.48, 0.14],
    ])), o);
    for (const [x0, y0, x1, y1] of [[-0.88, 0.54, 0.62, 0.56], [-1.02, 0.04, 0.72, 0.04], [-0.98, -0.48, 0.66, -0.46]]) chInk(g, C.ink, 1, q([[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2 + 0.05], [x1, y1]]), 1, 0);
    // 엄지
    penPart(g, C.base, p => chCurve(p, q([[1.0, -0.56], [0.86, -1.06], [0.2, -1.28], [-0.52, -1.16], [-0.66, -0.86], [-0.3, -0.68], [0.36, -0.72]])), o);
  });
}
// 주먹: 손등이 이쪽을 본다. 손목은 왼쪽, 접은 손가락은 오른쪽
export function chKnuckle(g, x, y, r, C, turn = 0, s = 1) {
  chHand(g, x, y, r, turn, s, q => {
    const o = chSkinOf(C, r);
    penPart(g, C.base, p => chContour(p, q([
      [-1.0, -0.56], [-0.3, -0.92], [0.44, -0.96], [0.94, -0.72, 0], [1.14, -0.3, 0.12], [1.18, 0.12, 0.1], [1.06, 0.54, 0.1], [0.74, 0.94, 0.14], [0.1, 0.96], [-0.6, 0.8], [-1.0, 0.56],
    ])), o);
    // 손등과 손가락이 꺾이는 자리, 손가락 사이
    chInk(g, C.shade, 1.5, q([[0.5, -0.86], [0.66, -0.2], [0.58, 0.4], [0.32, 0.86]]), 0.1, 0.1);
    for (const [x0, y0, x1, y1] of [[1.14, -0.3, 0.6, -0.26], [1.18, 0.12, 0.62, 0.12], [1.06, 0.54, 0.54, 0.48]]) chInk(g, C.ink, 1, q([[x0, y0], [x1, y1]]), 1, 0);
    // 엄지는 검지 위에 얹힌다
    penPart(g, C.base, p => chCurve(p, q([[-0.36, -0.82], [0.0, -1.14], [0.6, -1.12], [0.96, -0.84], [0.84, -0.6], [0.36, -0.68], [-0.14, -0.6]])), o);
  });
}
// 짚은 손: 손등에서 손가락 넷이 앞으로 펼쳐진다
export function chSpread(g, x, y, r, C, turn = 0, s = 1) {
  chHand(g, x, y, r, turn, s, q => {
    const o = chSkinOf(C, r);
    for (const [x0, y0, a, long, fat] of [[0.1, 0.56, 0.4, 0.94, 0.25], [0.28, 0.24, 0.24, 1.12, 0.27], [0.34, -0.12, 0.08, 1.18, 0.28], [0.28, -0.46, -0.08, 1.06, 0.28]]) {
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      const at = (t, v) => [x0 + cx * t - cy * v, y0 + cy * t + cx * v];
      penPart(g, C.base, p => chCurve(p, q([at(-0.4, -fat), at(long * 0.6, -fat * 1.02), at(long, -fat * 0.5), at(long, fat * 0.5), at(long * 0.6, fat * 1.02), at(-0.4, fat)])), o);
    }
    penPart(g, C.base, p => chCurve(p, q([[-1.0, -0.52], [-0.2, -0.86], [0.46, -0.74], [0.62, -0.2], [0.5, 0.44], [0.06, 0.82], [-0.5, 0.78], [-1.0, 0.5]])), o);
  });
}

// ───────────── 소매 · 팔 ─────────────
// 어깨 → 팔꿈치 → 손목을 잇는 소매 한 벌. w = [어깨, 팔꿈치, 끝동]의 반폭. 접히는 안쪽에서 주름이 퍼진다
export function chSleeve(g, C, s, e, w, half, o = {}) {
  const dir = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  const u = dir(s, e);
  const v = dir(e, w);
  const out = u[0] * v[1] - u[1] * v[0] > 0 ? 1 : -1; // 바깥쪽(팔꿈치가 나온 쪽)
  const nu = [u[1] * out, -u[0] * out];
  const nv = [v[1] * out, -v[0] * out];
  const ne = dir([0, 0], [nu[0] + nv[0] || nu[0], nu[1] + nv[1] || nu[1]]);
  const go = (q, n, k) => [q[0] + n[0] * k, q[1] + n[1] * k];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const [h0, h1, h2] = half;
  const sag = o.puff ?? 1.12; // 팔꿈치 아래로 처지는 천
  const pts = [
    go(s, nu, h0), go(mix(s, e, 0.55), nu, (h0 + h1) / 2 * 1.06), go(e, ne, h1 * sag), go(mix(e, w, 0.5), nv, (h1 + h2) / 2 * 1.08), [...go(w, nv, h2), 1],
    [...go(w, nv, -h2), 1], go(mix(e, w, 0.42), nv, -(h1 + h2) / 2 * 0.94), [...go(e, ne, -h1 * 0.66), 1], go(mix(s, e, 0.5), nu, -(h0 + h1) / 2 * 0.98), go(s, nu, -h0),
  ];
  const pit = go(e, ne, -h1 * 0.66);
  penPart(g, C.base, p => chCurve(p, pts), {
    shade: C.shade, light: C.light, sx: o.sx ?? 2, sy: o.sy ?? 2.8, lx: 1, ly: 1.3, line: 1.3, ink: C.ink,
    inside: c => {
      // 접힌 안쪽의 그늘
      chTone(c, C.shade, [pit, go(mix(e, w, 0.3), nv, -h1 * 0.2), go(e, ne, h1 * 0.1), go(mix(s, e, 0.72), nu, -h0 * 0.2)], 0.9);
      if (o.inside) o.inside(c, { s, e, w, nu, nv });
    },
  });
  chInk(g, C.ink, 1.2, [pit, go(e, ne, -h1 * 0.1), go(mix(e, w, 0.16), ne, h1 * 0.4)], 1, 0);
  chInk(g, C.ink, 1, [go(pit, u, -h1 * 0.36), go(mix(s, e, 0.74), nu, -h0 * 0.1), go(mix(s, e, 0.7), nu, h0 * 0.36)], 0.8, 0);
  chInk(g, C.shade, 1.3, [go(mix(w, e, 0.08), nv, h2 * 0.3), go(mix(w, e, 0.26), nv, h2 * 0.5), go(mix(w, e, 0.46), nv, h2 * 0.34)], 0.6, 0);
}

// ───────────── 다리 · 장화 ─────────────
// 장화 한 짝(원점 = 발목, 발끝은 오른쪽). C = 가죽 색, o.cuff = 접어 내린 목의 색
export function chBoot(g, C, s = 1, o = {}) {
  g.save();
  g.scale(s, s);
  penPart(g, C.sole || '#3b2318', p => chCurve(p, [[-8.8, 8, 1], [-9.2, 13, 1], [-1.6, 13, 1], [0.4, 12.2], [5, 12.4], [14.4, 13], [17.2, 10.6], [16.6, 8, 1]]), { line: 1.1, ink: C.ink, light: C.shade, lx: 0, ly: 1.4 });
  penPart(g, C.base, p => chCurve(p, [
    [-7, -11, 1], [-7.6, -3], [-9.2, 4], [-8.8, 9.6, 1], [16.4, 9.8, 1], [16.4, 6], [13.4, 2.6], [8.4, 0.4], [6.2, -4], [6.2, -11, 1],
  ]), {
    line: 1.2, ink: C.ink, light: C.light, lx: 1.5, ly: 1.4,
    inside: c => {
      chTone(c, C.shade, [[7, -12], [2.6, -8], [2.6, -2], [6, 3.4], [2, 6.4], [-9, 7.4], [-10, 12], [20, 12], [18, 4], [10, 0]]);
      chTone(c, C.base, [[8.6, 2.6], [13, 4], [15.4, 7], [11, 7.6], [7.4, 5.4]]); // 발끝은 둥글게 빛을 받는다
      chTone(c, C.light, [[9.6, 3], [12.6, 4], [14, 5.8], [11.4, 5.2]]);
    },
  });
  // 발목 주름
  chInk(g, C.ink, 1, [[6.6, -2], [2.4, -0.6], [-1.6, -1.6]], 0.9, 0);
  chInk(g, C.ink, 0.9, [[-8.4, 1.4], [-4.6, 1.8], [-1.4, 0.4]], 0.9, 0);
  if (o.steel) { // 대장장이 장화: 앞코에 쇠를 덧댔다
    penPart(g, '#a9b5d0', p => chCurve(p, [[6, 1.6, 1], [10.6, 1.4], [15, 4.4], [16.8, 9.8, 1], [5.4, 9.8, 1], [7.4, 6]]), { shade: '#5f6b8c', light: '#f4f8ff', sx: 1.4, sy: 2.4, lx: 0.9, ly: 1.3, line: 1.1, ink: '#262c48' });
    penBlob(g, '#e8eeff', 8.6, 7.6, 0.9, 0.9, 0, { line: 0.7, ink: '#262c48' });
  } else if (o.strap !== false) {
    penPart(g, C.strap || C.shade, p => chCurve(p, [[-9, 3, 1], [-1, 5.4], [8.6, 1.2, 1], [10.6, 3.8, 1], [0, 8.8], [-9.4, 6.4, 1]]), { line: 1, ink: C.ink, light: C.base, lx: 0, ly: 0.9 });
    penBlob(g, CH_GOLD.base, 3.2, 5.6, 2, 2, 0, { line: 0.9, ink: CH_GOLD.ink, light: CH_GOLD.light, lx: 0.5, ly: 0.6 });
  }
  if (o.cuff) {
    penPart(g, o.cuff.base, p => chCurve(p, [[-8.8, -14.4], [-0.6, -12.6], [7.8, -14.4], [8.8, -10.6], [7.6, -7.2], [3.6, -6.6], [0.4, -5, 1], [-3, -6.4], [-7.8, -6.2], [-9.6, -10]]), { line: 1.1, ink: o.cuff.ink, light: o.cuff.light, shade: o.cuff.shade, sx: 1.6, sy: 2.6, lx: 0.6, ly: 1 });
    chInk(g, o.cuff.ink, 0.9, [[0.4, -5], [0.8, -8], [0, -10.4]], 1, 0);
    chInk(g, o.cuff.shade, 1.2, [[-5.2, -7], [-4.6, -9.6], [-5.4, -11.8]], 0.8, 0);
  }
  g.restore();
}
// 다리 한 짝: 엉덩이 (hx, hy) → 발목. st = 걸음(chStride.foot). C = { cloth 바지, boot 장화, cuff }
export function chLeg(g, hx, hy, st, C, o = {}) {
  const { len = 12.6, wide = 13, ankle = 11.4, boot = 0.92, x = hx } = o;
  const ax = x + st.dx;
  const ay = -ankle - st.up;
  const [kx, ky] = chKnee(hx, hy, ax, ay - 2, len);
  const w = wide / 2;
  const T = C.cloth;
  penPart(g, T.base, p => chCurve(p, [
    [hx - w * 1.04, hy - 2, 1], [(hx + kx) / 2 - w * 1.14, (hy + ky) / 2], [kx - w * 1.06, ky + 2], [ax - w * 0.86, ay - 7.6, 1], [ax + w * 0.84, ay - 7.6, 1], [kx + w * 1.08, ky + 1], [(hx + kx) / 2 + w * 1.08, (hy + ky) / 2], [hx + w * 1.04, hy - 2, 1],
  ]), { line: 1.2, ink: T.ink, light: T.light, shade: T.shade, sx: 2.8, sy: 1, lx: 1.4, ly: 0.4 });
  chInk(g, T.ink, 1, [[kx + w * 1.02, ky], [kx + w * 0.3, ky + 1.6], [kx - w * 0.3, ky + 0.8]], 0.9, 0);
  chInk(g, T.shade, 1.4, [[ax - w * 0.7, ay - 9], [ax - w * 0.2, ay - 11], [kx + w * 0.2, ky + 3.6]], 0.6, 0);
  g.save();
  g.translate(ax, ay);
  g.rotate(st.turn);
  chBoot(g, C.boot, boot, { ...o, cuff: C.cuff });
  g.restore();
}

// ───────────── 허리에 차는 것 ─────────────
// 사려 놓은 밧줄: 고리 셋이 조금씩 어긋나 겹친다. 꼬임 자국은 줄의 방향을 따라 기운다
export function chRope(g, x, y, s = 1) {
  const R = { base: '#d3a062', light: '#f3d49a', shade: '#8a5a2c', ink: '#5a3416' };
  for (const [ox, oy, rx, ry, w, tilt] of [[-0.6, 0.8, 5.2, 8.4, 2.7, 0.1], [0.9, 0.2, 5.8, 8.8, 2.7, -0.1], [0, -0.6, 4, 6.8, 2.7, 0.02]]) {
    const at = a => { const u = Math.cos(a) * rx * s; const v = Math.sin(a) * ry * s; return [x + ox * s + u * Math.cos(tilt) - v * Math.sin(tilt), y + oy * s + u * Math.sin(tilt) + v * Math.cos(tilt)]; };
    penLimb(g, R.base, w * s, p => { for (let i = 0; i <= 28; i++) { const q = at((i / 28) * TAU); if (i) p.lineTo(...q); else p.moveTo(...q); } p.closePath(); }, { inner: 0.9, ink: R.ink });
    penLine(g, R.shade, 0.75, p => {
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU;
        const [mx, my] = at(a);
        const [nx, ny] = at(a + 0.05);
        const d = Math.atan2(ny - my, nx - mx) + 0.75;
        p.moveTo(mx - Math.cos(d) * w * 0.62 * s, my - Math.sin(d) * w * 0.62 * s);
        p.lineTo(mx + Math.cos(d) * w * 0.62 * s, my + Math.sin(d) * w * 0.62 * s);
      }
    });
  }
  // 윗부분을 세 번 감아 묶었다
  for (const k of [2, 0, -2]) penLimb(g, k ? R.base : R.light, 2.2 * s, p => { p.moveTo(x - 3.4 * s, y - (7 - k) * s); p.quadraticCurveTo(x, y - (6 - k) * s, x + 3.6 * s, y - (7.4 - k) * s); }, { inner: 0.8, ink: R.ink });
}
// 네모 버클: 안이 뚫려 가죽이 보이고 가운데 바늘이 걸린다
export function chBuckle(g, x, y, w, h, leather = '#6e3d22') {
  const o = { shade: CH_GOLD.shade, light: CH_GOLD.light, sx: 1, sy: 1.2, lx: 0.8, ly: 0.9, line: 1.1, ink: CH_GOLD.ink };
  penPart(g, CH_GOLD.base, p => { p.roundRect(x - w / 2, y - h / 2, w, h, 1.8); }, o);
  penPart(g, leather, p => { p.roundRect(x - w * 0.27, y - h * 0.24, w * 0.54, h * 0.48, 0.8); }, { line: 0.9, ink: CH_GOLD.ink });
  penPart(g, CH_GOLD.light, p => { p.roundRect(x - w * 0.1, y - 0.7, w * 0.5, 1.5, 0.6); }, { line: 0.7, ink: CH_GOLD.ink });
}

// 보호막 목도리(다올 · 도담): 목을 한 바퀴 돌아 한 가닥이 뒤로 날린다
export function chMuffler(g, K, S) {
  const f = K.late;
  const r = K.run;
  chCloth(g, { ...S, base: S.shade, light: S.base, shade: S.ink }, [[-16, -64], [-23 - r * 5, -56 - r * 3], [-25 - r * 12, -45 - r * 7 + f * 0.5], [-31 - r * 20, -36 - r * 13 + f]], t => 4 + t * 2.4, { cut: 0.14, folds: [[0.1, 0.8, 0.1, 1]] });
  const o = { line: 1.2, ink: S.ink, light: S.light, lx: 0.8, ly: 1.5 };
  penPart(g, S.base, p => chCurve(p, [[-22, -72], [-24, -64.6], [-12, -57.4], [3, -54.6], [18, -57], [26.4, -64], [25.6, -72], [18, -70], [6, -65.6], [-8, -66]]), { ...o, inside: c => chTone(c, S.shade, [[-26, -67], [-12, -61], [3, -58], [16, -60.4], [28, -68], [32, -52], [-26, -50]]) });
  chInk(g, S.ink, 1.1, [[25, -67], [15, -62], [4, -60.4], [-6, -61.4]], 0.7, 0);
  chInk(g, S.ink, 0.9, [[-20, -66.6], [-12, -63.4], [-4, -63.4]], 0.7, 0);
  penPart(g, S.base, p => chCurve(p, [[-23.6, -70.6], [-17.4, -72], [-12.4, -67.4], [-12.6, -60], [-18, -56.4], [-24, -61]]), { ...o, inside: c => chTone(c, S.shade, [[-11, -70], [-15, -62], [-24, -59], [-20, -52], [-8, -54]]) });
  chInk(g, S.ink, 1, [[-12.6, -65], [-17, -64.8], [-22, -66.8]], 1, 0);
  chInk(g, S.ink, 0.9, [[-13, -62.6], [-17, -60.6], [-20, -59]], 1, 0);
}
export const CH_GUARD = Object.freeze({ base: '#ea5440', light: '#ffab90', shade: '#a02634', ink: '#561120' });

// ───────────── 별 · 달 · 등불 ─────────────
export const chStarPath = (x, y, r, rot, inner = 0.5) => p => { for (let i = 0; i < 10; i++) { const a = rot + (i / 10) * TAU; const q = i % 2 ? r * inner : r; if (i) p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else p.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } p.closePath(); };
export const chMoon = (x, y, r, rot, h = 0.62, bite = 0.44) => p => {
  const cx = x + Math.cos(rot) * r * bite;
  const cy = y + Math.sin(rot) * r * bite;
  const horn = s => [x + Math.cos(rot + h * s) * r, y + Math.sin(rot + h * s) * r];
  const q = Math.hypot(horn(1)[0] - cx, horn(1)[1] - cy);
  const a = s => Math.atan2(horn(s)[1] - cy, horn(s)[0] - cx);
  p.arc(x, y, r, rot + h, rot - h + TAU);
  p.arc(cx, cy, q, a(-1), a(1), true);
  p.closePath();
};
export function chStar(g, x, y, r, evo, rot = -Math.PI / 2) {
  chGlow(g, x, y, r * 2, '#ffd75a', evo ? 0.7 : 0.4);
  penPart(g, evo ? '#ffe85e' : '#ffd23e', chStarPath(x, y, r, rot), { shade: '#e29420', light: '#fffbdc', sx: r * 0.16, sy: r * 0.2, lx: r * 0.1, ly: r * 0.14, line: 1.6, ink: '#6e4310' });
}

// 큰 등불(원점 = 고리). w 폭 · h 키. 처마가 들린 청록 옻칠 지붕, 놋쇠 창틀, 밑에 달린 술
export function chLamp(g, w, h, o = {}) {
  const gold = o.gold;
  const M = gold ? { base: '#f8c447', light: '#fff6c0', shade: '#b8761e', ink: '#5c3410' } : { base: '#e0a03c', light: '#ffe49a', shade: '#93591c', ink: '#4a260e' };
  const R = gold ? M : { base: '#1f8f86', light: '#8cf0d8', shade: '#0d5058', ink: '#08313a' };
  const line = { line: 1.6, ink: M.ink };
  const el = o.el;
  chGlow(g, 0, h * 0.56, w * (o.grounded ? 1.4 : el ? 2.1 : 1.9), el ? el.glow : '#ffb03c', Math.min(1, (o.glow ?? 0.5) + (el ? 0.4 : 0.15)));
  penLimb(g, M.shade, 2.2, p => { p.arc(0, 1.2, 3.4, 0, TAU); }, { inner: 0 });
  // 술(바닥에 내려놓은 등불에는 없다)
  const sway = o.sway || 0;
  if (!o.grounded) penLimb(g, M.shade, 1.6, p => { p.moveTo(0, h); p.lineTo(sway * 0.4, h * 1.13); }, { inner: 0.8, ink: M.ink });
  if (!o.grounded) penPart(g, '#ff8f3a', p => { p.moveTo(sway * 0.4 - 2.6, h * 1.12); p.lineTo(sway * 0.4 + 2.6, h * 1.12); p.lineTo(sway + 4, h * 1.36); p.lineTo(sway + 1.2, h * 1.33); p.lineTo(sway - 0.4, h * 1.38); p.lineTo(sway - 4, h * 1.33); p.closePath(); }, { shade: '#c4551c', light: '#ffd08a', sx: 1.2, sy: 1, lx: 0.8, ly: 0.8, line: 1.3, ink: '#6a2a0c' });
  // 유리: 안에서 타는 빛
  penPart(g, el ? el.mid : '#ffb52e', p => { p.moveTo(-w * 0.38, h * 0.27); p.lineTo(w * 0.38, h * 0.27); p.lineTo(w * 0.44, h * 0.84); p.lineTo(-w * 0.44, h * 0.84); p.closePath(); }, {
    line: 0,
    inside: c => {
      const grad = c.createRadialGradient(0, h * 0.6, 0, 0, h * 0.6, w * 0.62);
      grad.addColorStop(0, '#fffef2'); grad.addColorStop(0.3, el ? el.core : '#fff0a8'); grad.addColorStop(0.66, el ? el.mid : '#ffc23e'); grad.addColorStop(1, el ? el.edge : '#ee7a1c');
      c.fillStyle = grad; c.fillRect(-w, 0, w * 2, h);
      c.fillStyle = '#ffffff';
      c.beginPath(); c.moveTo(0, h * 0.36); c.quadraticCurveTo(w * 0.2, h * 0.56, w * 0.13, h * 0.7); c.quadraticCurveTo(0, h * 0.82, -w * 0.13, h * 0.7); c.quadraticCurveTo(-w * 0.2, h * 0.56, 0, h * 0.36); c.fill();
    },
  });
  // 창살 · 기둥
  penLine(g, M.shade, 1.9, p => { p.moveTo(-w * 0.4, h * 0.43); p.lineTo(w * 0.4, h * 0.43); for (const k of [-0.2, 0.2]) { p.moveTo(w * k, h * 0.28); p.lineTo(w * k * 1.05, h * 0.43); } });
  for (const s of [-1, 1]) penPart(g, M.base, p => { p.moveTo(s * w * 0.32, h * 0.25); p.lineTo(s * w * 0.43, h * 0.25); p.lineTo(s * w * 0.51, h * 0.86); p.lineTo(s * w * 0.38, h * 0.86); p.closePath(); }, { shade: M.shade, sx: s > 0 ? w * 0.05 : 0, sy: 0, light: M.light, lx: w * 0.03, ly: 0, ...line });
  // 받침
  penPart(g, M.base, p => { p.roundRect(-w * 0.57, h * 0.82, w * 1.14, h * 0.13, 1.6); }, { shade: M.shade, light: M.light, sx: w * 0.12, sy: 1.6, lx: 1, ly: 1.2, ...line });
  if (!o.grounded) penPart(g, M.shade, p => { p.moveTo(-w * 0.2, h * 0.95); p.lineTo(w * 0.2, h * 0.95); p.lineTo(w * 0.09, h * 1.04); p.lineTo(-w * 0.09, h * 1.04); p.closePath(); }, { light: M.base, lx: w * 0.14, ly: 0, ...line });
  // 지붕: 처마 끝이 들렸고, 처마를 따라 놋쇠 띠가 돈다
  const roof = p => { p.moveTo(-w * 0.14, h * 0.05); p.lineTo(w * 0.14, h * 0.05); p.quadraticCurveTo(w * 0.3, h * 0.2, w * 0.72, h * 0.15); p.quadraticCurveTo(w * 0.64, h * 0.29, w * 0.52, h * 0.32); p.lineTo(-w * 0.52, h * 0.32); p.quadraticCurveTo(-w * 0.64, h * 0.29, -w * 0.72, h * 0.15); p.quadraticCurveTo(-w * 0.3, h * 0.2, -w * 0.14, h * 0.05); p.closePath(); };
  penPart(g, R.base, roof, {
    shade: R.shade, light: R.light, sx: w * 0.12, sy: h * 0.05, lx: 1.4, ly: 1.7, line: 1.7, ink: R.ink,
    inside: c => { c.strokeStyle = M.base; c.lineWidth = h * 0.12; c.beginPath(); c.moveTo(-w * 0.76, h * 0.14); c.quadraticCurveTo(-w * 0.64, h * 0.3, -w * 0.52, h * 0.33); c.lineTo(w * 0.52, h * 0.33); c.quadraticCurveTo(w * 0.64, h * 0.3, w * 0.76, h * 0.14); c.stroke(); },
  });
  penPart(g, M.base, p => { p.roundRect(-w * 0.15, h * 0.01, w * 0.3, h * 0.09, 1.2); }, { shade: M.shade, light: M.light, sx: w * 0.1, sy: 0, lx: 0.8, ly: 0.8, ...line });
  chGlow(g, 0, h * 0.6, w * 0.5, el ? el.core : '#fff0b0', 0.5);
}
// 달무리(전설): 머리 뒤에 뜬 초승달 빛
export function chHalo(g, x, y) {
  chGlow(g, x, y, 52, '#aebcff', 0.5);
  penPart(g, '#eef3ff', p => { p.arc(x, y, 39, Math.PI * 0.86, Math.PI * 1.94); p.bezierCurveTo(x + 27, y - 38, x - 28, y - 42, x - 35.4, y + 16.6); p.closePath(); }, { shade: '#aab8f4', sx: 1.4, sy: 1.6, line: 1.2, ink: '#4a55a4' });
  for (const [a, q] of [[-2.7, 3.4], [-1.57, 4.6], [-0.5, 3.4]]) penFill(g, '#fff6c8', chStarPath(x + Math.cos(a) * 44, y + Math.sin(a) * 44, q, -Math.PI / 2, 0.4));
}
