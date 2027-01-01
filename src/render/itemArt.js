// v0.29 주울 것 · 켤 것의 그림(설계 docs/art/afterlight-v029-art-direction.md §4): 빛 방울 · 주먹밥 · 자석 · 폭탄 · 빛 주머니 · 상자 ·
// 등롱 기둥 · 봉인함 · 부엉이 둥지. 전부 한 번 구워 두고 drawImage만 한다(언제 어떻게 뜨는지는 pickupsFx · sealFx가 정한다).
// 규칙: ① 주울 것은 밝은 몸 + 굵은 먹선 + 왼쪽 위 빛 — 몹(어두운 몸 + 빛나는 눈)과 한눈에 갈린다
//       ② 빨강은 적의 공격 색이라 몸 색으로 쓰지 않는다(자석은 남색, 폭탄은 보랏빛 공)
//       ③ 빛 방울은 더하기로 번지는 점이 아니라 테가 있는 물방울이다: 밝아진 땅과 효과 위에서도 낱개로 보인다
import { TAU } from '../core/math.js';
import { penBlob, penDot, penFigure, penFill, penLimb, penLine, penOnly, penPart, penShadow } from './pen.js';

const IT_PX = 4;

function itCanvas(w, h, px = IT_PX) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  return { canvas, g };
}
function itStar(g, x, y, r, inner = 0.46, turn = -Math.PI / 2) {
  for (let i = 0; i < 10; i++) {
    const q = i % 2 ? r * inner : r;
    const a = turn + (i * Math.PI) / 5;
    if (i) g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    else g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath();
}
function itHeart(g, x, y, s) {
  g.moveTo(x, y + s * 0.95);
  g.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.95, y - s * 1.2, x, y - s * 0.38);
  g.bezierCurveTo(x + s * 0.95, y - s * 1.2, x + s * 1.5, y - s * 0.1, x, y + s * 0.95);
  g.closePath();
}
function itDrop(g, x, y, r, tall = 1.8) {
  g.moveTo(x, y - r * tall);
  g.bezierCurveTo(x + r * 0.34, y - r * 1.12, x + r, y - r * 0.62, x + r, y);
  g.arc(x, y, r, 0, Math.PI);
  g.bezierCurveTo(x - r, y - r * 0.62, x - r * 0.34, y - r * 1.12, x, y - r * tall);
  g.closePath();
}

// ── 빛 방울(경험치): 값이 클수록 크고, 색이 민트 → 하늘 → 금 → 주황 → 하얗게 달아오른 빛으로 바뀐다 ──
// v0.40 가장 큰 방울은 분홍이었다. 분홍 테는 적이라는 뜻이 되었으므로(pen.js) 주울 것은 분홍을 쓰지 않는다
// [둘레 · 밝은 색 · 가운데 · 그늘 · 테 · 번짐]
const IT_MOTE_TONE = [
  ['#ffffff', '#b4ffe2', '#46d6ae', '#0b3a3e', '#8dffd8'],
  ['#f4fcff', '#7fd0ff', '#3a86e6', '#122c5e', '#6cc8ff'],
  ['#fff8d0', '#ffd042', '#e0891c', '#5c2f0c', '#ffc94a'],
  ['#fff0cc', '#ff9e3e', '#d25a1c', '#571f0c', '#ff9a3a'],
  ['#ffffff', '#fff3c4', '#ffc65a', '#6a3a0e', '#ffe9a6'],
];
const IT_MOTE_R = [3.4, 3.9, 4.5, 5.3, 6.6];
export const IT_MOTE_BOX = [15, 17, 20, 24, 32]; // 그리는 한 변(월드 단위)
const itMoteCache = [];
export function itMoteSprite(tier) {
  if (itMoteCache[tier]) return itMoteCache[tier];
  const S = IT_MOTE_BOX[tier];
  const { canvas, g } = itCanvas(S, S, 5);
  const [hi, mid, low, edge, glow] = IT_MOTE_TONE[tier];
  const r = IT_MOTE_R[tier];
  g.translate(S / 2, S / 2 + r * 0.36);
  const halo = g.createRadialGradient(0, -r * 0.3, r * 0.6, 0, -r * 0.3, S / 2);
  halo.addColorStop(0, `${glow}78`);
  halo.addColorStop(0.55, `${glow}26`);
  halo.addColorStop(1, `${glow}00`);
  g.fillStyle = halo;
  g.fillRect(-S / 2, -S, S, S * 2);
  if (tier >= 4) {
    // 큰 방울: 네 갈래 빛살(대장이 떨군 것)
    g.fillStyle = '#fffdf2';
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4 + TAU / 8;
      g.beginPath();
      g.moveTo(Math.cos(a - 0.3) * r, -r * 0.3 + Math.sin(a - 0.3) * r);
      g.lineTo(Math.cos(a) * r * 2.1, -r * 0.3 + Math.sin(a) * r * 2.1);
      g.lineTo(Math.cos(a + 0.3) * r, -r * 0.3 + Math.sin(a + 0.3) * r);
      g.fill();
    }
  }
  g.beginPath();
  itDrop(g, 0, 0, r + 1.15, 1.72);
  g.fillStyle = edge;
  g.fill();
  penPart(g, mid, p => itDrop(p, 0, 0, r), { shade: low, light: hi, sx: r * 0.34, sy: r * 0.42, lx: r * 0.24, ly: r * 0.2, line: 0 });
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(-r * 0.36, -r * 0.3, r * 0.24, r * 0.38, 0.5, 0, TAU);
  g.fill();
  if (tier >= 2) {
    g.fillStyle = hi;
    g.beginPath();
    itStar(g, r * 0.16, r * 0.22, r * 0.52);
    g.fill();
  }
  itMoteCache[tier] = canvas;
  return canvas;
}

