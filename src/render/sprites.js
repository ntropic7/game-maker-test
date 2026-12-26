// 코드로 그리는 캐릭터·적·사물 스프라이트. 처음 쓸 때 화면 배율에 맞춰 오프스크린 캔버스에 한 번 그려 두고(drawImage 재사용),
// 매 프레임 경로를 다시 그리지 않아 적이 많아도 가볍다. 좌우 반전도 캐시에 미리 구워 save/restore·변환 없이 그린다.
// 모든 좌표는 월드 단위이며 원점은 발밑 중앙이다. 그리기 함수는 "아트 단위"로 그리고 SPEC.art 배율로 키운다.
import { stepLook } from './stepLook.js';
import { TAU } from '../core/math.js';
import { penAir, penMirror } from './pen.js';
import { hopPose } from './gait.js';
import { vxWhiten } from './vfxArt.js';
import { brushKeep, brushMob } from './brush.js';
import { FIG_BEAT, figDrawKid, figDrawPerson } from './figureArt.js';
import { HERO_WALK } from './heroLook.js';
import { heroDrawDaol, heroDrawDodam, heroDrawHammer, heroDrawPio } from './heroFigure.js';
import { plElder, plHay, plPavilion, plPole, plStall, plWagon, plWall, plWell, plWindmill } from './placeArt.js';
import { prDrawBush, prDrawCageBack, prDrawCageFront, prDrawCannon, prDrawCrates, prDrawFence, prDrawHouse, prDrawLamp, prDrawMarketPole, prDrawMine, prDrawMushroom, prDrawNest, prDrawRock, prDrawStiltHouse, prDrawStoneLantern, prDrawStump, prDrawTotem, prDrawTower, prDrawTree, prDrawTurretBase } from './propArt.js';
import { MB_BITER, MB_LUMP, MB_MOTH, MB_STEPS, mbDrawBiter, mbDrawLump, mbDrawMoth } from './mobArt.js';

const SPRITE_FRAMES = 8;
const INK = '#150c1d'; // 나루 소품의 외곽선(pen.js 먹색과 같다)

// 판에서의 크기: 나방은 백 마리씩 모이고 잿덩이는 넓어서, 그린 크기 그대로 두면 서로 덮고 맞는 자리보다 훨씬 커 보인다
// 눈은 조명 위에서 따로 그리므로 이 배율을 renderer도 읽는다(자리는 mobArt의 mbEyeAt)
export const SP_MOB_ART = Object.freeze({ moth: 0.9, biter: 1, lump: 0.93 });

