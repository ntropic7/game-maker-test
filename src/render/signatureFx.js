// v0.22 「빛을 잇는 밤」 시그니처 그림(Art). 설계 docs/design/afterlight-v022-signature.md §2·§3.2~3.4·§7·§11·§12.
// 화면에서 크고 또렷하게 읽혀야 하는 두 순간: "맡기면 무기가 금빛으로 빛을 머금는다", "보스를 등대로 끌고 와 맡기면 어둠 껍데기가 깨진다".
// 1) 빛 머금기(state.infusion = { until, dur, gold } | null, 켜짐 = state.t < until)
//    - 주인공 발밑 금빛 고리와 도는 별 셋(끝나기 1.5초 전부터 깜빡인다), 줄 등불 번쩍임(시작 때 머리부터 꼬리까지 차례로,
//      머금는 동안은 빛 한 점이 줄을 따라 흐른다), 시작 번쩍임(사건 infuse: 등대에서 주인공으로 빛줄기 + 고리).
//    - 무기의 금빛(빛탄·반딧불·장판 가장자리·포탑과 토템 불꽃)은 각 모듈이 sgInfused(state)를 보고 미리 구운 금빛 그림·색으로 바꿔 그린다.
//      낱알마다 빛·가산 그리기를 더하지 않는다(3막 최대 렌더 7.6/8ms, 여유가 작다).
// 2) 어둠 껍데기(보스·포획자 객체 shell = { on, closedAt, cracked, index })
//    - 몸을 감싼 어두운 껍질 한 장(미리 구움, 조명 아래 몸과 함께), 조명 위에는 옅은 보랏빛 테(어둠에서도 읽히게)와 금 간 자리의 금빛 금.
//    - 사건: shellClose(조각이 모여 닫힌다) · shellPing(작은 "팅", 코어가 0.15초에 한 번까지) · shellCrack(금이 간다) · shellBreak(큰 조각·빛·흔들림 = 절정).
// 3) 우리(cages = [{ n, named, open }]): 보스마다 모양(왕밤송이 = 밤송이 껍질 우리, 왕거미 = 거미줄 고치, 장수풍뎅이 = 나무 우리, 작은 포획자 "망태 대장" = 매단 짚 망태).
//    사건 cageOpen이면 조각이 튀고 사람이 포물선으로 쏟아진다(renderer가 dropOffset만큼 옮겨 그린다). 붙잡혔던 사람(captive)은 6초 동안 분홍 금빛 고리.
// 4) 성난 보스(state.actBoss.enraged 또는 보스 객체 enraged): 붉은 기운과 붉은 윤곽 고리. 사건 bossEnrage에 붉은 김.
// 5) 금빛 예고 원 "보스 들어옴"(state.lighthouse.preview.bossIn): 원이 금빛으로 고동치고 보스 쪽 호가 밝아지며 보스 표지가 켜진다.
// 6) 진화 번쩍임(사건 evolved): 0.5초 동안 주인공 흰빛(rosterFx가 heroGlow()로 겹쳐 그린다) + 퍼지는 고리.
//    주인공 외형 열쇠 lookKey(state)는 sprites.js 'pio'·'dodam' 그림 캐시 열쇠가 된다(무기마다 큰 모습: 등불 지팡이·별 모자·별빛 망토 등).
// 인터페이스(renderer.js): reset · prewarm(state) · handle(event, state) → 이 모듈만 쓰는 사건이면 true · update(dt, state, busy)
//   · addLights(lighting, state) · drawBossOver(e, state)(깊이 정렬 패스, 보스 몸 바로 뒤) · drawWorld(state)(조명 위) · drawTop(state)
//   · dropOffset(v, out) → 쏟아지는 중이면 true · heroGlow() · lookKey(state)
//   · leanCamera(tx, ty, state, camera, reduce, out) → 절정 카메라 기울이기(아래 7). 기울이는 중이면 true(out에 옮긴 카메라 중심)
// 7) 절정 카메라(PM 2차): 껍데기를 닫은 막 보스·포획자가 "보스 들어옴"(shell.inRange · preview.bossIn · 사건 bossInRange)이면 카메라 중심을
//    피오와 그 보스의 가운데 쪽으로 부드럽게 옮긴다(보스가 화면 안쪽 여백에 들어오는 만큼만, 배율은 그대로, 피오는 늘 화면 안).
//    깨지면(shellBreak) 그 자리를 1초 붙잡았다가 피오로 돌아온다. 움직임 줄이기면 옮기는 폭을 반으로. 카메라 값만 바꾼다(그리기 비용 없음).
import { TAU, clamp, lerp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { starSprite } from './golden.js';
import { BA_R, baPoseSeen, baCenter } from './bossArt.js';
import { HERO_ELEMENTS } from './heroStage.js';

const SG_PX = 2; // 굽기 해상도(월드 1단위당 픽셀)
const SG_INK = '#140f1f';
const SG_GOLD = '#ffd23f';
const SG_RING_BLINK = 1.5; // 머금기가 끝나기 이 초 전부터 고리가 깜빡인다(설계 §2)
const SG_CLOSE = 0.38; // 껍데기가 닫히는 연출 시간
const SG_ARC = 0.62; // 우리에서 쏟아진 사람이 날아 내려앉는 시간
const SG_CAPTIVE_SHOW = 6; // 붙잡혔던 사람을 구분해 보이는 시간(초)
const SG_LINE_STEP = 0.035; // 시작 번쩍임이 줄을 따라 한 사람씩 넘어가는 간격
const SG_LEAN_HOLD = 1; // 껍데기가 깨진 뒤 그 자리를 붙잡는 시간(초)
const SG_LEAN_IN = 5; // 기울이기 무게가 오르는 빠르기(1/초, 약 0.4초)
const SG_LEAN_OUT = 3; // 돌아오는 빠르기(1/초, 약 0.7초)
const SG_HUD_CSS = 210; // 위쪽 HUD(하트·막대·보스 막대 세 줄 ~165px)와 그 아래 알림 띠(~205px) 높이(CSS px): 보스는 그 아래, 피오도 그 아래에 둔다

// 머금기 켜짐(계약 §12.1: 켜짐은 state.t < until). 코어의 infusionOn(state)과 같은 읽기(코어 도우미가 없어도 그림이 돈다)
export function sgInfused(state) {
  const inf = state && state.infusion;
  return Boolean(inf) && state.t < inf.until;
}

function sgCanvas(w, h, px = SG_PX) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  return { canvas, g };
}
function sgHash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function sgInk(g, fill, path, line = 1.1) {
  g.beginPath();
  path();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = line;
  g.strokeStyle = SG_INK;
  g.stroke();
}