// 네 갈래 반짝임(주울 것이 가끔 번쩍인다) · 작은 하트(주먹밥을 먹을 때 떠오른다)
const itSmall = {};
export function itGlintSprite() {
  if (itSmall.glint) return itSmall.glint;
  const { canvas, g } = itCanvas(16, 16, 6);
  g.translate(8, 8);
  const star = (R, w) => {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? w : R;
      const a = (i * TAU) / 8;
      if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
  };
  star(7.6, 2.1);
  g.fillStyle = 'rgba(255,214,110,0.75)';
  g.fill();
  star(6, 1.5);
  g.fillStyle = '#fffdf0';
  g.fill();
  itSmall.glint = canvas;
  return canvas;
}
export function itHeartSprite() {
  if (itSmall.heart) return itSmall.heart;
  const { canvas, g } = itCanvas(16, 16, 6);
  g.translate(8, 8);
  penFigure(g, () => penPart(g, '#ff6f9c', p => itHeart(p, 0, 0.2, 4.7), { shade: '#c93c78', light: '#ffc3d6', sx: 1.5, sy: 1.5, lx: 0.9, ly: 1, line: 0 }), 1.3);
  itSmall.heart = canvas;
  return canvas;
}

// 엽전: 네모 구멍 뚫린 놋쇠 동전(대장 · 황금 도둑이 떨군다)
export function itCoinSprite() {
  if (itSmall.coin) return itSmall.coin;
  const { canvas, g } = itCanvas(18, 18, 5);
  g.translate(9, 9);
  penFigure(g, () => {
    penBlob(g, '#ffc53a', 0, 0, 6.6, 6.6, 0, { shade: '#c9791c', light: '#fff2ac', sx: 1.8, sy: 2, lx: 1, ly: 1.1, line: 0 });
    penLine(g, '#b4691a', 0.9, p => p.arc(0, 0, 4.7, 0, TAU));
    penOnly(() => penPart(g, '#4a2412', p => p.rect(-1.9, -1.9, 3.8, 3.8), { line: 0.8 }));
  }, 1.4);
  itSmall.coin = canvas;
  return canvas;
}

