// 주민 · 보리의 손주들 · 이름 있는 이웃. 조종하는 세 사람(heroPio · heroDaol · heroDodam.js)과 같은 붓으로 그린다. 머리는 folkHead.js
// 비스듬히 오른쪽을 본다. 주민은 키 · 폭 · 모자 · 옷차림으로 한 사람씩 갈린다(옷 색만 바꾸지 않는다)
// 부르는 쪽 좌표: 원점은 발밑 가운데, 어른의 키는 모자까지 약 50. f 0~7은 한 걸음(멈춰 있으면 한 숨). 안에서는 주인공과 같은 큰 눈금(FG_K를 곱하기 전)으로 적는다
import { TAU, lerp } from '../core/math.js';
import { heroDrawDodam } from './heroDodam.js';
import { penPart, penBlob, penLimb, penShadow, penGlow } from './pen.js';
import { CH_GOLD, CH_SKIN, CH_WOOD, chCloth, chCurve, chFade, chHem, chInk, chPool, chTone } from './heroBrush.js';
import { CH_SIZE, chStage, chStride } from './heroStage.js';
import { chGrip, chKnuckle, chSleeve, chSpread } from './heroGear.js';
import { fhHead } from './folkHead.js';

const FG_K = 0.46;
const FG_KID = 0.45;
const FG_BOX = Object.freeze({ x: -78, y: -154, w: 156, h: 174 });
export const FIG_BOX = Object.freeze({ x: -36, y: -71, w: 72, h: 80.2 }); // 부르는 쪽 좌표로 적은 같은 칸
export const FIG_BEAT = 4; // 손 흔들기 · 만세는 네 장이 한 바퀴다(sprites.js가 되풀이되는 장을 굽지 않는다)
const fgRamp = (base, light, shade, ink) => Object.freeze({ base, light, shade, ink });
const fgHair = (hair, hairLight, hairShade, hairInk) => Object.freeze({ hair, hairLight, hairShade, hairDeep: hairShade, hairInk });
const fgLit = (C, sx, sy, lx = 1.2, ly = 1.6, line = 1.5) => ({ shade: C.shade, light: C.light, sx, sy, lx, ly, line, ink: C.ink });
const fgMix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

const FG_WHITE = fgHair('#f1ece6', '#ffffff', '#c3b8b8', '#675a64');
const FG_CREAM = fgRamp('#fff2dc', '#ffffff', '#d8bf9c', '#6e523c');
const FG_BOOT = fgRamp('#82503a', '#c08a66', '#543222', '#27150c');
const FG_PANTS = fgRamp('#5b4a70', '#8d7ba2', '#3f3354', '#1c1428');
const FG_IRON = fgRamp('#8791ad', '#dde4f4', '#535b78', '#232840');
const FG_RED = fgRamp('#e2503e', '#ff9c80', '#9c2a3a', '#561120');

