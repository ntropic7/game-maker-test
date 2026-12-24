// v0.19 필드 물건(아트 팀): 빛 방울(경험치)·등불 상자·금빛 상자·꺼진/켜진 등롱·주먹밥·자석·폭죽·빛 주머니와 줍기 연출,
// 상자·등롱 가장자리 표시. 렌더러가 레이어 순서대로 부른다. 설계: docs/design/afterlight-v019-stage1.md §5·§9.1.
// 인터페이스(renderer.js가 부른다): reset · prewarm · handle(event, state) → 처리했으면 true · onKill(event) · update(dt, state, busy)
//   · addLights(lighting, state) · collect(pushDraw, state)(깊이 정렬, type 16) · drawItem(item, state)
//   · drawEnemy(enemy, t) → 그렸으면 true · drawEnemyOver · drawUnder · drawWorld · drawShots · drawFx · drawTop · drawScreen(state, w, h)
// 빛 방울은 많다(동시 120 + 자석으로 날아오는 것): 값 단계별로 한 번 구운 빛 구슬을 조명 위에 가산으로 drawImage 한 번씩만 그린다.
// 땅 물건·상자·등롱은 깊이 정렬(조명 아래)로 그리고, 작은 빛(조명 구멍)과 조명 위 반짝임을 덧붙여 어둠 속에서도 보이게 한다.
// v0.20: 나루(state.night.id 'ferry')의 등롱은 물가 석등(PK_LANTERN_LOOKS)이다(빛 중심·불빛 색이 다르다).
import { TAU, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { bxEdgeSpot, bxEdgeBadge, bxEdgeBudget } from './bestiaryFx.js';
import { taColor } from './toolArt.js';
import { kiCanvas } from './kitIcon.js';

const PK_PX = 3; // 작은 물건 굽기 해상도
const PK_INK = '#140f1f';
const PK_MOTE_SIZE = [10, 12, 15, 19, 25]; // 빛 방울 단계별 그리기 크기(월드 단위, 빛 번짐 포함)
const PK_MOTE_TONE = [
  ['#f4fffb', '#a8f4e0', '#5fe3c4'], // 1: 민트(기본 빛)
  ['#f4fdff', '#b8ecff', '#6cc8ff'], // 2~3: 하늘
  ['#fffdf0', '#ffe9a0', '#ffc94a'], // 4~9: 금
  ['#fffbe8', '#ffd27a', '#ff9a3a'], // 10~29: 짙은 금(합쳐진 방울)
  ['#ffffff', '#fff2c8', '#ffb0d8'], // 30~: 큰 방울(중간 보스 등) 분홍 금빛 + 빛살
];
const PK_LIT_WARN = 8; // 켜진 등롱이 꺼지기 전 깜빡이는 시간(초)
const PK_DROP_HOP = 0.42; // 물건이 튀어나와 떨어지는 시간
const PK_CHEST_FALL = 0.55; // 상자가 하늘에서 떨어지는 시간
const PK_LANTERN_X = 9; // 등롱 몸 위치(기둥 기준)
const PK_LANTERN_Y = -36;

function pkTier(value) {
  return value <= 1 ? 0 : value <= 3 ? 1 : value <= 9 ? 2 : value <= 29 ? 3 : 4;
}
function pkHash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function pkInk(g, fill, path, line = 1.1) {
  g.beginPath();
  path();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = line;
  g.strokeStyle = PK_INK;
  g.lineJoin = 'round';
  g.stroke();
}
function pkOval(g, x, y, rx, ry, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, TAU);
  g.fill();
}
function pkCanvas(w, h, px) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  return { canvas, g };
}

// ── 빛 방울: 밝은 심 + 색 번짐(가산으로 그린다). 큰 단계는 네 갈래 반짝임 ──
const pkMoteCache = [];
function pkMoteSprite(tier) {
  let c = pkMoteCache[tier];
  if (c) return c;
  const S = 48;
  c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const tone = PK_MOTE_TONE[tier];
  const m = S / 2;
  const halo = g.createRadialGradient(m, m, 0, m, m, m);
  halo.addColorStop(0, tone[0]);
  halo.addColorStop(0.16, tone[1]);
  halo.addColorStop(0.36, `${tone[2]}aa`);
  halo.addColorStop(0.62, `${tone[2]}33`);
  halo.addColorStop(1, `${tone[2]}00`);
  g.fillStyle = halo;
  g.fillRect(0, 0, S, S);
  // 구슬 윤곽(작은 단계도 "방울"로 읽히게)
  g.strokeStyle = tone[1];
  g.globalAlpha = 0.75;
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(m, m, S * 0.17, 0, TAU);
  g.stroke();
  g.globalAlpha = 1;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(m - S * 0.05, m - S * 0.05, S * 0.055, 0, TAU);
  g.fill();
  if (tier >= 2) {
    g.strokeStyle = tone[0];
    g.lineWidth = tier >= 4 ? 2 : 1.4;
    g.globalAlpha = 0.85;
    const L = S * (tier >= 4 ? 0.48 : 0.38);
    g.beginPath();
    g.moveTo(m - L, m);
    g.lineTo(m + L, m);
    g.moveTo(m, m - L);
    g.lineTo(m, m + L);
    g.stroke();
    if (tier >= 4) {
      g.lineWidth = 1;
      const D = L * 0.55;
      g.beginPath();
      g.moveTo(m - D, m - D);
      g.lineTo(m + D, m + D);
      g.moveTo(m + D, m - D);
      g.lineTo(m - D, m + D);
      g.stroke();
    }
  }
  pkMoteCache[tier] = c;
  return c;
}

