// v0.19 1탄 도감·등대 연출(아트 팀): 새 적(빛갉이·밤송이·썩은 사과·애벌레·도둑 부엉이)·우두머리(왕관·체력 막대)·중간 보스 왕밤송이,
// 적 탄(가시), 새벽 등대(이름판·불빛 고리·갉힘·위험 깜빡임·수리), 위협 가장자리 표시. 렌더러가 레이어 순서대로 부른다(rosterFx와 같은 방식).
// 설계: docs/design/afterlight-v019-stage1.md §6·§7·§9.1. 그림은 sprites.js의 문법(잉크 외곽선, 어둠 속 발광 눈)을 따른다.
// 인터페이스(renderer.js가 부른다): reset · prewarm · handle(event, state) → 처리했으면 true · onKill(event) · update(dt, state, busy)
//   · addLights(lighting, state) · collect(pushDraw, state) · drawItem(item, state) · drawEnemy(enemy, t) → 그렸으면 true · drawEnemyOver
//   · drawUnder · drawWorld · drawShots · drawFx · drawTop · drawScreen(state, w, h)
//   · 등대 전용: drawBeacon(state)(불빛 고리, drawLighthouseRing에서) · drawTowerExtras(state) · towerShake() · beamLevel(state) · gnawCount()
//   · v0.20: deepNight(state)(깊은 밤이면 renderer가 어둠 색·옛 적 눈을 바꾼다)
// v0.20 밤별 생김새(state.night.id): 나루(2탄)는 이끼 빛갉이·마름 열매(밤송이 자리)·불은 자두·물빛 애벌레·해오라기(부엉이 자리)·
//   물안개 왕밤송이와 그 눈·처치 조각 색을 쓴다(BX_NIGHT_LOOK). 깊은 밤(state.difficulty 'deep')은 붉은 쪽 눈, 붉은 달 기운, 떠도는 불티.
// 성능: 적 그림은 종류·자세·프레임별로 처음 쓸 때 한 번 굽고(prewarm 대기열에서 미리), 그릴 때는 drawImage 한 번(+피격 흰빛).
//   이번 프레임에 그린 새 적은 기록 풀(할당 없음)에 담아 조명 위 레이어(눈·빛·예고)에서 다시 쓴다. 바쁠 때(busy) 입자를 줄인다.
// 코어 필드(Core-C 구현 기준): 밤송이 state 'walk'|'charge'(timer 남은 초, aim = 가시 첫 각), 부엉이 'seek'|'mark'(markX·markY·markR)|'carry'(carrying),
//   빛갉이 'crawl'|'gnaw'(gnawAt), 왕밤송이(kind 'kingBurr', midboss) 'enter'|'walk'|'novaCharge'|'rollAim'|'roll'|'spiralCharge'|'spiral'|'recover'
//   (timer·timerMax, dirX·dirY, rollLength, spiralAngle). state.midboss는 HUD용 거울(적 목록의 왕밤송이와 다른 객체)이라 그리지 않는다.
//   없는 값은 없을 때도 그려지게 한다(가시 첫 각이 없으면 왕밤송이 가시 고리는 차선 대신 둥근 예고).
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { spriteSpec } from './sprites.js';

const BX_PX = 2; // 굽기 해상도(월드 1단위당 픽셀). 폰(390폭, 배율 2)은 약 1.77이라 조금 넉넉하다.
const BX_INK = '#140f1f';
const BX_FRAMES = 8;
const BX_TELE_FLASH = 0.3; // 예고 문법 3: 발동 0.3초 전부터 흰 깜빡임
const BX_BURR_CHARGE = 0.8; // 밤송이 부풀기(예고)
const BX_BURR_COOL = 3.2; // 밤송이 쿨(쏜 직후 0.55초는 가시가 처진 "쉬기" 자세)
const BX_SPINE_LIFT = 14; // 가시는 땅 자리(x, y)에서 이만큼 띄워 그린다(몸 높이로 날아 보이게, 피오 몸과 겹칠 때 맞는다)
const BX_OWL_MARK = 0.9; // 부엉이 맴돌기(예고)
const BX_KING_NOVA = 1.0; // 왕밤송이 가시 고리 예고
const BX_KING_CHARGE = 1.1; // 왕밤송이 굴러 돌진 예고
const BX_KING_ROLL = 380 * 0.9; // 굴러 가는 거리(속도 × 시간)
const BX_ELITE = 1.6; // 우두머리 몸 배율
const BX_KING_ART = 1.15; // 왕밤송이 그림 배율(판정 반지름 36보다 조금 크게)
const BX_RING_R = 46; // 등대 불빛 고리 반지름(= 등대 몸 반지름 44 바로 밖, 빛갉이 턱이 닿는 자리)
const BX_RING_GAP = 0.62; // 등대 몸 뒤로 숨는 고리 위쪽 반각(라디안)
const BX_PLATE_Y = 72; // 이름판 발밑(등대 발밑 기준 아래로). 불빛 고리(46) 앞이라 등대에 붙은 빛갉이에 가리지 않는다
const BX_LOW = 0.4; // 등대 위험 비율
const BX_EDGE_MAX = 4; // 새 가장자리 표시 최대 수(위협 + 물건)
const BX_EMBERS = 30; // 깊은 밤 공중 불티 수(바쁘면 절반까지 줄인다)

// 등대 몸 뒤(불빛 고리가 숨는 위쪽 틈)에 있는 각인가
function bxBehindTower(a) {
  let d = a + Math.PI / 2;
  d -= Math.round(d / TAU) * TAU;
  return Math.abs(d) < BX_RING_GAP;
}
// 두 수로 만드는 0~1 고정 난수(깜빡임·불꽃 자리를 할당 없이)
function bxHash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ── 굽기 도우미 ──
function bxInk(g, fill, path, line = 1.2) {
  g.beginPath();
  path();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = line;
  g.strokeStyle = BX_INK;
  g.lineJoin = 'round';
  g.stroke();
}
function bxOval(g, x, y, rx, ry, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, TAU);
  g.fill();
}
function bxShadow(g, w, alpha = 0.4) {
  g.fillStyle = `rgba(3,6,12,${alpha})`;
  g.beginPath();
  g.ellipse(0, 0, w, w * 0.32, 0, 0, TAU);
  g.fill();
}
function bxCanvas(w, h, px) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d');
  g.scale(px, px);
  return { canvas, g };
}

// 종류별 그림 묶음: 자세 × 8프레임(정적이면 프레임 1장), 피격 흰 실루엣은 처음 맞을 때 굽는다.
function bxSheet(w, h, foot, poses, draw, still = false) {
  return { w, h, foot, poses, draw, still, frames: new Array(poses * BX_FRAMES).fill(null), whites: new Array(poses * BX_FRAMES).fill(null) };
}
function bxBake(sheet, pose, f, white) {
  const { canvas, g } = bxCanvas(sheet.w, sheet.h, BX_PX);
  g.translate(sheet.w / 2, sheet.foot);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  sheet.draw(g, pose, f);
  if (white) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#fff8ec';
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas;
}
function bxFrame(sheet, pose, f, white) {
  const i = pose * BX_FRAMES + (sheet.still ? 0 : f);
  const list = white ? sheet.whites : sheet.frames;
  let c = list[i];
  if (!c) {
    c = bxBake(sheet, pose, sheet.still ? 0 : f, white);
    list[i] = c;
  }
  return c;
}

// ── 빛갉이(gnawer): 등에 훔친 빛 주머니를 단 밤빛 애벌레. pose 0 기어감, 1 등대를 갉음(앞몸을 들고 턱을 딱딱) ──
const BX_GNAW_R = [5.4, 6.4, 7.0, 7.0, 6.6];
const bxGnawSeg = { x: new Float32Array(5), y: new Float32Array(5), hx: 0, hy: 0, open: 0 };
function bxGnawPose(pose, f) {
  const ph = (f / BX_FRAMES) * TAU;
  const s = bxGnawSeg;
  for (let i = 0; i < 5; i++) {
    const r = BX_GNAW_R[i];
    if (pose === 0) {
      const lift = Math.max(0, Math.sin(ph - i * 1.15)) * 3.4;
      s.x[i] = -15 + i * 5.6;
      s.y[i] = -r + 0.6 - lift;
    } else {
      const rear = [0, 0, 1.6, 4.8, 9][i];
      const bob = Math.sin(ph * 2) * (i >= 3 ? 1.3 : 0.3);
      s.x[i] = -15 + i * 5.6 + [0, 0, 0, 0.6, 1.6][i];
      s.y[i] = -r + 0.6 - rear - bob;
    }
  }
  s.hx = s.x[4] + (pose === 0 ? 6.4 : 5.8);
  s.hy = s.y[4] - (pose === 0 ? 1.2 : 4);
  s.open = pose === 1 ? 1.2 + Math.max(0, Math.sin(ph * 2)) * 3.4 : 0.7 + Math.abs(Math.sin(ph)) * 0.8;
  return s;
}
// 밤별 빛갉이 색: 과수원 = 밤하늘빛, 나루 = 이끼 낀 젖은 몸(이끼 뭉치·물방울). 훔친 빛 주머니(금빛)는 어디서나 같다(정체성).
const BX_GNAW_NIGHT = { body: ['#5a74a4', '#2c3a5e', '#151c33'], rim: 'rgba(150,184,236,0.55)', dot: 'rgba(10,14,28,0.5)', head: ['#465a80', '#171d33'], face: 'rgba(120,150,200,0.35)', jaw: ['#efe0b8', '#d8c698'], moss: null };
const BX_GNAW_MOSS = { body: ['#86a874', '#43644a', '#1a2e24'], rim: 'rgba(196,236,176,0.5)', dot: 'rgba(14,30,20,0.55)', head: ['#56745a', '#16261c'], face: 'rgba(176,214,164,0.3)', jaw: ['#e4e8cc', '#c6caae'], moss: ['#4e8236', '#79b04e'], drip: '#bfe6f4' };
function bxDrawGnawer(g, pose, f, P = BX_GNAW_NIGHT) {
  const s = bxGnawPose(pose, f);
  const ph = (f / BX_FRAMES) * TAU;
  bxShadow(g, 17, 0.38);
  // 배다리(작은 다리): 마디마다 아래로
  for (let i = 0; i < 5; i++) {
    const k = Math.sin(ph - i * 1.15);
    bxOval(g, s.x[i] + k * 0.8, Math.min(-0.6, s.y[i] + BX_GNAW_R[i] - 0.4), 1.7, 1.3, BX_INK);
  }
  // 마디(꼬리 → 머리): 밤하늘빛 몸, 위쪽 림라이트
  for (let i = 0; i < 5; i++) {
    const x = s.x[i];
    const y = s.y[i];
    const r = BX_GNAW_R[i];
    const body = g.createRadialGradient(x - r * 0.4, y - r * 0.5, 0.5, x, y, r * 1.1);
    body.addColorStop(0, P.body[0]);
    body.addColorStop(0.55, P.body[1]);
    body.addColorStop(1, P.body[2]);
    bxInk(g, body, () => g.arc(x, y, r, 0, TAU), 1.2);
    g.strokeStyle = P.rim;
    g.lineWidth = 0.9;
    g.beginPath();
    g.arc(x, y, r - 1.3, -2.5, -0.9);
    g.stroke();
    // 마디 무늬(작은 점)
    bxOval(g, x + 0.6, y + r * 0.35, 1, 0.8, P.dot);
    if (P.moss && i !== 2) {
      // 나루: 마디 등에 이끼 뭉치(두 톤)
      bxOval(g, x - 1.2, y - r + 1.2, 2.6, 1.5, P.moss[0]);
      bxOval(g, x + 1.4, y - r + 1.6, 1.8, 1.1, P.moss[1]);
    }
  }
  if (P.drip) {
    // 나루: 젖은 몸에서 떨어지는 물방울 둘
    for (const i of [1, 3]) {
      const x = s.x[i] + 1;
      const y = s.y[i] + BX_GNAW_R[i] - 0.6;
      g.fillStyle = P.drip;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 1.3, y + 1.8, x, y + 2.8);
      g.quadraticCurveTo(x - 1.3, y + 1.8, x, y);
      g.fill();
    }
  }
  // 등의 훔친 빛 주머니(가운데 마디 위)
  const cx = s.x[2] - 0.6;
  const cy = s.y[2] - BX_GNAW_R[2] + 0.6;
  const sac = g.createRadialGradient(cx - 2.2, cy - 2, 0.4, cx, cy, 9.5);
  sac.addColorStop(0, '#fffbe8');
  sac.addColorStop(0.35, '#ffe08a');
  sac.addColorStop(0.75, '#f0a030');
  sac.addColorStop(1, '#a8581a');
  bxInk(g, sac, () => g.ellipse(cx, cy, 8.6, 6, -0.08, 0, TAU), 1.1);
  for (const [dx, dy, r] of [[-3, 0.5, 1.1], [2.4, -1.2, 0.9], [0.4, 2, 0.7]]) bxOval(g, cx + dx, cy + dy, r, r, '#fffdf2');
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 1;
  g.beginPath();
  g.ellipse(cx - 1, cy - 1.2, 5.6, 3.4, -0.08, 3.5, 4.6);
  g.stroke();
  // 머리: 단단한 검푸른 머리, 앞쪽 얼굴판, 뼈빛 큰 턱
  const hx = s.hx;
  const hy = s.hy;
  const head = g.createRadialGradient(hx - 2, hy - 2.4, 0.5, hx, hy, 7);
  head.addColorStop(0, P.head[0]);
  head.addColorStop(1, P.head[1]);
  bxInk(g, head, () => g.arc(hx, hy, 6.1, 0, TAU), 1.2);
  g.fillStyle = P.face;
  g.beginPath();
  g.arc(hx + 1.2, hy + 0.4, 4.4, -1.2, 1.4);
  g.fill();
  if (P.moss) bxOval(g, hx - 1.6, hy - 5.2, 2.4, 1.2, P.moss[0]);
  const open = s.open;
  bxInk(g, P.jaw[0], () => { g.moveTo(hx + 4.4, hy - 0.4); g.quadraticCurveTo(hx + 10.8, hy - 2.6 - open * 0.3, hx + 10, hy + 2.6 - open * 0.6); g.quadraticCurveTo(hx + 8.2, hy + 0.2, hx + 4.6, hy + 1.6); g.closePath(); }, 0.9);
  bxInk(g, P.jaw[1], () => { g.moveTo(hx + 4.2, hy + 2.6); g.quadraticCurveTo(hx + 9.8, hy + 4.6 + open, hx + 8.6, hy + 2.2 + open * 0.7); g.quadraticCurveTo(hx + 7, hy + 3.4, hx + 4.4, hy + 4.2); g.closePath(); }, 0.9);
  // 더듬이(끝에 훔친 빛 방울)
  g.strokeStyle = BX_INK;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(hx - 1, hy - 5.2);
  g.quadraticCurveTo(hx - 2.4, hy - 10, hx - 5.4, hy - 11);
  g.moveTo(hx + 1.2, hy - 5.4);
  g.quadraticCurveTo(hx + 1.2, hy - 10.6, hx - 1, hy - 12.4);
  g.stroke();
  bxOval(g, hx - 5.4, hy - 11, 1.3, 1.3, '#ffd27a');
  bxOval(g, hx - 1, hy - 12.4, 1.2, 1.2, '#ffd27a');
}

// ── 밤송이(burr): 가시 껍질 앞이 벌어져 안의 밤톨 얼굴이 내다본다. pose 0 보통, 1 부풀기(가시 끝이 달아오름), 2 쉬기(가시 처짐) ──
function bxBurrCenter(pose, f) {
  const ph = (f / BX_FRAMES) * TAU;
  return pose === 1 ? -17 : pose === 2 ? -15 : -16 - Math.sin(ph) * 0.7;
}
// 밤별 밤송이·왕밤송이 색. 과수원 = 올리브 껍질과 금빛 왕관, 나루 = 물안개 낀 잿빛 청록 껍질·서리 가시·은빛 왕관(2단계 금은 찬 청록빛).
const BX_BURR_ORCHARD = {
  spine: '#bcb058', spineKing: '#a89e48', spineCool: '#8e8840', tip: '#fff2b8', tipHot: '#ffb04a', tipCool: '#c8c080',
  ball: ['#b8b05a', '#7e7836', '#2c2a12'], ballKing: ['#a09a4c', '#6c6830', '#2c2a12'], ballCool: ['#948e44', '#5e5a2c', '#2c2a12'], tick: 'rgba(40,38,14,0.75)',
  gap: '#160a06', fringe: '#efe4c0', nut: ['#d8945a', '#8e4a22', '#4a2410'], teeth: '#f2e6c0', brow: '#2a2810',
  crown: '#f0c04a', crownBall: '#fff0a8', crack: ['rgba(255,96,32,0.7)', '#ffe0a0'], frost: null,
};
const BX_BURR_MIST = {
  spine: '#9ab4bc', spineKing: '#86a2ac', spineCool: '#6e8890', tip: '#effbff', tipHot: '#8ff4ff', tipCool: '#a8c0c8',
  ball: ['#94aeb6', '#55717c', '#18242a'], ballKing: ['#8aa4ae', '#4a6470', '#16222a'], ballCool: ['#7e98a0', '#45606a', '#16222a'], tick: 'rgba(14,30,40,0.7)',
  gap: '#0a1418', fringe: '#d8eef4', nut: ['#c8946a', '#7a4a2a', '#3a2414'], teeth: '#e8f4f8', brow: '#16242a',
  crown: '#cfe6ee', crownBall: '#ffffff', crack: ['rgba(80,220,235,0.7)', '#e8ffff'], frost: '#e8f8ff',
};
function bxDrawBurrBody(g, cy, s, pose, king, P = BX_BURR_ORCHARD) {
  const N = king ? 44 : 28;
  const r0 = (king ? 25 : 9) * s;
  const longR = (king ? 40 : 16.4) * s + (pose === 1 ? 2.4 : pose === 2 ? -2.2 : 0);
  const shortR = (king ? 34.5 : 13.4) * s + (pose === 1 ? 1.6 : pose === 2 ? -1.6 : 0);
  const halfW = king ? 0.075 : 0.12;
  const spine = (a, r1) => {
    g.moveTo(Math.cos(a - halfW) * r0, cy + Math.sin(a - halfW) * r0);
    g.lineTo(Math.cos(a) * r1, cy + Math.sin(a) * r1);
    g.lineTo(Math.cos(a + halfW) * r0, cy + Math.sin(a + halfW) * r0);
  };
  // 가시: 잉크 → 몸색 → 끝 빛 순으로 한 번에
  g.beginPath();
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + 0.11;
    spine(a, i % 2 ? shortR : longR);
  }
  g.lineWidth = king ? 2.2 : 1.7;
  g.strokeStyle = BX_INK;
  g.stroke();
  g.fillStyle = pose === 2 ? P.spineCool : king ? P.spineKing : P.spine;
  g.fill();
  g.beginPath();
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + 0.11;
    const r1 = i % 2 ? shortR : longR;
    const rt = r0 + (r1 - r0) * 0.62;
    g.moveTo(Math.cos(a) * rt, cy + Math.sin(a) * rt);
    g.lineTo(Math.cos(a) * (r1 - 0.4), cy + Math.sin(a) * (r1 - 0.4));
  }
  g.lineWidth = king ? 1.5 : 1;
  g.strokeStyle = pose === 1 ? P.tipHot : pose === 2 ? P.tipCool : P.tip;
  g.stroke();
  // 껍질 공
  const R = (king ? 27 : 10.6) * s;
  const ball = g.createRadialGradient(-R * 0.3, cy - R * 0.4, 1, 0, cy, R * 1.1);
  const tone = pose === 2 ? P.ballCool : king ? P.ballKing : P.ball;
  ball.addColorStop(0, tone[0]);
  ball.addColorStop(0.55, tone[1]);
  ball.addColorStop(1, tone[2]);
  bxInk(g, ball, () => g.arc(0, cy, R, 0, TAU), king ? 2.2 : 1.4);
  // 껍질 결(짧은 털 가시 자국)
  g.strokeStyle = P.tick;
  g.lineWidth = king ? 1.2 : 0.8;
  g.beginPath();
  const ticks = king ? 30 : 12;
  for (let i = 0; i < ticks; i++) {
    const a = bxHash(i, king ? 3 : 1) * TAU;
    const d = Math.sqrt(bxHash(i, 7)) * R * 0.86;
    const x = Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    if (y > cy - R * 0.15 && y < cy + R * 0.55 && Math.abs(x) < R * 0.62) continue; // 얼굴 자리는 비운다
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * (king ? 2.6 : 1.4), y + Math.sin(a) * (king ? 2.6 : 1.4));
  }
  g.stroke();
  if (P.frost) {
    // 나루: 껍질에 맺힌 물방울(서리빛 점)
    for (let i = 0; i < (king ? 9 : 4); i++) {
      const a = bxHash(i, 11) * TAU;
      const d = (0.35 + bxHash(i, 13) * 0.5) * R;
      const x = Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      if (y > cy - R * 0.15 && y < cy + R * 0.55 && Math.abs(x) < R * 0.62) continue;
      bxOval(g, x, y, king ? 1.6 : 0.9, king ? 1.6 : 0.9, P.frost);
    }
  }
}
function bxDrawBurrFace(g, cy, s, pose, king, P = BX_BURR_ORCHARD) {
  // 벌어진 틈(렌즈 모양) 안쪽의 어둠과 반들한 밤톨, 틈 가장자리의 흰 솜털
  const w = (king ? 15 : 7.4) * s;
  const top = (king ? 13 : pose === 2 ? 3.4 : 6) * s;
  const bot = (king ? 12 : 5) * s;
  const fy = cy + (king ? 4 : 0.8) * s;
  g.beginPath();
  g.moveTo(-w, fy);
  g.quadraticCurveTo(0, fy - top * 2, w, fy);
  g.quadraticCurveTo(0, fy + bot * 2, -w, fy);
  g.closePath();
  g.fillStyle = P.gap;
  g.fill();
  g.lineWidth = king ? 1.8 : 1.1;
  g.strokeStyle = P.fringe;
  g.stroke();
  const nut = g.createRadialGradient(-w * 0.2, fy + bot * 0.3, 0.3, 0, fy + bot * 0.8, w * 0.9);
  nut.addColorStop(0, P.nut[0]);
  nut.addColorStop(0.5, P.nut[1]);
  nut.addColorStop(1, P.nut[2]);
  g.fillStyle = nut;
  g.beginPath();
  g.ellipse(0, fy + bot * 0.85, w * 0.78, bot * 0.62, 0, Math.PI, TAU);
  g.fill();
  if (king) {
    // 이빨: 틈 위아래 가장자리에 크림빛 가시 이
    g.fillStyle = P.teeth;
    g.strokeStyle = BX_INK;
    g.lineWidth = 0.8;
    for (let i = 0; i < 5; i++) {
      const x = -w * 0.62 + (i / 4) * w * 1.24;
      const yTop = fy - top * 2 * 0.5 * (1 - (x / w) ** 2) * 0.98;
      g.beginPath();
      g.moveTo(x - 2.2, yTop);
      g.lineTo(x, yTop + 4.4);
      g.lineTo(x + 2.2, yTop);
      g.closePath();
      g.fill();
      g.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const x = -w * 0.48 + (i / 3) * w * 0.96;
      const yBot = fy + bot * 2 * 0.5 * (1 - (x / w) ** 2) * 0.96;
      g.beginPath();
      g.moveTo(x - 2, yBot);
      g.lineTo(x, yBot - 4);
      g.lineTo(x + 2, yBot);
      g.closePath();
      g.fill();
      g.stroke();
    }
    // 성난 눈썹(틈 위)
    g.strokeStyle = P.brow;
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(-13, fy - 15);
    g.lineTo(-3, fy - 11);
    g.moveTo(13, fy - 15);
    g.lineTo(3, fy - 11);
    g.stroke();
  }
}
function bxDrawBurr(g, pose, f) {
  const cy = bxBurrCenter(pose, f);
  bxShadow(g, 13, 0.4);
  // 작은 발
  bxInk(g, '#2a2410', () => g.ellipse(-4.6, -1.4, 3, 1.9, 0, 0, TAU), 1);
  bxInk(g, '#2a2410', () => g.ellipse(4.6, -1.4, 3, 1.9, 0, 0, TAU), 1);
  const s = pose === 1 ? 1.12 : pose === 2 ? 0.95 : 1;
  bxDrawBurrBody(g, cy, s, pose, false);
  bxDrawBurrFace(g, cy, s, pose, false);
}