// ── 땅 물건(34×36, 발밑 = 아래 가운데에서 4 위) ──
export const IT_ITEM_W = 34;
export const IT_ITEM_H = 36;
export const IT_ITEM_FOOT = 32;
function itRice(g) {
  penPart(g, '#fff5e2', p => {
    p.moveTo(-1.8, -21.6);
    p.quadraticCurveTo(0.6, -24, 3.2, -21);
    p.quadraticCurveTo(8.4, -13.4, 11, -6.4);
    p.quadraticCurveTo(12, -1.4, 7.4, -1);
    p.lineTo(-7.6, -1);
    p.quadraticCurveTo(-12.4, -1.6, -11, -6.6);
    p.quadraticCurveTo(-7.4, -14.4, -1.8, -21.6);
    p.closePath();
  }, {
    shade: '#d9bfae', light: '#ffffff', sx: 2.8, sy: 2.2,
    inside: q => {
      // 김 띠
      q.fillStyle = '#23463d';
      q.fillRect(-6.6, -7.6, 13.4, 8);
      q.fillStyle = '#3f6e58';
      q.fillRect(-6.6, -7.6, 13.4, 1.3);
      q.fillStyle = 'rgba(12,24,28,0.45)';
      q.fillRect(3.4, -6.4, 3.4, 7);
    },
  });
  penDot(g, '#2a1a2c', -3.5, -12, 1.25, 1.6);
  penDot(g, '#2a1a2c', 3.5, -12, 1.25, 1.6);
  penDot(g, '#ffffff', -3.9, -12.6, 0.45);
  penDot(g, '#ffffff', 3.1, -12.6, 0.45);
  penDot(g, '#ff9db0', -6, -9.8, 1.5, 0.9);
  penDot(g, '#ff9db0', 6, -9.8, 1.5, 0.9);
  penLine(g, '#2a1a2c', 1, p => p.arc(0, -11, 1.7, 0.25, Math.PI - 0.25));
  // 하트: 몸을 채우는 것
  penPart(g, '#ff6f9c', p => itHeart(p, 9.4, -21.4, 4.1), { shade: '#c93c78', light: '#ffc3d6', sx: 1.4, sy: 1.4, lx: 0.8, ly: 0.9, line: 0.7 });
}
function itMagnet(g) {
  g.save();
  g.translate(0, -13);
  g.rotate(-0.42);
  const horse = p => {
    p.moveTo(-10, -8);
    p.lineTo(-10, 1.4);
    p.arc(0, 1.4, 10, Math.PI, 0, true);
    p.lineTo(10, -8);
    p.lineTo(4, -8);
    p.lineTo(4, 1.2);
    p.arc(0, 1.2, 4, 0, Math.PI);
    p.lineTo(-4, -8);
    p.closePath();
  };
  penPart(g, '#5a74ee', horse, {
    shade: '#3a3fae', light: '#a9bcff', sx: 1.8, sy: 2.2,
    inside: q => {
      q.fillStyle = '#f6efdf';
      q.fillRect(-10, -8.4, 20, 4.6);
      q.fillStyle = '#c4b6c4';
      q.fillRect(-5.6, -8.4, 1.8, 4.6);
      q.fillRect(8.2, -8.4, 1.8, 4.6);
      q.fillStyle = 'rgba(21,12,29,0.8)';
      q.fillRect(-10, -4.1, 20, 0.9);
    },
  });
  penOnly(() => {
    for (const x of [-7, 7]) penLine(g, '#8ff5e4', 1.5, p => { p.moveTo(x - 1.6, -11); p.lineTo(x + 1, -12.6); p.lineTo(x - 0.6, -14); p.lineTo(x + 1.8, -15.8); });
  });
  g.restore();
}
function itBomb(g) {
  penLimb(g, '#e6cf9c', 1.8, p => { p.moveTo(3.6, -19.4); p.quadraticCurveTo(6, -24.6, 10.4, -22.6); }, { inner: 0.7 });
  penPart(g, '#e2a744', p => { p.moveTo(0.4, -20.8); p.lineTo(6.6, -18.2); p.lineTo(5.2, -14.8); p.lineTo(-1, -17.4); p.closePath(); }, { shade: '#a86a24', light: '#ffe29a', sx: 1, sy: 1.2, lx: 0.7, ly: 0.7, line: 0.8 });
  penBlob(g, '#5a4a9c', -0.6, -9.6, 9.6, 9.2, 0, { shade: '#33265f', light: '#9c88e4', sx: 3.2, sy: 3.4, lx: 1.4, ly: 1.5 });
  penDot(g, 'rgba(255,255,255,0.85)', -5, -14, 1.5, 2.3, 0.7);
  penPart(g, '#ffd23f', p => itStar(p, 0.4, -8.8, 5.2), { shade: '#e09a24', light: '#fff3b0', sx: 1, sy: 1.2, lx: 0.6, ly: 0.7, line: 0.8 });
}
function itPouch(g) {
  // 주둥이로 넘치는 빛 방울
  for (const [x, y, r] of [[-4.6, -18.6, 2.6], [4.4, -18.8, 2.4], [0, -21.2, 3.2]]) {
    penPart(g, '#5fe8c6', p => itDrop(p, x, y, r, 1.7), { shade: '#23a68e', light: '#dcfff4', sx: 0.9, sy: 1, lx: 0.7, ly: 0.6, line: 0.8 });
  }
  penPart(g, '#4a92cc', p => {
    p.moveTo(-6.4, -17.2);
    p.quadraticCurveTo(0, -14.6, 6.4, -17.2);
    p.lineTo(4.6, -13.2);
    p.quadraticCurveTo(12, -8.6, 10.6, -4.2);
    p.quadraticCurveTo(9.2, -0.8, 0, -0.8);
    p.quadraticCurveTo(-9.2, -0.8, -10.6, -4.2);
    p.quadraticCurveTo(-12, -8.6, -4.6, -13.2);
    p.closePath();
  }, { shade: '#2c5a9a', light: '#9ed4ff', sx: 2.8, sy: 2.6 });
  penLimb(g, '#ffd23f', 2, p => { p.moveTo(-5.2, -13.4); p.quadraticCurveTo(0, -11.6, 5.2, -13.4); }, { inner: 0.6 });
  penLimb(g, '#ffd23f', 1.3, p => { p.moveTo(1.6, -12.4); p.quadraticCurveTo(5.2, -10, 4, -7.2); }, { inner: 0.5 });
  penPart(g, '#fff0a8', p => itStar(p, -1.8, -6.2, 3.4), { line: 0.6 });
}
const IT_DRAW = { heal: itRice, magnet: itMagnet, bomb: itBomb, pouch: itPouch };
export const IT_KINDS = Object.keys(IT_DRAW);
const itItemCache = {};
export function itItemSprite(kind) {
  if (itItemCache[kind]) return itItemCache[kind];
  const { canvas, g } = itCanvas(IT_ITEM_W, IT_ITEM_H);
  g.translate(IT_ITEM_W / 2, IT_ITEM_FOOT);
  penFigure(g, () => (IT_DRAW[kind] || itPouch)(g), 1.9);
  itItemCache[kind] = canvas;
  return canvas;
}

