// v0.21 새 적(아트): 밤거미(spider)·거미줄 판(state.webs)·도깨비불(wisp)·멧돼지(boar)·새끼 거미(spiderling)·중간 보스 왕거미(queenSpider).
// 설계: docs/design/afterlight-v021-growth.md §3.2·§8·§10.2. 그림 문법은 bestiaryFx와 같다(잉크 외곽선, 조명 위 발광 눈 둘, 발동 0.3초 전 흰 깜빡임).
// 인터페이스(renderer.js가 부른다): reset · prewarm(state) · handle(event, state) → 처리했으면 true · update(dt, state, busy)
//   · addLights(lighting, state) · drawEnemy(enemy, t) → 그렸으면 true(bestiary보다 먼저: 왕거미도 enemy.midboss라 왕밤송이로 그려지지 않게)
//   · drawUnder(state)(땅: 거미줄 판·그림자) · drawWorld(state)(조명 위: 거미줄 반짝임·발 묶임 실·도깨비불 몸) · drawShots(state)(거미줄 덩이)
//   · drawTele(state)(예고: 피오 반투명 실루엣보다 먼저) · drawTop(state)(발광 눈·우두머리 왕관) · drawScreen(state, w, h)(왕거미 가장자리 표시)
//   · hidesPlayer(state)(피오가 예고 안이면 true → renderer가 피오 실루엣을 한 번 더 그린다) · killCauses(빈 집합: 처치 연출은 handle이 맡는다)
// 읽는 상태(계약 §10.2, 없는 값은 설계 수치로 그린다):
//   spider { phase 'walk'|'aim'|'spit', t(그 단계에서 흐른 초), tx, ty } · state.webs [{ x, y, r, t(흐른 초), life }]
//   wisp { phase 'float'|'blinkAim'|'fuse', t, tx, ty, ringR } · boar { phase 'walk'|'aim'|'charge'|'rest', angle, t } · spiderling
//   왕거미: 적 목록의 kind 'queenSpider'와 거울 state.midboss { kind, state 'enter'|'walk'|'fanAim'|'fan'|'pullAim'|'pull'|'summon'|'recover',
//   timer(남은 초), timerMax, aim(각), phase2 }. 거미줄 덩이: 사건 spiderSpit→webLand(날아가는 동안) 또는 적 탄(from 'spider'|'queenSpider').
// 성능: 거미·새끼 거미·멧돼지·도깨비불은 종류·자세·프레임별로 한 번 구운 그림을 drawImage 한 번(+피격 흰빛). 왕거미는 몸 두 장을 굽고
//   다리 여덟만 프레임마다 선 두 번으로 긋는다(하나뿐이라 싸고, 자세마다 다리를 자유롭게 움직인다). 거미줄 판은 구운 그물 한 장.
//   이번 프레임에 그린 적은 기록 풀(할당 없음)에 담아 조명 위 레이어(눈·예고·왕관)에서 다시 쓴다.
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { glowSprite } from './particles.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { bxCrownSprite, bxEdgeSpot, bxEdgeBadge, bxEdgeBudget, bxWebShot } from './bestiaryFx.js';

const NB_PX = 2; // 굽기 해상도(월드 1단위당 픽셀)
const NB_INK = '#140f1f';
const NB_FRAMES = 8;
const NB_FLASH = 0.3; // 예고 문법 3: 발동 0.3초 전부터 흰 깜빡임
const NB_ELITE = 1.6; // 우두머리 몸 배율(큰 멧돼지)
// 설계 수치(§3.2). 코어 값이 상태에 있으면 그 값을 먼저 쓴다.
const NB_SPIT_AIM = 0.8;
const NB_WEB_R = 46;
const NB_WEB_LIFE = 7;
const NB_WEB_FADE = 1.6; // 끝나기 이만큼 전부터 옅어진다
const NB_WISP_BLINK = 0.7;
const NB_WISP_FUSE = 0.9;
const NB_WISP_RING = 60;
const NB_WISP_ALT = 22; // 도깨비불이 떠 있는 높이
const NB_BOAR_AIM = 0.9;
const NB_BOAR_RUN = 320 * 1.2; // 돌진 거리(속도 × 시간)
const NB_QUEEN_ART = 42; // 왕거미 그림 기준 반지름(코어 반지름이 다르면 그만큼 키운다)
const NB_QUEEN_ENTER = 1.4;
const NB_QUEEN_REACH = 340; // 실 당기기 사거리(코어 값이 없을 때)
const NB_QUEEN_LANE = 20; // 실 당기기 예고 띠 반폭(사건 width가 오면 그 값)
const NB_QUEEN_FAN_N = 5;
const NB_QUEEN_FAN_R = 220; // 부채 덩이가 떨어지는 거리(코어 값이 없을 때)
const NB_QUEEN_FAN_GAP = 0.25; // 부채 덩이 사이 각(다섯 개면 부채 전체 1.0라디안)
const NB_DUST_MAX = 3; // 한 프레임에 뿌리는 멧돼지 돌진 먼지 최대 수
const NB_TELE_REACH = 460; // 화면 밖 적의 예고를 그릴 거리(월드 단위, 화면 가장자리에서): 왕거미 실 사거리 430 · 멧돼지 돌진 띠 384보다 길게
const NB_GLOB_FLIGHT = 0.55; // 거미줄 덩이가 날아가는 시간(처음 한 번은 이 값, 그다음은 사건 사이를 재서 맞춘다)
const NB_KINDS = { spider: true, spiderling: true, wisp: true, boar: true, queenSpider: true };
const NB_DASH = [8, 7];
const NB_DASH_WEB = [3, 5];
const NB_NO_DASH = [];

// 두 수로 만드는 0~1 고정 난수(반짝임·자리를 할당 없이)
function nbHash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function nbCanvas(w, h, px) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  return { canvas, g };
}
function nbInk(g, fill, path, line = 1.2) {
  g.beginPath();
  path();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = line;
  g.strokeStyle = NB_INK;
  g.lineJoin = 'round';
  g.stroke();
}
function nbOval(g, x, y, rx, ry, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, TAU);
  g.fill();
}
// 초승달 무늬(밤거미 등): 바깥 곡선과 안쪽 곡선 두 개로
function nbCrescent(g, x, y, r, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(x + r * 0.35, y - r);
  g.quadraticCurveTo(x - r * 1.45, y, x + r * 0.35, y + r);
  g.quadraticCurveTo(x - r * 0.55, y, x + r * 0.35, y - r);
  g.fill();
}

// 그림 묶음: 자세 × 8프레임, 피격 흰 실루엣은 처음 맞을 때 굽는다. scale은 우두머리처럼 같은 그림을 크게 구울 때.
function nbSheet(w, h, foot, poses, draw, scale = 1) {
  return { w: w * scale, h: h * scale, foot: foot * scale, poses, draw, scale, frames: [], whites: [] };
}
function nbBake(sheet, pose, f) {
  const { canvas, g } = nbCanvas(sheet.w, sheet.h, NB_PX);
  g.translate(sheet.w / 2, sheet.foot);
  if (sheet.scale !== 1) g.scale(sheet.scale, sheet.scale);
  sheet.draw(g, pose, f);
  return canvas;
}
// 피격 흰 실루엣: 구운 그림을 한 번 찍고 흰색으로 덮는다(몸을 다시 그리지 않는다).
// 멧돼지 떼가 한꺼번에 맞는 3막에서 흰 그림을 처음 구울 때마다 벡터 몸 전체를 다시 그려 프레임이 튀었다(진짜 판 측정 p90)
function nbBakeWhite(sheet, pose, f) {
  const base = nbFrame(sheet, pose, f, false);
  const canvas = document.createElement('canvas');
  canvas.width = base.width;
  canvas.height = base.height;
  const g = canvas.getContext('2d');
  g.drawImage(base, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#fff8ec';
  g.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}
function nbFrame(sheet, pose, f, white) {
  const i = pose * NB_FRAMES + f;
  const list = white ? sheet.whites : sheet.frames;
  let c = list[i];
  if (!c) {
    c = white ? nbBakeWhite(sheet, pose, f) : nbBake(sheet, pose, f);
    list[i] = c;
  }
  return c;
}

// ── 밤거미(spider): 앞모습. 등에 옅은 초승달 무늬, 다리 여덟. pose 0 걷기, 1 겨눔(배를 치켜들고 앞다리를 든다), 2 뱉음(움찔) ──
const NB_SP_FOOT_X = [12.5, 16.5, 17.5, 14.5];
const NB_SP_FOOT_Y = [2.2, 0.4, -1.6, -3.6];
const NB_SP_KNEE_X = [9.5, 12.5, 13.5, 11];
const NB_SP_KNEE_Y = [-15, -17.5, -18, -16.5];
// 몸 높이(걷기는 프레임마다 살짝 출렁인다): 눈 자리 계산이 같은 값을 쓴다
function nbSpiderBob(pose, f) {
  if (pose === 2) return 1.4;
  if (pose === 1) return 0;
  return -Math.abs(Math.sin((f / NB_FRAMES) * TAU)) * 0.6;
}
function nbSpiderHeadY(pose, f) {
  return (pose === 1 ? -10.8 : pose === 2 ? -8.4 : -9.6) + nbSpiderBob(pose, f);
}
function nbSpiderLegs(g, pose, ph, by, width, color, joint) {
  g.beginPath();
  for (let i = 3; i >= 0; i--) {
    for (let s = -1; s <= 1; s += 2) {
      // 걷기: 대각 네 다리씩 번갈아 든다
      const wave = ph + ((i + (s > 0 ? 1 : 0)) % 2) * Math.PI;
      const lift = pose === 0 ? Math.max(0, Math.sin(wave)) * 2.6 : 0;
      const slide = pose === 0 ? Math.cos(wave) * 0.9 : 0;
      let fx = s * NB_SP_FOOT_X[i];
      let fy = NB_SP_FOOT_Y[i] - lift + slide;
      let kx = s * NB_SP_KNEE_X[i];
      let ky = NB_SP_KNEE_Y[i] - lift * 0.5 + by;
      if (pose === 1 && i === 0) {
        // 겨눔: 앞다리를 치켜들어 "뭔가 한다"가 먼저 읽힌다
        fx = s * 10.5;
        fy = -17 + by;
        kx = s * 12.5;
        ky = -23 + by;
      } else if (pose === 1) fx *= 1.05;
      if (pose === 2) {
        fx *= 1.12;
        ky += 2;
      }
      g.moveTo(s * 4.2, -9.6 + (i - 1.5) * 1.5 + by);
      g.lineTo(kx, ky);
      g.lineTo(fx, fy);
    }
  }
  g.strokeStyle = NB_INK;
  g.lineWidth = width;
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = width * 0.52;
  g.stroke();
  if (joint) {
    // 무릎 마디의 옅은 띠(다리가 어둠에 묻히지 않게)
    g.fillStyle = joint;
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      for (let s = -1; s <= 1; s += 2) {
        if (pose === 1 && i === 0) continue;
        const wave = ph + ((i + (s > 0 ? 1 : 0)) % 2) * Math.PI;
        const lift = pose === 0 ? Math.max(0, Math.sin(wave)) * 2.6 : 0;
        const kx = s * NB_SP_KNEE_X[i];
        const ky = NB_SP_KNEE_Y[i] - lift * 0.5 + by + (pose === 2 ? 2 : 0);
        g.moveTo(kx + 1, ky);
        g.arc(kx, ky, 1, 0, TAU);
      }
    }
    g.fill();
  }
}
function nbDrawSpider(g, pose, f) {
  const ph = (f / NB_FRAMES) * TAU;
  const by = nbSpiderBob(pose, f);
  g.fillStyle = 'rgba(3,6,12,0.4)';
  g.beginPath();
  g.ellipse(0, 0, 15, 4.2, 0, 0, TAU);
  g.fill();
  // 배(뒤): 겨눔이면 치켜들어 실젖을 내민다
  const ay = (pose === 1 ? -21.5 : pose === 2 ? -15.6 : -17) + by;
  const arx = pose === 1 ? 8.8 : 9.6;
  const ary = pose === 1 ? 9.4 : pose === 2 ? 7.4 : 8.2;
  const belly = g.createRadialGradient(-3, ay - 3.5, 0.8, 0, ay, arx * 1.15);
  belly.addColorStop(0, '#6a5a92');
  belly.addColorStop(0.55, '#33284f');
  belly.addColorStop(1, '#150f24');
  nbInk(g, belly, () => g.ellipse(0, ay, arx, ary, 0, 0, TAU), 1.4);
  g.strokeStyle = 'rgba(176,190,255,0.5)'; // 달빛 테
  g.lineWidth = 0.9;
  g.beginPath();
  g.ellipse(0, ay, arx - 1.4, ary - 1.4, 0, 3.55, 4.75);
  g.stroke();
  nbCrescent(g, -0.6, ay - 1.6, 4.2, 'rgba(240,232,200,0.9)');
  nbOval(g, -4.8, ay + 3.2, 1, 0.8, 'rgba(240,232,200,0.5)');
  nbOval(g, 4.8, ay + 3.2, 1, 0.8, 'rgba(240,232,200,0.5)');
  if (pose === 1) nbInk(g, '#dfe2f4', () => g.ellipse(0, ay - ary + 0.6, 2.2, 1.6, 0, 0, TAU), 0.8); // 실젖에 맺힌 실
  nbSpiderLegs(g, pose, ph, by, 2.5, '#40365c', 'rgba(150,140,190,0.8)');
  // 머리가슴
  const hy = nbSpiderHeadY(pose, f);
  const head = g.createRadialGradient(-2, hy - 2.4, 0.5, 0, hy, 7.4);
  head.addColorStop(0, '#5a4c7e');
  head.addColorStop(1, '#1a1330');
  nbInk(g, head, () => g.ellipse(0, hy, 6.4, 5.2, 0, 0, TAU), 1.3);
  // 작은 홑눈 넷(어두운 붉은 점). 발광 눈 둘은 조명 위에서.
  nbOval(g, -3.6, hy - 2.6, 0.7, 0.7, '#7a2a3a');
  nbOval(g, 3.6, hy - 2.6, 0.7, 0.7, '#7a2a3a');
  nbOval(g, -1.3, hy - 3.6, 0.6, 0.6, '#7a2a3a');
  nbOval(g, 1.3, hy - 3.6, 0.6, 0.6, '#7a2a3a');
  // 엄니
  const open = pose === 2 ? 1.2 : pose === 1 ? 0.6 : 0;
  for (let s = -1; s <= 1; s += 2) {
    nbInk(g, '#e8dcc0', () => {
      g.moveTo(s * 1.2, hy + 3.4);
      g.quadraticCurveTo(s * (2.8 + open), hy + 5.4, s * (1.4 + open * 0.6), hy + 7.6);
      g.lineTo(s * 0.6, hy + 4.2);
      g.closePath();
    }, 0.8);
  }
}