// ── 왕밤송이(kingBurr): 큰 밤송이 + 금빛 가시 왕관, 이빨 난 틈. 굴러 갈 때 통째로 돈다(가운데가 원점). pose 0 보통, 1 2단계(금 간 껍질) ──
function bxDrawKingBurr(g, pose, P = BX_BURR_ORCHARD) {
  const phase2 = pose === 1;
  // 왕관 가시(위쪽 다섯 개): 몸 가시보다 길고 굵은 금빛
  const crown = [-0.52, -0.26, 0, 0.26, 0.52];
  for (const da of crown) {
    const a = -Math.PI / 2 + da;
    const r1 = da === 0 ? 52 : Math.abs(da) < 0.3 ? 48 : 44;
    bxInk(g, P.crown, () => {
      g.moveTo(Math.cos(a - 0.11) * 24, Math.sin(a - 0.11) * 24);
      g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      g.lineTo(Math.cos(a + 0.11) * 24, Math.sin(a + 0.11) * 24);
      g.closePath();
    }, 1.8);
    bxInk(g, P.crownBall, () => g.arc(Math.cos(a) * r1, Math.sin(a) * r1, 2.2, 0, TAU), 1);
  }
  bxDrawBurrBody(g, 0, 1, phase2 ? 1 : 0, true, P);
  if (phase2) {
    // 2단계: 껍질이 갈라져 안쪽 불씨가 보인다
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const cracks = [[[-22, -12], [-15, -8], [-17, 0], [-10, 5]], [[19, -14], [13, -9], [16, -2]], [[-4, -25], [-1, -18], [5, -20], [8, -14]], [[-18, 14], [-10, 17], [-6, 23]], [[20, 10], [13, 16]]];
    for (const [w, color] of [[3.4, P.crack[0]], [1.3, P.crack[1]]]) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      for (const c of cracks) {
        g.moveTo(c[0][0], c[0][1]);
        for (let i = 1; i < c.length; i++) g.lineTo(c[i][0], c[i][1]);
      }
      g.stroke();
    }
  }
  bxDrawBurrFace(g, 0, 1, 0, true, P);
}

// ── 나루 밤송이 = 마름 열매(caltrop): 둥근 밤송이 대신 젖은 흑갈색 열매에 굽은 뿔 넷(위 둘은 소뿔처럼 크게, 아래 둘은 작게),
// 꼭지 돌기와 물풀 한 가닥, 틈 안에는 흰 씨앗. 부풀면 뿔 끝이 달아오른다(밤송이와 같은 예고 문법). 같은 중심·눈 자리를 쓴다. ──
const BX_CALTROP_FACE = { gap: '#0c0a08', fringe: '#d8eef4', nut: ['#fffbe8', '#e4d8bc', '#a09070'], teeth: '#e8f4f8', brow: '#16242a' };
function bxDrawCaltrop(g, pose, f) {
  const cy = bxBurrCenter(pose, f);
  const s = pose === 1 ? 1.1 : pose === 2 ? 0.96 : 1;
  bxShadow(g, 13, 0.4);
  bxInk(g, '#22201c', () => g.ellipse(-4.4, -1.4, 2.8, 1.8, 0, 0, TAU), 1);
  bxInk(g, '#22201c', () => g.ellipse(4.4, -1.4, 2.8, 1.8, 0, 0, TAU), 1);
  const tip = pose === 1 ? '#ffb04a' : pose === 2 ? '#a89a80' : '#e4dac0';
  const reach = pose === 1 ? 1.12 : pose === 2 ? 0.86 : 1;
  const droop = pose === 2 ? 3 : pose === 1 ? -1.5 : 0;
  for (const side of [-1, 1]) {
    // 위 뿔(크다): 몸 옆에서 바깥 위로 휘어 끝이 안쪽으로 살짝 감긴다
    const tx = side * 20 * reach;
    const ty = cy - 13 * reach + droop;
    const horn = g.createLinearGradient(side * 8, cy, tx, ty);
    horn.addColorStop(0, '#3e3832');
    horn.addColorStop(0.7, '#5a5048');
    horn.addColorStop(1, tip);
    bxInk(g, horn, () => {
      g.moveTo(side * 9.6 * s, cy + 0.6);
      g.quadraticCurveTo(side * 18 * reach, cy - 1.5, tx, ty);
      g.quadraticCurveTo(side * 12.5 * reach, cy - 8.5, side * 6.8 * s, cy - 5);
      g.closePath();
    }, 1.2);
    // 아래 뿔(작다): 아래 바깥으로
    const bx = side * 15.5 * reach;
    const by = cy + 10.5 * reach + droop * 0.4;
    bxInk(g, '#3a342e', () => {
      g.moveTo(side * 8.6 * s, cy + 3.2);
      g.quadraticCurveTo(side * 13 * reach, cy + 4.6, bx, by);
      g.quadraticCurveTo(side * 10 * reach, cy + 9.6, side * 5.4 * s, cy + 7.6);
      g.closePath();
    }, 1.1);
    bxOval(g, bx - side * 0.6, by - 0.6, 0.9, 0.9, tip);
  }
  // 몸: 젖은 흑갈색 열매 + 꼭지 돌기
  const body = g.createRadialGradient(-3.4, cy - 4.4, 0.8, 0, cy, 12.5 * s);
  body.addColorStop(0, '#7a7068');
  body.addColorStop(0.5, '#423a34');
  body.addColorStop(1, '#1a1612');
  bxInk(g, '#2e2824', () => g.ellipse(0, cy - 9.6 * s, 3.2, 2.6, 0, 0, TAU), 1);
  bxInk(g, body, () => g.ellipse(0, cy, 11.2 * s, 9.8 * s, 0, 0, TAU), 1.4);
  // 솔기(꼭지에서 뿔 밑으로)
  g.strokeStyle = 'rgba(16,12,10,0.7)';
  g.lineWidth = 0.9;
  g.beginPath();
  g.moveTo(-1.5, cy - 8.6 * s);
  g.quadraticCurveTo(-6.5 * s, cy - 6.5 * s, -8.6 * s, cy - 2);
  g.moveTo(1.5, cy - 8.6 * s);
  g.quadraticCurveTo(6.5 * s, cy - 6.5 * s, 8.6 * s, cy - 2);
  g.stroke();
  // 물기 반들
  g.strokeStyle = 'rgba(200,232,242,0.55)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.ellipse(-2.6, cy - 2.6, 6.6 * s, 5 * s, -0.3, 3.6, 4.7);
  g.stroke();
  // 물풀 한 가닥(머리에서 옆으로 늘어진다)
  g.strokeStyle = '#5e9a6a';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(1.6, cy - 10.4 * s);
  g.bezierCurveTo(6.5, cy - 12.5 * s, 10.5, cy - 6.5, 9.6, cy + 1.5);
  g.stroke();
  bxDrawBurrFace(g, cy, s, pose, false, BX_CALTROP_FACE);
}

// ── 썩은 사과(apple): 깡충깡충 뛰는 검붉은 사과, 곰팡이 얼룩과 벌레 구멍(애벌레가 내다본다), 갈라진 입 ──
const bxHopOut = { hop: 0, sx: 1, sy: 1 }; // 할당 없이 돌려주는 자리(눈 위치 계산이 프레임마다 부른다)
function bxAppleHop(f) {
  const s = Math.sin((f / BX_FRAMES) * TAU);
  bxHopOut.hop = Math.max(0, s) * 4.6;
  bxHopOut.sx = 1 + Math.max(0, -s) * 0.1;
  bxHopOut.sy = 1 - Math.max(0, -s) * 0.12;
  return bxHopOut;
}
// 밤별 사과 색: 과수원 = 썩은 검붉은 사과(연두 김), 나루 = 물에 빠져 불은 푸른 자두(흰 분, 물이끼 얼룩·늘어진 물풀·물방울, 물안개 김)
const BX_APPLE_ROT = { body: ['#e0646c', '#a8303e', '#561222'], patch: '#6e4a26', patchRim: 'rgba(176,206,70,0.8)', spot: '#7a5a2a', speck: 'rgba(220,240,150,0.85)', shine: 'rgba(255,236,236,0.5)', stem: '#5a3a22', leaf: '#6a7a44', hole: '#22060c', worm: '#f4c0b8', wisp: 'rgba(184,224,90,0.55)', mouth: '#2a0810', drowned: false };
const BX_APPLE_DROWNED = { body: ['#a4b2dc', '#5a6496', '#20244a'], patch: '#2e5a46', patchRim: 'rgba(150,226,196,0.75)', spot: '#3e4a70', speck: 'rgba(214,240,250,0.85)', shine: 'rgba(236,246,255,0.6)', stem: '#3a3a40', leaf: '#4a6a5e', hole: '#0c1022', worm: '#d8e6ee', wisp: 'rgba(207,230,238,0.6)', mouth: '#0e1230', drowned: true };
function bxDrawApple(g, pose, f, P = BX_APPLE_ROT) {
  const ph = (f / BX_FRAMES) * TAU;
  const { hop, sx, sy } = bxAppleHop(f);
  bxShadow(g, 11 - hop * 0.5, 0.4);
  g.save();
  g.translate(0, -12.5 - hop);
  g.scale(sx, sy);
  const body = g.createRadialGradient(-4, -5, 1, 0, 0, 14);
  body.addColorStop(0, P.body[0]);
  body.addColorStop(0.5, P.body[1]);
  body.addColorStop(1, P.body[2]);
  bxInk(g, body, () => {
    g.moveTo(0, -9.4);
    g.bezierCurveTo(4, -13.4, 12.6, -11, 12.6, -2);
    g.bezierCurveTo(12.6, 7, 6.6, 11.6, 0, 10.6);
    g.bezierCurveTo(-6.6, 11.6, -12.6, 7, -12.6, -2);
    g.bezierCurveTo(-12.6, -11, -4, -13.4, 0, -9.4);
    g.closePath();
  }, 1.4);
  // 썩은 얼룩(갈색 + 병든 연두 테)
  g.save();
  g.beginPath();
  g.moveTo(-11.6, 0.5);
  g.bezierCurveTo(-11, -4.5, -5, -4, -4.6, 0.4);
  g.bezierCurveTo(-3.2, 2.6, -5, 8.4, -8.6, 7.4);
  g.bezierCurveTo(-11.4, 6.4, -12.2, 3.6, -11.6, 0.5);
  g.closePath();
  g.fillStyle = P.patch;
  g.fill();
  g.strokeStyle = P.patchRim;
  g.lineWidth = 1.1;
  g.stroke();
  g.restore();
  bxOval(g, 5.4, -5.4, 1.6, 1.3, P.spot);
  bxOval(g, -8, 3, 0.8, 0.8, P.speck);
  bxOval(g, -6.4, 5.6, 0.6, 0.6, P.speck);
  bxOval(g, -9.6, 1.2, 0.5, 0.5, P.speck);
  if (P.drowned) {
    // 불은 자두의 흰 분(얼룩덜룩한 밀랍 막)
    g.fillStyle = 'rgba(226,236,248,0.28)';
    for (const [x, y, rx, ry] of [[3.5, -4.6, 4.2, 2.6], [7.4, 2.6, 2.6, 3.4], [-1.6, 6.4, 3.6, 2]]) {
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0.4, 0, TAU);
      g.fill();
    }
    // 가운데 골(자두 이음선)
    g.strokeStyle = 'rgba(20,24,56,0.55)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0.4, -9);
    g.quadraticCurveTo(-2.4, 0, 0.6, 9.6);
    g.stroke();
  }
  // 윤기(썩어도 반들)
  g.strokeStyle = P.shine;
  g.lineWidth = 1.4;
  g.beginPath();
  g.arc(-3.6, -3.6, 6.4, 3.6, 4.5);
  g.stroke();
  // 꼭지와 시든 잎
  g.strokeStyle = BX_INK;
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(0, -9);
  g.quadraticCurveTo(0.4, -12.6, 1.8, -14.8);
  g.stroke();
  g.strokeStyle = P.stem;
  g.lineWidth = 1.4;
  g.stroke();
  bxInk(g, P.leaf, () => { g.moveTo(1.4, -12.6); g.quadraticCurveTo(6, -15.6, 9.2, -12); g.quadraticCurveTo(6.4, -10.6, 1.4, -12.6); g.closePath(); }, 0.9);
  if (P.drowned) {
    // 물풀 두 가닥이 꼭지에서 옆으로 늘어지고, 아래로 물방울이 맺힌다
    const sway = Math.sin(ph) * 0.8;
    g.strokeStyle = '#4e8a64';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-0.6, -9.6);
    g.bezierCurveTo(-6, -11.5, -11.5 + sway, -6, -12 + sway, 2.5);
    g.moveTo(-1.6, -9.2);
    g.bezierCurveTo(-5, -8.5, -8 + sway, -3, -8.4 + sway, 4.6);
    g.stroke();
    for (const [x, y, r] of [[-2.6, 11.4, 1.1], [3.8, 10.8, 0.9]]) {
      g.fillStyle = '#bfe6f4';
      g.beginPath();
      g.moveTo(x, y - r * 0.6);
      g.quadraticCurveTo(x + r * 1.2, y + r * 0.9, x, y + r * 1.8);
      g.quadraticCurveTo(x - r * 1.2, y + r * 0.9, x, y - r * 0.6);
      g.fill();
    }
  }
  // 벌레 구멍 + 내다보는 애벌레
  bxOval(g, 6.6, 2.2, 2.7, 2.5, P.hole);
  const peek = Math.sin(ph * 2) * 0.8;
  bxInk(g, P.worm, () => g.arc(7.8 + peek, 1.4, 2.1, 0, TAU), 0.8);
  bxOval(g, 8.6 + peek, 0.9, 0.5, 0.5, BX_INK);
  // 썩은 냄새(나루는 물안개): 머리 위로 김 두 가닥이 흔들리며 오른다(프레임마다 위상이 다르다)
  g.strokeStyle = P.wisp;
  g.lineWidth = 1.2;
  g.beginPath();
  for (const [x0, k] of [[-5, 0], [5.4, 1.7]]) {
    const w = Math.sin(ph + k) * 1.6;
    g.moveTo(x0, -15);
    g.quadraticCurveTo(x0 + 2 + w, -18, x0 - w * 0.5, -21);
    g.quadraticCurveTo(x0 - 2 - w, -24, x0 + w * 0.6, -26.5);
  }
  g.stroke();
  // 갈라진 입
  g.strokeStyle = P.mouth;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-4.6, 4.2);
  g.lineTo(-3.2, 6.2);
  g.lineTo(-1.8, 4.6);
  g.lineTo(-0.4, 6.6);
  g.lineTo(1, 4.6);
  g.lineTo(2.4, 6.1);
  g.lineTo(3.6, 4.4);
  g.stroke();
  g.restore();
}

// ── 애벌레(worm): 사과에서 나온 작고 빠른 분홍 애벌레(빛갉이와 색·크기가 다르다) ──
// 밤별 애벌레 색: 과수원 = 분홍, 나루 = 물빛 잿빛 몸에 검푸른 머리(거머리처럼)
const BX_WORM_PINK = { body: ['#fff0ea', '#f0b4b0', '#c87882'], head: '#8a3a26', headHi: 'rgba(255,200,170,0.35)', jaw: '#f2dcb0' };
const BX_WORM_MIST = { body: ['#f4fafc', '#bcd0da', '#7a92a2'], head: '#2e3e50', headHi: 'rgba(190,226,240,0.4)', jaw: '#dfeef4' };
function bxDrawWorm(g, pose, f, P = BX_WORM_PINK) {
  const ph = (f / BX_FRAMES) * TAU;
  bxShadow(g, 8, 0.34);
  const R = [2.4, 2.9, 3.2, 3.3];
  let hx = 0;
  let hy = 0;
  for (let i = 0; i < 4; i++) {
    const lift = Math.max(0, Math.sin(ph * 2 - i * 1.3)) * 2.2;
    const x = -7 + i * 3.6;
    const y = -R[i] + 0.4 - lift;
    const body = g.createRadialGradient(x - 1, y - 1.2, 0.2, x, y, R[i]);
    body.addColorStop(0, P.body[0]);
    body.addColorStop(0.6, P.body[1]);
    body.addColorStop(1, P.body[2]);
    bxInk(g, body, () => g.arc(x, y, R[i], 0, TAU), 0.9);
    if (i === 3) { hx = x + 3.5; hy = y - 0.6; }
  }
  bxInk(g, P.head, () => g.arc(hx, hy, 3, 0, TAU), 0.9);
  g.fillStyle = P.headHi;
  g.beginPath();
  g.arc(hx - 0.8, hy - 1, 1.4, 0, TAU);
  g.fill();
  g.strokeStyle = P.jaw;
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(hx + 2.6, hy + 0.6);
  g.lineTo(hx + 4, hy + 1.6);
  g.stroke();
}
const bxWormOut = { x: 0, y: 0 };
function bxWormHead(f) {
  const ph = (f / BX_FRAMES) * TAU;
  const lift = Math.max(0, Math.sin(ph * 2 - 3 * 1.3)) * 2.2;
  bxWormOut.x = -7 + 3 * 3.6 + 3.5;
  bxWormOut.y = -3.3 + 0.4 - lift - 0.6;
  return bxWormOut;
}