// ── 상자(52×48, 발밑 = 아래 가운데에서 5 위). gold: 금빛 테 + 보랏빛 판 + 보석. open: 뚜껑이 젖혀지고 안에서 빛이 넘친다 ──
export const IT_CHEST_W = 52;
export const IT_CHEST_H = 48;
export const IT_CHEST_FOOT = 43;
const IT_WOOD = { panel: '#c47f45', panelHi: '#f2b878', panelLow: '#874b2e', line: '#6d3a24', band: '#9db0d2', bandHi: '#e6f0ff', bandLow: '#5c6b96' };
const IT_GOLD = { panel: '#7b4cc0', panelHi: '#b58cf0', panelLow: '#4c2a86', line: '#3a1c68', band: '#ffcb3d', bandHi: '#fff4b4', bandLow: '#c97a1c' };
function itChestBody(g, t) {
  for (const x of [-13.4, 13.4]) penPart(g, t.band, p => p.roundRect(x - 2.6, -2.6, 5.2, 4, 1.2), { shade: t.bandLow, line: 0.8 });
  penPart(g, t.panel, p => p.roundRect(-16, -16, 32, 16, 2), {
    shade: t.panelLow, light: t.panelHi, sx: 3, sy: 3.4, lx: 1.2, ly: 1.4,
    inside: q => {
      q.strokeStyle = t.line;
      q.lineWidth = 1;
      q.beginPath();
      q.moveTo(-16, -10.6);
      q.lineTo(16, -10.6);
      q.moveTo(-16, -5.4);
      q.lineTo(16, -5.4);
      q.stroke();
    },
  });
  penPart(g, t.band, p => p.roundRect(-17, -3.8, 34, 4, 1.2), { shade: t.bandLow, light: t.bandHi, sx: 0, sy: 1.4, lx: 0, ly: 0.9, line: 0.8 });
  for (const x of [-10.6, 10.6]) penPart(g, t.band, p => p.rect(x - 2.2, -16, 4.4, 16), { shade: t.bandLow, light: t.bandHi, sx: 1.4, sy: 0, lx: 0.9, ly: 0, line: 0.8 });
  for (const x of [-10.6, 10.6]) for (const y of [-12.4, -2]) penDot(g, t.line, x, y, 0.85);
}
function itChestLock(g, gold) {
  if (gold) {
    penPart(g, '#ffcb3d', p => p.ellipse(0, -14.6, 5.8, 6.2, 0, 0, TAU), { shade: '#c97a1c', light: '#fff4b4', sx: 1.6, sy: 1.8 });
    penPart(g, '#58d8ff', p => { p.moveTo(0, -18.8); p.lineTo(3.6, -14.6); p.lineTo(0, -10.2); p.lineTo(-3.6, -14.6); p.closePath(); }, { shade: '#2a86d4', light: '#e0fbff', sx: 1.5, sy: 1.5, lx: 0.9, ly: 0.9, line: 0.8 });
    return;
  }
  penPart(g, '#ffd23f', p => p.roundRect(-4.2, -19, 8.4, 9.4, 2.4), { shade: '#d08a1e', light: '#fff4b0', sx: 1.5, sy: 1.7, lx: 0.9, ly: 1, line: 0.9 });
  penDot(g, '#4a2412', 0, -15.2, 1.4);
  penFill(g, '#4a2412', p => { p.moveTo(-0.8, -15); p.lineTo(0.8, -15); p.lineTo(1.3, -11.6); p.lineTo(-1.3, -11.6); p.closePath(); });
}
function itChestShut(g, gold, t) {
  itChestBody(g, t);
  const lid = p => { p.moveTo(-17, -15.6); p.bezierCurveTo(-17.6, -27.4, -9.6, -30.6, 0, -30.6); p.bezierCurveTo(9.6, -30.6, 17.6, -27.4, 17, -15.6); p.closePath(); };
  penPart(g, t.panel, lid, {
    shade: t.panelLow, light: t.panelHi, sx: 3.4, sy: 2.6, lx: 1.5, ly: 2,
    inside: q => {
      q.strokeStyle = t.line;
      q.lineWidth = 1;
      q.beginPath();
      q.moveTo(-17, -21.6);
      q.quadraticCurveTo(0, -23.6, 17, -21.6);
      q.stroke();
      // 쇠띠 두 줄(뚜껑의 둥근 모양을 따라 휜다)
      for (const x of [-10.6, 10.6]) {
        q.fillStyle = 'rgba(21,12,29,0.8)';
        q.fillRect(x - 3, -31, 6, 16);
        q.fillStyle = t.band;
        q.fillRect(x - 2.2, -31, 4.4, 16);
        q.fillStyle = t.bandHi;
        q.fillRect(x - 2.2, -31, 1, 16);
        q.fillStyle = t.bandLow;
        q.fillRect(x + 1, -31, 1.2, 16);
      }
    },
  });
  // 뚜껑 테두리 띠와 틈으로 새는 빛
  penPart(g, t.band, p => p.roundRect(-18, -18.4, 36, 4.2, 1.6), { shade: t.bandLow, light: t.bandHi, sx: 0, sy: 1.5, lx: 0, ly: 1, line: 0.9 });
  penLine(g, gold ? '#fffbe0' : '#ffe9a0', 1.3, p => { p.moveTo(-15.4, -13.7); p.lineTo(15.4, -13.7); });
  if (gold) itCrown(g, t);
  itChestLock(g, gold);
}
function itCrown(g, t) {
  penPart(g, t.band, p => {
    p.moveTo(-6.4, -28.8);
    p.lineTo(-8, -34.4);
    p.lineTo(-3.4, -32);
    p.lineTo(0, -36.6);
    p.lineTo(3.4, -32);
    p.lineTo(8, -34.4);
    p.lineTo(6.4, -28.8);
    p.closePath();
  }, { shade: t.bandLow, light: t.bandHi, sx: 1.6, sy: 1.6, lx: 0.9, ly: 0.9, line: 0.8 });
}
function itChestOpen(g, gold, t) {
  // 젖혀진 뚜껑(안쪽이 보인다)
  const lid = p => { p.moveTo(-16.4, -16); p.lineTo(-17.4, -28.4); p.quadraticCurveTo(-16, -36.4, 0, -36.4); p.quadraticCurveTo(16, -36.4, 17.4, -28.4); p.lineTo(16.4, -16); p.closePath(); };
  penPart(g, t.band, lid, {
    shade: t.bandLow, light: t.bandHi, sx: 2, sy: 0, lx: 1.4, ly: 1.4,
    inside: q => {
      q.fillStyle = t.panelLow;
      q.beginPath();
      q.moveTo(-13.4, -15);
      q.lineTo(-14.2, -28);
      q.quadraticCurveTo(-13, -33.4, 0, -33.4);
      q.quadraticCurveTo(13, -33.4, 14.2, -28);
      q.lineTo(13.4, -15);
      q.closePath();
      q.fill();
      const lit = q.createRadialGradient(0, -16, 1, 0, -16, 18);
      lit.addColorStop(0, gold ? '#fff6c0' : '#ffe9a0');
      lit.addColorStop(0.5, gold ? 'rgba(255,210,90,0.65)' : 'rgba(255,190,90,0.55)');
      lit.addColorStop(1, 'rgba(255,180,80,0)');
      q.fillStyle = lit;
      q.fillRect(-18, -36, 36, 22);
    },
  });
  penBlob(g, '#fff3b8', 0, -16.4, 15.4, 4.6, 0, { shade: '#ffc04a', sx: 0, sy: 2.4, line: 0.9 });
  itChestBody(g, t);
  itChestLock(g, gold);
}
const itChestCache = {};
export function itChestSprite(gold, open) {
  const key = (gold ? 2 : 0) + (open ? 1 : 0);
  if (itChestCache[key]) return itChestCache[key];
  const { canvas, g } = itCanvas(IT_CHEST_W, IT_CHEST_H);
  itChestInto(g, gold, open);
  itChestCache[key] = canvas;
  return canvas;
}
function itChestInto(g, gold, open) {
  g.translate(IT_CHEST_W / 2, IT_CHEST_FOOT);
  penShadow(g, 19, 4.8, 0.42, 1.6, 0.6);
  penFigure(g, () => (open ? itChestOpen : itChestShut)(g, gold, gold ? IT_GOLD : IT_WOOD), 2.1);
}
// 상자를 여는 창에 띄우는 큰 그림(판의 상자는 작게 구워 크게 늘리면 흐리다)
export function itChestLarge(gold, open) {
  const { canvas, g } = itCanvas(IT_CHEST_W, IT_CHEST_H, IT_PX * 2);
  itChestInto(g, gold, open);
  return canvas;
}

