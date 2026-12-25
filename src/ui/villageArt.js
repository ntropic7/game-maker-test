// v0.21 마을 그림(아트): 등대 마을의 밤. UI 팀 마을 화면 위쪽(세로 폰 너비 × 약 220px)에 그린다. 설계: afterlight-v021-growth.md §1·§2.5·§6·§8.
// drawVillage(ctx, w, h, { people, buildings: { training, forge, tower }, t })
//   - ctx: UI 캔버스(기기 배율이 걸려 있어도 된다: 변환의 a값으로 배율을 읽어 또렷하게 굽는다). w·h는 CSS px.
//   - 마을 식구(people)가 늘면 불 켜진 집이 4채 → 24채로 는다(제곱근 곡선이라 처음 몇 판에도 눈에 띈다). 불이 아직 안 켜진 집터는
//     어두운 빈집으로 남아 "더 밝힐 곳"이 보인다(구한 사람이 마을을 다시 밝힌다, 설계 D1).
//   - 열린 건물(훈련장·대장간·망루)은 불이 켜지고, 잠긴 건물은 불 꺼진 실루엣이다.
//   - 잔잔한 움직임: 등대 빛줄기, 별 반짝임, 창 불빛 일렁임, 굴뚝 연기, 반딧불, 대장간 불티, 훈련장 횃불.
//   - t: 초(없으면 performance.now). 글자는 넣지 않는다(이름·수는 UI가 쓴다).
// 성능: 하늘·산·집·건물(움직이지 않는 것)은 크기·배율·집 수·건물 상태가 바뀔 때만 한 장으로 굽고, 프레임마다 움직이는 것만 그 위에 그린다.
// 그림은 판 안과 같은 코드(sprites.js의 집·등대·과수 나무)를 작게 써서 "같은 마을"로 읽히게 했다.
import { TAU, clamp } from '../core/math.js';
import { spriteSpec } from '../render/sprites.js';
import { glowSprite } from '../render/particles.js';
import { penBlob, penDot, penFigure, penFill, penGlow, penLimb, penLine, penOnly, penPart, penShadow } from '../render/pen.js';
import { figLantern } from '../render/figureArt.js';
import { heroHammerHead } from '../render/heroDodam.js';
import { vsNight } from '../render/vistaArt.js';

const VA_HOUSES = 24;
// 집터: [가로 비율, 세로 비율, 배율, 켜지는 순서]. 뒷줄이 작고 앞줄이 크다. 켜지는 순서는 등대 가까운 가운데에서 바깥으로.
const VA_SLOTS = [
  // 뒷줄(언덕 위)
  [0.05, 0.585, 0.3, 20], [0.13, 0.575, 0.3, 14], [0.21, 0.58, 0.3, 9], [0.29, 0.57, 0.3, 6], [0.37, 0.575, 0.3, 4], [0.45, 0.565, 0.3, 7], [0.53, 0.575, 0.3, 11], [0.61, 0.57, 0.3, 16],
  // 가운데 줄
  [0.09, 0.71, 0.38, 18], [0.19, 0.7, 0.38, 12], [0.3, 0.705, 0.38, 2], [0.41, 0.695, 0.38, 0], [0.52, 0.7, 0.38, 1], [0.63, 0.705, 0.38, 5], [0.73, 0.72, 0.38, 10],
  // 앞줄
  [0.22, 0.875, 0.46, 13], [0.33, 0.885, 0.46, 3], [0.44, 0.875, 0.46, 8], [0.67, 0.89, 0.46, 15], [0.78, 0.9, 0.46, 19],
  // 가장자리(마지막에 켜진다)
  [0.03, 0.7, 0.36, 21], [0.955, 0.7, 0.34, 22], [0.93, 0.9, 0.44, 23], [0.915, 0.565, 0.28, 17],
];
const VA_FIREFLIES = 14;

// 집터 가로 자리: 집(지붕 폭 약 ±39 × 배율)이 그림 가장자리에서 잘리지 않게 안쪽으로 당긴다(오른쪽 끝 집이 잘리던 문제)
function vaSlotX(slot, w) {
  const half = 39 * 1.05 * slot[2] + 3;
  return clamp(slot[0] * w, half, w - half);
}