// ── 도둑 부엉이(owl): 앞모습, 날개를 펴고 퍼덕인다. 눈가를 가로지르는 검은 도둑 복면과 뒤로 날리는 복면 끈. 원점 = 몸 가운데 ──
function bxDrawOwl(g, pose, f) {
  const ph = (f / BX_FRAMES) * TAU;
  const flap = Math.sin(ph);
  const raise = 0.12 + flap * 0.62;
  // 복면 끈(머리 뒤로 날린다)
  const wave = Math.sin(ph * 2) * 1.6;
  bxInk(g, '#1c1622', () => { g.moveTo(8, -7.6); g.quadraticCurveTo(13, -9 + wave, 17.5, -6.4 + wave); g.lineTo(16.4, -4.6 + wave); g.quadraticCurveTo(12.4, -6.4 + wave * 0.5, 8.4, -5); g.closePath(); }, 0.8);
  bxInk(g, '#1c1622', () => { g.moveTo(8, -6.4); g.quadraticCurveTo(12, -4 + wave * 0.6, 15.2, -1.6 + wave); g.lineTo(13.6, -0.8 + wave); g.quadraticCurveTo(11, -3.4, 8, -4.6); g.closePath(); }, 0.8);
  // 날개
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * 6.4, -2.4);
    g.rotate(-side * raise);
    const wing = g.createLinearGradient(0, -6, side * 24, 6);
    wing.addColorStop(0, '#5e6484');
    wing.addColorStop(1, '#2a2e44');
    bxInk(g, wing, () => {
      g.moveTo(0, -3.4);
      g.quadraticCurveTo(side * 10, -9.6, side * 22, -6.6);
      g.lineTo(side * 25.6, -2.4);
      g.lineTo(side * 21.4, -0.6);
      g.lineTo(side * 23, 2.2);
      g.lineTo(side * 17.6, 2.2);
      g.lineTo(side * 18.4, 5.2);
      g.lineTo(side * 12.6, 4.6);
      g.lineTo(side * 12.2, 7.4);
      g.quadraticCurveTo(side * 5, 6, 0, 4);
      g.closePath();
    }, 1.2);
    g.strokeStyle = 'rgba(150,156,190,0.6)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(side * 4, -1.6);
    g.quadraticCurveTo(side * 12, -4.6, side * 20, -3.6);
    g.moveTo(side * 4, 1.4);
    g.quadraticCurveTo(side * 10, 0, side * 16, 0.6);
    g.stroke();
    g.restore();
  }
  // 발톱
  g.strokeStyle = '#d8a040';
  g.lineWidth = 1.2;
  g.beginPath();
  for (const side of [-1, 1]) {
    g.moveTo(side * 3.2, 11);
    g.lineTo(side * 2.2, 13.8);
    g.moveTo(side * 3.2, 11);
    g.lineTo(side * 4.2, 13.8);
  }
  g.stroke();
  // 몸통과 가슴털
  const body = g.createRadialGradient(-3, -4, 1, 0, 1, 13);
  body.addColorStop(0, '#767a98');
  body.addColorStop(0.6, '#454a66');
  body.addColorStop(1, '#262a3e');
  bxInk(g, body, () => g.ellipse(0, 1, 10.4, 12.4, 0, 0, TAU), 1.4);
  bxOval(g, 0, 4.4, 6.8, 7.6, '#beb6c4');
  g.strokeStyle = '#7a7088';
  g.lineWidth = 0.9;
  g.beginPath();
  for (const [x, y] of [[-3, 1.6], [3, 1.6], [0, 4.4], [-3.4, 7], [3.4, 7], [0, 9.4]]) {
    g.moveTo(x - 1.4, y - 0.8);
    g.lineTo(x, y + 0.6);
    g.lineTo(x + 1.4, y - 0.8);
  }
  g.stroke();
  // 귀깃
  for (const side of [-1, 1]) bxInk(g, '#363a52', () => { g.moveTo(side * 3, -10.6); g.lineTo(side * 9.6, -17.4); g.lineTo(side * 8.6, -8.8); g.closePath(); }, 1);
  // 얼굴 원반(하트 모양)과 도둑 복면
  g.beginPath();
  g.arc(-3.8, -6.2, 4.8, 0, TAU);
  g.arc(3.8, -6.2, 4.8, 0, TAU);
  g.fillStyle = '#e2d6bc';
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = BX_INK;
  g.stroke();
  bxOval(g, 0, -6.2, 3, 3.6, '#e2d6bc');
  g.beginPath();
  g.moveTo(-10, -7.4);
  g.quadraticCurveTo(-5, -10.6, 0, -8.6);
  g.quadraticCurveTo(5, -10.6, 10, -7.4);
  g.lineTo(10, -4.4);
  g.quadraticCurveTo(5, -2.4, 0, -4.2);
  g.quadraticCurveTo(-5, -2.4, -10, -4.4);
  g.closePath();
  g.fillStyle = '#16101c';
  g.fill();
  // 부리
  bxInk(g, '#f2b84a', () => { g.moveTo(-1.6, -4); g.lineTo(1.6, -4); g.lineTo(0, -0.8); g.closePath(); }, 0.8);
}

// ── 나루 도둑 = 해오라기(night heron) 꼴: 부엉이와 같은 앞모습·날갯짓·눈 자리. 검푸른 머리깃(복면 대신)과 흰 뺨,
// 뒤로 날리는 흰 댕기 깃 둘(복면 끈 자리), 회색 날개 끝은 짙게, 단검 같은 부리, 늘어진 노란 다리. 눈은 붉게(조명 위). ──
function bxDrawNightHeron(g, pose, f) {
  const ph = (f / BX_FRAMES) * TAU;
  const flap = Math.sin(ph);
  const raise = 0.12 + flap * 0.62;
  // 댕기 깃 둘(머리 뒤로 날린다)
  const wave = Math.sin(ph * 2) * 1.8;
  for (const [y0, len, k] of [[-9.4, 12, 1], [-8.2, 9, 0.6]]) {
    bxInk(g, '#f4f8fa', () => {
      g.moveTo(5.5, y0);
      g.quadraticCurveTo(5.5 + len * 0.5, y0 - 1.5 + wave * k, 5.5 + len, y0 + 1 + wave * k);
      g.quadraticCurveTo(5.5 + len * 0.5, y0 + 0.6 + wave * k * 0.5, 5.6, y0 + 1.4);
      g.closePath();
    }, 0.7);
  }
  // 날개(회색, 끝깃은 짙게)
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * 6.4, -2.4);
    g.rotate(-side * raise);
    const wing = g.createLinearGradient(0, 0, side * 25, 0);
    wing.addColorStop(0, '#9aa4b6');
    wing.addColorStop(0.62, '#606a7c');
    wing.addColorStop(0.7, '#323a48');
    wing.addColorStop(1, '#242a36');
    bxInk(g, wing, () => {
      g.moveTo(0, -3.4);
      g.quadraticCurveTo(side * 10, -9.6, side * 22, -6.6);
      g.lineTo(side * 25.6, -2.4);
      g.lineTo(side * 21.4, -0.6);
      g.lineTo(side * 23, 2.2);
      g.lineTo(side * 17.6, 2.2);
      g.lineTo(side * 18.4, 5.2);
      g.lineTo(side * 12.6, 4.6);
      g.lineTo(side * 12.2, 7.4);
      g.quadraticCurveTo(side * 5, 6, 0, 4);
      g.closePath();
    }, 1.2);
    g.strokeStyle = 'rgba(206,216,230,0.55)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(side * 4, -1.6);
    g.quadraticCurveTo(side * 11, -4.4, side * 17, -3.6);
    g.stroke();
    g.restore();
  }
  // 늘어진 노란 다리와 발가락
  g.strokeStyle = BX_INK;
  g.lineWidth = 2.4;
  g.beginPath();
  for (const side of [-1, 1]) {
    g.moveTo(side * 2.6, 9);
    g.lineTo(side * 3.6, 15.4);
  }
  g.stroke();
  g.strokeStyle = '#e8c040';
  g.lineWidth = 1.3;
  g.stroke();
  g.beginPath();
  for (const side of [-1, 1]) {
    g.moveTo(side * 3.6, 15.4);
    g.lineTo(side * 2.2, 17);
    g.moveTo(side * 3.6, 15.4);
    g.lineTo(side * 5, 17);
  }
  g.stroke();
  // 몸통(검푸른 등, 흰 가슴)
  const body = g.createRadialGradient(-3, -4, 1, 0, 1, 13);
  body.addColorStop(0, '#5a6a80');
  body.addColorStop(0.6, '#2e3a4c');
  body.addColorStop(1, '#161e2a');
  bxInk(g, body, () => g.ellipse(0, 1.5, 9.8, 12, 0, 0, TAU), 1.4);
  bxOval(g, 0, 5, 6.4, 7.6, '#e2e8ee');
  g.strokeStyle = 'rgba(150,164,184,0.8)';
  g.lineWidth = 0.8;
  g.beginPath();
  for (const x of [-2.4, 0, 2.4]) {
    g.moveTo(x, 1.6);
    g.lineTo(x * 1.1, 9.6);
  }
  g.stroke();
  // 머리: 흰 뺨 위에 검푸른 머리깃(정수리 → 눈 위)
  bxOval(g, 0, -4.6, 6.6, 4.4, '#eef2f6');
  bxInk(g, '#18222e', () => {
    g.moveTo(-7.6, -5.6);
    g.quadraticCurveTo(-7.4, -13.2, 0, -13.4);
    g.quadraticCurveTo(7.4, -13.2, 7.6, -5.6);
    g.quadraticCurveTo(3.6, -8.6, 0, -8);
    g.quadraticCurveTo(-3.6, -8.6, -7.6, -5.6);
    g.closePath();
  }, 1);
  // 단검 같은 부리(아래로)
  bxInk(g, '#2c3036', () => { g.moveTo(-1.3, -3.6); g.lineTo(1.3, -3.6); g.lineTo(0.4, 3.2); g.closePath(); }, 0.8);
}

// ── 우두머리 왕관(작은 금관 + 붉은 보석). v0.21 큰 멧돼지(nightBeasts)도 같은 왕관을 쓴다 ──
let bxCrownCache = null;
export function bxCrownSprite() {
  if (bxCrownCache) return bxCrownCache;
  const { canvas, g } = bxCanvas(20, 16, 4);
  g.translate(10, 14);
  const fill = g.createLinearGradient(0, -14, 0, 0);
  fill.addColorStop(0, '#fff4b0');
  fill.addColorStop(0.5, '#ffd23f');
  fill.addColorStop(1, '#c8861a');
  bxInk(g, fill, () => {
    g.moveTo(-7.4, -0.6);
    g.lineTo(-7.8, -9.4);
    g.lineTo(-3.6, -5.2);
    g.lineTo(0, -11.6);
    g.lineTo(3.6, -5.2);
    g.lineTo(7.8, -9.4);
    g.lineTo(7.4, -0.6);
    g.closePath();
  }, 1.2);
  for (const [x, y] of [[-7.8, -9.4], [0, -11.6], [7.8, -9.4]]) bxInk(g, '#fff6d0', () => g.arc(x, y, 1.4, 0, TAU), 0.8);
  bxInk(g, '#ff4a6a', () => g.arc(0, -3.6, 1.7, 0, TAU), 0.8);
  bxOval(g, -0.5, -4.1, 0.6, 0.6, '#ffe0e8');
  bxCrownCache = canvas;
  return canvas;
}

// ── 가시(적 탄): 오른쪽을 향한 바늘. 어두운 땅에서도 읽히게 밝은 몸 + 잉크 테 ──
let bxSpineCache = null;
function bxSpineSprite() {
  if (bxSpineCache) return bxSpineCache;
  const { canvas, g } = bxCanvas(22, 10, 4);
  g.translate(11, 5);
  const fill = g.createLinearGradient(-9, 0, 10, 0);
  fill.addColorStop(0, '#7a3414');
  fill.addColorStop(0.5, '#ff8a3a');
  fill.addColorStop(1, '#fff6d0');
  bxInk(g, fill, () => { g.moveTo(10.2, 0); g.lineTo(1.4, -2.1); g.lineTo(-9, -0.6); g.lineTo(-9, 0.6); g.lineTo(1.4, 2.1); g.closePath(); }, 1);
  g.strokeStyle = 'rgba(255,250,220,0.95)';
  g.lineWidth = 0.7;
  g.beginPath();
  g.moveTo(-5, 0);
  g.lineTo(9, 0);
  g.stroke();
  bxSpineCache = canvas;
  return canvas;
}

// ── 발광 눈 한 쌍(조명 위 레이어). renderer의 눈과 같은 문법. 깊은 밤에는 붉은 쪽으로 기운 색으로 따로 굽는다 ──
function bxEye(color, r, spread, slant) {
  return { color, r, spread, slant, c: null, z: null, cd: null, zd: null, deep: null };
}
const BX_EYE = {
  gnawer: bxEye('#ff7a5a', 2.1, 1.6, true),
  burr: bxEye('#ffe14a', 2.3, 2.9, false),
  apple: bxEye('#c8ff6a', 2.4, 3.3, false),
  worm: bxEye('#ff9ac0', 1.5, 1, false),
  owl: bxEye('#ffc23a', 3, 3.8, false),
  kingBurr: bxEye('#ff5a2a', 4.4, 5.6, true),
  moth: bxEye('#ff7fb0', 2.6, 1.9, false),
  biter: bxEye('#ff3fe0', 3, 1.5, true),
  lump: bxEye('#ffae3a', 3.2, 4.4, false),
};
// 나루: 이끼 빛갉이 연두, 마름 열매·물안개 왕밤송이·물안개 나방 청록, 불은 자두 물빛, 해오라기 붉은 눈
const BX_EYE_FERRY = {
  gnawer: bxEye('#d8ff6a', 2.1, 1.6, true),
  burr: bxEye('#7fe3e0', 2.3, 2.9, false),
  apple: bxEye('#9ff0ff', 2.4, 3.3, false),
  worm: bxEye('#9fe8ff', 1.5, 1, false),
  owl: bxEye('#ff5a4a', 2.8, 3.6, false),
  kingBurr: bxEye('#7fe3e0', 4.4, 5.6, true),
  moth: bxEye('#7fe3e0', 2.6, 1.9, false),
  biter: BX_EYE.biter,
  lump: BX_EYE.lump,
};
// 깊은 밤 눈 색: 원래 색을 붉은 달빛(#ff2a2a) 쪽으로 60% 섞는다(종류 구별은 남고 더 사납게)
function bxDeepColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c, t) => Math.round(c * 0.4 + t * 0.6);
  const r = mix((n >> 16) & 255, 255);
  const g = mix((n >> 8) & 255, 42);
  const b = mix(n & 255, 42);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
function bxEyeSprite(spec, sleep, deep = false) {
  const cached = deep ? (sleep ? spec.zd : spec.cd) : sleep ? spec.z : spec.c;
  if (cached) return cached;
  if (deep && !spec.deep) spec.deep = bxDeepColor(spec.color);
  const color = deep ? spec.deep : spec.color;
  const px = 5;
  const r = spec.r;
  const w = spec.spread * 2 + r * 4;
  const h = r * 4;
  const { canvas, g } = bxCanvas(w, h, px);
  for (const side of [-1, 1]) {
    const cx = w / 2 + side * spec.spread;
    const cy = h / 2;
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r * 2);
    grad.addColorStop(0, sleep ? `${color}88` : color);
    grad.addColorStop(sleep ? 1 : 0.4, sleep ? `${color}00` : `${color}99`);
    if (!sleep) grad.addColorStop(1, `${color}00`);
    g.fillStyle = grad;
    g.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
    if (sleep) {
      g.strokeStyle = '#fff4fa';
      g.lineWidth = r * 0.32;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(cx, cy - r * 0.35, r * 0.55, 0.25 * Math.PI, 0.75 * Math.PI);
      g.stroke();
    } else {
      g.fillStyle = '#fff4fa';
      g.beginPath();
      if (spec.slant) g.ellipse(cx, cy, r * 0.62, r * 0.32, side * -0.35, 0, TAU);
      else g.ellipse(cx, cy, r * 0.42, r * 0.5, 0, 0, TAU);
      g.fill();
    }
  }
  const entry = { canvas, w, h };
  if (deep) {
    if (sleep) spec.zd = entry;
    else spec.cd = entry;
  } else if (sleep) spec.z = entry;
  else spec.c = entry;
  return entry;
}