function spShadow(ctx, w, alpha = 0.42) {
  ctx.fillStyle = `rgba(3,6,12,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, w, w * 0.34, 0, 0, TAU);
  ctx.fill();
}

// 채우고 외곽선(INK)을 두르는 도우미. path는 경로를 그리는 함수.
function spInk(ctx, fill, path, line = 1.3) {
  ctx.beginPath();
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = line;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

// ── 나루 소품(v0.13) ──
// 갈대 덤불: 가는 줄기와 부들 이삭. 8프레임으로 바람에 살짝 흔들린다(f).
function drawReeds(ctx, f, variant) {
  const sway = Math.sin((f / SPRITE_FRAMES) * TAU) * 1.6;
  spShadow(ctx, 12, 0.35);
  const n = 7 + (variant % 3) * 2;
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    for (let i = pass; i < n; i += 2) {
      const x0 = -10 + (i / (n - 1)) * 20;
      const h = 21 + ((i * 7 + variant * 3) % 5) * 3.4;
      const lean = ((i % 3) - 1) * 3.2 + sway * (h / 30);
      const tone = pass === 0 ? '#3a5236' : i % 3 === 0 ? '#5e7e56' : '#4d6b4a';
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.quadraticCurveTo(x0 + lean * 0.3, -h * 0.5, x0 + lean, -h);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = tone;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (i % 3 === 0) spInk(ctx, '#6e4c30', () => { ctx.ellipse(x0 + lean, -h - 1.5, 1.5, 3.4, lean * 0.03, 0, TAU); }, 0.8);
    }
  }
  // 휘어진 넓은 잎 두 장
  for (const side of [-1, 1]) {
    spInk(ctx, '#45603f', () => { ctx.moveTo(side * 2, 0); ctx.quadraticCurveTo(side * 9, -9, side * 15 + sway, -13); ctx.quadraticCurveTo(side * 8, -6, side * 4, 0); ctx.closePath(); }, 0.9);
  }
}

// 말뚝(배 매는 기둥): 나무 기둥 + 밧줄 고리
function drawPost(ctx) {
  spShadow(ctx, 5, 0.4);
  spInk(ctx, '#5e4632', () => { ctx.roundRect(-3, -16, 6, 16, 1.5); }, 1.1);
  spInk(ctx, '#80634a', () => { ctx.ellipse(0, -16, 3, 1.3, 0, 0, TAU); }, 0.9);
  ctx.strokeStyle = '#c8a060';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, -10, 3.8, 1.5, 0, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(20,30,34,0.35)';
  ctx.fillRect(-3, -4, 6, 4);
}

// 그물 건조대: A자 다리 두 개 + 가로대 + 늘어진 그물과 주황 찌
function drawNetRack(ctx) {
  spShadow(ctx, 30, 0.35);
  ctx.lineCap = 'round';
  for (const x of [-24, 24]) {
    for (const lean of [-5, 5]) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(x + lean, 0); ctx.lineTo(x, -36);
      ctx.stroke();
      ctx.strokeStyle = '#6a4e34';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  spInk(ctx, '#7a5a3c', () => { ctx.rect(-30, -37, 60, 2.8); }, 1);
  // 그물: 가로대에서 처진 격자(위 → 아래로 늘어짐)
  ctx.strokeStyle = 'rgba(206,216,206,0.8)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let i = 0; i <= 9; i++) {
    const x = -21 + i * 4.7;
    const sag = Math.sin((i / 9) * Math.PI) * 6;
    ctx.moveTo(x, -34); ctx.lineTo(x + 1.2, -14 + sag);
  }
  for (let j = 0; j <= 4; j++) {
    const y = -34 + j * 5;
    ctx.moveTo(-21, y);
    ctx.quadraticCurveTo(0, y + j * 1.6 + 2, 21, y);
  }
  ctx.stroke();
  for (let i = 0; i < 5; i++) spInk(ctx, i % 2 ? '#e8a03a' : '#f2d07a', () => { ctx.ellipse(-16 + i * 8, -13 + Math.sin((i / 4) * Math.PI) * 5, 1.8, 1.4, 0, 0, TAU); }, 0.7);
}

// 엎어 둔 작은 배: 판자 결과 용골, 양 끝 받침돌
function drawBoatUp(ctx, variant) {
  spShadow(ctx, 30, 0.4);
  const wood = variant ? '#66503a' : '#7a5a3c';
  const dark = variant ? '#4a3a2a' : '#5a4230';
  spInk(ctx, '#56606a', () => { ctx.ellipse(-26, -2, 5, 3.4, 0, 0, TAU); }, 1);
  spInk(ctx, '#56606a', () => { ctx.ellipse(27, -2, 5, 3.4, 0, 0, TAU); }, 1);
  // 뒤집힌 선체: 오른쪽 끝(이물)이 뾰족하게 들리고, 아래 테두리(뱃전)가 밝은 띠로 보인다.
  spInk(ctx, wood, () => { ctx.moveTo(-31, -3); ctx.quadraticCurveTo(-30, -14, -14, -17); ctx.lineTo(16, -17); ctx.quadraticCurveTo(30, -16, 37, -9); ctx.lineTo(34, -3); ctx.quadraticCurveTo(0, 1, -31, -3); ctx.closePath(); }, 1.3);
  ctx.strokeStyle = dark;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (const k of [0.35, 0.65]) { ctx.moveTo(-30 + k * 2, -3 - k * 12); ctx.quadraticCurveTo(0, -3 - k * 17 - 2, 34 - k * 4, -4 - k * 8); }
  ctx.stroke();
  ctx.strokeStyle = '#a07a50';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-29, -2.6); ctx.quadraticCurveTo(0, 0.6, 33, -3.4);
  ctx.stroke();
  ctx.strokeStyle = '#3a2a1e';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-14, -17); ctx.lineTo(16, -17); ctx.quadraticCurveTo(30, -16, 37, -9);
  ctx.stroke();
  ctx.fillStyle = 'rgba(200,220,230,0.14)';
  ctx.fillRect(-12, -16, 26, 1.6);
}

// 배다리 나룻배(위에서 본 작은 배, 가로로 길다). 원점은 배 한가운데.
function drawPontoonBoat(ctx, variant) {
  const tones = [['#6a4a30', '#3a2a1c', '#8c6c48'], ['#5e4430', '#33251a', '#80623f'], ['#70503a', '#3e2c20', '#926e4c'], ['#644832', '#382818', '#86663f']][variant % 4];
  spInk(ctx, tones[0], () => { ctx.moveTo(-52, 0); ctx.quadraticCurveTo(-42, -14, 0, -14); ctx.quadraticCurveTo(42, -14, 52, 0); ctx.quadraticCurveTo(42, 14, 0, 14); ctx.quadraticCurveTo(-42, 14, -52, 0); ctx.closePath(); }, 1.4);
  ctx.fillStyle = tones[1];
  ctx.beginPath();
  ctx.moveTo(-45, 0); ctx.quadraticCurveTo(-36, -10, 0, -10); ctx.quadraticCurveTo(36, -10, 45, 0); ctx.quadraticCurveTo(36, 10, 0, 10); ctx.quadraticCurveTo(-36, 10, -45, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(14,40,50,0.4)';
  ctx.beginPath();
  ctx.ellipse(-4, 2, 30, 6, 0, 0, TAU);
  ctx.fill();
  for (const x of [-26, 24]) spInk(ctx, tones[2], () => { ctx.rect(x - 2.6, -10, 5.2, 20); }, 0.9);
  ctx.strokeStyle = tones[2];
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-46, -3); ctx.quadraticCurveTo(-36, -12.4, 0, -12.4); ctx.quadraticCurveTo(36, -12.4, 46, -3);
  ctx.stroke();
}

// fine = 사람 그림(미리 구운 장을 판의 배율로 줄여 담는다): 왼쪽을 볼 때는 구운 그림을 뒤집어 쓴다(장수가 절반)
// hero = 조종하는 세 사람: 모습(look)이 바뀌고, 쓰러진 자세는 두 장이면 된다
const SPEC = {
  // variant 0 피오, 1 피오+목도리, 2 다올(보라 망토), 3 다올+목도리(v0.17 새 캐릭터: 같은 몸에 보라 팔레트)
  // look = v0.22 외형 열쇠(무기마다 큰 모습). 눕는 그림(pose 'down')은 등불을 내려놓고 무릎을 꿇는다
  pio: { w: 112, h: 90, foot: 79, art: 0.88, hero: true, fine: true, draw: (ctx, f, o) => (o.variant >= 2 ? heroDrawDaol : heroDrawPio)(ctx, f, o.moving, o.pose, o.variant % 2 === 1, o.look) },
  villager: { w: 56, h: 66, foot: 60, art: 0.74, fine: true, folk: true, draw: (ctx, f, o) => figDrawPerson(ctx, f, o.moving, o, o.pose || 'walk', o.lit) },
  kid: { w: 48, h: 52, foot: 46, art: 0.74, fine: true, folk: true, draw: (ctx, f, o) => figDrawKid(ctx, f, o.moving, o.variant || 0, o.pose || 'walk', o.lit) },
  cannon: { w: 44, h: 20, foot: 10, art: 1, static: true, draw: (ctx, f, o) => prDrawCannon(ctx, o.variant || 0) },
  // 도담(설치 캐릭터). variant 1 = 망치 휘두르는 중(등 망치 없음), look 'A' = 불꽃 요새 갑옷, pose crouch = 쓰러짐
  dodam: { w: 92, h: 94, foot: 84, art: 0.88, hero: true, fine: true, draw: (ctx, f, o) => heroDrawDodam(ctx, f, o.moving, o.pose, o.variant === 1, o.look) },
  turretBase: { w: 34, h: 28, foot: 21, art: 1, static: true, draw: ctx => prDrawTurretBase(ctx) },
  mineEgg: { w: 20, h: 24, foot: 19, art: 1, static: true, draw: (ctx, f, o) => prDrawMine(ctx, o.variant === 1) },
  totem: { w: 36, h: 46, foot: 40, art: 1, static: true, draw: ctx => prDrawTotem(ctx) },
  smithHammer: { w: 44, h: 62, foot: 48, art: 0.88, static: true, draw: (ctx, f, o) => heroDrawHammer(ctx, o.look) },
  marketPole: { w: 30, h: 58, foot: 53, art: 1, static: true, draw: (ctx, f, o) => prDrawMarketPole(ctx, o.variant || 0) },
  moth: { w: 62, h: 58, foot: 50, art: SP_MOB_ART.moth, steps: MB_STEPS.moth, draw: (ctx, f, o) => mbDrawMoth(ctx, 0, f, o.skin ? MB_MOTH.mist : MB_MOTH.ash) },
  biter: { w: 92, h: 60, foot: 49, art: SP_MOB_ART.biter, steps: MB_STEPS.biter, draw: (ctx, f, o) => mbDrawBiter(ctx, o.variant || 0, f, o.skin ? MB_BITER.reed : MB_BITER.night) },
  lump: { w: 98, h: 90, foot: 80, art: SP_MOB_ART.lump, steps: MB_STEPS.lump, draw: (ctx, f, o) => mbDrawLump(ctx, o.variant || 0, f, o.skin ? MB_LUMP.mud : MB_LUMP.ash) },
  tree: { w: 78, h: 90, foot: 80, art: 1.04, static: true, draw: (ctx, f, o) => prDrawTree(ctx, o.variant || 0) },
  rock: { w: 36, h: 26, foot: 20, art: 1, static: true, draw: (ctx, f, o) => prDrawRock(ctx, o.variant || 0) },
  bush: { w: 40, h: 30, foot: 24, art: 1, static: true, draw: (ctx, f, o) => prDrawBush(ctx, o.variant || 0) },
  mushroom: { w: 28, h: 20, foot: 16, art: 1, static: true, draw: ctx => prDrawMushroom(ctx) },
  stump: { w: 32, h: 24, foot: 18, art: 1, static: true, draw: ctx => prDrawStump(ctx) },
  crates: { w: 44, h: 28, foot: 22, art: 1, static: true, draw: ctx => prDrawCrates(ctx) },
  fence: { w: 48, h: 32, foot: 26, art: 1, static: true, draw: ctx => prDrawFence(ctx) },
  house: { w: 100, h: 94, foot: 82, art: 1, static: true, draw: (ctx, f, o) => prDrawHouse(ctx, o.variant || 0, o.lit || 0) },
  // v0.31 넓은 마을의 눈에 띄는 자리(placeArt.js). 풍차 날개는 렌더러가 굴대에서 돌린다
  windmill: { w: 84, h: 148, foot: 138, art: 1, static: true, draw: ctx => plWindmill(ctx) },
  elder: { w: 168, h: 176, foot: 158, art: 1, static: true, draw: ctx => plElder(ctx) },
  pavilion: { w: 136, h: 124, foot: 106, art: 1, static: true, draw: ctx => plPavilion(ctx) },
  well: { w: 62, h: 84, foot: 70, art: 1, static: true, draw: ctx => plWell(ctx) },
  stall: { w: 88, h: 80, foot: 66, art: 1, static: true, draw: (ctx, f, o) => plStall(ctx, o.variant || 0) },
  wagon: { w: 92, h: 62, foot: 48, art: 1, static: true, draw: ctx => plWagon(ctx) },
  hay: { w: 60, h: 76, foot: 62, art: 1, static: true, draw: (ctx, f, o) => plHay(ctx, o.variant || 0) },
  stonewall: { w: 62, h: 40, foot: 30, art: 1, static: true, draw: (ctx, f, o) => plWall(ctx, o.variant || 0) },
  pole: { w: 50, h: 92, foot: 84, art: 1, static: true, draw: (ctx, f, o) => plPole(ctx, o.variant || 0) },
  tower: { w: 104, h: 174, foot: 159, art: 1, static: true, draw: ctx => prDrawTower(ctx) },
  stone: { w: 48, h: 72, foot: 64, art: 1, static: true, draw: (ctx, f, o) => prDrawStoneLantern(ctx, o.variant || 0) },
  cageBack: { w: 38, h: 44, foot: 40, art: 1, static: true, draw: ctx => prDrawCageBack(ctx) },
  cageFront: { w: 38, h: 46, foot: 40, art: 1, static: true, draw: ctx => prDrawCageFront(ctx) },
  // 나루(v0.13)
  fhouse: { w: 100, h: 104, foot: 92, art: 1, static: true, draw: (ctx, f, o) => prDrawStiltHouse(ctx, o.variant || 0, o.lit || 0) },
  reeds: { w: 40, h: 48, foot: 42, art: 1, draw: (ctx, f, o) => drawReeds(ctx, f, o.variant || 0) },
  post: { w: 14, h: 24, foot: 20, art: 1, static: true, draw: ctx => drawPost(ctx) },
  netRack: { w: 72, h: 48, foot: 42, art: 1, static: true, draw: ctx => drawNetRack(ctx) },
  boatUp: { w: 76, h: 30, foot: 24, art: 1, static: true, draw: (ctx, f, o) => drawBoatUp(ctx, o.variant || 0) },
  nest: { w: 92, h: 76, foot: 60, art: 1.08, static: true, draw: ctx => prDrawNest(ctx) },
  lamp: { w: 58, h: 74, foot: 67, art: 1, static: true, draw: (ctx, f, o) => prDrawLamp(ctx, o.variant || 0, o.lit) },
  pboat: { w: 112, h: 34, foot: 17, art: 1, static: true, draw: (ctx, f, o) => drawPontoonBoat(ctx, o.variant || 0) },
};

export function createSprites() {
  let cache = new Map();
  // 배율이 바뀌기 직전의 캐시. 새 배율 그림이 다 구워질 때까지(굽기 예산을 넘는 프레임에서) 대신 그려 끊김을 막는다.
  let stale = null;
  let staleFrames = 0;
  let pixelScale = 2;
  // 이번 프레임에 즉석으로 굽느라 쓴 시간(ms). 예산을 넘으면 옛 배율 그림으로 버티고 나머지는 대기열로 미룬다.
  let spentMs = 0;
  const BUILD_BUDGET_MS = 3;
  // 계측: 그리는 중에 즉석으로 구운 수(이번 프레임·누적 최대). 미리 굽기가 잘 되면 판 중에는 거의 0이다.
  let frameBuilds = 0;
  let peakBuilds = 0;
  let demandBuilds = 0;
  // 미리 굽기 대기열: [kind, frame, opts] 또는 함수(다른 모듈의 캐시 굽기). 프레임마다 정해진 시간만큼 처리한다.
  const queue = [];
  const queued = new Set();
  let firsts = new Set();
  let shadeArt = null;

  // read = 다 그린 뒤 픽셀을 읽는 그림(붓질): 읽기 좋은 캔버스로 만든다
  function blank(spec, flip, read = false) {
    const sprite = document.createElement('canvas');
    sprite.width = Math.ceil(spec.w * pixelScale);
    sprite.height = Math.ceil(spec.h * pixelScale);
    const sctx = sprite.getContext('2d', read ? { willReadFrequently: true } : undefined);
    sctx.scale(pixelScale, pixelScale);
    sctx.translate(spec.w / 2, spec.foot);
    if (flip) sctx.scale(-1, 1);
    sctx.scale(spec.art, spec.art);
    return [sprite, sctx];
  }

  function build(kind, spec, frame, opts, flip) {
    const brushed = Boolean(SP_MOB_ART[kind]);
    const [sprite, sctx] = blank(spec, flip, brushed && !opts.white);
    // 하얗게 번쩍이는 그림은 이미 구운 같은 자세가 있으면 그것을 하얗게 만든다
    const base = opts.white ? cache.get(keyOf(kind, frame, { ...opts, white: false }, opts.lit, flip)) : null;
    if (base) {
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.drawImage(base, 0, 0);
      vxWhiten(sctx, sprite.width, sprite.height);
      return sprite;
    }
    penMirror(flip);
    penAir(opts.air);
    spec.draw(sctx, spPhase(spec, frame, opts), opts);
    penAir(false);
    penMirror(0);
    if (brushed && !opts.white) {
      brushMob(sctx, pixelScale, spec.foot * pixelScale, spec.art);
      return brushKeep(sprite);
    }
    if (opts.white) {
      vxWhiten(sctx, sprite.width, sprite.height); // 피격 번쩍임
    }
    // v0.32 나무 · 덤불 · 바위도 그 단계의 밤 색을 띤다(그린 자리에만 덮는다)
    const wash = spec.static && opts.skin ? stepLook(opts.skin).prop : null;
    if (wash) {
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalCompositeOperation = 'source-atop';
      sctx.globalAlpha = wash[1];
      sctx.fillStyle = wash[0];
      sctx.fillRect(0, 0, sprite.width, sprite.height);
    }
    return sprite;
  }

  // 주민으로 나오는 도담도 주인공 도담 그림을 조금 작게 쓴다(figureArt figDrawPerson과 같은 크기). 쓰러진 자세는 두 장(등불이 깜빡일 뿐)이면 된다
  const spFriend = o => ({ ...o, named: null, lit: 0, variant: 0, pose: o.pose === 'crouch' ? 'crouch' : null, scale: (o.scale || 1) * 0.807 });
  // 되풀이되는 장은 한 번만 굽는다: 주민의 손 흔들기 · 만세는 네 장이 한 바퀴, 서서 쉬는 숨과 웅크림은 두 장.
  // 눈은 네 바퀴(약 3.6초)에 한 번, 한 장 동안만 감는다. 바퀴마다 감으면 1초에 한두 번이라 눈이 떨리는 것처럼 보인다
  const spStep = (spec, frame, o) => {
    if (spec.static) return 0;
    if (spec.steps) return ((frame % spec.steps) + spec.steps) % spec.steps - (o.white ? frame & 1 : 0); // 번쩍이는 흰 그림은 한 장 걸러 굽는다
    if (spec.hero && o.pose) return o.pose === 'cheer' ? (frame % SPRITE_FRAMES) & 6 : frame % 2; // 기뻐하는 동작은 네 장
    if (spec.hero && o.moving) return frame % HERO_WALK;
    const f = frame % SPRITE_FRAMES;
    if (o.moving && o.pose !== 'crouch' && o.pose !== 'cheer') return f;
    const blink = Math.floor(frame / SPRITE_FRAMES) % 4 === 0;
    if (spec.hero) return f === 5 && blink ? 5 : f - (f % 2); // 숨은 네 장, 5번 장 = 눈을 감은 4번 장
    if (!spec.folk) return f;
    if (f === 4 && blink && o.pose !== 'cheer') return 4; // 4번 장 = 눈을 감은 0번 장
    if (o.pose === 'cheer') return f % FIG_BEAT;
    if (o.pose === 'crouch') return (f % FIG_BEAT) & 2; // 웅크림도 숨도 두 장
    return f < 4 ? 0 : 6;
  };
  const spCycle = (spec, o) => spec.steps || (spec.hero && o.moving && !o.pose ? HERO_WALK : SPRITE_FRAMES);
  // 그림 함수는 어느 인물이든 한 걸음을 0~8로 받는다
  const spPhase = (spec, frame, o) => (frame * SPRITE_FRAMES) / spCycle(spec, o);
  function keyOf(kind, frame, o, lit, flip) {
    // 이름 있는 주민은 외형이 이름으로 정해져 variant를 쓰지 않는다: 키에서 빼야 미리 구운 그림이 그대로 맞는다.
    const variant = kind === 'villager' && o.named ? 0 : o.variant || 0;
    // 웅크리거나 만세할 때는 걸음이 없고, 'walk' · 'idle'은 자세를 적지 않은 것과 같은 그림이다
    const still = o.pose === 'crouch' || o.pose === 'cheer' || o.pose === 'down';
    // v0.22 look = 주인공 외형 열쇠(무기마다 큰 모습, signatureFx.lookKey). 같은 열쇠면 같은 그림이라 캐시를 같이 쓴다
    return `${kind}|${frame}|${o.moving && !still ? 1 : 0}|${variant}|${lit}|${o.named || ''}|${still ? o.pose : ''}|${flip}|${o.white ? 1 : 0}${o.air ? 'a' : ''}|${o.skin || ''}|${o.look || ''}`;
  }

  function buildOpts(o, lit) {
    return { moving: !!o.moving, variant: o.variant || 0, lit, named: o.named || null, pose: o.pose || null, white: !!o.white, air: !!o.air, skin: o.skin || null, look: o.look || '' };
  }

  // 미리 굽기 하나: 이미 있으면 건너뛴다.
  function warm(kind, frame, o) {
    if (kind === 'villager' && o.named === 'dodam') { warm('dodam', frame, spFriend(o)); return; }
    const spec = SPEC[kind];
    if (!spec) return;
    const lit = typeof o.lit === 'number' ? o.lit : o.lit ? 1 : 0;
    const flip = o.flip && !spec.fine ? 1 : 0;
    const f = spStep(spec, frame, o);
    const key = keyOf(kind, f, o, lit, flip);
    if (!cache.has(key)) cache.set(key, build(kind, spec, f, buildOpts(o, lit), flip));
  }

  return {
    setScale(scale) {
      const rounded = Math.round(scale * 4) / 4;
      if (rounded !== pixelScale) {
        pixelScale = rounded;
        // 바로 비우지 않고 옛 그림을 잠시 남긴다(배율이 내려가는 순간은 이미 프레임이 밀리는 때라 한꺼번에 다시 굽지 않는다).
        if (cache.size) stale = cache;
        staleFrames = 0;
        cache = new Map();
      }
    },
    // 프레임 시작: 즉석 굽기 예산을 되돌리고, 오래된 옛 배율 캐시를 버린다.
    beginFrame() {
      if (frameBuilds > peakBuilds) peakBuilds = frameBuilds;
      frameBuilds = 0;
      spentMs = 0;
      if (stale && ++staleFrames > 240) stale = null;
    },
    // 카메라 변환이 적용된 ctx에 그린다. time은 초, flip은 좌우 반전(캐시에 구움), scale은 추가 배율.
    // pose(사람): walk|idle|crouch|cheer|down, named: 이름 있는 주민 외형, skin: 적 팔레트(나루 mist·reed·mud)
    draw(ctx, name, x, y, opts) {
      let kind = name;
      let o = opts || {};
      if (kind === 'villager' && o.named === 'dodam') {
        kind = 'dodam';
        o = spFriend(o);
      }
      const spec = SPEC[kind];
      if (!spec) return;
      const cycle = spCycle(spec, o);
      // turn = 걸음이 돈 바퀴 수(gait.js: 나아간 거리), 없으면 시계(time)로 돈다
      const frame = spStep(spec, Math.floor(o.turn === undefined ? ((o.time || 0) * (o.frameRate || 9) * cycle) / SPRITE_FRAMES : o.turn * cycle), o);
      const lit = typeof o.lit === 'number' ? o.lit : o.lit ? 1 : 0;
      const flip = o.flip && !spec.fine ? 1 : 0;
      const key = keyOf(kind, frame, o, lit, flip);
      let sprite = cache.get(key);
      if (!sprite) {
        const late = spentMs > BUILD_BUDGET_MS;
        let old = late && stale ? stale.get(key) : null;
        // 사람은 다음 걸음이 아직 안 구워졌으면 가까운 앞 걸음으로 한두 프레임 버틴다
        if (!old && late && spec.fine && !o.white) for (let i = 1; i < cycle && !old; i++) old = cache.get(keyOf(kind, (frame + cycle - i) % cycle, o, lit, flip));
        // 목도리를 막 두른 피오 · 다올: 두른 그림이 될 때까지 두르기 전 그림으로 버틴다
        if (!old && late && kind === 'pio' && o.variant % 2 && !o.white) old = cache.get(keyOf(kind, frame, { ...o, variant: o.variant - 1 }, lit, flip));
        if (old) {
          sprite = old;
          if (!queued.has(key)) {
            queued.add(key);
            queue[spec.fine ? 'unshift' : 'push']([kind, frame, { ...o, lit }, key]);
          }
        } else {
          const t0 = performance.now();
          sprite = build(kind, spec, frame, buildOpts(o, lit), flip);
          cache.set(key, sprite);
          spentMs += performance.now() - t0;
          frameBuilds++;
          demandBuilds++;
        }
      }
      const scale = o.scale || 1;
      const alpha = o.alpha ?? 1;
      if (alpha <= 0) return;
      if (alpha !== 1) ctx.globalAlpha = alpha;
      const w = spec.w * scale;
      const h = spec.h * scale;
      if (spec.fine && o.flip) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(-1, 1);
        ctx.drawImage(sprite, -w / 2, -spec.foot * scale, w, h);
        ctx.restore();
      } else ctx.drawImage(sprite, x - w / 2, y - spec.foot * scale, w, h);
      if (alpha !== 1) ctx.globalAlpha = 1;
    },
    // 뜬 몸 밑에 남는 바닥 그림자. w = 반너비(월드)
    shade(ctx, x, y, w, alpha = 0.4) {
      if (!shadeArt) {
        shadeArt = document.createElement('canvas');
        shadeArt.width = 64;
        shadeArt.height = 24;
        const g = shadeArt.getContext('2d');
        g.fillStyle = '#04060f';
        g.beginPath();
        g.ellipse(32, 12, 31, 11, 0, 0, TAU);
        g.fill();
      }
      const keep = ctx.globalAlpha;
      ctx.globalAlpha = keep * alpha;
      ctx.drawImage(shadeArt, x - w, y - w * 0.34, w * 2, w * 0.68);
      ctx.globalAlpha = keep;
    },
    // 제자리 뛰기(k 0~1): 그림자는 땅에 두고 몸만 굽혔다 뜬다
    hop(ctx, name, x, y, k, height, opts) {
      const p = hopPose(k, height);
      this.shade(ctx, x, y, (name === 'kid' ? 8 : 10.5) * (opts.scale || 1) * p.shadow, 0.4 * (opts.alpha ?? 1));
      ctx.save();
      ctx.translate(x, y - p.up);
      ctx.scale(p.sx, p.sy);
      this.draw(ctx, name, 0, 0, { ...opts, air: true });
      ctx.restore();
    },
    // 미리 굽기 예약: 스프라이트 한 장(kind, frame, opts) 또는 함수 하나
    prewarm(kind, frame = 0, opts = {}) {
      if (typeof kind === 'function') queue.push(kind);
      else queue.push([kind, frame, opts, null]);
    },
    // 줄 맨 앞에 세운다(주인공: 지금 당장 화면에 있는 그림). jobs = [kind, frame, opts] 또는 함수의 목록.
    // 앞서 세운 것이 남아 있으면 버린다: 그사이 모습이 또 바뀌었으니 이제 쓰지 않는다
    prewarmFirst(jobs) {
      if (firsts.size) for (let i = queue.length - 1; i >= 0; i--) if (firsts.has(queue[i])) queue.splice(i, 1);
      firsts = new Set(jobs);
      queue.unshift(...jobs);
    },
    // 대기열을 ms만큼만 처리한다(판 시작 직후 가벼운 프레임들에 나눠 굽는다).
    pump(ms) {
      if (!queue.length) return 0;
      const end = performance.now() + ms;
      let done = 0;
      while (queue.length && (done === 0 || performance.now() < end)) {
        done++;
        const job = queue.shift();
        if (typeof job === 'function') job();
        else {
          warm(job[0], job[1], job[2]);
          if (job[3]) queued.delete(job[3]);
        }
      }
      return done;
    },
    // 주인공의 지난 모습을 버린다(무기가 자랄 때마다 열여섯 장씩 쌓인다). 기본 모습은 시작 화면과 주민이 쓰니 남긴다
    dropLooks(keep) {
      for (const key of cache.keys()) {
        if (!key.startsWith('pio|') && !key.startsWith('dodam|') && !key.startsWith('smithHammer|')) continue;
        const look = key.slice(key.lastIndexOf('|') + 1); // 열쇠의 마지막 칸(keyOf)
        if (look && look !== keep) cache.delete(key);
      }
    },
    clearQueue() { queue.length = 0; queued.clear(); },
    pending: () => queue.length,
    size: () => cache.size,
    // 계측(성능 프로브용): 판 시작 뒤 즉석 굽기 누적·한 프레임 최대. resetCounters로 구간을 나눈다.
    counters: () => ({ demand: demandBuilds, peak: Math.max(peakBuilds, frameBuilds) }),
    resetCounters() { demandBuilds = 0; peakBuilds = 0; frameBuilds = 0; },
  };
}

// v0.19 우두머리(1.6배)를 늘려 그리면 흐려진다: bestiaryFx가 같은 그리기 함수로 큰 해상도 그림을 따로 굽도록 정의만 읽게 한다.
export function spriteSpec(kind) {
  return SPEC[kind] || null;
}