// ── 등롱 기둥(48×82, 발밑 = 왼쪽에서 18 · 아래에서 6): 돌 받침 + 휘어진 나무 기둥 + 큰 종이 등롱 ──
export const IT_LANTERN = { w: 48, h: 82, ox: 18, oy: 76, lx: 12.4, ly: -42 };
function itLanternPost(g, lit) {
  penPart(g, '#7f86a4', p => p.roundRect(-9, -5.4, 18, 6, 2.2), { shade: '#50557a', light: '#b7bfd8', sx: 2.4, sy: 2 });
  penPart(g, '#8d94b0', p => p.roundRect(-6.4, -9.4, 12.8, 4.8, 1.8), { shade: '#585d82', light: '#c3cbe0', sx: 2, sy: 1.6 });
  penLimb(g, '#8a5a3c', 4, p => { p.moveTo(0, -9); p.quadraticCurveTo(-2.4, -34, 0.6, -57); }, { light: '#c48a58', inner: 0.8 });
  penLimb(g, '#8a5a3c', 3.2, p => { p.moveTo(-3.6, -55.4); p.quadraticCurveTo(5, -61.4, 13.4, -56.8); }, { light: '#c48a58', inner: 0.8 });
  penPart(g, '#ffcb3d', p => p.ellipse(0.4, -60.6, 2.8, 2.6, 0, 0, TAU), { shade: '#c97a1c', light: '#fff4b4', sx: 0.9, sy: 0.9, lx: 0.6, ly: 0.6, line: 0.8 });
  penLimb(g, '#d9c08a', 1, p => { p.moveTo(12.4, -56.6); p.lineTo(12.4, -52); }, { inner: 0.5 });
  const { lx, ly } = IT_LANTERN;
  const paper = lit ? null : '#8f89aa';
  let fill = paper;
  if (lit) {
    fill = g.createRadialGradient(lx - 1.6, ly - 1.6, 1, lx, ly, 11);
    fill.addColorStop(0, '#fffbe2');
    fill.addColorStop(0.45, '#ffdc74');
    fill.addColorStop(1, '#ff9a3a');
  }
  const o = lit ? { shade: '#f07a2a', sx: 2.2, sy: 2.4 } : { shade: '#5d5680', light: '#c2bdd6', sx: 2.8, sy: 2.8 };
  penPart(g, fill, p => p.ellipse(lx, ly, 9.4, 9.8, 0, 0, TAU), {
    ...o,
    inside: q => {
      q.strokeStyle = lit ? 'rgba(178,74,22,0.6)' : 'rgba(44,36,72,0.6)';
      q.lineWidth = 0.9;
      q.beginPath();
      q.ellipse(lx, ly, 5.6, 9.8, 0, 0, TAU);
      q.moveTo(lx, ly - 9.8);
      q.lineTo(lx, ly + 9.8);
      q.stroke();
    },
  });
  for (const [y, w] of [[-10.6, 5.6], [9, 5]]) penPart(g, lit ? '#a5522c' : '#5b4a5e', p => p.roundRect(lx - w, ly + y - 1, w * 2, 3, 1.2), { shade: lit ? '#6d2f20' : '#3c3046', light: lit ? '#e08a4c' : '#8a7690', sx: 1.4, sy: 1, lx: 0.8, ly: 0.8, line: 0.8 });
  penLimb(g, lit ? '#ffcb3d' : '#8a7690', 1.7, p => { p.moveTo(lx, ly + 12.4); p.lineTo(lx, ly + 17.4); }, { inner: 0.6 });
}
const itLanternCache = [null, null];
export function itLanternSprite(lit) {
  const key = lit ? 1 : 0;
  if (itLanternCache[key]) return itLanternCache[key];
  const { canvas, g } = itCanvas(IT_LANTERN.w, IT_LANTERN.h);
  g.translate(IT_LANTERN.ox, IT_LANTERN.oy);
  penShadow(g, 12.4, 3.8, 0.4, 2, 0.4);
  penFigure(g, () => itLanternPost(g, lit), 2);
  itLanternCache[key] = canvas;
  return canvas;
}