// ── 새끼 거미(spiderling): 작고 빠른 옅은 보랏빛 거미. 프레임마다 다리를 재게 놀린다 ──
function nbDrawSpiderling(g, pose, f) {
  const ph = (f / NB_FRAMES) * TAU;
  g.fillStyle = 'rgba(3,6,12,0.38)';
  g.beginPath();
  g.ellipse(0, 0, 7.5, 2.2, 0, 0, TAU);
  g.fill();
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    for (let s = -1; s <= 1; s += 2) {
      const wave = ph + ((i + (s > 0 ? 1 : 0)) % 2) * Math.PI;
      const lift = Math.max(0, Math.sin(wave)) * 1.4;
      const fx = s * [5.6, 7.4, 7.8, 6.4][i];
      const fy = [1, 0.2, -0.8, -1.8][i] - lift;
      g.moveTo(s * 1.8, -4.4 + (i - 1.5) * 0.7);
      g.lineTo(s * [4.4, 5.6, 6, 5][i], -8.2 - lift * 0.4);
      g.lineTo(fx, fy);
    }
  }
  g.strokeStyle = NB_INK;
  g.lineWidth = 1.7;
  g.stroke();
  g.strokeStyle = '#7a6c9a';
  g.lineWidth = 0.8;
  g.stroke();
  const body = g.createRadialGradient(-1, -9, 0.3, 0, -8, 4.6);
  body.addColorStop(0, '#b8a8d8');
  body.addColorStop(1, '#4a3e66');
  nbInk(g, body, () => g.ellipse(0, -8, 4, 3.4, 0, 0, TAU), 1);
  nbInk(g, '#3a2e52', () => g.ellipse(0, -4.6, 2.8, 2.3, 0, 0, TAU), 0.9);
  nbOval(g, -1.4, -8.8, 0.9, 0.7, 'rgba(255,250,236,0.5)');
}

// ── 도깨비불(wisp): 탁한 청록·보라 불꽃 몸에 하얀 심지, 잉크 테두리, 빈 눈구멍과 일그러진 입(발광 눈은 조명 위).
// 피오의 "도깨비 반딧불"(맑은 파란 불, 얼굴 없음)과 한눈에 갈리게: 색이 탁하고, 테두리와 얼굴이 있고, 눈이 붉다.
// pose 0 불꽃, 1 심지(동그랗게 뭉친 불덩이 + 머리의 하얀 심지). 원점 = 불꽃 밑동. 떠 있는 높이(NB_WISP_ALT)만큼 올려 그린다. ──
function nbFlame(g, cx, base, w, top, sway) {
  g.beginPath();
  g.moveTo(cx + sway, top);
  g.bezierCurveTo(cx + w * 0.35 + sway * 0.5, top + (base - top) * 0.35, cx + w, base - w * 1.1, cx + w * 0.8, base - w * 0.35);
  g.quadraticCurveTo(cx, base + w * 0.35, cx - w * 0.8, base - w * 0.35);
  g.bezierCurveTo(cx - w, base - w * 1.1, cx - w * 0.35 + sway * 0.5, top + (base - top) * 0.35, cx + sway, top);
  g.closePath();
}
function nbDrawWisp(g, pose, f) {
  const ph = (f / NB_FRAMES) * TAU;
  if (pose === 1) {
    // 심지: 불이 동그랗게 뭉치고 머리에 하얀 심지가 선다(심지 끝 불똥은 조명 위에서 깜빡인다)
    const halo = g.createRadialGradient(0, -12, 2, 0, -12, 15);
    halo.addColorStop(0, 'rgba(120,200,180,0.5)');
    halo.addColorStop(1, 'rgba(90,60,140,0)');
    g.fillStyle = halo;
    g.fillRect(-16, -28, 32, 30);
    const orb = g.createRadialGradient(-2.4, -14.4, 1, 0, -12, 10.5);
    orb.addColorStop(0, '#e8fff6');
    orb.addColorStop(0.4, '#5fb0a0');
    orb.addColorStop(1, '#4a2e78');
    g.fillStyle = orb;
    g.beginPath();
    g.arc(0, -12 + Math.sin(ph * 2) * 0.4, 9.6, 0, TAU);
    g.fill();
    g.strokeStyle = NB_INK;
    g.lineWidth = 1.3;
    g.stroke();
    g.strokeStyle = NB_INK; // 하얀 심지(잉크 테 + 흰 심)
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(0, -21.4);
    g.quadraticCurveTo(1.6, -24.4, 0.6, -27);
    g.stroke();
    g.strokeStyle = '#f4fff8';
    g.lineWidth = 1.3;
    g.stroke();
    // 겁먹은 얼굴: 눈구멍 둘과 동그란 입
    nbOval(g, -2.6, -13, 2, 2.3, 'rgba(16,10,30,0.75)');
    nbOval(g, 2.6, -13, 2, 2.3, 'rgba(16,10,30,0.75)');
    nbOval(g, 0, -8.6, 1.4, 1.2, 'rgba(16,10,30,0.8)');
    return;
  }
  const sway = Math.sin(ph) * 1.8;
  const lean = Math.sin(ph + 1.3) * 1.1;
  // 어깨의 작은 혀 둘(보라)이 엇갈려 일렁인다
  for (let s = -1; s <= 1; s += 2) {
    const k = Math.sin(ph * 2 + (s > 0 ? 1.7 : 0));
    nbFlame(g, s * 7.4, -9, 3.6, -20 - k * 2.2, s * 1.2);
    g.fillStyle = 'rgba(96,62,150,0.92)';
    g.fill();
    g.strokeStyle = NB_INK;
    g.lineWidth = 1;
    g.stroke();
  }
  // 겉불(탁한 보라) → 속불(탁한 청록) → 하얀 심
  nbFlame(g, 0, -2, 11.4, -40 + Math.sin(ph * 2) * 1.8, sway);
  g.fillStyle = 'rgba(86,56,140,0.95)';
  g.fill();
  g.strokeStyle = NB_INK;
  g.lineWidth = 1.4;
  g.stroke();
  nbFlame(g, lean * 0.4, -3.4, 8.6, -32 + Math.sin(ph * 2 + 1) * 1.4, sway * 0.7 + lean);
  g.fillStyle = 'rgba(70,150,134,0.95)';
  g.fill();
  nbFlame(g, lean * 0.5, -5, 4.6, -22 + Math.sin(ph * 2 + 2) * 1, sway * 0.4 + lean);
  g.fillStyle = 'rgba(232,255,246,1)';
  g.fill();
  // 하얀 심지(초 심지처럼 불 밑동에 선다)
  g.strokeStyle = '#f4fff8';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(lean * 0.5, -3);
  g.lineTo(lean * 0.5 + sway * 0.2, -9);
  g.stroke();
  // 얼굴: 빈 눈구멍 둘과 비뚤어진 웃음(도깨비)
  nbOval(g, -3.2, -16.6, 2.3, 2.7, 'rgba(16,10,30,0.72)');
  nbOval(g, 3.2, -16.6, 2.3, 2.7, 'rgba(16,10,30,0.72)');
  g.strokeStyle = 'rgba(16,10,30,0.8)';
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(-3.4, -10.6);
  g.quadraticCurveTo(-1.6, -8.4, 0, -10);
  g.quadraticCurveTo(1.6, -8.2, 3.6, -10.8);
  g.stroke();
}

// ── 멧돼지(boar): 옆모습(오른쪽을 본다). 뻣뻣한 갈기, 흰 엄니, 짧은 다리.
// pose 0 걷기, 1 겨눔(머리를 숙이고 앞발로 땅을 긁는다), 2 돌진(전속력, 귀를 젖힌다), 3 쉬기(헐떡임) ──
function nbBoarHeadDrop(pose) {
  return pose === 1 ? 4 : pose === 3 ? 5 : pose === 2 ? 2 : 0;
}
function nbBoarBob(pose, f) {
  const ph = (f / NB_FRAMES) * TAU;
  return pose === 0 ? Math.abs(Math.sin(ph)) * 1.2 : pose === 2 ? Math.abs(Math.sin(ph)) * 2.2 : pose === 3 ? Math.sin(ph) * 0.6 : 0;
}
function nbDrawBoar(g, pose, f) {
  const ph = (f / NB_FRAMES) * TAU;
  const bob = nbBoarBob(pose, f);
  const lean = pose === 1 ? -2.2 : pose === 2 ? 1.5 : 0;
  const drop = nbBoarHeadDrop(pose);
  g.fillStyle = 'rgba(3,6,12,0.42)';
  g.beginPath();
  g.ellipse(0, 0, 21, 4.8, 0, 0, TAU);
  g.fill();
  // 다리: 먼 쪽 짝(어둡게) → 몸 → 가까운 쪽 짝
  const leg = (x, phase, far) => {
    let hx = x;
    let lift = 0;
    if (pose === 0) {
      hx += Math.sin(ph + phase) * 3.4;
      lift = Math.max(0, Math.cos(ph + phase)) * 2.2;
    } else if (pose === 2) {
      // 질주: 앞다리 둘·뒷다리 둘이 함께 앞뒤로 쭉 뻗는다
      const front = x > 0;
      const k = Math.sin(ph + (front ? 0 : Math.PI));
      hx += k * 6.4;
      lift = Math.max(0, -k) * 3.4;
    } else if (pose === 1 && x > 0 && !far) {
      // 앞발로 땅을 긁는다
      hx += Math.sin(ph * 2) * 3.6 - 1.6;
      lift = Math.max(0, Math.sin(ph * 2)) * 2.6;
    }
    const top = -12 - bob + (x > 0 ? 0 : 0.5);
    g.strokeStyle = NB_INK;
    g.lineWidth = 5.2;
    g.beginPath();
    g.moveTo(x + lean * 0.4, top);
    g.lineTo(hx, -1.6 - lift);
    g.stroke();
    g.strokeStyle = far ? '#2a1f19' : '#4a382c';
    g.lineWidth = 3.2;
    g.stroke();
    nbOval(g, hx + 0.6, -1 - lift, 2.3, 1.3, '#141010');
  };
  leg(-8.6, Math.PI, true);
  leg(8.8, 0, true);
  // 몸통(통 모양)
  const bx = -2 + lean;
  const by = -18 - bob;
  const body = g.createRadialGradient(bx - 5, by - 6, 1, bx, by, 19);
  body.addColorStop(0, '#7a6050');
  body.addColorStop(0.55, '#4a382c');
  body.addColorStop(1, '#231915');
  nbInk(g, body, () => g.ellipse(bx, by, 17, 11, pose === 2 ? -0.06 : 0, 0, TAU), 1.6);
  // 배 아래 옅은 털
  nbOval(g, bx + 1, by + 7.4, 10, 2.4, 'rgba(150,120,96,0.35)');
  // 꼬리(돌진 땐 뒤로 곧게)
  g.strokeStyle = NB_INK;
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(bx - 16.4, by - 3);
  if (pose === 2) g.lineTo(bx - 22, by - 5);
  else g.quadraticCurveTo(bx - 21, by - 6 + (pose === 1 ? -3 : 0), bx - 19.4, by - 1);
  g.stroke();
  // 갈기: 등을 따라 뻣뻣한 털(어두운 톱니 + 끝이 옅다)
  g.beginPath();
  g.moveTo(bx - 14, by - 7.4);
  for (let i = 0; i <= 9; i++) {
    const x = bx - 14 + i * 2.6;
    const ridge = by - 9.4 - Math.sin((i / 9) * Math.PI) * 2.6;
    g.lineTo(x + 1.3, ridge - (i % 2 ? 2.8 : 4.6));
    g.lineTo(x + 2.6, ridge);
  }
  g.lineTo(bx + 11, by - 6);
  g.closePath();
  g.fillStyle = '#231a14';
  g.fill();
  g.strokeStyle = 'rgba(200,170,140,0.55)';
  g.lineWidth = 0.7;
  g.beginPath();
  for (let i = 0; i <= 9; i += 2) {
    const x = bx - 14 + i * 2.6 + 1.3;
    const ridge = by - 9.4 - Math.sin((i / 9) * Math.PI) * 2.6 - 4.2;
    g.moveTo(x, ridge);
    g.lineTo(x + 0.6, ridge + 2.2);
  }
  g.stroke();
  // 머리(쐐기꼴) + 주둥이 원판 + 엄니
  const hx = bx + 11;
  const hy = by - 2 + drop * 0.5;
  const head = g.createLinearGradient(hx, hy - 8, hx + 14, hy + 6);
  head.addColorStop(0, '#5a4434');
  head.addColorStop(1, '#2a1e18');
  nbInk(g, head, () => {
    g.moveTo(hx - 3, hy - 9);
    g.quadraticCurveTo(hx + 7, hy - 8 + drop * 0.4, hx + 14.4, hy - 1.6 + drop);
    g.lineTo(hx + 15, hy + 4.4 + drop);
    g.quadraticCurveTo(hx + 7, hy + 7.4 + drop * 0.5, hx - 2, hy + 6);
    g.closePath();
  }, 1.5);
  nbInk(g, '#b08a78', () => g.ellipse(hx + 14.8, hy + 1.4 + drop, 1.9, 3.1, 0, 0, TAU), 1);
  nbOval(g, hx + 15.2, hy + 0.4 + drop, 0.5, 0.6, '#3a2420');
  nbOval(g, hx + 15.2, hy + 2.4 + drop, 0.5, 0.6, '#3a2420');
  nbInk(g, '#f4ead0', () => {
    g.moveTo(hx + 10.4, hy + 4 + drop);
    g.quadraticCurveTo(hx + 14.6, hy + 3.6 + drop, hx + 13.6, hy - 2.6 + drop);
    g.quadraticCurveTo(hx + 12.4, hy + 2 + drop, hx + 10, hy + 2.4 + drop);
    g.closePath();
  }, 0.8);
  // 귀(돌진이면 뒤로 젖힌다)
  if (pose === 2) nbInk(g, '#3a2c22', () => { g.moveTo(hx - 1, hy - 8); g.lineTo(hx - 7.4, hy - 10.6); g.lineTo(hx - 2.2, hy - 5.4); g.closePath(); }, 1);
  else nbInk(g, '#3a2c22', () => { g.moveTo(hx - 1.6, hy - 8.4); g.lineTo(hx - 3.4, hy - 14.6); g.lineTo(hx + 2.4, hy - 8.2); g.closePath(); }, 1);
  // 눈구멍(발광 눈은 조명 위)
  nbOval(g, hx + 6.4, hy - 3.6 + drop * 0.7, 1.8, 1.3, '#120c0a');
  leg(-11.4, 0, false);
  leg(11.2, Math.PI, false);
  if (pose === 3) {
    // 쉬기: 벌린 입(헐떡임)
    g.strokeStyle = '#120c0a';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(hx + 9, hy + 5.6 + drop);
    g.lineTo(hx + 13.4, hy + 6.2 + drop);
    g.stroke();
  }
}
// 멧돼지 눈 자리(오른쪽을 볼 때, 발밑 기준): 그림과 같은 식
function nbBoarEye(pose, f, out) {
  const lean = pose === 1 ? -2.2 : pose === 2 ? 1.5 : 0;
  const drop = nbBoarHeadDrop(pose);
  const hx = -2 + lean + 11;
  const hy = -18 - nbBoarBob(pose, f) - 2 + drop * 0.5;
  out.x = hx + 6.4;
  out.y = hy - 3.6 + drop * 0.7;
  return out;
}