// ── 땅 물건(24×24, 발밑 = 아래 가운데) ──
// 주먹밥: 세모 밥에 김 띠, 웃는 얼굴
function pkDrawRice(g) {
  pkInk(g, '#fbf8ee', () => {
    g.moveTo(0, -18.6);
    g.quadraticCurveTo(2.6, -18.8, 9.4, -6.4);
    g.quadraticCurveTo(11.2, -2.4, 7.6, -1.4);
    g.lineTo(-7.6, -1.4);
    g.quadraticCurveTo(-11.2, -2.4, -9.4, -6.4);
    g.quadraticCurveTo(-2.6, -18.8, 0, -18.6);
    g.closePath();
  }, 1.2);
  g.save();
  g.beginPath();
  g.rect(-6.4, -8.4, 12.8, 7.2);
  g.clip();
  pkInk(g, '#1e2e24', () => g.rect(-6.4, -8.4, 12.8, 7.6), 1);
  g.restore();
  g.fillStyle = 'rgba(90,140,90,0.6)';
  g.fillRect(-5.6, -7.6, 11.2, 0.9);
  g.fillStyle = 'rgba(200,190,160,0.8)';
  for (const [x, y] of [[-3.2, -13.6], [2.8, -12.8], [-0.4, -15.6], [4.6, -9.8], [-4.8, -10.4]]) g.fillRect(x, y, 0.9, 0.6);
  pkOval(g, -2.6, -11.2, 0.8, 0.95, PK_INK);
  pkOval(g, 2.6, -11.2, 0.8, 0.95, PK_INK);
  pkOval(g, -4.4, -9.8, 1.4, 0.8, 'rgba(255,140,150,0.6)');
  pkOval(g, 4.4, -9.8, 1.4, 0.8, 'rgba(255,140,150,0.6)');
  g.strokeStyle = PK_INK;
  g.lineWidth = 0.8;
  g.beginPath();
  g.arc(0, -10.6, 1.3, 0.2, Math.PI - 0.2);
  g.stroke();
}
// 자석: 빨간 말굽 + 은빛 끝
function pkDrawMagnet(g) {
  g.save();
  g.translate(0, -10);
  g.rotate(-0.5);
  g.lineCap = 'butt';
  const arc = () => { g.beginPath(); g.moveTo(-5.2, 6.4); g.lineTo(-5.2, 0); g.arc(0, 0, 5.2, Math.PI, 0); g.lineTo(5.2, 6.4); };
  arc();
  g.strokeStyle = PK_INK;
  g.lineWidth = 6.6;
  g.stroke();
  arc();
  g.strokeStyle = '#e8403a';
  g.lineWidth = 4.4;
  g.stroke();
  g.strokeStyle = 'rgba(255,190,180,0.8)';
  g.lineWidth = 1;
  g.beginPath();
  g.arc(0, 0, 6.2, Math.PI * 1.15, Math.PI * 1.6);
  g.stroke();
  for (const x of [-5.2, 5.2]) pkInk(g, '#e8eef4', () => g.rect(x - 2.2, 4.4, 4.4, 3.8), 1);
  g.restore();
}
// 폭죽: 빨간 통 세 개 묶음 + 금띠 + 심지
function pkDrawBomb(g) {
  for (const [x, h, tilt] of [[-5, 13, -0.18], [5, 13, 0.18], [0, 15.5, 0]]) {
    g.save();
    g.translate(x, -1.4);
    g.rotate(tilt);
    pkInk(g, '#e84a3a', () => g.roundRect(-2.8, -h, 5.6, h, 1.4), 1.1);
    g.fillStyle = '#ffd23f';
    g.fillRect(-2.8, -h * 0.62, 5.6, 1.6);
    g.fillStyle = 'rgba(255,200,190,0.5)';
    g.fillRect(-1.8, -h + 1.4, 1.1, h - 3);
    g.strokeStyle = '#6a4a2a';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, -h);
    g.quadraticCurveTo(1.6, -h - 2.4, 0.6, -h - 4);
    g.stroke();
    g.restore();
  }
  pkInk(g, '#ffd23f', () => g.roundRect(-8.4, -7.6, 16.8, 2.6, 1), 0.9);
}
// 빛 주머니: 푸른 천 주머니 + 금 끈, 주둥이에서 민트 빛
function pkDrawPouch(g) {
  const glow = g.createRadialGradient(0, -14, 0, 0, -14, 9);
  glow.addColorStop(0, 'rgba(220,255,245,0.95)');
  glow.addColorStop(0.5, 'rgba(120,240,210,0.5)');
  glow.addColorStop(1, 'rgba(95,227,196,0)');
  g.fillStyle = glow;
  g.fillRect(-9, -23, 18, 18);
  pkInk(g, '#4a8ab8', () => {
    g.moveTo(-4.4, -13.4);
    g.quadraticCurveTo(-9.6, -9, -8.4, -4.4);
    g.quadraticCurveTo(-7.2, -0.8, 0, -0.8);
    g.quadraticCurveTo(7.2, -0.8, 8.4, -4.4);
    g.quadraticCurveTo(9.6, -9, 4.4, -13.4);
    g.closePath();
  }, 1.2);
  pkInk(g, '#5a9ccc', () => { g.moveTo(-4.4, -13.4); g.lineTo(-5.6, -16.8); g.quadraticCurveTo(0, -15.2, 5.6, -16.8); g.lineTo(4.4, -13.4); g.closePath(); }, 1);
  pkOval(g, 0, -16.4, 4.4, 1.3, '#d8fff4');
  g.strokeStyle = '#ffd23f';
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(-4.6, -13.2);
  g.quadraticCurveTo(0, -12, 4.6, -13.2);
  g.moveTo(1.4, -12.6);
  g.quadraticCurveTo(4, -9.4, 2.6, -7.6);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath();
  g.ellipse(-4, -6, 1.6, 3, 0.3, 0, TAU);
  g.fill();
  // 작은 별 무늬
  g.fillStyle = '#fff4b0';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.9 : 2.1;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(2.2 + Math.cos(a) * r, -5.8 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
}
const PK_ITEM_DRAW = { heal: pkDrawRice, magnet: pkDrawMagnet, bomb: pkDrawBomb, pouch: pkDrawPouch };
const PK_ITEM_GLOW = { heal: '#ffc8d8', magnet: '#ff9a8a', bomb: '#ffb45a', pouch: '#9ff0dc' };
const pkItemCache = {};
function pkItemSprite(kind) {
  let c = pkItemCache[kind];
  if (c) return c;
  const { canvas, g } = pkCanvas(24, 24, PK_PX);
  g.translate(12, 23);
  (PK_ITEM_DRAW[kind] || pkDrawPouch)(g);
  pkItemCache[kind] = canvas;
  return canvas;
}

// ── 등불 상자·금빛 상자(34×34, 발밑 = 아래 가운데). open이면 뚜껑이 젖혀지고 안에서 빛 ──
const pkChestCache = {};
function pkChestSprite(gold, open) {
  const key = (gold ? 2 : 0) + (open ? 1 : 0);
  let c = pkChestCache[key];
  if (c) return c;
  const { canvas, g } = pkCanvas(34, 34, PK_PX);
  g.translate(17, 32);
  const wood = gold ? ['#ffe27a', '#e8b030', '#a86a10'] : ['#b8824a', '#8a5a30', '#5a3a1e'];
  const band = gold ? '#fff0b0' : '#4a4a56';
  const bandDark = gold ? '#c88a20' : '#2e2e38';
  g.fillStyle = 'rgba(3,6,12,0.45)';
  g.beginPath();
  g.ellipse(0, 0, 15, 4.4, 0, 0, TAU);
  g.fill();
  if (open) {
    // 젖혀진 뚜껑(뒤) + 안쪽 빛
    const lid = g.createLinearGradient(0, -27, 0, -15);
    lid.addColorStop(0, wood[0]);
    lid.addColorStop(1, wood[2]);
    pkInk(g, lid, () => { g.moveTo(-13, -14); g.lineTo(-11.6, -26.4); g.quadraticCurveTo(0, -30, 11.6, -26.4); g.lineTo(13, -14); g.closePath(); }, 1.2);
    const inner = g.createRadialGradient(0, -14, 0, 0, -14, 12);
    inner.addColorStop(0, '#ffffff');
    inner.addColorStop(0.4, gold ? '#fff0a0' : '#ffe8a0');
    inner.addColorStop(1, 'rgba(255,200,90,0.2)');
    pkInk(g, inner, () => g.ellipse(0, -14, 12.6, 3.6, 0, 0, TAU), 1);
  }
  // 몸통
  const body = g.createLinearGradient(0, -14, 0, 0);
  body.addColorStop(0, wood[0]);
  body.addColorStop(0.5, wood[1]);
  body.addColorStop(1, wood[2]);
  pkInk(g, body, () => g.roundRect(-13, -14, 26, 13.4, 2), 1.3);
  g.strokeStyle = gold ? 'rgba(150,90,20,0.5)' : 'rgba(50,30,14,0.55)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(-12, -9.4);
  g.lineTo(12, -9.4);
  g.moveTo(-12, -5);
  g.lineTo(12, -5);
  g.stroke();
  if (!open) {
    // 둥근 뚜껑 + 틈으로 새는 빛
    const lid = g.createLinearGradient(0, -24, 0, -14);
    lid.addColorStop(0, wood[0]);
    lid.addColorStop(1, wood[1]);
    pkInk(g, lid, () => { g.moveTo(-13, -14); g.quadraticCurveTo(-13, -24.4, 0, -24.4); g.quadraticCurveTo(13, -24.4, 13, -14); g.closePath(); }, 1.3);
    g.strokeStyle = '#fff2b0';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-12, -14.2);
    g.lineTo(12, -14.2);
    g.stroke();
  }
  // 띠(쇠·금)와 자물쇠
  for (const x of [-8.6, 8.6]) {
    pkInk(g, band, () => g.rect(x - 1.6, -14, 3.2, 13.4), 0.9);
    if (!open) pkInk(g, band, () => { g.moveTo(x - 1.6, -14); g.lineTo(x - 1.6, -22.4 + Math.abs(x) * 0.3); g.lineTo(x + 1.6, -22.6 + Math.abs(x) * 0.3); g.lineTo(x + 1.6, -14); g.closePath(); }, 0.9);
  }
  g.fillStyle = bandDark;
  for (const x of [-8.6, 8.6]) for (const y of [-11.6, -3.6]) { g.beginPath(); g.arc(x, y, 0.6, 0, TAU); g.fill(); }
  pkInk(g, gold ? '#ff4a6a' : '#ffd23f', () => g.roundRect(-2.6, -15.6, 5.2, 5.6, 1.2), 1);
  pkOval(g, 0, -12.4, 0.8, 1.2, PK_INK);
  if (gold) {
    // 금빛 상자: 보석 박힌 띠 + 반짝 테
    pkInk(g, '#7ad8ff', () => g.arc(-4.6, -7.4, 1.3, 0, TAU), 0.7);
    pkInk(g, '#7ad8ff', () => g.arc(4.6, -7.4, 1.3, 0, TAU), 0.7);
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillRect(-11.4, -13.2, 1.2, 10);
  }
  pkChestCache[key] = canvas;
  return canvas;
}