function vaHash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// 식구 수 → 불 켜진 집 수(4~24). UI가 "불 켜진 집 {n}채" 읽기 도우미에 같은 값을 쓸 수 있다.
export function vaLitHouses(people) {
  const p = clamp(Number(people) || 0, 0, 1000);
  return clamp(4 + Math.round(20 * Math.sqrt(p / 1000)), 4, VA_HOUSES);
}

let vaCache = null; // { key, canvas, lit: [집터 번호…], w, h, scale }
let vaTemp = null; // 빈집을 어둡게 덮을 때 쓰는 작은 캔버스

// 판 안 그림(sprites.js) 하나를 발밑 (x, y)에 scale로 그린다
function vaSprite(g, kind, x, y, scale, opts) {
  const spec = spriteSpec(kind);
  if (!spec) return;
  g.save();
  g.translate(x, y);
  g.scale(spec.art * scale, spec.art * scale);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  spec.draw(g, 0, opts);
  g.restore();
}

// 불 꺼진 것(빈집 · 아직 못 연 건물): 따로 그린 뒤 밤빛으로 덮어 어둡게(필터 없이, 모든 브라우저에서 같게). W · H = 원래 크기의 상자
function vaDark(g, draw, x, y, scale, px, W, H) {
  const need = Math.ceil(W * scale * px) + 2;
  const needH = Math.ceil(H * scale * px) + 2;
  if (!vaTemp || vaTemp.width < need || vaTemp.height < needH) {
    vaTemp = document.createElement('canvas');
    vaTemp.width = Math.max(need, 64);
    vaTemp.height = Math.max(needH, 64);
  }
  const c = vaTemp.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, vaTemp.width, vaTemp.height);
  c.scale(px, px);
  draw(c, (W / 2) * scale, (H - 8) * scale);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = 'rgba(12,18,44,0.66)';
  c.fillRect(0, 0, vaTemp.width, vaTemp.height);
  g.drawImage(vaTemp, 0, 0, need, needH, x - (W / 2) * scale, y - (H - 8) * scale, need / px, needH / px);
}
const vaDarkHouse = (g, x, y, scale, variant, px) => vaDark(g, (c, cx, cy) => vaSprite(c, 'house', cx, cy, scale, { variant, lit: 0 }), x, y, scale, px, 100, 92);