// ── 왕거미(queenSpider): 큰 배(금빛 왕관 무늬, 2단계에서 붉게 달아오른다) + 머리가슴(엄니) 두 장을 굽고 다리는 프레임마다 긋는다 ──
// 배·머리 원점 = 그 부분의 가운데. 기준 크기 반지름 42.
function nbDrawQueenAbdomen(g, hot) {
  const belly = g.createRadialGradient(-9, -10, 2, 0, 0, 34);
  belly.addColorStop(0, hot ? '#6a3a4a' : '#5a4a6e');
  belly.addColorStop(0.5, hot ? '#3a1a2a' : '#2e2440');
  belly.addColorStop(1, '#120c1a');
  nbInk(g, belly, () => g.ellipse(0, 0, 31, 26, 0, 0, TAU), 2.2);
  g.strokeStyle = hot ? 'rgba(255,150,120,0.45)' : 'rgba(176,190,255,0.45)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.ellipse(0, 0, 27.6, 22.6, 0, 3.5, 4.85);
  g.stroke();
  // 금빛 왕관 무늬(세 봉우리) + 양옆 점 줄
  const crown = hot ? '#ff7a3a' : '#e8c060';
  g.fillStyle = crown;
  g.beginPath();
  g.moveTo(-12, -2);
  g.lineTo(-13, -13);
  g.lineTo(-6, -7.6);
  g.lineTo(0, -17);
  g.lineTo(6, -7.6);
  g.lineTo(13, -13);
  g.lineTo(12, -2);
  g.quadraticCurveTo(0, 2.6, -12, -2);
  g.fill();
  g.strokeStyle = NB_INK;
  g.lineWidth = 1.1;
  g.stroke();
  g.fillStyle = hot ? '#ffe0a0' : '#fff2c0';
  for (const [x, y, r] of [[-13, -13, 1.7], [0, -17, 2], [13, -13, 1.7], [0, -4, 2.2]]) {
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  g.fillStyle = hot ? 'rgba(255,170,120,0.8)' : 'rgba(232,220,190,0.6)';
  for (let i = 0; i < 4; i++) {
    for (let s = -1; s <= 1; s += 2) {
      g.beginPath();
      g.arc(s * (17 - i * 1.6), 3 + i * 4.6, 1.5 - i * 0.18, 0, TAU);
      g.fill();
    }
  }
  if (hot) {
    // 2단계: 무늬 둘레로 달아오른 금(갈라진 틈)
    g.strokeStyle = 'rgba(255,110,60,0.75)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-20, 8); g.lineTo(-14, 12); g.lineTo(-16, 18);
    g.moveTo(20, 6); g.lineTo(15, 11); g.lineTo(18, 17);
    g.moveTo(-4, 12); g.lineTo(2, 16); g.lineTo(-1, 21);
    g.stroke();
  }
}
function nbDrawQueenHead(g, open) {
  const head = g.createRadialGradient(-6, -6, 1, 0, 0, 20);
  head.addColorStop(0, '#5a4c74');
  head.addColorStop(1, '#16101f');
  nbInk(g, head, () => g.ellipse(0, 0, 18.5, 14, 0, 0, TAU), 2);
  // 짧은 털 결
  g.strokeStyle = 'rgba(150,140,190,0.45)';
  g.lineWidth = 0.8;
  g.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = Math.PI + (i / 13) * Math.PI;
    const x = Math.cos(a) * 15;
    const y = Math.sin(a) * 11;
    g.moveTo(x, y);
    g.lineTo(x * 1.12, y * 1.16);
  }
  g.stroke();
  // 더듬이 다리(촉지) 둘
  for (let s = -1; s <= 1; s += 2) nbInk(g, '#2e2440', () => g.ellipse(s * 9, 9.6, 3.4, 4.6, s * 0.3, 0, TAU), 1.2);
  // 큰 엄니(벌리면 바깥으로)
  for (let s = -1; s <= 1; s += 2) {
    nbInk(g, '#efe2c2', () => {
      g.moveTo(s * 2.6, 8);
      g.quadraticCurveTo(s * (7 + open * 2.4), 13 + open, s * (3.4 + open * 2.2), 21 + open * 1.4);
      g.quadraticCurveTo(s * (3.2 + open), 14, s * 0.6, 10);
      g.closePath();
    }, 1.2);
    nbOval(g, s * (3.5 + open * 2.2), 20 + open * 1.4, 0.9, 0.9, '#fffaf0');
  }
}
// 왕거미 눈 무리: 큰 눈 둘 + 작은 눈 여섯(조명 위, 붉은 빛). 깊은 밤에는 더 붉게 따로 굽는다.
const nbQueenEyeCache = [null, null];
function nbQueenEyes(deep) {
  const key = deep ? 1 : 0;
  if (nbQueenEyeCache[key]) return nbQueenEyeCache[key];
  const { canvas, g } = nbCanvas(30, 18, 5);
  g.translate(15, 10);
  const main = deep ? '#ff2a3a' : '#ff3a5a';
  const spots = [[-4.6, 0, 3.2], [4.6, 0, 3.2], [-9.4, -2.6, 1.6], [9.4, -2.6, 1.6], [-2, -5.4, 1.5], [2, -5.4, 1.5], [-7.2, 3.6, 1.3], [7.2, 3.6, 1.3]];
  for (const [x, y, r] of spots) {
    const grad = g.createRadialGradient(x, y, 0, x, y, r * 2);
    grad.addColorStop(0, main);
    grad.addColorStop(0.4, `${main}99`);
    grad.addColorStop(1, `${main}00`);
    g.fillStyle = grad;
    g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
  }
  g.fillStyle = '#fff4fa';
  for (const [x, y, r] of spots) {
    g.beginPath();
    g.ellipse(x, y, r * 0.45, r * 0.52, 0, 0, TAU);
    g.fill();
  }
  nbQueenEyeCache[key] = canvas;
  return canvas;
}

// ── 거미줄 판(땅): 바퀴살 열 + 처진 고리 다섯 + 이슬. 반지름 50으로 한 번 굽고 r에 맞춰 늘린다(변형 둘) ──
const nbWebCache = [null, null];
function nbWebSprite(variant) {
  const v = variant ? 1 : 0;
  if (nbWebCache[v]) return nbWebCache[v];
  const R = 50;
  const { canvas, g } = nbCanvas(R * 2 + 4, R * 2 + 4, 3);
  g.translate(R + 2, R + 2);
  // 끈끈한 바탕(어둠 속에서도 "밟는 자리"가 읽히게)
  const base = g.createRadialGradient(0, 0, 4, 0, 0, R);
  base.addColorStop(0, 'rgba(120,110,170,0.32)');
  base.addColorStop(0.75, 'rgba(70,62,110,0.22)');
  base.addColorStop(1, 'rgba(40,34,70,0)');
  g.fillStyle = base;
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.fill();
  const spokes = 10;
  const rot = v ? 0.31 : 0.07;
  const path = () => {
    g.beginPath();
    for (let i = 0; i < spokes; i++) {
      const a = rot + (i / spokes) * TAU + (nbHash(i, v) - 0.5) * 0.12;
      g.moveTo(Math.cos(a) * 3, Math.sin(a) * 3);
      g.lineTo(Math.cos(a) * R * 0.97, Math.sin(a) * R * 0.97);
    }
    for (let ring = 1; ring <= 5; ring++) {
      const rr = R * (0.16 + ring * 0.165);
      for (let i = 0; i <= spokes; i++) {
        const a0 = rot + (i / spokes) * TAU;
        const a1 = rot + ((i + 1) / spokes) * TAU;
        const x0 = Math.cos(a0) * rr;
        const y0 = Math.sin(a0) * rr;
        if (i === 0) g.moveTo(x0, y0);
        if (i === spokes) break;
        // 바퀴살 사이에서 가운데 쪽으로 처진다
        const am = (a0 + a1) / 2;
        const sag = rr * 0.86;
        g.quadraticCurveTo(Math.cos(am) * sag, Math.sin(am) * sag, Math.cos(a1) * rr, Math.sin(a1) * rr);
      }
    }
  };
  path();
  g.strokeStyle = 'rgba(16,12,28,0.55)';
  g.lineWidth = 2.2;
  g.stroke();
  g.strokeStyle = 'rgba(226,230,255,0.82)';
  g.lineWidth = 0.95;
  g.stroke();
  // 이슬
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 16; i++) {
    const a = nbHash(i, 3 + v) * TAU;
    const d = (0.25 + nbHash(i, 5 + v) * 0.7) * R;
    g.beginPath();
    g.arc(Math.cos(a) * d, Math.sin(a) * d, 0.9 + nbHash(i, 9) * 0.6, 0, TAU);
    g.fill();
  }
  nbWebCache[v] = canvas;
  return canvas;
}
// 거미줄 덩이(날아가는 실 뭉치): 은빛 공 + 감긴 실
let nbGlobCache = null;
function nbGlobSprite() {
  if (nbGlobCache) return nbGlobCache;
  const { canvas, g } = nbCanvas(20, 20, 4);
  g.translate(10, 10);
  const ball = g.createRadialGradient(-2, -2, 0.5, 0, 0, 7);
  ball.addColorStop(0, '#ffffff');
  ball.addColorStop(0.5, '#d8dcf4');
  ball.addColorStop(1, '#8a86b8');
  g.fillStyle = ball;
  g.beginPath();
  g.arc(0, 0, 6, 0, TAU);
  g.fill();
  g.strokeStyle = NB_INK;
  g.lineWidth = 1;
  g.stroke();
  g.strokeStyle = 'rgba(110,104,160,0.85)';
  g.lineWidth = 0.7;
  g.beginPath();
  g.ellipse(0, 0, 5.4, 2.2, 0.5, 0, TAU);
  g.moveTo(4.2, -3.6);
  g.ellipse(0, 0, 2.4, 5.2, -0.4, 0, TAU);
  g.stroke();
  // 삐져나온 실 가닥
  g.strokeStyle = 'rgba(236,238,255,0.9)';
  g.beginPath();
  g.moveTo(5.4, 2); g.lineTo(8.6, 3.6);
  g.moveTo(-5, 3); g.lineTo(-8, 5.4);
  g.moveTo(-1, -6); g.lineTo(-2, -9);
  g.stroke();
  nbGlobCache = canvas;
  return canvas;
}