// ── 등롱 기둥(30×62, 발밑 = 아래 가운데): 돌 받침 + 나무 기둥 + 작은 갓 + 매단 종이 등롱. lit면 따뜻한 빛 ──
const pkLanternCache = [null, null];
function pkLanternSprite(lit) {
  const key = lit ? 1 : 0;
  if (pkLanternCache[key]) return pkLanternCache[key];
  const { canvas, g } = pkCanvas(30, 62, PK_PX);
  g.translate(11, 60);
  g.fillStyle = 'rgba(3,6,12,0.42)';
  g.beginPath();
  g.ellipse(0, 0, 8.6, 2.8, 0, 0, TAU);
  g.fill();
  pkInk(g, '#6e6e68', () => g.roundRect(-5.6, -5.4, 11.2, 5.4, 1.4), 1.1);
  pkInk(g, '#7e7e76', () => g.rect(-4.6, -7.4, 9.2, 2.4), 1);
  pkInk(g, '#5e4632', () => g.rect(-1.5, -50, 3, 43), 1);
  g.strokeStyle = 'rgba(30,20,12,0.5)';
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(0, -46);
  g.lineTo(0, -12);
  g.stroke();
  // 팔과 갓
  pkInk(g, '#5e4632', () => g.rect(-1, -47.6, PK_LANTERN_X + 2.4, 2.2), 0.9);
  pkInk(g, '#4a3a2e', () => { g.moveTo(-5, -49.4); g.quadraticCurveTo(0, -55.4, 5, -49.4); g.closePath(); }, 1);
  g.strokeStyle = '#3a2a1e';
  g.lineWidth = 0.9;
  g.beginPath();
  g.moveTo(PK_LANTERN_X, -45.6);
  g.lineTo(PK_LANTERN_X, -44);
  g.stroke();
  const lx = PK_LANTERN_X;
  const ly = PK_LANTERN_Y;
  if (lit) {
    const halo = g.createRadialGradient(lx, ly, 0, lx, ly, 13);
    halo.addColorStop(0, 'rgba(255,226,150,0.7)');
    halo.addColorStop(1, 'rgba(255,190,110,0)');
    g.fillStyle = halo;
    g.fillRect(lx - 13, ly - 13, 26, 26);
    const paper = g.createRadialGradient(lx - 1, ly - 1, 0.5, lx, ly, 8);
    paper.addColorStop(0, '#fffbe8');
    paper.addColorStop(0.45, '#ffd070');
    paper.addColorStop(1, '#e8782e');
    pkInk(g, paper, () => g.ellipse(lx, ly, 6.4, 7.6, 0, 0, TAU), 1.1);
  } else {
    const paper = g.createLinearGradient(lx - 6, 0, lx + 6, 0);
    paper.addColorStop(0, '#8a7c6c');
    paper.addColorStop(1, '#5a5048');
    pkInk(g, paper, () => g.ellipse(lx, ly, 6.4, 7.6, 0, 0, TAU), 1.1);
  }
  g.strokeStyle = lit ? 'rgba(160,70,20,0.55)' : 'rgba(40,30,24,0.55)';
  g.lineWidth = 0.7;
  g.beginPath();
  for (const dy of [-4, 0, 4]) {
    const w = 6.4 * Math.sqrt(1 - (dy / 7.6) ** 2);
    g.moveTo(lx - w, ly + dy);
    g.lineTo(lx + w, ly + dy);
  }
  g.stroke();
  pkInk(g, '#3a2a1e', () => g.roundRect(lx - 3.6, ly - 8.6, 7.2, 2, 0.8), 0.8);
  pkInk(g, '#3a2a1e', () => g.roundRect(lx - 3.2, ly + 6.8, 6.4, 1.8, 0.8), 0.8);
  g.strokeStyle = '#d8483a';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(lx, ly + 8.6);
  g.lineTo(lx, ly + 11.6);
  g.stroke();
  pkLanternCache[key] = canvas;
  return canvas;
}

// 세로 빛기둥 띠(아래가 밝고 위로 사라진다): 한 번 구워 늘려 그린다(상자 빛기둥·열림 기둥)
const pkPillarCache = {};
function pkPillarSprite(gold, open) {
  const key = (gold ? 2 : 0) + (open ? 1 : 0);
  let c = pkPillarCache[key];
  if (c) return c;
  c = document.createElement('canvas');
  c.width = 16;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255,240,200,0)');
  if (open) {
    grad.addColorStop(0.6, gold ? 'rgba(255,214,90,0.45)' : 'rgba(255,240,190,0.38)');
    grad.addColorStop(1, 'rgba(255,255,240,0.85)');
  } else grad.addColorStop(1, gold ? 'rgba(255,210,63,0.5)' : 'rgba(255,224,138,0.38)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 16, 128);
  // 가장자리는 옅게(둥근 기둥)
  g.globalCompositeOperation = 'destination-in';
  const edge = g.createLinearGradient(0, 0, 16, 0);
  edge.addColorStop(0, 'rgba(0,0,0,0.15)');
  edge.addColorStop(0.5, 'rgba(0,0,0,1)');
  edge.addColorStop(1, 'rgba(0,0,0,0.15)');
  g.fillStyle = edge;
  g.fillRect(0, 0, 16, 128);
  pkPillarCache[key] = c;
  return c;
}

