// v0.19 1탄 도감·등대 연출(아트 팀): 새 적(빛갉이·밤송이·썩은 사과·애벌레·도둑 부엉이)·우두머리(왕관·체력 막대)·중간 보스 왕밤송이,
// 적 탄(가시), 새벽 등대(이름판·불빛 고리·갉힘·위험 깜빡임·수리), 위협 가장자리 표시. 렌더러가 레이어 순서대로 부른다(rosterFx와 같은 방식).
// 설계: docs/design/afterlight-v019-stage1.md §6·§7·§9.1. 그림은 sprites.js의 문법(잉크 외곽선, 어둠 속 발광 눈)을 따른다.
// 인터페이스(renderer.js가 부른다): reset · prewarm · handle(event, state) → 처리했으면 true · onKill(event) · update(dt, state, busy)
//   · addLights(lighting, state) · collect(pushDraw, state) · drawItem(item, state) · drawEnemy(enemy, t) → 그렸으면 true · drawEnemyOver
//   · drawUnder · drawWorld · drawShots · drawFx · drawTop · drawScreen(state, w, h)
//   · 등대 전용: drawBeacon(state)(불빛 고리, drawLighthouseRing에서) · drawTowerExtras(state) · towerShake() · beamLevel(state) · gnawCount()
//   · v0.20: deepNight(state)(깊은 밤이면 renderer가 어둠 색·옛 적 눈을 바꾼다)
// v0.20 마을별 생김새(state.night.id)는 맨 아래 BX_NIGHT_LOOK에 묶는다.
// 성능: 적 그림은 종류·자세·프레임별로 처음 쓸 때 한 번 굽고(prewarm 대기열에서 미리), 그릴 때는 drawImage 한 번(+피격 흰빛).
//   이번 프레임에 그린 새 적은 기록 풀(할당 없음)에 담아 조명 위 레이어(눈·빛·예고)에서 다시 쓴다. 바쁠 때(busy) 입자를 줄인다.
// 코어 필드(Core-C 구현 기준): 밤송이 state 'walk'|'charge'(timer 남은 초, aim = 가시 첫 각), 부엉이 'seek'|'mark'(markX·markY·markR)|'carry'(carrying),
//   빛갉이 'crawl'|'gnaw'(gnawAt), 왕밤송이(kind 'kingBurr', midboss) 'enter'|'walk'|'novaCharge'|'rollAim'|'roll'|'spiralCharge'|'spiral'|'recover'
//   (timer·timerMax, dirX·dirY, rollLength, spiralAngle). state.midboss는 HUD용 거울(적 목록의 왕밤송이와 다른 객체)이라 그리지 않는다.
//   없는 값은 없을 때도 그려지게 한다(가시 첫 각이 없으면 왕밤송이 가시 고리는 차선 대신 둥근 예고).
import { TAU, clamp, easeOutCubic } from '../core/math.js';
import { BOSS_SPECIAL, ENEMIES, SHORE_MOBS } from '../core/config.js';
import { glowSprite } from './particles.js';
import { addTrauma, addFlash, isOnScreen } from './camera.js';
import { spriteSpec, SP_MOB_ART } from './sprites.js';
import { mobFlap, mobPose } from './mobGait.js';
import { bdBadge, bdDraw } from './markerArt.js';
import { MB_EYES, MB_GNAW_R, MB_STEPS, mbAppleHop, mbBurrCenter, mbDrawApple, mbDrawBurr, mbDrawGnawer, mbDrawOwl, mbDrawWorm, mbEyeAt, mbEyeSprite, mbGnawPose, mbWormEye, mobArtOf } from './mobArt.js';
import { mbClamMouth, mbDrawClam, mbDrawGull, mbDrawStarfish, mbStarPose } from './shoreMobArt.js';
import { VX_FOE, vxHitState, vxWhiten } from './vfxArt.js';
import { brushKeep, brushMob } from './brush.js';
import { BA_R, baLeapPose, baPoseFor, baCenter, baWalk, drawBossBody, drawBossGlow } from './bossArt.js';

const BX_PX = 2; // 굽기 해상도(월드 1단위당 픽셀). 폰(390폭, 배율 2)은 약 1.77이라 조금 넉넉하다.
const BX_INK = '#140f1f';
const BX_FRAMES = 8;
const BX_TELE_FLASH = 0.3; // 예고 문법 3: 발동 0.3초 전부터 짙은 빨강으로 깜빡인다
const BX_BURR_CHARGE = 0.8; // 밤송이 부풀기(예고)
const BX_BURR_COOL = 3.2; // 밤송이 쿨(쏜 직후 0.55초는 가시가 처진 "쉬기" 자세)
const BX_SPINE_LIFT = 14; // 가시는 땅 자리(x, y)에서 이만큼 띄워 그린다(몸 높이로 날아 보이게, 피오 몸과 겹칠 때 맞는다)
const BX_OWL_MARK = 0.9; // 부엉이 맴돌기(예고)
const BX_KING_NOVA = 1.0; // 왕밤송이 가시 고리 예고
const BX_KING_CHARGE = 1.1; // 왕밤송이 굴러 돌진 예고
const BX_KING_ROLL = 380 * 0.9; // 굴러 가는 거리(속도 × 시간)
const BX_ELITE = 1.6; // 우두머리 몸 배율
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
function bxCanvas(w, h, px, read = false) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * px);
  canvas.height = Math.ceil(h * px);
  const g = canvas.getContext('2d', read ? { willReadFrequently: true } : undefined);
  g.scale(px, px);
  return { canvas, g };
}

// 종류별 그림 묶음: 자세 × 8프레임(정적이면 프레임 1장), 피격 흰 실루엣은 처음 맞을 때 굽는다.
// steps = 한 바퀴를 몇 장으로 굽나(mobArt MB_STEPS). 그리는 함수는 장 수와 상관없이 한 바퀴를 0~8로 받는다
function bxSheet(w, h, foot, poses, draw, still = false, steps = BX_FRAMES) {
  return { w, h, foot, poses, draw, still, steps, frames: [], whites: [] };
}
function bxBake(sheet, pose, f, white) {
  const { canvas, g } = bxCanvas(sheet.w, sheet.h, BX_PX, !white);
  g.translate(sheet.w / 2, sheet.foot);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  sheet.draw(g, pose, (f * 8) / sheet.steps);
  if (white) {
    vxWhiten(g, canvas.width, canvas.height);
    return canvas;
  }
  brushMob(g, BX_PX, sheet.foot * BX_PX, sheet.grow || 1);
  return brushKeep(canvas);
}
function bxFrame(sheet, pose, at, white) {
  const f = white ? at - (at & 1) : at; // 번쩍이는 흰 그림은 한 장 걸러 굽는다
  const i = pose * sheet.steps + (sheet.still ? 0 : f);
  const list = white ? sheet.whites : sheet.frames;
  let c = list[i];
  if (!c) {
    c = bxBake(sheet, pose, sheet.still ? 0 : f, white);
    list[i] = c;
  }
  return c;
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
  // v0.24 가시를 위협 색(빨강 · 분홍)으로: 갈색 · 주황은 과수원 열매와 도담의 불빛에 묻혀 안 보였다(오너 판의 쓰러진 까닭이 가시)
  const fill = g.createLinearGradient(-9, 0, 10, 0);
  fill.addColorStop(0, '#9a1430');
  fill.addColorStop(0.5, '#ff3d63');
  fill.addColorStop(1, '#fff0f4');
  bxInk(g, fill, () => { g.moveTo(10.2, 0); g.lineTo(1.4, -2.3); g.lineTo(-9, -0.7); g.lineTo(-9, 0.7); g.lineTo(1.4, 2.3); g.closePath(); }, 1.2);
  g.strokeStyle = 'rgba(255,250,220,0.95)';
  g.lineWidth = 0.7;
  g.beginPath();
  g.moveTo(-5, 0);
  g.lineTo(9, 0);
  g.stroke();
  bxSpineCache = canvas;
  return canvas;
}