// ── 어둠 껍데기 한 장(단위 타원 100×100에 그린 것을 몸 크기로 늘린다): 어두운 판 조각, 보랏빛 이음선, 윗부분 윤기.
// cracked = 금 간 껍데기(금빛 금이 새는 틈). 조명 아래 몸 위에 덮인다(몸이 비쳐 보이게 0.85 정도로 그린다).
const sgShellCache = [null, null];
function sgShellSprite(cracked) {
  const i = cracked ? 1 : 0;
  if (sgShellCache[i]) return sgShellCache[i];
  const { canvas, g } = sgCanvas(100, 100);
  const body = g.createRadialGradient(40, 34, 6, 50, 52, 52);
  body.addColorStop(0, 'rgba(70,56,110,0.62)');
  body.addColorStop(0.55, 'rgba(34,24,58,0.78)');
  body.addColorStop(1, 'rgba(14,9,26,0.9)');
  g.beginPath();
  g.ellipse(50, 50, 48, 48, 0, 0, TAU);
  g.fillStyle = body;
  g.fill();
  // 판 조각 이음선(육각 비슷한 판이 겹친 껍질): 고정된 점에서 바깥으로 뻗는 금
  g.save();
  g.beginPath();
  g.ellipse(50, 50, 47, 47, 0, 0, TAU);
  g.clip();
  g.strokeStyle = 'rgba(150,128,220,0.42)';
  g.lineWidth = 1.6;
  const pts = [];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + sgHash(k, 3) * 0.5;
    const d = 16 + sgHash(k, 7) * 14;
    pts.push([50 + Math.cos(a) * d, 50 + Math.sin(a) * d]);
  }
  g.beginPath();
  for (let k = 0; k < pts.length; k++) {
    const [x, y] = pts[k];
    const [nx, ny] = pts[(k + 1) % pts.length];
    g.moveTo(x, y);
    g.lineTo(nx, ny);
    const a = Math.atan2(y - 50, x - 50);
    g.moveTo(x, y);
    g.lineTo(50 + Math.cos(a) * 52, 50 + Math.sin(a) * 52);
  }
  g.stroke();
  // 판마다 살짝 다른 어둠(판 조각으로 읽히게)
  for (let k = 0; k < pts.length; k += 2) {
    const [x, y] = pts[k];
    g.fillStyle = 'rgba(8,4,16,0.22)';
    g.beginPath();
    g.ellipse(x, y, 9, 7, sgHash(k, 9) * 3, 0, TAU);
    g.fill();
  }
  if (cracked) {
    // 금 간 틈: 굵은 어두운 금 위에 금빛 심(조명 위에서 sgCrackGlow가 한 번 더 빛난다)
    const cracks = [
      [[50, 4], [46, 20], [55, 31], [49, 47], [58, 60]],
      [[10, 44], [24, 48], [31, 41], [44, 50]],
      [[88, 30], [76, 40], [80, 52], [66, 61], [72, 78]],
    ];
    for (const [w, color] of [[4.2, 'rgba(10,4,6,0.9)'], [1.8, '#ffc94a'], [0.8, '#fff6d0']]) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      for (const c of cracks) {
        g.moveTo(c[0][0], c[0][1]);
        for (let k = 1; k < c.length; k++) g.lineTo(c[k][0], c[k][1]);
      }
      g.stroke();
    }
  }
  g.restore();
  // 테(어두운 바깥 선 + 보랏빛 안쪽 선)와 윗부분 윤기
  g.beginPath();
  g.ellipse(50, 50, 48, 48, 0, 0, TAU);
  g.lineWidth = 2.6;
  g.strokeStyle = SG_INK;
  g.stroke();
  g.beginPath();
  g.ellipse(50, 50, 45.5, 45.5, 0, 0, TAU);
  g.lineWidth = 1.6;
  g.strokeStyle = 'rgba(170,150,240,0.55)';
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath();
  g.ellipse(36, 22, 18, 7, -0.45, 0, TAU);
  g.fill();
  sgShellCache[i] = canvas;
  return canvas;
}
// 조명 위 테두리 빛(보랏빛 고리 한 장, 가산): 어둠 속에서도 "껍질에 싸였다"가 읽힌다
let sgRimCache = null;
function sgRimSprite() {
  if (sgRimCache) return sgRimCache;
  const { canvas, g } = sgCanvas(100, 100, 1.4);
  for (const [w, a] of [[9, 0.12], [5, 0.22], [2.2, 0.55]]) {
    g.beginPath();
    g.ellipse(50, 50, 46, 46, 0, 0, TAU);
    g.lineWidth = w;
    g.strokeStyle = `rgba(176,150,255,${a})`;
    g.stroke();
  }
  sgRimCache = canvas;
  return canvas;
}
// 금 간 자리의 금빛(가산, 깜빡이며 새어 나온다). sgShellSprite(true)의 금과 같은 자리
let sgCrackCache = null;
function sgCrackSprite() {
  if (sgCrackCache) return sgCrackCache;
  const { canvas, g } = sgCanvas(100, 100, 1.4);
  const cracks = [
    [[50, 4], [46, 20], [55, 31], [49, 47], [58, 60]],
    [[10, 44], [24, 48], [31, 41], [44, 50]],
    [[88, 30], [76, 40], [80, 52], [66, 61], [72, 78]],
  ];
  for (const [w, color] of [[7, 'rgba(255,170,60,0.35)'], [3, 'rgba(255,214,120,0.8)']]) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    for (const c of cracks) {
      g.moveTo(c[0][0], c[0][1]);
      for (let k = 1; k < c.length; k++) g.lineTo(c[k][0], c[k][1]);
    }
    g.stroke();
  }
  sgCrackCache = canvas;
  return canvas;
}