// ── 나루 등롱 = 물가 석등(30×58, 발밑 = 아래 가운데): 두 단 받침 → 기둥(이끼·물때) → 받침돌 → 불 창이 난 화사석 → 휜 지붕돌 → 보주.
// 젖은 잿빛 청록 돌(나루 색). lit이면 창 안이 따뜻한 나루 등불빛(#ffb36a). 빛 중심은 창(발밑 위 36). ──
const pkStoneCache = [null, null];
function pkStoneLanternSprite(lit) {
  const key = lit ? 1 : 0;
  if (pkStoneCache[key]) return pkStoneCache[key];
  const { canvas, g } = pkCanvas(30, 58, PK_PX);
  g.translate(15, 56);
  g.fillStyle = 'rgba(3,8,14,0.45)';
  g.beginPath();
  g.ellipse(0, 0, 11, 3.2, 0, 0, TAU);
  g.fill();
  const stone = g.createLinearGradient(-10, 0, 10, 0);
  stone.addColorStop(0, '#8c989e');
  stone.addColorStop(0.55, '#6a767c');
  stone.addColorStop(1, '#465258');
  pkInk(g, stone, () => g.roundRect(-10, -5, 20, 5, 1.2), 1.1);
  pkInk(g, stone, () => g.roundRect(-7.6, -8.4, 15.2, 3.6, 1), 1);
  pkInk(g, stone, () => g.rect(-3.4, -27, 6.8, 18.8), 1);
  // 기둥의 물때·이끼
  g.fillStyle = 'rgba(30,44,50,0.35)';
  g.fillRect(-3.2, -15, 6.4, 6.6);
  for (const [x, y, rx, ry, c] of [[-2, -20, 1.6, 1, '#4e7a5a'], [1.6, -12.4, 1.4, 0.9, '#5e8a62'], [-8, -5.2, 2.2, 0.9, '#4e7a5a'], [6.4, -5.4, 1.8, 0.8, '#5e8a62']]) pkOval(g, x, y, rx, ry, c);
  pkInk(g, stone, () => g.roundRect(-8.6, -30.6, 17.2, 3.6, 1), 1);
  // 화사석(불 창)
  pkInk(g, stone, () => g.rect(-6.6, -42.4, 13.2, 11.8), 1.1);
  if (lit) {
    const glow = g.createRadialGradient(0, -36, 0.5, 0, -36, 6.5);
    glow.addColorStop(0, '#fff6dc');
    glow.addColorStop(0.5, '#ffcf7a');
    glow.addColorStop(1, '#e07a32');
    pkInk(g, glow, () => g.roundRect(-3.8, -40.4, 7.6, 7.8, [3.2, 3.2, 0.6, 0.6]), 0.9);
  } else {
    pkInk(g, '#1c2428', () => g.roundRect(-3.8, -40.4, 7.6, 7.8, [3.2, 3.2, 0.6, 0.6]), 0.9);
    g.strokeStyle = 'rgba(160,190,200,0.35)';
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(-2, -38.6);
    g.lineTo(-0.6, -39.6);
    g.stroke();
  }
  // 지붕돌: 처마가 살짝 들린 넓은 갓 + 보주
  pkInk(g, '#5e6a70', () => {
    g.moveTo(-12, -41.6);
    g.quadraticCurveTo(-11, -44.4, -6.4, -45.6);
    g.quadraticCurveTo(0, -49.4, 6.4, -45.6);
    g.quadraticCurveTo(11, -44.4, 12, -41.6);
    g.quadraticCurveTo(0, -43.4, -12, -41.6);
    g.closePath();
  }, 1.1);
  g.strokeStyle = 'rgba(190,214,222,0.45)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(-9.6, -43.4);
  g.quadraticCurveTo(-4, -46.6, 0, -47.4);
  g.stroke();
  pkInk(g, '#6e7a80', () => g.arc(0, -50.6, 2.2, 0, TAU), 0.9);
  pkOval(g, -7.4, -42.6, 1.8, 0.7, '#4e7a5a');
  pkStoneCache[key] = canvas;
  return canvas;
}

// 밤별 등롱 생김새: 그림·빛 중심(lx, ly)·그림 자리(ox, oy, w, h)·불빛 색. 과수원 = 매단 종이 등롱, 나루 = 물가 석등.
const PK_LANTERN_LOOKS = {
  orchard: { sprite: pkLanternSprite, lx: PK_LANTERN_X, ly: PK_LANTERN_Y, ox: 11, oy: 60, w: 30, h: 62, glow: '#ffc860', light: '#ffcf7a' },
  ferry: { sprite: pkStoneLanternSprite, lx: 0, ly: -36, ox: 15, oy: 56, w: 30, h: 58, glow: '#ffb36a', light: '#ffb36a' },
};