// ── 봉인함(40×40, 발밑 = 아래 가운데에서 5 위): 보랏빛 옻칠 함을 흰 부적 두 장이 묶는다. 가운데 보석이 무기 임자의 색 ──
export const IT_SEAL_W = 40;
export const IT_SEAL_H = 40;
export const IT_SEAL_FOOT = 35;
const itSealCache = {};
export function itSealSprite(legend, gem) {
  const key = `${legend ? 1 : 0}${gem}`;
  if (itSealCache[key]) return itSealCache[key];
  const { canvas, g } = itCanvas(IT_SEAL_W, IT_SEAL_H);
  g.translate(IT_SEAL_W / 2, IT_SEAL_FOOT);
  const box = legend ? ['#ffcb3d', '#fff4b4', '#c97a1c'] : ['#8453b0', '#bd92e2', '#52307c'];
  const trim = legend ? ['#fff3c4', '#ffffff', '#dba24a'] : ['#e6b356', '#ffe6a4', '#a06a26'];
  penFigure(g, () => {
    penPart(g, box[0], p => p.roundRect(-13, -19, 26, 18.4, 2.4), { shade: box[2], light: box[1], sx: 3, sy: 3.2 });
    penPart(g, box[0], p => { p.moveTo(-15, -18); p.lineTo(-12.4, -26); p.quadraticCurveTo(0, -28.6, 12.4, -26); p.lineTo(15, -18); p.closePath(); }, { shade: box[2], light: box[1], sx: 3, sy: 2.4 });
    for (const s of [-1, 1]) penPart(g, trim[0], p => { p.moveTo(s * 13, -0.6); p.lineTo(s * 13, -7); p.lineTo(s * 7, -0.6); p.closePath(); }, { shade: trim[2], light: trim[1], sx: 0.8, sy: 0.9, lx: 0.5, ly: 0.6, line: 0.7 });
    penPart(g, trim[0], p => p.roundRect(-3.4, -29.6, 6.8, 3.6, 1.4), { shade: trim[2], light: trim[1], sx: 0.8, sy: 1, lx: 0.5, ly: 0.6, line: 0.8 });
    for (const rot of [0.66, -0.66]) {
      g.save();
      g.translate(0, -13);
      g.rotate(rot);
      penOnly(() => {
        penPart(g, '#fff6da', p => p.rect(-2.7, -14, 5.4, 28), { shade: '#d9c49a', sx: 1.4, sy: 0, line: 0.8 });
        penLine(g, legend ? '#c9781c' : '#7a3f9a', 0.9, p => { for (const y of [-10.6, -7.4, 7.4, 10.6]) { p.moveTo(-1.5, y - 0.7); p.lineTo(1.5, y + 0.5); } });
      });
      g.restore();
    }
    penBlob(g, trim[0], 0, -13, 5.4, 5.4, 0, { shade: trim[2], light: trim[1], sx: 1.4, sy: 1.5, lx: 0.9, ly: 1 });
    penBlob(g, gem, 0, -13, 3, 3, 0, { line: 0.8 });
    penDot(g, '#ffffff', -1, -14.1, 0.95);
  }, 1.9);
  itSealCache[key] = canvas;
  return canvas;
}