// 진주: 적의 탄이라 붉은 테를 두른다(내 총알은 노랗고 뾰족하다)
let bxPearlCache = null;
function bxPearlSprite() {
  if (bxPearlCache) return bxPearlCache;
  const { canvas, g } = bxCanvas(20, 20, 4);
  g.translate(10, 10);
  g.fillStyle = BX_INK;
  g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill();
  g.fillStyle = '#ff3d63';
  g.beginPath(); g.arc(0, 0, 7.8, 0, TAU); g.fill();
  const ball = g.createRadialGradient(-2, -2.4, 0.4, 0, 0, 6.4);
  ball.addColorStop(0, '#ffffff');
  ball.addColorStop(0.5, '#ffe4ee');
  ball.addColorStop(1, '#ff9ab8');
  g.fillStyle = ball;
  g.beginPath(); g.arc(0, 0, 5.8, 0, TAU); g.fill();
  bxPearlCache = canvas;
  return canvas;
}

// ── 가장자리 표시(배지 + 꼬리): 위협(부엉이·빛갉이·왕밤송이)과 물건(상자·등롱)이 함께 쓴다 ──
// 이번 프레임에 그린 수(위협이 먼저 그리고, 물건은 남은 자리만 쓴다). 렌더러가 drawScreen을 위협 → 물건 순으로 부른다.
export const bxEdgeBudget = { used: 0, max: BX_EDGE_MAX };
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
// 배지 표시: 그림은 등대 · 주민 표시와 같은 배지(markerArt.js). pulse면 콩닥거리고 subtle이면 작고 옅게(등롱).
export function bxEdgeBadge(ctx, x, y, angle, kind, ring, pulse, subtle, clockNow) {
  ctx.globalAlpha = subtle ? 0.72 : 1;
  bdDraw(ctx, kind, ring, x, y, angle, (subtle ? 0.8 : 1) * (pulse ? 1 + 0.1 * Math.sin(clockNow * 9) : 1));
  ctx.globalAlpha = 1;
}

// ── 이름판 "등대" (작은 나무 간판, 금빛 테) ──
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
  g.fillText('등  대', 0, -12.2);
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
    sheet = bxSheet(Math.ceil(base.w * k), Math.ceil(base.h * k), base.foot * k, base.poses, (g, pose, f) => { g.scale(k, k); base.draw(g, pose, f); }, false, base.steps);
  } else {
    const spec = spriteSpec((look.art && look.art[kind]) || kind);
    if (spec) {
      const poses = kind === 'biter' ? 3 : kind === 'lump' ? 2 : 1;
      sheet = bxSheet(Math.ceil(spec.w * k), Math.ceil(spec.h * k), spec.foot * k, poses, (g, pose, f) => {
        g.scale(spec.art * k, spec.art * k);
        spec.draw(g, f, { variant: pose, moving: false, lit: 0, named: null, pose: null, white: false });
      }, false, spec.steps);
    }
  }
  if (sheet) sheet.grow = k; // 붓 자국 크기를 몸에 맞춘다
  look.big[kind] = sheet;
  return sheet;
}

// 중간 보스 중 왕밤송이인가. v0.21 왕거미(queenSpider)도 enemy.midboss라서 kind로 가른다(왕거미 그림·연출은 nightBeasts, 갯마을의 둘은 shoreBossFx).
function bxIsKing(e) {
  return e.kind === 'kingBurr' || (Boolean(e.midboss) && e.kind !== 'queenSpider' && e.kind !== 'kingCrab' && e.kind !== 'kingOcto');
}
// v0.21 적 탄 중 거미줄 덩이(밤거미·왕거미가 뱉은 것)인가: 가시로 그리지 않는다(nightBeasts가 은빛 덩이로 그린다)
export function bxWebShot(s) {
  return s.from === 'spider' || s.from === 'queenSpider' || s.from === 'web' || s.web === true;
}

// 처치 연출 대상(이 모듈이 그리는 종류)
const BX_KINDS = { gnawer: true, burr: true, apple: true, worm: true, owl: true, kingBurr: true };
// 머리 높이(발에서 위로, 배율 1): 왕관·체력 막대 자리
const BX_HEAD = { moth: 40, biter: 32, lump: 62, gnawer: 30, burr: 40, apple: 44, worm: 16, owl: 27, kingBurr: 92, crab: 36, fish: 17, skipper: 36, hermit: 62, starfish: 36, clam: 46, gull: 28 };