// ── 건물 셋(마을 그림 전용). v0.29: 판 안 집(propArt.js)과 같은 붓. 작아도 갈리게 저마다 큰 물건 하나를 내세운다:
// 훈련장 = 문 앞의 큰 북, 대장간 = 지붕 위의 큰 망치와 화덕, 망루 = 높은 다리 위의 등롱. 원점은 발밑 가운데 ──
const VA_WOOD = Object.freeze({ base: '#8f6242', light: '#c4925f', shade: '#573625' });
const VA_STONE = Object.freeze({ base: '#8b92aa', light: '#ccd4e6', shade: '#535a78' });
const VA_TWO = Object.freeze([-1, 1]);
const vaPost = (g, x, top, w) => penPart(g, VA_WOOD.base, p => { p.rect(x - w / 2, top, w, -top); }, { shade: VA_WOOD.shade, light: VA_WOOD.light, sx: w * 0.36, sy: 0, lx: w * 0.16, ly: 0 });
// 추녀가 들린 지붕(가운데 x, 처마 높이 y, 반폭 w, 높이 h)
function vaRoof(g, x, y, w, h, base, shade, light) {
  penPart(g, base, p => {
    p.moveTo(x - w, y + 1);
    p.quadraticCurveTo(x - w * 0.62, y - h * 0.24, x - w * 0.44, y - h * 0.9);
    p.quadraticCurveTo(x, y - h * 1.12, x + w * 0.44, y - h * 0.9);
    p.quadraticCurveTo(x + w * 0.62, y - h * 0.24, x + w, y + 1);
    p.quadraticCurveTo(x, y - h * 0.2, x - w, y + 1);
    p.closePath();
  }, {
    shade, light, sx: w * 0.14, sy: 2, lx: 1.4, ly: 2,
    inside: c => {
      c.strokeStyle = shade;
      c.lineWidth = 1.2;
      c.globalAlpha = 0.8;
      c.beginPath();
      for (let i = -4; i <= 4; i++) { c.moveTo(x + i * w * 0.1, y - h * 1.05); c.quadraticCurveTo(x + i * w * 0.13, y - h * 0.5, x + i * w * 0.23, y + 2); }
      c.stroke();
      c.globalAlpha = 1;
    },
  });
}
function vaTraining(g) {
  penShadow(g, 46, 9, 0.44, 2, 1);
  penFill(g, '#8a7668', p => { p.ellipse(0, 0, 42, 7.4, 0, 0, TAU); });
  penFigure(g, () => {
    // 문: 기둥 둘 · 지붕 · 늘어뜨린 깃발
    for (const k of VA_TWO) vaPost(g, k * 31, -50, 6.4);
    penPart(g, VA_WOOD.base, p => { p.rect(-37, -47, 74, 6); }, { shade: VA_WOOD.shade, light: VA_WOOD.light, sx: 0, sy: 2, lx: 0, ly: 1.2 });
    vaRoof(g, 0, -50, 46, 17, '#d2563f', '#8e2c38', '#ff9a78');
    for (const [k, c, d] of [[-1, '#3fa7a4', '#1f6a70'], [1, '#eab94e', '#a0701f']]) penPart(g, c, p => { p.moveTo(k * 21 - 5, -42); p.lineTo(k * 21 + 5, -42); p.lineTo(k * 21 + 5, -20); p.lineTo(k * 21, -24); p.lineTo(k * 21 - 5, -20); p.closePath(); }, { shade: d, sx: 1.6, sy: 0 });
    // 과녁
    vaPost(g, 27, -16, 3.4);
    penPart(g, '#f0dca8', p => { p.arc(27, -18, 9, 0, TAU); }, { shade: '#b8904e', light: '#fff6d8', sx: 2, sy: 2, lx: 1, ly: 1 });
    penLine(g, '#d8443e', 2.2, p => { p.arc(27, -18, 5.4, 0, TAU); });
    penDot(g, '#d8443e', 27, -18, 2);
    // 큰 북과 받침
    for (const k of VA_TWO) penLimb(g, VA_WOOD.base, 4, p => { p.moveTo(-6 - k * 13, 0); p.lineTo(-6 + k * 10, -20); }, { light: VA_WOOD.light });
    penPart(g, '#d8443e', p => { p.ellipse(-3, -24, 19, 17, 0, 0, TAU); }, { shade: '#8c2434', light: '#ff9080', sx: 4, sy: 3, lx: 1.4, ly: 2 });
    penBlob(g, '#fff0d2', -8, -24, 14, 15.4, 0, { shade: '#d8bc90', light: '#ffffff', sx: 2, sy: 2.4, lx: 1.2, ly: 1.4 });
    penOnly(() => {
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.2; penDot(g, '#a8721c', -8 + Math.cos(a) * 12.4, -24 + Math.sin(a) * 13.6, 0.9); }
      penFill(g, '#d8443e', p => { p.arc(-8, -24, 6.4, Math.PI * 0.75, Math.PI * 1.75); p.arc(-8 + 2.26, -24 - 2.26, 3.2, Math.PI * 1.75, Math.PI * 0.75, true); p.arc(-8 - 2.26, -24 + 2.26, 3.2, Math.PI * 1.75, Math.PI * 0.75); });
      penFill(g, '#2f6fc4', p => { p.arc(-8, -24, 6.4, Math.PI * 1.75, Math.PI * 0.75); p.arc(-8 - 2.26, -24 + 2.26, 3.2, Math.PI * 0.75, Math.PI * 1.75, true); p.arc(-8 + 2.26, -24 - 2.26, 3.2, Math.PI * 0.75, Math.PI * 1.75); });
    });
    // 횃불대(불꽃은 움직이는 층)
    for (const k of VA_TWO) { vaPost(g, k * 41, -30, 3.4); penPart(g, '#59627a', p => { p.moveTo(k * 41 - 4.4, -34); p.lineTo(k * 41 + 4.4, -34); p.lineTo(k * 41 + 2.6, -28); p.lineTo(k * 41 - 2.6, -28); p.closePath(); }, { shade: '#323950', light: '#a5b1cc', sx: 1.4, sy: 0, lx: 0.8, ly: 0 }); }
  }, 2);
}
function vaForge(g) {
  penShadow(g, 46, 9, 0.46, 3, 1);
  penFigure(g, () => {
    // 큰 굴뚝
    penPart(g, VA_STONE.base, p => { p.moveTo(15, -84); p.lineTo(29, -84); p.lineTo(31, -30); p.lineTo(13, -30); p.closePath(); }, { shade: VA_STONE.shade, light: VA_STONE.light, sx: 4, sy: 0, lx: 1.6, ly: 0, inside: c => { c.strokeStyle = VA_STONE.shade; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < 6; i++) { c.moveTo(12, -80 + i * 8); c.lineTo(32, -80 + i * 8); } c.stroke(); } });
    penPart(g, VA_STONE.light, p => { p.rect(12.4, -88, 19.2, 5); }, { shade: VA_STONE.base, sx: 3, sy: 1.4 });
    // 벽: 돌벽
    penPart(g, '#a08a80', p => { p.rect(-32, -36, 64, 36); }, { shade: '#65535c', light: '#d8c4b0', sx: 6, sy: 0, lx: 1.6, ly: 0, inside: c => { c.fillStyle = 'rgba(70,52,66,0.45)'; for (let row = 0; row < 5; row++) for (let i = -4; i < 5; i++) c.fillRect(i * 15 + (row % 2) * 7.5, -7 - row * 8, 11, 1.3); } });
    // 화덕이 보이는 넓은 문
    penPart(g, '#3a1a1c', p => { p.moveTo(-25, 0); p.lineTo(-25, -18); p.quadraticCurveTo(-25, -31, -11, -31); p.quadraticCurveTo(3, -31, 3, -18); p.lineTo(3, 0); p.closePath(); }, {
      inside: c => {
        c.fillStyle = '#ff7a22'; c.beginPath(); c.ellipse(-11, -2, 13, 19, 0, 0, TAU); c.fill();
        c.fillStyle = '#ffb63e'; c.beginPath(); c.ellipse(-11, 0, 9.4, 15, 0, 0, TAU); c.fill();
        c.fillStyle = '#fff2b0'; c.beginPath(); c.ellipse(-11, 1, 5, 9, 0, 0, TAU); c.fill();
      },
    });
    // 모루 그림자(불 앞)
    penPart(g, '#3c4258', p => { p.moveTo(-20, -11); p.lineTo(-3, -11); p.quadraticCurveTo(-1, -8, -7, -7.4); p.lineTo(-8, -3); p.lineTo(-5, 0); p.lineTo(-17, 0); p.lineTo(-14, -3); p.lineTo(-14.6, -7); p.quadraticCurveTo(-20, -7.4, -20, -11); p.closePath(); }, { light: '#8d9abf', lx: 0.6, ly: 1.2 });
    // 창
    penPart(g, '#ffc95e', p => { p.rect(12, -25, 13, 12); }, { light: '#fff3c4', lx: 2.4, ly: 2.4 });
    penLine(g, '#573625', 1.4, p => { p.moveTo(18.5, -25); p.lineTo(18.5, -13); p.moveTo(12, -19); p.lineTo(25, -19); });
    vaRoof(g, 0, -34, 44, 27, '#56688e', '#2c3a5e', '#9db4d8');
    // 지붕 위 간판: 큰 망치
    g.save();
    g.translate(-12, -66);
    g.rotate(-0.5);
    penLimb(g, VA_WOOD.base, 4.4, p => { p.moveTo(0, 0); p.lineTo(0, 25); }, { light: VA_WOOD.light });
    heroHammerHead(g, 0.56, 0);
    g.restore();
    // 물통
    penPart(g, VA_WOOD.base, p => { p.moveTo(33, -13); p.lineTo(46, -13); p.lineTo(44.4, 0); p.lineTo(34.6, 0); p.closePath(); }, { shade: VA_WOOD.shade, light: VA_WOOD.light, sx: 3, sy: 0, lx: 1.2, ly: 0 });
    penBlob(g, '#5f9cd0', 39.5, -13, 6.6, 2.4, 0, { light: '#c4e6ff', lx: 1, ly: 0.8 });
  }, 2);
  penGlow(g, -11, -10, 30, '#ff8a2e', 0.5);
}
function vaTower(g) {
  penShadow(g, 26, 6.4, 0.44, 2, 1);
  penFigure(g, () => {
    // 다리 넷과 버팀
    for (const k of VA_TWO) penLimb(g, VA_WOOD.shade, 4, p => { p.moveTo(k * 9, -2); p.lineTo(k * 6, -62); }, { inner: 0.6 });
    for (const [a, b] of [[-6, -32], [-32, -58]]) for (const k of VA_TWO) penLimb(g, VA_WOOD.base, 2.8, p => { p.moveTo(-k * 14.6, a); p.lineTo(k * 12, b); }, { light: VA_WOOD.light, inner: 0.6 });
    for (const k of VA_TWO) penLimb(g, VA_WOOD.base, 5, p => { p.moveTo(k * 17, 0); p.lineTo(k * 11, -62); }, { light: VA_WOOD.light });
    // 망대와 난간
    penPart(g, VA_WOOD.base, p => { p.rect(-21, -66, 42, 6.4); }, { shade: VA_WOOD.shade, light: VA_WOOD.light, sx: 0, sy: 2.2, lx: 0, ly: 1.4 });
    for (const k of VA_TWO) vaPostAt(g, k * 15, -92, -66, 4);
    penPart(g, '#3d2430', p => { p.rect(-13, -90, 26, 24); }, { line: 0 });
    // 큰 등롱
    figLantern(g, 0, -89, 15, 20, 1, true);
    for (const x of [-17, -8.5, 0, 8.5, 17]) vaPostAt(g, x, -76, -66, 2.6);
    penPart(g, VA_WOOD.light, p => { p.rect(-20.4, -78, 40.8, 3.4); }, { shade: VA_WOOD.base, sx: 0, sy: 1.4 });
    vaRoof(g, 0, -91, 27, 17, '#3fae9c', '#1f6a6c', '#a8f2dc');
    penLimb(g, VA_WOOD.base, 2.4, p => { p.moveTo(0, -108); p.lineTo(0, -126); }, { inner: 0.6 });
    penPart(g, '#e2503e', p => { p.moveTo(1, -126); p.quadraticCurveTo(10, -128, 20, -122); p.quadraticCurveTo(12, -118, 1, -115.6); p.closePath(); }, { shade: '#96263a', light: '#ff9c80', sx: 0, sy: 2.4, lx: 0, ly: 1.4 });
  }, 2);
  penGlow(g, 0, -80, 26, '#ffc45a', 0.5);
}
const vaPostAt = (g, x, top, bottom, w) => penPart(g, VA_WOOD.base, p => { p.rect(x - w / 2, top, w, bottom - top); }, { shade: VA_WOOD.shade, light: VA_WOOD.light, sx: w * 0.36, sy: 0, lx: w * 0.16, ly: 0 });
// 건물 하나를 발밑 (x, y)에. 아직 못 열었으면 불 꺼진 그림자로
const VA_BUILD = Object.freeze({ training: Object.freeze([vaTraining, 104, 92]), forge: Object.freeze([vaForge, 104, 108]), tower: Object.freeze([vaTower, 70, 144]) });
function vaBuilding(g, kind, x, y, s, open, px) {
  const [draw, W, H] = VA_BUILD[kind];
  const put = (c, cx, cy) => { c.save(); c.translate(cx, cy); c.scale(s, s); draw(c); c.restore(); };
  if (open) put(g, x, y);
  else vaDark(g, put, x, y, s, px, W, H);
}