// ───────────── 누가 누구인가 ─────────────
const FG_FOLK = Object.freeze([
  // 밀짚모자 농부: 통통하고 앞치마를 둘렀다
  { w: 1.12, h: 0.98, wear: 'apron', coat: fgRamp('#f2b94e', '#ffe49c', '#bd7f30', '#5e3614'), trim: fgRamp('#8a5a32', '#c08a56', '#5e3a1e', '#2e1a0c'), apron: fgRamp('#6f9a5a', '#a9cd88', '#486c3e', '#24391f'), cuff: FG_CREAM, hair: fgHair('#7d4e2e', '#bd8350', '#58331c', '#2e180c'), head: 'straw', hat: fgRamp('#f4d98a', '#fff6cc', '#c99c44', '#6a4716'), ear: true },
  // 털모자 청년: 마르고 키가 크다
  { w: 0.92, h: 1.12, wear: 'duffle', coat: fgRamp('#62b2ea', '#c0e6ff', '#3a7cba', '#163a62'), trim: FG_CREAM, cuff: FG_CREAM, hair: fgHair('#5a392a', '#96684c', '#3c2419', '#1e0f0a'), head: 'beanie', hat: fgRamp('#f0594a', '#ff9c86', '#b4323c', '#561120') },
  // 단발머리에 꽃: 짧은 치마
  { w: 1, h: 1, wear: 'dress', skirt: true, coat: fgRamp('#8ed070', '#dcf7b4', '#55984e', '#24492a'), trim: fgRamp('#ffe28a', '#fffbd8', '#d6a43e', '#6e4a14'), cuff: FG_CREAM, hair: fgHair('#5a3832', '#966656', '#3a2220', '#1c0e0f'), head: 'bob' },
  // 챙모자 일꾼: 어깨가 넓고 멜빵바지를 입었다
  { w: 1.14, h: 1.04, wear: 'bib', coat: fgRamp('#ee8f5e', '#ffcf9e', '#b85a34', '#5a2414'), pants: fgRamp('#4f639a', '#91a5da', '#34436e', '#161d3a'), cuff: fgRamp('#ffcf9e', '#fff0da', '#d08a5a', '#5a2414'), hair: fgHair('#493024', '#825c46', '#2e1e18', '#160d09'), head: 'cap', hat: fgRamp('#4f86ae', '#a5d0ee', '#2f5c82', '#152c44'), ear: true },
  // 두건 어르신: 작고 구부정하다
  { w: 1.04, h: 0.88, wear: 'robe', coat: fgRamp('#b58ae0', '#ead0ff', '#7a52a8', '#3a2260'), trim: FG_CREAM, sash: fgRamp('#7a52a8', '#b58ae0', '#53357c', '#271444'), hair: FG_WHITE, head: 'hood', hat: fgRamp('#f6ead0', '#ffffff', '#c9b28a', '#6e5836'), stoop: true, elder: true, near: 'cane' },
]);
const FG_NAMED = Object.freeze({
  // 빵 굽는 할머니
  bori: { w: 1.1, h: 0.9, wear: 'apron', coat: fgRamp('#9a6ab4', '#dcb6ee', '#64418a', '#2e1a44'), trim: fgRamp('#4a2e5c', '#7c5a90', '#331e42', '#180c22'), apron: fgRamp('#fff4de', '#ffffff', '#dcc4a0', '#7a5f40'), cuff: FG_CREAM, hair: FG_WHITE, head: 'kerchief', hat: fgRamp('#ee5f42', '#ffa184', '#b0383c', '#561120'), stoop: true, elder: true, near: 'basket' },
  dodam: { hero: true },
  // 북 치는 악사
  rang: { w: 1, h: 1.04, wear: 'band', coat: fgRamp('#3fa7a4', '#a8ece0', '#23747a', '#0d3a40'), trim: fgRamp('#ffd36a', '#fff4bc', '#c48a2a', '#5e3a10'), cuff: fgRamp('#ffd36a', '#fff4bc', '#c48a2a', '#5e3a10'), hair: fgHair('#5c3c30', '#9a6c56', '#3c261e', '#1e100c'), head: 'beret', hat: fgRamp('#dc3f6a', '#ff93b0', '#982658', '#4c0f30'), near: 'drum' },
  nuri: { w: 0.94, h: 0.84, wear: 'dress', skirt: true, coat: fgRamp('#ff94bc', '#ffd6e6', '#d05c8a', '#6e2448'), trim: fgRamp('#fff6f8', '#ffffff', '#e6b4c6', '#8a4a64'), cuff: FG_CREAM, hair: fgHair('#8a5036', '#cc8a62', '#633625', '#321909'), head: 'pigtail', small: 0.9 },
  // 나루의 뱃사공
  neoul: { w: 1.06, h: 1, wear: 'robe', coat: fgRamp('#4a78b0', '#a4cdf4', '#2e5282', '#132844'), trim: fgRamp('#dcaa58', '#ffe2a0', '#9a6a28', '#4a2e10'), sash: fgRamp('#dcaa58', '#ffe2a0', '#9a6a28', '#4a2e10'), hair: FG_WHITE, head: 'satgat', hat: fgRamp('#e8c676', '#fff2c0', '#b38e44', '#5e4216'), elder: true, near: 'oar' },
  // 대장장이
  moru: { w: 1.14, h: 0.96, wear: 'apron', coat: fgRamp('#85644e', '#c4a083', '#573e30', '#2a1a14'), trim: fgRamp('#4a3630', '#7c6054', '#30211e', '#160d0c'), apron: fgRamp('#54465a', '#887a90', '#383040', '#18121e'), cuff: fgRamp('#c4a083', '#e8cdb2', '#8a6a52', '#2a1a14'), hair: FG_WHITE, head: 'topknot', hat: fgRamp('#3e3950', '#767092', '#28243a', '#100e1a'), stoop: true, elder: true, near: 'lamp', far: 'tongs' },
});
// 보리의 손주 넷: 머리가 몸보다 크고 모두 붉은 목도리를 둘렀다
const FG_KIDS = Object.freeze([
  { wear: 'coat', coat: fgRamp('#ffcf48', '#fff2ae', '#d4962a', '#6e4610'), boot: fgRamp('#e2503e', '#ff9c80', '#9c2a3a', '#561120'), hair: fgHair('#7a4a30', '#b87e54', '#54301c', '#2a160b'), head: 'raincoat' },
  { wear: 'bib', coat: fgRamp('#fff2d6', '#ffffff', '#d9c09a', '#6e523c'), pants: fgRamp('#5c9cf0', '#bfe0ff', '#3869bc', '#162f60'), boot: fgRamp('#5a4262', '#8a7092', '#3a2a40', '#1a1020'), hair: fgHair('#8a5630', '#d69a62', '#623a1c', '#321a0b'), head: 'messy', ear: true },
  { wear: 'dress', skirt: true, coat: fgRamp('#ff93ba', '#ffd8e6', '#cc5a86', '#6e2448'), trim: FG_CREAM, boot: fgRamp('#94405e', '#cc7a92', '#622840', '#30101e'), hair: fgHair('#46303a', '#80606c', '#2c1d24', '#160d12'), head: 'buns' },
  { wear: 'coat', coat: fgRamp('#7ed07a', '#d6f8b8', '#489856', '#1e4a2c'), boot: fgRamp('#5a4262', '#8a7092', '#3a2a40', '#1a1020'), hair: fgHair('#56382c', '#8e6450', '#38231a', '#1c0f0a'), head: 'knit', hat: fgRamp('#ff9640', '#ffd09a', '#c4642a', '#5e2a0e') },
]);
// 보기용 도구(.work/tools)와 테스트가 한 사람씩 훑는다
export const FG_ALL = Object.freeze([...FG_FOLK.map((L, i) => [`folk${i}`, L]), ...Object.entries(FG_NAMED).filter(([, L]) => !L.hero), ...FG_KIDS.map((L, i) => [`kid${i}`, L])]);

// 손에 든 등불이 비추는 빛 · 등불이 꺼진 사람은 밤빛만 받는다
const FG_LAMPLIT = Object.freeze({
  id: 'folk',
  wash: [{ x: -52, y: 8, r: 84, color: '#5a62c8', mode: 'multiply', alpha: 0.24 }, { x: 34, y: -40, r: 66, color: '#ffb648', mode: 'soft-light', alpha: 0.6 }],
  rim: { x: 32, y: -44, r: 60, color: '#ffd89a', dx: 1, dy: -0.2, alpha: 0.7 },
});
const FG_UNLIT = Object.freeze({ id: 'dark', wash: [{ x: -40, y: 10, r: 130, color: '#5a62c8', mode: 'multiply', alpha: 0.3 }], rim: null });