// carried(v, x, y, swing, clock): v0.21 부엉이가 나르는 것이 봉인 상자면 그 그림을 대신 그리고 true(sealFx). 없으면 주민 그림.
export function createBestiaryFx({ ctx, camera, particles, sprites, carried = null, stage = null }) {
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
  let killsThisFrame = 0;
  const spot = { x: 0, y: 0, angle: 0, d2: 0 };
  const wormEye = { x: 0, y: 0 };

  // 마을별 생김새와 깊은 밤. 판 시작(prewarm)과 프레임마다(update) state에서 고른다.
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
    for (const kind in L.sheets) {
      const sheet = L.sheets[kind];
      for (let pose = 0; pose < sheet.poses; pose++) {
        for (let f = 0; f < sheet.steps; f++) sprites.prewarm(() => { bxFrame(sheet, pose, f, false); });
      }
    }
    sprites.prewarm(() => {
      if (L.art) bxPearlSprite();
      else bxSpineSprite();
      bxCrownSprite();
      for (const key in L.eye) mbEyeSprite(L.eye[key], false, deep);
      bdBadge(L.owlIcon, '#c9a2ff');
      if (bxFontReady()) bxPlateSprite();
      for (const color of ['#ffc860', '#fff4d0', '#ff7a3a', '#ff5a3a', '#ff2d55', '#ffd23f', '#ffc94a', '#ff6a4a', '#c9a2ff', '#b8e05a', '#ffe08a', '#9fd8ff', L.kingGlow]) glowSprite(color);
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
      case 'clamFire': {
        // 진주를 뱉는 순간: 쏘는 쪽으로 물보라
        p.burst(event.x, event.y - 16, n(7), { kind: 'dot', color: '#ffd9ea', angle: event.angle, spread: 1, speed: 190, life: 0.32, size: 2, drag: 3 });
        flash(event.x, event.y - 14, 60, 0.12, '#ff9ac0');
        return true;
      }
      case 'clamDig':
      case 'clamRise': {
        // 갯벌이 튄다: 파고들 때와 솟을 때
        const up = event.type === 'clamRise';
        p.burst(event.x, event.y - 2, n(up ? 9 : 7), { kind: 'smoke', color: 'rgba(66,54,66,0.62)', speed: up ? 74 : 96, life: 0.5, size: 4.6, endSize: 11, additive: false, gravity: 130 });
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
      case 'raidWarn': {
        // v0.31 등대 습격 예고: 큰 벌레 그림을 미리 굽고(나오는 순간 끊기지 않게) 등대가 붉게 한 번 번쩍인다
        const big = bxBigSheet('gnawer', look);
        if (big) for (let pose = 0; pose < big.poses; pose++) for (let f = 0; f < big.steps; f++) sprites.prewarm(() => { bxFrame(big, pose, f, false); });
        gnawAlertUntil = clock + (event.dur || 6) + 6;
        const lh = state.lighthouse;
        flash(lh.x, lh.y - 90, 170, 0.6, '#ff6a4a');
        addTrauma(camera, 0.12);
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
        const big = event.look === 'fish' ? null : bxBigSheet(event.kind, look); // 대장 날치는 packFx가 굽는다
        if (big) for (let pose = 0; pose < big.poses; pose++) for (let f = 0; f < big.steps; f++) sprites.prewarm(() => { bxFrame(big, pose, f, false); });
        // 우두머리 등장: 금빛 고리 두 겹 + 섬광 + 금 불티
        const r = 30;
        p.spawn({ kind: 'ring', x: event.x, y: event.y, size: 10, endSize: r * 3, life: 0.6, color: '#ffd23f', width: 5 });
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
        for (let i = 0; i < 2; i++) p.spawn({ kind: 'ring', x, y, size: 90, endSize: 30, life: 0.45, color: '#ff7a4a', width: 5, delay: i * 0.45 });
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
        p.spawn({ kind: 'ring', x, y, size: 30, endSize: 200, life: 0.7, color: '#ff5a2a', width: 14 });
        return true;
      }
      case 'midbossKilled': // v0.27 처치 연출은 bossStage(renderer가 먼저 부른다)
        return true;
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
        p.spawn({ kind: 'ring', x: lh.x, y: lh.y, size: 30, endSize: 150, life: 0.7, color: '#ff5a4a', width: 10 });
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
    // v0.29: 터지는 모양과 몸 조각은 rosterFx.onKillPop이 몹 몸 색으로 그린다. 여기는 종류마다 남는 한 가지(되돌아가는 빛 · 과즙 · 깃털)만
    switch (event.kind) {
      case 'gnawer': {
        const lh = state && state.lighthouse;
        // 훔친 빛이 등대 쪽으로 날아간다
        if (lh) {
          const dx = lh.x - x;
          const dy = lh.y - 100 - y;
          const d = Math.hypot(dx, dy) || 1;
          const sp = Math.min(520, d * 1.6);
          for (let i = 0; i < n(5); i++) {
            p.spawn({ kind: 'glow', x: x + (Math.random() - 0.5) * 10, y: y - 14 + (Math.random() - 0.5) * 8, vx: (dx / d) * sp * (0.7 + Math.random() * 0.5) + (Math.random() - 0.5) * 60, vy: (dy / d) * sp * (0.7 + Math.random() * 0.5) + (Math.random() - 0.5) * 60, size: 5, life: 0.5 + Math.random() * 0.2, color: '#ffd27a', drag: 0.8 });
          }
        }
        if (!many) flash(x, y - 10, 60, 0.18, '#ffcf7a');
        break;
      }
      case 'burr':
        if (!many) flash(x, y - 14, 60, 0.16, '#ffcf7a');
        break;
      case 'apple':
        p.burst(x, y - 16, n(5), { kind: 'dot', color: look.puff.juice, speed: 130, life: 0.45, size: 2, gravity: 320, additive: false });
        if (!many) flash(x, y - 10, 50, 0.14, look.puff.juice);
        break;
      case 'worm':
        break;
      case 'owl': {
        const v = vis.get(findEnemy(state, event.id));
        const yy = y - (v ? v.alt : 40);
        p.burst(x, yy, n(8), { kind: 'shard', color: look.puff.feather, speed: 120, life: 1.4, size: 3, gravity: 50, spin: 5, drag: 2.4, additive: false });
        p.burst(x, yy, n(4), { kind: 'shard', color: look.puff.featherLight, speed: 110, life: 1.3, size: 2.4, gravity: 50, spin: 5, drag: 2.4, additive: false });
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
      p.burst(x, y - 20, n(9), { kind: 'spark', color: '#ffd23f', speed: 260, life: 0.5, size: 2.6 });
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
        if (v.prev === 'enter' && e.state !== 'enter' && !(stage && stage.hasLanded(e))) {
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
          v.ang += sign * step / Math.max(20, (e.radius || 54) * 1.1);
          if (Math.random() < dt * 30 * rate) particles.spawn({ kind: 'smoke', x: e.x - (e.dirX || 0) * 30 + (Math.random() - 0.5) * 30, y: e.y + 2 - (e.dirY || 0) * 20, vx: -(e.dirX || 0) * 50, vy: -20 - (e.dirY || 0) * 30, size: 8, endSize: 20, life: 0.6, color: 'rgba(70,60,40,0.45)', additive: false });
        } else if (e.state === 'leapAir' || e.state === 'leapDrop') {
          v.ang += dt * 15; // 몸을 말아 돌면서 뛰어오르고 떨어진다
        } else if (e.state === 'spiral' || e.state === 'spiralCharge') {
          // 소용돌이: 쏘는 방향으로 몸이 돈다(예고 중에는 천천히 감는다)
          v.ang += dt * (e.state === 'spiral' ? 3.5 : 1.4 * tele(e, 0.6));
        } else {
          // 구르지 않을 때는 얼굴이 위로 오도록 가장 가까운 바른 자세로 돌아온다
          const target = Math.round(v.ang / TAU) * TAU;
          v.ang += (target - v.ang) * Math.min(1, dt * 9);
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
          if (!(stage && stage.cue(e))) lighting.add(e.x, e.y - 60, 190, 0.78, e.phase2 ? look.kingLight[1] : look.kingLight[0], 0.12);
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
    if (lh && !state.voyage && isOnScreen(camera, lh.x, lh.y + 50, 80)) pushDraw(lh.y + BX_PLATE_Y, plateRef, 0);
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
      r = { e: null, kind: '', pose: 0, f: 0, dir: 1, sx: 1, sy: 1, ox: 0, oy: 0, k: 0, alt: 0, s: 1, glow: 0, tilt: 0 };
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
    r.tilt = 0;
    r.sunk = false;
    const v = vis.get(e);
    r.glow = v ? v.glow : 0.4;
    recN++;
    return r;
  }
  // 몸을 기준으로 한 자리(ex, ey)를 월드로: 몸이 기울면 눈 · 빛 주머니도 함께 돈다
  const onBody = { x: 0, y: 0 };
  function spotOn(r, ex, ey) {
    const x = ex * r.sx;
    const y = ey * r.sy;
    const c = Math.cos(r.tilt);
    const n = Math.sin(r.tilt);
    onBody.x = r.e.x + r.ox + r.dir * (x * c - y * n);
    onBody.y = r.e.y + r.oy + x * n + y * c;
    return onBody;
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

  // v0.34 대장 날치: 몸과 눈은 packFx가 그리고, 발밑 고리 · 왕관 · 체력 막대만 여기서 같은 것을 얹는다. lift = 뜬 높이
  function noteFish(e, lift) {
    note(e, 'fish', 0, 0, 1, 1, 1, 0, -lift, 0, lift);
  }

  // 등대 뒤(북쪽)에 붙은 빛갉이는 탑에 가려진다: 조명 위 레이어(빛 주머니·눈)도 그리지 않는다
  function hiddenByTower(e) {
    const lh = lastState && lastState.lighthouse;
    return Boolean(lh) && e.y < lh.y - 4 && Math.abs(e.x - lh.x) < 28;
  }

  function paintCritter(e, sheet, t) {
    const kind = e.kind;
    const frozen = e.frozenUntil > t;
    let pose = 0;
    let k = 0;
    const art = mobArtOf(e); // 마을마다 다른 모습(갯마을: 불가사리 · 조개 · 갈매기)
    if (kind === 'gnawer') pose = e.state === 'gnaw' ? 1 : 0;
    else if (art === 'clam') {
      if (!clamBody(e)) return; // 갯벌에 파고든 동안은 그릴 몸이 없다
      pose = clamAt.pose;
      k = clamAt.k;
    } else if (kind === 'burr') {
      pose = e.state === 'charge' ? 1 : e.state === 'cool' || (e.state === 'walk' && e.cooldown > BX_BURR_COOL - 0.55) ? 2 : 0;
      if (pose === 1) k = clamp(1 - (e.timer || 0) / BX_BURR_CHARGE, 0, 1);
    }
    let want = e.facing < 0 ? -1 : 1;
    if (kind === 'gnawer' && pose === 1 && lastState) {
      const dx = lastState.lighthouse.x - e.x;
      if (Math.abs(dx) > 3) want = dx < 0 ? -1 : 1;
    }
    const s = e.elite ? BX_ELITE : 1;
    const m = mobPose(e, art, kind === 'owl' ? (e.state === 'mark' ? 1 : e.state === 'carry' ? 2 : 0) : pose, want, clock, frozen, s);
    if (art === 'clam' && clamAt.f >= 0) {
      // 벌리는 동안은 시계가 아니라 예고가 찬 만큼 벌어진다
      m.frame = clamAt.f;
      m.f = clamAt.f;
    }
    const sx = s * (1 + k * 0.16) * m.wide;
    const sy = s * (1 + k * 0.16) * m.tall;
    let ox = m.ox;
    let oy = m.oy;
    if (!frozen) {
      if (k > 0) ox += Math.sin(clock * 60 + e.id) * 1.3 * k;
      if (e.tangledUntil > t) ox += Math.sin(clock * 55 + e.id) * 1.2;
      if (m.thud && kind === 'apple' && isOnScreen(camera, e.x, e.y, 10)) thudDust(e.x + ox, e.y + oy, s);
    }
    let alt = 0;
    if (kind === 'owl') {
      // 날개를 내리칠 때 몸이 솟는다. 노릴 때는 제자리에서 빠르게 퍼덕인다
      const v = vis.get(e);
      alt = (v ? v.alt : 50) + mobFlap(m.f) * (e.state === 'mark' ? 2 : 4);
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
    const white = vxHitState(e, clock).white;
    if (art === 'clam' && clamAt.sink > 0) {
      // 갯벌로 파고들거나 솟는 중: 땅 위로 나온 만큼만 보인다
      const down = clamAt.sink * 40 * s;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 80 * s, y - 160 * s, 160 * s, 160 * s + 3);
      ctx.clip();
      blit(bxFrame(use, pose, m.frame, false), use, x, y + down, m.dir, sx / ds, sy / ds, 1, m.tilt);
      ctx.restore();
      note(e, kind, pose, m.f, m.dir, sx, sy, ox, oy + down, 0, alt).sunk = true;
      return;
    }
    blit(bxFrame(use, pose, m.frame, false), use, x, y, m.dir, sx / ds, sy / ds, 1, m.tilt);
    if (white > 0) blit(bxFrame(use, pose, m.frame, true), use, x, y, m.dir, sx / ds, sy / ds, white, m.tilt);
    const r = note(e, kind, pose, m.f, m.dir, sx, sy, ox, oy, k, alt);
    r.tilt = m.tilt;
    if (kind === 'gnawer' && pose === 1 && e.gnawAt !== undefined) r.glow = clamp(0.45 + (t - e.gnawAt) * 0.12, 0.45, 1);
  }

  // 조개의 지금 모습(shoreMobs.updateClam): 자세 · 벌린 장 · 예고가 찬 만큼 · 갯벌에 묻힌 만큼. 다 묻혔으면 false
  const clamAt = { pose: 0, f: -1, k: 0, sink: 0 };
  function clamBody(e) {
    const spec = SHORE_MOBS.clam;
    const left = Math.max(0, e.timer || 0);
    clamAt.pose = 0;
    clamAt.f = -1;
    clamAt.k = 0;
    clamAt.sink = 0;
    if (e.state === 'charge') {
      clamAt.k = clamp(1 - left / ENEMIES.burr.telegraph, 0, 1);
      clamAt.pose = 1;
      clamAt.f = Math.min(7, Math.floor(clamAt.k * 8));
    } else if (e.state === 'open') {
      clamAt.pose = left > 0.2 ? 2 : 1;
      if (left <= 0.2) clamAt.f = Math.min(7, Math.floor((left / 0.2) * 7)); // 탁 닫힌다
    } else if (e.state === 'dig') {
      clamAt.sink = clamp((spec.dig - left) / 0.32, 0, 1);
      if (clamAt.sink >= 1) return false;
    } else if (e.state === 'rise') {
      // 앞의 절반은 갯벌이 들썩이고(handle clamRise), 뒤의 절반에 솟는다
      clamAt.sink = 1 - clamp((spec.rise - left - spec.rise * 0.4) / (spec.rise * 0.45), 0, 1);
      if (clamAt.sink >= 1) {
        if (Math.random() < 0.3 && isOnScreen(camera, e.x, e.y, 20)) particles.spawn({ kind: 'smoke', x: e.x + (Math.random() - 0.5) * 26, y: e.y, vx: (Math.random() - 0.5) * 30, vy: -26 - Math.random() * 30, size: 3, endSize: 8, life: 0.4, color: 'rgba(66,54,66,0.55)', additive: false, gravity: 120 });
        return false;
      }
    }
    return true;
  }

  // 무거운 몸이 땅을 디딜 때 발밑에 이는 먼지
  function thudDust(x, y, s) {
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      particles.spawn({ kind: 'smoke', x: x + side * 7 * s, y: y + 1, vx: side * (26 + Math.random() * 18), vy: -8 - Math.random() * 8, size: 2.6 * s, endSize: 8 * s, life: 0.32 + Math.random() * 0.1, color: 'rgba(150,136,120,0.36)', additive: false });
    }
  }

  // tilt = 보는 쪽 기준의 기울기(+는 머리를 숙임)
  function blit(canvas, sheet, x, y, dir, sx, sy, alpha, tilt = 0) {
    const w = sheet.w;
    const h = sheet.h;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    if (dir > 0 && sx === 1 && sy === 1 && Math.abs(tilt) < 0.01) ctx.drawImage(canvas, x - w / 2, y - sheet.foot, w, h);
    else {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dir, 1);
      if (tilt) ctx.rotate(tilt);
      ctx.scale(sx, sy);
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
    const art = mobArtOf(e);
    const m = mobPose(e, art, pose, art !== 'moth' && e.facing < 0 ? -1 : 1, clock, frozen, BX_ELITE);
    let ox = m.ox;
    if (!frozen && e.state === 'telegraph') ox += Math.sin(clock * 70) * 2.2;
    if (m.thud && !frozen && isOnScreen(camera, e.x, e.y, 10)) thudDust(e.x + ox + m.foot * 18, e.y + m.oy, BX_ELITE);
    const scale = BX_ELITE;
    const big = bxBigSheet(kind, look);
    const white = vxHitState(e, clock).white;
    // 1.6배 해상도로 따로 구운 그림(늘리지 않아 또렷하다)
    const sx = (scale / BX_ELITE) * m.wide;
    const sy = (scale / BX_ELITE) * m.tall;
    blit(bxFrame(big, pose, m.frame, false), big, e.x + ox, e.y + m.oy, m.dir, sx, sy, 1, m.tilt);
    if (white > 0) blit(bxFrame(big, pose, m.frame, true), big, e.x + ox, e.y + m.oy, m.dir, sx, sy, white, m.tilt);
    note(e, 'old', pose, m.f, m.dir, scale * m.wide, scale * m.tall, ox, m.oy, 0, 0).tilt = m.tilt;
  }

  // 왕밤송이(v0.27 새 그림 bossArt.js): 그림자 → 몸(굴림 각만큼 회전) → 흰빛. 불씨·눈·예고는 조명 위에서.
  // 자세: enter 하늘에서 내려앉기(등장 연출을 봤으면 이미 땅), novaCharge 부풂·입 벌림, rollAim 웅크림·떨림, roll 구르기(회전),
  //   spiralCharge·spiral 감기(회전), recover 숨 고르기(살짝 처짐), 기절(stun)이면 떨린다.
  function paintKing(e, t) {
    const st = e.state;
    const s = (e.radius || BA_R.kingBurr) / BA_R.kingBurr;
    let v = vis.get(e);
    if (!v) { v = bxVis(); v.lx = e.x; v.ly = e.y; v.prev = st; vis.set(e, v); }
    const cue = stage ? stage.cue(e) : null;
    const frozen = e.frozenUntil > t;
    const p = baPoseFor(e);
    let sx = 1;
    let sy = 1;
    let ox = 0;
    let open = 0;
    p.alt = 0;
    p.lean = 0;
    p.crouch = 0;
    p.eyes = 1;
    p.heat = 0.85 + 0.15 * Math.sin(clock * 5 + e.id);
    p.y = e.y;
    p.s = s;
    const landed = baWalk(e, p, clock, 74);
    if (st === 'roll') { p.hop = Math.abs(Math.sin(v.ang * 1.5)) * 8; p.sway = 0; } // 가시로 통통 튀며 구른다
    if (cue) {
      sx = cue.sx;
      sy = cue.sy;
      open = cue.open;
      p.alt = cue.alt;
      p.eyes = cue.eyes;
      p.heat = cue.heat;
    } else if (st === 'enter') {
      const k = 1 - clamp((e.timer || 0) / (e.timerMax || 1.2), 0, 1);
      if (!(stage && stage.hasLanded(e))) p.alt = 420 * (1 - k * k); // 떨어질수록 빨라진다
    } else if (st === 'novaCharge' || st === 'nova') {
      const k = tele(e, BX_KING_NOVA);
      sx = sy = 1 + 0.13 * k;
      ox = Math.sin(clock * 50) * 2.2 * k;
      open = 1;
      p.heat = 1 + 0.6 * k;
    } else if (st === 'rain' && e.sp) {
      // v0.33 밤송이 비: 부풀었다가 하늘로 뿜고, 뿜을 때마다 납작해진다
      const { charge, gap, waves } = BOSS_SPECIAL.burrRain;
      const { n, t: at } = e.sp;
      const next = charge + n * gap;
      const k = n < waves ? clamp(1 - (next - at) / (n ? gap : charge), 0, 1) : 0;
      const kick = n ? Math.max(0, 1 - (at - next + gap) / 0.32) : 0;
      sx = 1 + 0.15 * k * k + 0.2 * kick;
      sy = 1 + 0.1 * k * k - 0.26 * kick;
      ox = Math.sin(clock * 55) * 2.4 * k * k;
      open = 1;
      p.heat = 1 + 0.6 * k;
    } else if (st === 'rollAim' || st === 'charge') {
      const k = tele(e, BX_KING_CHARGE);
      sx = 1 + 0.1 * k;
      sy = 1 - 0.14 * k;
      ox = Math.sin(clock * 70) * 3.2 * k;
    } else if (st === 'recover') {
      sx = 1.04;
      sy = 0.95;
    } else if (st === 'spiral' || st === 'spiralCharge') {
      open = 1;
      p.heat = 1.4;
    } else if (st !== 'roll') {
      // 서 있으면 숨을 쉬고, 걸으면 디딘 발 쪽으로 기울었다가 쿵 눌린다(발은 땅에 남고 몸만 오르내린다)
      const breathe = Math.sin(clock * 3 + e.id) * 0.025 * (1 - p.go);
      const u = (p.walk * 2) % 1;
      const press = (u < 0.16 ? 1 - u / 0.16 : 0) * 0.07 * p.go;
      sx = 1 + breathe + press;
      sy = 1 - breathe - press;
      p.lean = -Math.sin(p.walk * TAU) * 0.075 * p.go;
      p.hop *= 1.5;
      if (landed && busy < 0.9) thudDust(e.x + (Math.floor(p.walk * 2) % 2 ? 22 : -22) * s, e.y, 2.6);
    }
    if ((e.stun > 0 || e.stunned) && !frozen) ox += Math.sin(clock * 60) * 2.6;
    // v0.27 내려찍기: 자세를 통째로 넘겨받는다
    if (!cue && baLeapPose(e, p, t)) {
      p.y = e.y;
      sx = p.sx;
      sy = p.sy;
      open = p.open;
    }
    const hk = Math.max(0, vxHitState(e, clock).bend);
    p.x = e.x + ox;
    p.s = s;
    p.time = clock;
    p.skin = e.look || 0; // v0.33 단계의 빛깔
    p.phase2 = Boolean(e.phase2);
    p.open = open;
    p.roll = v.ang;
    p.sx = sx * (1 + hk * 0.04);
    p.sy = sy * (1 - hk * 0.035);
    p.white = e.flash > 0 ? Math.min(0.14, e.flash * 1.6) : 0; // v0.27 늘 맞는 큰 몸이라 흰 번쩍임은 옅게(색이 바래지 않게)
    drawBossBody(ctx, 'kingBurr', p);
    baCenter('kingBurr', p, bodyAt);
    v.cx = bodyAt.x;
    v.cy = bodyAt.y;
    v.sx = s * p.sx;
    v.sy = s * p.sy;
  }
  const bodyAt = { x: 0, y: 0 };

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
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < recN; i++) {
      const r = recs[i];
      const e = r.e;
      if (r.kind === 'gnawer') {
        if (hiddenByTower(e)) continue;
        // 훔친 빛이 고이는 자리: 빛갉이는 등의 주머니, 불가사리는 한가운데 입
        const star = mobArtOf(e) === 'starfish' ? mbStarPose(r.pose, r.f) : null;
        const s = star ? null : mbGnawPose(r.pose, r.f);
        const at = star ? spotOn(r, star.x + 1, star.y + 3.2) : spotOn(r, s.x[2] - 0.6, s.y[2] - MB_GNAW_R[2] + 0.6);
        const lx = at.x;
        const ly = at.y;
        const flick = 0.85 + 0.15 * Math.sin(clock * 9 + e.id);
        const size = (16 + 10 * r.glow) * r.s * flick;
        ctx.globalAlpha = 0.55 + 0.3 * r.glow;
        ctx.drawImage(glowSprite('#ffc860'), lx - size, ly - size, size * 2, size * 2);
        ctx.globalAlpha = 0.9;
        ctx.drawImage(glowSprite('#fff4d0'), lx - 4 * r.s, ly - 4 * r.s, 8 * r.s, 8 * r.s);
      } else if (r.kind === 'burr' && r.k > 0) {
        const cy = e.y + r.oy + (mobArtOf(e) === 'clam' ? mbClamMouth(1, r.f) : mbBurrCenter(1, 0)) * r.sy;
        const size = (18 + 18 * r.k) * r.s;
        ctx.globalAlpha = 0.25 + 0.45 * r.k;
        ctx.drawImage(glowSprite('#ff7a3a'), e.x + r.ox - size, cy - size, size * 2, size * 2);
        if (mobArtOf(e) === 'clam') clamPearl(e.x + r.ox, cy, r.k * r.s);
      } else if (r.kind === 'king') {
        const v = vis.get(e);
        if (!v) continue;
        const nova = e.state === 'novaCharge' || e.state === 'nova' ? tele(e, BX_KING_NOVA) : e.state === 'spiral' ? 0.5 : e.state === 'spiralCharge' ? tele(e, 0.6) : 0;
        if (nova > 0 || e.phase2) {
          const size = (84 + 34 * nova) * v.sx;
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
    ctx.globalCompositeOperation = 'screen';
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

  // 물결 「나방 떼 돌진」: 띠가 오는 방향으로 바람 줄기가 화면을 가로질러 흐른다(예고 동안 점점 짙게)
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
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#ff8a86';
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

  // 몹이 몰려올 방향을 가리키는 빨간 겹화살(검붉은 테). 몹 쪽 표시는 모두 빨강이다
  function foeChevron(x, y, angle, s, alpha) {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(s, s);
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const off of [-8, 5]) {
      ctx.moveTo(off - 7, -12);
      ctx.lineTo(off + 6, 0);
      ctx.lineTo(off - 7, 12);
    }
    ctx.strokeStyle = VX_FOE.ink;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = VX_FOE.line;
    ctx.lineWidth = 4.8;
    ctx.stroke();
    ctx.restore();
  }
  // 물결 「나방 포위」: 사방에서 안쪽을 가리키는 빨간 화살 여덟. v0.30: 보라 점선 고리는 무슨 뜻인지 읽히지 않았고, 접은 화면에서는 위아래만 보였다
  function drawRingWave(state) {
    const warn = clock < ringWarnUntil;
    if (!warn && ringFlashT > 0.6) return;
    const pl = state.player;
    const halfW = camera.viewW / 2 - 24;
    const top = camera.viewH / 2 - 150 / camera.zoom; // 위쪽 HUD 자리를 비운다
    const low = camera.viewH / 2 - 40;
    const beat = warn ? (clock * 1.7) % 1 : 1;
    const gone = warn ? 0 : ringFlashT / 0.6;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + TAU / 16;
      const c = Math.cos(a);
      const n = Math.sin(a);
      const far = Math.min(ringR, halfW / Math.max(1e-3, Math.abs(c)), (n < 0 ? top : low) / Math.max(1e-3, Math.abs(n)));
      const d = far - 16 * beat - 46 * easeOutCubic(gone);
      foeChevron(pl.x + c * d, pl.y - 12 + n * d, a + Math.PI, 1, (warn ? 0.45 + 0.5 * Math.sin(beat * Math.PI) : 1 - gone));
    }
  }

  // ── 적 탄(가시): 바늘 + 붉은 후광 + 짧은 꼬리 ──
  function drawShots(state) {
    const shots = state.enemyShots;
    if (!shots || !shots.length) return;
    const base = ctx.getTransform();
    const a0 = base.a;
    const pearl = look.art ? bxPearlSprite() : null; // 갯마을 조개가 쏘는 진주
    const spine = bxSpineSprite();
    const halo = glowSprite('#ff2d55');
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
    ctx.globalCompositeOperation = 'screen';
    for (const s of shots) {
      if (bxWebShot(s) || !isOnScreen(camera, s.x, s.y, 20)) continue;
      const r = s.r || 5;
      ctx.globalAlpha = 0.95;
      ctx.drawImage(halo, s.x - r * 3, s.y - L - r * 3, r * 6, r * 6);
    }
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#ff5a7a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const s of shots) {
      if (bxWebShot(s) || !isOnScreen(camera, s.x, s.y, 20)) continue;
      const sp = Math.hypot(s.vx, s.vy) || 1;
      ctx.moveTo(s.x - (s.vx / sp) * 4, s.y - L - (s.vy / sp) * 4);
      ctx.lineTo(s.x - (s.vx / sp) * 18, s.y - L - (s.vy / sp) * 18);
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
      if (s.look === 'pearl' && pearl) {
        ctx.setTransform(base);
        const size = 8.4 * k;
        ctx.drawImage(pearl, s.x - size, s.y - L - size, size * 2, size * 2);
        continue;
      }
      // 기본 변환(카메라) × 회전: 탄마다 save/restore 없이 setTransform 한 번
      ctx.setTransform(a0 * c * k, a0 * sn * k, -a0 * sn * k, a0 * c * k, base.e + a0 * s.x, base.f + a0 * (s.y - L));
      ctx.drawImage(spine, -13, -6, 26, 12);
    }
    ctx.setTransform(base);
  }

  // ── 효과(입자 아래): 사건 빛 고리 ──
  function drawFx(state) {}

  // ── 맨 위 월드 레이어: 예고(빨강), 눈, 우두머리 왕관·체력 막대 ──
  function drawTop(state) {
    const blinkOn = Math.floor(clock * 16) % 2 === 0;
    for (let i = 0; i < recN; i++) {
      const r = recs[i];
      const e = r.e;
      if (r.kind === 'burr' && e.state === 'charge') { if (mobArtOf(e) === 'clam') drawClamLanes(e, r, blinkOn); else drawBurrLanes(e, r, blinkOn); }
      else if (r.kind === 'owl' && e.state === 'mark') drawOwlMark(e, state, blinkOn);
      else if (r.kind === 'king') drawKingTele(e, blinkOn);
    }
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < recN; i++) drawEyes(recs[i], state);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < recN; i++) {
      const r = recs[i];
      if (r.e.elite) drawCrown(r);
    }
  }

  // 조개 입 안에서 커지는 진주(쏠 것이 무엇인지 보인다)
  function clamPearl(x, y, k) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const size = 3 + 8 * k;
    ctx.drawImage(bxPearlSprite(), x - size, y - size, size * 2, size * 2);
    ctx.globalCompositeOperation = 'screen';
  }

  // 조개: 겨눈 쪽으로 부챗살(진주가 날아갈 길). 찰수록 길어진다
  function drawClamLanes(e, r, blinkOn) {
    const k = r.k;
    const white = (e.timer || 0) < BX_TELE_FLASH && blinkOn;
    const spec = SHORE_MOBS.clam;
    const count = e.elite ? spec.eliteShots : spec.shots;
    const cx = e.x;
    const cy = e.y - BX_SPINE_LIFT;
    const r0 = 24 * r.s;
    const r1 = r0 + 26 + 96 * k;
    const lanes = () => {
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const a = (e.aimA || 0) + (i - (count - 1) / 2) * spec.spread;
        const c = Math.cos(a);
        const s = Math.sin(a);
        ctx.moveTo(cx + c * r0, cy + s * r0);
        ctx.lineTo(cx + c * r1, cy + s * r1);
        // 화살촉
        ctx.moveTo(cx + c * (r1 - 9) - s * 5, cy + s * (r1 - 9) + c * 5);
        ctx.lineTo(cx + c * r1, cy + s * r1);
        ctx.lineTo(cx + c * (r1 - 9) + s * 5, cy + s * (r1 - 9) - c * 5);
      }
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(30,6,6,0.55)';
    ctx.lineWidth = 6;
    lanes();
    ctx.strokeStyle = white ? VX_FOE.hot : VX_FOE.line;
    ctx.globalAlpha = white ? 1 : 0.5 + 0.5 * k;
    ctx.lineWidth = white ? 3.4 : 2.8;
    lanes();
    ctx.globalAlpha = 1;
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
    ctx.strokeStyle = white ? VX_FOE.hot : VX_FOE.line;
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
    ctx.strokeStyle = white ? VX_FOE.hot : VX_FOE.line;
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
    const scale = (e.radius || BA_R.kingBurr) / BA_R.kingBurr;
    const st = e.state;
    const final = (e.timer || 0) < BX_TELE_FLASH;
    const white = final && blinkOn;
    if (st === 'novaCharge' || st === 'nova') {
      const k = tele(e, BX_KING_NOVA);
      const r0 = 84 * scale;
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
        ctx.strokeStyle = white ? VX_FOE.hot : VX_FOE.line;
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
          ctx.strokeStyle = white ? VX_FOE.hot : VX_FOE.line;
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
      const length = (e.rollLength ?? BX_KING_ROLL) + (e.radius || BA_R.kingBurr);
      const half = e.radius || BA_R.kingBurr; // 구르는 몸이 쓸고 가는 폭
      ctx.save();
      ctx.translate(e.x, e.y - 14);
      ctx.rotate(Math.atan2(dy / d, dx / d));
      ctx.fillStyle = VX_FOE.area;
      ctx.fillRect(0, -half, length, half * 2);
      ctx.fillStyle = white ? VX_FOE.fillHot : VX_FOE.fill;
      ctx.fillRect(0, -half, length * k, half * 2);
      ctx.strokeStyle = white ? VX_FOE.hot : VX_FOE.line;
      ctx.lineWidth = 3;
      ctx.strokeRect(0, -half, length, half * 2);
      ctx.fillStyle = white ? VX_FOE.hot : VX_FOE.arrow;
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
      const r0 = 84 * scale;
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
      ctx.strokeStyle = white ? VX_FOE.hot : VX_FOE.line;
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
    if (r.sunk || r.kind === 'fish') return; // 갯벌에 잠긴 조개 · 눈빛을 따로 그리는 날치
    const art = mobArtOf(e);
    switch (r.kind !== 'old' && art !== e.kind ? 'look' : r.kind) {
      case 'look': {
        // 마을마다 다른 모습: 눈 자리는 그림이 안다
        if (e.kind === 'gnawer' && hiddenByTower(e)) return;
        const at = mbEyeAt(art, r.pose, r.f);
        ex = at.x;
        ey = at.y;
        break;
      }
      case 'gnawer': {
        if (hiddenByTower(e)) return;
        const s = mbGnawPose(r.pose, r.f);
        ex = s.hx + 2.6;
        ey = s.hy - 0.6;
        break;
      }
      case 'burr':
        ex = 0;
        ey = mbBurrCenter(r.pose, r.f) - 0.8;
        break;
      case 'apple': {
        const hop = mbAppleHop(r.f);
        ex = 0;
        ey = hop.cy - 4 * hop.sy;
        break;
      }
      case 'worm': {
        const hd = mbWormEye(r.f, wormEye);
        ex = hd.x + 0.6;
        ey = hd.y;
        break;
      }
      case 'owl':
        ex = 0;
        ey = -7.4;
        break;
      case 'king':
        // 삼킨 불씨 · 눈(bossArt의 불빛 겹)
        drawBossGlow(ctx, 'kingBurr', baPoseFor(e));
        return;
      case 'old': {
        // 우두머리 나방·꼬리물이·재덩이: renderer와 같은 눈 자리 × 1.6
        const name = mobArtOf(e);
        const art = SP_MOB_ART[name];
        if (!art) return;
        const at = mbEyeAt(name, r.pose, r.f);
        const w0 = spotOn(r, at.x * art, at.y * art);
        const eye = mbEyeSprite(spec, e.sleep > 0, deepNow);
        const w = eye.w * r.sx * 0.9;
        const h = eye.h * r.sy * 0.9;
        ctx.drawImage(eye.canvas, w0.x - w / 2, w0.y - h / 2, w, h);
        return;
      }
      default:
        return;
    }
    const eye = mbEyeSprite(spec, e.sleep > 0, deepNow);
    const at = spotOn(r, ex, ey);
    const w = eye.w * scale;
    const h = eye.h * scale;
    ctx.drawImage(eye.canvas, at.x - w / 2, at.y - h / 2, w, h);
  }

  function drawCrown(r) {
    const e = r.e;
    const v = vis.get(e);
    const kind = r.kind === 'king' ? 'kingBurr' : mobArtOf(e);
    const head = (BX_HEAD[kind] || 30) * r.s + (r.kind === 'owl' || r.kind === 'fish' ? r.alt : 0);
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
      ctx.globalCompositeOperation = 'screen';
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
      ctx.globalCompositeOperation = 'screen';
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
    ctx.globalCompositeOperation = 'screen';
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
        bxEdgeBadge(ctx, spot.x, spot.y, spot.angle, look.gnawIcon, '#ff9a4a', clock < gnawAlertUntil, false, clock);
        used++;
      }
    }
    bxEdgeBudget.used = used;
  }

  // 돌진 띠가 들어오는 화면 가장자리(진행 방향의 반대쪽)에 맥동하는 빨간 겹화살(진행 방향을 가리킨다)
  function drawStreamEdge(w, h) {
    const cx = w / 2;
    const cy = (h + BX_EDGE_TOP) / 2;
    const dx = -streamDirX;
    const dy = -streamDirY;
    const scale = Math.min((w / 2 - 34) / Math.abs(dx || 1e-6), ((h - BX_EDGE_TOP) / 2 - 34) / Math.abs(dy || 1e-6));
    const x = cx + dx * scale;
    const y = Math.max(cy + dy * scale, Math.abs(cx + dx * scale - cx) < 150 ? 160 : 0);
    foeChevron(x, y, Math.atan2(streamDirY, streamDirX), 1.12, 0.78 + 0.22 * Math.sin(clock * 10));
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
    noteFish,
    beamLevel,
    gnawCount,
    deepNight: isDeep,
  };
}