// ── 발광 눈 한 쌍(조명 위). renderer·bestiaryFx와 같은 문법. 깊은 밤에는 붉은 쪽으로 60% 섞은 색으로 따로 굽는다 ──
function nbEye(color, r, spread, slant) {
  return { color, r, spread, slant, c: null, cd: null, z: null, zd: null, deep: null };
}
const NB_EYE = {
  spider: nbEye('#ff3a5a', 1.9, 2.2, true),
  spiderling: nbEye('#ff5a6a', 1.1, 1.2, false),
  wisp: nbEye('#ff5a3a', 2.2, 3.2, false),
  wispFuse: nbEye('#ff8a4a', 2, 2.6, false),
  boar: nbEye('#ff6040', 2, 1.7, true),
};
function nbDeepColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c, t) => Math.round(c * 0.4 + t * 0.6);
  return `#${((1 << 24) | (mix((n >> 16) & 255, 255) << 16) | (mix((n >> 8) & 255, 42) << 8) | mix(n & 255, 42)).toString(16).slice(1)}`;
}
function nbEyeSprite(spec, sleep, deep) {
  const cached = deep ? (sleep ? spec.zd : spec.cd) : sleep ? spec.z : spec.c;
  if (cached) return cached;
  if (deep && !spec.deep) spec.deep = nbDeepColor(spec.color);
  const color = deep ? spec.deep : spec.color;
  const r = spec.r;
  const w = spec.spread * 2 + r * 4;
  const h = r * 4;
  const { canvas, g } = nbCanvas(w, h, 5);
  for (let side = -1; side <= 1; side += 2) {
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

// 그림 묶음(종류별). 큰 멧돼지(우두머리)는 같은 그리기 함수로 1.6배 해상도에 따로 굽는다(늘리지 않아 또렷하다).
const NB_SHEETS = {
  spider: nbSheet(50, 44, 33, 3, nbDrawSpider),
  spiderling: nbSheet(22, 18, 12, 1, nbDrawSpiderling),
  wisp: nbSheet(40, 50, 46, 2, nbDrawWisp),
  boar: nbSheet(72, 52, 44, 4, nbDrawBoar),
};
const NB_BIG_BOAR = nbSheet(72, 52, 44, 4, nbDrawBoar, NB_ELITE);
const NB_QUEEN_BODY = { belly: [null, null], bellyWhite: [null, null], head: [null, null], headWhite: [null, null] };
function nbQueenPart(part, variant, white) {
  const list = white ? NB_QUEEN_BODY[`${part}White`] : NB_QUEEN_BODY[part];
  if (list[variant]) return list[variant];
  const belly = part === 'belly';
  const w = belly ? 70 : 44;
  const h = belly ? 60 : 50;
  const { canvas, g } = nbCanvas(w, h, NB_PX);
  g.translate(w / 2, belly ? h / 2 : 18);
  if (belly) nbDrawQueenAbdomen(g, variant === 1);
  else nbDrawQueenHead(g, variant);
  if (white) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#fff8ec';
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  list[variant] = canvas;
  return canvas;
}
// 머리 높이(발에서 위로, 배율 1): 왕관·체력 막대 자리
const NB_HEAD = { spider: 30, spiderling: 12, wisp: 46, boar: 34, queenSpider: 96 };
// 기준 반지름: 코어 반지름이 이보다 크면 그림도 그만큼(최대 1.3배)
const NB_BASE_R = { spider: 14, spiderling: 7, wisp: 12, boar: 18 };

export function createNightBeasts({ ctx, camera, particles, sprites }) {
  const killCauses = new Set();
  let clock = 0;
  let busy = 0;
  let lastState = null;
  let deepNow = false;
  let killsThisFrame = 0;
  // 이번 프레임에 그린 적(조명 위 레이어에서 눈·예고·왕관을 같은 자리에 그린다)
  const recs = [];
  let recN = 0;
  // 그린 적 표(예고 패스가 '화면 밖이라 안 그린 적'을 가려낸다). 프레임마다 비운다
  const drawn = new Set();
  // 화면 밖 적의 예고용 임시 기록(그린 적 기록과 같은 모양)
  const scratch = { e: null, kind: '', pose: 0, f: 0, dir: 1, s: 1, k: 0, alt: 0, ox: 0 };
  // 적마다 렌더 쪽 시각 상태(상태는 건드리지 않는다)
  const vis = new WeakMap();
  // 날아가는 거미줄 덩이(사건 spiderSpit → webLand). 고정 슬롯 재사용.
  const globs = [];
  for (let i = 0; i < 16; i++) globs.push({ on: false, t: 0, dur: NB_GLOB_FLIGHT, x: 0, y: 0, tx: 0, ty: 0, h: 40, queen: false });
  let flight = NB_GLOB_FLIGHT; // 사건 사이를 재서 맞춘 비행 시간
  const flashes = [];
  for (let i = 0; i < 10; i++) flashes.push({ on: false, t: 0, dur: 1, x: 0, y: 0, r: 0, color: '#fff' });
  const spot = { x: 0, y: 0, angle: 0, d2: 0 };
  const eyeAt = { x: 0, y: 0 };

  function reset() {
    recN = 0;
    drawn.clear();
    for (const g of globs) g.on = false;
    for (const f of flashes) f.on = false;
    flight = NB_GLOB_FLIGHT;
    lastState = null;
  }

  function isDeep(state) {
    return Boolean(state && state.difficulty === 'deep');
  }

  // 판 시작 미리 굽기: 2막부터 나오는 적이라 판 시작 대기열 뒤쪽에 넣는다(첫 등장 프레임이 튀지 않게)
  function prewarm(state) {
    const deep = isDeep(state);
    for (const kind of ['spider', 'spiderling', 'wisp', 'boar']) {
      const sheet = NB_SHEETS[kind];
      for (let pose = 0; pose < sheet.poses; pose++) for (let f = 0; f < NB_FRAMES; f++) sprites.prewarm(() => { nbFrame(sheet, pose, f, false); });
    }
    sprites.prewarm(() => {
      nbWebSprite(0);
      nbWebSprite(1);
      nbGlobSprite();
      for (const key in NB_EYE) nbEyeSprite(NB_EYE[key], false, deep);
      // 왕거미 몸 조각(맞은 흰 조각까지: 네 장뿐이라 미리 굽는다, 첫 피격에 굽느라 멈칫하지 않게)
      for (const white of [false, true]) {
        nbQueenPart('belly', 0, white);
        nbQueenPart('belly', 1, white);
        nbQueenPart('head', 0, white);
        nbQueenPart('head', 1, white);
      }
      nbQueenEyes(deep);
      for (const color of ['#cfd8ff', '#8ad8c4', '#6ab8a8', '#ff5a3a', '#ff6a4a', '#fff4d0', '#ffe85a', '#e8ecff', '#b8a8ff', '#ff3a5a', '#d8c0a0', '#e8fff4', '#b48aff', '#e8e0ff', '#c8b8ff', '#ffc94a']) glowSprite(color);
      glowSprite('#9a7ac8', 128);
      glowSprite('#9a7ac8');
    });
  }

  function flash(x, y, r, dur, color) {
    let pick = flashes[0];
    for (const f of flashes) {
      if (!f.on) { pick = f; break; }
      if (f.t / f.dur > pick.t / pick.dur) pick = f;
    }
    pick.on = true;
    pick.t = 0;
    pick.dur = dur;
    pick.x = x;
    pick.y = y;
    pick.r = r;
    pick.color = color;
  }

  function takeGlob() {
    let pick = globs[0];
    for (const g of globs) {
      if (!g.on) return g;
      if (g.t / g.dur > pick.t / pick.dur) pick = g;
    }
    return pick;
  }
  function launchGlob(x, y, tx, ty, queen) {
    const g = takeGlob();
    g.on = true;
    g.t = 0;
    g.dur = flight;
    g.x = x;
    g.y = y;
    g.tx = tx;
    g.ty = ty;
    g.queen = queen;
    g.h = 30 + Math.min(60, Math.hypot(tx - x, ty - y) * 0.18);
    return g;
  }

  function findQueen(state) {
    if (!state) return null;
    for (const e of state.enemies) if (e.kind === 'queenSpider' && !e.dead) return e;
    return null;
  }
  // 왕거미 사건인가: kind가 붙어 오면 그대로, 없으면 지금 판의 중간 보스·막으로 가린다(2막 중간 보스 = 왕거미)
  function queenEvent(event, state) {
    if (!event.type.startsWith('midboss')) return false;
    if (event.kind) return event.kind === 'queenSpider';
    if (state && state.midboss && state.midboss.kind) return state.midboss.kind === 'queenSpider';
    return Boolean(findQueen(state)) || Boolean(state && state.act >= 2);
  }

  // ── 사건 → 연출 ──
  function handle(event, state) {
    const p = particles;
    const q = 1 - busy * 0.45;
    const n = count => Math.max(1, Math.round(count * q));
    if (queenEvent(event, state)) return handleQueen(event, state, n);
    switch (event.type) {
      case 'enemyKilled':
        if (!NB_KINDS[event.kind]) return false;
        killPuff(event, state);
        return true;
      case 'spiderSpit': {
        // 실젖에서 덩이가 튀어 나간다: 은빛 실 가루 + 작은 고리
        launchGlob(event.x, event.y - 20, event.tx ?? event.x, event.ty ?? event.y, false);
        p.burst(event.x, event.y - 22, n(5), { kind: 'dot', color: '#e8ecff', speed: 70, life: 0.35, size: 1.4 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - 22, size: 4, endSize: 16, life: 0.2, color: '#d8dcff', width: 2 });
        return true;
      }
      case 'webLand':
        landGlob(event.x, event.y, event.r || NB_WEB_R);
        return true;
      case 'wispBlink': {
        // 순간이동: 떠난 자리에 푸른 불티가 흩어진다(도착은 상태의 심지 고리가 보여 준다)
        p.burst(event.x, event.y - NB_WISP_ALT, n(12), { kind: 'spark', color: '#8ad8c4', speed: 150, life: 0.4, size: 2 });
        p.burst(event.x, event.y - NB_WISP_ALT, n(6), { kind: 'glow', color: '#6ab8a8', speed: 60, life: 0.5, size: 4, gravity: -60 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y - NB_WISP_ALT, size: 22, endSize: 4, life: 0.28, color: '#c8f0e4', width: 3 });
        return true;
      }
      case 'wispBoom': {
        const r = event.r || NB_WISP_RING;
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: r * 0.3, endSize: r * 1.1, life: 0.38, color: '#c8f0e4', width: 6 });
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: r * 0.2, endSize: r * 0.95, life: 0.3, color: '#ff8a5a', width: 3, delay: 0.04 });
        p.burst(event.x, event.y - 10, n(22), { kind: 'spark', color: '#8ad8c4', speed: 300, life: 0.45, size: 2.6 });
        p.burst(event.x, event.y - 10, n(10), { kind: 'spark', color: '#b48aff', speed: 240, life: 0.4, size: 2.2 });
        p.burst(event.x, event.y - 10, n(8), { kind: 'glow', color: '#e8fff4', speed: 140, life: 0.5, size: 6 });
        p.burst(event.x, event.y, n(8), { kind: 'smoke', color: 'rgba(54,40,80,0.45)', speed: 90, life: 0.7, size: 9, endSize: 18, additive: false, gravity: -30 });
        flash(event.x, event.y - 10, r * 2.4, 0.3, '#8ad8c4');
        addTrauma(camera, 0.22);
        return true;
      }
      case 'boarAim':
        // 앞발로 땅을 긁기 시작: 흙먼지 한 줌
        p.burst(event.x, event.y - 2, n(5), { kind: 'smoke', color: 'rgba(90,70,50,0.45)', speed: 50, life: 0.5, size: 5, endSize: 10, additive: false, gravity: -20 });
        return true;
      case 'boarCharge':
        return true;
      case 'boarHerd':
        // 멧돼지 떼가 들이닥친다: 그 자리에 흙먼지 구름(첫 떼는 땅울림까지). 화면 밖이면 먼지는 아끼고 땅울림만.
        if (event.x !== undefined && isOnScreen(camera, event.x, event.y, 80)) {
          p.burst(event.x, event.y - 6, n(14), { kind: 'smoke', color: 'rgba(96,76,56,0.5)', speed: 120, life: 0.9, size: 10, endSize: 24, additive: false, gravity: -20 });
        }
        if (event.first) addTrauma(camera, 0.2);
        return true;
      case 'eliteSpawn':
        // 큰 멧돼지 그림을 미리 굽기 대기열에 넣는다(금빛 고리 연출은 bestiaryFx가 이어서 한다)
        if (event.kind === 'boar') for (let pose = 0; pose < 4; pose++) for (let f = 0; f < NB_FRAMES; f++) sprites.prewarm(() => { nbFrame(NB_BIG_BOAR, pose, f, false); });
        return false;
      case 'enemySpawned':
        // 새끼 거미가 알에서 톡 튀어나온다(화면 안만)
        if (event.kind === 'spiderling' && isOnScreen(camera, event.x, event.y, 20)) {
          p.burst(event.x, event.y - 6, n(4), { kind: 'shard', color: '#e8e0f4', speed: 90, life: 0.4, size: 1.8, gravity: 300, spin: 8, additive: false });
          p.spawn({ kind: 'ring', x: event.x, y: event.y - 4, size: 3, endSize: 12, life: 0.22, color: '#c8b8ff', width: 1.6 });
        }
        return false;
      default:
        return false;
    }
  }

  function landGlob(x, y, r) {
    // 가장 가까운 날아가는 덩이를 내려앉힌다(사건 사이 시간을 재서 다음 덩이의 비행 시간을 맞춘다)
    let best = null;
    let bd = Infinity;
    for (const g of globs) {
      if (!g.on) continue;
      const d = (g.tx - x) ** 2 + (g.ty - y) ** 2;
      if (d < bd) { bd = d; best = g; }
    }
    if (best && bd < 90 * 90) {
      if (!best.queen) flight = clamp(flight * 0.5 + best.t * 0.5, 0.15, 0.9);
      best.on = false;
    }
    const p = particles;
    p.spawn({ kind: 'ring', x, y, size: r * 0.4, endSize: r * 1.05, life: 0.3, color: '#e0e4ff', width: 3 });
    p.burst(x, y - 4, Math.max(2, Math.round(7 * (1 - busy * 0.5))), { kind: 'dot', color: '#eef0ff', speed: 110, life: 0.35, size: 1.5, additive: false });
  }

  function handleQueen(event, state, n) {
    const p = particles;
    const q = findQueen(state);
    const x = event.x ?? (q ? q.x : camera.x);
    const y = event.y ?? (q ? q.y : camera.y);
    const v = q ? vis.get(q) : null;
    if (event.r > 0 && (event.type === 'midbossFanAim' || event.type === 'midbossFan')) queenWebR = event.r;
    if (event.width > 0 && event.type === 'midbossPullAim') queenPullW = event.width;
    switch (event.type) {
      case 'midbossFan':
        // 부채 덩이 다섯이 왕거미 배에서 과녁으로 날아간다(코어가 덩이를 적 탄으로 쏘면 그쪽 그림을 쓴다)
        if (Array.isArray(event.targets) && !hasWebShots(state)) {
          const s = q ? queenScale(q) : 1;
          for (const tg of event.targets) launchGlob(x, y - 50 * s, tg.x ?? tg.tx, tg.y ?? tg.ty, true);
          if (v) v.fanAt = clock;
        }
        return true;
      case 'midbossPull':
        if (v) {
          v.pullAt = clock;
          v.pullHit = Boolean(event.hit);
          v.pullEv = true;
        }
        return true;
      case 'midbossWarning':
        // 땅울림 + 하늘에서 은빛 거미줄 가닥이 늘어진다
        addTrauma(camera, 0.22);
        for (let i = 0; i < n(10); i++) {
          p.spawn({ kind: 'shard', x: camera.x + (Math.random() - 0.5) * camera.viewW, y: camera.y - camera.viewH * 0.45 + Math.random() * 50, vx: (Math.random() - 0.5) * 16, vy: 30 + Math.random() * 40, gravity: 40, drag: 0.8, size: 2 + Math.random() * 1.4, life: 2.4 + Math.random(), color: Math.random() < 0.5 ? '#dfe2f4' : '#9a94c0', spin: 3, additive: false, delay: Math.random() * 0.8 });
        }
        return true;
      case 'midbossSpawn':
        for (let i = 0; i < 3; i++) p.spawn({ kind: 'ring', x, y, size: 100, endSize: 34, life: 0.5, color: '#c8b8ff', width: 3, delay: i * 0.3 });
        addTrauma(camera, 0.15);
        return true;
      case 'midbossPhase2':
        addTrauma(camera, 0.55);
        addFlash(camera, 0.28, '#ff6a4a');
        p.burst(x, y - 50, n(36), { kind: 'spark', color: '#ff7a4a', speed: 340, life: 0.6, size: 2.6 });
        p.burst(x, y - 50, n(10), { kind: 'shard', color: '#3a2a4a', speed: 240, life: 0.8, size: 3, gravity: 320, spin: 9, additive: false });
        for (let i = 0; i < 3; i++) p.spawn({ kind: 'ring', x, y: y - 40, size: 30, endSize: 210, life: 0.7, color: '#ff5a3a', width: 6, delay: i * 0.12 });
        return true;
      case 'midbossKilled': {
        addTrauma(camera, 0.9);
        addFlash(camera, 0.55, '#fff0c0');
        p.burst(x, y - 46, n(60), { kind: 'spark', color: '#ffd27a', speed: 500, life: 0.9, size: 3 });
        p.burst(x, y - 46, n(30), { kind: 'shard', color: '#2e2440', speed: 360, life: 1.3, size: 3.6, gravity: 300, spin: 9, drag: 1.2, additive: false });
        p.burst(x, y - 46, n(12), { kind: 'shard', color: '#e8c060', speed: 300, life: 1.2, size: 3.4, gravity: 340, spin: 8, additive: false });
        p.burst(x, y - 40, n(16), { kind: 'dot', color: '#eef0ff', speed: 260, life: 1.4, size: 1.6, drag: 1.4, gravity: 40 });
        p.burst(x, y - 40, n(10), { kind: 'smoke', color: 'rgba(60,50,80,0.5)', speed: 150, life: 1.2, size: 16, endSize: 34, additive: false, gravity: -20 });
        p.spawn({ kind: 'ring', x, y, size: 30, endSize: 300, life: 0.8, color: '#ffd23f', width: 8 });
        flash(x, y - 40, 320, 0.7, '#fff0c0');
        return true;
      }
      case 'midbossLeave':
        p.burst(x, y - 30, n(14), { kind: 'smoke', color: 'rgba(60,50,80,0.5)', speed: 140, life: 0.9, size: 12, endSize: 26, additive: false, gravity: -30 });
        return true;
      default:
        // 부채·실 당기기·소환 예고 사건(이름은 코어가 정한다): 그림은 상태가 그리므로 작은 숨결만
        if (event.x !== undefined) p.burst(event.x, event.y - 40, n(6), { kind: 'dot', color: '#e0e4ff', speed: 90, life: 0.4, size: 1.6 });
        return true;
    }
  }

  // 처치 연출: 거미 = 보랏빛 껍질 + 은실 가루, 새끼 = 작은 톡, 도깨비불 = 푸른 불티(심지 중이면 꺼지는 연기), 멧돼지 = 털·흙먼지
  function killPuff(event, state) {
    const p = particles;
    const x = event.x;
    const y = event.y;
    if (event.cause === 'dissolve') {
      p.burst(x, y - 10, 3, { kind: 'shard', color: '#7a7090', speed: 50, life: 1, size: 2, gravity: 30, spin: 5, drag: 1.5, additive: false });
      return;
    }
    const many = ++killsThisFrame > 8;
    const q = (busy > 0.5 ? 0.55 : 1) * (many ? 0.4 : 1);
    const n = count => Math.max(1, Math.round(count * q));
    const big = event.elite ? 1.5 : 1;
    switch (event.kind) {
      case 'spider':
        p.burst(x, y - 14, n(8), { kind: 'shard', color: '#33284f', speed: 190, life: 0.7, size: 2.8 * big, gravity: 340, spin: 9, additive: false });
        p.burst(x, y - 14, n(6), { kind: 'dot', color: '#e8ecff', speed: 140, life: 0.6, size: 1.5, drag: 1.6 });
        p.burst(x, y - 14, n(6), { kind: 'spark', color: '#ff7a8a', speed: 180, life: 0.3, size: 2 });
        if (!many) flash(x, y - 12, 60, 0.16, '#c8b8ff');
        break;
      case 'spiderling':
        p.burst(x, y - 6, n(4), { kind: 'shard', color: '#4a3e66', speed: 120, life: 0.45, size: 1.8, gravity: 300, spin: 9, additive: false });
        p.burst(x, y - 6, n(3), { kind: 'spark', color: '#ff8a9a', speed: 110, life: 0.22, size: 1.5 });
        break;
      case 'wisp': {
        const v = vis.get(findAny(state, event.id));
        const fuse = v && v.phase === 'fuse';
        const yy = y - NB_WISP_ALT;
        if (fuse) {
          // 심지 중에 잡았다: 불이 꺼지며 연기(터지지 않았다는 것이 보이게)
          p.burst(x, yy, n(8), { kind: 'smoke', color: 'rgba(60,80,120,0.5)', speed: 60, life: 0.8, size: 7, endSize: 16, additive: false, gravity: -40 });
          p.spawn({ kind: 'ring', x, y, size: (v.ring || NB_WISP_RING) * 0.9, endSize: 8, life: 0.35, color: '#8ad8c4', width: 3 });
        } else {
          p.burst(x, yy, n(12), { kind: 'spark', color: '#8ad8c4', speed: 200, life: 0.4, size: 2.2 });
          p.burst(x, yy, n(5), { kind: 'glow', color: '#6ab8a8', speed: 70, life: 0.6, size: 5, gravity: -70 });
        }
        if (!many) flash(x, yy, 70, 0.2, '#6ab8a8');
        break;
      }
      case 'boar':
        p.burst(x, y - 16, n(10), { kind: 'shard', color: '#3a2c22', speed: 220, life: 0.8, size: 3.2 * big, gravity: 380, spin: 9, additive: false });
        p.burst(x, y - 16, n(6), { kind: 'shard', color: '#f4ead0', speed: 160, life: 0.6, size: 2, gravity: 360, spin: 10, additive: false });
        p.burst(x, y - 4, n(6), { kind: 'smoke', color: 'rgba(90,70,50,0.45)', speed: 80, life: 0.8, size: 10 * big, endSize: 20 * big, additive: false, gravity: -20 });
        p.burst(x, y - 16, n(10), { kind: 'spark', color: '#ff9a3c', speed: 240, life: 0.4, size: 2.4 });
        if (!many) {
          flash(x, y - 14, 90 * big, 0.2, '#ffb45a');
          addTrauma(camera, 0.12);
        }
        break;
      case 'queenSpider':
        // 큰 연출은 midbossKilled가 맡는다(이 사건만 오면 작게)
        p.burst(x, y - 40, n(24), { kind: 'shard', color: '#2e2440', speed: 300, life: 1, size: 3.2, gravity: 320, spin: 9, additive: false });
        break;
      default:
        break;
    }
  }
  function findAny(state, id) {
    if (!state || id === undefined) return null;
    for (const e of state.enemies) if (e.id === id) return e;
    return null;
  }

  // ── 갱신: 날아가는 덩이, 사건 빛, 적별 시각 상태(왕거미 착지·멧돼지 먼지·도깨비불 불티) ──
  function update(dt, state, busyNow = 0) {
    clock += dt;
    busy = busyNow;
    recN = 0;
    drawn.clear();
    killsThisFrame = 0;
    lastState = state;
    deepNow = isDeep(state);
    for (const g of globs) {
      if (!g.on) continue;
      g.t += dt;
      // 내려앉는 사건이 오지 않으면(코어가 덩이를 다르게 다룬다) 잠시 뒤 스스로 사라진다
      if (g.t > g.dur + 0.6) g.on = false;
    }
    for (const f of flashes) if (f.on && (f.t += dt) >= f.dur) f.on = false;
    if (!state) return;
    const rate = 1 - busy * 0.6;
    let dust = 0; // 이번 프레임 돌진 먼지 수(떼가 한꺼번에 돌진해도 먼지 입자가 쌓이지 않게)
    for (const e of state.enemies) {
      if (e.dead || !NB_KINDS[e.kind]) continue;
      if (e.kind === 'queenSpider') {
        updateQueen(e, state, dt);
        continue;
      }
      if (e.kind === 'boar') {
        const ph = e.phase;
        if (ph === 'charge' && dust < NB_DUST_MAX && Math.random() < dt * 26 * rate && isOnScreen(camera, e.x, e.y, 60)) {
          dust++;
          // 돌진 먼지: 뒤꿈치에서 흙먼지가 뒤로 흩날린다
          const a = typeof e.angle === 'number' ? e.angle : e.facing < 0 ? Math.PI : 0;
          const c = Math.cos(a);
          const s = Math.sin(a);
          particles.spawn({ kind: 'smoke', x: e.x - c * 16 + (Math.random() - 0.5) * 12, y: e.y + 1 - s * 10, vx: -c * 60 + (Math.random() - 0.5) * 30, vy: -s * 60 - 18, size: 6, endSize: 16, life: 0.55, color: 'rgba(96,76,56,0.45)', additive: false });
        } else if (ph === 'aim' && Math.random() < dt * 8 * rate && isOnScreen(camera, e.x, e.y, 40)) {
          const back = e.facing < 0 ? 1 : -1;
          particles.spawn({ kind: 'dot', x: e.x + back * 4 + (Math.random() - 0.5) * 6, y: e.y, vx: back * (40 + Math.random() * 40), vy: -40 - Math.random() * 30, gravity: 300, size: 1.8, life: 0.4, color: '#7a6450', additive: false });
        } else if (ph === 'rest' && Math.random() < dt * 2.4 * rate && isOnScreen(camera, e.x, e.y, 40)) {
          // 쉬기: 콧김
          const dir = e.facing < 0 ? -1 : 1;
          particles.spawn({ kind: 'smoke', x: e.x + dir * 22, y: e.y - 12, vx: dir * 24, vy: -14, size: 2.6, endSize: 7, life: 0.7, color: 'rgba(220,226,240,0.35)', additive: false });
        }
      } else if (e.kind === 'wisp') {
        let v = vis.get(e);
        if (!v) { v = nbVis(); vis.set(e, v); }
        v.phase = e.phase;
        v.ring = e.ringR || NB_WISP_RING;
        if (Math.random() < dt * 5 * rate && isOnScreen(camera, e.x, e.y, 30)) {
          particles.spawn({ kind: 'spark', x: e.x + (Math.random() - 0.5) * 10, y: e.y - NB_WISP_ALT - 10, vx: (Math.random() - 0.5) * 16, vy: -40 - Math.random() * 30, size: 1.8, life: 0.5, color: '#8ad8c4', drag: 1 });
        }
      }
      if (e.elite) {
        let v = vis.get(e);
        if (!v) { v = nbVis(); v.lag = e.hp / (e.maxHp || 1); vis.set(e, v); }
        const k = clamp(e.hp / (e.maxHp || 1), 0, 1);
        v.lag = v.lag > k ? Math.max(k, v.lag - dt * 0.6) : k;
      }
    }
  }
  function nbVis() {
    return { phase: '', ring: NB_WISP_RING, lag: 1, prev: '', ang: 0, cx: 0, cy: 0, s: 1, fanAt: -9, pullAt: -9, pullHit: false, pullEv: false };
  }

  function updateQueen(e, state, dt) {
    let v = vis.get(e);
    const st = queenState(e, state);
    if (!v) { v = nbVis(); v.prev = st; vis.set(e, v); }
    if (v.prev === 'enter' && st !== 'enter') {
      // 내려앉기 끝: 쿵(먼지·실 가루·보랏빛 충격 고리)
      addTrauma(camera, 0.7);
      particles.burst(e.x, e.y - 6, 20, { kind: 'smoke', color: 'rgba(60,50,80,0.5)', speed: 220, life: 0.9, size: 12, endSize: 26, additive: false });
      particles.burst(e.x, e.y - 30, 14, { kind: 'dot', color: '#e8ecff', speed: 240, life: 0.8, size: 1.8, drag: 1.4 });
      particles.spawn({ kind: 'ring', x: e.x, y: e.y, size: 20, endSize: 180, life: 0.6, color: '#c8b8ff', width: 7 });
      flash(e.x, e.y - 30, 200, 0.4, '#c8b8ff');
    }
    if (v.prev === 'fanAim' && st !== 'fanAim' && clock - v.fanAt > 0.3) {
      // 부채 덩이 다섯이 날아간다(사건 midbossFan이 없을 때만. 코어가 적 탄으로 쏘면 그쪽 그림을 쓴다)
      v.fanAt = clock;
      if (!hasWebShots(state)) {
        const tg = fanTargets(e, state);
        for (let i = 0; i < tg.n; i++) launchGlob(e.x, e.y - 50 * queenScale(e), tg.x[i], tg.y[i], true);
      }
    }
    if (v.prev !== 'pull' && st === 'pull' && clock - v.pullAt > 0.3) {
      v.pullAt = clock;
      v.pullHit = false;
      v.pullEv = false;
    }
    v.prev = st;
    if (queenPhase2(e, state) && Math.random() < dt * 5 * (1 - busy * 0.6)) {
      const s = queenScale(e);
      particles.spawn({ kind: 'spark', x: e.x + (Math.random() - 0.5) * 50 * s, y: e.y - 56 * s + (Math.random() - 0.5) * 30 * s, vx: (Math.random() - 0.5) * 30, vy: -60 - Math.random() * 40, size: 2, life: 0.5, color: '#ff7a4a', drag: 1 });
    }
  }

  // 왕거미 필드(적에 없으면 거울 state.midboss에서)
  function mirror(state) {
    const mb = state && state.midboss;
    return mb && mb.kind === 'queenSpider' ? mb : null;
  }
  function queenState(e, state) {
    if (e.state) return e.state;
    const mb = mirror(state);
    return (mb && mb.state) || 'walk';
  }
  function queenPhase2(e, state) {
    if (e.phase2 !== undefined) return Boolean(e.phase2);
    const mb = mirror(state);
    return Boolean(mb && mb.phase2);
  }
  const teleOut = { k: 0, left: 0 };
  function queenTele(e, state, dur) {
    const mb = mirror(state);
    const timer = e.timer ?? (mb ? mb.timer : 0) ?? 0;
    const max = e.timerMax || (mb && mb.timerMax) || dur;
    teleOut.k = clamp(1 - timer / max, 0, 1);
    teleOut.left = timer;
    return teleOut;
  }
  function queenAim(e, state) {
    let a = e.aim ?? (mirror(state) ? mirror(state).aim : undefined);
    if (a && typeof a === 'object') a = Math.atan2(a.y - e.y, a.x - e.x);
    if (typeof a !== 'number' || !Number.isFinite(a)) {
      const pl = state.player;
      a = Math.atan2(pl.y - e.y, pl.x - e.x);
    }
    return a;
  }
  function queenScale(e) {
    return clamp((e.radius || NB_QUEEN_ART) / NB_QUEEN_ART, 0.7, 1.6);
  }
  function hasWebShots(state) {
    const shots = state.enemyShots;
    if (!shots) return false;
    for (const s of shots) if (bxWebShot(s)) return true;
    return false;
  }
  // 부채 덩이가 떨어질 자리: 코어가 e.targets([{x,y}])를 주면 그대로, 없으면 겨눈 각 둘레 다섯 갈래(설계 가정)
  const fanOut = { n: 0, x: new Float32Array(8), y: new Float32Array(8), r: NB_WEB_R };
  let queenWebR = 0; // 사건으로 받은 왕거미 거미줄 판 반지름(2단계면 커진다)
  let queenPullW = NB_QUEEN_LANE;
  function fanTargets(e, state) {
    const list = e.targets || e.fanTargets;
    const big = queenPhase2(e, state);
    fanOut.r = queenWebR || e.webR || (big ? NB_WEB_R * 1.5 : NB_WEB_R * 1.13);
    if (Array.isArray(list) && list.length) {
      fanOut.n = Math.min(8, list.length);
      for (let i = 0; i < fanOut.n; i++) {
        fanOut.x[i] = list[i].x ?? list[i].tx;
        fanOut.y[i] = list[i].y ?? list[i].ty;
      }
      return fanOut;
    }
    const aim = queenAim(e, state);
    const count = e.fanCount || NB_QUEEN_FAN_N;
    const range = e.fanRange || NB_QUEEN_FAN_R;
    fanOut.n = Math.min(8, count);
    for (let i = 0; i < fanOut.n; i++) {
      const a = aim + (i - (fanOut.n - 1) / 2) * NB_QUEEN_FAN_GAP;
      const d = range * (1 - Math.abs(i - (fanOut.n - 1) / 2) * 0.06);
      fanOut.x[i] = e.x + Math.cos(a) * d;
      fanOut.y[i] = e.y + Math.sin(a) * d;
    }
    return fanOut;
  }

  // ── 조명: 겨누는 거미의 실 덩이, 도깨비불(차가운 불빛), 왕거미, 사건 빛 ──
  function addLights(lighting, state) {
    let wisps = 0;
    let boars = 0;
    for (let i = 0; i < recN; i++) {
      const r = recs[i];
      const e = r.e;
      if (r.kind === 'wisp') {
        // 구멍만(색 번짐은 조명 위 빛무리 스프라이트가 맡는다: 전체 해상도 가산 빛을 아낀다)
        if (wisps++ < 6) lighting.add(e.x, e.y - NB_WISP_ALT - 8, r.pose === 1 ? 64 : 50, 0.7);
      } else if (r.kind === 'spider' && r.pose === 1) {
        lighting.add(e.x, e.y - 22, 40, 0.5 + 0.4 * r.k);
      } else if (r.kind === 'boar' && r.pose === 1 && boars++ < 4) {
        // 겨누는 멧돼지는 몸이 드러나게(구멍만, 저해상도)
        lighting.add(e.x, e.y - 18 * r.s, 44 * r.s, 0.55);
      } else if (r.kind === 'queen') {
        // 몸이 보이게 어둠만 걷고, 색 빛은 옅게(진하면 배가 연보라로 바래 2단계 붉은 배가 안 읽혔다)
        lighting.add(e.x, e.y - 40 * r.s, 130 * r.s, 0.7, queenPhase2(e, state) ? '#ff5a3a' : '#b8a8ff', 0.07);
      } else if (e.elite) lighting.add(e.x, e.y - 20 * r.s, 60 + 30 * r.s, 0.6);
    }
    for (const f of flashes) {
      if (!f.on) continue;
      const k = 1 - f.t / f.dur;
      lighting.add(f.x, f.y, f.r, k, f.color, 0.22 * k);
    }
  }

  // ── 적 그리기(깊이 정렬 패스, 조명 아래) ──
  function note(e, kind, pose, f, dir, s, k, alt) {
    let r = recs[recN];
    if (!r) {
      r = { e: null, kind: '', pose: 0, f: 0, dir: 1, s: 1, k: 0, alt: 0, ox: 0 };
      recs[recN] = r;
    }
    r.e = e;
    r.kind = kind;
    r.pose = pose;
    r.f = f;
    r.dir = dir;
    r.s = s;
    r.k = k;
    r.alt = alt;
    r.ox = 0;
    recN++;
    drawn.add(e);
    return r;
  }

  function drawEnemy(e, t) {
    const kind = e.kind;
    if (!NB_KINDS[kind]) return false;
    if (kind === 'queenSpider') paintQueen(e, t);
    else if (kind === 'wisp') paintWispShadow(e, t);
    else paintCritter(e, t);
    return true;
  }

  function hitWhite(e) {
    return e.flash > 0 ? Math.min(1, e.flash * 12) : 0;
  }
  function bodyScale(e) {
    const base = NB_BASE_R[e.kind] || 14;
    const r = e.radius || base * (e.elite ? NB_ELITE : 1);
    return clamp(r / (base * (e.elite ? NB_ELITE : 1)), 1, 1.3);
  }
  // 단계 진행(0→1): 계약은 t = 그 단계에서 흐른 초
  function phaseK(e, dur) {
    return clamp((e.t || 0) / dur, 0, 1);
  }

  function paintCritter(e, t) {
    const kind = e.kind;
    const frozen = e.frozenUntil > t;
    const time = frozen ? e.id * 0.13 : clock + e.id * 0.13;
    let pose = 0;
    let rate = 10;
    let k = 0;
    let dir = e.facing < 0 ? -1 : 1;
    if (kind === 'spider') {
      pose = e.phase === 'aim' ? 1 : e.phase === 'spit' ? 2 : 0;
      rate = pose ? 6 : 11;
      if (pose === 1) k = phaseK(e, NB_SPIT_AIM);
      dir = 1; // 앞모습(좌우 대칭)
    } else if (kind === 'spiderling') rate = 20;
    else if (kind === 'boar') {
      pose = e.phase === 'aim' ? 1 : e.phase === 'charge' ? 2 : e.phase === 'rest' ? 3 : 0;
      rate = pose === 2 ? 16 : pose === 1 ? 7 : pose === 3 ? 5 : 9;
      if (pose === 1) k = phaseK(e, NB_BOAR_AIM);
      // 겨눔·돌진은 돌진 방향을 본다(옆모습이라 좌우만)
      if ((pose === 1 || pose === 2) && typeof e.angle === 'number') {
        const c = Math.cos(e.angle);
        if (Math.abs(c) > 0.05) dir = c < 0 ? -1 : 1;
      }
    }
    const f = Math.floor(time * rate) % NB_FRAMES;
    const s = bodyScale(e);
    const hk = e.flash > 0 ? Math.min(1, e.flash * 10) : 0;
    let sx = s * (1 + hk * 0.14);
    let sy = s * (1 - hk * 0.1);
    let ox = 0;
    if (!frozen) {
      if (k > 0) {
        // 예고 중 떨림(발동이 가까울수록 세다)
        ox += Math.sin(clock * 60 + e.id) * 1.2 * k;
        if (kind === 'spider') { sx *= 1 + 0.06 * k; sy *= 1 + 0.08 * k; }
      }
      if (e.tangledUntil > t) ox += Math.sin(clock * 55 + e.id) * 1.2;
    }
    if (e.burnUntil > t && Math.random() < 0.35) particles.spawn({ kind: 'spark', x: e.x + (Math.random() - 0.5) * (e.radius || 12), y: e.y - (e.radius || 12) * 0.8, vy: -60 - Math.random() * 40, vx: (Math.random() - 0.5) * 30, size: 2.2, life: 0.35, color: Math.random() < 0.5 ? '#ffb35c' : '#c9a2ff' });
    // 큰 멧돼지는 1.6배로 따로 구운 그림, 다른 우두머리(설계에 없지만 코어가 만들면)는 같은 그림을 늘린다
    const sheet = kind === 'boar' && e.elite ? NB_BIG_BOAR : NB_SHEETS[kind];
    const es = e.elite ? NB_ELITE : 1;
    const extra = sheet === NB_BIG_BOAR ? 1 : es;
    blit(nbFrame(sheet, pose, f, false), sheet, e.x + ox, e.y, dir, sx, sy, 1, extra);
    const white = hitWhite(e);
    if (white > 0) blit(nbFrame(sheet, pose, f, true), sheet, e.x + ox, e.y, dir, sx, sy, white, extra);
    const r = note(e, kind, pose, f, dir, s * es, k, 0);
    r.ox = ox;
  }

  // sheet 그림을 발밑 (x, y)에 그린다. extra = 그림 묶음 밖에서 더 키우는 배율(우두머리 큰 그림이 없을 때)
  function blit(canvas, sheet, x, y, dir, sx, sy, alpha, extra) {
    const w = sheet.w;
    const h = sheet.h;
    const kx = sx * extra;
    const ky = sy * extra;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    if (dir > 0 && kx === 1 && ky === 1) ctx.drawImage(canvas, x - w / 2, y - sheet.foot, w, h);
    else {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dir * kx, ky);
      ctx.drawImage(canvas, -w / 2, -sheet.foot, w, h);
      ctx.restore();
    }
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  // 도깨비불은 깊이 정렬 패스에 땅 그림자(푸른 빛 자국)만 남기고, 몸은 조명 위(drawWorld)에서 빛나게 그린다.
  function paintWispShadow(e, t) {
    const ph = e.phase;
    const pose = ph === 'fuse' ? 1 : 0;
    const time = e.frozenUntil > t ? e.id * 0.13 : clock + e.id * 0.13;
    const f = Math.floor(time * 12) % NB_FRAMES;
    const k = ph === 'blinkAim' ? phaseK(e, NB_WISP_BLINK) : ph === 'fuse' ? phaseK(e, e.fuse || NB_WISP_FUSE) : 0;
    ctx.fillStyle = 'rgba(3,6,12,0.3)';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y, 10, 3.4, 0, 0, TAU);
    ctx.fill();
    const r = note(e, 'wisp', pose, f, 1, bodyScale(e), k, NB_WISP_ALT);
    r.ox = 0;
  }

  // 왕거미: 그림자 → 배 → 다리 여덟(선) → 머리가슴. 예고·눈은 조명 위.
  function paintQueen(e, t) {
    const state = lastState;
    const st = queenState(e, state);
    const s = queenScale(e);
    let v = vis.get(e);
    if (!v) { v = nbVis(); v.prev = st; vis.set(e, v); }
    const hot = queenPhase2(e, state);
    const frozen = e.frozenUntil > t;
    const time = frozen ? 0 : clock;
    let alt = 0;
    let lift = 0; // 배를 치켜드는 정도
    let lunge = 0; // 몸을 앞으로 내미는 정도(아래쪽)
    let crouch = 0;
    let k = 0;
    let shake = 0;
    if (st === 'enter') {
      const tl = queenTele(e, state, NB_QUEEN_ENTER);
      alt = 320 * (1 - tl.k) * (1 - tl.k);
    } else if (st === 'fanAim' || st === 'pullAim') {
      k = queenTele(e, state, st === 'pullAim' ? 1 : 0.9).k;
      lift = 6 * k;
      shake = Math.sin(clock * 55) * 1.6 * k;
    } else if (st === 'fan' || st === 'pull') {
      lunge = 5;
    } else if (st === 'summon') {
      k = queenTele(e, state, 0.9).k;
      lift = 9 + Math.sin(clock * 9) * 2;
    } else if (st === 'recover') {
      crouch = 6;
    }
    if ((e.stun > 0 || e.stunned) && !frozen) shake += Math.sin(clock * 60) * 2;
    const hk = e.flash > 0 ? Math.min(1, e.flash * 10) : 0;
    const x = e.x + shake;
    const y = e.y - alt;
    // 그림자(내려오는 동안은 작고 옅게 시작해 커진다)
    const sh = alt > 0 ? clamp(1 - alt / 360, 0.3, 1) : 1;
    ctx.fillStyle = 'rgba(3,6,12,0.45)';
    ctx.globalAlpha = sh;
    ctx.beginPath();
    ctx.ellipse(e.x, e.y, 56 * s * sh, 15 * s * sh, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (alt > 0) {
      // 내려오는 실: 하늘(화면 위)에서 배 끝까지
      ctx.strokeStyle = 'rgba(226,230,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, camera.y - camera.viewH / 2 - 40);
      ctx.lineTo(x, y - 76 * s);
      ctx.stroke();
    }
    const breathe = st === 'walk' || st === 'recover' ? Math.sin(time * 3 + e.id) * 0.02 : 0;
    const bx = x;
    const bellyY = y + (-52 - lift + crouch) * s;
    const headY = y + (-30 + lunge + crouch * 0.8) * s;
    // 맞은 흰빛은 옅게(최대 0.3, 맞은 느낌은 몸 움찔 hk가 맡는다): 피오의 연사에 계속 맞으면 몸이 늘 하얗게 떠서
    // 2단계(붉은 배)와 예고 자세가 안 읽혔다(진짜 판 사진: 상한 0.55에서도 연보라로 떴다)
    const white = Math.min(0.3, hitWhite(e) * 0.4);
    // 배
    const belly = nbQueenPart('belly', hot ? 1 : 0, false);
    const bw = 70 * s * (1 + breathe + hk * 0.05 + (st === 'summon' ? 0.05 + 0.03 * Math.sin(clock * 9) : 0));
    const bh = 60 * s * (1 - breathe * 0.6 - hk * 0.04);
    ctx.drawImage(belly, bx - bw / 2, bellyY - bh / 2, bw, bh);
    if (white > 0) {
      ctx.globalAlpha = white;
      ctx.drawImage(nbQueenPart('belly', hot ? 1 : 0, true), bx - bw / 2, bellyY - bh / 2, bw, bh);
      ctx.globalAlpha = 1;
    }
    // 다리 여덟
    paintQueenLegs(bx, y, s, st, k, crouch, lunge, time, alt > 0);
    // 머리가슴(벌린 엄니: 겨눔·쏨)
    const open = st === 'fanAim' || st === 'pullAim' || st === 'fan' || st === 'pull' || st === 'summon' ? 1 : 0;
    const head = nbQueenPart('head', open, false);
    const hw = 44 * s;
    const hh = 50 * s;
    ctx.drawImage(head, bx - hw / 2, headY - 18 * s, hw, hh);
    if (white > 0) {
      ctx.globalAlpha = white;
      ctx.drawImage(nbQueenPart('head', open, true), bx - hw / 2, headY - 18 * s, hw, hh);
      ctx.globalAlpha = 1;
    }
    v.cx = bx;
    v.cy = headY;
    v.s = s;
    const r = note(e, 'queen', open, 0, 1, s, k, alt);
    r.ox = shake;
  }

  // 왕거미 다리: 뿌리(머리가슴 옆) → 무릎(높이) → 발(땅). 걷기는 대각 네 다리씩, 겨눔은 앞다리를 치켜든다.
  const NB_QL_KX = [34, 44, 46, 40];
  const NB_QL_KY = [-52, -60, -60, -54];
  const NB_QL_FX = [44, 58, 62, 52];
  const NB_QL_FY = [6, 2, -4, -10];
  function paintQueenLegs(x, y, s, st, k, crouch, lunge, time, hanging) {
    const ph = time * 7;
    ctx.beginPath();
    for (let i = 3; i >= 0; i--) {
      for (let side = -1; side <= 1; side += 2) {
        const wave = ph + ((i + (side > 0 ? 1 : 0)) % 2) * Math.PI;
        const walking = st === 'walk';
        const liftL = walking ? Math.max(0, Math.sin(wave)) * 6 : 0;
        const slide = walking ? Math.cos(wave) * 2.4 : 0;
        let kx = NB_QL_KX[i];
        let ky = NB_QL_KY[i] + crouch * 1.3 - liftL * 0.5;
        let fx = NB_QL_FX[i];
        let fy = NB_QL_FY[i] - liftL + slide;
        if (hanging) {
          // 실에 매달려 내려올 때: 다리를 오므린다
          kx *= 0.62;
          ky = -44 - i * 2;
          fx *= 0.42;
          fy = -20 - i * 3;
        } else if ((st === 'fanAim' || st === 'pullAim') && i === 0) {
          // 앞다리를 높이 치켜든다(발동이 가까울수록 더)
          kx = 30;
          ky = -64 - 10 * k;
          fx = 40 + 4 * k;
          fy = -56 - 14 * k;
        } else if ((st === 'fan' || st === 'pull') && i === 0) {
          kx = 34;
          ky = -48;
          fx = 46;
          fy = 10;
        } else if (st === 'summon') {
          kx *= 1.06;
          fx *= 1.08;
        } else if (st === 'recover') {
          fx *= 0.9;
        }
        const rx = side * 12 * s;
        const ry = (-27 + (i - 1.5) * 4 + lunge + crouch * 0.8) * s;
        ctx.moveTo(x + rx, y + ry);
        ctx.lineTo(x + side * kx * s, y + ky * s);
        ctx.lineTo(x + side * fx * s, y + fy * s);
      }
    }
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = NB_INK;
    ctx.lineWidth = 5.6 * s;
    ctx.stroke();
    ctx.strokeStyle = '#3e3456';
    ctx.lineWidth = 3.2 * s;
    ctx.stroke();
    // 마디 띠(무릎): 옅은 금빛 고리
    ctx.fillStyle = '#c8b070';
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      for (let side = -1; side <= 1; side += 2) {
        if (hanging) continue;
        const raised = (st === 'fanAim' || st === 'pullAim') && i === 0;
        const walking = st === 'walk';
        const wave = ph + ((i + (side > 0 ? 1 : 0)) % 2) * Math.PI;
        const liftL = walking ? Math.max(0, Math.sin(wave)) * 6 : 0;
        const kx = raised ? 30 : NB_QL_KX[i] * (st === 'summon' ? 1.06 : 1);
        const ky = raised ? -64 - 10 * k : NB_QL_KY[i] + crouch * 1.3 - liftL * 0.5;
        ctx.moveTo(x + side * kx * s + 1.8 * s, y + ky * s);
        ctx.arc(x + side * kx * s, y + ky * s, 1.8 * s, 0, TAU);
      }
    }
    ctx.fill();
  }

  // ── 땅(조명 아래, 인물보다 먼저): 거미줄 판 ──
  function drawUnder(state) {
    const webs = state.webs;
    if (!webs || !webs.length) return;
    for (const w of webs) {
      const r = w.r || NB_WEB_R;
      if (!isOnScreen(camera, w.x, w.y, r)) continue;
      const a = webAlpha(w);
      if (a <= 0.01) continue;
      const age = w.t || 0;
      // 내려앉는 순간 살짝 퍼진다
      const grow = age < 0.22 ? 0.7 + 0.3 * easeOutCubic(age / 0.22) : 1;
      const R = r * grow * (52 / 50);
      ctx.globalAlpha = a;
      ctx.drawImage(nbWebSprite((w.id ?? Math.round(w.x)) & 1), w.x - R, w.y - R, R * 2, R * 2);
    }
    ctx.globalAlpha = 1;
  }
  function webAlpha(w) {
    const life = w.life || NB_WEB_LIFE;
    const left = life - (w.t || 0);
    return clamp(left / NB_WEB_FADE, 0, 1) * (left < NB_WEB_FADE && Math.floor(clock * 6) % 2 && left < 0.7 ? 0.6 : 1);
  }

  // ── 조명 위(탄 아래): 거미줄 반짝임·발 묶임 실·도깨비불 몸·멧돼지 우두머리 고리 ──
  function drawWorld(state) {
    const webs = state.webs;
    if (webs && webs.length) {
      ctx.globalCompositeOperation = 'lighter';
      const sheen = glowSprite('#cfd8ff');
      const dew = glowSprite('#e8ecff');
      for (const w of webs) {
        const r = w.r || NB_WEB_R;
        if (!isOnScreen(camera, w.x, w.y, r)) continue;
        const a = webAlpha(w);
        if (a <= 0.01) continue;
        // 어둠 속에서도 판이 보이게 옅은 은빛 + 이슬 몇 점이 번갈아 반짝인다
        ctx.globalAlpha = 0.16 * a;
        ctx.drawImage(sheen, w.x - r, w.y - r, r * 2, r * 2);
        for (let i = 0; i < 4; i++) {
          const tw = (clock * 0.9 + nbHash(i, w.x) + i * 0.25) % 1;
          if (tw > 0.3) continue;
          const da = nbHash(i, w.y) * TAU;
          const dd = (0.3 + nbHash(i + 7, w.x) * 0.6) * r;
          const sz = 5 * Math.sin((tw / 0.3) * Math.PI);
          ctx.globalAlpha = 0.9 * a;
          ctx.drawImage(dew, w.x + Math.cos(da) * dd - sz, w.y + Math.sin(da) * dd - sz, sz * 2, sz * 2);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      drawStuck(state, webs);
    }
    // 도깨비불 몸(빛나는 것이라 어둠 위에 그린다)
    for (let i = 0; i < recN; i++) {
      const r = recs[i];
      if (r.kind === 'wisp') paintWisp(r, state);
      else if (r.e.elite) paintEliteRing(r);
    }
  }

  // 거미줄 위의 피오·줄 주민: 발에서 판으로 끈적한 실 가닥이 늘어진다("밟으면 느려진다"가 보이게)
  function drawStuck(state, webs) {
    const pl = state.player;
    ctx.lineCap = 'round';
    stuckOne(pl.x, pl.y, webs, 5, 1.2);
    let n = 0;
    for (const v of state.line) {
      if (n >= 8) break;
      if (stuckOne(v.x, v.y, webs, 2, 0.75)) n++;
    }
  }
  function stuckOne(x, y, webs, count, scale) {
    let web = null;
    for (const w of webs) {
      const r = (w.r || NB_WEB_R) * 0.96;
      if ((x - w.x) ** 2 + (y - w.y) ** 2 < r * r && webAlpha(w) > 0.2) { web = w; break; }
    }
    if (!web) return false;
    const a = webAlpha(web);
    for (let i = 0; i < count; i++) {
      // 실 끝은 판 가운데 쪽(뒤)에서 당긴다: 출렁이며 늘어난다
      const ang = Math.atan2(web.y - y, web.x - x) + (i - (count - 1) / 2) * 0.7;
      const len = (16 + 9 * Math.sin(clock * 5 + i * 1.7)) * scale;
      const fx = x + (i - (count - 1) / 2) * 4 * scale;
      const fy = y - 1;
      const ex = fx + Math.cos(ang) * len;
      const ey = fy + Math.sin(ang) * len * 0.7 + 3;
      const sag = 4 + 2 * Math.sin(clock * 7 + i);
      ctx.beginPath();
      ctx.moveTo(fx, fy - 2);
      ctx.quadraticCurveTo((fx + ex) / 2, (fy + ey) / 2 + sag, ex, ey);
      ctx.strokeStyle = 'rgba(20,14,34,0.55)';
      ctx.lineWidth = 2.8 * scale;
      ctx.globalAlpha = a;
      ctx.stroke();
      ctx.strokeStyle = '#f4f4ff';
      ctx.lineWidth = 1.4 * scale;
      ctx.stroke();
    }
    // 발목에 감긴 실 고리
    ctx.globalAlpha = 0.85 * a;
    ctx.strokeStyle = '#e8ecff';
    ctx.lineWidth = 1.4 * scale;
    ctx.beginPath();
    ctx.ellipse(x, y - 1, 9 * scale, 3 * scale, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return true;
  }

  function paintWisp(r, state) {
    const e = r.e;
    const ph = e.phase;
    const bob = Math.sin(clock * 2.6 + e.id) * 2.4;
    const s = r.s;
    const sheet = NB_SHEETS.wisp;
    let alpha = 1;
    let sx = s;
    let sy = s;
    if (ph === 'blinkAim') {
      // 사라지려는 몸: 가늘어지며 깜빡인다
      const k = r.k;
      alpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(clock * (20 + 30 * k)));
      sx *= 1 - 0.3 * k;
      sy *= 1 + 0.2 * k;
    } else if (ph === 'fuse') {
      const k = r.k;
      const pulse = 1 + (0.06 + 0.1 * k) * Math.sin(clock * (14 + 26 * k));
      sx *= pulse;
      sy *= pulse;
    }
    const x = e.x;
    const y = e.y - NB_WISP_ALT + bob;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (ph === 'fuse' ? 0.55 : 0.4) * alpha;
    const halo = glowSprite('#9a7ac8', 128);
    const hs = (ph === 'fuse' ? 30 : 26) * s;
    ctx.drawImage(halo, x - hs, y - 14 * s - hs, hs * 2, hs * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    blit(nbFrame(sheet, r.pose, r.f, false), sheet, x, y, 1, sx, sy, alpha, 1);
    const white = hitWhite(e);
    if (white > 0) blit(nbFrame(sheet, r.pose, r.f, true), sheet, x, y, 1, sx, sy, white * 0.8, 1);
    r.alt = NB_WISP_ALT - bob;
    if (ph === 'fuse') {
      // 심지 불똥(머리 위에서 깜빡인다)
      const fl = 0.6 + 0.4 * Math.sin(clock * 40 + e.id);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fl;
      ctx.drawImage(glowSprite('#ffe85a'), x - 6, y - 33 * s - 6, 12, 12);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (ph === 'blinkAim' && e.tx !== undefined) {
      // 도착할 자리: 흐린 불꽃이 떠오르며 짙어진다(예고)
      const k = r.k;
      const gx = e.tx;
      const gy = e.ty - NB_WISP_ALT + Math.sin(clock * 3 + e.id) * 2;
      ctx.globalAlpha = 0.18 + 0.5 * k;
      blit(nbFrame(sheet, 0, (r.f + 3) % NB_FRAMES, false), sheet, gx, gy, 1, s * (0.7 + 0.3 * k), s * (0.7 + 0.3 * k), 1, 1);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + 0.35 * k;
      ctx.drawImage(glowSprite('#9a7ac8'), gx - 20, gy - 30, 40, 40);
      // 흰 심지 불씨가 먼저 켜진다(어두운 몸은 어둠에 묻혀 안 보였다: 도깨비불의 표식인 흰 심지로 "여기 나타난다"를 읽힌다)
      ctx.globalAlpha = 0.3 + 0.6 * k;
      ctx.drawImage(glowSprite('#e8fff4'), gx - 7, gy - 33 * s - 7, 14, 14);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // 큰 멧돼지 발밑 금빛 고리(bestiaryFx 우두머리와 같은 문법)
  function paintEliteRing(r) {
    const e = r.e;
    const rad = (e.radius || 18 * NB_ELITE) * 1.25;
    const pulse = 0.75 + 0.25 * Math.sin(clock * 4 + e.id);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.28 * pulse;
    ctx.drawImage(glowSprite('#ffc94a'), e.x - rad * 1.4, e.y - rad * 0.6, rad * 2.8, rad * 1.2);
    ctx.globalAlpha = 0.7 * pulse;
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(e.x, e.y, rad, rad * 0.36, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // ── 적 탄: 날아가는 거미줄 덩이(사건으로 띄운 것 + 적 탄 목록의 거미줄) ──
  function drawShots(state) {
    const glob = nbGlobSprite();
    for (const g of globs) {
      if (!g.on) continue;
      const k = clamp(g.t / g.dur, 0, 1);
      const x = g.x + (g.tx - g.x) * k;
      const gy = g.y + (g.ty - g.y) * k;
      const h = Math.sin(k * Math.PI) * g.h + (1 - k) * 18;
      if (!isOnScreen(camera, x, gy - h, 30)) continue;
      // 땅 그림자(떨어질 자리 쪽으로 따라간다)
      ctx.fillStyle = 'rgba(3,6,12,0.3)';
      ctx.beginPath();
      ctx.ellipse(x, gy, 5, 1.8, 0, 0, TAU);
      ctx.fill();
      // 뒤로 끌리는 실(입에서 이어진 가닥이 가늘어진다)
      const k0 = Math.max(0, k - 0.25);
      const x0 = g.x + (g.tx - g.x) * k0;
      const y0 = g.y + (g.ty - g.y) * k0 - (Math.sin(k0 * Math.PI) * g.h + (1 - k0) * 18);
      ctx.strokeStyle = 'rgba(232,236,255,0.7)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x, gy - h);
      ctx.stroke();
      const sz = g.queen ? 13 : 11;
      ctx.save();
      ctx.translate(x, gy - h);
      ctx.rotate(clock * 6 + g.tx);
      ctx.drawImage(glob, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
    const shots = state.enemyShots;
    if (!shots || !shots.length) return;
    for (const s of shots) {
      if (!bxWebShot(s) || !isOnScreen(camera, s.x, s.y, 20)) continue;
      ctx.fillStyle = 'rgba(3,6,12,0.3)';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 5, 1.8, 0, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.translate(s.x, s.y - 14);
      ctx.rotate(clock * 6 + (s.id || 0));
      ctx.drawImage(glob, -6, -6, 12, 12);
      ctx.restore();
    }
  }

  // ── 예고(맨 위 월드 레이어, 피오 반투명 실루엣보다 먼저) ──
  function drawTele(state) {
    const blinkOn = Math.floor(clock * 16) % 2 === 0;
    for (let i = 0; i < recN; i++) teleOne(recs[i], state, blinkOn);
    // 몸이 화면 밖이라 안 그린 적도 예고는 그린다(왕거미 부채 과녁·실 띠, 멧돼지 돌진 띠, 거미줄 과녁이 화면 안으로 들어온다).
    // 기존 문법(renderer의 깨물이 노림선·장판)도 적이 보이는지와 상관없이 그린다. 예고가 닿을 수 있는 거리 안만 본다.
    for (const e of state.enemies) {
      if (e.dead || drawn.has(e) || !NB_KINDS[e.kind] || !teleBusy(e)) continue;
      if (!isOnScreen(camera, e.x, e.y, NB_TELE_REACH)) continue;
      teleOne(teleScratch(e), state, blinkOn);
    }
  }
  function teleOne(r, state, blinkOn) {
    const e = r.e;
    if (r.kind === 'spider' && r.pose === 1) teleSpit(e, r, blinkOn);
    else if (r.kind === 'wisp' && e.phase === 'fuse') teleFuse(e, r, blinkOn);
    else if (r.kind === 'wisp' && e.phase === 'blinkAim') teleBlink(e, r);
    else if (r.kind === 'boar' && r.pose === 1) teleBoar(e, r, blinkOn);
    else if (r.kind === 'queen') teleQueen(e, state, blinkOn);
  }
  function teleBusy(e) {
    const ph = e.phase;
    if (e.kind === 'spider') return ph === 'aim';
    if (e.kind === 'wisp') return ph === 'fuse' || ph === 'blinkAim';
    if (e.kind === 'boar') return ph === 'aim';
    return e.kind === 'queenSpider';
  }
  // drawEnemy가 채우는 값과 같은 셈(진행 k·몸 배율). 화면 밖이라 떨림(ox)은 없다
  function teleScratch(e) {
    const r = scratch;
    r.e = e;
    r.ox = 0;
    r.f = 0;
    r.dir = 1;
    r.alt = 0;
    r.pose = 0;
    r.k = 0;
    r.s = bodyScale(e) * (e.elite ? NB_ELITE : 1);
    if (e.kind === 'spider') {
      r.kind = 'spider';
      r.pose = 1;
      r.k = phaseK(e, NB_SPIT_AIM);
    } else if (e.kind === 'wisp') {
      r.kind = 'wisp';
      r.alt = NB_WISP_ALT;
      r.k = e.phase === 'blinkAim' ? phaseK(e, NB_WISP_BLINK) : phaseK(e, e.fuse || NB_WISP_FUSE);
    } else if (e.kind === 'boar') {
      r.kind = 'boar';
      r.pose = 1;
      r.k = phaseK(e, NB_BOAR_AIM);
    } else r.kind = 'queen';
    return r;
  }

  // 은빛 거미줄 과녁: 채움이 차오르고 그물 무늬가 짙어진다(빨강이 아니다: 다치지 않고 느려지는 자리)
  function webTarget(x, y, r, k, white) {
    ctx.fillStyle = white ? 'rgba(255,255,255,0.35)' : 'rgba(200,196,255,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.25 + 0.55 * k;
    const R = r * (0.4 + 0.6 * k) * (52 / 50);
    ctx.drawImage(nbWebSprite(1), x - R, y - R, R * 2, R * 2);
    ctx.globalAlpha = 1;
    // 어두운 밑줄은 실선(점선 긋기는 비싸다), 밝은 줄만 점선으로 흐른다
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.strokeStyle = 'rgba(16,10,30,0.5)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.setLineDash(NB_DASH_WEB);
    ctx.lineDashOffset = -clock * 30;
    ctx.strokeStyle = white ? '#ffffff' : '#dcdcff';
    ctx.lineWidth = white ? 3.4 : 2.4;
    ctx.stroke();
    ctx.setLineDash(NB_NO_DASH);
  }
  // 거미 배에서 과녁까지 포물선 점선(덩이가 날아갈 길)
  function lobPath(x0, y0, x1, y1, h, k) {
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2 - h;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.strokeStyle = 'rgba(16,10,30,0.4)';
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.setLineDash(NB_DASH);
    ctx.lineDashOffset = -clock * 40;
    ctx.strokeStyle = '#e2e4ff';
    ctx.globalAlpha = 0.35 + 0.5 * k;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setLineDash(NB_NO_DASH);
  }
  function teleSpit(e, r, blinkOn) {
    const k = r.k;
    const left = NB_SPIT_AIM - (e.t || 0);
    const white = left < NB_FLASH && blinkOn;
    const tx = e.tx ?? lastState.player.x;
    const ty = e.ty ?? lastState.player.y;
    const sy = e.y - 30 * r.s;
    lobPath(e.x, sy, tx, ty, 40 + Math.min(70, Math.hypot(tx - e.x, ty - e.y) * 0.2), k);
    webTarget(tx, ty, e.webR || NB_WEB_R, k, white);
    // 실젖에 맺히는 덩이(커진다)
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5 + 0.5 * k;
    const gs = 6 + 10 * k;
    ctx.drawImage(glowSprite('#e8ecff'), e.x + r.ox - gs, sy - gs, gs * 2, gs * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // 심지 고리: 피할 범위(빨간 채움) + 고리를 따라 타들어 가는 불똥(한 바퀴 돌면 터진다)
  function teleFuse(e, r, blinkOn) {
    const k = r.k;
    const R = e.ringR || NB_WISP_RING;
    const dur = e.fuse || NB_WISP_FUSE;
    const white = dur - (e.t || 0) < NB_FLASH && blinkOn;
    const x = e.x;
    const y = e.y;
    ctx.fillStyle = 'rgba(255,60,60,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, R, 0, TAU);
    ctx.fill();
    ctx.fillStyle = white ? 'rgba(255,255,255,0.55)' : 'rgba(255,70,60,0.36)';
    ctx.beginPath();
    ctx.arc(x, y, R * (0.15 + 0.85 * k), 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, R, 0, TAU);
    ctx.strokeStyle = 'rgba(30,6,6,0.55)';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = white ? '#ffffff' : '#ff5a4a';
    ctx.lineWidth = white ? 4.4 : 3;
    ctx.stroke();
    // 타들어 간 몫(위에서 시계 방향으로 밝은 푸른 불)
    const a0 = -Math.PI / 2;
    const a1 = a0 + TAU * k;
    ctx.beginPath();
    ctx.arc(x, y, R, a0, a1);
    ctx.strokeStyle = '#c8f0e4';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    const fx = x + Math.cos(a1) * R;
    const fy = y + Math.sin(a1) * R;
    ctx.globalAlpha = 0.9;
    ctx.drawImage(glowSprite('#ffe85a'), fx - 11, fy - 11, 22, 22);
    ctx.drawImage(glowSprite('#fff4d0'), fx - 5, fy - 5, 10, 10);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (Math.random() < 0.5) particles.spawn({ kind: 'spark', x: fx, y: fy, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40, gravity: 120, size: 1.6, life: 0.3, color: '#ffe08a' });
  }
  // 순간이동 예고: 도착 자리에 옅은 점선 고리(그 자리에서 곧 심지 고리가 선다)
  function teleBlink(e, r) {
    if (e.tx === undefined) return;
    const R = e.ringR || NB_WISP_RING;
    // 도착할 자리(곧 심지 고리가 될 자리): 어두운 밑줄을 먼저 깔아 피오의 금빛 등불·탄 위에서도 점선이 묻히지 않게 한다(진짜 판 사진)
    ctx.setLineDash(NB_DASH);
    ctx.lineDashOffset = clock * 20;
    ctx.globalAlpha = 0.35 + 0.4 * r.k;
    ctx.beginPath();
    ctx.arc(e.tx, e.ty, R, 0, TAU);
    ctx.strokeStyle = 'rgba(30,6,6,0.6)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#ff8a7a';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.setLineDash(NB_NO_DASH);
    ctx.globalAlpha = 1;
  }
  // 멧돼지 돌진 예고선(장수풍뎅이와 같은 문법): 돌진할 띠가 차오르고, 화살촉이 방향을 가리킨다
  function teleBoar(e, r, blinkOn) {
    const k = r.k;
    const left = NB_BOAR_AIM - (e.t || 0);
    const white = left < NB_FLASH && blinkOn;
    const angle = typeof e.angle === 'number' ? e.angle : e.facing < 0 ? Math.PI : 0;
    const half = (e.radius || 18) * 1.05;
    const length = (e.runLength || NB_BOAR_RUN) + (e.radius || 18);
    ctx.save();
    ctx.translate(e.x, e.y - 8);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(255,60,60,0.07)';
    ctx.fillRect(0, -half, length, half * 2);
    ctx.fillStyle = white ? 'rgba(255,255,255,0.3)' : 'rgba(255,70,60,0.22)';
    ctx.fillRect(0, -half, length * k, half * 2);
    ctx.strokeStyle = 'rgba(30,6,6,0.5)';
    ctx.lineWidth = 5;
    ctx.strokeRect(0, -half, length, half * 2);
    ctx.strokeStyle = white ? '#ffffff' : '#ff5a4a';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(0, -half, length, half * 2);
    ctx.fillStyle = white ? '#ffffff' : 'rgba(255,120,100,0.85)';
    ctx.beginPath();
    for (let i = 1; i <= 3; i++) {
      const ax = length * (i / 4);
      ctx.moveTo(ax + 10, 0);
      ctx.lineTo(ax - 4, -10);
      ctx.lineTo(ax - 4, 10);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  // 왕거미 예고: 부채(덩이 다섯이 떨어질 은빛 과녁과 포물선) · 실 당기기(빨간 띠 + 은실 + 갈고리) · 소환(알 자리)
  function teleQueen(e, state, blinkOn) {
    const st = queenState(e, state);
    const s = queenScale(e);
    if (st === 'fanAim') {
      const tl = queenTele(e, state, 0.9);
      const white = tl.left < NB_FLASH && blinkOn;
      const tg = fanTargets(e, state);
      for (let i = 0; i < tg.n; i++) {
        lobPath(e.x, e.y - 52 * s, tg.x[i], tg.y[i], 70, tl.k);
        webTarget(tg.x[i], tg.y[i], tg.r, tl.k, white);
      }
    } else if (st === 'pullAim' || st === 'pull') {
      const tl = queenTele(e, state, 1);
      let aim = queenAim(e, state);
      let reach = e.pullRange || NB_QUEEN_REACH;
      if (typeof e.tx === 'number' && typeof e.ty === 'number' && (e.tx !== 0 || e.ty !== 0)) {
        aim = Math.atan2(e.ty - e.y, e.tx - e.x);
        reach = Math.max(60, Math.hypot(e.tx - e.x, e.ty - e.y));
      }
      const hx = e.x;
      const hy = e.y - 22 * s;
      if (st === 'pullAim') {
        const white = tl.left < NB_FLASH && blinkOn;
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(aim);
        const half = queenPullW;
        ctx.fillStyle = 'rgba(255,60,60,0.08)';
        ctx.fillRect(0, -half, reach, half * 2);
        ctx.fillStyle = white ? 'rgba(255,255,255,0.32)' : 'rgba(255,70,60,0.24)';
        ctx.fillRect(0, -half, reach * tl.k, half * 2);
        ctx.strokeStyle = 'rgba(30,6,6,0.5)';
        ctx.lineWidth = 5;
        ctx.strokeRect(0, -half, reach, half * 2);
        ctx.strokeStyle = white ? '#ffffff' : '#ff5a4a';
        ctx.lineWidth = 2.6;
        ctx.strokeRect(0, -half, reach, half * 2);
        // 가운데 은실(점선이 왕거미 쪽으로 흐른다 = 끌려온다)
        ctx.setLineDash(NB_DASH_WEB);
        ctx.lineDashOffset = clock * 50;
        ctx.strokeStyle = '#eef0ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(reach - 6, 0);
        ctx.stroke();
        ctx.setLineDash(NB_NO_DASH);
        // 끝의 갈고리(되돌아 당긴다)와 안쪽을 향한 화살촉
        ctx.strokeStyle = white ? '#ffffff' : '#ffd0c8';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(reach - 4, -9);
        ctx.quadraticCurveTo(reach + 8, 0, reach - 4, 9);
        ctx.stroke();
        ctx.fillStyle = white ? '#ffffff' : 'rgba(255,120,100,0.85)';
        for (let i = 1; i <= 2; i++) {
          const ax = reach * (i / 3);
          ctx.beginPath();
          ctx.moveTo(ax - 9, 0);
          ctx.lineTo(ax + 4, -8);
          ctx.lineTo(ax + 4, 8);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else {
        // 쏜 실: 순식간에 뻗었다가 감긴다. 피오가 띠 안이면 끝이 피오에게 붙는다.
        const v = vis.get(e);
        const since = v ? clock - v.pullAt : 0;
        const pl = state.player;
        const dx = pl.x - hx;
        const dy = pl.y - 12 - hy;
        const along = dx * Math.cos(aim) + dy * Math.sin(aim);
        const side = Math.abs(-dx * Math.sin(aim) + dy * Math.cos(aim));
        // 맞음은 사건 midbossPull의 hit를 따르고, 사건이 없으면 띠 안에 있었는지로 짐작한다
        if (v && !v.pullEv && !v.pullHit && since < 0.25 && along > 0 && along < reach && side < queenPullW + 10) v.pullHit = true;
        let ex;
        let ey;
        if (v && v.pullHit) {
          ex = pl.x;
          ey = pl.y - 12;
        } else {
          const out = since < 0.15 ? since / 0.15 : Math.max(0, 1 - (since - 0.15) / 0.35);
          ex = hx + Math.cos(aim) * reach * out;
          ey = hy + Math.sin(aim) * reach * out;
        }
        const wob = Math.sin(clock * 30) * 3;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.quadraticCurveTo((hx + ex) / 2 - Math.sin(aim) * wob, (hy + ey) / 2 + Math.cos(aim) * wob, ex, ey);
        ctx.strokeStyle = 'rgba(16,10,30,0.6)';
        ctx.lineWidth = 4.6;
        ctx.stroke();
        ctx.strokeStyle = '#f4f4ff';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        if (v && v.pullHit) {
          ctx.strokeStyle = '#eef0ff';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(pl.x, pl.y - 12, 11, 15, 0, 0, TAU);
          ctx.stroke();
        }
      }
    } else if (st === 'summon') {
      // 알주머니 여섯이 둘레에서 부풀어 오른다(새끼 거미가 나올 자리)
      const tl = queenTele(e, state, 0.9);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.4;
        const px = e.x + Math.cos(a) * 64 * s;
        const py = e.y + Math.sin(a) * 30 * s;
        const sz = (6 + 8 * tl.k) * (1 + 0.15 * Math.sin(clock * 12 + i));
        ctx.globalAlpha = 0.35 + 0.5 * tl.k;
        ctx.drawImage(glowSprite('#e8e0ff'), px - sz, py - sz - 4, sz * 2, sz * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // ── 맨 위: 몸 윤곽 빛, 발광 눈, 큰 멧돼지 왕관·체력 막대 ──
  function drawTop(state) {
    ctx.globalCompositeOperation = 'lighter';
    // 어둠 속 몸집: 밤거미는 옅은 보랏빛, 멧돼지는 옅은 흙빛(겨누면 더 밝다). 눈만 떠 보이지 않고 덩치가 읽히게.
    const lav = glowSprite('#b8a8ff', 32);
    const soil = glowSprite('#ffb07a', 32);
    for (let i = 0; i < recN; i++) {
      const r = recs[i];
      const e = r.e;
      const s = r.s;
      if (r.kind === 'spider') {
        ctx.globalAlpha = r.pose === 1 ? 0.32 + 0.3 * r.k : 0.2;
        ctx.drawImage(lav, e.x + r.ox - 19 * s, e.y - 31 * s, 38 * s, 30 * s);
      } else if (r.kind === 'boar') {
        ctx.globalAlpha = r.pose === 1 ? 0.3 + 0.3 * r.k : r.pose === 2 ? 0.34 : 0.18;
        ctx.drawImage(soil, e.x + r.ox - 28 * s, e.y - 34 * s, 56 * s, 34 * s);
      }
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < recN; i++) drawEyes(recs[i], state);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < recN; i++) if (recs[i].e.elite) drawCrown(recs[i]);
  }
  function drawEyes(r, state) {
    const e = r.e;
    const sleep = e.sleep > 0;
    let spec = null;
    let ex = 0;
    let ey = 0;
    let s = r.s;
    switch (r.kind) {
      case 'spider':
        spec = NB_EYE.spider;
        ey = nbSpiderHeadY(r.pose, r.f) - 0.8;
        break;
      case 'spiderling':
        spec = NB_EYE.spiderling;
        ey = -5;
        break;
      case 'wisp':
        spec = r.pose === 1 ? NB_EYE.wispFuse : NB_EYE.wisp;
        ey = (r.pose === 1 ? -13 : -16.6) - r.alt / s;
        break;
      case 'boar': {
        spec = NB_EYE.boar;
        nbBoarEye(r.pose, r.f, eyeAt);
        ex = eyeAt.x;
        ey = eyeAt.y;
        break;
      }
      case 'queen': {
        const v = vis.get(e);
        if (!v) return;
        const eyes = nbQueenEyes(deepNow);
        const w = 30 * v.s;
        const h = 18 * v.s;
        ctx.globalAlpha = queenPhase2(e, state) ? 1 : 0.92;
        ctx.drawImage(eyes, v.cx + r.ox - w / 2, v.cy - 2 * v.s - h / 2, w, h);
        ctx.globalAlpha = 1;
        return;
      }
      default:
        return;
    }
    const eye = nbEyeSprite(spec, sleep, deepNow);
    const wx = e.x + r.ox + r.dir * ex * s;
    const wy = e.y + ey * s;
    const w = eye.w * s;
    const h = eye.h * s;
    ctx.drawImage(eye.canvas, wx - w / 2, wy - h / 2, w, h);
  }
  function drawCrown(r) {
    const e = r.e;
    const v = vis.get(e);
    const head = (NB_HEAD[e.kind] || 30) * r.s;
    const bob = Math.sin(clock * 3 + e.id) * 1.5;
    const top = e.y - head - 6 + bob;
    ctx.drawImage(bxCrownSprite(), e.x + r.ox - 10, top - 14, 20, 16);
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

  // 피오가 예고(심지 고리·돌진 띠·실 당기기 띠) 안에 있나: renderer가 피오를 맨 위에 한 번 더 그린다
  function hidesPlayer(state) {
    // 피오가 예고 띠·고리 안이면 맨 위에 실루엣을 한 번 더 그린다. 몸이 화면 밖인 적의 예고도 화면 안으로 들어오므로 적 목록 전체를 본다
    const pl = state.player;
    for (const e of state.enemies) {
      if (e.dead) continue;
      const kind = e.kind;
      if (kind === 'wisp') {
        if (e.phase !== 'fuse') continue;
        const R = (e.ringR || NB_WISP_RING) + 8;
        if ((pl.x - e.x) ** 2 + (pl.y - e.y) ** 2 < R * R) return true;
      } else if (kind === 'boar') {
        if (e.phase !== 'aim') continue;
        const a = typeof e.angle === 'number' ? e.angle : 0;
        const dx = pl.x - e.x;
        const dy = pl.y - (e.y - 8);
        const along = dx * Math.cos(a) + dy * Math.sin(a);
        const side = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a));
        if (along > 0 && along < NB_BOAR_RUN + 20 && side < (e.radius || 18) + 10) return true;
      } else if (kind === 'queenSpider') {
        const s = queenScale(e);
        if (Math.abs(pl.x - e.x) < 70 * s && pl.y < e.y + 10 && e.y - pl.y < 100 * s) return true;
        if (queenState(e, state) === 'pullAim' && typeof e.tx === 'number' && typeof e.ty === 'number') {
          // 실 당기기 예고 띠(teleQueen과 같은 자리: 머리가슴에서 과녁까지)
          const hy = e.y - 22 * s;
          const a = Math.atan2(e.ty - e.y, e.tx - e.x);
          const reach = Math.max(60, Math.hypot(e.tx - e.x, e.ty - e.y));
          const dx = pl.x - e.x;
          const dy = pl.y - hy;
          const along = dx * Math.cos(a) + dy * Math.sin(a);
          const side = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a));
          if (along > 0 && along < reach && side < queenPullW + 8) return true;
        }
      }
    }
    return false;
  }

  // ── 화면 가장자리: 왕거미(화면 밖이면 붉은 테 배지) ──
  function drawScreen(state, w, h) {
    if (bxEdgeBudget.used >= bxEdgeBudget.max) return;
    const q = findQueen(state);
    if (q && bxEdgeSpot(camera, w, h, q.x, q.y - 40, spot)) {
      bxEdgeBadge(ctx, spot.x, spot.y, spot.angle, 'queen', '#ff5a4a', false, false, clock);
      bxEdgeBudget.used++;
    }
  }

  return {
    killCauses,
    reset,
    prewarm,
    handle,
    update,
    addLights,
    drawEnemy,
    drawUnder,
    drawWorld,
    drawShots,
    drawTele,
    drawTop,
    drawScreen,
    hidesPlayer,
  };
}