// ── 우리(보스마다 모양). 뒤 판(back) → 갇힌 사람(sprites 'villager' 웅크림) → 앞 창살(front). 열린 우리는 부서진 앞(open)만, 사람 없이.
// 크기: 단위 28×32(발밑 = 바닥 가운데). 그릴 때 배율을 곱한다.
const SG_CAGE_W = 28;
const SG_CAGE_H = 32;
const sgCageCache = {};
function sgCageSprite(style, part) {
  const key = `${style}|${part}`;
  if (sgCageCache[key]) return sgCageCache[key];
  const { canvas, g } = sgCanvas(SG_CAGE_W, SG_CAGE_H, 2.4);
  g.translate(SG_CAGE_W / 2, SG_CAGE_H - 1);
  if (style === 'husk') sgPaintHusk(g, part);
  else if (style === 'cocoon') sgPaintCocoon(g, part);
  else if (style === 'sack') sgPaintSack(g, part);
  else sgPaintCrate(g, part);
  sgCageCache[key] = canvas;
  return canvas;
}
// 왕밤송이: 반쯤 벌어진 밤송이 껍질 두 쪽 사이에 갇혔다(가시 껍질 + 덩굴 창살)
function sgPaintHusk(g, part) {
  if (part === 'back') {
    sgInk(g, '#3a2614', () => g.ellipse(0, -13, 11.5, 12, 0, 0, TAU), 1.2);
    g.fillStyle = 'rgba(255,200,120,0.16)';
    g.beginPath();
    g.ellipse(0, -11, 7, 7, 0, 0, TAU);
    g.fill();
    return;
  }
  const open = part === 'open';
  for (const side of [-1, 1]) {
    g.save();
    if (open) {
      g.translate(side * 6, -4);
      g.rotate(side * 0.7);
      g.translate(-side * 6, 4);
    }
    // 껍질 반쪽(가시가 바깥으로)
    sgInk(g, '#8a5a2a', () => { g.moveTo(0, -1); g.quadraticCurveTo(side * 15, -3, side * 13, -16); g.quadraticCurveTo(side * 10, -26, 0, -26); g.quadraticCurveTo(side * 6, -14, 0, -1); g.closePath(); }, 1.2);
    g.strokeStyle = '#c8a050';
    g.lineWidth = 1.1;
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + side * (0.35 + k * 0.34);
      const x = side * 7 + Math.cos(a) * 8;
      const y = -13 + Math.sin(a) * 11;
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4);
    }
    g.stroke();
    g.restore();
  }
  if (!open) {
    // 덩굴 창살(사람 앞을 가로지르는 초록 덩굴 셋)
    g.strokeStyle = SG_INK;
    g.lineWidth = 2.4;
    g.beginPath();
    for (const y of [-19, -12, -5]) { g.moveTo(-8, y); g.quadraticCurveTo(0, y + 2.5, 8, y); }
    g.stroke();
    g.strokeStyle = '#6aa04a';
    g.lineWidth = 1.3;
    g.stroke();
  }
}
// 왕거미: 거미줄 고치(얼굴만 내놓고 칭칭 감겼다). 열리면 찢긴 실 자락만 남는다
function sgPaintCocoon(g, part) {
  if (part === 'back') {
    sgInk(g, '#d8d4e8', () => g.ellipse(0, -14, 10.5, 14, 0, 0, TAU), 1.2);
    g.fillStyle = 'rgba(60,50,90,0.35)';
    g.beginPath();
    g.ellipse(0, -16, 6, 6.5, 0, 0, TAU);
    g.fill();
    return;
  }
  if (part === 'open') {
    // 찢긴 고치: 아래쪽 반만 남고 실 자락이 늘어진다
    sgInk(g, '#d8d4e8', () => { g.moveTo(-10, -12); g.quadraticCurveTo(-11, 0, 0, 0); g.quadraticCurveTo(11, 0, 10, -12); g.lineTo(6, -8); g.lineTo(3, -13); g.lineTo(-1, -8); g.lineTo(-5, -13); g.closePath(); }, 1.1);
    g.strokeStyle = 'rgba(240,238,255,0.8)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(-8, -12); g.quadraticCurveTo(-12, -20, -9, -26);
    g.moveTo(7, -12); g.quadraticCurveTo(12, -18, 10, -24);
    g.stroke();
    return;
  }
  // 앞: 고치 위·아래를 덮고 가운데 얼굴 구멍만 남긴다 + 감긴 실
  sgInk(g, '#eeeaf8', () => { g.moveTo(-10.5, -12); g.quadraticCurveTo(-11, 0, 0, 0); g.quadraticCurveTo(11, 0, 10.5, -12); g.quadraticCurveTo(4, -8.5, 0, -8.5); g.quadraticCurveTo(-4, -8.5, -10.5, -12); g.closePath(); }, 1.1);
  sgInk(g, '#eeeaf8', () => { g.moveTo(-10, -18); g.quadraticCurveTo(-9, -28, 0, -28); g.quadraticCurveTo(9, -28, 10, -18); g.quadraticCurveTo(4, -21, 0, -21); g.quadraticCurveTo(-4, -21, -10, -18); g.closePath(); }, 1.1);
  g.strokeStyle = 'rgba(150,140,190,0.7)';
  g.lineWidth = 0.8;
  g.beginPath();
  for (let k = 0; k < 4; k++) {
    g.moveTo(-10, -2.5 - k * 2.2); g.quadraticCurveTo(0, -1 - k * 2.2, 10, -3.5 - k * 2.2);
  }
  for (let k = 0; k < 3; k++) {
    g.moveTo(-9, -21 - k * 2.2); g.quadraticCurveTo(0, -19.5 - k * 2.2, 9, -22 - k * 2.2);
  }
  g.stroke();
  // 꼭대기에 매단 실(왕거미 배에 붙어 있다)
  g.strokeStyle = 'rgba(240,238,255,0.9)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, -28); g.lineTo(0, -31);
  g.stroke();
}
// 작은 포획자 "망태 대장"(큰 나방): 실 두 가닥에 매단 짚 망태(그물 자루). 그물 틈으로 갇힌 사람이 보이고, 위는 끈으로 졸라맸다.
// 열리면 끈이 풀려 자루 입이 벌어지고 그물이 아래로 늘어진다
function sgPaintSack(g, part) {
  if (part === 'back') {
    // 자루 안쪽(어두운 짚 빛)
    sgInk(g, '#5a4426', () => { g.moveTo(-8, -22); g.quadraticCurveTo(-13, -10, -9, -2); g.quadraticCurveTo(0, 2, 9, -2); g.quadraticCurveTo(13, -10, 8, -22); g.closePath(); }, 1.1);
    return;
  }
  const open = part === 'open';
  g.save();
  // 자루 테(바깥 짚 줄)
  g.beginPath();
  if (open) { g.moveTo(-12, -16); g.quadraticCurveTo(-13, -6, -9, -1.5); g.quadraticCurveTo(0, 2, 9, -1.5); g.quadraticCurveTo(13, -6, 12, -16); }
  else { g.moveTo(-8, -22); g.quadraticCurveTo(-13, -10, -9, -2); g.quadraticCurveTo(0, 2, 9, -2); g.quadraticCurveTo(13, -10, 8, -22); }
  g.lineWidth = 3;
  g.strokeStyle = SG_INK;
  g.stroke();
  g.lineWidth = 1.7;
  g.strokeStyle = '#d8b878';
  g.stroke();
  // 그물 눈(엇갈린 짚 줄): 사람이 비쳐 보이게 굵기는 가늘게
  g.beginPath();
  if (open) { g.moveTo(-11.5, -14); g.quadraticCurveTo(-12, -5, -8.5, -1.5); g.quadraticCurveTo(0, 2, 8.5, -1.5); g.quadraticCurveTo(12, -5, 11.5, -14); g.closePath(); }
  else { g.moveTo(-8, -22); g.quadraticCurveTo(-13, -10, -9, -2); g.quadraticCurveTo(0, 2, 9, -2); g.quadraticCurveTo(13, -10, 8, -22); g.closePath(); }
  g.clip();
  g.strokeStyle = 'rgba(20,14,10,0.75)';
  g.lineWidth = 1.6;
  g.beginPath();
  for (let k = -4; k <= 4; k++) {
    g.moveTo(k * 4.2 - 12, open ? -16 : -24); g.lineTo(k * 4.2 + 12, 4);
    g.moveTo(k * 4.2 + 12, open ? -16 : -24); g.lineTo(k * 4.2 - 12, 4);
  }
  g.stroke();
  g.strokeStyle = '#e8cc8a';
  g.lineWidth = 0.8;
  g.stroke();
  g.restore();
  if (open) {
    // 풀린 끈 두 가닥이 늘어진다
    g.strokeStyle = '#d8b878';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-12, -16); g.quadraticCurveTo(-15, -10, -13, -5);
    g.moveTo(12, -16); g.quadraticCurveTo(15, -11, 14, -6);
    g.stroke();
    return;
  }
  // 졸라맨 자루 목과 매듭, 매다는 고리
  sgInk(g, '#c8a060', () => g.ellipse(0, -22.5, 8.5, 2.2, 0, 0, TAU), 1);
  sgInk(g, '#a8803e', () => { g.moveTo(-3.5, -24); g.quadraticCurveTo(0, -27.5, 3.5, -24); g.quadraticCurveTo(0, -25.5, -3.5, -24); g.closePath(); }, 0.9);
  sgInk(g, '#d8b878', () => g.arc(0, -28, 1.8, 0, TAU), 0.9);
}
// 장수풍뎅이: 나무 우리(누리 우리와 같은 결, 등에 묶은 밧줄)
function sgPaintCrate(g, part) {
  if (part === 'back') {
    sgInk(g, '#4a3020', () => g.roundRect(-11, -26, 22, 25, 2), 1.2);
    return;
  }
  const open = part === 'open';
  sgInk(g, '#8a5a32', () => g.roundRect(-12.5, -3.5, 25, 4, 1.2), 1);
  sgInk(g, '#8a5a32', () => g.roundRect(-12.5, -28.5, 25, 4, 1.2), 1);
  g.strokeStyle = SG_INK;
  g.lineWidth = 2.4;
  g.beginPath();
  const bars = open ? [-11, 11] : [-11, -5.5, 0, 5.5, 11];
  for (const x of bars) { g.moveTo(x, -3.5); g.lineTo(x, -24.5); }
  g.stroke();
  g.strokeStyle = '#b07a46';
  g.lineWidth = 1.2;
  g.stroke();
  if (open) {
    // 부서진 앞 창살 두 대가 비스듬히 남는다
    g.strokeStyle = '#b07a46';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(-5, -3.5); g.lineTo(-1, -14);
    g.moveTo(5.5, -24.5); g.lineTo(2.5, -16);
    g.stroke();
  }
  // 밧줄 매듭
  sgInk(g, '#d8b878', () => g.arc(-12, -14, 1.8, 0, TAU), 0.8);
}

// 보스 종류(그림 자리 계산용)
function sgKindOf(e) {
  if (e.type === 'beetle' || e.kind === 'boss') return 'beetle';
  if (e.kind === 'queenSpider') return 'queen';
  if (e.kind === 'kingBurr' || e.midboss) return 'king';
  if (e.kind === 'moth') return 'moth';
  return 'other';
}
const SG_CAGE_STYLE = { king: 'husk', queen: 'cocoon', beetle: 'crate', moth: 'sack', other: 'crate' };
// 몸 자리: 가운데(cx, cy), 반지름(rx, ry), 바라보는 쪽(dir). 각 모듈의 그림 크기와 맞춘 값(bestiaryFx 왕밤송이 ×1.15·발밑 위 40,
// nightBeasts 왕거미 배 52·머리 30, sprites 장수풍뎅이 170×120 발밑 104, 우두머리 나방 ×1.6)
const sgAt = { x: 0, y: 0 };
function sgBody(e, kind, out) {
  const dir = e.facing < 0 ? -1 : 1;
  out.dir = dir;
  if (kind === 'king' || kind === 'queen' || kind === 'beetle') {
    // v0.27 막 보스 셋: 마지막으로 그린 자세(bossArt)에서 몸 가운데를 읽는다(떨어지는 중 · 웅크림 · 떨림을 우리와 테가 함께 따른다)
    const art = kind === 'king' ? 'kingBurr' : kind === 'queen' ? 'queenSpider' : 'beetle';
    const s = (e.radius || BA_R[art]) / BA_R[art];
    const p = baPoseSeen(e);
    if (p) baCenter(art, p, sgAt);
    else {
      sgAt.x = e.x;
      sgAt.y = e.y - (kind === 'king' ? 66 : kind === 'queen' ? 112 : 84) * s;
    }
    out.cx = sgAt.x;
    out.cy = sgAt.y;
    out.s = s;
    out.roll = p && kind === 'king' ? p.roll : 0;
    out.rx = (kind === 'king' ? 62 : kind === 'queen' ? 70 : 88) * s;
    out.ry = (kind === 'king' ? 62 : kind === 'queen' ? 74 : 76) * s;
  } else if (kind === 'moth') {
    const s = e.elite ? 1.6 : 1;
    out.cx = e.x;
    out.cy = e.y - 22 * s;
    out.rx = 26 * s;
    out.ry = 20 * s;
  } else {
    const r = e.radius || 18;
    out.cx = e.x;
    out.cy = e.y - r;
    out.rx = r * 1.4;
    out.ry = r * 1.4;
  }
  return out;
}
// 우리 자리(몸 자리 기준, i번째 우리): 왕밤송이는 껍질 위로 셋, 왕거미는 배 위에 셋, 장수풍뎅이는 등 위(가운데 누리 우리를 피해) 셋,
// 작은 포획자는 몸 아래 매단 하나. s = 그림 배율
const SG_KING_CAGE = [[-74, -26, -0.5], [74, -26, 0.5], [58, 46, 1.1]];
const SG_QUEEN_CAGE = [[-66, -34, -0.3], [66, -34, 0.3], [0, -78, 0]];
const SG_BEETLE_CAGE = [[-80, -28, -0.25], [80, -28, 0.25], [-46, -58, 0]];
function sgCageSpot(kind, g, e, i, count, out) {
  if (kind === 'king') {
    // 가시에 걸린 우리: 양어깨와 오른 아래(얼굴과 왕관을 가리지 않게). 구르면 몸과 함께 돈다
    const spot = SG_KING_CAGE[i % 3];
    const c = Math.cos(g.roll || 0);
    const n = Math.sin(g.roll || 0);
    const x = spot[0] * g.s;
    const y = spot[1] * g.s;
    out.x = g.cx + x * c - y * n;
    out.y = g.cy + x * n + y * c + 15;
    out.s = 0.92;
    out.tilt = spot[2] + (g.roll || 0);
  } else if (kind === 'queen') {
    // 배 둘레에 매단 고치 셋(불씨 무늬를 가리지 않게 양옆과 위)
    const spot = SG_QUEEN_CAGE[i % 3];
    out.x = g.cx + spot[0] * g.s;
    out.y = g.cy + spot[1] * g.s;
    out.s = 0.92;
    out.tilt = spot[2];
  } else if (kind === 'beetle') {
    // 양어깨 뒤 둘, 왼 뿔 갈래 아래 하나(오른 갈래는 누리 우리)
    const spot = SG_BEETLE_CAGE[i % 3];
    out.x = g.cx + spot[0] * g.s;
    out.y = g.cy + spot[1] * g.s;
    out.s = 0.88;
    out.tilt = spot[2];
  } else {
    out.x = g.cx;
    out.y = g.cy + g.ry + 26;
    out.s = 1;
    out.tilt = 0;
  }
  return out;
}