// 움직이지 않는 층(하늘·별 바탕·달·산·언덕·길·집·건물·등대)을 한 장으로 굽는다
function vaBake(w, h, px, litN, open) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * px));
  canvas.height = Math.max(1, Math.round(h * px));
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  // 하늘 · 달 · 산 · 솔숲 · 풀밭(이야기 · 시작 화면과 같은 풍경)
  vsNight(g, w, h, 0, { px, ground: 0.5, moon: [0.12, 0.42, 15], seed: 5 });
  // 등대로 가는 흙길(앞 가운데 → 오른쪽 언덕)
  g.strokeStyle = '#2a5059';
  g.lineWidth = 13;
  g.beginPath();
  g.moveTo(w * 0.52, h);
  g.bezierCurveTo(w * 0.58, h * 0.88, w * 0.74, h * 0.82, w * 0.84, h * 0.66);
  g.stroke();
  g.strokeStyle = '#7a7586';
  g.lineWidth = 9.4;
  g.beginPath();
  g.moveTo(w * 0.52, h);
  g.bezierCurveTo(w * 0.58, h * 0.88, w * 0.74, h * 0.82, w * 0.84, h * 0.66);
  g.stroke();
  g.strokeStyle = '#8d8696';
  g.lineWidth = 3.4;
  g.stroke();
  // 집·건물·나무를 뒤에서 앞으로(세로 자리 순서)
  const items = [];
  VA_SLOTS.forEach((slot, i) => items.push({ y: slot[1], i, kind: 'house' }));
  items.push({ y: 0.56, kind: 'tower' });
  items.push({ y: 0.9, kind: 'training' });
  items.push({ y: 0.905, kind: 'forge' });
  items.push({ y: 0.6, kind: 'tree', x: 0.7 });
  items.push({ y: 0.97, kind: 'tree', x: 0.07 });
  items.push({ y: 0.66, kind: 'lighthouse' });
  items.sort((a, b) => a.y - b.y);
  const litSet = new Set();
  const order = VA_SLOTS.map((slot, i) => [slot[3], i]).sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < litN; k++) litSet.add(order[k][1]);
  for (const it of items) {
    if (it.kind === 'house') {
      const [, fy, sc] = VA_SLOTS[it.i];
      const x = vaSlotX(VA_SLOTS[it.i], w);
      const y = fy * h;
      const variant = Math.floor(vaHash(it.i, 9) * 4);
      if (litSet.has(it.i)) vaSprite(g, 'house', x, y, sc, { variant, lit: 2 + Math.floor(vaHash(it.i, 4) * 3) });
      else vaDarkHouse(g, x, y, sc, variant, px);
    } else if (it.kind === 'tower') {
      vaBuilding(g, 'tower', w * 0.665, h * 0.58, 0.44, open.tower, px);
      // 열린 건물 앞에는 건물지기(구해 온 주민)가 서 있다: 망루 보리 할머니 · 훈련장 랑 · 대장간 모루
      if (open.tower) vaSprite(g, 'villager', w * 0.665 + 17, h * 0.6, 0.46, { named: 'bori', pose: 'idle', lit: 1 });
    } else if (it.kind === 'training') {
      vaBuilding(g, 'training', w * 0.12, h * 0.9, 0.66, open.training, px);
      if (open.training) vaSprite(g, 'villager', w * 0.12 + 32, h * 0.95, 0.6, { named: 'rang', pose: 'walk', lit: 1 });
    } else if (it.kind === 'forge') {
      vaBuilding(g, 'forge', w * 0.56, h * 0.92, 0.64, open.forge, px);
      if (open.forge) vaSprite(g, 'villager', w * 0.56 - 33, h * 0.96, 0.6, { named: 'moru', pose: 'idle', lit: 1 });
    } else if (it.kind === 'tree') vaSprite(g, 'tree', it.x * w, it.y * h, 0.5, { variant: it.x > 0.5 ? 1 : 2 });
    else if (it.kind === 'lighthouse') vaSprite(g, 'tower', w * 0.86, h * 0.66, 0.52, {});
  }
  // 앞쪽 풀숲 띠(아래 가장자리를 부드럽게)
  const grass = g.createLinearGradient(0, h * 0.9, 0, h);
  grass.addColorStop(0, 'rgba(20,32,34,0)');
  grass.addColorStop(1, 'rgba(14,22,26,0.85)');
  g.fillStyle = grass;
  g.fillRect(0, h * 0.9, w, h * 0.1);
  return { canvas, lit: [...litSet] };
}