// ── 가장자리 표시(배지 + 꼬리): 위협(부엉이·빛갉이·왕밤송이)과 물건(상자·등롱)이 함께 쓴다 ──
// 이번 프레임에 그린 수(위협이 먼저 그리고, 물건은 남은 자리만 쓴다). 렌더러가 drawScreen을 위협 → 물건 순으로 부른다.
export const bxEdgeBudget = { used: 0, max: BX_EDGE_MAX };
const BX_ICON = {}; // 종류 → 구운 배지 아이콘(28px, 2배 해상도)
function bxIconCanvas(kind) {
  let c = BX_ICON[kind];
  if (c) return c;
  const { canvas, g } = bxCanvas(28, 28, 3);
  g.translate(14, 14);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (kind === 'owl') {
    bxInk(g, '#5a6080', () => g.ellipse(0, 1.5, 7.4, 8.6, 0, 0, TAU), 1.1);
    for (const side of [-1, 1]) bxInk(g, '#454a66', () => { g.moveTo(side * 2.4, -5.4); g.lineTo(side * 7.4, -10); g.lineTo(side * 6.6, -3.6); g.closePath(); }, 0.9);
    g.fillStyle = '#e2d6bc';
    g.beginPath();
    g.arc(-2.8, -1.4, 3.4, 0, TAU);
    g.arc(2.8, -1.4, 3.4, 0, TAU);
    g.fill();
    g.fillStyle = '#16101c';
    g.fillRect(-6.6, -3.2, 13.2, 3.6);
    bxOval(g, -2.8, -1.4, 1.5, 1.5, '#ffc23a');
    bxOval(g, 2.8, -1.4, 1.5, 1.5, '#ffc23a');
    bxInk(g, '#f2b84a', () => { g.moveTo(-1.1, 0.8); g.lineTo(1.1, 0.8); g.lineTo(0, 2.8); g.closePath(); }, 0.6);
  } else if (kind === 'heron') {
    // 나루 도둑(해오라기): 흰 뺨, 검푸른 머리깃, 흰 댕기, 붉은 눈, 단검 부리
    bxInk(g, '#5a6476', () => g.ellipse(0, 2.4, 7.2, 8.2, 0, 0, TAU), 1.1);
    bxOval(g, 0, 0.6, 5.4, 3.8, '#eef2f6');
    bxInk(g, '#18222e', () => { g.moveTo(-6.4, -0.4); g.quadraticCurveTo(-6.2, -7.6, 0, -7.8); g.quadraticCurveTo(6.2, -7.6, 6.4, -0.4); g.quadraticCurveTo(0, -3.4, -6.4, -0.4); g.closePath(); }, 0.9);
    g.strokeStyle = '#f4f8fa';
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(4.6, -5.6);
    g.quadraticCurveTo(9, -7, 11.4, -4.4);
    g.stroke();
    bxOval(g, -2.6, -0.6, 1.4, 1.4, '#ff5a4a');
    bxOval(g, 2.6, -0.6, 1.4, 1.4, '#ff5a4a');
    bxInk(g, '#2c3036', () => { g.moveTo(-1, 1.2); g.lineTo(1, 1.2); g.lineTo(0.3, 6.4); g.closePath(); }, 0.6);
  } else if (kind === 'gnaw') {
    for (let i = 0; i < 4; i++) bxInk(g, '#34446a', () => g.arc(-6.6 + i * 4, 2.6 - (i === 3 ? 1.4 : 0), 3.4, 0, TAU), 0.9);
    bxInk(g, '#ffd060', () => g.ellipse(-2.6, -1.4, 4.4, 2.8, 0, 0, TAU), 0.8);
    bxInk(g, '#1e2640', () => g.arc(7, 0.4, 3.4, 0, TAU), 0.9);
    bxOval(g, 8, -0.4, 0.9, 0.9, '#ff7a5a');
    bxInk(g, '#efe0b8', () => { g.moveTo(9.4, 0.4); g.lineTo(12, -0.4); g.lineTo(10.4, 2.2); g.closePath(); }, 0.6);
  } else if (kind === 'king') {
    g.fillStyle = '#a89e48';
    g.strokeStyle = BX_INK;
    g.lineWidth = 0.9;
    g.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      g.moveTo(Math.cos(a - 0.2) * 6, 1 + Math.sin(a - 0.2) * 6);
      g.lineTo(Math.cos(a) * 10.4, 1 + Math.sin(a) * 10.4);
      g.lineTo(Math.cos(a + 0.2) * 6, 1 + Math.sin(a + 0.2) * 6);
    }
    g.stroke();
    g.fill();
    bxInk(g, '#6c6830', () => g.arc(0, 1, 6.6, 0, TAU), 1);
    bxOval(g, 0, 2.4, 4, 2, '#160a06');
    bxOval(g, -1.6, 1.8, 0.9, 0.9, '#ff5a2a');
    bxOval(g, 1.6, 1.8, 0.9, 0.9, '#ff5a2a');
    g.save();
    g.scale(0.55, 0.55);
    g.translate(-10, -30);
    g.drawImage(bxCrownSprite(), 0, 0, 20, 16);
    g.restore();
  } else if (kind === 'chest' || kind === 'goldChest') {
    const gold = kind === 'goldChest';
    bxInk(g, gold ? '#e8b830' : '#8a5a32', () => g.roundRect(-8, -2, 16, 9, 1.6), 1.1);
    bxInk(g, gold ? '#ffd860' : '#a8703e', () => { g.moveTo(-8, -2); g.quadraticCurveTo(0, -9.4, 8, -2); g.closePath(); }, 1.1);
    g.fillStyle = gold ? '#a86a10' : '#4a3020';
    g.fillRect(-1.8, -6.2, 3.6, 13);
    bxInk(g, gold ? '#ff4a6a' : '#ffd23f', () => g.roundRect(-2.2, -1.6, 4.4, 4, 1), 0.7);
    g.fillStyle = 'rgba(255,240,170,0.9)';
    g.fillRect(-7, -2.8, 14, 1);
  } else if (kind === 'lantern') {
    g.strokeStyle = '#8a6a4a';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(0, -10);
    g.lineTo(0, -7);
    g.stroke();
    bxInk(g, '#7a6a58', () => g.ellipse(0, 0, 5.4, 6.6, 0, 0, TAU), 1);
    g.strokeStyle = 'rgba(40,30,24,0.7)';
    g.lineWidth = 0.7;
    g.beginPath();
    for (const y of [-3.4, 0, 3.4]) { g.moveTo(-5, y); g.lineTo(5, y); }
    g.stroke();
    g.fillStyle = '#3a2a1e';
    g.fillRect(-3.2, -7.6, 6.4, 1.6);
    g.fillRect(-3.2, 6, 6.4, 1.6);
    bxOval(g, 0, 0.4, 1.4, 1.6, 'rgba(255,200,120,0.8)');
  } else if (kind === 'queen') {
    // v0.21 왕거미: 큰 배(금빛 왕관 무늬) + 다리 여덟 + 붉은 눈
    g.strokeStyle = BX_INK;
    g.lineWidth = 2.2;
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      for (let side = -1; side <= 1; side += 2) {
        g.moveTo(side * 2.6, 2.4 + i * 0.9);
        g.lineTo(side * (7.4 + i * 0.6), -3.4 + i * 1.6);
        g.lineTo(side * (10.6 + i * 0.4), 5.4 + i * 1.8);
      }
    }
    g.stroke();
    g.strokeStyle = '#6a5a8a';
    g.lineWidth = 1.1;
    g.stroke();
    bxInk(g, '#3e3456', () => g.ellipse(0, -3.4, 6.6, 5.6, 0, 0, TAU), 1);
    g.fillStyle = '#e8c060';
    g.beginPath();
    g.moveTo(-3, -3);
    g.lineTo(-3.4, -6.4);
    g.lineTo(-1.4, -4.8);
    g.lineTo(0, -7.6);
    g.lineTo(1.4, -4.8);
    g.lineTo(3.4, -6.4);
    g.lineTo(3, -3);
    g.closePath();
    g.fill();
    bxInk(g, '#2a2236', () => g.ellipse(0, 3.4, 4.4, 3.4, 0, 0, TAU), 1);
    bxOval(g, -1.5, 3, 0.9, 0.9, '#ff3a5a');
    bxOval(g, 1.5, 3, 0.9, 0.9, '#ff3a5a');
  } else if (kind === 'seal' || kind === 'sealGold' || kind === 'nest' || kind === 'nestGold' || kind === 'nestPerson') {
    // v0.21 봉인 상자(부적 띠를 두른 작은 상자, 전설은 금빛). nest = 부엉이 둥지(나뭇가지 그릇) 위의 상자, nestPerson = 둥지 위의 주민
    const gold = kind === 'sealGold' || kind === 'nestGold';
    const nest = kind === 'nest' || kind === 'nestGold' || kind === 'nestPerson';
    const oy = nest ? -2.6 : 0;
    if (nest) {
      bxInk(g, '#7a5a36', () => { g.moveTo(-10, 2); g.quadraticCurveTo(0, 12, 10, 2); g.quadraticCurveTo(0, 6.4, -10, 2); g.closePath(); }, 1);
      g.strokeStyle = '#c8a070';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(-9, 3.2); g.lineTo(-3, 7.4);
      g.moveTo(9, 3.2); g.lineTo(3, 7.4);
      g.moveTo(-6, 6); g.lineTo(6, 5.6);
      g.stroke();
    }
    if (kind === 'nestPerson') {
      // 둥지에 웅크린 주민(노란 외투, 둥근 머리, 흔드는 팔)
      bxInk(g, '#e2b25a', () => { g.moveTo(-5, 3); g.quadraticCurveTo(-5, -4, 0, -4.4); g.quadraticCurveTo(5, -4, 5, 3); g.closePath(); }, 1);
      bxInk(g, '#f6cba3', () => g.arc(0, -7.4, 3.6, 0, TAU), 1);
      g.strokeStyle = BX_INK;
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(3.6, -2.6);
      g.lineTo(7.6, -8.4);
      g.stroke();
      g.strokeStyle = '#e2b25a';
      g.lineWidth = 1.2;
      g.stroke();
      BX_ICON[kind] = canvas;
      return canvas;
    }
    bxInk(g, gold ? '#e8b830' : '#8a6a4a', () => g.roundRect(-6.4, -6 + oy, 12.8, 10, 1.6), 1.1);
    bxInk(g, gold ? '#ffe27a' : '#a8845a', () => g.roundRect(-7.2, -8.4 + oy, 14.4, 3.4, 1.2), 1);
    // 부적 띠(엇갈린 두 장)
    g.fillStyle = gold ? '#fff4c0' : '#f2dc8a';
    g.save();
    g.translate(0, -2 + oy);
    g.rotate(0.5);
    g.fillRect(-1.3, -7.4, 2.6, 14.8);
    g.rotate(-1);
    g.fillRect(-1.3, -7.4, 2.6, 14.8);
    g.restore();
    bxOval(g, 0, -2 + oy, 2, 2, gold ? '#ff4a6a' : '#d8483a');
  }
  BX_ICON[kind] = canvas;
  return canvas;
}
// 월드 → 화면(할당 없이). 화면 안이면 false. 밖이면 out에 가장자리 자리·각을 채운다(renderer.drawIndicators와 같은 규칙).
const BX_EDGE_MARGIN = 30;
const BX_EDGE_TOP = 70;
export function bxEdgeSpot(camera, w, h, wx, wy, out) {
  const sx = (wx - camera.x + camera.offsetX) * camera.zoom + w / 2;
  const sy = (wy - camera.y + camera.offsetY) * camera.zoom + h / 2;
  if (sx > BX_EDGE_MARGIN && sx < w - BX_EDGE_MARGIN && sy > BX_EDGE_TOP && sy < h - BX_EDGE_MARGIN) return false;
  const cx = w / 2;
  const cy = (h + BX_EDGE_TOP) / 2;
  const dx = sx - cx;
  const dy = sy - cy;
  const scale = Math.min((w / 2 - BX_EDGE_MARGIN) / Math.abs(dx || 1e-6), ((h - BX_EDGE_TOP) / 2 - BX_EDGE_MARGIN) / Math.abs(dy || 1e-6));
  out.x = cx + dx * scale;
  // 위쪽 가운데는 DOM 팁 줄이 덮으므로 아래로 내린다
  out.y = Math.abs(out.x - cx) < 150 ? Math.max(cy + dy * scale, 148) : cy + dy * scale;
  out.angle = Math.atan2(dy, dx);
  out.d2 = dx * dx + dy * dy;
  return true;
}
// 배지 표시: 둥근 판 + 색 테 + 아이콘 + 대상 쪽 꼬리. subtle이면 작고 옅게(등롱).
export function bxEdgeBadge(ctx, x, y, angle, kind, ring, pulse, subtle, clockNow) {
  const pop = pulse ? 1 + 0.12 * Math.sin(clockNow * 9) : 1;
  const s = (subtle ? 0.74 : 1) * pop;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.globalAlpha = subtle ? 0.62 : 1;
  if (!subtle) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.45 + (pulse ? 0.2 * Math.sin(clockNow * 9) : 0);
    ctx.drawImage(glowSprite(ring, 32), -22, -22, 44, 44);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.rotate(angle);
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.moveTo(21, 0);
  ctx.lineTo(13, -6);
  ctx.lineTo(13, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(20,14,30,0.9)';
  ctx.strokeStyle = ring;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.drawImage(bxIconCanvas(kind), -12, -12, 24, 24);
  ctx.restore();
  ctx.globalAlpha = 1;
}

// ── 이름판 "새벽 등대" (작은 나무 간판, 금빛 테) ──
const BX_FONT = 'Afterlight, "Noto Sans KR", system-ui, sans-serif';
let bxPlateCache = null;
let bxFontOk = false;
function bxFontReady() {
  if (bxFontOk) return true;
  try {
    bxFontOk = !document.fonts || document.fonts.check(`800 12px ${BX_FONT}`, '등');
  } catch {
    bxFontOk = true;
  }
  return bxFontOk;
}
function bxPlateSprite() {
  if (bxPlateCache) return bxPlateCache;
  const { canvas, g } = bxCanvas(76, 26, 3);
  g.translate(38, 24);
  g.lineJoin = 'round';
  // 기둥 둘
  for (const x of [-25, 25]) {
    g.strokeStyle = BX_INK;
    g.lineWidth = 3.6;
    g.beginPath();
    g.moveTo(x, -4);
    g.lineTo(x, 0);
    g.stroke();
    g.strokeStyle = '#4a3020';
    g.lineWidth = 2;
    g.stroke();
  }
  const board = g.createLinearGradient(0, -21, 0, -4);
  board.addColorStop(0, '#5a3e28');
  board.addColorStop(1, '#2e1e14');
  bxInk(g, board, () => g.roundRect(-33, -21, 66, 17, 5), 1.4);
  g.strokeStyle = '#d8b060';
  g.lineWidth = 1;
  g.beginPath();
  g.roundRect(-31, -19, 62, 13, 4);
  g.stroke();
  bxOval(g, -27.2, -12.5, 1.5, 1.5, '#ffd27a');
  bxOval(g, 27.2, -12.5, 1.5, 1.5, '#ffd27a');
  g.font = `800 11.5px ${BX_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff0c8';
  g.fillText('새벽 등대', 0, -12.2);
  bxPlateCache = canvas;
  return canvas;
}

// 사건 연출 풀(고정 슬롯 재사용)
function bxPool(n) {
  const list = [];
  for (let i = 0; i < n; i++) list.push({ on: false, t: 0, dur: 1, x: 0, y: 0, r: 0, a: 0, k: 0, kind: '' });
  return list;
}
function bxTake(pool) {
  let pick = pool[0];
  for (const item of pool) {
    if (!item.on) return item;
    if (item.t / item.dur > pick.t / pick.dur) pick = item;
  }
  return pick;
}

// 우두머리(1.6배) 그림 묶음: 늘려 그리지 않고 같은 그리기 함수로 1.6배 해상도에 따로 굽는다(새 적·옛 적 모두).
// 등장 사건(eliteSpawn) 때 그 종류만 미리 굽기 대기열에 넣는다(판마다 두어 번이라 처음부터 굽지 않는다).
function bxBigSheet(kind, look) {
  const hit = look.big[kind];
  if (hit !== undefined) return hit;
  const k = BX_ELITE;
  const base = look.sheets[kind];
  let sheet = null;
  if (base) {
    sheet = bxSheet(Math.ceil(base.w * k), Math.ceil(base.h * k), base.foot * k, base.poses, (g, pose, f) => { g.scale(k, k); base.draw(g, pose, f); });
  } else {
    const spec = spriteSpec(kind);
    if (spec) {
      const poses = kind === 'biter' ? 3 : kind === 'lump' ? 2 : 1;
      sheet = bxSheet(Math.ceil(spec.w * k), Math.ceil(spec.h * k), spec.foot * k, poses, (g, pose, f) => {
        g.scale(spec.art * k, spec.art * k);
        spec.draw(g, f, { variant: pose, skin: (look.oldSkin && look.oldSkin[kind]) || null, moving: false, lit: 0, named: null, pose: null, white: false });
      });
    }
  }
  look.big[kind] = sheet;
  return sheet;
}

// 중간 보스 중 왕밤송이인가. v0.21 왕거미(queenSpider)도 enemy.midboss라서 kind로 가른다(왕거미 그림·연출은 nightBeasts).
function bxIsKing(e) {
  return e.kind === 'kingBurr' || (Boolean(e.midboss) && e.kind !== 'queenSpider');
}
// v0.21 적 탄 중 거미줄 덩이(밤거미·왕거미가 뱉은 것)인가: 가시로 그리지 않는다(nightBeasts가 은빛 덩이로 그린다)
export function bxWebShot(s) {
  return s.from === 'spider' || s.from === 'queenSpider' || s.from === 'web' || s.web === true;
}

// 처치 연출 대상(이 모듈이 그리는 종류)
const BX_KINDS = { gnawer: true, burr: true, apple: true, worm: true, owl: true, kingBurr: true };
// 머리 높이(발에서 위로, 배율 1): 왕관·체력 막대 자리
const BX_HEAD = { moth: 33, biter: 22, lump: 43, gnawer: 24, burr: 33, apple: 31, worm: 12, owl: 20, kingBurr: 92 };

// carried(v, x, y, swing, clock): v0.21 부엉이가 나르는 것이 봉인 상자면 그 그림을 대신 그리고 true(sealFx). 없으면 주민 그림.
export function createBestiaryFx({ ctx, camera, particles, sprites, carried = null }) {
  const killCauses = new Set();
  let clock = 0;
  let busy = 0;
  let lastState = null;
  // 이번 프레임에 그린 새 적·우두머리 기록(조명 위 레이어에서 눈·빛·예고·왕관에 다시 쓴다)
  const recs = [];
  let recN = 0;
  // 적마다 시각 상태(부엉이 고도, 왕밤송이 굴림 각, 우두머리 체력 막대 지연, 빛갉이 빛 주머니)
  const vis = new WeakMap();
  const flashes = bxPool(12); // 처치·사건 빛(조명 구멍)
  const owlTargets = new Map(); // 부엉이 id → 목표 id(owlMark 사건)
  // 등대 불빛 표시: 보여 주는 값(부드럽게), 피해 지연 막대, 맞은 시각, 꺼진 시각
  const beacon = { ready: false, shown: 30, lag: 30, lagHold: 0, hitT: 9, hitX: 0, hitY: 0, outAt: -1, lowAt: -9, repairT: 9 };
  const gnawAngles = new Float32Array(16); // 지금 갉는 빛갉이의 등대 기준 각
  let gnawN = 0;
  let towerShakeT = 9;
  let ringWarnUntil = -1; // 물결 「나방 포위」 예고 고리
  let ringR = 330; // 포위 고리 반지름(waveStart.r)
  let gnawAlertUntil = -1; // 빛갉이 무리가 막 나왔다: 가장자리 배지 맥동
  let streamUntil = -1; // 물결 「나방 떼 돌진」: 예고·진행 동안 바람 줄기와 가장자리 표시
  let streamDirX = 1;
  let streamDirY = 0;
  let ringFlashT = 9;
  let ringCx = 0;
  let ringCy = 0;
  let killsThisFrame = 0;
  const spot = { x: 0, y: 0, angle: 0, d2: 0 };

  // 밤별 생김새(과수원·나루)와 깊은 밤. 판 시작(prewarm)과 프레임마다(update) state에서 고른다.
  let look = BX_NIGHT_LOOK.orchard;
  let deepNow = false;
  function pickLook(state) {
    look = (state && state.night && BX_NIGHT_LOOK[state.night.id]) || BX_NIGHT_LOOK.orchard;
    deepNow = isDeep(state);
  }
  function isDeep(state) {
    return Boolean(state && state.difficulty === 'deep');
  }

  function reset() {
    recN = 0;
    for (const item of flashes) item.on = false;
    owlTargets.clear();
    beacon.ready = false;
    beacon.outAt = -1;
    beacon.hitT = 9;
    beacon.repairT = 9;
    gnawN = 0;
    towerShakeT = 9;
    ringWarnUntil = -1;
    ringFlashT = 9;
    ringR = 330;
    gnawAlertUntil = -1;
    streamUntil = -1;
    bxEdgeBudget.used = 0;
  }

  // 판 시작 미리 굽기: 새 적 전부(프레임·자세), 왕밤송이, 가시·왕관·눈·이름판, 쓰는 빛 색
  function prewarm(state) {
    pickLook(state);
    const L = look;
    const deep = isDeep(state);
    for (const kind of ['gnawer', 'burr', 'apple', 'worm', 'owl']) {
      const sheet = L.sheets[kind];
      for (let pose = 0; pose < sheet.poses; pose++) {
        for (let f = 0; f < BX_FRAMES; f++) sprites.prewarm(() => { bxFrame(sheet, pose, f, false); });
      }
    }
    sprites.prewarm(() => {
      bxFrame(L.king, 0, 0, false);
      bxFrame(L.king, 1, 0, false);
      bxSpineSprite();
      bxCrownSprite();
      for (const key in L.eye) bxEyeSprite(L.eye[key], false, deep);
      bxIconCanvas(L.owlIcon);
      if (bxFontReady()) bxPlateSprite();
      for (const color of ['#ffc860', '#fff4d0', '#ff7a3a', '#ff5a3a', '#ffd23f', '#ffc94a', '#ff6a4a', '#c9a2ff', '#b8e05a', '#ffe08a', '#9fd8ff', L.kingGlow]) glowSprite(color);
      if (deep) glowSprite('#ff2a3a', 128);
      glowSprite('#ff6a4a', 32);
      glowSprite('#ffd23f', 32);
      glowSprite('#c9a2ff', 32);
    });
  }

  // ── 사건 → 연출 ──
  function handle(event, state) {
    const p = particles;
    const q = 1 - busy * 0.45;
    const n = count => Math.max(1, Math.round(count * q));
    switch (event.type) {
      case 'enemyKilled':
        if (!BX_KINDS[event.kind]) return false;
        killPuff(event, state);
        return true;
      case 'burrCharge': {
        // 숨 들이쉬기: 둘레 먼지가 밤송이 쪽으로 빨려 든다
        const x = event.x;
        const y = event.y - 16;
        for (let i = 0; i < n(7); i++) {
          const a = (i / 7) * TAU + Math.random() * 0.5;
          p.spawn({ kind: 'dot', x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 22, vx: -Math.cos(a) * 70, vy: -Math.sin(a) * 52, size: 1.6, endSize: 0.4, life: 0.45, color: '#ffcf8a', drag: 0.5 });
        }
        return true;
      }
      case 'burrFire': {
        const x = event.x;
        const y = event.y - 16;
        p.spawn({ kind: 'ring', x, y, size: 8, endSize: 30, life: 0.25, color: '#ffb04a', width: 3 });
        p.burst(x, y, n(6), { kind: 'smoke', color: 'rgba(70,60,30,0.45)', speed: 60, life: 0.5, size: 5, endSize: 11, additive: false, gravity: -20 });
        p.spawn({ kind: 'glow', x, y, size: 22, life: 0.12, color: '#ffc860' });
        flash(x, y, 70, 0.14, '#ff9a4a');
        return true;
      }
      case 'appleSplit': {
        // 사과가 터지며 애벌레가 튀어나온다: 과육 조각 + 즙 방울 + 작은 고리
        const x = event.x;
        const y = event.y - 12;
        p.burst(x, y, n(8), { kind: 'shard', color: '#a8303e', speed: 170, life: 0.6, size: 2.8, gravity: 380, spin: 10, additive: false });
        p.burst(x, y, n(5), { kind: 'shard', color: '#f2dcc0', speed: 130, life: 0.5, size: 2.2, gravity: 380, spin: 8, additive: false });
        p.burst(x, y, n(7), { kind: 'dot', color: '#b8e05a', speed: 120, life: 0.5, size: 1.6, gravity: 300, additive: false });
        p.spawn({ kind: 'ring', x, y: y + 8, size: 6, endSize: 26, life: 0.3, color: '#d8ff8a', width: 2.5 });
        return true;
      }
      case 'owlMark': {
        owlTargets.set(event.id, event.targetId);
        // 휙: 깃털 두어 개가 떨어진다
        p.burst(event.x, event.y - 40, n(3), { kind: 'shard', color: look.puff.feather, speed: 50, life: 1.2, size: 2.6, gravity: 40, spin: 4, drag: 2.5, additive: false });
        return true;
      }
      case 'owlGrab': {
        const v = vis.get(findEnemy(state, event.id));
        if (v) v.alt = 10; // 내리꽂았다가 날아오른다
        p.burst(event.x, event.y - 18, n(8), { kind: 'shard', color: look.puff.feather, speed: 120, life: 1, size: 2.8, gravity: 60, spin: 6, drag: 2.2, additive: false });
        p.burst(event.x, event.y - 18, n(4), { kind: 'shard', color: look.puff.featherLight, speed: 100, life: 1, size: 2.2, gravity: 60, spin: 6, drag: 2.2, additive: false });
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 6, endSize: 34, life: 0.35, color: '#c9a2ff', width: 3 });
        p.burst(event.x, event.y - 4, n(5), { kind: 'smoke', color: 'rgba(60,56,70,0.45)', speed: 60, life: 0.5, size: 5, endSize: 12, additive: false });
        return true;
      }
      case 'owlEscape':
        p.burst(event.x, event.y - 40, n(6), { kind: 'shard', color: look.puff.feather, speed: 80, life: 1.2, size: 2.6, gravity: 40, spin: 4, drag: 2.5, additive: false });
        return true;
      case 'owlDrop': {
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 4, endSize: 28, life: 0.35, color: '#ffe08a', width: 2.5 });
        p.burst(event.x, event.y - 8, n(5), { kind: 'smoke', color: 'rgba(70,60,62,0.4)', speed: 60, life: 0.45, size: 5, endSize: 11, additive: false });
        return true;
      }
      case 'gnawerGroup': {
        // 빛갉이 무리 등장(맵 가장자리): 흙먼지 + 가장자리 배지를 잠시 크게 맥동(첫 무리는 더 오래)
        gnawAlertUntil = clock + (event.first ? 6 : 3.5);
        p.burst(event.x, event.y - 6, n(8), { kind: 'smoke', color: 'rgba(60,64,80,0.45)', speed: 80, life: 0.7, size: 7, endSize: 15, additive: false, gravity: -20 });
        return true;
      }
      case 'slam':
        // 재덩이 대장의 내려찍기: 금빛 충격 고리를 하나 더(기본 충격은 renderer의 hazardImpact)
        if (event.elite) {
          p.spawn({ kind: 'ring', x: event.x, y: event.y, size: (event.r || 80) * 0.5, endSize: (event.r || 80) * 1.3, life: 0.45, color: '#ffd23f', width: 6 });
          p.burst(event.x, event.y - 10, n(12), { kind: 'spark', color: '#ffd23f', speed: 260, life: 0.45, size: 2.4 });
          addTrauma(camera, 0.2);
        }
        return false;
      case 'gnawStart': {
        // 등대에 달라붙는 순간: 붉은 불티 + 등대 고리 위 짧은 붉은 고리
        const lh = state.lighthouse;
        const a = Math.atan2(event.y - lh.y, event.x - lh.x);
        const bx = lh.x + Math.cos(a) * BX_RING_R;
        const by = lh.y + Math.sin(a) * BX_RING_R;
        p.burst(bx, by - 6, n(6), { kind: 'spark', color: '#ff9a5a', speed: 150, life: 0.3, size: 2 });
        p.spawn({ kind: 'ring', x: bx, y: by, size: 4, endSize: 22, life: 0.3, color: '#ff6a4a', width: 2.5 });
        return true;
      }
      case 'eliteSpawn': {
        // 우두머리 등장(화면 밖): 그 종류 큰 그림을 미리 굽기 대기열에 넣는다
        const big = bxBigSheet(event.kind, look);
        if (big) for (let pose = 0; pose < big.poses; pose++) for (let f = 0; f < BX_FRAMES; f++) sprites.prewarm(() => { bxFrame(big, pose, f, false); });
        // 우두머리 등장: 금빛 고리 두 겹 + 섬광 + 금 불티
        const r = 30;
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 10, endSize: r * 3, life: 0.6, color: '#ffd23f', width: 5 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 6, endSize: r * 2, life: 0.45, color: '#fff0a8', width: 2, delay: 0.1 });
        p.burst(event.x, event.y - 30, n(18), { kind: 'spark', color: '#ffd23f', speed: 260, life: 0.5, size: 2.4 });
        p.burst(event.x, event.y - 20, n(8), { kind: 'glow', color: '#ffe08a', speed: 80, life: 0.9, size: 4, gravity: -90 });
        flash(event.x, event.y - 20, 120, 0.4, '#ffd27a');
        addTrauma(camera, 0.22);
        return true;
      }
      case 'eliteKilled': {
        // 우두머리 쓰러짐: 왕관이 튀어 올라 금 조각으로 부서진다
        const x = event.x;
        const y = event.y - 40;
        p.burst(x, y, n(30), { kind: 'spark', color: '#ffd23f', speed: 380, life: 0.6, size: 2.8 });
        p.burst(x, y, n(12), { kind: 'shard', color: '#ffd23f', speed: 220, life: 0.9, size: 3, gravity: 380, spin: 10, additive: false });
        p.burst(x, y, n(10), { kind: 'glow', color: '#fff0a8', speed: 160, life: 1, size: 5, gravity: -40, drag: 2 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 14, endSize: 120, life: 0.55, color: '#ffd23f', width: 6 });
        p.spawn({ kind: 'image', image: bxCrownSprite(), x, y: y - 10, vx: 0, vy: -120, gravity: 300, size: 9, endSize: 6, life: 0.6, additive: false });
        flash(event.x, event.y - 20, 180, 0.4, '#ffd27a');
        addTrauma(camera, 0.4);
        addFlash(camera, 0.2, '#fff0c0');
        return true;
      }
      case 'midbossWarning': {
        // 땅울림 + 하늘에서 밤송이 껍질 부스러기가 떨어진다
        addTrauma(camera, 0.25);
        for (let i = 0; i < n(12); i++) {
          p.spawn({ kind: 'shard', x: camera.x + (Math.random() - 0.5) * camera.viewW, y: camera.y - camera.viewH * 0.45 + Math.random() * 60, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 60, gravity: 160, drag: 0.6, size: 2.4 + Math.random() * 1.6, life: 2 + Math.random(), color: Math.random() < 0.5 ? look.puff.kingHusk : look.puff.kingHuskDark, spin: 6, additive: false, delay: Math.random() * 0.8 });
        }
        return true;
      }
      case 'midbossSpawn': {
        // 하늘에서 떨어진다(내려앉기 1.2초): 떨어질 자리에 붉은 고리가 조여 들고, 땅에 닿을 때 쿵(update에서)
        const x = event.x;
        const y = event.y;
        for (let i = 0; i < 3; i++) p.spawn({ kind: 'ring', x, y, size: 90, endSize: 30, life: 0.5, color: '#ff7a4a', width: 3, delay: i * 0.3 });
        addTrauma(camera, 0.15);
        return true;
      }
      case 'midbossCharge':
        p.burst(event.x, event.y - 4, n(10), { kind: 'smoke', color: 'rgba(70,60,40,0.5)', speed: 120, life: 0.6, size: 9, endSize: 20, additive: false });
        return true;
      case 'midbossNovaCharge':
      case 'midbossSpiralCharge': {
        // 숨 들이쉬기(큰 밤송이): 둘레 먼지와 불티가 몸으로 빨려 든다
        const x = event.x;
        const y = event.y - 40;
        for (let i = 0; i < n(12); i++) {
          const a = (i / 12) * TAU + Math.random() * 0.3;
          p.spawn({ kind: i % 2 ? 'dot' : 'spark', x: x + Math.cos(a) * 80, y: y + Math.sin(a) * 60, vx: -Math.cos(a) * 150, vy: -Math.sin(a) * 112, size: 2, endSize: 0.6, life: 0.5, color: event.type === 'midbossSpiralCharge' ? '#ff8a4a' : '#ffcf8a', drag: 0.3 });
        }
        return true;
      }
      case 'midbossRoll':
        p.burst(event.x - (event.dirX || 0) * 30, event.y - 4 - (event.dirY || 0) * 20, n(14), { kind: 'smoke', color: 'rgba(70,60,40,0.5)', speed: 160, life: 0.7, size: 10, endSize: 22, additive: false });
        addTrauma(camera, 0.2);
        return true;
      case 'midbossSpiral':
        return true;
      case 'midbossLeave':
        p.burst(event.x, event.y - 30, n(16), { kind: 'smoke', color: 'rgba(70,60,40,0.5)', speed: 140, life: 0.9, size: 12, endSize: 26, additive: false, gravity: -30 });
        return true;
      case 'eliteSummon': {
        // 큰 나방이 작은 나방을 부른다: 금빛 테 + 재 가루 회오리
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 20, size: 12, endSize: 60, life: 0.45, color: '#ffd23f', width: 3 });
        p.burst(event.x, event.y - 20, n(10), { kind: 'shard', color: '#8a8086', speed: 140, life: 0.8, size: 2.2, gravity: 40, spin: 9, drag: 2, additive: false });
        return true;
      }
      case 'owlMiss':
        p.burst(event.x, event.y - 40, n(4), { kind: 'shard', color: look.puff.feather, speed: 70, life: 1.1, size: 2.4, gravity: 40, spin: 4, drag: 2.5, additive: false });
        return true;
      case 'spineHit':
        p.burst(event.x, event.y - BX_SPINE_LIFT, n(6), { kind: 'spark', color: '#ffb04a', speed: 160, life: 0.25, size: 2 });
        return false;
      case 'midbossNova': {
        const x = event.x;
        const y = event.y - 36;
        p.spawn({ kind: 'ring', x, y, size: 30, endSize: 110, life: 0.35, color: '#ffb04a', width: 6 });
        p.burst(x, y, n(16), { kind: 'spark', color: '#ffc860', speed: 320, life: 0.35, size: 2.4 });
        flash(x, y, 160, 0.2, '#ff9a4a');
        addTrauma(camera, 0.22);
        return true;
      }
      case 'midbossPhase2': {
        const mb = event.x !== undefined ? event : state.midboss || findKing(state);
        const x = mb ? mb.x : camera.x;
        const y = mb ? mb.y - 40 : camera.y;
        addTrauma(camera, 0.55);
        addFlash(camera, 0.3, '#ff7a3a');
        p.burst(x, y, n(40), { kind: 'spark', color: '#ff7a3a', speed: 360, life: 0.6, size: 2.8 });
        p.burst(x, y, n(14), { kind: 'shard', color: look.puff.kingHusk, speed: 260, life: 0.8, size: 3.2, gravity: 360, spin: 9, additive: false });
        for (let i = 0; i < 3; i++) p.spawn({ kind: 'ring', x, y, size: 30, endSize: 200, life: 0.7, color: '#ff5a2a', width: 6, delay: i * 0.12 });
        return true;
      }
      case 'midbossKilled': {
        const x = event.x;
        const y = event.y - 36;
        addTrauma(camera, 0.9);
        addFlash(camera, 0.6, '#fff0c0');
        p.burst(x, y, n(70), { kind: 'spark', color: '#ffd27a', speed: 520, life: 0.9, size: 3.2 });
        p.burst(x, y, n(34), { kind: 'shard', color: look.puff.kingHusk, speed: 380, life: 1.4, size: 3.8, gravity: 300, spin: 9, drag: 1.2, additive: false });
        p.burst(x, y, n(12), { kind: 'shard', color: '#8e4a22', speed: 300, life: 1.2, size: 4, gravity: 360, spin: 8, additive: false });
        p.burst(x, y, n(10), { kind: 'smoke', color: 'rgba(70,60,50,0.5)', speed: 160, life: 1.2, size: 16, endSize: 34, additive: false, gravity: -20 });
        p.burst(x, y - 20, n(20), { kind: 'glow', color: '#ffe08a', speed: 260, life: 1.6, size: 5, drag: 2.2, gravity: 20 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 30, endSize: 300, life: 0.8, color: '#ffd23f', width: 8 });
        flash(x, y, 320, 0.7, '#fff0c0');
        return true;
      }
      case 'waveWarning':
        if (event.kind === 'ring') {
          ringWarnUntil = clock + 5.2;
          if (event.r) ringR = event.r;
        }
        if (event.kind === 'stream' && event.dirX !== undefined) {
          streamDirX = event.dirX;
          streamDirY = event.dirY;
          streamUntil = clock + 5.2;
        }
        return false;
      case 'waveStart':
        if (event.kind === 'ring' && lastState) {
          ringWarnUntil = -1;
          ringFlashT = 0;
          ringCx = event.x ?? lastState.player.x;
          ringCy = event.y ?? lastState.player.y;
          if (event.r) ringR = event.r;
        }
        if (event.kind === 'stream') {
          if (event.dirX !== undefined) {
            streamDirX = event.dirX;
            streamDirY = event.dirY;
          }
          streamUntil = clock + Math.min(4, event.dur || 3);
        }
        return false;
      case 'lighthouseHit': {
        beacon.hitT = 0;
        beacon.lagHold = 0.4;
        towerShakeT = 0;
        const lh = state.lighthouse;
        // 갉힌 자리(가장 가까운 빛갉이 쪽)에서 불빛 조각이 튄다
        const a = gnawN ? gnawAngles[(Math.random() * gnawN) | 0] : Math.PI / 2;
        const bx = lh.x + Math.cos(a) * BX_RING_R;
        const by = lh.y + Math.sin(a) * BX_RING_R;
        beacon.hitX = bx;
        beacon.hitY = by;
        p.burst(bx, by - 4, n(6), { kind: 'spark', color: '#ffd27a', speed: 170, life: 0.3, size: 2 });
        p.burst(bx, by - 4, n(3), { kind: 'shard', color: '#c8c0b0', speed: 120, life: 0.5, size: 2, gravity: 360, spin: 8, additive: false });
        return true;
      }
      case 'lighthouseLow': {
        const lh = state.lighthouse;
        beacon.lowAt = clock;
        for (let i = 0; i < 2; i++) p.spawn({ kind: 'ring', x: lh.x, y: lh.y, size: 30, endSize: 150, life: 0.7, color: '#ff5a4a', width: 5, delay: i * 0.2 });
        addTrauma(camera, 0.15);
        return true;
      }
      case 'lighthouseOut': {
        const lh = state.lighthouse;
        beacon.outAt = clock;
        // 불빛 고리가 조각나 흩어지고 등실에서 연기가 오른다
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * TAU;
          p.spawn({ kind: 'shard', x: lh.x + Math.cos(a) * BX_RING_R, y: lh.y + Math.sin(a) * BX_RING_R, vx: Math.cos(a) * 60, vy: Math.sin(a) * 40 - 60, gravity: 260, size: 2.4, life: 0.9, color: '#ffd27a', spin: 8, additive: true });
        }
        p.burst(lh.x, lh.y - 116, 12, { kind: 'smoke', color: 'rgba(60,56,60,0.55)', speed: 50, life: 1.6, size: 10, endSize: 26, additive: false, gravity: -50 });
        return true;
      }
      case 'lighthouseRepair': {
        const lh = state.lighthouse;
        beacon.repairT = 0;
        // 금빛 불티가 등대를 타고 오르고, 고리 끝에서 반짝인다
        const m = clamp(Math.round(4 + (event.amount || 1) * 1.5), 4, 16);
        for (let i = 0; i < n(m); i++) {
          const a = Math.random() * TAU;
          p.spawn({ kind: 'glow', x: lh.x + Math.cos(a) * 22, y: lh.y - 6 + Math.sin(a) * 6, vx: -Math.cos(a) * 8, vy: -70 - Math.random() * 90, size: 3 + Math.random() * 2, life: 0.9 + Math.random() * 0.4, color: Math.random() < 0.5 ? '#ffe08a' : '#fff4d0', drag: 0.8, delay: Math.random() * 0.25 });
        }
        p.spawn({ kind: 'ring', x: lh.x, y: lh.y, size: BX_RING_R - 8, endSize: BX_RING_R + 10, life: 0.45, color: '#ffe08a', width: 3 });
        return true;
      }
      default:
        return false;
    }
  }

  function findEnemy(state, id) {
    if (!state || id === undefined) return null;
    for (const e of state.enemies) if (e.id === id) return e;
    return null;
  }
  function findKing(state) {
    for (const e of state.enemies) if (bxIsKing(e)) return e;
    return null;
  }

  function flash(x, y, r, dur, color) {
    const f = bxTake(flashes);
    f.on = true;
    f.t = 0;
    f.dur = dur;
    f.x = x;
    f.y = y;
    f.r = r;
    f.kind = color;
  }

  // 처치 연출: 종류마다 다른 조각(빛갉이=훔친 빛이 등대로 돌아간다, 밤송이=가시 껍질, 사과=과육, 애벌레=작은 분홍, 부엉이=깃털)
  function killPuff(event, state) {
    const p = particles;
    const x = event.x;
    const y = event.y;
    if (event.cause === 'dissolve') {
      p.burst(x, y - 12, 4, { kind: 'shard', color: '#7a7076', speed: 50, life: 1.1, size: 2, gravity: 30, spin: 5, drag: 1.5, additive: false });
      return;
    }
    // 한 프레임에 여럿(폭발·장판) 쓰러지면 앞의 몇 마리만 온전히
    const many = ++killsThisFrame > 8;
    const q = (busy > 0.5 ? 0.55 : 1) * (many ? 0.4 : 1);
    const n = count => Math.max(1, Math.round(count * q));
    switch (event.kind) {
      case 'gnawer': {
        const lh = state && state.lighthouse;
        p.burst(x, y - 10, n(7), { kind: 'shard', color: look.puff.gnawer, speed: 170, life: 0.7, size: 2.8, gravity: 340, spin: 9, additive: false });
        p.burst(x, y - 14, n(6), { kind: 'spark', color: '#ffd27a', speed: 200, life: 0.35, size: 2.2 });
        // 훔친 빛이 등대 쪽으로 날아간다
        if (lh) {
          const dx = lh.x - x;
          const dy = lh.y - 100 - y;
          const d = Math.hypot(dx, dy) || 1;
          const sp = Math.min(520, d * 1.6);
          for (let i = 0; i < n(6); i++) {
            p.spawn({ kind: 'glow', x: x + (Math.random() - 0.5) * 10, y: y - 14 + (Math.random() - 0.5) * 8, vx: (dx / d) * sp * (0.7 + Math.random() * 0.5) + (Math.random() - 0.5) * 60, vy: (dy / d) * sp * (0.7 + Math.random() * 0.5) + (Math.random() - 0.5) * 60, size: 3.4, endSize: 1.2, life: 0.7, color: '#ffe08a', drag: 0.9, delay: i * 0.03 });
          }
        }
        if (!many) {
          p.spawn({ kind: 'glow', x, y: y - 14, size: 26, life: 0.22, color: '#ffc860' });
          flash(x, y - 10, 60, 0.18, '#ffcf7a');
        }
        break;
      }
      case 'burr': {
        p.burst(x, y - 16, n(10), { kind: 'shard', color: look.puff.husk, speed: 220, life: 0.7, size: 2.8, gravity: 360, spin: 10, additive: false });
        p.burst(x, y - 16, n(4), { kind: 'shard', color: look.puff.nut, speed: 150, life: 0.7, size: 3.2, gravity: 400, spin: 8, additive: false });
        p.burst(x, y - 16, n(8), { kind: 'spark', color: '#ffcf7a', speed: 220, life: 0.3, size: 2 });
        p.burst(x, y - 12, n(3), { kind: 'smoke', color: 'rgba(70,64,36,0.45)', speed: 50, life: 0.6, size: 7, endSize: 14, additive: false, gravity: -20 });
        if (!many) flash(x, y - 14, 60, 0.16, '#ffcf7a');
        break;
      }
      case 'apple': {
        p.burst(x, y - 12, n(8), { kind: 'shard', color: look.puff.fruit, speed: 160, life: 0.6, size: 2.8, gravity: 380, spin: 10, additive: false });
        p.burst(x, y - 12, n(5), { kind: 'spark', color: look.puff.juice, speed: 150, life: 0.3, size: 1.8 });
        if (!many) flash(x, y - 10, 50, 0.14, look.puff.juice);
        break;
      }
      case 'worm':
        p.burst(x, y - 4, n(5), { kind: 'dot', color: look.puff.worm, speed: 90, life: 0.4, size: 1.5, gravity: 260, additive: false });
        p.burst(x, y - 4, n(3), { kind: 'spark', color: look.puff.wormSpark, speed: 130, life: 0.22, size: 1.6 });
        break;
      case 'owl': {
        const v = vis.get(findEnemy(state, event.id));
        const yy = y - (v ? v.alt : 40);
        p.burst(x, yy, n(12), { kind: 'shard', color: look.puff.feather, speed: 160, life: 1.4, size: 3, gravity: 50, spin: 5, drag: 2.4, additive: false });
        p.burst(x, yy, n(6), { kind: 'shard', color: look.puff.featherLight, speed: 140, life: 1.3, size: 2.4, gravity: 50, spin: 5, drag: 2.4, additive: false });
        p.burst(x, yy, n(8), { kind: 'spark', color: look.puff.owlSpark, speed: 220, life: 0.35, size: 2.2 });
        if (!many) flash(x, yy, 70, 0.18, '#ffd27a');
        break;
      }
      case 'kingBurr':
        // 큰 연출은 midbossKilled가 맡는다(이 사건만 오면 작게)
        p.burst(x, y - 36, n(30), { kind: 'shard', color: look.puff.kingHusk, speed: 320, life: 1, size: 3.4, gravity: 320, spin: 9, additive: false });
        break;
      default:
        break;
    }
    if (event.elite && event.kind !== 'kingBurr') {
      p.burst(x, y - 20, n(12), { kind: 'spark', color: '#ffd23f', speed: 260, life: 0.5, size: 2.4 });
    }
  }

  function onKill(event) {}

  // ── 갱신 ──
  function update(dt, state, busyNow = 0) {
    clock += dt;
    busy = busyNow;
    recN = 0;
    killsThisFrame = 0;
    bxEdgeBudget.used = 0;
    lastState = state;
    pickLook(state);
    for (const item of flashes) {
      if (!item.on) continue;
      item.t += dt;
      if (item.t >= item.dur) item.on = false;
    }
    beacon.hitT += dt;
    beacon.repairT += dt;
    towerShakeT += dt;
    ringFlashT += dt;
    if (!state) return;
    updateBeacon(dt, state);
    // 적 한 번 훑기: 갉는 빛갉이 각, 부엉이 고도, 왕밤송이 굴림, 주변 입자
    const lh = state.lighthouse;
    gnawN = 0;
    const rate = 1 - busy * 0.6;
    for (const e of state.enemies) {
      if (e.dead) continue;
      const kind = e.kind;
      if (kind === 'gnawer') {
        if (e.state === 'gnaw' && gnawN < gnawAngles.length) {
          gnawAngles[gnawN++] = Math.atan2(e.y - lh.y, e.x - lh.x);
          let v = vis.get(e);
          if (!v) { v = bxVis(); vis.set(e, v); }
          v.glow = e.gnawAt !== undefined ? clamp(0.45 + (state.t - e.gnawAt) * 0.12, 0.45, 1) : Math.min(1, v.glow + dt * 0.25);
          // 갉을 때 등대 불빛이 빨려 든다: 고리 자리 → 빛 주머니
          if (Math.random() < dt * 7 * rate && isOnScreen(camera, e.x, e.y, 40) && !bxBehindTower(gnawAngles[gnawN - 1])) {
            const a = gnawAngles[gnawN - 1];
            const sx = lh.x + Math.cos(a) * (BX_RING_R - 4);
            const sy = lh.y + Math.sin(a) * (BX_RING_R - 4) - 4;
            const tx = e.x;
            const ty = e.y - 20;
            particles.spawn({ kind: 'glow', x: sx, y: sy, vx: (tx - sx) * 2.6, vy: (ty - sy) * 2.6, size: 2.6, endSize: 1, life: 0.38, color: '#ffe08a', drag: 0.4 });
          }
        }
      } else if (kind === 'owl') {
        let v = vis.get(e);
        if (!v) { v = bxVis(); v.alt = 70; vis.set(e, v); }
        // 채 가는 중에는 매달린 주민의 발이 코어 자리(owl.y + 18) 근처에 오도록 낮게 난다
        const target = e.state === 'mark' ? 30 : e.state === 'carry' ? 28 : 50;
        v.alt += (target - v.alt) * Math.min(1, dt * (v.alt < target ? 2.4 : 4));
      } else if (bxIsKing(e)) {
        let v = vis.get(e);
        if (!v) { v = bxVis(); v.lx = e.x; v.ly = e.y; v.prev = e.state; vis.set(e, v); }
        const dx = e.x - v.lx;
        const dy = e.y - v.ly;
        v.lx = e.x;
        v.ly = e.y;
        if (v.prev === 'enter' && e.state !== 'enter') {
          // 내려앉기 끝: 쿵(먼지·껍질 부스러기·금빛 충격 고리)
          addTrauma(camera, 0.7);
          particles.burst(e.x, e.y - 6, 22, { kind: 'smoke', color: 'rgba(70,60,40,0.5)', speed: 220, life: 0.9, size: 12, endSize: 26, additive: false });
          particles.burst(e.x, e.y - 30, 16, { kind: 'shard', color: look.puff.kingHusk, speed: 280, life: 0.9, size: 3.2, gravity: 360, spin: 9, additive: false });
          particles.spawn({ kind: 'ring', x: e.x, y: e.y, size: 20, endSize: 180, life: 0.6, color: '#f0c04a', width: 7 });
          flash(e.x, e.y - 30, 200, 0.4, '#ffb04a');
        }
        v.prev = e.state;
        if (e.state === 'roll') {
          const step = Math.hypot(dx, dy);
          const sign = Math.abs(e.dirX || 0) > 0.2 ? Math.sign(e.dirX) : (e.dirY || 1) >= 0 ? 1 : -1;
          v.ang += sign * step / Math.max(20, (e.radius || 36) * 0.95);
          if (Math.random() < dt * 30 * rate) particles.spawn({ kind: 'smoke', x: e.x - (e.dirX || 0) * 30 + (Math.random() - 0.5) * 30, y: e.y + 2 - (e.dirY || 0) * 20, vx: -(e.dirX || 0) * 50, vy: -20 - (e.dirY || 0) * 30, size: 8, endSize: 20, life: 0.6, color: 'rgba(70,60,40,0.45)', additive: false });
        } else if (e.state === 'spiral' || e.state === 'spiralCharge') {
          // 소용돌이: 쏘는 방향으로 몸이 돈다(예고 중에는 천천히 감는다)
          v.ang += dt * (e.state === 'spiral' ? 3.5 : 1.4 * tele(e, 0.6));
        } else {
          // 구르지 않을 때는 얼굴이 위로 오도록 가장 가까운 바른 자세로 돌아온다
          const target = Math.round(v.ang / TAU) * TAU;
          v.ang += (target - v.ang) * Math.min(1, dt * 6);
        }
        if (e.phase2 && Math.random() < dt * 6 * rate) particles.spawn({ kind: 'spark', x: e.x + (Math.random() - 0.5) * 40, y: e.y - 36 + (Math.random() - 0.5) * 30, vx: (Math.random() - 0.5) * 30, vy: -60 - Math.random() * 40, size: 2, life: 0.5, color: look.kingSpark, drag: 1 });
      }
      if (e.elite) {
        let v = vis.get(e);
        if (!v) { v = bxVis(); v.lag = e.hp / (e.maxHp || 1); vis.set(e, v); }
        const k = clamp(e.hp / (e.maxHp || 1), 0, 1);
        v.lag = v.lag > k ? Math.max(k, v.lag - dt * 0.6) : k;
        if (Math.random() < dt * 5 * rate && isOnScreen(camera, e.x, e.y, 40)) {
          const r = e.radius || 18;
          particles.spawn({ kind: 'glow', x: e.x + (Math.random() - 0.5) * r * 2.2, y: e.y - Math.random() * 6, vx: 0, vy: -50 - Math.random() * 40, size: 2.4, endSize: 0.6, life: 0.8, color: '#ffd23f', drag: 0.6 });
        }
      }
    }
  }
  function bxVis() {
    return { alt: 0, glow: 0.4, ang: 0, lx: 0, ly: 0, lag: 1, prev: '', cx: 0, cy: 0, sx: 1, sy: 1 };
  }

  function updateBeacon(dt, state) {
    const lh = state.lighthouse;
    const max = lh.maxHp;
    if (!(max > 0)) return;
    const hp = Math.max(0, lh.hp);
    if (!beacon.ready) {
      beacon.ready = true;
      beacon.shown = hp;
      beacon.lag = hp;
    }
    // 오를 때는 차오르듯 천천히, 내릴 때는 바로
    beacon.shown += (hp - beacon.shown) * Math.min(1, dt * (hp > beacon.shown ? 3.2 : 16));
    if (beacon.lagHold > 0) beacon.lagHold -= dt;
    else if (beacon.lag > beacon.shown) beacon.lag = Math.max(beacon.shown, beacon.lag - Math.max(2, (beacon.lag - beacon.shown) * 2.4) * dt);
    if (beacon.lag < beacon.shown) beacon.lag = beacon.shown;
    // 꺼졌거나 위험하면 등실에서 가끔 그을음·불티
    if (lh.hp <= 0 && Math.random() < dt * 6) particles.spawn({ kind: 'smoke', x: lh.x + (Math.random() - 0.5) * 12, y: lh.y - 128, vx: (Math.random() - 0.5) * 10, vy: -26, size: 6, endSize: 16, life: 1.4, color: 'rgba(50,48,54,0.5)', additive: false });
    else if (lh.hp > 0 && lh.hp < max * BX_LOW && Math.random() < dt * 2.5) particles.spawn({ kind: 'spark', x: lh.x + (Math.random() - 0.5) * 18, y: lh.y - 116, vx: (Math.random() - 0.5) * 60, vy: -20, gravity: 160, size: 1.8, life: 0.5, color: '#ffb45a' });
  }

  // 등대 불빛 세기(빛줄기·등실 빛에 곱한다): 넉넉하면 1, 위험하면 깜빡이며 어두워지고, 꺼지면 사그라든다.
  function beamLevel(state) {
    const lh = state && state.lighthouse;
    if (!lh || !(lh.maxHp > 0)) return 1;
    if (lh.hp <= 0) return beacon.outAt >= 0 ? Math.max(0, 0.35 - (clock - beacon.outAt) * 0.5) : 0;
    const k = lh.hp / lh.maxHp;
    if (k >= BX_LOW) return 1;
    const slot = Math.floor(clock * 13);
    const drop = bxHash(slot, 3) < 0.16 ? 0.3 : 1;
    return (0.5 + 0.5 * (k / BX_LOW)) * (0.84 + 0.16 * Math.sin(clock * 23)) * drop;
  }

  // ── 조명: 빛갉이 빛 주머니, 부풀린 밤송이, 왕밤송이, 매달린 주민, 우두머리, 사건 빛 ──
  // 적마다 따뜻한 가산 빛(전체 해상도)을 더하면 비싸다: 몸이 보이게 어둠에 구멍만 내고(저해상도), 색 번짐은 조명 위 레이어의
  // 빛 스프라이트가 맡는다. 가산 빛은 왕밤송이(하나)와 짧은 사건 빛만.
  function addLights(lighting, state) {
    let gnawHoles = 0;
    for (let i = 0; i < recN; i++) {
      const r = recs[i];
      const e = r.e;
      switch (r.kind) {
        case 'gnawer':
          // 화면에 많이 몰려도 구멍은 여섯까지(빛 주머니 빛은 조명 위 레이어가 따로 그린다)
          if (gnawHoles++ < 6) lighting.add(e.x, e.y - 16, 40 + 14 * r.glow, 0.7);
          break;
        case 'burr':
          if (r.k > 0) lighting.add(e.x, e.y - 18, 40 + 30 * r.k, 0.5 + 0.4 * r.k);
          break;
        case 'owl':
          if (e.carrying) lighting.add(e.x, e.y - r.alt + 30, 56, 0.8);
          break;
        case 'king':
          lighting.add(e.x, e.y - 36, 120, 0.7, e.phase2 ? look.kingLight[1] : look.kingLight[0], 0.22);
          break;
        default:
          break;
      }
      if (e.elite) lighting.add(e.x, e.y - 20 * r.s, 60 + 30 * r.s, 0.6);
    }
    for (const f of flashes) {
      if (!f.on) continue;
      const k = 1 - f.t / f.dur;
      lighting.add(f.x, f.y, f.r, k, f.kind, 0.25 * k);
    }
  }

  // 이름판(깊이 정렬: 등대 앞 땅)
  const plateRef = { kind: 'plate' };
  let plateFade = 1;
  function collect(pushDraw, state) {
    const lh = state.lighthouse;
    if (lh && isOnScreen(camera, lh.x, lh.y + 50, 80)) pushDraw(lh.y + BX_PLATE_Y, plateRef, 0);
    // 왕밤송이는 적 목록(drawEnemy)에서만 그린다. state.midboss는 HUD용 거울이라 그리지 않는다.
  }
  function drawItem(item, state) {
    const lh = state.lighthouse;
    // 금빛 ×K 표시(golden.js)가 등대 아래로 내려오면(피오가 위쪽에서 올 때) 이름판 자리와 겹친다: 그동안 옅게
    const pv = lh.preview;
    const under = Boolean(pv && pv.show) && state.player.y < lh.y - 40;
    plateFade += ((under ? 0.18 : 1) - plateFade) * 0.15;
    if (bxFontReady()) {
      if (plateFade < 0.99) ctx.globalAlpha = plateFade;
      ctx.drawImage(bxPlateSprite(), lh.x - 38, lh.y + BX_PLATE_Y - 24, 76, 26);
      ctx.globalAlpha = 1;
    } else {
      // 글꼴이 아직이면 판만(글자는 글꼴이 오면 구운다)
      ctx.fillStyle = '#3a2818';
      ctx.fillRect(lh.x - 33, lh.y + BX_PLATE_Y - 21, 66, 17);
    }
  }

  // ── 적 그리기(깊이 정렬 패스, 조명 아래) ──
  // 기록: 조명 위 레이어에서 눈·빛·예고·왕관을 같은 자리에 그린다.
  function note(e, kind, pose, f, dir, sx, sy, ox, oy, k, alt) {
    let r = recs[recN];
    if (!r) {
      r = { e: null, kind: '', pose: 0, f: 0, dir: 1, sx: 1, sy: 1, ox: 0, oy: 0, k: 0, alt: 0, s: 1, glow: 0 };
      recs[recN] = r;
    }
    r.e = e;
    r.kind = kind;
    r.pose = pose;
    r.f = f;
    r.dir = dir;
    r.sx = sx;
    r.sy = sy;
    r.ox = ox;
    r.oy = oy;
    r.k = k;
    r.alt = alt;
    r.s = e.elite ? BX_ELITE : 1;
    const v = vis.get(e);
    r.glow = v ? v.glow : 0.4;
    recN++;
  }

  // 예고 진행(0→1): timer = 예고 남은 초(꼬리물이와 같은 규칙)
  function tele(e, dur) {
    return clamp(1 - (e.timer || 0) / (e.timerMax || e.telegraphMax || dur), 0, 1);
  }

  function drawEnemy(enemy, t) {
    const kind = enemy.kind;
    if (bxIsKing(enemy)) {
      paintKing(enemy, t);
      note(enemy, 'king', 0, 0, 1, 1, 1, 0, 0, 0, 0);
      return true;
    }
    const sheet = look.sheets[kind];
    if (sheet) {
      paintCritter(enemy, sheet, t);
      return true;
    }
    if (enemy.elite && look.eye[kind]) {
      paintEliteOld(enemy, t);
      return true;
    }
    return false;
  }

  // 등대 뒤(북쪽)에 붙은 빛갉이는 탑에 가려진다: 조명 위 레이어(빛 주머니·눈)도 그리지 않는다
  function hiddenByTower(e) {
    const lh = lastState && lastState.lighthouse;
    return Boolean(lh) && e.y < lh.y - 4 && Math.abs(e.x - lh.x) < 28;
  }

  function hitSquash(e) {
    return e.flash > 0 ? Math.min(1, e.flash * 10) : 0;
  }

  function paintCritter(e, sheet, t) {
    const kind = e.kind;
    const frozen = e.frozenUntil > t;
    const time = frozen ? e.id * 0.13 : clock + e.id * 0.13;
    let pose = 0;
    let rate = 9;
    let k = 0;
    if (kind === 'gnawer') {
      pose = e.state === 'gnaw' ? 1 : 0;
      rate = pose ? 12 : 8;
    } else if (kind === 'burr') {
      pose = e.state === 'charge' ? 1 : e.state === 'cool' || (e.state === 'walk' && e.cooldown > BX_BURR_COOL - 0.55) ? 2 : 0;
      rate = 6;
      if (pose === 1) k = clamp(1 - (e.timer || 0) / BX_BURR_CHARGE, 0, 1);
    } else if (kind === 'apple') rate = 9;
    else if (kind === 'worm') rate = 16;
    else if (kind === 'owl') rate = e.state === 'mark' ? 16 : e.state === 'carry' ? 13 : 10;
    const f = Math.floor(time * rate) % BX_FRAMES;
    let dir = e.facing < 0 ? -1 : 1;
    if (kind === 'gnawer' && pose === 1 && lastState) {
      const dx = lastState.lighthouse.x - e.x;
      if (Math.abs(dx) > 3) dir = dx < 0 ? -1 : 1;
    }
    const s = e.elite ? BX_ELITE : 1;
    const hk = hitSquash(e);
    let sx = s * (1 + hk * 0.14 + k * 0.16);
    let sy = s * (1 - hk * 0.1 + k * 0.16);
    let ox = 0;
    let oy = 0;
    if (!frozen) {
      if (k > 0) ox += Math.sin(clock * 60 + e.id) * 1.3 * k;
      if (e.tangledUntil > t) ox += Math.sin(clock * 55 + e.id) * 1.2;
    }
    let alt = 0;
    if (kind === 'owl') {
      const v = vis.get(e);
      alt = (v ? v.alt : 50) + Math.sin(clock * (e.state === 'mark' ? 7 : 3) + e.id) * (e.state === 'mark' ? 1.6 : 3);
      oy = -alt;
      if (e.carrying) paintCarried(e, alt, t);
    }
    // 다올 빛실 화상: 타는 적 위로 작은 불티(renderer와 같은 규칙)
    if (e.burnUntil > t && Math.random() < 0.35) particles.spawn({ kind: 'spark', x: e.x + (Math.random() - 0.5) * e.radius, y: e.y - e.radius * 0.6 + oy, vy: -60 - Math.random() * 40, vx: (Math.random() - 0.5) * 30, size: 2.2, life: 0.35, color: Math.random() < 0.5 ? '#ffb35c' : '#c9a2ff' });
    const x = e.x + ox;
    const y = e.y + oy;
    // 우두머리는 1.6배 해상도로 따로 구운 그림(늘리지 않아 또렷하다)
    const big = e.elite ? bxBigSheet(kind, look) : null;
    const use = big || sheet;
    const ds = big ? s : 1;
    blit(bxFrame(use, pose, f, false), use, x, y, dir, sx / ds, sy / ds, 1);
    if (e.flash > 0) blit(bxFrame(use, pose, f, true), use, x, y, dir, sx / ds, sy / ds, Math.min(1, e.flash * 12));
    note(e, kind, pose, f, dir, sx, sy, ox, oy, k, alt);
    if (kind === 'gnawer' && pose === 1) recs[recN - 1].glow = e.gnawAt !== undefined ? clamp(0.45 + (t - e.gnawAt) * 0.12, 0.45, 1) : recs[recN - 1].glow;
  }

  function blit(canvas, sheet, x, y, dir, sx, sy, alpha) {
    const w = sheet.w;
    const h = sheet.h;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    if (dir > 0 && sx === 1 && sy === 1) ctx.drawImage(canvas, x - w / 2, y - sheet.foot, w, h);
    else {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dir * sx, sy);
      ctx.drawImage(canvas, -w / 2, -sheet.foot, w, h);
      ctx.restore();
    }
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  // 부엉이에 매달린 주민: 팔을 들고 대롱대롱(살짝 흔들린다)
  function paintCarried(e, alt, t) {
    const v = e.carrying;
    const swing = Math.sin(clock * 3.4 + e.id) * 0.16;
    const hx = e.x;
    const hy = e.y - alt + 10;
    if (v.seal && carried && carried(v, hx, hy, swing)) return;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(swing);
    sprites.draw(ctx, v.kid ? 'kid' : 'villager', 0, 36, { time: clock * 1.4 + (v.id || 0) * 0.37, moving: true, variant: v.variant || 0, named: v.named || null, pose: 'cheer', lit: true, scale: v.kid ? 0.7 : 0.92 });
    ctx.restore();
  }

  // 우두머리(옛 종류: 나방·꼬리물이·재덩이): 1.6배 몸. 눈·왕관·막대는 조명 위에서.
  function paintEliteOld(e, t) {
    const kind = e.kind;
    const frozen = e.frozenUntil > t;
    const pose = kind === 'biter' ? (e.state === 'telegraph' ? 1 : e.state === 'dash' ? 2 : 0) : kind === 'lump' ? (e.state === 'telegraph' ? 1 : 0) : 0;
    const rate = kind === 'biter' ? (pose === 2 ? 20 : 13) : kind === 'moth' ? 14 : 6;
    const time = frozen ? e.id * 0.13 : clock + e.id * 0.13;
    const dir = kind !== 'moth' && e.facing < 0 ? -1 : 1;
    let ox = 0;
    if (!frozen && e.state === 'telegraph') ox += Math.sin(clock * 70) * 2.2;
    const hk = hitSquash(e);
    const scale = BX_ELITE * (1 + hk * 0.08);
    const f = Math.floor(time * rate) % BX_FRAMES;
    const big = bxBigSheet(kind, look);
    if (big) {
      // 1.6배 해상도로 따로 구운 그림(늘리지 않아 또렷하다)
      const sq = scale / BX_ELITE;
      blit(bxFrame(big, pose, f, false), big, e.x + ox, e.y, dir, sq, sq, 1);
      if (e.flash > 0) blit(bxFrame(big, pose, f, true), big, e.x + ox, e.y, dir, sq, sq, Math.min(1, e.flash * 12));
    } else {
      sprites.draw(ctx, kind, e.x + ox, e.y, { time, flip: dir < 0, variant: pose, frameRate: rate, scale });
      if (e.flash > 0) sprites.draw(ctx, kind, e.x + ox, e.y, { time, flip: dir < 0, variant: pose, frameRate: rate, white: true, alpha: Math.min(1, e.flash * 12), scale });
    }
    note(e, 'old', pose, f, dir, scale, scale, ox, 0, 0, 0);
  }

  // 왕밤송이: 그림자 → 몸(굴림 각만큼 회전) → 흰빛. 예고·눈은 조명 위에서.
  // 자세: enter 하늘에서 내려앉기, novaCharge 부풂·떨림, rollAim 웅크림·떨림, roll 구르기(회전), spiralCharge·spiral 감기(회전),
  //   recover 숨 고르기(살짝 처짐), 기절(stun)이면 떨린다.
  function paintKing(e, t) {
    const st = e.state;
    const scale = ((e.radius || 36) / 36) * BX_KING_ART;
    let v = vis.get(e);
    if (!v) { v = bxVis(); v.lx = e.x; v.ly = e.y; v.prev = st; vis.set(e, v); }
    const frozen = e.frozenUntil > t;
    let sx = scale;
    let sy = scale;
    let ox = 0;
    let alt = 0;
    if (st === 'enter') {
      const k = clamp((e.timer || 0) / (e.timerMax || 1.2), 0, 1);
      alt = 300 * k * k;
    } else if (st === 'novaCharge' || st === 'nova') {
      const k = tele(e, BX_KING_NOVA);
      sx *= 1 + 0.12 * k;
      sy *= 1 + 0.12 * k;
      ox = Math.sin(clock * 50) * 1.6 * k;
    } else if (st === 'rollAim' || st === 'charge') {
      const k = tele(e, BX_KING_CHARGE);
      sx *= 1 + 0.1 * k;
      sy *= 1 - 0.14 * k;
      ox = Math.sin(clock * 70) * 2.4 * k;
    } else if (st === 'recover') {
      sx *= 1.04;
      sy *= 0.95;
    } else if (st !== 'roll' && st !== 'spiral') {
      const breathe = Math.sin(clock * 3 + e.id) * 0.025;
      sx *= 1 + breathe;
      sy *= 1 - breathe;
    }
    if ((e.stun > 0 || e.stunned) && !frozen) ox += Math.sin(clock * 60) * 2;
    const hk = hitSquash(e);
    sx *= 1 + hk * 0.06;
    sy *= 1 - hk * 0.05;
    const cx = e.x + ox;
    const cy = e.y - 40 * sy - alt;
    // 그림자: 내려앉는 동안은 작고 옅게 시작해 커진다
    const sh = alt > 0 ? clamp(1 - alt / 340, 0.35, 1) : 1;
    ctx.fillStyle = 'rgba(3,6,12,0.45)';
    ctx.globalAlpha = sh;
    ctx.beginPath();
    ctx.ellipse(e.x, e.y, 34 * scale * sh, 10 * scale * sh, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    const pose = e.phase2 ? 1 : 0;
    const body = bxFrame(look.king, pose, 0, false);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(v.ang);
    ctx.scale(sx, sy);
    ctx.drawImage(body, -56, -56, 112, 112);
    if (e.flash > 0) {
      ctx.globalAlpha = Math.min(0.85, e.flash * 8);
      ctx.drawImage(bxFrame(look.king, pose, 0, true), -56, -56, 112, 112);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    v.cx = cx;
    v.cy = cy;
    v.sx = sx;
    v.sy = sy;
  }

  function drawEnemyOver(enemy, t) {}

  // ── 땅(조명 아래, 인물보다 먼저): 나는 부엉이의 그림자 ──
  function drawUnder(state) {
    for (const e of state.enemies) {
      if (e.kind !== 'owl' || e.dead || !isOnScreen(camera, e.x, e.y, 40)) continue;
      const v = vis.get(e);
      const alt = v ? v.alt : 50;
      const s = (e.elite ? BX_ELITE : 1) * clamp(1.15 - alt / 160, 0.6, 1.1);
      ctx.fillStyle = 'rgba(3,6,12,0.32)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, 16 * s, 5 * s, 0, 0, TAU);
      ctx.fill();
    }
  }

  // ── 조명 위(탄 아래): 빛 주머니·부푼 가시·우두머리 기운·물결 예고 고리 ──
  function drawWorld(state, busyNow) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < recN; i++) {
      const r = recs[i];
      const e = r.e;
      if (r.kind === 'gnawer') {
        if (hiddenByTower(e)) continue;
        const s = bxGnawPose(r.pose, r.f);
        const lx = e.x + r.ox + r.dir * (s.x[2] - 0.6) * r.sx;
        const ly = e.y + r.oy + (s.y[2] - BX_GNAW_R[2] + 0.6) * r.sy;
        const flick = 0.85 + 0.15 * Math.sin(clock * 9 + e.id);
        const size = (16 + 10 * r.glow) * r.s * flick;
        ctx.globalAlpha = 0.55 + 0.3 * r.glow;
        ctx.drawImage(glowSprite('#ffc860'), lx - size, ly - size, size * 2, size * 2);
        ctx.globalAlpha = 0.9;
        ctx.drawImage(glowSprite('#fff4d0'), lx - 4 * r.s, ly - 4 * r.s, 8 * r.s, 8 * r.s);
      } else if (r.kind === 'burr' && r.k > 0) {
        const cy = e.y + r.oy + bxBurrCenter(1, 0) * r.sy;
        const size = (18 + 18 * r.k) * r.s;
        ctx.globalAlpha = 0.25 + 0.45 * r.k;
        ctx.drawImage(glowSprite('#ff7a3a'), e.x + r.ox - size, cy - size, size * 2, size * 2);
      } else if (r.kind === 'king') {
        const v = vis.get(e);
        if (!v) continue;
        const nova = e.state === 'novaCharge' || e.state === 'nova' ? tele(e, BX_KING_NOVA) : e.state === 'spiral' ? 0.5 : e.state === 'spiralCharge' ? tele(e, 0.6) : 0;
        if (nova > 0 || e.phase2) {
          const size = (50 + 20 * nova) * BX_KING_ART;
          ctx.globalAlpha = 0.18 + 0.4 * nova + (e.phase2 ? 0.12 : 0);
          ctx.drawImage(glowSprite(nova > 0 ? '#ff7a3a' : look.kingGlow), v.cx - size, v.cy - size, size * 2, size * 2);
        }
      }
      if (e.elite) {
        // 우두머리 발밑 금빛 고리
        const rad = (e.radius || 16) * 1.25;
        const pulse = 0.75 + 0.25 * Math.sin(clock * 4 + e.id);
        ctx.globalAlpha = 0.28 * pulse;
        ctx.drawImage(glowSprite('#ffc94a'), e.x - rad * 1.4, e.y - rad * 0.6, rad * 2.8, rad * 1.2);
        ctx.globalAlpha = 0.7 * pulse;
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, rad, rad * 0.36, 0, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawRingWave(state);
    drawStreamWind(state);
    if (deepNow) drawDeepAir();
  }

  // ── 깊은 밤: 오른쪽 위 화면 밖에서 비스듬히 드는 붉은 달 기운(빛 한 장)과 천천히 떠오르는 불티 ──
  // 불티는 상태 없이 번호·시각으로 자리를 정한다(할당 없음). 어둠 막 색(남보라)은 renderer가 바꾼다.
  function drawDeepAir() {
    const vw = camera.viewW;
    const vh = camera.viewH;
    const cx = camera.x;
    const cy = camera.y;
    ctx.globalCompositeOperation = 'lighter';
    const R = vw * 0.95;
    ctx.globalAlpha = 0.24 + 0.03 * Math.sin(clock * 0.7);
    ctx.drawImage(glowSprite('#ff2a3a', 128), cx + vw * 0.46 - R, cy - vh * 0.56 - R, R * 2, R * 2);
    const n = Math.round(BX_EMBERS * (1 - busy * 0.5));
    const spr = glowSprite('#ff7a3a');
    const top = cy - vh / 2 - 30;
    const span = vh + 60;
    for (let i = 0; i < n; i++) {
      const sp = 12 + bxHash(i, 3) * 20; // 오르는 빠르기(월드 단위/초)
      const along = (clock * sp + bxHash(i, 5) * span) % span;
      const x = cx - vw / 2 + bxHash(i, 7) * vw + Math.sin(clock * (0.5 + bxHash(i, 9)) + i) * 16;
      const y = top + span - along;
      const flick = 0.5 + 0.5 * Math.sin(clock * (3 + bxHash(i, 11) * 5) + i * 1.7);
      const size = 2.6 + bxHash(i, 13) * 3;
      ctx.globalAlpha = 0.3 + 0.5 * flick;
      ctx.drawImage(spr, x - size, y - size, size * 2, size * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // 물결 「나방 떼 돌진」: 띠가 오는 방향으로 보라 바람 줄기가 화면을 가로질러 흐른다(예고 동안 점점 짙게)
  function drawStreamWind(state) {
    if (clock >= streamUntil) return;
    const left = streamUntil - clock;
    const k = Math.min(1, left / 0.6) * (busy > 0.5 ? 0.7 : 1);
    const dx = streamDirX;
    const dy = streamDirY;
    const nx = -dy;
    const ny = dx;
    const half = Math.max(camera.viewW, camera.viewH) * 0.6;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#b47aff';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 14; i++) {
      const lane = (bxHash(i, 5) - 0.5) * 2 * half;
      const speed = 420 + bxHash(i, 9) * 260;
      const along = ((clock * speed + bxHash(i, 2) * 2000) % (half * 2.4)) - half * 1.2;
      const len = 40 + bxHash(i, 4) * 60;
      const x = camera.x + nx * lane + dx * along;
      const y = camera.y + ny * lane + dy * along;
      ctx.globalAlpha = 0.22 * k;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - dx * len, y - dy * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 물결 「나방 포위」: 예고 동안 피오 둘레 330에 보라 점선 고리, 시작하면 번쩍
  function drawRingWave(state) {
    const warn = clock < ringWarnUntil;
    if (!warn && ringFlashT > 0.9) return;
    const pl = state.player;
    const R = ringR;
    ctx.save();
    ctx.lineCap = 'round';
    if (warn) {
      const pulse = 0.5 + 0.5 * Math.sin(clock * 6);
      ctx.setLineDash([14, 12]);
      ctx.lineDashOffset = clock * 30;
      ctx.strokeStyle = 'rgba(40,8,50,0.5)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, R, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#d282ff';
      ctx.globalAlpha = 0.35 + 0.35 * pulse;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
    } else {
      const k = ringFlashT / 0.9;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = '#d8a0ff';
      ctx.lineWidth = 10 * (1 - k) + 2;
      ctx.beginPath();
      ctx.arc(ringCx, ringCy, R * (1 - 0.12 * easeOutCubic(k)), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ── 적 탄(가시): 바늘 + 붉은 후광 + 짧은 꼬리 ──
  function drawShots(state) {
    const shots = state.enemyShots;
    if (!shots || !shots.length) return;
    const base = ctx.getTransform();
    const a0 = base.a;
    const spine = bxSpineSprite();
    const halo = glowSprite('#ff5a3a');
    const L = BX_SPINE_LIFT;
    // 땅 그림자(맞는 자리)
    ctx.fillStyle = 'rgba(3,6,12,0.35)';
    ctx.beginPath();
    for (const s of shots) {
      if (bxWebShot(s) || !isOnScreen(camera, s.x, s.y, 20)) continue;
      ctx.moveTo(s.x + 3.4, s.y);
      ctx.ellipse(s.x, s.y, 3.4, 1.3, 0, 0, TAU);
    }
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of shots) {
      if (bxWebShot(s) || !isOnScreen(camera, s.x, s.y, 20)) continue;
      const r = s.r || 5;
      ctx.globalAlpha = 0.7;
      ctx.drawImage(halo, s.x - r * 2.6, s.y - L - r * 2.6, r * 5.2, r * 5.2);
    }
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#ff7a3a';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const s of shots) {
      if (bxWebShot(s) || !isOnScreen(camera, s.x, s.y, 20)) continue;
      const sp = Math.hypot(s.vx, s.vy) || 1;
      ctx.moveTo(s.x - (s.vx / sp) * 4, s.y - L - (s.vy / sp) * 4);
      ctx.lineTo(s.x - (s.vx / sp) * 16, s.y - L - (s.vy / sp) * 16);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    for (const s of shots) {
      if (bxWebShot(s) || !isOnScreen(camera, s.x, s.y, 20)) continue;
      const sp = Math.hypot(s.vx, s.vy) || 1;
      const c = s.vx / sp;
      const sn = s.vy / sp;
      const k = (s.r || 5) / 5;
      // 기본 변환(카메라) × 회전: 탄마다 save/restore 없이 setTransform 한 번
      ctx.setTransform(a0 * c * k, a0 * sn * k, -a0 * sn * k, a0 * c * k, base.e + a0 * s.x, base.f + a0 * (s.y - L));
      ctx.drawImage(spine, -11, -5, 22, 10);
    }
    ctx.setTransform(base);
  }

  // ── 효과(입자 아래): 사건 빛 고리 ──
  function drawFx(state) {}

  // ── 맨 위 월드 레이어: 예고(빨강 = 피하기, 보라 점선 = 주민 노림), 눈, 우두머리 왕관·체력 막대 ──
  function drawTop(state) {
    const blinkOn = Math.floor(clock * 16) % 2 === 0;
    for (let i = 0; i < recN; i++) {
      const r = recs[i];
      const e = r.e;
      if (r.kind === 'burr' && r.pose === 1) drawBurrLanes(e, r, blinkOn);
      else if (r.kind === 'owl' && e.state === 'mark') drawOwlMark(e, state, blinkOn);
      else if (r.kind === 'king') drawKingTele(e, blinkOn);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < recN; i++) drawEyes(recs[i], state);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < recN; i++) {
      const r = recs[i];
      if (r.e.elite) drawCrown(r);
    }
  }

  function drawBurrLanes(e, r, blinkOn) {
    const k = r.k;
    const final = (e.timer || 0) < BX_TELE_FLASH;
    const white = final && blinkOn;
    const count = e.spines || (e.elite ? 16 : 8);
    const base = e.aim ?? e.fireAngle ?? 0;
    const cx = e.x;
    const cy = e.y - BX_SPINE_LIFT;
    const r0 = 18 * r.s;
    const r1 = r0 + (16 + 34 * k) * (e.elite ? 1.2 : 1);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const a = base + (i / count) * TAU;
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    }
    ctx.strokeStyle = 'rgba(30,6,6,0.55)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = white ? '#ffffff' : '#ff5a4a';
    ctx.globalAlpha = white ? 1 : 0.45 + 0.5 * k;
    ctx.lineWidth = white ? 3 : 2.4;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawOwlMark(e, state, blinkOn) {
    const k = tele(e, BX_OWL_MARK);
    const final = (e.timer || 0) < BX_TELE_FLASH;
    const white = final && blinkOn;
    // 목표: 그림자 원(markX·markY·markR) → 목표 주민(targetId) → 부엉이 발밑
    let tx = e.x;
    let ty = e.y;
    if (e.markX !== undefined) {
      tx = e.markX;
      ty = e.markY;
    } else {
      const target = e.target && typeof e.target === 'object' ? e.target : findVillager(state, owlTargets.get(e.id) ?? e.targetId);
      if (target) { tx = target.x; ty = target.y; }
    }
    const R = e.markR || 24;
    const rr = R * (1.3 - 0.3 * k);
    ctx.fillStyle = '#0a0414';
    ctx.globalAlpha = 0.3 + 0.3 * k;
    ctx.beginPath();
    ctx.ellipse(tx, ty, rr * 1.15, rr * 0.5, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -clock * 50;
    ctx.beginPath();
    ctx.arc(tx, ty - 8, rr, 0, TAU);
    ctx.strokeStyle = 'rgba(24,6,36,0.6)';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = white ? '#ffffff' : '#c86eff';
    ctx.globalAlpha = white ? 1 : 0.55 + 0.45 * k;
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
  }
  function findVillager(state, id) {
    if (id === undefined || id === null) return null;
    for (const v of state.line) if (v.id === id) return v;
    for (const v of state.lost) if (v.id === id) return v;
    return null;
  }

  function drawKingTele(e, blinkOn) {
    const v = vis.get(e);
    if (!v) return;
    const scale = (e.radius || 36) / 36;
    const st = e.state;
    const final = (e.timer || 0) < BX_TELE_FLASH;
    const white = final && blinkOn;
    if (st === 'novaCharge' || st === 'nova') {
      const k = tele(e, BX_KING_NOVA);
      const r0 = 46 * scale * BX_KING_ART;
      const r1 = r0 + 30 + 80 * k;
      const base = e.aim ?? e.fireAngle;
      if (base !== undefined) {
        // 가시가 날아갈 16갈래(사이가 피할 틈)
        const count = e.spines || 16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const a = base + (i / count) * TAU;
          ctx.moveTo(v.cx + Math.cos(a) * r0, v.cy + Math.sin(a) * r0);
          ctx.lineTo(v.cx + Math.cos(a) * r1, v.cy + Math.sin(a) * r1);
        }
        ctx.strokeStyle = 'rgba(30,6,6,0.55)';
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = white ? '#ffffff' : '#ff5a4a';
        ctx.globalAlpha = white ? 1 : 0.5 + 0.5 * k;
        ctx.lineWidth = white ? 3.4 : 2.8;
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        // 첫 각을 모르면: 몸에서 바깥으로 퍼지는 붉은 물결 세 겹("사방으로 튄다"). 채운 원이 아니라 "원 밖은 안전"으로 읽히지 않는다.
        for (let i = 0; i < 3; i++) {
          const ph = (clock * 1.6 + i / 3) % 1;
          const rr = r0 + ph * (90 + 60 * k);
          ctx.globalAlpha = (1 - ph) * (white ? 1 : 0.4 + 0.5 * k);
          ctx.strokeStyle = white ? '#ffffff' : '#ff5a4a';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(v.cx, v.cy, rr, 0, TAU);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    } else if (st === 'rollAim' || st === 'charge') {
      const k = tele(e, BX_KING_CHARGE);
      let dx = e.dirX || 0;
      let dy = e.dirY || 0;
      if (!dx && !dy && e.aimX !== undefined) {
        dx = e.aimX - e.x;
        dy = e.aimY - e.y;
      }
      const d = Math.hypot(dx, dy) || 1;
      const length = (e.rollLength ?? BX_KING_ROLL) + (e.radius || 36);
      const half = e.radius || 36; // 구르는 몸이 쓸고 가는 폭
      ctx.save();
      ctx.translate(e.x, e.y - 14);
      ctx.rotate(Math.atan2(dy / d, dx / d));
      ctx.fillStyle = 'rgba(255,60,60,0.07)';
      ctx.fillRect(0, -half, length, half * 2);
      ctx.fillStyle = white ? 'rgba(255,255,255,0.3)' : 'rgba(255,70,60,0.22)';
      ctx.fillRect(0, -half, length * k, half * 2);
      ctx.strokeStyle = white ? '#ffffff' : '#ff5a4a';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, -half, length, half * 2);
      ctx.fillStyle = white ? '#ffffff' : 'rgba(255,120,100,0.8)';
      for (let i = 1; i <= 3; i++) {
        const ax = length * (i / 4);
        ctx.beginPath();
        ctx.moveTo(ax + 12, 0);
        ctx.lineTo(ax - 4, -12);
        ctx.lineTo(ax - 4, 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (st === 'spiralCharge') {
      // 소용돌이 예고: 가시가 나갈 두 갈래가 도는 방향으로 휘어 보인다
      const k = tele(e, 0.6);
      const arms = e.spiralArms || 2;
      const base = e.spiralAngle || 0;
      const r0 = 46 * scale * BX_KING_ART;
      const r1 = r0 + 40 + 90 * k;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < arms; i++) {
        const a = base + (i / arms) * TAU;
        ctx.moveTo(v.cx + Math.cos(a) * r0, v.cy + Math.sin(a) * r0);
        for (let j = 1; j <= 6; j++) {
          const rr = r0 + ((r1 - r0) * j) / 6;
          const aa = a - 0.07 * j; // 바깥으로 갈수록 뒤로 휘어 "돈다"가 읽힌다
          ctx.lineTo(v.cx + Math.cos(aa) * rr, v.cy + Math.sin(aa) * rr);
        }
      }
      ctx.strokeStyle = 'rgba(30,6,6,0.55)';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = white ? '#ffffff' : '#ff5a4a';
      ctx.globalAlpha = white ? 1 : 0.5 + 0.5 * k;
      ctx.lineWidth = white ? 4 : 3.2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // 눈: 종류·자세·프레임에서 머리 자리를 계산해 그린다(잠들면 감은 눈)
  function drawEyes(r, state) {
    const e = r.e;
    let spec = look.eye[e.kind] || look.eye.moth;
    let ex = 0;
    let ey = 0;
    let scale = r.s;
    switch (r.kind) {
      case 'gnawer': {
        if (hiddenByTower(e)) return;
        const s = bxGnawPose(r.pose, r.f);
        ex = s.hx + 2.4;
        ey = s.hy - 1.4;
        break;
      }
      case 'burr':
        ex = 0;
        ey = bxBurrCenter(r.pose, r.f) + (r.pose === 2 ? 0.4 : -1.2) * (r.pose === 1 ? 1.12 : 1);
        break;
      case 'apple': {
        const hop = bxAppleHop(r.f);
        ex = 0;
        ey = -12.5 - hop.hop - 3.6 * hop.sy;
        break;
      }
      case 'worm': {
        const hd = bxWormHead(r.f);
        ex = hd.x + 1;
        ey = hd.y - 0.6;
        break;
      }
      case 'owl':
        ex = 0;
        ey = -6.3;
        break;
      case 'king': {
        const v = vis.get(e);
        if (!v) return;
        spec = look.eye.kingBurr;
        const c = Math.cos(v.ang);
        const sn = Math.sin(v.ang);
        const lx = 0;
        const ly = -1 * v.sy;
        const eye = bxEyeSprite(spec, e.sleep > 0, deepNow);
        const wx = v.cx + lx * c - ly * sn;
        const wy = v.cy + lx * sn + ly * c;
        const ks = v.sx;
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(v.ang);
        ctx.drawImage(eye.canvas, (-eye.w * ks) / 2, (-eye.h * ks) / 2, eye.w * ks, eye.h * ks);
        ctx.restore();
        return;
      }
      case 'old': {
        // 우두머리 나방·꼬리물이·재덩이: renderer와 같은 눈 자리 × 1.6
        const list = OLD_EYES[e.kind];
        if (!list) return;
        const sp = list[Math.min(r.pose, list.length - 1)];
        ex = sp.x;
        ey = sp.y;
        if (e.kind === 'moth') ey += Math.sin((r.f / BX_FRAMES) * TAU) * 1.47;
        const eye = bxEyeSprite(spec, e.sleep > 0, deepNow);
        const k = r.sx;
        const w = eye.w * k * 0.9;
        const h = eye.h * k * 0.9;
        ctx.drawImage(eye.canvas, e.x + r.ox + ex * r.dir * k - w / 2, e.y + ey * k - h / 2, w, h);
        return;
      }
      default:
        return;
    }
    const eye = bxEyeSprite(spec, e.sleep > 0, deepNow);
    const wx = e.x + r.ox + r.dir * ex * r.sx;
    const wy = e.y + r.oy + ey * r.sy;
    const w = eye.w * scale;
    const h = eye.h * scale;
    ctx.drawImage(eye.canvas, wx - w / 2, wy - h / 2, w, h);
  }

  function drawCrown(r) {
    const e = r.e;
    const v = vis.get(e);
    const kind = r.kind === 'king' ? 'kingBurr' : e.kind;
    const head = (BX_HEAD[kind] || 30) * r.s + (r.kind === 'owl' ? r.alt : 0);
    const bob = Math.sin(clock * 3 + e.id) * 1.5;
    const top = e.y - head - 6 + bob;
    const crown = bxCrownSprite();
    ctx.drawImage(crown, e.x + r.ox - 10, top - 14, 20, 16);
    // 체력 막대(작게): 어두운 바탕 + 금빛 채움 + 지연 조각
    const k = clamp(e.hp / (e.maxHp || 1), 0, 1);
    const lag = v ? Math.max(k, v.lag) : k;
    const w = 24 + (e.radius || 16) * 0.9;
    const x0 = e.x + r.ox - w / 2;
    const y0 = top - 22;
    ctx.fillStyle = 'rgba(14,10,24,0.85)';
    ctx.beginPath();
    ctx.roundRect(x0 - 1.5, y0 - 1.5, w + 3, 7, 3.5);
    ctx.fill();
    if (lag > k) {
      ctx.fillStyle = '#fff0e0';
      ctx.fillRect(x0 + w * k, y0, w * (lag - k), 4);
    }
    ctx.fillStyle = k > 0.5 ? '#ffd23f' : k > 0.25 ? '#ff9a3a' : '#ff5a4a';
    ctx.fillRect(x0, y0, w * k, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x0, y0, w * k, 1.3);
  }

  // ── 등대: 불빛 고리(drawLighthouseRing에서, 조명 위) ──
  function drawBeacon(state) {
    const lh = state.lighthouse;
    const max = lh.maxHp;
    if (!(max > 0) || lh.hp === undefined) return;
    const k = clamp(beacon.shown / max, 0, 1);
    const lk = clamp(beacon.lag / max, 0, 1);
    const cx = lh.x;
    const cy = lh.y;
    const R = BX_RING_R;
    const span = Math.PI - BX_RING_GAP;
    const front = Math.PI / 2;
    const low = k < BX_LOW;
    ctx.save();
    ctx.lineCap = 'butt';
    // 바탕 홈(어두운 고리)
    ctx.strokeStyle = 'rgba(10,8,18,0.5)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, R, front - span, front + span);
    ctx.stroke();
    // 피해 지연 조각(붉은 흰빛)
    if (lk > k + 0.003) {
      ctx.strokeStyle = '#ffb09a';
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(cx, cy, R, front + span * k, front + span * lk);
      ctx.moveTo(cx + Math.cos(front - span * lk) * R, cy + Math.sin(front - span * lk) * R);
      ctx.arc(cx, cy, R, front - span * lk, front - span * k);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // 불빛 띠: 앞쪽(아래)에서 양 갈래로 등대 뒤까지 감싸고, 불빛이 줄면 앞쪽으로 줄어든다. 10% 눈금만 가늘게 끊는다.
    const color = low ? '#ff6a4a' : k < 0.6 ? '#ffb45a' : '#ffd66b';
    const blink = low ? 0.55 + 0.45 * Math.sin(clock * 9) : 1;
    const lit = span * k;
    if (lit > 0.01) {
      ctx.beginPath();
      ctx.arc(cx, cy, R, front - lit, front + lit);
      // 번짐만 가산, 띠는 보통 합성(밝은 광장 위에서도 하얗게 날지 않고 금빛·주황·빨강이 유지된다)
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.3 * blink;
      ctx.lineWidth = 12;
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = BX_INK;
      ctx.globalAlpha = 0.55 * blink;
      ctx.lineWidth = 6.4;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.globalAlpha = blink;
      ctx.lineWidth = 4.2;
      ctx.stroke();
      ctx.strokeStyle = '#fff6dc';
      ctx.globalAlpha = 0.75 * blink;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // 10% 눈금(홈)
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = '#1a1424';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 1; i < 10; i++) {
        const a = (i / 10) * span;
        if (a >= lit) break;
        for (const side of [-1, 1]) {
          const aa = front + side * a;
          ctx.moveTo(cx + Math.cos(aa) * (R - 3.4), cy + Math.sin(aa) * (R - 3.4));
          ctx.lineTo(cx + Math.cos(aa) * (R + 3.4), cy + Math.sin(aa) * (R + 3.4));
        }
      }
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
    }
    // 수리: 고리를 따라 빛이 한 바퀴 훑는다
    if (beacon.repairT < 0.6) {
      const t = beacon.repairT / 0.6;
      const a = span * easeOutCubic(t);
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = '#fff6d8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, R, front + Math.max(0, a - 0.5), front + a);
      ctx.moveTo(cx + Math.cos(front - a) * R, cy + Math.sin(front - a) * R);
      ctx.arc(cx, cy, R, front - a, front - Math.max(0, a - 0.5));
      ctx.stroke();
    }
    // 맞은 순간 붉게 번쩍
    if (beacon.hitT < 0.2) {
      ctx.globalAlpha = (1 - beacon.hitT / 0.2) * 0.8;
      ctx.drawImage(glowSprite('#ff6a4a', 32), beacon.hitX - 16, beacon.hitY - 16, 32, 32);
    }
    // 갉는 자리: 고리에 이빨 자국(어두운 홈) + 붉은 불똥
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    for (let i = 0; i < gnawN; i++) {
      const a = gnawAngles[i];
      if (bxBehindTower(a)) continue;
      ctx.strokeStyle = 'rgba(10,6,14,0.85)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(cx, cy, R, a - 0.09, a + 0.09);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < gnawN; i++) {
      const a = gnawAngles[i];
      if (bxBehindTower(a)) continue;
      const px = cx + Math.cos(a) * R;
      const py = cy + Math.sin(a) * R;
      const fl = 0.6 + 0.4 * Math.sin(clock * 22 + i * 2.1);
      ctx.globalAlpha = 0.75 * fl;
      ctx.drawImage(glowSprite('#ff6a4a', 32), px - 11, py - 11, 22, 22);
    }
    ctx.restore();
  }

  // 등대 몸에 갉힌 자국(깊이 정렬 패스, 탑 바로 위): 앞쪽에 붙은 빛갉이 자리 밑동에 이빨 자국
  function drawTowerExtras(state) {
    const lh = state.lighthouse;
    if (gnawN) {
      ctx.strokeStyle = 'rgba(40,26,24,0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < gnawN; i++) {
        const a = gnawAngles[i];
        if (Math.sin(a) < -0.25) continue; // 뒤쪽은 탑에 가려 안 보인다
        // 돌 받침 테두리(타원 30×9)에 이빨 자국 셋
        const bx = lh.x + Math.cos(a) * 27;
        const by = lh.y - 1 + Math.sin(a) * 7.5;
        for (let j = -1; j <= 1; j++) {
          ctx.moveTo(bx + j * 3.2 + 1.5, by - 1 + Math.abs(j) * 0.8);
          ctx.arc(bx + j * 3.2, by - 1 + Math.abs(j) * 0.8, 1.5, 0, Math.PI);
        }
      }
      ctx.stroke();
    }
    // 등실이 어두워진다(위험·꺼짐): 유리 위에 어둠을 덮는다
    const level = beamLevel(state);
    if (level < 0.99) {
      ctx.fillStyle = '#1a1622';
      ctx.globalAlpha = (1 - level) * 0.75;
      ctx.fillRect(lh.x - 12, lh.y + 2 - 126, 24, 20);
      ctx.globalAlpha = 1;
    }
  }
  function towerShake() {
    return towerShakeT < 0.16 ? Math.sin(towerShakeT * 120) * 1.3 * (1 - towerShakeT / 0.16) : 0;
  }
  function gnawCount() {
    return gnawN;
  }

  // ── 화면 가장자리: 주민을 채 가는 부엉이, 왕밤송이, 등대로 기어가는 빛갉이(가장 가까운 하나) ──
  function drawScreen(state, w, h) {
    if (clock < streamUntil) drawStreamEdge(w, h);
    let used = 0;
    const max = 3; // 물건 표시 자리를 남긴다
    let owls = 0;
    for (const e of state.enemies) {
      if (used >= max) break;
      if (e.dead) continue;
      if (e.kind === 'owl' && e.carrying && owls < 2) {
        const v = vis.get(e);
        if (!bxEdgeSpot(camera, w, h, e.x, e.y - (v ? v.alt : 40), spot)) continue;
        bxEdgeBadge(ctx, spot.x, spot.y, spot.angle, look.owlIcon, '#c9a2ff', true, false, clock);
        owls++;
        used++;
      }
    }
    const king = used < max ? findKing(state) : null;
    if (king && !king.dead && bxEdgeSpot(camera, w, h, king.x, king.y - 40, spot)) {
      bxEdgeBadge(ctx, spot.x, spot.y, spot.angle, 'king', '#ff5a4a', false, false, clock);
      used++;
    }
    // 기어가는 빛갉이: 등대가 화면 밖이거나 멀리 있을 때 가장 가까운 하나(갉기 시작하면 등대 표시가 붉어진다)
    if (used < 2) {
      let best = null;
      let bestD = Infinity;
      const pl = state.player;
      for (const e of state.enemies) {
        if (e.kind !== 'gnawer' || e.dead || e.state === 'gnaw') continue;
        const d = (e.x - pl.x) ** 2 + (e.y - pl.y) ** 2;
        if (d < bestD) { bestD = d; best = e; }
      }
      if (best && bxEdgeSpot(camera, w, h, best.x, best.y - 14, spot)) {
        bxEdgeBadge(ctx, spot.x, spot.y, spot.angle, 'gnaw', '#ff9a4a', clock < gnawAlertUntil, false, clock);
        used++;
      }
    }
    bxEdgeBudget.used = used;
  }

  // 돌진 띠가 들어오는 화면 가장자리(진행 방향의 반대쪽)에 맥동하는 보라 겹화살(진행 방향을 가리킨다)
  function drawStreamEdge(w, h) {
    const cx = w / 2;
    const cy = (h + BX_EDGE_TOP) / 2;
    const dx = -streamDirX;
    const dy = -streamDirY;
    const scale = Math.min((w / 2 - 34) / Math.abs(dx || 1e-6), ((h - BX_EDGE_TOP) / 2 - 34) / Math.abs(dy || 1e-6));
    const x = cx + dx * scale;
    const y = Math.max(cy + dy * scale, Math.abs(cx + dx * scale - cx) < 150 ? 160 : 0);
    const pulse = 0.65 + 0.35 * Math.sin(clock * 10);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(streamDirY, streamDirX));
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5 * pulse;
    ctx.drawImage(glowSprite('#c9a2ff', 32), -30, -30, 60, 60);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.95;
    ctx.lineJoin = 'round';
    for (const off of [-9, 5]) {
      ctx.beginPath();
      ctx.moveTo(off - 8, -13);
      ctx.lineTo(off + 6, 0);
      ctx.lineTo(off - 8, 13);
      ctx.strokeStyle = 'rgba(20,10,30,0.8)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = '#d8b0ff';
      ctx.lineWidth = 4.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  return {
    killCauses,
    reset,
    prewarm,
    handle,
    onKill,
    update,
    addLights,
    collect,
    drawItem,
    drawEnemy,
    drawEnemyOver,
    drawUnder,
    drawWorld,
    drawShots,
    drawFx,
    drawTop,
    drawScreen,
    drawBeacon,
    drawTowerExtras,
    towerShake,
    beamLevel,
    gnawCount,
    deepNight: isDeep,
  };
}

// 옛 적 눈 자리(sprites.js ENEMY_EYES와 같은 값, 우두머리 1.6배 그림에 맞춰 곱해 쓴다)
const OLD_EYES = {
  moth: [{ x: 0, y: -24.6 }],
  biter: [{ x: 16.8, y: -13 }, { x: 16.8, y: -8.8 }, { x: 21, y: -10.4 }],
  lump: [{ x: 2.3, y: -30 }, { x: 2.3, y: -30 }],
};

const BX_SHEETS = {
  gnawer: bxSheet(58, 48, 38, 2, bxDrawGnawer),
  burr: bxSheet(48, 50, 42, 3, bxDrawBurr),
  apple: bxSheet(40, 54, 46, 1, bxDrawApple),
  worm: bxSheet(26, 18, 13, 1, bxDrawWorm),
  owl: bxSheet(66, 50, 25, 1, bxDrawOwl),
};
const BX_KING = bxSheet(112, 112, 56, 2, (g, pose) => bxDrawKingBurr(g, pose), true);
// 나루(2탄) 생김새: 이끼 빛갉이, 마름 열매(밤송이 자리), 불은 자두, 물빛 애벌레, 해오라기(부엉이 자리), 물안개 왕밤송이
const BX_SHEETS_FERRY = {
  gnawer: bxSheet(58, 48, 38, 2, (g, pose, f) => bxDrawGnawer(g, pose, f, BX_GNAW_MOSS)),
  burr: bxSheet(48, 50, 42, 3, bxDrawCaltrop),
  apple: bxSheet(40, 54, 46, 1, (g, pose, f) => bxDrawApple(g, pose, f, BX_APPLE_DROWNED)),
  worm: bxSheet(26, 18, 13, 1, (g, pose, f) => bxDrawWorm(g, pose, f, BX_WORM_MIST)),
  owl: bxSheet(66, 50, 25, 1, bxDrawNightHeron),
};
const BX_KING_FERRY = bxSheet(112, 112, 56, 2, (g, pose) => bxDrawKingBurr(g, pose, BX_BURR_MIST), true);
// 밤별 생김새 묶음: 그림·눈·옛 적 피부(renderer NIGHT_SKINS와 같은 값)·처치 조각 색·왕밤송이 빛·도둑 배지 아이콘. big = 우두머리 큰 그림 캐시
const BX_NIGHT_LOOK = {
  orchard: {
    sheets: BX_SHEETS, king: BX_KING, eye: BX_EYE, oldSkin: null, big: {}, owlIcon: 'owl',
    kingGlow: '#ff5a3a', kingSpark: '#ff8a3a', kingLight: ['#ffb04a', '#ff5a2a'],
    puff: { gnawer: '#2c3a5e', husk: '#a89e48', nut: '#8e4a22', fruit: '#8a2232', juice: '#d8ff8a', worm: '#f4c0b8', wormSpark: '#ff9ac0', feather: '#8a8ea8', featherLight: '#e2d6bc', owlSpark: '#ffc23a', kingHusk: '#a89e48', kingHuskDark: '#6c6830' },
  },
  ferry: {
    sheets: BX_SHEETS_FERRY, king: BX_KING_FERRY, eye: BX_EYE_FERRY, oldSkin: { moth: 'mist', biter: 'reed', lump: 'mud' }, big: {}, owlIcon: 'heron',
    kingGlow: '#7fe3e0', kingSpark: '#9ff0ff', kingLight: ['#9fe8ff', '#7fe3e0'],
    puff: { gnawer: '#43644a', husk: '#3a342e', nut: '#e4d8bc', fruit: '#5a6496', juice: '#bfe6f4', worm: '#bcd0da', wormSpark: '#9fe8ff', feather: '#7a8494', featherLight: '#f4f8fa', owlSpark: '#ff7a5a', kingHusk: '#86a2ac', kingHuskDark: '#45606a' },
  },
};