export function createSignatureFx({ ctx, camera, particles, sprites }) {
  let clock = 0;
  let busy = 0;
  let lastState = null;
  // 머금기: 시작 시각(렌더 시계), 줄 번쩍임 시작 시각, 등대 → 주인공 빛줄기
  let infuseAt = -9;
  let infuseGold = false;
  let lineFlashAt = -9;
  let infuseEndAt = -9;
  // 진화 번쩍임
  let evoAt = -9;
  // 보스별 시각 상태(보스 id → { closeAt, crackAt })
  const shellVis = new Map();
  // 쏟아지는 사람(주민 id → { sx, sy, t0, h })과 풀려난 시각(붙잡혔던 사람 구분)
  const arcs = new Map();
  const freedAt = new Map();
  // 사건 빛(껍데기 깨짐·우리 열림·머금기 시작)
  const lights = [];
  for (let i = 0; i < 8; i++) lights.push({ on: false, x: 0, y: 0, r: 0, t: 0, dur: 1, color: '#fff' });
  const geo = { cx: 0, cy: 0, rx: 0, ry: 0, dir: 1 };
  const spot = { x: 0, y: 0, s: 1, tilt: 0 };
  // 외형 열쇠(카드가 바뀔 때만 새 문자열)
  let lookSig = -1;
  let lookStr = '';
  let steamAcc = 0;
  // 절정 카메라: 무게(0~1), 보는 보스, bossInRange 시각, 깨진 뒤 붙잡는 끝 시각과 그 자리(깨진 순간 몸 자리)
  let leanW = 0;
  let leanBoss = null;
  let leanId = -1;
  let inRangeAt = -9;
  let holdUntil = -9;
  const leanHold = { cx: 0, cy: 0, rx: 0, ry: 0, top: 0 };
  const leanLast = { cx: 0, cy: 0, rx: 0, ry: 0, top: 0 }; // 마지막으로 본 자리(대상이 사라진 뒤 그 쪽에서 부드럽게 풀린다)

  function reset() {
    infuseAt = -9;
    lineFlashAt = -9;
    infuseEndAt = -9;
    evoAt = -9;
    shellVis.clear();
    arcs.clear();
    freedAt.clear();
    for (const l of lights) l.on = false;
    lookSig = -1;
    lookStr = '';
    lastState = null;
    leanW = 0;
    leanBoss = null;
    leanId = -1;
    inRangeAt = -9;
    holdUntil = -9;
    leanLast.rx = 0;
  }

  // 판 시작에 미리 굽는다(껍데기 두 장·테·금, 우리 네 모양, 금빛 빛 무리 색)
  function prewarm() {
    sprites.prewarm(() => {
      sgShellSprite(false);
      sgShellSprite(true);
      sgRimSprite();
      sgCrackSprite();
      for (const style of ['husk', 'cocoon', 'crate', 'sack']) for (const part of ['back', 'front', 'open']) sgCageSprite(style, part);
      // 머금기 금빛(빛탄·반딧불·장판·포탑·토템이 쓰는 색)과 껍데기·우리·성남 빛
      for (const color of [SG_GOLD, '#ffcc22', '#ffb43a', '#fffbe8', '#fff0a0', '#ffe08a', '#fff0c0', '#ffb0d8', '#ff3a2a', '#b8a0ff']) glowSprite(color);
      glowSprite('#ff3a2a', 128);
      for (let i = 0; i < 6; i++) starSprite('gold', i);
    });
  }

  function light(x, y, r, dur, color) {
    let pick = lights[0];
    for (const l of lights) {
      if (!l.on) { pick = l; break; }
      if (l.t / l.dur > pick.t / pick.dur) pick = l;
    }
    pick.on = true;
    pick.x = x;
    pick.y = y;
    pick.r = r;
    pick.t = 0;
    pick.dur = dur;
    pick.color = color;
  }

  function findBoss(state, id) {
    if (!state) return null;
    if (state.boss && state.boss.id === id) return state.boss;
    for (const e of state.enemies) if (e.id === id) return e;
    return null;
  }
  function visOf(id) {
    let v = shellVis.get(id);
    if (!v) {
      v = { closeAt: -9, crackAt: -9 };
      shellVis.set(id, v);
    }
    return v;
  }
  function findVillager(state, id) {
    for (const v of state.lost) if (v.id === id) return v;
    for (const v of state.line) if (v.id === id) return v;
    return null;
  }

  // 사건: 이 모듈만 쓰는 사건이면 true(renderer가 다른 모듈에 넘기지 않는다). evolved는 golden도 쓰므로 기록만 하고 false.
  function handle(event, state) {
    const p = particles;
    const q = 1 - busy * 0.45;
    const n = count => Math.max(1, Math.round(count * q));
    switch (event.type) {
      case 'evolved':
        evoAt = clock;
        return false;
      case 'infuse': {
        // 머금기 시작: 등대 → 주인공 빛줄기, 주인공 둘레 고리 둘, 금빛 불티, 줄 등불이 머리부터 차례로 번쩍
        const pl = state.player;
        infuseAt = clock;
        lineFlashAt = clock;
        infuseGold = Boolean(event.gold);
        const big = infuseGold ? 1.3 : 1;
        p.spawn({ kind: 'ring', x: pl.x, y: pl.y - 16, size: 14, endSize: 96 * big, life: 0.5, color: SG_GOLD, width: 5 });
        p.spawn({ kind: 'glow', x: pl.x, y: pl.y - 20, size: 54 * big, life: 0.4, color: '#ffe08a' });
        p.burst(pl.x, pl.y - 20, n(16 * big), { kind: 'spark', color: SG_GOLD, speed: 260, life: 0.5, size: 2.4 });
        if (infuseGold) {
          for (let i = 0; i < n(8); i++) {
            const a = (i / 8) * TAU;
            p.spawn({ kind: 'image', image: starSprite('gold', i % 6), x: pl.x, y: pl.y - 22, vx: Math.cos(a) * 220, vy: Math.sin(a) * 220, drag: 2.2, size: 9, endSize: 2, life: 0.8, additive: false });
          }
        }
        if (event.captives > 0) p.burst(pl.x, pl.y - 24, n(10), { kind: 'spark', color: '#ffb0d8', speed: 180, life: 0.6, size: 2.2 });
        light(pl.x, pl.y - 20, 180 * big, 0.6, '#ffd27a');
        addFlash(camera, infuseGold ? 0.22 : 0.14, '#ffe08a');
        return true;
      }
      case 'infuseEnd': {
        // 끝: 금가루가 발밑으로 사그라든다(내려가는 숨)
        const pl = state.player;
        infuseEndAt = clock;
        p.burst(pl.x, pl.y - 18, n(10), { kind: 'glow', color: '#ffe08a', speed: 50, life: 0.7, size: 3, gravity: 120 });
        return true;
      }
      case 'shellClose': {
        // 어둠 조각이 몸으로 모여 닫힌다: 바깥에서 안으로 빨려 드는 연기 + 조여드는 고리 + 낮은 흔들림
        const boss = findBoss(state, event.bossId);
        if (boss) visOf(boss.id).closeAt = clock;
        const g = boss ? sgBody(boss, sgKindOf(boss), geo) : { cx: event.x, cy: event.y - 40, rx: 50, ry: 50 };
        if (isOnScreen(camera, g.cx, g.cy, 160)) {
          const R = Math.max(g.rx, g.ry) * 1.7;
          for (let i = 0; i < n(12); i++) {
            const a = (i / 12) * TAU + Math.random() * 0.3;
            // 연기(smoke)는 인물 아래 층이라 보스 몸에 가린다: 위 층 점 입자로 빨려 들게 그린다
            p.spawn({ kind: 'dot', x: g.cx + Math.cos(a) * R, y: g.cy + Math.sin(a) * R * 0.8, vx: -Math.cos(a) * R * 2.4, vy: -Math.sin(a) * R * 1.9, drag: 1.4, size: 6, endSize: 2, life: 0.36, color: 'rgba(52,34,90,0.85)', additive: false });
          }
          p.spawn({ kind: 'ring', x: g.cx, y: g.cy, size: Math.max(g.rx, g.ry) * 2.2, endSize: Math.max(g.rx, g.ry) * 1.05, life: 0.34, color: '#b8a0ff', width: 4 });
          addTrauma(camera, 0.22);
        }
        return true;
      }
      case 'shellPing': {
        // "팅": 껍질에 튕긴 작은 불꽃(코어가 0.15초에 한 번까지). 작게, 둘만
        if (event.x === undefined || !isOnScreen(camera, event.x, event.y, 30)) return true;
        p.burst(event.x, event.y, 2, { kind: 'spark', color: '#e8e0ff', speed: 170, life: 0.16, size: 1.8 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 3, endSize: 12, life: 0.14, color: '#d8ccff', width: 1.6 });
        return true;
      }
      case 'shellCrack': {
        // 금이 간다(30초 막힘 방지): 금빛 금이 번쩍이고 부스러기가 떨어진다
        const boss = findBoss(state, event.bossId);
        if (!boss) return true;
        visOf(boss.id).crackAt = clock;
        const g = sgBody(boss, sgKindOf(boss), geo);
        if (!isOnScreen(camera, g.cx, g.cy, 120)) return true;
        p.burst(g.cx, g.cy - g.ry * 0.3, n(10), { kind: 'shard', color: '#4a3a6e', speed: 160, life: 0.8, size: 3.4, gravity: 420, spin: 8, additive: false });
        p.burst(g.cx, g.cy - g.ry * 0.3, n(8), { kind: 'spark', color: '#ffc94a', speed: 200, life: 0.4, size: 2 });
        light(g.cx, g.cy, 140, 0.4, '#ffc94a');
        addTrauma(camera, 0.16);
        return true;
      }
      case 'shellBreak': {
        // 절정: 껍질이 큰 조각으로 흩어지고 금빛 빛이 터진다(화면 번쩍·흔들림). 조각은 크고 무겁게, 빛은 넓게
        const boss = findBoss(state, event.bossId);
        if (boss) shellVis.delete(boss.id);
        const g = boss ? sgBody(boss, sgKindOf(boss), geo) : { cx: event.x, cy: event.y - 40, rx: 50, ry: 50 };
        const R = Math.max(g.rx, g.ry);
        // 절정 카메라: 깨진 자리를 1초 붙잡는다(우리가 열려 사람이 쏟아지는 것까지 화면 안에)
        holdUntil = clock + SG_LEAN_HOLD;
        leanHold.cx = g.cx;
        leanHold.cy = g.cy;
        leanHold.rx = g.rx;
        leanHold.ry = g.ry;
        leanHold.top = g.ry * (boss && boss.cages && boss.cages.length ? 1.4 : 1);
        for (let i = 0; i < n(18); i++) {
          const a = (i / 18) * TAU + Math.random() * 0.35;
          const sp = 240 + Math.random() * 220;
          p.spawn({ kind: 'shard', x: g.cx + Math.cos(a) * R * 0.6, y: g.cy + Math.sin(a) * R * 0.6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, size: 7 + Math.random() * 6, endSize: 3, life: 0.9 + Math.random() * 0.4, color: i % 3 === 0 ? '#5a4a8e' : '#2e2450', gravity: 520, spin: 9, drag: 0.8, additive: false });
        }
        p.burst(g.cx, g.cy, n(26), { kind: 'spark', color: SG_GOLD, speed: 420, life: 0.6, size: 2.8 });
        p.burst(g.cx, g.cy, n(10), { kind: 'spark', color: '#fff6d0', speed: 300, life: 0.45, size: 2.2 });
        p.spawn({ kind: 'ring', x: g.cx, y: g.cy, size: R * 0.8, endSize: R * 3.6, life: 0.55, color: SG_GOLD, width: 7 });
        p.spawn({ kind: 'glow', x: g.cx, y: g.cy, size: R * 2.6, life: 0.4, color: '#fff0c0' });
        light(g.cx, g.cy, 340, 0.75, '#ffe08a');
        addFlash(camera, 0.45, '#fff0c0');
        addTrauma(camera, 0.55);
        return true;
      }
      case 'cageOpen': {
        // 우리가 열린다: 조각이 튀고 사람이 포물선으로 쏟아진다(ids의 주민이 내려앉은 자리까지)
        const boss = findBoss(state, event.bossId);
        let sx = event.x;
        let sy = event.y;
        if (boss && boss.cages && event.index !== undefined) {
          const kind = sgKindOf(boss);
          const g = sgBody(boss, kind, geo);
          sgCageSpot(kind, g, boss, event.index, boss.cages.length, spot);
          sx = spot.x;
          sy = spot.y - 12 * spot.s;
        }
        if (sx === undefined) return true;
        const style = boss ? SG_CAGE_STYLE[sgKindOf(boss)] : 'crate';
        const chip = style === 'cocoon' ? '#e8e4f4' : style === 'husk' ? '#8a5a2a' : '#a8743e';
        p.burst(sx, sy, n(14), { kind: 'shard', color: chip, speed: 220, life: 0.9, size: 3.2, gravity: 460, spin: 9, additive: false });
        p.spawn({ kind: 'ring', x: sx, y: sy, size: 10, endSize: 70, life: 0.45, color: '#ffb0d8', width: 3 });
        p.burst(sx, sy, n(10), { kind: 'spark', color: '#ffe0f0', speed: 200, life: 0.5, size: 2.2 });
        light(sx, sy, 160, 0.6, '#ffc0d8');
        for (const id of Array.isArray(event.ids) ? event.ids : []) {
          const v = findVillager(state, id);
          const d = v ? Math.hypot(v.x - sx, v.y - sy) : 80;
          arcs.set(id, { sx, sy, t0: clock, h: 50 + d * 0.25 });
          freedAt.set(id, clock);
        }
        return true;
      }
      case 'captiveBanked': {
        // 붙잡혔던 사람을 맡겼다: 등실에서 분홍 금빛 불티(머금기 +0.5초가 여기서 온다)
        const lh = state.lighthouse;
        p.burst(lh.x, lh.y - 116, n(8 + Math.min(10, (event.n || 1) * 2)), { kind: 'spark', color: '#ffb0d8', speed: 200, life: 0.6, size: 2.4 });
        p.spawn({ kind: 'ring', x: lh.x, y: lh.y - 116, size: 10, endSize: 70, life: 0.45, color: '#ffd0e8', width: 3 });
        return true;
      }
      case 'bossInRange': {
        // 껍데기를 닫은 보스가 등대 폭발 반경 안으로 들어온 순간(소리와 같은 때): 보스 둘레 금빛 고리 한 번 + 불티. 원의 고동은 preview.bossIn이 맡는다
        const boss = findBoss(state, event.bossId);
        if (!boss) return true;
        leanId = boss.id;
        inRangeAt = clock;
        const g = sgBody(boss, sgKindOf(boss), geo);
        if (!isOnScreen(camera, g.cx, g.cy, 120)) return true;
        const R = Math.max(g.rx, g.ry);
        p.spawn({ kind: 'ring', x: g.cx, y: g.cy, size: R * 1.6, endSize: R * 1.05, life: 0.35, color: SG_GOLD, width: 4 });
        p.burst(g.cx, g.cy - g.ry * 0.5, n(10), { kind: 'spark', color: '#ffe08a', speed: 180, life: 0.45, size: 2.2 });
        return true;
      }
      case 'bossEnrage': {
        // 성난다: 붉은 김이 솟고 붉은 고리가 한 번 퍼진다
        const boss = findBoss(state, event.id);
        if (!boss) return true;
        const g = sgBody(boss, sgKindOf(boss), geo);
        p.burst(g.cx, g.cy - g.ry * 0.6, n(14), { kind: 'smoke', color: 'rgba(200,40,30,0.5)', speed: 90, life: 0.9, size: 10, endSize: 22, gravity: -60, additive: false });
        p.spawn({ kind: 'ring', x: g.cx, y: g.cy, size: Math.max(g.rx, g.ry), endSize: Math.max(g.rx, g.ry) * 2.4, life: 0.5, color: '#ff4a3a', width: 5 });
        addTrauma(camera, 0.3);
        return true;
      }
      default:
        return false;
    }
  }

  function update(dt, state, busyNow = 0) {
    clock += dt;
    busy = busyNow;
    lastState = state;
    // 절정 카메라: 붙잡는 중이거나 기울일 보스가 있으면 무게를 올리고, 없으면 내린다
    leanBoss = state && clock >= holdUntil ? leanOwner(state) : null;
    const want = clock < holdUntil || leanBoss ? 1 : 0;
    leanW += (want - leanW) * (1 - Math.exp(-dt * (want > leanW ? SG_LEAN_IN : SG_LEAN_OUT)));
    if (leanW < 0.002 && !want) leanW = 0;
    for (const l of lights) if (l.on && (l.t += dt) >= l.dur) l.on = false;
    // 다 내려앉은 포물선, 오래된 풀려남 기록은 지운다
    if (arcs.size) for (const [id, a] of arcs) if (clock - a.t0 > SG_ARC) arcs.delete(id);
    if (freedAt.size) for (const [id, t0] of freedAt) if (clock - t0 > SG_CAPTIVE_SHOW) freedAt.delete(id);
    // 성난 보스의 붉은 김(초당 몇 번만)
    const angry = state ? enragedBoss(state) : null;
    if (angry && isOnScreen(camera, angry.x, angry.y - 40, 60)) {
      steamAcc += dt * 4 * (1 - busy * 0.5);
      if (steamAcc >= 1) {
        steamAcc -= 1;
        const g = sgBody(angry, sgKindOf(angry), geo);
        particles.spawn({ kind: 'smoke', x: g.cx + (Math.random() - 0.5) * g.rx, y: g.cy - g.ry * 0.7, vx: (Math.random() - 0.5) * 20, vy: -50, size: 7, endSize: 16, life: 0.7, color: 'rgba(210,50,40,0.42)', additive: false });
      }
    } else steamAcc = 0;
  }

  // 성난 보스: 막 보스 기록(state.actBoss.enraged)이나 보스 객체 enraged
  function enragedBoss(state) {
    const ab = state.actBoss;
    if (ab && ab.enraged) {
      const boss = findBoss(state, ab.id);
      if (boss && !boss.dead) return boss;
    }
    if (state.boss && state.boss.enraged && state.boss.state !== 'dead') return state.boss;
    for (const e of state.enemies) if (e.enraged && !e.dead && (e.midboss || e.kind === 'queenSpider')) return e;
    return null;
  }

  function addLights(lighting, state) {
    for (const l of lights) {
      if (!l.on) continue;
      const k = 1 - l.t / l.dur;
      lighting.add(l.x, l.y, l.r, k, l.color, 0.24 * k);
    }
    // 머금는 동안 주인공에 빛을 더하지 않는다(더하면 주인공 그림이 하얗게 바랬다: 진짜 판 사진). 금빛은 조명 위 고리·기운이 맡는다
  }

  // ── 깊이 정렬 패스: 보스 몸 바로 뒤에 껍데기와 우리 ──
  function drawBossOver(e, state) {
    const shell = e.shell;
    const cages = e.cages;
    const shelled = Boolean(shell && shell.on);
    if (!shelled && !(cages && cages.length)) return;
    const kind = sgKindOf(e);
    const g = sgBody(e, kind, geo);
    if (shelled) paintShell(e, g);
    if (cages && cages.length) paintCages(e, kind, g, shelled);
  }

  function paintShell(e, g) {
    const v = shellVis.get(e.id);
    // 닫히는 동안: 크게 흩어진 조각이 모여 들며 짙어진다(사건 시각이 없으면 이미 닫힌 것으로 본다)
    const k = v ? clamp((clock - v.closeAt) / SG_CLOSE, 0, 1) : 1;
    const ek = easeOutCubic(k);
    const s = 1.35 - 0.35 * ek;
    const rx = g.rx * s;
    const ry = g.ry * s;
    ctx.globalAlpha = 0.9 * ek;
    ctx.drawImage(sgShellSprite(Boolean(e.shell.cracked)), g.cx - rx, g.cy - ry, rx * 2, ry * 2);
    ctx.globalAlpha = 1;
  }

  const cageAt = { x: 0, y: 0, s: 1, tilt: 0 };
  function paintCages(e, kind, g, shelled) {
    const cages = e.cages;
    const style = SG_CAGE_STYLE[kind];
    const count = cages.length;
    for (let i = 0; i < count; i++) {
      const cage = cages[i];
      sgCageSpot(kind, g, e, i, count, cageAt);
      const s = cageAt.s;
      const w = SG_CAGE_W * s;
      const h = SG_CAGE_H * s;
      const bob = Math.sin(clock * 3 + i * 1.7 + e.id) * 1.2;
      const x = cageAt.x;
      const y = cageAt.y + bob;
      if (kind === 'moth') {
        // 매단 실 두 가닥(나방 발에서 새장 고리로)
        ctx.strokeStyle = 'rgba(230,224,250,0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(g.cx - 6, g.cy + 4);
        ctx.lineTo(x, y - h + 2);
        ctx.moveTo(g.cx + 6, g.cy + 4);
        ctx.lineTo(x, y - h + 2);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(x, y);
      if (cageAt.tilt) ctx.rotate(cageAt.tilt);
      if (cage.open) {
        ctx.globalAlpha = 0.85;
        ctx.drawImage(sgCageSprite(style, 'open'), -w / 2, -h + s, w, h);
        ctx.globalAlpha = 1;
        ctx.restore();
        continue;
      }
      ctx.drawImage(sgCageSprite(style, 'back'), -w / 2, -h + s, w, h);
      // 갇힌 사람: 이름 있는 사람(모루·랑)은 그 얼굴, 아니면 우리마다 다른 주민
      const named = cage.named || null;
      sprites.draw(ctx, 'villager', 0, -2 * s, { time: clock * 0.6 + i * 0.4, moving: false, variant: (e.id + i) % 5, named, pose: 'crouch', lit: false, scale: 0.62 * s });
      ctx.drawImage(sgCageSprite(style, 'front'), -w / 2, -h + s, w, h);
      if (shelled) {
        // 껍데기에 싸인 동안 우리는 어둠 덩굴로 묶여 있다(깨야 열린다)
        ctx.strokeStyle = 'rgba(34,22,58,0.85)';
        ctx.lineWidth = 2.6 * s;
        ctx.beginPath();
        ctx.moveTo(-w * 0.55, -h * 0.35);
        ctx.quadraticCurveTo(0, -h * 0.2, w * 0.55, -h * 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ── 조명 위: 껍데기 테·금빛 금, 성난 보스 기운, 예고 원 "보스 들어옴", 머금기 고리·줄 등불, 붙잡혔던 사람 고리 ──
  function drawWorld(state) {
    ctx.globalCompositeOperation = 'screen';
    // 껍데기 테와 금(보스는 많아야 둘: 막 보스·작은 포획자)
    const boss = state.boss;
    if (boss && boss.shell && boss.shell.on && boss.state !== 'dead') paintRim(boss);
    for (const e of state.enemies) if (e.shell && e.shell.on && !e.dead) paintRim(e);
    const angry = enragedBoss(state);
    if (angry) paintEnraged(angry);
    if (sgInfused(state) || clock - infuseAt < 0.6) paintInfusion(state);
    paintLineFlash(state);
    if (freedAt.size) paintCaptives(state);
    ctx.globalCompositeOperation = 'source-over';
    paintBossIn(state);
    ctx.globalAlpha = 1;
  }

  function paintRim(e) {
    const kind = sgKindOf(e);
    const g = sgBody(e, kind, geo);
    if (!isOnScreen(camera, g.cx, g.cy, Math.max(g.rx, g.ry))) return;
    const v = shellVis.get(e.id);
    const k = v ? clamp((clock - v.closeAt) / SG_CLOSE, 0, 1) : 1;
    const pulse = 0.75 + 0.25 * Math.sin(clock * 3 + e.id);
    ctx.globalAlpha = 0.55 * pulse * k;
    ctx.drawImage(sgRimSprite(), g.cx - g.rx * 1.04, g.cy - g.ry * 1.04, g.rx * 2.08, g.ry * 2.08);
    if (e.shell.cracked) {
      // 금 간 틈에서 새는 금빛(깨질 듯 숨 쉰다). 금이 간 순간은 한 번 크게 번쩍
      const since = v ? clock - v.crackAt : 9;
      const pop = since < 0.4 ? 1 - since / 0.4 : 0;
      ctx.globalAlpha = (0.55 + 0.3 * Math.sin(clock * 6 + e.id)) * k + pop * 0.5;
      ctx.drawImage(sgCrackSprite(), g.cx - g.rx, g.cy - g.ry, g.rx * 2, g.ry * 2);
    }
    ctx.globalAlpha = 1;
  }

  function paintEnraged(e) {
    const kind = sgKindOf(e);
    const g = sgBody(e, kind, geo);
    if (!isOnScreen(camera, g.cx, g.cy, Math.max(g.rx, g.ry) * 1.5)) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 7);
    // 붉은 기운(한 장) + 붉은 윤곽 고리(어두운 밑줄 위 붉은 선)
    ctx.globalAlpha = 0.3 + 0.18 * pulse;
    const ar = Math.max(g.rx, g.ry) * 1.5;
    ctx.drawImage(glowSprite('#ff3a2a', 128), g.cx - ar, g.cy - ar * (g.ry / g.rx), ar * 2, ar * 2 * (g.ry / g.rx));
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = 'rgba(40,6,6,0.8)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(g.cx, g.cy, g.rx * 1.06, g.ry * 1.06, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.65 + 0.35 * pulse;
    ctx.strokeStyle = '#ff4a3a';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 1;
  }

  // 머금기: 발밑 금빛 고리 + 도는 별 셋(끝 1.5초 깜빡임), 시작 0.35초는 등대에서 주인공으로 빛줄기
  function paintInfusion(state) {
    const pl = state.player;
    const inf = state.infusion;
    const on = sgInfused(state);
    const left = on ? inf.until - state.t : 0;
    const since = clock - infuseAt;
    if (since < 0.35) {
      const lh = state.lighthouse;
      const k = 1 - since / 0.35;
      ctx.globalAlpha = 0.55 * k;
      ctx.strokeStyle = '#ffd27a';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(lh.x, lh.y - 116);
      ctx.lineTo(pl.x, pl.y - 20);
      ctx.stroke();
      ctx.globalAlpha = 0.9 * k;
      ctx.strokeStyle = '#fff6d0';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (!on) return;
    const blinkOff = left < SG_RING_BLINK && Math.floor(clock * 8) % 2 === 1;
    const grow = clamp(since / 0.25, 0, 1);
    const rx = 26 * (0.6 + 0.4 * grow);
    const ry = rx * 0.38;
    const a = blinkOff ? 0.2 : 1;
    // 몸을 감싼 금빛 기운 한 장(빛탄 섬광 속에서도 "금빛 주인공"이 읽히게)
    ctx.globalAlpha = (0.2 + 0.06 * Math.sin(clock * 5)) * a;
    ctx.drawImage(glowSprite(SG_GOLD), pl.x - 26, pl.y - 52, 52, 56);
    ctx.globalAlpha = 0.36 * a;
    ctx.strokeStyle = '#ffb43a';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(pl.x, pl.y + 1, rx, ry, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.95 * a;
    ctx.strokeStyle = infuseGold ? '#fff0a0' : SG_GOLD;
    ctx.lineWidth = 3;
    ctx.stroke();
    // 도는 별 셋(고리를 따라, 앞쪽 별이 조금 크다)
    for (let i = 0; i < 3; i++) {
      const ang = clock * 2.6 + (i / 3) * TAU;
      const sx = pl.x + Math.cos(ang) * rx;
      const sy = pl.y + 1 + Math.sin(ang) * ry - 3;
      const size = 7 + Math.sin(ang) * 1.6;
      ctx.globalAlpha = a * (0.75 + 0.25 * Math.sin(ang));
      ctx.drawImage(starSprite('gold', (i * 2 + Math.floor(clock * 10)) % 6), sx - size, sy - size, size * 2, size * 2);
    }
    ctx.globalAlpha = 1;
  }

  // 줄 등불: 시작 때 머리부터 꼬리까지 차례로 번쩍(0.4초씩), 머금는 동안은 빛 한 점이 줄을 따라 흐른다
  function paintLineFlash(state) {
    const line = state.line;
    if (!line.length) return;
    const since = clock - lineFlashAt;
    const flashing = since < line.length * SG_LINE_STEP + 0.4;
    const on = sgInfused(state);
    if (!flashing && !on) return;
    const glow = glowSprite(SG_GOLD);
    if (flashing) {
      for (let i = 0; i < line.length; i++) {
        const tt = since - i * SG_LINE_STEP;
        if (tt < 0 || tt > 0.4) continue;
        const v = line[i];
        const k = 1 - tt / 0.4;
        const lx = v.x + (v.facing < 0 ? -7 : 7);
        const ly = v.y - 15;
        ctx.globalAlpha = k;
        ctx.drawImage(glow, lx - 12, ly - 12, 24, 24);
      }
    }
    if (on) {
      // 흐르는 빛 한 점(1.6초에 한 번 줄 끝까지)
      const pos = ((clock * 0.62) % 1) * (line.length + 3) - 1;
      const i = Math.floor(pos);
      if (i >= 0 && i < line.length) {
        const v = line[i];
        const lx = v.x + (v.facing < 0 ? -7 : 7);
        const ly = v.y - 15;
        ctx.globalAlpha = 0.7;
        ctx.drawImage(glow, lx - 9, ly - 9, 18, 18);
      }
    }
    ctx.globalAlpha = 1;
  }

  // 붙잡혔던 사람: 풀려난 뒤 6초 동안 발밑 분홍 금빛 고리와 머리 위 작은 반짝임(줄에 서도 이어진다)
  function paintCaptives(state) {
    const ring = glowSprite('#ffb0d8');
    for (const list of [state.lost, state.line]) {
      for (const v of list) {
        if (!v.captive) continue;
        const t0 = freedAt.get(v.id);
        if (t0 === undefined || !isOnScreen(camera, v.x, v.y, 30)) continue;
        const age = clock - t0;
        const fade = clamp((SG_CAPTIVE_SHOW - age) / 1, 0, 1);
        const pulse = 0.7 + 0.3 * Math.sin(clock * 6 + v.id);
        // 발밑 분홍 자리 + 머리 위 금별. 몸을 덮는 빛은 두지 않는다(열 명이 한자리에 쏟아지면 겹쳐서 하얗게 탔다)
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.5 * fade * pulse;
        ctx.drawImage(ring, v.x - 18, v.y - 7, 36, 14);
        ctx.globalAlpha = 0.95 * fade;
        const bob = Math.sin(clock * 4 + v.id) * 2;
        ctx.drawImage(starSprite('gold', (v.id + Math.floor(clock * 8)) % 6), v.x - 6.5, v.y - 46 - bob, 13, 13);
      }
    }
    ctx.globalAlpha = 1;
  }

  // 금빛 예고 원 "보스 들어옴": 원이 금빛으로 고동치고 보스 쪽 호가 밝으며 그 자리에 보스 표지(왕관)가 켜진다
  function paintBossIn(state) {
    const lh = state.lighthouse;
    const pv = lh && lh.preview;
    if (!pv || !pv.show || !pv.bossIn || state.phase !== 'playing') return;
    const R = pv.R || lh.radius;
    const pulse = 0.5 + 0.5 * Math.sin((clock * TAU) / 0.45);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.18 + 0.2 * pulse;
    ctx.strokeStyle = '#ffc94a';
    ctx.lineWidth = 12 + 6 * pulse;
    ctx.beginPath();
    ctx.arc(lh.x, lh.y, R, 0, TAU);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = SG_GOLD;
    ctx.lineWidth = 3.2 + 1.4 * pulse;
    ctx.stroke();
    // 보스 쪽 호(가장 가까운 껍데기 보스, 없으면 막 보스)
    const boss = bossInPreview(state, R);
    if (boss) {
      const ang = Math.atan2(boss.y - lh.y, boss.x - lh.x);
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = 'rgba(40,24,8,0.8)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(lh.x, lh.y, R, ang - 0.34, ang + 0.34);
      ctx.stroke();
      ctx.globalAlpha = 0.85 + 0.15 * pulse;
      ctx.strokeStyle = '#fff4c0';
      ctx.lineWidth = 6;
      ctx.stroke();
      // 보스 표지: 호 가운데에 어두운 동그라미 + 금빛 왕관
      const bx = lh.x + Math.cos(ang) * R;
      const by = lh.y + Math.sin(ang) * R;
      if (isOnScreen(camera, bx, by, 20)) {
        const bs = 1 + 0.12 * pulse;
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(30,16,10,0.92)';
        ctx.beginPath();
        ctx.arc(bx, by, 13 * bs, 0, TAU);
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = SG_GOLD;
        ctx.stroke();
        ctx.fillStyle = SG_GOLD;
        ctx.beginPath();
        ctx.moveTo(bx - 7 * bs, by + 4 * bs);
        ctx.lineTo(bx - 7 * bs, by - 3 * bs);
        ctx.lineTo(bx - 3.5 * bs, by + 0.5 * bs);
        ctx.lineTo(bx, by - 6 * bs);
        ctx.lineTo(bx + 3.5 * bs, by + 0.5 * bs);
        ctx.lineTo(bx + 7 * bs, by - 3 * bs);
        ctx.lineTo(bx + 7 * bs, by + 4 * bs);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }
  function bossInPreview(state, R) {
    const lh = state.lighthouse;
    let best = null;
    let bestD = Infinity;
    const consider = e => {
      if (!e || e.dead || !(e.shell && e.shell.on)) return;
      const d = Math.hypot(e.x - lh.x, e.y - lh.y) - R;
      if (d < bestD) { bestD = d; best = e; }
    };
    consider(state.boss);
    for (const e of state.enemies) if (e.shell) consider(e);
    if (best) return best;
    const ab = state.actBoss;
    return ab ? findBoss(state, ab.id) : null;
  }

  // 기울일 보스: 껍데기를 닫았고 지금 맡기면 깨지는 거리 안(코어 shell.inRange, 없으면 preview.bossIn이면 등대에 가장 가까운 껍데기 보스).
  // bossInRange 사건 직후 0.8초는 그 보스를 붙든다(반경 가장자리에서 들락날락해도 카메라가 떨지 않게)
  function leanOwner(state) {
    if (state.phase !== 'playing') return null;
    const owners = state.director && state.director.shellOwners;
    const lh = state.lighthouse;
    let best = null;
    let bestD = Infinity;
    const consider = e => {
      if (!e || e.dead || !(e.shell && e.shell.on)) return;
      const held = e.id === leanId && clock - inRangeAt < 0.8;
      if (!(e.shell.inRange || held)) return;
      const d = (e.x - lh.x) ** 2 + (e.y - lh.y) ** 2;
      if (d < bestD) { bestD = d; best = e; }
    };
    if (owners && owners.length) for (const e of owners) consider(e);
    if (best) return best;
    // 코어가 inRange를 안 쓰는 판(옛 계약): 예고 원이 "보스 들어옴"이면 등대에 가장 가까운 껍데기 보스
    const pv = lh.preview;
    if (pv && pv.bossIn) return bossInPreview(state, pv.R || lh.radius);
    return null;
  }

  // 카메라 중심(tx, ty)을 보스가 화면 안쪽 여백에 들어오는 만큼만 옮긴다. 피오와 보스의 가운데를 넘지 않고, 피오는 늘 화면 안(HUD 아래)에 남는다.
  // 배율은 건드리지 않는다. reduce = 움직임 줄이기(옮기는 폭 절반). 기울이는 중이면 true, out = 옮긴 중심
  function leanCamera(tx, ty, state, cam, reduce, out) {
    if (leanW <= 0) return false;
    let g = null;
    if (clock < holdUntil) g = leanHold;
    else if (leanBoss && !leanBoss.dead) {
      g = sgBody(leanBoss, sgKindOf(leanBoss), geo);
      g.top = g.ry * (leanBoss.cages && leanBoss.cages.length ? 1.4 : 1); // 등의 우리까지 담는다
    }
    if (g) {
      leanLast.cx = g.cx;
      leanLast.cy = g.cy;
      leanLast.rx = g.rx;
      leanLast.ry = g.ry;
      leanLast.top = g.top;
    } else if (leanLast.rx > 0) g = leanLast; // 깨진 뒤나 반경을 벗어난 뒤 돌아오는 동안은 마지막 자리 쪽에서 풀린다
    if (!g) return false;
    const pl = state.player;
    const hw = cam.viewW / 2;
    const hh = cam.viewH / 2;
    const hud = SG_HUD_CSS / cam.zoom;
    // 보스 몸(우리 포함)이 들어오는 카메라 범위: 좌우 여백 26, 위는 HUD 아래 10, 아래 여백 60
    const loX = g.cx + g.rx - hw + 26;
    const hiX = g.cx - g.rx + hw - 26;
    const loY = g.cy + g.ry - hh + 60;
    const hiY = g.cy - g.top + hh - hud - 10;
    let lx = clamp(tx, Math.min(loX, hiX), Math.max(loX, hiX));
    let ly = clamp(ty, Math.min(loY, hiY), Math.max(loY, hiY));
    // 피오와 보스의 가운데까지만
    const midX = (pl.x + g.cx) / 2;
    const midY = (pl.y + g.cy) / 2;
    if (lx < tx) lx = Math.max(lx, Math.min(tx, midX));
    else if (lx > tx) lx = Math.min(lx, Math.max(tx, midX));
    if (ly < ty) ly = Math.max(ly, Math.min(ty, midY));
    else if (ly > ty) ly = Math.min(ly, Math.max(ty, midY));
    // 피오는 늘 화면 안(좌우 60, 위는 HUD 아래 40, 아래 100)
    lx = clamp(lx, pl.x - hw + 60, pl.x + hw - 60);
    ly = clamp(ly, pl.y - hh + 100, pl.y + hh - hud - 40);
    const k = leanW * (reduce ? 0.5 : 1);
    out.x = lerp(tx, lx, k);
    out.y = lerp(ty, ly, k);
    return true;
  }

  function drawTop() {}

  // 우리에서 쏟아지는 사람: 날아 내려앉는 동안 그릴 자리 차이(out.x, out.y). 쏟아지는 중이 아니면 false
  function dropOffset(v, out) {
    if (!arcs.size) return false;
    const a = arcs.get(v.id);
    if (!a) return false;
    const k = clamp((clock - a.t0) / SG_ARC, 0, 1);
    if (k >= 1) return false;
    const e = easeOutCubic(k);
    out.x = lerp(a.sx, v.x, e) - v.x;
    out.y = lerp(a.sy, v.y, k) - v.y - Math.sin(k * Math.PI) * a.h;
    return true;
  }

  // 진화 번쩍임(0 → 1): 사건 evolved 뒤 0.5초 동안 줄어든다(rosterFx가 주인공 흰 실루엣을 이만큼 겹친다)
  function heroGlow() {
    const since = clock - evoAt;
    return since >= 0 && since < 0.5 ? 1 - since / 0.5 : 0;
  }

  // 주인공 외형 열쇠(sprites.js 'pio'·'dodam' 캐시 열쇠): 카드 단계·진화가 바뀔 때만 새 문자열을 만든다.
  // 피오: 빛탄 단계(등불 지팡이 크기)·진화(금테·날개), 별똥별(별 모자)·진화(꼬리별), 은하수(별빛 망토).
  // 다올: 달무리(달무리 머리띠). 도담: 불꽃 요새(돌 갑옷). 셋 다: 마지막으로 진화시킨 무기의 속성(등불 · 바늘 · 망치의 빛깔)
  function lookKey(state) {
    const owned = state.cards && state.cards.owned;
    if (!owned) return '';
    const evo = state.cards.evolved || {};
    const exp = state.experiment;
    const fused = state.draft ? state.draft.fusions : null;
    const el = fused && fused.length ? HERO_ELEMENTS.indexOf(fused[fused.length - 1].el) + 1 : 0;
    let sig;
    if (exp === 'builder') sig = 5000000 + (owned.fireTower > 0 ? 1 : 0);
    else if (exp === 'weaver') sig = 6000000 + (owned.moonHalo > 0 ? 1 : 0);
    else {
      const staff = clamp(owned.split || 1, 1, 5);
      sig = staff * 10000 + (evo.split || (state.draft && state.draft.fused.split) ? 1000 : 0) + Math.min(5, owned.meteor || 0) * 100 + (evo.meteor ? 10 : 0) + (owned.milkyway > 0 ? 1 : 0);
    }
    if (sig + el * 1e8 === lookSig) return lookStr;
    lookSig = sig + el * 1e8;
    if (exp === 'builder') lookStr = sig % 10 ? 'A' : '';
    else if (exp === 'weaver') lookStr = sig % 10 ? 'H' : '';
    else {
      const staff = Math.floor(sig / 10000);
      const staffEvo = Math.floor(sig / 1000) % 10 ? 'e' : '';
      const star = Math.floor(sig / 100) % 10;
      const starEvo = Math.floor(sig / 10) % 10 ? 'e' : '';
      const cape = sig % 10 ? 'C' : '';
      lookStr = `S${staff}${staffEvo}${star ? `M${star}${starEvo}` : ''}${cape}`;
      // 기본 모습(빛탄 1단계만)은 빈 열쇠: 옛 캐시·미리 굽기와 같은 그림
      if (lookStr === 'S1') lookStr = '';
    }
    if (el) lookStr += `E${el}`;
    return lookStr;
  }
  // 새 모습으로 갈아입는 순간 번쩍인다(renderer가 새 그림이 다 구워졌을 때 부른다)
  function glowHero() { evoAt = clock; }

  return { reset, prewarm, handle, update, addLights, drawBossOver, drawWorld, drawTop, dropOffset, heroGlow, glowHero, lookKey, leanCamera };
}