export function createPickupsFx({ ctx, camera, particles, sprites }) {
  const killCauses = new Set();
  let clock = 0;
  let busy = 0;
  let lastMoteFx = -9;
  // 상자 열림(빛기둥) · 등롱 불붙기 · 자석 물결 — 고정 슬롯
  const opens = [];
  for (let i = 0; i < 3; i++) opens.push({ on: false, t: 0, x: 0, y: 0, gold: false });
  const sweeps = [];
  for (let i = 0; i < 2; i++) sweeps.push({ on: false, t: 0, x: 0, y: 0 });
  const lights = [];
  for (let i = 0; i < 8; i++) lights.push({ on: false, t: 0, dur: 1, x: 0, y: 0, r: 0, color: '#ffcf7a' });
  const ignite = new Map(); // 등롱 id → 불붙은 시각(clock): 불붙는 순간 팝
  let LL = PK_LANTERN_LOOKS.orchard; // 이 밤의 등롱 생김새(판 시작·프레임마다 state.night로 고른다)
  function pickLantern(state) {
    LL = (state && state.night && PK_LANTERN_LOOKS[state.night.id]) || PK_LANTERN_LOOKS.orchard;
  }
  const dropFrom = new Map(); // 등롱이 떨군 물건 id → 등롱 자리(물건이 등롱에서 튀어나와 떨어진다)
  const hintAt = new Map(); // 등롱 id → 안내 반짝임 시각(lanternHint)
  const spot = { x: 0, y: 0, angle: 0, d2: 0 };

  function reset() {
    for (const o of opens) o.on = false;
    for (const s of sweeps) s.on = false;
    for (const l of lights) l.on = false;
    ignite.clear();
    dropFrom.clear();
    hintAt.clear();
    lastMoteFx = -9;
  }

  function prewarm(state) {
    pickLantern(state);
    const L = LL;
    sprites.prewarm(() => {
      for (let t = 0; t < PK_MOTE_TONE.length; t++) pkMoteSprite(t);
      for (const kind in PK_ITEM_DRAW) pkItemSprite(kind);
      for (const gold of [false, true]) for (const open of [false, true]) pkChestSprite(gold, open);
      L.sprite(false);
      L.sprite(true);
      for (const color of ['#ffc860', '#fff0c0', '#ffd23f', '#9ff0dc', '#ff9ac8', '#ffc8d8', '#ff9a8a', '#ffb45a', '#cfe8ff', '#ffe08a', '#ff6a8a', '#8ff5e4']) glowSprite(color);
      glowSprite('#ffc860', 128);
      glowSprite(L.glow, 128);
      glowSprite(L.glow);
    });
  }

  function light(x, y, r, dur, color) {
    let pick = lights[0];
    for (const l of lights) {
      if (!l.on) { pick = l; break; }
      if (l.t / l.dur > pick.t / pick.dur) pick = l;
    }
    pick.on = true;
    pick.t = 0;
    pick.dur = dur;
    pick.x = x;
    pick.y = y;
    pick.r = r;
    pick.color = color;
  }

  // ── 사건 → 연출 ──
  function handle(event, state) {
    const p = particles;
    const q = 1 - busy * 0.45;
    const n = count => Math.max(1, Math.round(count * q));
    switch (event.type) {
      case 'moteGain': {
        // 빛 방울 먹기(0.1초 묶음): 피오 등불에서 작은 민트 고리와 반짝임. 많이 먹을수록 조금 크게.
        if (clock - lastMoteFx < 0.07) return true;
        lastMoteFx = clock;
        const pl = state.player;
        const big = (event.amount || 1) >= 10;
        p.spawn({ kind: 'ring', x: pl.x + 8, y: pl.y - 22, size: 3, endSize: big ? 22 : 13, life: big ? 0.32 : 0.22, color: big ? '#ffe08a' : '#a8f4e0', width: big ? 2.6 : 1.8 });
        p.burst(pl.x + 8, pl.y - 22, big ? 5 : 2, { kind: 'spark', color: big ? '#ffe9a0' : '#c8fff0', speed: 120, life: 0.22, size: 1.6 });
        return true;
      }
      case 'pickup':
        onPickup(event, state, n);
        return true;
      case 'chestDropped': {
        // 하늘에서 떨어진 상자가 쿵: 착지 시각(PK_CHEST_FALL)에 먼지 고리·불티가 터진다
        const d = PK_CHEST_FALL;
        const gold = Boolean(event.gold);
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 8, endSize: 46, life: 0.4, color: gold ? '#ffd23f' : '#ffcf7a', width: 4, delay: d });
        p.burst(event.x, event.y - 4, n(10), { kind: 'smoke', color: 'rgba(70,60,50,0.45)', speed: 110, life: 0.6, size: 7, endSize: 15, additive: false, delay: d });
        p.burst(event.x, event.y - 14, n(gold ? 22 : 14), { kind: 'spark', color: gold ? '#ffd23f' : '#ffe08a', speed: 240, life: 0.45, size: 2.2, delay: d });
        light(event.x, event.y - 20, gold ? 150 : 110, 0.9, gold ? '#ffd23f' : '#ffcf7a');
        return true;
      }
      case 'chestGain': // v0.28 보통 상자는 창 없이 바로 받는다(받은 것은 toolFx가 띄운다)
      case 'chestOpened': {
        let o = opens.find(item => !item.on) || opens[0];
        o.on = true;
        o.t = 0;
        o.x = event.x;
        o.y = event.y;
        o.gold = Boolean(event.gold);
        const tint = event.el ? taColor(event.el) : null;
        o.tint = tint;
        p.burst(event.x, event.y - 18, n(o.gold ? 40 : 26), { kind: 'spark', color: tint || (o.gold ? '#ffd23f' : '#ffe08a'), speed: 360, life: 0.6, size: 2.6 });
        p.burst(event.x, event.y - 20, n(14), { kind: 'glow', color: o.gold ? '#fff0a8' : '#fff4d0', speed: 140, life: 1.4, size: 4, gravity: -90, drag: 1.4 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 4, size: 10, endSize: 90, life: 0.55, color: tint || (o.gold ? '#ffd23f' : '#ffe08a'), width: 5 });
        light(event.x, event.y - 30, o.gold ? 240 : 180, 1.6, tint || (o.gold ? '#ffd23f' : '#ffe08a'));
        if (event.type === 'chestOpened') addFlash(camera, 0.25, o.gold ? '#ffe9a0' : '#fff4d0');
        return true;
      }
      case 'lanternLit': {
        // 등롱 불붙기: 따뜻한 섬광 + 밝힌 넓이(90)만큼 퍼지는 고리 + 오르는 불티
        const lx = event.x + LL.lx;
        const ly = event.y + LL.ly;
        ignite.set(event.id, clock);
        if (event.dropId !== undefined) dropFrom.set(event.dropId, { x: lx, y: ly + 6 });
        hintAt.delete(event.id);
        p.spawn({ kind: 'glow', x: lx, y: ly, size: 40, life: 0.35, color: '#fff0c0' });
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 8, endSize: 90, life: 0.6, color: '#ffcf7a', width: 4 });
        p.spawn({ kind: 'ring', x: lx, y: ly, size: 4, endSize: 26, life: 0.35, color: '#fff0c0', width: 2.5 });
        p.burst(lx, ly, n(14), { kind: 'spark', color: '#ffd27a', speed: 160, life: 0.5, size: 2, gravity: -60 });
        p.burst(lx, ly, n(6), { kind: 'glow', color: '#ffb45a', speed: 50, life: 1, size: 3, gravity: -70 });
        light(lx, ly, 150, 0.7, '#ffcf7a');
        return true;
      }
      case 'lanternHint': {
        // 첫 등롱 안내: 그 등롱이 크게 반짝이고 고리가 두어 번 퍼진다(그 뒤로도 꺼진 동안 반짝임이 잦다)
        hintAt.set(event.id, clock);
        const lx = event.x + LL.lx;
        const ly = event.y + LL.ly;
        for (let i = 0; i < 3; i++) p.spawn({ kind: 'ring', x: lx, y: ly, size: 6, endSize: 40, life: 0.6, color: '#ffe08a', width: 3, delay: i * 0.35 });
        return true;
      }
      case 'moteSuck': {
        // 등대 폭발이 둘레 빛 방울을 빨아들인다: 방울 자리마다 빛이 등실로 날아간다
        const lh = state.lighthouse;
        const tx = lh.x;
        const ty = lh.y - 116;
        const pts = event.points || [];
        const m = Math.min(pts.length, Math.round(40 * q));
        for (let i = 0; i < m; i++) {
          const pt = pts[i];
          const fly = 0.32 + (i % 5) * 0.03;
          const tier = pkTier(pt.value || 1);
          p.spawn({ kind: 'image', image: pkMoteSprite(tier), x: pt.x, y: pt.y - 8, vx: (tx - pt.x) / fly, vy: (ty - pt.y + 8) / fly, size: PK_MOTE_SIZE[tier] * 0.5, endSize: 2, life: fly, drag: 0, delay: (i % 6) * 0.02 });
        }
        return true;
      }
      case 'chestClaimed': {
        // 받기: 열린 상자 빛기둥이 빨리 사그라든다
        for (const o of opens) if (o.on && Math.abs(o.x - event.x) < 2 && Math.abs(o.y - event.y) < 2) o.t = Math.max(o.t, 2.6);
        return true;
      }
      case 'lanternDim': {
        const lt = state.lanterns && state.lanterns.find(item => item.id === event.id);
        if (lt) p.burst(lt.x + LL.lx, lt.y + LL.ly, n(6), { kind: 'smoke', color: 'rgba(70,64,62,0.45)', speed: 30, life: 1.1, size: 4, endSize: 11, additive: false, gravity: -40 });
        if (lt) ignite.delete(event.id);
        return true;
      }
      default:
        return false;
    }
  }

  function onPickup(event, state, n) {
    const p = particles;
    const pl = state.player;
    const x = event.x;
    const y = event.y;
    switch (event.kind) {
      case 'heal':
        p.burst(pl.x, pl.y - 26, n(6), { kind: 'text', text: '♥', color: '#ff8aa0', speed: 60, life: 0.9, size: 11, gravity: -70, additive: false });
        p.spawn({ kind: 'ring', x: pl.x, y: pl.y - 14, size: 6, endSize: 34, life: 0.4, color: '#ffc8d8', width: 3 });
        p.burst(x, y - 8, n(6), { kind: 'shard', color: '#fbf8ee', speed: 90, life: 0.5, size: 1.6, gravity: 260, spin: 8, additive: false });
        break;
      case 'magnet': {
        // 자석: 피오에서 큰 물결이 퍼지고 맵의 빛 방울이 날아온다(방울 꼬리는 drawWorld)
        const s = sweeps[0].on ? sweeps[1] : sweeps[0];
        s.on = true;
        s.t = 0;
        s.x = pl.x;
        s.y = pl.y;
        p.burst(pl.x, pl.y - 16, n(16), { kind: 'spark', color: '#ff9a8a', speed: 260, life: 0.45, size: 2.2 });
        p.burst(pl.x, pl.y - 16, n(10), { kind: 'spark', color: '#cfe8ff', speed: 260, life: 0.45, size: 2.2 });
        addTrauma(camera, 0.12);
        break;
      }
      case 'bomb': {
        // 폭죽: 피오 둘레 여러 곳에서 색 불꽃이 차례로 터진다(반지름 200)
        addTrauma(camera, 0.35);
        addFlash(camera, 0.22, '#fff0d0');
        const colors = ['#ff6a8a', '#ffd23f', '#8ff5e4', '#c9a2ff', '#ffb45a'];
        const shots = Math.max(3, Math.round(6 * (1 - busy * 0.4)));
        for (let i = 0; i < shots; i++) {
          const a = (i / shots) * TAU + Math.random() * 0.6;
          const d = i === 0 ? 0 : 60 + Math.random() * 120;
          const bx = pl.x + Math.cos(a) * d;
          const by = pl.y - 20 + Math.sin(a) * d * 0.8;
          const color = colors[i % colors.length];
          const delay = i * 0.07;
          p.burst(bx, by, n(18), { kind: 'spark', color, speed: 300, life: 0.6, size: 2.6, delay, drag: 2 });
          p.spawn({ kind: 'ring', x: bx, y: by, size: 6, endSize: 50, life: 0.4, color, width: 3, delay });
          p.spawn({ kind: 'glow', x: bx, y: by, size: 34, life: 0.25, color, delay });
          light(bx, by, 140, 0.5, color);
        }
        break;
      }
      case 'pouch': {
        // 빛 주머니: 민트 빛이 피오에게 모여든다
        const cx = pl.x;
        const cy = pl.y - 18;
        for (let i = 0; i < n(12); i++) {
          const a = (i / 12) * TAU;
          p.spawn({ kind: 'glow', x: cx + Math.cos(a) * 44, y: cy + Math.sin(a) * 36, vx: -Math.cos(a) * 130, vy: -Math.sin(a) * 108, size: 3.2, endSize: 1, life: 0.34, color: '#9ff0dc', drag: 0.3 });
        }
        p.spawn({ kind: 'ring', x: cx, y: cy, size: 40, endSize: 6, life: 0.36, color: '#9ff0dc', width: 3 });
        p.spawn({ kind: 'glow', x: cx, y: cy, size: 30, life: 0.3, color: '#c8fff0', delay: 0.3 });
        break;
      }
      default:
        break;
    }
  }

  function onKill(event) {}

  function update(dt, state, busyNow = 0) {
    clock += dt;
    busy = busyNow;
    for (const o of opens) if (o.on && (o.t += dt) > 3.2) o.on = false;
    for (const s of sweeps) if (s.on && (s.t += dt) > 0.9) s.on = false;
    for (const l of lights) if (l.on && (l.t += dt) > l.dur) l.on = false;
    if (!state) return;
    pickLantern(state);
    // 켜진 등롱에서 가끔 불티가 오른다(화면 안만)
    const lanterns = state.lanterns;
    if (lanterns && Math.random() < dt * 3 * (1 - busy * 0.6)) {
      for (const lt of lanterns) {
        if (!(lt.litUntil > state.t) || !isOnScreen(camera, lt.x, lt.y, 20)) continue;
        particles.spawn({ kind: 'spark', x: lt.x + LL.lx + (Math.random() - 0.5) * 6, y: lt.y + LL.ly - 4, vx: (Math.random() - 0.5) * 20, vy: -40 - Math.random() * 30, size: 1.6, life: 0.6, color: LL.glow, drag: 1 });
      }
    }
  }

  // ── 조명: 켜진 등롱(넓게), 땅 물건·상자(작게), 큰 빛 방울(몇 개), 사건 빛 ──
  function addLights(lighting, state) {
    const t = state.t;
    if (state.lanterns) {
      for (const lt of state.lanterns) {
        if (!(lt.litUntil > t) || !isOnScreen(camera, lt.x, lt.y, 120)) continue;
        const left = lt.litUntil - t;
        const fl = left < PK_LIT_WARN ? (pkHash(Math.floor(clock * 10), lt.id) < 0.3 ? 0.45 : 0.9) : 0.92 + 0.08 * Math.sin(clock * 11 + lt.id);
        lighting.add(lt.x + LL.lx, lt.y + LL.ly + 10, 90, fl, LL.light, 0.2 * fl);
      }
    }
    let big = 0;
    for (const pk of state.pickups) {
      if (!isOnScreen(camera, pk.x, pk.y, 40)) continue;
      // 구멍만(저해상도): 색 번짐은 조명 위 레이어(빛 방울·후광·빛기둥)가 맡는다
      if (pk.kind === 'mote') {
        if (big < 6 && pk.value >= 10) {
          big++;
          lighting.add(pk.x, pk.y - 8, 34, 0.6);
        }
      } else if (pk.kind === 'chest' || pk.kind === 'goldChest') {
        lighting.add(pk.x, pk.y - 14, pk.kind === 'goldChest' ? 80 : 64, 0.85);
      } else {
        lighting.add(pk.x, pk.y - 10, 36, 0.75);
      }
    }
    for (const o of opens) {
      if (!o.on) continue;
      const k = 1 - o.t / 3.2;
      lighting.add(o.x, o.y - 40, 160 * (0.6 + 0.4 * k), k, o.gold ? '#ffd23f' : '#ffe08a', 0.25 * k);
    }
    for (const l of lights) {
      if (!l.on) continue;
      const k = 1 - l.t / l.dur;
      lighting.add(l.x, l.y, l.r, k, l.color, 0.22 * k);
    }
  }

  // 깊이 정렬: 등롱(a 1), 땅 물건·상자(a 0), 열린 상자(a 2)
  function collect(pushDraw, state) {
    if (state.lanterns) for (const lt of state.lanterns) if (isOnScreen(camera, lt.x, lt.y - 30, 60)) pushDraw(lt.y, lt, 1);
    for (const pk of state.pickups) {
      if (pk.kind === 'mote' || !isOnScreen(camera, pk.x, pk.y, 50)) continue;
      pushDraw(pk.y, pk, 0);
    }
    for (const o of opens) if (o.on && isOnScreen(camera, o.x, o.y, 80)) pushDraw(o.y, o, 2);
  }

  function drawItem(item, state) {
    if (item.a === 1) paintLantern(item.ref, state);
    else if (item.a === 2) {
      const o = item.ref;
      ctx.drawImage(pkChestSprite(o.gold, true), o.x - 17, o.y - 32, 34, 34);
    } else paintPickup(item.ref, state);
  }

  function paintLantern(lt, state) {
    const left = lt.litUntil - state.t;
    let lit = left > 0;
    // 꺼지기 직전에는 깜빡인다
    if (lit && left < PK_LIT_WARN && pkHash(Math.floor(clock * 8), lt.id) < 0.28) lit = false;
    const since = clock - (ignite.get(lt.id) ?? -9);
    const pop = since < 0.4 ? 1 + 0.18 * Math.sin((since / 0.4) * Math.PI) : 1;
    if (pop === 1) ctx.drawImage(LL.sprite(lit), lt.x - LL.ox, lt.y - LL.oy, LL.w, LL.h);
    else {
      ctx.save();
      ctx.translate(lt.x, lt.y);
      ctx.scale(pop, pop);
      ctx.drawImage(LL.sprite(lit), -LL.ox, -LL.oy, LL.w, LL.h);
      ctx.restore();
    }
  }

  function paintPickup(pk, state) {
    const age = state.t - (pk.born ?? -9);
    const chest = pk.kind === 'chest' || pk.kind === 'goldChest';
    if (chest) {
      // 하늘에서 떨어져 쿵 → 살짝 튐
      let lift = 0;
      let sq = 1;
      if (age < PK_CHEST_FALL) {
        const k = age / PK_CHEST_FALL;
        lift = 150 * (1 - k * k);
      } else if (age < PK_CHEST_FALL + 0.22) {
        const k = (age - PK_CHEST_FALL) / 0.22;
        lift = Math.sin(k * Math.PI) * 6;
        sq = 1 + 0.12 * (1 - k);
      }
      const w = 34 * sq;
      const h = 34 / sq;
      ctx.drawImage(pkChestSprite(pk.kind === 'goldChest', false), pk.x - w / 2, pk.y - 32 / sq - lift, w, h);
      return;
    }
    // 땅 물건: 둥실 떠 있고(그림자는 땅에), 처음엔 톡 튀어나온다(등롱이 떨군 것은 등롱에서 포물선으로)
    let hop = 0;
    let s = 1;
    let x = pk.x;
    let y = pk.y;
    if (age < PK_DROP_HOP) {
      const k = age / PK_DROP_HOP;
      hop = Math.sin(k * Math.PI) * 18;
      s = 0.6 + 0.4 * easeOutCubic(Math.min(1, k * 1.6));
      const from = dropFrom.get(pk.id);
      if (from) {
        x = from.x + (pk.x - from.x) * k;
        y = from.y + (pk.y - from.y) * k;
        hop = Math.sin(k * Math.PI) * 22;
      }
    } else if (dropFrom.size && dropFrom.has(pk.id)) dropFrom.delete(pk.id);
    const bob = Math.sin(clock * 3 + pk.id) * 1.6;
    ctx.fillStyle = 'rgba(3,6,12,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y, 7.5 * s, 2.6 * s, 0, 0, TAU);
    ctx.fill();
    const size = 24 * s;
    ctx.drawImage(pkItemSprite(pk.kind), x - size / 2, y - 5 - hop + bob - size * (23 / 24), size, size);
  }

  function drawEnemy() {
    return false;
  }
  function drawEnemyOver() {}

  // ── 땅(조명 아래): 켜진 등롱이 밝힌 넓이(나방이 느려지는 자리)를 옅은 점선 고리로 ──
  function drawUnder(state) {
    if (!state.lanterns) return;
    ctx.save();
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -clock * 8;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffcf7a';
    for (const lt of state.lanterns) {
      const left = lt.litUntil - state.t;
      if (!(left > 0) || !isOnScreen(camera, lt.x, lt.y, 100)) continue;
      ctx.globalAlpha = 0.28 * Math.min(1, left / PK_LIT_WARN);
      ctx.beginPath();
      ctx.arc(lt.x + LL.lx, lt.y + 2, 90, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ── 조명 위(탄 아래): 빛 방울, 등롱 불꽃, 물건 반짝임, 상자 빛기둥, 자석 물결 ──
  function drawWorld(state, busyNow) {
    const pl = state.player;
    const t = state.t;
    ctx.globalCompositeOperation = 'lighter';
    // 상자: 멀리서도 보이는 옅은 빛기둥 + 도는 반짝임
    for (const pk of state.pickups) {
      if ((pk.kind !== 'chest' && pk.kind !== 'goldChest') || !isOnScreen(camera, pk.x, pk.y - 100, 140)) continue;
      const gold = pk.kind === 'goldChest';
      const age = t - (pk.born ?? -9);
      if (age < PK_CHEST_FALL) continue;
      const pulse = 0.75 + 0.25 * Math.sin(clock * 3);
      ctx.globalAlpha = pulse;
      ctx.drawImage(pkPillarSprite(gold, false), pk.x - (gold ? 11 : 8), pk.y - 230, gold ? 22 : 16, 220);
      ctx.globalAlpha = 0.55 * pulse;
      ctx.drawImage(glowSprite(pk.el ? taColor(pk.el) : '#ffd23f'), pk.x - (pk.el ? 40 : 26), pk.y - (pk.el ? 54 : 40), pk.el ? 80 : 52, pk.el ? 80 : 52);
      // v0.28 속성을 지닌 대장이 떨군 상자: 안에 든 속성 그림이 위에 떠 있다
      if (pk.el) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        const s = 27 + 1.6 * Math.sin(clock * 4);
        ctx.drawImage(kiCanvas(`el-${pk.el}`), pk.x - s / 2, pk.y - 62 + Math.sin(clock * 2.4) * 3 - s / 2, s, s);
        ctx.globalCompositeOperation = 'lighter';
      }
      for (let i = 0; i < (gold ? 4 : 3); i++) {
        const a = clock * 1.8 + (i * TAU) / (gold ? 4 : 3);
        const sx = pk.x + Math.cos(a) * 18;
        const sy = pk.y - 14 + Math.sin(a) * 6 - 6;
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(clock * 6 + i);
        ctx.drawImage(glowSprite('#fff0c0'), sx - 3.5, sy - 3.5, 7, 7);
      }
    }
    // 땅 물건: 종류 색 후광 + 가끔 반짝
    for (const pk of state.pickups) {
      if (pk.kind === 'mote' || pk.kind === 'chest' || pk.kind === 'goldChest' || !isOnScreen(camera, pk.x, pk.y, 30)) continue;
      const bob = Math.sin(clock * 3 + pk.id) * 1.6;
      ctx.globalAlpha = 0.4 + 0.15 * Math.sin(clock * 4 + pk.id);
      ctx.drawImage(glowSprite(PK_ITEM_GLOW[pk.kind] || '#ffe08a'), pk.x - 16, pk.y - 26 + bob, 32, 32);
      const tw = (clock * 0.7 + pk.id * 0.37) % 1;
      if (tw < 0.16) {
        const k = Math.sin((tw / 0.16) * Math.PI);
        ctx.globalAlpha = k;
        ctx.drawImage(pkMoteSprite(4), pk.x + 5 - 6 * k, pk.y - 22 + bob - 6 * k, 12 * k, 12 * k);
      }
      if (pk.kind === 'bomb') {
        // 심지 불꽃
        const fl = 0.6 + 0.4 * Math.sin(clock * 30 + pk.id);
        ctx.globalAlpha = fl;
        ctx.drawImage(glowSprite('#ffb45a'), pk.x - 5, pk.y - 28 + bob, 10, 10);
      }
    }
    // 등롱: 켜진 불꽃, 꺼진 등롱의 "밝혀 봐" 반짝임
    if (state.lanterns) {
      for (const lt of state.lanterns) {
        if (!isOnScreen(camera, lt.x, lt.y - 30, 40)) continue;
        const lx = lt.x + LL.lx;
        const ly = lt.y + LL.ly;
        const left = lt.litUntil - t;
        if (left > 0) {
          const warn = left < PK_LIT_WARN && pkHash(Math.floor(clock * 8), lt.id) < 0.28;
          if (warn) continue;
          const fl = 0.85 + 0.15 * Math.sin(clock * 13 + lt.id) * Math.sin(clock * 7.7);
          ctx.globalAlpha = 0.6 * fl;
          ctx.drawImage(glowSprite(LL.glow, 128), lx - 26, ly - 26, 52, 52);
          ctx.globalAlpha = 0.9 * fl;
          ctx.drawImage(glowSprite('#fff0c0'), lx - 6, ly - 6, 12, 12);
        } else {
          const hinted = lt.hint || hintAt.has(lt.id);
          const tw = (clock * (hinted ? 1.2 : 0.45) + lt.id * 0.29) % 1;
          if (tw < 0.22) {
            const k = Math.sin((tw / 0.22) * Math.PI) * (hinted ? 1.6 : 1);
            ctx.globalAlpha = Math.min(1, 0.85 * k);
            ctx.drawImage(pkMoteSprite(2), lx - 7 * k, ly - 7 * k, 14 * k, 14 * k);
          }
          ctx.globalAlpha = hinted ? 0.35 + 0.2 * Math.sin(clock * 6) : 0.14;
          ctx.drawImage(glowSprite(LL.glow), lx - 8, ly - 8, 16, 16);
        }
      }
    }
    // 빛 방울
    const moteSz = PK_MOTE_SIZE;
    ctx.globalAlpha = 1;
    let flying = 0;
    for (const pk of state.pickups) {
      if (pk.kind !== 'mote') continue;
      if (!isOnScreen(camera, pk.x, pk.y, 20)) continue;
      const tier = pkTier(pk.value || 1);
      const age = t - (pk.born ?? -9);
      let lift = 8;
      let s = 1;
      if (age < 0.36) {
        const k = age / 0.36;
        lift += Math.sin(k * Math.PI) * 12;
        s = 0.5 + 0.5 * Math.min(1, k * 2);
      }
      if (pk.fly) flying++;
      else lift += Math.sin(clock * 2.6 + pk.id * 1.3) * 1.6;
      const size = moteSz[tier] * s * (1 + 0.08 * Math.sin(clock * 5 + pk.id));
      ctx.drawImage(pkMoteSprite(tier), pk.x - size / 2, pk.y - lift - size / 2, size, size);
    }
    // 날아오는 방울 꼬리(피오 쪽으로 빨려 든다)
    if (flying) {
      ctx.lineCap = 'round';
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#a8f4e0';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      for (const pk of state.pickups) {
        if (pk.kind !== 'mote' || !pk.fly || !isOnScreen(camera, pk.x, pk.y, 20)) continue;
        const dx = pl.x - pk.x;
        const dy = pl.y - 16 - pk.y;
        const d = Math.hypot(dx, dy) || 1;
        ctx.moveTo(pk.x, pk.y - 8);
        ctx.lineTo(pk.x - (dx / d) * 14, pk.y - 8 - (dy / d) * 14);
      }
      ctx.stroke();
    }
    // 자석 물결: 피오에서 넓게 퍼지는 빨강·파랑 두 겹 고리
    for (const s of sweeps) {
      if (!s.on) continue;
      const k = s.t / 0.9;
      const r = 20 + easeOutCubic(k) * 520;
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.lineWidth = 8 * (1 - k) + 2;
      ctx.strokeStyle = '#ff8a7a';
      ctx.beginPath();
      ctx.arc(s.x, s.y - 14, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#9fd8ff';
      ctx.beginPath();
      ctx.arc(s.x, s.y - 14, r * 0.92, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawShots() {}

  // ── 효과: 열린 상자의 빛기둥(하늘로)과 빛살 ──
  function drawFx(state) {
    ctx.globalCompositeOperation = 'lighter';
    for (const o of opens) {
      if (!o.on) continue;
      const k = o.t / 3.2;
      const rise = easeOutCubic(Math.min(1, o.t / 0.35));
      const fade = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      const w = (o.gold ? 34 : 26) * (1 - k * 0.5);
      const top = o.y - 16 - 900 * rise;
      ctx.globalAlpha = fade;
      if (o.y - 16 - top > 1) ctx.drawImage(pkPillarSprite(o.gold, true), o.x - w / 2, top, w, o.y - 16 - top);
      // 빛살(천천히 돈다)
      ctx.globalAlpha = 0.28 * fade;
      ctx.fillStyle = o.tint || (o.gold ? '#ffd23f' : '#fff2c4');
      const rays = o.gold ? 12 : 8;
      const len = 120 * rise;
      for (let i = 0; i < rays; i++) {
        const a = clock * 0.6 + (i / rays) * TAU;
        ctx.beginPath();
        ctx.moveTo(o.x, o.y - 18);
        ctx.lineTo(o.x + Math.cos(a - 0.06) * len, o.y - 18 + Math.sin(a - 0.06) * len * 0.6);
        ctx.lineTo(o.x + Math.cos(a + 0.06) * len, o.y - 18 + Math.sin(a + 0.06) * len * 0.6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 0.7 * fade;
      ctx.drawImage(glowSprite(o.gold ? '#ffd23f' : '#fff0c0'), o.x - 40, o.y - 58, 80, 80);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawTop() {}

  // ── 화면 가장자리: 상자(가까운 순, 최대 2), 가장 가까운 꺼진 등롱(옅게, 자리가 남을 때만) ──
  function drawScreen(state, w, h) {
    let used = bxEdgeBudget.used;
    const max = bxEdgeBudget.max;
    const pl = state.player;
    // 상자: 많아야 2~3개라 정렬 없이 가까운 둘만
    let a = null;
    let b = null;
    let da = Infinity;
    let db = Infinity;
    for (const pk of state.pickups) {
      if (pk.kind !== 'chest' && pk.kind !== 'goldChest') continue;
      const d = (pk.x - pl.x) ** 2 + (pk.y - pl.y) ** 2;
      if (d < da) { b = a; db = da; a = pk; da = d; } else if (d < db) { b = pk; db = d; }
    }
    if (a && used < max && chestBadge(a, w, h)) used++;
    if (b && used < max && chestBadge(b, w, h)) used++;
    // 꺼진 등롱: 가장 가까운 하나를 옅게(위협·상자 표시가 둘 이상이거나 보스·중간 보스와 싸우는 중이면 생략)
    const fighting = (state.boss && state.boss.state !== 'dead') || state.midboss;
    if (used < 2 && state.lanterns && !fighting) {
      let best = null;
      let bd = Infinity;
      for (const lt of state.lanterns) {
        if (lt.litUntil > state.t) continue;
        const d = (lt.x - pl.x) ** 2 + (lt.y - pl.y) ** 2;
        if (d < bd) { bd = d; best = lt; }
      }
      if (best && bxEdgeSpot(camera, w, h, best.x + LL.lx, best.y + LL.ly, spot)) {
        bxEdgeBadge(ctx, spot.x, spot.y, spot.angle, 'lantern', '#c8a060', false, true, clock);
        used++;
      }
    }
    bxEdgeBudget.used = used;
  }

  function chestBadge(pk, w, h) {
    if (!bxEdgeSpot(camera, w, h, pk.x, pk.y - 14, spot)) return false;
    const gold = pk.kind === 'goldChest';
    bxEdgeBadge(ctx, spot.x, spot.y, spot.angle, gold ? 'goldChest' : 'chest', pk.el ? taColor(pk.el) : gold ? '#ffd23f' : '#ffcf7a', true, false, clock);
    return true;
  }

  return { killCauses, reset, prewarm, handle, onKill, update, addLights, collect, drawItem, drawEnemy, drawEnemyOver, drawUnder, drawWorld, drawShots, drawFx, drawTop, drawScreen };
}