// ───────────── 손등불(누구나 든다) ─────────────
// (x, y) = 고리 자리, w · h = 폭 · 키. 망루와 마을 그림도 같은 등불을 쓴다
export function figLantern(g, x, y, w, h, bright, gold = false) {
  const M = gold ? fgRamp('#f6c34c', '#fff3bc', '#b27a20', '#5c3410') : fgRamp('#a56a3a', '#e6b070', '#6a4022', '#301a0e');
  const on = bright > 0;
  const line = h * 0.07;
  const X = v => x + w * v;
  const Y = v => y + h * v;
  penLimb(g, M.shade, w * 0.1, p => { p.arc(x, Y(0.03), w * 0.25, Math.PI * 1.04, TAU * 0.98); }, { inner: line * 0.5, ink: M.ink });
  penPart(g, on ? '#ffc544' : '#5a5674', p => chCurve(p, [[X(-0.34), Y(0.24), 1], [X(0.34), Y(0.24), 1], [X(0.45), Y(0.52)], [X(0.38), Y(0.84), 1], [X(-0.38), Y(0.84), 1], [X(-0.45), Y(0.52)]]), {
    line, ink: M.ink,
    inside: c => {
      if (!on) { chInk(c, '#8d8aa8', w * 0.1, [[X(-0.24), Y(0.34)], [X(-0.3), Y(0.52)], [X(-0.24), Y(0.7)]]); return; }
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
  for (const v of [-0.2, 0.2]) chInk(g, M.shade, line * 0.9, [[X(v), Y(0.26)], [X(v * 1.3), Y(0.54)], [X(v), Y(0.84)]], 1, 1);
  const metal = { shade: M.shade, light: M.light, sx: w * 0.14, sy: h * 0.04, lx: w * 0.06, ly: h * 0.04, line, ink: M.ink };
  penPart(g, M.base, p => chCurve(p, [[X(-0.18), Y(0), 1], [X(0.18), Y(0), 1], [X(0.3), Y(0.13)], [X(0.62), Y(0.24), 1], [X(0.5), Y(0.31), 1], [X(-0.5), Y(0.31), 1], [X(-0.62), Y(0.24), 1], [X(-0.3), Y(0.13)]]), metal);
  penPart(g, M.base, p => chCurve(p, [[X(-0.48), Y(0.82), 1], [X(0.48), Y(0.82), 1], [X(0.54), Y(0.94)], [X(0.4), Y(1), 1], [X(-0.4), Y(1), 1], [X(-0.54), Y(0.94)]]), metal);
  if (on) penGlow(g, x, Y(0.55), w * 1.7, '#ffb84a', 0.46 * bright);
}

// ───────────── 옷 ─────────────
// q = { w 폭, top 어깨, hem 옷단, far 옷단의 반폭, K 걸음 }
// 종 모양 옷 한 벌: 단이 물결치고 골마다 주름이 허리로 올라간다
function fgGown(g, C, q, o = {}) {
  const { w, top, hem, K } = q;
  const far = (o.far || q.far) * w;
  const back = K.run * 3.4;
  const s = K.flap * 0.34;
  const t = K.late * 0.36;
  const tall = hem - top;
  const list = [[far - K.run + s * 0.3, hem - 0.6], 0.5, [far * 0.46, hem + 0.8], 0.5, [1.6, hem + 3.8 + s * 0.2], 0.5, [-far * 0.42, hem + 1.4 + t * 0.2], 0.5, [-far - back + t * 0.4, hem + 0.2 - K.run * 1.6 + t * 0.4]];
  const root = [0, top - 26];
  const dips = [list[2], list[6]];
  penPart(g, C.base, p => {
    p.moveTo(11.6 * w, top + 1);
    p.bezierCurveTo(16.4 * w, top + tall * 0.2, far * 0.88, hem - tall * 0.38, ...list[0]);
    chHem(p, root, list);
    p.bezierCurveTo(-far * 0.92 - back * 0.4, hem - tall * 0.38, -16.6 * w, top + tall * 0.2, -12 * w, top + 1);
    p.quadraticCurveTo(0, top - 4, 11.6 * w, top + 1);
    p.closePath();
  }, {
    line: 1.5, ink: C.ink,
    inside: c => {
      chFade(c, 0, top + 4, 0, top + 18, [[0, C.shade], [1, `${C.shade}00`]]); // 턱 그늘
      chTone(c, C.shade, [[17 * w, top - 4, 1], [11 * w, top + tall * 0.34], [far * 0.66, hem - tall * 0.24], [far * 0.6, hem + 8, 1], [far + 14, hem + 8, 1], [far + 14, top - 4, 1]], 0.8);
      for (const [x, y] of dips) chInk(c, C.shade, 5.4, [[x + 2, y + 3], [x * 0.92 + 1.4, y - tall * 0.32], [x * 0.78, y - tall * 0.62]], 1, 0);
      chInk(c, C.light, 3.4, [[-10.4 * w, top + tall * 0.16], [-14 * w, top + tall * 0.52], [-far * 0.86 - back * 0.6, hem - 5]], 0, 0);
      if (o.trim) {
        c.lineJoin = 'round';
        for (const [color, width] of [[o.trim.ink, 9.4], [o.trim.shade, 7.4], [o.trim.base, 5.6]]) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(...list[0]); chHem(c, root, list); c.stroke(); }
      }
      if (o.inside) o.inside(c);
    },
  });
  for (const [x, y] of dips) chInk(g, C.ink, 1.2, [[x, y], [x * 0.94, y - tall * 0.24], [x * 0.82, y - tall * 0.5]], 1, 0);
}
// 동그란 단추
const fgStud = (g, C, x, y, r = 1.9) => penBlob(g, C.base, x, y, r, r, 0, { shade: C.shade, light: C.light, sx: 0.7, sy: 0.9, lx: 0.4, ly: 0.5, line: 1, ink: C.ink });
const FG_WEAR = {
  coat(g, L, q) { // 비옷 · 솜옷: 앞섶에 단추 둘
    const C = L.coat;
    const { top, hem } = q;
    fgGown(g, C, q);
    chInk(g, C.ink, 1.3, [[4.4, top + 4], [5.4, (top + hem) / 2], [4.6, hem + 3]], 0.6, 0.6);
    for (const k of [0.46, 0.74]) fgStud(g, FG_CREAM, 1.4, lerp(top, hem, k), 1.8);
  },
  duffle(g, L, q) { // 떡볶이 단추를 단 외투
    const C = L.coat;
    const { w, top, hem } = q;
    fgGown(g, C, q, { trim: L.trim });
    chInk(g, C.ink, 1.3, [[4.6, top + 4], [5.8, (top + hem) / 2], [5, hem + 2]], 0.6, 0.6);
    for (const k of [0.4, 0.62, 0.84]) { const y = lerp(top, hem, k); chInk(g, C.ink, 1.4, [[0.6, y], [5.4, y + 0.8], [10.4, y]], 0.8, 0.8); penLimb(g, FG_CREAM.base, 2.6, p => { p.moveTo(1.4, y - 1.4); p.lineTo(1.6, y + 1.8); }, { inner: 0.9, ink: FG_CREAM.ink }); }
    // 목을 감싼 깃
    penPart(g, L.trim.base, p => chCurve(p, [[-13.4 * w, top + 2.4], [-11 * w, top - 3], [0, top - 4], [12 * w, top - 3], [14 * w, top + 2], [11 * w, top + 8.6], [1.6, top + 11.4], [-10.4 * w, top + 9]]), fgLit(L.trim, 1.2, 2.6));
    chInk(g, L.trim.ink, 1.1, [[2, top + 11], [1.6, top + 6], [3, top + 2]], 1, 0);
  },
  dress(g, L, q) { // 폭 넓은 치마 · 동그란 깃 · 허리 리본
    const C = L.coat;
    const T = L.trim;
    const { w, top, hem } = q;
    fgGown(g, C, q, { trim: T });
    const y = lerp(top, hem, 0.46);
    penPart(g, T.base, p => chCurve(p, [[-15 * w, y - 2.4, 1], [0, y + 1.6], [14.6 * w, y - 2.4, 1], [15.4 * w, y + 1.6, 1], [0, y + 6], [-15.8 * w, y + 1.6, 1]]), fgLit(T, 0.6, 1.6, 0.4, 1, 1.3));
    for (const s of [-1, 1]) penPart(g, T.base, p => chCurve(p, [[7, y + 2.4, 1], [7 + s * 5, y - 2.6], [7 + s * 8, y + 0.6], [7 + s * 6.4, y + 5.6]]), fgLit(T, 1, 1.4, 0.6, 0.9, 1.2));
    fgStud(g, T, 7, y + 2.2, 2);
    for (const s of [-1, 1]) penPart(g, FG_CREAM.base, p => chCurve(p, [[2 + s * 0.4, top + 6, 1], [2 + s * 4, top - 2, 1], [2 + s * 11 * w, top - 1], [2 + s * 12.6 * w, top + 4.4], [2 + s * 7.4 * w, top + 9.4]]), fgLit(FG_CREAM, 1, 1.8, 0.6, 1.1, 1.3));
  },
  bib(g, L, q) { // 셔츠와 멜빵바지
    const C = L.coat;
    const P = L.pants;
    const { w, top, hem, K } = q;
    const far = q.far * 0.9 * w;
    const y = lerp(top, hem, 0.52);
    penPart(g, C.base, p => chCurve(p, [[-12 * w, top + 1, 1], [0, top - 3], [11.6 * w, top + 1, 1], [16 * w, y - 4], [16.4 * w, y + 6, 1], [-16.8 * w, y + 6, 1], [-16.4 * w, y - 4]]), { line: 1.5, ink: C.ink, inside: c => { chFade(c, 0, top + 4, 0, top + 16, [[0, C.shade], [1, `${C.shade}00`]]); chTone(c, C.shade, [[17 * w, top - 4, 1], [11.4 * w, top + 10], [12 * w, y + 8, 1], [30, y + 8, 1], [30, top - 4, 1]], 0.8); chInk(c, C.light, 3, [[-10.6 * w, top + 5], [-13.6 * w, y - 6], [-14 * w, y + 4]], 0, 0); } });
    // 바지: 앞판에서 두 다리로 갈라진다
    const back = K.run * 2;
    penPart(g, P.base, p => chCurve(p, [[-6.4 * w, top + 8, 1], [2.4, top + 9.6], [11.2 * w, top + 7.6, 1], [12.4 * w, y - 1.6], [16 * w, y + 1.4, 1], [far, hem - 5], [far - 0.6, hem + 2.6, 1], [3.6, hem + 3.4, 1], [1.4, hem - 3, 1], [-0.8, hem + 3.4, 1], [-far - back, hem + 2.8, 1], [-far - back, hem - 5], [-16.6 * w, y + 1.4, 1], [-8.4 * w, y - 1.6]]), {
      ...fgLit(P, 3.4, 1.6, 1.4, 1.6),
      inside: c => { chTone(c, P.shade, [[1.4, hem - 12], [5, hem - 4], [4, hem + 6, 1], [-2.6, hem + 6, 1], [-1.6, hem - 4]], 0.8); chInk(c, P.light, 2.4, [[-12.4 * w, y + 4], [-14.6 * w, hem - 6]], 0, 0); },
    });
    chInk(g, P.ink, 1.2, [[1.4, hem - 3], [2, hem - 8], [2.8, y + 2]], 1, 0.3);
    // 앞주머니
    penPart(g, P.base, p => chCurve(p, [[-2.6, y - 2.4, 1], [7.8, y - 2.8, 1], [7.6, y + 4.4], [2.6, y + 7], [-2.6, y + 4.8]]), fgLit(P, 1, 1.6, 0.6, 1, 1.2));
    // 멜빵과 단추
    for (const [x0, x1] of [[-8.6, -4.6], [10.4, 9.2]]) penLimb(g, P.base, 3.4, p => { p.moveTo(x0 * w, top - 0.6); p.quadraticCurveTo(x1 * w * 1.05, top + 4, x1 * w, top + 9.4); }, { inner: 1.2, ink: P.ink, light: P.light });
    for (const x of [-4.6, 9.2]) fgStud(g, CH_GOLD, x * w, top + 10.4, 2);
  },
  robe(g, L, q) { // 깃을 엇갈려 여민 옷과 띠
    const C = L.coat;
    const T = L.trim;
    const S = L.sash;
    const { w, top, hem } = q;
    fgGown(g, C, q, { trim: T });
    // 여민 깃: 왼쪽이 위로 온다
    penPart(g, T.base, p => chCurve(p, [[11 * w, top - 1, 1], [14 * w, top + 2, 1], [7, top + 11], [1, top + 17, 1], [-1.4, top + 13.4, 1], [5, top + 7]]), fgLit(T, 0.6, 1.6, 0.6, 1, 1.3));
    penPart(g, T.base, p => chCurve(p, [[-11.6 * w, top - 1, 1], [-7.4 * w, top - 3, 1], [-1, top + 7], [8.4, top + 16.4, 1], [4.6, top + 19, 1], [-6, top + 10]]), fgLit(T, 1, 1.6, 0.6, 1, 1.3));
    const y = lerp(top, hem, 0.6);
    penPart(g, S.base, p => chCurve(p, [[-16.6 * w, y - 3, 1], [0, y + 1.4], [16 * w, y - 3, 1], [17 * w, y + 2, 1], [0, y + 7], [-17.6 * w, y + 2, 1]]), fgLit(S, 0.8, 2, 0.4, 1.1, 1.4));
    for (const [x0, x1, x2] of [[6, 4, 2.6], [8.6, 11, 11.4]]) penPart(g, S.base, p => chCurve(p, [[x0 - 1.6, y + 4, 1], [x0 + 2, y + 4, 1], [x1 + 2.6 + q.K.late * 0.12, y + 10], [x2 + 3 + q.K.late * 0.2, y + 14.4, 1], [x2 - 2 + q.K.late * 0.2, y + 15, 1], [x1 - 2, y + 10]]), fgLit(S, 0.9, 1.2, 0.5, 0.8, 1.2));
    penBlob(g, S.base, 7.6, y + 2.6, 3.4, 3.2, 0, fgLit(S, 1, 1.4, 0.6, 0.8, 1.3));
  },
  apron(g, L, q) { // 앞치마를 두른 옷
    const A = L.apron;
    const { w, top, hem } = q;
    const y = lerp(top, hem, 0.46);
    fgGown(g, L.coat, q, { trim: L.trim });
    for (const [x0, x1] of [[-8.4, -5], [11, 9.2]]) penLimb(g, A.base, 3, p => { p.moveTo(x0 * w, top - 0.6); p.quadraticCurveTo(x1 * w, top + 3, x1 * w, top + 8); }, { inner: 1.1, ink: A.ink });
    const end = hem - 3.6;
    penPart(g, A.base, p => chCurve(p, [[-6.4 * w, top + 6.4, 1], [2.2, top + 8], [10.6 * w, top + 6, 1], [11.6 * w, y, 1], [15.4 * w, (y + end) / 2], [16.2 * w, end - 1, 1], [8, end + 3], [1.6, end + 1.6], [-5, end + 3.4], [-13.4 * w, end, 1], [-12 * w, (y + end) / 2], [-7.6 * w, y, 1]]), {
      line: 1.5, ink: A.ink, light: A.light, lx: 1.2, ly: 1.4,
      inside: c => {
        chTone(c, A.shade, [[12 * w, top], [9.4 * w, y], [11 * w, end - 6], [9.6 * w, end + 8, 1], [30, end + 8, 1], [30, top, 1]], 0.8);
        chFade(c, 0, y + 1, 0, y + 8, [[0, `${A.shade}00`], [0.01, A.shade], [1, `${A.shade}00`]]); // 허리끈 밑 그늘
        chInk(c, A.shade, 3, [[1.8, end + 4], [2, end - 6], [2.4, y + 6]], 1, 0);
      },
    });
    // 허리끈과 주머니
    penPart(g, A.base, p => chCurve(p, [[-15.6 * w, y - 2, 1], [0, y + 1.4], [15.6 * w, y - 2, 1], [16 * w, y + 1.2, 1], [0, y + 4.8], [-16 * w, y + 1.2, 1]]), fgLit(A, 0.6, 1.4, 0.4, 0.9, 1.3));
    penPart(g, A.base, p => chCurve(p, [[-4.2, y + 7.4, 1], [8.6, y + 7, 1], [8.8, y + 12.4], [2.2, y + 15], [-4.4, y + 12.8]]), fgLit(A, 1, 1.6, 0.6, 1, 1.2));
  },
  band(g, L, q) { // 악사의 윗옷: 금단추 두 줄과 어깨끈
    const C = L.coat;
    const { w, top, hem } = q;
    fgGown(g, C, q, { trim: L.trim });
    chInk(g, C.ink, 1.3, [[4.4, top + 4], [5.6, (top + hem) / 2], [4.8, hem + 2]], 0.6, 0.6);
    for (const k of [0.34, 0.58]) for (const x of [-1.4, 11]) fgStud(g, L.trim, x, lerp(top, hem, k), 2);
    // 세운 깃
    for (const s of [-1, 1]) penPart(g, L.trim.base, p => chCurve(p, [[3 + s * 0.8, top + 7.4, 1], [3 + s * 3, top - 3, 1], [3 + s * 12 * w, top - 4.4], [3 + s * 11.6 * w, top + 2.6, 1]]), fgLit(L.trim, 1, 1.8, 0.6, 1.1, 1.3));
  },
};

// ───────────── 팔 · 다리 ─────────────
// 어깨 s → 팔꿈치 e → 손목 w. 손을 먼저 그리고 소매와 끝동이 손목을 덮는다. hand(g, x, y)
function fgArm(g, L, s, e, w, half, hand) {
  const C = L.wear === 'bib' || !L.sleeve ? L.coat : L.sleeve;
  const end = fgMix(e, w, 0.84);
  hand(g, w[0], w[1]);
  chSleeve(g, C, s, e, end, half, { puff: 1.08, sx: 1.8, sy: 2.4 });
  const F = L.cuff || C;
  const d = Math.hypot(w[0] - e[0], w[1] - e[1]) || 1;
  const [ux, uy] = [(w[0] - e[0]) / d, (w[1] - e[1]) / d];
  const at = (t, v) => [end[0] + ux * t - uy * v, end[1] + uy * t + ux * v];
  const r = half[2] + 0.9;
  penPart(g, F.base, p => chCurve(p, [[...at(-2.4, -r), 1], [...at(1.4, -r), 1], at(2.6, 0), [...at(1.4, r), 1], [...at(-2.4, r), 1], at(-1, 0)]), fgLit(F, 0.8, 1.3, 0.5, 0.9, 1.2));
}
// 다리 한 짝과 장화(원점 = 발목). skirt면 맨다리에 흰 양말
function fgLeg(g, L, x, hip, st, dim) {
  const B = L.boot || FG_BOOT;
  const P = L.skirt ? CH_SKIN : L.pants || FG_PANTS;
  const ax = x + st.dx;
  const ay = -8.4 - st.up;
  penLimb(g, dim ? P.shade : P.base, L.skirt ? 7 : 9.4, p => { p.moveTo(x, hip); p.lineTo(ax, ay - 2); }, { inner: 1.3, ink: P.ink });
  g.save();
  g.translate(ax, ay);
  g.rotate(st.turn);
  penPart(g, dim ? B.shade : B.base, p => chCurve(p, [[-5.2, -7.4, 1], [-5.8, -1], [-6.8, 4.2], [-6.6, 8.6, 1], [11, 8.6, 1], [11, 5], [8.2, 2.2], [4.8, 0.4], [4.4, -3], [4.6, -7.4, 1]]), {
    ...fgLit(B, 0, 0, 1.2, 1.3), shade: null, light: dim ? B.base : B.light,
    inside: c => { if (!dim) chTone(c, B.shade, [[6, -9], [1.4, -4], [1.6, 0.6], [4.4, 4], [-8, 5], [-8, 11], [14, 11], [13, 3], [8, 0]], 0.9); },
  });
  chInk(g, B.ink, 1.5, [[-6.4, 7], [2, 7.4], [11, 6.8]], 0.8, 0.8);
  if (L.skirt) penPart(g, FG_CREAM.base, p => chCurve(p, [[-5.6, -10, 1], [4.8, -10, 1], [5.2, -6.6], [0, -5.4], [-6, -6.6]]), fgLit(FG_CREAM, 1, 1.2, 0.4, 0.8, 1.2));
  else chInk(g, B.ink, 1.1, [[4.4, -4], [0, -3], [-5.4, -4.4]], 0.6, 0);
  g.restore();
}
const fgFist = (r, turn, s = 1) => (g, x, y) => chKnuckle(g, x, y, r, CH_SKIN, turn, s);
const fgOpen = (r, turn, s = 1) => (g, x, y) => chSpread(g, x, y, r, CH_SKIN, turn, s);

// ───────────── 손에 든 것 ─────────────
// 노: 자루 끝이 땅에 닿고 물갈퀴가 하늘을 본다(원점 = 쥔 손)
function fgOar(g, tilt, down) {
  const W = CH_WOOD;
  g.save();
  g.rotate(tilt);
  penLimb(g, W.base, 5.4, p => { p.moveTo(0, down); p.lineTo(0, -76); }, { inner: 1.5, ink: W.ink, light: W.light });
  penPart(g, W.base, p => chCurve(p, [[-3.4, -72, 1], [-10, -84], [-10.6, -100], [-7, -110], [0, -112.6], [7, -110], [10.6, -100], [10, -84], [3.4, -72, 1]]), { ...fgLit(W, 3, 2.4, 1.6, 2), inside: c => { chTone(c, W.shade, [[14, -116], [3, -108], [4, -90], [2, -70], [16, -70]], 0.7); chInk(c, W.light, 1.8, [[-5.6, -84], [-6.4, -96], [-4, -106]], 0, 0); } });
  chInk(g, W.ink, 1.3, [[0, -108], [0.4, -92], [0, -76]], 0.2, 1);
  for (const y of [-66, -60]) penLimb(g, '#e8dcc0', 2.6, p => { p.moveTo(-3.6, y); p.quadraticCurveTo(0, y + 1.6, 3.6, y); }, { inner: 1, ink: '#6e5a3c' });
  g.restore();
}
// 달군 쇠를 문 집게(원점 = 쥔 손)
function fgTongs(g, tilt) {
  const I = FG_IRON;
  g.save();
  g.rotate(tilt);
  for (const s of [-1, 1]) penLimb(g, s < 0 ? I.base : I.shade, 3.4, p => { p.moveTo(s * 4, 15); p.bezierCurveTo(s * 3.6, 4, s * -2.4, -4, s * -1.4, -12); p.bezierCurveTo(s * 5, -20, s * 6, -30, s * 2.6, -37); }, { inner: 1.3, ink: I.ink, light: s < 0 ? I.light : undefined });
  penBlob(g, I.light, -0.2, -11, 2, 2, 0, { line: 1.1, ink: I.ink });
  penPart(g, '#ff8a2e', p => { p.roundRect(-6.4, -48, 12.8, 12.6, 2.6); }, { shade: '#dc4a1c', light: '#fff2a8', sx: 2, sy: 2.6, lx: 1.8, ly: 2.6, line: 1.4, ink: '#6a1c0c', inside: c => chPool(c, -1, -43, 7, '#fff0a0', 0.8) });
  penGlow(g, 0, -42, 24, '#ff9a3a', 0.55);
  g.restore();
}
// 갓 구운 빵 바구니(원점 = 손잡이 가운데)
function fgBasket(g, sway) {
  const R = fgRamp('#c98d4c', '#f0c488', '#8a5a2a', '#48290f');
  const B = fgRamp('#eaa95a', '#ffdca0', '#b06a2c', '#5a2e10');
  g.save();
  g.rotate(sway);
  penLimb(g, R.shade, 2.4, p => { p.moveTo(-10, 12); p.quadraticCurveTo(-9, -1, 0, -1); p.quadraticCurveTo(9, -1, 10, 12); }, { inner: 1.1, ink: R.ink });
  penBlob(g, B.base, 5, 10, 5.6, 4.4, 0.3, fgLit(B, 1.4, 1.8, 0.9, 1.3, 1.3));
  penPart(g, B.base, p => chCurve(p, [[-10, 12], [-10.4, 6.6], [-5.6, 3], [0.4, 4], [2.6, 8.6], [1, 13]]), { ...fgLit(B, 1.4, 2, 1, 1.4, 1.3), inside: c => { for (const x of [-7, -3.4, 0.2]) chInk(c, B.shade, 1.4, [[x, 5], [x - 1, 8.6]], 0.3, 0.3); } });
  penPart(g, R.base, p => chCurve(p, [[-12, 10, 1], [0, 12.6], [12, 10, 1], [10.6, 17], [8, 22.4, 1], [0, 24], [-8, 22.4, 1], [-10.6, 17]]), {
    ...fgLit(R, 2.4, 2.4, 1.2, 1.4),
    inside: c => { for (const [y, k] of [[14.4, 0], [18, 1], [21.4, 0]]) for (let i = -3; i <= 3; i++) chInk(c, k === (i & 1) ? R.shade : R.light, 1.5, [[i * 3.8 - 1.7, y - 0.6 + Math.abs(i) * -0.2], [i * 3.8, y + 0.7], [i * 3.8 + 1.7, y - 0.6]], 0.2, 0.2); },
  });
  penLimb(g, R.base, 3, p => { p.moveTo(-11.6, 11); p.quadraticCurveTo(0, 14, 11.6, 11); }, { inner: 1.1, ink: R.ink, light: R.light });
  g.restore();
}
// 배에 멘 북(원점 = 윗면 가운데)
function fgDrum(g) {
  const C = fgRamp('#dc4a40', '#ff9684', '#94283a', '#4c1020');
  const T = fgRamp('#ffd36a', '#fff4bc', '#c48a2a', '#5e3a10');
  const S = fgRamp('#fff2d6', '#ffffff', '#dcc298', '#6e523c');
  penPart(g, C.base, p => chCurve(p, [[-14, 0, 1], [-14.4, 8], [-11.6, 15.4], [0, 18.6], [11.6, 15.4], [14.4, 8], [14, 0, 1]]), {
    ...fgLit(C, 3.4, 2.4, 1.4, 1.6),
    inside: c => { c.strokeStyle = T.base; c.lineWidth = 2; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i <= 8; i++) { const x = -14 + i * 3.5; const y = (i % 2 ? 14.6 : 3.4) + (1 - (x / 14) ** 2) * 3; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); },
  });
  penLimb(g, T.base, 2.4, p => { p.moveTo(-11.8, 14.4); p.quadraticCurveTo(0, 20.4, 11.8, 14.4); }, { inner: 1, ink: T.ink, light: T.light });
  penBlob(g, S.base, 0, 0, 14.4, 5.4, 0, { ...fgLit(S, 1.4, 1.6, 0.8, 1), ink: T.ink, inside: c => chPool(c, 0, 0.6, 6, S.shade, 0.7, 0.5) });
  penLimb(g, T.base, 1.8, p => { p.ellipse(0, 0, 14.4, 5.4, 0, 0, TAU); }, { inner: 0.9, ink: T.ink });
}

// ───────────── 한 사람 ─────────────
// 그림 한 장은 주인공처럼 따로 그린 뒤 빛을 얹어 옮긴다(chStage). 미리 굽기에서 부르면 다음 토막을 그리는 제너레이터를 돌려준다
function fgStage(g, k, paint, lit) {
  g.save();
  g.scale(k / CH_SIZE, k / CH_SIZE);
  const bake = chStage(g, paint, lit ? FG_LAMPLIT : FG_UNLIT, FG_BOX);
  if (!bake) { g.restore(); return null; }
  return (function* () { yield* bake; g.restore(); }());
}
export function figDrawPerson(g, f, moving, opts, pose, lit) {
  const L = (opts.named && FG_NAMED[opts.named]) || FG_FOLK[(opts.variant || 0) % FG_FOLK.length];
  if (L.hero) {
    // 주민으로 서 있는 도담(주인공보다 조금 작게): 같은 그림
    g.save();
    g.scale(0.76, 0.76);
    heroDrawDodam(g, f, moving, pose === 'crouch' ? 'crouch' : null, false, '');
    g.restore();
    return null;
  }
  const { w, h } = L;
  const crouch = pose === 'crouch';
  const cheer = pose === 'cheer';
  const bust = pose === 'bust'; // 얼굴 그림(portraitArt.js): 팔과 소품을 뺀다
  const small = L.small || 1;
  const walk = moving && !crouch && !cheer;
  const K = chStride(f, walk, 9.6, 7, 4.2);
  const beat = Math.sin(K.ph * 2);
  const bob = cheer ? Math.abs(Math.sin(K.ph)) * 6.4 : crouch ? 0 : K.bob * 0.8;
  const top = crouch ? -31 : -15.4 - 31.2 * h;
  const q = { w, top, hem: crouch ? -2.4 : L.skirt ? -17 : -15.4, far: crouch ? 23 : L.skirt ? 22.6 : 19.4, K };
  const hx = 1.6 + (L.stoop ? 4.8 : 0);
  const hy = top - (crouch ? 15 : 16.2) + (L.stoop ? 3.4 : 0);
  const half = [6.6, 6.2, 5.4];
  const near = L.near;
  const wide = 11.4 * w; // 어깨
  const mood = crouch ? 'call' : cheer || L.elder ? 'smile' : 'calm';
  penShadow(g, 10 * w * small, 3.4 * small, 0.4);
  const lamp = (g2, x, y, on = lit ? 1 : 0) => figLantern(g2, x, y, 15, 19.6, on);
  const paint = function* (g2) {
    g2.save();
    g2.translate(0, -bob);
    if (walk) g2.rotate(0.045);
    // 몸 뒤: 노
    const oar = [-(18.6 * w), top + (cheer ? 9 : crouch ? 12 : 17)];
    if (near === 'oar' && !bust) { g2.save(); g2.translate(...oar); fgOar(g2, -0.13 + (walk ? Math.sin(K.ph) * 0.05 : 0) - (cheer ? 0.1 : 0), -oar[1] + (cheer ? -4 : 0)); g2.restore(); }
    g2.restore();
    if (crouch) fgLegTip(g2, L, 15.4 * w);
    else {
      const hip = q.hem - bob - 2;
      fgLeg(g2, L, 7 * w, hip, K.foot(Math.PI), true);
      fgLeg(g2, L, -6.6 * w, hip, K.foot(0), false);
    }
    g2.save();
    g2.translate(0, -bob);
    if (walk) g2.rotate(0.045);
    FG_WEAR[L.wear](g2, L, q);
    yield;
    // 앞으로 뻗은 팔
    const wave = beat * 2;
    if (bust) { /* 얼굴만 */ } else if (crouch) {
      // 구조 신호: 한 팔을 높이 흔든다. 꺼진 등불은 발치에
      lamp(g2, -29 * w, -19.4, lit ? 0.6 : 0);
      fgArm(g2, L, [wide, top + 7], [25 * w, top + 5], [33 * w + wave * 1.4, top - 7], half, fgOpen(5.4, -1.2 + wave * 0.07));
      if (near === 'oar') fgArm(g2, L, [-wide, top + 7], [-22.6 * w, oar[1] + 4], [oar[0] + 2, oar[1] + 0.6], half, (g3, x, y) => chGrip(g3, x - 2, y - 0.6, 5.2, CH_SKIN, -0.13));
      else fgArm(g2, L, [-wide, top + 8], [-19 * w, -13], [-9 * w, -8.6], half, fgOpen(4.8, 0.3));
    } else {
      const drop = walk ? beat * 2 : 0;
      if (L.far === 'tongs') {
        const p = cheer ? [30 * w, top - 5 + wave] : [25 * w, top + 13 + drop];
        g2.save(); g2.translate(...p); fgTongs(g2, 0.3 + (cheer ? wave * 0.03 : 0)); g2.restore();
        fgArm(g2, L, [wide, top + 7], [20 * w, p[1] + 5], [p[0] - 3.4, p[1] + 1], half, (g3, x, y) => chGrip(g3, x + 3.4, y - 1, 5.2, CH_SKIN, 0.3));
      } else if (cheer) {
        const p = [35 * w + wave, top - 17];
        if (near === 'basket' || near === 'drum') {
          if (near === 'drum') penLimb(g2, '#f0dcae', 3.2, s => { s.moveTo(p[0] - 5, p[1] + 5); s.lineTo(p[0] + 8, p[1] - 15); }, { inner: 1.2, ink: '#6e523c', light: '#ffffff' });
          fgArm(g2, L, [wide, top + 7], [26 * w, top + 4], [p[0] - 3, p[1] + 6], half, near === 'drum' ? (g3, x, y) => chGrip(g3, x + 2, y - 3, 5, CH_SKIN, 0.5) : fgOpen(5.4, -1.14));
        } else {
          lamp(g2, p[0], p[1] + 3);
          fgArm(g2, L, [wide, top + 7], [27 * w, top + 4], [p[0] - 2.4, p[1] + 4.6], half, (g3, x, y) => chGrip(g3, x + 2, y - 3.4, 5.2, CH_SKIN, 0.2));
        }
      } else {
        const p = [26 * w, top + (near === 'drum' ? 13 : 18.6) + drop];
        lamp(g2, p[0] + 1, p[1] + 3.4);
        fgArm(g2, L, [wide, top + 7], [18.4 * w, p[1] - 0.6], [p[0] - 2.6, p[1] + 0.4], half, (g3, x, y) => chGrip(g3, x + 2.6, y - 0.4, 5.2, CH_SKIN, 0.16));
      }
      // 북은 배 앞에, 앞팔보다 뒤에
      if (near === 'drum') {
        chInk(g2, L.trim.ink, 5, [[-9 * w, top + 1], [-1, top + 11], [9, top + 17]], 1, 1);
        chInk(g2, L.trim.base, 2.8, [[-9 * w, top + 1], [-1, top + 11], [9, top + 17]], 1, 1);
        g2.save(); g2.translate(7.6, top + 19.6); g2.rotate(0.08); fgDrum(g2); g2.restore();
      }
      yield;
      // 이쪽 팔
      const swing = walk ? -Math.sin(K.ph) : 0;
      if (near === 'oar') fgArm(g2, L, [-wide, top + 7], [-22.6 * w, oar[1] + 3], [oar[0] + 2, oar[1] + 0.6], half, (g3, x, y) => chGrip(g3, x - 2, y - 0.6, 5.2, CH_SKIN, -0.13));
      else if (near === 'drum' && !cheer) {
        const hit = beat > 0 ? -5 : 0;
        penLimb(g2, '#f0dcae', 3, s => { s.moveTo(-9, top + 14 + hit * 0.4); s.lineTo(6, top + 17.6 + hit); }, { inner: 1.2, ink: '#6e523c', light: '#ffffff' });
        fgArm(g2, L, [-wide, top + 7], [-20 * w, top + 18], [-10.6, top + 15 + hit * 0.3], half, (g3, x, y) => chGrip(g3, x + 2.4, y - 0.6, 5, CH_SKIN, 1.4));
      } else if (cheer) fgArm(g2, L, [-wide, top + 7], [-25 * w, top + 4], [-32 * w - wave * 0.8, top - 9], half, fgOpen(5.4, -1.96 - wave * 0.05));
      else if (near === 'basket') {
        fgArm(g2, L, [-wide, top + 7], [-21.6 * w, top + 15.6], [-14.4 * w, top + 18.6], half, fgFist(5, 0.3));
        g2.save(); g2.translate(-20.4 * w, top + 17); fgBasket(g2, K.flap * 0.02); g2.restore();
      } else if (near === 'cane') {
        const p = [-20 * w + swing * 4, top + 17];
        penLimb(g2, CH_WOOD.base, 4.2, s => { s.moveTo(p[0] + 1.4, p[1] - 10); s.lineTo(p[0] - 3 - swing * 5, -1 + bob - Math.max(0, swing) * 4); }, { inner: 1.3, ink: CH_WOOD.ink, light: CH_WOOD.light });
        penBlob(g2, CH_WOOD.base, p[0] + 1.6, p[1] - 11.6, 4, 3.6, 0, fgLit(CH_WOOD, 1.2, 1.6, 0.8, 1.1, 1.4));
        fgArm(g2, L, [-wide, top + 7], [-19.4 * w, top + 12], [p[0] + 1, p[1] - 1], half, (g3, x, y) => chGrip(g3, x - 1, y, 5, CH_SKIN, 0.1));
      } else if (near === 'lamp') {
        lamp(g2, -20.6 * w + swing * 2, top + 21);
        fgArm(g2, L, [-wide, top + 7], [-20.4 * w, top + 12], [-20.4 * w + swing * 2, top + 18.6], half, fgFist(5.2, 1.5));
      } else fgArm(g2, L, [-wide, top + 7], [-18.6 * w + swing * 2, top + 16.4], [-16.6 * w + swing * 9, top + 24 - Math.abs(swing) * 2], half, fgFist(5, 1.3 + swing * -0.4));
    }
    yield;
    g2.translate(hx, hy);
    g2.rotate(Math.sin(K.ph) * 0.018);
    fhHead(g2, L, { mood, blink: f === 4 && !walk, sway: K.late * 0.6, low: crouch });
    g2.restore();
  };
  return fgStage(g, FG_K * small, paint, lit);
}
// 웅크린 사람의 옷단 밑으로 나온 신발 코
function fgLegTip(g, L, x) {
  fgLeg(g, L, x, -12, { dx: 0, up: 0, turn: 0 }, false);
}

export function figDrawKid(g, f, moving, variant, pose, lit) {
  const L = FG_KIDS[(variant || 0) % FG_KIDS.length];
  const crouch = pose === 'crouch';
  const cheer = pose === 'cheer';
  const walk = moving && !crouch && !cheer;
  const K = chStride(f, walk, 9, 7.4, 5.2);
  const beat = Math.sin(K.ph * 2);
  const bob = crouch ? 0 : cheer ? Math.abs(Math.sin(K.ph)) * 6.4 : K.bob;
  const breath = crouch ? Math.sin(K.ph) * 0.8 : 0;
  const top = crouch ? -25 : -37;
  const w = 0.86;
  const q = { w, top, hem: crouch ? -1.6 : L.skirt ? -13.6 : -11.6, far: crouch ? 24 : L.skirt ? 24 : 20.6, K };
  const hy = (crouch ? -39 : -54) - breath;
  const half = [5.4, 5.2, 4.8];
  const wide = 10;
  penShadow(g, crouch ? 10.4 : 9, 3.2, 0.4);
  const paint = function* (g2) {
    if (crouch) {
      // 무릎을 끌어안고 웅크렸다. 꺼진 등불은 곁에
      figLantern(g2, 27, -16.6, 12.6, 16, 0);
      fgLegTip(g2, L, 9);
    } else {
      const hip = q.hem - bob - 2;
      fgLeg(g2, L, 6.6, hip, K.foot(Math.PI), true);
      fgLeg(g2, L, -5.6, hip, K.foot(0), false);
    }
    g2.save();
    g2.translate(0, -bob);
    FG_WEAR[L.wear](g2, L, q);
    yield;
    if (crouch) {
      fgArm(g2, L, [wide, top + 7], [18, -9.6], [2, -6.4], half, () => {});
      fgArm(g2, L, [-wide, top + 7], [-18, -10.6], [-2.6, -7.4], half, fgOpen(4.6, 0.12));
    } else if (cheer) {
      fgArm(g2, L, [wide, top + 6], [23, top + 3], [33 + beat * 1.4, top - 7], half, fgOpen(4.8, -1.16 + beat * 0.08));
      fgArm(g2, L, [-wide, top + 6], [-23, top + 3], [-32 - beat * 1.4, top - 7], half, fgOpen(4.8, -1.98 - beat * 0.08));
    } else {
      const drop = walk ? beat * 2 : 0;
      const p = [21.6, top + 14 + drop];
      figLantern(g2, p[0] + 1, p[1] + 3, 12.6, 16, lit ? 1 : 0);
      fgArm(g2, L, [wide, top + 6], [16, p[1] + 0.4], [p[0] - 2.4, p[1] + 0.4], half, (g3, x, y) => chGrip(g3, x + 2.4, y - 0.4, 4.6, CH_SKIN, 0.16));
      const swing = walk ? -Math.sin(K.ph) : 0;
      fgArm(g2, L, [-wide, top + 6], [-16.4 + swing * 2, top + 13.6], [-15.4 + swing * 8, top + 20 - Math.abs(swing) * 2], half, fgFist(4.5, 1.3 - swing * 0.4));
    }
    yield;
    // 붉은 목도리(할머니가 떠 준 것)
    const r = K.run;
    chCloth(g2, FG_RED, [[-9, hy + 23], [-19 - r * 5, hy + 28 - r * 2], [-25 - r * 9, hy + 35 - r * 6 + K.late * 0.5]], t => 3.6 + t * 1.6, { cut: 0.2, line: 1.4 });
    penPart(g2, FG_RED.base, p => chCurve(p, [[-15, hy + 17], [-15.4, hy + 23.4], [-6, hy + 29], [4, hy + 30.4], [13, hy + 28], [18.6, hy + 22], [18, hy + 16], [2, hy + 20]]), { ...fgLit(FG_RED, 1.4, 3), inside: c => { for (const x of [-9, -2, 5, 12]) chInk(c, FG_RED.shade, 1.6, [[x + 2, hy + 19], [x, hy + 24], [x - 1, hy + 31]], 0.2, 0.2); } });
    g2.translate(1.4, hy);
    g2.rotate(Math.sin(K.ph) * 0.02);
    fhHead(g2, L, { mood: crouch ? 'sad' : cheer ? 'smile' : 'calm', blink: f === 4 && !walk, sway: K.late * 0.6 });
    g2.restore();
  };
  return fgStage(g, FG_KID, paint, lit);
}