// 움직이는 층: 등대 빛줄기, 별 반짝임, 창 불빛 일렁임, 굴뚝 연기, 반딧불, 대장간 불티, 훈련장 횃불, 망루 등롱
function vaLive(ctx, w, h, t, lit, open) {
  ctx.save();
  // 등대 빛줄기(천천히 돈다)
  const lx = w * 0.86;
  const ly = h * 0.66 - 116 * 0.52;
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 2; i++) {
    const a = t * 0.6 + i * Math.PI;
    const len = w * 0.9;
    const c = Math.cos(a);
    const s = Math.sin(a) * 0.45;
    const grad = ctx.createLinearGradient(lx, ly, lx + c * len, ly + s * len);
    grad.addColorStop(0, 'rgba(255,240,200,0.32)');
    grad.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + Math.cos(a - 0.12) * len, ly + Math.sin(a - 0.12) * len * 0.45);
    ctx.lineTo(lx + Math.cos(a + 0.12) * len, ly + Math.sin(a + 0.12) * len * 0.45);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 0.85;
  ctx.drawImage(glowSprite('#fff0c0'), lx - 14, ly - 14, 28, 28);
  ctx.globalAlpha = 0.25;
  ctx.drawImage(glowSprite('#9ff0dc', 128), lx - 46, ly - 30, 92, 92);
  // 별 반짝임(몇 개만 번갈아)
  const star = glowSprite('#e8f0ff');
  for (let i = 0; i < 9; i++) {
    const k = (t * 0.35 + vaHash(i, 21)) % 1;
    if (k > 0.25) continue;
    const a = Math.sin((k / 0.25) * Math.PI);
    const sx = vaHash(i, 22) * w;
    const sy = vaHash(i, 23) * h * 0.45;
    ctx.globalAlpha = a;
    ctx.drawImage(star, sx - 3, sy - 3, 6, 6);
  }
  // 불 켜진 집: 창 불빛 일렁임 + 굴뚝 연기(앞쪽 몇 채만)
  const warm = glowSprite('#ffcf7a');
  let smokes = 0;
  for (const i of lit) {
    const [, fy, sc] = VA_SLOTS[i];
    const x = vaSlotX(VA_SLOTS[i], w);
    const y = fy * h;
    const fl = 0.55 + 0.25 * Math.sin(t * (2 + vaHash(i, 5) * 2) + i) + 0.1 * Math.sin(t * 7.3 + i * 2);
    ctx.globalAlpha = fl * 0.5;
    const r = 26 * sc * 1.05;
    ctx.drawImage(warm, x - r, y - 30 * sc * 1.05 - r * 0.6, r * 2, r * 1.6);
    if (sc >= 0.38 && smokes < 9) {
      smokes++;
      ctx.globalCompositeOperation = 'source-over';
      const cx = x + 18 * sc * 1.05;
      const cy = y - 72 * sc * 1.05;
      for (let j = 0; j < 3; j++) {
        const k = (t * 0.22 + j / 3 + vaHash(i, 6)) % 1;
        ctx.globalAlpha = 0.22 * (1 - k);
        ctx.fillStyle = '#a8b0c4';
        ctx.beginPath();
        ctx.arc(cx + Math.sin(t * 0.8 + j + i) * 3 * k + k * 6, cy - k * 22, 2 + k * 4, 0, TAU);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'screen';
    }
  }
  // 대장간: 화덕 불빛 맥박 + 굴뚝 연기 + 오르는 불티
  const fxp = w * 0.56;
  const fyp = h * 0.92;
  if (open.forge) {
    ctx.globalAlpha = 0.45 + 0.2 * Math.sin(t * 5.3);
    ctx.drawImage(glowSprite('#ff9a3a', 128), fxp - 29, fyp - 28, 44, 40);
    for (let j = 0; j < 6; j++) {
      const k = (t * 0.7 + j / 6) % 1;
      ctx.globalAlpha = 1 - k;
      const sx = fxp + 14 + Math.sin(t * 3 + j * 1.7) * 3 * k;
      const sy = fyp - 56 - k * 26;
      ctx.drawImage(glowSprite('#ffb45a'), sx - 2, sy - 2, 4, 4);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let j = 0; j < 3; j++) {
      const k = (t * 0.25 + j / 3) % 1;
      ctx.globalAlpha = 0.28 * (1 - k);
      ctx.fillStyle = '#9aa0b0';
      ctx.beginPath();
      ctx.arc(fxp + 14 + k * 8, fyp - 58 - k * 26, 2.4 + k * 5, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'screen';
  }
  // 훈련장 횃불 둘
  if (open.training) {
    const tx = w * 0.12;
    const ty = h * 0.9;
    for (const dx of [-41, 41]) {
      const fx = tx + dx * 0.66;
      const fy = ty - 36 * 0.66;
      const fl = 0.75 + 0.25 * Math.sin(t * 11 + dx);
      ctx.globalAlpha = 0.6 * fl;
      ctx.drawImage(glowSprite('#ffb45a'), fx - 9, fy - 12, 18, 18);
      ctx.globalAlpha = fl;
      ctx.drawImage(glowSprite('#fff0c0'), fx - 2.5, fy - 5, 5, 6);
    }
  }
  // 망루 등롱
  if (open.tower) {
    const tx = w * 0.665;
    const ty = h * 0.58 - 80 * 0.44;
    ctx.globalAlpha = 0.6 + 0.2 * Math.sin(t * 2.4);
    ctx.drawImage(glowSprite('#ffcf7a'), tx - 10, ty - 10, 20, 20);
  }
  // 반딧불: 언덕 위를 느리게 떠돈다
  const fly = glowSprite('#d8ff8a');
  for (let i = 0; i < VA_FIREFLIES; i++) {
    const bx = vaHash(i, 31) * w;
    const by = h * (0.55 + vaHash(i, 32) * 0.4);
    const x = bx + Math.sin(t * (0.3 + vaHash(i, 33) * 0.4) + i) * 18;
    const y = by + Math.sin(t * (0.5 + vaHash(i, 34) * 0.5) + i * 2) * 8;
    const blink = 0.5 + 0.5 * Math.sin(t * (1.6 + vaHash(i, 35) * 2) + i * 3);
    ctx.globalAlpha = 0.25 + 0.65 * blink;
    ctx.drawImage(fly, x - 3, y - 3, 6, 6);
  }
  ctx.restore();
}

// UI가 부른다. 매 프레임 불러도 된다(굽기는 값이 바뀔 때만).
export function drawVillage(ctx, w, h, opts = {}) {
  if (!(w > 0) || !(h > 0)) return;
  const b = opts.buildings || {};
  const open = { training: Boolean(b.training), forge: Boolean(b.forge), tower: Boolean(b.tower) };
  const litN = vaLitHouses(opts.people);
  let px = 1;
  try {
    const m = ctx.getTransform();
    px = clamp(Math.hypot(m.a, m.b) || 1, 1, 3);
  } catch {
    px = 1;
  }
  const key = `${Math.round(w)}x${Math.round(h)}@${px}|${litN}|${open.training ? 1 : 0}${open.forge ? 1 : 0}${open.tower ? 1 : 0}`;
  if (!vaCache || vaCache.key !== key) {
    const baked = vaBake(w, h, px, litN, open);
    vaCache = { key, canvas: baked.canvas, lit: baked.lit };
  }
  const t = typeof opts.t === 'number' ? opts.t : performance.now() / 1000;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(vaCache.canvas, 0, 0, w, h);
  vaLive(ctx, w, h, t, vaCache.lit, open);
  ctx.restore();
}