// ── 부엉이 둥지(72×36, 발밑 = 가운데 · 아래에서 9 위): 뒤 · 앞 두 장 사이에 채 간 것을 앉힌다 ──
export const IT_NEST = { w: 72, h: 36, ox: 36, oy: 27 };
const IT_TWIG = ['#a9784a', '#8a5c38', '#c49460'];
function itTwigs(g, list) {
  for (const [x0, y0, x1, y1, w, c] of list) penLimb(g, IT_TWIG[c], w, p => { p.moveTo(x0, y0); p.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 2, x1, y1); }, { inner: 0.7, light: w > 2 ? '#e0b880' : '' });
}
const itNestCache = [null, null];
export function itNestSprite(front) {
  const key = front ? 1 : 0;
  if (itNestCache[key]) return itNestCache[key];
  const { canvas, g } = itCanvas(IT_NEST.w, IT_NEST.h);
  g.translate(IT_NEST.ox, IT_NEST.oy);
  if (!front) {
    penShadow(g, 27, 6, 0.42, 1, 2);
    penFigure(g, () => {
      itTwigs(g, [[-24, -8, -12, -13, 2.6, 1], [24, -8, 12, -13, 2.6, 1], [-14, -12, 2, -14.4, 2.6, 0], [14, -12, -2, -14, 2.4, 2], [-20, -11, -26, -16, 1.6, 1], [20, -11, 27, -15, 1.6, 0]]);
      penBlob(g, '#4b3050', 0, -5, 21, 7.6, 0, { shade: '#33203a', sx: 0, sy: -2.4 });
    }, 1.8);
    penBlob(g, '#7b6a94', 0, -3.6, 15, 4.4, 0, { line: 0, shade: '#5e4e78', sx: 2, sy: 1.4 });
  } else {
    penFigure(g, () => {
      itTwigs(g, [
        [-26, -4, -12, 1, 3, 1], [26, -4, 12, 1, 3, 1], [-20, 2, -2, 4.4, 3.2, 0], [20, 2, 2, 4.4, 3.2, 0], [-10, 4, 12, 2.4, 3, 2],
        [-24, -1, -8, -2.6, 2.4, 2], [24, -1, 8, -2.6, 2.4, 0], [-8, -1.4, 9, -0.6, 2.8, 1], [-26, -3, -31, -8, 1.6, 0], [25, -3, 31, -9, 1.6, 2], [3, 4, 7, 7.6, 1.4, 1],
      ]);
      for (const [x, y, a] of [[-15, -2, -0.7], [17, -3, 0.75]]) {
        g.save();
        g.translate(x, y);
        g.rotate(a);
        penPart(g, '#c9c4dc', p => { p.moveTo(0, 1); p.quadraticCurveTo(-4.2, -5, 0, -12); p.quadraticCurveTo(4.2, -5, 0, 1); p.closePath(); }, { shade: '#8c86ac', light: '#f4f0ff', sx: 1.4, sy: 1.2, line: 0.7 });
        penLine(g, 'rgba(70,58,100,0.7)', 0.7, p => { p.moveTo(0, -10); p.lineTo(0, 0); });
        g.restore();
      }
    }, 1.8);
  }
  itNestCache[key] = canvas;
  return canvas;
}