const BX_SHEETS = {
  gnawer: bxSheet(68, 58, 46, 2, mbDrawGnawer, false, MB_STEPS.gnawer),
  burr: bxSheet(66, 68, 50, 3, mbDrawBurr, false, MB_STEPS.burr),
  apple: bxSheet(54, 70, 61, 1, mbDrawApple, false, MB_STEPS.apple),
  worm: bxSheet(40, 26, 19, 1, mbDrawWorm, false, MB_STEPS.worm),
  owl: bxSheet(92, 72, 38, 1, mbDrawOwl, false, MB_STEPS.owl),
};
// 눈빛(mobArt MB_EYES)을 밤별로 묶는다
const BX_EYE = { gnawer: MB_EYES.gnawer, burr: MB_EYES.burr, apple: MB_EYES.apple, worm: MB_EYES.worm, owl: MB_EYES.owl, moth: MB_EYES.moth, biter: MB_EYES.biter, lump: MB_EYES.lump };
// 마을별 생김새 묶음: 그림·눈·처치 조각 색·왕밤송이 빛·도둑 배지 아이콘. big = 우두머리 큰 그림 캐시
const BX_NIGHT_LOOK = {
  // v0.33 갯마을: art = 옛 종류(나방 · 꼬리물이 · 잿덩이)의 그림 이름. 사과 · 애벌레는 이 마을에 없다
  shore: {
    art: { moth: 'crab', biter: 'skipper', lump: 'hermit' },
    sheets: {
      gnawer: bxSheet(56, 50, 42, 2, mbDrawStarfish, false, MB_STEPS.starfish),
      burr: bxSheet(62, 66, 56, 3, mbDrawClam, false, MB_STEPS.clam),
      owl: bxSheet(98, 76, 42, 1, mbDrawGull, false, MB_STEPS.gull),
    },
    eye: { gnawer: MB_EYES.starfish, burr: MB_EYES.clam, owl: MB_EYES.gull, moth: MB_EYES.crab, biter: MB_EYES.skipper, lump: MB_EYES.hermit },
    big: {}, owlIcon: 'gull', gnawIcon: 'starfish',
    kingGlow: '#ff5a3a', kingSpark: '#ff8a3a', kingLight: ['#ffb04a', '#ff5a2a'],
    puff: { gnawer: '#452a86', juice: '#ffb6c8', feather: '#8f9ecb', featherLight: '#ffffff', owlSpark: '#ffc23a', kingHusk: '#84697a', kingHuskDark: '#5e4a58' },
  },
  orchard: {
    sheets: BX_SHEETS, eye: BX_EYE, big: {}, owlIcon: 'owl', gnawIcon: 'gnaw',
    kingGlow: '#ff5a3a', kingSpark: '#ff8a3a', kingLight: ['#ffb04a', '#ff5a2a'],
    puff: { gnawer: '#2c3a5e', husk: '#a89e48', nut: '#8e4a22', fruit: '#8a2232', juice: '#d8ff8a', worm: '#f4c0b8', wormSpark: '#ff9ac0', feather: '#8a8ea8', featherLight: '#e2d6bc', owlSpark: '#ffc23a', kingHusk: '#a89e48', kingHuskDark: '#6c6830' },
  },
};
